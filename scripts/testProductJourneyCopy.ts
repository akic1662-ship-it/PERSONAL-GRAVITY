import assert from 'node:assert/strict'
import {
  CALCULATION_STAGES,
  calculationStage,
  observationProgress,
  JOURNEY_COPY,
} from '../src/data/productJourneyCopy'
import { DEFAULT_MOTION_CONFIG } from '../src/engine/motion/motionConfig'
assert.equal(new Set(CALCULATION_STAGES.map((s) => s.id)).size, 5)
for (const [index, stage] of CALCULATION_STAGES.entries()) {
  assert.equal(calculationStage(stage.start).id, stage.id)
  if (index > 0)
    assert.equal(
      calculationStage(stage.start - 0.00001).id,
      CALCULATION_STAGES[index - 1]!.id,
    )
}
assert.equal(calculationStage(1).id, 'converged')
assert.equal(calculationStage(-1).id, 'receiving')
assert.equal(calculationStage(NaN).id, 'receiving')
const synthesisMs = DEFAULT_MOTION_CONFIG.synthesisDuration,
  revealMs = DEFAULT_MOTION_CONFIG.revealDuration * 1000
assert.equal(observationProgress('synthesis', 0, synthesisMs, revealMs), 0)
assert.equal(
  observationProgress('synthesis', 1, synthesisMs, revealMs),
  observationProgress('reveal', 0, synthesisMs, revealMs),
)
assert.equal(observationProgress('reveal', 1, synthesisMs, revealMs), 1)
assert.equal(JOURNEY_COPY.quiz.idleAfterMs, 12000)
assert.equal(JOURNEY_COPY.invitation.loading.length, 4)
assert.equal(JOURNEY_COPY.report.save, '封存今夜星图')
assert.equal(JOURNEY_COPY.splash.cta, '进入深空观测')
console.log(
  'PASS product journey: five loading boundaries, continuous synthesis/reveal progress, centralized report and invitation copy',
)
