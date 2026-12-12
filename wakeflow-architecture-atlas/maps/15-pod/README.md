---
diagramId: "ts-15-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/service.ts", "src/capabilities/endpoint/service.ts", "src/capabilities/pod/decide.ts", "src/capabilities/pod/service.ts", "src/configuration/wakeflow-config-authority-snapshot.ts", "src/governance/pod/pod-state.ts", "src/governance/pod/pod-worktree-receipts.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json"]
testPaths: ["tests/capabilities/pod/close-crash-occupied.test.ts", "tests/capabilities/pod/decide.test.ts", "tests/capabilities/pod/service.test.ts", "tests/entrypoints/wakeflow-caller-pod.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:c2eaeb882097c1a1eb7ce95721543439d9eb2b2d83b098ad53b735277f0e82cb"
---

# 两项工作怎样避免改到同一个检出

一个 **Pod** 把控制、设计、产品和测试窗口组织成一组。主 Pod 可以使用主检出。另一项工作要并行改同一个仓库时，工作树 Pod 使用另一个检出目录。两个目录共享 Git 仓库历史，各有自己的工作文件。

创建只确定需要哪些窗口和检出。实际创建工作树、打开窗口由外部执行。登记时，端点检查 Git 工作树清单和实际路径，把仓库、Pod、窗口和本次绑定一起写入回执。若另一组回执还占用相同位置，登记会被拒绝。

## 为什么已经创建却仍未就绪

先看配置，再看窗口是否齐全，最后核对回执属于哪一代绑定。

```mermaid
flowchart TB
  accTitle: 两项工作怎样避免改到同一个检出
  accDescr: 创建只写配置和窗口意图。
  subgraph G0["① 从主组取模板"]
    A["创建计划"]
    B["窗口清单"]
  end
  subgraph G1["② 写入所需位置"]
    C["预期工作树"]
    D["建立配置"]
  end
  subgraph G2["③ 核对窗口和回执"]
    E["读取绑定和回执"]
    F["[视图]就绪情况"]
  end
  A -->|"E-1501-01 派生"| B
  A -->|"E-1501-02 指定工作树"| C
  A -->|"E-1501-03 交付计划"| D
  D -->|"E-1501-04 刷新读取"| E
  E -->|"E-1501-05 计算"| F
```

### 本图术语说明

配置中的 open 与 closing 表示生命周期。创建中、就绪、关闭中、满足关闭条件的状态由观察推导。建立工作树和处置分支由外部执行。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/pod/service.ts#planCreate` | 创建计划 | 以输入和主 Pod 模板生成计划 |
| B | `src/capabilities/pod/decide.ts#derivePodWindows` | 窗口清单 | 复制控制、设计、测试及各仓库的产品窗口 |
| C | `src/capabilities/pod/decide.ts#derivePodWorktrees` | 预期工作树 | 从产品窗口派生仓库与建议名称 |
| D | `src/capabilities/pod/service.ts#applyCreate` | 建立配置 | 替换拓扑和 Pod 配置 |
| E | `src/capabilities/pod/service.ts#loadPodFacts` | 读取绑定和回执 | 聚合各宿主绑定和检出回执 |
| F | `src/governance/pod/pod-state.ts#derivePodState` | 【视图】就绪情况 | 按配置、绑定、检出位置和代际算状态 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1501-01` | A → B | 派生 | 每个仓库取主 Pod 的第一个产品窗口模板 | `tests/capabilities/pod/decide.test.ts#derivePodWindows`，验证单仓派生窗口和稳定身份 |
| `E-1501-02` | A → C | 指定工作树 | 只有根为仓库的产品窗口生成预期工作树 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-03` | A → D | 交付计划 | 同程序同幂等键复用身份，保留名 main 和新建重名被拒 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-04` | D → E | 刷新读取 | 结果通过 currentViews 重读配置及窗口事实 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-05` | E → F | 计算 | 全部已绑定且每个工作树检出在场、代际吻合才为 ready | `tests/capabilities/pod/decide.test.ts#derivePodState`，比较回执代际、检出及关闭状态 |

创建 Demand 的 `src/capabilities/demand/service.ts#requestedPod` 依次取显式指定的 Pod、已识别 Controller 所属的 Pod、主 Pod。采用调用者的 Pod 时，该 Pod 必须仍在配置中。见 `tests/entrypoints/wakeflow-caller-pod.test.ts#connectCaller` 对比换调用者引起的计划漂移。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`

## 配置状态与看到的进度

| 配置 | 现场观察 | 派生状态与下一步 |
| --- | --- | --- |
| open | 还有窗口未登记，或检出与回执对不上 | creating，先核对缺失的窗口或回执 |
| open | 全部绑定，所需检出仍在且回执同代 | ready，可供本组工作使用 |
| closing | 仍有绑定，或检出尚在、状态未知 | closing，先退役窗口再处置检出。观察不到位置时由用户处理 |
| closing | 无绑定，所有已记录检出都已消失 | closed，仍需第二次关闭应用才能从配置删除 |

[两段关闭](runtime-call-flow.md)解释为什么第一次关闭要保存分支处置，第二次要等现场清空。若第二段中断，[回执对账](runtime-call-flow.md)可以清理配置删除后遗留的目录。

[图谱目录](../README.md) · [配置、窗口和检出各自的依赖](./file-dependencies.md) · [从关闭意向到移除配置](./runtime-call-flow.md) · [配置与工作区](../03-configuration-workspace/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [执行端点](../12-endpoint/README.md) · [观察与投影](../16-observation/README.md)
