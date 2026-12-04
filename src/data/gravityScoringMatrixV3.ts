import type { GravityId, V3OptionId } from './questionBankV3'
import type { QuestionId } from '../types/profile'

export const GRAVITY_ORDER_V3 = ['AU', 'CO', 'MA', 'SE', 'EX', 'RE', 'CT'] as const
export type GravityVectorV3 = readonly [number, number, number, number, number, number, number]
export const GRAVITY_WEIGHTS_V3 = {
  Q01: 12, Q02: 12, Q03: 12, Q04: 12, Q05: 12, Q06: 10, Q07: 8, Q09: 14,
} as const satisfies Partial<Record<QuestionId, number>>
export type WeightedQuestionV3 = keyof typeof GRAVITY_WEIGHTS_V3

const unit = {
  AU: [2, 0, 0, 0, 0, 0, 0],
  CO: [0, 2, 0, 0, 0, 0, 0],
  MA: [0, 0, 2, 0, 0, 0, 0],
  SE: [0, 0, 0, 2, 0, 0, 0],
  EX: [0, 0, 0, 0, 2, 0, 0],
  RE: [0, 0, 0, 0, 0, 2, 0],
  CT: [0, 0, 0, 0, 0, 0, 2],
} as const satisfies Record<GravityId, GravityVectorV3>

export const GRAVITY_MATRIX_V3: Readonly<Partial<Record<V3OptionId, GravityVectorV3 | null>>> = {
  Q01_A: [1, 0, 0, 1, 0, 0, 0], Q01_B: unit.CO, Q01_C: [1, 0, 0, 1, 0, 0, 0],
  Q01_D: unit.CO, Q01_E: unit.EX,
  Q02_A: unit.RE, Q02_B: unit.MA, Q02_C: unit.CT, Q02_D: unit.AU, Q02_E: [0, 1, 0, 0, 0, 1, 0],
  Q03_A: unit.CO, Q03_B: unit.AU, Q03_C: [0, 1, 0, 1, 0, 0, 0], Q03_D: unit.MA, Q03_E: unit.RE,
  Q04_A: unit.SE, Q04_B: unit.MA, Q04_C: unit.EX, Q04_D: unit.AU, Q04_E: [0, 1, 1, 0, 0, 0, 0],
  Q05_A: [0, 0, 1, 0, 1, 0, 0], Q05_B: unit.RE, Q05_C: unit.AU, Q05_D: unit.SE, Q05_E: unit.CO,
  Q06_A: unit.AU, Q06_B: unit.CO, Q06_C: unit.MA, Q06_D: unit.SE, Q06_E: unit.EX, Q06_F: unit.RE, Q06_G: unit.CT,
  Q07_A: unit.AU, Q07_B: unit.CO, Q07_C: unit.MA, Q07_D: unit.SE, Q07_E: unit.EX, Q07_F: unit.RE, Q07_G: unit.CT,
  Q09_A: unit.AU, Q09_B: unit.CO, Q09_C: unit.MA, Q09_D: unit.SE, Q09_E: unit.EX, Q09_F: unit.RE, Q09_G: unit.CT,
  Q09_H: null,
}

export const IDEAL_PULL_V3: Readonly<Partial<Record<V3OptionId, GravityId>>> = {
  Q08_A: 'AU', Q08_B: 'CO', Q08_C: 'MA', Q08_D: 'SE', Q08_E: 'EX', Q08_F: 'RE', Q08_G: 'CT',
}
