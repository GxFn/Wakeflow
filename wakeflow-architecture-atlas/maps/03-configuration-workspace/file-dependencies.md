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
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json"]
testPaths: ["tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts", "tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts", "tests/configuration/wakeflow-config-authority-replacement.test.ts", "tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:72c61e6bf74c52939807aad358d5d541beb2b2de41c666fe9dbabd32f331b652"
---

# 共享维护事务的依赖

从维护入口看，有两条线都会读预览模块。切片 A 用它产生给调用方的计划，事务 T 再用它核对计划是否仍然成立。配置写入由另一条静态依赖 **T → S → B** 解释。

```mermaid
flowchart TB
  accTitle: 共享维护事务的依赖
  accDescr: 预览由切片和执行事务分别引用，事务还依赖持久意图与共享步骤执行器。
  subgraph ROOTS["维护切片"]
    A["[源码] A 维护入口 · maintain-workspace.ts"]
  end
  subgraph DOMAIN["计划与事务"]
    V["[源码] V [计划]执行预览 · wakeflow-maintenance-execution-preview.ts"]
    T["[源码] T 应用事务 · wakeflow-maintenance-execution-transaction.ts"]
    I["[源码] I [权威]恢复意图 · wakeflow-maintenance-execution-intent-store.ts"]
  end
  subgraph SHARED["共享执行与配置"]
    S["[源码] S 共享执行器 · wakeflow-static-materialization-step-executor.ts"]
    B["[源码] B 替换入口 · wakeflow-config-authority-replacement.ts"]
  end
  A -->|"E-0302-01 导入值与类型"| V
  A -->|"E-0302-02 导入值与类型"| T
  T -->|"E-0302-03 导入值"| V
  T -->|"E-0302-04 导入值与类型"| I
  T -->|"E-0302-05 导入值"| S
  S -->|"E-0302-06 导入值"| B
```

### 本图术语说明

预览由切片和执行事务分别引用，事务还依赖持久意图与共享步骤执行器。图中 S 只覆盖共享静态步骤。宿主步骤由注入的能力对象执行，不能沿 S 推断所有维护操作都会替换配置。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-0302-01` | A → V | 导入值与类型 | 预览阶段收集计划与阻塞原因。值　`previewWakeflowMaintenanceExecution`、`WakeflowMaintenanceExecutionPreviewError`。类型　`WakeflowMaintenanceExecutionPreviewErrorReason` | `tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0302-02` | A → T | 导入值与类型 | 切片区分首次执行和从持久意图恢复。值　`executeWakeflowMaintenanceExecutionTransaction`、`recoverWakeflowMaintenanceExecutionTransaction`、`WakeflowMaintenanceExecutionTransactionError`。类型　`WakeflowMaintenanceExecutionTransactionErrorReason`、`WakeflowMaintenanceExecutionTransactionReceipt` | 间接覆盖：`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`，由中断夹具核对公共入口从残留回到空闲 |
| `E-0302-03` | T → V | 导入值 | 执行路径在进门前以及非空计划进门后分别复算。值　`previewWakeflowMaintenanceExecution`、`WakeflowMaintenanceExecutionPreviewError` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-04` | T → I | 导入值与类型 | 意图存储提供发布、读取、检查点和结束后的移除。值　`assertWakeflowMaintenanceExecutionIntentCapacity`、`assertWakeflowMaintenanceIntentIsOnlyTransaction`、`checkpointWakeflowMaintenanceExecutionIntent`、`peekWakeflowMaintenanceIntentWriter`、`publishWakeflowMaintenanceExecutionIntent`、`readWakeflowMaintenanceExecutionIntent`、`readWakeflowMaintenanceExecutionIntentOrNull`、`retireWakeflowMaintenanceExecutionIntent`、`WakeflowMaintenanceExecutionIntentStoreError`。类型　`WakeflowMaintenanceExecutionIntentSource` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-05` | T → S | 导入值 | 共享静态步骤走这一分支，宿主步骤走能力回调。值　`executeWakeflowStaticMaterializationStep` | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0302-06` | S → B | 导入值 | 配置替换分支校验来源并切换配置文件。值　`replaceWakeflowConfigAuthority` | `tests/configuration/wakeflow-config-authority-replacement.test.ts#replaceWakeflowConfigAuthority`，核对旧请求重放、跨根与身份变更拒绝及并发串行 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`
- `src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [应用中断后的第一步](./runtime-call-flow.md)
