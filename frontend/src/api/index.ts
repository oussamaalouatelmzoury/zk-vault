import type { EncryptedBlob } from '@/crypto'

const BASE_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

// Kept in memory only: a page reload means logging in again
let token: string | null = null
export const setToken = (value: string | null) => {
  token = value
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    const detail = typeof data.detail === 'string' ? data.detail : res.statusText
    throw new ApiError(res.status, detail)
  }
  return (res.status === 204 ? undefined : await res.json()) as T
}

export interface Prelogin {
  kdf_salt: string
  kdf_iterations: number
}
export interface Session {
  token: string
  expires_at: string
}
export interface LoginResult extends Session {
  vault_key: EncryptedBlob
}
export interface StoredItem extends EncryptedBlob {
  id: string
  created_at: string
  updated_at: string
}
export interface NewCredentials {
  kdf_salt: string
  kdf_iterations: number
  auth_key: string
  vault_key: EncryptedBlob
}

export const api = {
  prelogin: (email: string) => request<Prelogin>('POST', '/v1/auth/prelogin', { email }),
  register: (body: NewCredentials & { email: string }) =>
    request<Session>('POST', '/v1/auth/register', body),
  login: (email: string, authKey: string) =>
    request<LoginResult>('POST', '/v1/auth/login', { email, auth_key: authKey }),
  logout: () => request<void>('POST', '/v1/auth/logout'),
  changePassword: (body: NewCredentials & { current_auth_key: string }) =>
    request<Session>('POST', '/v1/auth/change-password', body),
  deleteAccount: (authKey: string) =>
    request<void>('DELETE', '/v1/auth/account', { auth_key: authKey }),

  listItems: () => request<StoredItem[]>('GET', '/v1/items'),
  createItem: (blob: EncryptedBlob) => request<StoredItem>('POST', '/v1/items', blob),
  updateItem: (id: string, blob: EncryptedBlob) =>
    request<StoredItem>('PUT', `/v1/items/${id}`, blob),
  deleteItem: (id: string) => request<void>('DELETE', `/v1/items/${id}`),
}
