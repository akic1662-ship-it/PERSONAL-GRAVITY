import { DIMENSION_ID_TO_KEY, DIMENSION_ORDER } from './questionBank'
import type {
  ScoringResult,
  SignatureSlug,
  SpecialInsightId,
  SpecialInsightResult,
} from '../types/profile'
import type { CelestialBodyId } from '../types/universe'

export interface GravityLabelCopy {
  readonly id: CelestialBodyId
  readonly displayCode: string
  readonly key: string
  readonly shareTag: string
  readonly description: string
  readonly nameEn: string
  readonly nameZh: string
}

/**
 * PART 4.1 · Seven Fundamental Gravity Pull Labels.
 * Indexed strictly by fixed internal dimension ID, never by display copy.
 */
export const GRAVITY_LABEL_COPY: Readonly<Record<CelestialBodyId, GravityLabelCopy>> = {
  AU: {
    id: 'AU',
    displayCode: 'AU',
    key: 'autonomy',
    nameEn: 'Autonomy',
    nameZh: '自主选择',
    shareTag: 'INNER COMPASS',
    description: '按照自己的意志决定方向与节奏，不轻易被外界安排和他人期待推着走。',
  },
  CO: {
    id: 'CO',
    displayCode: 'CO',
    key: 'connection',
    nameEn: 'Connection',
    nameZh: '亲密联结',
    shareTag: 'DEEP CONNECTION',
    description: '重视真实而深入的关系，在被理解、被陪伴和彼此照应中获得内在能量。',
  },
  CR: {
    id: 'CR',
    displayCode: 'MA',
    key: 'creation',
    nameEn: 'Mastery',
    nameZh: '能力掌控',
    shareTag: 'CRAFT & MASTERY',
    description: '享受把事情亲手打磨精进、做到自己满意标准的过程，内在驱动于掌控技能本身。',
  },
  AC: {
    id: 'AC',
    displayCode: 'RE',
    key: 'achievement',
    nameEn: 'Recognition',
    nameZh: '价值认可',
    shareTag: 'SEEN & VALUED',
    description: '渴望自己的努力与突破产生可见分量，被重要的人或现实结果真正看见与肯定。',
  },
  SE: {
    id: 'SE',
    displayCode: 'SE',
    key: 'security',
    nameEn: 'Security',
    nameZh: '安全稳定',
    shareTag: 'ANCHORED SOUL',
    description: '偏好可预期、有秩序、有托底的生活结构，拥有稳固支点才能更安心地行动。',
  },
  EX: {
    id: 'EX',
    displayCode: 'EX',
    key: 'exploration',
    nameEn: 'Exploration',
    nameZh: '未知探索',
    shareTag: 'OPEN FRONTIER',
    description: '对新体验、新边界和未走过的路保持好奇，容易被尚未展开的可能性吸引。',
  },
  ME: {
    id: 'ME',
    displayCode: 'CT',
    key: 'meaning',
    nameEn: 'Contribution',
    nameZh: '意义贡献',
    shareTag: 'LASTING PURPOSE',
    description: '不只关注眼前得失，更在意投入是否契合内心信念、能否留下长远价值或回应他人。',
  },
}

export interface SignatureCopyEntry {
  readonly id: SignatureSlug
  readonly code: string
  readonly name: string
  readonly subtitle: string
  readonly declaration: string
  readonly portraitIntro: string
  readonly colorTheme: string
  readonly motionStyle: string
  readonly primaryBodies: number
}

/**
 * PART 5.1 · Eight Core Cosmic Signature Declarations & Portrait Intros.
 */
