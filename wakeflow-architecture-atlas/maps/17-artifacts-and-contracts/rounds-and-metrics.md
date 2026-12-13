---
diagramId: "ts-17-rounds-and-metrics"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/live/round-catalog.ts", "tooling/live/round-check.ts", "tooling/live/round-facts.ts", "tooling/live/round-mark.ts", "tooling/live/round-predicates.ts", "tooling/metrics/next-adherence.ts", "tooling/metrics/usage-metrics.ts"]
schemaPaths: []
testPaths: ["tests/tooling/live/round-check.test.ts", "tests/tooling/live/round-definitions.test.ts", "tests/tooling/metrics/archive-metrics.test.ts", "tests/tooling/metrics/usage-metrics.test.ts"]
refreshTriggers: ["tooling/live/rounds/*.ts", "tests/tooling/live/round-definitions.test.ts"]
sourceFingerprint: "sha256:983df4960ab9683ab9662a44cb8cd5955d38c743b26790fd89dffcff2536a08e"
---

# 现场判定与下一步度量

现场检查按标记分段判定。下一步度量以归档中的相邻提交为界，单独比较曾展示的动作与路线重放。

```mermaid
flowchart TB
  accTitle: 现场判定与下一步度量
  accDescr: 现场检查按标记分段判定。
    AX["现场判定"]
    AY["汇集事实"]
    AZ["逐行核对"]
    BA["评估断言"]
    BB["本机用量"]
    BC["下一步度量"]
    BD["重放路线"]
  AX -->|"E-1711-01 读取"| AY
  AY -->|"E-1711-02 解析"| BB
  AX -->|"E-1711-03 逐行"| AZ
  AZ -->|"E-1711-04 执行断言"| BA
  BC -->|"E-1711-05 选择用量"| BB
  BC -->|"E-1711-06 比较"| BD
```

### 本图术语说明

行结论包括 passed、attested、failed、not-observed。任一行失败整轮失败，未失败但有未观察的行则 incomplete。报告通过只说明指定行。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| AX | `tooling/live/round-check.ts#checkLiveRound` | 现场判定 | 用制品运行时读取标记区间事实，写判定回执 |
| AY | `tooling/live/round-facts.ts#readCheckFacts` | 汇集事实 | 读取观察、绑定、认领、归档和本机用量 |
| AZ | `tooling/live/round-check.ts#judgeRows` | 逐行核对 | 读分段、断言及驱动者答复 |
| BA | `tooling/live/round-predicates.ts#evaluateAssertion` | 评估断言 | 依据各类读操作区分失败与未观察 |
| BB | `tooling/metrics/usage-metrics.ts#readUsageFiles` | 本机用量 | 逐行解析允许的调用字段 |
| BC | `tooling/metrics/next-adherence.ts#measureNextAdherence` | 下一步度量 | 读归档与可选的用量记录 |
| BD | `tooling/metrics/next-adherence.ts#replayDemand` | 重放路线 | 对照相邻提交间显示的下一步与重放值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1711-01` | AX → AY | 读取 | 根据标记和选定制品打开工作区事实 | `tests/tooling/live/round-check.test.ts#checkLiveRound`，对照分段、缺少记录与判定回执 |
| `E-1711-02` | AY → BB | 解析 | 读取本机已记录的调用，坏行单计 | `tests/tooling/metrics/usage-metrics.test.ts#readUsageFiles`，读取两个宿主、多个版本及坏行 |
| `E-1711-03` | AX → AZ | 逐行 | 核对标记、分段、驱动者陈述及断言 | `tests/tooling/live/round-check.test.ts#checkLiveRound`，对照分段、缺少记录与判定回执 |
| `E-1711-04` | AZ → BA | 执行断言 | 缺少观察与断言失败分别计入判定 | 间接覆盖：`tests/tooling/live/round-check.test.ts#checkLiveRound`，对照分段、缺少记录与判定回执 |
| `E-1711-05` | BC → BB | 选择用量 | 给出工作区时读可归属该 Demand 的调用 | `tests/tooling/metrics/usage-metrics.test.ts#readUsageFiles`，读取两个宿主、多个版本及坏行 |
| `E-1711-06` | BC → BD | 比较 | 逐归档重放，标明实际显示的前沿与重放的差异 | `tests/tooling/metrics/archive-metrics.test.ts#replayDemand`，测试上次显示的下一步与重放前沿不一致 |

1.4.12 目录包括 tmux、走查、桌面三轮。`tests/tooling/live/round-definitions.test.ts#LIVE_ROUNDS` 检查每行的分类、槽位和唯一性。用量读取还用于 `tooling/metrics/usage-metrics.ts#measureUsage`。度量仅在有合格调用行时把下一步归为已展示，其他情形用重放值。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
