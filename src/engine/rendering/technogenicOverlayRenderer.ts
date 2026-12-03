import {
  TECHNOGENIC_BODY_SPECS,
  type MechanicalRingSpec,
  type MicroSatelliteSpec,
  type TechnogenicBodySpec,
} from '../../data/technogenicBodies'
import type { TechnogenicClocks } from '../motion/motionConfig'
import type { CelestialBodyId } from '../../types/universe'
import { hexToRgba } from './fieldRenderer'

/**
 * PERSONAL GRAVITY · Technogenic Celestial Bodies V2 Modular Vector Instrument Renderer.
 *
 * Complements the GPU WebGL2 holographic sphere shader (Layers 1–3) with razor-sharp
 * vector precision layers:
 *   - Layer 4 · RINGS     (multi-plane segmented mechanical rings, vernier ticks, double tracks)
 *   - Layer 5 · SIGNAL    (precision crosshairs, telemetry nodes, slow expanding signal ripples)
 *   - Layer 6 · PARTICLES (orbiting micro-satellites with trails & coupled harmonic clusters)
 *
 * Also provides `renderTechnogenicSphere2D` for Canvas-only fallback and 1080×1920 PNG posters
 * so exported posters share the exact same Technogenic 6-layer aesthetic.
 */

export interface TechnogenicOverlayDrawParams {
  id: CelestialBodyId
  x: number
  y: number
  radius: number
  phase: number
  luminosity: number
  hierarchyRank: number
  selected: boolean
  hovered: boolean
  velocityX?: number
  velocityY?: number
  alphaScale: number
  detailLevel: number
  /** When false (WebGL GPU shader handles Layers 1-3), skip the 2D sphere pass. */
  renderSphereFallback2D: boolean
}

const TAU = Math.PI * 2

export function computeTechnogenicDetailLevel(screenR: number, isCompactViewport: boolean): number {
  const zoomLod = Math.max(0, Math.min(1, (screenR - 6.5) / 22))
  return Math.max(0.12, Math.min(1, zoomLod * (isCompactViewport ? 0.72 : 1.0)))
}

/**
 * Render the complete Technogenic vector layers (and optional 2D holographic sphere)
 * for a single celestial body at screen coordinates (x, y) with pixel radius `radius`.
 */
export function renderTechnogenicBodyOverlay(
  ctx: CanvasRenderingContext2D,
  params: TechnogenicOverlayDrawParams,
  clocks: TechnogenicClocks,
): void {
  if (params.alphaScale <= 0.005) return
  const spec = TECHNOGENIC_BODY_SPECS[params.id]
  const { x, y, radius: r, phase, detailLevel, selected, hovered } = params
  const isActive = selected || hovered
  const activeBoost = selected ? 1.0 : hovered ? 0.55 : 0.0

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, params.alphaScale))

  // Optional subtle back-half of mechanical rings (behind the 2D sphere when in 2D mode)
  if (params.renderSphereFallback2D) {
    renderMechanicalRings(ctx, x, y, r, spec, clocks.ringRotation, phase, detailLevel, activeBoost, 'back')
    renderTechnogenicSphere2D(ctx, x, y, r, spec, clocks, phase, detailLevel, activeBoost)
    renderMechanicalRings(ctx, x, y, r, spec, clocks.ringRotation, phase, detailLevel, activeBoost, 'front')
  } else {
    // Over WebGL2 GPU sphere: draw full crisp mechanical ring tracks with front/back opacity depth
    renderMechanicalRings(ctx, x, y, r, spec, clocks.ringRotation, phase, detailLevel, activeBoost, 'both')
  }

  // Layer 5 · SIGNAL (expanding telemetry ripples, crosshairs, data nodes, selection lock)
  renderSignalTelemetryLayer(ctx, x, y, r, spec, clocks, phase, detailLevel, activeBoost, isActive)

  // Layer 6 · PARTICLES (micro-satellites, wake arcs, coupled harmonic nodes, EX ion sweep)
  renderMicroSatelliteLayer(
    ctx,
    x,
    y,
    r,
    spec,
    clocks,
    phase,
    detailLevel,
    activeBoost,
    params.velocityX ?? 0,
    params.velocityY ?? 0,
  )

  ctx.restore()
}

