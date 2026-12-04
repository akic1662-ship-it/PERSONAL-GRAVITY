import { DEFAULT_SIMULATION_PARAMS } from '../../data/celestialBodies'
import { COSMIC_SIGNATURE_MAP } from '../../data/cosmicSignatures'
import { GRAVITY_DEFINITIONS_V4 } from '../../data/gravityDefinitionsV4'
import type { GravityVectorV4 } from '../../data/gravityScoringV4'
import type { CelestialBody, DimensionScores } from '../../types/universe'
import type { PortraitResultV4 } from './innerPortraitMatcher'
import type { BoundUniverseConfig } from './universeBinding'
import { V3_BODY_FOR_PULL, V3_PULL_FOR_BODY } from './universeBindingV3'

const assetWeights = ({ AU, CO, MA, SE, EX, RE, CT }: GravityVectorV4): DimensionScores => ({ AU, CO, AC: MA, SE, EX, CR: RE, ME: CT })

export const portraitCosmicIdV4 = (result: PortraitResultV4) => `PG-V4-${result.universeSeed.toString(36).toUpperCase().padStart(7, '0')}`

export function bindPortraitV4ToUniverse(result: PortraitResultV4): BoundUniverseConfig {
  const signatureId = result.cosmicSignature
  const signatureConfig = COSMIC_SIGNATURE_MAP[signatureId]
  const seed = portraitCosmicIdV4(result)
  const normalizedVisualScores = assetWeights(result.gravityProfile)
  const idealPull = result.idealProfile.pull
  const idealDistribution = assetWeights({ AU: 0, CO: 0, MA: 0, SE: 0, EX: 0, RE: 0, CT: 0, [idealPull]: 100 })
  const idealDivergence = 1 - normalizedVisualScores[V3_BODY_FOR_PULL[idealPull]] / Math.hypot(...Object.values(normalizedVisualScores))
  return {
    cosmicId: seed, seed, numericSeed: result.universeSeed, signatureId, signatureConfig, normalizedVisualScores, idealDistribution, idealDivergence,
    simulationParams: { ...DEFAULT_SIMULATION_PARAMS, seed, signature: signatureId, dimensionScores: normalizedVisualScores, ...signatureConfig.motionProfile, bodyCount: signatureConfig.bodyCount },
    gravityProfileInput: { dimensionScores: normalizedVisualScores, idealDistribution, signature: signatureId },
  }
}

export function presentV4UniverseBodies(bodies: readonly CelestialBody[], result: PortraitResultV4) {
  for (const body of bodies) {
    const pull = V3_PULL_FOR_BODY[body.id]
    const { name, english, meaning } = GRAVITY_DEFINITIONS_V4[pull]
    const markers = [pull === result.idealProfile.pull ? '◇' : '', pull === result.memoryProfile.pull ? '↗' : '', pull === result.protectionProfile.pull ? '⊙' : ''].join('')
    body.displayCode = markers ? `${pull} ${markers}` : pull
    body.nameZh = name
    body.nameEn = english
    body.meaning = meaning
    body.meaningEn = ''
  }
}
