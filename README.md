# Esmeh — AI Smart Pet Monitor & Sofa Guardian (Public Showcase)

![Esmeh Architecture & Demo Mode Preview](docs/demo-preview.svg)

**Esmeh** is a full-stack, privacy-first home pet monitoring and automated sofa-deterrence system built with **React + TypeScript (PWA)** and a local **FastAPI + OpenCV + YOLOv8** edge server ("Local Brain").

> **Showcase Notice:** This public repository is a sanitized portfolio copy containing **zero secrets, zero personal credentials/emails, zero tunnel tokens, and zero live camera URLs**. You can run the entire stack locally in **Synthetic Demo Mode (`ESMEH_DEMO=1`)** without any physical camera or tablet.

## Repository Model and Security

This repository (`Esmeh-showcase`) is the only public repo for Esmeh. It is a sanitized copy that updates automatically from the private source repository (`avivashke/Esmeh`) on every push to `main` (GitHub Actions workflow `sync-showcase.yml`).

The source repository stays private for security reasons. It holds the real home setup: household emails in the Cloudflare Access policy, the tunnel configuration, and scripts that talk to the live tablet camera, microphone and speaker on the local network. Publishing that code would expose who can reach the live home system and how it is wired.

The sync workflow copies code from the private source and removes personal data before each publish. It replaces real emails with `owner@example.com` and `partner@example.com`, and it never overwrites this README or the docs. The showcase repo has no path to the live home system: it runs in synthetic demo mode only.

---

## Key Capabilities

- **Dual-Camera Edge Pipeline**:
  - Repurposes an old Android 10/11 tablet (browser PWA) as a live camera, room microphone, flashlight/screen-flash illuminator, and full-volume Web Audio speaker.
  - Optional secondary USB / GoPro / RTSP room camera via OpenCV.
