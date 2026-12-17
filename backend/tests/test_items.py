import uuid

from tests.conftest import b64


def new_item() -> dict:
    return {"iv": b64(12), "ciphertext": b64(64)}


def test_create_list_update_delete(client, make_user):
    h = make_user()["headers"]

    created = client.post("/v1/items", json=new_item(), headers=h)
    assert created.status_code == 201
    item_id = created.json()["id"]

    assert [i["id"] for i in client.get("/v1/items", headers=h).json()] == [item_id]

    changed = new_item()
    updated = client.put(f"/v1/items/{item_id}", json=changed, headers=h)
    assert updated.json()["ciphertext"] == changed["ciphertext"]
    assert updated.json()["updated_at"] > updated.json()["created_at"]

    assert client.delete(f"/v1/items/{item_id}", headers=h).status_code == 204
    assert client.get("/v1/items", headers=h).json() == []


def test_users_only_see_their_own_items(client, make_user):
    alice, bob = make_user()["headers"], make_user()["headers"]
    client.post("/v1/items", json=new_item(), headers=alice)

    assert client.get("/v1/items", headers=bob).json() == []


def test_users_cannot_touch_other_users_items(client, make_user):
    alice, bob = make_user()["headers"], make_user()["headers"]
    original = new_item()
    item_id = client.post("/v1/items", json=original, headers=alice).json()["id"]

    # Bob knows the ID but gets the same 404 as for an item that doesn't exist
    assert client.put(f"/v1/items/{item_id}", json=new_item(), headers=bob).status_code == 404
    assert client.delete(f"/v1/items/{item_id}", headers=bob).status_code == 404

    # Alice's item is untouched
    alice_items = client.get("/v1/items", headers=alice).json()
    assert alice_items[0]["ciphertext"] == original["ciphertext"]


def test_unknown_item_returns_404(client, make_user):
    h = make_user()["headers"]
    assert client.delete(f"/v1/items/{uuid.uuid4()}", headers=h).status_code == 404


def test_items_require_authentication(client):
    assert client.get("/v1/items").status_code == 401
    assert client.post("/v1/items", json=new_item()).status_code == 401


def test_invalid_input_is_rejected(client, make_user):
    h = make_user()["headers"]
    assert client.delete("/v1/items/not-a-uuid", headers=h).status_code == 422
    bad_iv = {"iv": "short", "ciphertext": b64(64)}
    assert client.post("/v1/items", json=bad_iv, headers=h).status_code == 422
