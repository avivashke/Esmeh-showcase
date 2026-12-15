from __future__ import annotations

import json
import logging
import re
import threading
import time
from pathlib import Path
from typing import Any

import cv2
import numpy as np

from .config import DATA_DIR

logger = logging.getLogger("esmeh.boyka_matcher")

# Calibrated Brindle-Whippet H-S (12x8) histogram prior derived from Boyka's real coat
# (white/cream head & chest + warm fawn/grey brindle tiger-striped body; zero image bytes stored).
CALIBRATED_BOYKA_HS_PRIOR = np.array(
    [
        0.01970, 0.03463, 0.05033, 0.02915, 0.01859, 0.01453, 0.02989, 0.04153,
        0.02639, 0.12574, 0.31132, 0.25212, 0.02356, 0.00396, 0.00114, 0.00338,
        0.00100, 0.00064, 0.00042, 0.00017, 0.00017, 0.00018, 0.00006, 0.00254,
        0.00004, 0.00010, 0.00003, 0.00003, 0.00002, 0.00000, 0.00000, 0.00005,
        0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00000, 0.00019,
        0.00023, 0.00012, 0.00010, 0.00002, 0.00003, 0.00002, 0.00000, 0.00003,
        0.00003, 0.00009, 0.00013, 0.00004, 0.00006, 0.00002, 0.00001, 0.00001,
        0.00011, 0.00029, 0.00018, 0.00013, 0.00009, 0.00001, 0.00001, 0.00003,
        0.00025, 0.00044, 0.00018, 0.00004, 0.00003, 0.00004, 0.00000, 0.00024,
        0.00003, 0.00009, 0.00005, 0.00005, 0.00002, 0.00000, 0.00000, 0.00001,
        0.00000, 0.00002, 0.00001, 0.00001, 0.00000, 0.00000, 0.00000, 0.00000,
        0.00086, 0.00217, 0.00159, 0.00013, 0.00009, 0.00007, 0.00002, 0.00015,
    ],
    dtype=np.float32,
).reshape((12, 8))
CALIBRATED_BOYKA_HS_PRIOR /= float(CALIBRATED_BOYKA_HS_PRIOR.sum() + 1e-9)

CALIBRATED_BOYKA_TEXTURE_TARGET = 2200.0  # Brindle stripe Laplacian variance baseline


def decode_image_bytes(raw_bytes: bytes) -> np.ndarray | None:
    """Decodes JPEG/PNG/WEBP (and HEIC/HEIF when pillow-heif is installed) to BGR."""
    arr = np.frombuffer(raw_bytes, dtype=np.uint8)
    bgr = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if bgr is not None:
        return bgr
    try:
        import io
        from PIL import Image  # type: ignore

        try:
            import pillow_heif  # type: ignore

            pillow_heif.register_heif_opener()
        except Exception:
            pass
        im = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        rgb = np.array(im, dtype=np.uint8)
        return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except Exception:
        return None


