import type { CelestialBodyId, CosmicSignatureId, DimensionScores } from './universe'

export type QuestionBankVersion = '1.0' | '2.0'

export type DimensionKey =
  | 'autonomy'
  | 'connection'
  | 'creation'
  | 'achievement'
  | 'security'
  | 'exploration'
  | 'meaning'

export type QuestionId = 'Q01' | 'Q02' | 'Q03' | 'Q04' | 'Q05' | 'Q06' | 'Q07' | 'Q08' | 'Q09'

export type OptionId =
  | 'Q01_A' | 'Q01_B' | 'Q01_C' | 'Q01_D' | 'Q01_E'
  | 'Q02_A' | 'Q02_B' | 'Q02_C' | 'Q02_D'
  | 'Q03_A' | 'Q03_B' | 'Q03_C' | 'Q03_D'
  | 'Q04_A' | 'Q04_B' | 'Q04_C' | 'Q04_D'
  | 'Q05_A' | 'Q05_B' | 'Q05_C' | 'Q05_D'
  | 'Q06_A' | 'Q06_B' | 'Q06_C' | 'Q06_D'
  | 'Q07_A' | 'Q07_B' | 'Q07_C' | 'Q07_D' | 'Q07_E' | 'Q07_F' | 'Q07_G'
  | 'Q08_A' | 'Q08_B' | 'Q08_C' | 'Q08_D' | 'Q08_E' | 'Q08_F' | 'Q08_G'
  | 'Q09_A' | 'Q09_B' | 'Q09_C' | 'Q09_D' | 'Q09_E'

export type BehaviorSignalId =
  | 'intrinsic_satisfaction'
  | 'external_recognition'
  | 'reward_calculation'
  | 'evaluation_independence'
  | 'relationship_repair'
  | 'boundary_respect'
  | 'rumination_tendency'
  | 'emotional_withdrawal'
  | 'risk_openness'
  | 'information_seeking'
  | 'compromise_seeking'
  | 'security_preference'
  | 'unfinished_creation'
  | 'relational_memory'
  | 'past_identity'
  | 'missed_exploration'
  | 'adaptive_action'
  | 'acceptance'
  | 'self_doubt'
  | 'avoidance'
  | 'personal_project'
  | 'relational_time'
  | 'novelty_seeking'
  | 'order_restoration'
  | 'reflective_time'

export type SignatureSlug =
  | 'one_true_center'
  | 'double_gravity'
  | 'many_body_theory'
  | 'deep_well'
  | 'off_axis'
  | 'spiral_field'
  | 'deep_drift'
  | 'chaotic_attractor'

export type QuestionCategory = 'observed' | 'ideal'

export type ScoreVector7 = readonly [number, number, number, number, number, number, number]

export interface QuestionOption {
  readonly id: OptionId
  readonly letter: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G'
  readonly text: string
  /** Fixed order [AU, CO, CR, AC, SE, EX, ME], always sums to 2. */
  readonly vector: ScoreVector7
  /** For Q07/Q08 ideal questions, the single target dimension receiving +2. */
  readonly idealDimension?: CelestialBodyId
  /** Deterministic auxiliary behavior signal, if defined for this option. */
  readonly signal?: BehaviorSignalId
}

export interface QuestionDefinition {
  readonly id: QuestionId
  readonly index: number
  readonly titleEn: string
  readonly titleZh: string
  readonly prompt: string
  readonly category: QuestionCategory
  readonly options: readonly QuestionOption[]
}

export type AnswerMap = Record<QuestionId, OptionId>

export type DimensionProfileRecord = Record<DimensionKey, number>

export interface BehaviorSignalHit {
  readonly id: BehaviorSignalId
  readonly count: number
  readonly sources: readonly QuestionId[]
}

export interface ClassifierMetrics {
  readonly top1: number
  readonly top2: number
  readonly top3: number
  readonly gap12: number
  readonly gap23: number
  readonly breadth10: number
  readonly breadth12: number
  readonly top3Sum: number
  readonly entropy: number
  readonly idealAlignment: number
  readonly idealDimensions: readonly CelestialBodyId[]
  readonly idealTopMatch: boolean
  readonly tensionIndex: number
  readonly reflectiveProfile: Readonly<Record<CelestialBodyId, number>>
  readonly directProfile: Readonly<Record<CelestialBodyId, number>>
  readonly reflectiveDominance: number
  readonly directRank: number
  readonly primaryDimension: CelestialBodyId
  readonly secondaryDimension: CelestialBodyId
  readonly hiddenDimension: CelestialBodyId
}