export const SIGNATURE_COPY_LIBRARY: Readonly<Record<SignatureSlug, SignatureCopyEntry>> = {
  one_true_center: {
    id: 'one_true_center',
    code: 'OTC',
    name: 'ONE TRUE CENTER',
    subtitle: '唯一中心',
    declaration: 'Everything revolves around something.',
    portraitIntro:
      '你的宇宙有一个无法轻易被取代的中心。周围的世界可以不断变化，但你始终有一些不愿轻易让位的东西。',
    colorTheme: 'alabaster_amber',
    motionStyle: 'concentric_harmonic',
    primaryBodies: 1,
  },
  double_gravity: {
    id: 'double_gravity',
    code: 'DBL',
    name: 'DOUBLE GRAVITY',
    subtitle: '双核引力',
    declaration: 'Two forces. Neither can let go.',
    portraitIntro:
      '你的宇宙由两个同样重要的引力中心构成。它们彼此牵引，也彼此改变。你一直在寻找一种能够同时容纳两种真实的运行方式。',
    colorTheme: 'amber_rose',
    motionStyle: 'synchronized_binary',
    primaryBodies: 2,
  },
  many_body_theory: {
    id: 'many_body_theory',
    code: 'MBT',
    name: 'MANY-BODY THEORY',
    subtitle: '多体交织',
    declaration: 'No single force defines you.',
    portraitIntro:
      '你的宇宙由多种力量共同构成。不同的追求、关系与可能性都拥有自己的位置，没有一种力量能够完整定义你。',
    colorTheme: 'mineral_polycentric',
    motionStyle: 'polycentric_coupled',
    primaryBodies: 3,
  },
  deep_well: {
    id: 'deep_well',
    code: 'DWL',
    name: 'DEEP WELL',
    subtitle: '深井引力',
    declaration: 'Some forces run deeper than they appear.',
    portraitIntro:
      '有些力量从不需要出现在表面，却始终影响着你的选择。你所追逐的答案，可能藏在更深的地方。',
    colorTheme: 'obsidian_lens',
    motionStyle: 'deep_basin_lensing',
    primaryBodies: 1,
  },
  off_axis: {
    id: 'off_axis',
    code: 'OAX',
    name: 'OFF-AXIS',
    subtitle: '偏轴运行',
    declaration: 'Your orbit was never meant to be simple.',
    portraitIntro:
      '你知道自己想靠近哪里，却不总沿着最直接的轨道前进。理想与现实之间的偏离，藏着值得重新理解的答案。',
    colorTheme: 'asymmetric_brass',
    motionStyle: 'eccentric_displaced',
    primaryBodies: 1,
  },
  spiral_field: {
    id: 'spiral_field',
    code: 'SPF',
    name: 'SPIRAL FIELD',
    subtitle: '螺旋场',
    declaration: 'Every orbit leads somewhere deeper.',
    portraitIntro:
      '那些看似分散的经历，可能正在沿着不同的轨道，带你靠近同一个核心。',
    colorTheme: 'nebula_spiral',
    motionStyle: 'vortex_tiered',
    primaryBodies: 1,
  },
  deep_drift: {
    id: 'deep_drift',
    code: 'DDR',
    name: 'DEEP DRIFT',
    subtitle: '深空漂移',
    declaration: 'Not lost. Not yet defined.',
    portraitIntro:
      '你的宇宙尚未形成固定的中心。你允许自己漂浮，允许答案晚一点出现。未知并不是空白，而是尚未展开的可能。',
    colorTheme: 'glacial_void',
    motionStyle: 'open_long_drift',
    primaryBodies: 0,
  },
  chaotic_attractor: {
    id: 'chaotic_attractor',
    code: 'CHA',
    name: 'CHAOTIC ATTRACTOR',
    subtitle: '混沌吸引子',
    declaration: 'A little change can shift an entire universe.',
    portraitIntro:
      '你的宇宙存在复杂的引力关系。不同的力量持续影响彼此，微小的变化也可能改变整条轨迹。',
    colorTheme: 'terracotta_turbulence',
    motionStyle: 'perturbed_crossing',
    primaryBodies: 3,
  },
}

export interface PairwiseRelationshipCopy {
  readonly key: string
  readonly pairIds: readonly [CelestialBodyId, CelestialBodyId]
  readonly title: string
  readonly copy: string
}

/**
 * PART 5.2 · All 21 Pairwise Dual-Gravity Relationship Labels.
 * Keys are deterministically ordered using DIMENSION_ORDER [AU, CO, CR, AC, SE, EX, ME].
 */
