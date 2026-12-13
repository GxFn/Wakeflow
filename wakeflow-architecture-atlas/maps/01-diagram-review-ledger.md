# 逐图核验台账

2026-12-13 · 源码 `095d1466`。106 张图中，4 张为时序图，4 张为状态图，其余 98 张包括 18 张文件依赖图、79 张流程与关系图和 1 张方法示例。文件图精选 92 条直接引用。42 条只导入值，47 条兼有值与类型，3 条只导入类型。

图名打开原页。图号按同页次序计，证据区间按编号排序。输入完整编号可以定位相邻证据表。尺寸是 Mermaid 在验证页中生成的 SVG 宽和高，阅读器对文件依赖另作交互布局。

[九组业务推演](README.md#业务推演)按情境组合原图中的 52 条关系。同一关系会出现在多条路径里，因此推演中的 111 个步骤不计入图表总数。

[技术问题入口](README.md#沿技术细节查证) · [文件索引](02-file-review-index.md) · [本轮复核](../plans/review-2026-12-13-flows/ledger.md) · [逐页来源](../plans/review-2026-12-12-depth/ledger.md) · [渲染回执](../plans/evidence/current-mermaid-render.json)

| 组 | 图名与所在页 | 图号 | 类型 | 证据编号 | 渲染 | 尺寸 |
| --- | --- | ---: | --- | --- | --- | ---: |
| 入门 | [从用户的要求到可追溯的工作](00-project-overview.md) | 1 | 关系 | `E-WHO-01` 至 `E-WHO-09` | 通过 | 966 × 769 |
| 入门 | [从一个结果反查用户的验收要求](00-core-objects.md) | 1 | 关系 | `E-OBJ-01` 至 `E-OBJ-05` | 通过 | 343 × 589 |
| 入门 | [同一个请求重试时会不会多建一个任务](00-design-principles.md) | 1 | 关系 | `E-WHY-01` 至 `E-WHY-06` | 通过 | 718 × 327 |
| 01 | [为什么两个宿主共用一套业务规则](01-overall-architecture/README.md) | 1 | 关系 | `E-0101-01` 至 `E-0101-05` | 通过 | 403 × 638 |
| 01 | [从组合根到追加外壳的导入](01-overall-architecture/file-dependencies.md) | 1 | 文件依赖 | `E-0102-01` 至 `E-0102-07` | 通过 | 671 × 1065 |
| 01 | [九层在投递切片中的直接引用](01-overall-architecture/file-dependencies.md) | 2 | 文件依赖 | `E-0151-01` 至 `E-0151-11` | 通过 | 1741 × 1149 |
| 01 | [公共工具的合同与证据](01-overall-architecture/review-evidence.md) | 1 | 关系 | `E-0104-01` 至 `E-0104-02` | 通过 | 355 × 196 |
| 01 | [目录注册与调用回调](01-overall-architecture/runtime-call-flow.md) | 1 | 关系 | `E-0103-01` 至 `E-0103-06` | 通过 | 795 × 330 |
| 02 | [多个窗口同时工作，维护怎么安全进入](02-foundation/README.md) | 1 | 关系 | `E-0201-01` 至 `E-0201-03` | 通过 | 248 × 655 |
| 02 | [准入与发布的直接依赖](02-foundation/file-dependencies.md) | 1 | 文件依赖 | `E-0202-01` 至 `E-0202-06` | 通过 | 3160 × 270 |
| 02 | [硬链接创建与残留分类](02-foundation/file-publication-and-recovery.md) | 1 | 关系 | `E-0205-01` 至 `E-0205-03` | 通过 | 355 × 327 |
| 02 | [Alpha、维护与 Beta 的两锁时序](02-foundation/read-write-admission.md) | 1 | 时序 | `E-LOCK-01` 至 `E-LOCK-11` | 通过 | 1030 × 787 |
| 02 | [从门锁和范围锁的申请到节点复核](02-foundation/read-write-admission.md) | 2 | 关系 | `E-0204-01` 至 `E-0204-03` | 通过 | 191 × 458 |
| 02 | [一次原子文件写入](02-foundation/runtime-call-flow.md) | 1 | 关系 | `E-0203-01` 至 `E-0203-05` | 通过 | 468 × 327 |
| 02 | [并发替换时稳定读如何判定](02-foundation/runtime-call-flow.md) | 2 | 关系 | `E-0251-01` 至 `E-0251-04` | 通过 | 339 × 458 |
| 02 | [整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | 1 | 关系 | `E-0206-01` 至 `E-0206-03` | 通过 | 323 × 327 |
| 03 | [改配置途中断了，怎样接着做](03-configuration-workspace/README.md) | 1 | 关系 | `E-0301-01` 至 `E-0301-06` | 通过 | 440 × 769 |
| 03 | [共享维护事务的依赖](03-configuration-workspace/file-dependencies.md) | 1 | 文件依赖 | `E-0302-01` 至 `E-0302-06` | 通过 | 1149 × 761 |
| 03 | [配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md) | 1 | 关系 | `E-0304-01` 至 `E-0304-04` | 通过 | 159 × 589 |
| 03 | [应用中断后的第一步](03-configuration-workspace/runtime-call-flow.md) | 1 | 关系 | `E-0303-01` 至 `E-0303-06` | 通过 | 589 × 327 |
| 04 | [认领需求时，哪份记录算数](04-governance-event-sourcing/README.md) | 1 | 关系 | `E-0401-01` 至 `E-0401-05` | 通过 | 946 × 608 |
| 04 | [追加路径的直接依赖](04-governance-event-sourcing/file-dependencies.md) | 1 | 文件依赖 | `E-0402-01` 至 `E-0402-05` | 通过 | 1053 × 713 |
| 04 | [幂等查找先于新命令决策](04-governance-event-sourcing/runtime-call-flow.md) | 1 | 关系 | `E-0403-01` 至 `E-0403-05` | 通过 | 495 × 458 |
| 04 | [结果事件版本与报告版本](04-governance-event-sourcing/runtime-call-flow.md) | 2 | 关系 | `E-0451-01` 至 `E-0451-03` | 通过 | 371 × 327 |
| 04 | [读进度时，快照失效会发生什么](04-governance-event-sourcing/state-and-recovery.md) | 1 | 关系 | `E-0404-01` 至 `E-0404-06` | 通过 | 570 × 458 |
| 05 | [一条验收要求怎样变成一份任务](05-tasking-slice/README.md) | 1 | 关系 | `E-0501-01` 至 `E-0501-04` | 通过 | 460 × 638 |
| 05 | [任务规划与路线读取的依赖](05-tasking-slice/file-dependencies.md) | 1 | 文件依赖 | `E-0502-01` 至 `E-0502-04` | 通过 | 1015 × 529 |
| 05 | [缺口怎样进入下一步](05-tasking-slice/planning-frontier.md) | 1 | 关系 | `E-0504-01` 至 `E-0504-03` | 通过 | 304 × 327 |
| 05 | [两种任务包怎样准入](05-tasking-slice/runtime-call-flow.md) | 1 | 关系 | `E-0503-01` 至 `E-0503-05` | 通过 | 323 × 458 |
| 06 | [有了任务包，消息就发出去了吗](06-implementation-delivery-review/README.md) | 1 | 关系 | `E-0601-01` 至 `E-0601-04` | 通过 | 642 × 327 |
| 06 | [首次提交与重放如何交出投递许可](06-implementation-delivery-review/README.md) | 2 | 关系 | `E-0601-05` 至 `E-0601-09` | 通过 | 795 × 330 |
| 06 | [签发和判定所用的直接依赖](06-implementation-delivery-review/file-dependencies.md) | 1 | 文件依赖 | `E-0602-01` 至 `E-0602-03` | 通过 | 585 × 542 |
| 06 | [第一次记发送尝试，会得到哪种结局](06-implementation-delivery-review/runtime-call-flow.md) | 1 | 关系 | `E-LAND-01` 至 `E-LAND-06` | 通过 | 663 × 475 |
| 06 | [谁证明消息已经落地](06-implementation-delivery-review/runtime-call-flow.md) | 2 | 关系 | `E-0603-01` 至 `E-0603-05` | 通过 | 323 × 589 |
| 06 | [发送前拒绝后的两条路径](06-implementation-delivery-review/state-and-recovery.md) | 1 | 关系 | `E-0604-01` 至 `E-0604-04` | 通过 | 665 × 196 |
| 06 | [原信封的换代请求停在哪里](06-implementation-delivery-review/state-and-recovery.md#原信封的换代请求停在哪里) | 2 | 关系 | `E-REARM-01` 至 `E-REARM-04` | 通过 | 493 × 327 |
| 06 | [实现目标的投递阶段](06-implementation-delivery-review/state-and-recovery.md#实现目标的投递阶段) | 3 | 状态 | `E-0651-01` 至 `E-0651-08` | 通过 | 555 × 372 |
| 07 | [窗口说做完了，谁来决定接受](07-review-rework-completion/README.md) | 1 | 关系 | `E-0701-01` 至 `E-0701-06` | 通过 | 671 × 578 |
| 07 | [工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md) | 1 | 关系 | `E-0704-01` 至 `E-0704-03` | 通过 | 357 × 327 |
| 07 | [选择可以证明工作完成的会话](07-review-rework-completion/callback-trust-and-review.md) | 2 | 关系 | `E-0754-01` 至 `E-0754-08` | 通过 | 811 × 493 |
| 07 | [报告与收尾分别依赖什么](07-review-rework-completion/file-dependencies.md) | 1 | 文件依赖 | `E-0702-01` 至 `E-0702-05` | 通过 | 1735 × 499 |
| 07 | [从报告构造控制窗口回调](07-review-rework-completion/runtime-call-flow.md) | 1 | 关系 | `E-0703-01` 至 `E-0703-03` | 通过 | 348 × 327 |
| 07 | [完成、取消和续接的持久边界](07-review-rework-completion/state-and-recovery.md) | 1 | 关系 | `E-0705-01` 至 `E-0705-06` | 通过 | 736 × 327 |
| 07 | [一次实现评审可以留下哪些持久状态](07-review-rework-completion/state-and-recovery.md) | 2 | 状态 | `E-0751-01` 至 `E-0751-07` | 通过 | 617 × 265 |
| 08 | [一次尝试怎样确定工作集](08-real-environment-testing/README.md) | 1 | 关系 | `E-0801-01` 至 `E-0801-07` | 通过 | 528 × 638 |
| 08 | [工作集的三个读者](08-real-environment-testing/file-dependencies.md) | 1 | 文件依赖 | `E-0802-01` 至 `E-0802-04` | 通过 | 830 × 542 |
| 08 | [测试决定如何使用全合同结论](08-real-environment-testing/runtime-call-flow.md) | 1 | 关系 | `E-0803-01` 至 `E-0803-03` | 通过 | 323 × 327 |
| 08 | [全部步骤通过后，完成记录与剩余次数如何影响选项](08-real-environment-testing/runtime-call-flow.md#全部步骤有效通过后还能选哪些决定) | 2 | 关系 | `E-REDO-01` 至 `E-REDO-06` | 通过 | 700 × 344 |
| 08 | [有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | 1 | 关系 | `E-0804-01` 至 `E-0804-03` | 通过 | 304 × 327 |
| 08 | [缺陷升级怎样生成后继复测](08-real-environment-testing/step-working-set.md) | 2 | 关系 | `E-0851-01` 至 `E-0851-06` | 通过 | 495 × 458 |
| 09 | [同一项任务通过哪三条路线送达](09-public-mcp-host-seams/README.md) | 1 | 关系 | `E-0901-01` 至 `E-0901-06` | 通过 | 554 × 769 |
| 09 | [端点、宿主与共享端口的引用](09-public-mcp-host-seams/file-dependencies.md) | 1 | 文件依赖 | `E-0902-01` 至 `E-0902-06` | 通过 | 1159 × 595 |
| 09 | [会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md) | 1 | 关系 | `E-0904-01` 至 `E-0904-04` | 通过 | 168 × 589 |
| 09 | [项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md) | 1 | 关系 | `E-0905-01` 至 `E-0905-02` | 通过 | 346 × 196 |
| 09 | [启动列出工具与调用授权](09-public-mcp-host-seams/runtime-call-flow.md) | 1 | 关系 | `E-0903-01` 至 `E-0903-03` | 通过 | 314 × 327 |
| 09 | [窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | 1 | 关系 | `E-0906-01` 至 `E-0906-04` | 通过 | 355 × 327 |
| 10 | [把两个要求变成可分别评审的任务](10-end-to-end-business-flow/README.md) | 1 | 时序 | `E-CLAIM-01` 至 `E-CLAIM-05` | 通过 | 849 × 467 |
| 10 | [发送、落地和接受分别发生在何时](10-end-to-end-business-flow/README.md) | 2 | 时序 | `E-SEND-01` 至 `E-SEND-09` | 通过 | 849 × 683 |
| 10 | [两个实现都已接受后怎样完成整项工作](10-end-to-end-business-flow/README.md) | 3 | 时序 | `E-TEST-01` 至 `E-TEST-06` | 通过 | 664 × 515 |
| 10 | [快速需求直接复用的工具](10-end-to-end-business-flow/file-dependencies.md) | 1 | 文件依赖 | `E-1002-01` 至 `E-1002-04` | 通过 | 1224 × 368 |
| 10 | [接受之后可以紧接哪一步](10-end-to-end-business-flow/quick-and-follow-up.md) | 1 | 关系 | `E-1004-01` 至 `E-1004-04` | 通过 | 709 × 196 |
| 10 | [怎样读场景证据](10-end-to-end-business-flow/review-evidence.md) | 1 | 关系 | `E-1006-01` 至 `E-1006-02` | 通过 | 184 × 327 |
| 10 | [快速需求的四步调用](10-end-to-end-business-flow/runtime-call-flow.md) | 1 | 关系 | `E-1003-01` 至 `E-1003-05` | 通过 | 669 × 327 |
| 10 | [归档后如何再回到活动状态](10-end-to-end-business-flow/state-and-recovery.md) | 1 | 状态 | `E-1005-01` 至 `E-1005-04` | 通过 | 690 × 193 |
| 11 | [同一条命令怎样避免误写或重复执行](11-kernel/README.md) | 1 | 关系 | `E-1101-01` 至 `E-1101-05` | 通过 | 959 × 608 |
| 11 | [外壳与作用域导入](11-kernel/file-dependencies.md) | 1 | 文件依赖 | `E-1102-01` 至 `E-1102-06` | 通过 | 960 × 887 |
| 11 | [观察历史如何写入和读取](11-kernel/hook-history.md) | 1 | 关系 | `E-1105-01` 至 `E-1105-03` | 通过 | 304 × 327 |
| 11 | [凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md) | 1 | 关系 | `E-1106-01` 至 `E-1106-03` | 通过 | 315 × 327 |
| 11 | [异常怎样变成可返回的字段](11-kernel/runtime-call-flow.md) | 1 | 关系 | `E-1103-01` 至 `E-1103-03` | 通过 | 191 × 458 |
| 11 | [嵌套范围和维护保留](11-kernel/workspace-operation-scope.md) | 1 | 关系 | `E-1104-01` 至 `E-1104-04` | 通过 | 479 × 327 |
| 12 | [查看、登记、移位和释放分别改变什么](12-endpoint/README.md) | 1 | 关系 | `E-EP-01` 至 `E-EP-08` | 通过 | 639 × 638 |
| 12 | [变更操作如何分流到声明和绑定](12-endpoint/README.md) | 2 | 关系 | `E-1201-01` 至 `E-1201-05` | 通过 | 952 × 477 |
| 12 | [会话开始与检出准入分两步](12-endpoint/execution-roots.md) | 1 | 关系 | `E-1204-01` 至 `E-1204-03` | 通过 | 175 × 458 |
| 12 | [绑定写者与窗口判断的导入](12-endpoint/file-dependencies.md) | 1 | 文件依赖 | `E-1202-01` 至 `E-1202-05` | 通过 | 1509 × 351 |
| 12 | [为什么锁外读到空闲仍会被拒](12-endpoint/runtime-call-flow.md) | 1 | 关系 | `E-1203-01` 至 `E-1203-06` | 通过 | 843 × 419 |
| 12 | [先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | 1 | 关系 | `E-1205-01` 至 `E-1205-03` | 通过 | 326 × 327 |
| 13 | [需求原文不能改，看板为什么能更新](13-requirement/README.md) | 1 | 关系 | `E-1301-01` 至 `E-1301-06` | 通过 | 1010 × 316 |
| 13 | [同一包的认领状态如何变化](13-requirement/README.md) | 2 | 状态 | `E-1351-01` 至 `E-1351-07` | 通过 | 804 × 193 |
| 13 | [需求切片到记录发布器](13-requirement/file-dependencies.md) | 1 | 文件依赖 | `E-1302-01` 至 `E-1302-04` | 通过 | 965 × 529 |
| 13 | [确认页何时可以展示正文](13-requirement/privacy-preview.md) | 1 | 关系 | `E-1304-01` 至 `E-1304-04` | 通过 | 676 × 196 |
| 13 | [新记录怎样进入账本](13-requirement/runtime-call-flow.md) | 1 | 关系 | `E-1303-01` 至 `E-1303-03` | 通过 | 168 × 458 |
| 14 | [评审时怎样找到当时那份证据](14-evidence/README.md) | 1 | 关系 | `E-1401-01` 至 `E-1401-05` | 通过 | 440 × 769 |
| 14 | [捕获、事务和结算的依赖](14-evidence/file-dependencies.md) | 1 | 文件依赖 | `E-1402-01` 至 `E-1402-03` | 通过 | 726 × 547 |
| 14 | [确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | 1 | 关系 | `E-1404-01` 至 `E-1404-03` | 通过 | 480 × 196 |
| 14 | [中断之后，是补齐证据还是清理旧计划](14-evidence/runtime-call-flow.md) | 1 | 关系 | `E-1403-01` 至 `E-1403-09` | 通过 | 787 × 851 |
| 15 | [两项工作怎样避免改到同一个检出](15-pod/README.md) | 1 | 关系 | `E-1501-01` 至 `E-1501-05` | 通过 | 911 × 608 |
| 15 | [配置、窗口和检出各自的依赖](15-pod/file-dependencies.md) | 1 | 文件依赖 | `E-1502-01` 至 `E-1502-04` | 通过 | 1236 × 351 |
| 15 | [从关闭意向到移除配置](15-pod/runtime-call-flow.md) | 1 | 关系 | `E-1503-01` 至 `E-1503-08` | 通过 | 585 × 589 |
| 16 | [如何知道现在该做什么，哪些事实还无法确认](16-observation/README.md) | 1 | 关系 | `E-1601-01` 至 `E-1601-06` | 通过 | 510 × 638 |
| 16 | [读工具与共享观察的导入](16-observation/file-dependencies.md) | 1 | 文件依赖 | `E-1602-01` 至 `E-1602-05` | 通过 | 1496 × 333 |
| 16 | [状态读取与变更后刷新](16-observation/projection-recovery.md) | 1 | 关系 | `E-1604-01` 至 `E-1604-04` | 通过 | 175 × 589 |
| 16 | [哪些检查共同决定 verify 的结果](16-observation/runtime-call-flow.md) | 1 | 关系 | `E-1603-01` 至 `E-1603-04` | 通过 | 455 × 327 |
| 16 | [哪个进程的版本过旧](16-observation/runtime-evidence.md) | 1 | 关系 | `E-1605-01` 至 `E-1605-04` | 通过 | 314 × 327 |
| 17 | [同一份源码怎样交付给两个宿主](17-artifacts-and-contracts/README.md) | 1 | 关系 | `E-1701-01` 至 `E-1701-06` | 通过 | 740 × 447 |
| 17 | [持续集成报告的证明范围](17-artifacts-and-contracts/ci-and-model-evidence.md) | 1 | 关系 | `E-1707-01` 至 `E-1707-04` | 通过 | 413 × 327 |
| 17 | [故障包如何生成可分享摘要](17-artifacts-and-contracts/diagnostic-bundles.md) | 1 | 关系 | `E-1710-01` 至 `E-1710-04` | 通过 | 623 × 196 |
| 17 | [构建、检查和安装预检的直接导入](17-artifacts-and-contracts/file-dependencies.md) | 1 | 文件依赖 | `E-1702-01` 至 `E-1702-04` | 通过 | 585 × 708 |
| 17 | [相同版本目录是否可复用](17-artifacts-and-contracts/installation-and-runtime-identity.md) | 1 | 关系 | `E-1705-01` | 通过 | 140 × 196 |
| 17 | [实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | 1 | 关系 | `E-1708-01` 至 `E-1708-04` | 通过 | 659 × 196 |
| 17 | [固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | 1 | 关系 | `E-1709-01` 至 `E-1709-08` | 通过 | 779 × 596 |
| 17 | [验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | 1 | 关系 | `E-1706-01` 至 `E-1706-03` | 通过 | 478 × 196 |
| 17 | [受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | 1 | 关系 | `E-1712-01` 至 `E-1712-04` | 通过 | 632 × 196 |
| 17 | [现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | 1 | 关系 | `E-1711-01` 至 `E-1711-06` | 通过 | 631 × 327 |
| 17 | [怎样判断制品与源码重建一致](17-artifacts-and-contracts/runtime-call-flow.md) | 1 | 关系 | `E-1703-01` 至 `E-1703-03` | 通过 | 525 × 196 |
| 17 | [一百份 Schema 的生成边界](17-artifacts-and-contracts/schema-and-validation.md) | 1 | 关系 | `E-1704-01` 至 `E-1704-03` | 通过 | 304 × 327 |
| 规范 | [流程图生成与人工审阅边界](00-agentic-diagram-standard.md) | 1 | 方法 | `E-STD-01` 至 `E-STD-07` | 通过 | 924 × 606 |
