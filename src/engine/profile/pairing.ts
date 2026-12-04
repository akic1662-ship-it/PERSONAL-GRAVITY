import { GRAVITY_ORDER_V3 } from '../../data/gravityScoringMatrixV3'
import { fundamentalPulls, questionBankVersion, type GravityId } from '../../data/questionBankV3'
import type { GravityDistributionV3, PortraitResult } from '../../types/portraitV3'

export const PAIR_VERSIONS = { questionBankVersion, scoringVersion: '1.0', portraitVersion: '3.0' } as const

export interface PairSnapshot {
  questionBankVersion: string
  scoringVersion: string
  portraitVersion: string
  distribution: GravityDistributionV3
  ideal: GravityId
  priority: GravityId
  protection: GravityId
  actual: GravityId | null
}

export type PairStyle = 'ROMANTIC' | 'FRIENDSHIP' | 'CREATIVE'
export const PAIR_STYLES: readonly PairStyle[] = ['ROMANTIC', 'FRIENDSHIP', 'CREATIVE']

export interface Relationship {
  modelVersion: '1.1'
  index: number
  type: '同频共振' | '互补双星' | '双向牵引' | '交会轨道'
  metrics: { resonance: number; complement: number; tension: number; sharedOrbit: number }
  resonancePull: GravityId
  sharedPull: GravityId | null
  complements: readonly [GravityId | null, GravityId | null]
  tensions: readonly string[]
}

export interface Invitation {
  invitationId: string
  nickname: string
  snapshot: PairSnapshot
  accepting: boolean
}

export type ParticipantRemoval = 'withdrawn' | 'removed'

export interface Connection {
  relationshipId: string
  nickname: string
  snapshot: PairSnapshot
  completedAt: string
  relationship: Relationship
}

export interface ParticipantState { connection: Connection | null; removal: ParticipantRemoval | null }

export function toPairSnapshot(result: PortraitResult): PairSnapshot {
  return {
    ...PAIR_VERSIONS,
    distribution: { ...result.gravityProfile },
    ideal: result.idealProfile.pull,
    priority: result.priorityProfile.pull,
    protection: result.protectionProfile.pull,
    actual: result.actualOrbitProfile?.pull ?? null,
  }
}

export function compatiblePair(a: PairSnapshot, b: PairSnapshot): boolean {
  return Object.entries(PAIR_VERSIONS).every(([key, value]) => {
    const field = key as keyof typeof PAIR_VERSIONS
    return a[field] === value && b[field] === value
  })
}

export function calculateRelationship(a: PairSnapshot, b: PairSnapshot): Relationship {
  if (!compatiblePair(a, b)) throw new Error('题库、评分或画像版本不兼容，暂时无法配对。')
  const rank = (get: (id: GravityId) => number) =>
    [...GRAVITY_ORDER_V3].sort((x, y) => get(y) - get(x))[0]!
  const overlap = (id: GravityId) => Math.min(a.distribution[id], b.distribution[id])
  const resonance = Math.round(GRAVITY_ORDER_V3.reduce((sum, id) => sum + overlap(id), 0))
  const sameIdeal = a.ideal === b.ideal
  const samePriority = a.priority === b.priority
  const bothActual = a.actual !== null && b.actual !== null
  const sameActual = bothActual && a.actual === b.actual
  // An advantage is supporting evidence only when it matches an expressed
  // direction on one side and a chosen or observed activity on the other.
  const support = (giver: PairSnapshot, receiver: PairSnapshot) => {
    const score = (pull: GravityId) => {
      const need = (receiver.ideal === pull ? 0.65 : 0) + (receiver.priority === pull ? 0.35 : 0)
      const activity = giver.actual === pull ? 1 : giver.priority === pull ? 0.65 : 0
      const gap = giver.distribution[pull] - receiver.distribution[pull]
      return need * activity * Math.max(0, Math.min(1, (gap - 5) / 25))
    }
    const strongest = rank(score)
    return {
      strongest: score(strongest) > 0 ? strongest : null,
      score: GRAVITY_ORDER_V3.reduce((sum, pull) => sum + score(pull), 0),
    }
  }
  const fromA = support(a, b)
  const fromB = support(b, a)
  const complement = Math.round((fromA.score + fromB.score) * 50)
  const tensions: string[] = []
  if (a.protection !== b.protection) tensions.push('面对取舍时，双方最想保留的东西不同。')
  if (a.ideal !== b.ideal) tensions.push('双方期待的未来方向不同。')
  if (bothActual && !sameActual) tensions.push('双方近三十天的主要投入不同。')
  const tension = Math.round(tensions.length / (bothActual ? 3 : 2) * 100)
  const sharedOrbit = Math.round((Number(sameIdeal) + Number(samePriority) + Number(sameActual)) / (bothActual ? 3 : 2) * 100)
  const index = Math.round(resonance * 0.4 + complement * 0.2 + sharedOrbit * 0.3 + (100 - tension) * 0.1)
  const type = resonance >= 65 ? '同频共振' : complement >= 50 ? '互补双星' : tension >= 67 ? '双向牵引' : '交会轨道'
  return { modelVersion: '1.1', index, type, metrics: { resonance, complement, tension, sharedOrbit },
    resonancePull: rank(overlap), complements: [fromA.strongest, fromB.strongest],
    sharedPull: sameIdeal ? a.ideal : samePriority ? a.priority : sameActual ? a.actual : null, tensions }
}

export const pairPullName = (id: GravityId) => fundamentalPulls[id].nameZh

export function relationshipQuote(pair: Relationship, style: PairStyle): string {
  const pull = pair.sharedPull && pairPullName(pair.sharedPull)
  if (style === 'ROMANTIC') return pull
    ? `宇宙很大，我们在「${pull}」的方向上认出了彼此。`
    : '我们各自带着方向，也愿意为相遇留一段轨道。'
  if (style === 'FRIENDSHIP') return pull
    ? `各自有各自的路，「${pull}」是我们愿意一起走的一段。`
    : '我们可以各走各的轨道，也可以把途中所见讲给对方听。'
  return pull
    ? `两条轨迹从不同的位置出发，在「${pull}」处汇成一次交会。`
    : '两条轨迹交会时，宇宙里多了一个可以从两边看的坐标。'
}
