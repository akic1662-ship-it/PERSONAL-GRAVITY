import { GRAVITY_RESULT_COPY_V3 as copy, NEXT_COPY_V3, ORBIT_COPY_V3 } from '../../data/gravityResultCopyV3'
import { fundamentalPulls, type GravityId, type V3Answers } from '../../data/questionBankV3'
import { QUESTION_ORDER } from '../../data/questionBank'
import type { InnerPortraitModuleV3, PortraitResult } from '../../types/portraitV3'
import type { QuestionId } from '../../types/profile'
import { hashSeed } from '../generator/seedRandom'
import { gravityRecordV3, scoreGravityV3 } from './scoringEngineV3'

const sections = {
  centerOfGravity: ['CENTER OF GRAVITY · 你的引力中心', 'What holds your universe together?'],
  orbitalPattern: ['ORBITAL PATTERN · 你的运行轨迹', 'Where does your energy go?'],
  gravitationalTension: ['GRAVITATIONAL TENSION · 你的引力冲突', 'What pulls you in different directions?'],
  outerOrbit: ['OUTER ORBIT · 你的外围轨道', 'What has been left at the edges?'],
  nextTrajectory: ['NEXT TRAJECTORY · 你想驶向的轨道', 'Where do you want your universe to move?'],
} as const

const name = (pull: GravityId) => fundamentalPulls[pull].nameZh

export function generatePortraitV3(answers: Readonly<V3Answers>): PortraitResult {
  const scoring = scoreGravityV3(answers)
  const { primaryPull: primary, secondaryPull: secondary, dualCore, supportingQuestionIds } = scoring
  const ideal = scoring.idealProfile.pull
  const actual = scoring.actualOrbitProfile?.pull
  const priority = scoring.priorityProfile.pull
  const protection = scoring.protectionProfile.pull

  const module = (
    key: keyof typeof sections, description: string, questionIds: readonly QuestionId[], available = true,
  ): InnerPortraitModuleV3 => ({
    title: sections[key][0],
    subtitle: sections[key][1],
    description,
    available,
    evidence: [...new Set(questionIds)].map((questionId) => ({ questionId, optionId: answers[questionId] })),
  })

  // Q09 contributes to the ranking. Center corroboration uses Q01–Q07,
  // keeping a single, recent time report distinct from evidence of a recurring value.
  const primarySupport = supportingQuestionIds[primary].filter((id) => id !== 'Q09')
  const secondarySupport = supportingQuestionIds[secondary].filter((id) => id !== 'Q09')
  const centerAvailable = primarySupport.length >= 2 && (!dualCore || secondarySupport.length >= 2)
  const centerNames = dualCore ? `${name(primary)}与${name(secondary)}` : name(primary)
  const center = !centerAvailable
    ? '目前的选择呈现出多种并存的引力，还没有一个足够明确的中心。'
    : dualCore
      ? `你的宇宙由${centerNames}共同牵引。你在意${copy[primary].focus}，也重视${copy[secondary].focus}。这两种力量共同构成了你的内在重心。`
      : `你的引力中心更靠近${centerNames}。在不同生活情境或取舍中，你反复表现出对「${copy[primary].focus}」的重视。它可能是你作出许多选择时，始终在意的一部分。`

  const tensionParts: string[] = []
  const tensionIds: QuestionId[] = ['Q08']
  if (actual && actual !== ideal) {
    tensionParts.push(`你希望未来更靠近${name(ideal)}，但最近三十天的实际投入更多落在${name(actual)}。这两种力量目前并没有完全重合。`)
    tensionIds.push('Q09')
  }
  if (protection !== ideal) {
    tensionParts.push(`你希望靠近${name(ideal)}，却也很难放下${name(protection)}。两种力量都对你重要，因此你的选择可能需要面对一定的取舍。`)
    tensionIds.push('Q06')
  }
  if (tensionParts.length && priority !== ideal && (priority === actual || priority === protection) &&
      supportingQuestionIds[priority].some((id) => id !== 'Q06' && id !== 'Q07' && id !== 'Q09')) {
    tensionParts.push(`如果只能保留一种周末安排，你也愿意为${name(priority)}留出时间。`)
    tensionIds.push('Q07')
    tensionIds.push(...supportingQuestionIds[priority].filter((id) => id !== 'Q06' && id !== 'Q07' && id !== 'Q09'))
  }

  const outerAvailable = Boolean(actual && actual !== ideal && scoring.questionContributions.Q05![ideal] > 0)
  const outer = outerAvailable
    ? `${name(ideal)}仍然会吸引你，但它暂时没有成为近期最主要的投入方向。它可能是你希望重新靠近的一片外围空间。`
    : '目前还没有足够的线索，识别你外围轨道中的主要引力。'

  const next = NEXT_COPY_V3[ideal] + (priority === ideal
    ? '你愿意为这条轨道保留时间，它也与你希望走向的未来相互呼应。'
    : `如果只能保留一种周末安排，你更愿意为${name(priority)}留出时间。`)

  const statementCenter = centerAvailable
    ? `我的引力中心${dualCore ? '由' + centerNames + '共同牵引' : '是' + centerNames}`
    : '我的引力中心仍在成形'
  const personalStatement = !actual
    ? `${statementCenter}，而我希望驶向${name(ideal)}。`
    : actual === ideal
      ? `${statementCenter}，而我正在沿着${name(ideal)}的轨道，驶向自己想要的未来。`
      : `${statementCenter}，我的现实轨迹正被${copy[actual].orbit}牵引，而我希望驶向${name(ideal)}。`

  const top = scoring.gravityProfile[primary]
  return {
    ...scoring,
    version: '3.0',
    answers: { ...answers },
    portrait: {
      centerOfGravity: module('centerOfGravity', center, dualCore ? [...primarySupport, ...secondarySupport] : primarySupport, centerAvailable),
      orbitalPattern: module('orbitalPattern', ORBIT_COPY_V3[answers.Q09 as keyof typeof ORBIT_COPY_V3], ['Q09']),
      gravitationalTension: module('gravitationalTension', tensionParts.join('') || '目前的选择没有呈现出明确的引力冲突。', tensionParts.length ? tensionIds : [], tensionParts.length > 0),
      outerOrbit: module('outerOrbit', outer, outerAvailable ? ['Q05', 'Q08', 'Q09'] : [], outerAvailable),
      nextTrajectory: module('nextTrajectory', next, ['Q08', 'Q07']),
    },
    personalStatement,
    visual: {
      seed: hashSeed(`PG:3.0:1.0:${QUESTION_ORDER.map((id) => answers[id]).join(',')}`),
      gravityWeights: gravityRecordV3((id) => 14 + 84 * scoring.gravityProfile[id] / top),
      signature: 'MANY_BODY_THEORY',
    },
  }
}
