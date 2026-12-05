export const GRAVITY_ORDER = ['AU', 'CO', 'MA', 'SE', 'EX', 'RE', 'CT'] as const
export type GravityId = typeof GRAVITY_ORDER[number]
export type GravityDistribution = Record<GravityId, number>
