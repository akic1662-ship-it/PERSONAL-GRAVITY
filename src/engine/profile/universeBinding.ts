import { DEFAULT_SIMULATION_PARAMS } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../../data/cosmicSignatures'
import { DIMENSION_ID_TO_KEY, DIMENSION_ORDER } from '../../data/questionBank'
import type { PersonalGravityResult } from '../../types/profile'
import type {
  CelestialBodyId,
  CosmicSignatureId,
  DimensionScores,
  GeneratedUniverse,
  GravityProfileInput,
  SignatureConfig,
  SimulationParams,
} from '../../types/universe'
import { generateUniverse } from '../generator/universeGenerator'

export interface BoundUniverseConfig {
  readonly cosmicId: string
  readonly seed: string
  readonly numericSeed: number
  readonly signatureId: CosmicSignatureId
  readonly signatureConfig: SignatureConfig
  readonly normalizedVisualScores: DimensionScores
  readonly idealDistribution: DimensionScores
  readonly idealDivergence: number
  readonly simulationParams: SimulationParams
  readonly gravityProfileInput: GravityProfileInput
}

/**
 * Normalize 7D GRAVITY PROFILE percentage scores (sum = 100, individual values ~0..57)
 * into rich visual-engine weights in [14, 98] while strictly preserving exact ranking
 * and relative contrast across all 7 celestial bodies.
 */
export function normalizeGravityProfileForUniverse(
  result: PersonalGravityResult,
): DimensionScores {
  let maxVal = 0
  for (const id of DIMENSION_ORDER) {
    const key = DIMENSION_ID_TO_KEY[id]
    const v = result.gravityProfile[key]
    if (v > maxVal) maxVal = v
  }
  const safeMax = Math.max(1, maxVal)

  const out = {} as Record<CelestialBodyId, number>
  for (const id of DIMENSION_ORDER) {
    const key = DIMENSION_ID_TO_KEY[id]
    const raw = result.gravityProfile[key]
    const ratio = raw / safeMax
    // Preserve strict monotonicity with strong visual hierarchy contrast
    out[id] = Math.round((14 + ratio * 84) * 100) / 100
  }
  return out as DimensionScores
}

export function extractIdealDistribution(result: PersonalGravityResult): DimensionScores {
  const out = {} as Record<CelestialBodyId, number>
  for (const id of DIMENSION_ORDER) {
    const key = DIMENSION_ID_TO_KEY[id]
    out[id] = result.idealProfile[key]
  }
  return out as DimensionScores
}

/**
 * PART 6 · Bind a PersonalGravityResult directly into the unified Universe Generator
 * and UniverseSimulation without creating separate renderers or pages.
 */
export function bindResultToUniverseConfig(result: PersonalGravityResult): BoundUniverseConfig {
  const signatureId = result.visual.signatureId
  const signatureConfig = COSMIC_SIGNATURE_MAP[signatureId]
  const normalizedVisualScores = normalizeGravityProfileForUniverse(result)
  const idealDistribution = extractIdealDistribution(result)
  const seed = result.share.cosmicId

  const simulationParams: SimulationParams = {
    ...DEFAULT_SIMULATION_PARAMS,
    seed,
    signature: signatureId,
    dimensionScores: { ...normalizedVisualScores },
    gravity: signatureConfig.motionProfile.gravity,
    softening: signatureConfig.motionProfile.softening,
    simulationSpeed: signatureConfig.motionProfile.simulationSpeed,
    trailLength: signatureConfig.motionProfile.trailLength,
    bodyCount: signatureConfig.bodyCount,
  }

  const gravityProfileInput: GravityProfileInput = {
    dimensionScores: { ...normalizedVisualScores },
    idealDistribution: { ...idealDistribution },
    signature: signatureId,
  }

  return {
    cosmicId: result.share.cosmicId,
    seed,
    numericSeed: result.visual.seed,
    signatureId,
    signatureConfig,
    normalizedVisualScores,
    idealDistribution,
    idealDivergence: result.visual.idealDivergence,
    simulationParams,
    gravityProfileInput,
  }
}

/**
 * Convenience helper to generate the complete GeneratedUniverse directly from a PersonalGravityResult.
 */
export function generateUniverseFromResult(result: PersonalGravityResult): GeneratedUniverse {
  const bound = bindResultToUniverseConfig(result)
  return generateUniverse(bound.simulationParams, bound.gravityProfileInput)
}

/**
 * M6-01 · Bind a sanitized PublicShareSnapshot (fetched via opaque ?s=<shareId>)
 * into the exact same unified UniverseGenerator without requiring raw answers or ideal profile.
 */
export function bindPublicShareSnapshotToUniverseConfig(
  snapshot: import('../../types/share').PublicShareSnapshot,
): BoundUniverseConfig {
  const ucfg = snapshot.universeConfig
  const signatureConfig = COSMIC_SIGNATURE_MAP[ucfg.signatureId]
  const seed = snapshot.cosmicId

  const simulationParams: SimulationParams = {
    ...DEFAULT_SIMULATION_PARAMS,
    seed,
    signature: ucfg.signatureId,
    dimensionScores: { ...ucfg.normalizedVisualScores },
    gravity: signatureConfig.motionProfile.gravity,
    softening: signatureConfig.motionProfile.softening,
    simulationSpeed: signatureConfig.motionProfile.simulationSpeed,
    trailLength: signatureConfig.motionProfile.trailLength,
    bodyCount: signatureConfig.bodyCount,
  }

  const gravityProfileInput: GravityProfileInput = {
    dimensionScores: { ...ucfg.normalizedVisualScores },
    signature: ucfg.signatureId,
  }

  return {
    cosmicId: snapshot.cosmicId,
    seed,
    numericSeed: snapshot.seed,
    signatureId: ucfg.signatureId,
    signatureConfig,
    normalizedVisualScores: { ...ucfg.normalizedVisualScores },
    idealDistribution: { AU: 0, CO: 0, CR: 0, AC: 0, SE: 0, EX: 0, ME: 0 },
    idealDivergence: ucfg.idealDivergence,
    simulationParams,
    gravityProfileInput,
  }
}

export function generateUniverseFromShareSnapshot(
  snapshot: import('../../types/share').PublicShareSnapshot,
): GeneratedUniverse {
  const bound = bindPublicShareSnapshotToUniverseConfig(snapshot)
  return generateUniverse(bound.simulationParams, bound.gravityProfileInput)
}
