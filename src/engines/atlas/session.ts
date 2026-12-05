import { ATLAS_SCHEMA } from '../../data/psychology/model'
import {
  QUESTION_BANK_V4,
  type AtlasOptionId,
  type AtlasQuestionId,
} from '../../data/questionnaire/questionBankV4'
import type { Answers } from './gravityEngine'
const KEY = 'pg_atlas21_session'
export interface AtlasSession {
  schema: string
  version: '4.0'
  answers: Partial<Answers>
  current: number
  completed: boolean
  confirmedQuestionIds?: AtlasQuestionId[]
}
export function freshSession(): AtlasSession {
  return {
    schema: ATLAS_SCHEMA,
    version: '4.0',
    answers: {},
    current: 0,
    completed: false,
  }
}
export function loadSession(): AtlasSession {
  try {
    const saved = JSON.parse(
      localStorage.getItem(KEY) ?? 'null',
    ) as AtlasSession | null
    if (!saved || saved.schema !== ATLAS_SCHEMA || !saved.answers)
      return freshSession()
    const answers: Partial<Answers> = {}
    for (const q of QUESTION_BANK_V4.questions)
      if (q.options.some((o) => o.optionId === saved.answers[q.questionId]))
        answers[q.questionId] = saved.answers[q.questionId] as AtlasOptionId
    const first = QUESTION_BANK_V4.questions.findIndex(
      (q) => !answers[q.questionId],
    )
    return {
      schema: ATLAS_SCHEMA,
      version: '4.0',
      answers,
      current: Math.max(
        0,
        Math.min(
          first === -1 ? 20 : first,
          Number.isInteger(saved.current) ? saved.current : 0,
        ),
      ),
      completed: saved.completed === true && first === -1,
      confirmedQuestionIds: Array.isArray(saved.confirmedQuestionIds)
        ? saved.confirmedQuestionIds.filter((id) => Boolean(answers[id]))
        : undefined,
    }
  } catch {
    return freshSession()
  }
}
export function saveSession(session: AtlasSession) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}
export function choose(
  session: AtlasSession,
  id: AtlasQuestionId,
  optionId: AtlasOptionId,
) {
  if (
    !QUESTION_BANK_V4.questions
      .find((q) => q.questionId === id)
      ?.options.some((o) => o.optionId === optionId)
  )
    throw new Error('选项无效')
  session.answers[id] = optionId
  session.completed = false
  saveSession(session)
}
const obsolete =
  /^(pg_v[123]_(personal_archive|share_records)|pg_questionnaire_|pg_v4_(track|classification)_|pg_pairing_v1_)/
export async function cleanOldBrowserData() {
  const existing = localStorage.getItem('pg_atlas21_cleanup')
  const removed: string[] = []
  for (const storage of [localStorage, sessionStorage])
    for (const key of Object.keys(storage))
      if (obsolete.test(key)) {
        storage.removeItem(key)
        removed.push(key)
      }
  // No IndexedDB or CacheStorage business store exists in the audited old application.
  const log = {
    schema: ATLAS_SCHEMA,
    removed,
    checked: ['localStorage', 'sessionStorage'],
    indexedDB: '原系统未使用业务数据库',
    cacheStorage: '原系统未使用业务缓存',
  }
  if (removed.length || !existing)
    localStorage.setItem('pg_atlas21_cleanup', JSON.stringify(log))
  return log
}
