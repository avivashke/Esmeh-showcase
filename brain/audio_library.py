from __future__ import annotations

import math
import re
import struct
import time
import wave
from pathlib import Path
from typing import Any

from .config import BrainConfig, RECORDINGS_DIR, ensure_dirs, save_config


def _write_wav(path: Path, samples: list[float], sample_rate: int = 22050) -> None:
    with wave.open(str(path), "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        packed = bytearray()
        for s in samples:
            clamped = max(-1.0, min(1.0, s))
            packed.extend(struct.pack("<h", int(clamped * 32767)))
        wf.writeframes(bytes(packed))


def _generate_attention_whistle(path: Path) -> None:
    """Generates a crisp attention double-whistle / chirp WAV for immediate out-of-the-box testing."""
    sr = 22050
    samples: list[float] = []
    # 3 crisp descending attention chirps
    for burst in range(3):
        dur = 0.24
        n = int(sr * dur)
        for i in range(n):
            t = i / sr
            freq = 1650.0 - 550.0 * (i / n)
            env = math.sin(math.pi * (i / n))
            val = 0.85 * env * (0.7 * math.sin(2 * math.pi * freq * t) + 0.3 * math.sin(4 * math.pi * freq * t))
            samples.append(val)
        # 140ms pause
        samples.extend([0.0] * int(sr * 0.14))
    _write_wav(path, samples, sr)


def _generate_firm_buzzer(path: Path) -> None:
    """Generates a firm, unmistakable double attention tone WAV."""
    sr = 22050
    samples: list[float] = []
    for _ in range(2):
        dur = 0.32
        n = int(sr * dur)
        for i in range(n):
            t = i / sr
            env = min(1.0, i / 400.0) * min(1.0, (n - i) / 400.0)
            val = 0.85 * env * (0.65 * math.sin(2 * math.pi * 620.0 * t) + 0.35 * math.sin(2 * math.pi * 930.0 * t))
            samples.append(val)
        samples.extend([0.0] * int(sr * 0.18))
    _write_wav(path, samples, sr)


def ensure_builtin_recordings(cfg: BrainConfig, recordings_dir: Path = RECORDINGS_DIR) -> None:
    ensure_dirs()
    recordings_dir.mkdir(parents=True, exist_ok=True)

    whistle_file = recordings_dir / "builtin_whistle.wav"
    buzzer_file = recordings_dir / "builtin_firm_tone.wav"
    if not whistle_file.exists():
        _generate_attention_whistle(whistle_file)
    if not buzzer_file.exists():
        _generate_firm_buzzer(buzzer_file)

    existing_ids = {r.get("id") for r in cfg.recordings}
    changed = False

    # Prune recordings whose files no longer exist
    pruned = [r for r in cfg.recordings if (recordings_dir / r.get("filename", "")).exists()]
    if len(pruned) != len(cfg.recordings):
        cfg.recordings = pruned
        existing_ids = {r.get("id") for r in cfg.recordings}
        changed = True

    if not cfg.recordings:
        cfg.recordings = [
            {
                "id": "builtin-whistle",
                "name": "צליל קריאה חד (ברירת מחדל)",
                "filename": "builtin_whistle.wav",
                "enabled": True,
                "builtin": True,
            },
            {
                "id": "builtin-firm-tone",
                "name": "צליל אזהרה תקיף (ברירת מחדל)",
                "filename": "builtin_firm_tone.wav",
                "enabled": True,
                "builtin": True,
            },
        ]
        changed = True
    elif "builtin-whistle" not in existing_ids and len(cfg.recordings) == 0:
        changed = True

    if changed:
        save_config(cfg)


def add_recording(
    cfg: BrainConfig,
    name: str,
    original_filename: str,
    content: bytes,
    recordings_dir: Path = RECORDINGS_DIR,
) -> dict[str, Any]:
    ensure_dirs()
    recordings_dir.mkdir(parents=True, exist_ok=True)

    ext = Path(original_filename or "clip.webm").suffix.lower()
    if ext not in (".webm", ".wav", ".mp3", ".ogg", ".m4a", ".mp4", ".aac"):
        ext = ".webm"

    rec_id = f"rec-{int(time.time() * 1000)}"
    safe_slug = re.sub(r"[^a-zA-Z0-9_-]", "", rec_id)
    filename = f"{safe_slug}{ext}"
    (recordings_dir / filename).write_bytes(content)

    item = {
        "id": rec_id,
        "name": (name or "הקלטה חדשה").strip()[:60],
        "filename": filename,
        "enabled": True,
        "builtin": False,
    }
    # Place newly recorded voice commands at the TOP of the sequence so Boyka hears Aviv/Yuli first!
    cfg.recordings.insert(0, item)
    save_config(cfg)
    return item


def get_enabled_sequence(cfg: BrainConfig) -> list[dict[str, Any]]:
    return [r for r in cfg.recordings if r.get("enabled", True)]


def delete_recording(
    cfg: BrainConfig, rec_id: str, recordings_dir: Path = RECORDINGS_DIR
) -> bool:
    target = next((r for r in cfg.recordings if r.get("id") == rec_id), None)
    if not target:
        return False
    cfg.recordings = [r for r in cfg.recordings if r.get("id") != rec_id]
    file_path = recordings_dir / target.get("filename", "")
    if file_path.exists() and not target.get("builtin"):
        try:
            file_path.unlink()
        except OSError:
            pass
    save_config(cfg)
    return True
