from __future__ import annotations

import logging
import platform
import socket
import threading
import time
from typing import Any

import cv2
import numpy as np

logger = logging.getLogger("esmeh.gopro")


def _try_start_gopro_usb_stream() -> str | None:
    """
    Attempts to detect a GoPro HERO8 connected via USB-C (GoPro Connect / RNDIS)
    or Wi-Fi AP (10.5.5.9) and start its live UDP stream on port 8554.
    """
    try:
        import urllib.request

        candidates = ["10.5.5.9"]
        # Scan local interfaces for GoPro USB-Ethernet subnet 172.2x.1xx.51
        try:
            hostname = socket.gethostname()
            for ip in socket.gethostbyname_ex(hostname)[2]:
                parts = ip.split(".")
                if len(parts) == 4 and parts[0] == "172":
                    candidates.insert(0, f"{parts[0]}.{parts[1]}.{parts[2]}.51")
        except Exception:
            pass

        for host in candidates:
            for endpoint in (
                f"http://{host}:8080/gp/gpWebcam/START",
                f"http://{host}/gp/gpControl/execute?p1=gpStream&c1=restart",
            ):
                try:
                    with urllib.request.urlopen(endpoint, timeout=1.5) as resp:
                        if resp.status == 200:
                            logger.info("Started GoPro stream via %s", endpoint)
                            return "udp://@:8554?overrun_nonfatal=1&fifo_size=50000000"
                except Exception:
                    continue
    except Exception:
        pass
    return None


def scan_local_cameras(max_index: int = 5) -> list[dict[str, Any]]:
    """Probes USB / GoPro Webcam camera indices available on the PC."""
    found: list[dict[str, Any]] = []
    backend = cv2.CAP_DSHOW if platform.system() == "Windows" else cv2.CAP_ANY
    for idx in range(max_index + 1):
        cap = cv2.VideoCapture(idx, backend)
        if cap.isOpened():
            ok, frame = cap.read()
            if ok and frame is not None:
                h, w = frame.shape[:2]
                label = f"מצלמה מקומית #{idx} ({w}x{h})"
                if idx == 0:
                    label += " — מצלמת המחשב המובנית"
                found.append({"index": idx, "source": str(idx), "label": label})
            cap.release()
    return found


