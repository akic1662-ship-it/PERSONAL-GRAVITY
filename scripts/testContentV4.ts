import assert from 'node:assert/strict'
import { QUESTION_ORDER } from '../src/data/questionBank'
import { QUESTION_BANK_V4 } from '../src/data/questionBankV4'
import { QUESTION_WEIGHTS, OPTION_SCORES_V4 } from '../src/data/gravityScoringV4'
import { COSMIC_SIGNATURE_COPY_V4 } from '../src/data/cosmicSignatureCopyV4'
import { personalTracks } from '../src/data/personalLyricLibrary'
import { RELATIONSHIP_LYRIC_LIBRARY, relationshipTrack } from '../src/data/relationshipLyricLibrary'
import { generatePortraitV4 } from '../src/engine/profile/innerPortraitMatcher'
import { displayTrackText, restorePersonalTrack } from '../src/engine/profile/lyricSelectionV4'
import { COSMIC_SIGNATURE_MAP } from '../src/data/cosmicSignatures'
import { bindPortraitV4ToUniverse } from '../src/engine/profile/universeBindingV4'
import { createV3Session, loadV3Session, saveV3Session, restoreV3Machine } from '../src/engine/profile/questionnaireSessionV3'
import { selectOptionInState } from '../src/engine/profile/questionnaireState'

const { questions } = QUESTION_BANK_V4
assert.deepEqual(questions.map(q => q.id), QUESTION_ORDER)
assert.deepEqual(questions.map(q => q.options.length), [5, 7, 5, 6, 5, 7, 7, 7, 7])
const options = questions.flatMap(q => q.options)
assert.equal(new Set(options.map(o => o.id)).size, 56)
assert.equal(Object.keys(OPTION_SCORES_V4).length, 56)
for (const q of questions) {
  assert(q.title.trim() && q.prompt.trim())
  for (const o of q.options) {
    assert(o.text.trim() && o.id.startsWith(q.id + '_'))
    const v = OPTION_SCORES_V4[o.id as keyof typeof OPTION_SCORES_V4]
    assert.equal(v?.length, 7)
    assert.equal(v?.reduce((sum, n) => sum + n, 0), 2)
  }
}
assert.equal(Object.values(QUESTION_WEIGHTS).reduce((sum, n) => sum + n, 0), 100)

const answers = Object.fromEntries(QUESTION_ORDER.map(q => [q, q + '_A']))
const first = generatePortraitV4(answers)
assert.deepEqual(first, generatePortraitV4({ ...answers }))
assert.equal(first.weightedRaw.AU, 45)
assert(Math.abs(Object.values(first.gravityProfile).reduce((sum, n) => sum + n, 0) - 100) < 1e-10)
assert.equal(first.cosmicSignature, 'DEEP_WELL')
assert(first.selectedLyricId?.startsWith('personal.well.'))
assert.equal(bindPortraitV4ToUniverse(first).simulationParams.bodyCount, 7)
const future = generatePortraitV4({ ...answers, Q07: 'Q07_E', Q09: 'Q09_E' })
assert.deepEqual(future.gravityProfile, first.gravityProfile)
assert.equal(future.protectionProfile.pull, 'EX')
assert.equal(future.idealProfile.pull, 'EX')
assert.equal(future.idealProfile.matrixDistribution.SE, 100)
const memory = generatePortraitV4({ ...answers, Q08: 'Q08_F' })
assert.equal(memory.memoryProfile.pull, 'RE')
assert.equal(memory.weightedRaw.SE - first.weightedRaw.SE, 15)
assert.throws(() => generatePortraitV4({ ...answers, Q09: 'Q09_H' }))
assert.throws(() => generatePortraitV4({ Q01: 'Q01_A' }))
assert.equal(Object.values(first.fivePortraitModules).length, 5)
assert(first.closerLook.length > 0)
assert(first.closerLook.every(finding => new Set(finding.evidenceQuestionIds).size >= 2))
assert.notEqual(first.fivePortraitModules.nextTrajectory.headline, future.fivePortraitModules.nextTrajectory.headline)

for (const song of Object.values(RELATIONSHIP_LYRIC_LIBRARY).flat()) {
  assert.equal(song.rightsStatus, 'licensed')
  assert(song.lyricExcerpt?.trim())
  assert.equal(displayTrackText(song), song.lyricExcerpt)
}

