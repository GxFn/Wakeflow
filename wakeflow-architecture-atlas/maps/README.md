# Wakeflow 图谱入口

> Wakeflow 协调多个智能体窗口。跟着一条需求，看看谁来执行、谁能验收、记录留在哪里。

插件 **1.4.12** · 基线 `095d1466` · 2026-12-13。17 个专题，93 份 Markdown，106 张图。

## 第一次读 Wakeflow

| 阅读顺序 | 读完能回答什么 |
| --- | --- |
| [项目总览](00-project-overview.md) | 四类窗口如何分工 |
| [业务主线](10-end-to-end-business-flow/README.md) | 跟一条需求走到归档 |
| [核心对象](00-core-objects.md) | 从结果反查原始要求 |
| [设计原则](00-design-principles.md) | 为什么送达不等于验收 |

## 业务推演

选一条路径，改变一个条件。每个流程都有自己的对照字段、源码选段和测试依据。九个流程共 44 种情境，分别来自独立的代码路径和测试夹具。快速需求采用单仓库样例，测试重做另用有独立测试合同的工作。

| 推演键 | 流程与原文 | 关联工具 | 操作或视角 | 条件选段 | 结果选段 |
| --- | --- | --- | --- | --- | --- |
| quick | [快速需求](10-end-to-end-business-flow/runtime-call-flow.md) | `wakeflow_quick_demand` | `apply` | 停止条件 | 回执构造 |
| plan | [规划重试](00-design-principles.md) | `wakeflow_plan_target_task` | `实现目标` | 查重顺序 | 提交回执 |
| delivery | [消息投递](06-implementation-delivery-review/runtime-call-flow.md) | `wakeflow_record_delivery_outcome` | `首次记录` | 声明处理 | 返回字段 |
| rearm | [投递换代](06-implementation-delivery-review/state-and-recovery.md) | `wakeflow_rearm_delivery` | `目标` | 代际约束 | 许可签发 |
| completion | [完成取证](07-review-rework-completion/callback-trust-and-review.md) | `wakeflow_inspect_target_result_review` | `full` | 汇集会话 | 完成判定 |
| review | [实现评审](10-end-to-end-business-flow/quick-and-follow-up.md) | `wakeflow_record_implementation_review_decision` | `thenPlan`、`thenComplete` | 拒绝边界 | 调用顺序 |
| test | [测试重做](08-real-environment-testing/runtime-call-flow.md) | `wakeflow_record_test_review_decision` | `request-another-attempt`、`accept` | 重做约束 | 可选决定 |
| evidence | [证据恢复](14-evidence/runtime-call-flow.md) | `wakeflow_record_evidence` | `recover` | 基线比较 | 发布收尾 |
| archive | [归档续接](10-end-to-end-business-flow/state-and-recovery.md) | `wakeflow_continue_demand` | `continue` | 续接条件 | 终态收尾 |

## 带着问题查

