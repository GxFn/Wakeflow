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
