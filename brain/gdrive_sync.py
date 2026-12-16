from __future__ import annotations

import logging
import os
import shutil
import subprocess
from pathlib import Path
from typing import Any

from .config import BrainConfig

logger = logging.getLogger("esmeh.gdrive")


def detect_gdrive_desktop_dir(folder_name: str, custom_dir: str = "") -> Path | None:
    """
    Auto-detects Google Drive for Desktop synced folder on Windows/macOS/Linux.
    If Google Drive for Desktop is installed, copying compressed clips into this folder
    syncs them to the user's Google Drive automatically with zero OAuth setup!
    """
    if custom_dir.strip():
        p = Path(custom_dir.strip())
        if p.parent.exists() or p.exists():
            return p

    candidates: list[Path] = []
    # Common Windows Google Drive for Desktop drive letters & Hebrew/English "My Drive" names
    for drive in ("G", "H", "F", "E", "D", "I"):
        for root_name in ("My Drive", "האחסון שלי"):
            base = Path(f"{drive}:\\{root_name}")
            if base.exists():
                candidates.append(base / folder_name)

    home = Path.home()
    for sub in (
        home / "Google Drive" / "My Drive",
        home / "Google Drive",
        home / "Library" / "CloudStorage",
    ):
        if sub.exists():
            if sub.name == "CloudStorage":
                for child in sub.iterdir():
                    if child.name.startswith("GoogleDrive"):
                        for rn in ("My Drive", "האחסון שלי"):
                            if (child / rn).exists():
                                candidates.append(child / rn / folder_name)
            else:
                candidates.append(sub / folder_name)

    for c in candidates:
        if c.exists() or c.parent.exists():
            return c
    return None


class GoogleDriveSync:
    """
    Uploads compressed motion video clips to the user's Google Drive folder
    using the cleanest available method in priority order:
      1. Google Drive for Desktop synced folder (zero OAuth setup!)
      2. rclone (`gdrive:` remote)
      3. gdrive CLI (`gdrive mutate upload`)
      4. Direct Google Drive API (`google-api-python-client` with `brain/data/gdrive_token.json`)
    """

    def get_status(self, cfg: BrainConfig) -> dict[str, Any]:
        desktop_dir = detect_gdrive_desktop_dir(cfg.gdrive_folder_name, cfg.gdrive_local_sync_dir)
        has_rclone = shutil.which("rclone") is not None
        has_gdrive_cli = shutil.which("gdrive") is not None
        method = "none"
        target_label = "לא מחובר (הקלטות נשמרות מקומית — התקן Google Drive for Desktop או rclone)"

        if desktop_dir is not None:
            method = "gdrive-desktop"
            target_label = f"Google Drive Desktop ({desktop_dir})"
        elif has_rclone:
            method = "rclone"
            target_label = f"rclone -> {cfg.gdrive_folder_name}"
        elif has_gdrive_cli:
            method = "gdrive-cli"
            target_label = f"gdrive CLI -> {cfg.gdrive_folder_id}"

        return {
            "enabled": cfg.gdrive_sync_enabled,
            "connected": method != "none",
            "method": method,
            "target_label": target_label,
            "folder_id": cfg.gdrive_folder_id,
            "folder_name": cfg.gdrive_folder_name,
            "folder_url": f"https://drive.google.com/drive/folders/{cfg.gdrive_folder_id}"
            if cfg.gdrive_folder_id
            else "",
            "desktop_dir": str(desktop_dir) if desktop_dir else "",
        }

    def upload_clip(self, clip_path: Path, cfg: BrainConfig) -> tuple[bool, str]:
        """Synchronously uploads/copies a compressed clip to Google Drive. Runs inside worker thread."""
        if not cfg.gdrive_sync_enabled or not clip_path.exists():
            return False, "disabled"

        # 1. Google Drive for Desktop (most reliable & zero-config on Windows!)
        desktop_dir = detect_gdrive_desktop_dir(cfg.gdrive_folder_name, cfg.gdrive_local_sync_dir)
        if desktop_dir is not None:
            try:
                desktop_dir.mkdir(parents=True, exist_ok=True)
                dest = desktop_dir / clip_path.name
                shutil.copy2(clip_path, dest)
                logger.info("Synced clip to Google Drive Desktop: %s", dest)
                return True, "gdrive-desktop"
            except Exception as exc:
                logger.warning("Failed copying clip to Google Drive Desktop: %s", exc)

        # 2. rclone (if configured with a gdrive remote)
        if shutil.which("rclone"):
            try:
                remote = os.environ.get("ESMEH_RCLONE_REMOTE", "gdrive")
                dest = f"{remote}:{cfg.gdrive_folder_name}"
                res = subprocess.run(
                    ["rclone", "copy", str(clip_path), dest],
                    capture_output=True,
                    text=True,
                    timeout=90,
                )
                if res.returncode == 0:
                    logger.info("Uploaded clip via rclone to %s", dest)
                    return True, "rclone"
            except Exception as exc:
                logger.warning("rclone upload failed: %s", exc)

        # 3. gdrive CLI (when available)
        if shutil.which("gdrive") and cfg.gdrive_folder_id:
            try:
                res = subprocess.run(
                    [
                        "gdrive",
                        "mutate",
                        "upload",
                        str(clip_path),
                        "--parent",
                        cfg.gdrive_folder_id,
                        "--mime-type",
                        "video/mp4",
                    ],
                    capture_output=True,
                    text=True,
                    timeout=90,
                )
                if res.returncode == 0:
                    logger.info("Uploaded clip via gdrive CLI to folder %s", cfg.gdrive_folder_id)
                    return True, "gdrive-cli"
            except Exception as exc:
                logger.warning("gdrive CLI upload failed: %s", exc)

        return False, "local-only"
