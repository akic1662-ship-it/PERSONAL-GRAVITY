import type { Observation, Pull } from "../psychology/model";
export interface CopyRule {
  copyId: string;
  moduleId: string;
  title: string;
  body: string;
  summary: string;
  requiredSignals: { observation: Observation; gravity: Pull }[];
  requiredQuestionIds: string[];
  triggerRules: string[];
  exclusionRules: string[];
  evidenceLevel: "strong";
  priority: number;
  visualEffectId: string;
}
type Pattern = readonly [
  string,
  string,
  string,
  Observation,
  Pull,
  Observation,
  Pull,
];
const patterns: Record<string, readonly Pattern[]> = {
  darkMatter: [
    [
      "quiet-understanding",
      "靠近背后的回应",
      "你在关系受到误解时在意理解，也会主动维系联系。灵魂共鸣在不同场景里留下同一条暗线，值得被你更清楚地看见。",
      "sensitivity",
      "CO",
      "action",
      "CO",
    ],
    [
      "quiet-recognition",
      "被看见的暗线",
      "你在付出被略过时在意回应，也会主动展示或打磨成果。存在证明在情绪与行动中相互呼应，构成一股可以辨认的牵引。",
      "sensitivity",
      "RE",
      "action",
      "RE",
    ],
    [
      "quiet-contribution",
      "帮助留下的微光",
      "你在事情的实际价值上停留，也会用行动提供支持。世界回响在不同情境里反复出现，为你的选择留下一条安静的线索。",
      "desire",
      "CT",
      "action",
      "CT",
    ],
  ],
  gravitationalLensing: [
    [
      "choice-lens",
      "选择权的透镜",
      "你向往自己作主，也容易被未经商量的判断触动。自由意志像一片透镜，让你更早注意到一段互动是否尊重自己的位置。",
      "desire",
      "AU",
      "sensitivity",
      "AU",
    ],
    [
      "response-lens",
      "理解的透镜",
      "你期待真诚的交流，也在被误解时感到介意。灵魂共鸣影响着你如何读懂回应，认真倾听会改变一段相处的分量。",
      "desire",
      "CO",
      "sensitivity",
      "CO",
    ],
    [
      "ability-lens",
      "能力的透镜",
      "完成难事给你满足，无法解决的问题也容易停留在心里。自我超越让你习惯从可学习、可改进的部分观察事情。",
      "desire",
      "MA",
      "sensitivity",
      "MA",
    ],
  ],
  accretionDisk: [
    [
      "unfinished-skill",
      "围绕难题旋转",
      "你容易回到未解的问题，也会在遭到否定后继续尝试。不同场景里的注意力向能力积累聚集，形成围绕自我超越的吸积盘。",
      "sensitivity",
      "MA",
      "protection",
      "MA",
    ],
    [
      "unfinished-response",
      "等待回应的光带",
      "付出是否被认真对待会触动你，面对否定时你也会争取评价。存在证明聚集了反复出现的注意力，清晰的反馈能给它一个落点。",
      "sensitivity",
      "RE",
      "protection",
      "RE",
    ],
    [
      "unfinished-order",
      "重新归位的环",
      "结果落空时你在意安排受到影响，变化来时也会建立秩序。安全锚点把散开的事情重新聚拢，提醒你先辨认能够确定的部分。",
      "sensitivity",
      "SE",
      "protection",
      "SE",
    ],
  ],
  eventHorizon: [
    [
      "choice-boundary",
      "自己的决定仍有边界",
      "你会被未经询问的判断触动，也会在额外请求出现时说明范围。自由意志的事件视界落在可协商的边界上，让靠近有一个明确的位置。",
      "sensitivity",
      "AU",
      "protection",
      "AU",
    ],
    [
      "response-boundary",
      "理解需要双向发生",
      "被误解和关系中的回应对你有分量，你也会通过交流了解距离。灵魂共鸣的边界需要真实对话，彼此能表达才有继续靠近的空间。",
      "sensitivity",
      "CO",
      "protection",
      "CO",
    ],
    [
      "stable-boundary",
      "变化需要可以依靠的底线",
      "安排落空会触动你，面对变化时你也会先确认条件。安全锚点的边界是可靠基础，让你知道哪些承诺和节奏需要被照顾。",
      "sensitivity",
      "SE",
      "protection",
      "SE",
    ],
  ],
  tidalTension: [
    [
      "freedom-connection",
      "亲近与自定方向的潮汐",
      "你向往自主，也会在关系变远时主动回应。自由意志与灵魂共鸣分别得到支持，为自己留空间和为彼此留时间都在牵引你。",
      "desire",
      "AU",
      "protection",
      "CO",
    ],
    [
      "exploration-safety",
      "远方与支点的潮汐",
      "你会被新经验吸引，也会在变化面前建立可靠安排。无限可能与安全锚点同时有位置，可以先寻找让尝试有托底的方式。",
      "desire",
      "EX",
      "protection",
      "SE",
    ],
    [
      "ability-recognition",
      "能力与回应的潮汐",
      "你从亲手完成中获得满足，付出被忽略也会触动你。自我超越和存在证明分别提供不同的回馈，两种需要可以一起被辨认。",
      "desire",
      "MA",
      "sensitivity",
      "RE",
    ],
  ],
  gravitationalCollapse: [
    [
      "choice-reframe",
      "重新调整自己的坐标",
      "你愿意让自己的选择进入日常，也在额外请求中重新说明范围。两组行动线索显示边界正在被调整，可以从下一次具体决定继续建立位置。",
      "action",
      "AU",
      "protection",
      "AU",
    ],
    [
      "method-reframe",
      "让旧方法重新聚集",
      "你在实际行动中练习能力，面对否定也会尝试不同方案。自我超越与无限可能形成重组的条件，可以把既有积累带进新的方法。",
      "action",
      "MA",
      "protection",
      "EX",
    ],
    [
      "help-reframe",
      "把帮助重新放到需要的地方",
      "你在日常中帮助别人，也会在方案被否定后询问真正的需要。世界回响提供重新调整行动的依据，让投入聚向能落地的方向。",
      "action",
      "CT",
      "protection",
      "CT",
    ],
  ],
  gravityAssist: [
    [
      "people-assist",
      "关系可以成为助推",
      "你愿意主动维系联系，面对变化也会和信任的人交流。灵魂共鸣提供可用的外部资源，一次具体的求助可以为下一步补充力量。",
      "action",
      "CO",
      "protection",
      "CO",
    ],
    [
      "practice-assist",
      "练习可以成为助推",
      "你已经把时间用于能力积累，也会在受阻时拆解问题。自我超越给改变提供现有资源，下一步可以从已经练过的部分借力。",
      "action",
      "MA",
      "protection",
      "MA",
    ],
    [
      "order-assist",
      "秩序可以成为助推",
      "你在实际生活里恢复秩序，面对变化时也会寻找可靠安排。安全锚点给新的尝试提供起点，清楚的边界能让你更安心地行动。",
      "action",
      "SE",
      "protection",
      "SE",
    ],
  ],
  stellarNursery: [
    [
      "possible-growth",
      "新方向正在获得材料",
      "你在日常里学习，也会把注意力交给陌生的方法。能力积累和新体验已经提供材料，可以为一个尚小的计划留出试验空间。",
      "action",
      "MA",
      "desire",
      "EX",
    ],
    [
      "shared-growth",
      "一起生长的空间",
      "你愿意把时间留给重要的人，也期待真诚交流。灵魂共鸣在渴望与行动里形成呼应，为一段更能表达自己的关系提供起点。",
      "action",
      "CO",
      "desire",
      "CO",
    ],
    [
      "impact-growth",
      "新的回响从行动开始",
      "你期待事情产生帮助，也已经在实际生活中提供支持。世界回响有了可用的行动基础，可以从具体需要中寻找新的方向。",
      "action",
      "CT",
      "desire",
      "CT",
    ],
  ],
};
export const PORTRAIT_RULES: CopyRule[] = Object.entries(patterns).flatMap(
  ([moduleId, units], group) =>
    units.map(([id, title, body, o1, g1, o2, g2], index) => ({
      copyId: `atlas.${moduleId}.${id}`,
      moduleId,
      title,
      body,
      summary: body.split("。")[0] + "。",
      requiredSignals: [
        { observation: o1, gravity: g1 },
        { observation: o2, gravity: g2 },
      ],
      requiredQuestionIds: [],
      triggerRules: ["每种指定信号至少一道题", "合计至少两道不同题、两个来源"],
      exclusionRules: ["相同需求的发现仅选一条", "不把单题线索写成持续行为"],
      evidenceLevel: "strong",
      priority: 100 - group * 5 - index,
      visualEffectId: moduleId,
    })),
);
