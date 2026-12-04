import type { GravityId, V3Answers, V3OptionId } from '../data/questionBankV3'
import type { WeightedQuestionV3 } from '../data/gravityScoringMatrixV3'
import type { QuestionId } from './profile'
import type { CosmicSignatureId } from './universe'

export type GravityDistributionV3 = Readonly<Record<GravityId, number>>
export interface EvidenceProfileV3 {
  readonly pull: GravityId
  readonly distribution: GravityDistributionV3
}

export interface GravityScoringV3 {
  readonly scoringVersion: '1.0'
  readonly activeWeight: number
  readonly weightedRaw: GravityDistributionV3
  readonly gravityProfile: GravityDistributionV3
  readonly questionContributions: Readonly<Record<WeightedQuestionV3, GravityDistributionV3 | null>>
  readonly supportingQuestionIds: Readonly<Record<GravityId, readonly WeightedQuestionV3[]>>
  readonly situationalProfile: GravityDistributionV3
  readonly protectionProfile: EvidenceProfileV3
  readonly priorityProfile: EvidenceProfileV3
  readonly idealProfile: EvidenceProfileV3
  readonly actualOrbitProfile: EvidenceProfileV3 | null
  readonly primaryPull: GravityId
  readonly secondaryPull: GravityId
  readonly thirdPull: GravityId
  readonly dualCore: boolean
}

export interface InnerPortraitModuleV3 {
  readonly title: string
  readonly subtitle: string
  readonly description: string
  readonly available: boolean
  readonly evidence: readonly { questionId: QuestionId; optionId: V3OptionId }[]
}

export interface PortraitResult extends GravityScoringV3 {
  readonly version: '3.0'
  readonly answers: Readonly<V3Answers>
  readonly portrait: {
    readonly centerOfGravity: InnerPortraitModuleV3
    readonly orbitalPattern: InnerPortraitModuleV3
    readonly gravitationalTension: InnerPortraitModuleV3
    readonly outerOrbit: InnerPortraitModuleV3
    readonly nextTrajectory: InnerPortraitModuleV3
  }
  readonly personalStatement: string
  readonly visual: {
    readonly seed: number
    readonly gravityWeights: GravityDistributionV3
    readonly signature: CosmicSignatureId
  }
}
