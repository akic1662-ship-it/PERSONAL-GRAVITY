import type { BehaviorSignalId, GravityPortraitModuleId, OptionId } from '../types/profile'
import type { CelestialBodyId } from '../types/universe'

export const PORTRAIT_SECTIONS: Record<GravityPortraitModuleId, readonly [string, string]> = {
  center: ['CENTER OF GRAVITY · 你的引力中心', 'What holds your universe together?'],
  orbit: ['ORBITAL PATTERN · 你的运行轨迹', 'Where does your energy go?'],
  tension: ['GRAVITATIONAL TENSION · 你的引力冲突', 'What pulls you in different directions?'],
  outer: ['OUTER ORBIT · 你的外围轨道', 'What has been left at the edges?'],
  next: ['NEXT TRAJECTORY · 你想驶向的轨道', 'Where do you want your universe to move?'],
}

export const VALUE_COPY: Record<CelestialBodyId, {
  name: string
  center: string
  want: string
  next: string
}> = {
  AU: { name: '自主引力', center: '由自己决定生活的走向', want: '可以自己安排的时间与决定权', next: '把更多生活决定放回自己的轨道' },
  CO: { name: '联结引力', center: '维系长久而深的联结', want: '和重要的人共享的日常', next: '让重要的人留在我能持续陪伴的轨道里' },
  CR: { name: '创造引力', center: '把自己的想法做成作品', want: '能持续动手和表达的空间', next: '让更多只有我能表达的想法进入创作轨道' },
  AC: { name: '成就引力', center: '完成曾经以为做不到的事', want: '能检验自己能力边界的挑战', next: '把曾经做不到的事纳入下一段轨道' },
  SE: { name: '安全引力', center: '建立可以依靠的稳定生活', want: '可预期的日常与能保留的生活支点', next: '让下一段轨道有能长期依靠的节奏' },
  EX: { name: '探索引力', center: '让新的可能性进入生活', want: '能亲身尝试的新经验', next: '把曾经只敢想象的地方纳入我的航线' },
  ME: { name: '意义引力', center: '把精力给自己认可的事', want: '能感到投入有价值的行动', next: '让每一次投入更接近我认可的生活轨道' },
}

export const THOUGHT_COPY: Partial<Record<OptionId, string>> = {
  Q01_A: '一件想做而未完成的事',
  Q01_B: '某句话或一段还没理顺的关系',
  Q01_C: '新鲜经历和还未尝试的可能',
  Q01_D: '明天的安排与未定事项',
  Q01_E: '关于自己、生活或未来的问题',
}

export const SIGNAL_COPY: Partial<Record<BehaviorSignalId, string>> = {
  intrinsic_satisfaction: '作品达到自己想要的样子，本身就有分量',
  external_recognition: '作品得到真正懂它的人回应，会更有分量',
  reward_calculation: '投入的时间是否值得，会改变作品对你的牵引',
  evaluation_independence: '少考虑他人的评价，让创作更轻松',
  relationship_repair: '试着开口打破沉默',
  boundary_respect: '把空间留给彼此',
  rumination_tendency: '回看对话，弄清发生了什么',
  emotional_withdrawal: '维持联系，同时收回一部分情感投入',
  risk_openness: '即使要放下现有的一部分，也愿意进入未知',
  information_seeking: '等信息足够，再改变轨道',
  compromise_seeking: '为改变寻找能保留两边的第三条轨道',
  security_preference: '先留在熟悉而稳定的轨道',
  unfinished_creation: '写满想法却未完成的笔记本',
  relational_memory: '和曾经重要的人有关的旧信',
  past_identity: '让你想起曾经无所畏惧的物品',
  missed_exploration: '一张通往未到之地的旧票',
  adaptive_action: '找一条替代线路，让在意的事继续',
  acceptance: '留出消化失望的时间，再接纳新情况',
  self_doubt: '重新辨认那份期待还值不值得跟随',
  avoidance: '暂时把注意力移去另一条轨道',
}

export const RECENT_ORBIT_COPY: Partial<Record<BehaviorSignalId, readonly [string, string]>> = {
  personal_project: ['个人计划与作品', '继续推进自己的计划与未完作品'],
  relational_time: ['相处与陪伴', '和重要的人见面、聊天或相伴'],
  novelty_seeking: ['新鲜事物与兴趣', '接触新鲜事物并顺着兴趣探索'],
  order_restoration: ['整理与恢复秩序', '整理日常、处理琐事并恢复秩序'],
  reflective_time: ['阅读与独处思考', '阅读、思考或留在自己的思绪里'],
}

export const TENSION_COPY = {
  autonomyConnection: '关系遇到沉默时，你会收回一部分情感投入。未来选择却反复把长久联结留在中心。引力张力可能出现在这里：维持联系的同时，你要决定愿意靠近多少。',
  connectionAutonomy: '关系出现沉默时，你愿意主动打开对话。未来选择却反复把自主留在中心。两股引力可以共存，张力可能出现在你想主动靠近、也想保留自己决定节奏的时候。',
  securityExploration: '改变生活的岔口让你选择熟悉的轨道，原定计划走不通时你也倾向先接受变化或暂缓处理。未来的取舍却把未知放在前面。两股引力可能在要为新尝试付出稳定成本时相遇。',
  explorationSecurity: '生活岔口让你愿意走向未知，原定计划变化时你也愿意另找路线。未来的取舍却反复把稳定放在中心。张力可能出现在你愿意改道、又希望新生活可以长期依靠的时候。',
  alignment: '你为未来保留的一股引力，也在最近空闲时间的选择中留下了轨迹。这组选择呈现出局部轨道对齐。',
  quiet: '这组选择还没有形成一对足够清晰、彼此拉扯的引力。情境中的取舍，可以先视为各自轨道上的选择。',
} as const

export const OUTER_COPY: Partial<Record<CelestialBodyId, string>> = {
  CR: '把还想完成的构思重新做成作品',
  CO: '让一段在意的联结重新得到一点时间',
  AU: '给自己留一段可以独立决定的空间',
  EX: '把一项尚未尝试的可能带进日常',
}

export const REDUCED_PULL_COPY: Partial<Record<OptionId, string>> = {
  Q08_D: '你想减弱替所有人的期待负责的牵引',
  Q08_G: '你想减弱对稳定随时会失去的担忧',
  Q07_E: '你想减弱未知与变化带来的担忧',
}
