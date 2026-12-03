import { createSeededRandom } from '../generator/seedRandom'

/**
 * Deterministic seeded 2D Simplex Noise, Fractal Brownian Motion (FBM),
 * and divergence-free Curl Noise for generative flow fields, cosmic dust
 * density clustering, and organic galactic star distribution.
 */

const F2 = 0.5 * (Math.sqrt(3) - 1)
const G2 = (3 - Math.sqrt(3)) / 6

const GRAD2: readonly [number, number][] = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]

export class SeededSimplex2D {
  private perm: Uint8Array
  private permMod8: Uint8Array

  constructor(seed: string | number) {
    const rng = createSeededRandom(`simplex-${seed}`)
    const p = new Uint8Array(256)
    for (let i = 0; i < 256; i++) p[i] = i
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1))
      const tmp = p[i]!
      p[i] = p[j]!
      p[j] = tmp
    }
    this.perm = new Uint8Array(512)
    this.permMod8 = new Uint8Array(512)
    for (let i = 0; i < 512; i++) {
      this.perm[i] = p[i & 255]!
      this.permMod8[i] = this.perm[i]! & 7
    }
  }

  /**
   * Classic 2D Simplex noise in [-1, 1].
   */
  public noise2D(xin: number, yin: number): number {
    const perm = this.perm
    const permMod8 = this.permMod8

    const s = (xin + yin) * F2
    const i = Math.floor(xin + s)
    const j = Math.floor(yin + s)
    const t = (i + j) * G2
    const x0 = xin - (i - t)
    const y0 = yin - (j - t)

    let i1: number
    let j1: number
    if (x0 > y0) {
      i1 = 1
      j1 = 0
    } else {
      i1 = 0
      j1 = 1
    }

    const x1 = x0 - i1 + G2
    const y1 = y0 - j1 + G2
    const x2 = x0 - 1.0 + 2.0 * G2
    const y2 = y0 - 1.0 + 2.0 * G2

    const ii = i & 255
    const jj = j & 255

    let n0 = 0
    let t0 = 0.5 - x0 * x0 - y0 * y0
    if (t0 >= 0) {
      const g0 = GRAD2[permMod8[ii + perm[jj]!]!]!
      t0 *= t0
      n0 = t0 * t0 * (g0[0] * x0 + g0[1] * y0)
    }

    let n1 = 0
    let t1 = 0.5 - x1 * x1 - y1 * y1
    if (t1 >= 0) {
      const g1 = GRAD2[permMod8[ii + i1 + perm[jj + j1]!]!]!
      t1 *= t1
      n1 = t1 * t1 * (g1[0] * x1 + g1[1] * y1)
    }

    let n2 = 0
    let t2 = 0.5 - x2 * x2 - y2 * y2
    if (t2 >= 0) {
      const g2 = GRAD2[permMod8[ii + 1 + perm[jj + 1]!]!]!
      t2 *= t2
      n2 = t2 * t2 * (g2[0] * x2 + g2[1] * y2)
    }

    return 70.0 * (n0 + n1 + n2)
  }

  /**
   * 3-octave Fractal Brownian Motion normalized roughly to [-1, 1].
   */
  public fbm2D(x: number, y: number, octaves = 3): number {
    let value = 0
    let amp = 0.54
    let freq = 1.0
    let norm = 0

    for (let o = 0; o < octaves; o++) {
      value += amp * this.noise2D(x * freq, y * freq)
      norm += amp
      freq *= 2.03
      amp *= 0.48
    }

    return norm > 0 ? value / norm : 0
  }

  /**
   * Divergence-free 2D Curl Noise field computed via central finite differences,
   * producing swirling organic currents with natural convergence/eddy zones.
   */
  public curl2D(
    x: number,
    y: number,
    timeOffset: number,
    out: { x: number; y: number },
  ): void {
    const eps = 0.045
    const tx = x + timeOffset * 0.21
    const ty = y - timeOffset * 0.14

    const nUp = this.fbm2D(tx, ty + eps, 2)
    const nDown = this.fbm2D(tx, ty - eps, 2)
    const nRight = this.fbm2D(tx + eps, ty, 2)
    const nLeft = this.fbm2D(tx - eps, ty, 2)

    const dNdy = (nUp - nDown) / (2 * eps)
    const dNdx = (nRight - nLeft) / (2 * eps)

    // Curl of scalar potential psi: (dPsi/dy, -dPsi/dx)
    out.x = dNdy
    out.y = -dNdx
  }
}
