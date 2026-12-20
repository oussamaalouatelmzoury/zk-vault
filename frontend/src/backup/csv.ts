import { parseTotp, type VaultItem } from '@/crypto'

import { BackupError } from './encrypted'

/** RFC 4180 CSV: quoted fields, escaped quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): string[][] {
  const s = text.replace(/^\uFEFF/, '') // Excel adds a byte order mark
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false

  for (let i = 0; i < s.length; i++) {
    const c = s.charAt(i)
    if (quoted) {
      if (c === '"' && s.charAt(i + 1) === '"') {
        field += '"'
        i++
      } else if (c === '"') {
        quoted = false
      } else {
        field += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s.charAt(i + 1) === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

// Column names used by Chrome/Edge, Firefox, Bitwarden and 1Password exports
const COLUMNS = {
  title: ['name', 'title'],
  username: ['username', 'login_username'],
  password: ['password', 'login_password'],
  url: ['url', 'login_uri'],
  notes: ['note', 'notes'],
  totp: ['totp', 'login_totp', 'otpauth'],
} as const

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

const validTotp = (value: string) => {
  try {
    parseTotp(value)
    return true
  } catch {
    return false
  }
}

export function csvToItems(text: string): VaultItem[] {
  const [header, ...rows] = parseCsv(text)
  if (!header) throw new BackupError('The CSV file is empty.')

  const names = header.map((h) => h.trim().toLowerCase())
  const index = (keys: readonly string[]) => names.findIndex((n) => keys.includes(n))
  const col = {
    title: index(COLUMNS.title),
    username: index(COLUMNS.username),
    password: index(COLUMNS.password),
    url: index(COLUMNS.url),
    notes: index(COLUMNS.notes),
    totp: index(COLUMNS.totp),
  }
  if (col.password === -1) {
    throw new BackupError(
      'No password column found. Supported: Chrome, Edge, Firefox, Bitwarden and 1Password CSV exports.',
    )
  }

  const get = (row: string[], i: number) => (i >= 0 ? (row[i] ?? '').trim() : '')

  return rows
    .map((row) => {
      const url = get(row, col.url)
      const item: VaultItem = {
        title: get(row, col.title) || hostOf(url) || 'Untitled',
        username: get(row, col.username),
        password: col.password >= 0 ? (row[col.password] ?? '') : '', // passwords are not trimmed
      }
      if (url) item.url = url
      const notes = get(row, col.notes)
      if (notes) item.notes = notes
      const totp = get(row, col.totp)
      if (totp && validTotp(totp)) item.totp = totp
      return item
    })
    .filter((item) => item.password || item.username) // skips secure notes and cards
}
