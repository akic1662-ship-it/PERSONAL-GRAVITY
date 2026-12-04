import type { CameraController } from '../interaction/cameraController'
import { sampleFieldAcceleration, type GravityOptions } from '../physics/gravity'
import type {
  CelestialBody,
  CosmicSignatureId,
  SignatureConfig,
  Vec2,
} from '../../types/universe'
import { hexToRgba } from './fieldRenderer'

/**
 * PERSONAL GRAVITY · COSMIC SIGNATURE TOPOLOGY & ORBIT DESIGN V2
 *
 * Unified Macro-Structure & 3-Layer Orbit Visual System:
 *   - LAYER A · PRIMARY ORBITS   (Signature macro-architecture & structural silhouette)
 *   - LAYER B · SECONDARY ORBITS (Local subsystem envelopes, tiers & harmonic ties)
 *   - LAYER C · PARTICLE STREAMS (Real RK2 gravity-field curved streamlines with slow flow pulses)
 *   - GALACTIC DUST BANDS        (Signature-specific macro spatial depth, zero cheap neon blobs)
 *
 * Scientific & Artistic Boundary:
 *   - Physical Trails (`trailRenderer.ts`) show true N-body Velocity Verlet paths.
 *   - Orbit Guides here are explicitly rendered as precision observatory instrumentation
 *     (hairlines, ticks, barycenter reticles, equipotential saddles) — never faking
 *     elliptical orbits where the true multi-body motion is nonlinear.
 */

export interface CosmicTopologyRenderState {
  signature: CosmicSignatureId
  signatureConfig: SignatureConfig
  bodies: readonly CelestialBody[]
  gravityOptions: GravityOptions
  timeSec: number
  showTrails: boolean
  trailsAlpha: number
  dustAlpha: number
  reducedMotion: boolean
}

const TAU = Math.PI * 2
const GRAV_SCRATCH: Vec2 = { x: 0, y: 0 }

/**
 * Main entry called inside UniverseRenderer right before physical trails & celestial bodies.
 */
export function renderCosmicTopologyAndOrbits(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  state: CosmicTopologyRenderState,
): void {
  const { bodies, signature, dustAlpha, trailsAlpha, showTrails, timeSec, reducedMotion } = state
  if (bodies.length === 0) return

  const flowTime = reducedMotion ? 0 : timeSec

  // 1. Macro Galactic Dust Bands (Signature-specific spatial depth beneath orbits)
  if (dustAlpha > 0.01) {
    renderSignatureDustBands(ctx, camera, signature, bodies, flowTime, dustAlpha)
  }

  // 2. Three-Layer Orbit Architecture (Layer A Primary Guides + Layer B Secondary Guides + Layer C Streamlines)
  if (showTrails && trailsAlpha > 0.01) {
    ctx.save()
    ctx.globalAlpha = Math.max(0, Math.min(1, trailsAlpha))

    renderPrimaryAndSecondaryOrbitGuides(ctx, camera, signature, bodies, flowTime)
    renderGravityParticleStreamlines(
      ctx,
      camera,
      signature,
      bodies,
      state.gravityOptions,
      flowTime,
      trailsAlpha,
    )

    ctx.restore()
  }
}

// ============================================================================
// PART 3 · SIGNATURE-SPECIFIC MACRO GALACTIC DUST BANDS
// ============================================================================

