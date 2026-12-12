---
diagramId: "ts-12-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/window-facts.ts", "src/application/observation/window-judgment.ts", "src/capabilities/endpoint/decide.ts", "src/capabilities/endpoint/service.ts", "src/governance/pod/pod-worktree-receipts.ts", "src/workspace/window-runtime/wakeflow-window-host-binding-store.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/application/observation/window-judgment.test.ts", "tests/capabilities/endpoint/decide.test.ts", "tests/capabilities/endpoint/nudge-limit.test.ts", "tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d24476008c9584f47640126ef224ba52dbbd8926ac1d313733aa0b93323dbc59"
---

# 绑定写者与窗口判断的导入

端点服务直接引用纯决策、存储、工作树准入及应用层判断。

```mermaid
flowchart TB
  accTitle: 绑定写者与窗口判断的导入
  accDescr: 端点服务直接引用纯决策、存储、工作树准入及应用层判断。
  subgraph G0["共享源码"]
    A["[源码] A 端点变更 · service.ts"]
    D["[源码] D 纯决策 · decide.ts"]
    S["[源码] S 绑定存储 · wakeflow-window-host-binding-store.ts"]
    Y["[源码] Y 观察准入 · pod-worktree-receipts.ts"]
    K["[源码] K 组合事实 · window-facts.ts"]
    N["[源码] N 取首个匹配 · window-judgment.ts"]
  end
  A -->|"E-1202-01 导入"| D
  A -->|"E-1202-02 导入"| S
  A -->|"E-1202-03 导入"| Y
  A -->|"E-1202-04 导入"| K
  A -->|"E-1202-05 导入"| N
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#executeOperation` | 端点变更 | 加载当前绑定及观察并分流操作 |
| D | `src/capabilities/endpoint/decide.ts#decideEndpointCommand` | 纯决策 | 检查命令与状态，给出拒绝或处置 |
| S | `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts#withWakeflowWindowHostBindingStore` | 绑定存储 | 在专锁下交付已读取的绑定 |
| Y | `src/governance/pod/pod-worktree-receipts.ts#admitPodWorktreeObservation` | 观察准入 | 核实工作树清单与实际路径 |
| K | `src/application/observation/window-facts.ts#assembleWindowFacts` | 组合事实 | 汇集会话、清空链、检出、在场、版本与工作 |
| N | `src/application/observation/window-judgment.ts#judgeWindow` | 取首个匹配 | 行条件给出状况、动作与原因 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1202-01` | A → D | 导入 | 直接引用 `type ClosureLiveness, decideEndpointCommand, type EndpointCommand, type EndpointState, rejectForeignHandleOwner` | `tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`，检查声明释放和登记的拒绝条件 |
| `E-1202-02` | A → S | 导入 | 直接引用 `createWakeflowWindowHostBindingInStore, inspectWakeflowWindowHostBindingInventory, replaceWakeflowWindowHostBindingInStore, retireWakeflowWindowHostBindingInStore, type WakeflowWindowHostBindingStoreAuthority, type WakeflowWindowHostBindingStoreContext, WakeflowWindowHostBindingStoreError, withWakeflowWindowHostBindingStore` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1202-03` | A → Y | 导入 | 直接引用 `type AdmittedPodWorktree, admitPodWorktreeObservation, candidateWorktreePaths, createPodWorktreeReceipt, findPodWorktreeReceiptByPath, listPodWorktreeReceipts, observeWorktreeCheckout, type PodWorktreeReceipt, writePodWorktreeReceipt` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1202-04` | A → K | 导入 | 直接引用 `assembleWindowFacts, type WindowCheckoutSource, windowCheckoutFacts, windowGoneByRecords` | 间接覆盖：`tests/capabilities/endpoint/nudge-limit.test.ts#judged`，通过桌面观察检查第三次继续后的停点 |
| `E-1202-05` | A → N | 导入 | 直接引用 `judgeWindow, type WindowVerdict` | `tests/application/observation/window-judgment.test.ts#judgeWindow`，按动作表对比有无声明及先后顺序 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md)
