import { QUESTION_ORDER } from '../../data/questionBank'
import { V4_QUESTION_MAP, QUESTION_BANK_V4, type V4Answers, type V4OptionId } from '../../data/questionBankV4'
import { EXPRESSED_DIRECTIONS_V4, GRAVITY_ORDER_V4, OPTION_SCORES_V4, PROFILE_QUESTIONS, QUESTION_WEIGHTS, type GravityV4, type GravityVectorV4 } from '../../data/gravityScoringV4'
import { GRAVITY_DEFINITIONS_V4 as PULLS } from '../../data/gravityDefinitionsV4'
import { CENTER, CLOSER, MODULE_LABELS, NEXT, ORBIT, TENSION } from '../../data/innerPortraitCopyV4'
import type { QuestionId } from '../../types/profile'
import { restoreSignatureV4 } from './signatureArchiveV4'
import { restorePersonalTrack } from './lyricSelectionV4'

type ModuleId = keyof typeof MODULE_LABELS
export interface PortraitChapterV4 {
  moduleId: ModuleId | 'closerLook'
  headline: string
  body: string
  deeperInsight: string
  reflection: string
  evidenceQuestionIds: QuestionId[]
  evidenceOptionIds: V4OptionId[]
  copyId: string
}

const record = <T>(value: (id: GravityV4) => T) => Object.fromEntries(GRAVITY_ORDER_V4.map(id => [id, value(id)])) as Record<GravityV4, T>
const name = (pull: GravityV4) => PULLS[pull].name
const vector = (id: V4OptionId) => OPTION_SCORES_V4[id]!
const selected = (answers: V4Answers, questionId: 'Q07' | 'Q08' | 'Q09') => {
  const optionId = answers[questionId]
  const scores = vector(optionId)
  return {
    questionId, optionId,
    pull: EXPRESSED_DIRECTIONS_V4[optionId[4] as keyof typeof EXPRESSED_DIRECTIONS_V4],
    matrixDistribution: record(id => scores[GRAVITY_ORDER_V4.indexOf(id)]! * 50),
  }
}

export function isV4Option(id: QuestionId, option: unknown): option is V4OptionId {
  return V4_QUESTION_MAP[id].options.some(candidate => candidate.id === option)
}

export function validateV4Answers(answers: Partial<Record<QuestionId, unknown>>): V4Answers {
  if (!QUESTION_ORDER.every(id => isV4Option(id, answers[id]))) throw new Error('Invalid QUESTION BANK V4.0 answers')
  return Object.fromEntries(QUESTION_ORDER.map(id => [id, answers[id]])) as V4Answers
}

