import { OPTION_MAP, QUESTION_BANK, QUESTION_MAP, QUESTION_ORDER } from '../../data/questionBank'
import type { OptionId, QuestionId } from '../../types/profile'

interface QuestionnaireRules {
  readonly isOption: (questionId: QuestionId, optionId: string) => boolean
  readonly title: (questionId: QuestionId) => string
  readonly requireConfirmation?: boolean
}

const legacyRules: QuestionnaireRules = {
  isOption: (qid, id) => OPTION_MAP[id as OptionId]?.questionId === qid,
  title: (qid) => QUESTION_MAP[qid].titleZh,
}

type Answers<T extends string> = Record<QuestionId, T>

export interface QuestionnaireMachineState<T extends string = OptionId> {
  readonly rules: QuestionnaireRules
  currentQuestionId: QuestionId
  answersById: Partial<Answers<T>>
  /** Set of question IDs whose answer has been explicitly confirmed by the user. */
  confirmedIds: Partial<Record<QuestionId, boolean>>
  /** Explicit transition/submission lock — prevents double-confirm, option overwrite during exit, or rapid-click skipping. */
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
  /** Always false in explicit-confirm mode (auto-advance is disabled by design). */
  shouldScheduleAdvance: boolean
  questionId: QuestionId
}

export interface ConfirmQuestionOutcome<T extends string = OptionId> {
  accepted: boolean
  reason?: 'locked' | 'submitted' | 'unselected' | 'missing_answers'
  action?: 'advance' | 'synthesize'
  fromQuestionId: QuestionId
  toQuestionId?: QuestionId
  answers?: Answers<T>
  firstMissingQuestionId?: QuestionId
  errorMessage?: string
}

export interface SubmitQuestionnaireOutcome<T extends string = OptionId> {
  ok: boolean
  answers?: Answers<T>
  firstMissingQuestionId?: QuestionId
  errorMessage?: string
}

export function createQuestionnaireState<T extends string = OptionId>(rules = legacyRules): QuestionnaireMachineState<T> {
  return {
    rules,
    currentQuestionId: QUESTION_ORDER[0]!,
    answersById: {},
    confirmedIds: {},
    isLocked: false,
    pendingAdvanceFromId: null,
    validationError: null,
    submitted: false,
  }
}

export function getQuestionIndex(questionId: QuestionId): number {
  return QUESTION_ORDER.indexOf(questionId)
}

export function findFirstUnansweredQuestion<T extends string>(
  answersById: Partial<Answers<T>>,
  rules = legacyRules,
): QuestionId | null {
  for (const qid of QUESTION_ORDER) {
    const optId = answersById[qid]
    if (!optId) return qid
    if (!rules.isOption(qid, optId)) return qid
  }
  return null
}

/**
 * Explicit-confirmation option selection handler.
 * Guarantees:
 *   - Auto-advance is disabled: selecting an option records the choice and unlocks CONFIRM SELECTION.
 *   - Rapid clicks during an active transition/submission lock are strictly rejected.
 *   - Answers are stored strictly by QuestionId, never by fragile array index.
 */
export function selectOptionInState<T extends string>(
  state: QuestionnaireMachineState<T>,
  questionId: QuestionId,
  optionId: T,
): SelectOptionOutcome {
  if (state.submitted) {
    return { accepted: false, reason: 'submitted', shouldScheduleAdvance: false, questionId }
  }
  if (state.isLocked || state.currentQuestionId !== questionId) {
    return { accepted: false, reason: 'locked', shouldScheduleAdvance: false, questionId }
  }

  if (!state.rules.isOption(questionId, optionId)) {
    return { accepted: false, reason: 'invalid_option', shouldScheduleAdvance: false, questionId }
  }

  if (state.rules.requireConfirmation && state.answersById[questionId] !== optionId) {
    delete state.confirmedIds[questionId]
  }
  state.answersById[questionId] = optionId
  state.validationError = null
  return { accepted: true, shouldScheduleAdvance: false, questionId }
}

/**
 * Explicit CONFIRM SELECTION handler with strict re-entry state lock.
 * Guarantees:
 *   - Each question can only be confirmed once per transition; lock engages synchronously.
 *   - Duplicate rapid clicks (e.g. within 30ms) on CONFIRM or on options are ignored while locked.
 *   - Q01..Q08 schedule a single deterministic advance committed via commitScheduledAdvance().
 *   - Q09 validates all 9 answers before locking and triggering Final Signal Synthesis.
 */
