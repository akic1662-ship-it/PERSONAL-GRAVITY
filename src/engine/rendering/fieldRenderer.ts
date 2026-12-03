import type { CameraController } from '../interaction/cameraController'
import { sampleGravitationalField, type GravityOptions } from '../physics/gravity'
import type { CelestialBody, SignatureFieldParameters } from '../../types/universe'

interface PotentialGrid {
  cols: number
  rows: number
  minX: number
  minY: number
  cellW: number
  cellH: number
  values: Float32Array
  magnitudes: Float32Array
  minPotential: number
  maxPotential: number
  maxMagnitude: number
}

// Reusable typed arrays to keep per-frame allocations near zero
let cachedCols = 0
let cachedRows = 0
let potentialBuf = new Float32Array(0)
let magnitudeBuf = new Float32Array(0)

/**
 * Compute real 2D gravitational potential Phi(x, y) and acceleration magnitude |g(x, y)|
 * across the visible viewport world bounds.
 */
function evaluatePhysicalPotentialGrid(
  camera: CameraController,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
): PotentialGrid {
  const { width, height } = camera.getViewport()
  const topLeft = camera.screenToWorld(-40, -40)
  const bottomRight = camera.screenToWorld(width + 40, height + 40)

  const aspect = width / Math.max(1, height)
  const cols = aspect >= 1 ? 56 : 40
  const rows = Math.max(28, Math.round(cols / aspect))

  if (cols !== cachedCols || rows !== cachedRows) {
    cachedCols = cols
    cachedRows = rows
    potentialBuf = new Float32Array((cols + 1) * (rows + 1))
    magnitudeBuf = new Float32Array((cols + 1) * (rows + 1))
  }

  const cellW = (bottomRight.x - topLeft.x) / cols
  const cellH = (bottomRight.y - topLeft.y) / rows

  let minPot = Infinity
  let maxPot = -Infinity
  let maxMag = 0

  const stride = cols + 1
  for (let r = 0; r <= rows; r++) {
    const wy = topLeft.y + r * cellH
    for (let c = 0; c <= cols; c++) {
      const wx = topLeft.x + c * cellW
      const sample = sampleGravitationalField(wx, wy, bodies, options)
      const idx = r * stride + c
      potentialBuf[idx] = sample.potential
      magnitudeBuf[idx] = sample.magnitude

      if (sample.potential < minPot) minPot = sample.potential
      if (sample.potential > maxPot) maxPot = sample.potential
      if (sample.magnitude > maxMag) maxMag = sample.magnitude
    }
  }

  return {
    cols,
    rows,
    minX: topLeft.x,
    minY: topLeft.y,
    cellW,
    cellH,
    values: potentialBuf,
    magnitudes: magnitudeBuf,
    minPotential: minPot,
    maxPotential: maxPot,
    maxMagnitude: maxMag,
  }
}

/**
 * Render the FIELD visualization layer.
 * Explicitly separates:
 *   Layer A (Physical): Real 2D equipotential contour lines (Marching Squares)
 *                       + real local field gradient ticks.
 *   Layer B (Artistic): Localized well depth wash & subtle lensing curvature arcs
 *                       focused around primary masses so empty void remains calm.
 */
export function renderGravitationalField(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
  timeSec: number,
  fieldParameters?: SignatureFieldParameters,
): void {
  if (bodies.length === 0) return

  const grid = evaluatePhysicalPotentialGrid(camera, bodies, options)
  const potSpan = grid.maxPotential - grid.minPotential
  if (!Number.isFinite(potSpan) || potSpan < 1e-4) return

  const contourGain = fieldParameters?.contourEmphasis ?? 1.0
  const streamlineGain = fieldParameters?.streamlineGain ?? 1.0

  ctx.save()

  // --- Layer B1 (Artistic): Localized potential well shading around primary masses ---
  renderLocalizedWellWash(ctx, camera, bodies)

  // --- Layer A1 (Physical): Real 2D Marching-Squares Equipotential Contours ---
  // Concentrate contour thresholds in the upper-mid to deep gravitational wells
  // (avoiding cluttering the outer void with flat noise).
  const levelFractions = [0.16, 0.24, 0.34, 0.45, 0.56, 0.67, 0.77, 0.86, 0.93]
  const stride = grid.cols + 1

  for (let l = 0; l < levelFractions.length; l++) {
    const frac = levelFractions[l]!
    // Potential is negative; deeper wells are closer to minPotential
    const threshold = grid.maxPotential - potSpan * Math.pow(frac, 1.35)
    const isMajorContour = l % 2 === 1
    const alpha = Math.min(0.42, (0.045 + frac * 0.165) * (isMajorContour ? 1.25 : 0.85) * contourGain)

    ctx.beginPath()
    for (let r = 0; r < grid.rows; r++) {
      const y0 = grid.minY + r * grid.cellH
      const y1 = y0 + grid.cellH
      const rowOffset = r * stride
      const nextRowOffset = (r + 1) * stride

      for (let c = 0; c < grid.cols; c++) {
        const vTL = grid.values[rowOffset + c]!
        const vTR = grid.values[rowOffset + c + 1]!
        const vBR = grid.values[nextRowOffset + c + 1]!
        const vBL = grid.values[nextRowOffset + c]!

        const mask =
          (vTL < threshold ? 8 : 0) |
          (vTR < threshold ? 4 : 0) |
          (vBR < threshold ? 2 : 0) |
          (vBL < threshold ? 1 : 0)

        if (mask === 0 || mask === 15) continue

        const x0 = grid.minX + c * grid.cellW
        const x1 = x0 + grid.cellW

        const top = interpEdge(x0, y0, x1, y0, vTL, vTR, threshold)
        const right = interpEdge(x1, y0, x1, y1, vTR, vBR, threshold)
        const bottom = interpEdge(x0, y1, x1, y1, vBL, vBR, threshold)
        const left = interpEdge(x0, y0, x0, y1, vTL, vBL, threshold)

        emitMarchingSegments(ctx, camera, mask, top, right, bottom, left)
      }
    }

    ctx.strokeStyle = isMajorContour
      ? `rgba(226, 218, 202, ${alpha.toFixed(3)})`
      : `rgba(176, 188, 198, ${alpha.toFixed(3)})`
    ctx.lineWidth = isMajorContour ? 0.95 : 0.6
    ctx.stroke()
  }

  // --- Layer A2 (Physical): Real RK2 gravitational field streamlines curving into primary wells ---
  renderGravitationalStreamlines(ctx, camera, bodies, options, timeSec, streamlineGain)

  // --- Layer A3 (Physical): Sparse gravitational slope ticks in high-gradient zones ---
  renderFieldGradientTicks(ctx, camera, bodies, options, grid)

  // --- Layer B2 (Artistic): Subtle space-warping lensing rings near dominant wells ---
  renderArtisticSpaceCurvature(ctx, camera, bodies, timeSec)

  ctx.restore()
}

