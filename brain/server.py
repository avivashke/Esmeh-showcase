from __future__ import annotations

import asyncio
import base64
import json
import logging
import math
import os
import shutil
import socket
import subprocess
import threading
import time
from contextlib import asynccontextmanager
from dataclasses import asdict
from pathlib import Path
from typing import Any
from urllib.parse import quote

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.base import BaseHTTPMiddleware

from .audio_library import add_recording, delete_recording, ensure_builtin_recordings, get_enabled_sequence
from .audio_monitor import AudioAlert, RoomAudioMonitor
from .auth import COOKIE_NAME, AuthManager
from .boyka_matcher import BoykaVisualMatcher
from .camera_gopro import GoProCameraManager, scan_local_cameras
from .config import BrainConfig, CLIPS_DIR, DATA_DIR, RECORDINGS_DIR, load_config, save_config, update_config
from .detector import (
    AnalysisResult,
    DeterrentStateMachine,
    SofaDogDetector,
    build_entry_playlist,
    draw_ai_overlay,
)
from .recorder import MotionRecordingManager

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(name)s] %(levelname)s: %(message)s")
logger = logging.getLogger("esmeh.brain")

# Binary WebSocket frame type prefixes
BIN_TABLET_VIDEO = 0x01
BIN_ROOM_AUDIO = 0x02
BIN_TALK_AUDIO = 0x03

REPO_ROOT = Path(__file__).resolve().parent.parent
DIST_DIR = REPO_ROOT / "dist"
BRAIN_BIN_DIR = Path(__file__).resolve().parent / "bin"

MAX_REQUEST_BODY_BYTES = 20 * 1024 * 1024  # 20 MB ceiling (allows 15 MB voice uploads, blocks abuse)

# Routes that must remain accessible before login so the login page & installed PWA shell work cleanly
PUBLIC_EXACT_PATHS = {
    "/login",
    "/api/health",
    "/api/auth/login",
    "/api/auth/logout",
    "/api/auth/status",
    "/api/auth/invite",
    "/api/auth/redeem-invite",
    "/manifest.webmanifest",
    "/sw.js",
    "/registerSW.js",
    "/favicon.svg",
    "/apple-touch-icon.png",
    "/pwa-192x192.png",
    "/pwa-512x512.png",
}
PUBLIC_PREFIXES = ("/assets/", "/workbox-")

SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob: https://*.tile.openstreetmap.org; "
        "media-src 'self' blob:; "
        "connect-src 'self' ws: wss: https://nominatim.openstreetmap.org; "
        "frame-ancestors 'none'; "
        "base-uri 'self'; "
        "form-action 'self'"
    ),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(self), microphone=(self)",
}


def get_lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


def get_client_ip(request: Request) -> str:
    cf_ip = (request.headers.get("cf-connecting-ip") or "").strip()
    if cf_ip:
        return cf_ip[:64]
    xff = (request.headers.get("x-forwarded-for") or "").strip()
    if xff:
        return xff.split(",")[0].strip()[:64]
    if request.client and request.client.host:
        return str(request.client.host)[:64]
    return "127.0.0.1"


def is_https_request(request: Request) -> bool:
    if os.environ.get("ESMEH_COOKIE_SECURE", "").strip() == "1":
        return True
    if request.url.scheme == "https":
        return True
    if (request.headers.get("x-forwarded-proto") or "").lower().strip() == "https":
        return True
    cf_visitor = request.headers.get("cf-visitor") or ""
    if '"https"' in cf_visitor.lower():
        return True
    return False


def safe_child_path(base_dir: Path, filename: str) -> Path:
    """Prevents path traversal when reading/deleting recordings or video clips."""
    if not filename or "/" in filename or "\\" in filename or ".." in filename or "\x00" in filename:
        raise HTTPException(status_code=400, detail="שם קובץ לא תקין")
    base_resolved = base_dir.resolve()
    target = (base_resolved / filename).resolve()
    if not target.is_relative_to(base_resolved) or target == base_resolved:
        raise HTTPException(status_code=400, detail="נתיב לא מורשה")
    return target


def make_placeholder_jpeg(title: str, subtitle: str = "") -> bytes:
    img = np.zeros((360, 640, 3), dtype=np.uint8)
    img[:] = (26, 18, 11)  # deep navy BGR
    cv2.rectangle(img, (16, 16), (624, 344), (66, 50, 34), 2)
    cv2.putText(img, title, (42, 168), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (226, 232, 240), 2, cv2.LINE_AA)
    if subtitle:
        cv2.putText(img, subtitle, (42, 212), cv2.FONT_HERSHEY_SIMPLEX, 0.58, (148, 163, 184), 1, cv2.LINE_AA)
    _, buf = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 70])
    return buf.tobytes()


