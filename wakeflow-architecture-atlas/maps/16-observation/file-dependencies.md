---
diagramId: "ts-16-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/active-projection-facts.ts", "src/application/observation/window-runtime.ts", "src/application/observation/workspace-observation.ts", "src/capabilities/observation/decide.ts", "src/capabilities/observation/service.ts", "src/governance/demand/demand-verify-gates.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json"]
testPaths: ["tests/capabilities/observation/decide.test.ts", "tests/capabilities/observation/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:5fba1660eaf7fce70f569252775faea430cff6271f1997d660dbfe6ed1fee9ae"
---

# 读工具与共享观察的导入

状态页和核验结果都读取工作区。`observation/service.ts` 读取观察、比较派生页、核对窗口启动信息，并把单个 Demand 的检查与工作区汇总分开处理。一个结果里同时出现“通过”和“未验证”，要先看两者分别在说哪个对象。

```mermaid
flowchart TB
  accTitle: 读工具与共享观察的导入
  accDescr: 状态与核验共用工作区事实，切片还引用投影、运行身份和需求检查。
  subgraph ROOTS["观察入口"]
    A["[源码] A 观察上下文 · service.ts"]
  end
  subgraph DOMAIN["局部判断和汇总"]
    G["[源码] G 工作区门 · decide.ts"]
    E["[源码] E 需求核验 · demand-verify-gates.ts"]
  end
  subgraph SHARED["工作区与投影"]
    O["[源码] O 工作区观察 · workspace-observation.ts"]
    P["[源码] P 目标比对 · active-projection-facts.ts"]
  end
  subgraph FACTS["窗口身份"]
    J["[源码] J 窗口结论 · window-runtime.ts"]
  end
  A -->|"E-1602-01 导入值与类型"| O
  A -->|"E-1602-02 导入值"| P
  A -->|"E-1602-03 导入值与类型"| J
  A -->|"E-1602-04 导入值与类型"| E
  A -->|"E-1602-05 导入值与类型"| G
```

### 本图术语说明

状态与核验共用工作区事实，切片还引用投影、运行身份和需求检查。`window-runtime.ts` 只产生窗口身份结论。`demand-verify-gates.ts` 的单需求报告和 `observation/decide.ts` 的工作区检查属于两个范围。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/observation/service.ts#openContext` | 观察上下文 | 取得配置、账本与各宿主传输视图 |
| O | `src/application/observation/workspace-observation.ts#observeWorkspace` | 工作区观察 | 按域返回可用事实或不可用原因 |
| P | `src/application/observation/active-projection-facts.ts#observeProjectionTargets` | 目标比对 | 由同一观察渲染并零写检查磁盘 |
| J | `src/application/observation/window-runtime.ts#deriveWindowRuntime` | 窗口结论 | 返回 unregistered、stale 或 unverified |
| E | `src/governance/demand/demand-verify-gates.ts#evaluateVerifyGates` | 需求核验 | 核对需求覆盖、账本、证据等 |
| G | `src/capabilities/observation/decide.ts#deriveWorkspaceGates` | 工作区门 | 按事实生成并按名称排序 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1602-01` | A → O | 导入值与类型 | 将配置、绑定和按域观察所得的事实交给切片。值　`deriveOverallStatus`、`observeWorkspace`、`orphanWorkClaims`、`releasableOrphanWorkClaims`。类型　`ObservationHost`、`ObservedDemand`、`ObservedDomain`、`ObservedPod`、`WorkspaceObservation`、`WorkspaceOverallStatus` | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1602-02` | A → P | 导入值 | 比较页面与本轮渲染目标，不在这里写入页面。值　`observeProjectionTargets`、`unmergedAcceptedFacts` | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1602-03` | A → J | 导入值与类型 | 窗口启动版本和可比的摘要用于判定是否落后。值　`deriveWindowRuntime`。类型　`WindowRuntimeView` | `tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`，验证启动版本先后、跨宿主和相同摘要 |
| `E-1602-04` | A → E | 导入值与类型 | 逐个活动需求核对历史、账本和受管证据。值　`demandWindowIds`、`evaluateVerifyGates`。类型　`VerifyReport` | 间接覆盖：`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`，通过核验检查 hook 损坏、需求门和 unavailable |
| `E-1602-05` | A → G | 导入值与类型 | 下一步、工作区检查、汇总与修复入口都从所读事实推导。值　`capStatusList`、`controllerLaunchWindows`、`controllerRestartWindows`、`DETACHED_WORKSPACE_NEXT`、`demandRouteNext`、`deriveNextActions`、`deriveServerRuntime`、`deriveWorkspaceGates`、`detachedWorkspaceGates`、`hostAssetsNeedRepair`、`callerNextFromActions`、`projectionFreshness`、`STATUS_LIST_MAXIMUMS`、`summarizeGates`、`verifyNext`、`withGateRepairs`。类型　`DemandRecoveryAction`、`NextActionInput`、`PodLifecycleStep`、`VerifyGateStatus`、`WindowRouteInput`、`WorkspaceGateFacts` | `tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`，对照十六门名称、排序和故障分类 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [核验汇总的分母](./runtime-call-flow.md)
