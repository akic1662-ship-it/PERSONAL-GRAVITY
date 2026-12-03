import {
  DIMENSION_ID_TO_KEY,
  DIMENSION_ORDER,
  DIRECT_QUESTION_IDS,
  IDEAL_QUESTION_IDS,
  OBSERVED_QUESTION_IDS,
  getQuestionDefinition,
  QUESTION_BANK_VERSION,
  QUESTION_ORDER,
  REFLECTIVE_QUESTION_IDS,
  TENSION_OPTION_IDS,
} from '../../data/questionBank'
import type {
  AnswerMap,
  BehaviorSignalHit,
  BehaviorSignalId,
  ClassifierMetrics,
  DimensionProfileRecord,
  QuestionBankVersion,
  QuestionId,
  ScoringResult,
} from '../../types/profile'
import type { CelestialBodyId, DimensionScores } from '../../types/universe'

const OBSERVED_TOTAL_RAW = 14
const IDEAL_TOTAL_RAW = 4
const REFLECTIVE_TOTAL_RAW = 4
const LN_7 = Math.log(7)

function createZeroRaw(): Record<CelestialBodyId, number> {
  return { AU: 0, CO: 0, CR: 0, AC: 0, SE: 0, EX: 0, ME: 0 }
}

function toProfileRecord(scores: DimensionScores): DimensionProfileRecord {
  return {
    autonomy: scores.AU,
    connection: scores.CO,
    creation: scores.CR,
    achievement: scores.AC,
    security: scores.SE,
    exploration: scores.EX,
    meaning: scores.ME,
  }
}

function roundScore(val: number): number {
  return Math.round(val * 100) / 100
}

/**
 * Deterministically sort dimensions descending by value, breaking ties strictly
 * by fixed DIMENSION_ORDER [AU, CO, CR, AC, SE, EX, ME].
 */
export function rankDimensionsStable(
  values: Readonly<Record<CelestialBodyId, number>>,
): CelestialBodyId[] {
  return [...DIMENSION_ORDER].sort((a, b) => {
    const diff = values[b] - values[a]
    if (Math.abs(diff) > 1e-9) return diff
    return DIMENSION_ORDER.indexOf(a) - DIMENSION_ORDER.indexOf(b)
  })
}

/**
 * Validate that all 9 questions have valid, matching option IDs.
 */
export function validateAnswers(answers: Partial<AnswerMap>, version: QuestionBankVersion = QUESTION_BANK_VERSION): asserts answers is AnswerMap {
  for (const qid of QUESTION_ORDER) {
    const optId = answers[qid]
    if (!optId) {
      throw new Error(`Missing answer for question ${qid}`)
    }
    if (!getQuestionDefinition(qid, version).options.some((option) => option.id === optId)) {
      throw new Error(`Invalid option "${optId}" for question ${qid}`)
    }
  }
}

/**
 * PART 2 · Deterministic Scoring Engine.
 * Strictly separates GRAVITY PROFILE (Q01–Q06 + Q09, raw sum = 14)
 * from IDEAL PROFILE (Q07 + Q08, raw sum = 4) and extracts all classifier metrics
 * and auxiliary behavioral signals.
 */
