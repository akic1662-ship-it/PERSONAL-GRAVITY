import { GRAVITY_DEFINITIONS } from "../gravityDefinitions";
export const ATLAS_SCHEMA = "personal-gravity-atlas-21";
export const VERSIONS = {
  questionBankVersion: "4.0",
  scoringVersion: "4.0",
  portraitVersion: "4.0",
  cosmicSignatureVersion: "4.0",
  pairingVersion: "4.0",
} as const;
import { GRAVITY_ORDER } from "../gravityTypes";
export const PULLS = GRAVITY_ORDER;
export type Pull = (typeof PULLS)[number];
export type Distribution = Record<Pull, number>;
export type Observation = "desire" | "sensitivity" | "protection" | "action";
export type SelfReference = "actual" | "ideal" | "ought" | "none";
export const THEORY_MAPPING = {
  AU: ["自我决定理论 · autonomy", "Schwartz · self-direction"],
  CO: ["自我决定理论 · relatedness", "归属需求理论", "社会计量器理论"],
  MA: ["自我决定理论 · competence", "自我效能研究"],
  SE: ["Schwartz · security", "归属需求理论 · 关系连续性"],
  EX: ["Schwartz · stimulation / self-direction"],
  RE: ["社会计量器理论", "Schwartz · achievement"],
  CT: ["生命意义研究", "Schwartz · benevolence / universalism"],
} as const;
export const SELF_REFERENCES = {
  actual: "过去三十天主动投入与实际取舍",
  ideal: "未来愿意接近的生活",
  ought: "感到应该承担的期待",
  none: "情境线索，不作为实际行动记录",
} as const;
export const record = <T>(read: (pull: Pull) => T): Record<Pull, T> => ({
  AU: read("AU"),
  CO: read("CO"),
  MA: read("MA"),
  SE: read("SE"),
  EX: read("EX"),
  RE: read("RE"),
  CT: read("CT"),
});
export const GRAVITIES = record((id) => ({
  ...GRAVITY_DEFINITIONS[id],
  id,
  theories: THEORY_MAPPING[id],
}));
export const rank = (scores: Distribution): Pull[] =>
  [...PULLS].sort((a, b) => scores[b] - scores[a]);
