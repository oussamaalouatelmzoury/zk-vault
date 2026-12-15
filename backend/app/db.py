from pathlib import Path

import asyncpg

from app.config import DATABASE_URL

pool: asyncpg.Pool | None = None

INIT_LOCK_ID = 7331


async def connect() -> None:
    global pool
    pool = await asyncpg.create_pool(
        DATABASE_URL, min_size=1, max_size=5, max_inactive_connection_lifetime=60
    )


async def init_schema() -> None:
    schema = (Path(__file__).parent / "schema.sql").read_text()
    async with pool.acquire() as conn, conn.transaction():
        await conn.execute("SELECT pg_advisory_xact_lock($1)", INIT_LOCK_ID)
        await conn.execute(schema)


async def close() -> None:
    await pool.close()