def compute_hs_histogram(bgr: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([hsv], [0, 1], None, [12, 8], [0, 180, 0, 256]).astype(np.float32)
    total = float(hist.sum())
    if total > 0:
        hist /= total
    return hist


def compute_texture_score(bgr: np.ndarray) -> float:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    gray = cv2.resize(gray, (96, 96), interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


class BoykaVisualMatcher:
    """
    Visual appearance booster calibrated specifically for Boyka (white/fawn brindle Whippet),
    plus support for uploading additional reference photos from Google Photos / phone gallery
    or capturing live sofa frames into brain/data/boyka_refs/ (gitignored).
    """

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else DATA_DIR
        self.refs_dir = self.data_dir / "boyka_refs"
        self.profile_path = self.data_dir / "boyka_profile.json"
        self.refs_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._hists: list[np.ndarray] = [CALIBRATED_BOYKA_HS_PRIOR.copy()]
        self._texture_target: float = CALIBRATED_BOYKA_TEXTURE_TARGET
        self._photo_meta: list[dict[str, Any]] = []
        self.rebuild_profile()

    def _safe_filename(self, name: str) -> str:
        clean = re.sub(r"[^a-zA-Z0-9._-]", "_", Path(name).name)
        if not clean:
            clean = f"boyka_{int(time.time())}.jpg"
        return clean[:80]

    def rebuild_profile(self) -> None:
        with self._lock:
            hists = [CALIBRATED_BOYKA_HS_PRIOR.copy()]
            textures = [CALIBRATED_BOYKA_TEXTURE_TARGET]
            photos: list[dict[str, Any]] = []

            for p in sorted(self.refs_dir.glob("*.jpg")):
                try:
                    img = cv2.imread(str(p))
                    if img is None or img.size == 0:
                        continue
                    # Focus on the center 75% of reference photos (where the dog typically sits)
                    h, w = img.shape[:2]
                    crop = img[int(h * 0.12) : int(h * 0.88), int(w * 0.12) : int(w * 0.88)]
                    if crop.size == 0:
                        crop = img
                    hists.append(compute_hs_histogram(crop))
                    textures.append(compute_texture_score(crop))
                    stat = p.stat()
                    photos.append(
                        {
                            "filename": p.name,
                            "size_kb": max(1, int(stat.st_size // 1024)),
                            "created_at": stat.st_mtime,
                        }
                    )
                except Exception as exc:
                    logger.warning("Skipping invalid Boyka ref %s: %s", p.name, exc)

            self._hists = hists
            self._texture_target = float(np.mean(textures))
            self._photo_meta = sorted(photos, key=lambda x: x["created_at"], reverse=True)
            try:
                self.profile_path.write_text(
                    json.dumps(
                        {
                            "updated_at": time.time(),
                            "custom_photos_count": len(self._photo_meta),
                            "texture_target": round(self._texture_target, 1),
                        },
                        indent=2,
                    ),
                    encoding="utf-8",
                )
            except Exception:
                pass

    def add_reference_photo(self, original_filename: str, raw_bytes: bytes) -> dict[str, Any]:
        bgr = decode_image_bytes(raw_bytes)
        if bgr is None or bgr.size == 0:
            raise ValueError("לא ניתן לקרוא את התמונה (נתמכים JPG / PNG / WEBP / HEIC)")
        h, w = bgr.shape[:2]
        max_dim = 720
        if max(h, w) > max_dim:
            scale = max_dim / float(max(h, w))
            bgr = cv2.resize(bgr, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)

        stem = Path(self._safe_filename(original_filename)).stem
        out_name = f"boyka_{int(time.time() * 1000)}_{stem[:30]}.jpg"
        out_path = self.refs_dir / out_name
        ok, buf = cv2.imencode(".jpg", bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 86])
        if not ok:
            raise ValueError("שגיאה בקידוד התמונה")
        out_path.write_bytes(buf.tobytes())
        self.rebuild_profile()
        return {
            "filename": out_name,
            "size_kb": max(1, len(buf) // 1024),
            "created_at": time.time(),
        }

    def delete_reference_photo(self, filename: str) -> bool:
        if not filename or "/" in filename or "\\" in filename or ".." in filename:
            return False
        base = self.refs_dir.resolve()
        target = (base / filename).resolve()
        if not target.is_relative_to(base) or not target.is_file():
            return False
        target.unlink()
        self.rebuild_profile()
        return True

    def get_summary(self) -> dict[str, Any]:
        with self._lock:
            return {
                "calibrated_brindle_whippet_prior": True,
                "custom_photos_count": len(self._photo_meta),
                "total_signatures": len(self._hists),
                "photos": list(self._photo_meta),
            }

    def score_crop(self, bgr_crop: np.ndarray) -> float:
        """
        Returns similarity score in [0.0, 1.0] indicating how closely a candidate crop
        matches Boyka's white/fawn brindle Whippet coat & uploaded reference photos.
        """
        if bgr_crop is None or bgr_crop.size == 0:
            return 0.0
        ch, cw = bgr_crop.shape[:2]
        if ch < 16 or cw < 16:
            return 0.0

        crop_hist = compute_hs_histogram(bgr_crop)
        with self._lock:
            hists = list(self._hists)
            tex_target = self._texture_target

        best_color_sim = 0.0
        for ref_hist in hists:
            # Bhattacharyya distance in [0, 1] where 0 = identical
            dist = float(cv2.compareHist(crop_hist, ref_hist, cv2.HISTCMP_BHATTACHARYYA))
            sim = max(0.0, min(1.0, 1.0 - dist))
            if sim > best_color_sim:
                best_color_sim = sim

        # Brindle coat texture bonus (moderate-to-high micro-contrast vs flat solid pillow/wall)
        tex = compute_texture_score(bgr_crop)
        if tex < 35.0:
            tex_sim = 0.1  # Flat uniform surface (wall/blank cushion)
        else:
            ratio = min(tex, tex_target) / max(tex, tex_target, 1.0)
            tex_sim = max(0.25, min(1.0, 0.35 + 0.65 * (ratio**0.35)))

        return round(0.75 * best_color_sim + 0.25 * tex_sim, 3)
