import type { CelestialBodyId } from '../types/universe'
import type { GravityId } from './gravityTypes'
export const BODY_FOR_PULL = {
 AU:'AU', CO:'CO', MA:'AC', SE:'SE', EX:'EX', RE:'CR', CT:'ME',
} as const satisfies Record<GravityId,CelestialBodyId>
export const PULL_FOR_BODY = {
 AU:'AU', CO:'CO', AC:'MA', SE:'SE', EX:'EX', CR:'RE', ME:'CT',
} as const satisfies Record<CelestialBodyId,GravityId>
