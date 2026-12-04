import { GRAVITY_DEFINITIONS_V4 } from '../../data/gravityDefinitionsV4'
import { COSMIC_SIGNATURE_COPY_V4 } from '../../data/cosmicSignatureCopyV4'
import { personalTracks } from '../../data/personalLyricLibrary'
import { displayTrackText } from '../profile/lyricSelectionV4'
import type { PortraitResultV4 } from '../profile/innerPortraitMatcher'
import { bindPortraitV4ToUniverse, presentV4UniverseBodies } from '../profile/universeBindingV4'
import { PHYSICS_LIMITS } from '../../data/celestialBodies'
import { GRAVITY_LABEL_COPY } from '../../data/profileCopyLibrary'
import { DIMENSION_KEY_TO_ID } from '../../data/questionBank'
import { fundamentalPulls } from '../../data/questionBankV3'
import type { PortraitResult } from '../../types/portraitV3'
import { generateUniverse } from '../generator/universeGenerator'
import { bindPortraitV3ToUniverse, presentV3UniverseBodies, V3_BODY_FOR_PULL } from '../profile/universeBindingV3'
import type { PersonalGravityResult } from '../../types/profile'
import type { PublicShareSnapshot } from '../../types/share'
import type { CelestialBody, CelestialBodyId } from '../../types/universe'
import { createSeededRandom } from '../generator/seedRandom'
import { CameraController } from '../interaction/cameraController'
import { computeAccelerations } from '../physics/gravity'
import { stepVelocityVerlet } from '../physics/integrator'
import {
  bindPublicShareSnapshotToUniverseConfig,
  bindResultToUniverseConfig,
  generateUniverseFromResult,
  generateUniverseFromShareSnapshot,
} from '../profile/universeBinding'
import { renderCelestialBody } from './bodyRenderer'
import { renderCosmicTopologyAndOrbits } from './cosmicTopologyRenderer'
import { hexToRgba, renderGravitationalField } from './fieldRenderer'
import { renderOrbitTrails } from './trailRenderer'

export const POSTER_WIDTH = 1080
export const POSTER_HEIGHT = 1920
const FONT_READY_TIMEOUT_MS = 1500

/**
 * Chinese & English kinsoku line-start prohibition characters (避头点).
 * Prevents orphan punctuation such as "，" or "。" from appearing at the start of any line.
 */
const LINE_START_FORBIDDEN = /^[，。、；：！？》」”）】…—·,.;:!?]/
const LINE_END_FORBIDDEN = /^[《「“（【]/

