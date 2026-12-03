import { DIMENSION_ID_TO_KEY, DIMENSION_ORDER, SIGNATURE_SLUG_TO_ID } from '../../data/questionBank'
import type { DimensionKey, PersonalGravityResult, SignatureSlug } from '../../types/profile'
import {
  FORBIDDEN_PRIVATE_SHARE_KEYS,
  type PublicShareSnapshot,
} from '../../types/share'
import type { CelestialBodyId, DimensionScores } from '../../types/universe'
import { bindResultToUniverseConfig } from './universeBinding'

export const SHARE_RENDER_VERSION = '2.0'

const VALID_DIMENSION_KEYS = new Set<DimensionKey>([
  'autonomy',
  'connection',
  'creation',
  'achievement',
  'security',
  'exploration',
  'meaning',
])

const VALID_SIGNATURE_SLUGS = new Set<SignatureSlug>(
  Object.keys(SIGNATURE_SLUG_TO_ID) as SignatureSlug[],
)

export interface BuildPublicShareOptions {
  readonly includeGravityProfile: boolean
}

/**
 * Build a strictly sanitized PublicShareSnapshot from a PersonalGravityResult.
 * Strips all 9 raw answers, all hidden behavioral signals, ideal raw counts,
 * and internal tension/reflective diagnostics.
 */
export function buildPublicShareSnapshot(
  result: PersonalGravityResult,
  options: BuildPublicShareOptions = { includeGravityProfile: true },
): PublicShareSnapshot {
  const bound = bindResultToUniverseConfig(result)
  const portrait = result.gravityPortrait

  return {
    version: result.version,
    renderVersion: portrait ? SHARE_RENDER_VERSION : '1.0',
    cosmicId: result.share.cosmicId,
    seed: result.visual.seed,
    signature: {
      id: result.signature.id,
      name: result.signature.name,
      subtitle: result.signature.subtitle,
      declaration: result.signature.declaration,
      summary: result.signature.summary,
    },
    gravityProfile: options.includeGravityProfile ? { ...result.gravityProfile } : null,
    gravityLabels: {
      primary: result.gravityLabels.primary,
      secondary: result.gravityLabels.secondary,
      hidden: result.gravityLabels.hidden,
    },
    portrait: {
      ...(portrait ? { statement: portrait.statement } : {}),
      headline: portrait ? result.signature.name : result.portrait.headline,
      intro: portrait?.shareDescription ?? result.portrait.intro,
      corePull: portrait?.statement ?? result.portrait.corePull,
      relationshipTitle: portrait ? 'INNER GRAVITY' : result.insights.relationshipTitle,
      relationshipCopy: portrait?.shareDescription ?? result.insights.relationshipCopy,
      shareDescription: result.share.description,
      closing: portrait?.futureDeclaration ?? result.portrait.closing,
    },
    universeConfig: {
      signatureId: bound.signatureId,
      seed: result.visual.seed,
      seedCode: result.visual.seedCode,
      normalizedVisualScores: { ...bound.normalizedVisualScores },
      idealDivergence: result.visual.idealDivergence,
      primaryBodies: result.visual.primaryBodies,
      colorTheme: result.visual.colorTheme,
      motionStyle: result.visual.motionStyle,
    },
  }
}

function scanForForbiddenKeys(obj: unknown, path = ''): string | null {
  if (!obj || typeof obj !== 'object') return null
  if (Array.isArray(obj)) {
    for (let i = 0; i < obj.length; i++) {
      const hit = scanForForbiddenKeys(obj[i], `${path}[${i}]`)
      if (hit) return hit
    }
    return null
  }
  const rec = obj as Record<string, unknown>
  for (const key of Object.keys(rec)) {
    if (FORBIDDEN_PRIVATE_SHARE_KEYS.includes(key)) {
      return path ? `${path}.${key}` : key
    }
    const hit = scanForForbiddenKeys(rec[key], path ? `${path}.${key}` : key)
    if (hit) return hit
  }
  return null
}

function isNonEmptyString(v: unknown, maxLen = 400): v is string {
  return typeof v === 'string' && v.trim().length > 0 && v.length <= maxLen
}

/**
 * Strict server & client allowlist validator.
 * Rejects any forbidden private key anywhere in the payload and reconstructs
 * a clean allowlisted PublicShareSnapshot object.
 */
