from __future__ import annotations

import json
import logging
import shutil
import subprocess
import threading
import time
from collections import deque
from datetime import datetime
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .config import BrainConfig, CLIPS_DIR, ensure_dirs
from .detector import polygon_to_pixels
from .gdrive_sync import GoogleDriveSync

logger = logging.getLogger("esmeh.recorder")

CLIPS_INDEX_PATH = CLIPS_DIR / "index.json"


def detect_motion_masks(
    prev_gray: np.ndarray | None,
    frame_bgr: np.ndarray,
    sofa_zones: list[dict[str, Any]] | None,
    sensitivity_pct: float,
) -> tuple[np.ndarray, bool, bool, float]:
    """
    Fast lightweight motion detector.
    Returns (current_gray, full_frame_motion, sofa_zone_motion, motion_pct).
    `sofa_zone_motion` lets the Tablet trigger its flashlight even in pitch darkness
    before YOLO has enough light to classify Boyka or Esmeh!
    """
    h, w = frame_bgr.shape[:2]
    small_w = 320
    small_h = max(1, int(h * (small_w / max(1, w))))
    small = cv2.resize(frame_bgr, (small_w, small_h))
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (11, 11), 0)

    if prev_gray is None or prev_gray.shape != gray.shape:
        return gray, False, False, 0.0

    diff = cv2.absdiff(prev_gray, gray)
    _, thresh = cv2.threshold(diff, 22, 255, cv2.THRESH_BINARY)
    thresh = cv2.dilate(thresh, None, iterations=2)

    changed_px = int(cv2.countNonZero(thresh))
    total_px = small_w * small_h
    motion_pct = (changed_px / max(1, total_px)) * 100.0
    has_motion = motion_pct >= sensitivity_pct

    sofa_motion = False
    if sofa_zones:
        zone_mask = np.zeros((small_h, small_w), dtype=np.uint8)
        for z in sofa_zones:
            pts = z.get("points") or []
            if len(pts) >= 3:
                poly = polygon_to_pixels(pts, small_w, small_h)
                if len(poly) >= 3:
                    cv2.fillPoly(zone_mask, [poly], 255)
        zone_px = int(cv2.countNonZero(zone_mask))
        if zone_px > 0:
            overlap = cv2.bitwise_and(thresh, zone_mask)
            zone_changed = int(cv2.countNonZero(overlap))
            zone_pct = (zone_changed / zone_px) * 100.0
            # Slightly more sensitive inside the sofa zone so dark-room flash triggers fast!
            sofa_motion = zone_pct >= max(0.5, sensitivity_pct * 0.85)

    return gray, has_motion, sofa_motion, motion_pct


def compress_video_h264(raw_path: Path, final_path: Path) -> Path:
    """
    Re-encodes OpenCV MP4 into ultra-compact H.264 MP4 (CRF 30, faststart)
    if ffmpeg is installed — 5x–10x smaller and natively playable in Google Drive & iPhone!
    """
    if not shutil.which("ffmpeg"):
        if raw_path != final_path:
            shutil.move(str(raw_path), str(final_path))
        return final_path

    try:
        res = subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(raw_path),
                "-c:v",
                "libx264",
                "-preset",
                "veryfast",
                "-crf",
                "30",
                "-pix_fmt",
                "yuv420p",
                "-movflags",
                "+faststart",
                "-an",
                str(final_path),
            ],
            capture_output=True,
            timeout=90,
        )
        if res.returncode == 0 and final_path.exists() and final_path.stat().st_size > 1024:
            raw_path.unlink(missing_ok=True)
            return final_path
    except Exception as exc:
        logger.warning("ffmpeg compression failed, keeping raw mp4: %s", exc)

    if raw_path.exists():
        shutil.move(str(raw_path), str(final_path))
    return final_path


