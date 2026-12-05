import { BODY_FOR_PULL } from '../../data/assetSlots'
import { atlasVisualProfile } from '../../engines/atlas/visual'
import type { V4PortraitResult } from '../../engines/atlas/portraitEngine'
import { GRAVITY_DEFINITIONS_V4 } from '../../data/gravityDefinitionsV4'
import { COSMIC_SIGNATURE_COPY_V4 } from '../../data/cosmicSignatureCopyV4'
import { findPersonalTrack, personalTracks } from '../../data/personalLyricLibrary'
import { bindPortraitV4ToUniverse, presentV4UniverseBodies } from '../profile/universeBindingV4'
import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import { generateUniverse } from '../generator/universeGenerator'
import type { CelestialBody, CelestialBodyId } from '../../types/universe'
import { createSeededRandom } from '../generator/seedRandom'
import { CameraController } from '../interaction/cameraController'
import { computeAccelerations } from '../physics/gravity'
import { stepVelocityVerlet } from '../physics/integrator'
import { hexToRgba } from './fieldRenderer'

// Base 3:4 vertical editorial poster dimensions (expands dynamically if full report is long)
export const POSTER_WIDTH = 1200
export const POSTER_HEIGHT = 1600
const FONT_READY_TIMEOUT_MS = 1800

// ============================================================================
// MODULAR FONT & SOUL PALETTE SYSTEM
// ============================================================================

const FONT_SANS = '"Space Grotesk", -apple-system, BlinkMacSystemFont, sans-serif'
const FONT_EN_SERIF = '"Instrument Serif", Georgia, "Times New Roman", serif'
const FONT_SCRIPT = '"Italianno", "Ballet", "Instrument Serif", cursive'
const FONT_ZH_SERIF = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif'

const BRAND_CREAM = '#F3EDE2'
const BRAND_SECONDARY = 'rgba(243, 237, 226, 0.74)'
const BRAND_MUTED = 'rgba(243, 237, 226, 0.46)'
const BRAND_HAIRLINE = 'rgba(243, 237, 226, 0.14)'
const BRAND_GOLD = '#DFC496'

interface SoulPalette {
  canvasBg: string
  nebulaMid: string
  particleAccent: string
  secondaryAccent: string
}

const SOUL_PALETTE_BY_PULL: Record<V4PortraitResult['primaryPull'], SoulPalette> = {
  AU: {
    canvasBg: '#101524',
    nebulaMid: '#4B688E',
    particleAccent: '#9CB6D4',
    secondaryAccent: '#DFC496',
  },
  CO: {
    canvasBg: '#171122',
    nebulaMid: '#825978',
    particleAccent: '#D6AAB8',
    secondaryAccent: '#DFC496',
  },
  MA: {
    canvasBg: '#141320',
    nebulaMid: '#58507A',
    particleAccent: '#DFC496',
    secondaryAccent: '#C99364',
  },
  SE: {
    canvasBg: '#15131E',
    nebulaMid: '#746E8A',
    particleAccent: '#D2CCDC',
    secondaryAccent: '#F3EDE2',
  },
  EX: {
    canvasBg: '#0F1624',
    nebulaMid: '#4F778B',
    particleAccent: '#B2A6CE',
    secondaryAccent: '#DFC496',
  },
  RE: {
    canvasBg: '#181221',
    nebulaMid: '#916578',
    particleAccent: '#E6C7BA',
    secondaryAccent: '#F5EFE6',
  },
  CT: {
    canvasBg: '#111626',
    nebulaMid: '#696D96',
    particleAccent: '#DCB3B6',
    secondaryAccent: '#DFC496',
  },
}

const POSTER_BODY_PASTEL: Record<CelestialBodyId, string> = {
  AU: '#9CB6D4',
  CO: '#D6AAB8',
  CR: '#C99364',
  AC: '#DFC496',
  SE: '#B6B0C8',
  EX: '#8BB2C4',
  ME: '#DCB3B6',
}

const SIGNATURE_INDEX_TAG: Record<string, string> = {
  one_true_center: 'NO. 01 · SINGULARITY',
  double_gravity: 'NO. 02 · BINARY',
  many_body_theory: 'NO. 03 · CONSTELLATION',
  deep_well: 'NO. 04 · VORTEX',
  off_axis: 'NO. 05 · ECCENTRIC',
  spiral_field: 'NO. 06 · SPIRAL',
  deep_drift: 'NO. 07 · DRIFT',
  chaotic_attractor: 'NO. 08 · ATTRACTOR',
}

// ============================================================================
// KINSOKU TEXT WRAPPING & FONT LOADING
// ============================================================================

const LINE_START_FORBIDDEN = /^[，。、；：！？》」”）】…—·,.;:!?]/
const LINE_END_FORBIDDEN = /^[《「“（【]/