// ============================================================================
// 2D HOLOGRAPHIC SPHERE FALLBACK (For Canvas-Only Devices & 1080×1920 Posters)
// ============================================================================

function renderTechnogenicSphere2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spec: TechnogenicBodySpec,
  clocks: TechnogenicClocks,
  phase: number,
  detail: number,
  activeBoost: number,
): void {
  const pulse = 0.5 + 0.5 * Math.sin(clocks.corePulse * spec.corePulseFreq * 2.4 + phase)
  const breathe = 0.92 + 0.14 * pulse

  // Soft outer mineral glow
  ctx.save()
  ctx.globalCompositeOperation = 'screen'
  const haloR = r * 2.15
  const halo = ctx.createRadialGradient(x, y, r * 0.4, x, y, haloR)
  halo.addColorStop(0, hexToRgba(spec.coreHex, (0.28 + activeBoost * 0.10) * breathe))
  halo.addColorStop(0.45, hexToRgba(spec.shellHex, 0.12 * breathe))
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = halo
  ctx.beginPath()
  ctx.arc(x, y, haloR, 0, TAU)
  ctx.fill()
  ctx.restore()

  // Creation localized micro-jets in 2D mode
  if (spec.hasEnergyJets && detail > 0.2) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(spec.axialTiltRad)
    ctx.globalCompositeOperation = 'screen'
    for (const dir of [-1, 1]) {
      const jetLen = r * (1.85 + 0.18 * pulse)
      const g = ctx.createLinearGradient(dir * r * 0.85, 0, dir * jetLen, 0)
      g.addColorStop(0, hexToRgba(spec.coreHex, 0.46))
      g.addColorStop(0.45, hexToRgba(spec.shellHex, 0.18))
      g.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(dir * r * 0.85, -r * 0.08)
      ctx.lineTo(dir * jetLen, -r * 0.22)
      ctx.lineTo(dir * jetLen, r * 0.22)
      ctx.lineTo(dir * r * 0.85, r * 0.08)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
  }

  // Clipped holographic sphere interior
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.clip()

  // Deep chamber base
  const shellGrad = ctx.createRadialGradient(x - r * 0.24, y - r * 0.24, r * 0.05, x, y, r)
  shellGrad.addColorStop(0, hexToRgba(spec.shellHex, 0.28 * spec.shellOpacity))
  shellGrad.addColorStop(0.68, 'rgba(11, 14, 20, 0.86)')
  shellGrad.addColorStop(0.92, hexToRgba(spec.shellHex, 0.48))
  shellGrad.addColorStop(1, hexToRgba(spec.coreHex, 0.72))
  ctx.fillStyle = shellGrad
  ctx.fillRect(x - r, y - r, r * 2, r * 2)

  // Layer 1 · Inner glowing core
  const coreR = r * spec.coreRadius * 1.35 * breathe
  const coreGrad = ctx.createRadialGradient(x, y, 0, x, y, coreR)
  coreGrad.addColorStop(0, hexToRgba(spec.coreHex, 0.96))
  coreGrad.addColorStop(0.42, hexToRgba(spec.shellHex, 0.56))
  coreGrad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = coreGrad
  ctx.beginPath()
  ctx.arc(x, y, coreR, 0, TAU)
  ctx.fill()

  // Nested inner chambers (MEANING / ACHIEVEMENT / SECURITY)
  if (spec.nestedShells >= 2) {
    const chambers = spec.nestedShells === 3 ? [0.40, 0.64, 0.84] : [0.62, 0.86]
    for (const ratio of chambers) {
      ctx.beginPath()
      ctx.arc(x, y, r * ratio, 0, TAU)
      ctx.strokeStyle = hexToRgba(spec.signalHex, 0.30)
      ctx.lineWidth = Math.max(0.55, r * 0.018)
      ctx.stroke()
    }
  }

  // Layer 3 · 3D-projected latitude & longitude holographic wireframe
  if (detail > 0.14) {
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(spec.axialTiltRad)

    const spin = clocks.shellRotation * spec.shellRotSpeed + phase * 0.6
    ctx.strokeStyle = hexToRgba(spec.signalHex, 0.24 + spec.gridOpacity * 0.26)
    ctx.lineWidth = Math.max(0.5, r * 0.016)

    // Latitude ellipses
    const lats = Math.min(5, Math.max(3, Math.round(spec.latCount * 0.55)))
    for (let i = 1; i <= lats; i++) {
      const f = (i / (lats + 1)) * 2 - 1
      const yOff = f * r * 0.86
      const latR = Math.sqrt(Math.max(0, 1 - f * f * 0.78)) * r
      if (latR < 2) continue
      ctx.beginPath()
      ctx.ellipse(0, yOff, latR, latR * 0.28, 0, 0, TAU)
      ctx.stroke()
    }

    // Longitude meridian arcs
    const lons = Math.min(6, Math.max(3, Math.round(spec.lonCount * 0.45)))
    for (let j = 0; j < lons; j++) {
      const a = spin + (j * Math.PI) / lons
      const rx = Math.abs(Math.cos(a)) * r
      ctx.beginPath()
      ctx.ellipse(0, 0, Math.max(0.8, rx), r, 0, 0, TAU)
      ctx.stroke()
    }

    // Polar aperture cap
    ctx.beginPath()
    ctx.ellipse(0, -r * 0.78, r * 0.34, r * 0.12, 0, 0, TAU)
    ctx.strokeStyle = hexToRgba(spec.coreHex, 0.48)
    ctx.lineWidth = Math.max(0.65, r * 0.022)
    ctx.stroke()

    // Slow Grid Scan band
    const scanY = Math.sin(clocks.gridScan * spec.scanSpeed * 1.15 + phase) * r * 0.82
    const scanGrad = ctx.createLinearGradient(0, scanY - r * 0.14, 0, scanY + r * 0.14)
    scanGrad.addColorStop(0, 'rgba(0,0,0,0)')
    scanGrad.addColorStop(0.5, hexToRgba(spec.coreHex, 0.34))
    scanGrad.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = scanGrad
    ctx.fillRect(-r, scanY - r * 0.14, r * 2, r * 0.28)

    ctx.restore()
  }

  ctx.restore()

  // Crisp Fresnel holographic outer rim
  ctx.beginPath()
  ctx.arc(x, y, r, 0, TAU)
  ctx.strokeStyle = hexToRgba(spec.coreHex, 0.62 + activeBoost * 0.25)
  ctx.lineWidth = Math.max(0.85, r * 0.032)
  ctx.stroke()
}

