# Wakeflow 图谱交付 · 九个业务流程的交互推演

2026-12-13 · 插件 1.4.12 · 代码基线 `095d1466`。从[业务推演](../../maps/README.md#业务推演)选择流程。[专题台账](ledger.md)列出每份文档及对应提交，[逐图台账](../../maps/01-diagram-review-ledger.md)列出原图和关系。上次[投递与工具目录](../review-2026-12-13-reading/handoff.md)的记录保留。

## 从一次拒绝开始

在“业务推演”选择“实现评审”，对照“规划被拒”和“两项一起给”。前者先记下接受，外层 `status` 为 `committed`，目标已是 `accepted`。后续规划返回 `refused`，`next` 仍来自评审决定。点“互换”，另一边只经过组合检查，错误码是 `invalid-request`，没有决定回执。切到“关联测试”，可以直接看到两处断言。

点步骤查看源码，按方向键在步骤间移动。“原图”定位选中的关系，“末步依据”指向当前情境的最后一步。搜索支持情境名、状态、拒绝原因和关系编号。链接保留两边情境、当前步骤和证据页签。窄屏可以从步骤跳到源码再返回。合同入口直接打开相应操作，例如快速需求的 `apply` 和证据恢复的 `recover`。

## 本次更新和依据

八个专题页补入 37 种情境。原消息投递的 7 种沿用旧表和链接。合计 44 种情境、111 个可选步骤，复用原图 52 条不同关系。既有的“情境对照”33 项与推演部分重叠，两个总数不相加。每组单独给定前提。单仓快速需求和带有独立测试合同的工作分别取自不同的测试夹具。

下表列关键证据。Schema 列按 `src/contracts/schemas/` 下的相对路径列出，统一省去 `.schema.json`。每页的来源清单、节点表和逐边证据保留完整路径与测试边界。

| 页面与情境 | 判定问题 | 源码 | Schema | 测试 |
| --- | --- | --- | --- | --- |
| [快速需求](../../maps/10-end-to-end-business-flow/runtime-call-flow.md) · 4 种 | 单仓应用从哪步停止，重放时保留哪些回执 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | `entrypoints/wakeflow-quick-demand-request`、`entrypoints/wakeflow-quick-demand-result` | `tests/entrypoints/wakeflow-public-mcp-quick-demand.test.ts`、`tests/entrypoints/wakeflow-caller-pod-replay.test.ts` |
| [规划重试](../../maps/00-design-principles.md) · 4 种 | 旧键、请求摘要和流修订的检查次序 | `src/governance/demand/demand-append.ts`、`src/application/command/demand-append-tool.ts` | `governance/demand/demand-event-stream-commit` | `tests/capabilities/tasking/service.test.ts` |
| [消息投递](../../maps/06-implementation-delivery-review/runtime-call-flow.md) · 7 种 | 沿用首次投递的七条路径，保留原链接 | `src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts` | `entrypoints/wakeflow-record-delivery-outcome-request`、`entrypoints/wakeflow-record-delivery-outcome-result`、`governance/delivery/delivery-envelope`、`governance/delivery/delivery-outcome` | `tests/capabilities/delivery/decide.test.ts`、`tests/capabilities/delivery/service.test.ts` |
| [投递换代](../../maps/06-implementation-delivery-review/state-and-recovery.md) · 3 种 | 末代与换绑在哪一处停止签发 | `src/capabilities/delivery/decide.ts`、`src/capabilities/delivery/service.ts`、`src/governance/delivery/delivery-rearm.ts` | `governance/delivery/delivery-envelope`、`governance/delivery/delivery-rearm`、`governance/demand/delivery-rearmed-event-data-v1` | `tests/capabilities/delivery/service.test.ts` |
| [完成取证](../../maps/07-review-rework-completion/callback-trust-and-review.md) · 5 种 | 先选会话，再按报告时间和替换标记判定完成 | `src/capabilities/result-review/service.ts`、`src/application/observation/target-completion-sessions.ts`、`src/capabilities/result-review/decide.ts` | `entrypoints/wakeflow-target-result-review-inspection-result`、`governance/demand/target-result-recorded-event-data-v2` | `tests/capabilities/result-review/completion-after-replace.test.ts`、`tests/application/observation/target-completion-sessions.test.ts` |
| [实现评审](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md) · 7 种 | 组合检查、决定回执、内层调用和下一步来源 | `src/entrypoints/wakeflow-public-mcp-follow-up.ts` | `entrypoints/wakeflow-implementation-review-decision-request`、`entrypoints/wakeflow-implementation-review-decision-result` | `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts` |
| [测试重做](../../maps/08-real-environment-testing/runtime-call-flow.md) · 5 种 | 全通过后，静默、换绑和次数怎样改变可选决定 | `src/capabilities/result-review/decide.ts` | `entrypoints/wakeflow-test-review-decision-request`、`governance/review/controller-test-review-decision`、`governance/testing/test-execution-attempt` | `tests/capabilities/result-review/completion-redo.test.ts`、`tests/capabilities/result-review/decide.test.ts` |
| [证据恢复](../../maps/14-evidence/runtime-call-flow.md) · 5 种 | 有无提交、暂存和同步状态怎样决定余下的操作 | `src/governance/evidence-publication/managed-evidence-publication-application-service.ts`、`src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts` | `governance/demand/managed-evidence-recorded-event-data-v1`、`governance/evidence/managed-evidence-manifest`、`governance/evidence/managed-evidence-publication-transaction` | `tests/governance/evidence-publication/managed-evidence-publication-application-service.test.ts`、`tests/capabilities/evidence/evidence-crash-recovery.load.test.ts` |
| [归档续接](../../maps/10-end-to-end-business-flow/state-and-recovery.md) · 4 种 | 取消与完成都能收尾，只有完成可续接 | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts`、`src/capabilities/demand/decide.ts`、`src/capabilities/demand/lifecycle.ts` | `governance/demand/demand-aggregate-state`、`governance/demand/demand-continued-event-data-v1` | `tests/scenarios/wakeflow-scenario-acceptance.chain.ts`、`tests/governance/demand/demand-aggregate-state.test.ts` |

[入口](../../maps/README.md)、[逐图台账](../../maps/01-diagram-review-ledger.md)、[文件索引](../../maps/02-file-review-index.md)和子项目 README 已更新。没有增删 maps 文档，没有新增 Mermaid 图或改动图源。现有 93 份 Markdown、106 张图、509 条实现关系保留。新建本交付说明、进度台账和八份按需加载的选段文件。其余变更限于阅读器、阅读器测试和[渲染回执](../evidence/current-mermaid-render.json)。

## 浏览器核验

- 在 1280 × 720 逐个点击 111 个步骤、44 个关联测试视图和 18 个流程共用证据视图。检查有显示源码、选中情境与链接一致，未见页面横向溢出。九个专题和 11 个 MCP 操作链接均已实际往返。
- 在 390 × 844 逐个切换 44 种情境，检查流程选择、互换、从源码返回和按编号定位。在 865 × 900 查看六步恢复路径，在 1440 × 900 查看浅色对照。抽查深色、方向键、刷新、后退、原图与证据卡。没有使用实体手机。
- 对推演使用的 120 段选摘按仓库相对路径、行号与原文逐行比对，共 1,466 行、30 个文件。新增 103 段、1,285 行。按图谱既有验证页重渲染全部 106 张 Mermaid 图，失败 0 张，回执已保存。

## 未验证的边界

推演展示源码、Schema 和测试给出的固定样例。阅读器不执行工具，不会投递消息、写入工作或触发归档。本轮没有运行根目录的测试、构建、门禁或 smoke。未验证真实宿主会话、用户确认和外部动作。FigJam 仍为旧快照。

- 完成取证的“清空后接替”和“接替链不明”两例，测试直接断言取证范围与替换标记。末步按 `deriveTargetCompletion` 推导，未验证对应夹具下整条调用的实际返回。
- 证据恢复的“暂存缺少材料”按源码推导重读。现有中断恢复测试检查允许的收尾结果，未对该分支逐次断言重读行为。

## 源码问题

复核到两项已经登记的合同说明差异，本次没有新增产品问题。两个文件均未修改。

| 文件 | 符号 | 现象 |
| --- | --- | --- |
| `src/capabilities/delivery/contract.ts` | `RECORD_DELIVERY_OUTCOME_CONTRACT.description` | 说明只列出目标提示摘要匹配。实际判定还接受许可标识匹配的记录，依据为 `hook-record-identity` |
| `src/capabilities/result-review/contract.ts` | `TEST_REVIEW_DECISION_CONTRACT.description` | 说明将重跑限定在三类步骤失败。全部有效通过、会话未确认完成时，实际还按静默、替换标记和剩余次数判断可否重做 |

## 检查与退出码

本次沿用图谱已安装的依赖。表内为本轮最终结果。开发中类型检查曾发现导航元素和情境索引同名，修正后重新执行检查。所有 npm 命令都在图谱目录中运行。

| 命令 | 退出码 | 结果 |
| --- | ---: | --- |
| `npm run check:structure` | 0 | 各专题提交前通过，最终核对 1,449 个链接 |
| `npm run test:checks` | 0 | 图谱测试 34 个通过，包含旧投递链接、新流程路由、按情境取步骤及搜索 |
| `npm run typecheck` | 0 | 阅读器类型检查通过 |
| `npm run check:current` | 0 | 90 份来源指纹一致。核对 92 条直接引用、516 行相邻证据、1,318 个源码符号引用及 594 个测试符号引用 |
| `npm run check:diagrams` | 0 | 106 张图与真实浏览器回执相符 |
| `npm run build` | 0 | Vite 构建完成。主入口和依赖查看器两份分块超过 700 kB 提示阈值 |
| `npm run check` | 0 | 测试、类型、当前来源、渲染回执与构建全部通过 |
| 仓库根 `git diff --check` | 0 | 无输出 |
| 仓库根 `git diff --cached --check` | 0 | 仅核对本次提交的图谱路径，无输出 |

为把写入限制在图谱目录内，验证时将构建输出临时指向 `.qa-reading/site`，结束后恢复了原配置并核对字节。没有更改检查器、Wakeflow 实现、产品测试、Schema 或既有审阅目录。
