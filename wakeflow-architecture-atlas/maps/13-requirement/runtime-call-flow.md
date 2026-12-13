---
diagramId: "ts-13-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/requirement/service.ts", "src/governance/ledger/ledger-authority-store.ts", "src/governance/ledger/ledger-record-publisher.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json"]
testPaths: ["tests/capabilities/requirement/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:c1d3d3eedd53e28f6c58189339e5182883b97d500757e92d55b6cf2eabc743c0"
---

# 新记录怎样进入账本

同一份需求可以有三种不同的读取对象。账本保存已确认的原文和元数据，看板状态记录能否认领，索引页方便浏览。下面先追踪账本记录的发布，再看中断后能补哪几步。

```mermaid
flowchart TB
  accTitle: 新记录怎样进入账本
  accDescr: 应用时重新读取成员并比较逐份摘要，然后在记录锁内将文档树交给发布器。
    C["提交发布"]
    R["不可变记录"]
    L["账本写入"]
    M["[权威]记录树"]
  C -->|"E-1303-01 确保记录"| R
  R -->|"E-1303-02 持锁写入"| L
  L -->|"E-1303-03 发布"| M
```

### 本图术语说明

记录引用每个成员摘要。发布后的确认文字和计划摘要承担不同职责，界面显示的效果文本不写进账本。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/capabilities/requirement/service.ts#applyPublish` | 提交发布 | 顺序确保记录、上板、处理前驱 |
| R | `src/capabilities/requirement/service.ts#ensureRecord` | 不可变记录 | 比相同内容，或逐成员复读后在记录锁内发布 |
| L | `src/governance/ledger/ledger-authority-store.ts#LedgerAuthorityStore.publish` | 账本写入 | 接收记录与文档字节 |
| M | `src/governance/ledger/ledger-record-publisher.ts#publishLedgerAuthorityRecord` | 【权威】记录树 | 核对已有最终树或发布并读回 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1303-01` | C → R | 确保记录 | 先查已有记录，新写时调用 memberBytes | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1303-02` | R → L | 持锁写入 | 逐成员核对后以 ledger-record 锁串行对同一暂存区的访问 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1303-03` | L → M | 发布 | 最终位置存在则读回精确内容，否则结算或重建暂存、发布再读回 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |

## 相同内容、相同计划、相同文件分别怎么比

| 所在分支 | 比较对象 | 不一致时 |
| --- | --- | --- |
| 应用前重算计划 | 计划摘要。替代旧包时，计划包含对旧包的处置 | 预览后处置改变，原摘要不能通过 |
| 同标识记录已存在 | `contentDigest` 排除记录自身的 `recordedAt` 后计算内容摘要 | 内容不同是 `record-conflict`，相同则沿用已有记录 |
| 首次写记录 | `memberBytes` 重读草稿，按路径找到计划中的声明并比较每个成员摘要 | 成员无声明或摘要不符时报 `plan-drift`，随后才轮到记录锁和发布器 |

`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL` 对照同内容再次发布、旧包在两次调用之间改变状态以及并发发布。判定同内容的代码见 `src/capabilities/requirement/service.ts#contentDigest`。

## 已有记录，为什么还要恢复

`applyPublish` 写入或复用记录后，先确保新包的看板状态存在，再处理它替代的前驱。只有仍为 `pending` 或 `parked` 的前驱会被撤回。最后刷新索引并返回当前待办计数。

`src/capabilities/requirement/service.ts#recoverPublish` 从正式账本记录开始，能补看板状态、前驱处置与索引。只有暂存、还没有正式记录时，恢复会报告 `record-absent`。对应的测试用相同发布请求重新进入发布器，核对已有暂存后完成发布。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [需求切片到记录发布器](./file-dependencies.md)
