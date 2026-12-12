---
diagramId: "ts-15-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/pod/decide.ts", "src/capabilities/pod/service.ts", "src/configuration/wakeflow-config-authority-replacement.ts", "src/governance/pod/pod-state.ts", "src/governance/pod/pod-worktree-receipts.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json"]
testPaths: ["tests/capabilities/pod/close-crash-occupied.test.ts", "tests/capabilities/pod/decide.test.ts", "tests/capabilities/pod/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:e1d6556c6c0975b52a44829fabcc87d7da2fb9a0def6b715b04afec4e289e508"
---

# 配置、窗口和检出各自的依赖

Pod 同时牵涉两类事实。哪些窗口属于这组工作由配置决定，仓库检出仍被谁占用要看工作树回执。更改配置和移除回执属于不同操作，两个文件模块都由服务直接引用。

```mermaid
flowchart TB
  accTitle: 配置、窗口和检出各自的依赖
  accDescr: 创建与关闭的判断、配置替换、跨宿主回执清理分别由不同模块提供。
  subgraph ROOTS["工作组服务"]
    A["[源码] A 创建计划 · service.ts"]
  end
  subgraph DOMAIN["计划与状态"]
    B["[源码] B 窗口清单 · decide.ts"]
    F["[源码] F [视图]状态 · pod-state.ts"]
  end
  subgraph SHARED["配置和回执"]
    L["[源码] L 权威替换 · wakeflow-config-authority-replacement.ts"]
    M["[源码] M 清理两端 · pod-worktree-receipts.ts"]
  end
  A -->|"E-1502-01 导入值与类型"| B
  A -->|"E-1502-02 导入值与类型"| F
  A -->|"E-1502-03 导入值"| L
  A -->|"E-1502-04 导入值与类型"| M
```

### 本图术语说明

创建与关闭的判断、配置替换、跨宿主回执清理分别由不同模块提供。`pod-state.ts` 由已读事实推导工作组状态。配置和工作树回执各有独立的写入模块。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/pod/service.ts#planCreate` | 创建计划 | 以输入和主 Pod 模板生成计划 |
| B | `src/capabilities/pod/decide.ts#derivePodWindows` | 窗口清单 | 复制控制、设计、测试及各仓库的产品窗口 |
| F | `src/governance/pod/pod-state.ts#derivePodState` | 【视图】状态 | 按配置、绑定、检出位置和代际算状态 |
| L | `src/configuration/wakeflow-config-authority-replacement.ts#replaceWakeflowConfigAuthority` | 权威替换 | 比较来源、配置意图与当前文件 |
| M | `src/governance/pod/pod-worktree-receipts.ts#retirePodReceiptsAllHosts` | 清理两端 | 退休各宿主保留的回执目录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1502-01` | A → B | 导入值与类型 | 决定模块从主组模板派生窗口与工作树意图。值　`deriveCloseCompleteBlockers`、`deriveCloseRequestBlockers`、`deriveCreateBlockers`、`derivePodId`、`derivePodWindows`、`derivePodWorktrees`、`deriveRelativePathDependencyAdvisory`、`POD_PLAN_FRONTIER`。类型　`DerivedPodWindow`、`DerivedPodWorktree` | `tests/capabilities/pod/decide.test.ts#derivePodWindows`，验证单仓派生窗口和稳定身份 |
| `E-1502-02` | A → F | 导入值与类型 | 治理模块按绑定和检出事实推导状态及下一步。值　`derivePodState`、`POD_NEXT_BLOCKERS_MAXIMUM`、`podNext`。类型　`PodState` | `tests/capabilities/pod/decide.test.ts#derivePodState`，比较回执代际、检出及关闭状态 |
| `E-1502-03` | A → L | 导入值 | 创建和两次关闭都通过配置替换写入。值　`replaceWakeflowConfigAuthority` | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1502-04` | A → M | 导入值与类型 | 关闭完成时跨宿主清理，恢复时还可按条目退役旧回执。值　`listPodWorktreeReceiptsAnyHost`、`retirePodReceiptsAllHosts`、`retirePodWorktreeReceipt`、`observeWorktreeCheckout`。类型　`PodWorktreeReceipt`、`WorktreeCheckoutObservation` | 间接覆盖：`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`，在第二段关闭中断后对账，验证回执占用解除 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从关闭意向到移除配置](./runtime-call-flow.md)
