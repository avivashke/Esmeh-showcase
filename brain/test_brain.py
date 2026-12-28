from __future__ import annotations

import os
import time

import pytest
from fastapi.testclient import TestClient

from brain.config import BrainConfig, CLIPS_DIR
from brain.detector import AnalysisResult, DetectionBox, DeterrentStateMachine, check_box_against_zones
from brain.server import BIN_ROOM_AUDIO, BIN_TABLET_VIDEO, BIN_TALK_AUDIO, create_app


def _login_client(client: TestClient, password: str, extra_headers: dict[str, str] | None = None):
    return client.post(
        "/api/auth/login",
        json={"password": password, "remember_me": True},
        headers=extra_headers or {},
    )


def test_sofa_zone_and_approach_margin():
    zones = [
        {
            "id": "sofa-1",
            "name": "ספה ראשית",
            "points": [[0.2, 0.4], [0.8, 0.4], [0.8, 0.8], [0.2, 0.8]],
        }
    ]
    w, h = 1000, 1000

    # Boyka strictly ON the sofa
    on_sofa = DetectionBox("dog", 16, 0.9, 400, 500, 550, 650)
    in_sofa, in_range, name = check_box_against_zones(on_sofa, zones, w, h, approach_margin_pct=8.0)
    assert in_sofa is True
    assert in_range is True
    assert name == "ספה ראשית"

    # Boyka approaching within 8% (80px) of the sofa left edge (x=200 -> box x2=150 -> 50px away)
    approaching = DetectionBox("dog", 16, 0.85, 60, 520, 150, 680)
    in_sofa, in_range, name = check_box_against_zones(approaching, zones, w, h, approach_margin_pct=8.0)
    assert in_sofa is False
    assert in_range is True
    assert name == "ספה ראשית"

    # Close-up dog box completely enclosing a smaller green zone
    small_zone = [{"id": "sofa-small", "name": "כורסה", "points": [[0.4, 0.4], [0.5, 0.4], [0.5, 0.5], [0.4, 0.5]]}]
    closeup = DetectionBox("dog", 16, 0.88, 250, 250, 700, 700)
    in_sofa, in_range, name = check_box_against_zones(closeup, small_zone, w, h, approach_margin_pct=0.0)
    assert in_sofa is True
    assert in_range is True
    assert name == "כורסה"

    # Boyka far away from the sofa (top-left corner)
    far = DetectionBox("dog", 16, 0.92, 10, 10, 90, 90)
    in_sofa, in_range, _ = check_box_against_zones(far, zones, w, h, approach_margin_pct=8.0)
    assert in_sofa is False
    assert in_range is False


def test_deterrent_state_machine_sequence_and_auto_stop():
    cfg = BrainConfig(
        auto_deterrent_enabled=True,
        ignore_when_human_present=True,
        enter_confirm_sec=1.0,
        exit_confirm_sec=2.0,
        recording_gap_sec=1.5,
    )
    recs = [
        {"id": "r1", "name": "בויקה רד!", "filename": "r1.wav", "enabled": True},
        {"id": "r2", "name": "לא! למטה!", "filename": "r2.wav", "enabled": True},
    ]
    fsm = DeterrentStateMachine()

    violation = AnalysisResult(engine="yolov8n", dog_detected=True, dog_in_violation=True, violating_zone="ספה")
    clear = AnalysisResult(engine="yolov8n", dog_detected=False, dog_in_violation=False)

    # t=10.0: first frame -> CONFIRMING, no playback yet
    act = fsm.tick(violation, cfg, recs, now=10.0)
    assert act.kind == "none"
    assert fsm.state == "CONFIRMING"

    # t=11.1: entry confirmed -> plays recording #1 in sequence!
    act = fsm.tick(violation, cfg, recs, now=11.1)
    assert act.kind == "play"
    assert act.violation_started is True
    assert act.recording["id"] == "r1"
    assert fsm.state == "ACTIVE"

    # Tablet finishes clip #1 at t=13.0
    fsm.notify_playback_finished(now=13.0)

    # t=14.0: within recording_gap_sec (1.5s) -> wait
    assert fsm.tick(violation, cfg, recs, now=14.0).kind == "none"

    # t=14.6: gap passed, Boyka STILL on sofa -> plays recording #2 in sequence!
    act = fsm.tick(violation, cfg, recs, now=14.6)
    assert act.kind == "play"
    assert act.recording["id"] == "r2"

    # Boyka leaves sofa at t=16.0 -> waits exit_confirm_sec (2.0s)
    assert fsm.tick(clear, cfg, recs, now=16.0).kind == "none"
    assert fsm.state == "ACTIVE"

    # t=18.2: Boyka stayed off sofa for >2.0s -> STOPS playback immediately!
    act = fsm.tick(clear, cfg, recs, now=18.2)
    assert act.kind == "stop"
    assert act.reason == "boyka-left-sofa"
    assert act.violation_ended is True
    assert fsm.state == "IDLE"


