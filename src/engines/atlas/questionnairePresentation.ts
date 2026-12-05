import {
  QUESTION_BANK_V4,
  type AtlasQuestionId,
  type AtlasOptionId,
} from '../../data/questionnaire/questionBankV4'
import type { AtlasSession } from './session'
import type { Answers } from './gravityEngine'
const order = QUESTION_BANK_V4.questions.map((q) => q.questionId)
export interface QuestionnaireState {
  currentQuestionId: AtlasQuestionId
  answersById: Partial<Answers>
  confirmedIds: Partial<Record<AtlasQuestionId, boolean>>
  validationError: string | null
  isLocked: boolean
  submitted: boolean
  pendingFrom: AtlasQuestionId | null
  pendingTo: AtlasQuestionId | null
}
export function createQuestionnaireState(
  session: AtlasSession,
): QuestionnaireState {
  const confirmed =
    session.confirmedQuestionIds ??
    order.filter(
      (id, i) =>
        Boolean(session.answers[id]) &&
        (session.completed || i < session.current),
    )
  return {
    currentQuestionId: order[session.current]!,
    answersById: { ...session.answers },
    confirmedIds: Object.fromEntries(confirmed.map((id) => [id, true])),
    validationError: null,
    isLocked: false,
    submitted: false,
    pendingFrom: null,
    pendingTo: null,
  }
}
export function selectOptionInState(
  state: QuestionnaireState,
  id: AtlasQuestionId,
  option: AtlasOptionId,
) {
  if (
    state.isLocked ||
    state.submitted ||
    state.currentQuestionId !== id ||
    !QUESTION_BANK_V4.questions
      .find((q) => q.questionId === id)
      ?.options.some((o) => o.optionId === option)
  )
    return { accepted: false }
  if (state.answersById[id] !== option) delete state.confirmedIds[id]
  state.answersById[id] = option
  return { accepted: true }
}
export function confirmCurrentQuestion(
  state: QuestionnaireState,
  id: AtlasQuestionId,
): {
  accepted: boolean
  reason?: string
  action?: string
  toQuestionId?: AtlasQuestionId
} {
  if (
    state.isLocked ||
    state.submitted ||
    state.currentQuestionId !== id ||
    !state.answersById[id]
  )
    return { accepted: false }
  const index = order.indexOf(id)
  if (index === order.length - 1) {
    const missing = order.find((q) => q !== id && !state.confirmedIds[q])
    if (missing) {
      state.validationError = '请先确认前面的题目。'
      state.currentQuestionId = missing
      return { accepted: false, reason: 'missing_answers' }
    }
  }
  state.validationError = null
  state.confirmedIds[id] = true
  state.isLocked = true
  if (index === order.length - 1) {
    state.submitted = true
    return { accepted: true, action: 'synthesize' }
  }
  state.pendingFrom = id
  state.pendingTo = order[index + 1]!
  return { accepted: true, action: 'advance', toQuestionId: state.pendingTo }
}
export function commitScheduledAdvance(
  state: QuestionnaireState,
  id: AtlasQuestionId,
) {
  if (
    !state.isLocked ||
    state.pendingFrom !== id ||
    !state.pendingTo ||
    state.submitted
  )
    return false
  state.currentQuestionId = state.pendingTo
  state.pendingFrom = null
  state.pendingTo = null
  state.isLocked = false
  return true
}
export function stepPreviousQuestion(state: QuestionnaireState) {
  const index = order.indexOf(state.currentQuestionId)
  if (state.isLocked || state.submitted || index <= 0) return false
  state.currentQuestionId = order[index - 1]!
  return true
}
