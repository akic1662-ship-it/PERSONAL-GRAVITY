import type { CameraController } from '../interaction/cameraController'
import {
  DEFAULT_MOTION_CONFIG,
  createTechnogenicClocks,
  updateTechnogenicClocks,
  type TechnogenicClocks,
} from '../motion/motionConfig'
import type { CelestialBody } from '../../types/universe'
import { hexToRgba } from './fieldRenderer'
import {
  computeTechnogenicDetailLevel,
  renderTechnogenicBodyOverlay,
} from './technogenicOverlayRenderer'

// Reusable scratch clock for static/poster callers that do not supply shared TechnogenicClocks
const FALLBACK_CLOCKS: TechnogenicClocks = createTechnogenicClocks()

/**
 * PERSONAL GRAVITY · Technogenic Celestial Bodies V2 Renderer Entry.
 *
 * When `hasWebGLBodies` is true, PixiJS v8 WebGL2 renders Layers 1–3
 * (CORE, HOLOGRAPHIC DUAL-SHELL, DIGITAL GRID & TOPOGRAPHY) on the GPU,
 * and this pass composites razor-sharp vector Layers 4–6
 * (MECHANICAL RINGS, SIGNAL TELEMETRY, MICRO-SATELLITES).
 *
 * When `hasWebGLBodies` is false (Canvas-only fallback or 1080×1920 PNG posters),
 * all 6 Technogenic layers are rendered cleanly in Canvas 2D with identical visual identity.
 */
export function renderCelestialBody(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  body: CelestialBody,
  timeSec: number,
  reducedMotion = false,
  alphaScale = 1,
  hasWebGLBodies = false,
  sharedClocks?: TechnogenicClocks,
): void {
  if (alphaScale <= 0.005) return

  const pos = camera.worldToScreen(body.position.x, body.position.y)
  const { width, height } = camera.getViewport()
  const zoom = camera.state.zoom
  const screenR = Math.max(5.2, body.radius * zoom)

  // Fast off-screen frustum culling
  const margin = screenR * 3.1
  if (
    pos.x + margin < -20 ||
    pos.x - margin > width + 20 ||
    pos.y + margin < -20 ||
    pos.y - margin > height + 20
  ) {
    return
  }

  const clocks =
    sharedClocks ??
    updateTechnogenicClocks(timeSec, DEFAULT_MOTION_CONFIG, reducedMotion, FALLBACK_CLOCKS)
  const detailLevel = computeTechnogenicDetailLevel(screenR, width < 720)

  renderTechnogenicBodyOverlay(
    ctx,
    {
      id: body.id,
      x: pos.x,
      y: pos.y,
      radius: screenR,
      phase: body.phase,
      luminosity: body.luminosity,
      hierarchyRank: body.hierarchyRank,
      selected: body.selected,
      hovered: body.hovered,
      velocityX: body.velocity.x,
      velocityY: body.velocity.y,
      alphaScale,
      detailLevel,
      renderSphereFallback2D: !hasWebGLBodies,
    },
    clocks,
  )
}

// ============================================================================
// Collision-Free Screen-Space Label Layout Engine (M6.5 Priority 2 · Zero-Jitter)
// ============================================================================

interface ScreenRect {
  x: number
  y: number
  w: number
  h: number
}

interface BodyCircle {
  id: string
  x: number
  y: number
  r: number
}

export interface StableLabelSlot {
  readonly id: string
  readonly relAnchorX: number
  readonly relAnchorY: number
  readonly align: 'left' | 'right'
  readonly visible: boolean
  readonly boxW: number
  readonly boxH: number
}

export interface LabelLayoutCache {
  layoutEpoch: number
  viewportKey: string
  zoomBucket: number
  slots: Map<string, StableLabelSlot>
}

export function createLabelLayoutCache(): LabelLayoutCache {
  return {
    layoutEpoch: -1,
    viewportKey: '',
    zoomBucket: -1,
    slots: new Map(),
  }
}

