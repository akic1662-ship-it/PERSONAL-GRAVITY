import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import type { CelestialBody, CelestialBodyId } from '../../types/universe'

/**
 * Resolve close encounters & enforce numerical stability bounds.
 * Prevents overlapping cores, infinite slingshot velocities, and NaN drift
 * while preserving organic orbital momentum exchange.
 */
export function resolveCollisionsAndBounds(
  bodies: CelestialBody[],
  pinnedBodyId: CelestialBodyId | null = null,
): void {
  const n = bodies.length
  const restitution = PHYSICS_LIMITS.COLLISION_RESTITUTION

  for (let i = 0; i < n; i++) {
    const bi = bodies[i]!
    for (let j = i + 1; j < n; j++) {
      const bj = bodies[j]!

      let dx = bj.position.x - bi.position.x
      let dy = bj.position.y - bi.position.y
      let dist = Math.hypot(dx, dy)
      const minDist = (bi.radius + bj.radius) * 1.05

      if (dist >= minDist) continue

      // Guard against exact overlap
      if (dist < 1e-4) {
        dx = 1
        dy = 0
        dist = 1
      }

      const nx = dx / dist
      const ny = dy / dist
      const overlap = minDist - dist

      const iPinned = bi.id === pinnedBodyId
      const jPinned = bj.id === pinnedBodyId
      const invMi = iPinned ? 0 : 1 / bi.mass
      const invMj = jPinned ? 0 : 1 / bj.mass
      const invMassSum = invMi + invMj

      if (invMassSum <= 0) continue

      // Positional separation proportional to inverse mass
      const pushScale = (overlap * 0.85) / invMassSum
      if (!iPinned) {
        bi.position.x -= nx * pushScale * invMi
        bi.position.y -= ny * pushScale * invMi
      }
      if (!jPinned) {
        bj.position.x += nx * pushScale * invMj
        bj.position.y += ny * pushScale * invMj
      }

      // Impulse along collision normal only if approaching
      const rvx = bj.velocity.x - bi.velocity.x
      const rvy = bj.velocity.y - bi.velocity.y
      const velAlongNormal = rvx * nx + rvy * ny

      if (velAlongNormal < 0) {
        const impulse = (-(1 + restitution) * velAlongNormal) / invMassSum
        if (!iPinned) {
          bi.velocity.x -= impulse * invMi * nx
          bi.velocity.y -= impulse * invMi * ny
        }
        if (!jPinned) {
          bj.velocity.x += impulse * invMj * nx
          bj.velocity.y += impulse * invMj * ny
        }
      }
    }
  }

  // Clamp velocity ceiling and sanitize against NaN/Infinity
  const maxSpeed = PHYSICS_LIMITS.MAX_SPEED
  const maxPos = PHYSICS_LIMITS.BOUNDARY_RADIUS * 2.2

  for (let i = 0; i < n; i++) {
    const b = bodies[i]!
    if (!Number.isFinite(b.position.x) || !Number.isFinite(b.position.y)) {
      b.position.x = 0
      b.position.y = 0
    }
    if (!Number.isFinite(b.velocity.x) || !Number.isFinite(b.velocity.y)) {
      b.velocity.x = 0
      b.velocity.y = 0
    }

    const speed = Math.hypot(b.velocity.x, b.velocity.y)
    if (speed > maxSpeed) {
      const scale = maxSpeed / speed
      b.velocity.x *= scale
      b.velocity.y *= scale
    }

    const posDist = Math.hypot(b.position.x, b.position.y)
    if (posDist > maxPos) {
      const scale = maxPos / posDist
      b.position.x *= scale
      b.position.y *= scale
      b.velocity.x *= 0.82
      b.velocity.y *= 0.82
    }
  }
}
