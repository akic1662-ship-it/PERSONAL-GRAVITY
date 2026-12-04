import assert from 'node:assert/strict'
import { CELESTIAL_BODY_CONFIGS, PHYSICS_LIMITS } from '../src/data/celestialBodies'
import {
  CLOSING_QUOTES,
  GRAVITY_LABEL_COPY,
  PAIRWISE_RELATIONSHIP_COPY,
  SIGNATURE_COPY_LIBRARY,
  SPECIAL_INSIGHT_RULES,
  getPairwiseRelationship,
  selectClosingQuote,
} from '../src/data/profileCopyLibrary'
import {
  BEHAVIOR_SIGNAL_MAP,
  DIMENSION_ID_TO_KEY,
  DIMENSION_ORDER,
  IDEAL_QUESTION_IDS,
  OBSERVED_QUESTION_IDS,
  QUESTION_BANK,
  QUESTION_MAP,
} from '../src/data/questionBank'
import { computeAccelerations } from '../src/engine/physics/gravity'
import { stepVelocityVerlet } from '../src/engine/physics/integrator'
import {
  decodeAnswersFromToken,
  encodeAnswersToToken,
  generatePersonalGravityResult,
  validatePersonalGravityResult,
} from '../src/engine/profile/profileGenerator'
import { computeScoring, rankDimensionsStable } from '../src/engine/profile/scoringEngine'
import {
  ACTIVE_CLASSIFIER_THRESHOLDS,
  SIGNATURE_PRIORITY_ORDER,
  V1_INITIAL_THRESHOLDS,
} from '../src/engine/profile/signatureClassifier'
import {
  bindResultToUniverseConfig,
  generateUniverseFromResult,
} from '../src/engine/profile/universeBinding'
import type { AnswerMap, SignatureSlug } from '../src/types/profile'
import { runExhaustiveSimulation } from './simulateDistribution'

let passed = 0
let failed = 0

function test(name: string, fn: () => void): void {
  try {
    fn()
    passed++
    console.log(`  [PASS] ${name}`)
  } catch (err) {
    failed++
    console.error(`  [FAIL] ${name}`)
    console.error('        ', err instanceof Error ? err.message : err)
  }
}

console.log('\n=== PART 9.1 · QUESTION BANK TESTS ===')

test('9.1.1 Exactly 9 formal questions exist in order Q01..Q09', () => {
  assert.equal(QUESTION_BANK.length, 9)
  assert.deepEqual(
    QUESTION_BANK.map((q) => q.id),
    ['Q01', 'Q02', 'Q03', 'Q04', 'Q05', 'Q06', 'Q07', 'Q08', 'Q09'],
  )
})

test('9.1.2 Total 44 unique option IDs; Q07 & Q08 have exactly 7 options; Q01 & Q09 have 5; Q02..Q06 have 4', () => {
  const seen = new Set<string>()
  let total = 0
  for (const q of QUESTION_BANK) {
    for (const opt of q.options) {
      assert.equal(seen.has(opt.id), false, `Duplicate option ID: ${opt.id}`)
      seen.add(opt.id)
      total++
    }
  }
  assert.equal(total, 44)
  assert.equal(QUESTION_MAP.Q01.options.length, 5)
  assert.equal(QUESTION_MAP.Q07.options.length, 7)
  assert.equal(QUESTION_MAP.Q08.options.length, 7)
  assert.equal(QUESTION_MAP.Q09.options.length, 5)
  for (const qid of ['Q02', 'Q03', 'Q04', 'Q05', 'Q06'] as const) {
    assert.equal(QUESTION_MAP[qid].options.length, 4)
  }
})

test('9.1.3 Every observed option vector has length 7 and sums strictly to 2', () => {
  for (const qid of OBSERVED_QUESTION_IDS) {
    const q = QUESTION_MAP[qid]
    assert.equal(q.category, 'observed')
    for (const opt of q.options) {
      assert.equal(opt.vector.length, 7)
      const sum = opt.vector.reduce((a, b) => a + b, 0)
      assert.equal(sum, 2, `${opt.id} vector sum was ${sum}, expected 2`)
      for (const v of opt.vector) {
        assert.equal(v >= 0 && Number.isInteger(v), true)
      }
    }
  }
})

test('9.1.4 Every ideal option (Q07 & Q08) contributes +2 to exactly one unique dimension covering all 7 dimensions', () => {
  for (const qid of IDEAL_QUESTION_IDS) {
    const q = QUESTION_MAP[qid]
    assert.equal(q.category, 'ideal')
    const covered = new Set<string>()
    for (const opt of q.options) {
      assert.equal(opt.vector.length, 7)
      const nonZero = opt.vector.filter((v) => v > 0)
      assert.equal(nonZero.length, 1, `${opt.id} must have exactly one non-zero entry`)
      assert.equal(nonZero[0], 2, `${opt.id} ideal weight must be 2`)
      assert.ok(opt.idealDimension)
      const idx = DIMENSION_ORDER.indexOf(opt.idealDimension)
      assert.equal(opt.vector[idx], 2)
      covered.add(opt.idealDimension)
    }
    assert.equal(covered.size, 7, `${qid} must cover all 7 dimensions`)
  }
})

test('9.1.5 All 25 auxiliary behavior signals are mapped across Q02..Q06 and Q09', () => {
  const keys = Object.keys(BEHAVIOR_SIGNAL_MAP)
  assert.equal(keys.length, 25)
  const uniqueSignals = new Set(Object.values(BEHAVIOR_SIGNAL_MAP))
  assert.equal(uniqueSignals.size, 25)
})

console.log('\n=== PART 9.2 · SCORING ENGINE TESTS ===')

const SAMPLE_ANSWERS_A: AnswerMap = {
  Q01: 'Q01_A',
  Q02: 'Q02_D',
  Q03: 'Q03_A',
  Q04: 'Q04_C',
  Q05: 'Q05_A',
  Q06: 'Q06_B',
  Q07: 'Q07_A',
  Q08: 'Q08_B',
  Q09: 'Q09_A',
}

test('9.2.1 Observed gravity profile sums to 100 and ideal profile sums to 100 with zero NaN/negative values', () => {
  const s = computeScoring(SAMPLE_ANSWERS_A)
  const gSum = Object.values(s.gravityProfile).reduce((a, b) => a + b, 0)
  const iSum = Object.values(s.idealProfile).reduce((a, b) => a + b, 0)
  assert.ok(Math.abs(gSum - 100) < 0.1, `gravity sum ${gSum}`)
  assert.ok(Math.abs(iSum - 100) < 0.01, `ideal sum ${iSum}`)
  for (const v of [...Object.values(s.gravityProfile), ...Object.values(s.idealProfile)]) {
    assert.equal(Number.isFinite(v) && v >= 0, true)
  }
  assert.equal(s.idealProfile.autonomy, 50)
  assert.equal(s.idealProfile.connection, 50)
})

test('9.2.2 Identical answers always yield identical scoring and result objects', () => {
  const r1 = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
  const r2 = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
  assert.deepEqual(r1, r2)
})

test('9.2.3 Tie-breaking strictly follows fixed DIMENSION_ORDER [AU, CO, CR, AC, SE, EX, ME]', () => {
  const tied = rankDimensionsStable({
    AU: 14.29,
    CO: 14.29,
    CR: 28.57,
    AC: 14.29,
    SE: 0,
    EX: 28.57,
    ME: 0,
  })
  assert.deepEqual(tied, ['CR', 'EX', 'AU', 'CO', 'AC', 'SE', 'ME'])
})

test('9.2.4 URL token encode/decode is 100% lossless and rejects malformed tokens', () => {
  const token = encodeAnswersToToken(SAMPLE_ANSWERS_A)
  assert.equal(token.length, 9)
  const decoded = decodeAnswersFromToken(token, '2.0')
  assert.deepEqual(decoded, SAMPLE_ANSWERS_A)
  assert.equal(decodeAnswersFromToken('INVALID', '2.0'), null)
  assert.equal(decodeAnswersFromToken('ZZZZZZZZZ', '2.0'), null)
})

console.log('\n=== PART 9.3 · CLASSIFIER & EXHAUSTIVE 1,254,400 TESTS ===')

const auditInitial = runExhaustiveSimulation(V1_INITIAL_THRESHOLDS)
const auditActive = runExhaustiveSimulation(ACTIVE_CLASSIFIER_THRESHOLDS)

test('9.3.1 Exhaustive simulation covers all 1,254,400 combinations with 0 unclassified', () => {
  assert.equal(auditInitial.totalCombinations, 1_254_400)
  assert.equal(auditInitial.unclassifiedCount, 0)
  assert.equal(auditActive.totalCombinations, 1_254_400)
  assert.equal(auditActive.unclassifiedCount, 0)
})

test('9.3.2 All 8 Cosmic Signatures are reachable as winning signatures and verified via independent fixtures', () => {
  assert.equal(auditActive.neverTriggered.length, 0)
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const fixture = auditActive.sampleFixtures[slug]
    assert.ok(fixture, `Missing independent fixture for ${slug}`)
    const res = generatePersonalGravityResult(fixture.answers)
    validatePersonalGravityResult(res)
    assert.equal(res.signature.id, slug)
  }
})

