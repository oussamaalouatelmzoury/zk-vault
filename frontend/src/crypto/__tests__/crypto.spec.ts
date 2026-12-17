// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  decryptItem,
  deriveKeys,
  encryptItem,
  generateVaultKey,
  newSalt,
  unwrapVaultKey,
  wrapVaultKey,
  type VaultItem,
} from '..'

const FAST = 1_000 // few iterations so tests stay fast; production uses 600,000
const ITEM: VaultItem = { title: 'Bank', username: 'oussama', password: 's3cr3t!' }

describe('key derivation', () => {
  it('is deterministic for the same password and salt', async () => {
    const salt = newSalt()
    const a = await deriveKeys('correct horse', salt, FAST)
    const b = await deriveKeys('correct horse', salt, FAST)
    expect(a.authKey).toBe(b.authKey)
  })

  it('gives different keys for a different salt', async () => {
    const a = await deriveKeys('correct horse', newSalt(), FAST)
    const b = await deriveKeys('correct horse', newSalt(), FAST)
    expect(a.authKey).not.toBe(b.authKey)
  })

  it('never sends the password itself', async () => {
    const { authKey } = await deriveKeys('correct horse', newSalt(), FAST)
    expect(authKey).not.toContain('correct horse')
  })
})

describe('vault key', () => {
  it('wraps and unwraps with the right password', async () => {
    const salt = newSalt()
    const { encryptionKey } = await deriveKeys('pw', salt, FAST)
    const vaultKey = await generateVaultKey()
    const wrapped = await wrapVaultKey(vaultKey, encryptionKey)

    const blob = await encryptItem(ITEM, vaultKey)
    const again = await deriveKeys('pw', salt, FAST) // like logging in again
    const unwrapped = await unwrapVaultKey(wrapped, again.encryptionKey)

    expect(await decryptItem(blob, unwrapped)).toEqual(ITEM)
  })

  it('cannot be unwrapped with a wrong password', async () => {
    const salt = newSalt()
    const right = await deriveKeys('right', salt, FAST)
    const wrong = await deriveKeys('wrong', salt, FAST)
    const wrapped = await wrapVaultKey(await generateVaultKey(), right.encryptionKey)

    await expect(unwrapVaultKey(wrapped, wrong.encryptionKey)).rejects.toThrow()
  })
})

describe('items', () => {
  it('round-trips an item', async () => {
    const key = await generateVaultKey()
    expect(await decryptItem(await encryptItem(ITEM, key), key)).toEqual(ITEM)
  })

  it('gives a different ciphertext each time (random IV)', async () => {
    const key = await generateVaultKey()
    const a = await encryptItem(ITEM, key)
    const b = await encryptItem(ITEM, key)
    expect(a.ciphertext).not.toBe(b.ciphertext)
    expect(a.iv).not.toBe(b.iv)
  })

  it('does not leak the plaintext', async () => {
    const blob = await encryptItem(ITEM, await generateVaultKey())
    expect(atob(blob.ciphertext)).not.toContain('s3cr3t!')
  })

  it('rejects tampered data', async () => {
    const key = await generateVaultKey()
    const blob = await encryptItem(ITEM, key)
    const bytes = Uint8Array.from(atob(blob.ciphertext), (c) => c.charCodeAt(0))
    bytes[0] = (bytes[0] ?? 0) ^ 1 // flip one bit// flip one bit
    const tampered = { ...blob, ciphertext: btoa(String.fromCharCode(...bytes)) }

    await expect(decryptItem(tampered, key)).rejects.toThrow()
  })

  it('cannot be decrypted with another key', async () => {
    const blob = await encryptItem(ITEM, await generateVaultKey())
    await expect(decryptItem(blob, await generateVaultKey())).rejects.toThrow()
  })
})