export function wrapTextLinesWithKinsoku(
  measureWidth: (s: string) => number,
  text: string,
  maxWidth: number,
): string[] {
  const chars = Array.from(text)
  const lines: string[] = []
  let current = ''

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!
    const candidate = current + ch
    if (measureWidth(candidate) <= maxWidth || current.length === 0) {
      current = candidate
      continue
    }

    if (LINE_START_FORBIDDEN.test(ch)) {
      const curChars = Array.from(current)
      if (curChars.length >= 2) {
        const pulled = curChars.pop()!
        lines.push(curChars.join(''))
        current = pulled + ch
      } else {
        lines.push(current + ch)
        current = ''
      }
    } else if (/[A-Za-z0-9'’-]/.test(ch)) {
      // Backtrack to last space so English words never split mid-word
      const lastSpace = current.lastIndexOf(' ')
      if (lastSpace > 0) {
        lines.push(current.slice(0, lastSpace))
        current = current.slice(lastSpace + 1) + ch
      } else {
        lines.push(current)
        current = ch
      }
    } else {
      const curChars = Array.from(current)
      if (curChars.length >= 2 && LINE_END_FORBIDDEN.test(curChars[curChars.length - 1]!)) {
        const opening = curChars.pop()!
        lines.push(curChars.join(''))
        current = opening + ch
      } else {
        lines.push(current)
        current = ch === ' ' ? '' : ch
      }
    }
  }

  if (current.length > 0) {
    lines.push(current)
  }
  return lines
}

export async function waitForFontsWithTimeout(timeoutMs = FONT_READY_TIMEOUT_MS): Promise<boolean> {
  if (typeof document === 'undefined' || !document.fonts?.ready) {
    return false
  }
  try {
    const loaded = await Promise.race<boolean>([
      document.fonts.ready.then(() => true),
      new Promise<boolean>((resolve) => {
        window.setTimeout(() => resolve(false), timeoutMs)
      }),
    ])
    return loaded
  } catch {
    return false
  }
}

// ============================================================================
// COLLISION-FREE EDITORIAL LABELS FOR POSTER BODIES
// ============================================================================

interface Box2D {
  x: number
  y: number
  w: number
  h: number
}

interface CircleObstacle {
  x: number
  y: number
  r: number
}

function boxesOverlap(a: Box2D, b: Box2D, pad = 8): boolean {
  return !(
    a.x + a.w + pad <= b.x ||
    b.x + b.w + pad <= a.x ||
    a.y + a.h + pad <= b.y ||
    b.y + b.h + pad <= a.y
  )
}

function boxHitsCircle(box: Box2D, circle: CircleObstacle): boolean {
  const closestX = Math.max(box.x, Math.min(circle.x, box.x + box.w))
  const closestY = Math.max(box.y, Math.min(circle.y, box.y + box.h))
  const dx = circle.x - closestX
  const dy = circle.y - closestY
  return dx * dx + dy * dy < circle.r * circle.r
}

function renderPosterBodyLabels(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  boxW: number,
  boxH: number,
): void {
  const zoom = camera.state.zoom
  const ordered = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)

  const bodyObstacles: CircleObstacle[] = ordered.map((body) => {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const visualR = Math.max(10, body.radius * zoom)
    return {
      x: pos.x,
      y: pos.y,
      r: visualR + (body.hierarchyRank === 0 ? 24 : 14),
    }
  })

  const placedBoxes: Box2D[] = []
  const marginX = 54
  const marginY = 38

  ctx.save()
  ctx.textBaseline = 'middle'

  for (const body of ordered) {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const isPrimary = body.hierarchyRank === 0
    const isSecondary = body.hierarchyRank <= 2
    const fontSize = isPrimary ? 19 : isSecondary ? 15 : 13.5
    ctx.font = `${isPrimary ? 500 : 400} ${fontSize}px ${FONT_ZH_SERIF}`

    const label = body.nameZh
    const textW = ctx.measureText(label).width
    const textH = fontSize + 4
    const visualR = Math.max(10, body.radius * zoom)
    const radialGap = visualR + (isPrimary ? 34 : 26)

    const angles = [
      -Math.PI / 4,
      Math.PI / 4,
      -Math.PI * 0.75,
      Math.PI * 0.75,
      0,
      Math.PI,
      -Math.PI / 2,
      Math.PI / 2,
    ]
    const radialMultipliers = [1.08, 1.44, 1.85]

    let bestAnchorX = pos.x + radialGap
    let bestAnchorY = pos.y
    let bestAlign: CanvasTextAlign = 'left'
    let bestBox: Box2D | null = null
    let bestScore = Infinity

    for (const mul of radialMultipliers) {
      const dist = radialGap * mul
      for (const ang of angles) {
        const ax = pos.x + Math.cos(ang) * dist
        const ay = pos.y + Math.sin(ang) * dist
        const align: CanvasTextAlign =
          Math.cos(ang) < -0.25 ? 'right' : Math.cos(ang) > 0.25 ? 'left' : 'center'
        const bx = align === 'left' ? ax : align === 'right' ? ax - textW : ax - textW * 0.5
        const by = ay - textH * 0.5

        if (
          bx < marginX ||
          bx + textW > boxW - marginX ||
          by < marginY ||
          by + textH > boxH - marginY
        ) {
          continue
        }

        // Keep lower-left lyric sanctuary clear
        if (bx < 520 && by > boxH - 185) {
          continue
        }

        const candidate: Box2D = { x: bx, y: by, w: textW, h: textH }
        let penalty = (mul - 1.0) * 28
        for (const obs of bodyObstacles) {
          if (boxHitsCircle(candidate, obs)) penalty += 1400
        }
        for (const placed of placedBoxes) {
          if (boxesOverlap(candidate, placed, 10)) penalty += 1100
        }

        if (penalty < bestScore) {
          bestScore = penalty
          bestAnchorX = ax
          bestAnchorY = ay
          bestAlign = align
          bestBox = candidate
          if (penalty === 0) break
        }
      }
      if (bestScore === 0) break
    }

    if (!bestBox || bestScore >= 1000) continue
    placedBoxes.push(bestBox)

    const dx = bestAnchorX - pos.x
    const dy = bestAnchorY - pos.y
    const dist = Math.hypot(dx, dy)
    if (dist > visualR + 14) {
      const startX = pos.x + (dx / dist) * (visualR + 10)
      const startY = pos.y + (dy / dist) * (visualR + 10)
      const endX = bestAlign === 'left' ? bestAnchorX - 6 : bestAlign === 'right' ? bestAnchorX + 6 : bestAnchorX
      const grad = ctx.createLinearGradient(startX, startY, endX, bestAnchorY)
      grad.addColorStop(0, 'rgba(243, 237, 226, 0)')
      grad.addColorStop(1, isPrimary ? 'rgba(223, 196, 150, 0.42)' : 'rgba(243, 237, 226, 0.16)')
      ctx.strokeStyle = grad
      ctx.lineWidth = 0.75
      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.lineTo(endX, bestAnchorY)
      ctx.stroke()
    }

    ctx.textAlign = bestAlign
    ctx.shadowColor = 'rgba(10, 12, 22, 0.88)'
    ctx.shadowBlur = 9
    ctx.fillStyle = isPrimary ? BRAND_CREAM : 'rgba(243, 237, 226, 0.60)'
    ctx.fillText(label, bestAnchorX, bestAnchorY)
    ctx.shadowBlur = 0
  }

  ctx.restore()
}