const auditLegacy = runExhaustiveSimulation(ACTIVE_CLASSIFIER_THRESHOLDS, '1.0')

test('9.3.3 Legacy question bank and calibrated V1 thresholds keep all 8 signatures in balanced 4%–20% range (no single dominant type)', () => {
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const rate = auditLegacy.winningRates[slug]
    assert.ok(rate >= 4.0 && rate <= 20.0, `${slug} rate ${rate}% out of healthy 4%–20% range`)
  }
})

console.log('\n=== PART 9.4 · COPY ENGINE TESTS ===')

test('9.4.1 All 8 Cosmic Signatures have non-empty English declarations & Chinese portrait intros', () => {
  assert.equal(Object.keys(SIGNATURE_COPY_LIBRARY).length, 8)
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const c = SIGNATURE_COPY_LIBRARY[slug]
    assert.ok(c.name.length > 0 && c.subtitle.length > 0)
    assert.ok(c.declaration.length > 10 && c.portraitIntro.length > 20)
  }
})

test('9.4.2 All 7 Gravity Pull labels exist with non-empty unique share tags and descriptions', () => {
  const tags = new Set<string>()
  for (const id of DIMENSION_ORDER) {
    const label = GRAVITY_LABEL_COPY[id]
    assert.ok(label.shareTag.length > 0 && label.description.length > 10)
    assert.equal(tags.has(label.shareTag), false)
    tags.add(label.shareTag)
  }
})

test('9.4.3 All 21 pairwise dual-gravity relationships exist and are order-independent', () => {
  assert.equal(Object.keys(PAIRWISE_RELATIONSHIP_COPY).length, 21)
  const seenKeys = new Set<string>()
  for (let i = 0; i < DIMENSION_ORDER.length; i++) {
    for (let j = i + 1; j < DIMENSION_ORDER.length; j++) {
      const a = DIMENSION_ORDER[i]!
      const b = DIMENSION_ORDER[j]!
      const forward = getPairwiseRelationship(a, b)
      const reverse = getPairwiseRelationship(b, a)
      assert.deepEqual(forward, reverse)
      assert.ok(forward.title.length > 0 && forward.copy.length > 5)
      seenKeys.add(forward.key)
    }
  }
  assert.equal(seenKeys.size, 21)
})

test('9.4.4 Closing quote selector never repeats the previous quote and covers curated list', () => {
  assert.equal(CLOSING_QUOTES.length, 6)
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const first = selectClosingQuote(slug, 'AU', 'CO')
    const second = selectClosingQuote(slug, 'AU', 'CO', first)
    assert.notEqual(first, second)
  }
})

test('9.4.5 Special insight rules produce zero contradictions with active signature across all 8 fixtures', () => {
  assert.equal(SPECIAL_INSIGHT_RULES.length, 7)
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const fixture = auditActive.sampleFixtures[slug]!
    const res = generatePersonalGravityResult(fixture.answers)
    if (res.insights.special) {
      assert.ok(res.insights.special.title.length > 0 && res.insights.special.copy.length > 8)
      if (res.signature.id === 'off_axis') {
        assert.notEqual(res.insights.special.id, 'in_alignment')
      }
      if (res.signature.id === 'one_true_center') {
        assert.notEqual(res.insights.special.id, 'no_fixed_center')
      }
    }
  }
})

console.log('\n=== PART 9.5 · UNIVERSE GENERATOR BINDING TESTS ===')

test('9.5.1 All 8 signature fixtures bind cleanly to UniverseGenerator, produce all 7 celestial bodies, and stay stable for 2000 Verlet steps', () => {
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const fixture = auditActive.sampleFixtures[slug]!
    const result = generatePersonalGravityResult(fixture.answers)
    const bound = bindResultToUniverseConfig(result)
    const u1 = generateUniverseFromResult(result)
    const u2 = generateUniverseFromResult(result)

    // Same seed + profile reproduces byte-identical initial universe
    assert.deepEqual(u1.initialSnapshots, u2.initialSnapshots)

    // All 7 celestial bodies exist
    assert.equal(u1.bodies.length, 7, `${slug} expected 7 bodies, got ${u1.bodies.length}`)
    const ids = new Set(u1.bodies.map((b) => b.id))
    for (const cfg of CELESTIAL_BODY_CONFIGS) {
      assert.ok(ids.has(cfg.id), `${slug} missing body ${cfg.id}`)
    }

    // 2000-step physics stability check
    const gOpts = {
      gravity: bound.signatureConfig.motionProfile.gravity,
      softening: bound.signatureConfig.motionProfile.softening,
    }
    computeAccelerations(u1.bodies, gOpts, null)
    for (let step = 0; step < 2000; step++) {
      stepVelocityVerlet(u1.bodies, PHYSICS_LIMITS.FIXED_DT, gOpts, bound.signatureConfig.motionProfile.trailLength, null)
    }
    for (const b of u1.bodies) {
      assert.equal(Number.isFinite(b.position.x) && Number.isFinite(b.position.y), true)
      assert.equal(Number.isFinite(b.velocity.x) && Number.isFinite(b.velocity.y), true)
      assert.ok(Math.hypot(b.velocity.x, b.velocity.y) <= PHYSICS_LIMITS.MAX_SPEED + 1)
    }
  }
})

test('9.5.2 Different 7D profile scores measurably change generated body hierarchy and mass distribution', () => {
  const ansA = auditActive.sampleFixtures.one_true_center!.answers
  const ansB: AnswerMap = {
    Q01: 'Q01_B',
    Q02: 'Q02_B',
    Q03: 'Q03_A',
    Q04: 'Q04_B',
    Q05: 'Q05_B',
    Q06: 'Q06_B',
    Q07: 'Q07_B',
    Q08: 'Q08_B',
    Q09: 'Q09_B',
  }
  const rA = generatePersonalGravityResult(ansA)
  const rB = generatePersonalGravityResult(ansB)
  const uA = generateUniverseFromResult(rA)
  const uB = generateUniverseFromResult(rB)
  const primaryA = uA.bodies.find((b) => b.hierarchyRank === 0)!
  const primaryB = uB.bodies.find((b) => b.hierarchyRank === 0)!
  assert.equal(primaryB.id, 'CO')
  assert.notEqual(
    JSON.stringify(uA.initialSnapshots),
    JSON.stringify(uB.initialSnapshots),
  )
  assert.ok(primaryA.mass > 0 && primaryB.mass > 0)
})

console.log('\n=== PART M6 · SECURITY, QUESTIONNAIRE LOCK, KINSOKU & COPY TESTS ===')

import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { rmSync } from 'node:fs'
import { FileShareStore } from '../server/shareStore'
import {
  buildPublicShareSnapshot,
  sanitizeAndValidatePublicShareSnapshot,
} from '../src/engine/profile/shareSnapshot'
import {
  commitScheduledAdvance,
  confirmCurrentQuestion,
  createQuestionnaireState,
  selectOptionInState,
  stepPreviousQuestion,
  submitQuestionnaireState,
} from '../src/engine/profile/questionnaireState'
import { wrapTextLinesWithKinsoku } from '../src/engine/rendering/shareCardRenderer'

test('M6-01.1 PublicShareSnapshot sanitizer strips & rejects all private fields (answers, signals, idealProfile, tensionIndex)', () => {
  const res = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
  const pub = buildPublicShareSnapshot(res, { includeGravityProfile: true })
  const json = JSON.stringify(pub)
  assert.equal(json.includes('"answers"'), false)
  assert.equal(json.includes('"signals"'), false)
  assert.equal(json.includes('"idealProfile"'), false)
  assert.equal(json.includes('"tensionIndex"'), false)
  assert.equal(json.includes('Q01_A'), false)

  // Attempting to inject forbidden private keys must throw
  assert.throws(() => sanitizeAndValidatePublicShareSnapshot({ ...pub, answers: SAMPLE_ANSWERS_A }))
  assert.throws(() => sanitizeAndValidatePublicShareSnapshot({ ...pub, signals: [] }))
})

