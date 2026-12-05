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
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const outerR = 145 * zoom
    const g = ctx.createRadialGradient(c.x, c.y, p0.radius * zoom * 0.9, c.x, c.y, outerR)
    g.addColorStop(0, hexToRgba(p0.visual.coreColor, 0.065))
    g.addColorStop(0.55, hexToRgba(p0.visual.midColor, 0.022))
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(c.x, c.y, outerR, 0, TAU)
    ctx.fill()
  } else if (signature === 'OFF_AXIS') {
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const pr = 150 * zoom
    const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, pr)
    g.addColorStop(0, hexToRgba(p0.visual.midColor, 0.045))
    g.addColorStop(0.55, hexToRgba(p0.visual.rimColor, 0.014))
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(c.x, c.y, pr, 0, TAU)
    ctx.fill()
  } else if (signature === 'MANY_BODY_THEORY' || signature === 'CHAOTIC_ATTRACTOR') {
    const hubs = [p0, p1, p2]
    for (let h = 0; h < hubs.length; h++) {
      const hub = hubs[h]!
      const s = camera.worldToScreen(hub.position.x, hub.position.y)
      const pr = (85 + hub.mass * 0.2) * zoom
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, pr)
      g.addColorStop(0, hexToRgba(hub.visual.midColor, 0.036))
      g.addColorStop(0.55, hexToRgba(hub.visual.rimColor, 0.01))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(s.x, s.y, pr, 0, TAU)
      ctx.fill()
    }
  } else if (signature === 'ONE_TRUE_CENTER') {
    // Primary volumetric aura + subtle distinct local color halos around all 6 secondary/outer bodies
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i]!
      const c = camera.worldToScreen(b.position.x, b.position.y)
      const isMain = b.hierarchyRank === 0
      const rOuter = (isMain ? 168 : 64) * zoom
      const peakA = isMain ? 0.072 : 0.032
      const g = ctx.createRadialGradient(c.x, c.y, b.radius * zoom * 0.4, c.x, c.y, rOuter)
      g.addColorStop(0, hexToRgba(b.visual.coreColor, peakA))
      g.addColorStop(0.5, hexToRgba(b.visual.midColor, peakA * 0.38))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(c.x, c.y, rOuter, 0, TAU)
      ctx.fill()
    }
  }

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

    // Layer A: Ultra-faint short broken arc whispers (eliminates giant mechanical concentric circles)
    for (let i = 0; i < Math.min(3, sats.length); i++) {
      const sat = sats[i]!
      const distWorld = Math.hypot(sat.position.x - p0.position.x, sat.position.y - p0.position.y)
      const r = distWorld * zoom
      if (r < 32) continue
      const alpha = 0.065 * (1 - i * 0.25)
      const arcStart = sat.phase + timeSec * 0.012 * (i % 2 === 0 ? 1 : -1)

      ctx.beginPath()
      ctx.arc(c.x, c.y, r, arcStart, arcStart + Math.PI * 0.42)
      ctx.setLineDash([2, 8])
      ctx.strokeStyle = hexToRgba(sat.visual.trailColor, alpha)
      ctx.lineWidth = 0.52
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'DOUBLE_GRAVITY') {
    const mSum = p0.mass + p1.mass
    const baryWorldX = (p0.position.x * p0.mass + p1.position.x * p1.mass) / mSum
    const baryWorldY = (p0.position.y * p0.mass + p1.position.y * p1.mass) / mSum
    const bary = camera.worldToScreen(baryWorldX, baryWorldY)
    const s0 = camera.worldToScreen(p0.position.x, p0.position.y)
    const s1 = camera.worldToScreen(p1.position.x, p1.position.y)
    const r0 = Math.hypot(s0.x - bary.x, s0.y - bary.y)
    const r1 = Math.hypot(s1.x - bary.x, s1.y - bary.y)

    // Soft gossamer partial arcs around shared barycenter (no heavy full circles or crosshairs)
    ctx.setLineDash([2, 8])
    ctx.beginPath()
    ctx.arc(bary.x, bary.y, r0, p0.phase, p0.phase + Math.PI * 0.65)
    ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.09)
    ctx.lineWidth = 0.6
    ctx.stroke()

    ctx.beginPath()
    ctx.arc(bary.x, bary.y, r1, p1.phase + Math.PI, p1.phase + Math.PI * 1.65)
    ctx.strokeStyle = hexToRgba(p1.visual.coreColor, 0.08)
    ctx.lineWidth = 0.55
    ctx.stroke()

    const tieGrad = ctx.createLinearGradient(s0.x, s0.y, s1.x, s1.y)
    tieGrad.addColorStop(0, hexToRgba(p0.visual.coreColor, 0.02))
    tieGrad.addColorStop(0.5, 'rgba(232, 214, 224, 0.09)')
    tieGrad.addColorStop(1, hexToRgba(p1.visual.coreColor, 0.02))
    ctx.beginPath()
    ctx.moveTo(s0.x, s0.y)
    ctx.lineTo(s1.x, s1.y)
    ctx.strokeStyle = tieGrad
    ctx.lineWidth = 0.55
    ctx.stroke()
    ctx.setLineDash([])
  } else if (signature === 'MANY_BODY_THEORY') {
    const hubs = ranked.slice(0, 3)
    ctx.setLineDash([2, 8])
    for (let i = 0; i < hubs.length; i++) {
      const a = hubs[i]!
      const b = hubs[(i + 1) % hubs.length]!
      const sa = camera.worldToScreen(a.position.x, a.position.y)
      const sb = camera.worldToScreen(b.position.x, b.position.y)
      const mx = (sa.x + sb.x) * 0.5
      const my = (sa.y + sb.y) * 0.5
      const dx = sb.x - sa.x
      const dy = sb.y - sa.y
      const cx = mx - dy * 0.16
      const cy = my + dx * 0.16
      const grad = ctx.createLinearGradient(sa.x, sa.y, sb.x, sb.y)
      grad.addColorStop(0, hexToRgba(a.visual.coreColor, 0.01))
      grad.addColorStop(0.5, hexToRgba(a.visual.coreColor, 0.08))
      grad.addColorStop(1, hexToRgba(b.visual.coreColor, 0.01))
      ctx.beginPath()
      ctx.moveTo(sa.x, sa.y)
      ctx.quadraticCurveTo(cx, cy, sb.x, sb.y)
      ctx.strokeStyle = grad
      ctx.lineWidth = 0.55
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'DEEP_WELL') {
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const baseR = Math.max(24, p0.radius * zoom * 1.4)
    ctx.setLineDash([2, 8])
    for (let i = 0; i < 3; i++) {
      const rad = baseR * (1.28 + i * 0.42)
      const start = p0.phase + i * 1.8 + timeSec * 0.01
      ctx.beginPath()
      ctx.arc(c.x, c.y, rad, start, start + Math.PI * 0.55)
      ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.085 - i * 0.02)
      ctx.lineWidth = 0.55
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'OFF_AXIS') {
    const focus = camera.worldToScreen(p0.position.x, p0.position.y)
    ctx.setLineDash([2, 9])
    for (let i = 0; i < 2; i++) {
      const r = (145 + i * 95) * zoom
      const start = p0.phase + i * 2.1
      ctx.beginPath()
      ctx.arc(focus.x, focus.y, r, start, start + Math.PI * 0.45)
      ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.075 - i * 0.02)
      ctx.lineWidth = 0.52
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'SPIRAL_FIELD') {
    // Soft short local spiral wisps near core (eliminates giant 680px wire arcs cutting across screen)
    const c = camera.worldToScreen(p0.position.x, p0.position.y)
    const baseRot = timeSec * 0.014
    ctx.setLineDash([2, 8])
    for (let arm = 0; arm < 2; arm++) {
      const armOffset = baseRot + arm * Math.PI
      const segs = 28
      ctx.beginPath()
      for (let k = 0; k <= segs; k++) {
        const frac = k / segs
        const r = (56 + frac * 175) * zoom
        const ang = armOffset + frac * 1.65
        const sx = c.x + Math.cos(ang) * r
        const sy = c.y + Math.sin(ang) * r
        if (k === 0) ctx.moveTo(sx, sy)
        else ctx.lineTo(sx, sy)
      }
      ctx.strokeStyle = hexToRgba(p0.visual.coreColor, 0.075)
      ctx.lineWidth = 0.55
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'DEEP_DRIFT') {
    ctx.setLineDash([3, 10])
    for (let i = 0; i < Math.min(4, bodies.length); i++) {
      const b = bodies[i]!
      const s = camera.worldToScreen(b.position.x, b.position.y)
      const spd = Math.hypot(b.velocity.x, b.velocity.y)
      if (spd < 1) continue
      const ux = b.velocity.x / spd
      const uy = b.velocity.y / spd
      const startX = s.x - ux * 95 * zoom
      const startY = s.y - uy * 95 * zoom
      const endX = s.x + ux * 115 * zoom
      const endY = s.y + uy * 115 * zoom
      const grad = ctx.createLinearGradient(startX, startY, endX, endY)
      grad.addColorStop(0, 'rgba(0,0,0,0)')
      grad.addColorStop(0.5, hexToRgba(b.visual.trailColor, 0.085))
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.lineTo(endX, endY)
      ctx.strokeStyle = grad
      ctx.lineWidth = 0.55
      ctx.stroke()
    }
    ctx.setLineDash([])
  } else if (signature === 'CHAOTIC_ATTRACTOR') {
    const hubs = [p0, p1, p2]
    const hubScreens = hubs.map((h) => camera.worldToScreen(h.position.x, h.position.y))
    ctx.setLineDash([2, 8])
    for (let i = 0; i < 3; i++) {
      const a = hubScreens[i]!
      const b = hubScreens[(i + 1) % 3]!
      const dx = b.x - a.x
      const dy = b.y - a.y
      const c1x = a.x + dx * 0.32 - dy * 0.24
      const c1y = a.y + dy * 0.32 + dx * 0.24
      const c2x = a.x + dx * 0.68 + dy * 0.22
      const c2y = a.y + dy * 0.68 - dx * 0.22
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y)
      grad.addColorStop(0, hexToRgba(hubs[i]!.visual.coreColor, 0.01))
      grad.addColorStop(0.5, hexToRgba(hubs[i]!.visual.coreColor, 0.085))
      grad.addColorStop(1, hexToRgba(hubs[(i + 1) % 3]!.visual.coreColor, 0.01))
      ctx.beginPath()
      ctx.moveTo(a.x, a.y)
      ctx.bezierCurveTo(c1x, c1y, c2x, c2y, b.x, b.y)
      ctx.strokeStyle = grad
      ctx.lineWidth = 0.58
      ctx.stroke()
    }
    ctx.setLineDash([])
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
