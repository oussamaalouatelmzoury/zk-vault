import { fromBase64, randomBytes, toBase64, utf8 } from './encoding'

/** OWASP recommendation for PBKDF2-HMAC-SHA256. */
export const PBKDF2_ITERATIONS = 600_000

export interface EncryptedBlob {
  iv: string // base64, 12 random bytes, new for every encryption
  ciphertext: string // base64, includes the AES-GCM authentication tag
}

export interface DerivedKeys {
  /** Sent to the server instead of the password. The server hashes it again. */
  authKey: string
  /** Never leaves the browser. Only used to wrap and unwrap the vault key. */
  encryptionKey: CryptoKey
}

export const newSalt = (): string => toBase64(randomBytes(16))

/**
 * Master password -> master key (PBKDF2, slow on purpose)
 * Master key -> auth key + encryption key (HKDF, two independent derivations)
 */
export async function deriveKeys(
  password: string,
  salt: string,
  iterations: number = PBKDF2_ITERATIONS,
): Promise<DerivedKeys> {
  const passwordKey = await crypto.subtle.importKey('raw', utf8(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const masterKey = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromBase64(salt), iterations, hash: 'SHA-256' },
    passwordKey,
    256,
  )

  const hkdfKey = await crypto.subtle.importKey('raw', masterKey, 'HKDF', false, [
    'deriveBits',
    'deriveKey',
  ])
  const hkdf = (info: string) => ({
    name: 'HKDF',
    hash: 'SHA-256',
    salt: new Uint8Array(),
    info: utf8(info),
  })

  const authBits = await crypto.subtle.deriveBits(hkdf('zk-vault/auth'), hkdfKey, 256)
  const encryptionKey = await crypto.subtle.deriveKey(
    hkdf('zk-vault/encryption'),
    hkdfKey,
    { name: 'AES-GCM', length: 256 },
    false, // non-extractable: JavaScript can use it but never read its bytes
    ['wrapKey', 'unwrapKey'],
  )

  return { authKey: toBase64(authBits), encryptionKey }
}

/** A random AES-256 key that encrypts every item in the vault. */
export const generateVaultKey = (): Promise<CryptoKey> =>
  crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

/** Encrypt the vault key with the encryption key, so the server can store it. */
export async function wrapVaultKey(
  vaultKey: CryptoKey,
  encryptionKey: CryptoKey,
): Promise<EncryptedBlob> {
  const iv = randomBytes(12)
  const wrapped = await crypto.subtle.wrapKey('raw', vaultKey, encryptionKey, {
    name: 'AES-GCM',
    iv,
  })
  return { iv: toBase64(iv), ciphertext: toBase64(wrapped) }
}

/**
 * Decrypt the vault key. Fails if the password was wrong or the data was tampered with.
 * `extractable` is only true while changing the master password, so the key can be wrapped again.
 */
export const unwrapVaultKey = (
  blob: EncryptedBlob,
  encryptionKey: CryptoKey,
  extractable = false,
): Promise<CryptoKey> =>
  crypto.subtle.unwrapKey(
    'raw',
    fromBase64(blob.ciphertext),
    encryptionKey,
    { name: 'AES-GCM', iv: fromBase64(blob.iv) },
    { name: 'AES-GCM', length: 256 },
    extractable,
    ['encrypt', 'decrypt'],
  )