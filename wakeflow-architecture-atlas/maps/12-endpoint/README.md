---
diagramId: "ts-12-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/window-judgment.ts", "src/capabilities/endpoint/decide.ts", "src/capabilities/endpoint/service.ts", "src/workspace/host/wakeflow-window-route.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/capabilities/endpoint/decide.test.ts", "tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:2976b72f73fff6fbb0b734dc60308715b0e2f1100839f3bacc9232b0793283ef"
---

# 一个逻辑窗口怎样找到当前会话

产品窗口可以换会话，也可以只换位置。Wakeflow 给逻辑窗口一个稳定的身份，另用**绑定**说明当前是哪一次会话，用**定位**说明怎样到达它。把这三者分开，才能区分移位和换人。

例如 tmux 恢复了原会话，只有窗格坐标变了。此时移位保留原绑定。如果换成新会话，就要换绑，旧投递不能拿新会话的记录证明已经落地。

## 一个工具的六种操作

窗口工具 `wakeflow_register_window_binding` 用 operation 选择动作。查看返回观察与判断，变更动作各有自己的前提。

```mermaid
flowchart TB
  accTitle: 查看、登记、移位和释放分别改变什么
  accDescr: 查看只读，四种绑定操作在绑定锁下处理，释放工作声明走独立路径。
  subgraph G1["① 选择操作"]
  A["窗口工具"]
  I["查看"]
  X["复验变更条件"]
  end
  subgraph G2["② 区分声明与绑定"]
  L["释放声明"]
  B["进入绑定锁"]
  end
  subgraph G3["③ 更新绑定或位置"]
  R["登记"]
  P["换绑"]
  M["移位"]
  D["退役"]
  end
  A -->|"E-EP-01 只查看"| I
  A -->|"E-EP-02 其余操作"| X
  X -->|"E-EP-03 解除工作占用"| L
  X -->|"E-EP-04 变更绑定或定位"| B
  B -->|"E-EP-05 建立绑定"| R
  B -->|"E-EP-06 换会话"| P
  B -->|"E-EP-07 换位置"| M
  B -->|"E-EP-08 移除绑定"| D
```

### 本图术语说明

**释放声明**解除这份工作的占用，保留窗口绑定。**退役**移除窗口绑定，两者有不同的证据要求。登记、换绑、移位和退役完成后还会刷新定位和窗口展示文件。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#WINDOW_BINDING_SPEC` | 窗口工具 | 按operation选择读取或变更 |
| I | `src/capabilities/endpoint/service.ts#inspectOperation` | 查看 | inspect，读取状态并给出操作步骤 |
| X | `src/capabilities/endpoint/service.ts#executeOperation` | 复验变更条件 | 加载命令所需事实，纯决策通过后分派 |
| L | `src/capabilities/endpoint/service.ts#releaseClaim` | 释放声明 | release-claim，按预期摘要先写回执再释放 |
| B | `src/capabilities/endpoint/service.ts#mutateBinding` | 进入绑定锁 | 锁内重验句柄归属和已有绑定 |
| R | `src/capabilities/endpoint/service.ts#applyRegister` | 登记 | register，绑定有开始记录的会话 |
| P | `src/capabilities/endpoint/service.ts#applyReplace` | 换绑 | replace，比较旧代身份后写入新代 |
| M | `src/capabilities/endpoint/service.ts#refreshLocator` | 移位 | relocate，改定位而保留绑定 |
| D | `src/capabilities/endpoint/service.ts#applyDecommission` | 退役 | decommission，按关闭证据退役绑定 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-EP-01` | A → I | 只查看 | `inspect`使用只读范围 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，登记锁被占用时仍可查看 |
| `E-EP-02` | A → X | 其余操作 | 核对当前状态与操作要求 | 间接覆盖：`tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`，同一状态下比较不同操作的拒绝条件 |
| `E-EP-03` | X → L | 解除工作占用 | 验证声明摘要、归属与存活依据 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，仅过期但仍存活时不放行 |
| `E-EP-04` | X → B | 变更绑定或定位 | 在存储回调中复查锁外事实 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，两窗口同时登记同一句柄只能有一个成功 |
| `E-EP-05` | B → R | 建立绑定 | 句柄须有匹配的会话开始记录 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，注册重放与异句柄冲突 |
| `E-EP-06` | B → P | 换会话 | 旧代比较失败就不能写新绑定 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，桌面换绑整体更新定位 |
| `E-EP-07` | B → M | 换位置 | 支持移位时只更新定位器代际 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，窗格换位时保留原绑定 |
| `E-EP-08` | B → D | 移除绑定 | 校验关闭依据，再移除绑定 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，对照人工确认和机器核实路径 |

## 写入时怎样防止旧观察覆盖新绑定

从变更请求往下读。命令先核对期望值，写入时还要在锁内复验，随后才刷新两类派生信息。

```mermaid
flowchart TB
  accTitle: 变更操作如何分流到声明和绑定
  accDescr: inspect 读取并给出判断。
  subgraph G0["① 入口"]
    A["端点变更"]
    D["纯决策"]
  end
  subgraph G1["② 处理"]
    R["强制释放"]
    B["绑定事务"]
  end
  subgraph G2["③ 结果"]
    F["传输定位"]
    P["[视图]窗口状态"]
  end
  A -->|"E-1201-01 请求决策"| D
  A -->|"E-1201-02 释放分支"| R
  A -->|"E-1201-03 绑定分支"| B
  B -->|"E-1201-04 更新定位"| F
  B -->|"E-1201-05 生成投影"| P
