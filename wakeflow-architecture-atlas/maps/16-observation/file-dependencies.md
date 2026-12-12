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

观察切片组合工作区事实、投影比对、窗口身份与需求核验。

```mermaid
flowchart TB
  accTitle: 读工具与共享观察的导入
  accDescr: 观察切片组合工作区事实、投影比对、窗口身份与需求核验。
  subgraph G0["共享源码"]
    A["[源码] A 观察上下文 · service.ts"]
    O["[源码] O 工作区观察 · workspace-observation.ts"]
    P["[源码] P 目标比对 · active-projection-facts.ts"]
    J["[源码] J 窗口结论 · window-runtime.ts"]
    E["[源码] E 需求核验 · demand-verify-gates.ts"]
    G["[源码] G 工作区门 · decide.ts"]
  end
  A -->|"E-1602-01 导入"| O
  A -->|"E-1602-02 导入"| P
  A -->|"E-1602-03 导入"| J
  A -->|"E-1602-04 导入"| E
  A -->|"E-1602-05 导入"| G
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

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
| `E-1602-01` | A → O | 导入 | 直接引用 `deriveOverallStatus, type ObservationHost, type ObservedDemand, type ObservedDomain, type ObservedPod, observeWorkspace, orphanWorkClaims, releasableOrphanWorkClaims, type WorkspaceObservation, type WorkspaceOverallStatus` | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1602-02` | A → P | 导入 | 直接引用 `observeProjectionTargets, unmergedAcceptedFacts` | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1602-03` | A → J | 导入 | 直接引用 `deriveWindowRuntime, type WindowRuntimeView` | `tests/capabilities/observation/decide.test.ts#deriveWindowRuntime`，验证启动版本先后、跨宿主和相同摘要 |
| `E-1602-04` | A → E | 导入 | 直接引用 `demandWindowIds, evaluateVerifyGates, type VerifyReport` | 间接覆盖：`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`，通过核验检查 hook 损坏、需求门和 unavailable |
| `E-1602-05` | A → G | 导入 | 直接引用 `capStatusList, controllerLaunchWindows, controllerRestartWindows, DETACHED_WORKSPACE_NEXT, type DemandRecoveryAction, demandRouteNext, deriveNextActions, deriveServerRuntime, deriveWorkspaceGates, detachedWorkspaceGates, hostAssetsNeedRepair, callerNextFromActions, type NextActionInput, type PodLifecycleStep, projectionFreshness, STATUS_LIST_MAXIMUMS, summarizeGates, type VerifyGateStatus, verifyNext, type WindowRouteInput, withGateRepairs, type WorkspaceGateFacts` | `tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`，对照十六门名称、排序和故障分类 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [核验汇总的分母](./runtime-call-flow.md)
