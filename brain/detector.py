from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .boyka_matcher import BoykaVisualMatcher
from .config import BrainConfig

logger = logging.getLogger("esmeh.detector")

# COCO class IDs for YOLOv8
COCO_PERSON = 0
COCO_CAT = 15
COCO_DOG = 16
# Sleek brindle Whippets on sofas are frequently misclassified by COCO models as cat/horse/sheep/zebra
COCO_WHIPPET_LOOKALIKES = {15, 17, 18, 22}


@dataclass
class DetectionBox:
    label: str
    class_id: int
    confidence: float
    # Pixel coordinates [x1, y1, x2, y2]
    x1: int
    y1: int
    x2: int
    y2: int
    in_sofa_zone: bool = False
    in_approach_range: bool = False
    zone_name: str = ""
    boyka_score: float = 0.0


@dataclass
class AnalysisResult:
    engine: str
    dog_detected: bool = False
    dog_in_violation: bool = False  # True if dog is ON sofa or within approach_margin_pct
    human_detected: bool = False
    violating_zone: str = ""
    max_confidence: float = 0.0
    boxes: list[DetectionBox] = field(default_factory=list)


def polygon_to_pixels(norm_points: list[list[float]], width: int, height: int) -> np.ndarray:
    pts = [
        [int(max(0.0, min(1.0, float(p[0]))) * width), int(max(0.0, min(1.0, float(p[1]))) * height)]
        for p in norm_points
        if len(p) >= 2
    ]
    return np.array(pts, dtype=np.int32)