```

### 本图术语说明

绑定代际以 bindingId 和摘要作比较基线。定位描述如何到达该绑定。移位仅对端口承认的路线有效。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#executeOperation` | 端点变更 | 加载当前绑定及观察并分流操作 |
| D | `src/capabilities/endpoint/decide.ts#decideEndpointCommand` | 纯决策 | 检查命令与状态，给出拒绝或处置 |
| R | `src/capabilities/endpoint/service.ts#releaseClaim` | 强制释放 | 先写回执再按摘要释放 |
| B | `src/capabilities/endpoint/service.ts#mutateBinding` | 绑定事务 | 锁内复验并更新定位与投影 |
| F | `src/capabilities/endpoint/service.ts#refreshLocator` | 传输定位 | 更新或移除当前定位 |
| P | `src/capabilities/endpoint/service.ts#refreshProjection` | 【视图】窗口状态 | 刷新已登记或未登记文档 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1201-01` | A → D | 请求决策 | 展开观察引用后，按操作加载必要事实 | `tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`，检查声明释放和登记的拒绝条件 |
| `E-1201-02` | A → R | 释放分支 | 核对预期摘要，先写强制释放回执再删除声明 | 间接覆盖：`tests/capabilities/endpoint/decide.test.ts#decideEndpointCommand`，检查声明释放和登记的拒绝条件 |
| `E-1201-03` | A → B | 绑定分支 | 四种绑定操作进入绑定存储 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1201-04` | B → F | 更新定位 | 换绑刷新定位，移位保留绑定，退役清理定位 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1201-05` | B → P | 生成投影 | 以操作后的绑定或空值更新投影 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |

强制释放需要满足孤儿、明确不在场、持有者已离开、或过期且没有存活证明之一。结束记录能否证明持有者已离开取决于传输和进程是否继续运行其他会话。仅过期且窗口仍活跃时拒绝。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

## 观察到异常时谁能继续

旧会话仍在做已落地的工作时，不能只因为等待得久就接管。工作声明能否释放、是否需要用户处理和哪一次绑定拥有这份投递，分别由声明事实、窗口判断和投递记录回答。

[窗口判断的先后次序](window-judgment.md) · [会话根与真正的检出](execution-roots.md) · [两个窗口争用同一句柄](runtime-call-flow.md)

[图谱目录](../README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md) · [会话开始与检出准入分两步](./execution-roots.md) · [先识别窗口状态，再决定能否继续](./window-judgment.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [Pod 隔离](../15-pod/README.md) · [观察与投影](../16-observation/README.md)
