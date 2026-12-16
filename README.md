# Esmeh - Remote Pet Monitor PWA & Local AI Sofa Guardian (Public Showcase)

![Esmeh Architecture & Demo Mode Preview](docs/demo-preview.svg)

**Esmeh** is a privacy-first home pet monitoring system built in two layers: an installable **React + TypeScript PWA** that turns a spare Android tablet into a live camera, microphone and speaker for phones, and a local **Python/FastAPI + OpenCV + YOLOv8** "Local Brain" that watches the sofa and plays voice deterrent clips.

> **Showcase Notice:** This public repository is a sanitized portfolio copy with no secrets, no personal credentials, no tunnel tokens, no live camera URLs and no live home configuration. You can run the full stack locally in synthetic demo mode (`ESMEH_DEMO=1`) without a camera or tablet.

## Repository Model and Security

This repository (`Esmeh-showcase`) is the only public repo for Esmeh. It is a sanitized copy that updates automatically from the private source repository (`avivashke/Esmeh`) on every push to `main` (GitHub Actions workflow `sync-showcase.yml`).

The source repository stays private for security reasons. It holds the real home setup: household emails in the Cloudflare Access policy, the Named Tunnel configuration and scripts that talk to the live tablet camera, microphone and speaker on the local network. The Cloudflare setup files are excluded from the public copy, and real emails are replaced with `owner@example.com` and `partner@example.com` before each publish. The showcase repo has no path to the live home system.

---

## Key Features

### Remote Pet Monitor PWA (WebRTC)

- **Live Peer-to-Peer Video and Audio (WebRTC):** Streams video and audio directly from a home tablet (Android 10/11+) to mobile viewers, with optional Cloudflare Realtime TURN or Metered TURN relay support for strict cellular networks.
- **Low-Latency Two-Way Talk-Back:** Push-to-talk or continuous voice streaming from the phone microphone to the tablet speaker, including software gain boost for older tablet speakers and automatic alert suppression while talking.
- **Adaptive Spectral Distress Detection:** Real-time audio analysis detects repeated barking, whining, sustained vocalizations and unusual noise spikes. It captures a snapshot at detection time and sends background mobile push notifications through `ntfy.sh`.
- **One-Scan QR Pairing and Encrypted Signaling:** Scan a QR code on the tablet to pair phones automatically. Signaling payloads use PBKDF2-SHA256 and AES-256-GCM encryption and are coordinated through a stateful Cloudflare Durable Object (`RoomDO`).
- **Remote Camera and Device Controls:** Switch front and rear cameras, adjust stream quality and alert sensitivity, capture snapshots, monitor tablet battery level and toggle an OLED dark screen mode to prevent burn-in during 24/7 use.
- **Trilingual Mobile PWA (Hebrew / Spanish / English):** A global language switch appears on every screen. Hebrew renders right to left; Spanish and English render left to right.

### Local Brain and Sofa Guardian

- **Dual-Camera Edge Pipeline:** Uses the Android tablet as camera, room microphone, screen-flash illuminator and full-volume speaker. Supports an optional USB, GoPro or RTSP room camera through OpenCV.
- **Local YOLOv8 Detection and Deterrence:** A local Python/FastAPI brain runs YOLOv8s with yolov8n fallback, a calibrated visual profile of one dog, a two-stage zoomed scan on the sofa zone and a flicker-tolerant entry state machine (IDLE / CONFIRMING / ACTIVE).
- **Configurable Playback:** Choose the entry clip, trigger scope (sofa zone or full frame) and playback mode (off / once / sequence / loop). Human presence suppresses automatic playback, and the "Try Now" test endpoint runs a 10-second loop with auto-stop.
- **Motion Clips and Audio Alerts:** A pre/post-motion ring buffer saves compressed MP4 clips with optional Google Drive sync. A server-side spectral monitor listens to the 16 kHz room PCM stream for crying, whining or loud noise and sends alerts through the same `ntfy` and browser notification pipeline.
- **Home Sound and Speaker Check:** The PC dashboard streams room audio, the phone shows live tablet microphone status, and the tablet has a "Check Sound" button that plays the active clip at full volume.

---

## Architecture

