/**
 * Deterministic pseudo-random number generator (FNV-1a hash + Mulberry32).
 * Guarantees that the same seed and parameters always produce the exact
 * same initial universe configuration.
 */

export interface SeededRandom {
  /** Uniform float in [0, 1). */
  next(): number
  /** Uniform float in [min, max). */
  range(min: number, max: number): number
  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number
  /** Approximate standard normal via Box-Muller transform. */
  gaussian(mean?: number, stdDev?: number): number
  /** Deterministic boolean with probability p. */
  chance(p: number): number extends never ? never : boolean
  /** Deterministic Fisher-Yates shuffle returning a new array. */
  shuffle<T>(items: readonly T[]): T[]
}

/**
 * Hash an arbitrary string or number seed into an unsigned 32-bit integer
 * using FNV-1a with an extra avalanche mix step.
 */
export function hashSeed(seed: string | number): number {
  const input = String(seed).trim() || 'PG-0418'
  let h = 0x811c9dc5
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  // Murmur-style finalizer for better bit distribution across similar strings
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

/**
 * Create a reproducible SeededRandom stream from any string/number seed.
 */
export function createSeededRandom(seed: string | number): SeededRandom {
  let state = hashSeed(seed)

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  const range = (min: number, max: number): number => min + (max - min) * next()

  const int = (min: number, max: number): number => {
    const lo = Math.ceil(min)
    const hi = Math.floor(max)
    return Math.floor(next() * (hi - lo + 1)) + lo
  }

  const gaussian = (mean = 0, stdDev = 1): number => {
    const u1 = Math.max(1e-7, next())
    const u2 = next()
    const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2)
    return mean + z0 * stdDev
  }

  const chance = (p: number): boolean => next() < p

  const shuffle = <T>(items: readonly T[]): T[] => {
    const result = [...items]
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      const tmp = result[i]!
      result[i] = result[j]!
      result[j] = tmp
    }
    return result
  }

  return { next, range, int, gaussian, chance, shuffle }
}

/**
 * Generate a crisp observatory catalog seed code (e.g. "PG-8A3F")
 * using non-crypto entropy when the user requests a NEW SYSTEM.
 */
export function generateCatalogSeed(): string {
  const alphabet = '0123456789ABCDEFGHJKLMNPQRSTUVWXYZ'
  let code = ''
  for (let i = 0; i < 4; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  return `PG-${code}`
}
