---
diagramId: "ts-09-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/endpoint/service.ts", "src/hosts/claude-code/claude-code-host-data.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/claude-code/claude-code-window-transport-ports.ts", "src/hosts/codex/codex-host-data.ts", "src/hosts/codex/codex-host.ts", "src/hosts/codex/codex-window-transport-port.ts", "src/workspace/host/wakeflow-host.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json"]
testPaths: ["tests/capabilities/endpoint/service.test.ts", "tests/hosts/claude-code/claude-code-window-presence-steps.test.ts", "tests/hosts/codex/codex-window-transport-port.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:cec7397ed5d5823c6f4e4c82aa0a78d9e56adcb454da869b27a1167696f2a956"
---

# 工作区如何选中一条宿主路线

端点从当前配置解析一个传输视图，之后只使用这份视图里的端口。

```mermaid
flowchart TB
  accTitle: 工作区如何选中一条宿主路线
  accDescr: 端点从当前配置解析一个传输视图，之后只使用这份视图里的端口。
  subgraph G0["① 入口"]
    A["端点上下文"]
    H["选择传输"]
    C["Claude宿主"]
  end
  subgraph G1["② 处理"]
    D["Codex宿主"]
    T["窗格端口"]
  end
  subgraph G2["③ 结果"]
    E["桌面端口"]
    P["线程端口"]
  end
  A -->|"E-0901-01 解析"| H
  H -->|"E-0901-02 取宿主值"| C
  H -->|"E-0901-03 取宿主值"| D
  C -->|"E-0901-04 提供"| T
  C -->|"E-0901-05 提供"| E
  D -->|"E-0901-06 提供"| P
```

### 本图术语说明

端口给出传输事实，执行端点判断怎样登记或恢复。Claude 从服务父进程解析调用者，Codex 声明 none。两者都由服务外的智能体执行实际会话动作。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#openContext` | 端点上下文 | 读取配置快照，选本工作区的宿主视图 |
| H | `src/workspace/host/wakeflow-host.ts#resolveWakeflowHostView` | 选择传输 | 用配置值或宿主缺省值查表，未知键拒绝 |
| C | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | Claude宿主 | 提供两种传输事实和助手资产 |
| D | `src/hosts/codex/codex-host.ts#CODEX_HOST` | Codex宿主 | 提供项目线程、无定位和发送返回语义 |
| T | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeTmuxWindowTransportPort` | 窗格端口 | 编解码坐标，判断在场和存活 |
| E | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeDesktopWindowTransportPort` | 桌面端口 | 解析桌面定位，区分在场、归档与不明 |
| P | `src/hosts/codex/codex-window-transport-port.ts#codexWindowTransportPort` | 线程端口 | 使用线程状态判断存活，窗口步骤为空 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0901-01` | A → H | 解析 | 读取快照后以 runtime.current 和配置模型选视图 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-02` | H → C | 取宿主值 | Claude Code 默认 tmux，配置也可选择 desktop | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-03` | H → D | 取宿主值 | Codex 缺省 project-thread | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-04` | C → T | 提供 | 以窗格定位，助手处理启动和关闭 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0901-05` | C → E | 提供 | 以桌面会话定位，关闭依使用者约定 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`，从端口对照桌面归档、恢复、继续与权限取值 |
| `E-0901-06` | D → P | 提供 | 无定位子，存活读取线程状态 | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`

[图谱目录](../README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md) · [启动列出工具与调用授权](./runtime-call-flow.md) · [会话观察写入哪个工作区](./host-effect-handshake.md) · [项目线程与执行目录](./project-chats-and-execution-roots.md) · [窗格与桌面怎样执行继续动作](./window-transports.md) · [九层与组合根](../01-overall-architecture/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [内核与命令](../11-kernel/README.md) · [执行端点](../12-endpoint/README.md)
