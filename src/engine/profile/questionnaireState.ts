import { OPTION_MAP, QUESTION_BANK, QUESTION_MAP, QUESTION_ORDER } from '../../data/questionBank'
import type { AnswerMap, OptionId, QuestionId } from '../../types/profile'

export interface QuestionnaireMachineState {
  currentQuestionId: QuestionId
  answersById: Partial<Record<QuestionId, OptionId>>
  /** Explicit lock while a question's selection is committing / advancing. */
  isLocked: boolean
  /** Tracks which question ID initiated the pending transition so stale timers cannot fire. */
  pendingAdvanceFromId: QuestionId | null
  /** Explicit validation error message when Q09 submission finds missing answers. */
  validationError: string | null
  /** Whether final submission already succeeded (prevents double-submit). */
  submitted: boolean
}

export interface SelectOptionOutcome {
  accepted: boolean
  reason?: 'locked' | 'submitted' | 'invalid_option'
  shouldScheduleAdvance: boolean
  questionId: QuestionId
}

export interface SubmitQuestionnaireOutcome {
  ok: boolean
  answers?: AnswerMap
  firstMissingQuestionId?: QuestionId
  errorMessage?: string
}

export function createQuestionnaireState(): QuestionnaireMachineState {
  return {
    currentQuestionId: QUESTION_ORDER[0]!,
    answersById: {},
    isLocked: false,
    pendingAdvanceFromId: null,
    validationError: null,
    submitted: false,
  }
}

export function getQuestionIndex(questionId: QuestionId): number {
  return QUESTION_ORDER.indexOf(questionId)
}

export function findFirstUnansweredQuestion(
  answersById: Partial<Record<QuestionId, OptionId>>,
): QuestionId | null {
  for (const qid of QUESTION_ORDER) {
    const optId = answersById[qid]
    if (!optId) return qid
    const meta = OPTION_MAP[optId]
    if (!meta || meta.questionId !== qid) return qid
  }
  return null
}

/**
 * M6-02 · Locked, QuestionId-keyed option selection handler.
 * Guarantees:
 *   - Rapid consecutive clicks (same option or different option within 30ms) are ignored while locked.
 *   - State is committed strictly by QuestionId before any advance occurs.
 *   - Q09 never auto-advances; it awaits explicit validated submission.
 */
export function selectOptionInState(
  state: QuestionnaireMachineState,
  questionId: QuestionId,
  optionId: OptionId,
): SelectOptionOutcome {
  if (state.submitted) {
    return { accepted: false, reason: 'submitted', shouldScheduleAdvance: false, questionId }
  }
  if (state.isLocked || state.currentQuestionId !== questionId) {
    return { accepted: false, reason: 'locked', shouldScheduleAdvance: false, questionId }
  }

  const meta = OPTION_MAP[optionId]
  if (!meta || meta.questionId !== questionId) {
    return { accepted: false, reason: 'invalid_option', shouldScheduleAdvance: false, questionId }
  }

  // Commit answer strictly by QuestionId
  state.answersById[questionId] = optionId
  state.validationError = null

  const idx = getQuestionIndex(questionId)
  const isLast = idx === QUESTION_BANK.length - 1

  if (!isLast) {
    // Lock immediately so no second click or rapid double-tap can overwrite or double-advance
    state.isLocked = true
    state.pendingAdvanceFromId = questionId
    return { accepted: true, shouldScheduleAdvance: true, questionId }
  }

  return { accepted: true, shouldScheduleAdvance: false, questionId }
}

/**
 * Complete the scheduled advance ONLY if the lock still belongs to expectedFromId.
 */
export function commitScheduledAdvance(
  state: QuestionnaireMachineState,
  expectedFromId: QuestionId,
): boolean {
  if (
    !state.isLocked ||
    state.pendingAdvanceFromId !== expectedFromId ||
    state.currentQuestionId !== expectedFromId
  ) {
    return false
  }

  const idx = getQuestionIndex(expectedFromId)
  if (idx >= 0 && idx < QUESTION_ORDER.length - 1) {
    state.currentQuestionId = QUESTION_ORDER[idx + 1]!
  }
  state.isLocked = false
  state.pendingAdvanceFromId = null
  return true
}

export function stepPreviousQuestion(state: QuestionnaireMachineState): boolean {
  if (state.submitted) return false
  // Cancel any pending advance lock safely when stepping back
  state.isLocked = false
  state.pendingAdvanceFromId = null
  state.validationError = null

  const idx = getQuestionIndex(state.currentQuestionId)
  if (idx <= 0) return false
  state.currentQuestionId = QUESTION_ORDER[idx - 1]!
  return true
}

export function stepNextQuestion(state: QuestionnaireMachineState): boolean {
  if (state.submitted || state.isLocked) return false
  const currentId = state.currentQuestionId
  if (!state.answersById[currentId]) return false

  const idx = getQuestionIndex(currentId)
  if (idx < 0 || idx >= QUESTION_ORDER.length - 1) return false
  state.currentQuestionId = QUESTION_ORDER[idx + 1]!
  state.validationError = null
  return true
}

/**
 * Validate all 9 questions before final submission.
 * If any question is missing/invalid, automatically navigates to the first unanswered question
 * and returns a clear user-facing error message instead of silently locking.
 */
export function submitQuestionnaireState(
  state: QuestionnaireMachineState,
): SubmitQuestionnaireOutcome {
  if (state.submitted) {
    return { ok: false, errorMessage: '已提交，请勿重复操作。' }
  }
  if (state.isLocked) {
    return { ok: false, errorMessage: '正在切换题目，请稍候。' }
  }

  const missingId = findFirstUnansweredQuestion(state.answersById)
  if (missingId) {
    const q = QUESTION_MAP[missingId]
    const msg = `尚未完成第 ${String(q.index).padStart(2, '0')} 题「${q.titleZh}」，已自动为你定位该题。`
    state.currentQuestionId = missingId
    state.validationError = msg
    return {
      ok: false,
      firstMissingQuestionId: missingId,
      errorMessage: msg,
    }
  }

  state.submitted = true
  state.isLocked = true
  state.validationError = null
  const finalAnswers = {} as AnswerMap
  for (const qid of QUESTION_ORDER) {
    finalAnswers[qid] = state.answersById[qid]!
  }
  return { ok: true, answers: finalAnswers }
}
