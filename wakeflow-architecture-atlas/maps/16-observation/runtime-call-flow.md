---
diagramId: "ts-16-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/observation/decide.ts", "src/capabilities/observation/service.ts", "src/governance/demand/demand-verify-gates.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json"]
testPaths: ["tests/capabilities/observation/decide.test.ts", "tests/capabilities/observation/detached.test.ts", "tests/capabilities/observation/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6f9ddee91b09c3838565afb7cf5469739ff6dd83822db8bd7e2813ab119d1cf8"
---

# 哪些检查共同决定 verify 的结果

正常工作区有十六个门，退役工作区单列终态门。ok 只在门非空且全部通过时成立。

```mermaid
flowchart TB
  accTitle: 哪些检查共同决定 verify 的结果
  accDescr: 正常工作区有十六个门，退役工作区单列终态门。
    V["核验"]
    D["逐项读取"]
    E["需求核验"]
    G["工作区门"]
    U["汇总"]
  V -->|"E-1603-01 逐个读取"| D
  D -->|"E-1603-02 评价"| E
  V -->|"E-1603-03 汇集"| G
  V -->|"E-1603-04 计数"| U
```

### 本图术语说明

门名决定排序。observationDigest 对门名称、状态和原因码计算，不是工作区全部字节的摘要。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| V | `src/capabilities/observation/service.ts#assembleVerify` | 核验 | 读取活动 Demand 并汇总门 |
| D | `src/capabilities/observation/service.ts#readDemandForVerify` | 逐项读取 | 检查写者、活动根和认领 |
| E | `src/governance/demand/demand-verify-gates.ts#evaluateVerifyGates` | 需求核验 | 核对需求覆盖、账本、证据等 |
| G | `src/capabilities/observation/decide.ts#deriveWorkspaceGates` | 工作区门 | 按事实生成并按名称排序 |
| U | `src/capabilities/observation/decide.ts#summarizeGates` | 汇总 | 计 pass、fail、unavailable |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1603-01` | V → D | 逐个读取 | 为每个活动 Demand 建立读取结果 | 间接覆盖：`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`，通过核验检查 hook 损坏、需求门和 unavailable |
| `E-1603-02` | D → E | 评价 | 核对写者和认领后，以加载的权威计算逐需求报告 | 间接覆盖：`tests/capabilities/observation/service.test.ts#VERIFY_TOOL`，通过核验检查 hook 损坏、需求门和 unavailable |
| `E-1603-03` | V → G | 汇集 | 使用 gateFacts，并结合可恢复操作标注修复入口 | `tests/capabilities/observation/decide.test.ts#deriveWorkspaceGates`，对照十六门名称、排序和故障分类 |
| `E-1603-04` | V → U | 计数 | 不可用单计，也会阻止 ok；repairsApplied 恒为 false | `tests/capabilities/observation/decide.test.ts#summarizeGates`，验证空集合及混合结论 |

| 分组 | 正常工作区的门 |
| --- | --- |
| 布局与账本 | config-authority、local-layout、ledger-layout、board-consistency |
| 运行事实 | demand-root-audit、append-candidates-clear、evidence-integrity、work-claims |
| 宿主与位置 | host-hook-channel、host-settings-assets、window-identity、pod-execution-location |
| 页面与版本 | active-projection、window-runtime-projection、runtime-artifact、artifact-older-than-stream |

维护保留工作区时先指维护。域不可读时依赖该域的核验不能从空列表推定通过。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

退役工作区只保留 config-authority，下一步无负责人。见 `tests/capabilities/observation/detached.test.ts#VERIFY_TOOL`。

[图谱目录](../README.md) · [本专题](./README.md) · [读工具与共享观察的导入](./file-dependencies.md)
