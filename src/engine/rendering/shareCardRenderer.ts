import { BODY_FOR_PULL } from '../../data/assetSlots'
import { atlasVisualProfile } from '../../engines/atlas/visual'
import type { V4PortraitResult } from '../../engines/atlas/portraitEngine'
import { GRAVITY_DEFINITIONS_V4 } from '../../data/gravityDefinitionsV4'
import { COSMIC_SIGNATURE_COPY_V4 } from '../../data/cosmicSignatureCopyV4'
import { bindPortraitV4ToUniverse, presentV4UniverseBodies } from '../profile/universeBindingV4'
import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import { generateUniverse } from '../generator/universeGenerator'
import type { CelestialBody, CelestialBodyId } from '../../types/universe'
import { createSeededRandom } from '../generator/seedRandom'
import { CameraController } from '../interaction/cameraController'
import { computeAccelerations } from '../physics/gravity'
import { stepVelocityVerlet } from '../physics/integrator'
import { hexToRgba } from './fieldRenderer'

export const POSTER_WIDTH = 1240
export const POSTER_HEIGHT = 1754
const FONT_READY_TIMEOUT_MS = 1600

// ============================================================================
// BRAND ANCHORS & SOUL PALETTE SYSTEM (Atlas V4 Celestial Edition)
// ============================================================================

const BRAND_CREAM = '#F3EDE2'
const BRAND_SECONDARY = 'rgba(243, 237, 226, 0.72)'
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

