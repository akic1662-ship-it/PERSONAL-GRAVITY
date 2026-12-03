import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import type { CelestialBody, CelestialBodyId, InfluenceState, Vec2 } from '../../types/universe'

export interface GravityOptions {
  gravity: number
  softening: number
}

/**
 * Compute softened 2D N-body gravitational accelerations for all bodies:
 *   a_i = sum_{j != i} G * m_j * (r_j - r_i) / (|r_j - r_i|^2 + eps^2)^(3/2)
 *
 * Also adds a gentle far-field boundary restoring force beyond BOUNDARY_RADIUS
 * so high-eccentricity slingshots curve back gracefully instead of escaping to infinity.
 */
export function computeAccelerations(
  bodies: CelestialBody[],
  options: GravityOptions,
  pinnedBodyId: CelestialBodyId | null = null,
): void {
  const n = bodies.length
  const G = options.gravity
  const eps2 = options.softening * options.softening
  const boundaryR = PHYSICS_LIMITS.BOUNDARY_RADIUS

  let totalMass = 0
  let maxMass = 0
  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    b.acceleration.x = 0
    b.acceleration.y = 0
    totalMass += b.mass
    if (b.mass > maxMass) maxMass = b.mass
  }

  // Track strongest individual pairwise pull for each body
  const strongestPull = new Float64Array(n)
  const strongestIdx = new Int32Array(n).fill(-1)

  // Symmetric pairwise O(N^2 / 2) summation for exact Newton's 3rd law momentum conservation
  for (let i = 0; i < n; i++) {
    const bi = bodies[i]!
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j]!

      const dx = bj.position.x - bi.position.x
      const dy = bj.position.y - bi.position.y
      const distSq = dx * dx + dy * dy
      const softDistSq = distSq + eps2
      const invDist = 1 / Math.sqrt(softDistSq)
      const invDist3 = invDist * invDist * invDist

      const factor = G * invDist3
      const axOnI = dx * factor * bj.mass
      const ayOnI = dy * factor * bj.mass
      const axOnJ = -dx * factor * bi.mass
      const ayOnJ = -dy * factor * bi.mass

      if (bi.id !== pinnedBodyId) {
        bi.acceleration.x += axOnI
        bi.acceleration.y += ayOnI
      }
      if (bj.id !== pinnedBodyId) {
        bj.acceleration.x += axOnJ
        bj.acceleration.y += ayOnJ
      }

      const pullOnI = Math.hypot(axOnI, ayOnI)
      if (pullOnI > strongestPull[i]!) {
        strongestPull[i] = pullOnI
        strongestIdx[i] = j
      }

      const pullOnJ = Math.hypot(axOnJ, ayOnJ)
      if (pullOnJ > strongestPull[j]!) {
        strongestPull[j] = pullOnJ
        strongestIdx[j] = i
      }
    }
  }

  // Update per-body far-field gentle tether & qualitative influence metrics
  const massRanks = bodies
    .map((b, idx) => ({ idx, mass: b.mass }))
    .sort((a, b) => b.mass - a.mass)
  const rankLookup = new Int32Array(n)
  massRanks.forEach((entry, rank) => {
    rankLookup[entry.idx] = rank
  })

  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    b.hierarchyRank = rankLookup[i]!

    // Gentle radial containment far outside normal orbits
    if (b.id !== pinnedBodyId) {
      const rFromOrigin = Math.hypot(b.position.x, b.position.y)
      if (rFromOrigin > boundaryR) {
        const excess = rFromOrigin - boundaryR
        const pullBack = PHYSICS_LIMITS.BOUNDARY_STIFFNESS * excess
        b.acceleration.x -= (b.position.x / rFromOrigin) * pullBack
        b.acceleration.y -= (b.position.y / rFromOrigin) * pullBack
      }
    }

    const netPull = Math.hypot(b.acceleration.x, b.acceleration.y)
    b.netPull = Number.isFinite(netPull) ? netPull : 0

    const domIdx = strongestIdx[i]!
    b.dominantAttractorId = domIdx >= 0 ? bodies[domIdx]!.id : null

    // Influence combines mass authority + local gravitational engagement
    const massShare = totalMass > 0 ? b.mass / totalMass : 0
    const relativeMass = maxMass > 0 ? b.mass / maxMass : 0
    const pullFactor = Math.min(1, netPull / 140)
    b.influence = Math.min(1, Math.max(0.05, relativeMass * 0.62 + massShare * 0.55 + pullFactor * 0.22))

    b.influenceState = classifyInfluenceState(b, massShare, netPull, strongestPull[i]!)
  }
}

function classifyInfluenceState(
  body: CelestialBody,
  massShare: number,
  netPull: number,
  strongestPull: number,
): InfluenceState {
  if (massShare >= 0.28 || (body.hierarchyRank === 0 && massShare >= 0.21)) {
    return 'ANCHOR'
  }
  if (netPull < 12) {
    return 'DRIFTING'
  }
  // If multiple bodies tug nearly equally, the body is in a perturbed / resonant zone
  const dominanceRatio = netPull > 0.001 ? strongestPull / Math.max(netPull, strongestPull) : 1
  if (netPull > 68 && dominanceRatio < 0.72) {
    return 'PERTURBED'
  }
  if (body.hierarchyRank <= 2 && netPull > 34) {
    return 'COUPLED'
  }
  return 'ORBITING'
}

/**
 * Evaluate true 2D softened gravitational potential Phi(x, y) and field vector g(x, y)
 * at an arbitrary world position. Used by both particle advection and the FIELD renderer.
 */
export function sampleGravitationalField(
  x: number,
  y: number,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
): { potential: number; gx: number; gy: number; magnitude: number } {
  const G = options.gravity
  const eps2 = options.softening * options.softening
  let potential = 0
  let gx = 0
  let gy = 0

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i]!
    const dx = b.position.x - x
    const dy = b.position.y - y
    const softDistSq = dx * dx + dy * dy + eps2
    const invDist = 1 / Math.sqrt(softDistSq)
    const invDist3 = invDist * invDist * invDist

    potential -= G * b.mass * invDist
    const factor = G * b.mass * invDist3
    gx += dx * factor
    gy += dy * factor
  }

  return {
    potential,
    gx,
    gy,
    magnitude: Math.hypot(gx, gy),
  }
}

/**
 * Evaluate pure gravitational acceleration vector at (x, y) for massless tracer particles.
 */
export function sampleFieldAcceleration(
  x: number,
  y: number,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
  out: Vec2,
): void {
  const G = options.gravity
  const eps2 = (options.softening * 1.15) * (options.softening * 1.15)
  let ax = 0
  let ay = 0

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i]!
    const dx = b.position.x - x
    const dy = b.position.y - y
    const softDistSq = dx * dx + dy * dy + eps2
    const invDist = 1 / Math.sqrt(softDistSq)
    const factor = G * b.mass * invDist * invDist * invDist
    ax += dx * factor
    ay += dy * factor
  }

  out.x = ax
  out.y = ay
}