def _box_iou(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> float:
    ix1 = max(a[0], b[0])
    iy1 = max(a[1], b[1])
    ix2 = min(a[2], b[2])
    iy2 = min(a[3], b[3])
    inter = max(0, ix2 - ix1) * max(0, iy2 - iy1)
    if inter <= 0:
        return 0.0
    area_a = max(1, (a[2] - a[0]) * (a[3] - a[1]))
    area_b = max(1, (b[2] - b[0]) * (b[3] - b[1]))
    return inter / float(area_a + area_b - inter)


def _sofa_roi_bounds(zones: list[dict[str, Any]], width: int, height: int) -> tuple[int, int, int, int] | None:
    xs: list[int] = []
    ys: list[int] = []
    for z in zones:
        pts = z.get("points") or []
        if len(pts) < 3:
            continue
        poly = polygon_to_pixels(pts, width, height)
        for px, py in poly:
            xs.append(int(px))
            ys.append(int(py))
    if not xs or not ys:
        return None
    pad_x = int(width * 0.14)
    pad_y = int(height * 0.14)
    x1 = max(0, min(xs) - pad_x)
    y1 = max(0, min(ys) - pad_y)
    x2 = min(width, max(xs) + pad_x)
    y2 = min(height, max(ys) + pad_y)
    # Only run ROI second pass if it actually zooms in meaningfully (< 82% of full frame area)
    if (x2 - x1) < 64 or (y2 - y1) < 64:
        return None
    if ((x2 - x1) * (y2 - y1)) > (width * height * 0.82):
        return None
    return x1, y1, x2, y2


def check_box_against_zones(
    box: DetectionBox,
    zones: list[dict[str, Any]],
    width: int,
    height: int,
    approach_margin_pct: float,
) -> tuple[bool, bool, str]:
    """
    Checks whether a dog bounding box is strictly inside any sofa polygon
    or within `approach_margin_pct` of the sofa perimeter.
    Returns (in_sofa_zone, in_approach_range, zone_name).
    """
    if not zones:
        return False, False, ""

    margin_px = (approach_margin_pct / 100.0) * min(width, height)

    # Sample key body points of the dog (center, paws/bottom, shoulders/top, all 4 corners)
    cx = (box.x1 + box.x2) / 2.0
    cy = (box.y1 + box.y2) / 2.0
    sample_points = [
        (cx, cy),
        (cx, float(box.y2)),  # Paws / bottom-center
        (float(box.x1), float(box.y2)),
        (float(box.x2), float(box.y2)),
        (float(box.x1), float(box.y1)),
        (float(box.x2), float(box.y1)),
        (cx, float(box.y1) + (box.y2 - box.y1) * 0.25),
        (float(box.x1) + (box.x2 - box.x1) * 0.25, cy),
        (float(box.x2) - (box.x2 - box.x1) * 0.25, cy),
    ]

    bx1 = max(0, min(width - 1, int(box.x1)))
    by1 = max(0, min(height - 1, int(box.y1)))
    bx2 = max(bx1 + 1, min(width, int(box.x2)))
    by2 = max(by1 + 1, min(height, int(box.y2)))

    best_in_sofa = False
    best_in_range = False
    matched_name = ""

    for z in zones:
        pts = z.get("points") or []
        if len(pts) < 3:
            continue
        poly = polygon_to_pixels(pts, width, height)
        if len(poly) < 3:
            continue
        z_name = str(z.get("name") or z.get("id") or "ספה")

        for pt in sample_points:
            dist = cv2.pointPolygonTest(poly, pt, True)
            if dist >= 0:
                return True, True, z_name
            if -dist <= margin_px:
                best_in_range = True
                matched_name = z_name

        # Also check if any polygon vertex falls inside the dog bounding box
        # (e.g. close-up dog whose box encloses a smaller green zone).
        for px, py in poly:
            if bx1 <= int(px) <= bx2 and by1 <= int(py) <= by2:
                return True, True, z_name

        # Exact raster overlap check between dog bounding box and sofa polygon
        if width > 0 and height > 0:
            z_mask = np.zeros((height, width), dtype=np.uint8)
            cv2.fillPoly(z_mask, [poly], 255)
            if np.any(z_mask[by1:by2, bx1:bx2]):
                return True, True, z_name

    return best_in_sofa, best_in_range, matched_name


class SofaDogDetector:
    """
    Smart local AI detector tuned specifically for Boyka (brindle Whippet) on/near sofas.
    Uses YOLOv8s (with automatic fallback to YOLOv8n -> motion-fallback), Whippet-aware
    COCO classes, a zoomed sofa-zone ROI second pass, and BoykaVisualMatcher confidence boosting.
    """

    def __init__(
        self,
        model_name: str = "yolov8s.pt",
        boyka_matcher: BoykaVisualMatcher | None = None,
    ) -> None:
        self.engine = "motion-fallback"
        self._model = None
        self.boyka_matcher = boyka_matcher or BoykaVisualMatcher()
        self._bg_sub = cv2.createBackgroundSubtractorMOG2(history=300, varThreshold=40, detectShadows=True)
        self._warmup_frames = 0

        try:
            from ultralytics import YOLO  # type: ignore

            for candidate in (model_name, "yolov8n.pt"):
                try:
                    logger.info("Loading YOLOv8 model %s...", candidate)
                    self._model = YOLO(candidate)
                    self.engine = Path(candidate).stem
                    logger.info("%s AI detector ready!", self.engine)
                    break
                except Exception as inner_exc:
                    logger.warning("Could not load %s (%s), trying next fallback...", candidate, inner_exc)
        except Exception as exc:
            logger.warning("Ultralytics YOLO unavailable (%s) — using motion-fallback detector", exc)

    def analyze(self, frame_bgr: np.ndarray, cfg: BrainConfig) -> AnalysisResult:
        h, w = frame_bgr.shape[:2]
        result = AnalysisResult(engine=self.engine)

        if self._model is not None:
            return self._analyze_yolo(frame_bgr, w, h, cfg, result)
        return self._analyze_motion_fallback(frame_bgr, w, h, cfg, result)

    def _collect_yolo_candidates(
        self,
        img_bgr: np.ndarray,
        watch_classes: list[int],
        raw_conf: float,
        offset_x: int = 0,
        offset_y: int = 0,
    ) -> list[tuple[int, float, int, int, int, int]]:
        preds = self._model.predict(
            img_bgr,
            conf=raw_conf,
            classes=watch_classes,
            imgsz=640,
            verbose=False,
        )
        out: list[tuple[int, float, int, int, int, int]] = []
        if not preds or preds[0].boxes is None:
            return out
        for b in preds[0].boxes:
            cls_id = int(b.cls[0].item())
            conf = float(b.conf[0].item())
            x1, y1, x2, y2 = [int(v) for v in b.xyxy[0].tolist()]
            out.append((cls_id, conf, x1 + offset_x, y1 + offset_y, x2 + offset_x, y2 + offset_y))
        return out

    def _analyze_yolo(
        self, frame_bgr: np.ndarray, w: int, h: int, cfg: BrainConfig, result: AnalysisResult
    ) -> AnalysisResult:
        dog_classes = {COCO_DOG}
        if cfg.include_cat_class:
            dog_classes |= COCO_WHIPPET_LOOKALIKES
        watch_classes = sorted(dog_classes | {COCO_PERSON})

        visual_boost_on = bool(getattr(cfg, "boyka_visual_boost", True))
        raw_conf = max(0.12, cfg.confidence_threshold - 0.10) if visual_boost_on else cfg.confidence_threshold

        # Pass 1: full frame
        candidates = self._collect_yolo_candidates(frame_bgr, watch_classes, raw_conf)

        # Pass 2: zoomed Sofa-Zone ROI crop (massively improves distant/curled Whippet recall)
        if visual_boost_on and cfg.sofa_zones:
            roi = _sofa_roi_bounds(cfg.sofa_zones, w, h)
            if roi is not None:
                rx1, ry1, rx2, ry2 = roi
                crop = frame_bgr[ry1:ry2, rx1:rx2]
                if crop.size > 0:
                    candidates.extend(
                        self._collect_yolo_candidates(crop, watch_classes, raw_conf, offset_x=rx1, offset_y=ry1)
                    )

        # Sort highest confidence first & deduplicate overlapping boxes from pass 1 + pass 2
        candidates.sort(key=lambda c: c[1], reverse=True)
        kept: list[tuple[int, float, int, int, int, int]] = []
        for cand in candidates:
            cls_id, conf, x1, y1, x2, y2 = cand
            is_person = cls_id == COCO_PERSON
            dup = False
            for k in kept:
                if (k[0] == COCO_PERSON) == is_person and _box_iou((x1, y1, x2, y2), (k[2], k[3], k[4], k[5])) > 0.45:
                    dup = True
                    break
            if not dup:
                kept.append(cand)

        for cls_id, conf, x1, y1, x2, y2 in kept:
            cx1, cy1 = max(0, x1), max(0, y1)
            cx2, cy2 = min(w, x2), min(h, y2)

            if cls_id == COCO_PERSON:
                if conf >= max(0.32, cfg.confidence_threshold):
                    result.human_detected = True
                    result.boxes.append(
                        DetectionBox(label="person", class_id=cls_id, confidence=conf, x1=cx1, y1=cy1, x2=cx2, y2=cy2)
                    )
            elif cls_id in dog_classes:
                boyka_sim = 0.0
                eff_conf = conf
                if visual_boost_on and self.boyka_matcher is not None and cx2 > cx1 and cy2 > cy1:
                    crop = frame_bgr[cy1:cy2, cx1:cx2]
                    boyka_sim = self.boyka_matcher.score_crop(crop)
                    if boyka_sim >= 0.48:
                        eff_conf = min(0.99, conf + 0.16 * boyka_sim)

                if eff_conf < cfg.confidence_threshold:
                    continue

                result.dog_detected = True
                result.max_confidence = max(result.max_confidence, eff_conf)
                det = DetectionBox(
                    label="dog",
                    class_id=cls_id,
                    confidence=eff_conf,
                    x1=cx1,
                    y1=cy1,
                    x2=cx2,
                    y2=cy2,
                    boyka_score=boyka_sim,
                )
                in_sofa, in_range, z_name = check_box_against_zones(
                    det, cfg.sofa_zones, w, h, cfg.approach_margin_pct
                )
                det.in_sofa_zone = in_sofa
                det.in_approach_range = in_range
                det.zone_name = z_name
                if in_sofa or in_range:
                    result.dog_in_violation = True
                    result.violating_zone = z_name
                result.boxes.append(det)

        return result

    def _analyze_motion_fallback(
        self, frame_bgr: np.ndarray, w: int, h: int, cfg: BrainConfig, result: AnalysisResult
    ) -> AnalysisResult:
        fg = self._bg_sub.apply(frame_bgr)
        self._warmup_frames += 1
        if self._warmup_frames < 6:
            return result

        # Remove shadows (127) and noise
        _, mask = cv2.threshold(fg, 200, 255, cv2.THRESH_BINARY)
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
        mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, kernel)
        mask = cv2.morphologyEx(mask, cv2.MORPH_DILATE, kernel, iterations=2)

        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        min_area = (w * h) * 0.012
        frame_trigger = str(getattr(cfg, "deterrent_trigger", "sofa")) == "frame"
        for cnt in contours:
            area = cv2.contourArea(cnt)
            if area < min_area:
                continue
            x, y, bw, bh = cv2.boundingRect(cnt)
            conf = min(0.95, max(0.35, area / (w * h * 0.15)))
            det = DetectionBox(label="motion", class_id=COCO_DOG, confidence=conf, x1=x, y1=y, x2=x + bw, y2=y + bh)
            in_sofa, in_range, z_name = check_box_against_zones(
                det, cfg.sofa_zones, w, h, cfg.approach_margin_pct
            )
            det.in_sofa_zone = in_sofa
            det.in_approach_range = in_range
            det.zone_name = z_name
            if in_sofa or in_range or frame_trigger:
                result.dog_detected = True
                result.max_confidence = max(result.max_confidence, conf)
                if in_sofa or in_range:
                    result.dog_in_violation = True
                    result.violating_zone = z_name
                result.boxes.append(det)
        return result


