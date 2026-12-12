---
diagramId: "ts-01-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/entrypoints/wakeflow-caller-role-gate.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/entrypoints/wakeflow-tool-usage-record.ts", "src/kernel/command-shell.ts", "src/kernel/tool-registry.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts", "tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts", "tests/entrypoints/wakeflow-public-mcp-usage.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:794a92550fed09e7c40cc0f481717d3e1932897045c7646dcad3eeae7c541fc5"
---

# 目录注册与调用回调

工具列表里看得到一个名字，只说明这个连接登记了它。一次请求还要经过调用授权、工具自己的输入校验和结果检查。用规划工具看这三道检查分别在哪里发生。

## 注册一次，回调按请求执行

```mermaid
flowchart TB
  accTitle: 目录注册与调用回调
  accDescr: 服务先装入守卫与工具定义，调用时执行同名工具，成功和失败各自构造响应。
  subgraph REG["① 服务启动时"]
    M["服务工厂"]
    G["调用守卫"]
    B["协议适配"]
    R["公开定义"]
    U["用量记录器"]
  end
  subgraph CALL["② 由登记的回调调用"]
    V["成功结果"]
    F["错误结果"]
  end
  M -->|"E-0103-01 构造"| G
  M -->|"E-0103-02 登记"| B
  B -->|"E-0103-03 筛选后提取"| R
  B -->|"E-0103-04 循环前创建"| U
  B -->|"E-0103-05 成功时包装"| V
  B -->|"E-0103-06 异常时包装"| F
```

### 本图术语说明

SDK 是协议库。注册时安装的回调在收到调用后才运行。角色门拒绝时不会运行工具，用量记录仍观察到该次拒绝。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| M | `src/entrypoints/wakeflow-public-mcp-server.ts#createWakeflowMcpServer` | 服务工厂 | 按角色给登记器传可见清单和调用守卫 |
| G | `src/entrypoints/wakeflow-caller-role-gate.ts#createWakeflowCallerRoleGate` | 调用守卫 | 生成逐次检查工具归属的函数 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |
| R | `src/kernel/tool-registry.ts#publicToolDefinition` | 公开定义 | 从工具提取标题、说明、请求和注解 |
| U | `src/entrypoints/wakeflow-tool-usage-record.ts#createToolUsageRecorder` | 用量记录器 | 获取宿主、版本与角色，按外层调用记本地行 |
| V | `src/entrypoints/wakeflow-public-mcp-tool.ts#successfulToolResult` | 成功结果 | 结构化值转公共表示，检查大小与隐私 |
| F | `src/entrypoints/wakeflow-public-mcp-tool.ts#failedToolResult` | 错误结果 | 将拒绝或意外错误收敛为错误信封 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0103-01` | M → G | 构造 | 把工作目录和执行根计算函数交给角色守卫工厂 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`，角色拒绝时工具未运行，用量仍有一行 |
| `E-0103-02` | M → B | 登记 | 一次传入工具集合、宿主运行时、过滤清单和调用守卫 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0103-03` | B → R | 筛选后提取 | 循环跳过不可见工具，提取公开定义后只向 SDK 登记请求 Schema | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#publicToolDefinition`，两种校验器生成的目录序列化结果一致 |
| `E-0103-04` | B → U | 循环前创建 | 同一服务的回调共用记录器。结果构造后记录用量，写入结果不改变工具回答 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`，对比正常写入、拒绝和取消的调用 |
| `E-0103-05` | B → V | 成功时包装 | 回调等待 tool.run 返回，规范化为文本，再从文本解析结构化对象 | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#callTool`，成功用例逐字段比较 structuredContent，核对用量行的状态 |
| `E-0103-06` | B → F | 异常时包装 | 授权、工具执行或成功结果封装抛错，回调交给 failedToolResult | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#schemaRefusal`，对比非法字段的路径及结构化拒绝 |

## 请求 Schema 到底由谁执行

1. **公布形状。** `registerWakeflowPublicMcpCatalog` 将请求 Schema 交给 SDK 的 `fromJsonSchema`，同时提供 `WAKEFLOW_PASS_THROUGH_VALIDATOR`。这个校验器原样传入参数。目录仍能公布 Schema，调用方收到的字段错误则由 Wakeflow 生成。
2. **检查权限。** 回调先调用 `authorizeCall`，再尝试解析调用窗口。前者可因工具不属于当前角色而拒绝。后者没有识别出窗口时，执行选项不附带 `caller`。两者使用不同的输入，见[角色解析](../09-public-mcp-host-seams/runtime-call-flow.md)。
3. **准入规划请求。** `src/kernel/command-shell.ts#runCommandShell` 先解析 JSON 并检查大小，调用 `spec.parseRequest`。规划工具由 `src/application/command/demand-append-tool.ts#defineDemandAppendTool` 把这一步接到合同。缺少 `taskPackage` 的请求在打开工作区前就会被拒，验收条目是否真实存在则要读[任务规划](../05-tasking-slice/runtime-call-flow.md)。
4. **核验结果。** 追加工具通过 `contract.admitResult` 校验业务返回值。外壳在工作区上下文中检查公开边界。协议层再检查规范化后的大小、进程边界和最外层对象，文本与结构化内容来自同一份 JSON。

**为什么要再检查一遍？** [快速需求](../10-end-to-end-business-flow/runtime-call-flow.md)在入口组合多个工具的结果。每次内层调用分别通过检查，组合后的总大小仍要在进程出口核对。

### 哪个测试回答哪个问题

- `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog` 捕获 21 个回调。替身检查宿主、取消信号和空写者戳后主动抛错，预期每项都返回 `unexpected`。
- `tests/entrypoints/wakeflow-public-mcp-usage.test.ts#callTool` 的成功用例检查结构化结果保持原值。`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#schemaRefusal` 分别检查格式错误、额外字段和不匹配的输入分支。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从组合根到追加外壳的导入](./file-dependencies.md)
