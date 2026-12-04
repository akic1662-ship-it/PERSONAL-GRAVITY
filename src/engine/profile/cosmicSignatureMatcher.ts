import type { SignatureV4 } from '../../data/cosmicSignatureCopyV4'
import { SIGNATURE_RULES_V4 as C, V4_EVIDENCE_SOURCES as SOURCES } from '../../data/cosmicSignatureRulesV4'
import { GRAVITY_ORDER_V4 as ORDER, OPTION_SCORES_V4, PROFILE_QUESTIONS, type GravityV4, type GravityVectorV4 } from '../../data/gravityScoringV4'
import type { V4Answers } from '../../data/questionBankV4'
import type { QuestionId } from '../../types/profile'

type Source = typeof SOURCES[QuestionId]
export interface SignatureEvidenceV4 {
  answers: V4Answers
  gravityProfile: GravityVectorV4
  weightedRaw: GravityVectorV4
  evidenceByGravity: Record<GravityV4, readonly QuestionId[]>
  protectionProfile: { pull: GravityV4 }
  memoryProfile: { pull: GravityV4 }
  idealProfile: { pull: GravityV4 }
}

const distinct = <T>(items: readonly T[]) => [...new Set(items)]
const sourcesFor = (questions: readonly QuestionId[]): Source[] => distinct(questions.map(id => SOURCES[id]))
const supportCount = (questions: readonly QuestionId[]) => distinct(questions).length
const evidenceRecord = <T>(read: (id: GravityV4) => T) => Object.fromEntries(ORDER.map(id => [id, read(id)])) as Record<GravityV4, T>

export function deriveSignatureFeaturesV4(input: SignatureEvidenceV4) {
  const { weightedRaw: raw, gravityProfile: shares } = input
  const rank = [...ORDER].sort((a, b) => raw[b] - raw[a])
  const [primaryGravity, secondaryGravity, thirdGravity] = rank as [GravityV4, GravityV4, GravityV4, ...GravityV4[]]
  const [top1Share, top2Share, top3Share] = [shares[primaryGravity], shares[secondaryGravity], shares[thirdGravity]]
  const fractions = ORDER.map(id => shares[id] / 100)
  const idealGravity = input.idealProfile.pull
  const protectionGravity = input.protectionProfile.pull
  const memoryGravity = input.memoryProfile.pull
  const evidenceDepth = evidenceRecord(id => {
    const supportingQuestionIds = PROFILE_QUESTIONS.filter(q => input.evidenceByGravity[id].includes(q))
    const supportingEvidenceSources = sourcesFor(supportingQuestionIds)
    return {
      supportingQuestionIds, supportingEvidenceSources, supportingQuestionCount: supportCount(supportingQuestionIds),
      supportingContextCount: supportingEvidenceSources.length, supportingRawScore: raw[id],
    }
  })
  const recurringPatterns = ORDER.flatMap((a, i) => ORDER.slice(i + 1).map((b, j) => {
    const questionIds = PROFILE_QUESTIONS.filter(q => {
      const score = OPTION_SCORES_V4[input.answers[q]]!
      return score[i]! > 0 && score[i + j + 1]! > 0
    })
    return { a, b, questionIds, contextCount: sourcesFor(questionIds).length }
  })).filter(pair => pair.questionIds.length > 0)
  return {
    primaryGravity, secondaryGravity, thirdGravity, top1Share, top2Share, top3Share,
    top1Gap: top1Share - top2Share, top2Gap: top2Share - top3Share,
    gravityConcentration: fractions.reduce((total, p) => total + p * p, 0),
    normalizedEntropy: -fractions.reduce((total, p) => p > 0 ? total + p * Math.log(p) : total, 0) / Math.log(ORDER.length),
    dominantGravityCount: ORDER.filter(id => raw[id] >= C.dominance.meaningfulPoints).length,
    balancedGravityCount: ORDER.filter(id => raw[primaryGravity] - raw[id] <= C.dominance.nearLeaderGap).length,
    distributionSpread: top1Share - shares[rank.at(-1)!],
    evidenceDepth, idealGravity, protectionGravity, memoryGravity,
    idealAlignment: shares[idealGravity] / top1Share,
    idealDeviation: top1Share - shares[idealGravity],
    protectionIdealDifference: protectionGravity !== idealGravity,
    recurringPatterns,
  }
}

