<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { parseTotp, secondsLeft, totpCode, type TotpParams } from '@/crypto'

const props = defineProps<{ secret: string }>()
const emit = defineEmits<{ copy: [code: string] }>()

const code = ref('')
const remaining = ref(0)
const invalid = ref(false)
let params: TotpParams | null = null
let timer: ReturnType<typeof setInterval> | undefined

async function tick() {
  if (!params) return
  remaining.value = secondsLeft(params.period)
  code.value = await totpCode(params)
}

function load() {
  try {
    params = parseTotp(props.secret)
    invalid.value = false
    tick()
  } catch {
    params = null
    invalid.value = true
  }
}

watch(() => props.secret, load)

onMounted(() => {
  load()
  timer = setInterval(tick, 1000)
})

onBeforeUnmount(() => clearInterval(timer))

const formatted = computed(() =>
  code.value.length === 6 ? `${code.value.slice(0, 3)} ${code.value.slice(3)}` : code.value,
)
</script>

<template>
  <span v-if="invalid" class="error small">Invalid 2FA secret</span>
  <button
    v-else
    type="button"
    class="totp"
    :aria-label="`Copy 2FA code, ${remaining} seconds left`"
    @click="emit('copy', code)"
  >
    <span class="code">{{ formatted }}</span>
    <span class="left" :class="{ low: remaining <= 5 }">{{ remaining }}s</span>
  </button>
</template>

<style scoped>
.totp {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  width: fit-content;
  padding: 0.25rem 0.6rem;
  color: var(--text);
  background: transparent;
  border: 1px solid var(--border);
  font-weight: 500;
}
.code { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 1rem; letter-spacing: 0.05em; }
.left { font-size: 0.75rem; color: var(--muted); }
.left.low { color: var(--danger); }
.small { font-size: 0.8rem; }
</style>
