from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any

from .config import DATA_DIR

logger = logging.getLogger("esmeh.auth")

COOKIE_NAME = "esmeh_session"
SESSION_TTL_REMEMBER_SEC = 30 * 24 * 3600  # 30 days
SESSION_TTL_SHORT_SEC = 12 * 3600  # 12 hours when "Remember me" is unchecked
MAX_FAILED_ATTEMPTS = 5
LOCKOUT_DURATION_SEC = 15 * 60  # 15 minutes
SCRYPT_N = 16384
SCRYPT_R = 8
SCRYPT_P = 1
SCRYPT_DKLEN = 32


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes:
    pad = "=" * (-len(text) % 4)
    return base64.urlsafe_b64decode((text + pad).encode("ascii"))


def hash_password(password: str, salt_hex: str | None = None) -> tuple[str, str]:
    """Hashes a password using hashlib.scrypt with a random 16-byte salt."""
    salt = bytes.fromhex(salt_hex) if salt_hex else secrets.token_bytes(16)
    dk = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=SCRYPT_N,
        r=SCRYPT_R,
        p=SCRYPT_P,
        dklen=SCRYPT_DKLEN,
    )
    return dk.hex(), salt.hex()


def verify_password(password: str, expected_hash_hex: str, salt_hex: str) -> bool:
    try:
        actual_hex, _ = hash_password(password, salt_hex)
        return hmac.compare_digest(actual_hex, expected_hash_hex)
    except Exception:
        return False


def _chmod_600(path: Path) -> None:
    try:
        os.chmod(path, 0o600)
    except Exception:
        pass


