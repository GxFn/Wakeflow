---
diagramId: "ts-03-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/workspace/maintain-workspace.ts", "src/configuration/wakeflow-config-authority-retirement.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts", "src/workspace/maintenance/wakeflow-maintenance-gate-residue.ts", "src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json"]
testPaths: ["tests/capabilities/workspace/detach-repository.test.ts", "tests/capabilities/workspace/detach-workspace.test.ts", "tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts", "tests/capabilities/workspace/maintain-workspace-transport-switch.test.ts", "tests/capabilities/workspace/maintain-workspace.test.ts", "tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts", "tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:8653216ec05fde8dc5728ac95cc2e0b479c9b2305e48779cdbc701fc063538ca"
---

# 工作区维护从哪里恢复

公共维护入口先区分有意图的恢复与重新规划，常规应用只有在复算一致后才推进。

```mermaid
flowchart TB
  accTitle: 工作区维护从哪里恢复
  accDescr: 公共维护入口先区分有意图的恢复与重新规划，常规应用只有在复算一致后才推进。
  subgraph G0["① 入口"]
    A["维护入口"]
    P["计划选择"]
  end
  subgraph G1["② 处理"]
    R["恢复事务"]
    V["[计划]执行预览"]
  end
  subgraph G2["③ 结果"]
    T["应用事务"]
    I["[权威]恢复意图"]
  end
  A -->|"E-0301-01 规划"| P
  A -->|"E-0301-02 按操作号恢复"| R
  P -->|"E-0301-03 生成常规计划"| V
  V -->|"E-0301-04 比对摘要"| T
  T -->|"E-0301-05 发布"| I
  R -->|"E-0301-06 复读"| I
```

### 本图术语说明

意图中的 completedSteps 是已记账的步数。启动意图 launchIntents 是交给宿主的动作描述，首次初始化的 recover 也可带回它。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/workspace/maintain-workspace.ts#MAINTAIN_WORKSPACE_SPEC` | 维护入口 | 将规划、应用与按操作号恢复交给发布工具 |
| P | `src/capabilities/workspace/maintain-workspace.ts#planMaintenance` | 计划选择 | 分流脱离、阻塞、专项修复和常规预览 |
| R | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#recoverWakeflowMaintenanceExecutionTransaction` | 恢复事务 | 根据操作号读取唯一意图并重建计划 |
| V | `src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts#previewWakeflowMaintenanceExecution` | 【计划】执行预览 | 合并共享预览和宿主贡献，计算摘要 |
| T | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#executeWakeflowMaintenanceExecutionTransaction` | 应用事务 | 复算计划，取得维护门后写入意图 |
| I | `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts#publishWakeflowMaintenanceExecutionIntent` | 【权威】恢复意图 | 固化计划输入及已完成步数 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0301-01` | A → P | 规划 | preview 和 apply 的规格把请求还原成效果输入 | 间接覆盖：`tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0301-02` | A → R | 按操作号恢复 | recover 带原操作号和本宿主维护能力 | 间接覆盖：`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`，由中断夹具核对公共入口从残留回到空闲 |
| `E-0301-03` | P → V | 生成常规计划 | 专项计划未接管时组合共享与宿主步骤 | `tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0301-04` | V → T | 比对摘要 | applyMaintenancePlan 传入预览，事务在门外和门内复算非空计划 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0301-05` | T → I | 发布 | 门内复核后先持久化意图，再做第一步 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0301-06` | R → I | 复读 | 读取原操作意图并检查唯一性，不为恢复分配新操作号 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |

reconcile 依次尝试维护门残留、Demand 运行恢复、生命周期日志残留和 hook 暂存。无意图的门残留可单独处理。detach 另查 Pod 与活跃 Demand 占用。切换传输受活跃 Demand 和打开的工作树 Pod 限制。

`tests/capabilities/workspace/maintain-workspace-transport-switch.test.ts#desktopConfig` 以 tmux 配置为起点比较成功切换与占用拒绝。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json`
- `src/contracts/schemas/workspace/maintenance-execution-intent.schema.json`
- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

## 恢复和退出的分界

| 入口 | 读取什么 | 完成后的可见结果 | 断言 |
| --- | --- | --- | --- |
| 首次初始化的 recover | 原操作号的执行意图 | 带回原计划的启动意图和开窗下一步。未改变传输且原本没有启动意图的重配置不会补造启动项 | `tests/capabilities/workspace/maintain-workspace.test.ts#MAINTAIN_WORKSPACE_TOOL` |
| detach-repository | 目标仓库、受管块、占用与绑定 | 移除受管块、窗口投影和登记，配置移除该仓库。未知正文或仍有占用会阻塞 | `tests/capabilities/workspace/detach-repository.test.ts#MAINTAIN_WORKSPACE_TOOL` |
| detach-workspace | 所有受管位置与配置来源 | 将配置原样改名，列出保留内容。后续 status 可从退役配置读取 detached | `tests/capabilities/workspace/detach-workspace.test.ts#MAINTAIN_WORKSPACE_TOOL` |

共享步骤由 `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts#executeWakeflowStaticMaterializationStep` 分派。宿主贡献另由当前维护能力执行。

[图谱目录](../README.md) · [共享维护交易的依赖](./file-dependencies.md) · [应用中断后的第一步](./runtime-call-flow.md) · [配置替换的比较基线](./operation-scope-and-config-baseline.md) · [基础原语](../02-foundation/README.md) · [执行端点](../12-endpoint/README.md) · [Pod 隔离](../15-pod/README.md)