// ============================================================================
// FRAMELESS DREAMY POINTILLIST COSMOS ARTWORK (8 SIGNATURE TOPOLOGIES)
// ============================================================================

function renderDreamyPosterCosmos(
  ctx: CanvasRenderingContext2D,
  artX: number,
  artY: number,
  artW: number,
  artH: number,
  bodies: readonly CelestialBody[],
  camera: CameraController,
  cosmicId: string,
  signatureId: string,
  palette: SoulPalette,
): void {
  const rng = createSeededRandom(`${cosmicId}-${signatureId}-poster-art`)
  const zoom = camera.state.zoom
  const primary = bodies.find((b) => b.hierarchyRank === 0) ?? bodies[0]!
  const secondary = bodies.find((b) => b.hierarchyRank === 1) ?? bodies[1] ?? primary
  const pScreen = camera.worldToScreen(primary.position.x, primary.position.y)
  const sScreen = camera.worldToScreen(secondary.position.x, secondary.position.y)

  ctx.save()
  ctx.translate(artX, artY)

  // 1. Multi-layered Watercolor / Pastel Nebula Washes
  ctx.save()
  ctx.globalCompositeOperation = 'screen'

  const nebulaPuffs: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [
    { x: artW * 0.56, y: artH * 0.48, r: artW * 0.54, color: '#2A2F4F', alpha: 0.42 },
    { x: artW * 0.74, y: artH * 0.26, r: artW * 0.40, color: '#3D5B7A', alpha: 0.24 },
    { x: artW * 0.28, y: artH * 0.62, r: artW * 0.38, color: '#6D4B66', alpha: 0.22 },
    { x: pScreen.x, y: pScreen.y, r: artW * 0.46, color: palette.nebulaMid, alpha: 0.38 },
    { x: pScreen.x + 65, y: pScreen.y - 45, r: artW * 0.32, color: '#A67D52', alpha: 0.16 },
    { x: sScreen.x, y: sScreen.y, r: artW * 0.30, color: palette.particleAccent, alpha: 0.18 },
  ]

  if (signatureId === 'double_gravity') {
    const mx = (pScreen.x + sScreen.x) * 0.5
    const my = (pScreen.y + sScreen.y) * 0.5
    nebulaPuffs.push({ x: mx, y: my, r: artW * 0.38, color: palette.particleAccent, alpha: 0.24 })
  } else if (signatureId === 'spiral_field' || signatureId === 'deep_well') {
    nebulaPuffs.push({ x: artW * 0.56, y: artH * 0.44, r: artW * 0.52, color: palette.nebulaMid, alpha: 0.26 })
  } else if (signatureId === 'off_axis') {
    nebulaPuffs.push({ x: artW * 0.74, y: artH * 0.32, r: artW * 0.30, color: palette.particleAccent, alpha: 0.18 })
  }

  for (const puff of nebulaPuffs) {
    const g = ctx.createRadialGradient(puff.x, puff.y, 0, puff.x, puff.y, puff.r)
    g.addColorStop(0, hexToRgba(puff.color, puff.alpha))
    g.addColorStop(0.42, hexToRgba(puff.color, puff.alpha * 0.46))
    g.addColorStop(0.75, hexToRgba(puff.color, puff.alpha * 0.14))
    g.addColorStop(1, hexToRgba(puff.color, 0))
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2)
    ctx.fill()
  }

  // 2. Signature-specific Pointillist Stardust Field (3,600 painterly dabs)
  const particleCount = 3600
  const centerX = pScreen.x
  const centerY = pScreen.y

  for (let i = 0; i < particleCount; i++) {
    let px = 0
    let py = 0
    let size = rng.range(0.6, 2.3)
    let alpha = rng.range(0.11, 0.56)
    let color = palette.particleAccent

    const role = rng.next()

    if (signatureId === 'one_true_center') {
      if (role < 0.65) {
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.32) * artW * 0.46
        const ell = 0.78 + 0.18 * Math.sin(ang * 2 + 0.6)
        px = centerX + Math.cos(ang) * rad
        py = centerY + Math.sin(ang) * rad * ell
        color = rad < 130 ? BRAND_GOLD : rng.chance(0.55) ? palette.particleAccent : BRAND_CREAM
        alpha *= Math.max(0.14, 1 - rad / (artW * 0.50))
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.4) * 112
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = host.hierarchyRank === 0 ? BRAND_GOLD : POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'double_gravity') {
      if (role < 0.45) {
        const t = rng.next()
        const dx = sScreen.x - pScreen.x
        const dy = sScreen.y - pScreen.y
        const dist = Math.hypot(dx, dy) || 1
        const nx = -dy / dist
        const ny = dx / dist
        const curve = Math.sin(t * Math.PI) * rng.range(-66, 66)
        const spread = (1 - Math.abs(t - 0.5) * 1.1) * 64 + 18
        px = pScreen.x * (1 - t) + sScreen.x * t + nx * curve + rng.range(-spread, spread)
        py = pScreen.y * (1 - t) + sScreen.y * t + ny * curve + rng.range(-spread, spread)
        color = t < 0.35 ? BRAND_GOLD : palette.particleAccent
      } else {
        const host = rng.chance(0.5) ? primary : secondary
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.3) * 220
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad * 0.85
        color = host.hierarchyRank === 0 ? BRAND_GOLD : POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'spiral_field') {
      if (role < 0.78) {
        const arm = i % 3
        const u = Math.pow(rng.next(), 0.75)
        const rad = 20 + u * artW * 0.48
        const theta = arm * ((Math.PI * 2) / 3) + u * 3.85 - 0.42 + rng.range(-0.44, 0.44) * (0.4 + u * 0.85)
        const rx = Math.cos(theta) * rad
        const ry = Math.sin(theta) * rad * 0.76
        px = artW * 0.52 + (rx * 0.97 - ry * -0.24)
        py = artH * 0.48 + (rx * -0.24 + ry * 0.97)
        color = u < 0.24 ? BRAND_GOLD : rng.chance(0.55) ? palette.particleAccent : palette.nebulaMid
        size *= 0.8 + (1 - u) * 0.65
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.4) * 90
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'deep_well') {
      const u = Math.pow(rng.next(), 1.25)
      const rad = 14 + u * artW * 0.46
      const theta = rng.range(0, Math.PI * 2) + (1 - u) * 3.8
      px = centerX + Math.cos(theta) * rad
      py = centerY + Math.sin(theta) * rad * 0.82
      color = u < 0.28 ? BRAND_GOLD : u < 0.65 ? palette.particleAccent : palette.nebulaMid
      alpha *= 0.45 + (1 - u) * 0.75
    } else if (signatureId === 'off_axis') {
      if (role < 0.62) {
        const tilt = -0.46
        const along = rng.range(-artW * 0.40, artW * 0.40)
        const across = rng.range(-78, 78) * (1 - Math.abs(along) / (artW * 0.48))
        px = centerX + along * Math.cos(tilt) - across * Math.sin(tilt)
        py = centerY + along * Math.sin(tilt) + across * Math.cos(tilt)
        color = Math.abs(along) < 120 ? BRAND_GOLD : palette.particleAccent
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.3) * 102
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'deep_drift') {
      if (role < 0.55) {
        const t = rng.next()
        px = artW * (0.10 + t * 0.80) + rng.range(-42, 42)
        py = artH * 0.5 + Math.sin(t * Math.PI * 1.6 + 0.4) * 140 + rng.range(-66, 66)
        color = t > 0.35 && t < 0.65 ? BRAND_GOLD : palette.particleAccent
        alpha *= 0.78
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.3) * 95
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'chaotic_attractor') {
      const t = rng.range(-Math.PI, Math.PI)
      const wing = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5)
      const scale = artW * 0.102
      const jitter = rng.range(-28, 28)
      px = artW * 0.52 + Math.sin(t) * wing * scale + jitter
      py = artH * 0.50 - Math.cos(t) * wing * scale * 0.84 + rng.range(-24, 24)
      color = Math.abs(t) < 0.8 ? BRAND_GOLD : rng.chance(0.55) ? palette.particleAccent : palette.nebulaMid
    } else {
      const host = bodies[i % bodies.length]!
      const hs = camera.worldToScreen(host.position.x, host.position.y)
      if (role < 0.68) {
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.35) * (host.hierarchyRank === 0 ? 210 : 128)
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = host.hierarchyRank === 0 ? BRAND_GOLD : POSTER_BODY_PASTEL[host.id]
      } else {
        const nextHost = bodies[(i + 1) % bodies.length]!
        const ns = camera.worldToScreen(nextHost.position.x, nextHost.position.y)
        const t = rng.next()
        px = hs.x * (1 - t) + ns.x * t + rng.range(-24, 24)
        py = hs.y * (1 - t) + ns.y * t + rng.range(-24, 24)
        color = palette.particleAccent
        alpha *= 0.65
      }
    }

    const edgeX = Math.abs(px - artW * 0.5) / (artW * 0.49)
    const edgeY = Math.abs(py - artH * 0.5) / (artH * 0.47)
    const edgeMask = Math.max(0, 1 - Math.pow(Math.max(edgeX, edgeY), 2.8))
    if (edgeMask <= 0.02) continue

    ctx.fillStyle = hexToRgba(color, alpha * edgeMask)
    ctx.beginPath()
    ctx.arc(px, py, size, 0, Math.PI * 2)
    ctx.fill()
  }

  // 3. Gossamer Silk Trails
  for (const body of bodies) {
    if (body.trail.length < 4) continue
    const isPrimary = body.hierarchyRank === 0
    const color = isPrimary ? BRAND_GOLD : POSTER_BODY_PASTEL[body.id]
    const len = body.trail.length
    ctx.lineCap = 'round'
    for (let k = 1; k < len; k += 2) {
      const p0 = camera.worldToScreen(body.trail[k - 1]!.x, body.trail[k - 1]!.y)
      const p1 = camera.worldToScreen(body.trail[k]!.x, body.trail[k]!.y)
      const prog = k / len
      ctx.strokeStyle = hexToRgba(color, prog * (isPrimary ? 0.34 : 0.16))
      ctx.lineWidth = (isPrimary ? 1.8 : 1.0) * (0.4 + prog * 0.8)
      ctx.beginPath()
      ctx.moveTo(p0.x, p0.y)
      ctx.lineTo(p1.x, p1.y)
      ctx.stroke()
    }
  }

  // 4. All 7 Gravitational Bodies
  const drawOrder = [...bodies].sort((a, b) => a.mass - b.mass)
  for (const body of drawOrder) {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const isPrimary = body.hierarchyRank === 0
    const baseR = Math.max(8, body.radius * zoom * (isPrimary ? 1.18 : 0.92))
    const tint = isPrimary ? BRAND_GOLD : POSTER_BODY_PASTEL[body.id]

    const auraR = baseR * (isPrimary ? 4.4 : 3.2)
    const aura = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, auraR)
    aura.addColorStop(0, hexToRgba(tint, isPrimary ? 0.56 : 0.36))
    aura.addColorStop(0.35, hexToRgba(palette.nebulaMid, isPrimary ? 0.28 : 0.16))
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, auraR, 0, Math.PI * 2)
    ctx.fill()

    const core = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, baseR * 1.15)
    core.addColorStop(0, BRAND_CREAM)
    core.addColorStop(0.28, isPrimary ? BRAND_GOLD : tint)
    core.addColorStop(0.7, hexToRgba(tint, 0.45))
    core.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = core
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, baseR * 1.15, 0, Math.PI * 2)
    ctx.fill()

    if (body.hierarchyRank <= 2) {
      const glintLen = baseR * (isPrimary ? 2.5 : 1.7)
      const glintGradH = ctx.createLinearGradient(pos.x - glintLen, pos.y, pos.x + glintLen, pos.y)
      glintGradH.addColorStop(0, 'rgba(243, 237, 226, 0)')
      glintGradH.addColorStop(0.5, hexToRgba(BRAND_CREAM, isPrimary ? 0.72 : 0.40))
      glintGradH.addColorStop(1, 'rgba(243, 237, 226, 0)')
      ctx.strokeStyle = glintGradH
      ctx.lineWidth = isPrimary ? 1.2 : 0.8
      ctx.beginPath()
      ctx.moveTo(pos.x - glintLen, pos.y)
      ctx.lineTo(pos.x + glintLen, pos.y)
      ctx.stroke()

      const glintGradV = ctx.createLinearGradient(pos.x, pos.y - glintLen, pos.x, pos.y + glintLen)
      glintGradV.addColorStop(0, 'rgba(243, 237, 226, 0)')
      glintGradV.addColorStop(0.5, hexToRgba(BRAND_CREAM, isPrimary ? 0.72 : 0.40))
      glintGradV.addColorStop(1, 'rgba(243, 237, 226, 0)')
      ctx.strokeStyle = glintGradV
      ctx.beginPath()
      ctx.moveTo(pos.x, pos.y - glintLen)
      ctx.lineTo(pos.x, pos.y + glintLen)
      ctx.stroke()
    }
  }

  ctx.restore() // end screen blend

  renderPosterBodyLabels(ctx, camera, bodies, artW, artH)
  ctx.restore()
}

