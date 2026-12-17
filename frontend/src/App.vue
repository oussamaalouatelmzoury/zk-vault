<script setup lang="ts">
import { RouterView } from 'vue-router'
</script>

<template>
  <RouterView :key="$route.fullPath" />
</template>

<style>
:root {
  --bg: #f6f7f9;
  --card: #fff;
  --text: #1c1f24;
  --muted: #5f6672;
  --accent: #2f5bea;
  --danger: #c62828;
  --border: #d9dde3;
  font-family: system-ui, -apple-system, 'Segoe UI', sans-serif;
  color: var(--text);
  background: var(--bg);
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111317;
    --card: #1a1d23;
    --text: #e7e9ee;
    --muted: #9aa1ad;
    --accent: #6d8dff;
    --danger: #ff6b6b;
    --border: #2c313a;
  }
}
* { box-sizing: border-box; }
body { margin: 0; min-height: 100vh; }
.card {
  max-width: 420px;
  margin: 10vh auto;
  padding: 2rem;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
}
h1 { font-size: 1.4rem; margin: 0 0 1.5rem; }
form { display: grid; gap: 1rem; }
label { display: grid; gap: 0.35rem; font-size: 0.9rem; color: var(--muted); }
input {
  padding: 0.65rem 0.75rem;
  font: inherit;
  color: var(--text);
  background: var(--bg);
  border: 1px solid var(--border);
  border-radius: 8px;
}
input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
button {
  padding: 0.7rem 1rem;
  font: inherit;
  font-weight: 600;
  color: #fff;
  background: var(--accent);
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}
button:disabled { opacity: 0.6; cursor: wait; }
.hint { font-size: 0.85rem; color: var(--muted); margin: 0; }
.error { color: var(--danger); margin: 0; }
.switch { margin-top: 1.5rem; font-size: 0.9rem; color: var(--muted); }
a { color: var(--accent); }

.muted { color: var(--muted); }
.row { display: flex; gap: 0.5rem; align-items: center; }
.row.end { justify-content: flex-end; }
.row input { flex: 1; min-width: 0; }
button.ghost {
  color: var(--text);
  background: transparent;
  border: 1px solid var(--border);
  font-weight: 500;
  padding: 0.45rem 0.75rem;
}
button.ghost.danger { color: var(--danger); }
textarea {
  padding: 0.65rem 0.75rem; font: inherit; color: var(--text);
  background: var(--bg); border: 1px solid var(--border); border-radius: 8px; resize: vertical;
}
.item-form {
  display: grid; gap: 0.9rem; padding: 1rem; margin-bottom: 1rem;
  background: var(--card); border: 1px solid var(--border); border-radius: 10px;
}
</style>
