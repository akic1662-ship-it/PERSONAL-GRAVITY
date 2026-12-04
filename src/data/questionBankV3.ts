import { QUESTION_ORDER } from './questionBank'
import type { QuestionId } from '../types/profile'

export const questionBankVersion = '3.0-candidate'
export const questionnaireModes = ['normal', 'cognitive_test'] as const
export type QuestionnaireMode = (typeof questionnaireModes)[number]
export type QuestionCategory = 'situational' | 'tradeoff' | 'retrospective'
export type GravityId = 'AU' | 'CO' | 'MA' | 'SE' | 'EX' | 'RE' | 'CT'
export type OptionLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H'
export type V3OptionId = `${QuestionId}_${OptionLetter}`
export type V3Answers = Record<QuestionId, V3OptionId>

export interface OptionSignal {
  readonly gravityId: GravityId
  readonly weight: number
}

interface OptionContent {
  readonly id: V3OptionId
  readonly text: string
}

export type QuestionOption = OptionContent & (
  | { readonly specialType?: never; readonly signals?: readonly OptionSignal[] }
  | { readonly specialType: 'NONE_APPLICABLE'; readonly signals?: never }
)

export interface Question {
  readonly id: QuestionId
  readonly title: string
  readonly category: QuestionCategory
  readonly prompt: string
  readonly options: readonly QuestionOption[]
  readonly optionCount: number
}

export interface QuestionBank {
  readonly version: typeof questionBankVersion
  readonly title: string
  readonly description: string
  readonly instructions: string
  readonly questions: readonly Question[]
}

export const fundamentalPulls = {
  AU: { nameZh: '自主选择', nameEn: 'SELF-AUTHORSHIP', meaning: '希望自己决定人生，保留选择权与个人边界' },
  CO: { nameZh: '亲密联结', nameEn: 'BELONGING', meaning: '渴望被理解、被接纳，与重要的人建立真实关系' },
  MA: { nameZh: '能力掌控', nameEn: 'MASTERY', meaning: '希望自己有能力解决问题、不断学习和成长' },
  SE: { nameZh: '安全稳定', nameEn: 'SECURITY', meaning: '重视可靠、秩序、确定性和生活基础' },
  EX: { nameZh: '未知探索', nameEn: 'EXPLORATION', meaning: '被新鲜事物、未知体验和新的可能性吸引' },
  RE: { nameZh: '价值认可', nameEn: 'RECOGNITION', meaning: '希望自己的努力、能力和付出被看见' },
  CT: { nameZh: '意义贡献', nameEn: 'CONTRIBUTION', meaning: '希望自己的行动能够帮助他人、产生实际价值' },
} as const satisfies Record<GravityId, { nameZh: string; nameEn: string; meaning: string }>

export const categoryLabels: Record<QuestionCategory, string> = {
  situational: '日常情境',
  tradeoff: '内心取舍',
  retrospective: '现实与未来回顾',
}

