---
diagramId: "ts-11-workspace-operation-scope"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/rooted-read-write-scope.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: []
testPaths: ["tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:29c73cdb3348e40ee5e2571ff92deff58f5ba2f365f203076167c7063895328a"
---

# 嵌套范围和维护保留

同一调用链可以借用仍活动的同根范围，不能把共享升级为独占。

```mermaid
flowchart TB
  accTitle: 嵌套范围和维护保留
  accDescr: 同一调用链可以借用仍活动的同根范围，不能把共享升级为独占。
    U["工作区范围"]
    B["嵌套复用"]
    S["范围预检"]
    L["两锁执行"]
    M["维护保留"]
  U -->|"E-1104-01 已持有"| B
  U -->|"E-1104-02 首次进入"| S
  U -->|"E-1104-03 持锁"| L
  L -->|"E-1104-04 执行回调"| M
```

### 本图术语说明

操作范围过期后不能被异步回调再次借用。锁等待到期映为可重试冲突，锁位置不安全按不可重试 I/O 失败报告。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| U | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区范围 | 取得操作权限或借用当前调用链 |
| B | `src/kernel/workspace-operation-scope.ts#assertBorrowable` | 嵌套复用 | 拒绝跨根、失效及共享升级 |
| S | `src/kernel/workspace-operation-scope.ts#prepareScope` | 范围预检 | 核对协议与锁目录 |
| L | `src/foundation/filesystem/rooted-read-write-scope.ts#withRootedReadWriteScope` | 两锁执行 | 门内进行最终检查 |
| M | `src/kernel/workspace-operation-scope.ts#assertNoMaintenanceReservation` | 维护保留 | 检查维护门与未完事务 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1104-01` | U → B | 已持有 | 复验根节点前后检查可借用性 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1104-02` | U → S | 首次进入 | 普通操作核验写者协议，维护专用守卫要求独占并可物化锁目录 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1104-03` | U → L | 持锁 | 在作用域内运行回调，离开时标记上下文失效 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1104-04` | L → M | 执行回调 | 未指定 maintenanceGuard 时，beforeEnter 在持门时检查维护保留 | 间接覆盖：`tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |

[图谱目录](../README.md) · [本专题](./README.md) · [外壳与作用域导入](./file-dependencies.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md)
