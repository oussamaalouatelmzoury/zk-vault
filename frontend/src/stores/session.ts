import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'

import { api, setToken } from '@/api'
import {
  deriveKeys,
  generateVaultKey,
  newSalt,
  PBKDF2_ITERATIONS,
  unwrapVaultKey,
  wrapVaultKey,
} from '@/crypto'

const normalize = (email: string) => email.trim().toLowerCase()

export const useSessionStore = defineStore('session', () => {
  const email = ref<string | null>(null)
  // shallowRef: a reactive Proxy around a CryptoKey breaks WebCrypto calls
  const vaultKey = shallowRef<CryptoKey | null>(null)
  const isUnlocked = computed(() => vaultKey.value !== null)

  function start(address: string, token: string, key: CryptoKey) {
    setToken(token)
    email.value = address
    vaultKey.value = key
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
    start(addr, session.token, await unwrapVaultKey(wrapped, encryptionKey))
  }

  async function login(address: string, password: string) {
    const addr = normalize(address)
    const { kdf_salt, kdf_iterations } = await api.prelogin(addr)
    const { authKey, encryptionKey } = await deriveKeys(password, kdf_salt, kdf_iterations)
    const result = await api.login(addr, authKey)
    start(addr, result.token, await unwrapVaultKey(result.vault_key, encryptionKey))
  }

  function lock() {
    setToken(null)
    email.value = null
    vaultKey.value = null
  }

  async function logout() {
    try {
      await api.logout()
    } finally {
      lock()
    }
  }

  return { email, vaultKey, isUnlocked, register, login, logout, lock }
})
