import type { AnswerMap, DimensionKey, DimensionProfileRecord, QuestionBankVersion, SignatureSlug } from './profile'
import type { CosmicSignatureId, DimensionScores } from './universe'

/**
 * Keys that MUST NEVER be stored on the share server or returned in any public share payload.
 */
export const FORBIDDEN_PRIVATE_SHARE_KEYS: readonly string[] = [
  'answers',
  'evidenceQuestionIds',
  'triggeredCopyId',
  'gravityPortrait',
  'signals',
  'signalList',
  'observedRaw',
  'idealRaw',
  'idealProfile',
  'idealScores',
  'tensionIndex',
  'reflectiveProfile',
  'directProfile',
  'reflectiveDominance',
  'directRank',
  'manageToken',
  'manageTokenHash',
] as const

export interface PublicShareUniverseConfig {
  readonly signatureId: CosmicSignatureId
  readonly seed: number
  readonly seedCode: string
  readonly normalizedVisualScores: DimensionScores
  readonly idealDivergence: number
  readonly primaryBodies: number
  readonly colorTheme: string
  readonly motionStyle: string
}

/**
 * Strictly allowlisted public snapshot stored on the backend when a user
 * explicitly publishes a share link. Contains ZERO raw answers and ZERO hidden signals.
 */
export interface PublicShareSnapshot {
  readonly version: string
  readonly renderVersion: string
  readonly cosmicId: string
  readonly seed: number
  readonly signature: {
    readonly id: SignatureSlug
    readonly name: string
    readonly subtitle: string
    readonly declaration: string
    readonly summary: string
  }
  /** Optional opt-in public 7D gravity percentages (null when user chooses not to share numbers). */
  readonly gravityProfile: DimensionProfileRecord | null
  readonly gravityLabels: {
    readonly primary: DimensionKey
    readonly secondary: DimensionKey
    readonly hidden: DimensionKey
  }
  readonly portrait: {
    readonly statement?: string
    readonly headline: string
    readonly intro: string
    readonly corePull: string
    readonly relationshipTitle: string
    readonly relationshipCopy: string
    readonly shareDescription: string
    readonly closing: string
  }
  readonly universeConfig: PublicShareUniverseConfig
}

export interface CreateShareRequest {
  readonly snapshot: PublicShareSnapshot
}

export interface CreateShareResponse {
  readonly shareId: string
  readonly manageToken: string
  readonly status: 'active'
  readonly createdAt: string
}

export interface PublicShareRecordResponse {
  readonly shareId: string
  readonly status: 'active'
  readonly createdAt: string
  readonly snapshot: PublicShareSnapshot
}

export interface RevokeShareResponse {
  readonly shareId: string
  readonly status: 'revoked'
  readonly revokedAt: string
}

/**
 * Stored ONLY on the creator's originating device so they can view/copy/revoke
 * their published share links. manageToken is NEVER placed in any URL.
 */
export interface LocalShareRecord {
  readonly shareId: string
  readonly manageToken: string
  readonly cosmicId: string
  readonly includeGravityProfile: boolean
  readonly publishedAt: string
  readonly status: 'active' | 'revoked'
  readonly revokedAt?: string
}

/**
 * Device-local personal archive stored strictly in the user's own localStorage
 * for M6-06 persistence & recovery (never uploaded to the server).
 */
export interface LocalPersonalArchive {
  readonly version: QuestionBankVersion
  readonly answers: AnswerMap
  readonly cosmicId: string
  readonly signatureId: SignatureSlug
  readonly signatureName: string
  readonly signatureSubtitle: string
  readonly savedAt: string
}
