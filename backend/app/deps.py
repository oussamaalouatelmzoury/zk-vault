from typing import Annotated

import asyncpg
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app import db, queries
from app.security import hash_token

bearer = HTTPBearer(auto_error=False)
UNAUTHORIZED = {"WWW-Authenticate": "Bearer"}


async def get_conn():
    async with db.pool.acquire() as conn:
        yield conn


Conn = Annotated[asyncpg.Connection, Depends(get_conn)]


async def current_user(
    conn: Conn,
    creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> dict:
    if creds is None:
        raise HTTPException(401, "Not authenticated", headers=UNAUTHORIZED)
    token_hash = hash_token(creds.credentials)
    user = await conn.fetchrow(queries.USER_BY_SESSION, token_hash)
    if user is None:
        raise HTTPException(401, "Session expired or invalid", headers=UNAUTHORIZED)
    return {**dict(user), "token_hash": token_hash}


CurrentUser = Annotated[dict, Depends(current_user)]
