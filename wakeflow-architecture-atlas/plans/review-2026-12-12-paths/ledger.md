# 从情境到证据的阅读复核

基线 `095d1466`，版本 1.4.12。延续[技术复核](../review-2026-12-12-depth/handoff.md)。本次的测试依据来自阅读源码和断言。

| 专题 | 复核范围 | 状态 | 提交主题 |
| --- | --- | --- | --- |
| 06 | 设计原则、落地判定、换代与重新准备。对照 delivery 的 decide、service、delivery-rearm 和 delivery-outcome 合同及两份同名测试 | 已重审 | 06 对照换代、换绑与发送证据 |
| 07 | 会话接替与完成判定。核对 target-completion-sessions、result-review 服务和判断、评审检查结果 Schema、会话选择和换绑后评审测试 | 已重审 | 07 区分清空接替、链外换绑与证据缺失 |
| 08 | 重跑范围与静默时间。核对 result-review 的判断与服务、test-step-view、评审决定与测试尝试 Schema、completion-redo 和 decide 两组测试 | 已重审 | 08 对照静默边界、步骤范围和尝试上限 |
| 10 | 业务时序按交接标出实际工具入口。对照 delivery、result-review、demand 的服务及工具、投递结局与两份评审 Schema、双产品实验、场景链和实验矩阵 | 已重审 | 10 区分参与者、逐步入口与实验回读 |
| 06 判定图 | 同一目标投递前三代和末代、两种绑定判断。四条边分别核对 deriveRearmBlockers 和 rearm 调用断言 | 已重审 | 06 标出代数用尽和换绑的停止点 |
| 08 判定图 | 逐条对照 deriveTestAllowedDecisions、deriveTestDecisionBlockers、deriveCompletionQuiet、评审入口及测试用例 | 已重审 | 08 单列全通过后的可选决定与阻塞依据 |
| 阅读器 | 情境、证据往返、静态引用索引与移动端。01 补齐两条宿主继续动作的证据入口，目录提供六条跨专题路线 | 已复核 | `b809edfd` 贯通情境对照、业务旅程、证据卡和文件上下游 |

前六组提交依次为 `8c279e72`、`cd084783`、`a29a2d64`、`0fb1109e`、`88b7c9b3`、`746d7db8`。各组执行图谱结构检查和仓库根空白检查。静态输入集合未变，沿用原来源指纹。两张新增图随本轮全部图源重新渲染，见[浏览器回执](../evidence/current-mermaid-render.json)。

## 合入版本分支后的复读

2026-12-13，版本分支 `ebb40097`。基线之后版本分支改过四份在来源指纹里的文件，三页的指纹因此漂移：[文件索引](../../maps/02-file-review-index.md)、[验证回执怎样结算](../../maps/17-artifacts-and-contracts/maintainer-verification.md)、[现场判定与下一步度量](../../maps/17-artifacts-and-contracts/rounds-and-metrics.md)。逐份读了差异：

| 文件 | 改了什么 | 对三页的影响 |
| --- | --- | --- |
| `tooling/testing/run-typescript-tests.ts` | 枚举测试文件的上界常量由 512 改为 768，加一行注释 | 无。验证回执一页只把它列为刷新触发项，没有写这个上界 |
| `tooling/live/round-facts.ts` | 同一槽位的清空接替链，每一条链接按那个会话由清空开始的那一刻读，后来再次清空不改写早先的链接 | 无。现场判定一页写到 `readCheckFacts` 汇集哪几类事实，没有写链接怎样读；符号与导入的模块都没有变 |
| `tests/tooling/live/round-check.test.ts` | 为上一行加了一条用例 | 无。证据表引用的 `checkLiveRound` 仍在 |
| `tooling/testing/test-durations.json` | 按门的回执更新了时长表 | 无。没有页面引用其内容 |

三页的结论、图和证据表都不用改；`baselineCommit`、`verifiedAt` 与来源指纹改为这次复读的值，文件索引里两行的 SHA-256 前缀随之更新。其余 87 份指纹的输入与基线相同。图源没有变，沿用原来的渲染回执。

## 准备副本的一处修正之后的复读

2026-12-13，版本分支 `dfba763c`。这一笔改了两份在来源指纹里的文件，两页的指纹因此漂移：[文件索引](../../maps/02-file-review-index.md)与[受限审阅副本的四个入口](../../maps/17-artifacts-and-contracts/review-copy.md)。按规则先读差异：

| 文件 | 改了什么 | 对两页的影响 |
| --- | --- | --- |
| `tooling/codex/prepare.ts` | 取一个提交的文件时不再把 `git archive` 经进程间的流接到 `tar`，改为先写成目标目录旁的归档文件再解开；`extract`、`initRepo`、`prepareCopy` 由异步改为同步，`prepareTask` 的签名不变 | 无。审阅副本一页写的是“从给定提交提取所选布局”与三种副本各有什么，没有写提取经过什么；符号 `prepareTask` 仍在 |
| `tests/tooling/codex/prepare.load.test.ts` | 三个用例各加一行，核对副本目录里有哪些条目 | 无。证据表的“核对三类副本的内容与拒绝复用”仍然成立，引用的 `prepareTask` 仍被用到 |

两页的结论、图和证据表都不用改；`baselineCommit`、`verifiedAt` 与来源指纹改为这次复读的值，文件索引里 `tooling/codex/prepare.ts` 一行的 SHA-256 前缀随之更新。其余 88 份指纹的输入没有变。图源没有变，沿用原来的渲染回执。
