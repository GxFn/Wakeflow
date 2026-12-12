# Wakeflow 图谱交付 · 从读者的问题追到判定依据

2026-12-12，插件 1.4.12。产品基线 `095d1466`，本次增量从图谱提交 `02827325` 开始。见[进度及提交](ledger.md)、[逐图台账](../../maps/01-diagram-review-ledger.md)和[渲染回执](../evidence/current-mermaid-render.json)。

## 先试三条路线

1. 打开“情境对照”，在“消息送达”和“实现通过”间切换。看同一个 `accepted` 分别落在投递结局和实现目标上，再从“在图中查看”回到该次交接。
2. 打开“发送前被拒”，比较第 3 代、第 4 代和换绑。再看“通过了为什么还会再做一次”，比较静默刚满十分钟、原会话被替换、次数已用尽三个条件。
3. 在文件索引输入 `E-0202-01`，沿文件对、相邻模块和图中依据往返。文件关系仅包含同一基线的 TS 内部静态引用，图中标注的符号可检索。源文件和测试按相对路径、符号与断言说明定位，页面不提供完整源码浏览器。

## 文档与核验输入

本次更新 10 份 maps 文档。未新增或删除 maps 页面。新增两张判定图和 14 种情境，现有 17 个专题、93 份文档、106 张图、6 条业务旅程、8 组 33 种情境。509 条实现关系中 208 条有直接测试锚点，298 条标注间接覆盖，3 条未覆盖。另有绘图标准的 7 条示例。

| 页面 | 变动与依据 |
| --- | --- |
| [设计原则](../../maps/00-design-principles.md)和[投递判定](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | 以信封准备时刻为目标提示查询下界。对照 delivery 的 service、decide，两个宿主的 landingEvidence、投递结局 Schema 和 decide.test.ts 第 101–118 行。E-LAND-06 改引直接判定 |
| [投递恢复](../../maps/06-implementation-delivery-review/state-and-recovery.md) | 增加 E-REARM 四条关系。核对 deriveRearmBlockers、decideRearm、投递阶段词汇、delivery-rearm Schema 和 delivery 的 decide、service 测试 |
| [评审取证](../../maps/07-review-rework-completion/callback-trust-and-review.md) | 比较清空链、链外和不能判断的情况。核对 targetCompletionSessions、deriveTargetCompletion、检查评审结果 Schema 及 completion-after-replace 等测试 |
| [测试决定](../../maps/08-real-environment-testing/runtime-call-flow.md) | 增加 E-REDO 六条关系。核对 result-review 的 decide、service、test-step-view、测试决定及尝试 Schema、completion-redo 和 decide 测试 |
| [业务主线](../../maps/10-end-to-end-business-flow/README.md) | 将时序参与者和逐步操作入口分开。核对双产品实验的 workflow-target、workflow-test、workflow-demand，需求、投递、评审工具及合同，场景链与实验矩阵 |
| [九层职责](../../maps/01-overall-architecture/README.md) | 将两种“继续”动作分别指向已核实的 E-0906-03 和 E-0906-04。对照 claude-code-window-steps 和 claude-code-window-presence-steps.test.ts |
| [目录](../../maps/README.md)、[文件索引](../../maps/02-file-review-index.md)、[逐图台账](../../maps/01-diagram-review-ledger.md) | 引导跨专题阅读。沿用基线静态邻接表的 657 个模块、4,945 条内部引用，保留 18 张精选文件图和全部 92 条导入。图表尺寸来自本次浏览器渲染 |

## 浏览器与检查

同一内嵌浏览器在 1440 × 900、1280 × 720、865 × 900、390 × 844 下分组验证，抽查深浅主题。四档合计打开全部 90 个含图页面，对照台账图数、溢出和关系按钮。新增图后单独复查变动的两个页面，分别显示 3 张和 2 张图。

- 6 条旅程的 21 个链接都能到达。逐一切换 33 个情境，更新两张图后重查相关 9 项，合计 43 处关系卡片引用。检验原行跳转、选中箭头、刷新和后退。
- 手机视口复查 17 个专题的 18 张文件图。默认显示一条完整引用，逐条读可查全部关系。复测边编号、符号搜索和单一相邻关系的纵向排列。
- 按既有流程重新渲染全部 106 张图，保存 Mermaid 11.17.2 回执。图源校验与页面交互验证分别执行。

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `npm run check:structure` | 0 | 各专题通过，516 条图示关系含方法示例 |
| `npm run test:checks` | 0 | 27 项通过，含两个阅读器回归用例 |
| `npm run typecheck` | 1 → 0 | 修正选择器中的节点标识、集合类型与隐藏状态后通过 |
| `npm run check:current` | 0 | 90 份指纹全部匹配，92 条直接引用，1,308 处符号引用，其中测试符号 591 处 |
| `npm run check:diagrams` | 0 | 106 张图与新回执一致 |
| `npm run build` | 0 | Vite 构建通过，仍有压缩后超过 700 kB 的分块提示 |
| `npm run check` | 0 | 上述五个子步骤依次通过 |
| `git diff --check`、`git diff --cached --check` | 0、2 → 0 | 暂存检查发现并移除样式文件末尾多余空行，复查无输出 |

依赖沿用本目录已有安装。为限制写入范围，验证期间临时把 Vite 输出改到图谱内的 `.qa-paths/site`，检查后按原字节恢复配置。未更改检查器规则或产品代码。

## 未验证边界及源码问题

未在根目录执行测试、门禁、构建或宿主实验。未用实体手机验证手势，未复演真实用户确认和原生发送。三条未覆盖关系为 E-CLAIM-02、E-WHO-04 和 E-SEND-03。FigJam 仍为旧快照。

本轮未新增产品问题。保留[上一轮问题表](../review-2026-12-12-depth/handoff.md#转交源码维护方)，本次核对涉及下面两项。

| 文件 | 符号 | 现象 |
| --- | --- | --- |
| `src/capabilities/delivery/decide.ts` | `DispositionInput.landingRecords` | 注释按签发时间描述。实际查询端使用信封首次准备时间 |
| `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json` | `$comment` | 顶部说明未列出按许可标识确认的路径，证据枚举包含 hook-record-identity。见[既有记录](../review-2026-12-12-guide/handoff.md#转交源码维护方) |