test('M6-01.2 FileShareStore creates opaque high-entropy shareId, rejects unauthorized revocation, and enforces real server revocation', () => {
  const tmpFile = join(tmpdir(), `pg-share-test-${Date.now()}.json`)
  try {
    const store = new FileShareStore(tmpFile)
    const res = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
    const snapshot = buildPublicShareSnapshot(res, { includeGravityProfile: false })

    const created = store.createShare(snapshot)
    assert.ok(created.shareId.length >= 20, 'shareId must be high-entropy opaque token')
    assert.ok(created.manageToken.length >= 32, 'manageToken must be high-entropy secret')
    assert.notEqual(created.shareId, created.manageToken)
    assert.equal(created.shareId.includes(encodeAnswersToToken(SAMPLE_ANSWERS_A)), false)

    // Public fetch returns active sanitized snapshot (gravityProfile=null as user opted out)
    const fetched = store.getPublicShare(created.shareId)
    assert.equal(fetched.kind, 'active')
    if (fetched.kind === 'active') {
      assert.equal(fetched.record.snapshot.cosmicId, res.share.cosmicId)
      assert.equal(fetched.record.snapshot.gravityProfile, null)
    }

    // Unauthorized revocation attempts fail cleanly without affecting active share
    assert.equal(store.revokeShare(created.shareId, '').kind, 'unauthorized')
    assert.equal(store.revokeShare(created.shareId, 'wrong-token-12345').kind, 'unauthorized')
    assert.equal(store.getPublicShare(created.shareId).kind, 'active')

    // Authorized revocation permanently revokes & purges snapshot (410 state)
    const rev = store.revokeShare(created.shareId, created.manageToken)
    assert.equal(rev.kind, 'revoked')
    const afterRevoke = store.getPublicShare(created.shareId)
    assert.equal(afterRevoke.kind, 'revoked')

    // Reloading store from disk preserves revoked state
    const reloadedStore = new FileShareStore(tmpFile)
    assert.equal(reloadedStore.getPublicShare(created.shareId).kind, 'revoked')
  } finally {
    rmSync(tmpFile, { force: true })
  }
})

test('M6-02.1 Explicit CONFIRM SELECTION disables auto-advance and locks against 30ms rapid consecutive clicks', () => {
  const st = createQuestionnaireState()

  // Selecting an option must NEVER auto-advance
  const s1 = selectOptionInState(st, 'Q01', 'Q01_A')
  assert.equal(s1.accepted, true)
  assert.equal(s1.shouldScheduleAdvance, false)
  assert.equal(st.currentQuestionId, 'Q01')
  assert.equal(st.isLocked, false)

  // Explicit confirm engages synchronous state lock immediately
  const c1 = confirmCurrentQuestion(st, 'Q01')
  assert.equal(c1.accepted, true)
  assert.equal(c1.action, 'advance')
  assert.equal(st.isLocked, true)

  // Rapid 30ms duplicate confirm click before transition completes is strictly rejected
  const c2 = confirmCurrentQuestion(st, 'Q01')
  assert.equal(c2.accepted, false)
  assert.equal(c2.reason, 'locked')

  // Commit scheduled advance once -> strictly lands on Q02, never Q03
  assert.equal(commitScheduledAdvance(st, 'Q01'), true)
  assert.equal(st.currentQuestionId, 'Q02')
  assert.equal(st.isLocked, false)
  // Stale timer commit is ignored
  assert.equal(commitScheduledAdvance(st, 'Q01'), false)
  assert.equal(st.currentQuestionId, 'Q02')
})

test('M6-02.2 Rapid clicks during confirm lock cannot overwrite locked selection; user may revise before confirm or via PREVIOUS', () => {
  const st = createQuestionnaireState()
  assert.equal(selectOptionInState(st, 'Q01', 'Q01_B').accepted, true)
  // Changing selection BEFORE clicking CONFIRM is allowed
  assert.equal(selectOptionInState(st, 'Q01', 'Q01_A').accepted, true)
  assert.equal(st.answersById.Q01, 'Q01_A')

  // Confirm locks immediately -> overwrite attempt during transition is rejected
  assert.equal(confirmCurrentQuestion(st, 'Q01').accepted, true)
  const overwriteAttempt = selectOptionInState(st, 'Q01', 'Q01_D')
  assert.equal(overwriteAttempt.accepted, false)
  assert.equal(overwriteAttempt.reason, 'locked')
  assert.equal(st.answersById.Q01, 'Q01_A')

  // Advance to Q02, then step back to Q01 and revise answer -> recalculation changes result
  assert.equal(commitScheduledAdvance(st, 'Q01'), true)
  assert.equal(stepPreviousQuestion(st), true)
  assert.equal(st.currentQuestionId, 'Q01')
  assert.equal(selectOptionInState(st, 'Q01', 'Q01_C').accepted, true)
  assert.equal(st.answersById.Q01, 'Q01_C')
  const origRes = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
  const editedRes = generatePersonalGravityResult({ ...SAMPLE_ANSWERS_A, Q01: 'Q01_C' })
  assert.notDeepEqual(origRes.gravityProfile, editedRes.gravityProfile)
})

test('M6-02.3 Complete 9-question explicit confirm flow records all answers by QuestionId with zero skips', () => {
  const st = createQuestionnaireState()
  const seq: [keyof AnswerMap, AnswerMap[keyof AnswerMap]][] = [
    ['Q01', 'Q01_A'],
    ['Q02', 'Q02_D'],
    ['Q03', 'Q03_A'],
    ['Q04', 'Q04_C'],
    ['Q05', 'Q05_A'],
    ['Q06', 'Q06_B'],
    ['Q07', 'Q07_A'],
    ['Q08', 'Q08_B'],
    ['Q09', 'Q09_A'],
  ]
  for (const [qid, opt] of seq) {
    assert.equal(st.currentQuestionId, qid)
    // Cannot confirm before selecting an option
    assert.equal(confirmCurrentQuestion(st, qid).reason, 'unselected')
    const r = selectOptionInState(st, qid, opt)
    assert.equal(r.accepted, true)
    const conf = confirmCurrentQuestion(st, qid)
    assert.equal(conf.accepted, true)
    // Duplicate immediate confirm blocked
    assert.equal(confirmCurrentQuestion(st, qid).accepted, false)
    if (conf.action === 'advance') {
      assert.equal(commitScheduledAdvance(st, qid), true)
    } else {
      assert.equal(conf.action, 'synthesize')
      assert.deepEqual(conf.answers, SAMPLE_ANSWERS_A)
    }
  }
  // Duplicate submit blocked
  assert.equal(submitQuestionnaireState(st).ok, false)
})

test('M6-02.4 Q09 submit with missing answer shows explicit message and auto-locates first unanswered question', () => {
  const st = createQuestionnaireState()
  st.answersById.Q01 = 'Q01_A'
  // Intentionally omit Q02 and Q05
  st.answersById.Q03 = 'Q03_A'
  st.answersById.Q04 = 'Q04_A'
  st.answersById.Q06 = 'Q06_A'
  st.answersById.Q07 = 'Q07_A'
  st.answersById.Q08 = 'Q08_A'
  st.answersById.Q09 = 'Q09_A'
  st.currentQuestionId = 'Q09'

  const sub = confirmCurrentQuestion(st, 'Q09')
  assert.equal(sub.accepted, false)
  assert.equal(sub.reason, 'missing_answers')
  assert.equal(sub.firstMissingQuestionId, 'Q02')
  assert.equal(st.currentQuestionId, 'Q02')
  assert.ok(sub.errorMessage && sub.errorMessage.includes('02'))

  // Previous button safely steps back when unlocked
  assert.equal(stepPreviousQuestion(st), true)
  assert.equal(st.currentQuestionId, 'Q01')
})

test('M6-04 & M6-05 Kinsoku wrapper forbids line-start punctuation and all 8 fixtures have 50-90 char poster descriptions', () => {
  const sample = '你的宇宙由多种力量共同构成。不同的追求、关系与可能性都拥有自己的位置，没有一种力量能够完整定义你。'
  const lines = wrapTextLinesWithKinsoku((s) => s.length * 26, sample, 888)
  for (const line of lines) {
    assert.equal(/^[，。、；：！？》」”）】]/.test(line), false, `Orphan leading punctuation in: "${line}"`)
  }

  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const f = auditActive.sampleFixtures[slug as SignatureSlug]!
    const res = generatePersonalGravityResult(f.answers)
    assert.ok(
      res.share.description.length >= 50 && res.share.description.length <= 90,
      `${slug} share.description length ${res.share.description.length} outside [50, 90]`,
    )
  }
})

console.log('\n=== PART M6.5 · MOTION ART DIRECTION, REVEAL & ZERO-JITTER LABEL TESTS ===')

import {
  DEFAULT_MOTION_CONFIG,
  createCompleteRevealEnvelope,
  evaluateRevealEnvelope,
} from '../src/engine/motion/motionConfig'
import { CameraController } from '../src/engine/interaction/cameraController'
import {
  createLabelLayoutCache,
  renderBodyLabels,
} from '../src/engine/rendering/bodyRenderer'

test('M6.5.1 DEFAULT_MOTION_CONFIG slows physics to 20% and defines decoupled independent layer clocks', () => {
  assert.equal(DEFAULT_MOTION_CONFIG.simulationTimeScale, 0.2)
  assert.ok(
    DEFAULT_MOTION_CONFIG.simulationTimeScale >= 0.15 &&
      DEFAULT_MOTION_CONFIG.simulationTimeScale <= 0.25,
    'simulationTimeScale must sit in majestic 15%-25% range',
  )
  assert.ok(DEFAULT_MOTION_CONFIG.backgroundTimeScale > 0 && DEFAULT_MOTION_CONFIG.backgroundTimeScale <= 0.4)
  assert.ok(DEFAULT_MOTION_CONFIG.dustTimeScale > 0 && DEFAULT_MOTION_CONFIG.dustTimeScale <= 0.5)
  assert.ok(DEFAULT_MOTION_CONFIG.orbitalParticleTimeScale > DEFAULT_MOTION_CONFIG.simulationTimeScale)
  assert.ok(DEFAULT_MOTION_CONFIG.stellarPulseTimeScale > 0 && DEFAULT_MOTION_CONFIG.stellarPulseTimeScale <= 0.5)
  assert.ok(DEFAULT_MOTION_CONFIG.lensingTimeScale > 0 && DEFAULT_MOTION_CONFIG.lensingTimeScale <= 0.5)
  assert.ok(DEFAULT_MOTION_CONFIG.atmosphereTimeScale > 0 && DEFAULT_MOTION_CONFIG.atmosphereTimeScale <= 0.4)
  assert.ok(DEFAULT_MOTION_CONFIG.revealDuration >= 5.0 && DEFAULT_MOTION_CONFIG.revealDuration <= 7.0)
  assert.ok(DEFAULT_MOTION_CONFIG.quickRevealDuration > 0 && DEFAULT_MOTION_CONFIG.quickRevealDuration <= 1.5)
})

