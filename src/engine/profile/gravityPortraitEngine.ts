import {
  OUTER_COPY, PORTRAIT_SECTIONS, RECENT_ORBIT_COPY, REDUCED_PULL_COPY,
  SIGNAL_COPY, THOUGHT_COPY, TENSION_COPY, VALUE_COPY,
} from '../../data/gravityPortraitCopy'
import { DIMENSION_ID_TO_KEY, DIMENSION_ORDER, OPTION_MAP } from '../../data/questionBank'
import type {
  AnswerMap, BehaviorSignalHit, DimensionProfileRecord, GravityPortrait,
  GravityPortraitModule, GravityPortraitModuleId, QuestionId, SignatureSlug,
} from '../../types/profile'
import type { CelestialBodyId } from '../../types/universe'

export interface GravityPortraitInput {
  readonly answers: AnswerMap
  readonly gravityProfile: DimensionProfileRecord
  readonly idealProfile: DimensionProfileRecord
  readonly behaviorSignals: readonly BehaviorSignalHit[]
  readonly cosmicSignature: SignatureSlug
}

function moduleCopy(
  id: GravityPortraitModuleId,
  triggeredCopyId: string,
  headline: string,
  description: string,
  confidence: GravityPortraitModule['confidence'],
  evidenceQuestionIds: readonly QuestionId[],
): GravityPortraitModule {
  const [title, subtitle] = PORTRAIT_SECTIONS[id]
  return { id, title, subtitle, headline, description, evidenceQuestionIds, confidence, triggeredCopyId }
}

/**
 * M7 portrait rules. Profiles supply comparison gates, never additional evidence.
 * The signature supplies visual identity downstream and cannot imply behavior here.
 */
