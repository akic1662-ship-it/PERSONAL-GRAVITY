import { COSMIC_SIGNATURES } from '../src/data/cosmicSignatures'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildAtlas } from '../src/engines/atlas/portraitEngine'
import {
  findPersonalTrack,
  personalTracks,
  PREVIOUS_PERSONAL_LYRIC_LIBRARY,
} from '../src/data/personalLyricLibrary'
import { PORTRAIT_RULES } from '../src/data/portrait/portraitRules'
import { CORE_COPY } from '../src/data/portrait/coreGravityCopy'
import { COSMIC_SIGNATURE_COPY_V4 } from '../src/data/cosmicSignatureCopyV4'
import { REPORT_SUPPLEMENT_COPY } from '../src/data/portrait/reportSupplementCopy'
const fixtures = JSON.parse(
  readFileSync('scripts/fixtures/copy-update-baseline.json', 'utf8'),
) as Array<ReturnType<typeof projection>>
const profileKeys = [
  'desireScores',
  'sensitivityScores',
  'protectionScores',
  'actionScores',
  'actualSelfProfile',
  'idealSelfProfile',
  'oughtSelfProfile',
] as const
function projection(r: ReturnType<typeof buildAtlas>) {
  return {
    answers: r.answers,
    gravityProfile: r.gravityProfile,
    weightedRaw: r.weightedRaw,
    universeSeed: r.universeSeed,
    primaryPull: r.primaryPull,
    secondaryPull: r.secondaryPull,
    thirdPull: r.thirdPull,
    cosmicSignature: r.cosmicSignature,
    classification: r.classification,
    matchedCopyIds: r.matchedCopyIds,
    psychologicalSignals: r.psychologicalSignals,
    profiles: Object.fromEntries(
      profileKeys.map((k) => [
        k,
        {
          raw: r[k].raw,
          normalized: r[k].normalized,
          activeWeight: r[k].activeWeight,
          contributions: r[k].contributions,
        },
      ]),
    ),
    evidence: Object.fromEntries(
      Object.entries(r.evidenceMap).map(([p, e]) => [
        p,
        {
          supportingQuestionIds: e.supportingQuestionIds,
          supportingOptionIds: e.supportingOptionIds,
          evidenceCount: e.evidenceCount,
          evidenceFamilyCount: e.evidenceFamilyCount,
        },
      ]),
    ),
  }
}
for (const fixture of fixtures)
  assert.deepEqual(projection(buildAtlas(fixture.answers)), fixture)
assert.equal(Object.keys(CORE_COPY).length, 7)
assert.equal(Object.keys(COSMIC_SIGNATURE_COPY_V4).length, 8)
assert.equal(PORTRAIT_RULES.length, 24)
assert.equal(Object.keys(REPORT_SUPPLEMENT_COPY).length, 15)
for (const [signature, tracks] of Object.entries(
  PREVIOUS_PERSONAL_LYRIC_LIBRARY,
)) {
  const id = signature as keyof typeof COSMIC_SIGNATURE_COPY_V4
  assert.equal(personalTracks(id).length, 2)
  for (const track of tracks)
    assert.equal(
      findPersonalTrack(id, track.lyricId)?.songTitle,
      track.songTitle,
    )
}
console.log(
  'PASS copy-only update: 12 fixtures retain scores, evidence, classification, rule IDs and seeds; all previous personal tracks remain readable',
)

for (const sig of COSMIC_SIGNATURES) assert.equal(sig.nameZh, COSMIC_SIGNATURE_COPY_V4[sig.id][1])