export const questionBankV3: QuestionBank = {
  version: questionBankVersion,
  title: 'QUESTION BANK V3.0 CANDIDATE',
  description: '从熟悉的生活场景中，发现那些真正牵引你的力量。',
  instructions: '没有正确答案，也不需要选择看起来更好的那个。选最接近你真实感受或第一反应的一项即可。',
  questions: [
    {
      id: 'Q01',
      title: '计划突然被取消',
      category: 'situational',
      prompt: '你和朋友约好了周末见面，也提前空出了时间。\n\n临近约定时间，对方突然告诉你，因为临时有事，这次聚会取消了。\n\n你的第一反应更接近哪一种？',
      optionCount: 5,
      options: [
        { id: 'Q01_A', text: '有点不爽，我已经安排好了自己的时间，突然改变让我很不舒服。' },
        { id: 'Q01_B', text: '很失落，我其实挺期待和大家见面的。' },
        { id: 'Q01_C', text: '有些介意，对方为什么不能早点告诉我，让我提前安排？' },
        { id: 'Q01_D', text: '会先担心是不是出了什么状况，想知道对方还好吗。' },
        { id: 'Q01_E', text: '也不错，正好可以去做一些原本没安排的事情。' },
      ],
    },
    {
      id: 'Q02',
      title: '你的努力没有被看见',
      category: 'situational',
      prompt: '你和几个人一起完成了一件事情。整个过程中，你投入了不少时间，也承担了很多具体工作。\n\n最后结果不错，大家都很高兴，但几乎没有人提到你做过什么。\n\n你会更在意哪件事？',
      optionCount: 5,
      options: [
        { id: 'Q02_A', text: '我希望自己的付出能够被看见，而不是理所当然地被忽略。' },
        { id: 'Q02_B', text: '比起别人怎么看，我更在意自己有没有把事情做好。' },
        { id: 'Q02_C', text: '只要事情真的产生了价值，帮助到了需要帮助的人，我就觉得值得。' },
        { id: 'Q02_D', text: '我会觉得遗憾，因为很多时候我其实有自己的想法，却没有机会按照自己的方式完成。' },
        { id: 'Q02_E', text: '我希望一起做事的人能够理解彼此的付出，而不是只看到最终结果。' },
      ],
    },
    {
      id: 'Q03',
      title: '被重要的人误解',
      category: 'situational',
      prompt: '你和一个关系很好的人聊天。\n\n你认真解释了一件事情，对方却没有理解你的意思，甚至直接根据自己的理解评价你。\n\n你最可能有什么反应？',
      optionCount: 5,
      options: [
        { id: 'Q03_A', text: '我会想继续解释，希望对方真正理解我的想法。' },
        { id: 'Q03_B', text: '我会很不舒服，为什么对方可以不问我，就直接替我定义是什么样的人？' },
        { id: 'Q03_C', text: '我会担心这次误会影响之后的相处，甚至让关系变得疏远。' },
        { id: 'Q03_D', text: '我会先想办法把事情说清楚，弄明白到底是哪一步出现了问题。' },
        { id: 'Q03_E', text: '我会觉得自己的想法和付出没有被认真对待，慢慢不想再解释。' },
      ],
    },
    {
      id: 'Q04',
      title: '一件从未做过的事情',
      category: 'situational',
      prompt: '你突然接到一件以前没有做过的任务。\n\n时间不算充裕，具体怎么做也没有人告诉你。\n\n你通常会怎么开始？',
      optionCount: 5,
      options: [
        { id: 'Q04_A', text: '先问清楚要求、时间和标准，至少知道最后需要做到什么程度。' },
        { id: 'Q04_B', text: '自己先研究，把事情拆开，一步一步找到解决办法。' },
        { id: 'Q04_C', text: '先尝试几种不同的方法，看看有没有更好的做法。' },
        { id: 'Q04_D', text: '我希望自己决定具体怎么做，不喜欢每一步都被别人安排。' },
        { id: 'Q04_E', text: '找一个有经验的人交流，或者和别人一起研究。' },
      ],
    },
    {
      id: 'Q05',
      title: '看到别人过上了向往的生活',
      category: 'situational',
      prompt: '你刷到一个认识的人分享近况。\n\n对方正在过一种你以前也曾向往的生活，例如搬到喜欢的城市、做自己喜欢的工作，或者完成了一件期待很久的事情。\n\n你最先出现的想法更接近哪一种？',
      optionCount: 5,
      options: [
        { id: 'Q05_A', text: '我会想知道对方是怎么做到的，自己有没有可能走上类似的道路。' },
        { id: 'Q05_B', text: '我会不自觉地拿自己的现状和对方比较，觉得自己是不是落后了。' },
        { id: 'Q05_C', text: '我会重新思考，自己现在是否还真正想要那种生活。' },
        { id: 'Q05_D', text: '我会想到这种生活背后需要承担的代价，是否真的能够长期维持。' },
        { id: 'Q05_E', text: '我会替对方高兴，也会想和对方聊聊最近的生活。' },
      ],
    },
    {
      id: 'Q06',
      title: '一个机会的代价',
      category: 'tradeoff',
      prompt: '假设你获得了一个很难得的机会，它可能让你的生活发生很大变化。\n\n但接受它意味着，你必须在未来几年放弃或减少一部分现在拥有的东西。\n\n以下哪种代价最让你难以接受？',
      optionCount: 7,
      options: [
        { id: 'Q06_A', text: '很多重要决定都不能再由自己做主。' },
        { id: 'Q06_B', text: '必须和真正重要的人长期分开，减少相处的时间。' },
        { id: 'Q06_C', text: '很长一段时间无法继续学习、成长，或者挑战自己的能力。' },
        { id: 'Q06_D', text: '失去原本稳定的生活基础，未来变得很难预料。' },
        { id: 'Q06_E', text: '生活变得过于固定，几乎没有机会接触新的事物。' },
        { id: 'Q06_F', text: '即使付出了很多努力，成果也始终得不到认可。' },
        { id: 'Q06_G', text: '做了很多事情，却没有真正帮助到任何人，也没有产生实际价值。' },
      ],
    },
    {
      id: 'Q07',
      title: '两件都不想错过的事',
      category: 'tradeoff',
      prompt: '假设下个月有一个完整的空闲周末，但你只能选择一种安排，其他事情都要暂时放下。\n\n哪种安排最值得你为它保留这段时间？',
      optionCount: 7,
      options: [
        { id: 'Q07_A', text: '完全按照自己的想法安排，不需要迁就任何人的时间。' },
        { id: 'Q07_B', text: '和一个对自己很重要的人好好相处，做一些一直想一起做的事情。' },
        { id: 'Q07_C', text: '集中精力学习或练习一项技能，希望自己能取得明显进步。' },
        { id: 'Q07_D', text: '好好休息、整理生活，把一直没有处理好的事情安排妥当。' },
        { id: 'Q07_E', text: '去一个陌生的地方，或者尝试一件以前从未做过的事情。' },
        { id: 'Q07_F', text: '完成一件自己一直想展示的作品或成果，看看它能得到怎样的反馈。' },
        { id: 'Q07_G', text: '参与一件能够给别人带来实际帮助的事情。' },
      ],
    },
    {
      id: 'Q08',
      title: '未来的你',
      category: 'retrospective',
      prompt: '想象十年后的某一天，你回头看现在的生活。\n\n你最希望自己能够对现在说哪句话？',
      optionCount: 7,
      options: [
        { id: 'Q08_A', text: '还好当时没有放弃自己的想法，我终于过上了自己选择的生活。' },
        { id: 'Q08_B', text: '还好我认真经营了那些关系，身边一直有人真正理解我。' },
        { id: 'Q08_C', text: '原来我真的能做到以前认为不可能的事情。' },
        { id: 'Q08_D', text: '还好我慢慢建立起了稳定的生活，不再总是为未知担忧。' },
        { id: 'Q08_E', text: '还好我没有因为害怕而错过那些没尝试过的事情。' },
        { id: 'Q08_F', text: '还好我没有一直否定自己，我的努力终于得到了认可。' },
        { id: 'Q08_G', text: '还好我做过的那些事情，真的让一些人的生活变得更好。' },
      ],
    },
    {
      id: 'Q09',
      title: '最近三十天的时间去了哪里',
      category: 'retrospective',
      prompt: '回想过去三十天，除去工作和必须完成的责任，你自愿投入最多时间和精力的事情是什么？',
      optionCount: 8,
      options: [
        { id: 'Q09_A', text: '独自安排时间，推进个人计划，享受属于自己的时间。' },
        { id: 'Q09_B', text: '和重要的人相处、聊天，主动维系自己在意的关系。' },
        { id: 'Q09_C', text: '学习新技能、解决问题，或者练习一件自己想掌握的事情。' },
        { id: 'Q09_D', text: '整理生活、处理积累的事情，让一切重新变得有序。' },
        { id: 'Q09_E', text: '接触新鲜事物，探索新的兴趣、地方或体验。' },
        { id: 'Q09_F', text: '打磨自己的成果、整理作品，或者寻求别人的反馈。' },
        { id: 'Q09_G', text: '帮助别人、参与有价值的事情，或者为他人提供支持。' },
        { id: 'Q09_H', text: '最近其实没有特别想做、却一直拖着没开始的事情。', specialType: 'NONE_APPLICABLE' },
      ],
    },
  ],
}

