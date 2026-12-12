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
testPaths: ["tests/entrypoints/wakeflow-caller-role-gate.test.ts", "tests/entrypoints/wakeflow-caller-window.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:03bf49fedf822ef435869c419a7bc8237a9f7c32839850f9a6f4d0c5272a65f8"
---

# 启动列出工具与调用授权

服务启动时还没有请求携带工作区根，工具目录只能依赖启动位置。请求到来后，服务多了一份输入，还能单独尝试识别具体窗口。这三次判断的结果各自有不同的消费者。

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

## 目录、调用权限与调用窗口

| 判断 | 输入 | 找到答案后 | 没有唯一答案时 |
| --- | --- | --- | --- |
| 启动时列什么 | 工作目录、环境和所有匹配工作区的执行根 | 各工作区一致认出同一个非控制角色时，登记该角色的工具子集 | 工作目录是工作区根、没有匹配、配置不可读或角色有歧义时，保留完整目录 |
| 每次调用是否允许 | 当前进程的工作目录、请求里的根与当前配置 | 可辨认的非控制角色调用不归它的工具时，返回 `tool-not-for-role` | 这一道角色检查不拒绝，工具仍会校验请求与工作区 |
| 调用来自哪个窗口 | 启用进程识别的宿主使用父进程、服务启动时刻、会话记录和绑定 | 按根记住窗口，下一次先核对它和 Pod 是否仍在配置中 | 不注入调用窗口。找不到时后续调用可再次识别 |

角色检查拒绝发生在工具执行之前，工具的变更守卫也没有运行。见 `tests/entrypoints/wakeflow-caller-role-gate.test.ts#createWakeflowCallerRoleGate`。调用窗口定位另见 `src/entrypoints/wakeflow-caller-window.ts#createWakeflowCallerWindowResolver` 与 `tests/entrypoints/wakeflow-caller-window.test.ts#createWakeflowCallerWindowResolver`。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md)
