<script setup lang="ts">
import { ref } from 'vue'

import { ApiError } from '@/api'
import { BackupError, createBackup, csvToItems, openBackup } from '@/backup'
import { useVaultStore } from '@/stores/vault'

const emit = defineEmits<{ expired: [] }>()
const vault = useVaultStore()
const MIN_LENGTH = 12

function show(e: unknown, target: { value: string }) {
  if (e instanceof ApiError && e.status === 401) {
    emit('expired')
    return
  }
  target.value =
    e instanceof BackupError || e instanceof ApiError ? e.message : 'Something went wrong.'
}

// Export
const exportPassword = ref('')
const exportConfirm = ref('')
const exporting = ref(false)
const exportError = ref('')
const exportDone = ref('')

function download(text: string, filename: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

async function exportVault() {
  exportError.value = ''
  exportDone.value = ''
  if (exportPassword.value.length < MIN_LENGTH) {
    exportError.value = `Use at least ${MIN_LENGTH} characters.`
    return
  }
  if (exportPassword.value !== exportConfirm.value) {
    exportError.value = 'Passwords do not match.'
    return
  }

  exporting.value = true
  try {
    await vault.load()
    const text = await createBackup(
      vault.items.map((i) => i.data),
      exportPassword.value,
    )
    download(text, `zk-vault-backup-${new Date().toISOString().slice(0, 10)}.json`)
    exportDone.value = `Exported ${vault.items.length} items.`
    exportPassword.value = exportConfirm.value = ''
  } catch (e) {
    show(e, exportError)
  } finally {
    exporting.value = false
  }
}

// Import
const fileText = ref('')
const kind = ref<'backup' | 'csv' | null>(null)
const importPassword = ref('')
const importing = ref(false)
const importError = ref('')
const importDone = ref('')
const progress = ref('')

async function pick(event: Event) {
  importError.value = ''
  importDone.value = ''
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file) {
    kind.value = null
    return
  }
  fileText.value = await file.text()
  kind.value = fileText.value.trimStart().startsWith('{') ? 'backup' : 'csv'
}

async function importFile() {
  importError.value = ''
  importDone.value = ''
  importing.value = true
  try {
    const items =
      kind.value === 'backup'
        ? await openBackup(fileText.value, importPassword.value)
        : csvToItems(fileText.value)
    if (!items.length) throw new BackupError('No items found in this file.')

    const count = await vault.importItems(items, (n) => {
      progress.value = `Encrypting and uploading ${n} of ${items.length}…`
    })
    importDone.value = `Imported ${count} items.`
    importPassword.value = ''
  } catch (e) {
    show(e, importError)
  } finally {
    importing.value = false
    progress.value = ''
  }
}
</script>

<template>
  <section class="panel">
    <h2>Export</h2>
    <p class="hint">
      Downloads an encrypted backup. It is protected by a password you choose now, independent of
      your master password: without it the file cannot be opened.
    </p>
    <form @submit.prevent="exportVault">
      <label>
        Backup password
        <input v-model="exportPassword" type="password" autocomplete="new-password" required />
      </label>
      <label>
        Confirm backup password
        <input v-model="exportConfirm" type="password" autocomplete="new-password" required />
      </label>
      <p v-if="exportError" class="error" role="alert">{{ exportError }}</p>
      <p v-if="exportDone" class="toast" role="status">{{ exportDone }}</p>
      <button type="submit" :disabled="exporting">
        {{ exporting ? 'Encrypting…' : 'Download encrypted backup' }}
      </button>
    </form>
  </section>

  <section class="panel">
    <h2>Import</h2>
    <p class="hint">
      A zk-vault backup (.json) or a CSV export from Chrome, Edge, Firefox, Bitwarden or
      1Password. Items are encrypted in this browser before they are uploaded.
    </p>
    <form @submit.prevent="importFile">
      <input
        type="file"
        accept=".json,.csv,application/json,text/csv"
        aria-label="Backup or CSV file"
        @change="pick"
      />
      <label v-if="kind === 'backup'">
        Password of the backup
        <input v-model="importPassword" type="password" autocomplete="off" required />
      </label>
      <p v-if="kind === 'csv'" class="hint">
        CSV exports are not encrypted: delete the file once the import has finished.
      </p>
      <p v-if="progress" class="muted" role="status">{{ progress }}</p>
      <p v-if="importError" class="error" role="alert">{{ importError }}</p>
      <p v-if="importDone" class="toast" role="status">{{ importDone }}</p>
      <button type="submit" :disabled="!kind || importing">
        {{ importing ? 'Importing…' : 'Import' }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.panel {
  margin-top: 2.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid var(--border);
}
h2 { font-size: 1.1rem; margin: 0 0 0.5rem; }
.panel > .hint { margin-bottom: 1rem; }
input[type='file'] { font: inherit; color: var(--text); }
</style>
