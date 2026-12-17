<script setup lang="ts">
import { useRouter } from 'vue-router'

import { useSessionStore } from '@/stores/session'

const session = useSessionStore()
const router = useRouter()

async function logout() {
  await session.logout()
  await router.push({ name: 'login' })
}
</script>

<template>
  <main class="card">
    <h1>Your vault</h1>
    <p>Unlocked as {{ session.email }}</p>
    <button @click="logout">Log out</button>
  </main>
</template>
