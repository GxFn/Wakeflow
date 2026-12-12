---
diagramId: "ts-09-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/contracts/vocabulary/wakeflow-role-tool-access.ts", "src/entrypoints/wakeflow-caller-role-gate.ts", "src/entrypoints/wakeflow-caller-window.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-caller-role-gate.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:76c02b3cb91d0d414d1409324582ef9fdfae1779ad258a2e3574bbba3f4140f4"
---

# 启动列出工具与调用授权

服务启动时识别一次工具目录，每次调用仍有独立的角色判断。

```mermaid
flowchart TB
  accTitle: 启动列出工具与调用授权
  accDescr: 服务启动时识别一次工具目录，每次调用仍有独立的角色判断。
    G["启动服务"]
    J["发布范围"]
    K["建立连接"]
    L["每次授权"]
  G -->|"E-0903-01 启动识别"| J
  G -->|"E-0903-02 创建"| K
  K -->|"E-0903-03 构造"| L
```

### 本图术语说明

Controller 使用全部目录。Product 可导入及查看状态，Test 多一项证据记录，Design 可查看看板、发布需求与查看状态。识别调用窗口另供判断与缺省 Pod 使用。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| G | `src/entrypoints/wakeflow-public-mcp-server.ts#runWakeflowMcp` | 启动服务 | 以进程目录识别工具清单并建立调用者解析器 |
| J | `src/entrypoints/wakeflow-caller-role-gate.ts#resolveWakeflowListedRole` | 发布范围 | 只有唯一识别的收窄角色取得子集 |
| K | `src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` | 建立连接 | 用启动识别结果登记工具 |
| L | `src/entrypoints/wakeflow-caller-role-gate.ts#createWakeflowCallerRoleGate` | 每次授权 | 重新按请求根与执行目录判断角色 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0903-01` | G → J | 启动识别 | 使用当前目录与宿主计算的执行根，工作区根或角色不唯一时不收窄 | `tests/entrypoints/wakeflow-caller-role-gate.test.ts#resolveWakeflowListedRole`，按不同工作目录比较发布目录 |
| `E-0903-02` | G → K | 创建 | 由 stdio 连接工厂等待 listedRole 后传入 | 间接覆盖：`tests/entrypoints/wakeflow-caller-role-gate.test.ts#resolveWakeflowListedRole`，按不同工作目录比较发布目录 |
| `E-0903-03` | K → L | 构造 | 按请求 root 解析调用者的执行目录，明确越权时先于工具和写守卫拒绝 | `tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`，从角色归属检查越权拒绝和无法唯一识别时的路径 |

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md)
