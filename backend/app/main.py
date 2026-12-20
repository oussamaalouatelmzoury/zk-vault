from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import db, queries
from app.config import CORS_ORIGINS
from app.routers import auth, items


@asynccontextmanager
async def lifespan(app: FastAPI):
    await db.connect()
    await db.init_schema()
    async with db.pool.acquire() as conn:
        await conn.execute(queries.PURGE_OLD_FAILURES)  # housekeeping on each start
    yield
    await db.close()


app = FastAPI(
    title="zk-vault API",
    description="Zero-knowledge password vault. The server only stores ciphertext.",
    version="0.1.0",
    lifespan=lifespan,
)

# Bearer tokens, no cookies: allow_credentials stays off
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"  # never cache vault data
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Frame-Options"] = "DENY"
    return response


app.include_router(auth.router)
app.include_router(items.router)


@app.get("/health", tags=["ops"])
async def health():
    async with db.pool.acquire() as conn:
        await conn.fetchval("SELECT 1")
    return {"status": "ok"}
