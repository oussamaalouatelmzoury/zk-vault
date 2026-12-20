from fastapi import APIRouter, HTTPException

from app import queries
from app.config import (
    DEFAULT_KDF_ITERATIONS,
    LOGIN_MAX_FAILURES,
    LOGIN_WINDOW_MINUTES,
    SESSION_TTL_HOURS,
)
from app.deps import Conn, CurrentUser
from app.schemas import (
    ChangePasswordIn,
    DeleteAccountIn,
    LoginIn,
    LoginOut,
    Me,
    PreloginIn,
    PreloginOut,
    RegisterIn,
    Session,
)
from app.security import (
    fake_salt,
    hash_auth_key,
    hash_token,
    new_session_token,
    verify_auth_key,
)

router = APIRouter(prefix="/v1/auth", tags=["auth"])


async def start_session(conn, user_id) -> dict:
    token = new_session_token()
    expires_at = await conn.fetchval(
        queries.INSERT_SESSION, hash_token(token), user_id, SESSION_TTL_HOURS
    )
    return {"token": token, "expires_at": expires_at}


async def check_auth_key(conn, user_id, auth_key: str, message: str) -> None:
    """Ask for the password again before sensitive actions. 403, not 401: the session is valid."""
    stored_hash = await conn.fetchval(queries.AUTH_HASH_BY_ID, user_id)
    if not await verify_auth_key(stored_hash, auth_key):
        raise HTTPException(403, message)


@router.post("/prelogin", response_model=PreloginOut)
async def prelogin(body: PreloginIn, conn: Conn):
    """Return the key derivation parameters the browser needs before logging in."""
    email = body.email.lower()
    row = await conn.fetchrow(queries.USER_BY_EMAIL, email)
    if row is None:
        return {"kdf_salt": fake_salt(email), "kdf_iterations": DEFAULT_KDF_ITERATIONS}
    return {"kdf_salt": row["kdf_salt"], "kdf_iterations": row["kdf_iterations"]}


@router.post("/register", response_model=Session, status_code=201)
async def register(body: RegisterIn, conn: Conn):
    """Create an account. The server never receives the master password."""
    auth_hash = await hash_auth_key(body.auth_key)
    async with conn.transaction():
        user_id = await conn.fetchval(
            queries.INSERT_USER,
            body.email.lower(),
            body.kdf_salt,
            body.kdf_iterations,
            auth_hash,
            body.vault_key.iv,
            body.vault_key.ciphertext,
        )
        if user_id is None:
            raise HTTPException(409, "Email already registered")
        return await start_session(conn, user_id)


@router.post("/login", response_model=LoginOut)
async def login(body: LoginIn, conn: Conn):
    """Check the auth key and return a session token plus the encrypted vault key.

    After LOGIN_MAX_FAILURES failed attempts for an email inside the window, answer 429.
    Unknown emails are counted too, so the limit does not reveal which accounts exist.
    """
    email = body.email.lower()

    failures = await conn.fetchval(queries.RECENT_FAILURES, email, LOGIN_WINDOW_MINUTES)
    if failures >= LOGIN_MAX_FAILURES:
        raise HTTPException(
            429,
            "Too many failed attempts. Try again later.",
            headers={"Retry-After": str(LOGIN_WINDOW_MINUTES * 60)},
        )

    row = await conn.fetchrow(queries.USER_BY_EMAIL, email)
    if not await verify_auth_key(row["auth_hash"] if row else None, body.auth_key):
        await conn.execute(queries.INSERT_FAILURE, email)
        raise HTTPException(401, "Invalid email or password")

    await conn.execute(queries.CLEAR_FAILURES, email)
    session = await start_session(conn, row["id"])
    vault_key = {"iv": row["vault_key_iv"], "ciphertext": row["vault_key_ciphertext"]}
    return {**session, "vault_key": vault_key}


@router.post("/logout", status_code=204)
async def logout(user: CurrentUser, conn: Conn):
    await conn.execute(queries.DELETE_SESSION, user["token_hash"])


@router.get("/me", response_model=Me)
async def me(user: CurrentUser):
    return user


@router.post("/change-password", response_model=Session)
async def change_password(body: ChangePasswordIn, user: CurrentUser, conn: Conn):
    """Replace the KDF salt, auth key and wrapped vault key.

    Items are not re-encrypted: the vault key stays the same, only its wrapping changes.
    Every session is revoked and a fresh one is returned.
    """
    await check_auth_key(conn, user["id"], body.current_auth_key, "Current password is incorrect")

    auth_hash = await hash_auth_key(body.auth_key)
    async with conn.transaction():
        await conn.execute(
            queries.UPDATE_CREDENTIALS,
            user["id"],
            body.kdf_salt,
            body.kdf_iterations,
            auth_hash,
            body.vault_key.iv,
            body.vault_key.ciphertext,
        )
        await conn.execute(queries.DELETE_USER_SESSIONS, user["id"])
        return await start_session(conn, user["id"])


@router.delete("/account", status_code=204)
async def delete_account(body: DeleteAccountIn, user: CurrentUser, conn: Conn):
    """Permanently delete the account, its sessions and every item (GDPR right to erasure).

    Requires the auth key again, so a stolen session token alone cannot wipe a vault.
    """
    await check_auth_key(conn, user["id"], body.auth_key, "Password is incorrect")
    await conn.execute(queries.DELETE_USER, user["id"])
