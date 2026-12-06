import type { PairRevealFrame } from '../motion/pairMotion'
import { CELESTIAL_BODY_MAP } from '../../data/celestialBodies'
import { GRAVITY_ORDER as GRAVITY_ORDER, type GravityId } from '../../data/gravityTypes'
import { GRAVITY_DEFINITIONS as fundamentalPulls } from '../../data/gravityDefinitions'
import type { Connection, Invitation, PairSnapshot, PairStyle } from '../profile/pairing'
import { matchRelationshipCopyV4 } from '../profile/gravityRelationshipMatcher'
import { BODY_FOR_PULL } from '../../data/assetSlots'
import { createSeededRandom } from '../generator/seedRandom'
import { hexToRgba } from './fieldRenderer'

export const PAIR_METRICS = [
  ['resonance', 'GRAVITY RESONANCE', '引力共振'],
  ['complement', 'GRAVITY COMPLEMENT', '引力互补'],
  ['tension', 'GRAVITY TENSION', '引力张力'],
  ['sharedOrbit', 'SHARED ORBIT', '共同轨道'],
] as const

function dominantPullOf(snapshot: PairSnapshot): GravityId {
  return [...GRAVITY_ORDER].sort((a, b) => snapshot.distribution[b] - snapshot.distribution[a])[0]!
}

function drawMicroGrid(ctx: CanvasRenderingContext2D, width: number, height: number, step: number): void {
  ctx.save()
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.024)'
  ctx.lineWidth = 0.6
  const diag = width + height
  ctx.beginPath()
  for (let x = -height; x < diag; x += step) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x + height * 0.58, height)
    ctx.moveTo(x, 0)
    ctx.lineTo(x - height * 0.58, height)
  }
  ctx.stroke()
  ctx.restore()
}

function drawDiamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, stroke: string, fill?: string): void {
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x, y - r)
  ctx.lineTo(x + r, y)
  ctx.lineTo(x, y + r)
  ctx.lineTo(x - r, y)
  ctx.closePath()
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = 0.9
  ctx.stroke()
  ctx.restore()
}

