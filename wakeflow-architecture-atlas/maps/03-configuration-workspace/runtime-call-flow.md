---
diagramId: "ts-03-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json"]
testPaths: ["tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:edafc66aa204475c26e61002e7029b9cb324cecd4f039ec9090b1b76820f6122"
---

# 应用中断后的第一步

维护流程先写下一份**执行意图**，再逐步改变工作区。每做完一步就把完成计数加一。真正棘手的是动作已经发生、计数却来不及写入的间隙。

## 如何判断下次从哪一步开始

| 中断点 | 已有事实 | 继续执行的依据 |
| --- | --- | --- |
| 调用方拿到预览，尚未发布意图 | 只有计划摘要 | 执行前复算。计划有变化时拒绝，零步骤返回 `no-op`，不建立操作号 |
| 已发布意图，尚未执行第一步 | 持久意图的计数为零 | 从第一步开始，不能凭计数判断动作是否已经发生 |
| 第一步产生效果，检查点未写入 | 原意图还在，计数为零 | 恢复从第一步核对该效果 |
| 最后一个检查点之后 | 步数已满 | 复验终态，再移除意图 |

```mermaid
flowchart TB
  accTitle: 应用中断后的第一步
  accDescr: 正常执行和恢复共用推进循环。
    T["应用事务"]
    R["恢复事务"]
    N["推进计数"]
    E["执行一步"]
    H["保存检查点"]
    F["退休"]
  T -->|"E-0303-01 推进"| N
  R -->|"E-0303-02 续接"| N
  N -->|"E-0303-03 执行"| E
  N -->|"E-0303-04 保存"| H
  T -->|"E-0303-05 收尾"| F
  R -->|"E-0303-06 恢复收尾"| F
```

### 本图术语说明

`completedSteps` 是**已经写完检查点**的步数。若计划有五步、计数为二，恢复从数组下标 2（第三步）开始。只有第三步按“效果是否已发生尚待核对”处理。第三步返回并且检查点成功写入后，第四、第五步按普通方式执行。

`executeStep` 把这个标志分别交给共享静态执行器或宿主能力。宿主分支还核对操作标识、输入与目标摘要，并比较返回的观察摘要。最后一步已记账后仍检查取消，若此时取消，计数已满的意图会保留到恢复收尾。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| T | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#executeWakeflowMaintenanceExecutionTransaction` | 应用事务 | 复算计划，取得维护门后写入意图 |
| R | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#recoverWakeflowMaintenanceExecutionTransaction` | 恢复事务 | 根据操作号读取唯一意图并重建计划 |
| N | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#advanceIntent` | 推进计数 | 由 completedSteps 选下一步 |
| E | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#executeStep` | 执行一步 | 区分共享步骤与宿主操作 |
| H | `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts#checkpointWakeflowMaintenanceExecutionIntent` | 保存检查点 | 步骤成功后持久化新计数 |
| F | `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts#retireWakeflowMaintenanceExecutionIntent` | 退休 | 终态配置核对后移除意图 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0303-01` | T → N | 推进 | 零步骤在门外返回 no-op，否则先发布意图 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0303-02` | R → N | 续接 | 重建原计划并在已有维护门内重读意图 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |
| `E-0303-03` | N → E | 执行 | 以计数作下标，先检查取消 | 间接覆盖：`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |
| `E-0303-04` | N → H | 保存 | 等 executeStep 返回才写检查点，随后关闭受影响重放标志 | 间接覆盖：`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |
| `E-0303-05` | T → F | 收尾 | 终态配置一致才退休 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0303-06` | R → F | 恢复收尾 | 计数已满时跳过执行，仍核对终态再退休 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |

## 同一操作的三次身份核对

- **首次执行**　在维护门外复算预览。非空计划进入维护门后再次复算。两次都要求摘要与传入计划一致，避免门外观察和门内写入之间发生变化。
- **恢复执行**　先用操作号读取意图，在已有维护门内重读。意图摘要、文件内容摘要、设备号、节点号必须分别相符。即使内容一样，换了文件节点也不能沿用门外读到的那一份。
- **移除意图**　普通完成要求当前配置摘要符合目标。分离工作区时，当前配置必须已移走，分离记录的配置摘要还要匹配预期。两条分支都由 `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#assertTerminalConfig` 核对。

测试中有两组互补断言。`tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction` 分别构造配置已发布但未计数、全部步骤已计数的意图。前者核对已有配置后补记，后者只完成收尾。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`
- `src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [共享维护交易的依赖](./file-dependencies.md)
