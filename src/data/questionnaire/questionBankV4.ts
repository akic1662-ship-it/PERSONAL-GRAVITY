import {
  ATLAS_SCHEMA,
  type Pull,
  type Observation,
  type SelfReference,
} from "../psychology/model";
export type AtlasQuestionId = `A4Q${string}`;
export type AtlasOptionId = `${AtlasQuestionId}_${"A" | "B" | "C" | "D"}`;
export interface PsychologicalSignal {
  id: string;
  gravityId: Pull;
  observation: Observation;
  weight: number;
}
export interface AtlasOption {
  optionId: AtlasOptionId;
  optionText: string;
  psychologicalSignals: PsychologicalSignal[];
  signalWeights: Partial<Record<Pull, number>>;
  selfReferenceType: SelfReference;
  specialType?: "NONE_APPLICABLE";
}
export interface AtlasQuestion {
  questionId: AtlasQuestionId;
  title: string;
  scenario: string;
  category: Observation;
  selfReferenceType: SelfReference;
  evidenceSource: string;
  act: number;
  options: AtlasOption[];
}
type Choice = readonly [string, Pull, Pull?];
function question(
  n: number,
  title: string,
  scenario: string,
  category: Observation,
  selfReferenceType: SelfReference,
  evidenceSource: string,
  choices: readonly Choice[],
): AtlasQuestion {
  const questionId = `A4Q${String(n).padStart(2, "0")}` as AtlasQuestionId;
  return {
    questionId,
    title,
    scenario,
    category,
    selfReferenceType,
    evidenceSource,
    act: Math.ceil(n / 7),
    options: choices.map(([optionText, primary, secondary], index) => {
      const optionId =
        `${questionId}_${["A", "B", "C", "D"][index]}` as AtlasOptionId;
      const psychologicalSignals: PsychologicalSignal[] = [
        {
          id: `${category}.${primary}`,
          gravityId: primary,
          observation: category,
          weight: secondary ? 2 : 3,
        },
      ];
      if (secondary)
        psychologicalSignals.push({
          id: `${category}.${secondary}`,
          gravityId: secondary,
          observation: category,
          weight: 1,
        });
      return {
        optionId,
        optionText,
        psychologicalSignals,
        signalWeights: Object.fromEntries(
          psychologicalSignals.map((s) => [s.gravityId, s.weight]),
        ),
        selfReferenceType,
      };
    }),
  };
}
export const ACTS = [
  { title: "WHAT PULLS YOU", chinese: "渴望与吸引" },
  { title: "WHAT YOU PROTECT", chinese: "情绪与保护" },
  { title: "WHERE YOU ARE GOING", chinese: "现实与未来" },
] as const;
export const QUESTION_BANK_V4 = {
  schema: ATLAS_SCHEMA,
  version: "4.0",
  estimatedMinutes: "5–7",
  instructions:
    "没有正确答案。请选择最接近你真实感受或通常反应的一项，不需要选择看起来更好的答案。",
  questions: [
    question(
      1,
      "突然空出的下午",
      "原定的安排取消了，你多出一个不用交代去向的下午。什么安排最让你期待？",
      "desire",
      "none",
      "time-allocation",
      [
        ["自己决定去哪里，不必配合别人的安排", "AU"],
        ["找一个聊得来的人，好好说说最近的事", "CO"],
        ["把一直想学的东西拿出来认真试一试", "MA"],
        ["沿着没走过的路逛逛，看看会遇到什么", "EX"],
      ],
    ),
    question(
      2,
      "一天结束以后",
      "你回想今天做过的事。哪一种小事最容易让你觉得，这一天过得值得？",
      "desire",
      "none",
      "achievement",
      [
        ["原本混乱的事情理顺了，明天心里有底", "SE"],
        ["自己的努力被注意到，有人认真说了谢谢", "RE"],
        ["帮一个人解决了麻烦，对方轻松了不少", "CT"],
        ["一件原本不会做的事，终于独立做成了", "MA"],
      ],
    ),
    question(
      3,
      "收到一条消息",
      "手机亮起，你看见一条意料之外的消息。哪种内容会让你最想立刻点开？",
      "desire",
      "none",
      "attention",
      [
        ["熟悉的人说，有件心事只想和你聊聊", "CO"],
        ["有人邀请你去试一个从没接触过的活动", "EX"],
        ["你之前做的东西被认可，想听听你的想法", "RE"],
        ["有人说，你上次的建议真的帮到了他", "CT"],
      ],
    ),
    question(
      4,
      "一起安排周末",
      "几个人正在讨论周末怎么过。你最希望最后的安排保留什么？",
      "desire",
      "none",
      "time-allocation",
      [
        ["留一段可以自由安排、不用解释的时间", "AU"],
        ["把时间地点定清楚，不必临时反复改动", "SE"],
        ["大家有机会认真相处，聊到彼此在意的事", "CO"],
        ["至少尝试一件和以往周末不一样的事情", "EX"],
      ],
    ),
    question(
      5,
      "完成一件难事",
      "一件准备很久的事情终于结束。回想过程，你最想保留哪种感受？",
      "desire",
      "none",
      "achievement",
      [
        ["原来我能做到，比开始时更有把握了", "MA"],
        ["按自己认可的方法完成，没有丢掉初衷", "AU"],
        ["投入得到了认真的反馈，有人看见我的价值", "RE"],
        ["事情确实带来帮助，付出的时间有了去处", "CT"],
      ],
    ),
    question(
      6,
      "重新整理房间",
      "你整理房间，决定留出一个每天都能使用的小角落。你会最想拿它做什么？",
      "desire",
      "none",
      "home",
      [
        ["放下固定用品，让日常可以安稳有序地进行", "SE"],
        ["练习一项技能，慢慢看见自己的进步", "MA"],
        ["摆上新鲜材料，随时试试突然想到的点子", "EX"],
        ["让朋友坐得舒服，可以自然地待在一起", "CO"],
      ],
    ),
    question(
      7,
      "一段无人安排的时间",
      "如果接下来一周每天都能留出半小时，你更愿意把它留给哪件事？",
      "desire",
      "none",
      "time-allocation",
      [
        ["推进一个由自己决定、暂时不用解释的计划", "AU"],
        ["把最近积累的杂事处理好，让生活轻一些", "SE"],
        ["整理一个想展示的成果，听听认真的反馈", "RE"],
        ["持续帮助一个人，把说过的支持落到实处", "CT"],
      ],
    ),
    question(
      8,
      "解释没有被听见",
      "你认真解释了一件事，对方仍按自己的理解评价你。哪一点最让你介意？",
      "sensitivity",
      "none",
      "misunderstanding",
      [
        ["没有问过我的意见，就替我决定了我是谁", "AU"],
        ["已经说得很认真，却仍然没被真正理解", "CO"],
        ["我的付出好像被轻轻带过，没有被当回事", "RE"],
        ["事情一直说不清楚，也找不到解决的办法", "MA"],
      ],
    ),
    question(
      9,
      "好意打乱安排",
      "你答应帮忙后，对方又加了不少事情，原来的计划被打乱了。你通常先做什么？",
      "protection",
      "none",
      "requests",
      [
        ["重新说明能帮到哪里，把自己的时间留出来", "AU", "SE"],
        ["和对方谈谈难处，希望一起商量如何安排", "CO", "AU"],
        ["把任务拆开，先解决最关键的那部分", "MA", "CT"],
        ["重新排好顺序，先让接下来几天有个着落", "SE", "MA"],
      ],
    ),
    question(
      10,
      "认真准备却落空",
      "你为一件事准备了很久，结果没有达到预期。什么最容易在脑中停留？",
      "sensitivity",
      "none",
      "setback",
      [
        ["不知道哪里出了问题，担心自己还做不到", "MA"],
        ["别人会不会因此低估我之前付出的努力", "RE"],
        ["接下来的安排受影响，原有节奏也被打乱", "SE"],
        ["那次难得的尝试机会，就这样错过了", "EX"],
      ],
    ),
    question(
      11,
      "联系慢慢变少",
      "一个重要的人最近联系少了，几次聊天也很短。你更可能先怎么做？",
      "protection",
      "none",
      "distance",
      [
        ["找个合适的时机问问，想知道彼此怎么了", "CO"],
        ["先守住自己的安排，给彼此一些独立空间", "AU"],
        ["约一个确定的时间见面，让联系有个着落", "SE", "CO"],
        ["问问对方有没有困难，看看能帮上什么", "CT", "CO"],
      ],
    ),
    question(
      12,
      "做过的事被略过",
      "大家回顾一件合作完成的事，你承担的部分没有被提到。你最介意什么？",
      "sensitivity",
      "none",
      "visibility",
      [
        ["别人不知道我付出了什么，也没有认真回应", "RE"],
        ["大家之间的理解似乎少了一点，我有些疏远", "CO"],
        ["实际效果不清楚，不知道这件事到底帮了谁", "CT"],
        ["自己真正想做的部分，一直没机会按想法完成", "AU"],
      ],
    ),
    question(
      13,
      "变化来得太快",
      "熟悉的安排突然要改变，很多细节还没确定。你会先用哪种方式应对？",
      "protection",
      "none",
      "uncertainty",
      [
        ["问清底线和时间，先建立一个可靠的安排", "SE"],
        ["先试一条新路，看看变化能打开什么机会", "EX"],
        ["找信任的人交流，不想独自消化所有变化", "CO"],
        ["给自己留出选择空间，再决定接下来怎么走", "AU", "EX"],
      ],
    ),
    question(
      14,
      "意见被否定以后",
      "你提出一个认真想过的建议，被很快否定了。之后你更可能做什么？",
      "protection",
      "none",
      "rejection",
      [
        ["再做一轮尝试，用具体结果弄清是否可行", "MA"],
        ["找机会说明投入，争取一次认真的评价", "RE"],
        ["换一种办法，寻找原方案之外的可能", "EX"],
        ["问清大家真正需要什么，重新调整帮助的方式", "CT"],
      ],
    ),
    question(
      15,
      "最近三十天",
      "除去必须完成的工作和责任，你最近主动投入最多空闲时间的事情更接近哪一种？",
      "action",
      "actual",
      "recent-time",
      [
        ["独自推进个人计划，安排真正属于自己的时间", "AU"],
        ["主动聊天和见面，维系自己重要的关系", "CO"],
        ["学习、练习和解决问题，打磨一项具体能力", "MA"],
        ["整理积累的事情，让日常重新变得有序", "SE"],
      ],
    ),
    question(
      16,
      "最近一次主动选择",
      "回想最近一个月，下面哪件事最接近你实际主动做过的选择？",
      "action",
      "actual",
      "recent-choice",
      [
        ["试了一个新地方、新兴趣或从没用过的方法", "EX"],
        ["展示或改进自己的成果，主动征求了反馈", "RE"],
        ["腾出时间帮别人处理问题，持续提供支持", "CT"],
        ["以上都不适用，最近没有类似的主动选择", "SE"],
      ],
    ),
    question(
      17,
      "可以调整的日常",
      "设想你正在安排几年后的普通一天。你最希望今天的哪一部分发生改变？",
      "desire",
      "ideal",
      "future-day",
      [
        ["重要安排能由自己决定，按认可的节奏生活", "AU"],
        ["身边有人理解真实的我，相处时不用伪装", "CO"],
        ["每天能接触新的事物，仍然有想尝试的方向", "EX"],
        ["做的事情能帮助到别人，留下具体的影响", "CT"],
      ],
    ),
    question(
      18,
      "想再拥有的片刻",
      "回想过去几年，你最希望未来能再次拥有哪一种普通时刻？",
      "desire",
      "ideal",
      "valued-memory",
      [
        ["一件原本不会的事终于做成，发现自己进步了", "MA"],
        ["日常安稳可靠，可以放心投入眼前的事情", "SE"],
        ["努力被认真对待，不必反复证明自己的价值", "RE"],
        ["一次真诚的交流，让我感到彼此靠得很近", "CO"],
      ],
    ),
    question(
      19,
      "别人眼中的可靠",
      "有人对你说，希望你以后成为一个更可靠的人。你最容易觉得自己应该做到什么？",
      "protection",
      "ought",
      "social-expectation",
      [
        ["少让别人担心，把生活和承诺安排得稳妥", "SE"],
        ["把事情做到位，有能力独立处理遇到的难题", "MA"],
        ["照顾重要的人的感受，及时回应他们的需要", "CO"],
        ["做出让人认可的成果，不辜负别人对我的期待", "RE"],
      ],
    ),
    question(
      20,
      "总被挪走的时间",
      "最近一个月，你曾想为自己留出一段时间，最后却做了别的事。更接近哪种情况？",
      "action",
      "actual",
      "recent-tradeoff",
      [
        ["个人计划暂缓了，先回应重要的人的需要", "CO"],
        ["新尝试暂缓了，先把生活的基础安排稳妥", "SE"],
        ["休息和整理暂缓了，先把想练习的事情做完", "MA"],
        ["以上都不适用，最近没有这样的时间取舍", "SE"],
      ],
    ),
    question(
      21,
      "下一步的选择",
      "接下来几个月，你有机会为一种变化持续留出时间。哪一种最值得你开始？",
      "desire",
      "ideal",
      "next-step",
      [
        ["重新安排生活，给自主选择和新尝试更多空间", "AU", "EX"],
        ["建立更稳定的联系，也把日常基础照顾好", "CO", "SE"],
        ["完成一个有挑战的成果，让能力得到认真回应", "MA", "RE"],
        ["参与有实际帮助的事情，持续看见它的影响", "CT"],
      ],
    ),
  ],
};
// NONE_APPLICABLE is an answered observation, never a security score or a missing answer.
for (const n of [16, 20]) {
  const option = QUESTION_BANK_V4.questions[n - 1]!.options[3]!;
  option.specialType = "NONE_APPLICABLE";
  option.psychologicalSignals = [];
  option.signalWeights = {};
}
export const QUESTION_MAP = Object.fromEntries(
  QUESTION_BANK_V4.questions.map((q) => [q.questionId, q]),
) as Record<AtlasQuestionId, AtlasQuestion>;
export const gravitySignalMatrix = Object.fromEntries(
  QUESTION_BANK_V4.questions.flatMap((q) =>
    q.options.map((o) => [o.optionId, o.psychologicalSignals]),
  ),
);