def test_deterrent_stops_immediately_when_disabled_or_human_present_or_talkback():
    cfg = BrainConfig(auto_deterrent_enabled=True, ignore_when_human_present=True, enter_confirm_sec=0.5)
    recs = [{"id": "r1", "name": "רד!", "filename": "r1.wav", "enabled": True}]
    violation = AnalysisResult(engine="yolov8n", dog_detected=True, dog_in_violation=True)

    # Start active violation
    fsm = DeterrentStateMachine()
    fsm.tick(violation, cfg, recs, now=1.0)
    assert fsm.tick(violation, cfg, recs, now=1.6).kind == "play"

    # Phone disables auto_deterrent -> immediate stop!
    cfg.auto_deterrent_enabled = False
    act = fsm.tick(violation, cfg, recs, now=2.0)
    assert act.kind == "stop"
    assert act.reason == "auto-disabled"

    # Re-enable and trigger again, then Aviv/Yuli sit next to Boyka (human detected)
    cfg.auto_deterrent_enabled = True
    fsm.tick(violation, cfg, recs, now=5.0)
    assert fsm.tick(violation, cfg, recs, now=5.6).kind == "play"
    with_human = AnalysisResult(engine="yolov8n", dog_detected=True, dog_in_violation=True, human_detected=True)
    act = fsm.tick(with_human, cfg, recs, now=6.0)
    assert act.kind == "stop"
    assert act.reason == "human-present"
    assert fsm.last_suppressed_reason == "human-present"

    # Trigger again, then Aviv starts live talk-back
    fsm.tick(violation, cfg, recs, now=10.0)
    assert fsm.tick(violation, cfg, recs, now=10.6).kind == "play"
    fsm.talk_back_active = True
    act = fsm.tick(violation, cfg, recs, now=11.0)
    assert act.kind == "stop"
    assert act.reason == "talk-back-active"


