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
      exclusionConditions: ["单题信号只作为线索"],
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
        "轨道有了相互呼应的部分",
        "你选择的理想方向，在过去三十天的行动里也获得重复支持。已有投入提供一个可以继续观察的起点。",
        "aligned",
      ]
    : scored.idealSelfProfile.evidence[ideal].evidenceLevel === "strong"
      ? [
          "理想与行动之间留有距离",
          "理想方向在不同回答里得到支持，近期行动呈现出另一种分布。你可以同时保留这两种坐标，辨认下一步愿意调整的地方。",
          "offset",
        ]
      : [
          "三种坐标仍在展开",
          "现实投入、理想期待和应该承担的责任各自记录在下方。部分方向只有一道题支持，可以先把它们作为一次观察。",
          "open",
        ];
  const ought = rank(scored.oughtSelfProfile.normalized)[0]!;
  const portraitModules: AtlasModule[] = [
    module(
      "cosmicSignature",
      sig.chineseName,
      classification.fit === "limited"
        ? "这是与你本次回答最接近的宇宙组织结构。更具体的线索见下面各章。"
        : sig.coreDeclaration + " " + sig.description,
      `atlas.signature.${classification.signature}`,
      evidence([primary]),
    ),
    module(
      "coreGravity",
      supportedCore ? core.title : "引力中心仍在形成",
      supportedCore
        ? core.body
        : "你的回答呈现出多种牵引，目前排名靠前的方向仍需要更多不同情境的支持。可以先从各层分布中辨认哪些体验更接近自己。",
      `atlas.core.${supportedCore ? primary : "open"}`,
      scored.evidenceMap[primary],
    ),
    module(
      "gravityProfile",
      "七种引力，四个观察窗口",
      "渴望、敏感点、保护方式和现实行动分别记录。下面的分布保留每一种来源，让相同的需要在不同处境中的位置都能被看见。",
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
      "为下一步积累逃逸速度",
      CORE_COPY[ideal].escape,
      `atlas.escape.${ideal}`,
      scored.idealSelfProfile.evidence[ideal],
      "trajectory",
    ),
    module(
      "nextTrajectory",
      CORE_COPY[ideal].next,
      scored.idealSelfProfile.evidence[ideal].evidenceLevel === "strong"
        ? "你在不同的未来场景中选择了相同的牵引。先为它安排一个可以执行的小动作，再观察它如何进入日常。"
        : "这是本次未来选择中靠前的一条线索。给它一个小的尝试机会，再看看它是否仍然值得继续。",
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