// 8 deterministic preset observatory bearings around a body
const PRESET_LABEL_BEARINGS: readonly { dx: number; dy: number; align: 'left' | 'right' }[] = [
  { dx: 1.0, dy: -0.62, align: 'left' },
  { dx: 1.0, dy: 0.62, align: 'left' },
  { dx: -1.0, dy: -0.62, align: 'right' },
  { dx: -1.0, dy: 0.62, align: 'right' },
  { dx: 1.18, dy: 0.0, align: 'left' },
  { dx: -1.18, dy: 0.0, align: 'right' },
  { dx: 0.4, dy: -1.2, align: 'left' },
  { dx: 0.4, dy: 1.2, align: 'left' },
]

/**
 * Recompute stable label anchors ONLY when universe layoutEpoch, viewport size,
 * or zoom bucket changes — NEVER during per-frame orbital motion.
 */
function recomputeStableLabelSlots(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  cache: LabelLayoutCache,
  layoutEpoch: number,
  viewportKey: string,
  zoomBucket: number,
): void {
  const { width, height } = camera.getViewport()
  const zoom = camera.state.zoom
  const isCompactViewport = width < 720

  const circles: BodyCircle[] = bodies.map((b) => {
    const p = camera.worldToScreen(b.position.x, b.position.y)
    return { id: b.id, x: p.x, y: p.y, r: Math.max(5, b.radius * zoom) }
  })
  const circleMap = new Map<string, BodyCircle>()
  circles.forEach((c) => circleMap.set(c.id, c))

  // Strictly prioritize primary -> secondary -> minor (never flip based on transient hover)
  const prioritized = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)
  const placedRects: ScreenRect[] = []
  const slots = new Map<string, StableLabelSlot>()

  const padX = isCompactViewport ? 14 : 18
  const topSafe = isCompactViewport ? 94 : 74
  const bottomSafe = isCompactViewport ? height - 86 : height - 78
  const zhLabelFontPrimary = isCompactViewport
    ? '500 11px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    : '500 12px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
  const zhLabelFontNormal = isCompactViewport
    ? '400 10px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    : '400 11px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'

  ctx.save()
  for (let i = 0; i < prioritized.length; i++) {
    const body = prioritized[i]!
    const c = circleMap.get(body.id)
    if (!c) continue

    const isPrimary = body.hierarchyRank === 0
    const labelText = body.nameZh
    ctx.font = isPrimary ? zhLabelFontPrimary : zhLabelFontNormal
    const textW = ctx.measureText(labelText).width
    const boxW = Math.max(46, textW + 14)
    const boxH = isPrimary ? 28 : 17

    // Deterministic preferred starting bearing per body so each body owns a natural quadrant
    const preferredStart = (body.hierarchyRank * 3 + (body.position.x >= 0 ? 0 : 2)) % PRESET_LABEL_BEARINGS.length
    const baseGap = c.r * 1.52 + (isPrimary ? (isCompactViewport ? 16 : 22) : (isCompactViewport ? 12 : 16))

    let bestSlot: StableLabelSlot | null = null
    let bestRect: ScreenRect | null = null
    let bestScore = Infinity

    for (let tier = 0; tier < 2; tier++) {
      const dist = baseGap + tier * (isCompactViewport ? 18 : 24)
      for (let step = 0; step < PRESET_LABEL_BEARINGS.length; step++) {
        const dIdx = (preferredStart + step) % PRESET_LABEL_BEARINGS.length
        const dir = PRESET_LABEL_BEARINGS[dIdx]!
        const len = Math.hypot(dir.dx, dir.dy)
        const relAnchorX = (dir.dx / len) * dist
        const relAnchorY = (dir.dy / len) * dist

        const anchorX = c.x + relAnchorX
        const anchorY = c.y + relAnchorY
        const rx = dir.align === 'left' ? anchorX : anchorX - boxW
        const ry = anchorY - boxH * 0.5
        const rect: ScreenRect = { x: rx, y: ry, w: boxW, h: boxH }

        let score = tier * 38 + step * 4

        if (rx < padX) score += (padX - rx) * 14
        if (rx + boxW > width - padX) score += (rx + boxW - (width - padX)) * 14
        if (ry < topSafe) score += (topSafe - ry) * 14
        if (ry + boxH > bottomSafe) score += (ry + boxH - bottomSafe) * 14

        for (let p = 0; p < placedRects.length; p++) {
          const overlap = rectOverlapArea(rect, placedRects[p]!, isCompactViewport ? 6 : 10)
          if (overlap > 0) score += 1000 + overlap * 3
        }

        for (let bIdx = 0; bIdx < circles.length; bIdx++) {
          const other = circles[bIdx]!
          const clearance = other.r + (other.id === body.id ? 6 : 12)
          const pen = rectCircleOverlap(rect, other.x, other.y, clearance)
          if (pen > 0) score += 700 + pen * 18
        }

        if (score < bestScore) {
          bestScore = score
          bestRect = rect
          bestSlot = {
            id: body.id,
            relAnchorX,
            relAnchorY,
            align: dir.align,
            visible: true,
            boxW,
            boxH,
          }
        }
      }
      if (bestScore < 30) break
    }

    if (!bestSlot || !bestRect) continue

    // On crowded layouts, cleanly hide low-priority conflicting labels instead of jittering
    const hideBecauseCrowded =
      bestScore >= 950 && body.hierarchyRank >= (isCompactViewport ? 2 : 4)
    const finalSlot: StableLabelSlot = hideBecauseCrowded
      ? { ...bestSlot, visible: false }
      : bestSlot

    slots.set(body.id, finalSlot)
    if (finalSlot.visible) {
      placedRects.push(bestRect)
    }
  }
  ctx.restore()

  cache.layoutEpoch = layoutEpoch
  cache.viewportKey = viewportKey
  cache.zoomBucket = zoomBucket
  cache.slots = slots
}

