// Presentation only: never used by scoring, pairing, or static poster export.
export const PAIR_REVEAL = {
  stars: [0, 1.1],
  cores: [0.3, 1.8],
  orbits: [0.9, 3.0],
  bridge: [1.8, 3.6],
  particles: [2.4, 4.0],
  labels: [3.2, 4.4],
  completeAt: 4.4,
  holdSeconds: 1,
} as const

export interface PairRevealFrame {
  stars: number
  cores: number
  orbits: number
  bridge: number
  particles: number
  labels: number
  ready: boolean
}

export function pairRevealFrame(seconds: number, immediate = false): PairRevealFrame {
  const ease = ([start, end]: readonly [number, number]) => {
    const p = immediate ? 1 : Math.min(1, Math.max(0, (seconds - start) / (end - start)))
    return p * p * (3 - 2 * p)
  }
  return {
    stars: ease(PAIR_REVEAL.stars), cores: ease(PAIR_REVEAL.cores),
    orbits: ease(PAIR_REVEAL.orbits), bridge: ease(PAIR_REVEAL.bridge),
    particles: ease(PAIR_REVEAL.particles), labels: ease(PAIR_REVEAL.labels),
    ready: immediate || seconds >= PAIR_REVEAL.completeAt + PAIR_REVEAL.holdSeconds,
  }
}