export function sanitizeAndValidatePublicShareSnapshot(raw: unknown): PublicShareSnapshot {
  const forbidden = scanForForbiddenKeys(raw)
  if (forbidden) {
    throw new Error(`Forbidden private field "${forbidden}" is not permitted in public share snapshots`)
  }

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid share snapshot payload')
  }

  const r = raw as Record<string, unknown>
  if (!isNonEmptyString(r.version, 16) || !isNonEmptyString(r.renderVersion, 16)) {
    throw new Error('Missing snapshot version metadata')
  }
  if (!isNonEmptyString(r.cosmicId, 48)) {
    throw new Error('Invalid cosmicId')
  }
  if (typeof r.seed !== 'number' || !Number.isInteger(r.seed) || r.seed < 0 || r.seed > 999_999_999) {
    throw new Error('Invalid numeric seed')
  }

  const sig = r.signature as Record<string, unknown> | undefined
  if (
    !sig ||
    typeof sig !== 'object' ||
    !VALID_SIGNATURE_SLUGS.has(sig.id as SignatureSlug) ||
    !isNonEmptyString(sig.name, 64) ||
    !isNonEmptyString(sig.subtitle, 64) ||
    !isNonEmptyString(sig.declaration, 180) ||
    !isNonEmptyString(sig.summary, 300)
  ) {
    throw new Error('Invalid signature section')
  }

  let gravityProfile: PublicShareSnapshot['gravityProfile'] = null
  if (r.gravityProfile !== null && r.gravityProfile !== undefined) {
    const gp = r.gravityProfile as Record<string, unknown>
    if (typeof gp !== 'object' || Array.isArray(gp)) {
      throw new Error('Invalid gravityProfile')
    }
    const cleanGp = {} as Record<DimensionKey, number>
    let sum = 0
    for (const id of DIMENSION_ORDER) {
      const key = DIMENSION_ID_TO_KEY[id]
      const val = gp[key]
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 100) {
        throw new Error(`Invalid gravityProfile.${key}`)
      }
      cleanGp[key] = Math.round(val * 100) / 100
      sum += cleanGp[key]
    }
    if (Math.abs(sum - 100) > 0.25) {
      throw new Error(`Invalid gravityProfile sum: ${sum}`)
    }
    gravityProfile = cleanGp
  }

  const labels = r.gravityLabels as Record<string, unknown> | undefined
  if (
    !labels ||
    typeof labels !== 'object' ||
    !VALID_DIMENSION_KEYS.has(labels.primary as DimensionKey) ||
    !VALID_DIMENSION_KEYS.has(labels.secondary as DimensionKey) ||
    !VALID_DIMENSION_KEYS.has(labels.hidden as DimensionKey) ||
    labels.primary === labels.secondary ||
    labels.primary === labels.hidden ||
    labels.secondary === labels.hidden
  ) {
    throw new Error('Invalid gravityLabels')
  }

  const portrait = r.portrait as Record<string, unknown> | undefined
  if (
    !portrait ||
    typeof portrait !== 'object' ||
    (portrait.statement !== undefined && !isNonEmptyString(portrait.statement, 120)) ||
    !isNonEmptyString(portrait.headline, 120) ||
    !isNonEmptyString(portrait.intro, 300) ||
    !isNonEmptyString(portrait.corePull, 300) ||
    !isNonEmptyString(portrait.relationshipTitle, 100) ||
    !isNonEmptyString(portrait.relationshipCopy, 200) ||
    !isNonEmptyString(portrait.shareDescription, 240) ||
    !isNonEmptyString(portrait.closing, 160)
  ) {
    throw new Error('Invalid portrait section')
  }

  const ucfg = r.universeConfig as Record<string, unknown> | undefined
  const expectedSigId = SIGNATURE_SLUG_TO_ID[sig.id as SignatureSlug]
  if (
    !ucfg ||
    typeof ucfg !== 'object' ||
    ucfg.signatureId !== expectedSigId ||
    typeof ucfg.seed !== 'number' ||
    !Number.isInteger(ucfg.seed) ||
    !isNonEmptyString(ucfg.seedCode, 24) ||
    typeof ucfg.idealDivergence !== 'number' ||
    !Number.isFinite(ucfg.idealDivergence) ||
    ucfg.idealDivergence < 0 ||
    ucfg.idealDivergence > 1 ||
    typeof ucfg.primaryBodies !== 'number' ||
    !Number.isInteger(ucfg.primaryBodies) ||
    ucfg.primaryBodies < 0 ||
    ucfg.primaryBodies > 7 ||
    !isNonEmptyString(ucfg.colorTheme, 64) ||
    !isNonEmptyString(ucfg.motionStyle, 64)
  ) {
    throw new Error('Invalid universeConfig section')
  }

  const rawScores = ucfg.normalizedVisualScores as Record<string, unknown> | undefined
  if (!rawScores || typeof rawScores !== 'object') {
    throw new Error('Invalid universeConfig.normalizedVisualScores')
  }
  const cleanVisualScores = {} as Record<CelestialBodyId, number>
  for (const id of DIMENSION_ORDER) {
    const v = rawScores[id]
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) {
      throw new Error(`Invalid normalizedVisualScores.${id}`)
    }
    cleanVisualScores[id] = Math.round(v * 100) / 100
  }

  return {
    version: r.version.trim(),
    renderVersion: r.renderVersion.trim(),
    cosmicId: r.cosmicId.trim(),
    seed: r.seed,
    signature: {
      id: sig.id as SignatureSlug,
      name: (sig.name as string).trim(),
      subtitle: (sig.subtitle as string).trim(),
      declaration: (sig.declaration as string).trim(),
      summary: (sig.summary as string).trim(),
    },
    gravityProfile,
    gravityLabels: {
      primary: labels.primary as DimensionKey,
      secondary: labels.secondary as DimensionKey,
      hidden: labels.hidden as DimensionKey,
    },
    portrait: {
      ...(typeof portrait.statement === 'string' ? { statement: portrait.statement.trim() } : {}),
      headline: (portrait.headline as string).trim(),
      intro: (portrait.intro as string).trim(),
      corePull: (portrait.corePull as string).trim(),
      relationshipTitle: (portrait.relationshipTitle as string).trim(),
      relationshipCopy: (portrait.relationshipCopy as string).trim(),
      shareDescription: (portrait.shareDescription as string).trim(),
      closing: (portrait.closing as string).trim(),
    },
    universeConfig: {
      signatureId: expectedSigId,
      seed: ucfg.seed as number,
      seedCode: (ucfg.seedCode as string).trim(),
      normalizedVisualScores: cleanVisualScores as DimensionScores,
      idealDivergence: Math.round((ucfg.idealDivergence as number) * 1000) / 1000,
      primaryBodies: ucfg.primaryBodies as number,
      colorTheme: (ucfg.colorTheme as string).trim(),
      motionStyle: (ucfg.motionStyle as string).trim(),
    },
  }
}
