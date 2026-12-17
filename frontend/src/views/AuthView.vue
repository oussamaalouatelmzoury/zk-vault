<script setup lang="ts">
import { computed, ref } from 'vue'
import { RouterLink, useRouter } from 'vue-router'

import { ApiError } from '@/api'
import { useSessionStore } from '@/stores/session'

const props = defineProps<{ mode: 'login' | 'register' }>()
const session = useSessionStore()
const router = useRouter()

const MIN_LENGTH = 12
const email = ref('')
const password = ref('')
const confirm = ref('')
const busy = ref(false)
const error = ref('')

const isRegister = computed(() => props.mode === 'register')

async function submit() {
  error.value = ''
  if (isRegister.value) {
    if (password.value.length < MIN_LENGTH) {
      error.value = `Use at least ${MIN_LENGTH} characters.`
      return
    }
    if (password.value !== confirm.value) {
      error.value = 'Passwords do not match.'
      return
    }
  }

  busy.value = true
  try {
    if (isRegister.value) await session.register(email.value, password.value)
    else await session.login(email.value, password.value)
    password.value = ''
    confirm.value = ''
    await router.push({ name: 'vault' })
  } catch (e) {
    error.value = e instanceof ApiError ? e.message : 'Something went wrong. Try again.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="card">
    <h1>{{ isRegister ? 'Create your vault' : 'Unlock your vault' }}</h1>

    <form @submit.prevent="submit">
      <label>
        Email
        <input v-model="email" type="email" autocomplete="username" required />
      </label>

      <label>
        Master password
        <input
          v-model="password"
          type="password"
          :autocomplete="isRegister ? 'new-password' : 'current-password'"
          required
        />
      </label>

      <label v-if="isRegister">
        Confirm master password
        <input v-model="confirm" type="password" autocomplete="new-password" required />
      </label>

      <p v-if="isRegister" class="hint">
        Your master password never leaves this device. If you forget it, your vault cannot be
        recovered.
      </p>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <button type="submit" :disabled="busy">
        {{ busy ? 'Deriving keys…' : isRegister ? 'Create vault' : 'Unlock' }}
      </button>
    </form>

    <p class="switch">
      <template v-if="isRegister">
        Already have a vault? <RouterLink to="/login">Log in</RouterLink>
      </template>
      <template v-else>
        New here? <RouterLink to="/register">Create a vault</RouterLink>
      </template>
    </p>
  </main>
</template>