# 原界面恢复

恢复基线：`08288b2` 的完整产品界面。当前 21 题 / 84 个选项、七维评分、多层证据、八种分类和配对协议继续使用 Atlas 实现。

## 恢复内容

- 原 LandingHeroOverlay：首页构图、轨道装饰、入场、视差、介绍与本机存档入口。题数与用时更新为当前版本。
- 原 QuestionnaireOverlay：细线选项、自定义字母圆环和勾选、未选项弱化、SELECTED / LOCKING / CONFIRMED、冷白确认按钮与按压、Canvas 粒子、点击涟漪、逐题动效、轨道进度与最终信号汇聚。21 个节点从唯一题库读取。
- 原 EditorialNav 与 UniversePlayground 外壳：桌面导航、手机菜单、全屏宇宙、天体 Inspector、观测工具栏和开发者实验室。
- 原 PortraitDrawer：68% / 32% 桌面双栏、手机纵向宇宙、章节导航、天体联动、七维极坐标图、主题曲音轨条、移动底部操作。
- 原 ConnectionsPanel：邀请工作台、双人画廊、预览、收藏星标、收藏筛选、详情与返回入口。当前授权、撤销与关闭邀请接口继续使用。
- 原 ShareCardModal：1080 × 1920 海报预览、桌面下载、手机 Web Share、iOS / 微信长按提示。
- 原 BottomToolbar：细线矩形工具栏。

五个恢复组件的 CSS 与基线一致；问卷 CSS 只有「9 节点」注释改为通用节点名称。数据读取代码适配当前 Atlas，未恢复旧题库、旧评分或旧业务缓存。原画像布局承载当前核心章节、条件发现、四种观察层和三种自我参照。

用户明确拒绝的结果生成「跳过」按钮没有恢复。首页原有入场机制与结果生成分别处理。

## 验证

- `npm test`：当前模型测试、唯一题库检查、八类可达示例，以及新增问卷确认状态测试全部通过。
- `npm run test:pairing`：权限、并发、撤销、持久存储和恢复测试通过。
- `npm run build`：通过。保留已有主包体积提示。
- 浏览器：1440×1000、390×844、375×812，完整 21 题、返回改选、刷新恢复、连续点击锁、极坐标图、天体联动、主题曲切换及刷新保持、1080×1920 PNG 预览；页面运行错误为零。详见 `browser-results.json`。
- 正常动态设置：原选中波纹、重复点选、键盘、21 信号汇聚及完整宇宙生成通过；没有结果生成跳过控件。
- 独立临时 API 数据目录：A 创建邀请 → B 主动授权 → 双人宇宙及 PNG → A 画廊 → 收藏与刷新保持 → 关闭邀请 → B 撤销 → A 同步移除 → A 撤销邀请，通过。

截图为恢复后的本地实际页面；宇宙画面随固定种子、播放时间和远端美术修正有所不同。

## 文件

- `src/App.vue`：切回原产品外壳。
- `src/views/UniversePlayground.vue`：恢复界面编排，接入 Atlas 数据。
- `src/views/AtlasExperience.vue`：移除替换原 UI 的视图。
- `src/components/profile/{LandingHeroOverlay,QuestionnaireOverlay,PortraitDrawer,ConnectionsPanel,ShareCardModal}.vue`：恢复原模板与样式，适配当前数据。
- `src/components/universe/BottomToolbar.vue`：恢复原工具栏样式。
- `src/engines/atlas/questionnairePresentation.ts`：问卷确认状态、返回修改和重复提交锁。
- `src/engines/atlas/session.ts`：在当前存档中保存已确认题目 ID，兼容既有 Atlas 进度。
- `scripts/testQuestionnairePresentation.ts`、`package.json`：增加确认流程验证并纳入正常测试命令。
