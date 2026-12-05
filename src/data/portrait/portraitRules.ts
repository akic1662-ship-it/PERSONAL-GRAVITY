import type { Observation, Pull } from '../psychology/model'
export interface CopyRule {
  copyId: string
  moduleId: string
  title: string
  body: string
  summary: string
  requiredSignals: { observation: Observation; gravity: Pull }[]
  requiredQuestionIds: string[]
  triggerRules: string[]
  exclusionRules: string[]
  evidenceLevel: 'strong'
  priority: number
  visualEffectId: string
}
type Pattern = readonly [
  string,
  string,
  string,
  Observation,
  Pull,
  Observation,
  Pull,
]
const patterns: Record<string, readonly Pattern[]> = {
  darkMatter: [
    [
      'quiet-understanding',
      '未曾宣之于口的回声',
      '被误读时心底掠过的寒意，与你主动维系联系时的温柔，原是同一片暗物质的两种显影。灵魂共鸣犹如一条不可见的星河，早已在你未曾察觉的暗处，悄然牵引着你靠近世界的姿势。',
      'sensitivity',
      'CO',
      'action',
      'CO',
    ],
    [
      'quiet-recognition',
      '暗处微亮的那束光',
      '你表面或许淡然如水，但付出被轻描淡写略过时的失落，与你独自反复打磨作品的较真，早已泄露天机。存在证明正以沉默的引力牵动着你——你其实比自己承认的，更渴望一双真正看见你的眼睛。',
      'sensitivity',
      'RE',
      'action',
      'RE',
    ],
    [
      'quiet-contribution',
      '悄然渡人的暗流',
      '你总在心中暗暗掂量一件事是否真切地照拂了他人，也在寻常岁月里不动声色地托举过旁人的难处。世界回响如一条静默的地下河，潜行在你每一次看似平淡的选择之下，汇成你独有的星海。',
      'desire',
      'CT',
      'action',
      'CT',
    ],
  ],
  gravitationalLensing: [
    [
      'choice-lens',
      '主权的透镜',
      '你渴慕亲手掌舵，亦对未经商量的越界格外警觉。自由意志犹如一片高倍率引力透镜，总令你在一段关系尚处微末之际，便先人一步看穿：来者究竟是愿与你并肩的同行人，还是企图替你改写航线的支配者。',
      'desire',
      'AU',
      'sensitivity',
      'AU',
    ],
    [
      'response-lens',
      '倾听的透镜',
      '你期待灵魂相认的彻夜长谈，亦会在鸡同鸭讲的敷衍里骤然感到彻骨的冷。灵魂共鸣弯曲了你审视人心的光线——一句漫不经心的应付，与一次全神贯注的倾听，在你眼中间隔着整整一光年。',
      'desire',
      'CO',
      'sensitivity',
      'CO',
    ],
    [
      'ability-lens',
      '刻度的透镜',
      '亲手攻克难关令你心生欢喜，悬而未解的困局则会在你心头反复盘旋。自我超越为你装上了一枚特殊的透镜：直面风浪时，你第一眼捕捉的往往不是委屈，而是自己尚可将哪一块棱角磨得更为锋利。',
      'desire',
      'MA',
      'sensitivity',
      'MA',
    ],
  ],
  accretionDisk: [
    [
      'unfinished-skill',
      '围绕峭壁旋转的星尘',
      '越是尚未解开的难题，越能牢牢缚住你的凝视；即便遭遇否决，你依然忍不住想再做一轮沉静的验证。散落的注意力正向着能力核心高速旋卷，在你周身聚起一道炽热而倔强的吸积盘。',
      'sensitivity',
      'MA',
      'protection',
      'MA',
    ],
    [
      'unfinished-response',
      '悬停在半空的回音带',
      '倾注的心血是否被郑重对待深深牵动着你，遭遇轻视时你亦会挺身争取一次公正的审视。存在证明将你的心神聚拢成一圈明亮而焦灼的光带——唯有清晰诚实的回响，方能让这场旋转归于宁静。',
      'sensitivity',
      'RE',
      'protection',
      'RE',
    ],
    [
      'unfinished-order',
      '重塑秩序的星环',
      '计划落空会令你体验到一阵真实的失重，而风浪初起时，你本能地会先动手修筑堤坝。安全锚点正将失控的碎片一寸寸收回轨道，低声提醒你：身处迷雾之中，先握紧掌心尚可确信的那几颗星。',
      'sensitivity',
      'SE',
      'protection',
      'SE',
    ],
  ],
  eventHorizon: [
    [
      'choice-boundary',
      '不可逾越的航线边界',
      '他人擅自替你下定义会令你隐隐刺痛，被无休止地加码时你也会亮出清晰的界碑。你的事件视界就刻在“尊重主权”的临界线上——一旦越过此线，再炽热的善意也会在你这里骤然失去引力。',
      'sensitivity',
      'AU',
      'protection',
      'AU',
    ],
    [
      'response-boundary',
      '缄默之外的双向之门',
      '被误解的分量你刻骨铭心，察觉距离拉远时你亦会鼓起勇气叩门问清原委。灵魂共鸣的事件视界要求绝对的诚实与双向：唯有彼此皆敢卸下伪装吐露真言，星光才穿得过横亘其间的尘埃。',
      'sensitivity',
      'CO',
      'protection',
      'CO',
    ],
    [
      'stable-boundary',
      '风暴里的底线坐标',
      '失序的落空最容易掏空你的心力，变故突至时你总会第一时间确认底线与锚点。安全锚点忠实守卫着你的事件视界——任何关系与远航，都必须先经得起可靠与兑现的静默检验。',
      'sensitivity',
      'SE',
      'protection',
      'SE',
    ],
  ],
  tidalTension: [
    [
      'freedom-connection',
      '孤岛与拥抱的潮汐',
      '你迷恋独自启程的清冽自由，却又在重要之人渐行渐远时忍不住伸手挽留。自由意志与灵魂共鸣在你心海激起了温柔而疼痛的潮汐：一边畏惧靠得太近会溶解自我，一边忧虑退得太远会错失彼此。',
      'desire',
      'AU',
      'protection',
      'CO',
    ],
    [
      'exploration-safety',
      '远帆与泊位的潮汐',
      '你的目光始终越过群山望向未知，双足却在动荡袭来时本能地寻找稳固的礁石。无限可能与安全锚点同时牵扯着你的衣角——其实不必非此即彼，先造一艘足以抵御风浪的船，再去闯那片未曾命名的海。',
      'desire',
      'EX',
      'protection',
      'SE',
    ],
    [
      'ability-recognition',
      '独行与灯火的潮汐',
      '你享受独自破局时那份克制的快感，却也无法对付出被视而不见保持彻底的淡漠。自我超越与存在证明正悄然拉锯：一半的你只求问心无愧，另一半的你，依然盼望远方亮起一盏读懂你的孤灯。',
      'desire',
      'MA',
      'sensitivity',
      'RE',
    ],
  ],
  gravitationalCollapse: [
    [
      'choice-reframe',
      '在向内收缩中校准原点',
      '你正将生活的主权一寸寸收归日常，亦在遭遇越界时学着更果决地亮出底线。这并非退缩，而是一次必要的引力坍缩——剥离多余的迁就之后，你的坐标核心正变得前所未有地澄明而致密。',
      'action',
      'AU',
      'protection',
      'AU',
    ],
    [
      'method-reframe',
      '旧星尘的坍缩与新生',
      '平日里你在静默中扎实磨炼技艺，遇阻时又敢于推倒重来、另辟蹊径。自我超越的沉潜与无限可能的轻盈正在你体内坍缩重组——你已积蓄了足够将旧日积淀酿成崭新解法的密度。',
      'action',
      'MA',
      'protection',
      'EX',
    ],
    [
      'help-reframe',
      '让善意坠向真正的裂隙',
      '你素来习惯向人伸手，在方案受挫后亦会沉心追问对方真正的渴求。世界回响正替你提纯行动的质地——告别徒劳的自我消耗，将有限的光，精准投向真正渴望被照亮的裂缝。',
      'action',
      'CT',
      'protection',
      'CT',
    ],
  ],
  gravityAssist: [
    [
      'people-assist',
      '借由他人的引力加速',
      '你用心浇灌着生命里珍贵的联结，起风时亦懂得向信得过的人借一缕光。灵魂共鸣早已成为你星图里的引力弹弓——不必凡事皆孤身硬扛，一次卸下防备的诚实求助，便足以送你跃上下一段航程。',
      'action',
      'CO',
      'protection',
      'CO',
    ],
    [
      'practice-assist',
      '以练就的骨血为借力点',
      '你把光阴诚实地交付给了打磨能力，遇上死结时亦懂得冷静拆解。自我超越为你埋下了最忠实的引力助推器——下次渴望跃迁之时，你过往在暗处流过的每一滴汗，都将稳稳托你升空。',
      'action',
      'MA',
      'protection',
      'MA',
    ],
    [
      'order-assist',
      '从秩序的甲板上起飞',
      '你在日常里亲手安顿着微小的秩序，面对变故也熟知如何先稳住阵脚。安全锚点从来不是困囿你的枷锁，而是你的引力助推器——正因身后留着坚固的港湾，你才敢向更幽深的未知迈步。',
      'action',
      'SE',
      'protection',
      'SE',
    ],
  ],
  stellarNursery: [
    [
      'possible-growth',
      '正在暗夜里凝聚的星云',
      '你一边在脚下笃定地深耕技艺，一边将好奇心探向从未涉足的疆域。沉厚的积淀与新鲜的星尘正在碰撞升温——一片专属于你的恒星诞生区已然微亮，值得为那个尚且幼小的念头腾出一片试验场。',
      'action',
      'MA',
      'desire',
      'EX',
    ],
    [
      'shared-growth',
      '彼此照亮的孕星之地',
      '你舍得将稀缺的空白留给重要之人，亦渴盼坦诚无伪的灵魂深谈。灵魂共鸣在心动与步履之间形成了罕见的共振——在你们之间，正悄然酝酿着一片允许彼此毫无保留生长的新星云。',
      'action',
      'CO',
      'desire',
      'CO',
    ],
    [
      'impact-growth',
      '微光汇成的星诞区',
      '你向往在人间留下有温度的印记，亦早已在寻常日子里默默向世界递出过援手。世界回响已攒足了点燃新星的尘埃——从眼前最具体的一点渴求出发，更辽阔的回声正静候被你唤醒。',
      'action',
      'CT',
      'desire',
      'CT',
    ],
  ],
}
export const PORTRAIT_RULES: CopyRule[] = Object.entries(patterns).flatMap(
  ([moduleId, units], group) =>
    units.map(([id, title, body, o1, g1, o2, g2], index) => ({
      copyId: `atlas.${moduleId}.${id}`,
      moduleId,
      title,
      body,
      summary: body.split('。')[0] + '。',
      requiredSignals: [
        { observation: o1, gravity: g1 },
        { observation: o2, gravity: g2 },
      ],
      requiredQuestionIds: [],
      triggerRules: ['每种指定信号至少一道题', '合计至少两道不同题、两个来源'],
      exclusionRules: ['相同需求的发现仅选一条', '不把单题线索写成持续行为'],
      evidenceLevel: 'strong',
      priority: 100 - group * 5 - index,
      visualEffectId: moduleId,
    })),
)
