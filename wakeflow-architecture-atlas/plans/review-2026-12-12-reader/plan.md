# 让第一次阅读从一条需求开始

阅读范围为 2026-12-12 的插件 1.4.12，源码基线 `095d1466`。内容改版以图谱提交 `de2b347a` 为起点。[原始重审计划](../review-2026-12-12-1.4.12/plan.md)与全部旧审阅快照保留原样。

## 从项目到证据

| 读者的问题 | 入口与阅读动作 |
| --- | --- |
| 项目解决什么问题 | 新增[项目总览](../../maps/00-project-overview.md)，先分清用户、四类窗口、插件和宿主 |
| 一件事如何做完 | 改写第 10 专题的[业务主线](../../maps/10-end-to-end-business-flow/README.md)，用两份实现和一份测试报告说明三段交接 |
| 哪些对象能互相追溯 | 新增[核心对象](../../maps/00-core-objects.md)，从评审决定反查报告、投递、任务和验收条目 |
| 为什么这样分工 | 新增[设计原则](../../maps/00-design-principles.md)，用回调丢失、落地不确定、重复请求与旧页面解释设计约束 |
| 代码在哪里执行 | 沿[九层职责](../../maps/01-overall-architecture/README.md)和各专题的文件引用、调用、状态及恢复页面查找 |
| 事实依据在哪里 | 在图中选择节点和关系，从证据表回到代码符号、Schema 或测试断言。外部动作按实际覆盖范围标注 |

## 专题范围

17 组均保留，重写每组入口，校对相关细节页。没有新增或删除专题。表中不重复列出专题首页。

| 专题与问题 | 同组其他改动页 |
| --- | --- |
| 01 [为什么两个宿主共用一套业务规则](../../maps/01-overall-architecture/README.md) | — |
| 02 [多个窗口同时工作，维护怎么安全进入](../../maps/02-foundation/README.md) | [为什么等候中的写者能挡住新读者](../../maps/02-foundation/read-write-admission.md) |
| 03 [改配置途中断了，怎样接着做](../../maps/03-configuration-workspace/README.md) | [应用中断后的第一步](../../maps/03-configuration-workspace/runtime-call-flow.md) |
| 04 [认领需求时，哪份记录算数](../../maps/04-governance-event-sourcing/README.md) | [快照失效时怎样读回进度](../../maps/04-governance-event-sourcing/state-and-recovery.md) |
| 05 [一条验收要求怎样变成一份任务](../../maps/05-tasking-slice/README.md) | [缺口怎样进入下一步](../../maps/05-tasking-slice/planning-frontier.md) |
| 06 [有了任务包，消息就发出去了吗](../../maps/06-implementation-delivery-review/README.md) | [谁证明消息已经落地](../../maps/06-implementation-delivery-review/runtime-call-flow.md)、[发送前拒绝后的两条路径](../../maps/06-implementation-delivery-review/state-and-recovery.md) |
| 07 [窗口说做完了，谁来决定接受](../../maps/07-review-rework-completion/README.md) | [工作会话和控制会话证明不同事实](../../maps/07-review-rework-completion/callback-trust-and-review.md)、[完成、取消和续接的持久边界](../../maps/07-review-rework-completion/state-and-recovery.md) |
| 08 [这次测试到底要跑哪几步](../../maps/08-real-environment-testing/README.md) | — |
| 09 [同一项任务通过哪三条路线送达](../../maps/09-public-mcp-host-seams/README.md) | — |
| 10 [跟一条需求走到归档](../../maps/10-end-to-end-business-flow/README.md) | [接受之后可以紧接哪一步](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md)、[归档后如何再回到活动状态](../../maps/10-end-to-end-business-flow/state-and-recovery.md) |
| 11 [同一条命令怎样避免误写或重复执行](../../maps/11-kernel/README.md) | — |
| 12 [一个逻辑窗口怎样找到当前会话](../../maps/12-endpoint/README.md) | — |
| 13 [需求原文不能改，看板为什么能更新](../../maps/13-requirement/README.md) | — |
| 14 [评审时怎样找到当时那份证据](../../maps/14-evidence/README.md) | [中断后何时重读来源](../../maps/14-evidence/runtime-call-flow.md) |
| 15 [两项工作怎样避免改到同一个检出](../../maps/15-pod/README.md) | — |
| 16 [如何知道现在该做什么，哪些事实还无法确认](../../maps/16-observation/README.md) | [哪些检查共同决定 verify 的结果](../../maps/16-observation/runtime-call-flow.md) |
| 17 [同一份源码怎样交付给两个宿主](../../maps/17-artifacts-and-contracts/README.md) | [固定业务实验核对到哪里](../../maps/17-artifacts-and-contracts/lab-business-scenarios.md) |

## 验证方式

逐专题运行图谱结构检查和仓库根差异检查。源码、测试和 Schema 只读。按逐图台账在浏览器检查桌面和窄屏布局，使用本地验证页重建渲染回执，最后运行图谱完整检查。图谱以外的实现、根验证、宿主、FigJam 和已安装制品不在本轮执行范围。

[进度与提交](ledger.md) · [逐页来源](validation-provenance.md) · [交付说明](handoff.md)
