import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { api, ApiError, setToken } from '@/api'
import {
  deriveKeys,
  generateVaultKey,
  newSalt,
  PBKDF2_ITERATIONS,
  unwrapVaultKey,
  wrapVaultKey,
  type EncryptedBlob,
} from '@/crypto'

const normalize = (email: string) => email.trim().toLowerCase()

export const useSessionStore = defineStore('session', () => {
  const email = ref<string | null>(null)
  // shallowRef: a reactive Proxy around a CryptoKey breaks WebCrypto calls
  const vaultKey = shallowRef<CryptoKey | null>(null)
  // Ciphertext only: kept so the password can be checked or changed without logging in again
  const wrappedVaultKey = ref<EncryptedBlob | null>(null)
  const isUnlocked = computed(() => vaultKey.value !== null)

  function start(address: string, token: string, key: CryptoKey, wrapped: EncryptedBlob) {
    setToken(token)
    email.value = address
    vaultKey.value = key
    wrappedVaultKey.value = wrapped
  }

  async function register(address: string, password: string) {
    const addr = normalize(address)
    const salt = newSalt()
    const { authKey, encryptionKey } = await deriveKeys(password, salt, PBKDF2_ITERATIONS)

    const wrapped = await wrapVaultKey(await generateVaultKey(), encryptionKey)
    const session = await api.register({
      email: addr,
      kdf_salt: salt,
      kdf_iterations: PBKDF2_ITERATIONS,
      auth_key: authKey,
      vault_key: wrapped,
    })
    // Unwrap again so the key we keep in memory is non-extractable
    start(addr, session.token, await unwrapVaultKey(wrapped, encryptionKey), wrapped)
  }

  async function login(address: string, password: string) {
    const addr = normalize(address)
    const { kdf_salt, kdf_iterations } = await api.prelogin(addr)
    const { authKey, encryptionKey } = await deriveKeys(password, kdf_salt, kdf_iterations)
    const result = await api.login(addr, authKey)
    const key = await unwrapVaultKey(result.vault_key, encryptionKey)
    start(addr, result.token, key, result.vault_key)
  }

  /** Re-derive the keys for the current password and check them locally. */
  async function verifyPassword(password: string, extractable = false) {
    if (!email.value || !wrappedVaultKey.value) throw new Error('Vault is locked')
    const { kdf_salt, kdf_iterations } = await api.prelogin(email.value)
    const keys = await deriveKeys(password, kdf_salt, kdf_iterations)
    try {
      const key = await unwrapVaultKey(wrappedVaultKey.value, keys.encryptionKey, extractable)
      return { authKey: keys.authKey, vaultKey: key }
    } catch {
      throw new ApiError(403, 'Password is incorrect')
    }
  }

  async function changePassword(current: string, next: string) {
    // Temporary extractable copy, only so it can be wrapped again
    const old = await verifyPassword(current, true)

    const salt = newSalt()
    const fresh = await deriveKeys(next, salt, PBKDF2_ITERATIONS)
    const wrapped = await wrapVaultKey(old.vaultKey, fresh.encryptionKey)

    const session = await api.changePassword({
      current_auth_key: old.authKey,
      kdf_salt: salt,
      kdf_iterations: PBKDF2_ITERATIONS,
      auth_key: fresh.authKey,
      vault_key: wrapped,
    })
    setToken(session.token)
    wrappedVaultKey.value = wrapped
  }

  async function deleteAccount(password: string) {
    const { authKey } = await verifyPassword(password)
    await api.deleteAccount(authKey)
    lock()
  }

  function lock() {
    setToken(null)
    email.value = null
    vaultKey.value = null
    wrappedVaultKey.value = null
  }

  async function logout() {
    try {
      await api.logout()
    } finally {
      lock()
    }
  }

  return {
    email,
    vaultKey,
    isUnlocked,
    register,
    login,
    changePassword,
    deleteAccount,
    logout,
    lock,
  }
})