/**
 * M6-04 · Kinsoku-compliant Chinese + English prose wrapper for Canvas 2D.
 * Exported so automated tests can directly assert zero orphan leading punctuation.
 */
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

    // Current line would overflow if ch is added.
    if (LINE_START_FORBIDDEN.test(ch)) {
      // Never start next line with forbidden punctuation: pull last non-space char down with ch
      const curChars = Array.from(current)
      if (curChars.length >= 2) {
        const pulled = curChars.pop()!
        lines.push(curChars.join(''))
        current = pulled + ch
      } else {
        // Extremely narrow column: keep ch attached to current line
        lines.push(current + ch)
        current = ''
      }
    } else {
      // Avoid leaving an opening bracket dangling at the end of current line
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

/**
 * M6-07 · Wait for web fonts with a strict timeout fallback so offline/slow networks
 * (e.g. blocked Google Fonts CDN) never stall PNG export indefinitely.
 */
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

function boxesOverlap(a: Box2D, b: Box2D, pad = 6): boolean {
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

/**
 * M6-03 · Screen-space collision-free celestial label renderer for the 1080×1920 poster.
 * Places labels strictly in priority order (Primary -> Secondary -> Tertiary),
 * avoids all 7 celestial bodies and all previously placed labels, clamps inside the
 * poster viewport frame, and draws delicate hairline leader lines when offset.
 */
function renderPosterBodyLabels(
  ctx: CanvasRenderingContext2D,
  camera: CameraController,
  bodies: readonly CelestialBody[],
  boxW: number,
  boxH: number,
): void {
  const zoom = camera.state.zoom
  const margin = 16

  // Build collision obstacles for ALL 7 celestial bodies (photosphere + corona padding)
  const obstacles: CircleObstacle[] = bodies.map((b) => {
    const sp = camera.worldToScreen(b.position.x, b.position.y)
    const r = Math.max(12, b.radius * zoom) + (b.hierarchyRank === 0 ? 22 : 14)
    return { x: sp.x, y: sp.y, r }
  })

  const placedBoxes: Box2D[] = []
  const prioritized = [...bodies]
    .filter((b) => b.hierarchyRank <= 2)
    .sort((a, b) => a.hierarchyRank - b.hierarchyRank)

  // Candidate directions around body (8 compass bearings × 2 radial tiers)
  const angles = [
    -0.22,
    -0.85,
    0.52,
    Math.PI + 0.22,
    Math.PI - 0.52,
    Math.PI + 0.85,
    -Math.PI * 0.5,
    Math.PI * 0.5,
  ]

  ctx.save()
  const zhPosterLabelFont = '500 16px "Noto Sans SC", "PingFang SC", "Hiragino Sans GB", sans-serif'
  const monoAuxFont = '400 11px "IBM Plex Mono", ui-monospace, monospace'
  ctx.font = zhPosterLabelFont
  ctx.textBaseline = 'middle'

  for (const body of prioritized) {
    const sp = camera.worldToScreen(body.position.x, body.position.y)
    const bodyScreenR = Math.max(10, body.radius * zoom)
    const labelText = body.nameZh
    const auxCode = body.displayCode
    ctx.font = zhPosterLabelFont
    const zhW = ctx.measureText(labelText).width
    ctx.font = monoAuxFont
    const auxW = ctx.measureText(auxCode).width
    const labelW = zhW + auxW + 18
    const labelH = 26

    const tiers = [bodyScreenR + 20, bodyScreenR + 46, bodyScreenR + 74]

    let bestBox: Box2D | null = null
    let bestAnchorX = sp.x
    let bestAnchorY = sp.y
    let bestNeedLeader = false
    let bestPenalty = Infinity

    for (let tIdx = 0; tIdx < tiers.length; tIdx++) {
      const dist = tiers[tIdx]!
      for (const ang of angles) {
        const cos = Math.cos(ang)
        const sin = Math.sin(ang)
        const anchorX = sp.x + cos * dist
        const anchorY = sp.y + sin * dist

        // Align label left or right depending on side of body
        const boxX = cos >= -0.2 ? anchorX : anchorX - labelW
        const boxY = anchorY - labelH * 0.5

        const clampedX = Math.max(margin, Math.min(boxW - margin - labelW, boxX))
        const clampedY = Math.max(margin, Math.min(boxH - margin - labelH, boxY))
        const candidate: Box2D = { x: clampedX, y: clampedY, w: labelW, h: labelH }

        let penalty = tIdx * 12 + Math.hypot(clampedX - boxX, clampedY - boxY) * 2
        for (const obs of obstacles) {
          if (boxHitsCircle(candidate, obs)) {
            penalty += 1000
          }
        }
        for (const placed of placedBoxes) {
          if (boxesOverlap(candidate, placed, 8)) {
            penalty += 1200
          }
        }

        if (penalty < bestPenalty) {
          bestPenalty = penalty
          bestBox = candidate
          bestAnchorX = cos >= -0.2 ? clampedX - 4 : clampedX + labelW + 4
          bestAnchorY = clampedY + labelH * 0.5
          bestNeedLeader = tIdx > 0 || Math.hypot(bestAnchorX - sp.x, bestAnchorY - sp.y) > bodyScreenR + 28
        }

        if (penalty === 0) break
      }
      if (bestPenalty === 0) break
    }

    if (!bestBox) continue
    placedBoxes.push(bestBox)

    // Draw delicate hairline leader line when offset clear of neighboring bodies
    if (bestNeedLeader) {
      const dx = bestAnchorX - sp.x
      const dy = bestAnchorY - sp.y
      const len = Math.max(1, Math.hypot(dx, dy))
      const startX = sp.x + (dx / len) * (bodyScreenR + 6)
      const startY = sp.y + (dy / len) * (bodyScreenR + 6)

      ctx.beginPath()
      ctx.moveTo(startX, startY)
      ctx.lineTo(bestAnchorX, bestAnchorY)
      ctx.strokeStyle = 'rgba(234, 231, 224, 0.32)'
      ctx.lineWidth = 0.85
      ctx.stroke()

      ctx.fillStyle = hexToRgba(body.color, 0.8)
      ctx.beginPath()
      ctx.arc(startX, startY, 2, 0, Math.PI * 2)
      ctx.fill()
    }

    // Subtle dark pill backing so labels remain legible even over bright dust/trails
    ctx.fillStyle = 'rgba(6, 7, 10, 0.72)'
    ctx.fillRect(bestBox.x, bestBox.y, bestBox.w, bestBox.h)
    ctx.strokeStyle =
      body.hierarchyRank === 0 ? 'rgba(229, 185, 138, 0.38)' : 'rgba(234, 231, 224, 0.16)'
    ctx.lineWidth = 0.75
    ctx.strokeRect(bestBox.x, bestBox.y, bestBox.w, bestBox.h)

    ctx.textAlign = 'left'
    ctx.font = zhPosterLabelFont
    ctx.fillStyle = body.hierarchyRank === 0 ? '#F4F1EA' : 'rgba(234, 231, 224, 0.88)'
    ctx.fillText(labelText, bestBox.x + 7, bestBox.y + bestBox.h * 0.5 + 0.5)
    ctx.font = monoAuxFont
    ctx.fillStyle = 'rgba(234, 231, 224, 0.48)'
    ctx.fillText(auxCode, bestBox.x + 12 + zhW, bestBox.y + bestBox.h * 0.5 + 1)
  }

  ctx.restore()
}

function renderPosterCosmicAtmosphere(
  ctx: CanvasRenderingContext2D,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  camera: CameraController,
  cosmicId: string,
  signatureSlug: string,
  primaryColor: string,
): void {
  const rng = createSeededRandom(`POSTER-ATMOS::${cosmicId}`)
  const cx = boxX + boxW * 0.5
  const cy = boxY + boxH * 0.5

  const bgGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, boxW * 0.68)
  bgGrad.addColorStop(0, hexToRgba(primaryColor, 0.09))
  bgGrad.addColorStop(0.45, 'rgba(14, 18, 25, 0.32)')
  bgGrad.addColorStop(1, 'rgba(5, 6, 9, 0.92)')
  ctx.fillStyle = bgGrad
  ctx.fillRect(boxX, boxY, boxW, boxH)

  const starPalette = ['#EDE9DF', '#D6DCE3', '#E5B98A', '#A5C1D0', '#D2B3A8']
  for (let i = 0; i < 340; i++) {
    const sx = boxX + rng.next() * boxW
    const sy = boxY + rng.next() * boxH
    const r = rng.chance(0.86) ? rng.range(0.55, 1.25) : rng.range(1.3, 2.2)
    const alpha = rng.range(0.14, 0.72)
    const col = starPalette[rng.int(0, starPalette.length - 1)]!
    ctx.fillStyle = hexToRgba(col, alpha)
    ctx.beginPath()
    ctx.arc(sx, sy, r, 0, Math.PI * 2)
    ctx.fill()
  }

  const dustCount = signatureSlug === 'deep_drift' ? 140 : signatureSlug === 'spiral_field' ? 420 : 280
  for (let i = 0; i < dustCount; i++) {
    let wx = 0
    let wy = 0
    if (signatureSlug === 'spiral_field') {
      const arm = i % 3
      const t = Math.pow(rng.next(), 0.72)
      const rad = 55 + t * 440
      const ang = arm * ((Math.PI * 2) / 3) + t * 3.1 + rng.gaussian(0, 0.24)
      wx = Math.cos(ang) * rad
      wy = Math.sin(ang) * rad
    } else if (signatureSlug === 'deep_well') {
      const rad = 35 + Math.pow(rng.next(), 1.6) * 320
      const ang = rng.range(0, Math.PI * 2)
      wx = Math.cos(ang) * rad
      wy = Math.sin(ang) * rad
    } else if (signatureSlug === 'off_axis') {
      const rad = 40 + Math.pow(rng.next(), 0.9) * 380
      const ang = rng.range(0, Math.PI * 2)
      wx = -110 + Math.cos(ang) * rad * 1.2
      wy = -35 + Math.sin(ang) * rad * 0.85
    } else {
      const rad = 40 + Math.pow(rng.next(), 0.85) * 430
      const ang = rng.range(0, Math.PI * 2)
      wx = Math.cos(ang) * rad
      wy = Math.sin(ang) * rad
    }
    const sp = camera.worldToScreen(wx, wy)
    const sx = boxX + sp.x
    const sy = boxY + sp.y
    if (sx < boxX || sx > boxX + boxW || sy < boxY || sy > boxY + boxH) continue

    const size = rng.range(0.7, 2.1)
    const alpha = rng.range(0.06, 0.28)
    ctx.fillStyle = hexToRgba(i % 3 === 0 ? primaryColor : '#EAE7E0', alpha)
    ctx.beginPath()
    ctx.arc(sx, sy, size, 0, Math.PI * 2)
    ctx.fill()
  }

  const origin = camera.worldToScreen(0, 0)
  const ox = boxX + origin.x
  const oy = boxY + origin.y
  for (const r of [185, 355]) {
    const sr = r * camera.state.zoom
    ctx.beginPath()
    ctx.arc(ox, oy, sr, 0, Math.PI * 2)
    ctx.strokeStyle = 'rgba(234, 231, 224, 0.055)'
    ctx.lineWidth = 1
    if (r === 355) ctx.setLineDash([3, 10])
    ctx.stroke()
    ctx.setLineDash([])
  }
}

export type PosterSource =
  | { kind: 'result'; result: PersonalGravityResult }
  | { kind: 'snapshot'; snapshot: PublicShareSnapshot }
  | { kind: 'v3'; result: PortraitResult }
  | { kind: 'v4'; result: PortraitResultV4 }

interface PosterPull {
  role: string
  dimId: CelestialBodyId
  label: { nameZh: string; displayCode: string; nameEn: string }
  scorePct: number | null
}

function posterContent(source: PosterSource) {
  if (source.kind === 'v4') {
    const { result } = source
    const bound = bindPortraitV4ToUniverse(result)
    const generated = generateUniverse(bound.simulationParams, bound.gravityProfileInput)
    presentV4UniverseBodies(generated.bodies, result)
    const signatureCopy = result.cosmicSignature ? COSMIC_SIGNATURE_COPY_V4[result.cosmicSignature] : null
    const selected = result.cosmicSignature ? personalTracks(result.cosmicSignature).find(song => song.lyricId === result.selectedLyricId) : null
    const pullCards: PosterPull[] = [result.primaryPull, result.secondaryPull, result.thirdPull].map((pull, index) => ({
      role: ['PRIMARY PULL', 'SECONDARY PULL', 'THIRD PULL'][index]!,
      dimId: V3_BODY_FOR_PULL[pull],
      label: { nameZh: GRAVITY_DEFINITIONS_V4[pull].name, displayCode: pull, nameEn: GRAVITY_DEFINITIONS_V4[pull].english },
      scorePct: result.gravityProfile[pull],
    }))
    return {
      version: result.portraitVersion, cosmicId: bound.cosmicId,
      signature: { id: bound.signatureId.toLowerCase(), name: signatureCopy?.[0] ?? 'INNER PORTRAIT', subtitle: signatureCopy?.[1] ?? '你的个人引力画像', declaration: '' },
      statement: result.personalStatement, relationshipTitle: '',
      shareDescription: result.fivePortraitModules.centerOfGravity.body,
      closingQuote: selected ? displayTrackText(selected) : result.fivePortraitModules.nextTrajectory.headline,
      bound, generated, pullCards, identityLabel: 'PERSONAL GRAVITY V4',
    }
  }

  if (source.kind === 'v3') {
    const result = source.result
    const bound = bindPortraitV3ToUniverse(result)
    const generated = generateUniverse(bound.simulationParams, bound.gravityProfileInput)
    presentV3UniverseBodies(generated.bodies, result)
    const pullCards: PosterPull[] = [result.primaryPull, result.secondaryPull, result.thirdPull].map((pull, index) => ({
      role: result.dualCore && index < 2 ? 'CLOSEST PULLS' : ['PRIMARY PULL', 'SECONDARY PULL', 'THIRD PULL'][index]!,
      dimId: V3_BODY_FOR_PULL[pull],
      label: { nameZh: fundamentalPulls[pull].nameZh, displayCode: pull, nameEn: fundamentalPulls[pull].nameEn },
      scorePct: result.gravityProfile[pull],
    }))
    return {
      version: result.version, cosmicId: bound.cosmicId,
      signature: { id: 'many_body_theory', name: 'INNER PORTRAIT', subtitle: '你的个人引力画像', declaration: '' } as const,
      statement: result.personalStatement,
      relationshipTitle: '',
      shareDescription: result.portrait.centerOfGravity.description,
      closingQuote: result.portrait.nextTrajectory.description.split('。')[0] + '。',
      bound, generated, pullCards, identityLabel: 'PERSONAL GRAVITY V3',
    }
  }

  const isSnapshot = source.kind === 'snapshot'
  const gravityLabels = isSnapshot ? source.snapshot.gravityLabels : source.result.gravityLabels
  const gravityProfile = isSnapshot ? source.snapshot.gravityProfile : source.result.gravityProfile
  const pullCards: PosterPull[] = (['primary', 'secondary', 'hidden'] as const).map((key) => {
    const dimKey = gravityLabels[key]
    const dimId = DIMENSION_KEY_TO_ID[dimKey]
    return { role: { primary: '核心主引力', secondary: '次级引力', hidden: '潜流引力' }[key], dimId, label: GRAVITY_LABEL_COPY[dimId], scorePct: gravityProfile?.[dimKey] ?? null }
  })
  return {
    version: isSnapshot ? source.snapshot.version : source.result.version,
    cosmicId: isSnapshot ? source.snapshot.cosmicId : source.result.share.cosmicId,
    signature: isSnapshot ? source.snapshot.signature : source.result.signature,
    statement: isSnapshot ? source.snapshot.portrait.statement : source.result.gravityPortrait?.statement,
    relationshipTitle: isSnapshot ? source.snapshot.portrait.relationshipTitle : source.result.insights.relationshipTitle,
    shareDescription: isSnapshot ? source.snapshot.portrait.shareDescription : source.result.share.description,
    closingQuote: isSnapshot ? source.snapshot.portrait.closing : source.result.gravityPortrait?.futureDeclaration ?? source.result.portrait.closing,
    bound: isSnapshot ? bindPublicShareSnapshotToUniverseConfig(source.snapshot) : bindResultToUniverseConfig(source.result),
    generated: isSnapshot ? generateUniverseFromShareSnapshot(source.snapshot) : generateUniverseFromResult(source.result),
    pullCards, identityLabel: 'COSMIC SIGNATURE',
  }
}

/** Render an immutable 1080 × 1920 archive with the existing universe and poster renderers. */
export async function renderPersonalGravityPoster(
  input: PersonalGravityResult | PosterSource,
): Promise<HTMLCanvasElement> {
  await waitForFontsWithTimeout(FONT_READY_TIMEOUT_MS)
  const source: PosterSource = 'kind' in input ? input : { kind: 'result', result: input }
  const {
    version, cosmicId, signature, statement, relationshipTitle, shareDescription,
    closingQuote, bound, generated, pullCards, identityLabel,
  } = posterContent(source)

  const canvas = document.createElement('canvas')
  canvas.width = POSTER_WIDTH
  canvas.height = POSTER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('Failed to create 2D canvas context for share card poster')
  }

  // 1. Deep Obsidian Observatory Background + Vignette
  ctx.fillStyle = '#06070A'
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

  const outerGrad = ctx.createRadialGradient(
    POSTER_WIDTH * 0.5,
    POSTER_HEIGHT * 0.44,
    80,
    POSTER_WIDTH * 0.5,
    POSTER_HEIGHT * 0.48,
    POSTER_HEIGHT * 0.68,
  )
  outerGrad.addColorStop(0, 'rgba(20, 24, 32, 0.42)')
  outerGrad.addColorStop(1, 'rgba(3, 4, 6, 0.85)')
  ctx.fillStyle = outerGrad
  ctx.fillRect(0, 0, POSTER_WIDTH, POSTER_HEIGHT)

  const margin = 56
  ctx.strokeStyle = 'rgba(234, 231, 224, 0.14)'
  ctx.lineWidth = 1.25
  ctx.strokeRect(margin, margin, POSTER_WIDTH - margin * 2, POSTER_HEIGHT - margin * 2)

  // 2. Top Brand Header
  const padX = 96
  const contentW = POSTER_WIDTH - padX * 2
  const displayFont = '"Space Grotesk", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
  const monoFont = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  const zhFont = '"Noto Sans SC", "PingFang SC", "Hiragino Sans GB", -apple-system, sans-serif'

  ctx.fillStyle = '#EAE7E0'
  ctx.font = `500 26px ${displayFont}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('P E R S O N A L   G R A V I T Y', padX, 132)

  ctx.fillStyle = 'rgba(234, 231, 224, 0.48)'
  ctx.font = `400 18px ${monoFont}`
  ctx.textAlign = 'right'
  ctx.fillText(`ARCHIVE V${version} · SELF-EXPLORATION`, POSTER_WIDTH - padX, 130)
  ctx.textAlign = 'left'

  ctx.strokeStyle = 'rgba(234, 231, 224, 0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX, 158)
  ctx.lineTo(POSTER_WIDTH - padX, 158)
  ctx.stroke()

  // 3. Cosmic Signature Title (dynamically fit so English titles never truncate), Subtitle & Declaration
  ctx.fillStyle = '#E5B98A'
  ctx.font = `500 18px ${monoFont}`
  ctx.fillText(identityLabel, padX, 206)

  let titleSize = 58
  ctx.font = `500 ${titleSize}px ${displayFont}`
  while (ctx.measureText(signature.name).width > contentW && titleSize > 34) {
    titleSize -= 2
    ctx.font = `500 ${titleSize}px ${displayFont}`
  }
  ctx.fillStyle = '#F4F1EA'
  ctx.fillText(signature.name, padX, 272)

  ctx.fillStyle = 'rgba(234, 231, 224, 0.78)'
  ctx.font = `400 28px ${zhFont}`
  ctx.fillText(signature.subtitle, padX, 320)

  ctx.fillStyle = 'rgba(234, 231, 224, 0.62)'
  ctx.font = `300 23px ${displayFont}`
  if (!statement) ctx.fillText(`“${signature.declaration}”`, padX, 366)

  // 4. Canonical Exclusive Universe Visual Window
  const boxX = padX
  const boxY = statement ? 356 : 408
  const boxW = contentW
  const boxH = 820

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
  camera.setViewport(boxW, boxH)
  camera.fitToBodies(bodies, true, bound.signatureConfig.cameraComposition)

  const primaryBody = bodies.find((b) => b.hierarchyRank === 0) ?? bodies[0]!

  ctx.save()
  ctx.beginPath()
  ctx.rect(boxX, boxY, boxW, boxH)
  ctx.clip()

  renderPosterCosmicAtmosphere(
    ctx,
    boxX,
    boxY,
    boxW,
    boxH,
    camera,
    cosmicId,
    signature.id,
    primaryBody.color,
  )

  ctx.save()
  ctx.translate(boxX, boxY)

  if (signature.id === 'deep_well' || signature.id === 'double_gravity') {
    renderGravitationalField(
      ctx,
      camera,
      bodies,
      gOpts,
      4.2,
      bound.signatureConfig.fieldParameters,
    )
  }

  renderCosmicTopologyAndOrbits(ctx, camera, {
    signature: bound.signatureConfig.id,
    signatureConfig: bound.signatureConfig,
    bodies,
    gravityOptions: gOpts,
    timeSec: 4.2,
    showTrails: true,
    trailsAlpha: 1,
    dustAlpha: 1,
    reducedMotion: false,
  })

  renderOrbitTrails(ctx, camera, bodies, bound.signatureConfig.motionProfile.trailLength)

  const drawOrder = [...bodies].sort((a, b) => a.mass - b.mass)
  for (const body of drawOrder) {
    renderCelestialBody(ctx, camera, body, 4.2, false)
  }

  // M6-03: Collision-free screen-space body labels with leader lines
  renderPosterBodyLabels(ctx, camera, bodies, boxW, boxH)

  ctx.restore()
  ctx.restore()

  // Crisp hairline frame + brass corner ticks
  ctx.strokeStyle = 'rgba(234, 231, 224, 0.16)'
  ctx.lineWidth = 1.25
  ctx.strokeRect(boxX, boxY, boxW, boxH)

  const tick = 14
  ctx.strokeStyle = 'rgba(229, 185, 138, 0.65)'
  ctx.lineWidth = 2
  const corners: [number, number, number, number][] = [
    [boxX, boxY, 1, 1],
    [boxX + boxW, boxY, -1, 1],
    [boxX, boxY + boxH, 1, -1],
    [boxX + boxW, boxY + boxH, -1, -1],
  ]
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + dy * tick)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + dx * tick, cy)
    ctx.stroke()
  }

  // 5. Three Personal Gravity Pull Tags
  if (statement) {
    const statementY = boxY + boxH + 37
    ctx.fillStyle = '#E5B98A'
    ctx.font = `500 15px ${monoFont}`
    ctx.fillText('INNER GRAVITY STATEMENT', padX, statementY)
    ctx.fillStyle = '#F4F1EA'
    ctx.font = `500 29px ${zhFont}`
    ctx.fillText(statement, padX, statementY + 42, boxW)
  }
  const pullsY = boxY + boxH + (statement ? 108 : 54)
  const colGap = 20
  const colW = (boxW - colGap * 2) / 3

  for (const [i, item] of pullCards.entries()) {
    const { dimId, label, scorePct } = item
    const bodyCfg = bodies.find((b) => b.id === dimId)
    const dotColor = bodyCfg?.color ?? '#EAE7E0'

    const cardX = padX + i * (colW + colGap)
    const cardH = 122

    ctx.fillStyle = 'rgba(234, 231, 224, 0.032)'
    ctx.fillRect(cardX, pullsY, colW, cardH)
    ctx.strokeStyle = i === 0 ? 'rgba(229, 185, 138, 0.42)' : 'rgba(234, 231, 224, 0.12)'
    ctx.lineWidth = 1
    ctx.strokeRect(cardX, pullsY, colW, cardH)

    ctx.fillStyle = dotColor
    ctx.beginPath()
    ctx.arc(cardX + 20, pullsY + 28, 5, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = 'rgba(234, 231, 224, 0.6)'
    ctx.font = `400 14px ${zhFont}`
    ctx.fillText(item.role, cardX + 34, pullsY + 33)

    ctx.fillStyle = '#F4F1EA'
    ctx.font = `500 25px ${zhFont}`
    ctx.fillText(label.nameZh, cardX + 18, pullsY + 74)

    ctx.fillStyle = 'rgba(234, 231, 224, 0.56)'
    ctx.font = `400 13.5px ${monoFont}`
    const subText =
      scorePct !== null
        ? `${label.displayCode} · ${label.nameEn} · ${scorePct.toFixed(1)}%`
        : `${label.displayCode} · ${label.nameEn}`
    ctx.fillText(subText, cardX + 18, pullsY + 104, colW - 32)
  }

  // 6. Personalized 50–90 Char Portrait with Kinsoku Punctuation Rules (M6-04)
  const portraitY = pullsY + 178
  ctx.fillStyle = '#E5B98A'
  ctx.font = `500 15px ${monoFont}`
  ctx.fillText(statement ? 'INNER PORTRAIT' : `INNER PORTRAIT · ${relationshipTitle}`, padX, portraitY)

  ctx.fillStyle = '#EAE7E0'
  ctx.font = `400 26px ${zhFont}`
  const lines = wrapTextLinesWithKinsoku((s) => ctx.measureText(s).width, shareDescription, boxW)
  let lineY = portraitY + 46
  for (const line of lines.slice(0, 4)) {
    ctx.fillText(line, padX, lineY)
    lineY += 42
  }

  // 7. Exclusive Closing Quote
  const closingY = statement ? 1748 : 1712
  ctx.strokeStyle = 'rgba(234, 231, 224, 0.12)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padX, closingY - 42)
  ctx.lineTo(POSTER_WIDTH - padX, closingY - 42)
  ctx.stroke()

  ctx.fillStyle = 'rgba(234, 231, 224, 0.88)'
  ctx.font = `400 24px ${displayFont}`
  ctx.fillText(closingQuote, padX, closingY, boxW)

  // 8. Unique Cosmic ID Footer
  const footerY = 1802
  ctx.fillStyle = '#E5B98A'
  ctx.font = `500 22px ${monoFont}`
  ctx.fillText(`COSMIC ID · ${cosmicId}`, padX, footerY)

  ctx.fillStyle = 'rgba(234, 231, 224, 0.42)'
  ctx.font = `400 15px ${zhFont}`
  ctx.textAlign = 'right'
  ctx.fillText('原创自我探索艺术画像 · PERSONAL GRAVITY', POSTER_WIDTH - padX, footerY - 2)
  ctx.textAlign = 'left'

  return canvas
}