test('M6.5.2 5-stage Cosmic Reveal envelope progresses monotonically, supports quick reveal and reduced-motion skip', () => {
  const env = createCompleteRevealEnvelope()
  // Stage windows over 6.0s: THE_VOID (0-1.08), FIRST_LIGHT (1.08-2.40), GRAVITY (2.40-3.84), ORBIT (3.84-5.04), REVELATION (5.04-6.0)
  const samples = [0.4, 1.8, 3.0, 4.4, 5.5, 6.2]
  const expectedStages = [
    'THE_VOID',
    'FIRST_LIGHT',
    'GRAVITY',
    'ORBIT',
    'REVELATION',
    'COMPLETE',
  ]
  for (let i = 0; i < samples.length; i++) {
    evaluateRevealEnvelope(samples[i]!, 'full', DEFAULT_MOTION_CONFIG, false, env)
    assert.equal(env.stage, expectedStages[i], `t=${samples[i]}s expected ${expectedStages[i]}, got ${env.stage}`)
  }

  // At t=0.4s (THE_VOID), deep space awakens while primary body & UI remain hidden
  evaluateRevealEnvelope(0.4, 'full', DEFAULT_MOTION_CONFIG, false, env)
  assert.ok(env.deepSpaceAlpha > 0)
  assert.equal(env.primaryBodyAlpha, 0)
  assert.equal(env.uiRevealProgress, 0)

  // At t=3.0s (GRAVITY), primary body illuminates before secondary bodies finish materializing
  evaluateRevealEnvelope(3.0, 'full', DEFAULT_MOTION_CONFIG, false, env)
  assert.ok(env.primaryBodyAlpha > 0.4)
  assert.ok(env.primaryBodyAlpha > env.secondaryBodyAlpha)

  // At t=6.2s (COMPLETE), all layers reach 1.0
  evaluateRevealEnvelope(6.2, 'full', DEFAULT_MOTION_CONFIG, false, env)
  assert.equal(env.isActive, false)
  assert.equal(env.deepSpaceAlpha, 1)
  assert.equal(env.primaryBodyAlpha, 1)
  assert.equal(env.secondaryBodyAlpha, 1)
  assert.equal(env.trailsAlpha, 1)
  assert.equal(env.labelsAlpha, 1)
  assert.equal(env.uiRevealProgress, 1)

  // Quick reveal completes in <= 1.5s
  evaluateRevealEnvelope(1.45, 'quick', DEFAULT_MOTION_CONFIG, false, env)
  assert.equal(env.stage, 'COMPLETE')
  assert.equal(env.isActive, false)

  // prefers-reduced-motion skips straight to COMPLETE at t=0
  evaluateRevealEnvelope(0, 'full', DEFAULT_MOTION_CONFIG, true, env)
  assert.equal(env.stage, 'COMPLETE')
  assert.equal(env.isActive, false)
  assert.equal(env.uiRevealProgress, 1)
})

test('M6.5.3 60-second continuous observation produces 0 label layout flips/jumps and ~20% slow orbital pace', () => {
  const res = generatePersonalGravityResult(SAMPLE_ANSWERS_A)
  const bound = bindResultToUniverseConfig(res)
  const uSlow = generateUniverseFromResult(res)
  const uFast = generateUniverseFromResult(res)

  const gOpts = {
    gravity: bound.signatureConfig.motionProfile.gravity,
    softening: bound.signatureConfig.motionProfile.softening,
  }
  computeAccelerations(uSlow.bodies, gOpts, null)
  computeAccelerations(uFast.bodies, gOpts, null)

  const camera = new CameraController()
  camera.setViewport(1440, 900)
  const cache = createLabelLayoutCache()
  const mockCtx = {
    save() {},
    restore() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    stroke() {},
    fill() {},
    fillText() {},
    measureText(t: string) {
      return { width: t.length * 6.2 }
    },
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: 'left',
    textBaseline: 'middle',
  } as unknown as CanvasRenderingContext2D

  // Frame 0 initializes stable label slots
  renderBodyLabels(mockCtx, camera, uSlow.bodies, true, cache, 1, 1)
  const initialSlotsSnapshot = JSON.stringify(Array.from(cache.slots.entries()))
  assert.equal(cache.slots.size, 7)

  // Step 60 real seconds: slow simulation uses simulationTimeScale=0.20 (12s physics), fast uses 1.0 (60s physics)
  const slowSteps = Math.round((60 * DEFAULT_MOTION_CONFIG.simulationTimeScale) / PHYSICS_LIMITS.FIXED_DT)
  const fastSteps = Math.round(60 / PHYSICS_LIMITS.FIXED_DT)

  let slowTravel = 0
  let fastTravel = 0

  for (let s = 0; s < slowSteps; s++) {
    const prevX = uSlow.bodies[1]!.position.x
    const prevY = uSlow.bodies[1]!.position.y
    stepVelocityVerlet(uSlow.bodies, PHYSICS_LIMITS.FIXED_DT, gOpts, 140, null)
    slowTravel += Math.hypot(uSlow.bodies[1]!.position.x - prevX, uSlow.bodies[1]!.position.y - prevY)
    if (s % 24 === 0) {
      renderBodyLabels(mockCtx, camera, uSlow.bodies, true, cache, 1, 1)
      assert.equal(
        JSON.stringify(Array.from(cache.slots.entries())),
        initialSlotsSnapshot,
        `Label slot jumped/flipped at slow physics step ${s}`,
      )
    }
  }

  for (let s = 0; s < fastSteps; s++) {
    const prevX = uFast.bodies[1]!.position.x
    const prevY = uFast.bodies[1]!.position.y
    stepVelocityVerlet(uFast.bodies, PHYSICS_LIMITS.FIXED_DT, gOpts, 140, null)
    fastTravel += Math.hypot(uFast.bodies[1]!.position.x - prevX, uFast.bodies[1]!.position.y - prevY)
  }

  const speedRatio = slowTravel / fastTravel
  assert.ok(
    speedRatio >= 0.14 && speedRatio <= 0.28,
    `Expected ~0.20 orbital travel ratio over 60s, got ${speedRatio.toFixed(3)}`,
  )
})

console.log('\n=== PART V2 · TECHNOGENIC CELESTIAL BODIES TESTS ===')

import {
  TECHNOGENIC_BODY_LIST,
  TECHNOGENIC_BODY_SPECS,
} from '../src/data/technogenicBodies'
import {
  createTechnogenicClocks,
  updateTechnogenicClocks,
} from '../src/engine/motion/motionConfig'
import { computeTechnogenicDetailLevel } from '../src/engine/rendering/technogenicOverlayRenderer'

test('V2.1 All 7 Technogenic celestial bodies define unique shader indices, distinct 6-layer specs, and mechanical rings + micro-satellites', () => {
  assert.equal(TECHNOGENIC_BODY_LIST.length, 7)
  const seenIdx = new Set<number>()
  const seenTopo = new Set<number>()
  for (const spec of TECHNOGENIC_BODY_LIST) {
    assert.equal(TECHNOGENIC_BODY_SPECS[spec.id], spec)
    assert.equal(seenIdx.has(spec.shaderIndex), false, `Duplicate shaderIndex for ${spec.id}`)
    seenIdx.add(spec.shaderIndex)
    seenTopo.add(spec.topoStyle)
    assert.ok(spec.rings.length >= 2, `${spec.id} should define >=2 segmented mechanical rings`)
    assert.ok(spec.satellites.length >= 2, `${spec.id} should define >=2 orbiting micro-satellites`)
    assert.ok(spec.shellOpacity > 0.3 && spec.shellOpacity < 0.9)
    assert.ok(spec.latCount >= 6 && spec.lonCount >= 9)
  }
  assert.equal(seenTopo.size, 7, 'All 7 bodies must have distinct surface topography styles')
  // Verify key distinctive traits from spec
  assert.equal(TECHNOGENIC_BODY_SPECS.CR.hasEnergyJets, true)
  assert.ok(TECHNOGENIC_BODY_SPECS.EX.satellites.length >= 4)
  assert.equal(TECHNOGENIC_BODY_SPECS.ME.nestedShells, 3)
  assert.equal(TECHNOGENIC_BODY_SPECS.CO.satellites.some((s) => s.coupledTwin), true)
})

