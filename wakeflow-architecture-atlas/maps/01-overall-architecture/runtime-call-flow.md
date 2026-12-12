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
sourcePaths: ["src/entrypoints/wakeflow-caller-role-gate.ts", "src/entrypoints/wakeflow-public-mcp-server.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/entrypoints/wakeflow-tool-usage-record.ts", "src/kernel/tool-registry.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog.test.ts", "tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts", "tests/entrypoints/wakeflow-public-mcp-usage.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:a6db939c47938c0d5f3f1634e61439102d985ca54e9a4f80dc274efbb6fda0eb"
---

# 目录注册与调用回调

服务先装入守卫与工具定义，调用时执行同名工具，成功和失败各自构造响应。

```mermaid
flowchart TB
  accTitle: 目录注册与调用回调
  accDescr: 服务先装入守卫与工具定义，调用时执行同名工具，成功和失败各自构造响应。
    M["服务工厂"]
    G["调用守卫"]
    B["协议适配"]
    R["公开定义"]
    U["用量记录器"]
    V["成功结果"]
    F["错误结果"]
  M -->|"E-0103-01 构造"| G
  M -->|"E-0103-02 调用"| B
  B -->|"E-0103-03 提取"| R
  B -->|"E-0103-04 创建"| U
  B -->|"E-0103-05 包装"| V
  B -->|"E-0103-06 捕获"| F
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
| `E-0103-01` | M → G | 构造 | 以服务工作目录和窗口执行根创建 authorizeCall | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`，通过外层调用比较成功、角色拒绝及意外错误的记录行 |
| `E-0103-02` | M → B | 调用 | 把守卫作为选项交给一次注册 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0103-03` | B → R | 提取 | 每个可见工具取一次 publicToolDefinition，SDK 只接请求 Schema | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts#WAKEFLOW_PUBLIC_TOOLS`，检查唯一名称、成对 Schema 与目录顺序 |
| `E-0103-04` | B → U | 创建 | 注册循环外创建一次，回调在返回前调用 record | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-usage.test.ts#usageLines`，通过外层调用比较成功、角色拒绝及意外错误的记录行 |
| `E-0103-05` | B → V | 包装 | 授权后解析调用者，等待 tool.run 再封装结果 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0103-06` | B → F | 捕获 | 授权、工具或封装失败走 failedToolResult | 间接覆盖：`tests/entrypoints/wakeflow-public-mcp-request-admission.test.ts#schemaRefusal`，通过 SDK 检查不合合同请求的拒绝信封 |

以规划为例，请求至少给 root、demandId、idempotencyKey 和 taskPackage。工具合同校验输入，结果含事件、提交、状态摘要、任务包投影及 next。SDK 登记时不附结果 Schema。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从组合根到追加外壳的导入](./file-dependencies.md)
