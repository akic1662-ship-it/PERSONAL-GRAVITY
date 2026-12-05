# PERSONAL GRAVITY · AN ATLAS OF YOUR INNER UNIVERSE

本轮为可以本地运行的 21 题 Atlas 重构。现有 Vue 3、PixiJS/WebGL、GLSL、七种天体与物理系统继续由共享宇宙引擎渲染。线上部署尚未执行。

## 心理模型与题库

- 配置入口为 `src/data/psychology/model.ts`。AU/CO/MA 参考自我决定理论中的 autonomy、relatedness、competence。SE/EX 借鉴 Schwartz 的 security、stimulation 与 self-direction。RE 参考社会计量器与认可研究，CT 参考意义与亲社会价值研究。
- 理论参考用于构念设计。题目、选项权重及阈值是原创产品规则，尚未经信效度验证。产品不会输出临床判断。
- MA 的英文采用 MASTERY。
- 题库位于 `src/data/questionnaire/questionBankV4.ts`，完整 21 题、84 个选项，三个阶段各七题。使用新 A4Q01–A4Q21 ID，结构标识为 `personal-gravity-atlas-21`，五项版本均为 4.0，和此前九题 V4 分开存储。
- 每个有效选项总信号权重为 3，可分成 2+1。Q16_D 与 Q20_D 是明确的无适用答案，提供零信号，作为已作答记录保存。

四个观察层独立记录 raw、normalized、activeWeight、contributions 与每种引力的题号、选项号、信号和来源。渴望由 Q01–Q07 提供，敏感点由 Q08/Q10/Q12 提供，保护由 Q09/Q11/Q13/Q14 提供，行动由 Q15/Q16/Q20 提供。

现实自我来自 Q15/Q16/Q20，理想来自 Q17/Q18/Q21，应该自我来自 Q19。应该自我只有一题，因此仅作为明确表达的弱线索展示，不能独自支撑强心理结论。可视化综合分布取非理想、非应该的有效选项，按题均权归一化，四层数据始终完整保留。

## 证据与报告

`src/engines/atlas/gravityEngine.ts` 追踪原始信号、每题贡献和独立来源。强证据至少两题、两个来源。同题拆分的两个信号不会算成两个独立事实。

`src/data/portrait/` 提供七种引力的深度解释、行动条件、未来方向和宣言，以及八种结构的完整身份文案与视觉映射。八类条件发现各有三条固定模式，共 24 条，位于 `portraitRules.ts`，每条包含信号要求、排除条件、优先级、文案 ID 和视觉效果 ID。

报告核心为 Signature、核心引力、分布、偏移、逃逸速度、下一轨道和宣言。最多四条发现依据实际证据触发，同一组需求只选择优先级最高的发现，缺少交叉来源时收起。现实与理想差异保存在 discrepancies，不被合并成一致的人格。

理论参考可查阅 Deci & Ryan 的自我决定理论、Schwartz 的基本价值理论、Baumeister & Leary 的归属需求研究、Leary 等人的 sociometer 研究及 Martela & Steger 的生命意义维度研究。对应 DOI 为 10.1037/0003-066X.55.1.68、10.9707/2307-0919.1116、10.1037/0033-2909.117.3.497、10.1037/0022-3514.68.3.518、10.1080/17439760.2015.1137623。

## 八种结构规则

阈值集中在 `src/data/scoring/scoringConfigV4.ts`，采用归一化百分点。

| 优先级 | Signature | 条件 |
| --- | --- | --- |
| 1 | OFF-AXIS | 真实行动、理想各有强证据，主方向不同；理想维度在理想与行动中的差 ≥25，行动份额 ≤20，综合也有支持 |
| 2 | CHAOTIC ATTRACTOR | 保护与理想不同，属于竞争组合，两维综合各 ≥20；保护、理想各自有强证据 |
| 3 | SPIRAL FIELD | 同一竞争组合在至少两个观察层共同出现，两维各至少两道证据；并在渴望、敏感、保护中形成重复主题，第一 <38 |
| 4 | DEEP WELL | 第一 ≥38，至少五题、四来源，并跨渴望与保护出现 |
| 5 | DOUBLE GRAVITY | 第二 ≥23，前两差 ≤8，第二领先第三 ≥8，两侧有强证据 |
| 6 | MANY-BODY THEORY | 至少三维各 ≥18，且均有强证据 |
| 7 | ONE TRUE CENTER | 第一 ≥32，领先 ≥14，有强证据 |
| 8 | DEEP DRIFT | 第一 ≤26，归一化熵 ≥0.85 |