/**
 * Trace smooth RK2 streamlines following the real 2D gravitational acceleration vector
 * g(x, y) around the top 3 massive bodies, revealing gravitational capture basins.
 */
function renderGravitationalStreamlines(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
  timeSec: number,
  streamlineGain: number,
): void {
  const primaries = bodies.filter((b) => b.hierarchyRank <= 2)
  if (primaries.length === 0) return

  ctx.save()
  ctx.lineCap = 'round'

  for (let pIdx = 0; pIdx < primaries.length; pIdx++) {
    const host = primaries[pIdx]!
    const rays = host.hierarchyRank === 0 ? 12 : 8
    const startR = host.radius * 5.6 + Math.sqrt(host.mass) * 6.2
    const rotOffset = host.phase + timeSec * 0.025 * (pIdx % 2 === 0 ? 1 : -1)

    for (let k = 0; k < rays; k++) {
      const ang = rotOffset + (k * Math.PI * 2) / rays
      let wx = host.position.x + Math.cos(ang) * startR
      let wy = host.position.y + Math.sin(ang) * startR

      const firstScreen = camera.worldToScreen(wx, wy)
      ctx.beginPath()
      ctx.moveTo(firstScreen.x, firstScreen.y)

      let validSteps = 0
      const stepLen = 14
      for (let s = 0; s < 14; s++) {
        const f1 = sampleGravitationalField(wx, wy, bodies, options)
        if (f1.magnitude < 1e-3) break
        const nx1 = f1.gx / f1.magnitude
        const ny1 = f1.gy / f1.magnitude

        // Midpoint RK2 step along normalized field line
        const midX = wx + nx1 * stepLen * 0.5
        const midY = wy + ny1 * stepLen * 0.5
        const f2 = sampleGravitationalField(midX, midY, bodies, options)
        if (f2.magnitude < 1e-3) break
        wx += (f2.gx / f2.magnitude) * stepLen
        wy += (f2.gy / f2.magnitude) * stepLen

        // Stop cleanly outside any body photosphere
        let hitCore = false
        for (let b = 0; b < bodies.length; b++) {
          const body = bodies[b]!
          if (Math.hypot(wx - body.position.x, wy - body.position.y) < body.radius * 1.45) {
            hitCore = true
            break
          }
        }
        if (hitCore) break

        const sp = camera.worldToScreen(wx, wy)
        ctx.lineTo(sp.x, sp.y)
        validSteps++
      }

      if (validSteps > 2) {
        const baseAlpha = host.hierarchyRank === 0 ? 0.14 : 0.095
        ctx.strokeStyle = hexToRgba(host.visual.midColor, Math.min(0.32, baseAlpha * streamlineGain))
        ctx.lineWidth = 0.7
        ctx.stroke()
      }
    }
  }

  ctx.restore()
}

function renderLocalizedWellWash(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
): void {
  const zoom = camera.state.zoom
  ctx.save()
  ctx.globalCompositeOperation = 'screen'

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i]!
    // Emphasize primary and coupled bodies; skip tiny noise washes
    if (b.influence < 0.25 && b.hierarchyRank > 3) continue

    const pos = camera.worldToScreen(b.position.x, b.position.y)
    const wellRadius = (b.radius * 4.8 + Math.sqrt(b.mass) * 7.8) * zoom
    if (wellRadius < 12) continue

    const grad = ctx.createRadialGradient(pos.x, pos.y, b.radius * zoom * 0.4, pos.x, pos.y, wellRadius)
    const peakAlpha = Math.min(0.11, 0.035 + b.influence * 0.065)
    grad.addColorStop(0, hexToRgba(b.visual.midColor, peakAlpha))
    grad.addColorStop(0.42, hexToRgba(b.visual.rimColor, peakAlpha * 0.42))
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)')

    ctx.fillStyle = grad
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, wellRadius, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.restore()
}