export function generatePortraitV4(input: Partial<Record<QuestionId, unknown>>) {
  const answers = validateV4Answers(input)
  const contributions = Object.fromEntries(PROFILE_QUESTIONS.map(q => [
    q, record(id => QUESTION_WEIGHTS[q] * vector(answers[q])[GRAVITY_ORDER_V4.indexOf(id)]! / 2),
  ])) as Record<typeof PROFILE_QUESTIONS[number], GravityVectorV4>
  const weightedRaw = record(id => PROFILE_QUESTIONS.reduce((total, q) => total + contributions[q][id], 0))
  const gravityProfile = record(id => weightedRaw[id] * 100 / 75)
  const ranked = [...GRAVITY_ORDER_V4].sort((a, b) => weightedRaw[b] - weightedRaw[a])
  const [primaryPull, secondaryPull, thirdPull] = ranked as [GravityV4, GravityV4, GravityV4, ...GravityV4[]]
  const protectionProfile = selected(answers, 'Q07')
  const memoryProfile = selected(answers, 'Q08')
  const idealProfile = selected(answers, 'Q09')
  const supportingQuestions = record(id => PROFILE_QUESTIONS.filter(q => contributions[q][id] > 0) as QuestionId[])
  // Descriptive evidence follows explicitly expressed choices for Q07–Q09.
  // Q03_D, Q03_E and Q06_E have deliberate matrix/text differences in the supplied configuration.
  const textOverrides: Partial<Record<V4OptionId, readonly GravityV4[]>> = { Q03_D: ['CO', 'RE'], Q03_E: ['MA'], Q06_E: ['EX'] }
  const contextual = record(id => QUESTION_ORDER.filter(q => {
    if (q === 'Q07') return protectionProfile.pull === id
    if (q === 'Q08') return memoryProfile.pull === id
    if (q === 'Q09') return idealProfile.pull === id
    return textOverrides[answers[q]]?.includes(id) ?? vector(answers[q])[GRAVITY_ORDER_V4.indexOf(id)]! > 0
  }))
  const chapter = (moduleId: PortraitChapterV4['moduleId'], variant: string, headline: string, body: string, evidence: readonly QuestionId[] = [], deeperInsight = '', reflection = ''): PortraitChapterV4 => {
    const evidenceQuestionIds = QUESTION_ORDER.filter(id => evidence.includes(id))
    return { moduleId, headline, body, deeperInsight, reflection, evidenceQuestionIds, evidenceOptionIds: evidenceQuestionIds.map(id => answers[id]), copyId: `v4.${moduleId}.${variant}` }
  }
  const centerEvidence = contextual[primaryPull].filter(q => q !== 'Q09')
  const confirmedCenter = centerEvidence.length >= 2 && weightedRaw[primaryPull] > weightedRaw[secondaryPull]
  const centerOfGravity = confirmedCenter
    ? chapter('centerOfGravity', primaryPull, CENTER[primaryPull], `在不同回答中，${name(primaryPull)}反复形成牵引。`, centerEvidence, centerEvidence.includes('Q02') ? `在完成一件难事的场景里，你选出的回馈与${name(primaryPull)}有关。` : centerEvidence.includes('Q08') ? `你想再拥有的回忆，也提供了${name(primaryPull)}的线索。` : PULLS[primaryPull].meaning, '哪些选择最能让这股引力发挥作用？')
    : chapter('centerOfGravity', 'open', '引力中心仍有多条线索。', '综合分布暂未得到一个同时领先、又被不同回答重复支持的中心。', centerEvidence)
  const repeat = (pull: GravityV4) => contextual[pull].filter(q => q <= 'Q06')
  const orbit = [...ranked].sort((a, b) => repeat(b).length - repeat(a).length).find(pull => repeat(pull).length >= 2)
  const orbitalPattern = orbit
    ? chapter('orbitalPattern', orbit, `运行轨迹反复经过${name(orbit)}`, orbit === 'RE' ? '在多个情境中，付出是否得到认真对待，是你回答里反复出现的牵引。' : ORBIT[orbit], repeat(orbit), '这些线索来自你对不同情境的选择。')
    : chapter('orbitalPattern', 'open', '多条轨迹同时出现。', '不同场景的选择指向不同牵引，目前没有足够重复的线索。')
  const pairs = (Object.keys(TENSION) as (keyof typeof TENSION)[]).map(key => {
    const [a, b] = key.split('_') as [GravityV4, GravityV4]
    const separate = contextual[a].flatMap(first => contextual[b].filter(second => second !== first).map(second => [first, second] as const))
    const contrast = separate.find(([first, second]) => first === 'Q07' || second === 'Q07' || first === 'Q09' || second === 'Q09')
    return { key, a, b, separate, contrast, score: weightedRaw[a] + weightedRaw[b] }
  }).sort((a, b) => b.score - a.score)
  const tension = pairs.find(({ contrast }) => contrast)
  const gravitationalTension = tension
    ? chapter('gravitationalTension', tension.key, TENSION[tension.key][0], TENSION[tension.key][1], tension.contrast, '这些选择提供了一处可能的取舍线索。')
    : chapter('gravitationalTension', 'open', '暂未显现明确的引力张力。', '当前线索暂不足以指出一组具体的取舍。')
  const outer = [...ranked].reverse().find(id => weightedRaw[id] < weightedRaw[primaryPull] && contextual[id].length >= 2 && contextual[id].some(q => q >= 'Q07'))
  const outerOrbit = outer
    ? chapter('outerOrbit', outer, `${name(outer)}在外围留下线索`, `相比${name(primaryPull)}，${name(outer)}在这次综合分布里位置更靠外，但它在不同回答里仍然出现。`, contextual[outer], '', '你想在哪些情况下为这股引力留一点空间？')
    : chapter('outerOrbit', 'open', '外围轨道尚未形成明确线索。', '较低份额需要其他回答支持，才足以说明某种引力在本次画像中的位置。')
  const idealEvidence: QuestionId[] = ['Q09']
  if (memoryProfile.pull === idealProfile.pull) idealEvidence.push('Q08')
  const nextTrajectory = chapter('nextTrajectory', idealProfile.pull, NEXT[idealProfile.pull], idealEvidence.length === 2 ? '你想再次拥有的回忆，也为这条未来轨道提供了牵引。' : '这是你为理想中的普通一天选出的方向。', idealEvidence, '', '如果这条轨道从一个普通日子开始，你希望那天先发生什么？')
  const exactCloser: Partial<Record<keyof typeof CLOSER, V4OptionId>> = { AU_CO: 'Q03_A', MA_RE: 'Q06_F', EX_SE: 'Q05_D' }
  const closerLook = pairs.flatMap(({ key, separate }) => {
    if (!(key in CLOSER)) return []
    const copyKey = key as keyof typeof CLOSER
    const exact = exactCloser[copyKey]
    const evidence = separate.find(pair => pair.every(q => q <= 'Q08') && (!exact || pair.some(q => answers[q] === exact)))
    return evidence ? [chapter('closerLook', key, CLOSER[copyKey][0], CLOSER[copyKey][1], evidence)] : []
  }).slice(0, 2)
  const classification = restoreSignatureV4({ answers, gravityProfile, weightedRaw, evidenceByGravity: supportingQuestions, protectionProfile, memoryProfile, idealProfile })
  const cosmicSignature = classification.signature
  const universeSeed = QUESTION_ORDER.reduce((seed, q) => Math.imul(seed ^ answers[q].charCodeAt(4), 16777619) >>> 0, 2166136261)
  const personalStatement = confirmedCenter
    ? `我的引力中心靠近${name(primaryPull)}，我想沿着${name(idealProfile.pull)}的轨道，走进自己期待的日常。`
    : `我的宇宙保留着多股牵引，而我希望下一段轨道驶向${name(idealProfile.pull)}。`
  return {
    questionBankVersion: QUESTION_BANK_V4.version, scoringVersion: '4.0', portraitVersion: '4.0',
    answers, gravityProfile, weightedRaw, contributions, supportingQuestions, protectionProfile, memoryProfile, idealProfile,
    primaryPull, secondaryPull, thirdPull, cosmicSignature, classification,
    fivePortraitModules: { centerOfGravity, orbitalPattern, gravitationalTension, outerOrbit, nextTrajectory },
    closerLook, selectedLyricId: restorePersonalTrack(cosmicSignature, universeSeed)?.lyricId ?? null, personalStatement, universeSeed,
  }
}
export type PortraitResultV4 = ReturnType<typeof generatePortraitV4>
