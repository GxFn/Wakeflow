# Wakeflow 图谱入口

插件 **1.4.12** · 基线 `095d1466` · 2026-12-12。17 个专题，90 份 Markdown，94 张图。图谱以仓库中的生产代码、Schema 与测试为准。图中描述的是可复核的代码路径，测试列说明断言，根测试本轮未运行。

先读[跨角色接力](10-end-to-end-business-flow/README.md)看一项工作怎样推进。查具体调用用[公共工具与成对合同](01-overall-architecture/review-evidence.md)。查代码从[逐文件索引](02-file-review-index.md)进入。

## 按问题查找

| 专题 | 要回答的问题 | 页数 | 图数 |
| --- | --- | ---: | ---: |
| [01 九层与组合根](01-overall-architecture/README.md) | 十个顶层目录为什么是九层，入口怎样登记工具 | 4 | 5 |
| [02 基础原语](02-foundation/README.md) | 工作区读写怎样排队，原子写和目录发布怎样恢复 | 6 | 7 |
| [03 配置与工作区](03-configuration-workspace/README.md) | 配置、受管正文与维护意图如何共同约束重试 | 4 | 4 |
| [04 事件与权威](04-governance-event-sourcing/README.md) | 首次发布、命令追加、快照、事件升级各有什么依据 | 4 | 5 |
| [05 任务规划](05-tasking-slice/README.md) | 任务怎样引用需求，依赖顺序和未锚条目怎样进入路线 | 4 | 4 |
| [06 投递与落地](06-implementation-delivery-review/README.md) | 谁给发送许可，如何证明落地，什么时候可以换代 | 4 | 5 |
| [07 评审与生命周期](07-review-rework-completion/README.md) | 结果、回调、完成观察、控制者判断与归档怎样衔接 | 5 | 6 |
| [08 测试合同](08-real-environment-testing/README.md) | 哪些通过可以沿用，失败、漏报和缺少完成记录怎样再跑 | 4 | 5 |
| [09 公共入口与宿主](09-public-mcp-host-seams/README.md) | 两个宿主怎样接入，谁执行每条路线的动作 | 6 | 6 |
| [10 业务接力](10-end-to-end-business-flow/README.md) | 各角色如何交接，复合调用中断时保留哪几步 | 6 | 6 |
| [11 内核与命令](11-kernel/README.md) | 命令怎样准入，私有值、错误原因和观察记录如何处理 | 6 | 6 |
| [12 执行端点](12-endpoint/README.md) | 工作目录与绑定如何复核，什么时候恢复、换绑或请用户处理 | 5 | 5 |
| [13 需求与看板](13-requirement/README.md) | 确认页展示什么，谁可以认领、撤回或接续补充包 | 4 | 5 |
| [14 受管证据](14-evidence/README.md) | 文件和引用如何封存，记录缺失时怎样恢复 | 4 | 4 |
| [15 Pod 隔离](15-pod/README.md) | 谁占用检出，关闭中的 Pod 如何结清 | 3 | 3 |
| [16 观察与投影](16-observation/README.md) | 状态怎么选下一步，核验与刷新怎样分责 | 5 | 5 |
| [17 合同、制品与维护](17-artifacts-and-contracts/README.md) | 合同和制品如何产生，验证、实验、现场和度量分别说明什么 | 12 | 12 |

专题之外另有本页、标准、逐图台账和逐文件索引四页，标准含一张方法图。

## 跨专题阅读

- **任务停在计划阶段**　[验收缺口与依赖](05-tasking-slice/planning-frontier.md) → [测试工作集](08-real-environment-testing/step-working-set.md) → [下一步和核验](16-observation/README.md)。
- **发出消息后没有结果**　[落地判据](06-implementation-delivery-review/runtime-call-flow.md) → [窗口判断](12-endpoint/window-judgment.md) → [传输动作](09-public-mcp-host-seams/window-transports.md) → [完成与回调](07-review-rework-completion/callback-trust-and-review.md)。
- **提交后中断**　[发布阶段](04-governance-event-sourcing/README.md) → [快照和提交候选](04-governance-event-sourcing/state-and-recovery.md) → [证据日志](14-evidence/runtime-call-flow.md) → [终态日志](07-review-rework-completion/state-and-recovery.md)。
- **追溯验证结果**　[本地验证](17-artifacts-and-contracts/maintainer-verification.md) → [现场判定和度量](17-artifacts-and-contracts/rounds-and-metrics.md) → [分享的诊断摘要](17-artifacts-and-contracts/diagnostic-bundles.md)。

## 证据边界

文件图只表示相对模块的静态引用。调用图标明直接调用或经由哪一个回调。状态图只表达守卫允许的转换。工作声明、许可、宿主观察、结果报告与 Controller 决定各有生产者。运行记录和页面只能证明其自身展示的观察。FigJam 仍为旧快照。

[绘图标准](00-agentic-diagram-standard.md) · [逐图台账](01-diagram-review-ledger.md) · [逐页依据](../plans/review-2026-12-12-1.4.12/validation-provenance.md) · [审阅计划](../plans/review-2026-12-12-1.4.12/plan.md) · [进度](../plans/review-2026-12-12-1.4.12/ledger.md) · [回执](../plans/evidence/current-mermaid-render.json)
