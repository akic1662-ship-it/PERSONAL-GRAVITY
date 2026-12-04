import type { GravityV4 } from './gravityScoringV4'

export const GRAVITY_DEFINITIONS_V4 = {
  AU: { name: '自主选择', english: 'SELF-AUTHORSHIP', meaning: '自我决定、个人边界、按照真实意愿生活' },
  CO: { name: '亲密联结', english: 'BELONGING', meaning: '被理解、被接纳、真实的情感关系' },
  MA: { name: '能力掌控', english: 'MASTERY', meaning: '胜任感、解决问题、成长和自我效能' },
  SE: { name: '安全稳定', english: 'SECURITY', meaning: '秩序、连续性、确定性和可靠的生活基础' },
  EX: { name: '未知探索', english: 'EXPLORATION', meaning: '好奇、开放、新体验和未知可能性' },
  RE: { name: '价值认可', english: 'RECOGNITION', meaning: '被看见、被尊重、付出得到肯定' },
  CT: { name: '意义贡献', english: 'CONTRIBUTION', meaning: '帮助他人、产生价值、给世界带来实际影响' },
} as const satisfies Record<GravityV4, { name: string; english: string; meaning: string }>
