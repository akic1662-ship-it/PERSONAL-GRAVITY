import { COSMIC_SIGNATURE_COPY_V4 } from '../cosmicSignatureCopyV4'
import { COSMIC_SIGNATURE_MAP } from '../cosmicSignatures'
const STRUCTURES = {
  ONE_TRUE_CENTER: [
    '单一引力核占据压倒性质量，在多重观测维度的交汇处岿然不动',
    '外围星带以低频微光伴行，保留余地而不扰动主轴',
    '所有取舍皆向内收敛，服从同一把沉默而严苛的标尺',
  ],
  DOUBLE_GRAVITY: [
    '双主核质量旗鼓相当，在相互绕转中共同锚定星图重心',
    '其余引力退居远轨，与双核之间隔着清晰可辨的星际暗带',
    '两份渴望各自保有独立的回声，在共生与撕扯间维持着微妙的动态平衡',
  ],
  MANY_BODY_THEORY: [
    '三股以上显著引力彼此扰动，织就开放而立体的多中心星网',
    '多枚星核共同参与秩序的编织，没有任何单一力量拥有绝对霸权',
    '重心随心境与时节流动，美感诞生于永不停歇的动态重组之中',
  ],
  DEEP_WELL: [
    '同一份核心渴望穿透多重表象，向同一个坐标剧烈坍缩',
    '白日的向往与暗夜的防线同频共振，层层加深了引力井的深度',
    '极高的精神密度赋予你深沉定力，也伴生着难以轻易抽离的情感惯性',
  ],
  OFF_AXIS: [
    '现实的行动轨迹与未来的理想坐标之间，展开了一道清晰可测的夹角',
    '“当下的重力”与“远方的牵引”各自携带着不容忽视的真实证据',
    '现实与理想之间的时差，正悄然酝酿着一次彻底变轨的势能',
  ],
  SPIRAL_FIELD: [
    '同一组核心母题在渴望、痛点与防线之间往复押韵，层层回响',
    '不同维度的心理轨迹相互缠绕，在静默中勾勒出独特的星云纹路',
    '相似的主题反复归来，在宿命的重演与自我觉醒之间螺旋演进',
  ],
  DEEP_DRIFT: [
    '七重引力如星尘般舒展铺陈，无任何单一核心施加排他性的捕获',
    '各维度保持清淡而均衡的呼吸，整个星图处于高度敞开的游弋态',
    '轻盈的弱引力场保留了珍贵的留白，静候一次由心而发的自主点火',
  ],
  CHAOTIC_ATTRACTOR: [
    '深层防御本能与理想奔赴方向正面交锋，激荡出高密度的心理势能',
    '多股引力皆具备不容忽略的重量，在彼此拉扯间旋转出独特的漩涡',
    '剧烈的内在冲突从非无意义的杂音，而是灵魂拒绝麻木的滚烫证明',
  ],
} as const
export const ATLAS_SIGNATURES = Object.fromEntries(
  Object.entries(COSMIC_SIGNATURE_COPY_V4).map(([id, copy]) => {
    const key = id as keyof typeof COSMIC_SIGNATURE_COPY_V4
    const visual = COSMIC_SIGNATURE_MAP[key]
    return [
      key,
      {
        id: key,
        chineseName: copy[1],
        englishName: copy[0],
        coreDeclaration: copy[2],
        description: copy[3],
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
    ]
  }),
)
