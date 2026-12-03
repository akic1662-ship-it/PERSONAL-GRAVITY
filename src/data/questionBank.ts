import type {
  BehaviorSignalId,
  DimensionKey,
  OptionId,
  QuestionBankVersion,
  QuestionDefinition,
  QuestionId,
  QuestionOption,
  SignatureSlug,
} from '../types/profile'
import type { CelestialBodyId, CosmicSignatureId } from '../types/universe'

/**
 * Fixed dimension ordering used across all scoring vectors [AU, CO, CR, AC, SE, EX, ME]
 * and deterministic tie-breaking.
 */
export const DIMENSION_ORDER: readonly CelestialBodyId[] = [
  'AU',
  'CO',
  'CR',
  'AC',
  'SE',
  'EX',
  'ME',
] as const

export const DIMENSION_ID_TO_KEY: Readonly<Record<CelestialBodyId, DimensionKey>> = {
  AU: 'autonomy',
  CO: 'connection',
  CR: 'creation',
  AC: 'achievement',
  SE: 'security',
  EX: 'exploration',
  ME: 'meaning',
}

export const DIMENSION_KEY_TO_ID: Readonly<Record<DimensionKey, CelestialBodyId>> = {
  autonomy: 'AU',
  connection: 'CO',
  creation: 'CR',
  achievement: 'AC',
  security: 'SE',
  exploration: 'EX',
  meaning: 'ME',
}

export const SIGNATURE_SLUG_TO_ID: Readonly<Record<SignatureSlug, CosmicSignatureId>> = {
  one_true_center: 'ONE_TRUE_CENTER',
  double_gravity: 'DOUBLE_GRAVITY',
  many_body_theory: 'MANY_BODY_THEORY',
  deep_well: 'DEEP_WELL',
  off_axis: 'OFF_AXIS',
  spiral_field: 'SPIRAL_FIELD',
  deep_drift: 'DEEP_DRIFT',
  chaotic_attractor: 'CHAOTIC_ATTRACTOR',
}

export const SIGNATURE_ID_TO_SLUG: Readonly<Record<CosmicSignatureId, SignatureSlug>> = {
  ONE_TRUE_CENTER: 'one_true_center',
  DOUBLE_GRAVITY: 'double_gravity',
  MANY_BODY_THEORY: 'many_body_theory',
  DEEP_WELL: 'deep_well',
  OFF_AXIS: 'off_axis',
  SPIRAL_FIELD: 'spiral_field',
  DEEP_DRIFT: 'deep_drift',
  CHAOTIC_ATTRACTOR: 'chaotic_attractor',
}

export const QUESTION_ORDER: readonly QuestionId[] = [
  'Q01',
  'Q02',
  'Q03',
  'Q04',
  'Q05',
  'Q06',
  'Q07',
  'Q08',
  'Q09',
] as const

export const OBSERVED_QUESTION_IDS: readonly QuestionId[] = [
  'Q01',
  'Q02',
  'Q03',
  'Q04',
  'Q05',
  'Q06',
  'Q09',
] as const

export const IDEAL_QUESTION_IDS: readonly QuestionId[] = ['Q07', 'Q08'] as const

export const REFLECTIVE_QUESTION_IDS: readonly QuestionId[] = ['Q05', 'Q06'] as const
export const DIRECT_QUESTION_IDS: readonly QuestionId[] = ['Q01', 'Q02', 'Q03', 'Q04', 'Q09'] as const

export const TENSION_OPTION_IDS: ReadonlySet<OptionId> = new Set<OptionId>([
  'Q03_C',
  'Q03_D',
  'Q04_C',
  'Q06_C',
  'Q06_D',
])

export const LEGACY_QUESTION_BANK_VERSION = '1.0'
export const QUESTION_BANK_VERSION = '2.0'


