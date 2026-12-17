import base64
import os
import uuid

import pytest
from fastapi.testclient import TestClient

from app.main import app


def b64(n: int) -> str:
    """n random bytes as base64, like the browser's crypto module produces."""
    return base64.b64encode(os.urandom(n)).decode()


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture
def make_user(client):
    """Register a fresh user and return its data plus ready-to-use auth headers."""

    def _make(email: str | None = None) -> dict:
        body = {
            "email": email or f"{uuid.uuid4().hex}@example.com",
            "kdf_salt": b64(16),
            "kdf_iterations": 600_000,
            "auth_key": b64(32),
            "vault_key": {"iv": b64(12), "ciphertext": b64(48)},
        }
        r = client.post("/v1/auth/register", json=body)
        assert r.status_code == 201, r.text
        return {**body, "headers": {"Authorization": f"Bearer {r.json()['token']}"}}

    return _make