def draw_ai_overlay(
    frame_bgr: np.ndarray,
    cfg: BrainConfig,
    analysis: AnalysisResult | None,
    deterrent_active: bool,
) -> np.ndarray:
    out = frame_bgr.copy()
    h, w = out.shape[:2]
    margin_px = int((cfg.approach_margin_pct / 100.0) * min(w, h))

    # Draw sofa zones & approach buffer halo
    overlay = out.copy()
    for z in cfg.sofa_zones:
        pts = z.get("points") or []
        if len(pts) < 3:
            continue
        poly = polygon_to_pixels(pts, w, h)
        if len(poly) < 3:
            continue

        # Approach range halo via dilated mask contour
        if margin_px > 2:
            z_mask = np.zeros((h, w), dtype=np.uint8)
            cv2.fillPoly(z_mask, [poly], 255)
            k_size = max(3, margin_px * 2 + 1)
            kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (k_size, k_size))
            dilated = cv2.dilate(z_mask, kernel)
            halo_cnts, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            halo_color = (0, 80, 255) if deterrent_active else (0, 210, 255)
            cv2.drawContours(out, halo_cnts, -1, halo_color, 2, cv2.LINE_AA)

        fill_color = (40, 40, 235) if deterrent_active else (80, 210, 80)
        border_color = (60, 60, 255) if deterrent_active else (80, 240, 120)
        cv2.fillPoly(overlay, [poly], fill_color)
        cv2.polylines(out, [poly], True, border_color, 3, cv2.LINE_AA)

    cv2.addWeighted(overlay, 0.22, out, 0.78, 0, out)

    # Draw detections
    frame_trigger = str(getattr(cfg, "deterrent_trigger", "sofa")) == "frame"
    if analysis:
        for b in analysis.boxes:
            if b.label == "person":
                color = (240, 180, 60)
                tag = f"Person {int(b.confidence * 100)}%"
            elif b.in_sofa_zone or b.in_approach_range or frame_trigger:
                color = (40, 40, 255)
                tag = f"BOYKA ALERT! {int(b.confidence * 100)}%"
            else:
                color = (80, 235, 130)
                tag = f"Boyka {int(b.confidence * 100)}%"

            cv2.rectangle(out, (b.x1, b.y1), (b.x2, b.y2), color, 3)
            cv2.putText(
                out,
                tag,
                (b.x1, max(22, b.y1 - 8)),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.62,
                color,
                2,
                cv2.LINE_AA,
            )

    if deterrent_active:
        cv2.rectangle(out, (0, 0), (w - 1, h - 1), (40, 40, 255), 6)

    return out