def test_security_auth_rate_limit_revocation_headers_and_traversal(tmp_path, monkeypatch):
    monkeypatch.setenv("ESMEH_ADMIN_PASSWORD", "StrongTestPass123!")
    app = create_app(start_hardware=False, data_dir=tmp_path)

    # Ensure a clip file exists for Range + path traversal checks
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    dummy_clip = CLIPS_DIR / "test_auth_clip.mp4"
    dummy_clip.write_bytes(b"0000ftypmp42" + b"X" * 2048)

    try:
        with TestClient(app) as client:
            # 1. Public health works & carries security headers
            r_health = client.get("/api/health")
            assert r_health.status_code == 200
            assert r_health.headers["x-frame-options"] == "DENY"
            assert "frame-ancestors 'none'" in r_health.headers["content-security-policy"]
            assert r_health.headers["x-content-type-options"] == "nosniff"
            assert r_health.headers["referrer-policy"] == "no-referrer"

            # 2. Unauthenticated requests to ALL protected endpoints & Range media & pages are blocked!
            assert client.get("/api/brain/config").status_code == 401
            assert client.get("/api/brain/status").status_code == 401
            assert client.get("/api/brain/stream/tablet.mjpeg").status_code == 401
            assert client.get("/api/brain/snapshot/tablet.jpg").status_code == 401
            assert (
                client.get("/api/brain/clips/test_auth_clip.mp4", headers={"Range": "bytes=0-100"}).status_code
                == 401
            )
            assert (
                client.get(
                    "/api/brain/recordings/builtin-firm-no/file", headers={"Range": "bytes=0-100"}
                ).status_code
                == 401
            )
            for page in ("/brain-pc", "/brain-tablet", "/brain-viewer", "/start", "/"):
                resp = client.get(page, follow_redirects=False)
                assert resp.status_code == 302
                assert resp.headers["location"].startswith("/login?next=")

            # Unauthenticated WebSockets rejected with 4401
            with pytest.raises(Exception):
                with client.websocket_connect("/ws/viewer"):
                    pass
            with pytest.raises(Exception):
                with client.websocket_connect("/ws/tablet"):
                    pass

            # 3. Rate limiting: 5 wrong passwords from one IP => 429 lockout for 15 minutes
            bad_ip = {"X-Forwarded-For": "203.0.113.55"}
            for i in range(4):
                r_bad = _login_client(client, f"wrong-{i}", extra_headers=bad_ip)
                assert r_bad.status_code == 401
            r_5th = _login_client(client, "wrong-4", extra_headers=bad_ip)
            assert r_5th.status_code == 429
            # Even right password from the blocked IP is still blocked!
            r_blocked = _login_client(client, "StrongTestPass123!", extra_headers=bad_ip)
            assert r_blocked.status_code == 429

            # 4. Valid login from clean IP succeeds and sets HttpOnly + SameSite=lax (+ Secure on HTTPS)
            r_ok = _login_client(
                client,
                "StrongTestPass123!",
                extra_headers={"X-Forwarded-For": "198.51.100.10", "X-Forwarded-Proto": "https"},
            )
            assert r_ok.status_code == 200
            set_cookie = r_ok.headers["set-cookie"]
            assert "HttpOnly" in set_cookie
            assert "Secure" in set_cookie
            assert "SameSite=lax" in set_cookie

            # Login via HTTP localhost for TestClient cookie jar
            r_local = _login_client(client, "StrongTestPass123!", extra_headers={"X-Forwarded-For": "198.51.100.11"})
            assert r_local.status_code == 200
            assert client.get("/api/brain/config").status_code == 200
            assert (
                client.get("/api/brain/clips/test_auth_clip.mp4", headers={"Range": "bytes=0-100"}).status_code
                in (200, 206)
            )

            # 5. Path traversal guard & oversized request limit (413)
            assert client.get("/api/brain/clips/..%2Fconfig.json").status_code in (400, 404)
            assert client.post("/api/brain/config", headers={"Content-Length": str(25 * 1024 * 1024)}).status_code == 413

            # 6. One-time invite link + single-device revocation without affecting admin device
            inv_resp = client.post("/api/auth/devices", json={"name": "Yuli Samsung", "role": "phone"})
            assert inv_resp.status_code == 200
            inv_token = inv_resp.json()["invite"]["token"]

            client2 = TestClient(app)
            redeem = client2.post(
                "/api/auth/redeem-invite",
                json={"token": inv_token, "password": "YuliPassword99!", "remember_me": True},
                headers={"X-Forwarded-For": "198.51.100.22"},
            )
            assert redeem.status_code == 200
            yuli_dev_id = redeem.json()["device"]["id"]
            assert client2.get("/api/brain/config").status_code == 200

            # Reusing one-time invite fails
            reuse = client2.post(
                "/api/auth/redeem-invite",
                json={"token": inv_token, "password": "AnotherPassword1!"},
                headers={"X-Forwarded-For": "198.51.100.23"},
            )
            assert reuse.status_code == 400

            # Admin revokes ONLY Yuli's device
            rev = client.post(f"/api/auth/devices/{yuli_dev_id}/revoke")
            assert rev.status_code == 200

            # Yuli's session is immediately invalidated while Admin remains authenticated!
            assert client2.get("/api/brain/config").status_code == 401
            assert client.get("/api/brain/config").status_code == 200

            # Login audit log captured failures + successes
            devs = client.get("/api/auth/devices").json()
            assert len(devs["login_log"]) >= 6
    finally:
        if dummy_clip.exists():
            dummy_clip.unlink()