export function drawPairUniverse(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  invitation: Invitation,
  connection: Connection,
  time = 0,
  options: { preview?: boolean; names?: readonly [string, string]; reveal?: PairRevealFrame } = {},
): void {
  const rng = createSeededRandom(connection.relationshipId)
  const s = Math.min(width, height) / 420
  const preview = Boolean(options.preview)
  const alpha = ctx.globalAlpha
  const layer = (key: keyof Omit<PairRevealFrame, 'ready'>) => { ctx.globalAlpha = alpha * (options.reveal?.[key] ?? 1) }

  // Deep cosmic void backdrop
  ctx.fillStyle = '#080A0F'
  ctx.fillRect(0, 0, width, height)

  // Subtle ambient center radial depth (restrained slate-obsidian, never purple nebula)
  const cx = width * 0.5
  const cy = height * 0.5
  const bgRad = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(width, height) * 0.62)
  bgRad.addColorStop(0, 'rgba(22, 27, 38, 0.42)')
  bgRad.addColorStop(0.55, 'rgba(11, 14, 21, 0.18)')
  bgRad.addColorStop(1, 'rgba(4, 5, 8, 0.72)')
  ctx.fillStyle = bgRad
  ctx.fillRect(0, 0, width, height)

  layer('stars')
  // Isometric astrometry micro-grid
  if (!preview) {
    drawMicroGrid(ctx, width, height, Math.max(36, 54 * s))
  }

  // Deep space starfield
  const starCount = preview ? 70 : 165
  for (let i = 0; i < starCount; i++) {
    const sx = rng.range(0, width)
    const sy = rng.range(0, height)
    const alpha = rng.range(0.06, 0.36) * (0.85 + 0.15 * Math.sin(time * 0.7 + i))
    ctx.fillStyle = `rgba(217, 220, 226, ${alpha.toFixed(3)})`
    const r = i % 9 === 0 ? Math.max(1.1, 1.3 * s) : Math.max(0.7, 0.85 * s)
    ctx.beginPath()
    ctx.arc(sx, sy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const { resonance, complement, tension, sharedOrbit } = connection.relationship.metrics
  const pullA = dominantPullOf(invitation.snapshot)
  const pullB = dominantPullOf(connection.snapshot)
  const colorA = CELESTIAL_BODY_MAP[BODY_FOR_PULL[pullA]].color
  const colorB = CELESTIAL_BODY_MAP[BODY_FOR_PULL[pullB]].color

  // Keep both cores balanced and cleanly inside frame on both wide desktop and narrow mobile
  const aspect = width / Math.max(1, height)
  const baseSep = aspect < 1.25 ? width * 0.215 : width * 0.225
  const distance = baseSep * (1.06 - resonance / 480)
  const centers = [cx - distance, cx + distance] as const
  const coreColors = [colorA, colorB] as const
  const snapshots = [invitation.snapshot, connection.snapshot] as const

  layer('orbits')
  // Outer shared enveloping orbital halo (stronger when sharedOrbit / sharedPull exists)
  const envRx = distance + 118 * s
  const envRy = Math.min(height * 0.41, envRx * 0.56)
  ctx.save()
  ctx.strokeStyle = connection.relationship.sharedPull
    ? 'rgba(197, 169, 135, 0.24)'
    : 'rgba(217, 220, 226, 0.10)'
  ctx.lineWidth = Math.max(0.7, 0.85 * s)
  ctx.setLineDash([3 * s, 9 * s])
  ctx.beginPath()
  ctx.ellipse(cx, cy, envRx, envRy, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])

  // Highlighted bright outer arc segments (echoing astrometric reference art)
  ctx.strokeStyle = 'rgba(228, 229, 232, 0.42)'
  ctx.lineWidth = Math.max(1.0, 1.3 * s)
  ctx.beginPath()
  ctx.ellipse(cx, cy, envRx, envRy, 0, -Math.PI * 0.52, -Math.PI * 0.08)
  ctx.stroke()
  ctx.beginPath()
  ctx.ellipse(cx, cy, envRx, envRy, 0, Math.PI * 0.48, Math.PI * 0.92)
  ctx.stroke()
  ctx.restore()

  layer('bridge')
  // Multi-strand gravitational bridge / saddle trajectories connecting System A & System B
  const strandCount = preview ? 4 : 7
  const bridgeLift = height * (0.16 + (complement / 100) * 0.16 + (tension / 100) * 0.08)
  for (let k = 0; k < strandCount; k++) {
    const frac = (k / (strandCount - 1)) * 2 - 1 // -1..1
    const yOff = frac * bridgeLift
    const grad = ctx.createLinearGradient(centers[0], cy, centers[1], cy)
    const alpha = (0.09 + (1 - Math.abs(frac)) * 0.16) * (0.75 + (resonance / 100) * 0.45)
    grad.addColorStop(0, hexToRgba(colorA, alpha))
    grad.addColorStop(0.5, `rgba(197, 169, 135, ${(alpha * 1.25).toFixed(3)})`)
    grad.addColorStop(1, hexToRgba(colorB, alpha))

    ctx.beginPath()
    ctx.moveTo(centers[0], cy)
    ctx.bezierCurveTo(
      cx - distance * 0.34,
      cy - yOff,
      cx + distance * 0.34,
      cy + yOff,
      centers[1],
      cy,
    )
    ctx.strokeStyle = grad
    ctx.lineWidth = Math.max(0.55, (0.65 + (1 - Math.abs(frac)) * 0.55) * s)
    ctx.stroke()
  }

  layer('particles')
  // Interacting luminous particle stream flowing along the gravitational bridge
  const streamParticles = preview ? 16 : 44
  for (let p = 0; p < streamParticles; p++) {
    const dir = p % 2 === 0 ? 1 : -1
    const rawT = ((p / streamParticles) + time * 0.045 * dir + 10) % 1
    const t = dir === 1 ? rawT : 1 - rawT
    const inv = 1 - t
    const lane = ((p % 5) - 2) * 0.42
    const yOff = lane * bridgeLift
    const px =
      inv * inv * inv * centers[0] +
      3 * inv * inv * t * (cx - distance * 0.34) +
      3 * inv * t * t * (cx + distance * 0.34) +
      t * t * t * centers[1]
    const py =
      inv * inv * inv * cy +
      3 * inv * inv * t * (cy - yOff) +
      3 * inv * t * t * (cy + yOff) +
      t * t * t * cy
    const lum = Math.sin(t * Math.PI) * 0.72
    const col = t < 0.5 ? colorA : colorB
    ctx.fillStyle = hexToRgba(col, lum)
    ctx.beginPath()
    ctx.arc(px, py, Math.max(0.8, (0.9 + (p % 3) * 0.35) * s), 0, Math.PI * 2)
    ctx.fill()
  }

  layer('bridge')
  // Central Lagrange / Convergence diamond node
  drawDiamond(
    ctx,
    cx,
    cy,
    Math.max(3.5, (4.2 + (sharedOrbit / 100) * 2.4) * s),
    'rgba(197, 169, 135, 0.78)',
    'rgba(197, 169, 135, 0.16)',
  )

  // Render System A and System B with precision concentric orbital rings & 7 bodies each
  for (let side = 0; side < 2; side++) {
    const x = centers[side]!
    const snapshot = snapshots[side]!
    const coreColor = coreColors[side]!
    const tilt = side === 0 ? -0.14 : 0.14

    layer('cores')
    // Subtle atmospheric halo behind each system core
    const haloR = 72 * s
    const halo = ctx.createRadialGradient(x, cy, 2 * s, x, cy, haloR)
    halo.addColorStop(0, hexToRgba(coreColor, 0.24))
    halo.addColorStop(0.42, hexToRgba(coreColor, 0.06))
    halo.addColorStop(1, 'rgba(8, 10, 15, 0)')
    ctx.fillStyle = halo
    ctx.beginPath()
    ctx.arc(x, cy, haloR, 0, Math.PI * 2)
    ctx.fill()

    layer('orbits')
    // 7 gravitational orbits & satellite bodies per person
    for (const [i, pull] of GRAVITY_ORDER.entries()) {
      const score = snapshot.distribution[pull]
      const rx = (28 + i * 12.5) * s
      const ry = rx * 0.58
      const phase = i * 2.35 + side * 1.85 + time * (side === 0 ? 1 : -1) * (0.18 / (1 + i * 0.35))
      const bodyColor = CELESTIAL_BODY_MAP[BODY_FOR_PULL[pull]].color

      ctx.strokeStyle = hexToRgba(coreColor, i === 0 ? 0.28 : 0.11 + (score / 100) * 0.12)
      ctx.lineWidth = Math.max(0.5, (i === 0 ? 0.9 : 0.6) * s)
      ctx.beginPath()
      ctx.ellipse(x, cy, rx, ry, tilt, 0, Math.PI * 2 * (options.reveal?.orbits ?? 1))
      ctx.stroke()

      const cosT = Math.cos(tilt)
      const sinT = Math.sin(tilt)
      const lx = Math.cos(phase) * rx
      const ly = Math.sin(phase) * ry
      const bx = x + lx * cosT - ly * sinT
      const by = cy + lx * sinT + ly * cosT
      const br = Math.max(1.3, (1.7 + score * 0.072) * s)

      // Satellite soft halo
      const satGlow = ctx.createRadialGradient(bx, by, 0, bx, by, br * 2.8)
      satGlow.addColorStop(0, hexToRgba(bodyColor, 0.55))
      satGlow.addColorStop(1, 'rgba(8, 10, 15, 0)')
      ctx.fillStyle = satGlow
      ctx.beginPath()
      ctx.arc(bx, by, br * 2.8, 0, Math.PI * 2)
      ctx.fill()

      // Satellite crisp body
      ctx.fillStyle = bodyColor
      ctx.beginPath()
      ctx.arc(bx, by, br, 0, Math.PI * 2)
      ctx.fill()
    }

    layer('cores')
    // Sculpted Primary Core Sphere (Chiaroscuro dark core + luminous crescent rim)
    const coreR = Math.max(8, 17.5 * s)
    const sphereGrad = ctx.createRadialGradient(
      x - coreR * (side === 0 ? -0.35 : 0.35),
      cy - coreR * 0.28,
      coreR * 0.12,
      x,
      cy,
      coreR,
    )
    sphereGrad.addColorStop(0, hexToRgba(coreColor, 0.95))
    sphereGrad.addColorStop(0.52, hexToRgba(coreColor, 0.38))
    sphereGrad.addColorStop(1, '#090C12')
    ctx.fillStyle = sphereGrad
    ctx.beginPath()
    ctx.arc(x, cy, coreR, 0, Math.PI * 2)
    ctx.fill()

    // Precision outer instrument ring around primary core
    ctx.strokeStyle = hexToRgba(coreColor, 0.72)
    ctx.lineWidth = Math.max(0.85, 1.15 * s)
    ctx.beginPath()
    ctx.arc(x, cy, coreR + 4.5 * s, 0, Math.PI * 2)
    ctx.stroke()

    layer('labels')
    // Subtle astrometric ticks around core
    if (!preview) {
      drawDiamond(ctx, x, cy - coreR - 13 * s, 3 * s, hexToRgba(coreColor, 0.62))
      const label = options.names ? options.names[side]! : side === 0 ? invitation.nickname : connection.nickname
      const pullZh = fundamentalPulls[side === 0 ? pullA : pullB].nameZh
      ctx.save()
      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(228, 229, 232, 0.88)'
      ctx.font = `500 ${Math.max(10, Math.round(12 * s))}px "Noto Sans SC", "Space Grotesk", sans-serif`
      ctx.fillText(label, x, cy + envRy * 0.78 + 18 * s)
      ctx.fillStyle = hexToRgba(coreColor, 0.72)
      ctx.font = `400 ${Math.max(8.5, Math.round(9.5 * s))}px "IBM Plex Mono", "Noto Sans SC", monospace`
      ctx.fillText(`${side === 0 ? pullA : pullB} · ${pullZh}`, x, cy + envRy * 0.78 + 33 * s)
      ctx.restore()
    }
  }
  ctx.globalAlpha = alpha
}