test('V2.2 7 independent Technogenic animation clocks advance smoothly from shared clock and honor prefers-reduced-motion', () => {
  const normal = createTechnogenicClocks()
  const reduced = createTechnogenicClocks()
  updateTechnogenicClocks(10, DEFAULT_MOTION_CONFIG, false, normal)
  updateTechnogenicClocks(10, DEFAULT_MOTION_CONFIG, true, reduced)

  const keys = [
    'corePulse',
    'shellRotation',
    'gridScan',
    'ringRotation',
    'energyFlow',
    'satelliteOrbit',
    'signalRipple',
  ] as const
  for (const k of keys) {
    assert.ok(normal[k] > 0, `${k} must advance positively`)
    assert.ok(reduced[k] < normal[k] * 0.2, `${k} must attenuate strongly under prefers-reduced-motion`)
  }
  // Automatic zoom & mobile LOD scaling
  assert.ok(computeTechnogenicDetailLevel(6, false) < computeTechnogenicDetailLevel(32, false))
  assert.ok(computeTechnogenicDetailLevel(18, true) < computeTechnogenicDetailLevel(18, false))
})

console.log('\n=== PART TOPOLOGY V2 · 8 COSMIC SIGNATURE COMPOSITIONS & TRAIL PREWARM TESTS ===')

import { COSMIC_SIGNATURE_MAP } from '../src/data/cosmicSignatures'
import { prewarmPhysicalTrails } from '../src/engine/generator/universeGenerator'

test('TOPOLOGY.1 All 8 Cosmic Signatures define distinct camera compositions (PART 4) and macro dust profiles', () => {
  const otc = COSMIC_SIGNATURE_MAP.ONE_TRUE_CENTER
  const dbl = COSMIC_SIGNATURE_MAP.DOUBLE_GRAVITY
  const mbt = COSMIC_SIGNATURE_MAP.MANY_BODY_THEORY
  const dwl = COSMIC_SIGNATURE_MAP.DEEP_WELL
  const oax = COSMIC_SIGNATURE_MAP.OFF_AXIS
  const spf = COSMIC_SIGNATURE_MAP.SPIRAL_FIELD
  const ddr = COSMIC_SIGNATURE_MAP.DEEP_DRIFT
  const cha = COSMIC_SIGNATURE_MAP.CHAOTIC_ATTRACTOR

  // Medium close (DEEP_WELL / ONE_TRUE_CENTER) vs Ultra wide (SPIRAL_FIELD / DEEP_DRIFT)
  assert.ok(dwl.cameraComposition.zoomMultiplier > otc.cameraComposition.zoomMultiplier * 0.98)
  assert.ok(otc.cameraComposition.zoomMultiplier > dbl.cameraComposition.zoomMultiplier)
  assert.ok(dbl.cameraComposition.zoomMultiplier > spf.cameraComposition.zoomMultiplier)
  assert.ok(spf.cameraComposition.zoomMultiplier > ddr.cameraComposition.zoomMultiplier)
  // OFF-AXIS must have strong intentional camera displacement
  assert.ok(Math.abs(oax.cameraComposition.offsetX) >= 140)
  // SPIRAL_FIELD highest dust density, DEEP_DRIFT lowest dust density
  assert.ok(spf.dustDensity >= 1.4 && ddr.dustDensity <= 0.45)
  // MANY_BODY_THEORY & CHAOTIC_ATTRACTOR have >= 3 primary hubs
  assert.ok(mbt.primaryBodyCount >= 3 && cha.primaryBodyCount >= 3)
})

test('TOPOLOGY.2 Reverse-time prewarmPhysicalTrails populates genuine curved N-body history without altering t=0 positions/velocities', () => {
  const fixture = auditActive.sampleFixtures.double_gravity!
  const res = generatePersonalGravityResult(fixture.answers)
  const bound = bindResultToUniverseConfig(res)
  const u = generateUniverseFromResult(res)
  const beforeSnapshots = u.bodies.map((b) => ({
    id: b.id,
    x: b.position.x,
    y: b.position.y,
    vx: b.velocity.x,
    vy: b.velocity.y,
  }))

  // DOUBLE GRAVITY twin primaries must be oriented horizontally (|dx| > |dy|)
  const ranked = [...u.bodies].sort((a, b) => a.hierarchyRank - b.hierarchyRank)
  assert.ok(
    Math.abs(ranked[1]!.position.x - ranked[0]!.position.x) >
      Math.abs(ranked[1]!.position.y - ranked[0]!.position.y),
    'DOUBLE GRAVITY twin primaries should form horizontal dual-focus axis',
  )

  prewarmPhysicalTrails(
    u.bodies,
    {
      gravity: bound.signatureConfig.motionProfile.gravity,
      softening: bound.signatureConfig.motionProfile.softening,
    },
    bound.signatureConfig.motionProfile.trailLength,
    360,
  )

  for (let i = 0; i < u.bodies.length; i++) {
    const b = u.bodies[i]!
    const orig = beforeSnapshots[i]!
    assert.equal(b.position.x, orig.x)
    assert.equal(b.position.y, orig.y)
    assert.equal(b.velocity.x, orig.vx)
    assert.equal(b.velocity.y, orig.vy)
    assert.ok(b.trail.length >= 12, `${b.id} expected rich prewarmed trail, got ${b.trail.length}`)
    const head = b.trail[b.trail.length - 1]!
    assert.equal(head.x, orig.x)
    assert.equal(head.y, orig.y)
  }
})

console.log('\n=== M7 · CROSS-QUESTION PORTRAITS ===')

const portraitFor = (token: string) => generatePersonalGravityResult(decodeAnswersFromToken(token, '2.0')!)

test('M7.1 Q01 vectors match the five new options and legacy Q01 retains its original result', () => {
  assert.deepEqual(QUESTION_MAP.Q01.options.map((option) => option.vector), [
    [0, 0, 1, 1, 0, 0, 0], [0, 2, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 2, 0],
    [0, 0, 0, 0, 2, 0, 0], [0, 0, 0, 0, 0, 0, 2],
  ])
  const legacyAnswers = decodeAnswersFromToken('AAAAAAAAA', '1.0')!
  const legacy = generatePersonalGravityResult(legacyAnswers, { questionBankVersion: '1.0' })
  assert.equal(legacy.share.cosmicId, 'PG-DWL-245698')
  assert.equal(legacy.gravityPortrait, undefined)
  assert.equal(sanitizeAndValidatePublicShareSnapshot(buildPublicShareSnapshot(legacy)).version, '1.0')
  assert.equal(decodeAnswersFromToken('EAAAAAAAA', '1.0'), null)
  assert.ok(decodeAnswersFromToken('EAAAAAAAA', '2.0'))
  assert.notDeepEqual(legacy.gravityProfile, portraitFor('AAAAAAAAA').gravityProfile)
})

test('M7.2 All eight signatures have distinct reproducible five-module portraits with independent evidence', () => {
  const fingerprints = new Set<string>()
  for (const slug of SIGNATURE_PRIORITY_ORDER) {
    const { answers } = auditActive.sampleFixtures[slug]!
    const result = generatePersonalGravityResult(answers)
    const portrait = result.gravityPortrait!
    assert.deepEqual(portrait, generatePersonalGravityResult(answers, { previousClosingQuote: 'prior' }).gravityPortrait)
    assert.deepEqual(portrait.modules.map(({ id }) => id), ['center', 'orbit', 'tension', 'outer', 'next'])
    assert.equal(new Set(portrait.modules.map(({ description }) => description)).size, 5)
    for (const module of portrait.modules) {
      assert.ok(module.evidenceQuestionIds.length >= 2)
      assert.equal(new Set(module.evidenceQuestionIds).size, module.evidenceQuestionIds.length)
      assert.ok(module.evidenceQuestionIds.every((qid) => Boolean(answers[qid])))
    }
    fingerprints.add(JSON.stringify(portrait.modules))
  }
  assert.equal(fingerprints.size, 8)
})

test('M7.3 Reality follows Q09 independently of ideal value and hypothetical relationship responses', () => {
  const a = portraitFor('BDADDBFAB').gravityPortrait!
  const b = portraitFor('BDDDDBDCD').gravityPortrait!
  assert.match(a.modules[1]!.headline, /陪伴/)
  assert.match(b.modules[1]!.headline, /整理/)
  const idealsChanged = portraitFor('BDADDBDCB').gravityPortrait!
  assert.deepEqual(a.modules[1], idealsChanged.modules[1])
  assert.notEqual(a.modules[4]!.headline, idealsChanged.modules[4]!.headline)
})

test('M7.4 Special tension and outer pull require corroboration and have neutral paths', () => {
  const result = portraitFor('CDADDBFAD').gravityPortrait!
  assert.equal(result.modules[2]!.triggeredCopyId, 'tension.securityExploration')
  assert.equal(result.modules[3]!.triggeredCopyId, 'outer.EX.thought')
  assert.equal(portraitFor('CDAADBFAD').gravityPortrait!.modules[2]!.triggeredCopyId, 'tension.quiet')
  assert.equal(portraitFor('CDADDBFAC').gravityPortrait!.modules[3]!.triggeredCopyId, 'outer.quiet')
  assert.equal(portraitFor('EDADDBDCD').gravityPortrait!.modules[3]!.triggeredCopyId, 'outer.quiet')
  assert.equal(portraitFor('BBABBBBBB').gravityPortrait!.modules[2]!.triggeredCopyId, 'tension.alignment')
})