def test_brain_api_websockets_and_try_now_deterrent(tmp_path, monkeypatch):
    monkeypatch.setenv("ESMEH_ADMIN_PASSWORD", "ApiTestPass123!")
    app = create_app(start_hardware=False, data_dir=tmp_path)
    with TestClient(app) as client:
        assert _login_client(client, "ApiTestPass123!").status_code == 200

        # Health & status
        r = client.get("/api/health")
        assert r.status_code == 200
        assert r.json()["backend"] == "local-brain"

        status = client.get("/api/brain/status").json()
        assert status["ok"] is True
        assert len(status["config"]["recordings"]) >= 2

        # Verify saving custom green sofa zone & deterrent_trigger persists to config
        custom_zones = [
            {"id": "sofa-custom", "name": "ספה ירוקה", "points": [[0.1, 0.3], [0.9, 0.3], [0.9, 0.9], [0.1, 0.9]]}
        ]
        patched = client.patch(
            "/api/brain/config",
            json={"sofa_zones": custom_zones, "deterrent_trigger": "sofa", "entry_mode": "loop"},
        ).json()
        assert patched["sofa_zones"][0]["name"] == "ספה ירוקה"
        assert patched["deterrent_trigger"] == "sofa"
        assert patched["entry_mode"] == "loop"

        # Toggle auto deterrent from phone
        t1 = client.post("/api/brain/deterrent/toggle", json={"enabled": False}).json()
        assert t1["auto_deterrent_enabled"] is False
        t2 = client.post("/api/brain/deterrent/toggle", json={"enabled": True}).json()
        assert t2["auto_deterrent_enabled"] is True

        # Upload custom voice recording from phone & delete
        up = client.post(
            "/api/brain/recordings",
            data={"name": "בויקה רד מהספה!"},
            files={"file": ("boyka.wav", b"RIFF0000WAVEfmt ", "audio/wav")},
        )
        assert up.status_code == 200
        new_id = up.json()["recording"]["id"]
        assert up.json()["recordings"][0]["id"] == new_id
        d = client.delete(f"/api/brain/recordings/{new_id}")
        assert d.status_code == 200

        # WebSocket tablet <-> viewer audio, talk-back, and Try Now loop auto-stop!
        with client.websocket_connect("/ws/tablet") as tablet_ws, client.websocket_connect(
            "/ws/viewer?name=Yuli"
        ) as viewer_ws:
            hello = tablet_ws.receive_json()
            assert hello["type"] == "hello"
            initial = viewer_ws.receive_json()
            assert initial["type"] == "state"
            _events = viewer_ws.receive_json()

            # Test "Try now" in loop mode with short timeout (0.6s) -> plays & auto-stops!
            test_res = client.post("/api/brain/deterrent/test", json={"loop_timeout_sec": 0.6})
            assert test_res.status_code == 200
            assert test_res.json()["mode"] == "loop"

            saw_play = False
            saw_stop = False
            deadline = time.time() + 3.0
            while time.time() < deadline and not (saw_play and saw_stop):
                msg = tablet_ws.receive_json()
                if msg.get("type") == "play-recording" and msg.get("reason") == "test-loop":
                    saw_play = True
                elif msg.get("type") == "stop-deterrent" and msg.get("reason") == "test-loop-timeout":
                    saw_stop = True
            assert saw_play is True
            assert saw_stop is True

            # Viewer enables room listening, tablet sends room audio chunk
            viewer_ws.send_json({"type": "listen", "enabled": True})
            time.sleep(0.05)
            tablet_ws.send_bytes(bytes([BIN_ROOM_AUDIO, 1, 2, 3, 4]))
            got_audio = None
            for _ in range(8):
                msg = viewer_ws.receive()
                if msg.get("bytes"):
                    got_audio = msg["bytes"]
                    break
            assert got_audio == bytes([BIN_ROOM_AUDIO, 1, 2, 3, 4])

            # Viewer starts live talk-back -> tablet receives talk-start + PCM bytes!
            viewer_ws.send_json({"type": "talk-start", "speaker": "יולי"})
            viewer_ws.send_bytes(bytes([BIN_TALK_AUDIO, 9, 8, 7, 6]))

            saw_talk_start = False
            saw_talk_bytes = False
            for _ in range(8):
                msg = tablet_ws.receive()
                if msg.get("text") and '"talk-start"' in msg["text"]:
                    saw_talk_start = True
                if msg.get("bytes") == bytes([BIN_TALK_AUDIO, 9, 8, 7, 6]):
                    saw_talk_bytes = True
                if saw_talk_start and saw_talk_bytes:
                    break
            assert saw_talk_start is True
            assert saw_talk_bytes is True

            # Tablet uploads JPEG video frame -> snapshot endpoint returns it!
            fake_jpg = b"\xff\xd8\xff\xe0TESTJPG\xff\xd9"
            tablet_ws.send_bytes(bytes([BIN_TABLET_VIDEO]) + fake_jpg)
            time.sleep(0.05)
            snap = client.get("/api/brain/snapshot/tablet.jpg?overlay=0")
            assert snap.status_code == 200
            assert snap.content == fake_jpg


