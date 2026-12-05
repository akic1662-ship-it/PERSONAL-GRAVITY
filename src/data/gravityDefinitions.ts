import type { CelestialBodyId } from '../types/universe'
import type { GravityId as GravityV4 } from './gravityTypes'

export const GRAVITY_DEFINITIONS = {
  AU: {
    nameZh: '自由意志',
    nameEn: 'FREE WILL',
    color: '#ACA6DC',
    meaning: '**核心标题**',
  },
  CO: {
    nameZh: '灵魂共鸣',
    nameEn: 'SOUL RESONANCE',
    color: '#E2B3BC',
    meaning: '**核心标题**',
  },
  MA: {
    nameZh: '自我超越',
    nameEn: 'MASTERY',
    color: '#E0A890',
    meaning: '**核心标题**',
  },
  SE: {
    nameZh: '安全锚点',
    nameEn: 'SAFE ANCHOR',
    color: '#B6DBD7',
    meaning: '**核心标题**',
  },
  EX: {
    nameZh: '无限可能',
    nameEn: 'INFINITE POSSIBILITIES',
    color: '#92B3DD',
    meaning: '**核心标题**',
  },
  RE: {
    nameZh: '存在证明',
    nameEn: 'PROOF OF EXISTENCE',
    color: '#E5C287',
    meaning: '**核心标题**',
  },
  CT: {
    nameZh: '世界回响',
    nameEn: 'ECHOES OF IMPACT',
    color: '#DCE4EA',
    meaning: '**核心标题**',
  },
} as const satisfies Record<
  GravityV4,
  { nameZh: string; nameEn: string; color: string; meaning: string }
>

// V1 dimension IDs and the current asset slots have different meanings for CR and AC.
export const LEGACY_PULL_FOR_DIMENSION = {
  AU: 'AU',
  CO: 'CO',
  CR: 'MA',
  AC: 'RE',
  SE: 'SE',
  EX: 'EX',
  ME: 'CT',
} as const satisfies Record<CelestialBodyId, GravityV4>

export function legacyGravityDefinition(id: CelestialBodyId) {
  return GRAVITY_DEFINITIONS[LEGACY_PULL_FOR_DIMENSION[id]]
}
