---
diagramId: "ts-04-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/service.ts", "src/governance/demand/publication/demand-active-guard.ts", "src/governance/demand/publication/demand-event-sourcing-publication-package.ts", "src/governance/demand/publication/demand-event-sourcing-publication-service.ts", "src/governance/demand/publication/demand-event-sourcing-publication-stage.ts"]
schemaPaths: ["src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/demand/demand-authority.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-publication-transaction.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json"]
testPaths: ["tests/capabilities/demand/creation-stage-residue.test.ts", "tests/capabilities/requirement/service.test.ts", "tests/governance/demand/demand-event-sourcing-publication-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6692f6bb4a62d2efdd200cedd1b023ff1837890b9877d5bbe313bc21f90d0ce8"
---

# 认领需求时，哪份记录算数

用户确认后，账本里有需求原文，看板上有一条待认领记录。控制窗口开始工作时，还要建立 **Demand 的活动目录**，其中保存工作身份、引用的需求版本以及第一批事件。

目录和看板要分别写入。两次写入中间如果进程退出，另一窗口怎样知道这个 Pod 已经有人在用？**创建标记保存了这次发布的原计划，认领结束前一直能被找到。**

## 从第一次提交到看板认领

图中的“根”是本次工作的目录。先建立带标记的目录，再比较并更新需求包的认领状态。只有认领匹配，才能移除创建标记并读回两端。

```mermaid
flowchart TB
  accTitle: 认领需求时，哪份记录算数
  accDescr: 先发布带标记的 Demand 根，再让需求包指向该 Demand，最后移除匹配标记并读回两端。
  subgraph G0["① 检查请求"]
    A["请求认领"]
    P["检查包与占用"]
  end
  subgraph G1["② 建立活动目录"]
    B["协调两处写入"]
    S["发布带标记的目录"]
  end
  subgraph G2["③ 核对认领"]
    C["[权威]认领"]
    L["核对已发布的工作"]
  end
  A -->|"E-0401-01 请求发布"| P
  P -->|"E-0401-02 确认可建"| B
  B -->|"E-0401-03 先移入目录"| S
  B -->|"E-0401-04 认领"| C
  B -->|"E-0401-05 读回"| L
```

### 本图术语说明

标记携带原计划和首批提交。即使只有标记也占用对应 Pod。无标记的空目录没有提供创建恢复依据。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/demand/service.ts#applyCreateLocked` | 请求认领 | 已选 Pod 和需求包进入首次发布 |
| P | `src/governance/demand/publication/demand-event-sourcing-publication-service.ts#publishDemandFromPackage` | 检查包与占用 | 核对权威与 Pod 占用，在发布锁内查重 |
| B | `src/governance/demand/publication/demand-event-sourcing-publication-service.ts#applyPublication` | 协调两处写入 | 组合暂存、根发布、认领、退休和读回 |
| S | `src/governance/demand/publication/demand-event-sourcing-publication-stage.ts#publishDemandStage` | 发布带标记的目录 | 先移入目录含创建标记、身份、权威和初始提交的树 |
| C | `src/governance/demand/publication/demand-event-sourcing-publication-package.ts#claimPackageForDemandPublication` | 【权威】认领 | 以计划中的前驱绑定需求包 |
| L | `src/governance/demand/publication/demand-event-sourcing-publication-stage.ts#loadFinalDemandPublication` | 核对已发布的工作 | 读取已发布权威和聚合 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0401-01` | A → P | 请求发布 | 能力层持锁入口把预览构造的精确输入传给发布服务 | 间接覆盖：`tests/capabilities/demand/creation-stage-residue.test.ts#CREATE_DEMAND_TOOL`，重发同一创建请求对照暂存和根先移入目录后的恢复 |
| `E-0401-02` | P → B | 确认可建 | 发布锁内先查已完成结果，再核对未完成事务 | `tests/governance/demand/demand-event-sourcing-publication-service.test.ts#publishDemandFromPackage`，从发布 API 核对前驱、同请求续建与 Pod 冲突 |
| `E-0401-03` | B → S | 先移入目录 | 最终根缺席时补齐暂存树并发布，已存在时结算同一根 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#recoverDemandPublication`，在只有标记或认领中断时恢复 |
| `E-0401-04` | B → C | 认领 | 核对标记与原计划后用预期认领状态提交 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#publishDemandFromPackage`，从发布 API 核对前驱、同请求续建与 Pod 冲突 |
| `E-0401-05` | B → L | 读回 | 精确退休标记后加载最终根，再查认领对象 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#recoverDemandPublication`，在只有标记或认领中断时恢复 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-sourcing-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/demand-identity.schema.json`
- `src/contracts/schemas/governance/demand/demand-authority.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

创建恢复还要比较原包是否仍为摘要相同的 pending，或是否已经由本 Demand 认领。两者都不满足时，`src/capabilities/demand/service.ts#abandonUnclaimableCreation` 清理暂存、退休残留根，返回 creation-abandoned。见 `tests/capabilities/requirement/service.test.ts#CREATE_DEMAND_TOOL` 对认领前撤回的断言。

## 之后怎样查进度

后续计划、投递、报告和决定都通过追加记录工作进度。**事件**说明发生过什么，**提交**把一次操作产生的事件一起保存，**聚合状态**是依顺序应用这些事件后得到的业务状态。

- 刚才的调用没有收到响应时，[同键重试](runtime-call-flow.md)先查已经提交的那一批。
- 只想知道当前进度时，可以从[快照和后续提交](state-and-recovery.md)恢复。需要核查整段历史时，从第一批起读。
- 如果中断发生在[证据发布](../14-evidence/runtime-call-flow.md)或[完成归档](../07-review-rework-completion/state-and-recovery.md)，两者各有自己的日志。

[图谱目录](../README.md) · [追加路径的直接依赖](./file-dependencies.md) · [幂等查找先于新命令决策](./runtime-call-flow.md) · [从可用快照恢复聚合](./state-and-recovery.md) · [任务规划](../05-tasking-slice/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [需求与看板](../13-requirement/README.md) · [受管证据](../14-evidence/README.md)
