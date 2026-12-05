/** Product journey copy. Stable IDs keep narrative text separate from scoring. */
export const JOURNEY_COPY = {
  splash: {
    title: 'PERSONAL GRAVITY',
    subtitle: '个人引力图谱',
    introduction: [
      '万物在宇宙中沉默地彼此弯曲。',
      '在你尚未察觉的暗处，总有几股无声的重力，',
      '悄悄决定了你向何处倾斜、为何处停留。',
    ],
    parameters: '21 枚观测样本 · 约 4 分钟 · 建议在无人打扰的片刻开启',
    cta: '进入深空观测',
  },
  briefing: {
    title: '在校准坐标之前',
    paragraphs: [
      '这里没有标准答案，亦无高下之分。',
      '世间已有太多声音替你命名；接下来的几分钟，请暂且屏蔽外界的重力，仅凭本能的微弱悸动做出选择。',
      '你不必回答“应该成为谁”，只需如实记录“此刻正被什么牵引”。',
    ],
    cta: '开始第一次观测',
  },
  quiz: {
    progressPrefix: 'OBSERVATION',
    previous: '回溯上一坐标',
    idleHint: '无需反复权衡，第一瞬的微光往往最诚实。',
    idleAfterMs: 12000,
    exit: {
      title: '暂别这片星野？',
      body: '尚未收敛的信号将会散入真空，下次归来需重新校准坐标。',
      continue: '继续观测',
      leave: '离开星图',
    },
  },
  report: {
    eyebrow: 'OBSERVATION COMPLETE · PRIVATE ATLAS',
    introduction: '以下并非对你的定义，仅是此刻你灵魂重力场的一次真实切片。',
    closing: [
      '宇宙仍在膨胀，而你的星图亦非永恒不变的碑石。',
      '若干月后，当你走过新的潮汐与暗夜，',
      '欢迎回到这里，看看自己的轨道偏转了几度。',
    ],
    save: '封存今夜星图',
    retake: '重新校准坐标',
  },
  invitation: {
    eyebrow: 'BINARY SYSTEM · DUAL-ORBIT OBSERVATION',
    title: '向另一颗星球发出一束光',
    paragraphs: [
      '每颗星球都在独自运转，直到另一股引力闯入它的光锥。',
      '将你的星图坐标寄给某个人——不必改变彼此的航线，只是安静地看一看，当两片宇宙相遇，会激起怎样的潮汐、共振，或是温柔的视差。',
    ],
    cta: '寄出我的星图坐标',
    shareTitle: '我寄给你一枚今夜的星图坐标',
    shareSubtitle: '在亿万光年的静默里，邀请你与我合绘一片双星星图。',
    receiverEyebrow: 'INCOMING SIGNAL · BINARY INVITATION',
    receiverTitle: '你收到了一枚来自深空的坐标',
    receiverFirstLine: '向你投递了 TA 的引力场信号。',
    receiverLines: [
      'TA 想在浩瀚暗夜里，与你做一次静默的双星观测——',
      '看看你们是彼此共振的恒星、互为昼夜的双星，',
      '还是在某个奇迹时刻偶然交错的两道星轨。',
    ],
    receiverCta: '进入观测',
    waitingEyebrow: 'SIGNAL SENT · WAITING FOR ECHO',
    waiting:
      '你的坐标已发往深空。宇宙辽阔，信号抵达需要一点时间——待对方回应之后，这片双星星图便会为你亮起。',
    loading: [
      '正在将两份独立的星图置入同一片暗夜……',
      '测算双核之间的共同质心与引力共振……',
      '正在辨认你们的洛希极限，与最安稳的拉格朗日点……',
      '两道星轨已交汇，正在显影你们的宇宙关系。',
    ],
    loadingIntervalMs: 1400,
  },
} as const
export const CALCULATION_STAGES = [
  {
    id: 'receiving',
    start: 0,
    english: 'RECEIVING PULSES',
    text: '正在接收 21 枚来自直觉深处的微弱脉冲……',
  },
  {
    id: 'filtering',
    start: 0.2,
    english: 'FILTERING NOISE',
    text: '正在滤除世俗的杂音与不属于你的惯性……',
  },
  {
    id: 'measuring',
    start: 0.45,
    english: 'MEASURING INCLINATION',
    text: '正在丈量你的渴望、防线与步履之间的轨道倾角……',
  },
  {
    id: 'locating',
    start: 0.7,
    english: 'LOCATING BARYCENTER',
    text: '在沉默的缝隙里，捕捉未曾言明的暗物质与质心……',
  },
  {
    id: 'converged',
    start: 0.9,
    english: 'CURVATURE CONVERGED',
    text: '时空曲率已收敛。今夜的星图，只为你显影。',
  },
] as const
export function calculationStage(progress: number) {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0
  return [...CALCULATION_STAGES].reverse().find((stage) => p >= stage.start)!
}
/** Presentation progress spans the existing synthesis and full reveal, without changing either engine. */
export function observationProgress(
  phase: 'synthesis' | 'reveal',
  progress: number,
  synthesisMs: number,
  revealMs: number,
) {
  const p = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0
  const total = synthesisMs + revealMs
  return phase === 'synthesis'
    ? (p * synthesisMs) / total
    : (synthesisMs + p * revealMs) / total
}
