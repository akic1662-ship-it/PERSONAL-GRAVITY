import { QUESTION_BANK_V4, V4_QUESTION_MAP } from '../../data/questionBankV4'
import { QUESTION_ORDER } from '../../data/questionBank'
import {
  isV3Option,
  questionBankVersion,
  V3_QUESTION_MAP,
  type QuestionnaireMode,
  type V3OptionId,
  type V3Answers,
} from '../../data/questionBankV3'
import type { QuestionId } from '../../types/profile'
import { createQuestionnaireState, type QuestionnaireMachineState } from './questionnaireState'

export interface CognitiveObservation {
  durationMs: number
  returnCount: number
  revisionCount: number
  difficultyUnderstanding: boolean
  multipleOptionsFit: boolean
}

export interface QuestionRecord {
  selectedOptionId: V3OptionId | null
  confirmedOptionId: V3OptionId | null
  observation?: CognitiveObservation
}

export type SessionBankVersion = typeof questionBankVersion | typeof QUESTION_BANK_V4.version
export const questionMapForSession = (version: SessionBankVersion) => version === QUESTION_BANK_V4.version ? V4_QUESTION_MAP : V3_QUESTION_MAP
const validOption = (version: SessionBankVersion, id: QuestionId, option: unknown): option is V3OptionId =>
  version === questionBankVersion ? isV3Option(id, option) : V4_QUESTION_MAP[id].options.some(item => item.id === option)

export interface QuestionnaireSessionV3 {
  version: SessionBankVersion
  mode: QuestionnaireMode
  status: 'in_progress' | 'exited' | 'completed'
  currentQuestionId: QuestionId
  explicitlyExited: boolean
  questions: Record<QuestionId, QuestionRecord>
}

const ACTIVE_MODE_KEY = 'pg_questionnaire_v3_active'
const storageKey = (mode: QuestionnaireMode, version: SessionBankVersion) => `pg_questionnaire_${version}_${mode}`

export function createV3Session(mode: QuestionnaireMode, version: SessionBankVersion = questionBankVersion): QuestionnaireSessionV3 {
  const questions = {} as QuestionnaireSessionV3['questions']
  for (const id of QUESTION_ORDER) {
    questions[id] = { selectedOptionId: null, confirmedOptionId: null }
    if (mode === 'cognitive_test') {
      questions[id].observation = {
        durationMs: 0, returnCount: 0, revisionCount: 0, difficultyUnderstanding: false, multipleOptionsFit: false,
      }
    }
  }
  return { version, mode, status: 'in_progress', currentQuestionId: 'Q01', explicitlyExited: false, questions }
}

export function restoreV3Machine(session: QuestionnaireSessionV3): QuestionnaireMachineState<V3OptionId> {
  const state = createQuestionnaireState<V3OptionId>({
    isOption: (id, option) => validOption(session.version, id, option),
    title: (id) => questionMapForSession(session.version)[id].title,
    requireConfirmation: true,
  })
  state.currentQuestionId = session.currentQuestionId
  for (const id of QUESTION_ORDER) {
    const question = session.questions[id]
    if (question.selectedOptionId) state.answersById[id] = question.selectedOptionId
    if (question.confirmedOptionId && question.confirmedOptionId === question.selectedOptionId) {
      state.confirmedIds[id] = true
    }
  }
  state.submitted = session.status === 'completed'
  return state
}

export function recordV3Confirmation(session: QuestionnaireSessionV3, id: QuestionId, optionId: V3OptionId): void {
  const question = session.questions[id]
  if (question.confirmedOptionId && question.confirmedOptionId !== optionId && question.observation) {
    question.observation.revisionCount += 1
  }
  question.selectedOptionId = optionId
  question.confirmedOptionId = optionId
}