@dataclass
class DeterrentAction:
    kind: str  # "none" | "play" | "stop"
    recording: dict[str, Any] | None = None
    reason: str = ""
    violation_started: bool = False
    violation_ended: bool = False
    duration_sec: float = 0.0


def build_entry_playlist(
    cfg: BrainConfig, enabled_recordings: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    """Recordings for one dog entry, in the order the chosen mode needs."""
    mode = str(getattr(cfg, "entry_mode", "sequence") or "sequence")
    if not enabled_recordings or mode == "off":
        return []

    chosen_id = str(getattr(cfg, "entry_clip_id", "") or "").strip()
    start = next(
        (i for i, r in enumerate(enabled_recordings) if str(r.get("id", "")) == chosen_id), None
    )
    ordered = enabled_recordings if start is None else enabled_recordings[start:] + enabled_recordings[:start]

    if mode in ("once", "loop"):
        return ordered[:1]
    if mode == "sequence":
        try:
            length = int(getattr(cfg, "entry_sequence_len", 3))
        except (TypeError, ValueError):
            length = 3
        return ordered[: max(1, min(length, len(ordered)))]
    return ordered


class DeterrentStateMachine:
    """
    Deterministic state machine governing Boyka-on-Sofa deterrence:
    - Confirms entry for `enter_confirm_sec` before blasting recordings.
    - Loops through enabled recordings in order with `recording_gap_sec` between clips.
    - Stops IMMEDIATELY when:
      1) Boyka leaves sofa + approach range for `exit_confirm_sec`, OR
      2) Aviv/Yuli disable `auto_deterrent_enabled` from their phone, OR
      3) Aviv/Yuli start Live Talk-Back (pauses auto-recordings so voices never clash), OR
      4) A human is visible and `ignore_when_human_present` is enabled.
    """

    def __init__(self) -> None:
        self.state: str = "IDLE"  # IDLE | CONFIRMING | ACTIVE
        self.entry_seen_since: float | None = None
        self.last_violation_seen_at: float | None = None
        self.clear_seen_since: float | None = None
        self.violation_started_at: float | None = None
        self.seq_index: int = 0
        self.is_playing: bool = False
        self.current_recording_id: str | None = None
        self.last_play_finished_at: float = 0.0
        self.last_play_started_at: float = 0.0
        self.talk_back_active: bool = False
        self.violating_zone: str = ""
        self.played_in_entry: int = 0
        self.last_suppressed_reason: str = ""
        self.last_auto_trigger_at: float = 0.0
        self.last_auto_trigger_name: str = ""

    def notify_playback_finished(self, now: float | None = None) -> None:
        ts = now if now is not None else time.time()
        self.is_playing = False
        self.current_recording_id = None
        self.last_play_finished_at = ts

    def force_stop(self) -> DeterrentAction:
        was_active = self.state == "ACTIVE" or self.is_playing
        dur = (time.time() - self.violation_started_at) if self.violation_started_at else 0.0
        self.state = "IDLE"
        self.entry_seen_since = None
        self.last_violation_seen_at = None
        self.clear_seen_since = None
        self.violation_started_at = None
        self.is_playing = False
        self.current_recording_id = None
        self.seq_index = 0
        self.played_in_entry = 0
        self.last_suppressed_reason = ""
        if was_active:
            return DeterrentAction(kind="stop", reason="manual-stop", violation_ended=True, duration_sec=dur)
        return DeterrentAction(kind="none")

    def tick(
        self,
        analysis: AnalysisResult,
        cfg: BrainConfig,
        enabled_recordings: list[dict[str, Any]],
        now: float | None = None,
    ) -> DeterrentAction:
        ts = now if now is not None else time.time()

        # Safety timeout if tablet never sent playback-finished ack (e.g. >12s clip)
        if self.is_playing and (ts - self.last_play_started_at) > 12.0:
            self.is_playing = False
            self.current_recording_id = None
            self.last_play_finished_at = ts

        # 1. Master switch OFF or human present or live talk-back active -> stop immediately!
        suppressed_reason = ""
        if not cfg.auto_deterrent_enabled:
            suppressed_reason = "auto-disabled"
        elif str(getattr(cfg, "entry_mode", "sequence")) == "off":
            suppressed_reason = "entry-off"
        elif self.talk_back_active:
            suppressed_reason = "talk-back-active"
        elif cfg.ignore_when_human_present and analysis.human_detected:
            suppressed_reason = "human-present"
        elif (
            float(getattr(cfg, "deterrent_min_confidence", 0.0) or 0.0) > 0.0
            and analysis.max_confidence < float(cfg.deterrent_min_confidence)
        ):
            # Detection/recording keep working at the normal bar; only the
            # SOUND is gated. A cream sofa cushion reached 0.63 as "dog" on
            # 2026-12-28 - under the deployed 0.75 bar it stays silent.
            suppressed_reason = "low-confidence"
        elif not enabled_recordings:
            suppressed_reason = "no-enabled-recordings"
        self.last_suppressed_reason = suppressed_reason

        if suppressed_reason:
            was_active = self.state == "ACTIVE" or self.is_playing
            dur = (ts - self.violation_started_at) if self.violation_started_at else 0.0
            self.state = "IDLE"
            self.entry_seen_since = None
            self.last_violation_seen_at = None
            self.clear_seen_since = None
            self.violation_started_at = None
            self.is_playing = False
            self.current_recording_id = None
            self.seq_index = 0
            self.played_in_entry = 0
            if was_active:
                return DeterrentAction(
                    kind="stop", reason=suppressed_reason, violation_ended=True, duration_sec=dur
                )
            return DeterrentAction(kind="none")

        # 2. Violation observed right now
        # "frame" trigger fires on any dog anywhere in the picture; "sofa" only near a sofa.
        is_frame_trigger = str(getattr(cfg, "deterrent_trigger", "sofa")) == "frame"
        violation_now = analysis.dog_in_violation or (is_frame_trigger and analysis.dog_detected)
        if violation_now:
            self.last_violation_seen_at = ts
            self.clear_seen_since = None
            self.violating_zone = analysis.violating_zone or ("הפריים" if is_frame_trigger else self.violating_zone or "הספה")

            if self.state == "IDLE":
                self.state = "CONFIRMING"
                self.entry_seen_since = ts
                return DeterrentAction(kind="none")

            if self.state == "CONFIRMING":
                if self.entry_seen_since is not None and (ts - self.entry_seen_since) >= cfg.enter_confirm_sec:
                    self.state = "ACTIVE"
                    self.violation_started_at = ts
                    self.seq_index = 0
                    self.played_in_entry = 0
                    return self._play_next(cfg, enabled_recordings, ts, violation_started=True)
                return DeterrentAction(kind="none")

            if self.state == "ACTIVE":
                return self._advance(cfg, enabled_recordings, ts)

        # 3. No violation in this specific frame
        if self.state == "CONFIRMING":
            # Tolerate up to 1.0s of single-frame blur/flicker during jump onto sofa
            # instead of immediately resetting CONFIRMING -> IDLE!
            if self.last_violation_seen_at is not None and (ts - self.last_violation_seen_at) < 1.0:
                return DeterrentAction(kind="none")
            self.state = "IDLE"
            self.entry_seen_since = None
            self.last_violation_seen_at = None
            return DeterrentAction(kind="none")

        self.entry_seen_since = None

        if self.state == "ACTIVE":
            if self.clear_seen_since is None:
                self.clear_seen_since = ts
            if (ts - self.clear_seen_since) >= cfg.exit_confirm_sec:
                dur = (ts - self.violation_started_at) if self.violation_started_at else 0.0
                self.state = "IDLE"
                self.clear_seen_since = None
                self.violation_started_at = None
                self.last_violation_seen_at = None
                self.is_playing = False
                self.current_recording_id = None
                self.seq_index = 0
                self.played_in_entry = 0
                return DeterrentAction(
                    kind="stop", reason="boyka-left-sofa", violation_ended=True, duration_sec=dur
                )
            # Still within exit grace window — keep playing if the mode asks for it
            return self._advance(cfg, enabled_recordings, ts)

        return DeterrentAction(kind="none")

    def _advance(
        self, cfg: BrainConfig, enabled_recordings: list[dict[str, Any]], ts: float
    ) -> DeterrentAction:
        """Plays the next clip when the current one ended and the pause passed."""
        if self.is_playing or (ts - self.last_play_finished_at) < cfg.recording_gap_sec:
            return DeterrentAction(kind="none")
        # "once" plays one clip per entry and then stays quiet until the dog leaves.
        if str(getattr(cfg, "entry_mode", "sequence")) == "once" and self.played_in_entry >= 1:
            return DeterrentAction(kind="none")
        return self._play_next(cfg, enabled_recordings, ts, violation_started=False)

    def _play_next(
        self,
        cfg: BrainConfig,
        enabled_recordings: list[dict[str, Any]],
        ts: float,
        violation_started: bool,
    ) -> DeterrentAction:
        playlist = build_entry_playlist(cfg, enabled_recordings)
        if not playlist:
            return DeterrentAction(kind="none", violation_started=violation_started)
        rec = playlist[self.seq_index % len(playlist)]
        self.seq_index = (self.seq_index + 1) % len(playlist)
        self.played_in_entry += 1
        self.is_playing = True
        self.current_recording_id = str(rec.get("id", ""))
        self.last_play_started_at = ts
        self.last_auto_trigger_at = ts
        self.last_auto_trigger_name = str(rec.get("name", ""))
        return DeterrentAction(
            kind="play",
            recording=rec,
            reason="boyka-on-sofa",
            violation_started=violation_started,
        )
