from __future__ import annotations

import json
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

DATA_DIR = Path(__file__).resolve().parent / "data"
RECORDINGS_DIR = DATA_DIR / "recordings"
CLIPS_DIR = DATA_DIR / "clips"
CONFIG_PATH = DATA_DIR / "config.json"

DEFAULT_GDRIVE_FOLDER_ID = ""
DEFAULT_GDRIVE_FOLDER_NAME = "Esmeh Recordings (Boyka & Esmeh)"


@dataclass
class SofaZone:
    id: str
    name: str
    # Normalized coordinates [x, y] in 0..1 range
    points: list[list[float]]


@dataclass
class RecordingItem:
    id: str
    name: str
    filename: str
    enabled: bool = True
    builtin: bool = False


@dataclass
class BrainConfig:
    sofa_camera: str = "tablet"  # "tablet" (near sofas with flash!) | "gopro"
    # "none" (off) | "auto" (external cameras only) | "0" | "1" | "gopro-usb" | udp/rtsp/http url
    gopro_source: str = "none"
    config_version: int = 2
    auto_deterrent_enabled: bool = True
    # Deterrent-only confidence bar: the state machine stays silent unless a
    # violation reaches this confidence. 0.0 = gate off (legacy behaviour).
    # The deployed config sets 0.75 after a sofa cushion scored 0.63 as "dog"
    # (2026-12-28) and kept triggering the deterrent.
    deterrent_min_confidence: float = 0.0
    ignore_when_human_present: bool = True
    include_cat_class: bool = True  # Helpful for curled-up / brindle Whippets!
    boyka_visual_boost: bool = True  # Brindle-Whippet visual profile + zoomed sofa ROI pass
    ai_model: str = "yolov8s.pt"  # "yolov8s.pt" (higher accuracy for Whippets) | "yolov8n.pt" (fastest)
    confidence_threshold: float = 0.22
    approach_margin_pct: float = 8.0  # 0..25% expansion around sofa polygon
    enter_confirm_sec: float = 0.6
    exit_confirm_sec: float = 2.5
    recording_gap_sec: float = 2.0
    # What plays when a dog comes into view:
    # "off" (no voice) | "once" (one clip, one time) | "sequence" (a few in a row)
    # | "loop" (the same clip again and again until the dog leaves)
    entry_mode: str = "sequence"
    entry_clip_id: str = ""  # "" = start from the first enabled recording
    entry_sequence_len: int = 3  # recordings in a row before the list repeats
    # "sofa" = dog on/near a sofa zone | "frame" = any dog anywhere in the picture
    deterrent_trigger: str = "sofa"
    tablet_volume_boost: float = 2.2  # 1.0..3.0 software gain on top of 100% tablet volume
    show_ai_overlay: bool = True
    # Alert from the tablet microphone when a child/dog cries or there is loud noise
    audio_alert_enabled: bool = True
    audio_alert_sensitivity: str = "medium"  # "low" | "medium" | "high"
    ntfy_topic: str = ""
    room_pin: str = ""
    dog_name: str = "בויקה / אסמה"

    # Tablet Flashlight / Torch. The AUTOMATIC flash was permanently disabled
    # at the owner's request (2026-12-27): the house light stays on, so the
    # auto flash served no purpose. These flags are forced to False in
    # update_config() and can no longer be switched on. Manual flash only.
    auto_flash_enabled: bool = False
    flash_on_sofa_motion: bool = False
    flash_hold_sec: float = 8.0
    flash_screen_fallback: bool = True  # Bright white screen fallback if tablet lacks rear LED

    # Compressed Motion Video Recording + Google Drive Auto-Sync
    motion_recording_enabled: bool = True
    motion_record_gopro: bool = True
    motion_record_tablet: bool = True
    motion_sensitivity_pct: float = 1.2  # % of frame pixels changed to trigger recording
    motion_pre_sec: float = 3.0
    motion_post_sec: float = 5.0
    motion_max_clip_sec: float = 45.0
    max_local_clips_mb: int = 1500
    gdrive_sync_enabled: bool = True
    gdrive_folder_id: str = DEFAULT_GDRIVE_FOLDER_ID
    gdrive_folder_name: str = DEFAULT_GDRIVE_FOLDER_NAME
    gdrive_local_sync_dir: str = ""  # Optional override for Google Drive Desktop folder path

    sofa_zones: list[dict[str, Any]] = field(
        default_factory=lambda: [
            {
                "id": "sofa-1",
                "name": "ספה ראשית",
                "points": [
                    [0.15, 0.42],
                    [0.85, 0.42],
                    [0.88, 0.88],
                    [0.12, 0.88],
                ],
            }
        ]
    )
    recordings: list[dict[str, Any]] = field(default_factory=list)


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    RECORDINGS_DIR.mkdir(parents=True, exist_ok=True)
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)


