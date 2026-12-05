import { GRAVITY_DEFINITIONS } from './gravityDefinitions'
import { GRAVITY_ORDER as GRAVITY_ORDER_V4, type GravityId as GravityV4 } from './gravityTypes'

type V4Display = { name: string; english: string; meaning: string }

export const GRAVITY_DEFINITIONS_V4 = Object.fromEntries(GRAVITY_ORDER_V4.map(id => {
  const { nameZh, nameEn, meaning } = GRAVITY_DEFINITIONS[id]
  return [id, { name: nameZh, english: nameEn, meaning }]
})) as Record<GravityV4, V4Display>