function renderSignatureDustBands(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  signature: CosmicSignatureId,
  bodies: readonly CelestialBody[],
  timeSec: number,
  alphaScale: number,
): void {
  const zoom = camera.state.zoom
  const ranked = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)
  const p0 = ranked[0]!
  const p1 = ranked[1] ?? p0
  const p2 = ranked[2] ?? p1

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, alphaScale))
  ctx.globalCompositeOperation = 'screen'

  if (signature === 'SPIRAL_FIELD') {
    // Large-scale 2+2 sweeping logarithmic galactic dust arms spanning 110 -> 740 world units
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const rot = timeSec * 0.018
    for (let arm = 0; arm < 4; arm++) {
      const isPrimaryArm = arm < 2
      const baseAng = rot + arm * (Math.PI * 0.5) + (isPrimaryArm ? 0 : 0.34)
      const steps = isPrimaryArm ? 26 : 16
      const color = isPrimaryArm ? p0.visual.midColor : p1.visual.midColor

      for (let k = 1; k <= steps; k++) {
        const frac = k / steps
        const rWorld = 72 + Math.pow(frac, 1.18) * (isPrimaryArm ? 640 : 490)
        const ang = baseAng + frac * 3.15
        const sx = c.x + Math.cos(ang) * rWorld * zoom
        const sy = c.y + Math.sin(ang) * rWorld * zoom
        const puffR = (34 + frac * 76) * zoom
        const puffA =
          (isPrimaryArm ? 0.048 : 0.024) *
          Math.sin(frac * Math.PI) *
          (0.8 + 0.2 * Math.sin(k * 1.3 + timeSec * 0.15))
        if (puffA < 0.004 || puffR < 6) continue

        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, puffR)
        g.addColorStop(0, hexToRgba(color, puffA))
        g.addColorStop(0.5, hexToRgba(color, puffA * 0.35))
        g.addColorStop(1, 'rgba(0,0,0,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(sx, sy, puffR, 0, TAU)
        ctx.fill()
      }
    }
  } else if (signature === 'DOUBLE_GRAVITY') {
    // Twin local dust basins + continuous curved tidal bridge across the shared barycenter
    const s0 = camera.worldToScreen(p0.position.x, p0.position.y)
    const s1 = camera.worldToScreen(p1.position.x, p1.position.y)
    const dx = s1.x - s0.x
    const dy = s1.y - s0.y
    const dist = Math.hypot(dx, dy)
    const nx = dist > 1 ? -dy / dist : 0
    const ny = dist > 1 ? dx / dist : 1

    for (let k = 0; k <= 12; k++) {
      const t = k / 12
      const curveOff = Math.sin(t * Math.PI * 2 + timeSec * 0.12) * Math.min(34, dist * 0.14)
      const bx = s0.x + dx * t + nx * curveOff
      const by = s0.y + dy * t + ny * curveOff
      const pr = (48 + Math.sin(t * Math.PI) * 32) * zoom
      const col = t < 0.5 ? p0.visual.midColor : p1.visual.midColor
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, pr)
      g.addColorStop(0, hexToRgba(col, 0.045))
      g.addColorStop(0.55, hexToRgba(col, 0.016))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(bx, by, pr, 0, TAU)
      ctx.fill()
    }
  } else if (signature === 'DEEP_WELL') {
    // Dense inner accretion veil concentrating steeply toward the deep potential well
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const outerR = 320 * zoom
    const g = ctx.createRadialGradient(c.x, c.y, p0.radius * zoom * 0.9, c.x, c.y, outerR)
    g.addColorStop(0, hexToRgba(p0.visual.coreColor, 0.12))
    g.addColorStop(0.28, hexToRgba(p0.visual.midColor, 0.065))
    g.addColorStop(0.62, hexToRgba(p0.visual.rimColor, 0.025))
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(c.x, c.y, outerR, 0, TAU)
    ctx.fill()
  } else if (signature === 'OFF_AXIS') {
    // High-density dust plume concentrated around the displaced focal cluster sweeping outward
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const fanDirX = Math.cos(-0.28)
    const fanDirY = Math.sin(-0.28)
    for (let k = 0; k < 10; k++) {
      const frac = k / 9
      const sx = c.x + fanDirX * frac * 390 * zoom
      const sy = c.y + fanDirY * frac * 390 * zoom
      const pr = (74 + frac * 90) * zoom
      const a = 0.052 * Math.pow(1 - frac * 0.72, 1.5)
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, pr)
      g.addColorStop(0, hexToRgba(p0.visual.midColor, a))
      g.addColorStop(0.55, hexToRgba(p0.visual.rimColor, a * 0.35))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(sx, sy, pr, 0, TAU)
      ctx.fill()
    }
  } else if (signature === 'MANY_BODY_THEORY' || signature === 'CHAOTIC_ATTRACTOR') {
    // 3 distinct regional dust pockets around the 3 interacting gravitational hubs
    const hubs = [p0, p1, p2]
    for (let h = 0; h < hubs.length; h++) {
      const hub = hubs[h]!
      const s = camera.worldToScreen(hub.position.x, hub.position.y)
      const pr = (130 + hub.mass * 0.35) * zoom
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, pr)
      g.addColorStop(0, hexToRgba(hub.visual.midColor, 0.055))
      g.addColorStop(0.52, hexToRgba(hub.visual.rimColor, 0.018))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(s.x, s.y, pr, 0, TAU)
      ctx.fill()
    }
  } else if (signature === 'ONE_TRUE_CENTER') {
    // Concentric radial dust depth decaying smoothly from sovereign core outward
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const rOuter = 440 * zoom
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, rOuter)
    g.addColorStop(0, hexToRgba(p0.visual.coreColor, 0.075))
    g.addColorStop(0.38, hexToRgba(p0.visual.midColor, 0.032))
    g.addColorStop(0.74, hexToRgba(p0.visual.rimColor, 0.01))
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(c.x, c.y, rOuter, 0, TAU)
    ctx.fill()
  }
  // DEEP_DRIFT intentionally omits dense dust clouds to preserve vast sparse negative space

  ctx.restore()
}

// ============================================================================
// LAYER A (PRIMARY ORBITS) & LAYER B (SECONDARY ORBITS) — ORBIT GUIDES
// ============================================================================