def load_config(path: Path = CONFIG_PATH) -> BrainConfig:
    ensure_dirs()
    if not path.exists():
        cfg = BrainConfig()
        save_config(cfg, path)
        return cfg
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        defaults = asdict(BrainConfig())
        merged = {**defaults, **raw}
        # Version 1 configs could point the room camera at the built-in laptop camera
        # (index "0"/"1" or "auto"). That picture was then shown as if it were the room.
        # One-time migration: the room camera starts OFF and the sofas use the tablet.
        # A real camera can be picked again on /brain-pc.
        changed = False
        try:
            # Read the version from the file itself, not from the defaults.
            version = int(raw.get("config_version", 1) or 1)
        except Exception:
            version = 1
        if version < 2:
            merged["gopro_source"] = "none"
            merged["sofa_camera"] = "tablet"
            merged["config_version"] = 2
            changed = True
        # A camera that is off cannot watch the sofas, so the tablet takes that job.
        if str(merged.get("gopro_source", "")).strip() in ("none", "", "off") and merged.get("sofa_camera") == "gopro":
            merged["sofa_camera"] = "tablet"
            changed = True
        cfg = BrainConfig(**{k: v for k, v in merged.items() if k in defaults})
        if changed:
            save_config(cfg, path)
        return cfg
    except Exception:
        cfg = BrainConfig()
        save_config(cfg, path)
        return cfg


def save_config(cfg: BrainConfig, path: Path = CONFIG_PATH) -> BrainConfig:
    ensure_dirs()
    path.write_text(json.dumps(asdict(cfg), ensure_ascii=False, indent=2), encoding="utf-8")
    return cfg


def update_config(
    cfg: BrainConfig,
    patch: dict[str, Any],
    path: Path = CONFIG_PATH,
    allow_deterrent_enable: bool = False,
) -> BrainConfig:
    valid_keys = set(asdict(BrainConfig()).keys())
    for k, v in patch.items():
        if k not in valid_keys:
            continue
        if k == "auto_deterrent_enabled" and bool(v) and not allow_deterrent_enable:
            # Only the dedicated deterrent toggle endpoint may switch the
            # deterrent ON. A generic config PATCH can turn it off but never
            # on: on 2026-12-27 a settings save carrying a stale full form
            # silently re-enabled it an hour after the owner turned it off,
            # and the sounds came back the next morning.
            continue
        if k in ("auto_flash_enabled", "flash_on_sofa_motion"):
            # Permanently disabled at the owner's request (2026-12-27) - the
            # automatic tablet flash can never be switched back on.
            v = False
        if k == "confidence_threshold":
            v = max(0.1, min(0.95, float(v)))
        elif k == "deterrent_min_confidence":
            v = max(0.0, min(0.99, float(v)))
        elif k == "approach_margin_pct":
            v = max(0.0, min(30.0, float(v)))
        elif k == "enter_confirm_sec":
            v = max(0.2, min(10.0, float(v)))
        elif k == "exit_confirm_sec":
            v = max(0.5, min(15.0, float(v)))
        elif k == "recording_gap_sec":
            v = max(0.3, min(15.0, float(v)))
        elif k == "entry_mode" and v not in ("off", "once", "sequence", "loop"):
            continue
        elif k == "entry_sequence_len":
            v = max(1, min(10, int(v)))
        elif k == "entry_clip_id":
            v = str(v or "").strip()
        elif k == "deterrent_trigger" and v not in ("sofa", "frame"):
            continue
        elif k == "tablet_volume_boost":
            v = max(0.5, min(3.0, float(v)))
        elif k == "flash_hold_sec":
            v = max(2.0, min(60.0, float(v)))
        elif k == "motion_sensitivity_pct":
            v = max(0.2, min(15.0, float(v)))
        elif k == "motion_max_clip_sec":
            v = max(10.0, min(180.0, float(v)))
        elif k == "sofa_camera" and v not in ("gopro", "tablet"):
            continue
        elif k == "audio_alert_sensitivity" and v not in ("low", "medium", "high"):
            continue
        setattr(cfg, k, v)
    return save_config(cfg, path)
