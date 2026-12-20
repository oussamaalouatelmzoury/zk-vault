import { fromBase64, fromUtf8, randomBytes, toBase64, utf8 } from './encoding'
import type { EncryptedBlob } from './keys'

export interface VaultItem {
  title: string
  username: string
  password: string
  url?: string
  notes?: string
}

export async function encryptItem(item: VaultItem, vaultKey: CryptoKey): Promise<EncryptedBlob> {
  const iv = randomBytes(12) // never reuse an IV with the same key in AES-GCM
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    vaultKey,
    utf8(JSON.stringify(item)),
  )
  return { iv: toBase64(iv), ciphertext: toBase64(ciphertext) }
}

export async function decryptItem(blob: EncryptedBlob, vaultKey: CryptoKey): Promise<VaultItem> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(blob.iv) },
    vaultKey,
    fromBase64(blob.ciphertext),
  )
  return JSON.parse(fromUtf8(plaintext)) as VaultItem
}

export interface VaultItem {
  title: string
  username: string
  password: string
  url?: string
  notes?: string
  totp?: string // base32 secret or otpauth:// link, encrypted with the rest of the item
}