function renderPrimaryAndSecondaryOrbitGuides(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  signature: CosmicSignatureId,
  bodies: readonly CelestialBody[],
  timeSec: number,
): void {
  const ranked = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)
  const p0 = ranked[0]!
  const p1 = ranked[1] ?? p0
  const p2 = ranked[2] ?? p1
  const zoom = camera.state.zoom

  ctx.save()

  if (signature === 'ONE_TRUE_CENTER') {
    // CENTRALITY / CONCENTRATION / CONCENTRIC ORBITS
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const sats = ranked.slice(1)

    // Layer A: Concentric tiered orbital shells scaled to actual satellite radial distances
    // Density & brightness decay gracefully from center outward
    for (let i = 0; i < sats.length; i++) {
      const sat = sats[i]!
      const distWorld = Math.hypot(sat.position.x - p0.position.x, sat.position.y - p0.position.y)
      const r = distWorld * zoom
      if (r < 24) continue
      const isInnerTier = i < 2
      const frac = i / Math.max(1, sats.length - 1)
      const alpha = (isInnerTier ? 0.24 : 0.14) * (1 - frac * 0.42)

      ctx.beginPath()
      ctx.arc(c.x, c.y, r, 0, TAU)
      if (!isInnerTier) ctx.setLineDash([4, 8])
      else ctx.setLineDash([])
      ctx.strokeStyle = hexToRgba(isInnerTier ? p0.visual.coreColor : sat.visual.trailColor, alpha)
      ctx.lineWidth = isInnerTier ? 0.95 : 0.65
      ctx.stroke()
    }
    ctx.setLineDash([])

    // Subtle observatory radial azimuth ticks on primary shell (breaks "school solar system" look)
    const innerR =
      sats.length > 0
        ? Math.hypot(sats[0]!.position.x - p0.position.x, sats[0]!.position.y - p0.position.y) * zoom
        : 130 * zoom
    const outerR =
      sats.length > 0
        ? Math.hypot(
            sats[sats.length - 1]!.position.x - p0.position.x,
            sats[sats.length - 1]!.position.y - p0.position.y,
          ) * zoom
        : 380 * zoom

    ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.12)
    ctx.lineWidth = 0.65
    ctx.beginPath()
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8 + timeSec * 0.008
      const r0 = Math.max(p0.radius * zoom * 1.9, innerR * 0.72)
      const r1 = outerR * 1.06
      ctx.moveTo(c.x + Math.cos(a) * r0, c.y + Math.sin(a) * r0)
      ctx.lineTo(c.x + Math.cos(a) * (r0 + 10), c.y + Math.sin(a) * (r0 + 10))
      ctx.moveTo(c.x + Math.cos(a) * (r1 - 8), c.y + Math.sin(a) * (r1 - 8))
      ctx.lineTo(c.x + Math.cos(a) * r1, c.y + Math.sin(a) * r1)
    }
    ctx.stroke()
  } else if (signature === 'DOUBLE_GRAVITY') {
    // BINARY SYSTEM / SHARED BARYCENTER / DUAL ORBIT
    const mSum = p0.mass + p1.mass
    const baryWorldX = (p0.position.x * p0.mass + p1.position.x * p1.mass) / mSum
    const baryWorldY = (p0.position.y * p0.mass + p1.position.y * p1.mass) / mSum
    const bary = camera.worldToScreen(baryWorldX, baryWorldY)
    const s0 = camera.worldToScreen(p0.position.x, p0.position.y)
    const s1 = camera.worldToScreen(p1.position.x, p1.position.y)

    const r0 = Math.hypot(s0.x - bary.x, s0.y - bary.y)
    const r1 = Math.hypot(s1.x - bary.x, s1.y - bary.y)
    const axisAng = Math.atan2(s1.y - s0.y, s1.x - s0.x)
    const sep = Math.hypot(s1.x - s0.x, s1.y - s0.y)

    // Layer A: Asymmetric twin primary orbits around exact shared barycenter
    ctx.beginPath()
    ctx.arc(bary.x, bary.y, r0, 0, TAU)
    ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.28)
    ctx.lineWidth = 1.0
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(bary.x, bary.y, r1, 0, TAU)
    ctx.strokeStyle = hexToRgba(p1.visual.coreColor, 0.26)
    ctx.lineWidth = 0.95
    ctx.stroke()

    // Layer A: Roche figure-8 / hourglass gravitational saddle contour linking the twin stars
    if (sep > 36) {
      ctx.save()
      ctx.translate((s0.x + s1.x) * 0.5, (s0.y + s1.y) * 0.5)
      ctx.rotate(axisAng)
      const a = sep * 0.72
      ctx.beginPath()
      const samples = 96
      for (let i = 0; i <= samples; i++) {
        const th = (i * TAU) / samples
        const cosT = Math.cos(th)
        const sinT = Math.sin(th)
        // Smooth Cassini-oval inspired binary Roche boundary
        const pinch = 0.58 + 0.42 * cosT * cosT
        const rx = cosT * a * 1.18
        const ry = sinT * a * 0.72 * pinch
        if (i === 0) ctx.moveTo(rx, ry)
        else ctx.lineTo(rx, ry)
      }
      ctx.closePath()
      ctx.setLineDash([5, 7])
      ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.18)
      ctx.lineWidth = 0.85
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }

    // Explicit Shared Barycenter vernier crosshair + subtle binary tie axis
    ctx.beginPath()
    ctx.setLineDash([2, 6])
    ctx.moveTo(s0.x, s0.y)
    ctx.lineTo(s1.x, s1.y)
    ctx.strokeStyle = 'rgba(232, 214, 186, 0.16)'
    ctx.lineWidth = 0.75
    ctx.stroke()
    ctx.setLineDash([])

    ctx.strokeStyle = 'rgba(244, 224, 190, 0.48)'
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.moveTo(bary.x - 7, bary.y)
    ctx.lineTo(bary.x + 7, bary.y)
    ctx.moveTo(bary.x, bary.y - 7)
    ctx.lineTo(bary.x, bary.y + 7)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(bary.x, bary.y, 4.5, 0, TAU)
    ctx.strokeStyle = 'rgba(244, 224, 190, 0.34)'
    ctx.stroke()

    // Layer B: Wide circumbinary outer envelopes for outer companions
    for (let i = 2; i < ranked.length; i++) {
      const sat = ranked[i]!
      const dr = Math.hypot(sat.position.x - baryWorldX, sat.position.y - baryWorldY) * zoom
      if (dr < sep * 0.72) continue
      ctx.beginPath()
      ctx.ellipse(bary.x, bary.y, dr * 1.06, dr * 0.92, axisAng, 0, TAU)
      ctx.setLineDash([3, 9])
      ctx.strokeStyle = hexToRgba(sat.visual.trailColor, 0.11)
      ctx.lineWidth = 0.6
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'MANY_BODY_THEORY') {
    // MULTI-CENTER / N-BODY / ORBITAL NETWORK
    // 3 regional primary hubs with their own local sub-orbits + curved inter-hub network ties
    const hubs = ranked.slice(0, 3)
    const companions = ranked.slice(3)

    // Layer A: Curved gravitational network chords linking the 3 hubs (never straight rigid lines)
    for (let i = 0; i < hubs.length; i++) {
      const a = hubs[i]!
      const b = hubs[(i + 1) % hubs.length]!
      const sa = camera.worldToScreen(a.position.x, a.position.y)
      const sb = camera.worldToScreen(b.position.x, b.position.y)
      const mx = (sa.x + sb.x) * 0.5
      const my = (sa.y + sb.y) * 0.5
      const dx = sb.x - sa.x
      const dy = sb.y - sa.y
      const bend = 0.18
      const cx = mx - dy * bend
      const cy = my + dx * bend

      ctx.beginPath()
      ctx.moveTo(sa.x, sa.y)
      ctx.quadraticCurveTo(cx, cy, sb.x, sb.y)
      ctx.setLineDash([4, 7])
      ctx.strokeStyle = hexToRgba(a.visual.coreColor, 0.17)
      ctx.lineWidth = 0.8
      ctx.stroke()
    }
    ctx.setLineDash([])

    // Layer B: Distinct local cluster orbital enclosures around each of the 3 hubs
    for (let h = 0; h < hubs.length; h++) {
      const hub = hubs[h]!
      const sh = camera.worldToScreen(hub.position.x, hub.position.y)

      // Find nearest companion belonging to this local cluster
      let localR = 76 * zoom
      let minDist = Infinity
      for (const comp of companions) {
        const d = Math.hypot(comp.position.x - hub.position.x, comp.position.y - hub.position.y)
        if (d < minDist) {
          minDist = d
          localR = d * zoom
        }
      }
      localR = Math.max(hub.radius * zoom * 2.2, Math.min(135 * zoom, localR))

      ctx.beginPath()
      ctx.arc(sh.x, sh.y, localR, 0, TAU)
      ctx.strokeStyle = hexToRgba(hub.visual.coreColor, 0.24)
      ctx.lineWidth = 0.9
      ctx.stroke()

      // Outer secondary regional influence shell
      ctx.beginPath()
      ctx.setLineDash([2, 6])
      ctx.arc(sh.x, sh.y, localR * 1.38, 0, TAU)
      ctx.strokeStyle = hexToRgba(hub.visual.midColor, 0.12)
      ctx.lineWidth = 0.65
      ctx.stroke()
      ctx.setLineDash([])
    }
  } else if (signature === 'DEEP_WELL') {
    // GRAVITATIONAL WELL / LENSING / CURVED SPACE
    // Logarithmically compressed gravitational potential contours + warped geodesic arcs
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const baseR = Math.max(24, p0.radius * zoom * 1.65)

    // Layer A: Steep logarithmic spacetime potential well contours (tighter spacing near core!)
    const contourFactors = [1.22, 1.54, 1.98, 2.58, 3.42, 4.55]
    for (let i = 0; i < contourFactors.length; i++) {
      const rad = baseR * contourFactors[i]!
      const intensity = Math.pow(1 - i / contourFactors.length, 1.25)
      ctx.beginPath()
      // Subtle gravitational quadrupole distortion (not plain circles!)
      const segs = 72
      for (let k = 0; k <= segs; k++) {
        const a = (k * TAU) / segs
        const warp = 1 + 0.045 * Math.cos(a * 2 - timeSec * 0.08 + i * 0.5)
        const px = c.x + Math.cos(a) * rad * warp
        const py = c.y + Math.sin(a) * rad * warp
        if (k === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      if (i >= 3) ctx.setLineDash([4, 6])
      else ctx.setLineDash([])
      ctx.strokeStyle = hexToRgba(
        i < 2 ? p0.visual.coreColor : p0.visual.midColor,
        0.09 + intensity * 0.24,
      )
      ctx.lineWidth = i < 2 ? 1.05 : 0.72
      ctx.stroke()
    }
    ctx.setLineDash([])

    // Layer B: Curved hyperbolic grazing geodesic arcs bending sharply around the potential well
    for (let gIdx = 0; gIdx < 4; gIdx++) {
      const rot = gIdx * (Math.PI * 0.5) + 0.42 + timeSec * 0.015
      const impact = baseR * (1.85 + (gIdx % 2) * 0.62)
      ctx.save()
      ctx.translate(c.x, c.y)
      ctx.rotate(rot)
      ctx.beginPath()
      for (let s = -20; s <= 20; s++) {
        const u = s / 20
        const gx = u * baseR * 4.8
        // Gravitational deflection bends passing ray inward toward the well
        const deflect = (impact * 0.52) / (1 + u * u * 3.6)
        const gy = impact - deflect
        if (s === -20) ctx.moveTo(gx, gy)
        else ctx.lineTo(gx, gy)
      }
      ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.14)
      ctx.lineWidth = 0.72
      ctx.stroke()
      ctx.restore()
    }
  } else if (signature === 'OFF_AXIS') {
    // ASYMMETRY / ECCENTRIC ORBITS / DISPLACED CENTER
    // Shared displaced focus on primary anchor with nested high-eccentricity ellipses fanning outward
    const focus = camera.worldToScreen(p0.position.x, p0.position.y)
    // Determine dominant fan axis from primary toward center of remaining satellites
    let avgX = 0
    let avgY = 0
    const sats = ranked.slice(1)
    for (const s of sats) {
      avgX += s.position.x - p0.position.x
      avgY += s.position.y - p0.position.y
    }
    const fanAxis = Math.atan2(avgY, avgX)

    // Displaced focal meridian axis extending across the asymmetric negative space
    ctx.save()
    ctx.translate(focus.x, focus.y)
    ctx.rotate(fanAxis)
    ctx.beginPath()
    ctx.setLineDash([3, 9])
    ctx.moveTo(-140 * zoom, 0)
    ctx.lineTo(580 * zoom, 0)
    ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.16)
    ctx.lineWidth = 0.75
    ctx.stroke()
    ctx.setLineDash([])

    // Layer A & B: Keplerian confocal eccentric ellipses (primary sits at one focus, NOT center!)
    const eccConfigs = [
      { a: 175, e: 0.46, alpha: 0.24, w: 0.95 },
      { a: 265, e: 0.56, alpha: 0.18, w: 0.82 },
      { a: 360, e: 0.63, alpha: 0.14, w: 0.70 },
      { a: 455, e: 0.68, alpha: 0.10, w: 0.60 },
    ]
    for (let i = 0; i < eccConfigs.length; i++) {
      const ec = eccConfigs[i]!
      const a = ec.a * zoom
      const cOff = a * ec.e
      const b = a * Math.sqrt(1 - ec.e * ec.e)
      const tilt = (i - 1.5) * 0.08
      ctx.save()
      ctx.rotate(tilt)
      ctx.beginPath()
      if (i >= 2) ctx.setLineDash([5, 8])
      ctx.ellipse(cOff, 0, a, b, 0, 0, TAU)
      ctx.strokeStyle = hexToRgba(i < 2 ? p0.visual.coreColor : p1.visual.trailColor, ec.alpha)
      ctx.lineWidth = ec.w
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
    }
    ctx.restore()
  } else if (signature === 'SPIRAL_FIELD') {
    // SPIRAL ARMS / GALACTIC STRUCTURE / DUST STREAMS
    // Large-scale 2 primary + 2 secondary logarithmic spiral guides sweeping wide across the cosmos
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const baseRot = timeSec * 0.018

    for (let arm = 0; arm < 4; arm++) {
      const isPrimaryArm = arm < 2
      const armOffset = baseRot + arm * (Math.PI * 0.5) + (isPrimaryArm ? 0 : 0.34)
      const maxWorldR = isPrimaryArm ? 680 : 510
      const segs = 64

      ctx.beginPath()
      for (let k = 0; k <= segs; k++) {
        const frac = k / segs
        const r = (64 + Math.pow(frac, 1.15) * (maxWorldR - 64)) * zoom
        const ang = armOffset + frac * 3.25
        const sx = c.x + Math.cos(ang) * r
        const sy = c.y + Math.sin(ang) * r
        if (k === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      }
      if (!isPrimaryArm) ctx.setLineDash([4, 9])
      else ctx.setLineDash([])
      ctx.strokeStyle = hexToRgba(
        isPrimaryArm ? p0.visual.coreColor : p1.visual.trailColor,
        isPrimaryArm ? 0.22 : 0.11,
      )
      ctx.lineWidth = isPrimaryArm ? 1.0 : 0.65
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'DEEP_DRIFT') {
    // DEEP SPACE / OPEN TRAJECTORIES / SPARSE DISTRIBUTION
    // Strictly NO closed circular orbits — quiet open tangential horizon arcs & sparse drift vectors
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!
      const s = camera.worldToScreen(b.position.x, b.position.y)
      const spd = Math.hypot(b.velocity.x, b.velocity.y)
      if (spd < 1) continue
      const ux = b.velocity.x / spd
      const uy = b.velocity.y / spd
      const nx = -uy
      const ny = ux
      const ahead = (210 + (i % 3) * 68) * zoom
      const behind = (175 + (i % 2) * 58) * zoom
      const curveSign = i % 2 === 0 ? 1 : -1
      const bow = (18 + (i % 3) * 10) * zoom * curveSign

      // Faint open forward/backward drift arc (open-ended, gently bowed, zero loops)
      const startX = s.x - ux * behind + nx * bow * 0.6
      const startY = s.y - uy * behind + ny * bow * 0.6
      const endX = s.x + ux * ahead + nx * bow * 0.75
      const endY = s.y + uy * ahead + ny * bow * 0.75

      const grad = ctx.createLinearGradient(startX, startY, endX, endY)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.42, hexToRgba(b.visual.trailColor, 0.24))
      grad.addColorStop(0.58, hexToRgba(b.visual.coreColor, 0.22))
      grad.addColorStop(1, 'rgba(0,0,0,0)')

      ctx.beginPath()
      ctx.setLineDash([5, 11])
      ctx.moveTo(startX, startY)
      ctx.quadraticCurveTo(s.x - nx * bow * 0.25, s.y - ny * bow * 0.25, endX, endY)
      ctx.strokeStyle = grad
      ctx.lineWidth = 0.85
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'CHAOTIC_ATTRACTOR') {
    // GRAVITATIONAL PERTURBATION / COMPLEX TRAJECTORIES / NONLINEAR SYSTEM
    // 3 interacting stratified attractor hubs with nonlinear saddle corridors & phase perturbation loops
    const hubs = [p0, p1, p2]
    const hubScreens = hubs.map((h) => camera.worldToScreen(h.position.x, h.position.y))

    // Layer A: Curved figure-S nonlinear phase corridors weaving between the 3 stratified hubs
    for (let i = 0; i < 3; i++) {
      const a = hubScreens[i]!
      const b = hubScreens[(i + 1) % 3]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const c1x = a.x + dx * 0.32 - dy * 0.28
      const c1y = a.y + dy * 0.32 + dx * 0.28
      const c2x = a.x + dx * 0.68 + dy * 0.26
      const c2y = a.y + dy * 0.68 - dx * 0.26

      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y)
      ctx.strokeStyle = hexToRgba(hubs[i]!.visual.coreColor, 0.26)
      ctx.lineWidth = 0.95
      ctx.stroke()

      // Secondary counter-phase perturbation curve
      ctx.beginPath()
      ctx.setLineDash([3, 7])
      ctx.moveTo(a.x, a.y)
      ctx.bezierCurveTo(
        a.x + dx * 0.35 + dy * 0.22,
        a.y + dy * 0.35 - dx * 0.22,
        a.x + dx * 0.65 - dy * 0.24,
        a.y + dy * 0.65 + dx * 0.24,
        b.x,
        b.y,
      )
      ctx.strokeStyle = hexToRgba(hubs[(i + 1) % 3]!.visual.trailColor, 0.16)
      ctx.lineWidth = 0.72
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Layer B: Local perturbed attractor shells around each hub
    for (let i = 0; i < hubs.length; i++) {
      const h = hubs[i]!
      const sh = hubScreens[i]!
      const r = (52 + h.mass * 0.26) * zoom
      ctx.beginPath()
      const segs = 48
      for (let k = 0; k <= segs; k++) {
        const a = (k * TAU) / segs
        const wobble = 1 + 0.08 * Math.sin(a * 3 + timeSec * 0.16 + i * 1.4)
        const px = sh.x + Math.cos(a) * r * wobble
        const py = sh.y + Math.sin(a) * r * wobble
        if (k === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
      ctx.strokeStyle = hexToRgba(h.visual.coreColor, 0.17)
      ctx.lineWidth = 0.72
      ctx.stroke()
    }
  }

  ctx.restore()
}

// ============================================================================
// LAYER C · GRAVITY-DRIVEN CURVED PARTICLE STREAMLINES (RK2 FIELD INTEGRATION)
// ============================================================================

function renderGravityParticleStreamlines(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  signature: CosmicSignatureId,
  bodies: readonly CelestialBody[],
  gravityOptions: GravityOptions,
  timeSec: number,
  alphaScale: number,
): void {
  const { width } = camera.getViewport()
  const isCompact = width < 720
  const ranked = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)
  const p0 = ranked[0]!
  const p1 = ranked[1] ?? p0
  const p2 = ranked[2] ?? p1

  // Build signature-specific world-space seed points for curved gravity streamlines
  const seeds: { x: number; y: number; color: string; tangentMix: number; steps: number }[] = []

  if (signature === 'ONE_TRUE_CENTER') {
    const count = isCompact ? 8 : 12
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count + 0.25
      const r = 340 + (i % 2) * 85
      seeds.push({
        x: p0.position.x + Math.cos(a) * r,
        y: p0.position.y + Math.sin(a) * r,
        color: p0.visual.trailColor,
        tangentMix: 0.34,
        steps: 26,
      })
    }
  } else if (signature === 'DOUBLE_GRAVITY') {
    // Seed streamlines around & between the twin primaries so curved S-bridge streams emerge
    const mx = (p0.position.x + p1.position.x) * 0.5
    const my = (p0.position.y + p1.position.y) * 0.5
    const axis = Math.atan2(p1.position.y - p0.position.y, p1.position.x - p0.position.x)
    const count = isCompact ? 8 : 12
    for (let i = 0; i < count; i++) {
      const a = axis + (i * TAU) / count
      const r = 165 + (i % 3) * 65
      seeds.push({
        x: mx + Math.cos(a) * r,
        y: my + Math.sin(a) * r,
        color: i % 2 === 0 ? p0.visual.trailColor : p1.visual.trailColor,
        tangentMix: 0.62,
        steps: 28,
      })
    }
  } else if (signature === 'MANY_BODY_THEORY') {
    const hubs = [p0, p1, p2]
    const perHub = isCompact ? 3 : 4
    for (let h = 0; h < hubs.length; h++) {
      const hub = hubs[h]!
      for (let k = 0; k < perHub; k++) {
        const a = (k * TAU) / perHub + h * 0.7
        const r = 115 + (k % 2) * 45
        seeds.push({
          x: hub.position.x + Math.cos(a) * r,
          y: hub.position.y + Math.sin(a) * r,
          color: hub.visual.trailColor,
          tangentMix: 0.58,
          steps: 24,
        })
      }
    }
  } else if (signature === 'DEEP_WELL') {
    const count = isCompact ? 10 : 14
    for (let i = 0; i < count; i++) {
      const a = (i * TAU) / count
      const r = 240 + (i % 2) * 75
      seeds.push({
        x: p0.position.x + Math.cos(a) * r,
        y: p0.position.y + Math.sin(a) * r,
        color: p0.visual.coreColor,
        tangentMix: 0.44,
        steps: 28,
      })
    }
  } else if (signature === 'OFF_AXIS') {
    const count = isCompact ? 8 : 12
    for (let i = 0; i < count; i++) {
      const a = -0.3 + ((i - count * 0.5) / count) * 2.2
      const r = 220 + (i % 3) * 95
      seeds.push({
        x: p0.position.x + Math.cos(a) * r,
        y: p0.position.y + Math.sin(a) * r,
        color: i % 3 === 0 ? p1.visual.trailColor : p0.visual.trailColor,
        tangentMix: 0.52,
        steps: 28,
      })
    }
  } else if (signature === 'SPIRAL_FIELD') {
    const count = isCompact ? 10 : 16
    for (let i = 0; i < count; i++) {
      const arm = i % 2
      const frac = Math.floor(i / 2) / Math.max(1, count / 2)
      const r = 135 + frac * 420
      const a = timeSec * 0.018 + arm * Math.PI + frac * 2.85 + 0.15
      seeds.push({
        x: p0.position.x + Math.cos(a) * r,
        y: p0.position.y + Math.sin(a) * r,
        color: arm === 0 ? p0.visual.coreColor : p1.visual.trailColor,
        tangentMix: 0.82,
        steps: 26,
      })
    }
  } else if (signature === 'DEEP_DRIFT') {
    // Ultra-sparse, whisper-quiet long drift streamlines
    const count = isCompact ? 4 : 6
    for (let i = 0; i < count; i++) {
      const b = bodies[i % bodies.length]!
      seeds.push({
        x: b.position.x + 65,
        y: b.position.y - 45,
        color: b.visual.trailColor,
        tangentMix: 0.72,
        steps: 18,
      })
    }
  } else {
    // CHAOTIC_ATTRACTOR: multi-center curved streamlines seeded between the 3 stratified hubs
    const count = isCompact ? 9 : 14
    for (let i = 0; i < count; i++) {
      const hub = [p0, p1, p2][i % 3]!
      const a = (i * 2.39996) % TAU
      const r = 125 + (i % 3) * 58
      seeds.push({
        x: hub.position.x + Math.cos(a) * r,
        y: hub.position.y + Math.sin(a) * r,
        color: hub.visual.trailColor,
        tangentMix: i % 2 === 0 ? 0.64 : -0.58,
        steps: 28,
      })
    }
  }

  const baseAlpha =
    (signature === 'DEEP_DRIFT' ? 0.09 : signature === 'SPIRAL_FIELD' ? 0.18 : 0.15) * alphaScale
  const stepLen = signature === 'DEEP_DRIFT' ? 22 : 16

  ctx.save()
  ctx.lineCap = 'round'

  for (let sIdx = 0; sIdx < seeds.length; sIdx++) {
    const seed = seeds[sIdx]!
    let wx = seed.x
    let wy = seed.y
    const ptsX: number[] = []
    const ptsY: number[] = []

    for (let k = 0; k < seed.steps; k++) {
      const sp = camera.worldToScreen(wx, wy)
      ptsX.push(sp.x)
      ptsY.push(sp.y)

      // RK2 integration along blended radial-gravitational + tangential orbital flow
      sampleFieldAcceleration(wx, wy, bodies, gravityOptions, GRAV_SCRATCH)
      const mag1 = Math.hypot(GRAV_SCRATCH.x, GRAV_SCRATCH.y)
      if (mag1 < 1e-4) break
      const gx1 = GRAV_SCRATCH.x / mag1
      const gy1 = GRAV_SCRATCH.y / mag1
      const tx1 = -gy1 * seed.tangentMix
      const ty1 = gx1 * seed.tangentMix
      let dx1 = gx1 * (1 - Math.abs(seed.tangentMix) * 0.55) + tx1
      let dy1 = gy1 * (1 - Math.abs(seed.tangentMix) * 0.55) + ty1
      const n1 = Math.hypot(dx1, dy1) || 1
      dx1 /= n1
      dy1 /= n1

      const midX = wx + dx1 * stepLen * 0.5
      const midY = wy + dy1 * stepLen * 0.5
      sampleFieldAcceleration(midX, midY, bodies, gravityOptions, GRAV_SCRATCH)
      const mag2 = Math.hypot(GRAV_SCRATCH.x, GRAV_SCRATCH.y)
      if (mag2 < 1e-4) break
      const gx2 = GRAV_SCRATCH.x / mag2
      const gy2 = GRAV_SCRATCH.y / mag2
      const tx2 = -gy2 * seed.tangentMix
      const ty2 = gx2 * seed.tangentMix
      let dx2 = gx2 * (1 - Math.abs(seed.tangentMix) * 0.55) + tx2
      let dy2 = gy2 * (1 - Math.abs(seed.tangentMix) * 0.55) + ty2
      const n2 = Math.hypot(dx2, dy2) || 1
      dx2 /= n2
      dy2 /= n2

      wx += dx2 * stepLen
      wy += dy2 * stepLen

      // Stop cleanly before piercing any body core
      let tooClose = false
      for (let bIdx = 0; bIdx < bodies.length; bIdx++) {
        const b = bodies[bIdx]!
        if (Math.hypot(wx - b.position.x, wy - b.position.y) < b.radius * 1.95) {
          tooClose = true
          break
        }
      }
      if (tooClose) break
    }

    if (ptsX.length < 4) continue

    // Draw smooth curved streamline with graceful distance alpha fade at both ends
    const x0 = ptsX[0]!
    const y0 = ptsY[0]!
    const xEnd = ptsX[ptsX.length - 1]!
    const yEnd = ptsY[ptsY.length - 1]!
    const grad = ctx.createLinearGradient(x0, y0, xEnd, yEnd)
    grad.addColorStop(0, hexToRgba(seed.color, baseAlpha * 0.15))
    grad.addColorStop(0.35, hexToRgba(seed.color, baseAlpha * 0.95))
    grad.addColorStop(0.72, hexToRgba(seed.color, baseAlpha * 1.15))
    grad.addColorStop(1, hexToRgba(seed.color, baseAlpha * 0.12))

    ctx.beginPath()
    ctx.moveTo(x0, y0)
    for (let k = 1; k < ptsX.length - 1; k++) {
      const mx = (ptsX[k]! + ptsX[k + 1]!) * 0.5
      const my = (ptsY[k]! + ptsY[k + 1]!) * 0.5
      ctx.quadraticCurveTo(ptsX[k]!, ptsY[k]!, mx, my)
    }
    ctx.lineTo(xEnd, yEnd)
    ctx.strokeStyle = grad
    ctx.lineWidth = 0.75
    ctx.stroke()

    // Slow directional luminous particle pulses gliding smoothly along the gravity streamline
    for (let m = 0; m < 2; m++) {
      const pulseT = ((timeSec * 0.085 + sIdx * 0.173 + m * 0.5) % 1) * (ptsX.length - 2)
      const pIdx = Math.floor(pulseT)
      const frac = pulseT - pIdx
      const px = ptsX[pIdx]! + (ptsX[pIdx + 1]! - ptsX[pIdx]!) * frac
      const py = ptsY[pIdx]! + (ptsY[pIdx + 1]! - ptsY[pIdx]!) * frac
      const env = Math.sin((pulseT / (ptsX.length - 1)) * Math.PI)
      if (env > 0.05) {
        ctx.fillStyle = hexToRgba(seed.color, baseAlpha * 1.2 * env)
        ctx.beginPath()
        ctx.arc(px, py, 2.4, 0, TAU)
        ctx.fill()
        ctx.fillStyle = hexToRgba(seed.color, baseAlpha * 3.2 * env)
        ctx.beginPath()
        ctx.arc(px, py, 1.1, 0, TAU)
        ctx.fill()
      }
    }
  }

  ctx.restore()
}