export const PAIRWISE_RELATIONSHIP_COPY: Readonly<Record<string, PairwiseRelationshipCopy>> = {
  AU_CO: {
    key: 'autonomy_connection',
    pairIds: ['AU', 'CO'],
    title: 'THE DISTANT EMBRACE',
    copy: '你渴望亲近，却不愿失去完整的自己。',
  },
  AU_CR: {
    key: 'autonomy_creation',
    pairIds: ['AU', 'CR'],
    title: 'THE UNBOUND MAKER',
    copy: '你想创造的，不只是作品，还有一种属于自己的生活方式。',
  },
  AU_AC: {
    key: 'autonomy_achievement',
    pairIds: ['AU', 'AC'],
    title: 'THE SELF-MADE ORBIT',
    copy: '你希望抵达的地方，由自己定义。',
  },
  AU_SE: {
    key: 'autonomy_security',
    pairIds: ['AU', 'SE'],
    title: 'THE CONTROLLED ESCAPE',
    copy: '你渴望自由，也希望自由不会让一切失去掌控。',
  },
  AU_EX: {
    key: 'autonomy_exploration',
    pairIds: ['AU', 'EX'],
    title: 'THE OPEN FRONTIER',
    copy: '你总在寻找尚未被定义的边界。',
  },
  AU_ME: {
    key: 'autonomy_meaning',
    pairIds: ['AU', 'ME'],
    title: 'THE INNER SOVEREIGN',
    copy: '你不愿借用别人的答案定义自己。',
  },
  CO_CR: {
    key: 'connection_creation',
    pairIds: ['CO', 'CR'],
    title: 'THE SHARED CONSTELLATION',
    copy: '有些灵感只在真正的相遇中出现。',
  },
  CO_AC: {
    key: 'connection_achievement',
    pairIds: ['CO', 'AC'],
    title: 'THE WITNESSED JOURNEY',
    copy: '你希望抵达远方，也希望有人真正见证。',
  },
  CO_SE: {
    key: 'connection_security',
    pairIds: ['CO', 'SE'],
    title: 'THE ANCHORED HEART',
    copy: '你寻找的不只是陪伴，而是可以安心停留的关系。',
  },
  CO_EX: {
    key: 'connection_exploration',
    pairIds: ['CO', 'EX'],
    title: 'THE ORBITAL ENCOUNTER',
    copy: '世界越大，你越想知道会与谁相遇。',
  },
  CO_ME: {
    key: 'connection_meaning',
    pairIds: ['CO', 'ME'],
    title: 'THE HUMAN CONSTELLATION',
    copy: '对你而言，人与人的相遇本身就可能构成意义。',
  },
  CR_AC: {
    key: 'creation_achievement',
    pairIds: ['CR', 'AC'],
    title: 'THE INFINITE MAKER',
    copy: '你不只想想象可能性，还想让它真正发生。',
  },
  CR_SE: {
    key: 'creation_security',
    pairIds: ['CR', 'SE'],
    title: 'THE STEADY CREATOR',
    copy: '你需要一个稳定的空间，才能放心创造。',
  },
  CR_EX: {
    key: 'creation_exploration',
    pairIds: ['CR', 'EX'],
    title: 'THE UNKNOWN CANVAS',
    copy: '未知是你的素材，可能性是你的画布。',
  },
  CR_ME: {
    key: 'creation_meaning',
    pairIds: ['CR', 'ME'],
    title: 'THE LIVING ARTIFACT',
    copy: '你想创造的东西，最好能够留下某种意义。',
  },
  AC_SE: {
    key: 'achievement_security',
    pairIds: ['AC', 'SE'],
    title: 'THE BUILT HORIZON',
    copy: '你希望抵达的远方，是自己一步步建立起来的。',
  },
  AC_EX: {
    key: 'achievement_exploration',
    pairIds: ['AC', 'EX'],
    title: 'THE NEXT FRONTIER',
    copy: '每次抵达，都只是下一次出发的开始。',
  },
  AC_ME: {
    key: 'achievement_meaning',
    pairIds: ['AC', 'ME'],
    title: 'THE GREATER PURSUIT',
    copy: '你想完成的不只是目标，而是值得自己认可的事情。',
  },
  SE_EX: {
    key: 'security_exploration',
    pairIds: ['SE', 'EX'],
    title: 'THE SAFE UNKNOWN',
    copy: '你既向往远方，也希望始终保留回来的路径。',
  },
  SE_ME: {
    key: 'security_meaning',
    pairIds: ['SE', 'ME'],
    title: 'THE LASTING FOUNDATION',
    copy: '你希望建立的生活，不只是稳定，还要值得长期坚持。',
  },
  EX_ME: {
    key: 'exploration_meaning',
    pairIds: ['EX', 'ME'],
    title: 'THE COSMIC SEEKER',
    copy: '你追逐未知，也在寻找未知背后的答案。',
  },
}

/**
 * Look up the deterministic pairwise relationship copy for any two distinct dimensions.
 */
export function getPairwiseRelationship(
  a: CelestialBodyId,
  b: CelestialBodyId,
): PairwiseRelationshipCopy {
  const idxA = DIMENSION_ORDER.indexOf(a)
  const idxB = DIMENSION_ORDER.indexOf(b)
  const first = idxA <= idxB ? a : b
  const second = idxA <= idxB ? b : a
  const code = `${first}_${second}`
  const found = PAIRWISE_RELATIONSHIP_COPY[code]
  if (!found) {
    throw new Error(`Missing pairwise relationship copy for ${code}`)
  }
  return found
}

