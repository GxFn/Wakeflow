# 阅读改版逐页台账

源码基线 `095d1466`，插件 1.4.12。相对 `de2b347a`，新增 3 页，更新 34 页，保留 56 页，删除 0 页。共 93 页，待审 0 页。保留表示沿用首次重审结论，核对本次指纹和渲染，不把保留页计作本轮改写。

每行列一份文档和一处主要来源。新增和更新页列出本轮对应提交，保留页列出最近一次内容提交。多次提交按先后顺序排列。具体符号、Schema、测试和额外输入见[逐页依据](validation-provenance.md)。渲染记录见[逐图台账](../../maps/01-diagram-review-ledger.md)。

| 组 | 文档 | 状态 | 主要输入 | 对应提交 |
| --- | --- | --- | --- | --- |
| 入口 | [Wakeflow 图谱入口](../../maps/README.md) | 已重审 | `maps/*/README.md` | `5b994768`、`a98f6e7d` |
| 入口 | [Wakeflow 怎样组织多个智能体一起工作](../../maps/00-project-overview.md) | 新增 | `assets/agent-text/skills/wakeflow-design/SKILL.md` | `2bc5345c`、`5b994768` |
| 入口 | [一份需求、一次工作和多个目标](../../maps/00-core-objects.md) | 新增 | `src/governance/review/controller-implementation-review-decision.ts` | `2bc5345c` |
| 入口 | [四个设计取舍如何影响一次交付](../../maps/00-design-principles.md) | 新增 | `src/governance/demand/demand-append.ts` | `2bc5345c` |
| 入口 | [Wakeflow 架构与代码图谱标准](../../maps/00-agentic-diagram-standard.md) | 已重审 | `scripts/atlas-validation.mjs` | `a98f6e7d` |
| 入口 | [逐图核验台账](../../maps/01-diagram-review-ledger.md) | 已重审 | `plans/evidence/current-mermaid-render.json` | `a98f6e7d` |
| 入口 | [从文件定位到专题](../../maps/02-file-review-index.md) | 已重审 | `plans/review-2026-12-12-1.4.12/source-inventory.json` | `a98f6e7d` |
| 01 | [为什么两个宿主共用一套业务规则](../../maps/01-overall-architecture/README.md) | 已重审 | `src/entrypoints/claude-code-wakeflow-mcp.ts` | `4d79bedf`、`5b994768` |
| 01 | [从组合根到追加外壳的导入](../../maps/01-overall-architecture/file-dependencies.md) | 保留 | `src/entrypoints/claude-code-wakeflow-mcp.ts` | `06d0ca37` |
| 01 | [公共工具的合同与证据](../../maps/01-overall-architecture/review-evidence.md) | 保留 | `src/entrypoints/wakeflow-public-mcp-catalog.ts` | `06d0ca37` |
| 01 | [目录注册与调用回调](../../maps/01-overall-architecture/runtime-call-flow.md) | 保留 | `src/entrypoints/wakeflow-public-mcp-server.ts` | `5a1e9744` |
| 02 | [多个窗口同时工作，维护怎么安全进入](../../maps/02-foundation/README.md) | 已重审 | `src/kernel/workspace-operation-scope.ts` | `065d73a4` |
| 02 | [准入与发布的直接依赖](../../maps/02-foundation/file-dependencies.md) | 保留 | `src/foundation/filesystem/rooted-read-write-scope.ts` | `7bae9c76` |
| 02 | [硬链接创建与残留分类](../../maps/02-foundation/file-publication-and-recovery.md) | 保留 | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts` | `7bae9c76` |
| 02 | [为什么等候中的写者能挡住新读者](../../maps/02-foundation/read-write-admission.md) | 已重审 | `src/foundation/filesystem/rooted-read-write-scope.ts` | `065d73a4` |
| 02 | [一次原子文件写入](../../maps/02-foundation/runtime-call-flow.md) | 保留 | `src/foundation/filesystem/durable-atomic-file-write.ts` | `06d0ca37` |
| 02 | [整树发布与精确退休](../../maps/02-foundation/tree-publication-and-recovery.md) | 保留 | `src/foundation/filesystem/durable-directory-tree-publication.ts` | `7bae9c76` |
| 03 | [改配置途中断了，怎样接着做](../../maps/03-configuration-workspace/README.md) | 已重审 | `src/capabilities/workspace/maintain-workspace.ts` | `645c4a08` |
| 03 | [共享维护事务的依赖](../../maps/03-configuration-workspace/file-dependencies.md) | 保留 | `src/capabilities/workspace/maintain-workspace.ts` | `06d0ca37` |
| 03 | [配置替换的比较基线](../../maps/03-configuration-workspace/operation-scope-and-config-baseline.md) | 保留 | `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts` | `b20bd767` |
| 03 | [应用中断后的第一步](../../maps/03-configuration-workspace/runtime-call-flow.md) | 已重审 | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts` | `645c4a08` |
| 04 | [认领需求时，哪份记录算数](../../maps/04-governance-event-sourcing/README.md) | 已重审 | `src/capabilities/demand/service.ts` | `7d4eae27` |
| 04 | [追加路径的直接依赖](../../maps/04-governance-event-sourcing/file-dependencies.md) | 保留 | `src/governance/demand/demand-append.ts` | `5589b9fe` |
| 04 | [幂等查找先于新命令决策](../../maps/04-governance-event-sourcing/runtime-call-flow.md) | 保留 | `src/governance/demand/demand-append.ts` | `06d0ca37` |
| 04 | [快照失效时怎样读回进度](../../maps/04-governance-event-sourcing/state-and-recovery.md) | 已重审 | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts` | `7d4eae27` |
| 05 | [一条验收要求怎样变成一份任务](../../maps/05-tasking-slice/README.md) | 已重审 | `src/capabilities/tasking/tool.ts` | `0dd2aeb1` |
| 05 | [任务规划与路线读取的依赖](../../maps/05-tasking-slice/file-dependencies.md) | 保留 | `src/capabilities/tasking/tool.ts` | `240f8737` |
| 05 | [缺口怎样进入下一步](../../maps/05-tasking-slice/planning-frontier.md) | 已重审 | `src/governance/controller/demand-controller-route.ts` | `0dd2aeb1` |
| 05 | [两种任务包怎样准入](../../maps/05-tasking-slice/runtime-call-flow.md) | 保留 | `src/capabilities/tasking/service.ts` | `240f8737` |
| 06 | [有了任务包，消息就发出去了吗](../../maps/06-implementation-delivery-review/README.md) | 已重审 | `src/capabilities/delivery/service.ts` | `10efe441`、`5b994768` |
| 06 | [签发和判定所用的直接依赖](../../maps/06-implementation-delivery-review/file-dependencies.md) | 保留 | `src/capabilities/delivery/service.ts` | `37e4003b` |
| 06 | [谁证明消息已经落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | 已重审 | `src/kernel/prompt-digest.ts` | `10efe441` |
| 06 | [发送前拒绝后的两条路径](../../maps/06-implementation-delivery-review/state-and-recovery.md) | 已重审 | `src/capabilities/delivery/service.ts` | `10efe441` |
| 07 | [窗口说做完了，谁来决定接受](../../maps/07-review-rework-completion/README.md) | 已重审 | `src/capabilities/result-review/service.ts` | `846e4f9c`、`5b994768` |
| 07 | [工作会话和控制会话证明不同事实](../../maps/07-review-rework-completion/callback-trust-and-review.md) | 已重审 | `src/capabilities/result-review/service.ts` | `846e4f9c` |
| 07 | [报告与收尾分别依赖什么](../../maps/07-review-rework-completion/file-dependencies.md) | 保留 | `src/capabilities/result-review/service.ts` | `99e76b2b` |
| 07 | [从报告构造控制窗口回调](../../maps/07-review-rework-completion/runtime-call-flow.md) | 保留 | `src/capabilities/result-review/service.ts` | `99e76b2b` |
| 07 | [完成、取消和续接的持久边界](../../maps/07-review-rework-completion/state-and-recovery.md) | 已重审 | `src/capabilities/demand/lifecycle.ts` | `846e4f9c` |
| 08 | [这次测试到底要跑哪几步](../../maps/08-real-environment-testing/README.md) | 已重审 | `src/capabilities/delivery/service.ts` | `716e5f53` |
| 08 | [工作集的三个读者](../../maps/08-real-environment-testing/file-dependencies.md) | 保留 | `src/capabilities/delivery/service.ts` | `44ddc70f` |
| 08 | [测试决定如何使用全合同结论](../../maps/08-real-environment-testing/runtime-call-flow.md) | 保留 | `src/capabilities/result-review/decide.ts` | `06d0ca37` |
| 08 | [有效通过、失败和未决的来源](../../maps/08-real-environment-testing/step-working-set.md) | 保留 | `src/capabilities/result-review/service.ts` | `06d0ca37` |
| 09 | [同一项任务通过哪三条路线送达](../../maps/09-public-mcp-host-seams/README.md) | 已重审 | `src/capabilities/endpoint/service.ts` | `701f59a5`、`5b994768` |
| 09 | [端点、宿主与共享端口的引用](../../maps/09-public-mcp-host-seams/file-dependencies.md) | 保留 | `src/capabilities/endpoint/service.ts` | `fe5bc554` |
| 09 | [会话观察写入哪个工作区](../../maps/09-public-mcp-host-seams/host-effect-handshake.md) | 保留 | `src/entrypoints/wakeflow-hook-observer.ts` | `fe5bc554` |
| 09 | [项目线程与执行目录](../../maps/09-public-mcp-host-seams/project-chats-and-execution-roots.md) | 保留 | `src/hosts/codex/codex-host.ts` | `fe5bc554` |
| 09 | [启动列出工具与调用授权](../../maps/09-public-mcp-host-seams/runtime-call-flow.md) | 保留 | `src/entrypoints/wakeflow-public-mcp-server.ts` | `fe5bc554` |
| 09 | [窗格与桌面怎样执行继续动作](../../maps/09-public-mcp-host-seams/window-transports.md) | 保留 | `src/hosts/claude-code/claude-code-host.ts` | `06d0ca37` |
| 10 | [跟一条需求走到归档](../../maps/10-end-to-end-business-flow/README.md) | 已重审 | `assets/agent-text/skills/wakeflow-design/SKILL.md` | `2bc5345c`、`5e4b36b5` |
| 10 | [快速需求直接复用的工具](../../maps/10-end-to-end-business-flow/file-dependencies.md) | 保留 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | `86d892e5` |
| 10 | [接受之后可以紧接哪一步](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md) | 已重审 | `src/entrypoints/wakeflow-public-mcp-follow-up.ts` | `5e4b36b5` |
| 10 | [怎样读场景证据](../../maps/10-end-to-end-business-flow/review-evidence.md) | 保留 | `src/capabilities/delivery/tool.ts` | `86d892e5` |
| 10 | [快速需求的四步调用](../../maps/10-end-to-end-business-flow/runtime-call-flow.md) | 保留 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | `86d892e5` |
| 10 | [归档后如何再回到活动状态](../../maps/10-end-to-end-business-flow/state-and-recovery.md) | 已重审 | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts` | `5e4b36b5`、`5b994768` |
| 11 | [同一条命令怎样避免误写或重复执行](../../maps/11-kernel/README.md) | 已重审 | `src/application/command/publication-tool.ts` | `ab0ec214` |
| 11 | [外壳与作用域导入](../../maps/11-kernel/file-dependencies.md) | 保留 | `src/application/command/publication-tool.ts` | `8db93bcc` |
| 11 | [观察历史如何写入和读取](../../maps/11-kernel/hook-history.md) | 保留 | `src/kernel/hook-observations.ts` | `8db93bcc` |
| 11 | [凭证扫描怎样保留原文位置](../../maps/11-kernel/privacy-boundary.md) | 保留 | `src/kernel/privacy-scan.ts` | `8db93bcc` |
| 11 | [异常怎样变成可返回的字段](../../maps/11-kernel/runtime-call-flow.md) | 保留 | `src/kernel/command-shell.ts` | `06d0ca37` |
| 11 | [嵌套范围和维护保留](../../maps/11-kernel/workspace-operation-scope.md) | 保留 | `src/kernel/workspace-operation-scope.ts` | `8db93bcc` |
| 12 | [一个逻辑窗口怎样找到当前会话](../../maps/12-endpoint/README.md) | 已重审 | `src/capabilities/endpoint/service.ts` | `3b6f52fc`、`5b994768` |
| 12 | [会话开始与检出准入分两步](../../maps/12-endpoint/execution-roots.md) | 保留 | `src/capabilities/endpoint/service.ts` | `06d0ca37` |
| 12 | [绑定写者与窗口判断的导入](../../maps/12-endpoint/file-dependencies.md) | 保留 | `src/capabilities/endpoint/service.ts` | `a81725ea` |
| 12 | [为什么锁外读到空闲仍会被拒](../../maps/12-endpoint/runtime-call-flow.md) | 保留 | `src/capabilities/endpoint/service.ts` | `a81725ea` |
| 12 | [先识别窗口状态，再决定能否继续](../../maps/12-endpoint/window-judgment.md) | 保留 | `src/capabilities/endpoint/service.ts` | `06d0ca37` |
| 13 | [需求原文不能改，看板为什么能更新](../../maps/13-requirement/README.md) | 已重审 | `src/capabilities/requirement/service.ts` | `0509d5ba` |
| 13 | [需求切片到记录发布器](../../maps/13-requirement/file-dependencies.md) | 保留 | `src/capabilities/requirement/service.ts` | `350f2417` |
| 13 | [确认页何时可以展示正文](../../maps/13-requirement/privacy-preview.md) | 保留 | `src/capabilities/requirement/service.ts` | `06d0ca37` |
| 13 | [新记录怎样进入账本](../../maps/13-requirement/runtime-call-flow.md) | 保留 | `src/capabilities/requirement/service.ts` | `350f2417` |
| 14 | [评审时怎样找到当时那份证据](../../maps/14-evidence/README.md) | 已重审 | `src/capabilities/evidence/service.ts` | `22ab1bcc` |
| 14 | [捕获、事务和结算的依赖](../../maps/14-evidence/file-dependencies.md) | 保留 | `src/capabilities/evidence/service.ts` | `1f8443a9` |
| 14 | [确认能解除哪些内容阻塞](../../maps/14-evidence/privacy-and-source-consistency.md) | 保留 | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts` | `1f8443a9` |
| 14 | [中断后何时重读来源](../../maps/14-evidence/runtime-call-flow.md) | 已重审 | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts` | `22ab1bcc` |
| 15 | [两项工作怎样避免改到同一个检出](../../maps/15-pod/README.md) | 已重审 | `src/capabilities/pod/service.ts` | `e0afa83a`、`5b994768` |
| 15 | [配置、窗口和检出各自的依赖](../../maps/15-pod/file-dependencies.md) | 保留 | `src/capabilities/pod/service.ts` | `0b9ed1ca` |
| 15 | [从关闭意向到移除配置](../../maps/15-pod/runtime-call-flow.md) | 保留 | `src/capabilities/pod/service.ts` | `0b9ed1ca` |
| 16 | [如何知道现在该做什么，哪些事实还无法确认](../../maps/16-observation/README.md) | 已重审 | `src/capabilities/observation/service.ts` | `066fde57` |
| 16 | [读工具与共享观察的导入](../../maps/16-observation/file-dependencies.md) | 保留 | `src/capabilities/observation/service.ts` | `51ef0c9f` |
| 16 | [状态读取与变更后刷新](../../maps/16-observation/projection-recovery.md) | 保留 | `src/application/observation/active-projection-refresh.ts` | `06d0ca37` |
| 16 | [哪些检查共同决定 verify 的结果](../../maps/16-observation/runtime-call-flow.md) | 已重审 | `src/capabilities/observation/service.ts` | `066fde57` |
| 16 | [哪个进程的版本过旧](../../maps/16-observation/runtime-evidence.md) | 保留 | `src/capabilities/observation/service.ts` | `06d0ca37` |
| 17 | [同一份源码怎样交付给两个宿主](../../maps/17-artifacts-and-contracts/README.md) | 已重审 | `tooling/artifacts/build-plugin-artifacts.ts` | `f38afc41` |
| 17 | [持续集成报告的证明范围](../../maps/17-artifacts-and-contracts/ci-and-model-evidence.md) | 保留 | `tooling/verification/verify.ts` | `b49d1b49` |
| 17 | [故障包如何生成可分享摘要](../../maps/17-artifacts-and-contracts/diagnostic-bundles.md) | 保留 | `tooling/diagnostics/bundle.ts` | `b49d1b49` |
| 17 | [构建、检查和安装预检的直接导入](../../maps/17-artifacts-and-contracts/file-dependencies.md) | 保留 | `tooling/artifacts/inspect-local-installation.ts` | `b49d1b49` |
| 17 | [相同版本目录是否可复用](../../maps/17-artifacts-and-contracts/installation-and-runtime-identity.md) | 保留 | `tooling/artifacts/inspect-local-installation.ts` | `b49d1b49` |
| 17 | [实验、原生尝试与导入回执](../../maps/17-artifacts-and-contracts/lab-and-live-tools.md) | 保留 | `tooling/lab/lab.ts` | `06d0ca37` |
| 17 | [固定业务实验核对到哪里](../../maps/17-artifacts-and-contracts/lab-business-scenarios.md) | 已重审 | `tooling/lab/lab.ts` | `f38afc41`、`a98f6e7d` |
| 17 | [验证回执怎样结算](../../maps/17-artifacts-and-contracts/maintainer-verification.md) | 保留 | `tooling/verification/verify.ts` | `b49d1b49` |
| 17 | [受限审阅副本的四个入口](../../maps/17-artifacts-and-contracts/review-copy.md) | 保留 | `tooling/cli.ts` | `b49d1b49` |
| 17 | [现场判定与下一步度量](../../maps/17-artifacts-and-contracts/rounds-and-metrics.md) | 保留 | `tooling/live/round-check.ts` | `06d0ca37` |
| 17 | [怎样判断制品与源码重建一致](../../maps/17-artifacts-and-contracts/runtime-call-flow.md) | 保留 | `tooling/artifacts/check-plugin-artifacts.ts` | `b49d1b49` |
| 17 | [一百份 Schema 的生成边界](../../maps/17-artifacts-and-contracts/schema-and-validation.md) | 保留 | `tooling/codegen/schema-types.ts` | `b49d1b49` |