export const V3_QUESTION_MAP = Object.fromEntries(
  questionBankV3.questions.map((question) => [question.id, question]),
) as Record<QuestionId, Question>

export function isV3Option(questionId: QuestionId, value: unknown): value is V3OptionId {
  return V3_QUESTION_MAP[questionId].options.some(({ id }) => id === value)
}

export function validateQuestionBankV3(bank: QuestionBank = questionBankV3): void {
  if (bank.version !== questionBankVersion || !bank.title.trim() || !bank.description.trim() || !bank.instructions.trim()) {
    throw new Error('Invalid V3 bank metadata')
  }
  const counts = [5, 5, 5, 5, 5, 7, 7, 7, 8]
  if (bank.questions.length !== QUESTION_ORDER.length) throw new Error('Expected nine questions')
  const optionIds = new Set<string>()
  bank.questions.forEach((question, index) => {
    const expectedCategory = index < 5 ? 'situational' : index < 7 ? 'tradeoff' : 'retrospective'
    if (question.id !== QUESTION_ORDER[index] || question.category !== expectedCategory ||
      !question.title.trim() || !question.prompt.trim() ||
      question.optionCount !== counts[index] || question.options.length !== question.optionCount) {
      throw new Error(`Invalid question: ${question.id}`)
    }
    question.options.forEach((option, optionIndex) => {
      const expected = `${question.id}_${'ABCDEFGH'[optionIndex]}`
      const expectedSpecial = expected === 'Q09_H' ? 'NONE_APPLICABLE' : undefined
      if (option.id !== expected || optionIds.has(option.id) || !option.text.trim() ||
          option.specialType !== expectedSpecial || option.signals !== undefined) {
        throw new Error(`Invalid option: ${option.id}`)
      }
      optionIds.add(option.id)
    })
  })
  if (optionIds.size !== 54) throw new Error('Expected 54 options')
}