export function loadV3Session(mode: QuestionnaireMode, version: SessionBankVersion = questionBankVersion): QuestionnaireSessionV3 | null {
  try {
    const raw = localStorage.getItem(storageKey(mode, version))
    if (!raw) return null
    const data = JSON.parse(raw) as QuestionnaireSessionV3
    if (data.version !== version || data.mode !== mode ||
      !QUESTION_ORDER.includes(data.currentQuestionId) ||
      !['in_progress', 'exited', 'completed'].includes(data.status)) return null

    const session = createV3Session(mode, version)
    session.status = data.status
    session.currentQuestionId = data.currentQuestionId
    session.explicitlyExited = data.explicitlyExited === true
    for (const id of QUESTION_ORDER) {
      const source = data.questions[id]
      const target = session.questions[id]
      if (validOption(version, id, source.selectedOptionId)) target.selectedOptionId = source.selectedOptionId
      if (validOption(version, id, source.confirmedOptionId)) target.confirmedOptionId = source.confirmedOptionId
      if (target.observation && source.observation) {
        const { durationMs, returnCount, revisionCount, difficultyUnderstanding, multipleOptionsFit } = source.observation
        target.observation.durationMs = Number.isSafeInteger(durationMs) && durationMs >= 0 ? durationMs : 0
        target.observation.returnCount = Number.isSafeInteger(returnCount) && returnCount >= 0 ? returnCount : 0
        target.observation.revisionCount = Number.isSafeInteger(revisionCount) && revisionCount >= 0 ? revisionCount : 0
        target.observation.difficultyUnderstanding = difficultyUnderstanding === true
        target.observation.multipleOptionsFit = multipleOptionsFit === true
      }
    }
    const firstIncomplete = QUESTION_ORDER.find((id) => {
      const { selectedOptionId, confirmedOptionId } = session.questions[id]
      return !confirmedOptionId || selectedOptionId !== confirmedOptionId
    })
    if (firstIncomplete) {
      if (session.status === 'completed') session.status = 'in_progress'
      if (QUESTION_ORDER.indexOf(session.currentQuestionId) > QUESTION_ORDER.indexOf(firstIncomplete)) {
        session.currentQuestionId = firstIncomplete
      }
    }
    return session
  } catch {
    return null
  }
}

export function saveV3Session(session: QuestionnaireSessionV3): boolean {
  try {
    localStorage.setItem(storageKey(session.mode, session.version), JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function setActiveV3Mode(mode: QuestionnaireMode | null): void {
  try {
    if (mode) sessionStorage.setItem(ACTIVE_MODE_KEY, mode)
    else sessionStorage.removeItem(ACTIVE_MODE_KEY)
  } catch {
    // The local draft remains available from the home screen.
  }
}

export function getActiveV3Mode(): QuestionnaireMode | null {
  try {
    const mode = sessionStorage.getItem(ACTIVE_MODE_KEY)
    return mode === 'normal' || mode === 'cognitive_test' ? mode : null
  } catch {
    return null
  }
}

export function completedV3Answers(session: QuestionnaireSessionV3 | null): V3Answers | null {
  if (session?.status !== 'completed') return null
  const answers = {} as V3Answers
  for (const id of QUESTION_ORDER) {
    const { selectedOptionId, confirmedOptionId } = session.questions[id]
    if (!validOption(session.version, id, confirmedOptionId) || selectedOptionId !== confirmedOptionId) return null
    answers[id] = confirmedOptionId
  }
  return answers
}

export function exportV3Session(session: QuestionnaireSessionV3) {
  return {
    version: session.version,
    questionnaireMode: session.mode,
    status: session.status,
    explicitlyExited: session.explicitlyExited,
    currentQuestionId: session.currentQuestionId,
    firstUnfinishedQuestionId: QUESTION_ORDER.find((id) => {
      const { confirmedOptionId, selectedOptionId } = session.questions[id]
      return !confirmedOptionId || selectedOptionId !== confirmedOptionId
    }) ?? null,
    questions: QUESTION_ORDER.map((questionId) => {
      const { selectedOptionId, confirmedOptionId, observation } = session.questions[questionId]
      const option = questionMapForSession(session.version)[questionId].options.find(({ id }) => id === selectedOptionId)
      return {
        questionId,
        selectedOptionId,
        confirmedOptionId,
        completed: confirmedOptionId !== null && selectedOptionId === confirmedOptionId,
        ...(option?.specialType ? { specialType: option.specialType } : {}),
        ...(observation ? { ...observation } : {}),
      }
    }),
  }
}
