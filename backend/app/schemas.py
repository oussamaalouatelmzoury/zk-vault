from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

BASE64 = r"^[A-Za-z0-9+/]+={0,2}$"


class EncryptedBlob(BaseModel):
    iv: str = Field(pattern=BASE64, min_length=16, max_length=16)  # 12 bytes
    ciphertext: str = Field(pattern=BASE64, min_length=4, max_length=20_000)


class PreloginIn(BaseModel):
    email: EmailStr


class PreloginOut(BaseModel):
    kdf_salt: str
    kdf_iterations: int


class RegisterIn(BaseModel):
    email: EmailStr
    kdf_salt: str = Field(pattern=BASE64, min_length=24, max_length=24)  # 16 bytes
    kdf_iterations: int = Field(ge=100_000, le=10_000_000)
    auth_key: str = Field(pattern=BASE64, min_length=44, max_length=44)  # 32 bytes
    vault_key: EncryptedBlob


class LoginIn(BaseModel):
    email: EmailStr
    auth_key: str = Field(pattern=BASE64, min_length=44, max_length=44)


class Session(BaseModel):
    token: str
    expires_at: datetime


class LoginOut(Session):
    vault_key: EncryptedBlob


class Me(BaseModel):
    email: str
    created_at: datetime


class ItemOut(EncryptedBlob):
    id: UUID
    created_at: datetime
    updated_at: datetime


class DeleteAccountIn(BaseModel):
    auth_key: str = Field(pattern=BASE64, min_length=44, max_length=44)


class ChangePasswordIn(BaseModel):
    current_auth_key: str = Field(pattern=BASE64, min_length=44, max_length=44)
    kdf_salt: str = Field(pattern=BASE64, min_length=24, max_length=24)
    kdf_iterations: int = Field(ge=100_000, le=10_000_000)
    auth_key: str = Field(pattern=BASE64, min_length=44, max_length=44)
    vault_key: EncryptedBlob
