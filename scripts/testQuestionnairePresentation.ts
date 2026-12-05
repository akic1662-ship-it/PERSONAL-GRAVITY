import assert from 'node:assert/strict'
import { QUESTION_BANK_V4 } from '../src/data/questionnaire/questionBankV4'
import { freshSession } from '../src/engines/atlas/session'
import {
  createQuestionnaireState,
  selectOptionInState,
  confirmCurrentQuestion,
  commitScheduledAdvance,
  stepPreviousQuestion,
} from '../src/engines/atlas/questionnairePresentation'
const questions = QUESTION_BANK_V4.questions
const state = createQuestionnaireState(freshSession())
const first = questions[0]!
assert.equal(confirmCurrentQuestion(state, first.questionId).accepted, false)
selectOptionInState(state, first.questionId, first.options[0]!.optionId)
assert.equal(confirmCurrentQuestion(state, first.questionId).accepted, true)
assert.equal(confirmCurrentQuestion(state, first.questionId).accepted, false)
assert.equal(
  selectOptionInState(state, first.questionId, first.options[1]!.optionId)
    .accepted,
  false,
)
assert.equal(commitScheduledAdvance(state, first.questionId), true)
assert.equal(commitScheduledAdvance(state, first.questionId), false)
assert.equal(state.currentQuestionId, questions[1]!.questionId)
assert.equal(stepPreviousQuestion(state), true)
selectOptionInState(state, first.questionId, first.options[1]!.optionId)
assert.equal(state.confirmedIds[first.questionId], undefined)
assert.equal(Object.keys(state.answersById).length, 1)
for (const [index, q] of questions.entries()) {
  assert.equal(state.currentQuestionId, q.questionId)
  selectOptionInState(state, q.questionId, q.options[0]!.optionId)
  const result = confirmCurrentQuestion(state, q.questionId)
  assert.equal(result.accepted, true)
  if (index < questions.length - 1) commitScheduledAdvance(state, q.questionId)
  else assert.equal(result.action, 'synthesize')
}
assert.equal(state.submitted, true)
assert.equal(Object.keys(state.confirmedIds).length, 21)
assert.equal(
  confirmCurrentQuestion(state, questions[20]!.questionId).accepted,
  false,
)
const incomplete = createQuestionnaireState({ ...freshSession(), current: 20 })
selectOptionInState(
  incomplete,
  questions[20]!.questionId,
  questions[20]!.options[0]!.optionId,
)
assert.equal(
  confirmCurrentQuestion(incomplete, questions[20]!.questionId).reason,
  'missing_answers',
)
assert.equal(incomplete.currentQuestionId, first.questionId)
const restored = createQuestionnaireState({
  ...freshSession(),
  current: 1,
  answers: { [first.questionId]: first.options[0]!.optionId },
  confirmedQuestionIds: [first.questionId],
})
assert.equal(restored.currentQuestionId, questions[1]!.questionId)
assert.equal(restored.confirmedIds[first.questionId], true)
console.log(
  'PASS questionnaire: 21 confirmations, previous/edit, resume, duplicate click lock, missing answers, final single submission',
)
