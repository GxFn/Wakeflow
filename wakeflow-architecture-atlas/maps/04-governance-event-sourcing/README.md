---
diagramId: "ts-04-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/demand/service.ts", "src/governance/demand/publication/demand-active-guard.ts", "src/governance/demand/publication/demand-event-sourcing-publication-package.ts", "src/governance/demand/publication/demand-event-sourcing-publication-service.ts", "src/governance/demand/publication/demand-event-sourcing-publication-stage.ts"]
schemaPaths: ["src/contracts/schemas/governance/board/requirement-claim-state.schema.json", "src/contracts/schemas/governance/demand/demand-authority.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-publication-transaction.schema.json", "src/contracts/schemas/governance/demand/demand-identity.schema.json"]
testPaths: ["tests/capabilities/demand/creation-stage-residue.test.ts", "tests/capabilities/requirement/service.test.ts", "tests/governance/demand/demand-event-sourcing-publication-service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:6692f6bb4a62d2efdd200cedd1b023ff1837890b9877d5bbe313bc21f90d0ce8"
---

# 首次发布以认领与根读回闭合

先发布带标记的 Demand 根，再让需求包指向该 Demand，最后移除匹配标记并读回两端。

```mermaid
flowchart TB
  accTitle: 首次发布以认领与根读回闭合
  accDescr: 先发布带标记的 Demand 根，再让需求包指向该 Demand，最后移除匹配标记并读回两端。
  subgraph G0["① 入口"]
    A["创建申请"]
    P["发布入口"]
  end
  subgraph G1["② 处理"]
    B["发布事务"]
    S["发布根"]
  end
  subgraph G2["③ 结果"]
    C["[权威]认领"]
    L["载入最终根"]
  end
  A -->|"E-0401-01 请求发布"| P
  P -->|"E-0401-02 启动"| B
  B -->|"E-0401-03 移动"| S
  B -->|"E-0401-04 认领"| C
  B -->|"E-0401-05 读回"| L
```

### 本图术语说明

标记携带原计划和首批提交。即使只有标记也占用对应 Pod。无标记的空目录没有提供创建恢复依据。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/capabilities/demand/service.ts#applyCreateLocked` | 创建申请 | 已选 Pod 和需求包进入首次发布 |
| P | `src/governance/demand/publication/demand-event-sourcing-publication-service.ts#publishDemandFromPackage` | 发布入口 | 核对权威与 Pod 占用，在发布锁内查重 |
| B | `src/governance/demand/publication/demand-event-sourcing-publication-service.ts#applyPublication` | 发布事务 | 组合暂存、根发布、认领、退休和读回 |
| S | `src/governance/demand/publication/demand-event-sourcing-publication-stage.ts#publishDemandStage` | 发布根 | 移动含创建标记、身份、权威和初始提交的树 |
| C | `src/governance/demand/publication/demand-event-sourcing-publication-package.ts#claimPackageForDemandPublication` | 【权威】认领 | 以计划中的前驱绑定需求包 |
| L | `src/governance/demand/publication/demand-event-sourcing-publication-stage.ts#loadFinalDemandPublication` | 载入最终根 | 读取已发布权威和聚合 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0401-01` | A → P | 请求发布 | 能力层持锁入口把预览构造的精确输入传给发布服务 | 间接覆盖：`tests/capabilities/demand/creation-stage-residue.test.ts#CREATE_DEMAND_TOOL`，重发同一创建请求对照暂存和根移动后的恢复 |
| `E-0401-02` | P → B | 启动 | 发布锁内先查已完成结果，再核对未完成事务 | `tests/governance/demand/demand-event-sourcing-publication-service.test.ts#publishDemandFromPackage`，从发布 API 核对前驱、同请求续建与 Pod 冲突 |
| `E-0401-03` | B → S | 移动 | 最终根缺席时补齐暂存树并发布，已存在时结算同一根 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#recoverDemandPublication`，在只有标记或认领中断时恢复 |
| `E-0401-04` | B → C | 认领 | 核对标记与原计划后用预期认领状态提交 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#publishDemandFromPackage`，从发布 API 核对前驱、同请求续建与 Pod 冲突 |
| `E-0401-05` | B → L | 读回 | 精确退休标记后加载最终根，再查认领对象 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-publication-service.test.ts#recoverDemandPublication`，在只有标记或认领中断时恢复 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-sourcing-publication-transaction.schema.json`
- `src/contracts/schemas/governance/demand/demand-identity.schema.json`
- `src/contracts/schemas/governance/demand/demand-authority.schema.json`
- `src/contracts/schemas/governance/board/requirement-claim-state.schema.json`

创建恢复还要比较原包是否仍为摘要相同的 pending，或是否已经由本 Demand 认领。两者都不满足时，`src/capabilities/demand/service.ts#abandonUnclaimableCreation` 清理暂存、退休残留根，返回 creation-abandoned。见 `tests/capabilities/requirement/service.test.ts#CREATE_DEMAND_TOOL` 对认领前撤回的断言。

[图谱目录](../README.md) · [追加路径的直接依赖](./file-dependencies.md) · [幂等查找先于新命令决策](./runtime-call-flow.md) · [从可用快照恢复聚合](./state-and-recovery.md) · [任务规划](../05-tasking-slice/README.md) · [评审与生命周期](../07-review-rework-completion/README.md) · [需求与看板](../13-requirement/README.md) · [受管证据](../14-evidence/README.md)
