import {
  GRAVITY_MATRIX_V3, GRAVITY_ORDER_V3, GRAVITY_WEIGHTS_V3, IDEAL_PULL_V3, type WeightedQuestionV3,
} from '../../data/gravityScoringMatrixV3'
import { isV3Option, type GravityId, type V3Answers } from '../../data/questionBankV3'
import { QUESTION_ORDER } from '../../data/questionBank'
import type { EvidenceProfileV3, GravityDistributionV3, GravityScoringV3 } from '../../types/portraitV3'

const weightedQuestions = Object.keys(GRAVITY_WEIGHTS_V3) as WeightedQuestionV3[]
const situationQuestions = new Set<WeightedQuestionV3>(['Q01', 'Q02', 'Q03', 'Q04', 'Q05'])

export function gravityRecordV3<T>(getValue: (id: GravityId, index: number) => T): Record<GravityId, T> {
  return Object.fromEntries(GRAVITY_ORDER_V3.map((id, index) => [id, getValue(id, index)])) as Record<GravityId, T>
}

function singlePull(pull: GravityId): EvidenceProfileV3 {
  return { pull, distribution: gravityRecordV3((id) => id === pull ? 100 : 0) }
}

function pullFromContribution(contribution: GravityDistributionV3): EvidenceProfileV3 {
  const pull = GRAVITY_ORDER_V3.find((id) => contribution[id] > 0)
  if (!pull) throw new Error('Missing single-pull contribution')
  return singlePull(pull)
}

export function scoreGravityV3(answers: Readonly<V3Answers>): GravityScoringV3 {
  for (const id of QUESTION_ORDER) {
    if (!isV3Option(id, answers[id])) throw new Error(`Invalid V3 answer for ${id}`)
  }

  const weightedRaw = gravityRecordV3(() => 0)
  const situationalRaw = gravityRecordV3(() => 0)
  const supportingQuestionIds = gravityRecordV3<WeightedQuestionV3[]>(() => [])
  const questionContributions = {} as Record<WeightedQuestionV3, GravityDistributionV3 | null>
  let activeWeight = 0
  let situationalWeight = 0

  for (const questionId of weightedQuestions) {
    const vector = GRAVITY_MATRIX_V3[answers[questionId]]
    if (vector === undefined) throw new Error(`Missing scoring vector for ${answers[questionId]}`)
    if (vector === null) {
      questionContributions[questionId] = null
      continue
    }
    const weight = GRAVITY_WEIGHTS_V3[questionId]
    activeWeight += weight
    const situational = situationQuestions.has(questionId)
    if (situational) situationalWeight += weight
    questionContributions[questionId] = gravityRecordV3((id, index) => {
      const score = weight * vector[index]! / 2
      weightedRaw[id] += score
      if (situational) situationalRaw[id] += score
      if (score > 0) supportingQuestionIds[id].push(questionId)
      return score
    })
  }

  const ranked = [...GRAVITY_ORDER_V3].sort((a, b) => weightedRaw[b] - weightedRaw[a])
  const [primaryPull, secondaryPull, thirdPull] = [ranked[0]!, ranked[1]!, ranked[2]!]
  const idealPull = IDEAL_PULL_V3[answers.Q08]
  if (!idealPull) throw new Error(`Missing ideal pull for ${answers.Q08}`)
  const actual = questionContributions.Q09

  return {
    scoringVersion: '1.0', activeWeight, weightedRaw, questionContributions, supportingQuestionIds,
    gravityProfile: gravityRecordV3((id) => weightedRaw[id] / activeWeight * 100),
    situationalProfile: gravityRecordV3((id) => situationalRaw[id] / situationalWeight * 100),
    protectionProfile: pullFromContribution(questionContributions.Q06!),
    priorityProfile: pullFromContribution(questionContributions.Q07!),
    idealProfile: singlePull(idealPull),
    actualOrbitProfile: actual ? pullFromContribution(actual) : null,
    primaryPull, secondaryPull, thirdPull,
    dualCore: (weightedRaw[primaryPull] - weightedRaw[secondaryPull]) * 100 < activeWeight * 5,
  }
}

// Allocate display rounding remainders by descending fraction, then canonical order.
export function displayGravityV3(profile: GravityDistributionV3): GravityDistributionV3 {
  const scaled = gravityRecordV3((id) => Math.floor(profile[id] * 100))
  const remainder = 10000 - GRAVITY_ORDER_V3.reduce((sum, id) => sum + scaled[id], 0)
  const order = [...GRAVITY_ORDER_V3].sort((a, b) =>
    (profile[b] * 100 - scaled[b]) - (profile[a] * 100 - scaled[a]),
  )
  for (const id of order.slice(0, remainder)) scaled[id] += 1
  return gravityRecordV3((id) => scaled[id] / 100)
}
