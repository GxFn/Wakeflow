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
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/application/observation/window-judgment.test.ts", "tests/capabilities/endpoint/decide.test.ts", "tests/capabilities/endpoint/nudge-limit.test.ts", "tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d24476008c9584f47640126ef224ba52dbbd8926ac1d313733aa0b93323dbc59"
---

# 绑定写者与窗口判断的导入

一次检查和一次换绑都从端点服务进入。检查需要把观察组合成事实，交给判断函数选择动作。真正写入绑定还要进入存储锁。图上五条依赖解释了服务能用哪些能力，操作类型决定实际走哪几条。

```mermaid
flowchart TB
  accTitle: 绑定写者与窗口判断的导入
  accDescr: 端点服务直接依赖绑定存储、检出回执、操作决定和窗口事实与判断模块。
  subgraph ROOTS["端点服务"]
    A["[源码] A 端点变更 · service.ts"]
  end
  subgraph DOMAIN["决定与窗口判断"]
    D["[源码] D 纯决策 · decide.ts"]
    N["[源码] N 取首个匹配 · window-judgment.ts"]
  end
  subgraph SHARED["绑定与检出"]
    S["[源码] S 绑定存储 · wakeflow-window-host-binding-store.ts"]
    Y["[源码] Y 观察准入 · pod-worktree-receipts.ts"]
  end
  subgraph FACTS["窗口事实"]
    K["[源码] K 组合事实 · window-facts.ts"]
  end
  A -->|"E-1202-01 导入值与类型"| D
  A -->|"E-1202-02 导入值与类型"| S
  A -->|"E-1202-03 导入值与类型"| Y
  A -->|"E-1202-04 导入值与类型"| K
  A -->|"E-1202-05 导入值与类型"| N
```

### 本图术语说明

端点服务直接依赖绑定存储、检出回执、操作决定和窗口事实与判断模块。`endpoint/decide.ts` 判断一份端点命令能否进入，`window-judgment.ts` 判断窗口的状况与动作，二者的输入输出不同。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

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
| `E-1202-01` | A → D | 导入值与类型 | 操作条件与跨窗口句柄归属由纯函数检查。值　`decideEndpointCommand`、`rejectForeignHandleOwner`。类型　`ClosureLiveness`、`EndpointCommand`、`EndpointState` | `tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`，检查声明释放和登记的拒绝条件 |
| `E-1202-02` | A → S | 导入值与类型 | 登记、换绑和退役经同一份绑定存储清单核对。值　`createWakeflowWindowHostBindingInStore`、`inspectWakeflowWindowHostBindingInventory`、`replaceWakeflowWindowHostBindingInStore`、`retireWakeflowWindowHostBindingInStore`、`WakeflowWindowHostBindingStoreError`、`withWakeflowWindowHostBindingStore`。类型　`WakeflowWindowHostBindingStoreAuthority`、`WakeflowWindowHostBindingStoreContext` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1202-03` | A → Y | 导入值与类型 | 工作树观察要和受管回执及实际检出相符。值　`admitPodWorktreeObservation`、`candidateWorktreePaths`、`createPodWorktreeReceipt`、`findPodWorktreeReceiptByPath`、`listPodWorktreeReceipts`、`observeWorktreeCheckout`、`writePodWorktreeReceipt`。类型　`AdmittedPodWorktree`、`PodWorktreeReceipt` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1202-04` | A → K | 导入值与类型 | 组装绑定、工作声明和活动等事实。值　`assembleWindowFacts`、`windowCheckoutFacts`、`windowGoneByRecords`。类型　`WindowCheckoutSource` | 间接覆盖：`tests/capabilities/endpoint/nudge-limit.test.ts#judged`，通过桌面观察检查第三次继续后的停点 |
| `E-1202-05` | A → N | 导入值与类型 | 按已组装的窗口事实给出判断及下一动作。值　`judgeWindow`。类型　`WindowVerdict` | `tests/application/observation/window-judgment.test.ts#judgeWindow`，按动作表对比有无声明及先后顺序 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md)