// Harmonious pastel body tints within the Midnight Purple / Mist Blue / Dusty Rose / Warm Amber gamut
const POSTER_BODY_PASTEL: Record<CelestialBodyId, string> = {
  AU: '#9CB6D4', // Mist Blue
  CO: '#D6AAB8', // Dusty Rose
  CR: '#C99364', // Warm Amber
  AC: '#DFC496', // Champagne Gold
  SE: '#B6B0C8', // Lavender Grey
  EX: '#8BB2C4', // Morning Mist Teal
  ME: '#DCB3B6', // Soft Warm Rose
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
// COLLISION-FREE EDITORIAL LABELS FOR POSTER BODIES (NO DARK BOXES)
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
  serifZhFont: string,
): void {
  const zoom = camera.state.zoom
  const ordered = [...bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)

  const bodyObstacles: CircleObstacle[] = ordered.map((body) => {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const visualR = Math.max(10, body.radius * zoom)
    return {
      x: pos.x,
      y: pos.y,
      r: visualR + (body.hierarchyRank === 0 ? 22 : 12),
    }
  })

  const placedBoxes: Box2D[] = []
  const marginX = 56
  const marginY = 38

  ctx.save()
  ctx.textBaseline = 'middle'

  for (const body of ordered) {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const isPrimary = body.hierarchyRank === 0
    const isSecondary = body.hierarchyRank <= 2
    const fontSize = isPrimary ? 19 : isSecondary ? 15.5 : 13.5
    ctx.font = `${isPrimary ? 500 : 400} ${fontSize}px ${serifZhFont}`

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
  serifZhFont: string,
): void {
  const rng = createSeededRandom(`${cosmicId}-${signatureId}-poster-art`)
  const zoom = camera.state.zoom
  const primary = bodies.find((b) => b.hierarchyRank === 0) ?? bodies[0]!
  const secondary = bodies.find((b) => b.hierarchyRank === 1) ?? bodies[1] ?? primary
  const pScreen = camera.worldToScreen(primary.position.x, primary.position.y)
  const sScreen = camera.worldToScreen(secondary.position.x, secondary.position.y)

  ctx.save()
  ctx.translate(artX, artY)

  // Soft vertical & radial feather clip mask via composite gradients later
  // 1. Multi-layered Watercolor / Pastel Nebula Washes (Painterly depth beneath pointillist particles)
  ctx.save()
  ctx.globalCompositeOperation = 'screen'

  const nebulaPuffs: Array<{ x: number; y: number; r: number; color: string; alpha: number }> = [
    // Deep twilight indigo + mist blue underpainting
    { x: artW * 0.54, y: artH * 0.48, r: artW * 0.56, color: '#2A2F4F', alpha: 0.42 },
    { x: artW * 0.72, y: artH * 0.28, r: artW * 0.42, color: '#3D5B7A', alpha: 0.24 },
    { x: artW * 0.30, y: artH * 0.64, r: artW * 0.40, color: '#6D4B66', alpha: 0.22 },
    // Soul-mapped midtone watercolor wash
    { x: pScreen.x, y: pScreen.y, r: artW * 0.48, color: palette.nebulaMid, alpha: 0.38 },
    { x: pScreen.x + 65, y: pScreen.y - 45, r: artW * 0.34, color: '#A67D52', alpha: 0.16 },
    { x: sScreen.x, y: sScreen.y, r: artW * 0.32, color: palette.particleAccent, alpha: 0.18 },
  ]

  // Signature-specific atmospheric washes
  if (signatureId === 'double_gravity') {
    const mx = (pScreen.x + sScreen.x) * 0.5
    const my = (pScreen.y + sScreen.y) * 0.5
    nebulaPuffs.push({ x: mx, y: my, r: artW * 0.38, color: palette.particleAccent, alpha: 0.24 })
  } else if (signatureId === 'spiral_field' || signatureId === 'deep_well') {
    nebulaPuffs.push({ x: artW * 0.56, y: artH * 0.44, r: artW * 0.54, color: palette.nebulaMid, alpha: 0.28 })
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

  // 2. Signature-specific Pointillist Stardust Field (3,600+ painterly dabs, 20% larger & sweeping)
  const particleCount = 3600
  const centerX = pScreen.x
  const centerY = pScreen.y

  for (let i = 0; i < particleCount; i++) {
    let px = 0
    let py = 0
    let size = rng.range(0.6, 2.4)
    let alpha = rng.range(0.11, 0.58)
    let color = palette.particleAccent

    const role = rng.next()

    if (signatureId === 'one_true_center') {
      // Dense luminous single-core nebula + concentric soft stardust halos (+20% scale)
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
      // Twin-star orbiting Roche-lobe glowing stardust bridge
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
      // Golden-ratio multi-arm pointillist spiral galaxy (+20% scale, sweeping toward upper-right & lower-left)
      if (role < 0.78) {
        const arm = i % 3
        const u = Math.pow(rng.next(), 0.75)
        const rad = 20 + u * artW * 0.48
        const theta = arm * ((Math.PI * 2) / 3) + u * 3.85 - 0.42 + rng.range(-0.44, 0.44) * (0.4 + u * 0.85)
        const rx = Math.cos(theta) * rad
        const ry = Math.sin(theta) * rad * 0.76
        // Slight romantic tilt (-14 deg) so spiral stretches gracefully toward top-right corner
        px = artW * 0.51 + (rx * 0.97 - ry * -0.24)
        py = artH * 0.49 + (rx * -0.24 + ry * 0.97)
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
      // Deep inward-spiraling vortex toward gravitational well
      const u = Math.pow(rng.next(), 1.25)
      const rad = 14 + u * artW * 0.42
      const theta = rng.range(0, Math.PI * 2) + (1 - u) * 3.8
      px = centerX + Math.cos(theta) * rad
      py = centerY + Math.sin(theta) * rad * 0.82
      color = u < 0.28 ? BRAND_GOLD : u < 0.65 ? palette.particleAccent : palette.nebulaMid
      alpha *= 0.45 + (1 - u) * 0.75
    } else if (signatureId === 'off_axis') {
      // Romantic tilted primary belt + offset distant luminous cluster
      if (role < 0.62) {
        const tilt = -0.46
        const along = rng.range(-artW * 0.36, artW * 0.36)
        const across = rng.range(-72, 72) * (1 - Math.abs(along) / (artW * 0.44))
        px = centerX + along * Math.cos(tilt) - across * Math.sin(tilt)
        py = centerY + along * Math.sin(tilt) + across * Math.cos(tilt)
        color = Math.abs(along) < 110 ? BRAND_GOLD : palette.particleAccent
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.3) * 90
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'deep_drift') {
      // Generous negative space with drifting interstellar dust ribbons
      if (role < 0.55) {
        const t = rng.next()
        px = artW * (0.12 + t * 0.76) + rng.range(-38, 38)
        py = artH * 0.5 + Math.sin(t * Math.PI * 1.6 + 0.4) * 125 + rng.range(-62, 62)
        color = t > 0.35 && t < 0.65 ? BRAND_GOLD : palette.particleAccent
        alpha *= 0.78
      } else {
        const host = bodies[i % bodies.length]!
        const hs = camera.worldToScreen(host.position.x, host.position.y)
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.3) * 85
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = POSTER_BODY_PASTEL[host.id]
      }
    } else if (signatureId === 'chaotic_attractor') {
      // Poetic butterfly-wing strange-attractor particle ribbons
      const t = rng.range(-Math.PI, Math.PI)
      const wing = Math.exp(Math.cos(t)) - 2 * Math.cos(4 * t) - Math.pow(Math.sin(t / 12), 5)
      const scale = artW * 0.088
      const jitter = rng.range(-26, 26)
      px = artW * 0.5 + Math.sin(t) * wing * scale + jitter
      py = artH * 0.52 - Math.cos(t) * wing * scale * 0.86 + rng.range(-22, 22)
      color = Math.abs(t) < 0.8 ? BRAND_GOLD : rng.chance(0.55) ? palette.particleAccent : palette.nebulaMid
    } else {
      // MANY_BODY_THEORY: Open multi-core constellation clusters + silk filaments
      const host = bodies[i % bodies.length]!
      const hs = camera.worldToScreen(host.position.x, host.position.y)
      if (role < 0.68) {
        const ang = rng.range(0, Math.PI * 2)
        const rad = Math.pow(rng.next(), 1.35) * (host.hierarchyRank === 0 ? 185 : 115)
        px = hs.x + Math.cos(ang) * rad
        py = hs.y + Math.sin(ang) * rad
        color = host.hierarchyRank === 0 ? BRAND_GOLD : POSTER_BODY_PASTEL[host.id]
      } else {
        const nextHost = bodies[(i + 1) % bodies.length]!
        const ns = camera.worldToScreen(nextHost.position.x, nextHost.position.y)
        const t = rng.next()
        px = hs.x * (1 - t) + ns.x * t + rng.range(-22, 22)
        py = hs.y * (1 - t) + ns.y * t + rng.range(-22, 22)
        color = palette.particleAccent
        alpha *= 0.65
      }
    }

    // Soft radial edge feathering so particles dissolve gently before artwork boundary
    const edgeX = Math.abs(px - artW * 0.5) / (artW * 0.48)
    const edgeY = Math.abs(py - artH * 0.5) / (artH * 0.46)
    const edgeMask = Math.max(0, 1 - Math.pow(Math.max(edgeX, edgeY), 2.8))
    if (edgeMask <= 0.02) continue

    ctx.fillStyle = hexToRgba(color, alpha * edgeMask)
    ctx.beginPath()
    ctx.arc(px, py, size, 0, Math.PI * 2)
    ctx.fill()
  }

  // 3. Gossamer Silk Trails (Soft pastel curves, no compass rings)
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

  // 4. All 7 Gravitational Bodies (Faithful mass-scaled hierarchy, pastel + champagne-gold core)
  const drawOrder = [...bodies].sort((a, b) => a.mass - b.mass)
  for (const body of drawOrder) {
    const pos = camera.worldToScreen(body.position.x, body.position.y)
    const isPrimary = body.hierarchyRank === 0
    const baseR = Math.max(8, body.radius * zoom * (isPrimary ? 1.18 : 0.92))
    const tint = isPrimary ? BRAND_GOLD : POSTER_BODY_PASTEL[body.id]

    // Outer watercolor/pastel aura
    const auraR = baseR * (isPrimary ? 4.4 : 3.2)
    const aura = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, auraR)
    aura.addColorStop(0, hexToRgba(tint, isPrimary ? 0.56 : 0.36))
    aura.addColorStop(0.35, hexToRgba(palette.nebulaMid, isPrimary ? 0.28 : 0.16))
    aura.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = aura
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, auraR, 0, Math.PI * 2)
    ctx.fill()

    // Luminous pearl-gold core
    const core = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, baseR * 1.15)
    core.addColorStop(0, BRAND_CREAM)
    core.addColorStop(0.28, isPrimary ? BRAND_GOLD : tint)
    core.addColorStop(0.7, hexToRgba(tint, 0.45))
    core.addColorStop(1, 'rgba(0, 0, 0, 0)')
    ctx.fillStyle = core
    ctx.beginPath()
    ctx.arc(pos.x, pos.y, baseR * 1.15, 0, Math.PI * 2)
    ctx.fill()

    // Delicate 4-point celestial star glint on primary & secondary bodies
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

  // Lightweight frameless serif labels for the 7 gravities (zero seam, 100% continuous canvas)
  renderPosterBodyLabels(ctx, camera, bodies, artW, artH, serifZhFont)

  ctx.restore()
}

