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
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json"]
testPaths: ["tests/capabilities/result-review/reported-commit-evidence.test.ts", "tests/capabilities/result-review/service-import-and-callback.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:54e312a6a63947cd9ea9a2ebe1d5ccc6b935aff13739f863f83e7b88141f711e"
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

## 导入提交前后，哪些失败会阻止报告入账

| 时点 | 检查或效果 | 实际结果 |
| --- | --- | --- |
| 追加前 | `assertReportedCommitsKnown` 检查报告中列出的 Git 对象 | 明确缺失或不是提交对象时拒绝。仓库不可观察时允许导入，在评审中保留未核实状态 |
| 组装事件 | `decideImport` 固定结果、回调、证据解析收据与会话提示观察 | 回调许可随结果一起保存。控制窗口是否收到靠后续观察证明 |
| 追加后 | 释放仍属于这份报告的围栏，`settleImport` 尝试登记提交证据 | 每次最多处理前八条，每条单独取证据发布锁。单条失败计数后继续，取消信号另行上抛 |
| 生成答复 | 如果新增了证据，重读当前聚合，然后生成回调提示文件 | 导入回执取原提交，`next` 可以看到刚补入的证据。重放前还会核对控制窗口绑定是否仍一致 |

`commitRecording` 区分本次登记、已登记、无法观察、受阻、失败和未尝试。次数上限只限自动登记，追加前对所报提交的存在性检查仍遍历整份清单。见 `src/capabilities/result-review/service.ts#recordReportedCommitEvidence`、`src/capabilities/result-review/service.ts#settleImport`、`src/capabilities/result-review/service.ts#replayImport`。测试 `tests/capabilities/result-review/reported-commit-evidence.test.ts#importReport` 覆盖明确缺失、仓库不可观察、单条失败继续与超出八条。

## 合同定位

- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [报告与收尾分别依赖什么](./file-dependencies.md)