def test_dark_sofa_motion_detection_and_compressed_clip_gdrive_sync(tmp_path):
    import cv2
    import numpy as np
    from brain.recorder import MotionRecordingManager, detect_motion_masks

    zones = [
        {
            "id": "sofa-1",
            "name": "ספה ראשית",
            "points": [[0.2, 0.4], [0.8, 0.4], [0.8, 0.9], [0.2, 0.9]],
        }
    ]
    dark_bg = np.full((360, 640, 3), 18, dtype=np.uint8)
    gray1, m1, sm1, _ = detect_motion_masks(None, dark_bg, zones, 1.0)
    assert m1 is False and sm1 is False

    # Simulate Boyka/Esmeh moving on the sofa in a dim room
    sofa_move = dark_bg.copy()
    cv2.rectangle(sofa_move, (220, 180), (420, 290), (140, 140, 140), -1)
    gray2, m2, sm2, _ = detect_motion_masks(gray1, sofa_move, zones, 1.0)
    assert m2 is True
    assert sm2 is True

    # Simulate movement strictly OUTSIDE the sofa (top-left corner)
    outside_move = dark_bg.copy()
    cv2.rectangle(outside_move, (5, 5), (95, 75), (200, 200, 200), -1)
    _, _, sm3, _ = detect_motion_masks(gray1, outside_move, zones, 1.0)
    assert sm3 is False

    # Test compressed MP4 recording + Google Drive Desktop sync folder copy
    clips_dir = tmp_path / "clips"
    gdrive_dir = tmp_path / "fake_gdrive"
    mgr = MotionRecordingManager(clips_dir=clips_dir)
    cfg = BrainConfig(
        motion_recording_enabled=True,
        motion_record_tablet=True,
        motion_sensitivity_pct=1.0,
        motion_post_sec=0.5,
        gdrive_sync_enabled=True,
        gdrive_local_sync_dir=str(gdrive_dir),
    )

    rec = mgr.recorders["tablet"]
    t = 100.0
    for _ in range(3):
        rec.feed_frame(dark_bg, cfg, check_sofa_zones=True, now=t)
        t += 0.2
    for step in range(5):
        moving = dark_bg.copy()
        cv2.rectangle(moving, (210 + step * 18, 180), (390 + step * 18, 290), (150, 150, 150), -1)
        is_rec, _ = rec.feed_frame(moving, cfg, check_sofa_zones=True, now=t)
        assert is_rec is True
        t += 0.2
    for _ in range(6):
        rec.feed_frame(sofa_move, cfg, check_sofa_zones=True, now=t)
        t += 0.2

    deadline = time.time() + 5.0
    while time.time() < deadline:
        clips = mgr.list_clips()
        if clips and clips[0].get("gdrive_status") == "uploaded":
            break
        time.sleep(0.1)

    clips = mgr.list_clips()
    assert len(clips) == 1
    assert clips[0]["gdrive_status"] == "uploaded"
    assert clips[0]["gdrive_method"] == "gdrive-desktop"
    assert (gdrive_dir / clips[0]["filename"]).exists()


def test_tablet_flash_trigger_websocket(tmp_path, monkeypatch):
    monkeypatch.setenv("ESMEH_ADMIN_PASSWORD", "FlashTestPass123!")
    app = create_app(start_hardware=False, data_dir=tmp_path)
    with TestClient(app) as client:
        assert _login_client(client, "FlashTestPass123!").status_code == 200
        with client.websocket_connect("/ws/tablet") as tablet_ws:
            hello = tablet_ws.receive_json()
            assert hello["type"] == "hello"

            res = client.post("/api/brain/flash/toggle", json={"enabled": True})
            assert res.status_code == 200
            assert res.json()["flash_active"] is True

            msg = tablet_ws.receive_json()
            assert msg["type"] == "set-flash"
            assert msg["enabled"] is True

            res2 = client.post("/api/brain/flash/toggle", json={"enabled": False})
            assert res2.json()["flash_active"] is False
            msg2 = tablet_ws.receive_json()
            assert msg2["type"] == "set-flash"
            assert msg2["enabled"] is False

        clips_resp = client.get("/api/brain/clips").json()
        assert isinstance(clips_resp["gdrive"]["folder_id"], str)