所有命中保留，按以上优先级选择。严格规则未命中时依次判断集中、双核、分散或多体形态，标为有限匹配并使用保守解释。规则不按出现概率调整。八种结构均有真实选项组合可触发，见 examples.json 的前八份结果。

## 宇宙与交互

23 个科学与产品概念在 `src/data/cosmos/cosmicConcepts.ts` 中配置科学含义、心理映射、证据要求、文案族与效果映射。条件章节点击后聚焦其证据对应的天体，画面叠加相应光弧、吸积粒子、潮汐流、汇聚或外逸方向。附加叙事层使用当前 Canvas 帧，与原引擎共享 RAF，固定 seed 决定粒子分布。现有 GPU 引力透镜与七种天体材质继续使用原实现。

个人导出复用现有独立 Canvas 海报渲染器，尺寸 1080×1920。双人宇宙是已有第三套关系场，双人 PNG 为 1080×1440。移动端以纵向章节分隔宇宙和文字，支持 390×844、触控、减少动态效果、原生单选和原生模态对话框。

## 双人和数据清理

配对版本和关系计算输出升级为 4.0。快照只传七维分布、明确的理想/渴望/保护/实际方向及版本，原始答案保留本机。API 沿用独立的管理及参与者 Bearer 凭证、精确 CORS、速率限制和单实例文件存储。

A 的同一邀请可重复用于不同参与者。B 先得到个人报告，再填写昵称并主动授权。关闭邀请后 B 仍可以撤销，A 记录随刷新移除。A 可以撤销整个邀请授权，删除邀请画像与全部关系，保留最小撤销索引防止恢复旧备份后重新出现。

浏览器仅删除已审计的旧业务键。旧应用未使用 IndexedDB/CacheStorage 业务库，因此没有删除其他数据库或缓存。无关主题偏好保留。清理日志保存在 pg_atlas21_cleanup。

服务启动先验证生产配置，再通过 atlasCleanup.ts 验证三个具体业务文件的结构，清除旧分享、旧邀请及旧关系索引，保留新 4.0 配对和撤销记录。未知结构会阻止清理。旧分享 API 返回 410。旧题库、评分器、旧报告组件与旧海报入口已从当前源码树移除；Git 历史和清理前的未提交源码备份保留。当前唯一题库为 src/data/questionnaire/questionBankV4.ts。

本工作区没有 server/data 生产文件，也没有已配置的线上持久磁盘。因此线上旧业务数据尚未清理，需由新版 Node 服务在实际生产路径启动时执行。不要把测试目录中的清理结果理解为线上已删除。

## 验证与交付物

- npm test，验证 21 题/84 选项、分层独立、无适用、证据、八种 Signature、确定性、12 份完整报告、配对和精确清理。
- npm run build 与 npm run test:pairing。
- 浏览器实际完成 21 题，验证刷新恢复、返回修改、旧键清理和无关偏好保留。
- A → B → A 实测邀请、授权、关系场、名单、关闭、B 撤销及 A 撤销邀请。
- desktop.png、mobile.png、pair-desktop.png、pair-mobile.png 为运行截图。
- personal-poster-1440.png / personal-poster-390.png 和 pair-poster.png 为独立导出。
- examples.json 是 12 组包含完整答案、评分、证据与报告的示例；pair-example.json 是关系数据。

## 单一题库收拢

旧九题题库、旧评分与分类器、旧问卷状态机、旧结果页和海报兼容分支已移除。天体槽位映射提取为 src/data/assetSlots.ts，七维类型提取为 src/data/gravityTypes.ts，均不包含题目或评分。npm test 会检查 src 中只有一个 questionBank 文件，并断言旧九题答案无法生成新报告。清理前完整源码备份位于 /workspace/scratch/pg-before-single-bank/source-20261205.tar.gz。
