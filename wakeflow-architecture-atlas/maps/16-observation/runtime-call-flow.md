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

`wakeflow_verify` 顶层的 `ok` 只汇总工作区检查。指定 `demandId` 时，响应另外附上这个需求的核验结果。读到空的检查列表时，需要先区分它属于哪一层。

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

正常工作区的十六个门按名称排序。通过、失败和不可观察分开计数。门集合非空且全部通过才有 `ok = true`。顶层 `observationDigest` 的输入是固定种类名和每一门的名称、状态、原因码，读取时刻、修复说明与单独附带的需求段不在这个摘要内。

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

## 为什么看到 current 却没有检查结果

| 指定需求后的事实 | `demand` 字段或调用结果 |
| --- | --- |
| 未指定需求 | `null`，顶层仍有工作区结果 |
| 活动集合包含它，有可读的核验报告 | `current`，带该需求自己的检查与摘要 |
| 活动集合包含它，但这轮没有读出报告 | 仍为 `current`，`gates` 为空，`observationDigest` 为 `null` |
| 已看全活动集合且不在其中 | 再查最近归档，找到为 `archived`，没有为 `unknown`。二者均无需求检查和摘要 |
| 没找到它且活动集合不可用 | 拒绝为 `demands-unavailable`，不能据此推断需求不存在 |

`src/capabilities/observation/service.ts#verifyDemandSection` 先检查集合的可读性，只有排除活动身份后才查归档。对应 `tests/capabilities/observation/service.test.ts#VERIFY_TOOL` 的活动但不可读、活动集合不可用、已归档三组断言。

同一文件的 `computeGatesDigest` 只覆盖工作区检查。返回的 `repairsApplied` 恒为假。即使每一门都通过，某个没有足够运行证据的窗口仍可显示 `unverified`，详见[运行身份](runtime-evidence.md)。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-verify-result.schema.json`

退役工作区只保留 config-authority，下一步无负责人。见 `tests/capabilities/observation/detached.test.ts#VERIFY_TOOL`。

[图谱目录](../README.md) · [本专题](./README.md) · [读工具与共享观察的导入](./file-dependencies.md)