export const LEGACY_Q01: QuestionDefinition = {
    id: 'Q01',
    index: 1,
    titleEn: 'A CITY UNKNOWN',
    titleZh: '一座陌生的城市',
    prompt:
      '假设你独自来到一座从未去过的城市，接下来的三天完全属于自己，没有行程安排，也没有人知道你在哪里。你最可能选择怎样度过？',
    category: 'observed',
    options: [
      {
        id: 'Q01_A',
        letter: 'A',
        text: '沿着陌生的街道随意走，哪里吸引我就去哪里。',
        vector: [1, 0, 0, 0, 0, 1, 0],
      },
      {
        id: 'Q01_B',
        letter: 'B',
        text: '找到当地人生活的地方，观察他们的日常，感受这座城市。',
        vector: [0, 1, 0, 0, 0, 1, 0],
      },
      {
        id: 'Q01_C',
        letter: 'C',
        text: '尽可能探索更多地方，不想浪费这段难得的时间。',
        vector: [0, 0, 0, 1, 0, 1, 0],
      },
      {
        id: 'Q01_D',
        letter: 'D',
        text: '找一个舒服的地方住下来，享受不被打扰的生活。',
        vector: [1, 0, 0, 0, 1, 0, 0],
      },
    ],
  }

const LAST_THOUGHT: QuestionDefinition = {
  id: 'Q01',
  index: 1,
  titleEn: 'THE LAST THOUGHT',
  titleZh: '最后的念头',
  prompt: '一天终于结束，你躺下来，周围安静了。\n\n你的思绪最容易反复回到哪件事情？',
  category: 'observed',
  options: [
    { id: 'Q01_A', letter: 'A', text: '还有一件想做、却始终没有完成的事情。', vector: [0, 0, 1, 1, 0, 0, 0] },
    { id: 'Q01_B', letter: 'B', text: '某个人说过的话，或者一段没有处理好的关系。', vector: [0, 2, 0, 0, 0, 0, 0] },
    { id: 'Q01_C', letter: 'C', text: '今天遇到的新鲜事，以及还没有尝试的可能性。', vector: [0, 0, 0, 0, 0, 2, 0] },
    { id: 'Q01_D', letter: 'D', text: '明天需要处理的安排，以及尚未确定的事情。', vector: [0, 0, 0, 0, 2, 0, 0] },
    { id: 'Q01_E', letter: 'E', text: '一个关于自己、生活或者未来的问题。', vector: [0, 0, 0, 0, 0, 0, 2] },
  ],
}

