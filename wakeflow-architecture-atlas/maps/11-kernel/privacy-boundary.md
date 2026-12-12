---
diagramId: "ts-11-privacy-boundary"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/requirement/decide.ts", "src/capabilities/result-review/decide.ts", "src/governance/evidence-publication/managed-evidence-capture-planning-service.ts", "src/kernel/privacy-scan.ts", "src/kernel/redaction.ts"]
schemaPaths: []
testPaths: ["tests/kernel/privacy-scan.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6204b859bfaa12dac5279c26232230aef456e88a9a921299eaa80f78db258af7"
---

# 凭证扫描怎样保留原文位置

扫描器检查原文和逐层剥离终端格式后的文本。路径与普通 UUID 不属于凭证命中。

```mermaid
flowchart TB
  accTitle: 凭证扫描怎样保留原文位置
  accDescr: 扫描器检查原文和逐层剥离终端格式后的文本。
    X["凭证检查"]
    Y["文本扫描"]
    Z["格式剥离"]
    J["原文定位"]
  X -->|"E-1106-01 取发现"| Y
  Y -->|"E-1106-02 去格式"| Z
  Y -->|"E-1106-03 还原位置"| J
```

### 本图术语说明

CSI 是终端控制序列。opaque 表示仍含非文本控制字符，不能抹去已找到的凭证。结果列类别、行、列和长度。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| X | `src/kernel/privacy-scan.ts#scanPrivacy` | 凭证检查 | 只返回命中列表 |
| Y | `src/kernel/privacy-scan.ts#scanPrivacyText` | 文本扫描 | 同时给出不可透明读取标记和发现 |
| Z | `src/kernel/privacy-scan.ts#withoutCsi` | 格式剥离 | 去除终端控制序列并保留偏移 |
| J | `src/kernel/privacy-scan.ts#originalIndexThrough` | 原文定位 | 将多层位置映回输入 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1106-01` | X → Y | 取发现 | 去掉 opaque 字段只取 findings | `tests/kernel/privacy-scan.test.ts#scanPrivacyText`，对照嵌套格式、未知控制及原文偏移 |
| `E-1106-02` | Y → Z | 去格式 | 每轮剥离后重新扫描，最多三十二轮 | `tests/kernel/privacy-scan.test.ts#scanPrivacyText`，对照嵌套格式、未知控制及原文偏移 |
| `E-1106-03` | Y → J | 还原位置 | 将起止偏移逐层反推，同类同起点保留最长命中 | `tests/kernel/privacy-scan.test.ts#scanPrivacyText`，对照嵌套格式、未知控制及原文偏移 |

报告和需求文本检查凭证，证据规划还消费 opaque。公共结果中的私有路径由脱敏边界另行检查。

[图谱目录](../README.md) · [本专题](./README.md) · [外壳与作用域导入](./file-dependencies.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md)
