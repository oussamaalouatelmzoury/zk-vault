import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import vueDevTools from 'vite-plugin-vue-devtools'

/**
 * Injects a strict Content-Security-Policy into the built index.html.
 * Build only: the dev server needs inline scripts and websockets for HMR.
 * GitHub Pages cannot set headers, so a <meta> tag is the only option.
 */
function contentSecurityPolicy(apiOrigin: string): Plugin {
  const policy = [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src ${apiOrigin}`,
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ')

  return {
    name: 'zk-vault-csp',
    apply: 'build',
    transformIndexHtml: () => [
      {
        tag: 'meta',
        attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
        injectTo: 'head-prepend',
      },
    ],
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  const apiOrigin = new URL(env.VITE_API_URL || 'http://localhost:8000').origin

  return {
    base: mode === 'production' ? '/zk-vault/' : '/',
    plugins: [vue(), mode === 'development' && vueDevTools(), contentSecurityPolicy(apiOrigin)],
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})
