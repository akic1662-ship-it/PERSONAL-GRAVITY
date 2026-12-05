import { REPORT_SUPPLEMENT_COPY } from '../../data/portrait/reportSupplementCopy'
import { scoreAtlas, type Answers, type Evidence } from "./gravityEngine";
import { classifyAtlas } from "./signatureEngine";
import { PULLS, rank, type Pull } from "../../data/psychology/model";
import { PORTRAIT_RULES } from "../../data/portrait/portraitRules";
import { CORE_COPY } from "../../data/portrait/coreGravityCopy";
import { ATLAS_SIGNATURES } from "../../data/portrait/cosmicSignatures";
import { COSMIC_SIGNATURE_MAP } from "../../data/cosmicSignatures";
import { personalTracks } from "../../data/personalLyricLibrary";
import { SCORING_CONFIG } from "../../data/scoring/scoringConfigV4";
import { BODY_FOR_PULL } from '../../data/assetSlots'
export interface AtlasModule {
  moduleId: string;
  copyId: string;
  title: string;
  body: string;
  summary: string;
  evidence: Evidence;
  visualEffectId: string;
  priority: number;
}
export function buildAtlas(input: Partial<Answers>) {
  const scored = scoreAtlas(input);
  const classification = classifyAtlas(scored);
  const primary = scored.primaryPull;
  const ideal = classification.ideal;
  const evidence = (
    ids: Pull[],
    observations?: readonly string[],
  ): Evidence => {
    const rows = scored.psychologicalSignals.filter(
      (s) =>
        ids.includes(s.gravityId) &&
        (!observations || observations.includes(s.observation)),
    );
    const qids = [...new Set(rows.map((s) => s.questionId))];
    const families = [...new Set(rows.map((s) => s.source))];
    return {
      supportingQuestionIds: qids,
      supportingOptionIds: [...new Set(rows.map((s) => s.optionId))],
      supportingSignals: rows,
      evidenceCount: qids.length,
      evidenceFamilyCount: families.length,
      supportingEvidenceSources: families,
      exclusionConditions: [REPORT_SUPPLEMENT_COPY.weakSignal],
      evidenceLevel:
        qids.length >= 2 && families.length >= 2 ? "strong" : "limited",
    };
  };
  const module = (
    moduleId: string,
    title: string,
    body: string,
    copyId: string,
    ev: Evidence,
    visualEffectId = "focus",
    priority = 0,
  ): AtlasModule => ({
    moduleId,
    title,
    body,
    summary: body.split("。")[0] + "。",
    copyId,
    evidence: ev,
    visualEffectId,
    priority,
  });
  const core = CORE_COPY[primary],
    sig = ATLAS_SIGNATURES[classification.signature]!;
  const supportedCore = scored.evidenceMap[primary].evidenceLevel === "strong";
  const aligned =
    scored.actualSelfProfile.evidence[ideal].evidenceLevel === "strong";
  const distortionCopy = aligned
    ? [
        REPORT_SUPPLEMENT_COPY.alignedTitle,
        REPORT_SUPPLEMENT_COPY.alignedBody,
        "aligned",
      ]
    : scored.idealSelfProfile.evidence[ideal].evidenceLevel === "strong"
      ? [
          REPORT_SUPPLEMENT_COPY.offsetTitle,
          REPORT_SUPPLEMENT_COPY.offsetBody,
          "offset",
        ]
      : [
          REPORT_SUPPLEMENT_COPY.openTitle,
          REPORT_SUPPLEMENT_COPY.openBody,
          "open",
        ];
  const ought = rank(scored.oughtSelfProfile.normalized)[0]!;
  const portraitModules: AtlasModule[] = [
    module(
      "cosmicSignature",
      sig.chineseName,
      classification.fit === "limited"
        ? REPORT_SUPPLEMENT_COPY.limitedSignature
        : sig.coreDeclaration + " " + sig.description,
      `atlas.signature.${classification.signature}`,
      evidence([primary]),
    ),
    module(
      "coreGravity",
      supportedCore ? core.title : REPORT_SUPPLEMENT_COPY.openCoreTitle,
      supportedCore
        ? core.body
        : REPORT_SUPPLEMENT_COPY.openCoreBody,
      `atlas.core.${supportedCore ? primary : "open"}`,
      scored.evidenceMap[primary],
    ),
    module(
      "gravityProfile",
      REPORT_SUPPLEMENT_COPY.profileTitle,
      REPORT_SUPPLEMENT_COPY.profileBody,
      "atlas.profile",
      evidence(PULLS.slice()),
    ),
    module(
      "gravityDistortion",
      distortionCopy[0]!,
      distortionCopy[1]!,
      `atlas.distortion.${distortionCopy[2]}`,
      evidence([ideal, classification.actual, ought]),
    ),
    module(
      "escapeVelocity",
      REPORT_SUPPLEMENT_COPY.escapeTitle,
      CORE_COPY[ideal].escape,
      `atlas.escape.${ideal}`,
      scored.idealSelfProfile.evidence[ideal],
      "trajectory",
    ),
    module(
      "nextTrajectory",
      CORE_COPY[ideal].next,
      scored.idealSelfProfile.evidence[ideal].evidenceLevel === "strong"
        ? REPORT_SUPPLEMENT_COPY.nextStrong
        : REPORT_SUPPLEMENT_COPY.nextLimited,
      `atlas.next.${ideal}`,
      scored.idealSelfProfile.evidence[ideal],
      "trajectory",
    ),
    module(
      "personalStatement",
      "我的引力宣言",
      core.statement,
      `atlas.statement.${primary}`,
      scored.evidenceMap[primary],
    ),
  ];
  const occupied = new Set<string>();
  const specials = PORTRAIT_RULES.flatMap((rule) => {
    const all = rule.requiredSignals.map((s) =>
      scored.psychologicalSignals.filter(
        (row) =>
          row.reference !== "ideal" &&
          row.reference !== "ought" &&
          row.observation === s.observation &&
          row.gravityId === s.gravity,
      ),
    );
    if (all.some((rows) => !rows.length)) return [];
    const rows = all.flat(),
      qs = [...new Set(rows.map((s) => s.questionId))],
      families = [...new Set(rows.map((s) => s.source))];
    if (qs.length < 2 || families.length < 2) return [];
    return [
      {
        rule,
        ev: {
          supportingQuestionIds: qs,
          supportingOptionIds: [...new Set(rows.map((s) => s.optionId))],
          supportingSignals: rows,
          evidenceCount: qs.length,
          evidenceFamilyCount: families.length,
          supportingEvidenceSources: families,
          exclusionConditions: rule.exclusionRules,
          evidenceLevel: "strong" as const,
        },
      },
    ];
  })
    .sort((a, b) => b.rule.priority - a.rule.priority)
    .filter(({ rule }) => {
      const key = [...new Set(rule.requiredSignals.map((s) => s.gravity))]
        .sort()
        .join("-");
      if (occupied.has(key)) return false;
      occupied.add(key);
      return true;
    })
    .slice(0, SCORING_CONFIG.maxDiscoveries)
    .map(({ rule, ev }) =>
      module(
        rule.moduleId,
        rule.title,
        rule.body,
        rule.copyId,
        ev,
        rule.visualEffectId,
        rule.priority,
      ),
    );
  const tracks = personalTracks(classification.signature);
  const selectedLyricId = tracks[scored.universeSeed % tracks.length]!.lyricId;
  const assetScores = Object.fromEntries(
    PULLS.map((id) => [BODY_FOR_PULL[id], scored.gravityProfile[id]]),
  );
  const universeConfig = {
    signature: classification.signature,
    seed: `ATLAS-${scored.universeSeed}`,
    dimensionScores: assetScores,
    concepts: specials.map((m) => m.visualEffectId),
    topology: COSMIC_SIGNATURE_MAP[classification.signature].topology,
  };
  return {
    ...scored,
    cosmicSignature: classification.signature,
    classification,
    portraitModules,
    specialDiscoveries: specials,
    matchedCopyIds: [...portraitModules, ...specials].map((m) => m.copyId),
    personalStatement: core.statement,
    selectedLyricId,
    universeConfig,
    cosmicId: `PG-A4-${scored.universeSeed.toString(36).toUpperCase()}`,
    signatureDetails: {
      core: sig.coreDeclaration,
      motivation: sig.motivation,
      relationship: sig.relationship,
      growth: sig.growth,
      share: sig.shareStatement,
    },
  };
}
export type V4PortraitResult = ReturnType<typeof buildAtlas>;
