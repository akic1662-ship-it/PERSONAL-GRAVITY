import { PULLS, rank, type Pull } from "../../data/psychology/model";
import type { SignatureV4 } from "../../data/cosmicSignatureCopyV4";
import type { AtlasScores } from "./gravityEngine";
import { SCORING_CONFIG as C } from "../../data/scoring/scoringConfigV4";
export const SIGNATURE_PRIORITY: readonly SignatureV4[] = [
  "OFF_AXIS",
  "CHAOTIC_ATTRACTOR",
  "SPIRAL_FIELD",
  "DEEP_WELL",
  "DOUBLE_GRAVITY",
  "MANY_BODY_THEORY",
  "ONE_TRUE_CENTER",
  "DEEP_DRIFT",
];
export function classifyAtlas(r: AtlasScores) {
  const c = C.signatures,
    scores = r.gravityProfile;
  const [a, b, d] = rank(scores) as [Pull, Pull, Pull, ...Pull[]];
  const actual = rank(r.actualSelfProfile.normalized)[0]!;
  const ideal = rank(r.idealSelfProfile.normalized)[0]!;
  const protection = rank(r.protectionScores.normalized)[0]!;
  const supported = (id: Pull) => r.evidenceMap[id].evidenceLevel === "strong";
  const recurring = C.competitionPairs.filter(
    ([x, y]) =>
      Object.values(r.gravityProfiles).filter(
        (p) => p.raw[x] > 0 && p.raw[y] > 0,
      ).length >= c.spiralFamilies &&
      r.evidenceMap[x].evidenceCount >= c.spiralRepeats &&
      r.evidenceMap[y].evidenceCount >= c.spiralRepeats,
  );
  const entropy =
    -PULLS.reduce((sum, id) => {
      const p = scores[id] / 100;
      return sum + (p ? p * Math.log(p) : 0);
    }, 0) / Math.log(PULLS.length);
  const matches: Record<SignatureV4, boolean> = {
    OFF_AXIS:
      actual !== ideal &&
      r.idealSelfProfile.evidence[ideal].evidenceLevel === "strong" &&
      r.actualSelfProfile.evidence[actual].evidenceLevel === "strong" &&
      r.idealSelfProfile.normalized[ideal] -
        r.actualSelfProfile.normalized[ideal] >=
        c.axisGap &&
      r.actualSelfProfile.normalized[ideal] <= c.axisIdealMax &&
      supported(ideal),
    CHAOTIC_ATTRACTOR:
      protection !== ideal &&
      C.competitionPairs.some(
        ([x, y]) =>
          [x, y].includes(protection as never) &&
          [x, y].includes(ideal as never),
      ) &&
      scores[protection] >= c.tensionMin &&
      scores[ideal] >= c.tensionMin &&
      r.protectionScores.evidence[protection].evidenceLevel === "strong" &&
      r.idealSelfProfile.evidence[ideal].evidenceLevel === "strong" &&
      supported(ideal),
    SPIRAL_FIELD:
      recurring.length > 0 &&
      scores[a] < c.wellShare &&
      recurring.some(
        ([x, y]) =>
          r.desireScores.raw[x] > 0 &&
          r.sensitivityScores.raw[y] > 0 &&
          r.protectionScores.raw[x] > 0,
      ),
    DEEP_WELL:
      scores[a] >= c.wellShare &&
      r.evidenceMap[a].evidenceCount >= c.wellQuestions &&
      r.evidenceMap[a].evidenceFamilyCount >= c.wellFamilies &&
      r.desireScores.raw[a] > 0 &&
      r.protectionScores.raw[a] > 0,
    DOUBLE_GRAVITY:
      scores[b] >= c.doubleSecond &&
      scores[a] - scores[b] <= c.doubleGap &&
      scores[b] - scores[d] >= c.doubleThirdGap &&
      supported(a) &&
      supported(b),
    MANY_BODY_THEORY:
      PULLS.filter((id) => scores[id] >= c.manyShare && supported(id)).length >=
      c.manyCount,
    ONE_TRUE_CENTER:
      scores[a] >= c.centerShare &&
      scores[a] - scores[b] >= c.centerGap &&
      supported(a),
    DEEP_DRIFT: scores[a] <= c.driftMax && entropy >= c.driftEntropy,
  };
  const matchedSignatures = SIGNATURE_PRIORITY.filter((id) => matches[id]);
  const fallback: SignatureV4 =
    scores[a] >= c.centerShare
      ? "ONE_TRUE_CENTER"
      : scores[b] >= c.doubleSecond && scores[b] - scores[d] >= c.doubleThirdGap
        ? "DOUBLE_GRAVITY"
        : scores[a] <= c.driftMax && entropy >= c.driftEntropy
          ? "DEEP_DRIFT"
          : "MANY_BODY_THEORY";
  return {
    signature: matchedSignatures[0] ?? fallback,
    matchedSignatures,
    classificationVersion: "4.0",
    fit: matchedSignatures.length ? "supported" : "limited",
    ruleId: `atlas.${matchedSignatures[0] ?? fallback}.${matchedSignatures.length ? "evidence" : "shape"}`,
    primary: a,
    actual,
    ideal,
    protection,
    entropy,
    recurring,
  } as const;
}
