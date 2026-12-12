---
diagramId: "ts-15-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/service.ts", "src/capabilities/pod/decide.ts", "src/capabilities/pod/service.ts", "src/configuration/wakeflow-config-authority-snapshot.ts", "src/governance/pod/pod-state.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json"]
testPaths: ["tests/capabilities/pod/decide.test.ts", "tests/capabilities/pod/service.test.ts", "tests/entrypoints/wakeflow-caller-pod.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:8bdb4c8f03690ab12429f8a5ada734ed0c199362e26785b8954abd2de2b80996"
---

# Pod 配置何时就绪

创建只写配置和窗口意图。是否就绪还要看绑定与产品检出。

```mermaid
flowchart TB
  accTitle: Pod 配置何时就绪
  accDescr: 创建只写配置和窗口意图。
  subgraph G0["① 入口"]
    A["创建计划"]
    B["窗口清单"]
  end
  subgraph G1["② 处理"]
    C["工作树意图"]
    D["建立配置"]
  end
  subgraph G2["③ 结果"]
    E["实际观察"]
    F["[视图]状态"]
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
| C | `src/capabilities/pod/decide.ts#derivePodWorktrees` | 工作树意图 | 从产品窗口派生仓库与建议名称 |
| D | `src/capabilities/pod/service.ts#applyCreate` | 建立配置 | 替换拓扑和 Pod 配置 |
| E | `src/capabilities/pod/service.ts#loadPodFacts` | 实际观察 | 聚合各宿主绑定和检出回执 |
| F | `src/governance/pod/pod-state.ts#derivePodState` | 【视图】状态 | 按配置、绑定、检出位置和代际算状态 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1501-01` | A → B | 派生 | 每个仓库取主 Pod 的第一个产品窗口模板 | `tests/capabilities/pod/decide.test.ts#derivePodWindows`，验证单仓派生窗口和稳定身份 |
| `E-1501-02` | A → C | 指定工作树 | 只有根为仓库的产品窗口生成工作树意图 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-03` | A → D | 交付计划 | 同程序同幂等键复用身份，保留名 main 和新建重名被拒 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-04` | D → E | 刷新读取 | 结果通过 currentViews 重读配置及窗口事实 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1501-05` | E → F | 计算 | 全部已绑定且每个工作树检出在场、代际吻合才为 ready | `tests/capabilities/pod/decide.test.ts#derivePodState`，比较回执代际、检出及关闭状态 |

创建 Demand 的 `src/capabilities/demand/service.ts#requestedPod` 依次取显式指定的 Pod、已识别 Controller 所属的 Pod、主 Pod。调用者须仍在配置中。见 `tests/entrypoints/wakeflow-caller-pod.test.ts#connectCaller` 对比换调用者引起的计划漂移。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`

[图谱目录](../README.md) · [配置、窗口和检出各自的依赖](./file-dependencies.md) · [从关闭意向到移除配置](./runtime-call-flow.md) · [配置与工作区](../03-configuration-workspace/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [执行端点](../12-endpoint/README.md) · [观察与投影](../16-observation/README.md)
