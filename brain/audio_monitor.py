"""Room audio monitoring from the tablet microphone (16kHz mono Int16 PCM).

Detects a sustained cry/whine-like tone or loud noise and returns an alert.
Pure logic, no I/O, so it can be tested directly.
"""
from __future__ import annotations

import time
from dataclasses import dataclass

import numpy as np

SAMPLE_RATE = 16000

PROFILES: dict[str, dict[str, float]] = {
    "low": {"min_rms": 0.12, "snr": 3.0, "cry_sec": 2.0, "loud_sec": 2.0, "cooldown": 30.0},
    "medium": {"min_rms": 0.07, "snr": 2.5, "cry_sec": 1.2, "loud_sec": 1.2, "cooldown": 20.0},
    "high": {"min_rms": 0.045, "snr": 2.0, "cry_sec": 0.8, "loud_sec": 0.8, "cooldown": 12.0},
}


@dataclass
class AudioAlert:
    kind: str  # "cry" | "loud"
    title: str
    detail: str
    level: int  # 0..100


def analyze_pcm16(pcm: bytes, sample_rate: int = SAMPLE_RATE) -> tuple[float, float, float]:
    """Returns (rms, cry_band_ratio, cry_band_tonality) for a PCM16 chunk."""
    usable = len(pcm) - (len(pcm) % 2)
    if usable < 2:
        return 0.0, 0.0, 0.0
    x = np.frombuffer(pcm[:usable], dtype="<i2").astype(np.float32) / 32768.0
    rms = float(np.sqrt(np.mean(x * x)))

    win = 2048
    seg = x[-win:] if x.size > win else np.pad(x, (0, win - x.size))
    spec = np.abs(np.fft.rfft(seg * np.hanning(win)))
    freqs = np.fft.rfftfreq(win, 1.0 / sample_rate)
    total = float(np.sum(spec[1:] ** 2)) + 1e-12
    band = spec[(freqs >= 900.0) & (freqs <= 4500.0)]
    if band.size == 0:
        return rms, 0.0, 0.0
    ratio = float(np.sum(band ** 2)) / total
    tonality = float(band.max() / max(float(band.mean()), 1e-9))
    return rms, ratio, tonality


class RoomAudioMonitor:
    """Stateful detector: sustained cry/whine tone or loud noise from the room microphone."""

    def __init__(self, sensitivity: str = "medium") -> None:
        self.sensitivity = sensitivity if sensitivity in PROFILES else "medium"
        self.noise_floor = 0.02
        self.cry_sec = 0.0
        self.loud_sec = 0.0
        self.last_alert_at = 0.0
        self.suppressed = False

    def set_sensitivity(self, sensitivity: str) -> None:
        if sensitivity in PROFILES and sensitivity != self.sensitivity:
            self.sensitivity = sensitivity
            self.reset()

    def reset(self) -> None:
        self.cry_sec = 0.0
        self.loud_sec = 0.0

    def feed(self, pcm: bytes, now: float | None = None) -> AudioAlert | None:
        ts = time.time() if now is None else now
        usable = len(pcm) - (len(pcm) % 2)
        if usable < 256:
            return None
        duration = (usable / 2) / SAMPLE_RATE
        rms, band_ratio, tonality = analyze_pcm16(pcm[:usable], SAMPLE_RATE)
        profile = PROFILES[self.sensitivity]
        threshold = max(profile["min_rms"], self.noise_floor * profile["snr"])
        is_active = rms > threshold

        if not is_active:
            self.noise_floor = max(0.006, min(0.12, self.noise_floor * 0.97 + rms * 0.03))

        if self.suppressed:
            self.reset()
            return None

        # Crying / whining: sustained tonal energy in the high band, not just broadband noise.
        cry_like = is_active and band_ratio > 0.30 and tonality >= 8.0
        if cry_like:
            self.cry_sec = min(5.0, self.cry_sec + duration)
        else:
            self.cry_sec = max(0.0, self.cry_sec - duration * 2.0)

        if is_active:
            self.loud_sec = min(5.0, self.loud_sec + duration)
        else:
            self.loud_sec = max(0.0, self.loud_sec - duration)

        if self.last_alert_at and (ts - self.last_alert_at) < profile["cooldown"]:
            return None

        kind: str | None = None
        if self.cry_sec >= profile["cry_sec"]:
            kind = "cry"
        elif self.loud_sec >= profile["loud_sec"]:
            kind = "loud"
        if not kind:
            return None

        self.last_alert_at = ts
        self.reset()
        level = int(min(100, round(rms * 250)))
        if kind == "cry":
            return AudioAlert(
                kind="cry",
                title="נשמע בכי או יללה בבית",
                detail=f"זוהה צליל בכי/מצוקה ממושך מהמיקרופון של הטאבלט (עוצמה {level}%)",
                level=level,
            )
        return AudioAlert(
            kind="loud",
            title="נשמע רעש חזק בבית",
            detail=f"זוהה רעש חזק וממושך מהמיקרופון של הטאבלט (עוצמה {level}%)",
            level=level,
        )
