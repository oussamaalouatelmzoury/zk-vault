import uuid

from app.config import LOGIN_MAX_FAILURES
from tests.conftest import b64


def login(client, email: str, auth_key: str):
    return client.post("/v1/auth/login", json={"email": email, "auth_key": auth_key})


def test_login_is_locked_after_repeated_failures(client, make_user):
    user = make_user()
    for _ in range(LOGIN_MAX_FAILURES):
        assert login(client, user["email"], b64(32)).status_code == 401

    # Even the right key is refused while locked
    r = login(client, user["email"], user["auth_key"])
    assert r.status_code == 429
    assert int(r.headers["retry-after"]) > 0


def test_successful_login_resets_the_counter(client, make_user):
    user = make_user()
    for _ in range(LOGIN_MAX_FAILURES - 1):
        assert login(client, user["email"], b64(32)).status_code == 401
    assert login(client, user["email"], user["auth_key"]).status_code == 200

    for _ in range(LOGIN_MAX_FAILURES - 1):
        assert login(client, user["email"], b64(32)).status_code == 401
    assert login(client, user["email"], user["auth_key"]).status_code == 200


def test_unknown_emails_are_limited_the_same_way(client):
    email = f"{uuid.uuid4().hex}@example.com"
    for _ in range(LOGIN_MAX_FAILURES):
        assert login(client, email, b64(32)).status_code == 401
    assert login(client, email, b64(32)).status_code == 429
