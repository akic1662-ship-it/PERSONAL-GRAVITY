import { readdirSync } from 'node:fs'
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cleanAtlasStores } from "../server/atlasCleanup";
import { QUESTION_BANK_V4 } from "../src/data/questionnaire/questionBankV4";
import { buildAtlas } from "../src/engines/atlas/portraitEngine";
import { PULLS } from "../src/data/psychology/model";
import { PORTRAIT_RULES } from "../src/data/portrait/portraitRules";
import { atlasPairSnapshot } from "../src/engines/atlas/synastry";
import {
  compatiblePair,
  calculateRelationship,
} from "../src/engine/profile/pairing";
const qs = QUESTION_BANK_V4.questions;
assert.equal(qs.length, 21);
assert.equal(
  new Set(qs.flatMap((q) => q.options.map((o) => o.optionId))).size,
  84,
);
for (const q of qs) {
  assert.equal(q.options.length, 4);
  assert(q.scenario.length > 10);
  for (const o of q.options) {
    assert(
      o.optionText.length >= 12 && o.optionText.length <= 30,
      o.optionId + " length " + o.optionText.length,
    );
    assert.equal(
      o.psychologicalSignals.reduce((n, s) => n + s.weight, 0),
      o.specialType ? 0 : 3,
    );
  }
}
const sample = (letter: number) =>
  Object.fromEntries(
    qs.map((q) => [q.questionId, q.options[letter]!.optionId]),
  );
assert.throws(() => buildAtlas({}));
const first = buildAtlas(sample(0));
assert.deepEqual(first, buildAtlas(sample(0)));
assert.equal(first.portraitModules.length, 7);
assert(
  Math.abs(
    Object.values(first.gravityProfile).reduce((a, b) => a + b, 0) - 100,
  ) < 1e-9,
);
assert.equal(first.actualSelfProfile.raw.EX, 3);
const none = sample(0);
none.A4Q16 = "A4Q16_D";
none.A4Q20 = "A4Q20_D";
const noApplicable = buildAtlas(none);
assert.equal(noApplicable.actionScores.activeWeight, 3);
const alterIdeal = sample(0);
alterIdeal.A4Q17 = "A4Q17_B";
assert.deepEqual(
  buildAtlas(alterIdeal).actualSelfProfile,
  first.actualSelfProfile,
);
assert.deepEqual(buildAtlas(alterIdeal).gravityProfile, first.gravityProfile);
for (const group of [
  "darkMatter",
  "gravitationalLensing",
  "accretionDisk",
  "eventHorizon",
  "tidalTension",
  "gravitationalCollapse",
  "gravityAssist",
  "stellarNursery",
]) {
  assert(PORTRAIT_RULES.filter((r) => r.moduleId === group).length >= 3);
}
assert(
  !compatiblePair(
    { ...atlasPairSnapshot(first), questionBankVersion: "3.0-candidate" },
    atlasPairSnapshot(first),
  ),
);
const found = new Map<string, ReturnType<typeof buildAtlas>>();
let seed = 791;
// A bounded fixture search, not an exhaustive distribution study.
for (let index = 0; index < 6000 && found.size < 8; index++) {
  const answers = Object.fromEntries(
    qs.map((q) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return [
        q.questionId,
        q.options[Math.floor((seed / 2 ** 32) * 4)]!.optionId,
      ];
    }),
  );
  const result = buildAtlas(answers);
  if (!found.has(result.cosmicSignature))
    found.set(result.cosmicSignature, result);
  assert(result.specialDiscoveries.length <= 4);
  for (const module of result.specialDiscoveries) {
    assert(module.evidence.evidenceCount >= 2);
    assert(module.evidence.evidenceFamilyCount >= 2);
  }
}
console.log("Reachable types:", [...found.keys()].join(", "));
assert.equal(
  found.size,
  8,
  "All eight signatures must have a real answer fixture",
);
const fixtures = [
  ...found.values(),
  ...Array.from({ length: 4 }, (_, i) => buildAtlas(sample(i))),
];
assert.equal(fixtures.length, 12);
const a = atlasPairSnapshot(fixtures[0]!),
  b = atlasPairSnapshot(fixtures[1]!);
const pair = calculateRelationship(a, b);
assert.deepEqual(pair, calculateRelationship(a, b));
assert.equal(pair.modelVersion, "4.0");
assert(!JSON.stringify(a).includes("A4Q"));
assert(PULLS.every((id) => id in a.distribution));
writeFileSync("docs/atlas/examples.json", JSON.stringify(fixtures, null, 2));
writeFileSync(
  "docs/atlas/pair-example.json",
  JSON.stringify({ a, b, relationship: pair }, null, 2),
);
console.log(
  "PASS 21 questions / 84 options, independent layers, evidence, eight signatures, 12 full reports, pairing",
);

const cleanupDir = mkdtempSync(join(tmpdir(), "atlas-cleanup-test-"));
try {
  const share = join(cleanupDir, "shares.json"),
    invitations = join(cleanupDir, "pairing.json"),
    ledger = join(cleanupDir, "removals.json");
  writeFileSync(
    share,
    JSON.stringify({
      schemaVersion: 1,
      entries: { old: { snapshot: { version: "2.0" } } },
    }),
  );
  writeFileSync(
    invitations,
    JSON.stringify([
      { invitationId: "old", snapshot: { ...a, scoringVersion: "1.0" } },
      { invitationId: "current", snapshot: a, participants: [] },
    ]),
  );
  writeFileSync(
    ledger,
    JSON.stringify({ "old:hash": "withdrawn", "current:hash": "removed" }),
  );
  const log = cleanAtlasStores(share, invitations, ledger);
  assert.equal(log.removed.invitations, 1);
  assert.equal(log.removed.shares, 1);
  assert.equal(
    JSON.parse(readFileSync(invitations, "utf8"))[0].invitationId,
    "current",
  );
  assert.deepEqual(cleanAtlasStores(share, invitations, ledger).removed, {
    shares: 0,
    invitations: 0,
    removalIndices: 0,
  });
  writeFileSync(invitations, JSON.stringify({ unrelated: "data" }));
  assert.throws(() => cleanAtlasStores(share, invitations, ledger));
  assert.equal(JSON.parse(readFileSync(invitations, "utf8")).unrelated, "data");
  console.log(
    "PASS precise server cleanup, current records retained, unknown schema rejected",
  );
} finally {
  rmSync(cleanupDir, { recursive: true, force: true });
}

const bankFiles = readdirSync('src', { recursive: true })
  .filter((name) => /^questionBank.*\.ts$/.test(String(name).split('/').at(-1)!))
assert.deepEqual(bankFiles, ['data/questionnaire/questionBankV4.ts'])
assert.throws(() => buildAtlas(Object.fromEntries(
  Array.from({length:9}, (_, index) => {
    const id = 'Q0' + (index + 1)
    return [id, id + '_A']
  })
)))
console.log('PASS single Atlas question-bank source and rejection of old nine-question answers')