function renderFieldGradientTicks(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  options: GravityOptions,
  grid: PotentialGrid,
): void {
  const step = 3
  const maxMag = Math.max(1, grid.maxMagnitude)
  const stride = grid.cols + 1

  ctx.beginPath()
  for (let r = 2; r < grid.rows - 1; r += step) {
    const wy = grid.minY + r * grid.cellH
    for (let c = 2; c < grid.cols - 1; c += step) {
      const mag = grid.magnitudes[r * stride + c]!
      const norm = mag / maxMag
      // Only show slope ticks inside meaningful gravitational influence zones
      if (norm < 0.065 || norm > 0.85) continue

      const wx = grid.minX + c * grid.cellW
      const sample = sampleGravitationalField(wx, wy, bodies, options)
      if (sample.magnitude < 1e-3) continue

      const nx = sample.gx / sample.magnitude
      const ny = sample.gy / sample.magnitude
      const screenPos = camera.worldToScreen(wx, wy)
      const len = 4 + Math.min(11, norm * 18)

      ctx.moveTo(screenPos.x - nx * len * 0.3, screenPos.y - ny * len * 0.3)
      ctx.lineTo(screenPos.x + nx * len * 0.7, screenPos.y + ny * len * 0.7)
    }
  }

  ctx.strokeStyle = 'rgba(218, 212, 198, 0.16)'
  ctx.lineWidth = 0.7
  ctx.stroke()
}

function renderArtisticSpaceCurvature(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  timeSec: number,
): void {
  const zoom = camera.state.zoom
  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i]!
    if (b.hierarchyRank > 2) continue

    const pos = camera.worldToScreen(b.position.x, b.position.y)
    const baseR = (b.radius * 3.1 + Math.sqrt(b.mass) * 3.2) * zoom

    ctx.save()
    ctx.translate(pos.x, pos.y)
    ctx.rotate(b.phase + timeSec * 0.04 * (i % 2 === 0 ? 1 : -1))

    // Concentric dashed gravitational lens wave arcs
    for (let ring = 0; ring < 2; ring++) {
      const r = baseR * (1 + ring * 0.42)
      const alpha = (0.14 - ring * 0.05) * (0.7 + b.influence * 0.3)
      ctx.beginPath()
      ctx.setLineDash([4, 8])
      ctx.arc(0, 0, r, 0.25, Math.PI * 0.88)
      ctx.strokeStyle = hexToRgba(b.visual.coreColor, alpha)
      ctx.lineWidth = 0.75
      ctx.stroke()

      ctx.beginPath()
      ctx.arc(0, 0, r, Math.PI + 0.25, Math.PI * 1.88)
      ctx.stroke()
    }
    ctx.setLineDash([])
    ctx.restore()
  }
}

interface Pt {
  x: number
  y: number
}

function interpEdge(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  v1: number,
  v2: number,
  threshold: number,
): Pt {
  const denom = v2 - v1
  const t = Math.abs(denom) < 1e-9 ? 0.5 : Math.max(0, Math.min(1, (threshold - v1) / denom))
  return {
    x: x1 + (x2 - x1) * t,
    y: y1 + (y2 - y1) * t,
  }
}

function drawSeg(ctx: CanvasRenderingContext2D, camera: CameraController, a: Pt, b: Pt): void {
  const sa = camera.worldToScreen(a.x, a.y)
  const sb = camera.worldToScreen(b.x, b.y)
  ctx.moveTo(sa.x, sa.y)
  ctx.lineTo(sb.x, sb.y)
}

function emitMarchingSegments(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  mask: number,
  top: Pt,
  right: Pt,
  bottom: Pt,
  left: Pt,
): void {
  switch (mask) {
    case 1:
    case 14:
      drawSeg(ctx, camera, left, bottom)
      break
    case 2:
    case 13:
      drawSeg(ctx, camera, bottom, right)
      break
    case 3:
    case 12:
      drawSeg(ctx, camera, left, right)
      break
    case 4:
    case 11:
      drawSeg(ctx, camera, top, right)
      break
    case 5:
      drawSeg(ctx, camera, left, top)
      drawSeg(ctx, camera, bottom, right)
      break
    case 6:
    case 9:
      drawSeg(ctx, camera, top, bottom)
      break
    case 7:
    case 8:
      drawSeg(ctx, camera, left, top)
      break
    case 10:
      drawSeg(ctx, camera, top, right)
      drawSeg(ctx, camera, left, bottom)
      break
  }
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const num = parseInt(clean, 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return `rgba(${r}, ${g}, ${b}, ${Math.max(0, Math.min(1, alpha)).toFixed(3)})`
}