export class GravityPortraitEngine {
  static generate(input: GravityPortraitInput): GravityPortrait {
    const { answers, gravityProfile, idealProfile, behaviorSignals } = input
    const selected = (qid: QuestionId) => OPTION_MAP[answers[qid]].option
    const dimensions = (qid: QuestionId) => DIMENSION_ORDER.filter((_, i) => selected(qid).vector[i]! > 0)
    const signal = (qid: QuestionId) => {
      const id = selected(qid).signal
      return behaviorSignals.find((hit) => hit.id === id && hit.sources.includes(qid))?.id ?? id
    }
    const scene = (qid: QuestionId) => SIGNAL_COPY[signal(qid)!]!
    const chosen = selected('Q07').idealDimension!
    const postcard = selected('Q08').idealDimension!
    const agrees = chosen === postcard
    const score = (profile: DimensionProfileRecord, id: CelestialBodyId) => profile[DIMENSION_ID_TO_KEY[id]]
    const idealGap = (id: CelestialBodyId) => score(idealProfile, id) - score(gravityProfile, id)
    const workMatch = dimensions('Q02').filter((id) => id === chosen || id === postcard)
    const centerId = agrees ? chosen : workMatch.length === 1 ? workMatch[0]! : null
    const chosenValue = VALUE_COPY[chosen]
    const postcardValue = VALUE_COPY[postcard]
    const centerValue = centerId ? VALUE_COPY[centerId] : null
    const centerPhrase = centerValue?.center ?? `${chosenValue.center}，也惦记${postcardValue.name.slice(0, -2)}`
    const statement = centerValue
      ? `我把「${centerPhrase}」留在引力中心。`
      : `我的引力中心先为${chosenValue.name.slice(0, -2)}留位，也让${postcardValue.name.slice(0, -2)}保有自己的轨道。`
    const center = moduleCopy('center', `center.${agrees ? 'aligned' : centerId ? 'echo' : 'dual'}.${chosen}.${postcard}.${answers.Q02}`,
      centerValue?.name ?? `${chosenValue.name}与${postcardValue.name}`,
      `只能保留一种追求时，你选择${chosenValue.center}。${agrees ? '十年后的回望也指向这里。' : `十年后的明信片还给「${postcardValue.center}」留了位置。`}在没有观众的作品情境里，${scene('Q02')}。`,
      agrees && workMatch.length ? 'high' : centerId ? 'medium' : 'low', ['Q02', 'Q07', 'Q08'])

    // Q09 is the sole source for actual time. Q01 compares attention and Q03 adds
    // a conditional relationship response. Neither can replace Q09 as the anchor.
    const recentIds = dimensions('Q09')
    const [recentLabel, recentAction] = RECENT_ORBIT_COPY[signal('Q09')!]!
    const thought = THOUGHT_COPY[answers.Q01]!
    const orbitMatches = dimensions('Q01').some((id) => recentIds.includes(id))
    const orbit = moduleCopy('orbit', `orbit.${answers.Q09}.${answers.Q01}.${answers.Q03}`,
      `${recentLabel}牵引你的空闲轨道`,
      `回看最近一个月，你的空闲主要用来${recentAction}。夜深时，你容易想到${thought}，${orbitMatches ? '与这段运行轨迹有共振' : '思绪的重心与时间的主要去向各有位置'}。如果重要关系陷入沉默，你倾向先${scene('Q03')}。`,
      orbitMatches ? 'high' : 'medium', ['Q01', 'Q03', 'Q09'])

    let tension: GravityPortraitModule
    const clearIdealGap = agrees && idealGap(chosen) >= 25
    if (clearIdealGap && chosen === 'CO' && answers.Q03 === 'Q03_D') {
      tension = moduleCopy('tension', 'tension.autonomyConnection', '保留距离 × 维系联结',
        TENSION_COPY.autonomyConnection, 'medium', ['Q03', 'Q07', 'Q08'])
    } else if (clearIdealGap && chosen === 'AU' && answers.Q03 === 'Q03_A') {
      tension = moduleCopy('tension', 'tension.connectionAutonomy', '主动靠近 × 自定节奏',
        TENSION_COPY.connectionAutonomy, 'medium', ['Q03', 'Q07', 'Q08'])
    } else if (clearIdealGap && chosen === 'EX' && answers.Q04 === 'Q04_D' &&
      (answers.Q06 === 'Q06_B' || answers.Q06 === 'Q06_D')) {
      tension = moduleCopy('tension', 'tension.securityExploration', '守住稳定 × 试探未知',
        TENSION_COPY.securityExploration, 'medium', ['Q04', 'Q06', 'Q07', 'Q08'])
    } else if (clearIdealGap && chosen === 'SE' && answers.Q04 === 'Q04_A' && answers.Q06 === 'Q06_A') {
      tension = moduleCopy('tension', 'tension.explorationSecurity', '主动改道 × 寻找稳定',
        TENSION_COPY.explorationSecurity, 'medium', ['Q04', 'Q06', 'Q07', 'Q08'])
    } else if (recentIds.includes(chosen) || recentIds.includes(postcard)) {
      const evidence: QuestionId = recentIds.includes(chosen) ? 'Q07' : 'Q08'
      tension = moduleCopy('tension', 'tension.alignment', '一段轨道已经对齐',
        TENSION_COPY.alignment, 'medium', [evidence, 'Q09'])
    } else {
      tension = moduleCopy('tension', 'tension.quiet', '引力张力尚未成形',
        TENSION_COPY.quiet, 'low', ['Q03', 'Q04', 'Q06', 'Q07', 'Q08'])
    }

    const edgeId = dimensions('Q05')[0]!
    const thoughtEcho = dimensions('Q01').includes(edgeId)
    const idealEcho = idealGap(edgeId) >= 25
    const edgeEvidence: QuestionId[] = ['Q05', 'Q09']
    if (thoughtEcho) edgeEvidence.push('Q01')
    if (idealEcho && edgeId === chosen) edgeEvidence.push('Q07')
    if (idealEcho && edgeId === postcard) edgeEvidence.push('Q08')
    const outer = !recentIds.includes(edgeId) && (thoughtEcho || idealEcho)
      ? moduleCopy('outer', `outer.${edgeId}.${thoughtEcho ? 'thought' : 'ideal'}`, `${VALUE_COPY[edgeId].name}可能留在外围`,
        `在旧物情境里，你选择了${scene('Q05')}。${thoughtEcho ? '夜里的思绪也触及同一方向。' : '未来选择也给这股引力留了位置。'}它没有出现在近一个月空闲的首要去向里。${OUTER_COPY[edgeId]}，可能是一条值得重新查看的轨道。`,
        'medium', edgeEvidence)
      : moduleCopy('outer', 'outer.quiet', '外围轨道仍有留白',
        '旧物的选择、夜里的思绪和近期的时间轨迹，尚未共同指向一股可能被搁在外围的引力。',
        'low', ['Q01', 'Q05', 'Q09'])

    const reducedPull = REDUCED_PULL_COPY[answers.Q08] ?? REDUCED_PULL_COPY[answers.Q07]
    const futureDeclaration = `下一段轨道，我想${chosenValue.next}。`
    const next = moduleCopy('next', `next.${chosen}.${postcard}.${answers.Q04}.${answers.Q06}`,
      `驶向${chosenValue.name.slice(0, -2)}`,
      `你想给${chosenValue.want}更多位置。${agrees ? '' : `明信片还为${postcardValue.want}留了一席。`}面对未知，你选择${scene('Q04')}。如果原计划失效，你的第一反应是${scene('Q06')}。${reducedPull ? `${reducedPull}。` : '要减弱哪股现有牵引，这组未来选择还没有给出明确方向。'}`,
      agrees ? 'high' : 'medium', ['Q04', 'Q06', 'Q07', 'Q08'])

    const centerOpening = centerValue && agrees
      ? `我的引力中心是${centerPhrase}`
      : centerValue
        ? `我的引力中心更靠近「${centerPhrase}」`
        : `我的引力中心有${chosenValue.name.slice(0, -2)}和${postcardValue.name.slice(0, -2)}两股想同时保留的牵引`
    const shareDescription = `${centerOpening}，我的现实轨迹正被${recentLabel}牵引，而我正在寻找${chosenValue.want}。`
    return { statement, futureDeclaration, shareDescription, modules: [center, orbit, tension, outer, next] }
  }
}