def make_demo_frame_bgr(cam_id: str, t: float) -> np.ndarray:
    """Synthetic animated living-room frame for ESMEH_DEMO=1 mode (no camera required)."""
    img = np.zeros((360, 640, 3), dtype=np.uint8)
    img[:] = (34, 28, 24)
    # Floor & wall line
    cv2.rectangle(img, (0, 230), (640, 360), (48, 42, 36), -1)
    # Sofa silhouette
    cv2.rectangle(img, (105, 165), (535, 305), (92, 76, 66), -1)
    cv2.rectangle(img, (105, 165), (535, 220), (112, 92, 80), -1)
    cv2.rectangle(img, (105, 165), (535, 305), (145, 125, 110), 2)
    # Animated pet silhouette walking across floor / near sofa
    phase = (math.sin(t * 0.7) + 1.0) / 2.0
    dx = int(120 + phase * 380)
    dy = int(285 - 55 * max(0.0, math.sin(t * 0.35)))
    cv2.ellipse(img, (dx, dy), (42, 20), 0, 0, 360, (175, 195, 215), -1)
    cv2.circle(img, (dx + 38, dy - 16), 14, (185, 205, 225), -1)
    label = f"DEMO MODE ({cam_id.upper()}) - {time.strftime('%H:%M:%S')}"
    cv2.putText(img, label, (18, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.65, (180, 240, 200), 2, cv2.LINE_AA)
    return img


class TunnelManager:
    """
    Runs a permanent Cloudflare Named Tunnel using a token loaded from
    CLOUDFLARE_TUNNEL_TOKEN / ESMEH_TUNNEL_TOKEN env var or a local file outside git
    (brain/data/tunnel_token.txt). Never opens an unauthenticated random trycloudflare.com URL.
    """

    def __init__(self, port: int = 8000, data_dir: Path | None = None) -> None:
        self.port = port
        self.data_dir = Path(data_dir) if data_dir else DATA_DIR
        self.public_url: str = self._load_public_url()
        self.status: str = "disabled"
        self._proc: subprocess.Popen[str] | None = None
        self._thread: threading.Thread | None = None

    def _load_public_url(self) -> str:
        env_url = os.environ.get("ESMEH_PUBLIC_URL", "").strip().rstrip("/")
        if env_url:
            return env_url
        url_file = self.data_dir / "public_url.txt"
        if url_file.exists():
            try:
                return url_file.read_text(encoding="utf-8").strip().splitlines()[0].strip().rstrip("/")
            except Exception:
                pass
        return ""

    def _load_tunnel_token(self) -> str:
        for var in ("CLOUDFLARE_TUNNEL_TOKEN", "ESMEH_TUNNEL_TOKEN"):
            val = os.environ.get(var, "").strip()
            if val:
                return val
        token_file = self.data_dir / "tunnel_token.txt"
        if token_file.exists():
            try:
                return token_file.read_text(encoding="utf-8").strip().splitlines()[0].strip()
            except Exception:
                pass
        return ""

    def _find_cloudflared(self) -> str | None:
        local_exe = BRAIN_BIN_DIR / ("cloudflared.exe" if os.name == "nt" else "cloudflared")
        if local_exe.exists():
            return str(local_exe)
        return shutil.which("cloudflared")

    def start(self) -> None:
        if os.environ.get("ESMEH_TUNNEL", "0") != "1":
            self.status = "disabled"
            return
        token = self._load_tunnel_token()
        if not token:
            self.status = "missing-token"
            logger.warning(
                "Named Cloudflare Tunnel token not configured. Place your tunnel token in %s "
                "or set CLOUDFLARE_TUNNEL_TOKEN (see cloudflare/SETUP.md). Random trycloudflare quick tunnels are disabled for security.",
                self.data_dir / "tunnel_token.txt",
            )
            return
        exe = self._find_cloudflared()
        if not exe:
            self.status = "missing-cloudflared"
            logger.warning("cloudflared binary not found — running locally on 127.0.0.1 only.")
            return
        try:
            self._proc = subprocess.Popen(
                [exe, "tunnel", "--no-autoupdate", "run", "--token", token],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )
            self.status = "named-tunnel-running"
            self._thread = threading.Thread(target=self._watch, daemon=True)
            self._thread.start()
            logger.info("Started Cloudflare Named Tunnel (target 127.0.0.1:%d).", self.port)
        except Exception as exc:
            self.status = "error"
            logger.warning("Failed to start Cloudflare Named Tunnel: %s", exc)

    def _watch(self) -> None:
        if not self._proc or not self._proc.stdout:
            return
        for line in self._proc.stdout:
            clean = line.strip()
            if "Registered tunnel connection" in clean:
                logger.info("Cloudflare Named Tunnel connected.")

    def stop(self) -> None:
        if self._proc:
            try:
                self._proc.terminate()
                self._proc.wait(timeout=3)
            except Exception:
                pass
            self._proc = None


class BrainHub:
    """Central coordinator for both cameras, AI detection, flash trigger, motion recording, Drive sync, and viewers."""

    def __init__(self, start_hardware: bool = True, data_dir: Path | None = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else DATA_DIR
        self.demo_mode = os.environ.get("ESMEH_DEMO", "0").strip() == "1"
        self.cfg: BrainConfig = load_config()
        ensure_builtin_recordings(self.cfg)
        self.start_hardware = start_hardware
        self.auth = AuthManager(data_dir=self.data_dir)
        self.boyka_matcher = BoykaVisualMatcher(data_dir=self.data_dir)
        self.gopro = GoProCameraManager(self.cfg.gopro_source)
        self.detector = SofaDogDetector(
            model_name=getattr(self.cfg, "ai_model", "yolov8s.pt"),
            boyka_matcher=self.boyka_matcher,
        )
        self.fsm = DeterrentStateMachine()
        self.audio_monitor = RoomAudioMonitor(getattr(self.cfg, "audio_alert_sensitivity", "medium"))
        self.recorder = MotionRecordingManager()
        self.tunnel = TunnelManager(int(os.environ.get("ESMEH_PORT", "8000")), data_dir=self.data_dir)

        # Tablet camera frame & telemetry state
        self.tablet_ws: WebSocket | None = None
        self.tablet_bgr: np.ndarray | None = None
        self.tablet_jpeg: bytes | None = None
        self.tablet_ts: float = 0.0
        self.tablet_fps: float = 0.0
        self._tablet_frame_count: int = 0
        self._tablet_total_frames: int = 0
        self._tablet_fps_ts: float = time.time()
        self.tablet_telemetry: dict[str, Any] = {}
        self.tablet_playback_error: str = ""

        # Tablet flashlight / torch trigger state
        self.flash_active: bool = False
        self.manual_flash_on: bool = False
        self.flash_hold_until: float = 0.0

        # Motion recording live indicators
        self.recording_flags: dict[str, bool] = {"gopro": False, "tablet": False}

        # Overlay frames produced by AI loop
        self.sofa_overlay_jpeg: bytes | None = None
        self.last_analysis: AnalysisResult = AnalysisResult(engine=self.detector.engine)
        self.last_violation_now: bool = False

        # Timed "Try now" test playback state
        self._test_task: asyncio.Task[None] | None = None
        self._playback_done_event: asyncio.Event = asyncio.Event()
        self.test_active: bool = False
        self.test_mode: str | None = None
        self.test_recording_id: str | None = None

        # Connected viewers (Aviv's phone, Yuli's phone, Asus dashboard)
        self.viewers: dict[WebSocket, dict[str, Any]] = {}
        self.active_talker_ws: WebSocket | None = None
        self.active_talker_name: str | None = None

        # Event log (recent 60 events)
        self.events: list[dict[str, Any]] = []

        self._ai_task: asyncio.Task[None] | None = None
        self._placeholder_gopro = make_placeholder_jpeg("No room camera", "Pick a camera on /brain-pc or use the tablet")
        self._placeholder_tablet = make_placeholder_jpeg("Tablet camera - waiting", "Open the tablet link on the tablet")

    async def startup(self) -> None:
        if self.start_hardware and not self.demo_mode:
            self.gopro.start()
            self.tunnel.start()
        self._ai_task = asyncio.create_task(self._ai_loop())

    async def shutdown(self) -> None:
        await self.cancel_deterrent_test(notify_tablet=False)
        if self._ai_task:
            self._ai_task.cancel()
            try:
                await self._ai_task
            except asyncio.CancelledError:
                pass
        self.gopro.stop()
        self.tunnel.stop()

    def get_camera_bgr(self, cam_id: str) -> tuple[np.ndarray | None, float]:
        if self.demo_mode:
            now = time.time()
            return make_demo_frame_bgr(cam_id, now), now
        if cam_id == "gopro":
            return self.gopro.get_frame()
        if cam_id == "tablet":
            if self.tablet_bgr is not None and (time.time() - self.tablet_ts) < 6.0:
                return self.tablet_bgr.copy(), self.tablet_ts
            return None, 0.0
        return None, 0.0

    def get_camera_jpeg(self, cam_id: str, overlay: bool = False) -> bytes:
        if overlay and cam_id == self.cfg.sofa_camera and self.sofa_overlay_jpeg:
            return self.sofa_overlay_jpeg
        if self.demo_mode:
            frame = make_demo_frame_bgr(cam_id, time.time())
            ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 72])
            if ok:
                return buf.tobytes()
        if cam_id == "gopro":
            jpg = self.gopro.get_jpeg()
            return jpg if jpg else self._placeholder_gopro
        if cam_id == "tablet":
            if self.tablet_jpeg and (time.time() - self.tablet_ts) < 6.0:
                return self.tablet_jpeg
            return self._placeholder_tablet
        return self._placeholder_gopro

    def refresh_sofa_overlay_now(self) -> None:
        """Immediately redraws the green sofa zone overlay after config changes."""
        frame, ts = self.get_camera_bgr(self.cfg.sofa_camera)
        if frame is not None and (time.time() - ts) < 6.0:
            overlay_bgr = draw_ai_overlay(
                frame,
                self.cfg,
                self.last_analysis,
                self.fsm.state == "ACTIVE" or self.last_violation_now,
            )
            ok_jpg, buf = cv2.imencode(".jpg", overlay_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 72])
            if ok_jpg:
                self.sofa_overlay_jpeg = buf.tobytes()

    def update_tablet_frame(self, jpeg_bytes: bytes) -> None:
        now = time.time()
        self.tablet_jpeg = jpeg_bytes
        self.tablet_ts = now
        self._tablet_frame_count += 1
        self._tablet_total_frames += 1
        if self._tablet_total_frames == 1:
            logger.info("Tablet video arrived: first frame (%d KB)", max(1, len(jpeg_bytes) // 1024))
        elif self._tablet_total_frames % 300 == 0:
            logger.info("Tablet video: %d frames received so far", self._tablet_total_frames)
        if now - self._tablet_fps_ts >= 1.0:
            self.tablet_fps = self._tablet_frame_count / max(0.1, now - self._tablet_fps_ts)
            self._tablet_frame_count = 0
            self._tablet_fps_ts = now

        # Decode BGR when tablet is the Sofa AI camera OR when tablet motion recording is enabled
        if self.cfg.sofa_camera == "tablet" or (self.cfg.motion_recording_enabled and self.cfg.motion_record_tablet):
            arr = np.frombuffer(jpeg_bytes, dtype=np.uint8)
            frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
            if frame is not None:
                self.tablet_bgr = frame

    def get_status_payload(self) -> dict[str, Any]:
        gopro_info = self.gopro.get_info()
        if self.demo_mode:
            gopro_info = {**gopro_info, "online": True, "fps": 10.0, "status": "Demo Mode"}
        tablet_online = self.tablet_ws is not None
        tablet_video_online = self.demo_mode or (
            self.tablet_jpeg is not None and (time.time() - self.tablet_ts) < 6.0
        )
        port = int(os.environ.get("ESMEH_PORT", "8000"))

        suppressed = self.fsm.last_suppressed_reason
        if not suppressed and not self.cfg.auto_deterrent_enabled:
            suppressed = "auto-disabled"
        elif not suppressed and str(self.cfg.entry_mode) == "off":
            suppressed = "entry-off"
        elif not suppressed and not get_enabled_sequence(self.cfg):
            suppressed = "no-enabled-recordings"
        elif not suppressed and not tablet_online:
            suppressed = "tablet-disconnected"

        return {
            "ok": True,
            "mode": "local-brain",
            "demo_mode": self.demo_mode,
            "lan_url": f"http://127.0.0.1:{port}",
            "public_url": self.tunnel.public_url or "",
            "tunnel_status": self.tunnel.status,
            "ai_engine": self.detector.engine,
            "boyka_profile": self.boyka_matcher.get_summary(),
            "cameras": {
                "gopro": {
                    **gopro_info,
                    "role": "sofa" if self.cfg.sofa_camera == "gopro" else "room",
                    "label": "מצלמת GoPro 8",
                    "recording": self.recording_flags["gopro"],
                },
                "tablet": {
                    "online": tablet_video_online,
                    "speaker_connected": tablet_online,
                    "fps": 10.0 if self.demo_mode else (round(self.tablet_fps, 1) if tablet_video_online else 0.0),
                    "role": "sofa" if self.cfg.sofa_camera == "tablet" else "room",
                    "label": "מצלמת טאבלט",
                    "recording": self.recording_flags["tablet"],
                    "flash_active": self.flash_active,
                    "manual_flash_on": self.manual_flash_on,
                    "playback_error": self.tablet_playback_error,
                    "telemetry": self.tablet_telemetry,
                },
            },
            "ai": {
                "state": self.fsm.state,
                "dog_detected": self.last_analysis.dog_detected,
                "dog_in_violation": self.last_violation_now or self.last_analysis.dog_in_violation,
                "human_detected": self.last_analysis.human_detected,
                "violating_zone": self.last_analysis.violating_zone or self.fsm.violating_zone,
                "max_confidence": round(self.last_analysis.max_confidence, 2),
                "is_playing": self.fsm.is_playing or self.test_active,
                "test_active": self.test_active,
                "test_mode": self.test_mode,
                "current_recording_id": self.test_recording_id or self.fsm.current_recording_id,
                "suppressed_reason": suppressed,
                "last_auto_trigger_at": self.fsm.last_auto_trigger_at,
                "last_auto_trigger_name": self.fsm.last_auto_trigger_name,
                "talk_back_active": self.fsm.talk_back_active,
                "active_talker": self.active_talker_name,
            },
            "gdrive": self.recorder.gdrive.get_status(self.cfg),
            "clips_count": len(self.recorder.list_clips()),
            "viewers_count": len(self.viewers),
            "config": asdict(self.cfg),
        }

    def _add_event(self, kind: str, title: str, detail: str, frame_bgr: np.ndarray | None = None) -> dict[str, Any]:
        snap_b64: str | None = None
        if frame_bgr is not None:
            try:
                h, w = frame_bgr.shape[:2]
                tw = 360
                th = int(h * (tw / max(1, w)))
                small = cv2.resize(frame_bgr, (tw, th))
                ok, buf = cv2.imencode(".jpg", small, [int(cv2.IMWRITE_JPEG_QUALITY), 60])
                if ok:
                    snap_b64 = "data:image/jpeg;base64," + base64.b64encode(buf.tobytes()).decode("ascii")
            except Exception:
                pass
        evt = {
            "id": int(time.time() * 1000),
            "kind": kind,
            "title": title,
            "detail": detail,
            "timestamp": int(time.time() * 1000),
            "snapshot": snap_b64,
        }
        self.events.insert(0, evt)
        self.events = self.events[:60]
        return evt

    async def send_to_tablet(self, msg: dict[str, Any]) -> bool:
        if not self.tablet_ws:
            return False
        try:
            await self.tablet_ws.send_json(msg)
            return True
        except Exception:
            self.tablet_ws = None
            return False

    async def sync_tablet_flash(self, desired: bool, reason: str = "auto") -> None:
        if desired == self.flash_active:
            return
        self.flash_active = desired
        await self.send_to_tablet(
            {
                "type": "set-flash",
                "enabled": desired,
                "screen_fallback": self.cfg.flash_screen_fallback,
                "reason": reason,
            }
        )
        await self.broadcast_state()

    async def broadcast_viewers(self, msg: dict[str, Any]) -> None:
        dead: list[WebSocket] = []
        for ws in list(self.viewers.keys()):
            try:
                await ws.send_json(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.viewers.pop(ws, None)

    async def broadcast_state(self) -> None:
        await self.broadcast_viewers({"type": "state", "data": self.get_status_payload()})

    async def _send_ntfy(self, title: str, message: str) -> None:
        topic = (self.cfg.ntfy_topic or "").strip()
        if not topic:
            return
        try:
            import urllib.request

            req = urllib.request.Request(
                f"https://ntfy.sh/{topic}",
                data=message.encode("utf-8"),
                headers={"Title": title, "Priority": "high", "Tags": "dog,couch"},
                method="POST",
            )
            await asyncio.to_thread(urllib.request.urlopen, req, timeout=4)
        except Exception:
            pass

    async def _send_audio_alert(self, alert: AudioAlert) -> None:
        evt = self._add_event(f"audio_{alert.kind}", alert.title, alert.detail)
        await self.broadcast_viewers({"type": "event", "event": evt})
        await self._send_ntfy(f"Esmeh: {alert.title}", alert.detail)

    async def play_recording_on_tablet(self, rec: dict[str, Any], reason: str = "manual") -> bool:
        rec_id = str(rec.get("id", ""))
        return await self.send_to_tablet(
            {
                "type": "play-recording",
                "id": rec_id,
                "name": rec.get("name", ""),
                "url": f"/api/brain/recordings/{rec_id}/file",
                "volume_boost": self.cfg.tablet_volume_boost,
                "reason": reason,
            }
        )

    async def cancel_deterrent_test(self, notify_tablet: bool = True) -> None:
        task = self._test_task
        self._test_task = None
        was_active = self.test_active
        self.test_active = False
        self.test_mode = None
        self.test_recording_id = None
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        if notify_tablet and was_active:
            await self.send_to_tablet({"type": "stop-deterrent", "reason": "test-cancelled"})

    async def start_deterrent_test(self, loop_timeout_sec: float = 10.0) -> dict[str, Any]:
        """
        Plays a live test of the selected entry_mode (once / sequence / loop) with the chosen
        entry_clip_id on the tablet. In loop mode, stops itself automatically after ~10 seconds.
        """
        mode = str(self.cfg.entry_mode or "sequence")
        if mode == "off":
            return {"ok": False, "detail": "מצב ההשמעה כבוי — בחר פעם אחת, כמה ברצף או לופ"}

        enabled = get_enabled_sequence(self.cfg)
        # If the user picked a specific entry_clip_id that was disabled, still include it for the test
        chosen_id = (self.cfg.entry_clip_id or "").strip()
        if chosen_id and not any(str(r.get("id")) == chosen_id for r in enabled):
            picked = next((r for r in self.cfg.recordings if str(r.get("id")) == chosen_id), None)
            if picked:
                enabled = [picked, *enabled]

        playlist = build_entry_playlist(self.cfg, enabled)
        if not playlist:
            return {"ok": False, "detail": "אין הקלטות פעילות לניסיון"}

        await self.cancel_deterrent_test(notify_tablet=True)

        timeout_sec = max(0.5, min(15.0, float(loop_timeout_sec)))
        gap_sec = max(0.2, min(8.0, float(self.cfg.recording_gap_sec)))
        tablet_connected = self.tablet_ws is not None

        self.test_active = True
        self.test_mode = mode
        self._test_task = asyncio.create_task(
            self._run_deterrent_test_task(mode, playlist, gap_sec, timeout_sec)
        )
        await self.broadcast_state()
        return {
            "ok": True,
            "mode": mode,
            "playlist_ids": [str(r.get("id", "")) for r in playlist],
            "loop_timeout_sec": timeout_sec if mode == "loop" else None,
            "sent_to_tablet": tablet_connected,
        }

    async def _run_deterrent_test_task(
        self,
        mode: str,
        playlist: list[dict[str, Any]],
        gap_sec: float,
        loop_timeout_sec: float,
    ) -> None:
        started_at = time.monotonic()
        try:
            if mode == "once":
                rec = playlist[0]
                self.test_recording_id = str(rec.get("id", ""))
                self._playback_done_event.clear()
                await self.play_recording_on_tablet(rec, reason="test-once")
                await self.broadcast_state()
                try:
                    await asyncio.wait_for(self._playback_done_event.wait(), timeout=12.0)
                except asyncio.TimeoutError:
                    pass
            elif mode == "sequence":
                for idx, rec in enumerate(playlist):
                    self.test_recording_id = str(rec.get("id", ""))
                    self._playback_done_event.clear()
                    await self.play_recording_on_tablet(rec, reason="test-sequence")
                    await self.broadcast_state()
                    try:
                        await asyncio.wait_for(self._playback_done_event.wait(), timeout=12.0)
                    except asyncio.TimeoutError:
                        pass
                    if idx < len(playlist) - 1:
                        await asyncio.sleep(gap_sec)
            elif mode == "loop":
                rec = playlist[0]
                self.test_recording_id = str(rec.get("id", ""))
                deadline = started_at + loop_timeout_sec
                while True:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0.05:
                        break
                    self._playback_done_event.clear()
                    await self.play_recording_on_tablet(rec, reason="test-loop")
                    await self.broadcast_state()
                    try:
                        await asyncio.wait_for(self._playback_done_event.wait(), timeout=remaining)
                    except asyncio.TimeoutError:
                        break
                    remaining = deadline - time.monotonic()
                    if remaining <= 0.05:
                        break
                    await asyncio.sleep(min(gap_sec, remaining))
                await self.send_to_tablet({"type": "stop-deterrent", "reason": "test-loop-timeout"})
        except asyncio.CancelledError:
            raise
        finally:
            self.test_active = False
            self.test_mode = None
            self.test_recording_id = None
            await self.broadcast_state()

    async def stop_deterrent_now(self, reason: str = "manual") -> None:
        await self.cancel_deterrent_test(notify_tablet=False)
        action = self.fsm.force_stop()
        await self.send_to_tablet({"type": "stop-deterrent", "reason": reason})
        if action.violation_ended:
            evt = self._add_event("stopped", "ההשמעה האוטומטית נעצרה", f"סיבה: {reason}")
            await self.broadcast_viewers({"type": "event", "event": evt})
        await self.broadcast_state()

    async def simulate_zone_entry(self) -> dict[str, Any]:
        """
        Runs a real end-to-end green-zone entry through DeterrentStateMachine and triggers
        the exact same automatic tablet playback path used when Boyka enters the sofa zone.
        """
        zone_name = (
            str(self.cfg.sofa_zones[0].get("name", "הספה"))
            if self.cfg.sofa_zones
            else "הספה"
        )
        enabled_recs = get_enabled_sequence(self.cfg)
        sim_analysis = AnalysisResult(
            engine=self.detector.engine,
            dog_detected=True,
            dog_in_violation=True,
            human_detected=False,
            violating_zone=zone_name,
            max_confidence=0.95,
        )
        now = time.time()
        self.fsm.force_stop()
        self.fsm.tick(sim_analysis, self.cfg, enabled_recs, now=now)
        action = self.fsm.tick(
            sim_analysis,
            self.cfg,
            enabled_recs,
            now=now + float(self.cfg.enter_confirm_sec) + 0.1,
        )
        if action.kind != "play" or not action.recording:
            await self.broadcast_state()
            return {
                "ok": False,
                "fsm_state": self.fsm.state,
                "suppressed_reason": self.fsm.last_suppressed_reason or "not-triggered",
                "detail": "הטריגר לא הופעל — בדוק שהאוטומציה פעילה, מצב ההשמעה אינו כבוי ויש לפחות הקלטה מסומנת אחת.",
            }

        self.tablet_playback_error = ""
        sent = await self.play_recording_on_tablet(action.recording, reason="auto-sofa-sim")
        if not sent:
            self.fsm.is_playing = False
            self.fsm.current_recording_id = None
        evt = self._add_event(
            "sofa_alert",
            f"בדיקת טריגר: {self.cfg.dog_name} נכנסו ל{zone_name}",
            f"הושמעה אוטומטית ההקלטה: {action.recording.get('name', '')}",
        )
        await self.broadcast_viewers({"type": "event", "event": evt})
        await self.broadcast_state()
        return {
            "ok": True,
            "fsm_state": self.fsm.state,
            "recording": action.recording,
            "sent_to_tablet": sent,
            "zone_name": zone_name,
        }

    async def _ai_loop(self) -> None:
        last_broadcast = 0.0
        while True:
            try:
                now = time.time()
                sofa_cam = self.cfg.sofa_camera
                room_cam = "tablet" if sofa_cam == "gopro" else "gopro"

                sofa_motion_detected = False

                # 1. Analyze Sofa Camera (YOLOv8 + Deterrent FSM + Motion Recording + Dark Flash Trigger)
                frame, ts = self.get_camera_bgr(sofa_cam)
                if frame is not None and (now - ts) < 5.0:
                    analysis = await asyncio.to_thread(self.detector.analyze, frame, self.cfg)
                    self.last_analysis = analysis

                    is_frame_trigger = str(getattr(self.cfg, "deterrent_trigger", "sofa")) == "frame"
                    effective_violation = analysis.dog_in_violation or (is_frame_trigger and analysis.dog_detected)
                    self.last_violation_now = effective_violation

                    enabled_recs = get_enabled_sequence(self.cfg)
                    action = self.fsm.tick(analysis, self.cfg, enabled_recs)

                    overlay_bgr = draw_ai_overlay(
                        frame,
                        self.cfg,
                        analysis,
                        self.fsm.state == "ACTIVE" or effective_violation,
                    )
                    ok_jpg, buf = cv2.imencode(".jpg", overlay_bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 72])
                    if ok_jpg:
                        self.sofa_overlay_jpeg = buf.tobytes()

                    # Feed Sofa Camera into compressed motion recorder & detect dark-room sofa motion
                    is_rec, sofa_motion_detected = await asyncio.to_thread(
                        self.recorder.recorders[sofa_cam].feed_frame,
                        frame,
                        self.cfg,
                        effective_violation,
                        "sofa_dog",
                        True,
                        now,
                    )
                    self.recording_flags[sofa_cam] = is_rec

                    if action.violation_started:
                        zone = analysis.violating_zone or ("הפריים" if is_frame_trigger else "הספה")
                        title = f"{self.cfg.dog_name} עלו/התקרבו ל{zone}!"
                        detail = "מפעיל רצף הקלטות אוטומטי בטאבלט בפול ווליום"
                        evt = self._add_event("sofa_alert", title, detail, overlay_bgr)
                        await self.broadcast_viewers({"type": "event", "event": evt})
                        asyncio.create_task(self._send_ntfy(f"Esmeh: {title}", detail))

                    if action.kind == "play" and action.recording:
                        sent = await self.play_recording_on_tablet(action.recording, reason="auto-sofa")
                        if not sent:
                            # Tablet isn't connected right now — avoid blocking FSM for 12s
                            self.fsm.is_playing = False
                            self.fsm.current_recording_id = None
                        await self.broadcast_state()
                    elif action.kind == "stop":
                        await self.send_to_tablet({"type": "stop-deterrent", "reason": action.reason})
                        if action.violation_ended:
                            msg = (
                                f"{self.cfg.dog_name} ירדו מהספה! ({action.duration_sec:.0f} שניות)"
                                if action.reason == "boyka-left-sofa"
                                else f"ההשמעה הופסקה ({action.reason})"
                            )
                            evt = self._add_event("sofa_clear", msg, "הרמקול הושתק אוטומטית", overlay_bgr)
                            await self.broadcast_viewers({"type": "event", "event": evt})
                        await self.broadcast_state()
                else:
                    self.recording_flags[sofa_cam] = False
                    self.last_violation_now = False

                # 2. Feed Space / Room Camera into compressed motion recorder
                room_frame, room_ts = self.get_camera_bgr(room_cam)
                if room_frame is not None and (now - room_ts) < 5.0:
                    is_room_rec, _ = await asyncio.to_thread(
                        self.recorder.recorders[room_cam].feed_frame,
                        room_frame,
                        self.cfg,
                        False,
                        "room_motion",
                        False,
                        now,
                    )
                    self.recording_flags[room_cam] = is_room_rec
                else:
                    self.recording_flags[room_cam] = False

                # 3. Auto-Flashlight Trigger on Tablet (lights up sofas in the dark!)
                if self.cfg.auto_flash_enabled:
                    flash_trigger = self.last_violation_now or (
                        self.cfg.flash_on_sofa_motion and sofa_motion_detected
                    )
                    if self.cfg.ignore_when_human_present and self.last_analysis.human_detected:
                        flash_trigger = False
                    if flash_trigger:
                        self.flash_hold_until = now + self.cfg.flash_hold_sec

                desired_flash = self.manual_flash_on or (
                    self.cfg.auto_flash_enabled and now < self.flash_hold_until
                )
                await self.sync_tablet_flash(desired_flash, reason="manual" if self.manual_flash_on else "sofa-motion")

                if now - last_broadcast >= 1.5 and self.viewers:
                    last_broadcast = now
                    await self.broadcast_state()

            except asyncio.CancelledError:
                raise
            except Exception as exc:
                logger.exception("Error in AI loop: %s", exc)

            await asyncio.sleep(0.22)


def _apply_security_headers(response: Response) -> Response:
    for k, v in SECURITY_HEADERS.items():
        response.headers.setdefault(k, v)
    return response


def _is_public_path(path: str) -> bool:
    if path in PUBLIC_EXACT_PATHS:
        return True
    return any(path.startswith(prefix) for prefix in PUBLIC_PREFIXES)


def create_app(start_hardware: bool = True, data_dir: Path | None = None) -> FastAPI:
    hub = BrainHub(start_hardware=start_hardware, data_dir=data_dir)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        await hub.startup()
        try:
            yield
        finally:
            await hub.shutdown()

    app = FastAPI(title="Esmeh Local Brain", lifespan=lifespan)
    app.state.hub = hub

    class SecurityAndAuthMiddleware(BaseHTTPMiddleware):
        async def dispatch(self, request: Request, call_next):
            # 1. Request body size limit (guards against oversized uploads / DoS)
            cl = request.headers.get("content-length")
            if cl:
                try:
                    if int(cl) > MAX_REQUEST_BODY_BYTES:
                        return _apply_security_headers(
                            JSONResponse({"detail": "הבקשה גדולה מדי (מקסימום 20MB)"}, status_code=413)
                        )
                except ValueError:
                    return _apply_security_headers(JSONResponse({"detail": "Invalid Content-Length"}, status_code=400))

            # 2. Enforce session cookie authentication on all non-public routes
            path = request.url.path
            if not _is_public_path(path):
                session_cookie = request.cookies.get(COOKIE_NAME)
                device = hub.auth.verify_session_cookie(session_cookie)
                if not device:
                    if path.startswith("/api/"):
                        return _apply_security_headers(
                            JSONResponse({"detail": "נדרשת התחברות למערכת Esmeh"}, status_code=401)
                        )
                    next_target = path + (f"?{request.url.query}" if request.url.query else "")
                    return _apply_security_headers(
                        RedirectResponse(url=f"/login?next={quote(next_target, safe='/')}", status_code=302)
                    )
                request.state.device = device
            else:
                request.state.device = hub.auth.verify_session_cookie(request.cookies.get(COOKIE_NAME))

            response = await call_next(request)
            return _apply_security_headers(response)

    app.add_middleware(SecurityAndAuthMiddleware)

    def _set_auth_cookie(response: Response, request: Request, cookie_val: str, ttl: int, remember_me: bool) -> None:
        response.set_cookie(
            key=COOKIE_NAME,
            value=cookie_val,
            max_age=ttl if remember_me else None,
            httponly=True,
            secure=is_https_request(request),
            samesite="lax",
            path="/",
        )

    def check_pin(pin: str | None) -> None:
        required = (hub.cfg.room_pin or "").strip()
        if required and (pin or "").strip() != required:
            raise HTTPException(status_code=401, detail="קוד PIN שגוי")

    # --- Public Health & Authentication Endpoints ---

    @app.get("/api/health")
    async def api_health():
        return {"ok": True, "backend": "local-brain", "hasTurn": False}

    @app.get("/api/auth/status")
    async def api_auth_status(request: Request):
        dev = getattr(request.state, "device", None)
        return {"authenticated": bool(dev), "device": dev}

    @app.get("/api/auth/invite")
    async def api_inspect_invite(token: str = Query(...)):
        info = hub.auth.inspect_invite(token)
        if not info:
            raise HTTPException(status_code=404, detail="קישור ההזמנה אינו תקף או שכבר פג תוקפו")
        return {"ok": True, "invite": info}

    @app.post("/api/auth/login")
    async def api_auth_login(payload: dict[str, Any], request: Request):
        ip = get_client_ip(request)
        password = str(payload.get("password") or "")
        remember_me = bool(payload.get("remember_me", True))
        device_name = payload.get("device_name")
        res = hub.auth.authenticate(
            password=password,
            ip=ip,
            remember_me=remember_me,
            device_name=str(device_name) if device_name else None,
        )
        if not res["ok"]:
            headers = {"Retry-After": str(res["retry_after"])} if res.get("retry_after") else None
            return JSONResponse(
                {
                    "ok": False,
                    "detail": res["detail"],
                    "remaining_attempts": res.get("remaining_attempts"),
                    "retry_after": res.get("retry_after"),
                },
                status_code=int(res["status"]),
                headers=headers,
            )
        resp = JSONResponse({"ok": True, "device": res["device"]})
        _set_auth_cookie(resp, request, res["cookie"], int(res["ttl"]), remember_me)
        return resp

    @app.post("/api/auth/logout")
    async def api_auth_logout():
        resp = JSONResponse({"ok": True})
        resp.delete_cookie(key=COOKIE_NAME, path="/")
        return resp

    @app.post("/api/auth/redeem-invite")
    async def api_redeem_invite(payload: dict[str, Any], request: Request):
        ip = get_client_ip(request)
        token = str(payload.get("token") or "")
        password = str(payload.get("password") or "")
        remember_me = bool(payload.get("remember_me", True))
        res = hub.auth.redeem_invite(token=token, password=password, ip=ip, remember_me=remember_me)
        if not res["ok"]:
            headers = {"Retry-After": str(res["retry_after"])} if res.get("retry_after") else None
            return JSONResponse(
                {"ok": False, "detail": res["detail"], "retry_after": res.get("retry_after")},
                status_code=int(res["status"]),
                headers=headers,
            )
        resp = JSONResponse({"ok": True, "device": res["device"]})
        _set_auth_cookie(resp, request, res["cookie"], int(res["ttl"]), remember_me)
        return resp

    @app.get("/api/auth/me")
    async def api_auth_me(request: Request):
        return {"ok": True, "device": request.state.device}

    @app.get("/api/auth/devices")
    async def api_list_devices(request: Request):
        return {
            "ok": True,
            "current_device_id": request.state.device["id"],
            "devices": hub.auth.list_devices(),
            "invites": hub.auth.list_active_invites(),
            "login_log": hub.auth.list_login_log(40),
        }

    @app.post("/api/auth/devices")
    async def api_create_device_or_invite(payload: dict[str, Any]):
        name = str(payload.get("name") or "").strip()
        role = str(payload.get("role") or "phone").strip()
        password = str(payload.get("password") or "").strip()
        if password:
            try:
                dev = hub.auth.create_device(name=name, password=password, role=role)
                return {"ok": True, "device": dev}
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=str(exc)) from exc
        ttl_hours = float(payload.get("ttl_hours", 24.0))
        invite = hub.auth.create_invite(name=name or "טלפון חדש", role=role, ttl_hours=ttl_hours)
        base = hub.tunnel.public_url or ""
        invite_path = f"/login?invite={invite['token']}"
        return {
            "ok": True,
            "invite": {
                **invite,
                "path": invite_path,
                "url": f"{base}{invite_path}" if base else invite_path,
            },
        }

    @app.post("/api/auth/devices/{device_id}/revoke")
    async def api_revoke_device(device_id: str, request: Request):
        ok, msg = hub.auth.revoke_device(device_id, acting_device_id=request.state.device["id"])
        if not ok:
            raise HTTPException(status_code=400, detail=msg)
        return {"ok": True, "detail": msg}

    # --- Protected Brain Control & Config Endpoints ---

    @app.get("/api/brain/status")
    async def api_status(pin: str | None = Query(default=None)):
        check_pin(pin)
        return hub.get_status_payload()

    @app.get("/api/brain/config")
    async def api_get_config(pin: str | None = Query(default=None)):
        check_pin(pin)
        return asdict(hub.cfg)

    @app.patch("/api/brain/config")
    async def api_patch_config(patch: dict[str, Any], pin: str | None = Query(default=None)):
        check_pin(pin)
        old_gopro = hub.cfg.gopro_source
        old_auto = hub.cfg.auto_deterrent_enabled
        update_config(hub.cfg, patch)
        hub.audio_monitor.set_sensitivity(hub.cfg.audio_alert_sensitivity)

        # If user explicitly chose an entry clip in the dropdown, make sure it is enabled
        if "entry_clip_id" in patch and hub.cfg.entry_clip_id:
            for r in hub.cfg.recordings:
                if str(r.get("id")) == hub.cfg.entry_clip_id and not r.get("enabled", True):
                    r["enabled"] = True
                    save_config(hub.cfg)
                    break

        if "sofa_zones" in patch or "approach_margin_pct" in patch or "deterrent_trigger" in patch:
            logger.info(
                "Updated detection config: zones=%d margin=%s%% trigger=%s entry_mode=%s",
                len(hub.cfg.sofa_zones),
                hub.cfg.approach_margin_pct,
                hub.cfg.deterrent_trigger,
                hub.cfg.entry_mode,
            )
            hub.refresh_sofa_overlay_now()

        if hub.cfg.gopro_source != old_gopro and hub.start_hardware:
            hub.gopro.set_source(hub.cfg.gopro_source)
        if old_auto and not hub.cfg.auto_deterrent_enabled:
            await hub.stop_deterrent_now("auto-disabled")
        else:
            await hub.broadcast_state()
        return asdict(hub.cfg)

    @app.post("/api/brain/deterrent/toggle")
    async def api_toggle_deterrent(payload: dict[str, Any] | None = None, pin: str | None = Query(default=None)):
        check_pin(pin)
        next_val = bool(payload["enabled"]) if payload and "enabled" in payload else not hub.cfg.auto_deterrent_enabled
        update_config(hub.cfg, {"auto_deterrent_enabled": next_val})
        if not next_val:
            await hub.stop_deterrent_now("phone-toggle-off")
        else:
            await hub.broadcast_state()
        return {"ok": True, "auto_deterrent_enabled": hub.cfg.auto_deterrent_enabled}

    @app.post("/api/brain/deterrent/stop")
    async def api_stop_deterrent(pin: str | None = Query(default=None)):
        check_pin(pin)
        await hub.stop_deterrent_now("manual-stop")
        return {"ok": True}

    @app.post("/api/brain/deterrent/test")
    async def api_test_deterrent(payload: dict[str, Any] | None = None, pin: str | None = Query(default=None)):
        check_pin(pin)
        loop_timeout = float((payload or {}).get("loop_timeout_sec", 10.0))
        res = await hub.start_deterrent_test(loop_timeout_sec=loop_timeout)
        if not res.get("ok"):
            raise HTTPException(status_code=400, detail=res.get("detail", "לא ניתן להפעיל ניסיון"))
        return res

    @app.post("/api/brain/deterrent/simulate-zone-entry")
    async def api_simulate_zone_entry(pin: str | None = Query(default=None)):
        check_pin(pin)
        return await hub.simulate_zone_entry()

    # --- Boyka Visual Reference Profile (boosts Whippet detection accuracy) ---
    @app.get("/api/brain/boyka-profile")
    async def api_get_boyka_profile(pin: str | None = Query(default=None)):
        check_pin(pin)
        return {"ok": True, "profile": hub.boyka_matcher.get_summary()}

    @app.post("/api/brain/boyka-profile/photos")
    async def api_upload_boyka_photo(
        file: UploadFile = File(...),
        pin: str | None = Query(default=None),
    ):
        check_pin(pin)
        content = await file.read()
        if not content or len(content) > 15 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="קובץ תמונה ריק או גדול מדי (מקסימום 15MB)")
        try:
            photo = await asyncio.to_thread(
                hub.boyka_matcher.add_reference_photo,
                file.filename or "boyka.jpg",
                content,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        await hub.broadcast_state()
        return {"ok": True, "photo": photo, "profile": hub.boyka_matcher.get_summary()}

    @app.post("/api/brain/boyka-profile/capture-live")
    async def api_capture_boyka_live(pin: str | None = Query(default=None)):
        check_pin(pin)
        frame, ts = hub.get_camera_bgr(hub.cfg.sofa_camera)
        if frame is None or (time.time() - ts) >= 6.0:
            raise HTTPException(status_code=400, detail="אין תמונה פעילה ממצלמת הספות כרגע")
        ok, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
        if not ok:
            raise HTTPException(status_code=500, detail="שגיאה בשמירת הפריים")
        photo = await asyncio.to_thread(
            hub.boyka_matcher.add_reference_photo,
            f"live_{int(time.time())}.jpg",
            buf.tobytes(),
        )
        await hub.broadcast_state()
        return {"ok": True, "photo": photo, "profile": hub.boyka_matcher.get_summary()}

    @app.get("/api/brain/boyka-profile/photos/{filename}")
    async def api_get_boyka_photo(filename: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        target = safe_child_path(hub.boyka_matcher.refs_dir, filename)
        if not target.is_file():
            raise HTTPException(status_code=404, detail="תמונה לא נמצאה")
        return FileResponse(target, media_type="image/jpeg")

    @app.delete("/api/brain/boyka-profile/photos/{filename}")
    async def api_delete_boyka_photo(filename: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        safe_child_path(hub.boyka_matcher.refs_dir, filename)
        if not hub.boyka_matcher.delete_reference_photo(filename):
            raise HTTPException(status_code=404, detail="תמונה לא נמצאה")
        await hub.broadcast_state()
        return {"ok": True, "profile": hub.boyka_matcher.get_summary()}

    @app.post("/api/brain/deterrent/play/{rec_id}")
    async def api_play_recording(rec_id: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        rec = next((r for r in hub.cfg.recordings if r.get("id") == rec_id), None)
        if not rec:
            raise HTTPException(status_code=404, detail="הקלטה לא נמצאה")
        sent = await hub.play_recording_on_tablet(rec, reason="manual-trigger")
        return {"ok": True, "sent_to_tablet": sent}

    # --- Tablet Flashlight / Torch Control ---
    @app.post("/api/brain/flash/toggle")
    async def api_toggle_flash(payload: dict[str, Any] | None = None, pin: str | None = Query(default=None)):
        check_pin(pin)
        if payload and "enabled" in payload:
            hub.manual_flash_on = bool(payload["enabled"])
        else:
            hub.manual_flash_on = not hub.manual_flash_on
        if not hub.manual_flash_on:
            hub.flash_hold_until = 0.0
        await hub.sync_tablet_flash(hub.manual_flash_on, reason="manual")
        return {"ok": True, "flash_active": hub.flash_active, "manual_flash_on": hub.manual_flash_on}

    # --- Compressed Motion Video Clips + Google Drive Sync ---
    @app.get("/api/brain/clips")
    async def api_list_clips(pin: str | None = Query(default=None)):
        check_pin(pin)
        return {
            "clips": hub.recorder.list_clips(),
            "gdrive": hub.recorder.gdrive.get_status(hub.cfg),
            "recording": hub.recording_flags,
        }

    @app.get("/api/brain/clips/{filename}")
    async def api_get_clip(filename: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        target = safe_child_path(CLIPS_DIR, filename)
        if not target.is_file():
            raise HTTPException(status_code=404, detail="הקלטת וידאו לא נמצאה")
        return FileResponse(target, media_type="video/mp4", filename=target.name)

    @app.delete("/api/brain/clips/{filename}")
    async def api_delete_clip(filename: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        target = safe_child_path(CLIPS_DIR, filename)
        if not hub.recorder.delete_clip(target.name):
            raise HTTPException(status_code=404, detail="הקלטת וידאו לא נמצאה")
        await hub.broadcast_state()
        return {"ok": True}

    @app.post("/api/brain/clips/{filename}/sync")
    async def api_sync_clip(filename: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        target = safe_child_path(CLIPS_DIR, filename)
        if not target.is_file():
            raise HTTPException(status_code=404, detail="הקלטת וידאו לא נמצאה")
        ok, method = await asyncio.to_thread(hub.recorder.gdrive.upload_clip, target, hub.cfg)
        for c in hub.recorder.clips:
            if c.get("filename") == target.name:
                c["gdrive_status"] = "uploaded" if ok else "local_only"
                c["gdrive_method"] = method
        hub.recorder._save_index()
        return {"ok": ok, "method": method}

    @app.get("/api/brain/cameras/scan")
    async def api_scan_cameras(pin: str | None = Query(default=None)):
        check_pin(pin)
        found = await asyncio.to_thread(scan_local_cameras)
        return {"cameras": found}

    @app.post("/api/brain/gopro/connect")
    async def api_gopro_connect(payload: dict[str, Any], pin: str | None = Query(default=None)):
        check_pin(pin)
        src = str(payload.get("source") or "auto").strip()
        update_config(hub.cfg, {"gopro_source": src})
        if hub.start_hardware:
            hub.gopro.set_source(src)
        await hub.broadcast_state()
        return {"ok": True, "gopro": hub.gopro.get_info()}

    # --- Voice Recordings Management ---
    @app.get("/api/brain/recordings")
    async def api_list_recordings(pin: str | None = Query(default=None)):
        check_pin(pin)
        return {"recordings": hub.cfg.recordings}

    @app.post("/api/brain/recordings")
    async def api_upload_recording(
        file: UploadFile = File(...),
        name: str = Form("הקלטה קולית"),
        pin: str | None = Query(default=None),
    ):
        check_pin(pin)
        content = await file.read()
        if not content or len(content) > 15 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="קובץ שמע ריק או גדול מדי (מקסימום 15MB)")
        item = add_recording(hub.cfg, name=name, original_filename=file.filename or "voice.webm", content=content)
        await hub.broadcast_state()
        return {"ok": True, "recording": item, "recordings": hub.cfg.recordings}

    @app.patch("/api/brain/recordings/reorder")
    async def api_reorder_recordings(payload: dict[str, Any], pin: str | None = Query(default=None)):
        check_pin(pin)
        ids = payload.get("ids")
        if not isinstance(ids, list):
            raise HTTPException(status_code=400, detail="ids list required")
        by_id = {r["id"]: r for r in hub.cfg.recordings}
        reordered = [by_id[i] for i in ids if i in by_id]
        seen = {r["id"] for r in reordered}
        reordered.extend(r for r in hub.cfg.recordings if r["id"] not in seen)
        hub.cfg.recordings = reordered
        save_config(hub.cfg)
        await hub.broadcast_state()
        return {"ok": True, "recordings": hub.cfg.recordings}

    @app.patch("/api/brain/recordings/{rec_id}")
    async def api_update_recording(rec_id: str, payload: dict[str, Any], pin: str | None = Query(default=None)):
        check_pin(pin)
        rec = next((r for r in hub.cfg.recordings if r.get("id") == rec_id), None)
        if not rec:
            raise HTTPException(status_code=404, detail="הקלטה לא נמצאה")
        if "name" in payload:
            rec["name"] = str(payload["name"]).strip()[:60]
        if "enabled" in payload:
            rec["enabled"] = bool(payload["enabled"])
        save_config(hub.cfg)
        await hub.broadcast_state()
        return {"ok": True, "recording": rec, "recordings": hub.cfg.recordings}

    @app.delete("/api/brain/recordings/{rec_id}")
    async def api_delete_recording(rec_id: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        if not delete_recording(hub.cfg, rec_id):
            raise HTTPException(status_code=404, detail="הקלטה לא נמצאה")
        await hub.broadcast_state()
        return {"ok": True, "recordings": hub.cfg.recordings}

    @app.get("/api/brain/recordings/{rec_id}/file")
    async def api_get_recording_file(rec_id: str, pin: str | None = Query(default=None)):
        check_pin(pin)
        rec = next((r for r in hub.cfg.recordings if r.get("id") == rec_id), None)
        if not rec:
            raise HTTPException(status_code=404, detail="Not found")
        target = safe_child_path(RECORDINGS_DIR, str(rec.get("filename") or ""))
        if not target.is_file():
            raise HTTPException(status_code=404, detail="File missing")
        return FileResponse(target)

    # --- Events ---
    @app.get("/api/brain/events")
    async def api_get_events(pin: str | None = Query(default=None)):
        check_pin(pin)
        return {"events": hub.events}

    @app.delete("/api/brain/events")
    async def api_clear_events(pin: str | None = Query(default=None)):
        check_pin(pin)
        hub.events.clear()
        return {"ok": True}

    # --- Live Video Streams ---
    @app.get("/api/brain/snapshot/{cam_id}.jpg")
    async def api_snapshot(cam_id: str, overlay: int = 1, pin: str | None = Query(default=None)):
        check_pin(pin)
        jpg = hub.get_camera_jpeg(cam_id, overlay=bool(overlay) and hub.cfg.show_ai_overlay)
        return Response(content=jpg, media_type="image/jpeg", headers={"Cache-Control": "no-store"})

    @app.get("/api/brain/stream/{cam_id}.mjpeg")
    async def api_mjpeg_stream(cam_id: str, overlay: int = 1, pin: str | None = Query(default=None)):
        check_pin(pin)

        async def generator():
            while True:
                jpg = hub.get_camera_jpeg(cam_id, overlay=bool(overlay) and hub.cfg.show_ai_overlay)
                yield b"--frame\r\nContent-Type: image/jpeg\r\nContent-Length: " + str(len(jpg)).encode() + b"\r\n\r\n" + jpg + b"\r\n"
                await asyncio.sleep(0.09)

        return StreamingResponse(
            generator(),
            media_type="multipart/x-mixed-replace; boundary=frame",
            headers={"Cache-Control": "no-store, no-cache, must-revalidate", "X-Accel-Buffering": "no"},
        )

    # --- WebSocket: Android Tablet ---
    @app.websocket("/ws/tablet")
    async def ws_tablet(ws: WebSocket, pin: str | None = Query(default=None)):
        device = hub.auth.verify_session_cookie(ws.cookies.get(COOKIE_NAME))
        if not device:
            await ws.close(code=4401, reason="Authentication required")
            return
        required = (hub.cfg.room_pin or "").strip()
        if required and (pin or "").strip() != required:
            await ws.close(code=4401, reason="Invalid PIN")
            return

        await ws.accept()
        if hub.tablet_ws and hub.tablet_ws is not ws:
            try:
                await hub.tablet_ws.close(code=1000, reason="Replaced by new tablet connection")
            except Exception:
                pass
        hub.tablet_ws = ws
        logger.info("Tablet connected to Brain! (device=%s)", device["name"])
        await ws.send_json({"type": "hello", "frames": hub._tablet_total_frames})
        if hub.flash_active:
            await hub.send_to_tablet(
                {"type": "set-flash", "enabled": True, "screen_fallback": hub.cfg.flash_screen_fallback}
            )
        await hub.broadcast_state()

        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    break
                if msg.get("bytes"):
                    raw: bytes = msg["bytes"]
                    if len(raw) < 2:
                        continue
                    kind = raw[0]
                    payload = raw[1:]
                    if kind == BIN_TABLET_VIDEO:
                        hub.update_tablet_frame(payload)
                    elif kind == BIN_ROOM_AUDIO:
                        for v_ws, meta in list(hub.viewers.items()):
                            if meta.get("listening"):
                                try:
                                    await v_ws.send_bytes(raw)
                                except Exception:
                                    hub.viewers.pop(v_ws, None)
                        if hub.cfg.audio_alert_enabled:
                            now_ts = time.time()
                            hub.audio_monitor.suppressed = bool(
                                hub.fsm.talk_back_active
                                or hub.fsm.is_playing
                                or hub.test_active
                                or hub.fsm.state == "ACTIVE"
                                or (hub.fsm.last_play_finished_at and (now_ts - hub.fsm.last_play_finished_at) < 1.5)
                            )
                            alert = await asyncio.to_thread(hub.audio_monitor.feed, payload, now_ts)
                            if alert:
                                asyncio.create_task(hub._send_audio_alert(alert))
                elif msg.get("text"):
                    try:
                        parsed = json.loads(msg["text"])
                    except Exception:
                        continue
                    t = parsed.get("type")
                    if t == "telemetry":
                        hub.tablet_telemetry = parsed.get("data") or {}
                    elif t == "playback-finished":
                        hub.tablet_playback_error = ""
                        hub.fsm.notify_playback_finished()
                        hub._playback_done_event.set()
                        await hub.broadcast_state()
                    elif t == "playback-error":
                        hub.tablet_playback_error = str(parsed.get("error") or "שגיאה בהשמעת שמע בטאבלט")[:180]
                        logger.warning("Tablet reported playback error: %s", hub.tablet_playback_error)
                        hub.fsm.notify_playback_finished()
                        hub._playback_done_event.set()
                        await hub.broadcast_state()
                    elif t == "flash-off":
                        # The tablet user turned the light off by hand: stop both the manual and the auto flash.
                        hub.manual_flash_on = False
                        hub.flash_hold_until = 0.0
                        hub.flash_active = False
                        await hub.broadcast_state()
                    elif t == "test-sound":
                        # Touched from the tablet: play the first active recording to check the speaker.
                        enabled = get_enabled_sequence(hub.cfg)
                        rec = enabled[0] if enabled else next(iter(hub.cfg.recordings), None)
                        if rec:
                            await hub.play_recording_on_tablet(rec, reason="tablet-sound-test")
                    elif t == "ping":
                        await ws.send_json({"type": "pong", "frames": hub._tablet_total_frames})
        except WebSocketDisconnect:
            pass
        finally:
            if hub.tablet_ws is ws:
                hub.tablet_ws = None
                hub.flash_active = False
                hub.fsm.notify_playback_finished()
                hub._playback_done_event.set()
                logger.info("Tablet disconnected from Brain")
                await hub.broadcast_state()

    # --- WebSocket: Phone Viewers & PC Dashboard ---
    @app.websocket("/ws/viewer")
    async def ws_viewer(
        ws: WebSocket,
        name: str = Query(default="טלפון"),
        pin: str | None = Query(default=None),
    ):
        device = hub.auth.verify_session_cookie(ws.cookies.get(COOKIE_NAME))
        if not device:
            await ws.close(code=4401, reason="Authentication required")
            return
        required = (hub.cfg.room_pin or "").strip()
        if required and (pin or "").strip() != required:
            await ws.close(code=4401, reason="Invalid PIN")
            return

        await ws.accept()
        hub.viewers[ws] = {"name": name[:30], "device_id": device["id"], "listening": False}
        await ws.send_json({"type": "state", "data": hub.get_status_payload()})
        await ws.send_json({"type": "events", "events": hub.events})
        await hub.broadcast_state()

        try:
            while True:
                msg = await ws.receive()
                if msg["type"] == "websocket.disconnect":
                    break
                if msg.get("bytes"):
                    raw: bytes = msg["bytes"]
                    if len(raw) > 1 and raw[0] == BIN_TALK_AUDIO and hub.tablet_ws:
                        try:
                            await hub.tablet_ws.send_bytes(raw)
                        except Exception:
                            hub.tablet_ws = None
                elif msg.get("text"):
                    try:
                        parsed = json.loads(msg["text"])
                    except Exception:
                        continue
                    t = parsed.get("type")
                    if t == "listen":
                        hub.viewers[ws]["listening"] = bool(parsed.get("enabled"))
                    elif t == "talk-start":
                        hub.active_talker_ws = ws
                        hub.active_talker_name = str(parsed.get("speaker") or hub.viewers[ws]["name"])
                        hub.fsm.talk_back_active = True
                        await hub.send_to_tablet({"type": "stop-deterrent", "reason": "talk-back-active"})
                        if not hub.tablet_ws:
                            await ws.send_json(
                                {
                                    "type": "notice",
                                    "message": "הטאבלט לא מחובר למוח — הדיבור לא יישמע שם",
                                }
                            )
                        await hub.send_to_tablet(
                            {
                                "type": "talk-start",
                                "speaker": hub.active_talker_name,
                                "volume_boost": hub.cfg.tablet_volume_boost,
                            }
                        )
                        await hub.broadcast_state()
                    elif t == "talk-stop":
                        if hub.active_talker_ws is ws:
                            hub.active_talker_ws = None
                            hub.active_talker_name = None
                            hub.fsm.talk_back_active = False
                            await hub.send_to_tablet({"type": "talk-stop"})
                            await hub.broadcast_state()
                    elif t == "tablet-cmd":
                        await hub.send_to_tablet({"type": "cmd", "command": parsed.get("command")})
                    elif t == "ping":
                        await ws.send_json({"type": "pong"})
        except WebSocketDisconnect:
            pass
        finally:
            hub.viewers.pop(ws, None)
            if hub.active_talker_ws is ws:
                hub.active_talker_ws = None
                hub.active_talker_name = None
                hub.fsm.talk_back_active = False
                await hub.send_to_tablet({"type": "talk-stop"})
            await hub.broadcast_state()

    # --- Serve Built React PWA Frontend (dist/) ---
    if DIST_DIR.exists():
        assets_dir = DIST_DIR / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        dist_resolved = DIST_DIR.resolve()

        @app.get("/{full_path:path}")
        async def serve_spa(full_path: str):
            if full_path.startswith("api/") or full_path.startswith("ws/"):
                raise HTTPException(status_code=404, detail="Not found")
            if full_path and ".." not in full_path and "\x00" not in full_path:
                target = (dist_resolved / full_path).resolve()
                if target.is_file() and target.is_relative_to(dist_resolved):
                    return FileResponse(target)
            index_file = DIST_DIR / "index.html"
            if index_file.exists():
                return FileResponse(index_file)
            return JSONResponse({"ok": True, "message": "Esmeh Local Brain running"})

    return app


app = create_app(start_hardware=True)


if __name__ == "__main__":
    import uvicorn

    port = int(os.environ.get("ESMEH_PORT", "8000"))
    # Strictly bind to loopback 127.0.0.1 only (never 0.0.0.0)
    uvicorn.run("brain.server:app", host="127.0.0.1", port=port, reload=False)