/**
 * M6.5 Priority 2 · Zero-Jitter Celestial Label Renderer.
 * Uses cached fixed relative offsets anchored to each body with fine scientific leader lines.
 * Strictly never re-runs collision flipping per frame during orbital motion.
 */
export function renderBodyLabels(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  showLabels: boolean,
  cache: LabelLayoutCache,
  layoutEpoch: number,
  alphaScale = 1,
): void {
  if (alphaScale <= 0.005) return

  const { width, height } = camera.getViewport()
  const zoom = camera.state.zoom
  const isCompactViewport = width < 720
  const viewportKey = `${Math.round(width)}x${Math.round(height)}`
  const zoomBucket = Math.round(zoom * 5)

  // Recompute preset anchors ONLY on init/structure change, resize, or meaningful zoom bucket change
  if (
    cache.layoutEpoch !== layoutEpoch ||
    cache.viewportKey !== viewportKey ||
    cache.zoomBucket !== zoomBucket ||
    cache.slots.size !== bodies.length
  ) {
    recomputeStableLabelSlots(ctx, camera, bodies, cache, layoutEpoch, viewportKey, zoomBucket)
  }

  ctx.save()
  ctx.globalAlpha = Math.max(0, Math.min(1, alphaScale))

  const zhFontPrimary = isCompactViewport
    ? '500 13px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    : '500 14.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
  const zhFontSecondary = isCompactViewport
    ? '500 11.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    : '500 12.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
  const zhFontPeripheral = isCompactViewport
    ? '400 10.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
    : '400 11.5px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'

  const anySelected = bodies.some((b) => b.selected)
  const isZoomFar = zoom < 0.56
  const isZoomNear = zoom >= 1.25

  for (let i = 0; i < bodies.length; i++) {
    const body = bodies[i]!
    const isActive = body.selected || body.hovered
    if (!showLabels && !isActive) continue

    const isPrimary = body.hierarchyRank === 0
    const isSecondary = body.hierarchyRank === 1 || body.hierarchyRank === 2
    // Zoom LOD: far view keeps only key anchors + active body to preserve negative space
    if (isZoomFar && !isPrimary && !isSecondary && !isActive) continue

    const slot = cache.slots.get(body.id)
    if (!slot) continue
    if (!slot.visible && !isActive) continue

    const pos = camera.worldToScreen(body.position.x, body.position.y)
    if (pos.x < -90 || pos.x > width + 90 || pos.y < -90 || pos.y > height + 90) continue

    const screenR = Math.max(5, body.radius * zoom)
    const focusDim = anySelected && !isActive ? 0.32 : 1
    const labelText = body.nameZh
    const showSub = isPrimary || isSecondary || isActive || isZoomNear
    const showAux = isActive || isZoomNear

    const anchorX = pos.x + slot.relAnchorX
    const anchorY = pos.y + slot.relAnchorY
    const dx = slot.relAnchorX
    const dy = slot.relAnchorY
    const dist = Math.hypot(dx, dy)
    const shoulder = slot.align === 'left' ? 10 : -10

    // Astronomical cartography leader hairline with angled stem + horizontal shoulder
    if (dist > screenR + 4) {
      const startX = pos.x + (dx / dist) * (screenR + 4)
      const startY = pos.y + (dy / dist) * (screenR + 4)
      const elbowX = slot.align === 'left' ? anchorX - 12 : anchorX + 12
      const endX = slot.align === 'left' ? anchorX - 2 : anchorX + 2
      const lineBaseAlpha = isActive ? 0.68 : isPrimary ? 0.36 : isSecondary ? 0.24 : 0.14
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.lineTo(elbowX, anchorY)
      ctx.lineTo(endX, anchorY)
      ctx.strokeStyle = hexToRgba(body.visual.coreColor, lineBaseAlpha * focusDim)
      ctx.lineWidth = isActive ? 0.85 : 0.6
      ctx.stroke()

      // Subtle anchor dot at rim origin
      ctx.fillStyle = hexToRgba(
        body.visual.coreColor,
        (isActive ? 0.88 : isPrimary ? 0.48 : 0.26) * focusDim,
      )
      ctx.beginPath()
      ctx.arc(startX, startY, isActive ? 1.7 : 1.2, 0, Math.PI * 2)
      ctx.fill()
    }

    const textX = slot.align === 'left' ? anchorX + 4 : anchorX - 4

    // Lightweight spatial annotation accent bar when selected (no boxy card)
    if (body.selected) {
      const barX = textX - (slot.align === 'left' ? 5 : -5)
      ctx.strokeStyle = hexToRgba(body.visual.coreColor, 0.78)
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(barX, anchorY - 8)
      ctx.lineTo(barX, anchorY + (showAux ? 26 : 14))
      ctx.stroke()
    }

    ctx.textAlign = slot.align
    ctx.textBaseline = 'middle'
    ctx.font = isActive || isPrimary ? zhFontPrimary : isSecondary ? zhFontSecondary : zhFontPeripheral
    const textBaseAlpha = isActive ? 0.98 : isPrimary ? 0.94 : isSecondary ? 0.78 : 0.56
    ctx.fillStyle = isActive
      ? hexToRgba(body.visual.coreColor, textBaseAlpha * focusDim)
      : `rgba(244, 241, 234, ${(textBaseAlpha * focusDim).toFixed(3)})`
    ctx.fillText(labelText, textX, anchorY)

    if (showSub) {
      ctx.font = '400 9.5px "IBM Plex Mono", monospace'
      ctx.fillStyle = `rgba(156, 170, 194, ${((isActive ? 0.84 : 0.66) * focusDim).toFixed(3)})`
      ctx.fillText(`${body.displayCode} · ${body.nameEn.toUpperCase()}`, textX, anchorY + 14)
    }

    if (showAux) {
      const spd = Math.hypot(body.velocity.x, body.velocity.y)
      ctx.font = '400 9px "IBM Plex Mono", monospace'
      ctx.fillStyle = `rgba(136, 152, 178, ${((isActive ? 0.72 : 0.50) * focusDim).toFixed(3)})`
      ctx.fillText(
        `M ${body.mass.toFixed(0)} · V ${spd.toFixed(1)}`,
        textX + (shoulder * 0),
        anchorY + (showSub ? 26 : 14),
      )
    }
  }

  ctx.restore()
}

function rectOverlapArea(a: ScreenRect, b: ScreenRect, margin: number): number {
  const ox = Math.min(a.x + a.w + margin, b.x + b.w + margin) - Math.max(a.x - margin, b.x - margin)
  if (ox <= 0) return 0
  const oy = Math.min(a.y + a.h + margin, b.y + b.h + margin) - Math.max(a.y - margin, b.y - margin)
  if (oy <= 0) return 0
  return ox * oy
}

function rectCircleOverlap(r: ScreenRect, cx: number, cy: number, radius: number): number {
  const closestX = Math.max(r.x, Math.min(cx, r.x + r.w))
  const closestY = Math.max(r.y, Math.min(cy, r.y + r.h))
  const dist = Math.hypot(cx - closestX, cy - closestY)
  return dist < radius ? radius - dist : 0
}
