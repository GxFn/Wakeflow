---
diagramId: "ts-16-projection-recovery"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/tool-definition.ts", "src/application/observation/active-projection-facts.ts", "src/application/observation/active-projection-refresh.ts", "src/application/observation/workspace-observation.ts", "src/workspace/active-projection/active-projection.ts"]
schemaPaths: []
testPaths: ["tests/application/observation/active-projection-facts.test.ts", "tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts", "tests/workspace/active-projection/active-projection.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:f2c1c717b2986a84f94fcf4ff35b33c04175e9cac08aad3532f90cc9afb34395"
---

# 状态读取与变更后刷新

状态读取只比对目标。变更成功后的刷新在投影锁内重新观察，按本轮覆盖范围决定能否退休旧页。

```mermaid
flowchart TB
  accTitle: 状态读取与变更后刷新
  accDescr: 状态读取只比对目标。
    F["变更后刷新"]
    H["刷新入口"]
    B["发布器"]
    L["一轮渲染"]
    O["工作区观察"]
  F -->|"E-1604-01 尝试刷新"| H
  H -->|"E-1604-02 进入发布"| B
  B -->|"E-1604-03 回调取事实"| L
  L -->|"E-1604-04 重读"| O
```

### 本图术语说明

活动集合和其中每个 Demand 都可读才允许退休不在集合内的目录。手写或不安全的目标会阻止同轮写入，缺页和过期页可由下一次有效刷新更新。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| F | `src/application/observation/active-projection-refresh.ts#afterMutationRefresh` | 变更后刷新 | 先取得变更结果，再静默刷新 |
| H | `src/application/observation/active-projection-refresh.ts#refreshActiveProjection` | 刷新入口 | 在共享范围内发起发布 |
| B | `src/workspace/active-projection/active-projection.ts#publishActiveProjection` | 发布器 | 锁内执行渲染并检查目标 |
| L | `src/application/observation/active-projection-refresh.ts#renderRound` | 一轮渲染 | 打开一致的权威并按投影范围观察 |
| O | `src/application/observation/workspace-observation.ts#observeWorkspace` | 工作区观察 | 按域返回可用事实或不可用原因 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1604-01` | F → H | 尝试刷新 | 经静默包装发起，变更返回后取消只跳过派生刷新 | `tests/application/observation/active-projection-facts.test.ts#afterMutationRefresh`，检查变更前中止及提交后取消刷新 |
| `E-1604-02` | H → B | 进入发布 | 在共享操作范围内传入渲染闭包 | `tests/application/observation/active-projection-facts.test.ts#refreshActiveProjection`，验证投影锁争用时不写 |
| `E-1604-03` | B → L | 回调取事实 | 锁内打开工作区权威再运行 renderRound | `tests/workspace/active-projection/active-projection.test.ts#publishActiveProjection`，比较手写目标、重复发布和未看全时不退休 |
| `E-1604-04` | L → O | 重读 | 只读投影需要的域，输出页面和在场证明 | 间接覆盖：`tests/application/observation/active-projection-facts.test.ts#refreshActiveProjection`，验证投影锁争用时不写 |

刷新包装忽略已分类且非 unexpected 的 Wakeflow 错误。意外异常继续抛出。active-projection 对手写页单独报告 handwritten，其他不安全目标会导致失败。

公共调用仍会触发协议入口的本机用量记录。用量文件不参与工作区核验结论，见 `tests/entrypoints/wakeflow-public-mcp-usage-neutrality.test.ts#gates`。

[图谱目录](../README.md) · [本专题](./README.md) · [读工具与共享观察的导入](./file-dependencies.md) · [核验汇总的分母](./runtime-call-flow.md)