```mermaid
flowchart LR
  Tablet["Android Tablet PWA\n(Camera, Mic, Speaker)"] <-->|"WebRTC / WebSocket"| Edge["Cloudflare Workers\n+ Durable Object RoomDO\n(Encrypted signaling, snapshots)"]
  Edge <-->|"HTTPS / WSS"| Phones["iOS / Android Viewer PWA\n(Live video, Talk-Back, Alerts)"]
  Tablet <-->|"Binary WebSocket\n(JPEG + 16kHz PCM)"| Brain["Local Brain (127.0.0.1)\nFastAPI + YOLOv8 + OpenCV + SQLite"]
  Cam2["Room Camera\n(GoPro / USB / RTSP)"] -->|"OpenCV Capture"| Brain
  Brain -->|"Compressed MP4"| Storage["Local Clips + Optional Drive Sync"]
  Brain <-->|"Outbound Named Tunnel\n(No Open Home Ports)"| CF["Cloudflare Named Tunnel\n+ Zero Trust Access (Email OTP)"]
  CF <-->|"HTTPS + WSS\n(HttpOnly HMAC Cookie)"| Phones
```

---

## Architecture and Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend PWA | React 18, TypeScript, Vite 6, `vite-plugin-pwa`, React Router, `lucide-react`, `qrcode` |
| Media and Audio | WebRTC PeerConnection, Web Audio API spectral analyzer, 16 kHz Int16 PCM WebSocket streaming |
| Edge Backend | Cloudflare Workers, Static Assets, SQLite-backed Durable Objects (`RoomDO`) |
| Push Notifications | `ntfy.sh` background push alerts |
| Local Brain | Python 3.12, FastAPI, Uvicorn, WebSockets, OpenCV, Ultralytics YOLOv8, SQLite |
| Security | Cloudflare Named Tunnel, Cloudflare Access (Zero Trust), scrypt password hashes, HMAC-SHA256 session cookies, AES-256-GCM, PBKDF2-SHA256 |
| Testing | Vitest, TypeScript strict checks (`lint` and `lint:worker`), pytest (`brain/test_brain.py`) |

---

## Defense-in-Depth Security Architecture

1. **Loopback-Only Binding:** `uvicorn` binds strictly to `127.0.0.1`, never `0.0.0.0`.
2. **Cloudflare Named Tunnel + Zero Trust Access:** A token-authenticated Named Tunnel is fronted by Cloudflare Access Email One-Time PIN allowlisting. The tunnel setup and real allowlist stay in the private source repo.
3. **Per-Device Authentication (`brain/auth.py`):**
   - SQLite-backed approved devices with salted `hashlib.scrypt` password hashes.
   - HMAC-SHA256 signed `HttpOnly`, `Secure`, `SameSite=Lax` cookies with 30-day "Remember me" expiry.
   - All pages, `/api/*` endpoints, WebSockets, MJPEG streams, snapshots and media requests require a valid, non-revoked session cookie.
   - IP rate limiting: 5 failed login attempts lock the source IP for 15 minutes with persistent login audit logs.
   - Device Management UI: generate single-use invite links and QRs per device, and revoke any device instantly.
4. **HTTP and Filesystem Hardening:** `X-Frame-Options: DENY`, strict Content Security Policy, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, request payload caps and path-traversal guards.
5. **Encrypted Remote Signaling and Transport:** PBKDF2-SHA256 and AES-256-GCM payload encryption, high-entropy room codes, short-lived TURN credentials, rate limiting, and room peer caps. Durable Object snapshots are validated, capped and purged after 24 hours. Live video and audio use WebRTC DTLS/SRTP and are not stored in the cloud.

---

## Quick Start - Demo Mode (No Camera Required)

Run the full Local Brain app locally with synthetic animated camera frames and real authentication:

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

Open <http://127.0.0.1:8000/login>, sign in with `DemoPassword123!`, and explore:

- `/brain-pc` - Local control center, synthetic camera stream, Sofa Zone Editor and Device Management.
- `/brain-viewer` - Mobile viewer with language switch, Voice Deterrent "Try Now", Motion Clips, room audio alerts and settings.

For the WebRTC edge stack locally:

```bash
npm run lint && npm run lint:worker
npm test
npm run build
npx wrangler dev --port 8787
```

Deployment to Cloudflare Workers and Durable Objects:

```bash
npm run build
npx wrangler deploy
```

Optional TURN secrets for cellular reliability: `CF_TURN_KEY_ID` + `CF_TURN_API_TOKEN` (Cloudflare Realtime TURN), or `METERED_APP_NAME` + `METERED_API_KEY` (Metered.ca). Set them with `npx wrangler secret put`.

---

## Running Tests

```bash
# Backend unit, security and WebSocket tests
python3 -m py_compile brain/*.py
pytest -v brain/test_brain.py

# Frontend type-check, unit tests and production build
npx tsc -b
npm test
npm run build
```

---

## License

This project is licensed under the [MIT License](./LICENSE).
