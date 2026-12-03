import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import type { CelestialBody, CelestialBodyId, Vec2 } from '../../types/universe'
import { resolveCollisionsAndBounds } from './collision'
import { computeAccelerations, type GravityOptions } from './gravity'

/**
 * Symplectic Velocity Verlet step.
 * Preserves orbital energy far more accurately than Euler over long runs,
 * keeping ellipses smooth and preventing artificial spiral-out drift.
 */
export function stepVelocityVerlet(
  bodies: CelestialBody[],
  dt: number,
  options: GravityOptions,
  trailMaxPoints: number,
  pinnedBodyId: CelestialBodyId | null = null,
): void {
  const n = bodies.length
  if (n === 0) return

  const halfDt = dt * 0.5
  const halfDtSq = 0.5 * dt * dt

  // 1. Half-step velocity & full-step position using current acceleration
  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    if (b.id === pinnedBodyId) continue

    b.position.x += b.velocity.x * dt + b.acceleration.x * halfDtSq
    b.position.y += b.velocity.y * dt + b.acceleration.y * halfDtSq

    b.velocity.x += b.acceleration.x * halfDt
    b.velocity.y += b.acceleration.y * halfDt
  }

  // 2. Recompute accelerations at updated positions
  computeAccelerations(bodies, options, pinnedBodyId)

  // 3. Complete second half-step velocity
  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    if (b.id === pinnedBodyId) continue

    b.velocity.x += b.acceleration.x * halfDt
    b.velocity.y += b.acceleration.y * halfDt
  }

  // 4. Close-encounter cushion & stability guards
  resolveCollisionsAndBounds(bodies, pinnedBodyId)

  // 5. Append trail samples when spatial displacement exceeds threshold
  const minStepSq = PHYSICS_LIMITS.MIN_TRAIL_STEP_DIST * PHYSICS_LIMITS.MIN_TRAIL_STEP_DIST
  const maxPoints = Math.max(20, Math.min(PHYSICS_LIMITS.MAX_TRAIL_POINTS, Math.round(trailMaxPoints)))

  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    const trail = b.trail
    const last = trail[trail.length - 1]
    const dx = last ? b.position.x - last.x : Infinity
    const dy = last ? b.position.y - last.y : Infinity

    if (!last || dx * dx + dy * dy >= minStepSq) {
      trail.push({
        x: b.position.x,
        y: b.position.y,
        speed: Math.hypot(b.velocity.x, b.velocity.y),
      })
    }

    if (trail.length > maxPoints) {
      trail.splice(0, trail.length - maxPoints)
    }
  }
}

/**
 * Predict a short future trajectory arc for a target body using a lightweight
 * cloned Verlet rollout. Used when the user drags a body's velocity handle so
 * they immediately feel how their impulse reshapes the orbit.
 */
export function predictBodyTrajectory(
  bodies: readonly CelestialBody[],
  targetId: CelestialBodyId,
  options: GravityOptions,
  steps = 110,
  dt = 0.025,
): Vec2[] {
  const n = bodies.length
  const targetIdx = bodies.findIndex((b) => b.id === targetId)
  if (targetIdx < 0 || n === 0) return []

  const px = new Float64Array(n)
  const py = new Float64Array(n)
  const vx = new Float64Array(n)
  const vy = new Float64Array(n)
  const ax = new Float64Array(n)
  const ay = new Float64Array(n)
  const mass = new Float64Array(n)

  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    px[i] = b.position.x
    py[i] = b.position.y
    vx[i] = b.velocity.x
    vy[i] = b.velocity.y
    mass[i] = b.mass
  }

  const G = options.gravity
  const eps2 = options.softening * options.softening

  const evalAcc = () => {
    ax.fill(0)
    ay.fill(0)
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = px[j]! - px[i]!
        const dy = py[j]! - py[i]!
        const invDist = 1 / Math.sqrt(dx * dx + dy * dy + eps2)
        const factor = G * invDist * invDist * invDist
        ax[i]! += dx * factor * mass[j]!
        ay[i]! += dy * factor * mass[j]!
        ax[j]! -= dx * factor * mass[i]!
        ay[j]! -= dy * factor * mass[i]!
      }
    }
  }

  evalAcc()

  const path: Vec2[] = [{ x: px[targetIdx]!, y: py[targetIdx]! }]
  const halfDt = dt * 0.5
  const halfDtSq = 0.5 * dt * dt

  for (let s = 0; s < steps; s++) {
    for (let i = 0; i < n; i++) {
      px[i]! += vx[i]! * dt + ax[i]! * halfDtSq
      py[i]! += vy[i]! * dt + ay[i]! * halfDtSq
      vx[i]! += ax[i]! * halfDt
      vy[i]! += ay[i]! * halfDt
    }
    evalAcc()
    for (let i = 0; i < n; i++) {
      vx[i]! += ax[i]! * halfDt
      vy[i]! += ay[i]! * halfDt
    }
    path.push({ x: px[targetIdx]!, y: py[targetIdx]! })
  }

  return path
}
