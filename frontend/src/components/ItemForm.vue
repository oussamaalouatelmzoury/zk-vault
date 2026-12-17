<script setup lang="ts">
import { reactive, ref } from 'vue'

import { generatePassword, type VaultItem } from '@/crypto'

const props = defineProps<{ initial?: VaultItem }>()
const emit = defineEmits<{ save: [item: VaultItem]; cancel: [] }>()

const form = reactive({
  title: props.initial?.title ?? '',
  username: props.initial?.username ?? '',
  password: props.initial?.password ?? '',
  url: props.initial?.url ?? '',
  notes: props.initial?.notes ?? '',
})
const show = ref(false)

function generate() {
  form.password = generatePassword()
  show.value = true
}

function submit() {
  const item: VaultItem = {
    title: form.title.trim(),
    username: form.username.trim(),
    password: form.password,
  }
  if (form.url.trim()) item.url = form.url.trim()
  if (form.notes.trim()) item.notes = form.notes.trim()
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
          autocomplete="new-password"
          required
        />
        <button type="button" class="ghost" @click="show = !show">{{ show ? 'Hide' : 'Show' }}</button>
        <button type="button" class="ghost" @click="generate">Generate</button>
      </span>
    </label>
    <label>URL <input v-model="form.url" type="url" placeholder="https://" /></label>
    <label>Notes <textarea v-model="form.notes" rows="3" /></label>
    <span class="row end">
      <button type="button" class="ghost" @click="emit('cancel')">Cancel</button>
      <button type="submit">Save</button>
    </span>
  </form>
</template>
