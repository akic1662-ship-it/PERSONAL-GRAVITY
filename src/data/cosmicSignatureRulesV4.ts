import type { SignatureV4 } from './cosmicSignatureCopyV4'
import type { GravityV4 } from './gravityScoringV4'

// Thresholds use unrounded weighted points out of 75 unless explicitly named otherwise.
export const SIGNATURE_RULES_V4 = {
  version: '4.0',
  priority: ['OFF_AXIS', 'CHAOTIC_ATTRACTOR', 'SPIRAL_FIELD', 'DEEP_WELL', 'DOUBLE_GRAVITY', 'MANY_BODY_THEORY', 'ONE_TRUE_CENTER', 'DEEP_DRIFT'],
  evidence: { repeatedQuestions: 2, recurringContexts: 2 },
  dominance: { meaningfulPoints: 15, nearLeaderGap: 5 },
  axis: { primaryMin: 25, idealMax: 10, minGap: 20 },
  tension: {
    minPoints: 15,
    pairs: [['AU', 'CO'], ['AU', 'SE'], ['EX', 'SE'], ['MA', 'RE'], ['RE', 'CT']],
  },
  spiral: { minPoints: 10, repeatQuestions: 2 },
  well: { minPoints: 35, minQuestions: 4, minContexts: 3, minSituationalQuestions: 3 },
  double: { secondMin: 20, maxBalanceGap: 5, minCombined: 45, minThirdGap: 10 },
  many: { minimumCenters: 3, thirdMin: 15, leaderMax: 30, maxFirstThirdGap: 15 },
  center: { firstMin: 30, minGap: 15, minConcentration: 0.24 },
  fallback: { centerMin: 25, centerGap: 10, dualSecondMin: 20, dualBalanceGap: 5, dualThirdGap: 5, manyCenters: 3, manyLeaderAbove: 20 },
  drift: { leaderMax: 20, maxFirstThirdGap: 10, minEntropy: 0.78, maxSupportedCenters: 2 },
} as const satisfies {
  version: string
  priority: readonly SignatureV4[]
  tension: { minPoints: number; pairs: readonly (readonly [GravityV4, GravityV4])[] }
} & Record<string, unknown>

// Related but distinct prompts share an evidence source. Within a source, each prompt
// remains a distinct scenario for recurring co-occurrence, not a distinct source.
export const V4_EVIDENCE_SOURCES = {
  Q01: 'experience', Q02: 'experience', Q03: 'relationships', Q04: 'relationships',
  Q05: 'reflection', Q06: 'reflection', Q07: 'protection', Q08: 'memory', Q09: 'ideal',
} as const
