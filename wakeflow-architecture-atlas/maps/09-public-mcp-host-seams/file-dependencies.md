---
diagramId: "ts-09-file-dependencies"
viewType: "file-dependency"
truthKind: "current-code"
reviewDepth: "L3"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/endpoint/service.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/claude-code/claude-code-window-steps.ts", "src/hosts/claude-code/claude-code-window-transport-ports.ts", "src/hosts/codex/codex-host.ts", "src/hosts/codex/codex-window-transport-port.ts", "src/workspace/host-runtime/wakeflow-window-transport-port.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json"]
testPaths: ["tests/capabilities/endpoint/service.test.ts", "tests/hosts/claude-code/claude-code-window-presence-steps.test.ts", "tests/hosts/codex/codex-window-transport-port.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:0e5d2ceee20e3e74c165449ecc99fec4672189c5aefd90d513d16252f55aa4fb"
---

# 端点、宿主与共享端口的引用

两个宿主各自提供端口，能力切片从共享接口取类型。

```mermaid
flowchart TB
  accTitle: 端点、宿主与共享端口的引用
  accDescr: 两个宿主各自提供端口，能力切片从共享接口取类型。
  subgraph G0["共享源码"]
    A["[源码] A 端点上下文 · service.ts"]
    R["[源码] R 端口合同 · wakeflow-window-transport-port.ts"]
  end
  subgraph G1["宿主适配"]
    C["[源码] C Claude宿主 · claude-code-host.ts"]
    D["[源码] D Codex宿主 · codex-host.ts"]
    T["[源码] T 窗格端口 · claude-code-window-transport-ports.ts"]
    P["[源码] P 线程端口 · codex-window-transport-port.ts"]
    M["[源码] M 窗格步骤 · claude-code-window-steps.ts"]
  end
  A -->|"E-0902-01 导入"| R
  C -->|"E-0902-02 导入"| T
  D -->|"E-0902-03 导入"| P
  T -->|"E-0902-04 导入"| R
  P -->|"E-0902-05 导入"| R
  T -->|"E-0902-06 导入"| M
```

### 本图术语说明

箭头只表示直接模块引用，含类型。节点编号区分同名文件。按本题折叠未展开的公共模块与生成文件，[完整 TS 邻接表](../../plans/review-2026-12-12-1.4.12/import-graph.json)保留其余内部边。测试列说明所用行为入口，导入本身由 SWC 解析。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#openContext` | 端点上下文 | 读取配置快照，选本工作区的宿主视图 |
| R | `src/workspace/host-runtime/wakeflow-window-transport-port.ts#WakeflowWindowTransportPort` | 端口合同 | 将观察分类与动作步骤限定为接口 |
| C | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | Claude宿主 | 提供两种传输事实和助手资产 |
| D | `src/hosts/codex/codex-host.ts#CODEX_HOST` | Codex宿主 | 提供项目线程、无定位和发送返回语义 |
| T | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeTmuxWindowTransportPort` | 窗格端口 | 编解码坐标，判断在场和存活 |
| P | `src/hosts/codex/codex-window-transport-port.ts#codexWindowTransportPort` | 线程端口 | 使用线程状态判断存活，窗口步骤为空 |
| M | `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeTmuxWindowSteps` | 窗格步骤 | 按动作返回助手命令与登记步骤 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0902-01` | A → R | 导入 | 直接引用 `type WakeflowWindowLivenessInput, WakeflowWindowPresenceObservation, WakeflowWindowTransportPort` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0902-02` | C → T | 导入 | 直接引用 `claudeCodeDesktopWindowTransportPort, claudeCodeTmuxWindowTransportPort` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0902-03` | D → P | 导入 | 直接引用 `codexWindowTransportPort` | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |
| `E-0902-04` | T → R | 导入 | 直接引用 `type WakeflowWindowLiveness, type WakeflowWindowLivenessInput, type WakeflowWindowLocator, type WakeflowWindowLocatorCodec, type WakeflowWindowPresenceObservation, type WakeflowWindowTransportPort, wakeflowWindowLivenessWithoutEvidence` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0902-05` | P → R | 导入 | 直接引用 `type WakeflowWindowLiveness, type WakeflowWindowLivenessInput, type WakeflowWindowPresenceObservation, type WakeflowWindowStep, type WakeflowWindowTransportPort, wakeflowWindowLivenessWithoutEvidence` | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |
| `E-0902-06` | T → M | 导入 | 直接引用 `renderClaudeCodeDesktopWindowSteps, renderClaudeCodeTmuxWindowSteps` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [启动列出工具与调用授权](./runtime-call-flow.md)