export function confirmCurrentQuestion<T extends string>(
  state: QuestionnaireMachineState<T>,
  questionId: QuestionId,
): ConfirmQuestionOutcome<T> {
  if (state.submitted) {
    return { accepted: false, reason: 'submitted', fromQuestionId: questionId }
  }
  if (state.isLocked || state.currentQuestionId !== questionId) {
    return { accepted: false, reason: 'locked', fromQuestionId: questionId }
  }

  const chosen = state.answersById[questionId]
  if (!chosen || !state.rules.isOption(questionId, chosen)) {
    return { accepted: false, reason: 'unselected', fromQuestionId: questionId }
  }

  const idx = getQuestionIndex(questionId)
  const isLast = idx === QUESTION_BANK.length - 1

  if (isLast) {
    const outcome = submitQuestionnaireState(state)
    if (!outcome.ok || !outcome.answers) {
      return {
        accepted: false,
        reason: 'missing_answers',
        fromQuestionId: questionId,
        firstMissingQuestionId: outcome.firstMissingQuestionId,
        errorMessage: outcome.errorMessage,
      }
    }
    state.confirmedIds[questionId] = true
    return {
      accepted: true,
      action: 'synthesize',
      fromQuestionId: questionId,
      answers: outcome.answers,
    }
  }

  // Engage synchronous state lock immediately so rapid consecutive clicks cannot double-advance or overwrite
  state.confirmedIds[questionId] = true
  state.isLocked = true
  state.pendingAdvanceFromId = questionId
  state.validationError = null

  return {
    accepted: true,
    action: 'advance',
    fromQuestionId: questionId,
    toQuestionId: QUESTION_ORDER[idx + 1]!,
  }
}

/**
 * Complete the scheduled advance ONLY if the lock still belongs to expectedFromId.
 */
export function commitScheduledAdvance<T extends string>(
  state: QuestionnaireMachineState<T>,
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

export function stepPreviousQuestion<T extends string>(state: QuestionnaireMachineState<T>): boolean {
  if (state.submitted || state.isLocked) return false
  state.validationError = null

  const idx = getQuestionIndex(state.currentQuestionId)
  if (idx <= 0) return false
  state.currentQuestionId = QUESTION_ORDER[idx - 1]!
  return true
}

export function stepNextQuestion<T extends string>(state: QuestionnaireMachineState<T>): boolean {
  if (state.submitted || state.isLocked) return false
  const currentId = state.currentQuestionId
  if (!state.answersById[currentId]) return false

  const idx = getQuestionIndex(currentId)
  if (idx < 0 || idx >= QUESTION_ORDER.length - 1) return false
  state.confirmedIds[currentId] = true
  state.currentQuestionId = QUESTION_ORDER[idx + 1]!
  state.validationError = null
  return true
}

/**
 * Validate all 9 questions before final submission.
 * If any question is missing/invalid, automatically navigates to the first unanswered question
 * and returns a clear user-facing error message instead of silently locking.
 */
export function submitQuestionnaireState<T extends string>(
  state: QuestionnaireMachineState<T>,
): SubmitQuestionnaireOutcome<T> {
  if (state.submitted) {
    return { ok: false, errorMessage: '已提交，请勿重复操作。' }
  }
  if (state.isLocked) {
    return { ok: false, errorMessage: '正在切换题目，请稍候。' }
  }

  const missingId = state.rules.requireConfirmation
    ? QUESTION_ORDER.find((qid, index) => {
        const answer = state.answersById[qid]
        return !answer || !state.rules.isOption(qid, answer) ||
          (index < QUESTION_ORDER.length - 1 && !state.confirmedIds[qid])
      })
    : findFirstUnansweredQuestion(state.answersById, state.rules)
  if (missingId) {
    const index = getQuestionIndex(missingId) + 1
    const msg = `尚未完成第 ${String(index).padStart(2, '0')} 题「${state.rules.title(missingId)}」，已自动为你定位该题。`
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
  const finalAnswers = {} as Answers<T>
  for (const qid of QUESTION_ORDER) {
    finalAnswers[qid] = state.answersById[qid]!
    state.confirmedIds[qid] = true
  }
  return { ok: true, answers: finalAnswers }
}
