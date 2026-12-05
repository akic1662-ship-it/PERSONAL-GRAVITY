import type { CelestialBodyId } from '../types/universe'
import type { GravityId as GravityV4 } from './gravityTypes'

export const GRAVITY_DEFINITIONS = {
  AU: { nameZh: '自由意志', nameEn: 'FREE WILL', color: '#EDE9DF', meaning: '我希望人生按照自己的意愿运行，而不是成为别人期待的样子。' },
  CO: { nameZh: '灵魂共鸣', nameEn: 'SOUL RESONANCE', color: '#E5B98A', meaning: '我渴望被真正理解，找到能够看见真实自己的灵魂。' },
  MA: { nameZh: '自我超越', nameEn: 'MASTERY', color: '#D7C07D', meaning: '我想不断突破自己的边界，亲眼看看自己能够抵达哪里。' },
  SE: { nameZh: '安全锚点', nameEn: 'SAFE ANCHOR', color: '#9AB2AC', meaning: '我希望拥有一个可以安心停留、始终有所依靠的世界。' },
  EX: { nameZh: '无限可能', nameEn: 'INFINITE POSSIBILITIES', color: '#A5C1D0', meaning: '我始终被未知吸引，不愿过早为自己的人生设定边界。' },
  RE: { nameZh: '存在证明', nameEn: 'PROOF OF EXISTENCE', color: '#DF8A58', meaning: '我希望自己的努力、价值与存在，能够被真实地看见。' },
  CT: { nameZh: '世界回响', nameEn: 'ECHOES OF IMPACT', color: '#D2B3A8', meaning: '我希望因为自己的存在，让周围的世界发生一些改变。' },
} as const satisfies Record<GravityV4, { nameZh: string; nameEn: string; color: string; meaning: string }>

// V1 dimension IDs and the current asset slots have different meanings for CR and AC.
export const LEGACY_PULL_FOR_DIMENSION = {
  AU: 'AU', CO: 'CO', CR: 'MA', AC: 'RE', SE: 'SE', EX: 'EX', ME: 'CT',
} as const satisfies Record<CelestialBodyId, GravityV4>

export function legacyGravityDefinition(id: CelestialBodyId) {
  return GRAVITY_DEFINITIONS[LEGACY_PULL_FOR_DIMENSION[id]]
}
