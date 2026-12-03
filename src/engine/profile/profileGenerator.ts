import {
  GRAVITY_LABEL_COPY,
  getPairwiseRelationship,
  resolveSpecialInsight,
  selectClosingQuote,
  SIGNATURE_COPY_LIBRARY,
} from '../../data/profileCopyLibrary'
import {
  DIMENSION_ID_TO_KEY,
  DIMENSION_ORDER,
  OPTION_MAP,
  getQuestionDefinition,
  LEGACY_QUESTION_BANK_VERSION,
  QUESTION_BANK_VERSION,
  QUESTION_ORDER,
} from '../../data/questionBank'
import type {
  AnswerMap,
  ClassifierThresholds,
  OptionId,
  PersonalGravityResult,
  QuestionBankVersion,
  QuestionId,
} from '../../types/profile'
import { hashSeed } from '../generator/seedRandom'
import { GravityPortraitEngine } from './gravityPortraitEngine'
import { computeScoring, validateAnswers } from './scoringEngine'
import { ACTIVE_CLASSIFIER_THRESHOLDS, classifyCosmicSignature } from './signatureClassifier'

export const PROFILE_RESULT_VERSION = QUESTION_BANK_VERSION

export interface GenerateProfileOptions {
  questionBankVersion?: QuestionBankVersion
  thresholds?: ClassifierThresholds
  previousClosingQuote?: string | null
}

/**
 * Encode a 9-question AnswerMap into a compact, deterministic 9-letter URL token
 * (e.g. "ADACABABA") so any personal universe can be revisited via a unique link.
 */
export function encodeAnswersToToken(answers: AnswerMap, version: QuestionBankVersion = QUESTION_BANK_VERSION): string {
  validateAnswers(answers, version)
  return QUESTION_ORDER.map((qid) => OPTION_MAP[answers[qid]].option.letter).join('')
}

/**
 * Decode an internal fixture token against the caller-provided bank version.
 * Public URLs use opaque share IDs.
 */
export function decodeAnswersFromToken(
  token: string | null | undefined,
  version: QuestionBankVersion,
): AnswerMap | null {
  if (!token) return null
  const normalized = token.trim().toUpperCase()
  if (normalized.length !== QUESTION_ORDER.length) return null

  const out = {} as AnswerMap
  for (let i = 0; i < QUESTION_ORDER.length; i++) {
    const qid: QuestionId = QUESTION_ORDER[i]!
    const letter = normalized[i]!
    const qDef = getQuestionDefinition(qid, version)
    const match = qDef.options.find((o) => o.letter === letter)
    if (!match) return null
    out[qid] = match.id as OptionId
  }
  return out
}

/**
 * Build a deterministic 6-digit numeric seed and Cosmic ID from (version, answers).
 * Guarantees identical answers always produce identical seed, Cosmic ID, and universe.
 */
export function computeDeterministicCosmicIdentity(
  answers: AnswerMap,
  signatureCode: string,
  version: QuestionBankVersion = PROFILE_RESULT_VERSION,
): { seed: number; seedCode: string; cosmicId: string } {
  const token = encodeAnswersToToken(answers, version)
  const identityKey = `PERSONAL-GRAVITY::v${version}::${token}`
  const rawHash = hashSeed(identityKey)
  const seed = 100000 + (rawHash % 900000) // Always 6 digits [100000, 999999]
  const hexTag = rawHash.toString(36).toUpperCase().slice(0, 4).padStart(4, '0')
  const seedCode = `PG-${hexTag}`
  const suffix = version === LEGACY_QUESTION_BANK_VERSION ? '' : `-${hashSeed(`ID::${identityKey}`).toString(36).toUpperCase()}`
  const cosmicId = `PG-${signatureCode}-${seed}${suffix}`
  return { seed, seedCode, cosmicId }
}

/**
 * Assemble a cohesive 50–90 character Chinese inner portrait from deterministic parts
 * (signature intro + relationship lens / special insight) without contradictions.
 */
function buildShareDescription(
  portraitIntro: string,
  relationshipCopy: string,
  specialCopy: string | null,
  primaryPullDesc: string,
): string {
  const base = specialCopy ? `${portraitIntro}${specialCopy}` : `${portraitIntro}${relationshipCopy}`
  if (base.length >= 50 && base.length <= 90) {
    return base
  }
  if (base.length < 50) {
    const extended = `${base}${primaryPullDesc}`
    return extended.length <= 90 ? extended : extended.slice(0, 90)
  }
  if (portraitIntro.length >= 50 && portraitIntro.length <= 90) {
    return portraitIntro
  }
  return base.slice(0, 90)
}

/**
 * PART 5 & PART 7 · Deterministic Personal Gravity Profile Generator.
 * Pure rule-based synthesis: zero AI calls, identical output for identical answers + rule version.
 */