class CameraMotionRecorder:
    """Per-camera ring-buffered motion video recorder with background H.264 compression & Drive sync."""

    def __init__(self, cam_id: str, manager: "MotionRecordingManager") -> None:
        self.cam_id = cam_id
        self.manager = manager
        self.prev_gray: np.ndarray | None = None
        self.pre_buffer: deque[np.ndarray] = deque(maxlen=24)  # ~3s at 8 FPS
        self.recording: bool = False
        self.frames: list[np.ndarray] = []
        self.started_at: float = 0.0
        self.last_motion_at: float = 0.0
        self.reason: str = "motion"
        self.last_sample_at: float = 0.0
        self.last_sofa_motion: bool = False

    def feed_frame(
        self,
        frame_bgr: np.ndarray,
        cfg: BrainConfig,
        force_trigger: bool = False,
        trigger_reason: str = "motion",
        check_sofa_zones: bool = False,
        now: float | None = None,
    ) -> tuple[bool, bool]:
        """
        Feeds a camera frame (~4-8 FPS).
        Returns (is_recording, sofa_zone_motion_detected).
        """
        ts = now if now is not None else time.time()
        # Cap recording FPS to ~6 FPS for compact clips
        if ts - self.last_sample_at < 0.16:
            return self.recording, self.last_sofa_motion
        self.last_sample_at = ts

        zones = cfg.sofa_zones if check_sofa_zones else None
        self.prev_gray, has_motion, sofa_motion, _ = detect_motion_masks(
            self.prev_gray, frame_bgr, zones, cfg.motion_sensitivity_pct
        )
        self.last_sofa_motion = sofa_motion

        # Resize frame to compact 640px wide for small compressed MP4 clips
        h, w = frame_bgr.shape[:2]
        if w > 640:
            scale = 640.0 / w
            compact = cv2.resize(frame_bgr, (640, max(2, int(h * scale) // 2 * 2)))
        else:
            compact = cv2.resize(frame_bgr, (max(2, w // 2 * 2), max(2, h // 2 * 2)))

        enabled = cfg.motion_recording_enabled and (
            (self.cam_id == "gopro" and cfg.motion_record_gopro)
            or (self.cam_id == "tablet" and cfg.motion_record_tablet)
        )

        if not enabled:
            if self.recording:
                self._finalize(cfg, ts)
            self.pre_buffer.append(compact)
            return False, sofa_motion

        triggered = has_motion or sofa_motion or force_trigger
        if triggered:
            self.last_motion_at = ts
            if force_trigger:
                self.reason = trigger_reason
            elif sofa_motion:
                self.reason = "sofa_motion"

            if not self.recording:
                self.recording = True
                self.started_at = ts
                self.reason = trigger_reason if force_trigger else ("sofa_motion" if sofa_motion else "motion")
                self.frames = list(self.pre_buffer)
                self.frames.append(compact)
            else:
                self.frames.append(compact)
        elif self.recording:
            self.frames.append(compact)
            idle_sec = ts - self.last_motion_at
            total_sec = ts - self.started_at
            if idle_sec >= cfg.motion_post_sec or total_sec >= cfg.motion_max_clip_sec:
                self._finalize(cfg, ts)
        else:
            self.pre_buffer.append(compact)

        # Also split clips cleanly at max duration even under continuous motion
        if self.recording and (ts - self.started_at) >= cfg.motion_max_clip_sec:
            self._finalize(cfg, ts)

        return self.recording, sofa_motion

    def _finalize(self, cfg: BrainConfig, ts: float) -> None:
        frames = self.frames
        duration = max(1.0, ts - self.started_at)
        reason = self.reason
        self.recording = False
        self.frames = []
        self.started_at = 0.0
        if len(frames) < 4:
            return
        self.manager.save_clip_async(
            cam_id=self.cam_id,
            frames=frames,
            duration_sec=duration,
            reason=reason,
            cfg=cfg,
        )


class MotionRecordingManager:
    """Manages compressed MP4 clips for both cameras + background Google Drive sync."""

    def __init__(self, clips_dir: Path = CLIPS_DIR) -> None:
        ensure_dirs()
        self.clips_dir = clips_dir
        self.clips_dir.mkdir(parents=True, exist_ok=True)
        self.index_path = self.clips_dir / "index.json"
        self.gdrive = GoogleDriveSync()
        self._lock = threading.Lock()
        self.clips: list[dict[str, Any]] = self._load_index()
        self.recorders: dict[str, CameraMotionRecorder] = {
            "gopro": CameraMotionRecorder("gopro", self),
            "tablet": CameraMotionRecorder("tablet", self),
        }

    def _load_index(self) -> list[dict[str, Any]]:
        if not self.index_path.exists():
            return []
        try:
            items = json.loads(self.index_path.read_text(encoding="utf-8"))
            return [c for c in items if (self.clips_dir / c.get("filename", "")).exists()]
        except Exception:
            return []

    def _save_index(self) -> None:
        try:
            self.index_path.write_text(
                json.dumps(self.clips[:120], ensure_ascii=False, indent=2),
                encoding="utf-8",
            )
        except Exception:
            pass

    def list_clips(self) -> list[dict[str, Any]]:
        with self._lock:
            return list(self.clips)

    def delete_clip(self, filename: str) -> bool:
        with self._lock:
            target = next((c for c in self.clips if c.get("filename") == filename), None)
            if not target:
                return False
            self.clips = [c for c in self.clips if c.get("filename") != filename]
            (self.clips_dir / filename).unlink(missing_ok=True)
            self._save_index()
            return True

    def save_clip_async(
        self,
        cam_id: str,
        frames: list[np.ndarray],
        duration_sec: float,
        reason: str,
        cfg: BrainConfig,
    ) -> None:
        t = threading.Thread(
            target=self._encode_and_upload,
            args=(cam_id, frames, duration_sec, reason, cfg),
            daemon=True,
        )
        t.start()

    def _encode_and_upload(
        self,
        cam_id: str,
        frames: list[np.ndarray],
        duration_sec: float,
        reason: str,
        cfg: BrainConfig,
    ) -> None:
        try:
            stamp = datetime.now().strftime("%Y-%m-%d_%H-%M-%S")
            tag = "sofa" if "sofa" in reason else "motion"
            final_name = f"{stamp}_{cam_id}_{tag}.mp4"
            raw_path = self.clips_dir / f".raw_{final_name}"
            final_path = self.clips_dir / final_name

            h, w = frames[0].shape[:2]
            fps = max(4.0, min(10.0, len(frames) / max(1.0, duration_sec)))
            fourcc = cv2.VideoWriter_fourcc(*"mp4v")
            writer = cv2.VideoWriter(str(raw_path), fourcc, fps, (w, h))
            for f in frames:
                if f.shape[:2] != (h, w):
                    f = cv2.resize(f, (w, h))
                writer.write(f)
            writer.release()

            if not raw_path.exists() or raw_path.stat().st_size < 512:
                raw_path.unlink(missing_ok=True)
                return

            final_path = compress_video_h264(raw_path, final_path)
            size_kb = round(final_path.stat().st_size / 1024.0, 1)

            entry: dict[str, Any] = {
                "filename": final_path.name,
                "cam_id": cam_id,
                "reason": reason,
                "duration_sec": round(duration_sec, 1),
                "size_kb": size_kb,
                "timestamp": int(time.time() * 1000),
                "gdrive_status": "uploading" if cfg.gdrive_sync_enabled else "local_only",
                "gdrive_method": "",
            }

            with self._lock:
                self.clips.insert(0, entry)
                self.clips = self.clips[:120]
                self._save_index()

            if cfg.gdrive_sync_enabled:
                ok, method = self.gdrive.upload_clip(final_path, cfg)
                with self._lock:
                    entry["gdrive_status"] = "uploaded" if ok else "local_only"
                    entry["gdrive_method"] = method
                    self._save_index()

            self._prune_storage(cfg.max_local_clips_mb)
        except Exception as exc:
            logger.exception("Failed saving motion clip: %s", exc)

    def _prune_storage(self, max_mb: int) -> None:
        max_bytes = max(100, max_mb) * 1024 * 1024
        with self._lock:
            total = sum((self.clips_dir / c["filename"]).stat().st_size for c in self.clips if (self.clips_dir / c["filename"]).exists())
            while total > max_bytes and len(self.clips) > 5:
                oldest = self.clips.pop()
                p = self.clips_dir / oldest["filename"]
                if p.exists():
                    total -= p.stat().st_size
                    p.unlink(missing_ok=True)
            self._save_index()
