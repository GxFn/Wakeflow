# 技术复核逐页台账

2026-12-12 · 源码 `095d1466` · 图谱起点 `60481350`。全部 93 份文档，更新 47 份，保留 46 份，新增与删除均为 0。已重审的 44 份实现页和 3 份导航页列本轮提交。保留页列最近一次内容提交，本轮只重检来源和渲染。图数一栏只计相对本轮起点图源新增或改变的图。

[分组记录](progress.md) · [逐页源码、Schema 和测试](validation-provenance.md) · [交付说明](handoff.md)

| 文档 | 状态 | 变动图数 | 主要输入 | 对应提交 |
| --- | --- | ---: | --- | --- |
| [Wakeflow 图谱入口](../../maps/README.md) | 已重审 | 0 | `maps/*/README.md` | `959ba153` |
| [逐图核验台账](../../maps/01-diagram-review-ledger.md) | 已重审 | 0 | `plans/evidence/current-mermaid-render.json` | `959ba153` |
| [从文件定位到专题](../../maps/02-file-review-index.md) | 已重审 | 0 | `src/**、tooling/**、tests/**` | `959ba153` |
| [Wakeflow 架构与代码图谱标准](../../maps/00-agentic-diagram-standard.md) | 保留 | 0 | `scripts/atlas-validation.mjs` | `a98f6e7d` |
| [Wakeflow 怎样组织多个智能体一起工作](../../maps/00-project-overview.md) | 保留 | 0 | `assets/agent-text/skills/wakeflow-design/SKILL.md` | `bdbc462a` |
| [一份需求、一次工作和多个目标](../../maps/00-core-objects.md) | 保留 | 0 | `src/governance/review/controller-implementation-review-decision.ts` | `2c9a7526` |
| [四个设计取舍如何影响一次交付](../../maps/00-design-principles.md) | 已重审 | 0 | `src/governance/demand/demand-append.ts` | `7f5d2254` |
| [为什么两个宿主共用一套业务规则](../../maps/01-overall-architecture/README.md) | 保留 | 0 | `src/entrypoints/claude-code-wakeflow-mcp.ts` | `bdbc462a` |
| [从组合根到追加外壳的导入](../../maps/01-overall-architecture/file-dependencies.md) | 已重审 | 2 | `src/entrypoints/claude-code-wakeflow-mcp.ts` | `194b5c54`、`b9f242b2` |
| [公共工具的合同与证据](../../maps/01-overall-architecture/review-evidence.md) | 已重审 | 0 | `src/entrypoints/wakeflow-public-mcp-catalog.ts` | `194b5c54` |
| [目录注册与调用回调](../../maps/01-overall-architecture/runtime-call-flow.md) | 已重审 | 1 | `src/entrypoints/wakeflow-public-mcp-server.ts` | `194b5c54`、`b9f242b2` |
| [多个窗口同时工作，维护怎么安全进入](../../maps/02-foundation/README.md) | 保留 | 0 | `src/kernel/workspace-operation-scope.ts` | `8425d713` |
| [准入与发布的直接依赖](../../maps/02-foundation/file-dependencies.md) | 已重审 | 1 | `src/foundation/filesystem/rooted-read-write-scope.ts` | `22aceb58`、`b9f242b2` |
| [硬链接创建与残留分类](../../maps/02-foundation/file-publication-and-recovery.md) | 保留 | 0 | `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts` | `7bae9c76` |
| [维护在等谁，后来者又在等谁](../../maps/02-foundation/read-write-admission.md) | 保留 | 0 | `src/foundation/filesystem/rooted-read-write-scope.ts` | `8425d713` |
| [一次原子文件写入](../../maps/02-foundation/runtime-call-flow.md) | 已重审 | 0 | `src/foundation/filesystem/durable-atomic-file-write.ts` | `22aceb58`、`3ce5a385` |
| [整树发布与精确退休](../../maps/02-foundation/tree-publication-and-recovery.md) | 保留 | 0 | `src/foundation/filesystem/durable-directory-tree-publication.ts` | `7bae9c76` |
| [改配置途中断了，怎样接着做](../../maps/03-configuration-workspace/README.md) | 保留 | 0 | `src/capabilities/workspace/maintain-workspace.ts` | `645c4a08` |
| [共享维护事务的依赖](../../maps/03-configuration-workspace/file-dependencies.md) | 已重审 | 1 | `src/capabilities/workspace/maintain-workspace.ts` | `233d671a`、`b9f242b2` |
| [配置替换的比较基线](../../maps/03-configuration-workspace/operation-scope-and-config-baseline.md) | 保留 | 0 | `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts` | `b20bd767` |
| [应用中断后的第一步](../../maps/03-configuration-workspace/runtime-call-flow.md) | 已重审 | 0 | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts` | `233d671a`、`3ce5a385` |
| [认领需求时，哪份记录算数](../../maps/04-governance-event-sourcing/README.md) | 保留 | 0 | `src/capabilities/demand/service.ts` | `7d4eae27` |
| [追加路径的直接依赖](../../maps/04-governance-event-sourcing/file-dependencies.md) | 已重审 | 1 | `src/governance/demand/demand-append.ts` | `ca58df5f`、`b9f242b2` |
| [幂等查找先于新命令决策](../../maps/04-governance-event-sourcing/runtime-call-flow.md) | 已重审 | 1 | `src/governance/demand/demand-append.ts` | `ca58df5f` |
| [快照失效时怎样读回进度](../../maps/04-governance-event-sourcing/state-and-recovery.md) | 已重审 | 1 | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts` | `ca58df5f` |
| [一条验收要求怎样变成一份任务](../../maps/05-tasking-slice/README.md) | 已重审 | 1 | `src/capabilities/tasking/tool.ts` | `7009db34` |
| [任务规划与路线读取的依赖](../../maps/05-tasking-slice/file-dependencies.md) | 已重审 | 1 | `src/capabilities/tasking/tool.ts` | `7009db34`、`b9f242b2` |
| [缺口怎样进入下一步](../../maps/05-tasking-slice/planning-frontier.md) | 保留 | 0 | `src/governance/controller/demand-controller-route.ts` | `0dd2aeb1` |
| [两种任务包怎样准入](../../maps/05-tasking-slice/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/tasking/service.ts` | `7009db34` |
| [有了任务包，消息就发出去了吗](../../maps/06-implementation-delivery-review/README.md) | 已重审 | 2 | `src/capabilities/delivery/service.ts` | `fa8c8224`、`b9f242b2`、`3ce5a385` |
| [签发和判定所用的直接依赖](../../maps/06-implementation-delivery-review/file-dependencies.md) | 已重审 | 1 | `src/capabilities/delivery/service.ts` | `fa8c8224`、`b9f242b2` |
| [谁证明消息已经落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | 已重审 | 0 | `src/kernel/prompt-digest.ts` | `fa8c8224`、`3ce5a385` |
| [发送前拒绝后的两条路径](../../maps/06-implementation-delivery-review/state-and-recovery.md) | 已重审 | 0 | `src/capabilities/delivery/service.ts` | `fa8c8224` |
| [窗口说做完了，谁来决定接受](../../maps/07-review-rework-completion/README.md) | 已重审 | 1 | `src/capabilities/result-review/service.ts` | `7f5d2254`、`3ce5a385` |
| [工作会话和控制会话证明不同事实](../../maps/07-review-rework-completion/callback-trust-and-review.md) | 已重审 | 1 | `src/capabilities/result-review/service.ts` | `7f5d2254`、`b9f242b2`、`3ce5a385` |
| [报告与收尾分别依赖什么](../../maps/07-review-rework-completion/file-dependencies.md) | 已重审 | 1 | `src/capabilities/result-review/service.ts` | `7f5d2254`、`b9f242b2` |
| [从报告构造控制窗口回调](../../maps/07-review-rework-completion/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/result-review/service.ts` | `7f5d2254` |
| [完成、取消和续接的持久边界](../../maps/07-review-rework-completion/state-and-recovery.md) | 保留 | 0 | `src/capabilities/demand/lifecycle.ts` | `846e4f9c` |
| [这次测试到底要跑哪几步](../../maps/08-real-environment-testing/README.md) | 保留 | 0 | `src/capabilities/delivery/service.ts` | `716e5f53` |
| [工作集的三个读者](../../maps/08-real-environment-testing/file-dependencies.md) | 已重审 | 1 | `src/capabilities/delivery/service.ts` | `ef616c86`、`b9f242b2` |
| [测试决定如何使用全合同结论](../../maps/08-real-environment-testing/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/result-review/decide.ts` | `ef616c86` |
| [有效通过、失败和未决的来源](../../maps/08-real-environment-testing/step-working-set.md) | 已重审 | 0 | `src/capabilities/result-review/service.ts` | `ef616c86` |
| [同一项任务通过哪三条路线送达](../../maps/09-public-mcp-host-seams/README.md) | 保留 | 0 | `src/capabilities/endpoint/service.ts` | `5b994768` |
| [端点、宿主与共享端口的引用](../../maps/09-public-mcp-host-seams/file-dependencies.md) | 已重审 | 1 | `src/capabilities/endpoint/service.ts` | `26a3d6ab`、`b9f242b2` |
| [会话观察写入哪个工作区](../../maps/09-public-mcp-host-seams/host-effect-handshake.md) | 保留 | 0 | `src/entrypoints/wakeflow-hook-observer.ts` | `fe5bc554` |
| [项目线程与执行目录](../../maps/09-public-mcp-host-seams/project-chats-and-execution-roots.md) | 保留 | 0 | `src/hosts/codex/codex-host.ts` | `fe5bc554` |
| [启动列出工具与调用授权](../../maps/09-public-mcp-host-seams/runtime-call-flow.md) | 已重审 | 0 | `src/entrypoints/wakeflow-public-mcp-server.ts` | `26a3d6ab` |
| [窗格与桌面怎样执行继续动作](../../maps/09-public-mcp-host-seams/window-transports.md) | 保留 | 0 | `src/hosts/claude-code/claude-code-host.ts` | `06d0ca37` |
| [跟一条需求走到归档](../../maps/10-end-to-end-business-flow/README.md) | 保留 | 0 | `assets/agent-text/skills/wakeflow-design/SKILL.md` | `2c9a7526` |
| [快速需求直接复用的工具](../../maps/10-end-to-end-business-flow/file-dependencies.md) | 已重审 | 1 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | `a246ec54`、`b9f242b2` |
| [接受之后可以紧接哪一步](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md) | 保留 | 0 | `src/entrypoints/wakeflow-public-mcp-follow-up.ts` | `5e4b36b5` |
| [怎样读场景证据](../../maps/10-end-to-end-business-flow/review-evidence.md) | 保留 | 0 | `src/capabilities/delivery/tool.ts` | `86d892e5` |
| [快速需求的四步调用](../../maps/10-end-to-end-business-flow/runtime-call-flow.md) | 已重审 | 0 | `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | `a246ec54` |
| [归档后如何再回到活动状态](../../maps/10-end-to-end-business-flow/state-and-recovery.md) | 保留 | 0 | `src/governance/demand/model/demand-aggregate-state-lifecycle.ts` | `5b994768` |
| [同一条命令怎样避免误写或重复执行](../../maps/11-kernel/README.md) | 已重审 | 0 | `src/kernel/publication-transaction.ts` | `ef94bb89` |
| [外壳与作用域导入](../../maps/11-kernel/file-dependencies.md) | 已重审 | 1 | `src/application/command/publication-tool.ts` | `ef94bb89`、`b9f242b2` |
| [观察历史如何写入和读取](../../maps/11-kernel/hook-history.md) | 保留 | 0 | `src/kernel/hook-observations.ts` | `8db93bcc` |
| [凭证扫描怎样保留原文位置](../../maps/11-kernel/privacy-boundary.md) | 保留 | 0 | `src/kernel/privacy-scan.ts` | `8db93bcc` |
| [异常怎样变成可返回的字段](../../maps/11-kernel/runtime-call-flow.md) | 已重审 | 0 | `src/kernel/command-shell.ts` | `ef94bb89`、`3ce5a385` |
| [嵌套范围和维护保留](../../maps/11-kernel/workspace-operation-scope.md) | 保留 | 0 | `src/kernel/workspace-operation-scope.ts` | `8db93bcc` |
| [一个逻辑窗口怎样找到当前会话](../../maps/12-endpoint/README.md) | 保留 | 0 | `src/capabilities/endpoint/service.ts` | `5b994768` |
| [会话开始与检出准入分两步](../../maps/12-endpoint/execution-roots.md) | 保留 | 0 | `src/capabilities/endpoint/service.ts` | `06d0ca37` |
| [绑定写者与窗口判断的导入](../../maps/12-endpoint/file-dependencies.md) | 已重审 | 1 | `src/capabilities/endpoint/service.ts` | `5e251c80`、`b9f242b2` |
| [为什么锁外读到空闲仍会被拒](../../maps/12-endpoint/runtime-call-flow.md) | 已重审 | 1 | `src/capabilities/endpoint/service.ts` | `5e251c80`、`b9f242b2` |
| [先识别窗口状态，再决定能否继续](../../maps/12-endpoint/window-judgment.md) | 保留 | 0 | `src/capabilities/endpoint/service.ts` | `06d0ca37` |
| [需求原文不能改，看板为什么能更新](../../maps/13-requirement/README.md) | 保留 | 0 | `src/capabilities/requirement/service.ts` | `0509d5ba` |
| [需求切片到记录发布器](../../maps/13-requirement/file-dependencies.md) | 已重审 | 1 | `src/capabilities/requirement/service.ts` | `f4fc5e6b`、`b9f242b2` |
| [确认页何时可以展示正文](../../maps/13-requirement/privacy-preview.md) | 保留 | 0 | `src/capabilities/requirement/service.ts` | `06d0ca37` |
| [新记录怎样进入账本](../../maps/13-requirement/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/requirement/service.ts` | `f4fc5e6b` |
| [评审时怎样找到当时那份证据](../../maps/14-evidence/README.md) | 保留 | 0 | `src/capabilities/evidence/service.ts` | `22ab1bcc` |
| [捕获、事务和结算的依赖](../../maps/14-evidence/file-dependencies.md) | 已重审 | 1 | `src/capabilities/evidence/service.ts` | `b12e12d0`、`b9f242b2` |
| [确认能解除哪些内容阻塞](../../maps/14-evidence/privacy-and-source-consistency.md) | 保留 | 0 | `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts` | `1f8443a9` |
| [中断后何时重读来源](../../maps/14-evidence/runtime-call-flow.md) | 已重审 | 0 | `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts` | `b12e12d0`、`b9f242b2`、`3ce5a385` |
| [两项工作怎样避免改到同一个检出](../../maps/15-pod/README.md) | 保留 | 0 | `src/capabilities/pod/service.ts` | `5b994768` |
| [配置、窗口和检出各自的依赖](../../maps/15-pod/file-dependencies.md) | 已重审 | 1 | `src/capabilities/pod/service.ts` | `c672ed38`、`b9f242b2` |
| [从关闭意向到移除配置](../../maps/15-pod/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/pod/service.ts` | `c672ed38` |
| [如何知道现在该做什么，哪些事实还无法确认](../../maps/16-observation/README.md) | 保留 | 0 | `src/capabilities/observation/service.ts` | `066fde57` |
| [读工具与共享观察的导入](../../maps/16-observation/file-dependencies.md) | 已重审 | 1 | `src/capabilities/observation/service.ts` | `2843d196`、`b9f242b2` |
| [状态读取与变更后刷新](../../maps/16-observation/projection-recovery.md) | 保留 | 0 | `src/application/observation/active-projection-refresh.ts` | `06d0ca37` |
| [哪些检查共同决定 verify 的结果](../../maps/16-observation/runtime-call-flow.md) | 已重审 | 0 | `src/capabilities/observation/service.ts` | `2843d196`、`3ce5a385` |
| [哪个进程的版本过旧](../../maps/16-observation/runtime-evidence.md) | 保留 | 0 | `src/capabilities/observation/service.ts` | `06d0ca37` |
| [同一份源码怎样交付给两个宿主](../../maps/17-artifacts-and-contracts/README.md) | 保留 | 0 | `tooling/artifacts/build-plugin-artifacts.ts` | `f38afc41` |
| [持续集成报告的证明范围](../../maps/17-artifacts-and-contracts/ci-and-model-evidence.md) | 保留 | 0 | `tooling/verification/verify.ts` | `b49d1b49` |
| [故障包如何生成可分享摘要](../../maps/17-artifacts-and-contracts/diagnostic-bundles.md) | 保留 | 0 | `tooling/diagnostics/bundle.ts` | `b49d1b49` |
| [构建、检查和安装预检的直接导入](../../maps/17-artifacts-and-contracts/file-dependencies.md) | 已重审 | 1 | `tooling/artifacts/inspect-local-installation.ts` | `0ac0a2e4`、`b9f242b2` |
| [相同版本目录是否可复用](../../maps/17-artifacts-and-contracts/installation-and-runtime-identity.md) | 保留 | 0 | `tooling/artifacts/inspect-local-installation.ts` | `b49d1b49` |
| [实验、原生尝试与导入回执](../../maps/17-artifacts-and-contracts/lab-and-live-tools.md) | 保留 | 0 | `tooling/lab/lab.ts` | `06d0ca37` |
| [固定业务实验核对到哪里](../../maps/17-artifacts-and-contracts/lab-business-scenarios.md) | 保留 | 0 | `tooling/lab/lab.ts` | `a98f6e7d` |
| [验证回执怎样结算](../../maps/17-artifacts-and-contracts/maintainer-verification.md) | 保留 | 0 | `tooling/verification/verify.ts` | `b49d1b49` |
| [受限审阅副本的四个入口](../../maps/17-artifacts-and-contracts/review-copy.md) | 保留 | 0 | `tooling/cli.ts` | `b49d1b49` |
| [现场判定与下一步度量](../../maps/17-artifacts-and-contracts/rounds-and-metrics.md) | 保留 | 0 | `tooling/live/round-check.ts` | `06d0ca37` |
| [怎样判断制品与源码重建一致](../../maps/17-artifacts-and-contracts/runtime-call-flow.md) | 已重审 | 0 | `tooling/artifacts/check-plugin-artifacts.ts` | `0ac0a2e4` |
| [一百份 Schema 的生成边界](../../maps/17-artifacts-and-contracts/schema-and-validation.md) | 保留 | 0 | `tooling/codegen/schema-types.ts` | `b49d1b49` |