export function generatePersonalGravityResult(
  answers: AnswerMap,
  options: GenerateProfileOptions = {},
): PersonalGravityResult {
  const thresholds = options.thresholds ?? ACTIVE_CLASSIFIER_THRESHOLDS
  const version = options.questionBankVersion ?? PROFILE_RESULT_VERSION
  const scoring = computeScoring(answers, version)
  const classification = classifyCosmicSignature(scoring, thresholds)

  const sigCopy = SIGNATURE_COPY_LIBRARY[classification.signatureSlug]
  const primaryId = scoring.metrics.primaryDimension
  const secondaryId = scoring.metrics.secondaryDimension
  const hiddenId = scoring.metrics.hiddenDimension

  const primaryLabel = GRAVITY_LABEL_COPY[primaryId]
  const secondaryLabel = GRAVITY_LABEL_COPY[secondaryId]
  const hiddenLabel = GRAVITY_LABEL_COPY[hiddenId]
  const relationship = getPairwiseRelationship(primaryId, secondaryId)
  const special = resolveSpecialInsight(scoring, classification.signatureSlug)
  const closing = selectClosingQuote(
    classification.signatureSlug,
    primaryId,
    secondaryId,
    version === LEGACY_QUESTION_BANK_VERSION ? options.previousClosingQuote : undefined,
  )

  const identity = computeDeterministicCosmicIdentity(
    answers,
    sigCopy.code,
    version,
  )

  const corePull = `主引力指向「${primaryLabel.nameZh} · ${primaryLabel.shareTag}」——${primaryLabel.description}次引力「${secondaryLabel.nameZh}」与潜流「${hiddenLabel.nameZh}」共同塑造着你的轨道层次。`
  const innerTension = special ? special.copy : relationship.copy
  const gravityPortrait = version === PROFILE_RESULT_VERSION ? GravityPortraitEngine.generate({
    answers,
    gravityProfile: scoring.gravityProfile,
    idealProfile: scoring.idealProfile,
    behaviorSignals: scoring.signalList,
    cosmicSignature: classification.signatureSlug,
  }) : undefined
  const shareDescription = gravityPortrait?.shareDescription ?? buildShareDescription(
    sigCopy.portraitIntro,
    relationship.copy,
    special?.copy ?? null,
    primaryLabel.description,
  )

  const idealDivergence = Math.round((1 - scoring.metrics.idealAlignment) * 1000) / 1000

  const result: PersonalGravityResult = {
    version,
    ...(gravityPortrait ? { gravityPortrait } : {}),
    answers: { ...answers },
    gravityProfile: scoring.gravityProfile,
    idealProfile: scoring.idealProfile,
    signature: {
      id: classification.signatureSlug,
      name: sigCopy.name,
      subtitle: sigCopy.subtitle,
      declaration: sigCopy.declaration,
      summary: sigCopy.portraitIntro,
    },
    gravityLabels: {
      primary: DIMENSION_ID_TO_KEY[primaryId],
      secondary: DIMENSION_ID_TO_KEY[secondaryId],
      hidden: DIMENSION_ID_TO_KEY[hiddenId],
    },
    insights: {
      relationship: relationship.key,
      relationshipTitle: relationship.title,
      relationshipCopy: relationship.copy,
      special,
    },
    portrait: {
      headline: `${sigCopy.name} · ${relationship.title}`,
      intro: sigCopy.portraitIntro,
      corePull,
      innerTension,
      closing,
    },
    visual: {
      seed: identity.seed,
      seedCode: identity.seedCode,
      signature: classification.signatureSlug,
      signatureId: classification.signatureId,
      primaryBodies: sigCopy.primaryBodies,
      colorTheme: sigCopy.colorTheme,
      motionStyle: sigCopy.motionStyle,
      idealDivergence,
    },
    share: {
      headline: sigCopy.name,
      description: shareDescription,
      cosmicId: identity.cosmicId,
    },
    metrics: scoring.metrics,
    signals: scoring.signalList,
  }

  validatePersonalGravityResult(result)
  return result
}

/**
 * Runtime schema & numerical integrity validator for PersonalGravityResult (PART 7).
 */
export function validatePersonalGravityResult(result: PersonalGravityResult): void {
  if (!result || (result.version !== PROFILE_RESULT_VERSION && result.version !== LEGACY_QUESTION_BANK_VERSION)) {
    throw new Error(`Invalid result version: ${result?.version}`)
  }
  validateAnswers(result.answers, result.version)

  let gravitySum = 0
  let idealSum = 0
  for (const id of DIMENSION_ORDER) {
    const key = DIMENSION_ID_TO_KEY[id]
    const g = result.gravityProfile[key]
    const i = result.idealProfile[key]
    if (!Number.isFinite(g) || g < 0 || g > 100) {
      throw new Error(`Invalid gravityProfile.${key}: ${g}`)
    }
    if (!Number.isFinite(i) || i < 0 || i > 100) {
      throw new Error(`Invalid idealProfile.${key}: ${i}`)
    }
    gravitySum += g
    idealSum += i
  }

  if (Math.abs(gravitySum - 100) > 0.15) {
    throw new Error(`gravityProfile sum must equal 100, got ${gravitySum}`)
  }
  if (Math.abs(idealSum - 100) > 0.15) {
    throw new Error(`idealProfile sum must equal 100, got ${idealSum}`)
  }

  if (
    !result.signature.id ||
    !result.signature.name ||
    !result.signature.subtitle ||
    !result.signature.declaration
  ) {
    throw new Error('Missing required signature fields')
  }

  if (
    result.gravityLabels.primary === result.gravityLabels.secondary ||
    result.gravityLabels.primary === result.gravityLabels.hidden ||
    result.gravityLabels.secondary === result.gravityLabels.hidden
  ) {
    throw new Error('Gravity labels primary/secondary/hidden must be distinct')
  }

  if (!result.portrait.intro || !result.portrait.closing || !result.share.cosmicId) {
    throw new Error('Missing required portrait or share fields')
  }
}
