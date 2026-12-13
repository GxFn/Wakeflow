---
diagramId: "ts-13-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/lifecycle.ts", "src/capabilities/observation/decide.ts", "src/capabilities/requirement/service.ts", "src/governance/demand/demand-acceptance-coverage.ts", "src/governance/ledger/requirement-board.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json", "src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/ledger/requirement-record.schema.json"]
testPaths: ["tests/capabilities/demand/service.test.ts", "tests/capabilities/observation/status-supplement-pod-unknown.test.ts", "tests/capabilities/requirement/service.test.ts", "tests/governance/ledger/requirement-board.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d8138f8181b2f0e4e61fcf670418fc6408902cb917b90eff0b87e4cbdcc65573"
---

# 需求原文不能改，看板为什么能更新

用户确认的是一组文档。控制窗口要不断更新的是**这组文档正在由谁处理**。把二者分开后，认领、搁置解除和归档都能改变进度，同时保留当时确认的版本。

| 对象 | 保存什么 | 谁会用到 |
| --- | --- | --- |
| 需求包 | `requirement.md` 中的目标、限制、验收要求，以及 `landing.md` 中的实现范围与测试安排 | 规划时引用原文条目，完成时检查覆盖 |
| 认领状态 | 当前阶段、修订号、上一份状态摘要以及适用的认领或归档信息 | 开始工作、完成、取消或续接时检查是否还能转移 |
| 看板索引 | 由认领状态生成的可读列表 | 供人浏览和定位，不能通过改索引来认领 |

## 发布中断后怎样补齐

先发布记录，再把它放上看板。已经有匹配记录时可以补建认领状态。只有临时文件时，恢复入口没有足够事实建立一条正式记录。

```mermaid
flowchart TB
  accTitle: 需求原文不能改，看板为什么能更新
  accDescr: 发布先确保不可变记录可读，再创建或复用认领修订，最后处理旧包并刷新看板。
  subgraph G0["① 开始或恢复发布"]
    C["提交发布"]
    H["从已有记录恢复"]
  end
  subgraph G1["② 核对原文与认领"]
    R["不可变记录"]
    S["认领状态"]
  end
  subgraph G2["③ 处理前驱和索引"]
    W["处置旧包"]
    I["[视图]索引"]
  end
  C -->|"E-1301-01 核对内容"| R
  C -->|"E-1301-02 上板"| S
  H -->|"E-1301-03 补建认领状态"| S
  C -->|"E-1301-04 取代"| W
  H -->|"E-1301-05 接续"| W
  C -->|"E-1301-06 更新索引"| I
```

### 本图术语说明

activate 使 parked 回到 pending，withdraw 校验当前摘要和状态。认领后为 claimed，完成后为 archived。撤回原因区分被取代、Demand 取消和其他撤回。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/capabilities/requirement/service.ts#applyPublish` | 提交发布 | 顺序确保记录、上板、处理前驱 |
| H | `src/capabilities/requirement/service.ts#recoverPublish` | 从已有记录恢复 | 已有记录据以修复认领与前驱 |
| R | `src/capabilities/requirement/service.ts#ensureRecord` | 不可变记录 | 比相同内容，或逐成员复读后在记录锁内发布 |
| S | `src/capabilities/requirement/service.ts#ensureClaimState` | 认领状态 | 缺席则建初始修订，之后复读 |
| W | `src/capabilities/requirement/service.ts#withdrawSuperseded` | 处置旧包 | 仅撤回 pending 或 parked 的被取代包 |
| I | `src/governance/ledger/requirement-board.ts#refreshRequirementBoardIndexQuietly` | 【视图】索引 | 按认领状态刷新看板文件 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1301-01` | C → R | 核对内容 | 已有同内容重用，冲突报 record-conflict | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-02` | C → S | 上板 | 初始状态为 pending 或 parked | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-03` | H → S | 补建认领状态 | 需要已有账本记录，只有暂存时重新发原请求 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-04` | C → W | 取代 | 旧包只有未认领或搁置时才用期望来源替换成撤回状态 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-05` | H → W | 接续 | 从已发布记录取得前驱并补做 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |
| `E-1301-06` | C → I | 更新索引 | 派生页面只作阅读，inspectBoard 从认领与账本取得事实 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，从发布入口对照缺确认、应用、重放与中断恢复 |

补充包的并入对象由 `src/governance/ledger/requirement-board.ts#supplementAttachTarget` 读取父包归档指向的 Demand。父包尚未归档时没有可接续对象，撤回后新补充发布在预览阶段被挡住。已有落地记录的重放可返回 current。

## 同一包的认领状态如何变化

认领每次推进修订并引用上一状态摘要，归档后只允许原 Demand 再认领。

```mermaid
stateDiagram-v2
  accTitle: 同一包的认领状态如何变化
  accDescr: 需求包可以在发布时搁置或等待认领。完成后可由同一项工作重新认领。撤回和归档含义不同。
  direction LR
  state "已搁置" as BA
  state "待认领" as BB
  state "已认领" as BC
  state "已归档" as BD
  state "已撤回" as BE
  BA --> BB: E-1351-01 激活
  BB --> BC: E-1351-02 认领
  BC --> BD: E-1351-03 完成
  BD --> BC: E-1351-04 续接
  BA --> BE: E-1351-05 撤回
  BB --> BE: E-1351-06 撤回
  BC --> BE: E-1351-07 取消
```

### 本图术语说明

这是看板修订的状态转换。不可变需求记录保持发布时的内容，状态文件由调用者用比较并交换提交。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| BA | `src/governance/ledger/requirement-board.ts#activateRequirementClaim` | 已搁置 | parked 保留触发条件 |
| BB | `src/governance/ledger/requirement-board.ts#createRequirementClaimState` | 待认领 | pending 没有当前认领 |
| BC | `src/governance/ledger/requirement-board.ts#claimRequirementPackage` | 已认领 | claimed 绑定 Demand |
| BD | `src/governance/ledger/requirement-board.ts#archiveRequirementClaim` | 已归档 | archived 保存归档引用 |
| BE | `src/governance/ledger/requirement-board.ts#withdrawRequirementClaim` | 已撤回 | withdrawn 留下原因和时间 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1351-01` | BA → BB | 激活 | 触发条件清空 | `tests/governance/ledger/requirement-board.test.ts#activateRequirementClaim`，仅搁置包能激活 |
| `E-1351-02` | BB → BC | 认领 | 新状态包含 Demand 与认领时刻 | `tests/governance/ledger/requirement-board.test.ts#claimRequirementPackage`，比对前驱摘要和重复认领拒绝 |
| `E-1351-03` | BC → BD | 完成 | 写入 archive | `tests/governance/ledger/requirement-board.test.ts#archiveRequirementClaim`，归档引用沿用认领对象 |
| `E-1351-04` | BD → BC | 续接 | reclaimRequirementPackage 比对归档中的原 Demand | 间接覆盖：`tests/capabilities/demand/service.test.ts#readRequirementClaimState`，经完成、续接与取消观察认领对象 |
| `E-1351-05` | BA → BE | 撤回 | 同时清空搁置条件 | `tests/governance/ledger/requirement-board.test.ts#withdrawRequirementClaim`，验证撤回清除搁置事实 |
| `E-1351-06` | BB → BE | 撤回 | 取代时旧包转为撤回 | 间接覆盖：`tests/capabilities/requirement/service.test.ts#PUBLISH_REQUIREMENT_TOOL`，验证取代、撤回与摘要漂移 |
| `E-1351-07` | BC → BE | 取消 | 由 Demand 取消路径处理 | 间接覆盖：`tests/capabilities/demand/service.test.ts#readRequirementClaimState`，经完成、续接与取消观察认领对象 |

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`
- `src/contracts/schemas/governance/ledger/requirement-record.schema.json`

## 新增要求时如何区分替代和补充

替代包明确指向旧包，只有还在等待或搁置的旧包才随替代撤回。补充包要并入原工作，父需求归档后才能得知应续接的 Demand。父包撤回、新补充无法接入时，状态读取会列出设计窗口的处理步骤。

[确认摘要与隐私](privacy-preview.md) · [成员如何发布到账本](runtime-call-flow.md) · [认领怎样建立一条历史](../04-governance-event-sourcing/README.md)

[图谱目录](../README.md) · [需求切片到记录发布器](./file-dependencies.md) · [新记录怎样进入账本](./runtime-call-flow.md) · [确认页何时可以展示正文](./privacy-preview.md) · [事件与权威](../04-governance-event-sourcing/README.md) · [任务规划](../05-tasking-slice/README.md) · [业务接力](../10-end-to-end-business-flow/README.md) · [内核与命令](../11-kernel/README.md)
