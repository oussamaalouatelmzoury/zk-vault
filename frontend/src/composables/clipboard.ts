export const CLIPBOARD_SECONDS = 30

let clearTimer: ReturnType<typeof setTimeout> | undefined

/** Copies a secret and overwrites the clipboard after a delay. */
export async function copySecret(text: string, seconds = CLIPBOARD_SECONDS) {
  await navigator.clipboard.writeText(text)
  clearTimeout(clearTimer)
  clearTimer = setTimeout(() => {
    // Browsers only allow this while the page has focus; ignore failures
    navigator.clipboard.writeText('').catch(() => {})
  }, seconds * 1000)
}
