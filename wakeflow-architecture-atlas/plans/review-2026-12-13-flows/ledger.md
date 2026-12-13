# 业务推演复核台账

2026-12-13 · 产品基线 `095d1466` · 插件 1.4.12 · 从图谱 `5b858174` 继续。

每行描述一个独立样例组。入口是同一图谱中的不同技术问题，可以按流程切换。快速需求只覆盖单仓场景，独立测试采用测试合同夹具，二者不会拼接成同一次执行。

| 专题 | 页面 | 核对内容 | 状态 |
| --- | --- | --- | --- |
| 快速需求 | [四步调用](../../maps/10-end-to-end-business-flow/runtime-call-flow.md) | 四步的成功回执、同键重放与部分停止 | 已重审 · 4 种情境 |
| 规划重试 | [设计原则](../../maps/00-design-principles.md) | 同键查重与新键修订 | 已重审 · 4 种情境 |
| 消息投递 | [落地判定](../../maps/06-implementation-delivery-review/runtime-call-flow.md) | 保留七种条件和原深链接 | 沿用 |
| 投递换代 | [换代与重新准备](../../maps/06-implementation-delivery-review/state-and-recovery.md) | 代数上限和绑定 | 已重审 · 3 种情境 |
| 完成取证 | [工作会话](../../maps/07-review-rework-completion/callback-trust-and-review.md) | 接替链、替换与完成时间 | 已重审 · 5 种情境 |
| 实现评审 | [接受后续步](../../maps/10-end-to-end-business-flow/quick-and-follow-up.md) | 决定与下一步的独立结果 | 已重审 · 7 种情境 |
| 测试重做 | [测试决定](../../maps/08-real-environment-testing/runtime-call-flow.md) | 完成、静默与次数 | 已重审 · 5 种情境 |
| 证据恢复 | [中断后恢复](../../maps/14-evidence/runtime-call-flow.md) | 暂存、提交、发布和退休 | 已重审 · 5 种情境 |
| 归档续接 | [收尾与续接](../../maps/10-end-to-end-business-flow/state-and-recovery.md) | 终态与重新规划 | 已重审 · 4 种情境 |
