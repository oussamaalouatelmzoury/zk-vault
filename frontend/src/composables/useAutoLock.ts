import { onBeforeUnmount, onMounted } from 'vue'

const ACTIVITY = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const

/** Calls onLock after `minutes` without user activity. */
export function useAutoLock(onLock: () => void, minutes = 5) {
  let timer: ReturnType<typeof setTimeout> | undefined

  const reset = () => {
    clearTimeout(timer)
    timer = setTimeout(onLock, minutes * 60_000)
  }

  onMounted(() => {
    ACTIVITY.forEach((e) => window.addEventListener(e, reset, { passive: true }))
    reset()
  })

  onBeforeUnmount(() => {
    clearTimeout(timer)
    ACTIVITY.forEach((e) => window.removeEventListener(e, reset))
  })
}
