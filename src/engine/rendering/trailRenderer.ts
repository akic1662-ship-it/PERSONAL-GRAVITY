import type { CameraController } from '../interaction/cameraController'
import type { CelestialBody } from '../../types/universe'
import { hexToRgba } from './fieldRenderer'

/**
 * Render seamless C1-continuous, velocity-modulated orbital trails with
 * clear visual hierarchy between primary anchors, coupled bodies, and outer satellites.
 */
export function renderOrbitTrails(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  maxTrailLength: number,
  alphaScale = 1,
): void {
  if (alphaScale <= 0.005) return

  const zoom = camera.state.zoom
  const zoomWidth = Math.max(0.72, Math.min(1.32, Math.sqrt(zoom)))

  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  // Draw minor trails first so primary and selected arcs sit cleanly on top
  const ordered = [...bodies].sort((a, b) => {
    const priA = (a.selected ? 2000 : a.hovered ? 1000 : 0) + (10 - a.hierarchyRank) * 20
    const priB = (b.selected ? 2000 : b.hovered ? 1000 : 0) + (10 - b.hierarchyRank) * 20
    return priA - priB
  })

  for (let i = 0; i < ordered.length; i++) {
    const body = ordered[i]!
    const trail = body.trail
    if (trail.length < 2) continue

    const visibleCount = Math.min(trail.length, Math.max(2, Math.round(maxTrailLength)))
    const startIdx = trail.length - visibleCount
    const isSelected = body.selected
    const isHovered = body.hovered
    const isPrimary = body.hierarchyRank === 0
    const isSecondary = body.hierarchyRank === 1

    // Pre-project visible trail points once for seamless midpoint-to-midpoint spline bands
    const ptsX = new Float64Array(visibleCount)
    const ptsY = new Float64Array(visibleCount)
    for (let k = 0; k < visibleCount; k++) {
      const sp = camera.worldToScreen(trail[startIdx + k]!.x, trail[startIdx + k]!.y)
      ptsX[k] = sp.x
      ptsY[k] = sp.y
    }

    // Distinct astronomical hierarchy: primary & secondary stand out cleanly over quiet outer arcs
    const baseOpacity =
      (isSelected
        ? 0.92
        : isHovered
          ? 0.80
          : isPrimary
            ? 0.74
            : isSecondary
              ? 0.52
              : 0.26) * alphaScale
    const baseWidth =
      (isSelected ? 1.85 : isHovered ? 1.55 : isPrimary ? 1.48 : isSecondary ? 1.12 : 0.76) *
      zoomWidth

    const bands = 20
    const lastIdx = visibleCount - 1

    for (let band = 0; band < bands; band++) {
      const from = Math.floor((band * lastIdx) / bands)
      const to = Math.floor(((band + 1) * lastIdx) / bands)
      if (to <= from) continue

      const progress = (band + 0.5) / bands
      // Smooth continuous exponential fade from invisible tail to luminous leading head
      const alphaCurve = Math.pow(progress, 1.6)
      const midSample = trail[startIdx + Math.floor((from + to) * 0.5)]!
      const speedMod = Math.min(1.28, 0.88 + midSample.speed / 190)
      const alpha = Math.min(0.95, baseOpacity * alphaCurve * speedMod)
      if (alpha < 0.012) continue

      const width = baseWidth * (0.34 + 0.8 * Math.pow(progress, 1.08))

      ctx.beginPath()

      // Start at exact spline midpoint between (from - 1) and (from) for zero band-boundary kink
      if (from === 0) {
        ctx.moveTo(ptsX[0]!, ptsY[0]!)
      } else {
        ctx.moveTo((ptsX[from - 1]! + ptsX[from]!) * 0.5, (ptsY[from - 1]! + ptsY[from]!) * 0.5)
      }

      for (let s = from; s < to; s++) {
        const nextMidX = (ptsX[s]! + ptsX[s + 1]!) * 0.5
        const nextMidY = (ptsY[s]! + ptsY[s + 1]!) * 0.5
        ctx.quadraticCurveTo(ptsX[s]!, ptsY[s]!, nextMidX, nextMidY)
      }

      // Connect final band seamlessly to the live head position
      if (to === lastIdx) {
        ctx.lineTo(ptsX[lastIdx]!, ptsY[lastIdx]!)
      }

      // Subtle atmospheric aura along leading arc of primary / inspected orbits
      if (progress > 0.42 && (isSelected || isHovered || isPrimary)) {
        ctx.strokeStyle = hexToRgba(body.visual.midColor, alpha * 0.22)
        ctx.lineWidth = width * 2.7
        ctx.stroke()
      }

      ctx.strokeStyle = hexToRgba(body.visual.trailColor, alpha)
      ctx.lineWidth = width
      ctx.stroke()
    }

    // Fine astronomical ephemeris cadence ticks along selected or primary trails
    if ((isSelected || isPrimary) && visibleCount > 28) {
      const tickSpacing = Math.max(22, Math.floor(visibleCount / 8))
      ctx.beginPath()
      for (let k = tickSpacing; k < visibleCount - 8; k += tickSpacing) {
        const dx = ptsX[k]! - ptsX[k - 1]!
        const dy = ptsY[k]! - ptsY[k - 1]!
        const len = Math.hypot(dx, dy)
        if (len < 0.1) continue
        const nx = -dy / len
        const ny = dx / len
        const tickHalf = isSelected ? 3.2 : 2.1
        ctx.moveTo(ptsX[k]! - nx * tickHalf, ptsY[k]! - ny * tickHalf)
        ctx.lineTo(ptsX[k]! + nx * tickHalf, ptsY[k]! + ny * tickHalf)
      }
      ctx.strokeStyle = hexToRgba(body.visual.coreColor, isSelected ? 0.36 : 0.16)
      ctx.lineWidth = 0.72
      ctx.stroke()
    }
  }

  ctx.restore()
}