export interface ScoringResult {
  readonly answers: AnswerMap
  readonly observedRaw: Readonly<Record<CelestialBodyId, number>>
  readonly observedScores: Readonly<DimensionScores>
  readonly gravityProfile: DimensionProfileRecord
  readonly idealRaw: Readonly<Record<CelestialBodyId, number>>
  readonly idealScores: Readonly<DimensionScores>
  readonly idealProfile: DimensionProfileRecord
  readonly rankedDimensions: readonly CelestialBodyId[]
  readonly signals: Readonly<Partial<Record<BehaviorSignalId, BehaviorSignalHit>>>
  readonly signalList: readonly BehaviorSignalHit[]
  readonly metrics: ClassifierMetrics
}

export interface ClassifierThresholds {
  readonly version: string
  readonly offAxis: {
    readonly maxIdealAlignment: number
    readonly requireOutsideTop2: boolean
  }
  readonly chaoticAttractor: {
    readonly minTensionIndex: number
    readonly minEntropy: number
    readonly minBreadth12: number
  }
  readonly deepWell: {
    readonly minTop1: number
    readonly minReflectiveDominance: number
    readonly minDirectRank: number
  }
  readonly doubleGravity: {
    readonly minTop1: number
    readonly minTop2: number
    readonly maxGap12: number
    readonly maxTop3: number
  }
  readonly manyBodyTheory: {
    readonly minTop3Sum: number
    readonly minTop3Lowest: number
    readonly maxTop3Spread: number
  }
  readonly oneTrueCenter: {
    readonly minTop1: number
    readonly minGap12: number
    readonly overrideTop1WithoutIdeal: number
  }
  readonly spiralField: {
    readonly minTop1: number
    readonly maxTop1: number
    readonly minTop2: number
    readonly maxTop2: number
    readonly minTop3: number
    readonly maxTop3: number
    readonly minBreadth10: number
  }
}

export interface ClassificationResult {
  readonly signatureSlug: SignatureSlug
  readonly signatureId: CosmicSignatureId
  readonly matchedRules: readonly SignatureSlug[]
  readonly winningRule: SignatureSlug
  readonly ruleVersion: string
}

export type SpecialInsightId =
  | 'the_untaken_exit'
  | 'distant_but_drawn'
  | 'the_unfinished_signal'
  | 'between_two_worlds'
  | 'no_fixed_center'
  | 'in_alignment'
  | 'the_missing_orbit'

export interface SpecialInsightResult {
  readonly id: SpecialInsightId
  readonly title: string
  readonly copy: string
}

export interface PersonalGravityVisualConfig {
  readonly seed: number
  readonly seedCode: string
  readonly signature: SignatureSlug
  readonly signatureId: CosmicSignatureId
  readonly primaryBodies: number
  readonly colorTheme: string
  readonly motionStyle: string
  readonly idealDivergence: number
}

/**
 * PART 7 · Unified Result Data Contract for PERSONAL GRAVITY V1.
 */
export type GravityPortraitModuleId = 'center' | 'orbit' | 'tension' | 'outer' | 'next'

export interface GravityPortraitModule {
  readonly id: GravityPortraitModuleId
  readonly title: string
  readonly subtitle: string
  readonly headline: string
  readonly description: string
  readonly evidenceQuestionIds: readonly QuestionId[]
  readonly confidence: 'high' | 'medium' | 'low'
  readonly triggeredCopyId: string
}

export interface GravityPortrait {
  readonly statement: string
  readonly futureDeclaration: string
  readonly shareDescription: string
  readonly modules: readonly GravityPortraitModule[]
}

export interface PersonalGravityResult {
  readonly gravityPortrait?: GravityPortrait
  readonly version: QuestionBankVersion
  readonly answers: AnswerMap
  readonly gravityProfile: DimensionProfileRecord
  readonly idealProfile: DimensionProfileRecord
  readonly signature: {
    readonly id: SignatureSlug
    readonly name: string
    readonly subtitle: string
    readonly declaration: string
    readonly summary: string
  }
  readonly gravityLabels: {
    readonly primary: DimensionKey
    readonly secondary: DimensionKey
    readonly hidden: DimensionKey
  }
  readonly insights: {
    readonly relationship: string
    readonly relationshipTitle: string
    readonly relationshipCopy: string
    readonly special: SpecialInsightResult | null
  }
  readonly portrait: {
    readonly headline: string
    readonly intro: string
    readonly corePull: string
    readonly innerTension: string
    readonly closing: string
  }
  readonly visual: PersonalGravityVisualConfig
  readonly share: {
    readonly headline: string
    readonly description: string
    readonly cosmicId: string
  }
  readonly metrics: ClassifierMetrics
  readonly signals: readonly BehaviorSignalHit[]
}
