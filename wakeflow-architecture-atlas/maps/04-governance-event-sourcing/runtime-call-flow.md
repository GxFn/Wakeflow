---
diagramId: "ts-04-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/governance/demand/demand-file-event-store.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:f6d46117abcca2c1672c6a67841755ec2b0d91bdf589d742b9350f8fdbec3c6a"
---

# 幂等查找先于新命令决策

已有键先比请求摘要并重放，新键才检查修订、调领域规格并提交。

```mermaid
flowchart TB
  accTitle: 幂等查找先于新命令决策
  accDescr: 已有键先比请求摘要并重放，新键才检查修订、调领域规格并提交。
    D["追加入口"]
    H["命令处理器"]
    J["决策器"]
    K["准备提交"]
    R["仓储提交"]
    F["[权威]提交槽"]
  D -->|"E-0403-01 执行"| H
  H -->|"E-0403-02 决策"| J
  H -->|"E-0403-03 准备"| K
  H -->|"E-0403-04 追加"| R
  R -->|"E-0403-05 提交"| F
```

### 本图术语说明

commitSequence 数提交批次，streamRevision 数流中事件位置。每批记录前一批摘要，每个持久事件记录归约后的状态版本和摘要。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| D | `src/governance/demand/demand-append.ts#appendDemandCommand` | 追加入口 | 对请求摘要、幂等键及流修订执行比较 |
| H | `src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts#executeDemandEventSourcingCommand` | 命令处理器 | 加载聚合并决定、准备、追加一批事件 |
| J | `src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts#decideDemandEventSourcingCommand` | 决策器 | 当前状态与命令产生事件序列 |
| K | `src/governance/demand/event-sourcing/demand-event-stream-commit.ts#prepareDemandEventStreamCommit` | 准备提交 | 计算修订区间和状态摘要，绑定流尾 |
| R | `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts#DemandEventSourcingRepository.appendPreparedCommit` | 仓储提交 | 把准备好的提交交给存储 |
| F | `src/governance/demand/event-sourcing/demand-file-event-store.ts#DemandFileEventStore.append` | 【权威】提交槽 | 按提交序号无覆盖链接，读回后更新索引 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0403-01` | D → H | 执行 | 幂等键异请求报 request-digest，修订过期报 stream-revision，带回已观察修订 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0403-02` | H → J | 决策 | 读取聚合后检查重复提交及修订，再调用决策器 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0403-03` | H → K | 准备 | 将事件、前驱和命令摘要封装进准备结果 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0403-04` | H → R | 追加 | 交仓储发布，之后才刷新检查点 | 间接覆盖：`tests/capabilities/tasking/service.test.ts#planFixtureTargetTask`，以规划追加核对旧修订拒绝与同键回放 |
| `E-0403-05` | R → F | 提交 | 存储按根串行，检查物理尾部，创建候选并链接到固定槽位 | 间接覆盖：`tests/governance/demand/demand-file-event-store.test.ts#DemandFileEventStore`，比较并发追加、槽冲突、链接后中断和单独候选 |

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- `src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [追加路径的直接依赖](./file-dependencies.md)
