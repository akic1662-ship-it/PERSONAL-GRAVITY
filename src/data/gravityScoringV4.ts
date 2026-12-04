import type { V4OptionId } from './questionBankV4'

export const GRAVITY_ORDER_V4 = ['AU', 'CO', 'MA', 'SE', 'EX', 'RE', 'CT'] as const
export type GravityV4 = typeof GRAVITY_ORDER_V4[number]
export type GravityVectorV4 = Record<GravityV4, number>
type Vector = readonly [number, number, number, number, number, number, number]
export const QUESTION_WEIGHTS = { Q01: 10, Q02: 10, Q03: 10, Q04: 10, Q05: 10, Q06: 10, Q07: 10, Q08: 15, Q09: 15 } as const
export const PROFILE_QUESTIONS = ['Q01','Q02','Q03','Q04','Q05','Q06','Q08'] as const
const AU = [2,0,0,0,0,0,0] as const
const CO = [0,2,0,0,0,0,0] as const
const MA = [0,0,2,0,0,0,0] as const
const SE = [0,0,0,2,0,0,0] as const
const EX = [0,0,0,0,2,0,0] as const
const RE = [0,0,0,0,0,2,0] as const
const CT = [0,0,0,0,0,0,2] as const
export const OPTION_SCORES_V4: Readonly<Partial<Record<V4OptionId, Vector>>> = {
  Q01_A: AU, Q01_B: CO, Q01_C: [0,0,1,0,0,1,0], Q01_D: SE, Q01_E: [1,0,0,0,1,0,0],
  Q02_A: AU, Q02_B: [0,1,0,0,0,1,0], Q02_C: MA, Q02_D: SE, Q02_E: EX, Q02_F: RE, Q02_G: CT,
  Q03_A: CO, Q03_B: [1,0,0,0,0,1,0], Q03_C: [0,1,0,1,0,0,0], Q03_D: MA, Q03_E: RE,
  Q04_A: [1,1,0,0,0,0,0], Q04_B: [0,1,0,1,0,0,0], Q04_C: MA, Q04_D: SE, Q04_E: [0,0,0,0,1,0,1], Q04_F: [0,1,0,0,0,1,0],
  Q05_A: [0,0,1,0,1,0,0], Q05_B: RE, Q05_C: AU, Q05_D: SE, Q05_E: [0,1,0,0,1,0,0],
  Q06_A: [1,0,1,0,0,0,0], Q06_B: [0,1,0,0,0,1,0], Q06_C: MA, Q06_D: SE, Q06_E: SE, Q06_F: RE, Q06_G: CT,
  Q07_A: AU, Q07_B: CO, Q07_C: MA, Q07_D: SE, Q07_E: EX, Q07_F: RE, Q07_G: CT,
  Q08_A: AU, Q08_B: CO, Q08_C: MA, Q08_D: SE, Q08_E: SE, Q08_F: SE, Q08_G: CT,
  Q09_A: AU, Q09_B: CO, Q09_C: MA, Q09_D: SE, Q09_E: SE, Q09_F: RE, Q09_G: CT,
}
// These two profiles describe the selected experience or aspiration. The weighted matrix above is preserved verbatim.
export const EXPRESSED_DIRECTIONS_V4 = { A: 'AU', B: 'CO', C: 'MA', D: 'SE', E: 'EX', F: 'RE', G: 'CT' } as const
