// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { generatePassword } from '../generator'

describe('generatePassword', () => {
  it('respects the requested length', () => {
    expect(generatePassword({ length: 32 })).toHaveLength(32)
  })

  it('includes every enabled character set', () => {
    for (let i = 0; i < 50; i++) {
      const pw = generatePassword({ length: 8 })
      expect(pw).toMatch(/[a-z]/)
      expect(pw).toMatch(/[A-Z]/)
      expect(pw).toMatch(/[0-9]/)
      expect(pw).toMatch(/[^A-Za-z0-9]/)
    }
  })

  it('leaves out disabled sets and ambiguous characters', () => {
    const pw = generatePassword({ length: 200, upper: false, digits: false, symbols: false })
    expect(pw).toMatch(/^[a-z]+$/)
    expect(pw).not.toMatch(/l/)
  })

  it('does not repeat itself', () => {
    expect(generatePassword()).not.toBe(generatePassword())
  })
})