for (const id of Object.keys(COSMIC_SIGNATURE_COPY_V4) as (keyof typeof COSMIC_SIGNATURE_COPY_V4)[]) {
  const pool = personalTracks(id)
  assert.equal(pool.length, 2)
  for (const song of pool) {
    assert.equal(song.rightsStatus, 'licensed')
    assert(song.lyricExcerpt?.trim())
    assert.equal(displayTrackText(song), song.lyricExcerpt)
    assert.equal(displayTrackText({ ...song, rightsStatus: 'unlicensed' }), song.originalNote)
  }
  const firstTrack = restorePersonalTrack(id, 42)!
  assert.equal(restorePersonalTrack(id, 42)?.lyricId, firstTrack.lyricId)
  assert.equal(displayTrackText(firstTrack), firstTrack.lyricExcerpt)
  const swapped = restorePersonalTrack(id, 42, true)!
  assert.notEqual(swapped.lyricId, firstTrack.lyricId)
  assert.equal(displayTrackText(swapped), swapped.lyricExcerpt)
  assert.equal(restorePersonalTrack(id, 42)?.lyricId, swapped.lyricId)
}
assert(relationshipTrack('FRIENDSHIP', 'CROSSING_ORBITS').lyricId.startsWith('pair.friendship.'))
const examples = [
  ['OFF_AXIS', 'CFEAECDCA', ['OFF_AXIS', 'DOUBLE_GRAVITY']],
  ['CHAOTIC_ATTRACTOR', 'BBDFDBFCC', ['CHAOTIC_ATTRACTOR', 'SPIRAL_FIELD', 'DOUBLE_GRAVITY', 'MANY_BODY_THEORY']],
  ['SPIRAL_FIELD', 'AEDFEBDDA', ['SPIRAL_FIELD', 'DEEP_DRIFT']],
  ['DEEP_WELL', 'CCECACEBC', ['DEEP_WELL', 'ONE_TRUE_CENTER']],
  ['DOUBLE_GRAVITY', 'ADCCDBECA', ['DOUBLE_GRAVITY']],
  ['MANY_BODY_THEORY', 'CCCEAFAEE', ['MANY_BODY_THEORY']],
  ['ONE_TRUE_CENTER', 'BEBBDCAFC', ['ONE_TRUE_CENTER']],
  ['DEEP_DRIFT', 'EDABBAEGG', ['DEEP_DRIFT']],
] as const

const fromLetters = (letters: string) => Object.fromEntries(QUESTION_ORDER.map((q, i) => [q, q + '_' + letters[i]]))
for (const [expected, letters, matches] of examples) {
  const r = generatePortraitV4(fromLetters(letters))
  assert.equal(r.cosmicSignature, expected)
  assert.equal(r.classification.selectedSignature, expected)
  assert.deepEqual(r.classification.matchedSignatures, matches)
  assert(r.classification.selectedRuleId.endsWith('_rule_01'))
  assert.equal(r.classification.classificationVersion, '4.0')
  assert(personalTracks(expected).some(track => track.lyricId === r.selectedLyricId))
  const bound = bindPortraitV4ToUniverse(r)
  assert.equal(bound.signatureConfig, COSMIC_SIGNATURE_MAP[expected])
  assert.equal(bound.simulationParams.signature, expected)
}
const sameDirection = generatePortraitV4(fromLetters('CFEAECDCC'))
assert.equal(sameDirection.cosmicSignature, 'DOUBLE_GRAVITY')
const unsupportedTension = generatePortraitV4(fromLetters('BBDFDBACC'))
assert(!unsupportedTension.classification.matchedSignatures.includes('CHAOTIC_ATTRACTOR'))
const fallback = generatePortraitV4(fromLetters('CEEEBAADD'))
assert.deepEqual(fallback.classification.matchedSignatures, [])
assert.equal(fallback.classification.classificationFit, 'limited')
assert.equal(fallback.classification.selectedRuleId, 'one_true_center_fallback_01')

const store = new Map<string, string>()
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
} })
const archivedAnswers = fromLetters('ADCCDBECA')
const archived = generatePortraitV4(archivedAnswers)
const archiveKey = [...store.keys()].find(key => key.startsWith('pg_v4_classification_'))!
const historical = { ...archived.classification, classificationVersion: '3.9' }
store.set(archiveKey, JSON.stringify(historical))
const switchedTrack = restorePersonalTrack(archived.cosmicSignature, archived.universeSeed, true)
const restored = generatePortraitV4(archivedAnswers)
assert.deepEqual(restored.classification, historical)
assert.equal(restored.selectedLyricId, switchedTrack?.lyricId)
const legacy = createV3Session('normal')
const current = createV3Session('normal', '4.0')
current.questions.Q01.selectedOptionId = 'Q01_B'
current.questions.Q01.confirmedOptionId = 'Q01_B'
assert(saveV3Session(legacy))
assert(saveV3Session(current))
assert.equal(loadV3Session('normal')?.questions.Q01.selectedOptionId, null)
assert.equal(loadV3Session('normal', '4.0')?.questions.Q01.selectedOptionId, 'Q01_B')
const machine = restoreV3Machine(current)
assert.equal(machine.confirmedIds.Q01, true)
selectOptionInState(machine, 'Q01_H')
assert.equal(machine.answersById.Q01, 'Q01_B')
console.log('V4 content, scoring, evidence, soundtrack, visual binding and session isolation passed.')
