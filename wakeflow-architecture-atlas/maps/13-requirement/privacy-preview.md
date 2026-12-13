---
diagramId: "ts-13-privacy-preview"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/requirement/decide.ts", "src/capabilities/requirement/service.ts", "src/kernel/publication-transaction.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json"]
testPaths: ["tests/capabilities/requirement/decide.test.ts", "tests/capabilities/requirement/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:959c960321c5f3296d7a1ad5a65354910bb1b7fe58e2618b671bbf443c1f6edc"
---

# 确认页何时可以展示正文

隐私命中独立于有限的阻塞项列表，即使原因被截断，整份预览摘要仍会隐藏。

```mermaid
flowchart TB
  accTitle: 确认页何时可以展示正文
  accDescr: 隐私命中独立于有限的阻塞项列表，即使原因被截断，整份预览摘要仍会隐藏。
    P["[计划]发布预览"]
    A["文档分析"]
    F["[视图]预期处置"]
    B["预览上限"]
    D["发布条件"]
  P -->|"E-1304-01 分析"| A
  P -->|"E-1304-02 说明效果"| F
  P -->|"E-1304-03 限长"| B
  P -->|"E-1304-04 评估"| D
```

### 本图术语说明

公开阻塞原因至多六十四项。摘要缺失不等于未确认，confirmationMissing 直接读确认时间与确认章节。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| P | `src/capabilities/requirement/service.ts#planPublish` | 【计划】发布预览 | 核对来源窗口、文档、前驱与父包 |
| A | `src/capabilities/requirement/decide.ts#analyzePackageDocuments` | 文档分析 | 解析章节、确认摘要与凭证位置 |
| F | `src/capabilities/requirement/decide.ts#derivePublicationEffects` | 【视图】预期处置 | 投影取代、补充和搁置的影响 |
| B | `src/capabilities/requirement/decide.ts#boundSummarySections` | 预览上限 | 按码点核对章节和合计长度 |
| D | `src/capabilities/requirement/decide.ts#derivePublishAssessment` | 发布条件 | 合并类型、确认、隐私与引用阻塞 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1304-01` | P → A | 分析 | 检查标题与文档，从章节计算确认摘要 | `tests/capabilities/requirement/decide.test.ts#analyzePackageDocuments`，对照中英文标题、缺章、可选默认与假设 |
| `E-1304-02` | P → F | 说明效果 | 按前驱与父包状态生成取代、补充、搁置的本地化说明 | `tests/capabilities/requirement/decide.test.ts#derivePublicationEffects`，对比父包不同状态与两种语言 |
| `E-1304-03` | P → B | 限长 | 每节至多一万二千码点，合计二万四千，计入测试摘要和新发布效果 | `tests/capabilities/requirement/decide.test.ts#boundSummarySections`，检查单节截断和合计超限 |
| `E-1304-04` | P → D | 评估 | 独立保存 privacyHit，额外检查测试摘要与搁置触发文字 | `tests/capabilities/requirement/decide.test.ts#derivePublishAssessment`，覆盖缺少确认、隐私、父包与类型阻塞 |

效果文案不参与计划，前驱处置参与。预览与应用之间若需撤回的前驱处置改变，应用报 plan-drift。同一次已落地发布重放时，变化后的效果文案不再加入长度判断。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

隐私阻塞独立于截断的断言在 `tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`。对正文或头部里的命中，预览均隐藏整份摘要。默认与假设、可由控制者直接决定的事项是可选章节，分别编号 da-N 和 cd-N。

[图谱目录](../README.md) · [本专题](./README.md) · [需求切片到记录发布器](./file-dependencies.md) · [新记录怎样进入账本](./runtime-call-flow.md)
