---
diagramId: "ts-09-project-chats-and-execution-roots"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/hosts/codex/codex-host.ts", "src/hosts/codex/codex-window-launch-instructions.ts", "src/hosts/codex/codex-window-transport-port.ts", "src/workspace/host/wakeflow-window-route.ts"]
schemaPaths: ["src/contracts/schemas/workspace/window-host-binding.schema.json", "src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-caller-role-gate.test.ts", "tests/hosts/codex/codex-window-transport-port.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:56558bcc1a36265d7ef8c50c59f8e00c869cd25e1f962ec7d203ed3621a206ce"
---

# 项目线程与执行目录

Codex 的会话从项目根启动。指令另给目标的执行根，工作树位置来自观察。

```mermaid
flowchart TB
  accTitle: 项目线程与执行目录
  accDescr: Codex 的会话从项目根启动。
    D["Codex宿主"]
    Z["项目工作目录"]
    P["线程端口"]
  D -->|"E-0905-01 选择位置"| Z
  D -->|"E-0905-02 读取存活"| P
```

### 本图术语说明

Codex 支持 send-return，带摘要的成功发送属于智能体报告的证据。线程端口不生成窗口操作步骤。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/hosts/codex/codex-host.ts#CODEX_HOST` | Codex宿主 | 提供项目线程、无定位和发送返回语义 |
| Z | `src/hosts/codex/codex-window-launch-instructions.ts#codexWindowExecutionPlacement` | 项目工作目录 | 返回点号，指项目根 |
| P | `src/hosts/codex/codex-window-transport-port.ts#codexWindowTransportPort` | 线程端口 | 使用线程状态判断存活，窗口步骤为空 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0905-01` | D → Z | 选择位置 | executionPlacement 返回点号，服务目录本身不区分角色 | 间接覆盖：`tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`，从角色归属检查越权拒绝和无法唯一识别时的路径 |
| `E-0905-02` | D → P | 读取存活 | active 与 archived 可分类，unknown 没有存活结论 | `tests/hosts/codex/codex-window-transport-port.test.ts#codexWindowTransportPort`，对照线程状态与无定位行为 |

需要工作树时，`src/workspace/host/wakeflow-window-route.ts#resolveWakeflowWindowRoute` 按 Pod、仓库和绑定代际读回执。缺失报 worktree-receipt-missing，旧代报 worktree-receipt-stale。

## 合同定位

- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md) · [启动列出工具与调用授权](./runtime-call-flow.md)