export interface SpecialInsightRule {
  readonly id: SpecialInsightId
  readonly title: string
  readonly copy: string
  readonly matches: (scoring: ScoringResult, signature: SignatureSlug) => boolean
}

/**
 * PART 5.3 · Special Discovery Rules (max 1 triggered per result; returns null if none match).
 * Guarded against contradictions with the active signature and alignment metrics.
 */
export const SPECIAL_INSIGHT_RULES: readonly SpecialInsightRule[] = [
  {
    id: 'the_untaken_exit',
    title: 'THE UNTAKEN EXIT',
    copy: '你知道出口在哪里，只是还没有决定什么时候离开。',
    matches: (s) => s.idealScores.AU >= 50 && s.observedScores.SE >= 20,
  },
  {
    id: 'distant_but_drawn',
    title: 'DISTANT BUT DRAWN',
    copy: '你并非不需要靠近，只是并不是每一种靠近都值得。',
    matches: (s) => s.idealScores.CO >= 50 && Boolean(s.signals.emotional_withdrawal),
  },
  {
    id: 'the_unfinished_signal',
    title: 'THE UNFINISHED SIGNAL',
    copy: '你脑海里的世界，可能比已经完成的事情更加辽阔。',
    matches: (s) => s.observedScores.CR >= 20 && Boolean(s.signals.personal_project),
  },
  {
    id: 'between_two_worlds',
    title: 'BETWEEN TWO WORLDS',
    copy: '一部分你想抵达远方，另一部分你想守住已有的一切。',
    matches: (s) => s.observedScores.EX >= 20 && s.observedScores.SE >= 20,
  },
  {
    id: 'the_missing_orbit',
    title: 'THE MISSING ORBIT',
    copy: '有些重要的东西，已经很久没有出现在你的日常里。',
    matches: (s) => s.metrics.idealAlignment < 0.25 && !s.metrics.idealTopMatch,
  },
  {
    id: 'in_alignment',
    title: 'IN ALIGNMENT',
    copy: '你的选择正在靠近你真正认可的生活。',
    matches: (s, sig) =>
      sig !== 'off_axis' && s.metrics.idealAlignment >= 0.72 && s.metrics.idealTopMatch,
  },
  {
    id: 'no_fixed_center',
    title: 'NO FIXED CENTER',
    copy: '你不需要把自己压缩成一种答案。',
    matches: (s, sig) =>
      sig !== 'one_true_center' &&
      s.metrics.entropy >= 0.88 &&
      s.metrics.breadth10 >= 5 &&
      s.metrics.top1 <= 22,
  },
]

export function resolveSpecialInsight(
  scoring: ScoringResult,
  signature: SignatureSlug,
): SpecialInsightResult | null {
  for (const rule of SPECIAL_INSIGHT_RULES) {
    if (rule.matches(scoring, signature)) {
      return {
        id: rule.id,
        title: rule.title,
        copy: rule.copy,
      }
    }
  }
  return null
}

/**
 * PART 5.4 · Six Curated Closing Lines.
 */
export const CLOSING_QUOTES: readonly string[] = [
  'You were never meant for a simple orbit.',
  'Somewhere between who you are and who you could be.',
  'Not every gravity needs to be escaped.',
  'Your contradictions are part of your constellation.',
  'You are more than what pulls you.',
  'Even the unseen shapes the orbit.',
] as const

const SIGNATURE_CLOSING_OFFSET: Readonly<Record<SignatureSlug, number>> = {
  off_axis: 0,
  deep_drift: 1,
  one_true_center: 2,
  double_gravity: 3,
  many_body_theory: 4,
  deep_well: 5,
  spiral_field: 2,
  chaotic_attractor: 3,
}

/**
 * Deterministically select a closing quote based on signature + primary/secondary pull + seed,
 * optionally avoiding repetition against a previously shown quote.
 */
export function selectClosingQuote(
  signature: SignatureSlug,
  primary: CelestialBodyId,
  secondary: CelestialBodyId,
  previousQuote?: string | null,
): string {
  const baseIdx =
    (SIGNATURE_CLOSING_OFFSET[signature] +
      DIMENSION_ORDER.indexOf(primary) +
      DIMENSION_ORDER.indexOf(secondary) * 2) %
    CLOSING_QUOTES.length
  let chosen = CLOSING_QUOTES[baseIdx]!
  if (previousQuote && chosen === previousQuote) {
    chosen = CLOSING_QUOTES[(baseIdx + 1) % CLOSING_QUOTES.length]!
  }
  return chosen
}

export function getDimensionDisplayKey(id: CelestialBodyId) {
  return DIMENSION_ID_TO_KEY[id]
}
