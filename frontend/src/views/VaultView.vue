<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ApiError } from '@/api'
import ItemForm from '@/components/ItemForm.vue'
import { CLIPBOARD_SECONDS, copySecret } from '@/composables/clipboard'
import { useAutoLock } from '@/composables/useAutoLock'
import type { VaultItem } from '@/crypto'
import { useSessionStore } from '@/stores/session'
import { useVaultStore } from '@/stores/vault'
import TotpCode from '@/components/TotpCode.vue'

const session = useSessionStore()
const vault = useVaultStore()
const router = useRouter()

const query = ref('')
const editing = ref<string | 'new' | null>(null)
const message = ref('')
const error = ref('')

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return vault.items
  return vault.items.filter(({ data }) =>
    [data.title, data.username, data.url ?? ''].some((f) => f.toLowerCase().includes(q)),
  )
})

async function run(action: () => Promise<void>) {
  error.value = ''
  try {
    await action()
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      session.lock() // session expired
      await router.push({ name: 'login' })
      return
    }
    error.value = e instanceof ApiError ? e.message : 'Something went wrong.'
  }
}

onMounted(() => run(vault.load))

const save = (item: VaultItem) =>
  run(async () => {
    await vault.save(item, editing.value === 'new' ? undefined : (editing.value ?? undefined))
    editing.value = null
  })

const remove = (id: string, title: string) =>
  run(async () => {
    if (confirm(`Delete "${title}"?`)) await vault.remove(id)
  })

async function copy(text: string, what: string) {
  await copySecret(text)
  message.value = `${what} copied. Clipboard clears in ${CLIPBOARD_SECONDS}s.`
  setTimeout(() => (message.value = ''), 3000)
}

async function logout() {
  await session.logout()
  await router.push({ name: 'login' })
}

function lock() {
  session.lock()
  router.push({ name: 'login' })
}

useAutoLock(lock, 5)
</script>

<template>
  <main class="vault">
    <header>
      <h1>Vault</h1>
      <span class="muted">{{ session.email }}</span>
      <RouterLink class="ghost-link" to="/settings">Settings</RouterLink>
      <button class="ghost" @click="lock">Lock</button>
      <button class="ghost" @click="logout">Log out</button>
    </header>

    <div class="row">
      <input v-model="query" type="search" placeholder="Search" aria-label="Search" />
      <button :disabled="editing !== null" @click="editing = 'new'">New item</button>
    </div>

    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <p v-if="message" class="toast" role="status">{{ message }}</p>

    <ItemForm v-if="editing === 'new'" @save="save" @cancel="editing = null" />

    <p v-if="vault.loading" class="muted">Decrypting…</p>
    <p v-else-if="!vault.items.length && editing !== 'new'" class="muted">
      Your vault is empty. Add your first item.
    </p>

    <ul>
      <li v-for="{ id, data } in filtered" :key="id">
        <ItemForm v-if="editing === id" :initial="data" @save="save" @cancel="editing = null" />
        <template v-else>
          <div class="info">

            <strong>{{ data.title }}</strong>
            <span class="muted">{{ data.username }}</span>
            <a v-if="data.url" :href="data.url" target="_blank" rel="noopener noreferrer">
              {{ data.url }}
            </a>

            <TotpCode
              v-if="data.totp"
              :secret="data.totp"
              @copy="(code) => copy(code, '2FA code')"
            />
          </div>
          <div class="actions">
            <button v-if="data.username" class="ghost" @click="copy(data.username, 'Username')">
              Copy user
            </button>
            <button class="ghost" @click="copy(data.password, 'Password')">Copy password</button>
            <button class="ghost" :disabled="editing !== null" @click="editing = id">Edit</button>
            <button class="ghost danger" @click="remove(id, data.title)">Delete</button>
          </div>
        </template>
      </li>
    </ul>
  </main>
</template>

<style scoped>
.vault { max-width: 760px; margin: 2rem auto; padding: 0 1rem; }
header { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1.5rem; }
header h1 { margin: 0; margin-right: auto; }
.ghost-link { font-size: 0.9rem; text-decoration: none; }
ul { list-style: none; padding: 0; display: grid; gap: 0.75rem; }
li {
  display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.75rem;
  padding: 1rem; background: var(--card); border: 1px solid var(--border); border-radius: 10px;
}
.info { display: grid; gap: 0.2rem; min-width: 0; }
.info a { font-size: 0.85rem; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.actions { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
.row input { flex: 1; }
.toast { color: var(--accent); }
li :deep(.item-form) { width: 100%; }
</style>
