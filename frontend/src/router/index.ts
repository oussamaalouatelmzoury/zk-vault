import { createRouter, createWebHashHistory } from 'vue-router'

import { useSessionStore } from '@/stores/session'

declare module 'vue-router' {
  interface RouteMeta {
    guest?: boolean
    requiresUnlock?: boolean
  }
}

const AuthView = () => import('@/views/AuthView.vue')

const router = createRouter({
  // Hash history: GitHub Pages has no server-side fallback for /vault, /login...
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/vault' },
    { path: '/login', name: 'login', component: AuthView, props: { mode: 'login' }, meta: { guest: true } },
    { path: '/register', name: 'register', component: AuthView, props: { mode: 'register' }, meta: { guest: true } },
    { path: '/vault', name: 'vault', component: () => import('@/views/VaultView.vue'), meta: { requiresUnlock: true } },
    { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { requiresUnlock: true } },
    { path: '/:pathMatch(.*)*', redirect: '/vault' },
  ],
})

router.beforeEach((to) => {
  const session = useSessionStore()
  if (to.meta.requiresUnlock && !session.isUnlocked) return { name: 'login' }
  if (to.meta.guest && session.isUnlocked) return { name: 'vault' }
})

export default router
