---
diagramId: "ts-09-window-transports"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/hosts/claude-code/claude-code-desktop-session-classification.ts", "src/hosts/claude-code/claude-code-host.ts", "src/hosts/claude-code/claude-code-tmux-pane-classification.ts", "src/hosts/claude-code/claude-code-window-steps.ts", "src/hosts/claude-code/claude-code-window-transport-ports.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json"]
testPaths: ["tests/hosts/claude-code/claude-code-window-presence-steps.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts", "src/hosts/claude-code/assets/desktop.mjs", "src/hosts/claude-code/assets/tmux.mjs"]
sourceFingerprint: "sha256:5f154a29a23d25af5066564af9da2cf77a246d99e16d91f6acf8185f16046533"
---

# 窗格与桌面怎样执行继续动作

Claude Code 的两条路线都用 session-hook 证明落地，继续动作的执行者不同。

```mermaid
flowchart TB
  accTitle: 窗格与桌面怎样执行继续动作
  accDescr: Claude Code 的两条路线都用 session-hook 证明落地，继续动作的执行者不同。
    C["Claude宿主"]
    T["窗格端口"]
    E["桌面端口"]
    M["窗格步骤"]
    N["桌面步骤"]
  C -->|"E-0906-01 取窗格端口"| T
  C -->|"E-0906-02 取桌面端口"| E
  T -->|"E-0906-03 渲染"| M
  E -->|"E-0906-04 渲染"| N
```

### 本图术语说明

定位指当前绑定到达的位置。在场描述观察范围，忙闲描述活动。清单缺行要结合查询对象和是否截断解释。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/hosts/claude-code/claude-code-host.ts#CLAUDE_CODE_HOST` | Claude宿主 | 提供两种传输事实和助手资产 |
| T | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeTmuxWindowTransportPort` | 窗格端口 | 编解码坐标，判断在场和存活 |
| E | `src/hosts/claude-code/claude-code-window-transport-ports.ts#claudeCodeDesktopWindowTransportPort` | 桌面端口 | 解析桌面定位，区分在场、归档与不明 |
| M | `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeTmuxWindowSteps` | 窗格步骤 | 按动作返回助手命令与登记步骤 |
| N | `src/hosts/claude-code/claude-code-window-steps.ts#renderClaudeCodeDesktopWindowSteps` | 桌面步骤 | 按动作拆分助手、应用工具与登记步骤 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0906-01` | C → T | 取窗格端口 | 窗格坐标可换位置，结束记录参与判断不在场 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0906-02` | C → E | 取桌面端口 | 归档可恢复，单条会话结束不等同窗口消失 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`，从端口对照桌面归档、恢复、继续与权限取值 |
| `E-0906-03` | T → M | 渲染 | continue 对应一次助手 nudge，找回后还可换位置和打标 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeTmuxWindowTransportPort`，从端口对照窗格在场与步骤 |
| `E-0906-04` | E → N | 渲染 | nudge 检查忙闲并留下记录，随后由应用 send_message 发送 | `tests/hosts/claude-code/claude-code-window-presence-steps.test.ts#claudeCodeDesktopWindowTransportPort`，从端口对照桌面归档、恢复、继续与权限取值 |

窗格助手可原地重启或接回清空前的会话。桌面开会话后由应用设置权限模式和标题，归档恢复调用 unarchive_session。端口返回的是步骤，助手及应用的运行没有在本轮验证。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md) · [启动列出工具与调用授权](./runtime-call-flow.md)
