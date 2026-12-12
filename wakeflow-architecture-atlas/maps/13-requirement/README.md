---
diagramId: "ts-13-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/requirement/service.ts", "src/governance/ledger/requirement-board.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json"]
testPaths: ["tests/capabilities/requirement/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:2d546f0447b132e61a8fe1b15c4621800b8aa17f212fdd52e3d350483cedb2ef"
---

# 账本内容和认领状态分别由谁写

发布先确保不可变记录可读，再创建或复用认领修订，最后处理旧包并刷新看板。

```mermaid
flowchart TB
  accTitle: 账本内容和认领状态分别由谁写
  accDescr: 发布先确保不可变记录可读，再创建或复用认领修订，最后处理旧包并刷新看板。
  subgraph G0["① 入口"]
    C["提交发布"]
    H["续做"]
  end
  subgraph G1["② 处理"]
    R["不可变记录"]
    S["认领状态"]
  end
  subgraph G2["③ 结果"]
    W["处置旧包"]
    I["[视图]索引"]
  end
  C -->|"E-1301-01 核对内容"| R
  C -->|"E-1301-02 上板"| S
  H -->|"E-1301-03 补上板"| S
  C -->|"E-1301-04 取代"| W
  H -->|"E-1301-05 接续"| W
  C -->|"E-1301-06 更新索引"| I
```

### 本图术语说明

activate 使 parked 回到 pending，withdraw 校验当前摘要和状态。认领后为 claimed，完成后为 archived。撤回原因区分被取代、Demand 取消和其他撤回。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/capabilities/requirement/service.ts#applyPublish` | 提交发布 | 顺序确保记录、上板、处理前驱 |
| H | `src/capabilities/requirement/service.ts#recoverPublish` | 续做 | 已有记录据以修复认领与前驱 |
| R | `src/capabilities/requirement/service.ts#ensureRecord` | 不可变记录 | 比相同内容，或逐成员复读后在记录锁内发布 |
| S | `src/capabilities/requirement/service.ts#ensureClaimState` | 认领状态 | 缺席则建初始修订，之后复读 |
| W | `src/capabilities/requirement/service.ts#withdrawSuperseded` | 处置旧包 | 仅撤回 pending 或 parked 的被取代包 |
| I | `src/governance/ledger/requirement-board.ts#refreshRequirementBoardIndexQuietly` | 【视图】索引 | 按认领状态刷新看板文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1301-01` | C → R | 核对内容 | 已有同内容重用，冲突报 record-conflict | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-02` | C → S | 上板 | 初始状态为 pending 或 parked | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-03` | H → S | 补上板 | 需要已有账本记录，只有暂存时重新发原请求 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-04` | C → W | 取代 | 旧包只有未认领或搁置时才用期望来源替换成撤回状态 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-05` | H → W | 接续 | 从已发布记录取得前驱并补做 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-06` | C → I | 更新索引 | 派生页面只作阅读，inspectBoard 从认领与账本取得事实 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |

补充包的并入对象由 `src/governance/ledger/requirement-board.ts#supplementAttachTarget` 读取父包归档指向的 Demand。父包尚未归档时没有可接续对象，撤回后新补充发布在预览阶段被挡住。已有落地记录的重放可返回 current。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

[图谱目录](../README.md) · [需求切片到记录发布器](./file-dependencies.md) · [新记录怎样进入账本](./runtime-call-flow.md) · [确认页何时可以展示正文](./privacy-preview.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [任务规划](../05-tasking-slice/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [内核与命令](../11-kernel/README.md)
