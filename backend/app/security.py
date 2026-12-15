import base64
import hashlib
import hmac
import secrets

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from starlette.concurrency import run_in_threadpool

from app.config import PRELOGIN_SECRET

_hasher = PasswordHasher()  # Argon2id with the library's recommended parameters
_DUMMY_HASH = _hasher.hash("timing-equaliser")


async def hash_auth_key(auth_key: str) -> str:
    # Argon2 is CPU-heavy and synchronous: run it in a thread so it doesn't block the event loop
    return await run_in_threadpool(_hasher.hash, auth_key)


async def verify_auth_key(stored_hash: str | None, auth_key: str) -> bool:
    """Same amount of work whether the user exists or not, so timing reveals nothing."""

    def verify() -> bool:
        try:
            _hasher.verify(stored_hash or _DUMMY_HASH, auth_key)
            return stored_hash is not None
        except (VerifyMismatchError, InvalidHashError):
            return False

    return await run_in_threadpool(verify)


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def fake_salt(email: str) -> str:
    """A stable, believable salt for emails that are not registered."""
    digest = hmac.new(PRELOGIN_SECRET.encode(), email.encode(), hashlib.sha256).digest()
    return base64.b64encode(digest[:16]).decode()
