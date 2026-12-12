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

`endpoint/service.ts` 指向 `wakeflow-window-transport-port.ts` 的边**只导入类型**。 两个宿主分别把具体端口放在自己的传输值中。运行时的端点服务从当前工作区选出的宿主视图取得端口。

```mermaid
flowchart TB
  accTitle: 端点、宿主与共享端口的引用
  accDescr: 端点仅导入端口类型，宿主适配模块同时使用端口类型和缺少观察时的公共函数。
  subgraph DOMAIN["端点能力"]
    A["[源码] A 端点上下文 · service.ts"]
  end
  subgraph SHARED["工作区端口"]
    R["[源码] R 端口合同 · wakeflow-window-transport-port.ts"]
  end
  subgraph HOST_ENTRY["宿主装配"]
    C["[源码] C Claude宿主 · claude-code-host.ts"]
    D["[源码] D Codex宿主 · codex-host.ts"]
  end
  subgraph HOST_IMPL["传输与步骤"]
    T["[源码] T 窗格与桌面端口 · claude-code-window-transport-ports.ts"]
    P["[源码] P 线程端口 · codex-window-transport-port.ts"]
    M["[源码] M 两种传输的步骤 · claude-code-window-steps.ts"]
  end
  A -->|"E-0902-01 仅导入类型"| R
  C -->|"E-0902-02 导入值"| T
  D -->|"E-0902-03 导入值"| P
  T -->|"E-0902-04 导入值与类型"| R
  P -->|"E-0902-05 导入值与类型"| R
  T -->|"E-0902-06 导入值"| M
```

### 本图术语说明

端点仅导入端口类型，宿主适配模块同时使用端口类型和缺少观察时的公共函数。Claude Code 的端口模块同时提供窗格和桌面端口，步骤模块也分别渲染两种步骤。Codex 返回的窗口操作步骤为空，线程活动判断仍有自己的实现。

图中只保留这条路径涉及的直接引用。图上的**值**包括函数、类和常量，**类型**只参与编译检查。文件箭头不表示调用次序。表中列出导入成员，测试列标明相邻行为的断言。 [完整静态引用](../../plans/review-2026-12-12-1.4.12/import-graph.json)

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#openContext` | 端点上下文 | 读取配置快照，选本工作区的宿主视图 |
| R | `src/workspace/host-runtime/wakeflow-window-transport-port.ts#WakeflowWindowTransportPort` | 端口合同 | 将观察分类与动作步骤限定为接口 |
| C | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | Claude宿主 | 提供两种传输事实和助手资产 |
| D | `src/hosts/codex/codex-host.ts#CODEX_HOST` | Codex宿主 | 提供项目线程、无定位和发送返回语义 |
| T | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeTmuxWindowTransportPort` | 窗格与桌面端口 | 分别处理窗格坐标与桌面定位，给出在场判断 |
| P | `src/hosts/codex/codex-window-transport-port.ts#codexWindowTransportPort` | 线程端口 | 使用线程状态判断存活，窗口步骤为空 |
| M | `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeTmuxWindowSteps` | 两种传输的步骤 | 分别生成助手、登记和宿主工具步骤 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0902-01` | A → R | 仅导入类型 | 端点服务声明输入、在场观察和端口类型，运行时代码没有沿这条边创建端口。类型　`WakeflowWindowLivenessInput`、`WakeflowWindowPresenceObservation`、`WakeflowWindowTransportPort` | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0902-02` | C → T | 导入值 | Claude Code 同时装配桌面与 tmux 的端口。值　`claudeCodeDesktopWindowTransportPort`、`claudeCodeTmuxWindowTransportPort` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0902-03` | D → P | 导入值 | Codex 的线程端口属于另一个宿主实现。值　`codexWindowTransportPort` | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |
| `E-0902-04` | T → R | 导入值与类型 | 缺少对应传输的观察时复用工作区函数，其余成员为类型。值　`wakeflowWindowLivenessWithoutEvidence`。类型　`WakeflowWindowLiveness`、`WakeflowWindowLivenessInput`、`WakeflowWindowLocator`、`WakeflowWindowLocatorCodec`、`WakeflowWindowPresenceObservation`、`WakeflowWindowTransportPort` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0902-05` | P → R | 导入值与类型 | 线程状态读取也保留缺少证据的路径。值　`wakeflowWindowLivenessWithoutEvidence`。类型　`WakeflowWindowLiveness`、`WakeflowWindowLivenessInput`、`WakeflowWindowPresenceObservation`、`WakeflowWindowStep`、`WakeflowWindowTransportPort` | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |
| `E-0902-06` | T → M | 导入值 | 两个端口分别选择自己的步骤渲染器。值　`renderClaudeCodeDesktopWindowSteps`、`renderClaudeCodeTmuxWindowSteps` | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |

桌面实现的另一组符号是 `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeDesktopWindowTransportPort` 与 `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeDesktopWindowSteps`。测试 `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort` 逐项对照步骤。具体动作见[传输差异](window-transports.md)。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [启动列出工具与调用授权](./runtime-call-flow.md)