export const QUESTION_BANK: readonly QuestionDefinition[] = [
  LAST_THOUGHT,
  {
    id: 'Q02',
    index: 2,
    titleEn: 'A WORK WITHOUT AN AUDIENCE',
    titleZh: '一件没有观众的作品',
    prompt:
      '你花了很长时间完成一件自己非常满意的作品。某天，你得知它永远不会被公开，也不会有人知道是你完成的。你会有什么感受？',
    category: 'observed',
    options: [
      {
        id: 'Q02_A',
        letter: 'A',
        text: '依然满足，因为它达到了自己想要的样子。',
        vector: [0, 0, 1, 0, 0, 0, 1],
        signal: 'intrinsic_satisfaction',
      },
      {
        id: 'Q02_B',
        letter: 'B',
        text: '有些失落，我还是希望它能被真正欣赏的人看见。',
        vector: [0, 1, 1, 0, 0, 0, 0],
        signal: 'external_recognition',
      },
      {
        id: 'Q02_C',
        letter: 'C',
        text: '开始怀疑自己是否值得继续投入这么多时间。',
        vector: [0, 0, 0, 1, 1, 0, 0],
        signal: 'reward_calculation',
      },
      {
        id: 'Q02_D',
        letter: 'D',
        text: '反而感到轻松，终于不必考虑别人会怎么看它。',
        vector: [1, 0, 1, 0, 0, 0, 0],
        signal: 'evaluation_independence',
      },
    ],
  },
  {
    id: 'Q03',
    index: 3,
    titleEn: 'THE SILENCE BETWEEN US',
    titleZh: '一段关系中的沉默',
    prompt:
      '你和一个很重要的人发生了分歧。对方没有争吵，只是突然变得沉默。你们仍然保持联系，但彼此都没有主动提起那件事。接下来，你更可能：',
    category: 'observed',
    options: [
      {
        id: 'Q03_A',
        letter: 'A',
        text: '主动打破沉默，即使不知道该说什么。',
        vector: [0, 2, 0, 0, 0, 0, 0],
        signal: 'relationship_repair',
      },
      {
        id: 'Q03_B',
        letter: 'B',
        text: '给对方一些空间，相信关系不需要每次都立即解决问题。',
        vector: [1, 1, 0, 0, 0, 0, 0],
        signal: 'boundary_respect',
      },
      {
        id: 'Q03_C',
        letter: 'C',
        text: '反复回想之前的对话，试图弄清楚究竟发生了什么。',
        vector: [0, 1, 0, 0, 1, 0, 0],
        signal: 'rumination_tendency',
      },
      {
        id: 'Q03_D',
        letter: 'D',
        text: '表面维持正常，但逐渐减少自己的情感投入。',
        vector: [1, 0, 0, 0, 0, 0, 1],
        signal: 'emotional_withdrawal',
      },
    ],
  },
  {
    id: 'Q04',
    index: 4,
    titleEn: 'THE TWO DOORS',
    titleZh: '两扇门',
    prompt:
      '你获得了一个改变生活的机会。一条路通向熟悉、稳定、可以预见的生活。另一条路通向完全未知的地方，你隐约觉得那里有自己真正想要的东西，但无法确定。你会：',
    category: 'observed',
    options: [
      {
        id: 'Q04_A',
        letter: 'A',
        text: '选择未知，即使需要放弃已经拥有的一部分东西。',
        vector: [1, 0, 0, 0, 0, 1, 0],
        signal: 'risk_openness',
      },
      {
        id: 'Q04_B',
        letter: 'B',
        text: '暂时不做决定，直到自己获得足够的信息。',
        vector: [0, 0, 0, 0, 1, 0, 1],
        signal: 'information_seeking',
      },
      {
        id: 'Q04_C',
        letter: 'C',
        text: '尝试寻找第三种可能，不想因为选择而彻底失去另一边。',
        vector: [1, 0, 1, 0, 0, 0, 0],
        signal: 'compromise_seeking',
      },
      {
        id: 'Q04_D',
        letter: 'D',
        text: '留在熟悉的生活里，有些不确定性不值得承担。',
        vector: [0, 0, 0, 0, 2, 0, 0],
        signal: 'security_preference',
      },
    ],
  },
  {
    id: 'Q05',
    index: 5,
    titleEn: 'THE FORGOTTEN ROOM',
    titleZh: '被遗忘的房间',
    prompt:
      '你偶然发现一间多年没有打开的房间。里面保存着过去某个阶段的你留下的东西。如果只能带走一样，你会选择：',
    category: 'observed',
    options: [
      {
        id: 'Q05_A',
        letter: 'A',
        text: '一本写满想法、却始终没有完成的笔记本。',
        vector: [0, 0, 2, 0, 0, 0, 0],
        signal: 'unfinished_creation',
      },
      {
        id: 'Q05_B',
        letter: 'B',
        text: '一些与曾经重要的人有关的旧信件。',
        vector: [0, 2, 0, 0, 0, 0, 0],
        signal: 'relational_memory',
      },
      {
        id: 'Q05_C',
        letter: 'C',
        text: '一件让你想起自己曾经无所畏惧的物品。',
        vector: [2, 0, 0, 0, 0, 0, 0],
        signal: 'past_identity',
      },
      {
        id: 'Q05_D',
        letter: 'D',
        text: '一张通往某个地方的旧车票，那个地方你一直没能去成。',
        vector: [0, 0, 0, 0, 0, 2, 0],
        signal: 'missed_exploration',
      },
    ],
  },
  {
    id: 'Q06',
    index: 6,
    titleEn: 'THE UNEXPECTED CHANGE',
    titleZh: '意料之外的改变',
    prompt:
      '你原本非常期待的一件事，突然发生变化。你为此准备了很久，但现在已经不可能按照原来的计划实现。你的第一反应更接近：',
    category: 'observed',
    options: [
      {
        id: 'Q06_A',
        letter: 'A',
        text: '立刻寻找替代方案，不想让这件事就这样结束。',
        vector: [0, 0, 0, 1, 0, 1, 0],
        signal: 'adaptive_action',
      },
      {
        id: 'Q06_B',
        letter: 'B',
        text: '允许自己失望一会儿，然后慢慢接受新的情况。',
        vector: [0, 0, 0, 0, 1, 0, 1],
        signal: 'acceptance',
      },
      {
        id: 'Q06_C',
        letter: 'C',
        text: '开始怀疑自己是不是从一开始就期待错了东西。',
        vector: [0, 0, 0, 0, 0, 0, 2],
        signal: 'self_doubt',
      },
      {
        id: 'Q06_D',
        letter: 'D',
        text: '暂时不想处理，想把注意力转移到其他事情上。',
        vector: [1, 0, 0, 0, 1, 0, 0],
        signal: 'avoidance',
      },
    ],
  },
  {
    id: 'Q07',
    index: 7,
    titleEn: 'THE ONE THING',
    titleZh: '无法同时拥有的东西',
    prompt:
      '假设未来几年，你只能把生活的主要精力投入一种追求，其他方面都只能维持基本状态。你会选择：',
    category: 'ideal',
    options: [
      {
        id: 'Q07_A',
        letter: 'A',
        text: '拥有充分的自主权，可以按照自己的意愿安排人生。',
        vector: [2, 0, 0, 0, 0, 0, 0],
        idealDimension: 'AU',
      },
      {
        id: 'Q07_B',
        letter: 'B',
        text: '与重要的人建立稳定、深刻、长久的关系。',
        vector: [0, 2, 0, 0, 0, 0, 0],
        idealDimension: 'CO',
      },
      {
        id: 'Q07_C',
        letter: 'C',
        text: '持续创造和表达自己的作品。',
        vector: [0, 0, 2, 0, 0, 0, 0],
        idealDimension: 'CR',
      },
      {
        id: 'Q07_D',
        letter: 'D',
        text: '不断突破自己的能力边界，完成曾经认为不可能的事情。',
        vector: [0, 0, 0, 2, 0, 0, 0],
        idealDimension: 'AC',
      },
      {
        id: 'Q07_E',
        letter: 'E',
        text: '建立稳定而安心的生活，不再为未知和变化担忧。',
        vector: [0, 0, 0, 0, 2, 0, 0],
        idealDimension: 'SE',
      },
      {
        id: 'Q07_F',
        letter: 'F',
        text: '不断接触未知和新的可能性。',
        vector: [0, 0, 0, 0, 0, 2, 0],
        idealDimension: 'EX',
      },
      {
        id: 'Q07_G',
        letter: 'G',
        text: '做一些真正有意义的事情，让自己的存在产生价值。',
        vector: [0, 0, 0, 0, 0, 0, 2],
        idealDimension: 'ME',
      },
    ],
  },
  {
    id: 'Q08',
    index: 8,
    titleEn: 'A POSTCARD FROM THE FUTURE',
    titleZh: '来自十年后的一张明信片',
    prompt:
      '假设十年后的你寄来一张明信片。上面没有照片，也没有具体的成就，只有一句话。你最希望看到：',
    category: 'ideal',
    options: [
      {
        id: 'Q08_A',
        letter: 'A',
        text: '你终于去过了那些曾经只敢想象的地方。',
        vector: [0, 0, 0, 0, 0, 2, 0],
        idealDimension: 'EX',
      },
      {
        id: 'Q08_B',
        letter: 'B',
        text: '你没有弄丢那些真正重要的人。',
        vector: [0, 2, 0, 0, 0, 0, 0],
        idealDimension: 'CO',
      },
      {
        id: 'Q08_C',
        letter: 'C',
        text: '你做出了自己曾经不敢相信能够完成的事情。',
        vector: [0, 0, 0, 2, 0, 0, 0],
        idealDimension: 'AC',
      },
      {
        id: 'Q08_D',
        letter: 'D',
        text: '你终于不再为所有人的期待负责。',
        vector: [2, 0, 0, 0, 0, 0, 0],
        idealDimension: 'AU',
      },
      {
        id: 'Q08_E',
        letter: 'E',
        text: '你过上了自己真正喜欢的生活。',
        vector: [0, 0, 0, 0, 0, 0, 2],
        idealDimension: 'ME',
      },
      {
        id: 'Q08_F',
        letter: 'F',
        text: '你创造了真正属于自己的作品。',
        vector: [0, 0, 2, 0, 0, 0, 0],
        idealDimension: 'CR',
      },
      {
        id: 'Q08_G',
        letter: 'G',
        text: '你拥有了不必担心失去的稳定生活。',
        vector: [0, 0, 0, 0, 2, 0, 0],
        idealDimension: 'SE',
      },
    ],
  },
  {
    id: 'Q09',
    index: 9,
    titleEn: 'AN UNPLANNED WEEKEND',
    titleZh: '一个没有安排的周末',
    prompt:
      '回想最近一个月，那些没有被工作和必须完成的责任占据的空隙，通常最后流向哪里？',
    category: 'observed',
    options: [
      {
        id: 'Q09_A',
        letter: 'A',
        text: '继续个人计划和未完成的作品。',
        vector: [0, 0, 1, 1, 0, 0, 0],
        signal: 'personal_project',
      },
      {
        id: 'Q09_B',
        letter: 'B',
        text: '与重要的人见面、聊天，或者陪伴他们。',
        vector: [0, 2, 0, 0, 0, 0, 0],
        signal: 'relational_time',
      },
      {
        id: 'Q09_C',
        letter: 'C',
        text: '接触新鲜事物，顺着兴趣不断探索。',
        vector: [0, 0, 0, 0, 0, 2, 0],
        signal: 'novelty_seeking',
      },
      {
        id: 'Q09_D',
        letter: 'D',
        text: '整理生活、处理琐事，让一切重新变得有序。',
        vector: [0, 0, 0, 0, 2, 0, 0],
        signal: 'order_restoration',
      },
      {
        id: 'Q09_E',
        letter: 'E',
        text: '思考问题、阅读或沉浸在自己的世界。',
        vector: [0, 0, 0, 0, 0, 0, 2],
        signal: 'reflective_time',
      },
    ],
  },
] as const

