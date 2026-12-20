import { fromBase64, fromUtf8, randomBytes, toBase64, utf8 } from '@/crypto/encoding'
import type { VaultItem } from '@/crypto/items'

export const BACKUP_FORMAT = 'zk-vault-backup'
const ITERATIONS = 600_000
const MIN_ITERATIONS = 100_000
const MAX_ITERATIONS = 10_000_000

interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: 1
  kdf: { name: 'PBKDF2-SHA256'; iterations: number; salt: string }
  iv: string
  ciphertext: string
}

/** Errors with a message that is safe to show to the user. */
export class BackupError extends Error {}

const isString = (value: unknown): value is string => typeof value === 'string'

/** Checks untrusted data (a decrypted backup) and keeps only the known fields. */
export function toVaultItems(data: unknown): VaultItem[] {
  if (!Array.isArray(data)) throw new BackupError('The backup does not contain a list of items.')
  return data.map((raw, index) => {
    const r = (raw ?? {}) as Record<string, unknown>
    if (!isString(r.title) || !isString(r.username) || !isString(r.password)) {
      throw new BackupError(`Item ${index + 1} in the backup is not valid.`)
    }
    const item: VaultItem = { title: r.title, username: r.username, password: r.password }
    for (const key of ['url', 'notes', 'totp'] as const) {
      const value = r[key]
      if (isString(value) && value) item[key] = value
    }
    return item
  })
}

async function backupKey(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const base = await crypto.subtle.importKey('raw', utf8(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** A self-contained encrypted file: anyone with the backup password can open it, nobody else. */
export async function createBackup(
  items: VaultItem[],
  password: string,
  iterations: number = ITERATIONS,
): Promise<string> {
  const salt = randomBytes(16)
  const iv = randomBytes(12)
  const key = await backupKey(password, salt, iterations)
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8(BACKUP_FORMAT) },
    key,
    utf8(JSON.stringify(items)),
  )

  const file: BackupFile = {
    format: BACKUP_FORMAT,
    version: 1,
    kdf: { name: 'PBKDF2-SHA256', iterations, salt: toBase64(salt) },
    iv: toBase64(iv),
    ciphertext: toBase64(ciphertext),
  }
  return JSON.stringify(file, null, 2)
}

export async function openBackup(text: string, password: string): Promise<VaultItem[]> {
  let file: Partial<BackupFile>
  try {
    file = JSON.parse(text)
  } catch {
    throw new BackupError('This is not a zk-vault backup file.')
  }
  if (
    file.format !== BACKUP_FORMAT ||
    file.version !== 1 ||
    !file.kdf ||
    !isString(file.kdf.salt) ||
    !isString(file.iv) ||
    !isString(file.ciphertext)
  ) {
    throw new BackupError('This is not a zk-vault backup file.')
  }

  // The file is untrusted: refuse parameters that are too weak or would freeze the browser
  const { iterations } = file.kdf
  if (!Number.isInteger(iterations) || iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
    throw new BackupError('Unsupported backup parameters.')
  }

  const key = await backupKey(password, fromBase64(file.kdf.salt), iterations)
  let plaintext: ArrayBuffer
  try {
    plaintext = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: fromBase64(file.iv), additionalData: utf8(BACKUP_FORMAT) },
      key,
      fromBase64(file.ciphertext),
    )
  } catch {
    throw new BackupError('Wrong password, or the file has been modified.')
  }
  return toVaultItems(JSON.parse(fromUtf8(plaintext)))
}
