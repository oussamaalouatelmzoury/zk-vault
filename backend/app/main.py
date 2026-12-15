from fastapi import FastAPI

app = FastAPI(
    title="zk-vault API",
    description="Zero-knowledge password vault. The server only stores ciphertext.",
    version="0.1.0",
)


@app.get("/health", tags=["ops"])
async def health():
    return {"status": "ok"}
