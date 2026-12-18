from tests.conftest import b64


def change_body(user: dict) -> dict:
    return {
        "current_auth_key": user["auth_key"],
        "kdf_salt": b64(16),
        "kdf_iterations": 600_000,
        "auth_key": b64(32),
        "vault_key": {"iv": b64(12), "ciphertext": b64(48)},
    }


def login(client, email: str, auth_key: str):
    return client.post("/v1/auth/login", json={"email": email, "auth_key": auth_key})


def test_change_password_rotates_credentials(client, make_user):
    user = make_user()
    body = change_body(user)

    r = client.post("/v1/auth/change-password", json=body, headers=user["headers"])
    assert r.status_code == 200, r.text
    new_headers = {"Authorization": f"Bearer {r.json()['token']}"}

    # The old auth key no longer works, the new one does and returns the new wrapping
    assert login(client, user["email"], user["auth_key"]).status_code == 401
    new = login(client, user["email"], body["auth_key"])
    assert new.status_code == 200
    assert new.json()["vault_key"] == body["vault_key"]

    # The browser gets the new salt
    pre = client.post("/v1/auth/prelogin", json={"email": user["email"]})
    assert pre.json()["kdf_salt"] == body["kdf_salt"]

    # Old sessions are revoked, the returned one works
    assert client.get("/v1/auth/me", headers=user["headers"]).status_code == 401
    assert client.get("/v1/auth/me", headers=new_headers).status_code == 200


def test_wrong_current_key_changes_nothing(client, make_user):
    user = make_user()
    body = {**change_body(user), "current_auth_key": b64(32)}

    r = client.post("/v1/auth/change-password", json=body, headers=user["headers"])
    assert r.status_code == 403

    assert login(client, user["email"], user["auth_key"]).status_code == 200
    assert client.get("/v1/auth/me", headers=user["headers"]).status_code == 200


def test_change_password_requires_authentication(client, make_user):
    user = make_user()
    r = client.post("/v1/auth/change-password", json=change_body(user))
    assert r.status_code == 401
