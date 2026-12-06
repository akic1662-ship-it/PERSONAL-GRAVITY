import assert from 'node:assert/strict'
import { PAIR_REVEAL, pairRevealFrame } from '../src/engine/motion/pairMotion'
const channels = ['stars', 'cores', 'orbits', 'bridge', 'particles', 'labels'] as const
let previous = pairRevealFrame(0)
assert(channels.every(key => previous[key] === 0))
for (const t of [0.5, 1.8, 3, 4, PAIR_REVEAL.completeAt]) {
  const current = pairRevealFrame(t)
  for (const key of channels) {
    assert(current[key] >= previous[key] && current[key] <= 1)
  }
  assert.equal(current.ready, false)
  previous = current
}
assert(channels.every(key => previous[key] === 1))
const readyAt = PAIR_REVEAL.completeAt + PAIR_REVEAL.holdSeconds
assert.equal(pairRevealFrame(readyAt - 0.001).ready, false)
assert.equal(pairRevealFrame(readyAt).ready, true)
assert.equal(PAIR_REVEAL.holdSeconds, 1)
const reduced = pairRevealFrame(0, true)
assert(channels.every(key => reduced[key] === 1))
assert.equal(reduced.ready, true)
assert.deepEqual(pairRevealFrame(2.5), pairRevealFrame(2.5))
console.log('PASS pair motion: monotonic layers, complete 1s hold, deterministic timing, immediate reduced motion')