- **On-Device Computer Vision & Deterministic Deterrence FSM** (`brain/detector.py`):
  - Local **YOLOv8n** dog/person detection (with automatic OpenCV MOG2 motion fallback when YOLO weights aren't installed).
  - Interactive normalized polygon **Sofa Zone Editor** (`src/components/SofaZoneEditor.tsx`) with configurable approach-margin halo and exact raster box-vs-polygon overlap detection.
  - Configurable entry modes (**Off / Once / Sequence / Loop**), trigger scope (**Sofa Zone** or **Full Frame**), human-presence auto-suppression, and a **"Try Now"** test endpoint (`POST /api/brain/deterrent/test`) with a 10-second loop auto-stop.
- **Real-Time Bidirectional Audio**:
  - Low-latency 16 kHz Int16 PCM WebSocket streaming for listening to the room and live Push-to-Talk / Hands-Free talk-back (automatically pauses automated clips when a human speaks).
- **Motion-Triggered Compressed Recording & Cloud Sync** (`brain/recorder.py`):
  - Pre/post-motion ring buffer encoded into compressed MP4 clips with optional Google Drive sync.
- **Cry & Loud-Noise Alerts from the Tablet Microphone** (`brain/audio_monitor.py`):
  - Server-side spectral detector listens to the 16 kHz room PCM stream, looks for sustained crying/whining or loud noise, and triggers the same event, `ntfy` push, and phone chime/browser notification pipeline as the deterrent. Sensitivity is configurable from the phone and PC UI.
- **Home Sound & Speaker Check**:
  - PC dashboard "Listen Home" streams room audio, the phone shows live tablet microphone status, and the tablet has a "Check Sound" button that plays the active clip at full volume to verify the speaker.
- **Single-Use Per-Device Invites**:
  - Each phone or tablet is paired with its own named invite link/QR (for example "Yuli's iPhone") and has a personal password, so one device can be revoked without affecting the others.
- **Trilingual Mobile PWA (Hebrew / Spanish / English)**:
  - Installable Progressive Web App with a global floating language button (`עב / ES / EN`) shown on every screen, persisted in `localStorage` and overridable with `?lang=es|en` (`src/lib/i18n.tsx`, `src/lib/i18nEs.ts`, `src/lib/i18nExtra.ts`). Hebrew renders `RTL`; Spanish and English render `LTR`. Invites named Yuli start in Spanish automatically until the user picks another language.

---

## Architecture

```mermaid
flowchart LR
  Tablet["Android Tablet PWA\n(Camera, Mic, Torch, Speaker)"] <-->|"Binary WebSocket\n(JPEG + 16kHz PCM)"| Brain["Local Brain (127.0.0.1)\nFastAPI + YOLOv8 + OpenCV + SQLite"]
  Cam2["Room Camera\n(GoPro / USB / RTSP)"] -->|"OpenCV Capture"| Brain
  Brain -->|"Compressed MP4"| Storage["Local Clips + Optional Drive Sync"]
  Brain <-->|"Outbound Named Tunnel\n(No Open Home Ports)"| CF["Cloudflare Named Tunnel\n+ Zero Trust Access (Email OTP)"]
  CF <-->|"HTTPS + WSS\n(HttpOnly HMAC Cookie)"| Phones["iOS / Android Viewer PWA\n(Live MJPEG, Talk-Back, Zone Editor)"]
```

---

## Defense-in-Depth Security Architecture

1. **Loopback-Only Binding**: `uvicorn` binds strictly to `127.0.0.1` (never `0.0.0.0`).
2. **Cloudflare Named Tunnel + Zero Trust Access** (`cloudflare/SETUP.md`, `cloudflare/access-policy.json`):
   - Replaces ephemeral public URLs with a token-authenticated Named Tunnel (token loaded strictly from env var or gitignored local file) fronted by Cloudflare Access Email One-Time PIN allowlisting.
3. **Per-Device Authentication (`brain/auth.py`)**:
   - SQLite-backed approved devices with salted `hashlib.scrypt` password hashes (never plaintext).
   - HMAC-SHA256 signed `HttpOnly`, `Secure` (HTTPS), `SameSite=Lax` cookies with 30-day "Remember me" expiry.
   - All pages, `/api/*` endpoints, WebSockets (`/ws/tablet`, `/ws/viewer`), MJPEG streams, snapshots, and `Range` video/audio requests require a valid, non-revoked session cookie.
   - **IP Rate Limiting**: 5 failed login attempts lock out the source IP for 15 minutes (`HTTP 429`) with persistent login audit logs.
   - **Device Management UI** (`src/components/DeviceManager.tsx`): generate single-use invite links/QRs per device and revoke any single device instantly without disrupting other devices.
4. **HTTP & Filesystem Hardening**:
   - `X-Frame-Options: DENY`, strict `Content-Security-Policy` (`frame-ancestors 'none'`), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
   - 20 MB request payload cap (`HTTP 413`) and canonical path-traversal guards on all media routes.

---

## Quick Start — Demo Mode (No Camera Required)

Run the full app locally with synthetic animated camera frames and real authentication in under 2 minutes:

```bash
# 1. Install frontend dependencies and build the PWA bundle
npm install
npm run build

# 2. Create Python environment and install backend dependencies
python3 -m venv brain/.venv
source brain/.venv/bin/activate
pip install -r brain/requirements.txt

# 3. Start Esmeh Local Brain in Demo Mode on 127.0.0.1:8000
export ESMEH_DEMO=1
export ESMEH_TUNNEL=0
export ESMEH_ADMIN_PASSWORD="DemoPassword123!"
python3 -m uvicorn brain.server:app --host 127.0.0.1 --port 8000
```

Then open **<http://127.0.0.1:8000/login>**, sign in with `DemoPassword123!`, and explore:
- `/brain-pc` — Local control center, live synthetic camera stream, Sofa Zone Editor, and Device Management.
- `/brain-viewer` — Mobile phone viewer (global Hebrew / Spanish / English switch, Favorite Places map, Voice Deterrent "Try Now", Motion Clips, room audio alerts, and Settings).

---

## Running Tests

```bash
# Backend unit + security + WebSocket tests
python3 -m py_compile brain/*.py
pytest -v brain/test_brain.py

# Frontend type-check, unit tests, and production build
npx tsc -b
npm test
npm run build
```

---

## Tech Stack

- **Frontend:** React 18, TypeScript, Vite, Vite PWA (`workbox`), Web Audio API, SVG Polygon Editor
- **Backend:** Python 3.12, FastAPI, Uvicorn, WebSockets, OpenCV, Ultralytics YOLOv8, SQLite (`hashlib.scrypt` + HMAC-SHA256)
- **Networking & Edge Security:** Cloudflare Named Tunnel (`cloudflared`), Cloudflare Access (Zero Trust)