export function computeScoring(answers: AnswerMap, version: QuestionBankVersion = QUESTION_BANK_VERSION): ScoringResult {
  validateAnswers(answers, version)

  const observedRaw = createZeroRaw()
  const idealRaw = createZeroRaw()
  const reflectiveProfile = createZeroRaw()
  const directProfile = createZeroRaw()

  const signalTracker = new Map<BehaviorSignalId, { count: number; sources: QuestionId[] }>()

  for (const qid of OBSERVED_QUESTION_IDS) {
    const opt = getQuestionDefinition(qid, version).options.find((option) => option.id === answers[qid])!
    for (let i = 0; i < DIMENSION_ORDER.length; i++) {
      const dim = DIMENSION_ORDER[i]!
      const delta = opt.vector[i]!
      observedRaw[dim] += delta
      if (REFLECTIVE_QUESTION_IDS.includes(qid)) {
        reflectiveProfile[dim] += delta
      }
      if (DIRECT_QUESTION_IDS.includes(qid)) {
        directProfile[dim] += delta
      }
    }

    if (opt.signal) {
      const existing = signalTracker.get(opt.signal)
      if (existing) {
        existing.count += 1
        existing.sources.push(qid)
      } else {
        signalTracker.set(opt.signal, { count: 1, sources: [qid] })
      }
    }
  }

  for (const qid of IDEAL_QUESTION_IDS) {
    const opt = getQuestionDefinition(qid, version).options.find((option) => option.id === answers[qid])!
    for (let i = 0; i < DIMENSION_ORDER.length; i++) {
      const dim = DIMENSION_ORDER[i]!
      idealRaw[dim] += opt.vector[i]!
    }
  }

  // Exact percentage scores (raw / 14 * 100 and raw / 4 * 100)
  const observedScoresExact: Record<CelestialBodyId, number> = createZeroRaw()
  const observedScoresDisplay: Record<CelestialBodyId, number> = createZeroRaw()
  const idealScores: Record<CelestialBodyId, number> = createZeroRaw()

  for (const dim of DIMENSION_ORDER) {
    observedScoresExact[dim] = (observedRaw[dim] / OBSERVED_TOTAL_RAW) * 100
    observedScoresDisplay[dim] = roundScore(observedScoresExact[dim])
    idealScores[dim] = roundScore((idealRaw[dim] / IDEAL_TOTAL_RAW) * 100)
  }

  const rankedDimensions = rankDimensionsStable(observedScoresExact)
  const primaryDimension = rankedDimensions[0]!
  const secondaryDimension = rankedDimensions[1]!
  const hiddenDimension = rankedDimensions[2]!

  const top1 = observedScoresExact[primaryDimension]
  const top2 = observedScoresExact[secondaryDimension]
  const top3 = observedScoresExact[hiddenDimension]
  const gap12 = top1 - top2
  const gap23 = top2 - top3
  const top3Sum = top1 + top2 + top3

  let breadth10 = 0
  let breadth12 = 0
  for (const dim of DIMENSION_ORDER) {
    const sc = observedScoresExact[dim]
    if (sc >= 10) breadth10++
    if (sc >= 12) breadth12++
  }

  // Normalized Shannon entropy in [0, 1], safely skipping zero-probability dimensions
  let rawEntropy = 0
  for (const dim of DIMENSION_ORDER) {
    const p = observedRaw[dim] / OBSERVED_TOTAL_RAW
    if (p > 0) {
      rawEntropy -= p * Math.log(p)
    }
  }
  const entropy = Math.max(0, Math.min(1, rawEntropy / LN_7))

  // Cosine similarity between GRAVITY PROFILE and IDEAL PROFILE
  let dot = 0
  let normObsSq = 0
  let normIdealSq = 0
  for (const dim of DIMENSION_ORDER) {
    const o = observedScoresExact[dim]
    const id = idealScores[dim]
    dot += o * id
    normObsSq += o * o
    normIdealSq += id * id
  }
  const denom = Math.sqrt(normObsSq) * Math.sqrt(normIdealSq)
  const idealAlignment = denom > 1e-9 ? Math.max(0, Math.min(1, dot / denom)) : 0

  const idealDimensions = DIMENSION_ORDER.filter((d) => idealScores[d] > 0)
  const idealTopMatch = idealDimensions.some(
    (d) => d === primaryDimension || d === secondaryDimension,
  )

  // Tension index: hits in {Q03_C, Q03_D, Q04_C, Q06_C, Q06_D} + clear ideal/reality divergence
  let tensionIndex = 0
  for (const qid of OBSERVED_QUESTION_IDS) {
    if (TENSION_OPTION_IDS.has(answers[qid])) {
      tensionIndex += 1
    }
  }
  if (idealAlignment < 0.45) {
    tensionIndex += 1
  }

  // Reflective dominance & direct rank for primary gravity pull
  const reflectiveDominance = reflectiveProfile[primaryDimension] / REFLECTIVE_TOTAL_RAW
  const directRanked = rankDimensionsStable(directProfile)
  const directRank = directRanked.indexOf(primaryDimension) + 1 // 1-based rank

  const signals: Partial<Record<BehaviorSignalId, BehaviorSignalHit>> = {}
  const signalList: BehaviorSignalHit[] = []
  for (const [id, info] of signalTracker.entries()) {
    const hit: BehaviorSignalHit = {
      id,
      count: info.count,
      sources: [...info.sources],
    }
    signals[id] = hit
    signalList.push(hit)
  }

  const metrics: ClassifierMetrics = {
    top1: roundScore(top1),
    top2: roundScore(top2),
    top3: roundScore(top3),
    gap12: roundScore(gap12),
    gap23: roundScore(gap23),
    breadth10,
    breadth12,
    top3Sum: roundScore(top3Sum),
    entropy: Math.round(entropy * 10000) / 10000,
    idealAlignment: Math.round(idealAlignment * 10000) / 10000,
    idealDimensions,
    idealTopMatch,
    tensionIndex,
    reflectiveProfile,
    directProfile,
    reflectiveDominance: Math.round(reflectiveDominance * 10000) / 10000,
    directRank,
    primaryDimension,
    secondaryDimension,
    hiddenDimension,
  }

  return {
    answers: { ...answers },
    observedRaw,
    observedScores: observedScoresDisplay,
    gravityProfile: toProfileRecord(observedScoresDisplay),
    idealRaw,
    idealScores,
    idealProfile: toProfileRecord(idealScores),
    rankedDimensions,
    signals,
    signalList,
    metrics,
  }
}

export function getDimensionKey(id: CelestialBodyId) {
  return DIMENSION_ID_TO_KEY[id]
}
