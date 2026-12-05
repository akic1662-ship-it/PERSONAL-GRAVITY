import {
  PULLS,
  record,
  rank,
  ATLAS_SCHEMA,
  VERSIONS,
  type Distribution,
  type Pull,
  type Observation,
  type SelfReference,
} from "../../data/psychology/model";
import {
  QUESTION_BANK_V4,
  type AtlasOptionId,
  type AtlasQuestionId,
  type PsychologicalSignal,
} from "../../data/questionnaire/questionBankV4";
import { SCORING_CONFIG as C } from "../../data/scoring/scoringConfigV4";
export type Answers = Record<AtlasQuestionId, AtlasOptionId>;
export interface Evidence {
  supportingQuestionIds: AtlasQuestionId[];
  supportingOptionIds: AtlasOptionId[];
  supportingSignals: PsychologicalSignal[];
  evidenceCount: number;
  evidenceFamilyCount: number;
  supportingEvidenceSources: string[];
  exclusionConditions: string[];
  evidenceLevel: "strong" | "limited";
}
export interface Profile {
  raw: Distribution;
  normalized: Distribution;
  activeWeight: number;
  contributions: Partial<Record<AtlasQuestionId, Distribution>>;
  evidence: Record<Pull, Evidence>;
}
export function evidenceFor(
  signals: {
    questionId: AtlasQuestionId;
    optionId: AtlasOptionId;
    source: string;
    signal: PsychologicalSignal;
  }[],
  pull: Pull,
): Evidence {
  const selected = signals.filter((row) => row.signal.gravityId === pull);
  const supportingQuestionIds = [
    ...new Set(selected.map((row) => row.questionId)),
  ];
  const sources = [...new Set(selected.map((row) => row.source))];
  return {
    supportingQuestionIds,
    supportingOptionIds: [...new Set(selected.map((row) => row.optionId))],
    supportingSignals: selected.map((row) => row.signal),
    evidenceCount: supportingQuestionIds.length,
    evidenceFamilyCount: sources.length,
    supportingEvidenceSources: sources,
    exclusionConditions: [
      "无适用选项不提供引力证据",
      "同一道题不会重复计作独立来源",
    ],
    evidenceLevel:
      supportingQuestionIds.length >= C.evidenceQuestions &&
      sources.length >= C.evidenceFamilies
        ? "strong"
        : "limited",
  };
}
export function scoreAtlas(input: Partial<Record<string, unknown>>) {
  const answers = {} as Answers;
  const rows: {
    questionId: AtlasQuestionId;
    optionId: AtlasOptionId;
    source: string;
    category: Observation;
    reference: SelfReference;
    signal: PsychologicalSignal;
  }[] = [];
  for (const q of QUESTION_BANK_V4.questions) {
    const option = q.options.find((o) => o.optionId === input[q.questionId]);
    if (!option) throw new Error(`请完成第 ${q.questionId.slice(-2)} 题。`);
    answers[q.questionId] = option.optionId;
    rows.push(
      ...option.psychologicalSignals.map((signal) => ({
        questionId: q.questionId,
        optionId: option.optionId,
        source: q.evidenceSource,
        category: q.category,
        reference: q.selfReferenceType,
        signal,
      })),
    );
  }
  const profile = (
    include: (row: (typeof rows)[number]) => boolean,
  ): Profile => {
    const included = rows.filter(include);
    const raw = record((id) =>
      included
        .filter((row) => row.signal.gravityId === id)
        .reduce((sum, row) => sum + row.signal.weight * C.questionWeight, 0),
    );
    const activeWeight = PULLS.reduce((sum, id) => sum + raw[id], 0);
    const contributions = Object.fromEntries(
      [...new Set(included.map((row) => row.questionId))].map((qid) => [
        qid,
        record((id) =>
          included
            .filter(
              (row) => row.questionId === qid && row.signal.gravityId === id,
            )
            .reduce((sum, row) => sum + row.signal.weight, 0),
        ),
      ]),
    );
    return {
      raw,
      normalized: record((id) =>
        activeWeight ? (raw[id] / activeWeight) * 100 : 0,
      ),
      activeWeight,
      contributions,
      evidence: record((id) => evidenceFor(included, id)),
    };
  };
  const gravityProfiles = {
    desire: profile(
      (row) => row.category === "desire" && row.reference === "none",
    ),
    sensitivity: profile((row) => row.category === "sensitivity"),
    protection: profile(
      (row) => row.category === "protection" && row.reference !== "ought",
    ),
    action: profile((row) => row.category === "action"),
  };
  const actualSelfProfile = profile((row) => row.reference === "actual");
  const idealSelfProfile = profile((row) => row.reference === "ideal");
  const oughtSelfProfile = profile((row) => row.reference === "ought");
  // Equal question contributions produce a visual summary only. Each observation remains separately inspectable.
  const visual = profile(
    (row) => row.reference !== "ideal" && row.reference !== "ought",
  );
  const psychologicalSignals = rows.map(
    ({ signal, questionId, optionId, source, reference }) => ({
      ...signal,
      questionId,
      optionId,
      source,
      reference,
    }),
  );
  const universeSeed = Object.values(answers)
    .join("|")
    .split("")
    .reduce(
      (hash, ch) => Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0,
      2166136261,
    );
  return {
    schema: ATLAS_SCHEMA,
    ...VERSIONS,
    answers,
    psychologicalSignals,
    gravityProfiles,
    desireScores: gravityProfiles.desire,
    sensitivityScores: gravityProfiles.sensitivity,
    protectionScores: gravityProfiles.protection,
    actionScores: gravityProfiles.action,
    actualSelfProfile,
    idealSelfProfile,
    oughtSelfProfile,
    evidenceMap: visual.evidence,
    gravityProfile: visual.normalized,
    weightedRaw: visual.raw,
    universeSeed,
    primaryPull: rank(visual.normalized)[0]!,
    secondaryPull: rank(visual.normalized)[1]!,
    thirdPull: rank(visual.normalized)[2]!,
    discrepancies: PULLS.map((id) => ({
      gravityId: id,
      actual: actualSelfProfile.normalized[id],
      ideal: idealSelfProfile.normalized[id],
      ought: oughtSelfProfile.normalized[id],
      idealActualGap:
        idealSelfProfile.normalized[id] - actualSelfProfile.normalized[id],
      oughtIdealGap:
        oughtSelfProfile.normalized[id] - idealSelfProfile.normalized[id],
    })),
  };
}
export type AtlasScores = ReturnType<typeof scoreAtlas>;