def test_fsm_flicker_grace_and_boyka_visual_matcher_and_simulate_zone(tmp_path, monkeypatch):
    import cv2
    import numpy as np
    from brain.boyka_matcher import BoykaVisualMatcher

    # 1. Flicker tolerance during CONFIRMING: brief missed frame MUST NOT abort auto-playback!
    cfg = BrainConfig(auto_deterrent_enabled=True, enter_confirm_sec=0.6, exit_confirm_sec=2.0)
    recs = [{"id": "r1", "name": "בויקה רד!", "filename": "r1.wav", "enabled": True}]
    fsm = DeterrentStateMachine()
    violation = AnalysisResult(engine="yolov8s", dog_detected=True, dog_in_violation=True, violating_zone="ספה")
    miss = AnalysisResult(engine="yolov8s", dog_detected=False, dog_in_violation=False)

    assert fsm.tick(violation, cfg, recs, now=10.0).kind == "none"
    assert fsm.state == "CONFIRMING"
    # Single missed frame 0.3s later — must remain CONFIRMING!
    assert fsm.tick(miss, cfg, recs, now=10.3).kind == "none"
    assert fsm.state == "CONFIRMING"
    # Detected again at 10.7s (>= 0.6s) -> fires automatic playback!
    act = fsm.tick(violation, cfg, recs, now=10.7)
    assert act.kind == "play"
    assert act.recording["id"] == "r1"
    assert fsm.state == "ACTIVE"

    # 2. BoykaVisualMatcher scores brindle warm coat higher than flat blue background
    matcher = BoykaVisualMatcher(data_dir=tmp_path / "matcher")
    brindle = np.full((120, 120, 3), (125, 145, 165), dtype=np.uint8)  # warm fawn BGR
    for x in range(0, 120, 8):
        cv2.line(brindle, (x, 0), (x + 10, 120), (55, 65, 75), 2)
    flat_blue = np.full((120, 120, 3), (220, 40, 20), dtype=np.uint8)
    assert matcher.score_crop(brindle) > matcher.score_crop(flat_blue) + 0.25

    # 3. End-to-end simulate-zone-entry + Boyka photo upload API
    monkeypatch.setenv("ESMEH_ADMIN_PASSWORD", "BoykaAutoPass123!")
    app = create_app(start_hardware=False, data_dir=tmp_path / "app")
    with TestClient(app) as client:
        assert _login_client(client, "BoykaAutoPass123!").status_code == 200

        # Upload a Boyka reference photo
        _, jpg_buf = cv2.imencode(".jpg", brindle)
        up = client.post(
            "/api/brain/boyka-profile/photos",
            files={"file": ("boyka_sofa.jpg", jpg_buf.tobytes(), "image/jpeg")},
        )
        assert up.status_code == 200
        fname = up.json()["photo"]["filename"]
        assert up.json()["profile"]["custom_photos_count"] == 1
        assert client.get(f"/api/brain/boyka-profile/photos/{fname}").status_code == 200
        assert client.delete(f"/api/brain/boyka-profile/photos/{fname}").status_code == 200

        # Connect tablet WS and trigger simulate-zone-entry -> tablet receives real play-recording!
        with client.websocket_connect("/ws/tablet") as tablet_ws:
            assert tablet_ws.receive_json()["type"] == "hello"
            sim = client.post("/api/brain/deterrent/simulate-zone-entry")
            assert sim.status_code == 200
            body = sim.json()
            assert body["ok"] is True
            assert body["sent_to_tablet"] is True
            ws_msg = tablet_ws.receive_json()
            assert ws_msg["type"] == "play-recording"
            assert ws_msg["reason"] == "auto-sofa-sim"



def test_deterrent_low_confidence_gate():
    # Regression (2026-12-28): a cream sofa cushion was detected as "dog" at
    # 0.63 confidence and fired the deterrent. With deterrent_min_confidence
    # set, the FSM must stay silent under the bar and still play above it.
    cfg = BrainConfig(
        auto_deterrent_enabled=True,
        enter_confirm_sec=0.5,
        exit_confirm_sec=2.0,
        deterrent_min_confidence=0.75,
    )
    recs = [{"id": "r1", "name": "רד!", "filename": "r1.wav", "enabled": True}]
    fsm = DeterrentStateMachine()

    cushion = AnalysisResult(
        engine="yolov8s", dog_detected=True, dog_in_violation=True,
        violating_zone="ספה", max_confidence=0.63,
    )
    assert fsm.tick(cushion, cfg, recs, now=10.0).kind == "none"
    assert fsm.tick(cushion, cfg, recs, now=11.0).kind == "none"
    assert fsm.state == "IDLE"
    assert fsm.last_suppressed_reason == "low-confidence"

    real_dog = AnalysisResult(
        engine="yolov8s", dog_detected=True, dog_in_violation=True,
        violating_zone="ספה", max_confidence=0.9,
    )
    assert fsm.tick(real_dog, cfg, recs, now=20.0).kind == "none"
    act = fsm.tick(real_dog, cfg, recs, now=20.6)
    assert act.kind == "play"
    assert act.recording["id"] == "r1"
