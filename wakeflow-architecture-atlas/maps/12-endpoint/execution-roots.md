---
diagramId: "ts-12-execution-roots"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/endpoint/decide.ts", "src/capabilities/endpoint/service.ts", "src/governance/pod/pod-worktree-receipts.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/codex/codex-host.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/capabilities/endpoint/inspect-observation.test.ts", "tests/capabilities/endpoint/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:ca9552d40d46ef967a880345d49e38ac4eda467ce95b87ce1da5722963093e41"
---

# 会话开始与检出准入分两步

会话开始记录先证明会话属于该窗口，再用工作树观察确定产品操作的位置。

```mermaid
flowchart TB
  accTitle: 会话开始与检出准入分两步
  accDescr: 会话开始记录先证明会话属于该窗口，再用工作树观察确定产品操作的位置。
    L["会话根"]
    G["创建准入"]
    W["检出位置"]
    Y["观察准入"]
  L -->|"E-1204-01 提供会话"| G
  G -->|"E-1204-02 登记前检查"| W
  W -->|"E-1204-03 交叉核对"| Y
```

### 本图术语说明

Codex 只以程序根匹配会话开始，工作树执行根由观察给出。Claude 取会话目录并拒绝多给的 executionRoot。主检出参与会话归属识别，工作树准入仍拒绝主检出。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/capabilities/endpoint/service.ts#sessionRootMatcher` | 会话根 | 按宿主要求判定会话工作目录 |
| G | `src/capabilities/endpoint/decide.ts#admitCreation` | 创建准入 | 要求已有开始记录，句柄不能属于其他窗口 |
| W | `src/capabilities/endpoint/service.ts#admitWorktree` | 检出位置 | 选择执行根，检查位置和跨 Pod 占用 |
| Y | `src/governance/pod/pod-worktree-receipts.ts#admitPodWorktreeObservation` | 观察准入 | 核实工作树清单与实际路径 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1204-01` | L → G | 提供会话 | 候选工作目录通过后会话进入 startedSessions，缺席报 hook-evidence-missing | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1204-02` | G → W | 登记前检查 | 需工作树的窗口必须带观察，变更执行时再核对根 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |
| `E-1204-03` | W → Y | 交叉核对 | 使用观察给出的根或会话 cwd，对照产品仓库与 porcelain 清单 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，以登记入口验证绑定更换、并发句柄冲突和定位变更 |

检出须在工作区、其父目录或产品仓库的允许范围内。其他 Pod 已有回执指向同一检出时返回 worktree-occupied。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

桌面 inspect 在定位器存在且端口能取会话标识时，`src/capabilities/endpoint/service.ts#locatorSummary` 返回 locator.sessionId 供应用查找。原始绑定句柄和窗格坐标留在私有存储。见 `tests/capabilities/endpoint/inspect-observation.test.ts#WINDOW_BINDING_TOOL`。

[图谱目录](../README.md) · [本专题](./README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md)