// ============================================================================
// LAYER 4 · SEGMENTED MECHANICAL ORBITAL RINGS
// ============================================================================

function renderMechanicalRings(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spec: TechnogenicBodySpec,
  ringClock: number,
  phase: number,
  detail: number,
  activeBoost: number,
  pass: 'back' | 'front' | 'both',
): void {
  for (let i = 0; i < spec.rings.length; i++) {
    const ring = spec.rings[i]!
    if (detail < ring.minLod && activeBoost < 0.5) continue

    const lodFade = Math.min(1, (detail - ring.minLod + 0.18) / 0.25)
    const rx = r * ring.radiusRatio
    const ry = rx * ring.eccentricity
    const rot = ringClock * ring.angularSpeed + phase * (0.5 + i * 0.35)
    const baseAlpha = ring.alpha * lodFade * (0.85 + activeBoost * 0.32)

    drawMechanicalRingPass(ctx, x, y, rx, ry, ring, rot, spec, baseAlpha, detail, pass)
  }
}

function drawMechanicalRingPass(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  ring: MechanicalRingSpec,
  rot: number,
  spec: TechnogenicBodySpec,
  alpha: number,
  detail: number,
  pass: 'back' | 'front' | 'both',
): void {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(ring.tiltRad)

  const lw = Math.max(0.6, Math.min(1.65, rx * 0.022)) * ring.widthMul
  const isClosed = ring.arcs.length === 1 && ring.arcs[0]![1] - ring.arcs[0]![0] >= TAU - 0.01

  // Draw primary segmented arcs (with subtle back-arc depth dimming)
  for (let aIdx = 0; aIdx < ring.arcs.length; aIdx++) {
    const [rawStart, rawEnd] = ring.arcs[aIdx]!
    const start = rawStart + rot
    const end = rawEnd + rot

    if (pass === 'back' || pass === 'front') {
      // Clip to upper half (back) or lower half (front) of tilted ellipse plane
      ctx.save()
      ctx.beginPath()
      if (pass === 'back') {
        ctx.rect(-rx * 1.3, -ry * 1.4, rx * 2.6, ry * 1.4)
      } else {
        ctx.rect(-rx * 1.3, 0, rx * 2.6, ry * 1.4)
      }
      ctx.clip()
    }

    const depthMul = pass === 'back' ? 0.52 : 1.0

    // Main precision track
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, start, end)
    ctx.strokeStyle = hexToRgba(spec.ringHex, alpha * depthMul)
    ctx.lineWidth = lw
    ctx.stroke()

    // Optional twin parallel vernier rail
    if (ring.doubleTrack && detail > 0.25) {
      const gap = Math.max(2.2, rx * 0.065)
      ctx.beginPath()
      ctx.ellipse(0, 0, rx - gap, Math.max(1.5, ry - gap * ring.eccentricity), 0, start, end)
      ctx.strokeStyle = hexToRgba(spec.signalHex, alpha * 0.46 * depthMul)
      ctx.lineWidth = Math.max(0.45, lw * 0.62)
      ctx.stroke()
    }

    // Crisp mechanical end-cap ticks on open ring segments
    if (!isClosed && detail > 0.22) {
      const capLen = Math.max(2.2, rx * 0.055)
      ctx.strokeStyle = hexToRgba(spec.coreHex, alpha * 0.9 * depthMul)
      ctx.lineWidth = Math.max(0.75, lw * 0.9)
      for (const ang of [start, end]) {
        const ca = Math.cos(ang)
        const sa = Math.sin(ang)
        ctx.beginPath()
        ctx.moveTo(ca * (rx - capLen), sa * (ry - capLen * ring.eccentricity))
        ctx.lineTo(ca * (rx + capLen), sa * (ry + capLen * ring.eccentricity))
        ctx.stroke()
      }
    }

    if (pass === 'back' || pass === 'front') {
      ctx.restore()
    }
  }

  // Graduated mechanical scale ticks (gated by LOD so zoomed-out planets stay uncluttered)
  if (ring.tickCount > 0 && detail > 0.30 && pass !== 'back') {
    const tickStep = TAU / ring.tickCount
    const minorLen = Math.max(1.6, rx * 0.036)
    const majorLen = minorLen * 2.05

    ctx.beginPath()
    for (let t = 0; t < ring.tickCount; t++) {
      const baseAng = t * tickStep
      // Check if baseAng falls inside one of the ring's active arcs
      if (!isClosed && !angleInArcs(baseAng, ring.arcs)) continue
      const ang = baseAng + rot
      const ca = Math.cos(ang)
      const sa = Math.sin(ang)
      const isMajor = t % ring.majorTickEvery === 0
      const len = isMajor ? majorLen : minorLen

      ctx.moveTo(ca * (rx - len * 0.45), sa * (ry - len * 0.45 * ring.eccentricity))
      ctx.lineTo(ca * (rx + len * 0.65), sa * (ry + len * 0.65 * ring.eccentricity))
    }
    ctx.strokeStyle = hexToRgba(spec.signalHex, alpha * 0.55 * Math.min(1, (detail - 0.25) * 2.0))
    ctx.lineWidth = Math.max(0.45, lw * 0.58)
    ctx.stroke()
  }

  ctx.restore()
}