export async function pairPoster(
  invitation: Invitation,
  connection: Connection,
  names: readonly [string, string],
  style: PairStyle,
): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1440
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法创建 PNG。')

  // Matte deep space editorial poster paper
  ctx.fillStyle = '#080A0F'
  ctx.fillRect(0, 0, 1080, 1440)

  // Fine outer architectural hairline frame
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.14)'
  ctx.lineWidth = 1
  ctx.strokeRect(48, 48, 984, 1344)

  const displayFont = '"Space Grotesk", "Noto Sans SC", sans-serif'
  const bodyFont = '"Noto Sans SC", "Space Grotesk", sans-serif'
  const monoFont = '"IBM Plex Mono", monospace'

  const drawText = (
    value: string,
    x: number,
    y: number,
    font: string,
    color: string,
    max = 900,
    align: CanvasTextAlign = 'left',
  ) => {
    ctx.save()
    ctx.font = font
    ctx.fillStyle = color
    ctx.textAlign = align
    ctx.fillText(value, x, y, max)
    ctx.restore()
  }

  // Top Header Strip
  drawText('The Many Within · COSMIC SYNASTRY', 84, 108, `400 18px ${monoFont}`, '#C5A987')
  drawText(style, 996, 108, `400 18px ${monoFont}`, '#626B79', 260, 'right')

  // Hairline under kicker
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.10)'
  ctx.beginPath()
  ctx.moveTo(84, 132)
  ctx.lineTo(996, 132)
  ctx.stroke()

  // Names & Relationship Archetype
  drawText(`${names[0]}  ×  ${names[1]}`, 84, 214, `500 54px ${displayFont}`, '#E4E5E8', 912)
  drawText(
    `${matchRelationshipCopyV4(connection.relationship, style).title}   ·   RESONANCE INDEX ${connection.relationship.index} / 100`,
    84,
    264,
    `400 24px ${bodyFont}`,
    '#969DA9',
    912,
  )

  // Centerpiece High-Resolution Dual Cosmos Artwork
  ctx.save()
  ctx.translate(84, 308)
  drawPairUniverse(ctx, 912, 540, invitation, connection, 1.4, { names })
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.14)'
  ctx.lineWidth = 1
  ctx.strokeRect(0, 0, 912, 540)
  ctx.restore()

  // 4-Metric Editorial Grid separated by hairlines
  const metricTop = 906
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.12)'
  ctx.beginPath()
  ctx.moveTo(84, metricTop)
  ctx.lineTo(996, metricTop)
  ctx.moveTo(84, metricTop + 172)
  ctx.lineTo(996, metricTop + 172)
  ctx.stroke()

  const colW = 912 / 4
  for (const [i, [key, label, zh]] of PAIR_METRICS.entries()) {
    const x = 84 + i * colW
    if (i > 0) {
      ctx.strokeStyle = 'rgba(217, 220, 226, 0.08)'
      ctx.beginPath()
      ctx.moveTo(x, metricTop + 18)
      ctx.lineTo(x, metricTop + 154)
      ctx.stroke()
    }
    const padX = i === 0 ? x : x + 20
    drawText(label.replace('GRAVITY ', ''), padX, metricTop + 44, `400 15px ${monoFont}`, '#626B79', colW - 24)
    drawText(zh, padX, metricTop + 72, `400 18px ${bodyFont}`, '#969DA9', colW - 24)
    drawText(
      String(connection.relationship.metrics[key]).padStart(2, '0'),
      padX,
      metricTop + 136,
      `500 46px ${displayFont}`,
      '#E4E5E8',
      colW - 24,
    )
  }

  // Editorial Pull Quote
  ctx.fillStyle = '#C5A987'
  ctx.fillRect(84, 1134, 3, 66)
  const presentation = matchRelationshipCopyV4(connection.relationship, style)
  drawText(presentation.note, 108, 1220, `400 22px ${bodyFont}`, '#A9ABB4', 884)
  drawText(presentation.quote, 108, 1178, `400 30px ${bodyFont}`, '#E4E5E8', 884)

  // Bottom Registration Footer
  ctx.strokeStyle = 'rgba(217, 220, 226, 0.10)'
  ctx.beginPath()
  ctx.moveTo(84, 1280)
  ctx.lineTo(996, 1280)
  ctx.stroke()

  drawText(`RELATIONSHIP ID · ${connection.relationshipId}`, 84, 1326, `400 17px ${monoFont}`, '#969DA9')
  drawText(
    '关系指数来自答题中的引力线索，不代表现实关系成功概率',
    84,
    1360,
    `400 17px ${bodyFont}`,
    '#626B79',
  )

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('无法导出 PNG。'))), 'image/png'),
  )
}
