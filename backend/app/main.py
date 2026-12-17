from contextlib import asynccontextmanager

from fastapi import FastAPI

from app import db
from app.routers import auth, items


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.connect()
    await db.init_schema()
    yield
    await db.close()


app = FastAPI(
    title="zk-vault API",
    description="Zero-knowledge password vault. The server only stores ciphertext.",
    version="0.1.0",
    lifespan=lifespan,
)

app.include_router(auth.router)
app.include_router(auth.router)
app.include_router(items.router)


@app.get("/health", tags=["ops"])
async def health():
    async with db.pool.acquire() as conn:
        await conn.fetchval("SELECT 1")
    return {"status": "ok"}
