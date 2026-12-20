/** TOTP (RFC 6238) on top of HMAC from the Web Crypto API. */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const ALGORITHMS = { SHA1: 'SHA-1', SHA256: 'SHA-256', SHA512: 'SHA-512' } as const

export interface TotpParams {
  secret: Uint8Array<ArrayBuffer>
  digits: number
  period: number
  algorithm: (typeof ALGORITHMS)[keyof typeof ALGORITHMS]
}

export function base32Decode(input: string): Uint8Array<ArrayBuffer> {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '')
  const out: number[] = []
  let bits = 0
  let value = 0
  for (const ch of clean) {
    const index = BASE32.indexOf(ch)
    if (index === -1) throw new Error('Invalid base32 secret')
    value = ((value << 5) | index) & 0xffff // only the last 13 bits matter
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

/** Accepts a bare base32 secret or an otpauth://totp/... link (what QR codes contain). */
export function parseTotp(input: string): TotpParams {
  const text = input.trim()
  let secret = text
  let digits = 6
  let period = 30
  let algorithm: TotpParams['algorithm'] = 'SHA-1'

  if (text.toLowerCase().startsWith('otpauth://')) {
    const url = new URL(text)
    if (url.host.toLowerCase() !== 'totp') throw new Error('Only TOTP links are supported')
    const params = url.searchParams
    secret = params.get('secret') ?? ''
    digits = Number(params.get('digits') ?? 6)
    period = Number(params.get('period') ?? 30)
    const name = (params.get('algorithm') ?? 'SHA1').toUpperCase() as keyof typeof ALGORITHMS
    if (!(name in ALGORITHMS)) throw new Error('Unsupported algorithm')
    algorithm = ALGORITHMS[name]
  }

  const bytes = base32Decode(secret)
  if (bytes.length === 0) throw new Error('Empty secret')
  if (![6, 7, 8].includes(digits)) throw new Error('Unsupported digit count')
  if (!Number.isInteger(period) || period <= 0) throw new Error('Invalid period')

  return { secret: bytes, digits, period, algorithm }
}

export async function totpCode(params: TotpParams, now: number = Date.now()): Promise<string> {
  const counter = Math.floor(now / 1000 / params.period)
  const message = new ArrayBuffer(8)
  const view = new DataView(message)
  view.setUint32(0, Math.floor(counter / 2 ** 32))
  view.setUint32(4, counter >>> 0)

  const key = await crypto.subtle.importKey(
    'raw',
    params.secret,
    { name: 'HMAC', hash: params.algorithm },
    false,
    ['sign'],
  )
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, message))

  // Dynamic truncation (RFC 4226, section 5.3)
  const offset = mac[mac.length - 1]! & 0x0f
  const binary =
    ((mac[offset]! & 0x7f) << 24) |
    (mac[offset + 1]! << 16) |
    (mac[offset + 2]! << 8) |
    mac[offset + 3]!

  return (binary % 10 ** params.digits).toString().padStart(params.digits, '0')
}

export const secondsLeft = (period: number, now: number = Date.now()) =>
  period - (Math.floor(now / 1000) % period)