export const QUESTION_MAP: Readonly<Record<QuestionId, QuestionDefinition>> = QUESTION_BANK.reduce(
  (acc, q) => {
    acc[q.id] = q
    return acc
  },
  {} as Record<QuestionId, QuestionDefinition>,
)

export const OPTION_MAP: Readonly<Record<OptionId, { questionId: QuestionId; option: QuestionOption }>> =
  QUESTION_BANK.reduce(
    (acc, q) => {
      for (const opt of q.options) {
        acc[opt.id] = { questionId: q.id, option: opt }
      }
      return acc
    },
    {} as Record<OptionId, { questionId: QuestionId; option: QuestionOption }>,
  )

export const BEHAVIOR_SIGNAL_MAP: Readonly<Partial<Record<OptionId, BehaviorSignalId>>> =
  QUESTION_BANK.reduce(
    (acc, q) => {
      for (const opt of q.options) {
        if (opt.signal) {
          acc[opt.id] = opt.signal
        }
      }
      return acc
    },
    {} as Partial<Record<OptionId, BehaviorSignalId>>,
  )

export function getQuestionDefinition(id: QuestionId, version: QuestionBankVersion): QuestionDefinition {
  return id === 'Q01' && version === LEGACY_QUESTION_BANK_VERSION ? LEGACY_Q01 : QUESTION_MAP[id]
}
