---
diagramId: "ts-12-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/endpoint/decide.ts", "src/capabilities/endpoint/service.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/capabilities/endpoint/decide.test.ts", "tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:eb017042b0f4f835300d990f4626da8c312420d952a1ad9b2059f711a64d4f95"
---

# 一个端点的六种操作

inspect 读取并给出判断。登记、换绑、移位、退役与释放声明进入变更分派。

```mermaid
flowchart TB
  accTitle: 一个端点的六种操作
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

[图谱目录](../README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md) · [会话开始与检出准入分两步](./execution-roots.md) · [先识别窗口状态，再决定能否继续](./window-judgment.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [Pod 隔离](../15-pod/README.md) · [观察与投影](../16-observation/README.md)
