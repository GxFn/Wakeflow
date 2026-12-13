# 情境对照与时序讲解交付

2026-12-12 · 插件 1.4.12 · 源码基线 `095d1466` · 本轮起点 `5651054e`。图谱共 17 个专题、93 份 Markdown、102 张图。更新 10 页，保留 83 页，没有新增或删除 maps 文档。

[按问题读](../../maps/README.md#带着问题查) · [逐页台账与提交](ledger.md) · [源码、Schema 和测试](validation-provenance.md) · [逐图台账](../../maps/01-diagram-review-ledger.md) · [本轮计划](plan.md) · [原始源码重审](../review-2026-12-12-1.4.12/handoff.md)

## 读者能直接核对什么

| 阅读入口 | 变动与证据 |
| --- | --- |
| [项目总览](../../maps/00-project-overview.md)与[业务主线](../../maps/10-end-to-end-business-flow/README.md) | 解释四种角色在双产品案例里如何分成五个窗口。三张时序图按 5、9、6 步讲解。案例依据 `tooling/lab/workflow.ts#runWorkflowScenario` 和需求、实现、测试分支 |
| [核心对象](../../maps/00-core-objects.md) | 按四份回执区分投递、报告、实现和测试，从 Beta 的总和 11 反查要求。核对导入请求及结果 Schema 和 `tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts#callTool` |
| [设计原则](../../maps/00-design-principles.md) | 对照投递证据、会话替换、原样重试及投影刷新。依据 `deriveDeliveryDisposition`、`deriveTargetCompletion`、`appendDemandCommand`、`afterMutationRefresh` 与聚焦断言 |
| [九层架构](../../maps/01-overall-architecture/README.md) | 从工具不可见、缺少必填项、验收条目不存在和两种传输的差异找到目录筛选、合同、业务规则和宿主步骤 |
| [基础原语](../../maps/02-foundation/README.md)与[两锁时序](../../maps/02-foundation/read-write-admission.md) | 用 11 步解释维护拿到门后为何还要等，以及超时清理。依据 `withRootedReadWriteScope`、`withWorkspaceOperationScope` 及锁竞争断言。Alpha 和 Beta 是这里的示例名称，锁竞争来自独立的基础层测试 |
| 目录、逐图台账、逐文件索引 | 目录按问题定位五组情境，索引同步引用页、标题和浏览器回执 |

`1c5c824d` 将 19 个情境的正文表格接入检索与逐项对照。图中 31 步讲解直接取自相邻的证据表。选择情境后可复制当前页链接，查证后可用浏览器后退回到原选项。阅读器只展示 Markdown，检查器规则保持原样。

## 浏览器实测

- 在 1280 × 720 和 390 × 844 浏览器视口打开全部 19 个情境，选项和说明相符。逐一访问其中 24 个查证入口，指向证据的链接均打开目标行。实测返回原选项、切换整表、按关键字搜索及明暗主题。
- 逐步操作 4 张时序图，31 步各自有不同的证据编号，并高亮交接双方。检查了首尾按钮、左右键、定位证据和从表格返回图中。窄屏列表保留各步解释。
- 本次更改了两锁、Alpha 投递、提交重试三张图的 Mermaid 源码。用本地验证页和锁定的 Mermaid 11.17.2 重新渲染全部 102 张图并保存[回执](../evidence/current-mermaid-render.json)，未渲染 0 张。

## 范围与未验证项

双产品案例依据合成实验和测试断言。本轮没有实际运行实验。`E-CLAIM-02` 的用户确认缺真实对话，`E-WHO-04` 和 `E-SEND-03` 的发送缺原生宿主执行证据。页面已标明这三项。浏览器实测没有覆盖物理手机或独立新读者的理解测试。

未运行仓库根 npm 脚本、制品构建、冒烟或远端验证。FigJam 保留旧快照。没有改动 Wakeflow 实现、根文档或历史审阅目录，没有推送。

## 转交源码维护方

[原始问题表](../review-2026-12-12-1.4.12/handoff.md#转交源码维护方)保留 7 条原记录。本轮另有一处注释未覆盖实现分支。

| 文件 | 符号或位置 | 现象 |
| --- | --- | --- |
| `src/contracts/schemas/governance/delivery/delivery-outcome.schema.json` | `$comment`、证据种类枚举 | 注释列举目标提示记录时仅写摘要一致。枚举和 `src/capabilities/delivery/decide.ts#deriveDeliveryDisposition` 还接受摘要不同但许可标识匹配的 `hook-record-identity`。对应断言在 `tests/capabilities/delivery/decide.test.ts#deriveDeliveryDisposition`。 |

## 本轮检查

安装沿用首次重审在图谱目录运行 `npm ci` 的结果，退出码 0。本机网页开发服务继续运行。以下 npm 操作全部在图谱目录执行，Git 差异检查在仓库根执行。

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `npm run check:structure` | 0 | 4 批内容、交互、索引和交付逐次检查 |
| `npm run test:checks` | 0 | 25 项通过，含情境索引、搜索和分组定位 |
| `npm run typecheck` | 0 | 阅读器类型检查通过 |
| `npm run check:current` | 0 | 90 份指纹无漂移，核对 92 条静态引用、492 条相邻证据、1,151 个符号引用，含 529 个测试符号引用 |
| `npm run check:diagrams` | 0 | 全部 102 张图与新回执相符 |
| `npm run build` | 0 | 图谱构建完成，Vite 提示部分压缩后分块超过 700 kB |
| `npm run check` | 0 | 上述五个子步骤通过 |
| `git diff --check`、`git diff --cached --check` | 0 | 各批无空白错误 |
| `git diff --check 5651054e..HEAD`、`git diff --check 095d1466..HEAD` | 0 | 本轮与基线累计差异均无空白错误 |

本次运行完整检查时将 Vite 输出临时指向图谱内的 `.qa-route/site`，检查结束后按原字节恢复配置。没有向图谱外生成构建产物。
