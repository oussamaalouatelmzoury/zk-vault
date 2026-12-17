from tests.conftest import b64


def test_register_returns_a_working_session(client, make_user):
    user = make_user()
    r = client.get("/v1/auth/me", headers=user["headers"])
    assert r.status_code == 200
    assert r.json()["email"] == user["email"]


def test_duplicate_email_is_rejected(client, make_user):
    user = make_user()
    body = {**user, "auth_key": b64(32)}
    body.pop("headers")
    assert client.post("/v1/auth/register", json=body).status_code == 409


def test_email_is_case_insensitive(client, make_user):
    user = make_user()
    r = client.post(
        "/v1/auth/login", json={"email": user["email"].upper(), "auth_key": user["auth_key"]}
    )
    assert r.status_code == 200


def test_prelogin_returns_the_stored_salt(client, make_user):
    user = make_user()
    r = client.post("/v1/auth/prelogin", json={"email": user["email"]})
    assert r.json() == {"kdf_salt": user["kdf_salt"], "kdf_iterations": 600_000}


def test_prelogin_does_not_reveal_unknown_emails(client):
    first = client.post("/v1/auth/prelogin", json={"email": "ghost@example.com"}).json()
    again = client.post("/v1/auth/prelogin", json={"email": "ghost@example.com"}).json()
    other = client.post("/v1/auth/prelogin", json={"email": "other@example.com"}).json()
    assert first == again  # stable, so it looks like a real account
    assert first["kdf_salt"] != other["kdf_salt"]
    assert len(first["kdf_salt"]) == 24  # same shape as a real salt


def test_login_returns_the_wrapped_vault_key(client, make_user):
    user = make_user()
    r = client.post("/v1/auth/login", json={"email": user["email"], "auth_key": user["auth_key"]})
    assert r.status_code == 200
    assert r.json()["vault_key"] == user["vault_key"]


def test_wrong_key_and_unknown_email_get_the_same_error(client, make_user):
    user = make_user()
    wrong_key = client.post("/v1/auth/login", json={"email": user["email"], "auth_key": b64(32)})
    no_user = client.post(
        "/v1/auth/login", json={"email": "nobody@example.com", "auth_key": b64(32)}
    )
    assert wrong_key.status_code == no_user.status_code == 401
    assert wrong_key.json() == no_user.json()


def test_logout_revokes_the_session(client, make_user):
    user = make_user()
    assert client.post("/v1/auth/logout", headers=user["headers"]).status_code == 204
    assert client.get("/v1/auth/me", headers=user["headers"]).status_code == 401


def test_me_requires_a_valid_token(client):
    assert client.get("/v1/auth/me").status_code == 401
    bad = {"Authorization": "Bearer not-a-real-token"}
    assert client.get("/v1/auth/me", headers=bad).status_code == 401


def test_malformed_auth_key_is_rejected(client):
    body = {"email": "x@example.com", "auth_key": "too-short"}
    assert client.post("/v1/auth/login", json=body).status_code == 422
