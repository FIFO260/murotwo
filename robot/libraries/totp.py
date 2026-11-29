"""RFC 6238 TOTP (HMAC-SHA1, 30 s, 6 digits) with the standard library only.

The same algorithm as e2e/totp.ts — what Supabase and every authenticator app use. The suite signs the dedicated
e2e user in with it; the secret comes from .env.local (E2E_TOTP_SECRET) and is never logged.
"""

import base64
import hashlib
import hmac
import os
import struct
import time

STEP_SECONDS = 30


def base32_decode(secret: str) -> bytes:
    clean = secret.upper().replace(" ", "").replace("-", "").rstrip("=")
    return base64.b32decode(clean + "=" * (-len(clean) % 8))


def totp(secret: bytes, unix_seconds: float, digits: int = 6) -> str:
    counter = int(unix_seconds // STEP_SECONDS)
    digest = hmac.new(secret, struct.pack(">Q", counter), hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    binary = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(binary % 10**digits).zfill(digits)


def seconds_left_in_window(unix_seconds: float) -> float:
    return STEP_SECONDS - (unix_seconds % STEP_SECONDS)


def fresh_totp_code(min_seconds_left: float = 3) -> str:
    """Robot keyword: the current code for E2E_TOTP_SECRET. Waits for the next window when this one is about to
    end, so the code can't expire between typing and the server checking it. Assign it with the log level at NONE."""
    left = seconds_left_in_window(time.time())
    if left < float(min_seconds_left):
        time.sleep(left + 0.05)
    return totp(base32_decode(os.environ["E2E_TOTP_SECRET"]), time.time())


# Robot imports a module library's public functions as keywords; only this one is meant as a keyword.
__all__ = ["fresh_totp_code"]
