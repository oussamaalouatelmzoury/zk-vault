const SETS = {
  lower: 'abcdefghijkmnopqrstuvwxyz', // no l
  upper: 'ABCDEFGHJKLMNPQRSTUVWXYZ', // no I, O
  digits: '23456789', // no 0, 1
  symbols: '!@#$%^&*-_=+?',
}

export interface GeneratorOptions {
  length?: number
  upper?: boolean
  digits?: boolean
  symbols?: boolean
}

/** Uniform random integer in [0, max). Rejection sampling avoids modulo bias. */
function randomInt(max: number): number {
  const limit = Math.floor(0x1_0000_0000 / max) * max
  const buf = new Uint32Array(1)
  let x: number
  do {
    crypto.getRandomValues(buf)
    x = buf[0]!
  } while (x >= limit)
  return x % max
}

const pick = (chars: string) => chars[randomInt(chars.length)]!

export function generatePassword({
  length = 20,
  upper = true,
  digits = true,
  symbols = true,
}: GeneratorOptions = {}): string {
  const pools = [SETS.lower]
  if (upper) pools.push(SETS.upper)
  if (digits) pools.push(SETS.digits)
  if (symbols) pools.push(SETS.symbols)
  const all = pools.join('')

  // One character from every enabled set, then fill, then shuffle (Fisher-Yates)
  const chars = pools.map(pick)
  while (chars.length < length) chars.push(pick(all))
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1)
    const tmp = chars[i]!
    chars[i] = chars[j]!
    chars[j] = tmp
  }
  return chars.join('')
}
