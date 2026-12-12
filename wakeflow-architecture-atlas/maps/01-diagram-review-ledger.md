# 逐图核验台账

基线 `095d1466`，2026-12-12。图号取文件内次序，证据编号取图内第一条至最后一条。形状为 SVG 视口宽 × 高，来自本轮浏览器回执。文档内的每个节点表与边表给出源码和测试，首行仅说明绘图方法。

[目录](README.md) · [来源库存](02-file-review-index.md) · [逐页进度](../plans/review-2026-12-12-1.4.12/ledger.md) · [浏览器回执](../plans/evidence/current-mermaid-render.json)

| 组 | 图名与所在页 | 图号 | 证据编号区间 | 渲染 | 形状 |
| --- | --- | ---: | --- | --- | ---: |
| 00 | [流程图生成与人工审阅边界](00-agentic-diagram-standard.md) | 1 | `E-STD-01` 至 `E-STD-07` | 通过 | 924 × 606 |
| 01 | [九层中的公共工具入口](01-overall-architecture/README.md) | 1 | `E-0101-01` 至 `E-0101-05` | 通过 | 403 × 638 |
| 01 | [从组合根到追加外壳的导入](01-overall-architecture/file-dependencies.md) | 1 | `E-0102-01` 至 `E-0102-07` | 通过 | 2599 × 266 |
| 01 | [九层在投递切片中的直接引用](01-overall-architecture/file-dependencies.md) | 2 | `E-0151-01` 至 `E-0151-11` | 通过 | 1207 × 1076 |
| 01 | [公共工具的合同与证据](01-overall-architecture/review-evidence.md) | 1 | `E-0104-01` 至 `E-0104-02` | 通过 | 355 × 196 |
| 01 | [目录注册与调用回调](01-overall-architecture/runtime-call-flow.md) | 1 | `E-0103-01` 至 `E-0103-06` | 通过 | 648 × 327 |
| 02 | [根内资源如何进入操作范围](02-foundation/README.md) | 1 | `E-0201-01` 至 `E-0201-03` | 通过 | 216 × 638 |
| 02 | [准入与发布的直接依赖](02-foundation/file-dependencies.md) | 1 | `E-0202-01` 至 `E-0202-06` | 通过 | 1332 × 549 |
| 02 | [硬链接创建与残留分类](02-foundation/file-publication-and-recovery.md) | 1 | `E-0205-01` 至 `E-0205-03` | 通过 | 355 × 327 |
| 02 | [为什么等候中的写者能挡住新读者](02-foundation/read-write-admission.md) | 1 | `E-0204-01` 至 `E-0204-03` | 通过 | 159 × 458 |
| 02 | [一次原子文件写入](02-foundation/runtime-call-flow.md) | 1 | `E-0203-01` 至 `E-0203-05` | 通过 | 468 × 327 |
| 02 | [并发替换时稳定读如何判定](02-foundation/runtime-call-flow.md) | 2 | `E-0251-01` 至 `E-0251-04` | 通过 | 339 × 458 |
| 02 | [整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | 1 | `E-0206-01` 至 `E-0206-03` | 通过 | 323 × 327 |
| 03 | [工作区维护从哪里恢复](03-configuration-workspace/README.md) | 1 | `E-0301-01` 至 `E-0301-06` | 通过 | 423 × 769 |
| 03 | [共享维护事务的依赖](03-configuration-workspace/file-dependencies.md) | 1 | `E-0302-01` 至 `E-0302-06` | 通过 | 1772 × 407 |
| 03 | [配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md) | 1 | `E-0304-01` 至 `E-0304-04` | 通过 | 159 × 589 |
| 03 | [应用中断后的第一步](03-configuration-workspace/runtime-call-flow.md) | 1 | `E-0303-01` 至 `E-0303-06` | 通过 | 589 × 327 |
| 04 | [首次发布以认领与根读回闭合](04-governance-event-sourcing/README.md) | 1 | `E-0401-01` 至 `E-0401-05` | 通过 | 834 × 608 |
| 04 | [追加路径的直接依赖](04-governance-event-sourcing/file-dependencies.md) | 1 | `E-0402-01` 至 `E-0402-05` | 通过 | 1716 × 407 |
| 04 | [幂等查找先于新命令决策](04-governance-event-sourcing/runtime-call-flow.md) | 1 | `E-0403-01` 至 `E-0403-05` | 通过 | 468 × 458 |
| 04 | [结果事件版本与报告版本](04-governance-event-sourcing/runtime-call-flow.md) | 2 | `E-0451-01` 至 `E-0451-03` | 通过 | 371 × 327 |
| 04 | [从可用快照恢复聚合](04-governance-event-sourcing/state-and-recovery.md) | 1 | `E-0404-01` 至 `E-0404-02` | 通过 | 159 × 327 |
| 05 | [规划冻结的事实与可重建的文件](05-tasking-slice/README.md) | 1 | `E-0501-01` 至 `E-0501-04` | 通过 | 386 × 638 |
| 05 | [任务规划与路线读取的依赖](05-tasking-slice/file-dependencies.md) | 1 | `E-0502-01` 至 `E-0502-04` | 通过 | 1302 × 354 |
| 05 | [缺口怎样进入下一步](05-tasking-slice/planning-frontier.md) | 1 | `E-0504-01` 至 `E-0504-03` | 通过 | 304 × 327 |
| 05 | [两种任务包怎样准入](05-tasking-slice/runtime-call-flow.md) | 1 | `E-0503-01` 至 `E-0503-05` | 通过 | 323 × 458 |
| 06 | [许可只在准备落账后交出](06-implementation-delivery-review/README.md) | 1 | `E-0601-01` 至 `E-0601-05` | 通过 | 930 × 447 |
| 06 | [签发和判定所用的直接依赖](06-implementation-delivery-review/file-dependencies.md) | 1 | `E-0602-01` 至 `E-0602-03` | 通过 | 1231 × 239 |
| 06 | [谁证明消息已经落地](06-implementation-delivery-review/runtime-call-flow.md) | 1 | `E-0603-01` 至 `E-0603-05` | 通过 | 323 × 589 |
| 06 | [发送前拒绝后的两条路径](06-implementation-delivery-review/state-and-recovery.md) | 1 | `E-0604-01` 至 `E-0604-04` | 通过 | 665 × 196 |
| 06 | [实现目标的投递阶段](06-implementation-delivery-review/state-and-recovery.md) | 2 | `E-0651-01` 至 `E-0651-08` | 通过 | 589 × 458 |
| 07 | [结果何时成为评审输入](07-review-rework-completion/README.md) | 1 | `E-0701-01` 至 `E-0701-06` | 通过 | 364 × 900 |
| 07 | [工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md) | 1 | `E-0704-01` 至 `E-0704-03` | 通过 | 357 × 327 |
| 07 | [报告与收尾分别依赖什么](07-review-rework-completion/file-dependencies.md) | 1 | `E-0702-01` 至 `E-0702-05` | 通过 | 863 × 514 |
| 07 | [从报告构造控制窗口回调](07-review-rework-completion/runtime-call-flow.md) | 1 | `E-0703-01` 至 `E-0703-03` | 通过 | 348 × 327 |
| 07 | [完成、取消和续接的持久边界](07-review-rework-completion/state-and-recovery.md) | 1 | `E-0705-01` 至 `E-0705-06` | 通过 | 736 × 327 |
| 07 | [一次实现评审可以留下哪些持久状态](07-review-rework-completion/state-and-recovery.md) | 2 | `E-0751-01` 至 `E-0751-07` | 通过 | 634 × 327 |
| 08 | [一次测试由谁确定范围](08-real-environment-testing/README.md) | 1 | `E-0801-01` 至 `E-0801-05` | 通过 | 1416 × 434 |
| 08 | [工作集的三个读者](08-real-environment-testing/file-dependencies.md) | 1 | `E-0802-01` 至 `E-0802-04` | 通过 | 1222 × 337 |
| 08 | [测试决定如何使用全合同结论](08-real-environment-testing/runtime-call-flow.md) | 1 | `E-0803-01` 至 `E-0803-03` | 通过 | 323 × 327 |
| 08 | [有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | 1 | `E-0804-01` 至 `E-0804-03` | 通过 | 304 × 327 |
| 08 | [缺陷升级怎样生成后继复测](08-real-environment-testing/step-working-set.md) | 2 | `E-0851-01` 至 `E-0851-06` | 通过 | 495 × 458 |
| 09 | [工作区如何选中一条宿主路线](09-public-mcp-host-seams/README.md) | 1 | `E-0901-01` 至 `E-0901-06` | 通过 | 552 × 769 |
| 09 | [端点、宿主与共享端口的引用](09-public-mcp-host-seams/file-dependencies.md) | 1 | `E-0902-01` 至 `E-0902-06` | 通过 | 1120 × 505 |
| 09 | [会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md) | 1 | `E-0904-01` 至 `E-0904-04` | 通过 | 168 × 589 |
| 09 | [项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md) | 1 | `E-0905-01` 至 `E-0905-02` | 通过 | 346 × 196 |
| 09 | [启动列出工具与调用授权](09-public-mcp-host-seams/runtime-call-flow.md) | 1 | `E-0903-01` 至 `E-0903-03` | 通过 | 314 × 327 |
| 09 | [窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | 1 | `E-0906-01` 至 `E-0906-04` | 通过 | 355 × 327 |
| 10 | [一条实现需求怎样交回控制者](10-end-to-end-business-flow/README.md) | 1 | `E-1001-01` 至 `E-1001-07` | 通过 | 276 × 1162 |
| 10 | [快速需求直接复用的工具](10-end-to-end-business-flow/file-dependencies.md) | 1 | `E-1002-01` 至 `E-1002-04` | 通过 | 852 × 443 |
| 10 | [接受之后可以紧接哪一步](10-end-to-end-business-flow/quick-and-follow-up.md) | 1 | `E-1004-01` 至 `E-1004-04` | 通过 | 709 × 196 |
| 10 | [怎样读场景证据](10-end-to-end-business-flow/review-evidence.md) | 1 | `E-1006-01` 至 `E-1006-02` | 通过 | 184 × 327 |
| 10 | [快速需求的四步调用](10-end-to-end-business-flow/runtime-call-flow.md) | 1 | `E-1003-01` 至 `E-1003-05` | 通过 | 669 × 327 |
| 10 | [归档后如何再回到活动状态](10-end-to-end-business-flow/state-and-recovery.md) | 1 | `E-1005-01` 至 `E-1005-04` | 通过 | 495 × 327 |
| 11 | [内核如何执行发布命令](11-kernel/README.md) | 1 | `E-1101-01` 至 `E-1101-05` | 通过 | 895 × 608 |
| 11 | [外壳与作用域导入](11-kernel/file-dependencies.md) | 1 | `E-1102-01` 至 `E-1102-06` | 通过 | 2071 × 337 |
| 11 | [观察历史如何写入和读取](11-kernel/hook-history.md) | 1 | `E-1105-01` 至 `E-1105-03` | 通过 | 304 × 327 |
| 11 | [凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md) | 1 | `E-1106-01` 至 `E-1106-03` | 通过 | 315 × 327 |
| 11 | [异常怎样变成可返回的字段](11-kernel/runtime-call-flow.md) | 1 | `E-1103-01` 至 `E-1103-03` | 通过 | 191 × 458 |
| 11 | [嵌套范围和维护保留](11-kernel/workspace-operation-scope.md) | 1 | `E-1104-01` 至 `E-1104-04` | 通过 | 479 × 327 |
| 12 | [一个端点的六种操作](12-endpoint/README.md) | 1 | `E-1201-01` 至 `E-1201-05` | 通过 | 952 × 477 |
| 12 | [会话开始与检出准入分两步](12-endpoint/execution-roots.md) | 1 | `E-1204-01` 至 `E-1204-03` | 通过 | 175 × 458 |
| 12 | [绑定写者与窗口判断的导入](12-endpoint/file-dependencies.md) | 1 | `E-1202-01` 至 `E-1202-05` | 通过 | 857 × 567 |
| 12 | [为什么锁外读到空闲仍会被拒](12-endpoint/runtime-call-flow.md) | 1 | `E-1203-01` 至 `E-1203-05` | 通过 | 357 × 589 |
| 12 | [先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | 1 | `E-1205-01` 至 `E-1205-03` | 通过 | 326 × 327 |
| 13 | [账本内容和认领状态分别由谁写](13-requirement/README.md) | 1 | `E-1301-01` 至 `E-1301-06` | 通过 | 953 × 316 |
| 13 | [同一包的认领状态如何变化](13-requirement/README.md) | 2 | `E-1351-01` 至 `E-1351-07` | 通过 | 546 × 458 |
| 13 | [需求切片到记录发布器](13-requirement/file-dependencies.md) | 1 | `E-1302-01` 至 `E-1302-04` | 通过 | 1249 × 337 |
| 13 | [确认页何时可以展示正文](13-requirement/privacy-preview.md) | 1 | `E-1304-01` 至 `E-1304-04` | 通过 | 676 × 196 |
| 13 | [新记录怎样进入账本](13-requirement/runtime-call-flow.md) | 1 | `E-1303-01` 至 `E-1303-03` | 通过 | 168 × 458 |
| 14 | [从选择来源到可引用记录](14-evidence/README.md) | 1 | `E-1401-01` 至 `E-1401-05` | 通过 | 376 × 769 |
| 14 | [捕获、事务和结算的依赖](14-evidence/file-dependencies.md) | 1 | `E-1402-01` 至 `E-1402-03` | 通过 | 1338 × 283 |
| 14 | [确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | 1 | `E-1404-01` 至 `E-1404-03` | 通过 | 480 × 196 |
| 14 | [中断后何时重读来源](14-evidence/runtime-call-flow.md) | 1 | `E-1403-01` 至 `E-1403-05` | 通过 | 720 × 327 |
| 15 | [Pod 配置何时就绪](15-pod/README.md) | 1 | `E-1501-01` 至 `E-1501-05` | 通过 | 911 × 608 |
| 15 | [配置、窗口和检出各自的依赖](15-pod/file-dependencies.md) | 1 | `E-1502-01` 至 `E-1502-04` | 通过 | 852 × 460 |
| 15 | [从关闭意向到移除配置](15-pod/runtime-call-flow.md) | 1 | `E-1503-01` 至 `E-1503-08` | 通过 | 585 × 589 |
| 16 | [状态和核验各读一次工作区](16-observation/README.md) | 1 | `E-1601-01` 至 `E-1601-06` | 通过 | 458 × 638 |
| 16 | [读工具与共享观察的导入](16-observation/file-dependencies.md) | 1 | `E-1602-01` 至 `E-1602-05` | 通过 | 854 × 549 |
| 16 | [状态读取与变更后刷新](16-observation/projection-recovery.md) | 1 | `E-1604-01` 至 `E-1604-04` | 通过 | 175 × 589 |
| 16 | [核验汇总的分母](16-observation/runtime-call-flow.md) | 1 | `E-1603-01` 至 `E-1603-04` | 通过 | 455 × 327 |
| 16 | [哪个进程的版本过旧](16-observation/runtime-evidence.md) | 1 | `E-1605-01` 至 `E-1605-04` | 通过 | 314 × 327 |
| 17 | [两个宿主制品从哪些输入生成](17-artifacts-and-contracts/README.md) | 1 | `E-1701-01` 至 `E-1701-06` | 通过 | 740 × 447 |
| 17 | [持续集成报告的证明范围](17-artifacts-and-contracts/ci-and-model-evidence.md) | 1 | `E-1707-01` 至 `E-1707-04` | 通过 | 413 × 327 |
| 17 | [故障包如何生成可分享摘要](17-artifacts-and-contracts/diagnostic-bundles.md) | 1 | `E-1710-01` 至 `E-1710-04` | 通过 | 623 × 196 |
| 17 | [构建、检查和安装预检的直接导入](17-artifacts-and-contracts/file-dependencies.md) | 1 | `E-1702-01` 至 `E-1702-04` | 通过 | 1686 × 248 |
| 17 | [相同版本目录是否可复用](17-artifacts-and-contracts/installation-and-runtime-identity.md) | 1 | `E-1705-01` 至 `E-1705-01` | 通过 | 140 × 196 |
| 17 | [实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | 1 | `E-1708-01` 至 `E-1708-04` | 通过 | 659 × 196 |
| 17 | [固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | 1 | `E-1709-01` 至 `E-1709-08` | 通过 | 1188 × 327 |
| 17 | [验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | 1 | `E-1706-01` 至 `E-1706-03` | 通过 | 478 × 196 |
| 17 | [受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | 1 | `E-1712-01` 至 `E-1712-04` | 通过 | 632 × 196 |
| 17 | [现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | 1 | `E-1711-01` 至 `E-1711-06` | 通过 | 631 × 327 |
| 17 | [怎样判断制品与源码重建一致](17-artifacts-and-contracts/runtime-call-flow.md) | 1 | `E-1703-01` 至 `E-1703-03` | 通过 | 525 × 196 |
| 17 | [一百份 Schema 的生成边界](17-artifacts-and-contracts/schema-and-validation.md) | 1 | `E-1704-01` 至 `E-1704-03` | 通过 | 304 × 327 |