从[投递推演](06-implementation-delivery-review/runtime-call-flow.md#跟着-alpha-判断一次投递)切换七种输入，比较落地证据、目标阶段和工作声明。若要了解某个窗口可以做什么，从[工具目录](01-overall-architecture/review-evidence.md#换一个窗口能看到哪些工具)按窗口角色和具体操作查看。

| 读到的现象 | 可以对照什么 |
| --- | --- |
| [两处都写着 accepted](00-core-objects.md#两次-accepted-分别接受了什么) | 送达、报告、实现和测试各自证明了什么 |
| [发送成功却没有送达记录](00-design-principles.md#1-同样说发送成功为什么结论不同) | Claude Code 和 Codex 分别接受什么证据 |
| [发送前被拒](06-implementation-delivery-review/state-and-recovery.md#发送前被拒还能用原来的信封吗) | 拿到第 4 代许可后，换代和重新准备有什么区别 |
| [换绑后新会话已经结束](07-review-rework-completion/callback-trust-and-review.md#新会话停下了能为旧报告作证吗) | 清空接替、链外换绑和链读不全，分别采信谁的记录 |
| [全部步骤通过却仍不能接受](08-real-environment-testing/runtime-call-flow.md#通过了为什么还会再做一次) | 十分钟的静默如何影响重做范围，尝试用尽后还剩哪个决定 |
| [提交成功却没有拿到答复](00-design-principles.md#3-规划已经提交答复却没回来) | 同键重试、同键改内容、新键带旧修订 |
| [同样是任务请求被拒](01-overall-architecture/README.md#从一个现象找到负责的代码) | 角色、请求 Schema、业务检查和宿主实现 |
| [维护在等，新任务也在等](02-foundation/read-write-admission.md#换一个条件谁能继续) | 关门前后谁能进入、谁要等待、超时后谁会继续 |

首页的“情境对照”汇集 8 个问题、33 种情境，可以按条件或返回字段搜索。选中一种情况，对照图中起点、终点、代码依据和测试范围。手机上可逐条查看，文件图默认聚焦一对文件，点击“逐条读”可按编号选取另一条引用。

## 再进入实现

1. **架构**　从[九层职责](01-overall-architecture/README.md)和[公共工具合同](01-overall-architecture/review-evidence.md)确定要读哪个模块。
2. **代码**　每个专题都有文件依赖页和调用页。[逐文件索引](02-file-review-index.md)可以从路径反查专题。
3. **证据**　图下的术语解释保留在正文，展开源码与证据可核实具体符号和测试断言。测试只按代码阅读，本轮未运行根测试。

## 按问题查找

| 专题 | 要回答的问题 | 页数 | 图数 |
| --- | --- | ---: | ---: |
| [01 九层与组合根](01-overall-architecture/README.md) | 十个顶层目录为什么是九层，入口怎样登记工具 | 4 | 5 |
| [02 基础原语](02-foundation/README.md) | 为什么维护要用两把锁，遇到中断怎样恢复 | 6 | 8 |
| [03 配置与工作区](03-configuration-workspace/README.md) | 改配置时断了，怎样知道原来做到了哪一步 | 4 | 4 |
| [04 事件与权威](04-governance-event-sourcing/README.md) | 认领、追加和恢复分别依据哪份记录 | 4 | 5 |
| [05 任务规划](05-tasking-slice/README.md) | 把需求拆给多个仓库，怎样发现漏项和依赖 | 4 | 4 |
| [06 投递与落地](06-implementation-delivery-review/README.md) | 谁实际发送，怎样确认送达，何时能再发 | 4 | 8 |
| [07 评审与生命周期](07-review-rework-completion/README.md) | 报告提交后，谁能接受或要求返工 | 5 | 7 |
| [08 测试合同](08-real-environment-testing/README.md) | 哪些通过可以沿用，哪些步骤必须再跑 | 4 | 6 |
| [09 公共入口与宿主](09-public-mcp-host-seams/README.md) | 两个宿主通过哪三条路线送达同一项任务 | 6 | 6 |
| [10 业务接力](10-end-to-end-business-flow/README.md) | 从用户确认到验收归档，谁把什么交给谁 | 6 | 8 |
| [11 内核与命令](11-kernel/README.md) | 如何防止误写或重复提交，失败怎么读 | 6 | 6 |
| [12 执行端点](12-endpoint/README.md) | 换了位置、换了会话，分别要做什么 | 5 | 6 |
| [13 需求与看板](13-requirement/README.md) | 用户确认的原文不变，看板如何更新 | 4 | 5 |
| [14 受管证据](14-evidence/README.md) | 怎样找回当时的证据，中断后要不要重读 | 4 | 4 |
| [15 Pod 隔离](15-pod/README.md) | 两项工作怎样隔离，关闭时如何清理 | 3 | 3 |
| [16 观察与投影](16-observation/README.md) | 谁有下一步工作，哪些事实还不能确认 | 5 | 5 |
| [17 合同、制品与维护](17-artifacts-and-contracts/README.md) | 两份插件如何构建，各类验证能证明什么 | 12 | 12 |

业务主线同时是第 10 专题的首页。专题之外有三篇入门文档和四份导航与标准。

## 沿技术细节查证

| 要弄清的问题 | 先看这个边界 | 再看它的消费者 |
| --- | --- | --- |
| 列出工具就已执行了校验吗 | [九层中的文件依赖](01-overall-architecture/file-dependencies.md) | [注册与调用时的两道检查](01-overall-architecture/runtime-call-flow.md#请求-schema-到底由谁执行) |
| 为什么报错后还能拿到原来的提交 | [规划事件与任务文件](05-tasking-slice/runtime-call-flow.md#提交成功以后任务文件从哪里来) | [原回执与当前下一步](04-governance-event-sourcing/runtime-call-flow.md#重放回执里的时间差) |
| 能读出状态就能证明历史完整吗 | [同一个需求，两种读法](04-governance-event-sourcing/state-and-recovery.md#同一个需求两种读法) | [工作区检查和单项报告](16-observation/runtime-call-flow.md#为什么看到-current-却没有检查结果) |
| 换代后，第一代的提示还有用吗 | [记录结局的时间下界](06-implementation-delivery-review/runtime-call-flow.md#三个时间字段各管一件事) | [两处摘要校验](06-implementation-delivery-review/state-and-recovery.md#同一份提示为什么两个入口接受不同的摘要) |
| 工作会话换了，为什么测试还没结束 | [哪些记录有效](07-review-rework-completion/callback-trust-and-review.md#换绑后哪些会话的结束记录算数) | [通过后再做一次的条件](08-real-environment-testing/runtime-call-flow.md#通过了为什么还会再做一次) |
| 文件已经存在，为什么还要恢复 | [创建、替换与同步](02-foundation/runtime-call-flow.md#已有同名文件到底能证明什么) | [证据发布后的日志](14-evidence/runtime-call-flow.md#恢复时重读哪些事实) |

## 跨专题阅读

- **从送达到验收**　[一次投递的两种返回](00-core-objects.md#两次-accepted-分别接受了什么) → [导入工作报告](10-end-to-end-business-flow/README.md#E-SEND-07) → [核实工作结束](07-review-rework-completion/callback-trust-and-review.md#E-0704-02) → [接受实现](10-end-to-end-business-flow/README.md#E-SEND-09)。
- **测试已经通过，为什么还要重做**　[判断哪些通过能沿用](08-real-environment-testing/step-working-set.md#一步没写能否用上次的通过) → [核对谁留下结束记录](07-review-rework-completion/callback-trust-and-review.md#新会话停下了能为旧报告作证吗) → [判断重做范围](08-real-environment-testing/runtime-call-flow.md#通过了为什么还会再做一次)。
- **任务停在计划阶段**　[验收缺口与依赖](05-tasking-slice/planning-frontier.md) → [测试工作集](08-real-environment-testing/step-working-set.md) → [下一步和核验](16-observation/README.md)。
- **发出消息后没有结果**　[落地判据](06-implementation-delivery-review/runtime-call-flow.md) → [窗口判断](12-endpoint/window-judgment.md) → [传输动作](09-public-mcp-host-seams/window-transports.md) → [完成与回调](07-review-rework-completion/callback-trust-and-review.md)。
- **提交后中断**　[发布阶段](04-governance-event-sourcing/README.md) → [快照和提交候选](04-governance-event-sourcing/state-and-recovery.md) → [证据日志](14-evidence/runtime-call-flow.md) → [终态日志](07-review-rework-completion/state-and-recovery.md)。
- **追溯验证结果**　[本地验证](17-artifacts-and-contracts/maintainer-verification.md) → [现场判定和度量](17-artifacts-and-contracts/rounds-and-metrics.md) → [分享的诊断摘要](17-artifacts-and-contracts/diagnostic-bundles.md)。

## 证据边界

文件图只表示相对模块的静态引用。调用图标明直接调用或经由哪一个回调。状态图只表达守卫允许的转换。工作声明、许可、宿主观察、结果报告与 Controller 决定各有生产者。运行记录和页面只能证明其自身展示的观察。FigJam 仍为旧快照。

[绘图标准](00-agentic-diagram-standard.md) · [逐图台账](01-diagram-review-ledger.md) · [逐页依据](../plans/review-2026-12-12-depth/validation-provenance.md) · [审阅计划](../plans/review-2026-12-12-depth/plan.md) · [进度](../plans/review-2026-12-12-depth/ledger.md) · [回执](../plans/evidence/current-mermaid-render.json)
