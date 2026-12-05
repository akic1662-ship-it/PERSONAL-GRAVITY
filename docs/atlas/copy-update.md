# 产品文案更新

依据本轮提供的流程文案及附件 `personal_gravity_atlas_v4.md`，更新内容配置和对应展示。附件题库与现有唯一题库逐项一致，21 道题、84 个选项未改动。

## 文案配置

- `src/data/productJourneyCopy.ts`：开屏、观测前序、答题微文案、退出提示、五段个人加载、报告首尾、邀请入口、收到邀请、等待回应、四段合盘加载。
- `src/data/gravityDefinitions.ts`：七种基础引力解释。
- `src/data/cosmicSignatureCopyV4.ts`、`src/data/portrait/cosmicSignatures.ts`：八种完整身份文案及结构说明。
- `src/data/portrait/coreGravityCopy.ts`：七种核心引力的标题、解读、摘要、逃逸速度、下一轨道和宣言。
- `src/data/portrait/portraitRules.ts`：24 条条件发现的标题及正文；匹配信号、排除条件、优先级和 Copy ID 保留。
- `src/data/portrait/reportSupplementCopy.ts`：15 条固定补充和证据不足时的文案。
- `src/data/cosmos/cosmicConcepts.ts`：23 个概念的定义与产品映射；视觉与动画映射保留。
- `src/data/gravityRelationshipCopyV4.ts`：四种关系类型、四项关系指标及三种语境。
- `src/data/personalLyricLibrary.ts`、`src/data/relationshipLyricLibrary.ts`：16 首个人曲目、8 首双人曲目的用户提供片段及原创注脚。

完整可读版本见 [content-library.md](content-library.md)，结构化版本见 [content-library.json](content-library.json)。来源文件指纹及导入数量记录于 [copy-update-source.json](copy-update-source.json)。

## 流程接入

沿用现有组件和动效，只增加新文案所需的观测前序与退出确认状态。手机较长进度微标采用换行，保留选择圆环、勾选、冷白确认按钮、点击涟漪和粒子反馈。

个人加载文案跨现有信号汇聚和完整宇宙生成序列连续计量，进度不重置，不改变物理模拟或揭晓时长，不增加手动揭晓或结果生成跳过按钮。恢复已完成画像采用原快速恢复。

中途退出会先确认：继续观测保留答案；确认离开只清除本轮未完成进度。刷新页面仍可恢复。已完成过测试的受邀者可复用个人结果，无需再次作答。

邀请分享标题和副标用于系统分享；复制链接保留原行为。第三方聊天平台是否呈现富预览卡片，取决于其抓取规则。未增加消息自动发送。

新曲目使用独立 ID；未改换仍保留的歌曲 ID。旧已保存曲目及旧默认曲目仍可读取。新完成结果保存首次选中的曲目 ID，刷新保持，用户主动切歌才转入新候选池。

个人 PNG 使用核心引力的对应摘要，适配现有固定版式；海报尺寸和宇宙美术保留。

## 验证

- `npm test`：当前 Atlas 测试、新加载阶段边界测试、问卷确认测试、12 组内容更新回归均通过。分数、独立观察层、各题贡献、分类、匹配 Copy ID、证据和种子保持一致。
- `npm run build`：通过，保留已有主包体积提示。
- `npm run test:pairing`：现有 API 权限、并发、授权撤销、重启持久化和备份恢复测试通过。
- 浏览器：桌面 1440px、手机 390px / 375px，开屏 → 前序 → 答题、返回修改与恢复、退出取消 / 确认、五阶段加载、新报告及 PNG、旧主题曲刷新保持、受邀入口、已答题者复用结果、等待状态、系统分享参数、四段合盘加载均通过。

本轮没有修改题目、评分矩阵、八类分类阈值、发现触发条件、宇宙种子算法、邀请 API 或粒子 / 天体 / Shader 系统。
