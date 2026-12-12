---
diagramId: "ts-03-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/workspace/maintain-workspace.ts", "src/configuration/wakeflow-config-authority-replacement.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts", "src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json", "src/contracts/schemas/configuration/wakeflow-config.schema.json"]
testPaths: ["tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts", "tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts", "tests/configuration/wakeflow-config-authority-replacement.test.ts", "tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:72c61e6bf74c52939807aad358d5d541beb2b2de41c666fe9dbabd32f331b652"
---

# 共享维护交易的依赖

工作区能力依赖事务，事务经共享步骤执行器抵达配置写入者。

```mermaid
flowchart TB
  accTitle: 共享维护交易的依赖
  accDescr: 工作区能力依赖事务，事务经共享步骤执行器抵达配置写入者。
  subgraph G0["共享源码"]
    A["[源码] A 维护入口 · maintain-workspace.ts"]
    V["[源码] V [计划]执行预览 · wakeflow-maintenance-execution-preview.ts"]
    T["[源码] T 应用事务 · wakeflow-maintenance-execution-transaction.ts"]
    I["[源码] I [权威]恢复意图 · wakeflow-maintenance-execution-intent-store.ts"]
    S["[源码] S 共享执行器 · wakeflow-static-materialization-step-executor.ts"]
    B["[源码] B 替换入口 · wakeflow-config-authority-replacement.ts"]
  end
  A -->|"E-0302-01 导入"| V
  A -->|"E-0302-02 导入"| T
  T -->|"E-0302-03 导入"| V
  T -->|"E-0302-04 导入"| I
  T -->|"E-0302-05 导入"| S
  S -->|"E-0302-06 导入"| B
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/workspace/maintain-workspace.ts#MAINTAIN_WORKSPACE_SPEC` | 维护入口 | 将规划、应用与按操作号恢复交给发布工具 |
| V | `src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts#previewWakeflowMaintenanceExecution` | 【计划】执行预览 | 合并共享预览和宿主贡献，计算摘要 |
| T | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#executeWakeflowMaintenanceExecutionTransaction` | 应用事务 | 复算计划，取得维护门后写入意图 |
| I | `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts#publishWakeflowMaintenanceExecutionIntent` | 【权威】恢复意图 | 固化计划输入及已完成步数 |
| S | `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts#executeWakeflowStaticMaterializationStep` | 共享执行器 | 以步骤和预览定位资源 |
| B | `src/configuration/wakeflow-config-authority-replacement.ts#replaceWakeflowConfigAuthority` | 替换入口 | 在工作区专锁内先处理遗留暂存 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0302-01` | A → V | 导入 | 直接引用 `previewWakeflowMaintenanceExecution, WakeflowMaintenanceExecutionPreviewError, type WakeflowMaintenanceExecutionPreviewErrorReason` | `tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0302-02` | A → T | 导入 | 直接引用 `executeWakeflowMaintenanceExecutionTransaction, recoverWakeflowMaintenanceExecutionTransaction, WakeflowMaintenanceExecutionTransactionError, type WakeflowMaintenanceExecutionTransactionErrorReason, type WakeflowMaintenanceExecutionTransactionReceipt` | 间接覆盖：`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`，由中断夹具核对公共入口从残留回到空闲 |
| `E-0302-03` | T → V | 导入 | 直接引用 `previewWakeflowMaintenanceExecution, WakeflowMaintenanceExecutionPreviewError` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-04` | T → I | 导入 | 直接引用 `assertWakeflowMaintenanceExecutionIntentCapacity, assertWakeflowMaintenanceIntentIsOnlyTransaction, checkpointWakeflowMaintenanceExecutionIntent, peekWakeflowMaintenanceIntentWriter, publishWakeflowMaintenanceExecutionIntent, readWakeflowMaintenanceExecutionIntent, readWakeflowMaintenanceExecutionIntentOrNull, retireWakeflowMaintenanceExecutionIntent, type WakeflowMaintenanceExecutionIntentSource, WakeflowMaintenanceExecutionIntentStoreError` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-05` | T → S | 导入 | 直接引用 `executeWakeflowStaticMaterializationStep` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-06` | S → B | 导入 | 直接引用 `replaceWakeflowConfigAuthority` | `tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`，核对旧请求重放、跨根与身份变更拒绝及并发串行 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`
- `src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [应用中断后的第一步](./runtime-call-flow.md)
