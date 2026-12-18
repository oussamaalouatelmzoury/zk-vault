from tests.conftest import b64


def delete(client, user: dict, auth_key: str | None = None, headers: dict | None = None):
    # httpx's .delete() takes no body, so use .request()
    return client.request(
        "DELETE",
        "/v1/auth/account",
        json={"auth_key": auth_key or user["auth_key"]},
        headers=user["headers"] if headers is None else headers,
    )


def test_delete_account_removes_everything(client, make_user):
    user = make_user()
    item = {"iv": b64(12), "ciphertext": b64(64)}
    assert client.post("/v1/items", json=item, headers=user["headers"]).status_code == 201

    assert delete(client, user).status_code == 204

    # Session revoked, login impossible
    assert client.get("/v1/auth/me", headers=user["headers"]).status_code == 401
    login = client.post(
        "/v1/auth/login", json={"email": user["email"], "auth_key": user["auth_key"]}
    )
    assert login.status_code == 401

    # Prelogin no longer returns the real salt
    pre = client.post("/v1/auth/prelogin", json={"email": user["email"]})
    assert pre.json()["kdf_salt"] != user["kdf_salt"]

    # The email is free again, and the new account starts empty
    again = make_user(user["email"])
    assert client.get("/v1/items", headers=again["headers"]).json() == []


def test_wrong_password_deletes_nothing(client, make_user):
    user = make_user()
    assert delete(client, user, auth_key=b64(32)).status_code == 403
    assert client.get("/v1/auth/me", headers=user["headers"]).status_code == 200


def test_delete_account_requires_authentication(client, make_user):
    user = make_user()
    assert delete(client, user, headers={}).status_code == 401
