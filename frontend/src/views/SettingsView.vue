<script setup lang="ts">
import { ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ApiError } from '@/api'
import BackupPanel from '@/components/BackupPanel.vue'
import { useAutoLock } from '@/composables/useAutoLock'
import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()

const MIN_LENGTH = 12

// Change password
const current = ref('')
const next = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref('')
const done = ref(false)

// Delete account
const deletePassword = ref('')
const understood = ref(false)
const deleting = ref(false)
const deleteError = ref('')

function lock() {
  session.lock()
  router.push({ name: 'login' })
}

useAutoLock(lock, 5)

async function handleError(e: unknown, target: typeof error) {
  if (e instanceof ApiError && e.status === 401) {
    lock() // session expired
    return
  }
  target.value = e instanceof ApiError ? e.message : 'Something went wrong.'
}

async function changePassword() {
  error.value = ''
  done.value = false
  if (next.value.length < MIN_LENGTH) {
    error.value = `Use at least ${MIN_LENGTH} characters.`
    return
  }
  if (next.value !== confirm.value) {
    error.value = 'New passwords do not match.'
    return
  }
  if (next.value === current.value) {
    error.value = 'The new password must be different.'
    return
  }

  busy.value = true
  try {
    await session.changePassword(current.value, next.value)
    current.value = next.value = confirm.value = ''
    done.value = true
  } catch (e) {
    await handleError(e, error)
  } finally {
    busy.value = false
  }
}

async function deleteAccount() {
  deleteError.value = ''
  deleting.value = true
  try {
    await session.deleteAccount(deletePassword.value)
    deletePassword.value = ''
    await router.push({ name: 'register' })
  } catch (e) {
    await handleError(e, deleteError)
  } finally {
    deleting.value = false
  }
}
</script>

<template>
  <main class="card">
    <p class="back"><RouterLink to="/vault">← Back to vault</RouterLink></p>

    <h1>Change master password</h1>

    <p v-if="done" class="toast" role="status">
      Password changed. Other devices have been signed out.
    </p>

    <form @submit.prevent="changePassword">
      <label>
        Current password
        <input v-model="current" type="password" autocomplete="current-password" required />
      </label>
      <label>
        New password
        <input v-model="next" type="password" autocomplete="new-password" required />
      </label>
      <label>
        Confirm new password
        <input v-model="confirm" type="password" autocomplete="new-password" required />
      </label>

      <p class="hint">Your items are not re-encrypted: only the vault key is wrapped again.</p>
      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button type="submit" :disabled="busy">
        {{ busy ? 'Deriving keys…' : 'Change password' }}
      </button>
    </form>

    <BackupPanel @expired="lock" />

    <section class="danger-zone">
      <h2>Delete account</h2>
      <p class="hint">
        This permanently deletes your account and every item in your vault. It cannot be undone.
      </p>

      <form @submit.prevent="deleteAccount">
        <label>
          Master password
          <input
            v-model="deletePassword"
            type="password"
            autocomplete="current-password"
            required
          />
        </label>
        <label class="check">
          <input v-model="understood" type="checkbox" />
          I understand my vault will be deleted forever
        </label>

        <p v-if="deleteError" class="error" role="alert">{{ deleteError }}</p>

        <button type="submit" class="danger" :disabled="deleting || !understood">
          {{ deleting ? 'Deleting…' : 'Delete my account' }}
        </button>
      </form>
    </section>
  </main>
</template>

<style scoped>
.back { margin: 0 0 1rem; font-size: 0.9rem; }
.danger-zone {
  margin-top: 2.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}
.danger-zone h2 { font-size: 1.1rem; margin: 0 0 0.5rem; color: var(--danger); }
.danger-zone .hint { margin-bottom: 1rem; }
.check { display: flex; align-items: center; gap: 0.5rem; color: var(--text); }
.check input { width: auto; }
button.danger { background: var(--danger); }
</style>
