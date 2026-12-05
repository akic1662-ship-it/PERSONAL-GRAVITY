> 历史设计记录。当前产品统一使用 [Atlas V4 的 21 题系统](atlas/README.md)。

# PERSONAL GRAVITY · V4.0 内容接入

普通入口使用 V4.0。问卷和画像沿用现有单题确认、结果抽屉和动态宇宙。答题中刷新可回到当前 V4 草稿，完成后刷新可从独立的本地答案重建画像。首页的 V3 EXPLORATION 入口可以继续 V3 测试或打开该版本的已完成记录。现有邀请仍使用 V3 题库和快照协议。

## 配置与评分

题库共 9 题、56 个单选选项。选项按 ID 查分，维度顺序为 AU、CO、MA、SE、EX、RE、CT。Q01–Q06 各占综合权重 10，Q08 占 15，综合分母为 75。Q07 只记录保护方向，Q09 只记录理想方向，Q08 同时记录珍惜的体验。加权原分、每题贡献及支持题号随画像输出，百分比表达本次回答的相对分布。

以下不一致按指定矩阵原样计分。独立画像使用题目明确表达的内容，并保留对应矩阵分布供核对。

| 选项 | 矩阵给分 | 画像证据 |
| --- | --- | --- |
| Q03_D | MA | 关系中的付出与重视 |
| Q03_E | RE | 弄清并解决问题 |
| Q06_E | SE | 错过值得尝试的机会 |
| Q08_E | SE | 珍惜探索体验 |
| Q08_F | SE | 珍惜认真认可 |
| Q09_E | SE（不计入综合分） | 理想方向为未知探索 |

引力中心需要领先且有重复回答支持。运行轨迹使用 Q01–Q06 的重复情境线索。引力冲突要求两股引力来自不同题目，其中至少一题为取舍或理想方向。外围轨道要求其相对份额低于首位，并有至少两道题支持，其中至少一题来自 Q07–Q09。外围的七条维度原稿均保留，页面以保守通用解释呈现，避免把较低份额读成真实行为。未来轨道来自 Q09，可由同向的珍贵回忆补充。深层发现最多两条，需不同题目支持，条件不足时收起。

## Signature V4.0

八种规则已启用。阈值、优先级、证据要求、实例和版本策略见 [Cosmic Signature V4.0 判定规则](cosmic-signature-v4.md)。最终 Signature 同时用于个人结果、宇宙、曲库与海报。两套曲库独立配置，已配置的授权曲目显示原歌词片段，缺少可展示片段时回退到原创注脚。

## 双人兼容

现有邀请、版本约束和关系计算继续使用 V3。V4 双人关系类型、三种语境和歌曲配置接入现有双人结果及海报。类型映射仅用于展示，云端原有类型、关系指标和隐私协议保持原状。V4 缺少旧协议所需的真实投入与主动优先数据，V4 画像不会发给现有配对 API。

## 修改文件

- 题库与评分：`src/data/questionBankV4.ts`、`src/data/gravityDefinitionsV4.ts`、`src/data/gravityScoringV4.ts`
- 个人文案与歌曲：`src/data/cosmicSignatureCopyV4.ts`、`src/data/innerPortraitCopyV4.ts`、`src/data/personalLyricLibrary.ts`
- 双人文案与歌曲：`src/data/gravityRelationshipCopyV4.ts`、`src/data/relationshipLyricLibrary.ts`、`src/data/lyricTrack.ts`
- 匹配与版本适配：`src/engine/profile/cosmicSignatureMatcher.ts`、`src/engine/profile/innerPortraitMatcher.ts`、`src/engine/profile/gravityRelationshipMatcher.ts`、`src/engine/profile/lyricSelectionV4.ts`、`src/engine/profile/questionnaireSessionV3.ts`、`src/engine/profile/universeBindingV4.ts`、`src/engine/UniverseSimulation.ts`
- 页面与海报：`src/views/UniversePlayground.vue`、`src/components/profile/LandingHeroOverlay.vue`、`QuestionnaireOverlay.vue`、`PortraitDrawer.vue`、`ShareCardModal.vue`、`PairResult.vue`、`src/engine/rendering/shareCardRenderer.ts`、`src/engine/rendering/pairUniverse.ts`
- 定向校验与说明：`scripts/testContentV4.ts`、`docs/content-v4.md`

运行 `node scripts/runTs.mjs scripts/testContentV4.ts` 进行定向校验，运行 `npm run build` 进行生产构建。
