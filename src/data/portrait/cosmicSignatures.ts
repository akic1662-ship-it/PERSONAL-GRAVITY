import { COSMIC_SIGNATURE_COPY_V4 } from "../cosmicSignatureCopyV4";
import { COSMIC_SIGNATURE_MAP } from "../cosmicSignatures";
const STRUCTURES = {
  ONE_TRUE_CENTER: [
    "一个得到重复支持的中心明显领先",
    "外围引力保留存在空间",
    "取舍围绕核心优先级展开",
  ],
  DOUBLE_GRAVITY: [
    "两股引力共同突出",
    "第三股引力与双核有明显距离",
    "两个需要都获得独立支持",
  ],
  MANY_BODY_THEORY: [
    "至少三个有证据的重要方向",
    "多个中心共同参与组织",
    "阶段性的排序仍可发生变化",
  ],
  DEEP_WELL: [
    "同一需要跨不同情境重复集中",
    "多个来源共同支持深层聚集",
    "持续聚集以本次跨情境信号为依据",
  ],
  OFF_AXIS: [
    "真实行动与明确理想存在方向差",
    "两侧各有多题和独立来源",
    "保留行动条件与未来期待的差异",
  ],
  SPIRAL_FIELD: [
    "一组需要在不同观察层中重复出现",
    "渴望、敏感与保护共同参与",
    "静态问卷中的重复主题形成交织",
  ],
  DEEP_DRIFT: [
    "分布较为分散",
    "没有明显占主导的中心",
    "保留开放与继续辨认的空间",
  ],
  CHAOTIC_ATTRACTOR: [
    "有支持的保护方向与理想方向相互竞争",
    "多股需要都具有相对重要性",
    "方向冲突需独立证据而非仅靠分数接近",
  ],
} as const;
const OBSERVATION_COPY: Partial<Record<keyof typeof COSMIC_SIGNATURE_COPY_V4,string>> = {
 SPIRAL_FIELD: '在这次回答里，有一组重要需要反复出现在渴望、敏感点和保护方式中。相似的牵引在不同场景里重新相遇，为你的星图形成交织的纹路。',
 OFF_AXIS: '你为未来选择的方向，与过去三十天的实际投入呈现出不同分布。两侧都有不同题目的支持，可以先辨认这段距离里有哪些安排和期待。',
 DEEP_WELL: '同一种需要在多个生活场景和观察来源中反复出现。不同回答向相近的位置聚集，形成这次观测中的深层引力井。',
}
export const ATLAS_SIGNATURES = Object.fromEntries(
  Object.entries(COSMIC_SIGNATURE_COPY_V4).map(([id, copy]) => {
    const key = id as keyof typeof COSMIC_SIGNATURE_COPY_V4;
    const visual = COSMIC_SIGNATURE_MAP[key];
    return [
      key,
      {
        id: key,
        chineseName: copy[1],
        englishName: copy[0],
        coreDeclaration: copy[2],
        description: OBSERVATION_COPY[key] ?? copy[3],
        motivation: copy[4],
        overlooked: copy[5],
        relationship: copy[6],
        growth: copy[7],
        shareStatement: copy[8],
        primaryStructure: STRUCTURES[key][0],
        secondaryStructure: STRUCTURES[key][1],
        tensionFeature: STRUCTURES[key][2],
        ruleId: `atlas.${key}`,
        visualComposition: visual.topology,
        motionRules: visual.motionProfile,
      },
    ];
  }),
);