function angleInArcs(angle: number, arcs: readonly (readonly [number, number])[]): boolean {
  const norm = ((angle % TAU) + TAU) % TAU
  for (let i = 0; i < arcs.length; i++) {
    const [a0, a1] = arcs[i]!
    const s = ((a0 % TAU) + TAU) % TAU
    const e = s + (a1 - a0)
    if (norm >= s && norm <= e) return true
    if (norm + TAU >= s && norm + TAU <= e) return true
  }
  return false
}

// ============================================================================
// LAYER 5 · SIGNAL (TELEMETRY NODES, CROSSHAIRS & SLOW SIGNAL RIPPLES)
// ============================================================================

function renderSignalTelemetryLayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spec: TechnogenicBodySpec,
  clocks: TechnogenicClocks,
  phase: number,
  detail: number,
  activeBoost: number,
  isActive: boolean,
): void {
  // 1. Slow continuous Signal Ripple (calm, restrained, never obscures labels)
  if (detail > 0.25 || isActive) {
    for (let k = 0; k < spec.rippleCount; k++) {
      const cycle = (clocks.signalRipple * 0.55 + phase * 0.19 + k / spec.rippleCount) % 1
      const rippleR = r * (1.06 + cycle * (spec.rippleMaxRatio - 1.06))
      const fade = Math.sin(cycle * Math.PI) * (1 - cycle * 0.55)
      const rippleAlpha = fade * (isActive ? 0.28 : 0.13) * Math.min(1, detail + 0.2)
      if (rippleAlpha > 0.008) {
        ctx.beginPath()
        ctx.arc(x, y, rippleR, 0, TAU)
        ctx.strokeStyle = hexToRgba(spec.signalHex, rippleAlpha)
        ctx.lineWidth = 0.65
        ctx.stroke()
      }
    }
  }

  // 2. Species-specific Precision Scientific Crosshair / Axis Instrumentation
  if (detail > 0.34 || isActive) {
    const instrAlpha = (isActive ? 0.54 : 0.24) * Math.min(1, detail * 1.15)
    ctx.save()
    ctx.translate(x, y)

    if (spec.crosshairStyle === 'polar-axis' || spec.crosshairStyle === 'compass-vernier') {
      // Polar axis hairlines with micro diamond end-markers (directly recalling reference globe!)
      const axisLen = r * (spec.crosshairStyle === 'polar-axis' ? 1.88 : 1.72)
      ctx.rotate(spec.axialTiltRad)
      ctx.strokeStyle = hexToRgba(spec.signalHex, instrAlpha * 0.82)
      ctx.lineWidth = 0.65
      ctx.beginPath()
      ctx.moveTo(0, -axisLen)
      ctx.lineTo(0, -r * 1.06)
      ctx.moveTo(0, r * 1.06)
      ctx.lineTo(0, axisLen)
      if (spec.crosshairStyle === 'compass-vernier') {
        ctx.moveTo(-axisLen * 0.85, 0)
        ctx.lineTo(-r * 1.06, 0)
        ctx.moveTo(r * 1.06, 0)
        ctx.lineTo(axisLen * 0.85, 0)
      }
      ctx.stroke()

      // Micro cardinal diamond nodes
      ctx.fillStyle = hexToRgba(spec.coreHex, instrAlpha * 1.25)
      for (const py of [-axisLen, axisLen]) {
        ctx.beginPath()
        ctx.moveTo(0, py - 2.4)
        ctx.lineTo(2.0, py)
        ctx.lineTo(0, py + 2.4)
        ctx.lineTo(-2.0, py)
        ctx.closePath()
        ctx.fill()
      }
    } else if (spec.crosshairStyle === 'open-caliper' || spec.crosshairStyle === 'shield-lock') {
      // 4-corner precision optical caliper brackets
      const brR = r * 1.30
      const span = spec.crosshairStyle === 'shield-lock' ? 0.34 : 0.22
      ctx.rotate(clocks.ringRotation * 0.08 + phase * 0.4)
      ctx.strokeStyle = hexToRgba(spec.signalHex, instrAlpha)
      ctx.lineWidth = 0.8
      for (let q = 0; q < 4; q++) {
        const a0 = q * (Math.PI * 0.5) - span
        const a1 = q * (Math.PI * 0.5) + span
        ctx.beginPath()
        ctx.arc(0, 0, brR, a0, a1)
        ctx.stroke()
      }
    } else if (spec.crosshairStyle === 'concentric-iris') {
      // Delicate 6-point radial iris telemetry ticks around MEANING
      ctx.rotate(-clocks.ringRotation * 0.06 + phase)
      ctx.strokeStyle = hexToRgba(spec.signalHex, instrAlpha * 0.9)
      ctx.lineWidth = 0.65
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6
        ctx.beginPath()
        ctx.moveTo(Math.cos(a) * r * 1.08, Math.sin(a) * r * 1.08)
        ctx.lineTo(Math.cos(a) * r * 1.26, Math.sin(a) * r * 1.26)
        ctx.stroke()
      }
    }

    // 3. Orbiting micro data-telemetry nodes on outer ring perimeter
    if (detail > 0.42) {
      const nodeRing = spec.rings[0]
      if (nodeRing) {
        const nrx = r * nodeRing.radiusRatio
        const nry = nrx * nodeRing.eccentricity
        ctx.restore()
        ctx.save()
        ctx.translate(x, y)
        ctx.rotate(nodeRing.tiltRad)

        const nodeRot = clocks.ringRotation * nodeRing.angularSpeed + phase * 0.5
        for (let n = 0; n < Math.min(4, spec.signalNodeCount); n++) {
          const baseAng = (n * TAU) / Math.min(4, spec.signalNodeCount) + 0.35
          if (!angleInArcs(baseAng, nodeRing.arcs)) continue
          const ang = baseAng + nodeRot
          const nx = Math.cos(ang) * nrx
          const ny = Math.sin(ang) * nry
          ctx.fillStyle = hexToRgba(spec.coreHex, instrAlpha * 1.35)
          ctx.beginPath()
          ctx.arc(nx, ny, 1.55, 0, TAU)
          ctx.fill()

          ctx.strokeStyle = hexToRgba(spec.signalHex, instrAlpha * 0.85)
          ctx.lineWidth = 0.55
          ctx.beginPath()
          ctx.arc(nx, ny, 3.6, 0, TAU)
          ctx.stroke()
        }
      }
    }

    ctx.restore()
  }

  // 4. Interactive Selection / Hover Observatory Lock Reticle
  if (isActive) {
    const lockR = r * 1.56 + 6
    const bracketSpan = 0.26
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(clocks.ringRotation * 0.14)
    ctx.strokeStyle = hexToRgba(spec.coreHex, 0.46 + activeBoost * 0.34)
    ctx.lineWidth = 0.95
    for (let i = 0; i < 4; i++) {
      const a0 = i * (Math.PI * 0.5) - bracketSpan * 0.5
      const a1 = i * (Math.PI * 0.5) + bracketSpan * 0.5
      ctx.beginPath()
      ctx.arc(0, 0, lockR, a0, a1)
      ctx.stroke()
    }
    ctx.restore()
  }
}

