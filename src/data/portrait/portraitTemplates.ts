import { REPORT_SUPPLEMENT_COPY } from './reportSupplementCopy'
import { PULLS } from "../psychology/model";
import { CORE_COPY } from "./coreGravityCopy";
// Full sentences are authored in CORE_COPY. These entries attach stable rule metadata.
export const CORE_TEMPLATES = PULLS.flatMap((pull) => {
  const copy = CORE_COPY[pull];
  return [
    {
      moduleId: "coreGravity",
      title: copy.title,
      body: copy.body,
      summary: copy.summary,
    },
    {
      moduleId: "escapeVelocity",
      title: REPORT_SUPPLEMENT_COPY.escapeTitle,
      body: copy.escape,
      summary: copy.escape,
    },
    {
      moduleId: "nextTrajectory",
      title: copy.next,
      body: copy.next,
      summary: copy.next,
    },
    {
      moduleId: "personalStatement",
      title: "我的引力宣言",
      body: copy.statement,
      summary: copy.statement,
    },
  ].map((entry) => ({
    ...entry,
    copyId: `atlas.${({coreGravity:"core",escapeVelocity:"escape",nextTrajectory:"next",personalStatement:"statement"} as Record<string,string>)[entry.moduleId]}.${pull}`,
    requiredSignals: [pull],
    requiredQuestionIds: [],
    triggerRules: [
      "匹配模块所用观察维度中的方向",
      "强判断需至少两道题、两个来源",
    ],
    exclusionRules: ["单题方向使用线索级解释"],
    evidenceLevel: "contextual",
    priority: 0,
    visualEffectId: entry.moduleId,
  }));
});
