import { DEFAULT_SIMULATION_PARAMS } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../../data/cosmicSignatures'
import { fundamentalPulls, type GravityId } from '../../data/questionBankV3'
import type { GravityDistributionV3, PortraitResult } from '../../types/portraitV3'
import type { CelestialBody, CelestialBodyId, DimensionScores } from '../../types/universe'
import type { BoundUniverseConfig } from './universeBinding'

// The keys are existing asset slots, not equivalent psychological dimensions.
export const V3_PULL_FOR_BODY = {
  AU: 'AU', CO: 'CO', AC: 'MA', SE: 'SE', EX: 'EX', CR: 'RE', ME: 'CT',
} as const satisfies Record<CelestialBodyId, GravityId>

export const V3_BODY_FOR_PULL = {
  AU: 'AU', CO: 'CO', MA: 'AC', SE: 'SE', EX: 'EX', RE: 'CR', CT: 'ME',
} as const satisfies Record<GravityId, CelestialBodyId>

function mapAssetWeights(distribution: GravityDistributionV3): DimensionScores {
  const { AU, CO, MA, SE, EX, RE, CT } = distribution
  return { AU, CO, AC: MA, SE, EX, CR: RE, ME: CT }
}

export function portraitCosmicIdV3(result: PortraitResult): string {
  return `PG-V3-${result.visual.seed.toString(36).toUpperCase().padStart(7, '0')}`
}

export function bindPortraitV3ToUniverse(result: PortraitResult): BoundUniverseConfig {
  const signatureId = result.visual.signature
  const signatureConfig = COSMIC_SIGNATURE_MAP[signatureId]
  const seed = portraitCosmicIdV3(result)
  const normalizedVisualScores = mapAssetWeights(result.visual.gravityWeights)
  const idealDistribution = mapAssetWeights(result.idealProfile.distribution)
  const { gravity, softening, simulationSpeed, trailLength } = signatureConfig.motionProfile
  const magnitude = Math.hypot(...Object.values(normalizedVisualScores))
  const idealDivergence = 1 - normalizedVisualScores[V3_BODY_FOR_PULL[result.idealProfile.pull]] / magnitude

  return {
    cosmicId: seed, seed, numericSeed: result.visual.seed, signatureId, signatureConfig,
    normalizedVisualScores, idealDistribution, idealDivergence,
    simulationParams: {
      ...DEFAULT_SIMULATION_PARAMS, seed, signature: signatureId, dimensionScores: normalizedVisualScores,
      gravity, softening, simulationSpeed, trailLength, bodyCount: signatureConfig.bodyCount,
    },
    gravityProfileInput: { dimensionScores: normalizedVisualScores, idealDistribution, signature: signatureId },
  }
}

export function presentV3UniverseBodies(bodies: readonly CelestialBody[], result: PortraitResult): void {
  for (const body of bodies) {
    const pull = V3_PULL_FOR_BODY[body.id]
    const { nameEn, nameZh, meaning } = fundamentalPulls[pull]
    const markers = [
      pull === result.idealProfile.pull ? '◇' : '',
      pull === result.actualOrbitProfile?.pull ? '↗' : '',
      pull === result.protectionProfile.pull ? '⊙' : '',
    ].filter(Boolean)
    body.displayCode = markers.length ? `${pull} ${markers.join('')}` : pull
    body.nameEn = nameEn
    body.nameZh = nameZh
    body.meaning = meaning
    body.meaningEn = ''
  }
}