export function matchCosmicSignatureV4(input: SignatureEvidenceV4) {
  const f = deriveSignatureFeaturesV4(input)
  const { primaryGravity: primary, secondaryGravity: secondary, thirdGravity: third, idealGravity: ideal, protectionGravity: protection, memoryGravity: memory, evidenceDepth: depth } = f
  const raw = input.weightedRaw
  const [first, second, thirdPoints] = [raw[primary], raw[secondary], raw[third]]
  const topGap = first - second
  const secondGap = second - thirdPoints
  const questions = (id: GravityV4) => depth[id].supportingQuestionIds
  const repeated = (id: GravityV4) => depth[id].supportingQuestionCount >= C.evidence.repeatedQuestions
  const centers = ORDER.filter(id => raw[id] >= C.dominance.meaningfulPoints && repeated(id))
  const coreSituations = questions(primary).filter(q => q !== 'Q08')
  const directionAnchor: QuestionId[] = [...(protection === primary ? ['Q07' as const] : []), ...(memory === primary ? ['Q08' as const] : [])]
  const axis = ideal !== primary && first >= C.axis.primaryMin && raw[ideal] <= C.axis.idealMax &&
    first - raw[ideal] >= C.axis.minGap && coreSituations.length >= C.evidence.repeatedQuestions && directionAnchor.length > 0

  const competitive = C.tension.pairs.some(([a, b]) => (a === protection && b === ideal) || (b === protection && a === ideal))
  // Exclude shared prompts from both sides so split vectors cannot supply rival evidence on their own.
  const exclusive = (a: GravityV4, b: GravityV4) => questions(a).filter(q => !questions(b).includes(q))
  const protectionOnly = exclusive(protection, ideal)
  const idealOnly = exclusive(ideal, protection)
  const tensionEvidence = [...protectionOnly, ...idealOnly]
  const tension = f.protectionIdealDifference && competitive && raw[protection] >= C.tension.minPoints &&
    raw[ideal] >= C.tension.minPoints && repeated(protection) && repeated(ideal) &&
    protectionOnly.length > 0 && idealOnly.length > 0 && sourcesFor(tensionEvidence).length >= C.evidence.recurringContexts

  const spiral = f.recurringPatterns.find(p => p.questionIds.length >= C.spiral.repeatQuestions &&
    p.contextCount >= C.evidence.recurringContexts && raw[p.a] >= C.spiral.minPoints && raw[p.b] >= C.spiral.minPoints)
  const well = first >= C.well.minPoints && repeated(primary) && questions(primary).length >= C.well.minQuestions &&
    depth[primary].supportingContextCount >= C.well.minContexts &&
    coreSituations.length >= C.well.minSituationalQuestions
  const double = second >= C.double.secondMin && topGap <= C.double.maxBalanceGap &&
    first + second >= C.double.minCombined && secondGap >= C.double.minThirdGap && repeated(primary) && repeated(secondary)
  const many = centers.length >= C.many.minimumCenters && thirdPoints >= C.many.thirdMin &&
    first <= C.many.leaderMax && first - thirdPoints <= C.many.maxFirstThirdGap
  const center = first >= C.center.firstMin && topGap >= C.center.minGap &&
    f.gravityConcentration >= C.center.minConcentration && repeated(primary)
  const drift = first <= C.drift.leaderMax && first - thirdPoints <= C.drift.maxFirstThirdGap &&
    f.normalizedEntropy >= C.drift.minEntropy && centers.length <= C.drift.maxSupportedCenters

  type Match = { matched: boolean; reason: string; evidence: readonly QuestionId[] }
  const rules: Record<SignatureV4, Match> = {
    OFF_AXIS: { matched: axis, reason: '综合主引力领先理想方向，并有独立情境和保护或记忆方向支持。', evidence: [...coreSituations, ...directionAnchor, 'Q09'] },
    CHAOTIC_ATTRACTOR: { matched: tension, reason: '保护与理想落在有竞争关系的引力，两侧均有独立答题支持。', evidence: [...tensionEvidence, 'Q07', 'Q09'] },
    SPIRAL_FIELD: { matched: Boolean(spiral), reason: '同一组引力在多个证据来源的选项中重复共现。', evidence: spiral?.questionIds ?? [] },
    DEEP_WELL: { matched: well, reason: '主引力在多个情境和证据来源中重复集中。', evidence: questions(primary) },
    DOUBLE_GRAVITY: { matched: double, reason: '前两股引力接近且共同突出，和第三位拉开距离。', evidence: [...questions(primary), ...questions(secondary)] },
    MANY_BODY_THEORY: { matched: many, reason: '至少三个具有重复答题支持的引力共同构成主要结构。', evidence: centers.flatMap(questions) },
    ONE_TRUE_CENTER: { matched: center, reason: '第一引力明显领先且集中，并有重复答题支持。', evidence: questions(primary) },
    DEEP_DRIFT: { matched: drift, reason: '分布较分散，重复答题支持的引力中心较少。', evidence: PROFILE_QUESTIONS },
  }
  const matchedSignatures = C.priority.filter(id => rules[id].matched)
  // Only structural labels participate in fallback. Never infer tension or recurring depth here.
  const fallback = first >= C.fallback.centerMin && topGap >= C.fallback.centerGap
    ? 'ONE_TRUE_CENTER'
    : second >= C.fallback.dualSecondMin && topGap <= C.fallback.dualBalanceGap && secondGap >= C.fallback.dualThirdGap
      ? 'DOUBLE_GRAVITY'
      : f.dominantGravityCount >= C.fallback.manyCenters || first > C.fallback.manyLeaderAbove
        ? 'MANY_BODY_THEORY'
        : 'DEEP_DRIFT'
  const selectedSignature = matchedSignatures[0] ?? fallback
  const selected = rules[selectedSignature]
  const strictMatch = matchedSignatures.length > 0
  const supportingQuestionIds = distinct(strictMatch ? selected.evidence : PROFILE_QUESTIONS).sort()
  const classificationFit = strictMatch ? (selectedSignature === 'DEEP_DRIFT' ? 'moderate' : 'strong') : 'limited'
  const fallbackReasons = {
    ONE_TRUE_CENTER: '第一引力已有领先，集中度或题目证据尚未达到严格标准。',
    DOUBLE_GRAVITY: '前两股引力共同突出，与第三位的距离或题目证据尚未达到严格标准。',
    MANY_BODY_THEORY: '分布呈现多股牵引，尚未形成具有严格支持的核心组合。',
    DEEP_DRIFT: '领先份额较低，现有线索暂未形成明确的核心结构。',
  } as const
  return {
    signature: selectedSignature,
    selectedSignature,
    classificationVersion: C.version as string,
    selectedRuleId: `${selectedSignature.toLowerCase()}_${strictMatch ? 'rule_01' : 'fallback_01'}`,
    matchedSignatures,
    classificationFit,
    classificationReason: strictMatch ? selected.reason : fallbackReasons[fallback],
    classificationEvidence: {
      primaryGravity: primary, secondaryGravity: secondary, supportingQuestionIds,
      supportingEvidenceSources: sourcesFor(supportingQuestionIds),
      idealDirection: ideal, protectionDirection: protection,
      distributionPattern: selectedSignature === 'DEEP_DRIFT' ? 'dispersed'
        : selectedSignature === 'ONE_TRUE_CENTER' || selectedSignature === 'DEEP_WELL' ? 'concentrated'
          : selectedSignature === 'DOUBLE_GRAVITY' ? 'dual'
            : selectedSignature === 'OFF_AXIS' ? 'offset'
              : selectedSignature === 'SPIRAL_FIELD' ? 'recurring'
                : selectedSignature === 'CHAOTIC_ATTRACTOR' ? 'competing' : 'multiple',
    },
  } as const
}