test('M7.5 Every Q02/Q07/Q08/Q09 share variant has a complete first-person portrait within 50–90 characters', () => {
  for (const work of QUESTION_MAP.Q02.options)
    for (const ideal of QUESTION_MAP.Q07.options)
      for (const postcard of QUESTION_MAP.Q08.options)
        for (const time of QUESTION_MAP.Q09.options) {
          const result = portraitFor(`A${work.letter}AAAA${ideal.letter}${postcard.letter}${time.letter}`)
          const { description } = result.share
          assert.ok(description.length >= 50 && description.length <= 90, description)
          assert.match(description, /^我的引力中心.*我的现实轨迹.*我正在寻找.+。$/)
        }
})

test('M7.6 Public snapshot preserves the statement and omits private module evidence', () => {
  const result = portraitFor('CDADDBFAD')
  const snapshot = sanitizeAndValidatePublicShareSnapshot(buildPublicShareSnapshot(result))
  assert.equal(snapshot.portrait.statement, result.gravityPortrait!.statement)
  assert.equal(snapshot.portrait.shareDescription, result.share.description)
  assert.equal(JSON.stringify(snapshot).includes('tension.securityExploration'), false)
})

import { statSync } from 'node:fs'
import { getTestMotionCssVars } from '../src/engine/motion/motionConfig'

console.log('\n=== TEST EXPERIENCE · MOTION CONFIG & TYPOGRAPHY TESTS ===')

test('TEST_UX.1 Unified MotionConfig defines exact editorial test timings and honors reduced-motion', () => {
  assert.equal(DEFAULT_MOTION_CONFIG.questionEnterDuration, 350)
  assert.equal(DEFAULT_MOTION_CONFIG.questionDescriptionDuration, 450)
  assert.equal(DEFAULT_MOTION_CONFIG.optionStagger, 80)
  assert.ok(DEFAULT_MOTION_CONFIG.selectionDuration >= 220 && DEFAULT_MOTION_CONFIG.selectionDuration <= 420)
  assert.ok(DEFAULT_MOTION_CONFIG.transitionDuration >= 400 && DEFAULT_MOTION_CONFIG.transitionDuration <= 500)
  assert.ok(DEFAULT_MOTION_CONFIG.progressDuration >= 360 && DEFAULT_MOTION_CONFIG.progressDuration <= 560)
  assert.ok(DEFAULT_MOTION_CONFIG.introDuration >= 3000 && DEFAULT_MOTION_CONFIG.introDuration <= 4000)
  assert.ok(DEFAULT_MOTION_CONFIG.synthesisDuration >= 1200 && DEFAULT_MOTION_CONFIG.synthesisDuration <= 2400)

  const normalVars = getTestMotionCssVars(DEFAULT_MOTION_CONFIG, false)
  assert.equal(normalVars['--motion-question-enter'], '350ms')
  assert.equal(normalVars['--motion-desc-enter'], '450ms')
  assert.equal(normalVars['--motion-option-stagger'], '80ms')

  const reducedVars = getTestMotionCssVars(DEFAULT_MOTION_CONFIG, true)
  assert.equal(reducedVars['--motion-question-enter'], '0ms')
  assert.equal(reducedVars['--motion-option-stagger'], '0ms')
  assert.equal(reducedVars['--motion-intro'], '0ms')
  assert.equal(reducedVars['--motion-synthesis'], '0ms')
})

test('TEST_UX.2 Self-hosted OFL WOFF2 font assets exist and remain lightweight (< 100 KB total)', () => {
  const fontFiles = [
    'src/assets/fonts/space-grotesk-variable.woff2',
    'src/assets/fonts/ibm-plex-mono-300.woff2',
    'src/assets/fonts/ibm-plex-mono-400.woff2',
    'src/assets/fonts/ibm-plex-mono-500.woff2',
  ]
  let totalBytes = 0
  for (const rel of fontFiles) {
    const st = statSync(rel)
    assert.ok(st.size > 5000, `${rel} should be a valid non-empty WOFF2 font`)
    totalBytes += st.size
  }
  assert.ok(totalBytes < 100 * 1024, `Total self-hosted font size ${totalBytes} exceeds 100 KB budget`)
})

import { CELESTIAL_BODY_MAP } from '../src/data/celestialBodies'

test('NAMING_ZH.1 Seven gravities expose formal Chinese names, display codes, preserved internal IDs, and distinct explanations', () => {
  const expected: Record<string, { displayCode: string; nameZh: string }> = {
    AU: { displayCode: 'AU', nameZh: '自主选择' },
    CO: { displayCode: 'CO', nameZh: '亲密联结' },
    CR: { displayCode: 'MA', nameZh: '能力掌控' },
    AC: { displayCode: 'RE', nameZh: '价值认可' },
    SE: { displayCode: 'SE', nameZh: '安全稳定' },
    EX: { displayCode: 'EX', nameZh: '未知探索' },
    ME: { displayCode: 'CT', nameZh: '意义贡献' },
  }
  const explanations = new Set<string>()
  for (const id of DIMENSION_ORDER) {
    const cfg = CELESTIAL_BODY_MAP[id]
    const copy = GRAVITY_LABEL_COPY[id]
    const exp = expected[id]!
    assert.equal(cfg.id, id)
    assert.equal(cfg.displayCode, exp.displayCode)
    assert.equal(cfg.nameZh, exp.nameZh)
    assert.equal(copy.displayCode, exp.displayCode)
    assert.equal(copy.nameZh, exp.nameZh)
    assert.ok(cfg.meaning.length >= 16, `${id} meaning too short`)
    assert.ok(copy.description.length >= 16, `${id} copy description too short`)
    explanations.add(cfg.meaning)
  }
  assert.equal(explanations.size, 7, 'All 7 plain-language explanations must be unique')
})

import { fundamentalPulls, questionBankV3, validateQuestionBankV3 } from '../src/data/questionBankV3'
import {
  createV3Session, exportV3Session, loadV3Session, recordV3Confirmation, restoreV3Machine, saveV3Session,
} from '../src/engine/profile/questionnaireSessionV3'

console.log('\n=== QUESTION BANK V3 · CANDIDATE ===')

test('V3.1 Validates metadata, categories, 9 questions, 54 unique options and unconfigured scoring', () => {
  validateQuestionBankV3()
  assert.equal(questionBankV3.version, '3.0-candidate')
  assert.deepEqual(Object.keys(fundamentalPulls), ['AU', 'CO', 'MA', 'SE', 'EX', 'RE', 'CT'])
  assert.deepEqual(questionBankV3.questions.map((q) => q.optionCount), [5, 5, 5, 5, 5, 7, 7, 7, 8])
  assert.equal(questionBankV3.questions.flatMap((q) => q.options).filter((o) => o.specialType).length, 1)
  const duplicate = structuredClone(questionBankV3)
  Object.assign(duplicate.questions[0]!.options[1]!, { id: 'Q01_A' })
  assert.throws(() => validateQuestionBankV3(duplicate), /Invalid option/)
  const scored = structuredClone(questionBankV3)
  Object.assign(scored.questions[8]!.options[7]!, { signals: [{ gravityId: 'AU', weight: 0 }] })
  assert.throws(() => validateQuestionBankV3(scored), /Invalid option/)
  const blank = structuredClone(questionBankV3)
  Object.assign(blank.questions[0]!.options[0]!, { text: ' ' })
  assert.throws(() => validateQuestionBankV3(blank), /Invalid option/)
})

test('V3.2 Single choice, explicit confirmation, rapid-click lock and NONE_APPLICABLE submission', () => {
  const state = restoreV3Machine(createV3Session('normal'))
  assert.equal(selectOptionInState(state, 'Q01', 'Q02_A').accepted, false)
  for (const question of questionBankV3.questions) {
    const chosen = question.id === 'Q09' ? 'Q09_H' : question.options.at(-1)!.id
    assert.equal(selectOptionInState(state, question.id, chosen).accepted, true)
    assert.equal(state.currentQuestionId, question.id)
    assert.equal(confirmCurrentQuestion(state, question.id).accepted, true)
    assert.equal(confirmCurrentQuestion(state, question.id).accepted, false)
    assert.equal(selectOptionInState(state, question.id, chosen).accepted, false)
    if (question.id !== 'Q09') {
      assert.equal(commitScheduledAdvance(state, question.id), true)
      assert.equal(commitScheduledAdvance(state, question.id), false)
    }
  }
  assert.equal(state.submitted, true)
  assert.equal(state.answersById.Q09, 'Q09_H')
  assert.equal(decodeAnswersFromToken('AAAAAAAAH', '2.0'), null)
})

