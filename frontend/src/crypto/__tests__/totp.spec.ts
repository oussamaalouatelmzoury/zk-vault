// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { base32Decode, parseTotp, secondsLeft, totpCode } from '../totp'

// RFC 6238 appendix B: ASCII "12345678901234567890", SHA-1, 8 digits
const RFC_SECRET = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'
const RFC_VECTORS: [number, string][] = [
  [59, '94287082'],
  [1111111109, '07081804'],
  [1111111111, '14050471'],
  [1234567890, '89005924'],
  [2000000000, '69279037'],
  [20000000000, '65353130'],
]

describe('base32', () => {
  it('decodes the RFC secret', () => {
    expect(new TextDecoder().decode(base32Decode(RFC_SECRET))).toBe('12345678901234567890')
  })

  it('ignores spaces, dashes, padding and case', () => {
    expect(base32Decode('gezd gnbv-gy3t qojq==')).toEqual(base32Decode('GEZDGNBVGY3TQOJQ'))
  })

  it('rejects invalid characters', () => {
    expect(() => base32Decode('NOT-BASE32!')).toThrow()
  })
})

describe('totpCode', () => {
  it.each(RFC_VECTORS)('matches RFC 6238 at T=%i', async (seconds, expected) => {
    const params = { ...parseTotp(RFC_SECRET), digits: 8 }
    expect(await totpCode(params, seconds * 1000)).toBe(expected)
  })

  it('gives 6 digits by default and changes with the period', async () => {
    const params = parseTotp(RFC_SECRET)
    const a = await totpCode(params, 0)
    const b = await totpCode(params, 30_000)
    expect(a).toMatch(/^\d{6}$/)
    expect(a).not.toBe(b)
  })
})

describe('parseTotp', () => {
  it('reads an otpauth link', () => {
    const p = parseTotp(
      `otpauth://totp/Example:alice@example.com?secret=${RFC_SECRET}&issuer=Example&digits=8&period=60&algorithm=SHA256`,
    )
    expect(p).toMatchObject({ digits: 8, period: 60, algorithm: 'SHA-256' })
  })

  it('rejects HOTP links and empty secrets', () => {
    expect(() => parseTotp(`otpauth://hotp/x?secret=${RFC_SECRET}`)).toThrow()
    expect(() => parseTotp('')).toThrow()
  })
})

describe('secondsLeft', () => {
  it('counts down inside the period', () => {
    expect(secondsLeft(30, 0)).toBe(30)
    expect(secondsLeft(30, 29_000)).toBe(1)
  })
})
