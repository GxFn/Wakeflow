---
diagramId: "ts-09-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/delivery/decide.ts", "src/capabilities/endpoint/service.ts", "src/hosts/claude-code/claude-code-host-data.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/claude-code/claude-code-window-steps.ts", "src/hosts/claude-code/claude-code-window-transport-ports.ts", "src/hosts/codex/codex-host-data.ts", "src/hosts/codex/codex-host.ts", "src/hosts/codex/codex-window-transport-port.ts", "src/workspace/host/wakeflow-host.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json"]
testPaths: ["tests/capabilities/delivery/decide.test.ts", "tests/capabilities/endpoint/service.test.ts", "tests/hosts/claude-code/claude-code-window-presence-steps.test.ts", "tests/hosts/codex/codex-window-transport-port.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:1fe0ff41de2199376a9f8afb5cbb172753c5ebf688eaf564136301d4714a9095"
---

# 同一条任务，三个宿主路线怎样送达

控制窗口需要知道消息要送到哪里、怎样发送、用什么判断目标已经收到。三个问题分别由**当前绑定、宿主动作、落地证据**回答。工作区选择传输方式，投递工具使用这条路线提供的事实。

| 路线 | 会话从哪里开始 | 如何找到它 | 怎样证明投递落地 |
| --- | --- | --- | --- |
| Claude Code · tmux | 窗口对应的目录 | 窗格坐标，能在恢复后重新定位 | 目标会话的提示提交记录 |
| Claude Code · 桌面 | 窗口对应的目录 | 桌面会话定位，归档会话可以恢复 | 同样读目标会话的提示提交记录 |
| Codex · 项目线程 | 项目根，执行任务时另用指定目录 | 绑定的项目线程 | 优先看匹配记录，也接受带摘要的成功发送返回，证据等级不同 |

## 代码怎样选用传输

Claude Code 的配置键是 `hosts.claude-code.windowTransport`。未指定时用 tmux。传输端口把“能否换位置”“眼下是否在场”等问题留给适配器回答。

```mermaid
flowchart TB
  accTitle: 同一条任务，三个宿主路线怎样送达
  accDescr: 端点从当前配置解析一个传输视图，之后只使用这份视图里的端口。
  subgraph G0["① 读取配置"]
    A["读取端点配置"]
    H["选择传输"]
    C["Claude Code"]
  end
  subgraph G1["② 匹配宿主"]
    D["Codex"]
    T["tmux 窗格"]
  end
  subgraph G2["③ 选择传输端口"]
    E["桌面会话"]
    P["项目线程"]
  end
  A -->|"E-0901-01 解析"| H
  H -->|"E-0901-02 匹配宿主"| C
  H -->|"E-0901-03 匹配宿主"| D
  C -->|"E-0901-04 提供"| T
  C -->|"E-0901-05 提供"| E
  D -->|"E-0901-06 提供"| P
```

### 本图术语说明

端口给出传输事实，执行端点判断怎样登记或恢复。Claude 从服务父进程解析调用者，Codex 声明 none。两者都由服务外的智能体执行实际会话动作。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/endpoint/service.ts#openContext` | 读取端点配置 | 读取配置快照，选本工作区的宿主视图 |
| H | `src/workspace/host/wakeflow-host.ts#resolveWakeflowHostView` | 选择传输 | 用配置值或宿主缺省值查表，未知键拒绝 |
| C | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | Claude Code | 提供两种传输事实和助手资产 |
| D | `src/hosts/codex/codex-host.ts#CODEX_HOST` | Codex | 提供项目线程、无定位和发送返回语义 |
| T | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeTmuxWindowTransportPort` | tmux 窗格 | 编解码坐标，判断在场和存活 |
| E | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeDesktopWindowTransportPort` | 桌面会话 | 解析桌面定位，区分在场、归档与不明 |
| P | `src/hosts/codex/codex-window-transport-port.ts#codexWindowTransportPort` | 项目线程 | 使用线程状态判断存活，窗口步骤为空 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0901-01` | A → H | 解析 | 读取快照后以 runtime.current 和配置模型选视图 | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-02` | H → C | 匹配宿主 | Claude Code 默认 tmux，配置也可选择 desktop | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-03` | H → D | 匹配宿主 | Codex 缺省 project-thread | 间接覆盖：`tests/capabilities/endpoint/service.test.ts#WINDOW_BINDING_TOOL`，驱动 inspect 和 register，比较两宿主的登记结果 |
| `E-0901-04` | C → T | 提供 | 以窗格定位，助手处理启动和关闭 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0901-05` | C → E | 提供 | 以桌面会话定位，关闭依使用者约定 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`，从端口对照桌面归档、恢复、继续与权限取值 |
| `E-0901-06` | D → P | 提供 | 无定位子，存活读取线程状态 | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`

## 发送后没有回报时

先对照[观察写入范围](host-effect-handshake.md)，再核对[窗口判断](../12-endpoint/window-judgment.md)。例如桌面助手的 nudge 只留下继续提示的记录，下一步才由应用发送。把助手返回当作已送达，会漏掉真正的发送动作。

[比较两种 Claude 传输](window-transports.md) · [Codex 的会话根和执行根](project-chats-and-execution-roots.md) · [谁能调用哪些工具](runtime-call-flow.md)

[图谱目录](../README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md) · [启动列出工具与调用授权](./runtime-call-flow.md) · [会话观察写入哪个工作区](./host-effect-handshake.md) · [项目线程与执行目录](./project-chats-and-execution-roots.md) · [窗格与桌面怎样执行继续动作](./window-transports.md) · [九层与组合根](../01-overall-architecture/README.md) · [投递与落地](../06-implementation-delivery-review/README.md) · [内核与命令](../11-kernel/README.md) · [执行端点](../12-endpoint/README.md)
