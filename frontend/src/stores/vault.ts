import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

import { api, type StoredItem } from '@/api'
import { decryptItem, encryptItem, type VaultItem } from '@/crypto'
import { useSessionStore } from '@/stores/session'

export interface DecryptedItem {
  id: string
  data: VaultItem
  updatedAt: string
}

const byTitle = (a: DecryptedItem, b: DecryptedItem) =>
  a.data.title.localeCompare(b.data.title, undefined, { sensitivity: 'base' })

export const useVaultStore = defineStore('vault', () => {
  const session = useSessionStore()
  const items = ref<DecryptedItem[]>([])
  const loading = ref(false)

  function key(): CryptoKey {
    if (!session.vaultKey) throw new Error('Vault is locked')
    return session.vaultKey
  }

  const decrypt = async (s: StoredItem): Promise<DecryptedItem> => ({
    id: s.id,
    data: await decryptItem(s, key()),
    updatedAt: s.updated_at,
  })

  async function load() {
    loading.value = true
    try {
      const stored = await api.listItems()
      items.value = (await Promise.all(stored.map(decrypt))).sort(byTitle)
    } finally {
      loading.value = false
    }
  }

  async function save(data: VaultItem, id?: string) {
    const blob = await encryptItem(data, key())
    const stored = id ? await api.updateItem(id, blob) : await api.createItem(blob)
    const item = { id: stored.id, data, updatedAt: stored.updated_at }
    items.value = [...items.value.filter((i) => i.id !== stored.id), item].sort(byTitle)
  }

  async function remove(id: string) {
    await api.deleteItem(id)
    items.value = items.value.filter((i) => i.id !== id)
  }

  /** Encrypts and uploads items one by one. Returns how many were imported. */
  async function importItems(list: VaultItem[], onProgress?: (done: number) => void) {
    let done = 0
    for (const data of list) {
      const stored = await api.createItem(await encryptItem(data, key()))
      items.value.push({ id: stored.id, data, updatedAt: stored.updated_at })
      onProgress?.(++done)
    }
    items.value.sort(byTitle)
    return done
  }

  // Locking the session wipes the decrypted items from memory
  watch(
    () => session.vaultKey,
    (k) => {
      if (!k) items.value = []
    },
  )

  return { items, loading, load, save, remove, importItems }
})