// ============================================================================
// LAYER 6 · MICRO-SATELLITES & HARMONIC PARTICLE CLUSTERS
// ============================================================================

function renderMicroSatelliteLayer(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  spec: TechnogenicBodySpec,
  clocks: TechnogenicClocks,
  phase: number,
  detail: number,
  activeBoost: number,
  vx: number,
  vy: number,
): void {
  // Subtle velocity-aligned ion stream for EXPLORATION when moving through space
  if (spec.id === 'EX') {
    const speed = Math.hypot(vx, vy)
    if (speed > 4) {
      const dirX = -vx / speed
      const dirY = -vy / speed
      const wakeLen = Math.min(r * 3.8, r * (1.6 + speed * 0.018))
      ctx.save()
      ctx.globalCompositeOperation = 'screen'
      const grad = ctx.createLinearGradient(x, y, x + dirX * wakeLen, y + dirY * wakeLen)
      grad.addColorStop(0, hexToRgba(spec.coreHex, 0.24))
      grad.addColorStop(0.5, hexToRgba(spec.shellHex, 0.09))
      grad.addColorStop(1, 'rgba(0,0,0,0)')
      ctx.strokeStyle = grad
      ctx.lineWidth = Math.max(1.2, r * 0.22)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(x + dirX * r * 0.85, y + dirY * r * 0.85)
      ctx.lineTo(x + dirX * wakeLen, y + dirY * wakeLen)
      ctx.stroke()
      ctx.restore()
    }
  }

  if (detail < 0.20 && activeBoost < 0.5) return

  // Collect twin coupled satellite screen coords for CONNECTION harmonic tether
  let twinA: [number, number] | null = null
  let twinB: [number, number] | null = null

  const maxSats = detail < 0.45 ? Math.min(2, spec.satellites.length) : spec.satellites.length

  for (let i = 0; i < maxSats; i++) {
    const sat: MicroSatelliteSpec = spec.satellites[i]!
    const rx = r * sat.radiusRatio
    const ry = rx * sat.eccentricity
    const ang = sat.phase + phase * 0.7 + clocks.satelliteOrbit * sat.speed

    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(sat.tiltRad)

    // Delicate trailing orbital wake arc behind micro-satellite
    const dir = sat.speed >= 0 ? 1 : -1
    const tailStart = dir > 0 ? ang - sat.trailArc : ang
    const tailEnd = dir > 0 ? ang : ang + sat.trailArc
    ctx.beginPath()
    ctx.ellipse(0, 0, rx, ry, 0, tailStart, tailEnd)
    ctx.strokeStyle = hexToRgba(spec.signalHex, (0.26 + activeBoost * 0.14) * detail)
    ctx.lineWidth = 0.7
    ctx.stroke()

    const sx = Math.cos(ang) * rx
    const sy = Math.sin(ang) * ry
    const satSize = Math.max(1.1, sat.size * Math.min(1.25, 0.65 + r / 26))

    // Micro-satellite halo + crisp metallic core dot
    ctx.fillStyle = hexToRgba(spec.shellHex, 0.34)
    ctx.beginPath()
    ctx.arc(sx, sy, satSize * 2.2, 0, TAU)
    ctx.fill()

    ctx.fillStyle = hexToRgba(spec.coreHex, 0.92)
    ctx.beginPath()
    ctx.arc(sx, sy, satSize, 0, TAU)
    ctx.fill()

    // Track twin coupled satellites in world-aligned offset coords
    if (sat.coupledTwin) {
      const cosT = Math.cos(sat.tiltRad)
      const sinT = Math.sin(sat.tiltRad)
      const gx = x + sx * cosT - sy * sinT
      const gy = y + sx * sinT + sy * cosT
      if (!twinA) twinA = [gx, gy]
      else if (!twinB) twinB = [gx, gy]
    }

    ctx.restore()
  }

  // CONNECTION: Soft harmonic particle cluster halo & fine dashed resonance chord between twin nodes
  if (spec.id === 'CO' && twinA && twinB && detail > 0.35) {
    ctx.save()
    ctx.setLineDash([2, 5])
    ctx.beginPath()
    ctx.moveTo(twinA[0], twinA[1])
    ctx.lineTo(twinB[0], twinB[1])
    ctx.strokeStyle = hexToRgba(spec.signalHex, 0.22 * detail)
    ctx.lineWidth = 0.65
    ctx.stroke()
    ctx.setLineDash([])

    // Twin companion micro-motes orbiting each coupled node
    for (const [cx, cy] of [twinA, twinB]) {
      for (let m = 0; m < 3; m++) {
        const ma = clocks.satelliteOrbit * 1.4 + m * (TAU / 3) + phase
        const mr = Math.max(4.5, r * 0.22)
        ctx.fillStyle = hexToRgba(spec.coreHex, 0.65 * detail)
        ctx.beginPath()
        ctx.arc(cx + Math.cos(ma) * mr, cy + Math.sin(ma) * mr, 1.0, 0, TAU)
        ctx.fill()
      }
    }
    ctx.restore()
  }
}