test('V3.3 Q09 refuses earlier selected but unconfirmed answers', () => {
  const state = restoreV3Machine(createV3Session('normal'))
  state.currentQuestionId = 'Q09'
  state.answersById.Q01 = 'Q01_A'
  assert.equal(selectOptionInState(state, 'Q09', 'Q09_H').accepted, true)
  const result = confirmCurrentQuestion(state, 'Q09')
  assert.equal(result.firstMissingQuestionId, 'Q01')
  assert.equal(state.currentQuestionId, 'Q01')
  assert.equal(state.answersById.Q09, 'Q09_H')
  assert.equal(state.submitted, false)
})

test('V3.4 Returning and confirming a changed choice replaces the answer and counts one revision', () => {
  const session = createV3Session('cognitive_test')
  const state = restoreV3Machine(session)
  selectOptionInState(state, 'Q01', 'Q01_A')
  assert.equal(confirmCurrentQuestion(state, 'Q01').accepted, true)
  recordV3Confirmation(session, 'Q01', 'Q01_A')
  assert.equal(commitScheduledAdvance(state, 'Q01'), true)
  assert.equal(stepPreviousQuestion(state), true)
  selectOptionInState(state, 'Q01', 'Q01_E')
  assert.equal(state.confirmedIds.Q01, undefined)
  assert.equal(confirmCurrentQuestion(state, 'Q01').accepted, true)
  recordV3Confirmation(session, 'Q01', 'Q01_E')
  recordV3Confirmation(session, 'Q01', 'Q01_E')
  const exported = exportV3Session(session)
  assert.equal(exported.questions.length, 9)
  assert.equal(exported.questions[0]!.confirmedOptionId, 'Q01_E')
  assert.equal(exported.questions[0]!.revisionCount, 1)
  assert.equal(exported.firstUnfinishedQuestionId, 'Q02')
})

test('V3.5 Restores draft, exit, feedback and confirmed NONE_APPLICABLE across storage round trips', () => {
  const entries = new Map<string, string>()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (key: string) => entries.get(key) ?? null, setItem: (key: string, val: string) => entries.set(key, val) },
  })
  try {
    const session = createV3Session('cognitive_test')
    recordV3Confirmation(session, 'Q01', 'Q01_A')
    session.currentQuestionId = 'Q02'
    session.status = 'exited'
    session.explicitlyExited = true
    session.questions.Q02.selectedOptionId = 'Q02_E'
    Object.assign(session.questions.Q02.observation!, { durationMs: 810, returnCount: 1, difficultyUnderstanding: true, multipleOptionsFit: true })
    assert.equal(saveV3Session(session), true)
    assert.equal(loadV3Session('normal'), null)
    const restored = loadV3Session('cognitive_test')!
    assert.deepEqual(restored, session)
    const state = restoreV3Machine(restored)
    assert.equal(state.currentQuestionId, 'Q02')
    assert.equal(state.answersById.Q02, 'Q02_E')
    assert.equal(state.confirmedIds.Q02, undefined)
    assert.equal(state.isLocked, false)
    for (const q of questionBankV3.questions) recordV3Confirmation(session, q.id, q.id === 'Q09' ? 'Q09_H' : q.options[0]!.id)
    session.status = 'completed'
    session.currentQuestionId = 'Q09'
    assert.equal(saveV3Session(session), true)
    const record = exportV3Session(loadV3Session('cognitive_test')!)
    assert.equal(record.status, 'completed')
    assert.equal(record.firstUnfinishedQuestionId, null)
    assert.equal(record.questions[8]!.specialType, 'NONE_APPLICABLE')
    assert.equal(record.questions[8]!.completed, true)
    assert.equal(record.explicitlyExited, true)
    assert.equal(exportV3Session(createV3Session('normal')).questions[0]!.durationMs, undefined)
  } finally {
    if (previous) Object.defineProperty(globalThis, 'localStorage', previous)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})

import { GRAVITY_MATRIX_V3, GRAVITY_ORDER_V3, IDEAL_PULL_V3 } from '../src/data/gravityScoringMatrixV3'
import type { V3Answers } from '../src/data/questionBankV3'
import { generatePortraitV3 } from '../src/engine/profile/innerPortraitEngineV3'
import { displayGravityV3, scoreGravityV3 } from '../src/engine/profile/scoringEngineV3'
import { bindPortraitV3ToUniverse, presentV3UniverseBodies } from '../src/engine/profile/universeBindingV3'
import { generateUniverse } from '../src/engine/generator/universeGenerator'

console.log('\n=== V3 · SEVEN GRAVITY SCORING & INNER PORTRAIT ===')

function v3Fixture(letters: string): V3Answers {
  return Object.fromEntries(questionBankV3.questions.map((question, index) =>
    [question.id, `${question.id}_${letters[index]}`],
  )) as V3Answers
}

test('V3 SCORE.1 Every fixed option uses the approved vector or a distinct ideal/NONE entry', () => {
  const expected = [
    '1001000 0200000 1001000 0200000 0000200',
    '0000020 0020000 0000002 2000000 0100010',
    '0200000 2000000 0101000 0020000 0000020',
    '0002000 0020000 0000200 2000000 0110000',
    '0010100 0000020 2000000 0002000 0200000',
    '2000000 0200000 0020000 0002000 0000200 0000020 0000002',
    '2000000 0200000 0020000 0002000 0000200 0000020 0000002',
    'AU CO MA SE EX RE CT',
    '2000000 0200000 0020000 0002000 0000200 0000020 0000002 NONE',
  ]
  for (const [i, question] of questionBankV3.questions.entries()) {
    const values = question.options.map(({ id }) => {
      if (question.id === 'Q08') {
        assert.equal(GRAVITY_MATRIX_V3[id], undefined)
        return IDEAL_PULL_V3[id]
      }
      const vector = GRAVITY_MATRIX_V3[id]
      if (id === 'Q09_H') {
        assert.equal(vector, null)
        return 'NONE'
      }
      assert.equal(vector!.reduce((sum, n) => sum + n, 0), 2)
      return vector!.join('')
    })
    assert.equal(values.join(' '), expected[i])
  }
})

test('V3 SCORE.2 Independently verifies weights, ideal isolation, supporting questions and sums', () => {
  const input = v3Fixture('ABDBACCEC')
  const score = scoreGravityV3(input)
  assert.equal(score.activeWeight, 92)
  assert.deepEqual(Object.values(score.weightedRaw), [6, 0, 74, 6, 6, 0, 0])
  assert.equal(score.questionContributions.Q05!.MA, 6)
  assert.equal(score.questionContributions.Q05!.EX, 6)
  assert.deepEqual(score.supportingQuestionIds.EX, ['Q05'])
  assert.deepEqual([score.protectionProfile.pull, score.priorityProfile.pull, score.idealProfile.pull, score.actualOrbitProfile?.pull], ['MA', 'MA', 'EX', 'MA'])
  assert.equal(score.idealProfile.distribution.EX, 100)
  const idealChanged = scoreGravityV3({ ...input, Q08: 'Q08_G' })
  assert.deepEqual(score.gravityProfile, idealChanged.gravityProfile)
  assert.deepEqual(score.questionContributions, idealChanged.questionContributions)
  assert.ok(Math.abs(Object.values(score.gravityProfile).reduce((sum, n) => sum + n, 0) - 100) < 1e-10)
  assert.equal(Object.values(displayGravityV3(score.gravityProfile)).reduce((sum, n) => sum + Math.round(n * 100), 0), 10000)
  assert.throws(() => scoreGravityV3({ ...input, Q01: 'Q09_A' }), /Invalid V3 answer/)
})

test('V3 SCORE.3 NONE_APPLICABLE removes weight, maintains stable tie order and skips reality claims', () => {
  const result = generatePortraitV3(v3Fixture('DBECAGGBH'))
  assert.equal(result.activeWeight, 78)
  assert.equal(result.actualOrbitProfile, null)
  assert.equal(result.questionContributions.Q09, null)
  assert.ok(Object.values(result.supportingQuestionIds).every((ids) => !ids.includes('Q09')))
  assert.deepEqual([result.primaryPull, result.secondaryPull, result.thirdPull], ['MA', 'EX', 'CT'])
  assert.equal(result.dualCore, true)
  assert.equal(result.portrait.centerOfGravity.available, true)
  assert.equal(result.portrait.outerOrbit.available, false)
  assert.doesNotMatch(result.personalStatement, /现实轨迹/)
  assert.match(result.portrait.orbitalPattern.description, /暂时呈现出分散状态/)
})

test('V3 SCORE.4 Deterministic portrait handles a genuine outer clue, alignment, and insufficient center evidence', () => {
  const divergent = generatePortraitV3(v3Fixture('ABDBACCEC'))
  assert.deepEqual(divergent, generatePortraitV3(v3Fixture('ABDBACCEC')))
  assert.equal(divergent.portrait.outerOrbit.available, true)
  assert.deepEqual(divergent.portrait.outerOrbit.evidence.map((e) => e.questionId), ['Q05', 'Q08', 'Q09'])
  assert.equal(divergent.portrait.gravitationalTension.available, true)
  assert.match(divergent.personalStatement, /学习、练习与解决问题/)
  const aligned = generatePortraitV3(v3Fixture('ABCDEDDDD'))
  assert.equal(aligned.portrait.gravitationalTension.available, false)
  assert.match(aligned.portrait.nextTrajectory.description, /相互呼应/)
  const weak = generatePortraitV3(v3Fixture('DDDCCFGDE'))
  assert.equal(weak.portrait.centerOfGravity.available, false)
  assert.match(weak.personalStatement, /仍在成形/)
})