// ============================================================================
// FINE COTTON PAPER & ART PRINT TEXTURE OVERLAY (3.5% OPACITY)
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
    d[i + 3] = Math.round(nextRand() * 11) // subtle ~3.5% fiber grain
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
// DATA ADAPTER & MAIN EXPORT
// ============================================================================

export type PosterSource = { kind: 'atlas'; result: V4PortraitResult }

interface PosterPull {
  role: string
  dimId: CelestialBodyId
  label: { nameZh: string; displayCode: string; nameEn: string }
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
      dimId: BODY_FOR_PULL[pull],
      label: {
        nameZh: GRAVITY_DEFINITIONS_V4[pull].name,
        displayCode: pull,
        nameEn: GRAVITY_DEFINITIONS_V4[pull].english,
      },
      scorePct: result.gravityProfile[pull],
    }),
  )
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
    shareDescription: result.portraitModules.find((m) => m.moduleId === 'coreGravity')!.body,
    closingQuote: result.portraitModules.find((m) => m.moduleId === 'nextTrajectory')!.title,
    bound,
    generated,
    pullCards,
  }
}

/**
 * Render vertical A4 (1240 × 1754) Romantic Celestial Editorial Art Poster.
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
    shareDescription,
    closingQuote,
    bound,
    generated,
    pullCards,
  } = posterContent(source)

  const palette = SOUL_PALETTE_BY_PULL[primaryPullCode] ?? SOUL_PALETTE_BY_PULL.MA

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = POSTER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for share card poster')
  }

  const serifEnFont = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif'
  const serifZhFont = '"Noto Serif SC", "Songti SC", "STSong", Georgia, serif'
  const monoFont = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'

  // 1. Romantic Deep-Indigo / Midnight-Purple Canvas Base (Zero pure black)
  ctx.fillStyle = palette.canvasBg
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

  // Subtle ambient center luminescence behind artwork
  const ambientGrad = ctx.createRadialGradient(
    POSTER_WIDTH * 0.5,
    POSTER_HEIGHT * 0.38,
    40,
    POSTER_WIDTH * 0.5,
    POSTER_HEIGHT * 0.42,
    POSTER_WIDTH * 0.72,
  )
  ambientGrad.addColorStop(0, hexToRgba(palette.nebulaMid, 0.22))
  ambientGrad.addColorStop(0.55, hexToRgba(palette.nebulaMid, 0.06))
  ambientGrad.addColorStop(1, hexToRgba(palette.canvasBg, 0))
  ctx.fillStyle = ambientGrad
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

  // Subtle sparse deep-field micro-stars across canvas edges & corners for art-print depth
  const edgeRng = createSeededRandom(`${cosmicId}-${signature.id}-edge-stars`)
  for (let i = 0; i < 110; i++) {
    const sx = edgeRng.range(24, POSTER_WIDTH - 24)
    const sy = edgeRng.range(24, POSTER_HEIGHT - 24)
    const sr = edgeRng.range(0.45, 1.25)
    const sa = edgeRng.range(0.08, 0.28)
    ctx.fillStyle = hexToRgba(i % 5 === 0 ? BRAND_GOLD : BRAND_CREAM, sa)
    ctx.beginPath()
    ctx.arc(sx, sy, sr, 0, Math.PI * 2)
    ctx.fill()
  }

  const padX = 96
  const contentW = POSTER_WIDTH - padX * 2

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

  // 2. Top Masthead (Minimalist single row + crisp right astronomical index)
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 20px ${serifEnFont}`
  ctx.fillText('P E R S O N A L   G R A V I T Y', padX, 82)

  ctx.fillStyle = 'rgba(243, 237, 226, 0.64)'
  ctx.font = `400 13px ${monoFont}`
  ctx.textAlign = 'right'
  ctx.fillText('ATLAS IV · CELESTIAL EDITION', POSTER_WIDTH - padX, 76)
  ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.72)
  ctx.font = `400 11.5px ${monoFont}`
  ctx.fillText(SIGNATURE_INDEX_TAG[signature.id] ?? 'NO. 00 · ATLAS', POSTER_WIDTH - padX, 98)
  ctx.textAlign = 'left'

  // 3. Title Block (Contemporary Art Book / Poetry Chapter Opener)
  let titleSize = 62
  ctx.font = `500 ${titleSize}px ${serifEnFont}`
  while (ctx.measureText(signature.name).width > contentW && titleSize > 38) {
    titleSize -= 2
    ctx.font = `500 ${titleSize}px ${serifEnFont}`
  }
  ctx.fillStyle = BRAND_CREAM
  ctx.fillText(signature.name, padX, 170)

  ctx.fillStyle = BRAND_SECONDARY
  ctx.font = `400 28px ${serifZhFont}`
  ctx.fillText(signature.subtitle, padX, 218)

  // 4. Hero Cosmic Artwork (44% of A4 height, full-bleed width, 100% frameless, +16% framing zoom)
  const artX = 0
  const artY = 232
  const artW = POSTER_WIDTH
  const artH = 770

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
  camera.setViewport(artW, artH)
  const comp = bound.signatureConfig.cameraComposition
  camera.fitToBodies(bodies, true, {
    offsetX: comp.offsetX,
    offsetY: comp.offsetY,
    zoomMultiplier: (comp.zoomMultiplier ?? 1.0) * 1.16,
  })

  renderDreamyPosterCosmos(
    ctx,
    artX,
    artY,
    artW,
    artH,
    bodies,
    camera,
    cosmicId,
    signature.id,
    palette,
    serifZhFont,
  )

  // 5. Primary Pull Highlight (Frameless Editorial Anchor + Champagne Gold Star Dot)
  const primaryPull = pullCards[0]!
  const primaryY = 1032

  const starX = padX + 8
  const starY = primaryY - 12
  const starGlow = ctx.createRadialGradient(starX, starY, 0, starX, starY, 18)
  starGlow.addColorStop(0, BRAND_GOLD)
  starGlow.addColorStop(0.35, hexToRgba(BRAND_GOLD, 0.45))
  starGlow.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = starGlow
  ctx.beginPath()
  ctx.arc(starX, starY, 18, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = BRAND_CREAM
  ctx.beginPath()
  ctx.arc(starX, starY, 3.2, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = BRAND_MUTED
  ctx.font = `400 13px ${monoFont}`
  ctx.fillText('PRIMARY PULL', padX + 28, primaryY - 8)

  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 38px ${serifZhFont}`
  ctx.fillText(primaryPull.label.nameZh, padX, primaryY + 38)
  const zhWidth = ctx.measureText(primaryPull.label.nameZh).width

  ctx.fillStyle = BRAND_SECONDARY
  ctx.font = `400 18px ${serifEnFont}`
  ctx.fillText(primaryPull.label.nameEn, padX + zhWidth + 18, primaryY + 36)

  if (primaryPull.scorePct !== null) {
    ctx.fillStyle = BRAND_GOLD
    ctx.font = `500 28px ${monoFont}`
    ctx.textAlign = 'right'
    ctx.fillText(`${primaryPull.scorePct.toFixed(1)}%`, POSTER_WIDTH - padX, primaryY + 36)
    ctx.textAlign = 'left'
  }

  // 5b. Three-Color Proportional Gravity Spectrum Line (Champagne Gold -> Mist Blue -> Dusty Rose)
  const secPull = pullCards[1]!
  const thirdPull = pullCards[2]!
  const s1 = primaryPull.scorePct ?? 34
  const s2 = secPull.scorePct ?? 33
  const s3 = thirdPull.scorePct ?? 33
  const sum3 = Math.max(1, s1 + s2 + s3)
  const stop1 = s1 / sum3
  const stop2 = (s1 + s2) / sum3

  const specY = primaryY + 58
  const specGrad = ctx.createLinearGradient(padX, specY, padX + contentW, specY)
  specGrad.addColorStop(0, hexToRgba('#DFC496', 0.85))
  specGrad.addColorStop(Math.max(0.05, stop1 - 0.04), hexToRgba('#DFC496', 0.78))
  specGrad.addColorStop(Math.min(0.95, stop1 + 0.04), hexToRgba('#9CB6D4', 0.72))
  specGrad.addColorStop(Math.max(stop1 + 0.05, stop2 - 0.04), hexToRgba('#9CB6D4', 0.72))
  specGrad.addColorStop(Math.min(0.98, stop2 + 0.04), hexToRgba('#D6AAB8', 0.72))
  specGrad.addColorStop(1, hexToRgba('#D6AAB8', 0.25))

  ctx.fillStyle = specGrad
  ctx.fillRect(padX, specY, contentW, 2)

  // 6. Secondary & Third Pull (Frameless Two-Column Editorial Layout)
  const secY = 1126
  const colW = contentW * 0.5

  ctx.strokeStyle = BRAND_HAIRLINE
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX + colW, secY - 10)
  ctx.lineTo(padX + colW, secY + 50)
  ctx.stroke()

  const drawSecondaryPull = (pull: PosterPull, x0: number, width: number) => {
    ctx.fillStyle = BRAND_MUTED
    ctx.font = `400 12px ${monoFont}`
    ctx.fillText(pull.role, x0, secY + 4)

    ctx.fillStyle = BRAND_CREAM
    ctx.font = `400 25px ${serifZhFont}`
    ctx.fillText(pull.label.nameZh, x0, secY + 40)
    const nameW = ctx.measureText(pull.label.nameZh).width

    ctx.fillStyle = BRAND_SECONDARY
    ctx.font = `400 13.5px ${serifEnFont}`
    const maxEnW = Math.max(40, width - nameW - 108)
    ctx.fillText(pull.label.nameEn, x0 + nameW + 14, secY + 39, maxEnW)

    if (pull.scorePct !== null) {
      ctx.fillStyle = BRAND_SECONDARY
      ctx.font = `400 18px ${monoFont}`
      ctx.textAlign = 'right'
      ctx.fillText(`${pull.scorePct.toFixed(1)}%`, x0 + width - 24, secY + 40)
      ctx.textAlign = 'left'
    }
  }

  drawSecondaryPull(secPull, padX, colW)
  drawSecondaryPull(thirdPull, padX + colW + 28, colW - 28)

  // 7. Hero Emotional Statement (1.45x larger, 2 balanced lines) & Full Portrait Body
  const anchorStatement = (statement && statement.trim()) || signature.declaration
  const stmtY = 1244

  ctx.fillStyle = BRAND_CREAM
  ctx.font = `500 41px ${serifZhFont}`
  const stmtLines = wrapTextLinesWithKinsoku((s) => ctx.measureText(s).width, `“${anchorStatement}”`, contentW)
  let cursorY = stmtY
  for (const line of stmtLines.slice(0, 2)) {
    ctx.fillText(line, padX, cursorY)
    cursorY += 58
  }

  // Full portrait description (100% intact, generous breathing room)
  cursorY += 26
  ctx.fillStyle = BRAND_SECONDARY
  ctx.font = `400 20.5px ${serifZhFont}`
  const bodyLines = wrapTextLinesWithKinsoku((s) => ctx.measureText(s).width, shareDescription, contentW)
  for (const line of bodyLines) {
    if (cursorY > 1575) break
    ctx.fillText(line, padX, cursorY)
    cursorY += 38
  }

  // 7b. Restrained Champagne-Gold Starlet Transition (✦) eliminating bottom gap
  const dividerY = Math.max(cursorY + 18, 1598)
  const midX = POSTER_WIDTH * 0.5
  ctx.strokeStyle = hexToRgba(BRAND_GOLD, 0.24)
  ctx.lineWidth = 0.8
  ctx.beginPath()
  ctx.moveTo(midX - 54, dividerY)
  ctx.lineTo(midX - 16, dividerY)
  ctx.moveTo(midX + 16, dividerY)
  ctx.lineTo(midX + 54, dividerY)
  ctx.stroke()

  ctx.fillStyle = hexToRgba(BRAND_GOLD, 0.82)
  ctx.font = `400 14px ${serifEnFont}`
  ctx.textAlign = 'center'
  ctx.fillText('✦', midX, dividerY + 5)
  ctx.textAlign = 'left'

  // 8. Poetic Footer & Cosmic ID
  const footerQuoteY = 1648
  ctx.fillStyle = 'rgba(243, 237, 226, 0.68)'
  ctx.font = `400 17.5px ${serifZhFont}`
  ctx.fillText(closingQuote, padX, footerQuoteY, contentW)

  const footerIdY = 1698
  ctx.fillStyle = BRAND_MUTED
  ctx.font = `400 13px ${monoFont}`
  ctx.fillText(`COSMIC ID · ${cosmicId}`, padX, footerIdY)

  ctx.textAlign = 'right'
  ctx.fillText('PERSONAL GRAVITY · ATLAS IV', POSTER_WIDTH - padX, footerIdY)
  ctx.textAlign = 'left'

  // 9. Fine Cotton Rag Paper & Art Print Grain Overlay (3.5% opacity)
  applyCottonPaperGrain(ctx, POSTER_WIDTH, POSTER_HEIGHT)

  return canvas
}
