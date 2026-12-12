---
diagramId: "ts-16-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/tool-definition.ts", "src/application/observation/active-projection-facts.ts", "src/application/observation/workspace-observation.ts", "src/capabilities/observation/decide.ts", "src/capabilities/observation/service.ts", "src/capabilities/observation/tool.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json", "src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json"]
testPaths: ["tests/capabilities/observation/decide-caller-pod.test.ts", "tests/capabilities/observation/decide.test.ts", "tests/capabilities/observation/detached.test.ts", "tests/capabilities/observation/service.test.ts", "tests/capabilities/observation/status-supplement-pod-unknown.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:3f8f35328e70b7896e6115c98d07ec872b1f9bb9e9095c660779b653c8ffd056"
---

# 状态和核验各读一次工作区

两项读工具各自取得观察，状态整理下一步，核验汇总门。两次调用之间不共享快照。

```mermaid
flowchart TB
  accTitle: 状态和核验各读一次工作区
  accDescr: 两项读工具各自取得观察，状态整理下一步，核验汇总门。
  subgraph G0["① 入口"]
    A["观察上下文"]
    O["工作区观察"]
    P["目标比对"]
  end
  subgraph G1["② 处理"]
    S["状态"]
    V["核验"]
  end
  subgraph G2["③ 结果"]
    N["可选动作"]
    G["工作区门"]
  end
  A -->|"E-1601-01 打开"| O
  A -->|"E-1601-02 另查目标"| P
  O -->|"E-1601-03 组装"| S
  O -->|"E-1601-04 组装"| V
  S -->|"E-1601-05 排序"| N
  V -->|"E-1601-06 生成"| G
```

### 本图术语说明

next 是针对当前请求的下一步，nextActions 是动作列表。指定 Demand 优先取得该项的路线或归档。摘要档保留需处理及被窗口路线点名的窗口。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/observation/service.ts#openContext` | 观察上下文 | 取得配置、账本与各宿主传输视图 |
| O | `src/application/observation/workspace-observation.ts#observeWorkspace` | 工作区观察 | 按域返回可用事实或不可用原因 |
| P | `src/application/observation/active-projection-facts.ts#observeProjectionTargets` | 目标比对 | 由同一观察渲染并零写检查磁盘 |
| S | `src/capabilities/observation/service.ts#assembleStatus` | 状态 | 组合动作、域摘要、指定路线或归档 |
| V | `src/capabilities/observation/service.ts#assembleVerify` | 核验 | 读取活动 Demand 并汇总门 |
| N | `src/capabilities/observation/decide.ts#deriveNextActions` | 可选动作 | 按维护、残留、窗口与业务事实排列 |
| G | `src/capabilities/observation/decide.ts#deriveWorkspaceGates` | 工作区门 | 按事实生成并按名称排序 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1601-01` | A → O | 打开 | 以 full 范围观察，可从退役配置进入，另见 `tests/capabilities/observation/detached.test.ts#STATUS_TOOL` | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1601-02` | A → P | 另查目标 | 使用相同 observation，随后单独读取维护协议 | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1601-03` | O → S | 组装 | 读规格交入上下文，空列表须结合 domains 解释 | 间接覆盖：`tests/capabilities/observation/service.test.ts#STATUS_TOOL`，经状态工具验证域不可用、摘要档和归档回读 |
| `E-1601-04` | O → V | 组装 | 核验另复查配置、布局、每个活动根和维护日志 | 间接覆盖：`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`，通过核验检查 hook 损坏、需求门和 unavailable |
| `E-1601-05` | S → N | 排序 | Controller 的 Pod 参与排序，保留其他 Pod 的动作 | `tests/capabilities/observation/decide-caller-pod.test.ts#deriveNextActions`，比较识别和未识别控制者的动作与首项 |
| `E-1601-06` | V → G | 生成 | 正常配置走工作区门，已退役时只给终态门 | `tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`，对照十六门名称、排序和故障分类 |

调用者是可识别的 Controller 时，其他 Pod 的业务前沿可在列表中，但不取作自己的下一步。全局动作仍可居首。补充包指向已关闭的 Pod 时给用户 pod-unknown，见 `tests/capabilities/observation/status-supplement-pod-unknown.test.ts#status`。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

[图谱目录](../README.md) · [读工具与共享观察的导入](./file-dependencies.md) · [核验汇总的分母](./runtime-call-flow.md) · [状态读取与变更后刷新](./projection-recovery.md) · [哪个进程的版本过旧](./runtime-evidence.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [内核与命令](../11-kernel/README.md) · [执行端点](../12-endpoint/README.md) · [Pod 隔离](../15-pod/README.md)