test('V3 SCORE.5 Existing topology receives visual weights, all seven asset slots, and separate role labels', () => {
  const result = generatePortraitV3(v3Fixture('ABDBACCEC'))
  const bound = bindPortraitV3ToUniverse(result)
  assert.equal(bound.signatureId, 'MANY_BODY_THEORY')
  assert.equal(bound.normalizedVisualScores.AC, result.visual.gravityWeights.MA)
  assert.equal(bound.normalizedVisualScores.CR, result.visual.gravityWeights.RE)
  assert.equal(bound.normalizedVisualScores.ME, result.visual.gravityWeights.CT)
  assert.equal(bound.idealDistribution.EX, 100)
  assert.ok(GRAVITY_ORDER_V3.every((id) => result.visual.gravityWeights[id] >= 14))
  const generated = generateUniverse(bound.simulationParams, bound.gravityProfileInput)
  const physical = generated.bodies.map(({ id, mass, radius, color }) => ({ id, mass, radius, color }))
  presentV3UniverseBodies(generated.bodies, result)
  assert.equal(generated.bodies.length, 7)
  assert.match(generated.bodies.find((body) => body.id === 'AC')!.displayCode!, /MA.*↗.*⊙/)
  assert.match(generated.bodies.find((body) => body.id === 'EX')!.displayCode!, /EX.*◇/)
  assert.deepEqual(generated.bodies.map(({ id, mass, radius, color }) => ({ id, mass, radius, color })), physical)
})

import { PairingError, PairingStore, newManageToken, readPairSnapshot } from '../server/pairingStore'
import { calculateRelationship, compatiblePair, relationshipQuote, toPairSnapshot } from '../src/engine/profile/pairing'

console.log('\n=== PERSONAL INVITATIONS · DUO GRAVITY ===')
const ownerSnapshot = toPairSnapshot(generatePortraitV3(v3Fixture('ABDBACCEC')))
const participantSnapshot = toPairSnapshot(generatePortraitV3(v3Fixture('DBECAGGBH')))

test('PAIR.1 Relationship calculation is repeatable, version gated, and independent of names', () => {
  const expected = calculateRelationship(ownerSnapshot, participantSnapshot)
  assert.deepEqual(expected, calculateRelationship(ownerSnapshot, participantSnapshot))
  assert.deepEqual(expected.metrics, calculateRelationship(participantSnapshot, ownerSnapshot).metrics)
  assert.ok([expected.index, ...Object.values(expected.metrics)].every(n => Number.isInteger(n) && n >= 0 && n <= 100))
  assert.equal(compatiblePair(ownerSnapshot, { ...participantSnapshot, scoringVersion: '2.0' }), false)
  assert.throws(() => calculateRelationship(ownerSnapshot, { ...participantSnapshot, portraitVersion: '2.0' }), /不兼容/)
  assert.equal(new Set((['ROMANTIC', 'FRIENDSHIP', 'CREATIVE'] as const).map(s => relationshipQuote(expected, s))).size, 3)
})

test('PAIR.1b Large distribution gaps alone do not count as complement; directional support does', () => {
  const a = { ...ownerSnapshot, distribution: { AU: 100, CO: 0, MA: 0, SE: 0, EX: 0, RE: 0, CT: 0 },
    actual: 'AU', priority: 'AU', ideal: 'MA' } as const
  const b = { ...participantSnapshot, distribution: { AU: 0, CO: 100, MA: 0, SE: 0, EX: 0, RE: 0, CT: 0 },
    actual: 'CO', priority: 'CO', ideal: 'SE' } as const
  assert.equal(calculateRelationship(a, b).metrics.complement, 0)
  const oneWay = calculateRelationship(a, { ...b, ideal: 'AU' })
  assert.deepEqual(oneWay.complements, ['AU', null])
  assert.ok(oneWay.metrics.complement > 0)
  const reciprocal = calculateRelationship({ ...a, ideal: 'CO' }, { ...b, ideal: 'AU' })
  assert.ok(reciprocal.metrics.complement > oneWay.metrics.complement)
  assert.deepEqual(reciprocal.complements, ['AU', 'CO'])
  assert.equal(calculateRelationship(a, a).metrics.complement, 0)
})

test('PAIR.2 Snapshot strictly rejects raw answers, hidden signals, invalid scores and versions', () => {
  assert.deepEqual(readPairSnapshot(ownerSnapshot), ownerSnapshot)
  for (const privateKey of ['answers', 'signals', 'manageToken']) {
    assert.throws(() => readPairSnapshot({ ...ownerSnapshot, [privateKey]: {} }), PairingError)
  }
  assert.throws(() => readPairSnapshot({ ...ownerSnapshot, distribution: { ...ownerSnapshot.distribution, AU: -1 } }), PairingError)
  assert.throws(() => readPairSnapshot({ ...ownerSnapshot, portraitVersion: '2.0' }), (e) => e instanceof PairingError && e.status === 409)
})

test('PAIR.3 Same invite accepts multiple participants with explicit consent and idempotent retry', () => {
  const path = join(tmpdir(), `pg-pair-test-${newManageToken()}.json`)
  const store = new PairingStore(path)
  try {
    const { invitation, manageToken } = store.create({ nickname: '邀请者', snapshot: ownerSnapshot })
    const id = invitation.invitationId
    const member = newManageToken()
    const other = newManageToken()
    const payload = { nickname: '参与者', snapshot: participantSnapshot, consent: true,
      relationship: calculateRelationship(ownerSnapshot, participantSnapshot) }
    assert.notEqual(id, manageToken)
    assert.deepEqual(Object.keys(store.get(id)).sort(), ['accepting', 'invitationId', 'nickname', 'snapshot'])
    assert.throws(() => store.list(id, member), (e) => e instanceof PairingError && e.status === 403)
    assert.throws(() => store.list(id, ''), (e) => e instanceof PairingError && e.status === 401)
    assert.throws(() => store.register(id, member, { ...payload, consent: false }), PairingError)
    assert.throws(() => store.register(id, member, { ...payload, relationship: { ...payload.relationship, index: -1 } }), PairingError)
    assert.deepEqual(store.list(id, manageToken), [])
    const first = store.register(id, member, payload)
    const second = store.register(id, other, { ...payload, nickname: '第二位参与者' })
    assert.notEqual(first.relationshipId, second.relationshipId)
    const reloaded = new PairingStore(path)
    assert.deepEqual(reloaded.register(id, member, payload), first)
    assert.deepEqual(reloaded.participant(id, member), { connection: first, removal: null })
    assert.deepEqual(reloaded.participant(id, newManageToken()), { connection: null, removal: null })
    assert.equal(reloaded.list(id, manageToken).length, 2)
    assert.throws(() => reloaded.close(id, member), PairingError)
    assert.throws(() => reloaded.remove(id, member, first.relationshipId), PairingError)
    reloaded.remove(id, manageToken, first.relationshipId)
    assert.deepEqual(reloaded.participant(id, member), { connection: null, removal: 'removed' })
    assert.throws(() => reloaded.register(id, member, payload), (e) => e instanceof PairingError && e.status === 410)
    assert.equal(reloaded.close(id, manageToken).accepting, false)
    assert.deepEqual(reloaded.list(id, manageToken), [second])
    assert.deepEqual(reloaded.register(id, other, payload), second)
    assert.throws(() => reloaded.register(id, newManageToken(), payload), (e) => e instanceof PairingError && e.status === 410)
    assert.throws(() => reloaded.withdraw(id, manageToken), (e) => e instanceof PairingError && e.status === 403)
    reloaded.withdraw(id, other)
    assert.deepEqual(reloaded.participant(id, other), { connection: null, removal: 'withdrawn' })
    assert.deepEqual(reloaded.list(id, manageToken), [])
  } finally {
    rmSync(path, { force: true })
    rmSync(path + '.removals', { force: true })
  }
})

console.log(`\n=== TEST SUMMARY: ${passed} passed, ${failed} failed ===`)
if (failed > 0) {
  process.exit(1)
}

// Print the 8 verified independent fixture tokens for documentation
console.log('\nVerified 8-Signature Independent Fixtures:')
for (const slug of SIGNATURE_PRIORITY_ORDER) {
  const f = auditActive.sampleFixtures[slug as SignatureSlug]!
  const res = generatePersonalGravityResult(f.answers)
  console.log(
    `  ${slug.padEnd(18)} token=${encodeAnswersToToken(f.answers)}  cosmicId=${res.share.cosmicId}  top=${DIMENSION_ID_TO_KEY[res.metrics.primaryDimension]}/${DIMENSION_ID_TO_KEY[res.metrics.secondaryDimension]}`,
  )
}
