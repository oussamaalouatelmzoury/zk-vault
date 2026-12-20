<script setup lang="ts">
import { reactive, ref } from 'vue'

import { generatePassword, parseTotp, type VaultItem } from '@/crypto'

const props = defineProps<{ initial?: VaultItem }>()
const emit = defineEmits<{ save: [item: VaultItem]; cancel: [] }>()

const form = reactive({
  title: props.initial?.title ?? '',
  username: props.initial?.username ?? '',
  password: props.initial?.password ?? '',
  url: props.initial?.url ?? '',
  notes: props.initial?.notes ?? '',
  totp: props.initial?.totp ?? '',
})
const show = ref(false)
const error = ref('')

function generate() {
  form.password = generatePassword()
  show.value = true
}

function submit() {
  error.value = ''
  const item: VaultItem = {
    title: form.title.trim(),
    username: form.username.trim(),
    password: form.password,
  }
  if (form.url.trim()) item.url = form.url.trim()
  if (form.notes.trim()) item.notes = form.notes.trim()

  const totp = form.totp.trim()
  if (totp) {
    try {
      parseTotp(totp)
    } catch {
      error.value = 'The 2FA field must be a base32 secret or an otpauth:// link.'
      return
    }
    item.totp = totp
  }

  emit('save', item)
}
</script>

<template>
  <form class="item-form" @submit.prevent="submit">
    <label>Title <input v-model="form.title" required maxlength="200" /></label>
    <label>Username <input v-model="form.username" autocomplete="off" /></label>
    <label>
      Password
      <span class="row">
        <input
          v-model="form.password"
          :type="show ? 'text' : 'password'"
          aria-label="Password"
          autocomplete="new-password"
          required
        />

        <button type="button" class="ghost" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button>
        <button type="button" class="ghost" @click="generate">Generate</button>
      </span>
    </label>
    <label>URL <input v-model="form.url" type="url" placeholder="https://" /></label>
    <label>
      2FA secret (optional)
      <input
        v-model="form.totp"
        autocomplete="off"
        spellcheck="false"
        placeholder="Base32 secret or otpauth://totp/… link"
      />
    </label>
    <label>Notes <textarea v-model="form.notes" rows="3" /></label>

    <p v-if="error" class="error" role="alert">{{ error }}</p>

    <span class="row end">
      <button type="button" class="ghost" @click="emit('cancel')">Cancel</button>
      <button type="submit">Save</button>
    </span>
  </form>
</template>