class GoProCameraManager:
    """
    Continuously captures frames from GoPro HERO8 Black (USB-C Webcam Utility,
    direct GoPro USB-C/Wi-Fi UDP stream, or RTSP/HTTP URL) in a resilient background thread.
    """

    def __init__(self, source: str = "auto") -> None:
        self._source = source
        self._lock = threading.Lock()
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None
        self._latest_bgr: np.ndarray | None = None
        self._latest_jpeg: bytes | None = None
        self._latest_ts: float = 0.0
        self._fps: float = 0.0
        self._status: str = "ממתין לחיבור GoPro…"
        self._active_source: str = source

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(target=self._loop, name="gopro-capture", daemon=True)
        self._thread.start()

    def stop(self) -> None:
        self._stop_event.set()
        with self._lock:
            self._latest_bgr = None
            self._latest_jpeg = None
            self._latest_ts = 0.0
        if self._thread:
            self._thread.join(timeout=2.5)
            self._thread = None

    def set_source(self, source: str) -> None:
        self._source = source.strip() or "auto"
        self.stop()
        self.start()

    def get_frame(self) -> tuple[np.ndarray | None, float]:
        with self._lock:
            if self._latest_bgr is None:
                return None, 0.0
            return self._latest_bgr.copy(), self._latest_ts

    def get_jpeg(self) -> bytes | None:
        # Never hand out an old picture: a dead camera must look dead, not frozen.
        with self._lock:
            if self._latest_jpeg is None or (time.time() - self._latest_ts) > 2.5:
                return None
            return self._latest_jpeg

    def get_info(self) -> dict[str, Any]:
        with self._lock:
            online = self._latest_bgr is not None and (time.time() - self._latest_ts) < 5.0
            return {
                "online": online,
                "fps": round(self._fps, 1) if online else 0.0,
                "source": self._source,
                "active_source": self._active_source,
                "status": self._status,
            }

    def _open_capture(self) -> tuple[cv2.VideoCapture | None, str]:
        src = self._source
        backend = cv2.CAP_DSHOW if platform.system() == "Windows" else cv2.CAP_ANY

        if src == "gopro-usb":
            url = _try_start_gopro_usb_stream()
            if url:
                cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
                if cap.isOpened():
                    return cap, url
            return None, "gopro-usb (לא זוהתה GoPro)"

        if src in ("none", "off", "כבוי"):
            return None, "כבוי"

        if src == "auto":
            # Never use index 0: on a laptop that is the built-in camera, not a GoPro.
            # Only look for an external camera (GoPro Webcam shows up as index 1 or higher), then try the GoPro USB API.
            for idx in (1, 2, 3):
                cap = cv2.VideoCapture(idx, backend)
                if cap.isOpened():
                    cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
                    cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
                    ok, frame = cap.read()
                    if ok and frame is not None:
                        return cap, f"webcam:{idx}"
                    cap.release()
            url = _try_start_gopro_usb_stream()
            if url:
                cap = cv2.VideoCapture(url, cv2.CAP_FFMPEG)
                if cap.isOpened():
                    return cap, url
            return None, "לא נמצאה מצלמת GoPro/USB"

        if src.isdigit():
            # An explicit index chosen by the user (for example "0" for the laptop camera) is used as given.
            idx = int(src)
            cap = cv2.VideoCapture(idx, backend)
            if cap.isOpened():
                cap.set(cv2.CAP_PROP_FRAME_WIDTH, 1280)
                cap.set(cv2.CAP_PROP_FRAME_HEIGHT, 720)
                return cap, f"webcam:{idx}"
            return None, f"webcam:{idx} לא זמינה"

        # Custom URL (udp://, rtsp://, http://)
        cap = cv2.VideoCapture(src, cv2.CAP_FFMPEG)
        if cap.isOpened():
            return cap, src
        return None, src

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            cap, desc = self._open_capture()
            if cap is None:
                with self._lock:
                    if desc == "כבוי":
                        self._status = "מצלמת המרחב כבויה — הטאבלט משמש כמצלמה היחידה"
                    else:
                        self._status = f"אין מצלמת מרחב ({desc}) — חבר מצלמה USB ובחר אותה בדף הבקרה"
                    self._active_source = desc
                self._stop_event.wait(3.0)
                continue

            with self._lock:
                self._status = f"מחובר ({desc})"
                self._active_source = desc

            frames = 0
            fps_start = time.time()
            fail_count = 0

            try:
                while not self._stop_event.is_set():
                    ok, frame = cap.read()
                    if not ok or frame is None:
                        fail_count += 1
                        if fail_count > 20:
                            break
                        time.sleep(0.05)
                        continue
                    fail_count = 0

                    # Downscale huge 4K frames to crisp 960px wide for fast AI + smooth phone streaming
                    h, w = frame.shape[:2]
                    if w > 960:
                        scale = 960.0 / w
                        frame = cv2.resize(frame, (960, int(h * scale)), interpolation=cv2.INTER_AREA)

                    ok_jpg, buf = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 72])
                    now = time.time()
                    frames += 1
                    elapsed = now - fps_start
                    fps = self._fps
                    if elapsed >= 1.0:
                        fps = frames / elapsed
                        frames = 0
                        fps_start = now

                    with self._lock:
                        self._latest_bgr = frame
                        if ok_jpg:
                            self._latest_jpeg = buf.tobytes()
                        self._latest_ts = now
                        self._fps = fps

                    # Cap capture loop to ~15 FPS to keep Asus laptop cool 24/7
                    time.sleep(0.055)
            finally:
                cap.release()
                with self._lock:
                    self._status = "החיבור ל-GoPro נקטע — מתחבר מחדש…"
                self._stop_event.wait(1.5)
