from uuid import UUID

from fastapi import APIRouter, HTTPException

from app import queries
from app.deps import Conn, CurrentUser
from app.schemas import EncryptedBlob, ItemOut

router = APIRouter(prefix="/v1/items", tags=["items"])

NOT_FOUND = "Item not found"


@router.get("", response_model=list[ItemOut])
async def list_items(user: CurrentUser, conn: Conn):
    """All the user's items, still encrypted. The browser decrypts them."""
    return [dict(r) for r in await conn.fetch(queries.LIST_ITEMS, user["id"])]


@router.post("", response_model=ItemOut, status_code=201)
async def create_item(body: EncryptedBlob, user: CurrentUser, conn: Conn):
    row = await conn.fetchrow(queries.INSERT_ITEM, user["id"], body.iv, body.ciphertext)
    return dict(row)


@router.put("/{item_id}", response_model=ItemOut)
async def update_item(item_id: UUID, body: EncryptedBlob, user: CurrentUser, conn: Conn):
    row = await conn.fetchrow(
        queries.UPDATE_ITEM, item_id, user["id"], body.iv, body.ciphertext
    )
    if row is None:
        raise HTTPException(404, NOT_FOUND)
    return dict(row)


@router.delete("/{item_id}", status_code=204)
async def delete_item(item_id: UUID, user: CurrentUser, conn: Conn):
    result = await conn.execute(queries.DELETE_ITEM, item_id, user["id"])
    if result == "DELETE 0":
        raise HTTPException(404, NOT_FOUND)