class AuthManager:
    """
    Per-device password authentication, HMAC-signed session cookies,
    one-time device invite links, per-device revocation, IP rate limiting
    (5 failed attempts = 15-minute block), and login audit logging.
    Stored exclusively inside DATA_DIR (outside git).
    """

    def __init__(self, data_dir: Path | None = None) -> None:
        self.data_dir = Path(data_dir) if data_dir else DATA_DIR
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.db_path = self.data_dir / "auth.db"
        self.secret_path = self.data_dir / "session_secret.key"
        self.initial_password_path = self.data_dir / "initial_password.txt"
        self._lock = threading.RLock()
        self._secret = self._load_or_create_secret()
        self._init_db()
        self._bootstrap_initial_device()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=10.0)
        conn.row_factory = sqlite3.Row
        return conn

    def _load_or_create_secret(self) -> bytes:
        env_secret = os.environ.get("ESMEH_SESSION_SECRET", "").strip()
        if env_secret:
            return env_secret.encode("utf-8")
        if self.secret_path.exists():
            raw = self.secret_path.read_text(encoding="utf-8").strip()
            if len(raw) >= 32:
                return bytes.fromhex(raw) if all(c in "0123456789abcdefABCDEF" for c in raw) and len(raw) % 2 == 0 else raw.encode("utf-8")
        key = secrets.token_bytes(32)
        self.secret_path.write_text(key.hex(), encoding="utf-8")
        _chmod_600(self.secret_path)
        return key

    def _init_db(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS devices (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'phone',
                    password_hash TEXT NOT NULL,
                    salt TEXT NOT NULL,
                    created_at REAL NOT NULL,
                    revoked_at REAL
                );

                CREATE TABLE IF NOT EXISTS invites (
                    token TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    role TEXT NOT NULL DEFAULT 'phone',
                    created_at REAL NOT NULL,
                    expires_at REAL NOT NULL,
                    used_at REAL,
                    device_id TEXT
                );

                CREATE TABLE IF NOT EXISTS login_log (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    ts REAL NOT NULL,
                    ip TEXT NOT NULL,
                    device_id TEXT,
                    device_name TEXT,
                    success INTEGER NOT NULL,
                    reason TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS rate_limits (
                    ip TEXT PRIMARY KEY,
                    fail_count INTEGER NOT NULL,
                    first_fail_at REAL NOT NULL,
                    locked_until REAL NOT NULL
                );
                """
            )
            conn.commit()
        _chmod_600(self.db_path)

    def _bootstrap_initial_device(self) -> None:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT COUNT(*) AS c FROM devices WHERE revoked_at IS NULL").fetchone()
            if row and int(row["c"]) > 0:
                return
            env_pw = os.environ.get("ESMEH_ADMIN_PASSWORD", "").strip()
            initial_pw = env_pw if env_pw else secrets.token_urlsafe(12)
            pw_hash, salt = hash_password(initial_pw)
            dev_id = f"dev-{secrets.token_hex(6)}"
            now = time.time()
            conn.execute(
                "INSERT INTO devices (id, name, role, password_hash, salt, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)",
                (dev_id, "מחשב אסוס (ראשי)", "pc", pw_hash, salt, now),
            )
            conn.commit()

        if not env_pw:
            try:
                self.initial_password_path.write_text(
                    f"Initial Esmeh admin password (delete this file after saving):\n{initial_pw}\n",
                    encoding="utf-8",
                )
                _chmod_600(self.initial_password_path)
            except Exception:
                pass
            logger.warning("============================================================")
            logger.warning("ESMEH FIRST-TIME ADMIN PASSWORD GENERATED!")
            logger.warning("Saved locally to: %s", self.initial_password_path)
            logger.warning("Use it to sign in at /login, then create per-device invites.")
            logger.warning("============================================================")

    # --- Rate limiting (5 failures from one IP => 15-minute lockout) ---

    def check_rate_limit(self, ip: str, now: float | None = None) -> tuple[bool, int]:
        """Returns (allowed, retry_after_sec)."""
        ts = now if now is not None else time.time()
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT fail_count, first_fail_at, locked_until FROM rate_limits WHERE ip = ?", (ip,)).fetchone()
            if not row:
                return True, 0
            locked_until = float(row["locked_until"])
            if locked_until > ts:
                return False, max(1, int(locked_until - ts))
            # Lockout expired — reset stale row
            if locked_until > 0 or (ts - float(row["first_fail_at"])) > LOCKOUT_DURATION_SEC:
                conn.execute("DELETE FROM rate_limits WHERE ip = ?", (ip,))
                conn.commit()
            return True, 0

    def _record_failure(self, ip: str, now: float) -> tuple[int, int]:
        """Increments failure count for IP. Returns (fail_count, retry_after_sec)."""
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT fail_count, first_fail_at, locked_until FROM rate_limits WHERE ip = ?", (ip,)).fetchone()
            if not row or (now - float(row["first_fail_at"])) > LOCKOUT_DURATION_SEC:
                count = 1
                first_at = now
            else:
                count = int(row["fail_count"]) + 1
                first_at = float(row["first_fail_at"])
            locked_until = now + LOCKOUT_DURATION_SEC if count >= MAX_FAILED_ATTEMPTS else 0.0
            conn.execute(
                """
                INSERT INTO rate_limits (ip, fail_count, first_fail_at, locked_until)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(ip) DO UPDATE SET
                    fail_count = excluded.fail_count,
                    first_fail_at = excluded.first_fail_at,
                    locked_until = excluded.locked_until
                """,
                (ip, count, first_at, locked_until),
            )
            conn.commit()
            retry_after = int(locked_until - now) if locked_until > now else 0
            return count, retry_after

    def _clear_failures(self, ip: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM rate_limits WHERE ip = ?", (ip,))
            conn.commit()

    def _log_login(
        self,
        ip: str,
        success: bool,
        reason: str,
        device_id: str | None = None,
        device_name: str | None = None,
        now: float | None = None,
    ) -> None:
        ts = now if now is not None else time.time()
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO login_log (ts, ip, device_id, device_name, success, reason) VALUES (?, ?, ?, ?, ?, ?)",
                (ts, ip, device_id, device_name, 1 if success else 0, reason),
            )
            # Keep last 500 entries
            conn.execute(
                "DELETE FROM login_log WHERE id NOT IN (SELECT id FROM login_log ORDER BY id DESC LIMIT 500)"
            )
            conn.commit()

    # --- Cookie signing & verification ---

    def sign_session(self, device: dict[str, Any], remember_me: bool = True, now: float | None = None) -> tuple[str, int]:
        ts = now if now is not None else time.time()
        ttl = SESSION_TTL_REMEMBER_SEC if remember_me else SESSION_TTL_SHORT_SEC
        payload = {
            "did": str(device["id"]),
            "name": str(device["name"]),
            "role": str(device.get("role") or "phone"),
            "iat": int(ts),
            "exp": int(ts + ttl),
        }
        body = _b64url_encode(json.dumps(payload, separators=(",", ":"), ensure_ascii=False).encode("utf-8"))
        sig = hmac.new(self._secret, body.encode("ascii"), hashlib.sha256).hexdigest()
        return f"{body}.{sig}", ttl

    def verify_session_cookie(self, token: str | None, now: float | None = None) -> dict[str, Any] | None:
        if not token or "." not in token:
            return None
        try:
            body, sig = token.rsplit(".", 1)
            expected = hmac.new(self._secret, body.encode("ascii"), hashlib.sha256).hexdigest()
            if not hmac.compare_digest(sig, expected):
                return None
            payload = json.loads(_b64url_decode(body).decode("utf-8"))
            ts = now if now is not None else time.time()
            if float(payload.get("exp", 0)) <= ts:
                return None
            did = str(payload.get("did") or "")
            if not did:
                return None
            # Check live revocation status in DB
            with self._lock, self._connect() as conn:
                row = conn.execute(
                    "SELECT id, name, role, created_at, revoked_at FROM devices WHERE id = ?",
                    (did,),
                ).fetchone()
            if not row or row["revoked_at"] is not None:
                return None
            return {
                "id": str(row["id"]),
                "name": str(row["name"]),
                "role": str(row["role"]),
                "exp": int(payload["exp"]),
            }
        except Exception:
            return None

    # --- Authentication & Device management ---

    def authenticate(
        self,
        password: str,
        ip: str,
        remember_me: bool = True,
        device_name: str | None = None,
        now: float | None = None,
    ) -> dict[str, Any]:
        ts = now if now is not None else time.time()
        allowed, retry_after = self.check_rate_limit(ip, now=ts)
        if not allowed:
            self._log_login(ip, False, "rate-limited", device_name=device_name, now=ts)
            return {"ok": False, "status": 429, "detail": f"יותר מדי ניסיונות כושלים. נסה שוב בעוד {max(1, (retry_after + 59) // 60)} דקות.", "retry_after": retry_after}

        pw = (password or "").strip()
        if not pw:
            count, retry = self._record_failure(ip, ts)
            self._log_login(ip, False, "empty-password", device_name=device_name, now=ts)
            if retry > 0:
                return {"ok": False, "status": 429, "detail": "הכתובת נחסמה ל-15 דקות עקב ניסיונות כושלים.", "retry_after": retry}
            return {"ok": False, "status": 401, "detail": "סיסמה שגויה", "remaining_attempts": max(0, MAX_FAILED_ATTEMPTS - count)}

        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, role, password_hash, salt, created_at FROM devices WHERE revoked_at IS NULL ORDER BY created_at ASC"
            ).fetchall()

        matched: dict[str, Any] | None = None
        preferred = (device_name or "").strip()
        ordered = sorted(rows, key=lambda r: 0 if preferred and str(r["name"]) == preferred else 1)
        for r in ordered:
            if verify_password(pw, str(r["password_hash"]), str(r["salt"])):
                matched = {
                    "id": str(r["id"]),
                    "name": str(r["name"]),
                    "role": str(r["role"]),
                    "created_at": float(r["created_at"]),
                }
                break

        if not matched:
            count, retry = self._record_failure(ip, ts)
            self._log_login(ip, False, "invalid-password", device_name=preferred or None, now=ts)
            if retry > 0:
                return {"ok": False, "status": 429, "detail": "הגישה נחסמה ל-15 דקות לאחר 5 ניסיונות שגויים.", "retry_after": retry}
            return {
                "ok": False,
                "status": 401,
                "detail": "סיסמה שגויה",
                "remaining_attempts": max(0, MAX_FAILED_ATTEMPTS - count),
            }

        self._clear_failures(ip)
        self._log_login(ip, True, "password-ok", device_id=matched["id"], device_name=matched["name"], now=ts)
        cookie_val, ttl = self.sign_session(matched, remember_me=remember_me, now=ts)
        return {"ok": True, "status": 200, "device": matched, "cookie": cookie_val, "ttl": ttl, "remember_me": remember_me}

    def create_device(self, name: str, password: str, role: str = "phone") -> dict[str, Any]:
        clean_name = (name or "").strip()[:60]
        if not clean_name:
            raise ValueError("שם מכשיר נדרש")
        if len(password or "") < 6:
            raise ValueError("הסיסמה חייבת להכיל לפחות 6 תווים")
        pw_hash, salt = hash_password(password)
        dev_id = f"dev-{secrets.token_hex(6)}"
        now = time.time()
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO devices (id, name, role, password_hash, salt, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)",
                (dev_id, clean_name, role or "phone", pw_hash, salt, now),
            )
            conn.commit()
        return {"id": dev_id, "name": clean_name, "role": role or "phone", "created_at": now, "revoked_at": None}

    def create_invite(self, name: str, role: str = "phone", ttl_hours: float = 24.0) -> dict[str, Any]:
        clean_name = (name or "").strip()[:60] or "מכשיר חדש"
        clean_role = role if role in ("phone", "tablet", "pc") else "phone"
        token = secrets.token_urlsafe(24)
        now = time.time()
        expires_at = now + max(0.25, min(168.0, float(ttl_hours))) * 3600.0
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO invites (token, name, role, created_at, expires_at, used_at, device_id) VALUES (?, ?, ?, ?, ?, NULL, NULL)",
                (token, clean_name, clean_role, now, expires_at),
            )
            conn.commit()
        return {
            "token": token,
            "name": clean_name,
            "role": clean_role,
            "created_at": now,
            "expires_at": expires_at,
        }

    def inspect_invite(self, token: str, now: float | None = None) -> dict[str, Any] | None:
        ts = now if now is not None else time.time()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT token, name, role, created_at, expires_at, used_at FROM invites WHERE token = ?",
                ((token or "").strip(),),
            ).fetchone()
        if not row or row["used_at"] is not None or float(row["expires_at"]) <= ts:
            return None
        return {"name": str(row["name"]), "role": str(row["role"]), "expires_at": float(row["expires_at"])}

    def redeem_invite(
        self,
        token: str,
        password: str,
        ip: str,
        remember_me: bool = True,
        now: float | None = None,
    ) -> dict[str, Any]:
        ts = now if now is not None else time.time()
        allowed, retry_after = self.check_rate_limit(ip, now=ts)
        if not allowed:
            self._log_login(ip, False, "invite-rate-limited", now=ts)
            return {"ok": False, "status": 429, "detail": "הכתובת חסומה זמנית.", "retry_after": retry_after}

        pw = (password or "").strip()
        if len(pw) < 6:
            return {"ok": False, "status": 400, "detail": "הסיסמה חייבת להכיל לפחות 6 תווים"}

        clean_tok = (token or "").strip()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT token, name, role, expires_at, used_at FROM invites WHERE token = ?",
                (clean_tok,),
            ).fetchone()
            if not row or row["used_at"] is not None or float(row["expires_at"]) <= ts:
                conn.commit()
                self._record_failure(ip, ts)
                self._log_login(ip, False, "invalid-invite", now=ts)
                return {"ok": False, "status": 400, "detail": "קישור ההזמנה אינו תקף או שכבר נוצל"}

            pw_hash, salt = hash_password(pw)
            dev_id = f"dev-{secrets.token_hex(6)}"
            name = str(row["name"])
            role = str(row["role"])
            conn.execute(
                "INSERT INTO devices (id, name, role, password_hash, salt, created_at, revoked_at) VALUES (?, ?, ?, ?, ?, ?, NULL)",
                (dev_id, name, role, pw_hash, salt, ts),
            )
            conn.execute(
                "UPDATE invites SET used_at = ?, device_id = ? WHERE token = ?",
                (ts, dev_id, clean_tok),
            )
            conn.commit()

        self._clear_failures(ip)
        device = {"id": dev_id, "name": name, "role": role, "created_at": ts}
        self._log_login(ip, True, "invite-redeemed", device_id=dev_id, device_name=name, now=ts)
        cookie_val, ttl = self.sign_session(device, remember_me=remember_me, now=ts)
        return {"ok": True, "status": 200, "device": device, "cookie": cookie_val, "ttl": ttl, "remember_me": remember_me}

    def revoke_device(self, device_id: str, acting_device_id: str | None = None) -> tuple[bool, str]:
        now = time.time()
        with self._lock, self._connect() as conn:
            target = conn.execute(
                "SELECT id, name, revoked_at FROM devices WHERE id = ?", (device_id,)
            ).fetchone()
            if not target:
                return False, "המכשיר לא נמצא"
            if target["revoked_at"] is not None:
                return True, "המכשיר כבר בוטל"
            active_count = int(
                conn.execute("SELECT COUNT(*) AS c FROM devices WHERE revoked_at IS NULL").fetchone()["c"]
            )
            if active_count <= 1:
                return False, "לא ניתן לבטל את המכשיר הפעיל האחרון — הוסף מכשיר אחר קודם"
            conn.execute("UPDATE devices SET revoked_at = ? WHERE id = ?", (now, device_id))
            conn.commit()
        logger.info("Revoked device %s (%s) by %s", device_id, target["name"], acting_device_id or "system")
        return True, "המכשיר בוטל בהצלחה"

    def list_devices(self) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, name, role, created_at, revoked_at FROM devices ORDER BY revoked_at IS NOT NULL, created_at DESC"
            ).fetchall()
        return [dict(r) for r in rows]

    def list_active_invites(self, now: float | None = None) -> list[dict[str, Any]]:
        ts = now if now is not None else time.time()
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT token, name, role, created_at, expires_at FROM invites WHERE used_at IS NULL AND expires_at > ? ORDER BY created_at DESC",
                (ts,),
            ).fetchall()
        return [dict(r) for r in rows]

    def list_login_log(self, limit: int = 40) -> list[dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, ts, ip, device_id, device_name, success, reason FROM login_log ORDER BY id DESC LIMIT ?",
                (max(1, min(200, int(limit))),),
            ).fetchall()
        return [
            {
                "id": int(r["id"]),
                "ts": float(r["ts"]),
                "ip": str(r["ip"]),
                "device_id": r["device_id"],
                "device_name": r["device_name"],
                "success": bool(r["success"]),
                "reason": str(r["reason"]),
            }
            for r in rows
        ]
