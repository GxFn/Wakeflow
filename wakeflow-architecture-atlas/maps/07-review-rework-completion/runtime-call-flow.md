---
diagramId: "ts-07-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/result-review/prompt.ts", "src/capabilities/result-review/service.ts", "src/governance/result/target-result-callback.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json"]
testPaths: ["tests/capabilities/result-review/service-import-and-callback.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:415584c4a10b657238f53ef04331cf447a1125472fc211c37d003d42417f9d7a"
---

# 从报告构造控制窗口回调

回调目标由当前 Demand 的 Pod 选定，回调身份派生自结果身份。

```mermaid
flowchart TB
  accTitle: 从报告构造控制窗口回调
  accDescr: 回调目标由当前 Demand 的 Pod 选定，回调身份派生自结果身份。
    A["导入报告"]
    B["签发回调"]
    C["回调提示"]
    D["[计划]回调记录"]
  A -->|"E-0703-01 请求签发"| B
  B -->|"E-0703-02 渲染"| C
  B -->|"E-0703-03 冻结"| D
```

### 本图术语说明

报告摘要是目标的陈述。回调中的文本由渲染器引用和裁剪，动作信息由服务提供，目标不能借报告更改回调地址。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/result-review/service.ts#decideImport` | 导入报告 | 复验投递、围栏、证据和已报提交 |
| B | `src/capabilities/result-review/service.ts#issueCallback` | 签发回调 | 取本 Pod 的 Controller 窗口并固定绑定 |
| C | `src/capabilities/result-review/prompt.ts#renderWakeControllerPrompt` | 回调提示 | 以受限摘要和身份渲染唤醒消息 |
| D | `src/governance/result/target-result-callback.ts#createTargetResultCallbackRecord` | 【计划】回调记录 | 生成首代提示摘要与回调身份 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0703-01` | A → B | 请求签发 | 以当前预期修订加一和已构造的结果传入 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0703-02` | B → C | 渲染 | 把目标摘要、结果陈述、分支、提交与下一步工具写进提示 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |
| `E-0703-03` | B → D | 冻结 | 传入控制窗口绑定与提示，生成可持久化记录 | 间接覆盖：`tests/capabilities/result-review/service-import-and-callback.test.ts#importFixtureImplementationResult`，通过导入夹具对照旧代围栏、幂等与评审前取代 |

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md)