// ============================================================================
// COTTON RAG PAPER GRAIN OVERLAY
// ============================================================================

function applyCottonPaperGrain(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const tileSize = 180
  const tile = document.createElement('canvas')
  tile.width = tileSize
  tile.height = tileSize
  const tctx = tile.getContext('2d')
  if (!tctx) return

  const img = tctx.createImageData(tileSize, tileSize)
  const d = img.data
  let seed = 1337
  const nextRand = () => {
    seed = (seed * 16807) % 2147483647
    return (seed - 1) / 2147483646
  }

  for (let i = 0; i < d.length; i += 4) {
    const n = nextRand()
    const v = n > 0.5 ? 243 : 16
    d[i] = v
    d[i + 1] = v
    d[i + 2] = v
    d[i + 3] = Math.round(nextRand() * 11)
  }
  tctx.putImageData(img, 0, 0)

  const pattern = ctx.createPattern(tile, 'repeat')
  if (!pattern) return
  ctx.save()
  ctx.fillStyle = pattern
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

// ============================================================================
// DATA ADAPTER & DYNAMIC EDITORIAL LAYOUT ENGINE
// ============================================================================

export type PosterSource = { kind: 'atlas'; result: V4PortraitResult }

interface PosterPull {
  role: string
  code: V4PortraitResult['primaryPull']
  dimId: CelestialBodyId
  label: { nameZh: string; nameEn: string }
  scorePct: number | null
}

function posterContent(source: PosterSource) {
  const { result } = source
  const visual = atlasVisualProfile(result)
  const bound = bindPortraitV4ToUniverse(visual)
  const generated = generateUniverse(bound.simulationParams, bound.gravityProfileInput)
  presentV4UniverseBodies(generated.bodies, visual)
  const copy = COSMIC_SIGNATURE_COPY_V4[result.cosmicSignature]

  const pullCards: PosterPull[] = [result.primaryPull, result.secondaryPull, result.thirdPull].map(
    (pull, index) => ({
      role: ['PRIMARY PULL', 'SECONDARY PULL', 'THIRD PULL'][index]!,
      code: pull,
      dimId: BODY_FOR_PULL[pull],
      label: {
        nameZh: GRAVITY_DEFINITIONS_V4[pull].name,
        nameEn: GRAVITY_DEFINITIONS_V4[pull].english,
      },
      scorePct: result.gravityProfile[pull],
    }),
  )

  const allSevenPulls = (Object.keys(GRAVITY_DEFINITIONS_V4) as V4PortraitResult['primaryPull'][])
    .map((code) => ({
      code,
      nameZh: GRAVITY_DEFINITIONS_V4[code].name,
      pct: result.gravityProfile[code] ?? 0,
      dimId: BODY_FOR_PULL[code],
    }))
    .sort((a, b) => b.pct - a.pct)

  const track =
    findPersonalTrack(result.cosmicSignature, result.selectedLyricId) ??
    personalTracks(result.cosmicSignature)[0] ??
    null

  const narrativeModules = result.portraitModules.filter(
    (m) =>
      m.body &&
      m.body.trim().length > 0 &&
      m.moduleId !== 'personalStatement' &&
      m.moduleId !== 'nextTrajectory' &&
      m.moduleId !== 'gravityProfile',
  )

  const nextModule = result.portraitModules.find((m) => m.moduleId === 'nextTrajectory')

  return {
    cosmicId: result.cosmicId,
    primaryPullCode: result.primaryPull,
    signature: {
      id: result.cosmicSignature.toLowerCase(),
      name: copy[0],
      subtitle: copy[1],
      declaration: copy[2],
    },
    statement: result.personalStatement,
    narrativeModules,
    closingQuote: nextModule?.title ?? 'A Universe Made of You.',
    track,
    bound,
    generated,
    pullCards,
    allSevenPulls,
  }
}

/**
 * Render Contemporary Romantic Editorial + Avant-garde Typography Poster.
 * Base 3:4 (1200 × 1600), dynamically expanding height if full portrait interpretation is longer.
 */
export async function renderPersonalGravityPoster(
  source: PosterSource,
): Promise<HTMLCanvasElement> {
  await waitForFontsWithTimeout(FONT_READY_TIMEOUT_MS)
  const {
    cosmicId,
    primaryPullCode,
    signature,
    statement,
    narrativeModules,
    closingQuote,
    track,
    bound,
    generated,
    pullCards,
    allSevenPulls,
  } = posterContent(source)

  const palette = SOUL_PALETTE_BY_PULL[primaryPullCode] ?? SOUL_PALETTE_BY_PULL.MA

  // Pre-measure dynamic narrative height so zero portrait copy is ever truncated
  const scratchCanvas = document.createElement('canvas')
  scratchCanvas.width = 10
  scratchCanvas.height = 10
  const mctx = scratchCanvas.getContext('2d')!

  const padX = 88
  const contentW = POSTER_WIDTH - padX * 2
  const proseW = contentW - 140 // Asymmetric editorial column width for comfortable reading

  const anchorStatement = (statement && statement.trim()) || signature.declaration
  mctx.font = `500 38px ${FONT_ZH_SERIF}`
  const stmtLines = wrapTextLinesWithKinsoku((s) => mctx.measureText(s).width, `“${anchorStatement}”`, contentW - 40)

  mctx.font = `400 19px ${FONT_ZH_SERIF}`
  const measuredModules = narrativeModules.map((mod) => ({
    title: mod.title,
    lines: wrapTextLinesWithKinsoku((s) => mctx.measureText(s).width, mod.body.trim(), proseW),
  }))

  // Vertical layout milestones
  const artY = 236
  const artH = 700
  const dataY = artY + artH + 28 // ~964
  const stmtY = dataY + 236 // ~1200
  const stmtHeight = Math.min(2, stmtLines.length) * 54 + 34
  let proseEndY = stmtY + stmtHeight
  for (const mod of measuredModules) {
    proseEndY += 32 + mod.lines.length * 33 + 28
  }

  const totalHeight = Math.max(POSTER_HEIGHT, proseEndY + 138)

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = totalHeight
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for share card poster')
  }

  // 1. Deep Romantic Canvas Base + Soft Ambient Glow + Edge Micro-Stars
  ctx.fillStyle = palette.canvasBg
  ctx.fillRect(0, 0, POSTER_WIDTH, totalHeight)

  const ambientGrad = ctx.createRadialGradient(
    POSTER_WIDTH * 0.54,
    artY + artH * 0.46,
    40,
    POSTER_WIDTH * 0.5,
    artY + artH * 0.5,
    POSTER_WIDTH * 0.78,
  )
  ambientGrad.addColorStop(0, hexToRgba(palette.nebulaMid, 0.24))
  ambientGrad.addColorStop(0.55, hexToRgba(palette.nebulaMid, 0.06))
  ambientGrad.addColorStop(1, hexToRgba(palette.canvasBg, 0))
  ctx.fillStyle = ambientGrad
  ctx.fillRect(0, 0, POSTER_WIDTH, totalHeight)

  const edgeRng = createSeededRandom(`${cosmicId}-${signature.id}-edge-stars`)
  for (let i = 0; i < 120; i++) {
    const sx = edgeRng.range(24, POSTER_WIDTH - 24)
    const sy = edgeRng.range(24, totalHeight - 24)
    const sr = edgeRng.range(0.45, 1.25)
    ctx.fillStyle = hexToRgba(i % 5 === 0 ? BRAND_GOLD : BRAND_CREAM, edgeRng.range(0.08, 0.26))
    ctx.beginPath()
    ctx.arc(sx, sy, sr, 0, Math.PI * 2)
    ctx.fill()
  }

  // 2. Avant-Garde Editorial Header (01. Brand & Signature Name)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 15px ${FONT_SANS}`
  ctx.fillText('P E R S O N A L   G R A V I T Y', padX, 72)

  ctx.textAlign = 'right'
  ctx.fillStyle = 'rgba(243, 237, 226, 0.62)'
  ctx.font = `400 12px ${FONT_SANS}`
  ctx.fillText('ATLAS IV · POETIC EDITION', POSTER_WIDTH - padX, 68)
  ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.78)
  ctx.font = `400 11.5px ${FONT_SANS}`
  ctx.fillText(SIGNATURE_INDEX_TAG[signature.id] ?? 'NO. 00 · ATLAS', POSTER_WIDTH - padX, 88)
  ctx.textAlign = 'left'

  // Extra-large Italic Instrument Serif English Signature Name (left-aligned editorial anchor)
  let enSize = 86
  ctx.font = `italic 400 ${enSize}px ${FONT_EN_SERIF}`
  while (ctx.measureText(signature.name).width > contentW * 0.66 && enSize > 48) {
    enSize -= 3
    ctx.font = `italic 400 ${enSize}px ${FONT_EN_SERIF}`
  }
  ctx.fillStyle = BRAND_CREAM
  ctx.fillText(signature.name, padX - 4, 184)

  // Calligraphic Italianno Flourish staggered cleanly above the Chinese title (zero collision)
  ctx.save()
  ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.58)
  ctx.font = `400 48px ${FONT_SCRIPT}`
  ctx.textAlign = 'right'
  ctx.fillText('A Universe Made of You', POSTER_WIDTH - padX + 4, 134)
  ctx.restore()

  // Independent Chinese Songti Title block (staggered editorial asymmetry)
  ctx.textAlign = 'right'
  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 40px ${FONT_ZH_SERIF}`
  ctx.fillText(signature.subtitle, POSTER_WIDTH - padX, 198)
  ctx.textAlign = 'left'

  ctx.fillStyle = BRAND_MUTED
  ctx.font = `400 12px ${FONT_SANS}`
  ctx.fillText('AN ATLAS OF YOUR INNER GRAVITATIONAL PULLS', padX, 214)

  // 3. Hero Cosmic Artwork (02. 7 Real Gravities + Dreamy Generative Nebula)
  const bodies = generated.bodies
  const gOpts = {
    gravity: bound.signatureConfig.motionProfile.gravity,
    softening: bound.signatureConfig.motionProfile.softening,
  }
  computeAccelerations(bodies, gOpts, null)
  for (let s = 0; s < 500; s++) {
    stepVelocityVerlet(
      bodies,
      PHYSICS_LIMITS.FIXED_DT,
      gOpts,
      bound.signatureConfig.motionProfile.trailLength,
      null,
    )
  }

  const camera = new CameraController()
  camera.setViewport(POSTER_WIDTH, artH)
  const comp = bound.signatureConfig.cameraComposition
  camera.fitToBodies(bodies, true, {
    offsetX: comp.offsetX,
    offsetY: comp.offsetY,
    zoomMultiplier: (comp.zoomMultiplier ?? 1.0) * 1.12,
  })

  renderDreamyPosterCosmos(
    ctx,
    0,
    artY,
    POSTER_WIDTH,
    artH,
    bodies,
    camera,
    cosmicId,
    signature.id,
    palette,
  )

  // 4. Nested Private Lyric Note (Overlapping lower-left cosmos edge like a personal annotation)
  if (track && track.lyricExcerpt) {
    const lyricX = padX
    const lyricY = artY + artH - 94
    const isEn = track.language === 'en'

    ctx.save()
    ctx.shadowColor = 'rgba(10, 12, 22, 0.92)'
    ctx.shadowBlur = 14

    // Tiny calligraphic script marker
    ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.78)
    ctx.font = `400 32px ${FONT_SCRIPT}`
    ctx.fillText('Soundtrack Note', lyricX, lyricY - 26)

    // Asymmetric poetic lyric excerpt
    ctx.fillStyle = BRAND_CREAM
    ctx.font = isEn ? `italic 400 28px ${FONT_EN_SERIF}` : `400 23px ${FONT_ZH_SERIF}`
    const lyricLines = wrapTextLinesWithKinsoku((s) => ctx.measureText(s).width, `“${track.lyricExcerpt}”`, 470)
    let ly = lyricY + 6
    lyricLines.slice(0, 2).forEach((line, idx) => {
      ctx.fillText(line, lyricX + (idx === 1 ? 24 : 0), ly)
      ly += isEn ? 32 : 34
    })

    // Small Space Grotesk track & artist credit
    ctx.fillStyle = 'rgba(243, 237, 226, 0.62)'
    ctx.font = `400 12px ${FONT_SANS}`
    ctx.fillText(`${track.songTitle}  —  ${track.artist}`, lyricX, ly + 8)
    ctx.restore()
  }

  // 5. Core Gravity Data (03. Top 3 Pulls + Full 7-Gravity Proportional Visualization)
  const primaryPull = pullCards[0]!
  const secPull = pullCards[1]!
  const thirdPull = pullCards[2]!

  // Primary Pull (Left editorial anchor)
  ctx.fillStyle = BRAND_MUTED
  ctx.font = `400 11.5px ${FONT_SANS}`
  ctx.fillText('PRIMARY PULL', padX, dataY)

  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 36px ${FONT_ZH_SERIF}`
  ctx.fillText(primaryPull.label.nameZh, padX, dataY + 44)
  const pNameW = ctx.measureText(primaryPull.label.nameZh).width

  ctx.fillStyle = BRAND_GOLD
  ctx.font = `500 28px ${FONT_SANS}`
  ctx.fillText(`${(primaryPull.scorePct ?? 0).toFixed(1)}%`, padX + pNameW + 18, dataY + 42)

  ctx.fillStyle = BRAND_SECONDARY
  ctx.font = `italic 400 20px ${FONT_EN_SERIF}`
  ctx.fillText(primaryPull.label.nameEn, padX, dataY + 72)

  // Secondary & Third Pulls (Right asymmetric two-column)
  const rightColX = padX + 470
  const subColW = (contentW - 470) * 0.5
  const drawSubPull = (pull: PosterPull, x0: number) => {
    ctx.fillStyle = BRAND_MUTED
    ctx.font = `400 11px ${FONT_SANS}`
    ctx.fillText(pull.role, x0, dataY + 2)

    ctx.fillStyle = BRAND_CREAM
    ctx.font = `400 24px ${FONT_ZH_SERIF}`
    ctx.fillText(pull.label.nameZh, x0, dataY + 38)

    ctx.fillStyle = BRAND_GOLD
    ctx.font = `400 18px ${FONT_SANS}`
    ctx.fillText(`${(pull.scorePct ?? 0).toFixed(1)}%`, x0, dataY + 66)
  }
  drawSubPull(secPull, rightColX)
  drawSubPull(thirdPull, rightColX + subColW + 16)

  // Full 7-Gravity Proportional Spectrum Bar + Micro Constellation Dots
  const specY = dataY + 114
  const total7 = Math.max(1, allSevenPulls.reduce((s, p) => s + p.pct, 0))
  let barX = padX
  for (let i = 0; i < allSevenPulls.length; i++) {
    const item = allSevenPulls[i]!
    const segW = Math.max(18, (item.pct / total7) * contentW)
    const barColor = i === 0 ? BRAND_GOLD : POSTER_BODY_PASTEL[item.dimId]

    ctx.fillStyle = hexToRgba(barColor, i === 0 ? 0.88 : i <= 2 ? 0.68 : 0.42)
    ctx.fillRect(barX, specY, Math.max(4, segW - 4), 2.5)

    // Micro label below each of the 7 gravities
    if (segW >= 46) {
      ctx.fillStyle = i === 0 ? BRAND_CREAM : 'rgba(243, 237, 226, 0.56)'
      ctx.font = `400 11px ${FONT_SANS}`
      ctx.fillText(`${item.code} ${item.pct.toFixed(0)}%`, barX, specY + 20)
    }
    barX += segW
  }

  // 6. Hero Emotional Statement (04. Asymmetric Staggered Songti Medium)
  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 38px ${FONT_ZH_SERIF}`
  let sy = stmtY
  stmtLines.slice(0, 2).forEach((line, idx) => {
    ctx.fillText(line, padX + (idx === 1 ? 42 : 0), sy)
    sy += 54
  })

  // 7. Complete Portrait Interpretation (05. Full Narrative Modules, Never Truncated)
  let curY = stmtY + stmtHeight + 12
  for (const mod of measuredModules) {
    // Module title in subtle editorial gold/cream
    ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.86)
    ctx.font = `500 15px ${FONT_ZH_SERIF}`
    ctx.fillText(mod.title, padX + 42, curY)
    curY += 32

    ctx.fillStyle = BRAND_SECONDARY
    ctx.font = `400 19px ${FONT_ZH_SERIF}`
    for (const line of mod.lines) {
      ctx.fillText(line, padX + 42, curY)
      curY += 33
    }
    curY += 24
  }

  // 8. Brand Closing & Identity Footer (06.)
  const dividerY = totalHeight - 108
  ctx.strokeStyle = BRAND_HAIRLINE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX, dividerY)
  ctx.lineTo(POSTER_WIDTH - padX, dividerY)
  ctx.stroke()

  ctx.fillStyle = 'rgba(243, 237, 226, 0.72)'
  ctx.font = `400 16px ${FONT_ZH_SERIF}`
  ctx.fillText(closingQuote, padX, dividerY + 38, contentW - 220)

  ctx.textAlign = 'right'
  ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.78)
  ctx.font = `400 34px ${FONT_SCRIPT}`
  ctx.fillText('A Universe Made of You.', POSTER_WIDTH - padX, dividerY + 42)
  ctx.textAlign = 'left'

  const footerY = totalHeight - 40
  ctx.fillStyle = BRAND_MUTED
  ctx.font = `400 12px ${FONT_SANS}`
  ctx.fillText(`COSMIC ID · ${cosmicId}`, padX, footerY)

  ctx.textAlign = 'right'
  ctx.fillText('PERSONAL GRAVITY · ATLAS IV', POSTER_WIDTH - padX, footerY)
  ctx.textAlign = 'left'

  // 9. Fine Cotton Rag Paper Grain
  applyCottonPaperGrain(ctx, POSTER_WIDTH, totalHeight)

  return canvas
}
