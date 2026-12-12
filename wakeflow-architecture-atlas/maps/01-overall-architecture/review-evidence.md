---
diagramId: "ts-01-review-evidence"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/tasking/tool.ts", "src/entrypoints/wakeflow-public-mcp-catalog.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts"]
refreshTriggers: ["tooling/architecture/layer-map.cjs", ".dependency-cruiser.cjs", "src/contracts/vocabulary/wakeflow-tool-names.ts"]
sourceFingerprint: "sha256:64a562b324cb580afcf8eb092cf63b40495bf5ad0889ca838bb1ac3f4ad30243"
---

# 证据怎样限定结论

目录测试核对名字与顺序，替身测试核对运行时传递。二者的断言范围不同。

```mermaid
flowchart TB
  accTitle: 证据怎样限定结论
  accDescr: 目录测试核对名字与顺序，替身测试核对运行时传递。
    L["工具目录"]
    B["协议适配"]
    P["规划工具"]
  L -->|"E-0104-01 检查绑定"| B
  L -->|"E-0104-02 另验实际规划"| P
```

### 本图术语说明

替身是测试提供的 run 实现。下游是否追加取决于真实合同和命令，见 05。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| L | `src/entrypoints/wakeflow-public-mcp-catalog.ts#WAKEFLOW_PUBLIC_TOOLS` | 工具目录 | 将具名工具按登记顺序冻结为数组 |
| B | `src/entrypoints/wakeflow-public-mcp-tool.ts#registerWakeflowPublicMcpCatalog` | 协议适配 | 把请求交工具，把返回值包装为协议结果 |
| P | `src/capabilities/tasking/tool.ts#PLAN_TARGET_TASK_TOOL` | 规划工具 | 合同与规格共同生成一次追加入口 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0104-01` | L → B | 检查绑定 | 测试逐项捕获 registerTool 并驱动替身 | `tests/entrypoints/wakeflow-public-mcp-catalog-binding.test.ts#registerWakeflowPublicMcpCatalog`，捕获登记回调并核对同名替身收到的运行时、信号与写者戳 |
| `E-0104-02` | L → P | 另验实际规划 | 规划夹具针对提交与重放，目录替身没有执行追加 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，经规划夹具检查首次提交与同键重放 |

本次只阅读根测试。两个宿主的登录、会话效果、插件安装与远端运行均未验证，缺少本轮执行记录。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-task-planning-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [从组合根到追加外壳的导入](./file-dependencies.md) · [目录注册与调用回调](./runtime-call-flow.md)
