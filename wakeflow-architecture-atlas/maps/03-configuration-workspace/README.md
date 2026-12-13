---
diagramId: "ts-03-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/workspace/maintain-workspace.ts", "src/configuration/wakeflow-config-authority-retirement.ts", "src/configuration/wakeflow-config.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts", "src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts", "src/workspace/maintenance/wakeflow-maintenance-gate-residue.ts", "src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-maintenance-public-request.schema.json", "src/contracts/schemas/workspace/maintenance-execution-intent.schema.json"]
testPaths: ["tests/capabilities/workspace/detach-repository.test.ts", "tests/capabilities/workspace/detach-workspace.test.ts", "tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts", "tests/capabilities/workspace/maintain-workspace-transport-switch.test.ts", "tests/capabilities/workspace/maintain-workspace.test.ts", "tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts", "tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:8dc91a5f54983d9016e06ef995db0ed2dbf8b4381170c6bc4b17782fdbc0f896"
---

# 改配置途中断了，怎样接着做

工作区配置决定仓库、窗口和宿主路线。一次修改还会更新指令、目录和宿主文件。若在更新到一半时退出，重新猜测哪些文件已经写过，可能漏掉一步或重复执行。

**先看有没有原操作的执行意图。** 意图保存当时要执行的计划和已完成的步数。有意图时按原操作号恢复；没有对应意图时，先通过预览识别当前差异和残留。

| 我想做什么 | 使用的动作 | 从哪里得到答案 |
| --- | --- | --- |
| 第一次建立工作区 | `fresh-initialize` | 从选择推导配置、资源和启动意图 |
| 改仓库、显示语言或传输 | `reconfigure` | 对比当前配置和目标配置，检查占用 |
| 修复已配置工作区的偏差 | `reconcile` | 读实际文件和中断记录，选择能执行的修复 |
| 退出管理 | `detach-repository` 或 `detach-workspace` | 先核对占用与受管正文，保留范围见下表 |

## 一次维护怎样留下恢复依据

以下是 `wakeflow_maintain_workspace` 的两条入口。预览给出计划摘要，应用时必须重新算出同一份计划。恢复用操作号，不重新解释最初的意图。

```mermaid
flowchart TB
  accTitle: 改配置途中断了，怎样接着做
  accDescr: 公共维护入口先区分有意图的恢复与重新规划，常规应用只有在复算一致后才推进。
  subgraph G0["① 选择模式"]
    A["维护入口"]
    P["选择维护动作"]
  end
  subgraph G1["② 取得原计划或新预览"]
    R["按原操作恢复"]
    V["[计划]执行预览"]
  end
  subgraph G2["③ 应用与保存进度"]
    T["重算并应用"]
    I["[权威]恢复意图"]
  end
  A -->|"E-0301-01 规划"| P
  A -->|"E-0301-02 按操作号恢复"| R
  P -->|"E-0301-03 生成常规计划"| V
  V -->|"E-0301-04 比对摘要"| T
  T -->|"E-0301-05 发布"| I
  R -->|"E-0301-06 读原意图"| I
```

### 本图术语说明

意图中的 completedSteps 是已记账的步数。启动意图 launchIntents 是交给宿主的动作描述，首次初始化的 recover 也可带回它。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/workspace/maintain-workspace.ts#MAINTAIN_WORKSPACE_SPEC` | 维护入口 | 将规划、应用与按操作号恢复交给发布工具 |
| P | `src/capabilities/workspace/maintain-workspace.ts#planMaintenance` | 选择维护动作 | 分流脱离、阻塞、专项修复和常规预览 |
| R | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#recoverWakeflowMaintenanceExecutionTransaction` | 按原操作恢复 | 根据操作号读取唯一意图并重建计划 |
| V | `src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts#previewWakeflowMaintenanceExecution` | 【计划】执行预览 | 合并共享预览和宿主贡献，计算摘要 |
| T | `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts#executeWakeflowMaintenanceExecutionTransaction` | 重算并应用 | 复算计划，取得维护门后写入意图 |
| I | `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts#publishWakeflowMaintenanceExecutionIntent` | 【权威】恢复意图 | 固化计划输入及已完成步数 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0301-01` | A → P | 规划 | preview 和 apply 的规格把请求还原成效果输入 | 间接覆盖：`tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0301-02` | A → R | 按操作号恢复 | recover 带原操作号和本宿主维护能力 | 间接覆盖：`tests/capabilities/workspace/maintenance-crash-recovery.load.test.ts#closeOut`，由中断夹具核对公共入口从残留回到空闲 |
| `E-0301-03` | P → V | 生成常规计划 | 专项计划未接管时组合共享与宿主步骤 | `tests/capabilities/workspace/maintain-workspace-preview-exits.test.ts#previewWakeflowMaintenanceExecution`，预览区分门冲突、根错误与读取失败 |
| `E-0301-04` | V → T | 比对摘要 | applyMaintenancePlan 传入预览，事务在门外和门内复算非空计划 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0301-05` | T → I | 发布 | 门内复核后先持久化意图，再做第一步 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#executeWakeflowMaintenanceExecutionTransaction`，核对门内漂移拒绝、全部步骤执行与意图退休 |
| `E-0301-06` | R → I | 读原意图 | 读取原操作意图并检查唯一性，不为恢复分配新操作号 | `tests/workspace/maintenance/wakeflow-maintenance-execution-transaction.test.ts#recoverWakeflowMaintenanceExecutionTransaction`，从零计数及效果先于检查点的位置恢复 |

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

## 例子 · 文件已经写好，计数还没更新

原计划有三步，记录显示已完成一步。即使第二步已经写入文件，恢复仍从第二步检查。它按原计划判断现有内容能否复用，成功后才推进计数。若三步都已记账，恢复只需核对最终配置并清除意图。

[恢复循环](runtime-call-flow.md)解释检查点先后。[配置替换](operation-scope-and-config-baseline.md)解释为什么旧配置已经改变时不能盲写。

[图谱目录](../README.md) · [共享维护交易的依赖](./file-dependencies.md) · [应用中断后的第一步](./runtime-call-flow.md) · [配置替换的比较基线](./operation-scope-and-config-baseline.md) · [基础原语](../02-foundation/README.md) · [执行端点](../12-endpoint/README.md) · [Pod 隔离](../15-pod/README.md)
