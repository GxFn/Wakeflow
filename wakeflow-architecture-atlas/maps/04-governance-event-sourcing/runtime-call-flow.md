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
sourcePaths: ["src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-event.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/governance/demand/demand-file-event-store.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:ad8709d8510b3cce97e41af354cf939bb8c0dbbf7de334573e1ec376d22380ce"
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

## 结果事件版本与报告版本

当前结果事件写第 2 版，解码仍接收第 1 版历史。升级不补写旧报告缺失的判断。

```mermaid
flowchart TB
  accTitle: 结果事件版本与报告版本
  accDescr: 当前结果事件写第 2 版，解码仍接收第 1 版历史。
    UA["已存事件"]
    UB["版本路由"]
    UC["旧结果升级"]
    UD["关系核验"]
  UA -->|"E-0451-01 解码"| UB
  UB -->|"E-0451-02 按注册步骤升级"| UC
  UB -->|"E-0451-03 复验关系"| UD
```

### 本图术语说明

版本 1 报告没有逐项锚点结论和任务包外指示记录。若补写，会改变报告及所有引用摘要。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| UA | `src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts#upcastDemandEventSourcingStoredEvent` | 已存事件 | 提取带版本的持久化封装 |
| UB | `src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts#decodeDemandEventSourcingPersistedEvent` | 版本路由 | 按事件类型和版本选择校验与演进 |
| UC | `src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts#upcastTargetResultRecordedV1` | 旧结果升级 | 保留原有数据和摘要 |
| UD | `src/governance/demand/event-sourcing/demand-event-sourcing-event.ts#assertDemandEventRelations` | 关系核验 | 校验类型化事件内部各项是否对应 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0451-01` | UA → UB | 解码 | 事件类型未知时报 unsupported-version | 间接覆盖：`tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts#DemandEventSourcingRepository`，通过完整审计重放旧记录 |
| `E-0451-02` | UB → UC | 按注册步骤升级 | 先用原版合同校验，再原样交第 2 版校验 | `tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts#decodeDemandEventSourcingPersistedEvent`，比对各版本读回字节与非法关系拒绝 |
| `E-0451-03` | UB → UD | 复验关系 | 家族解码得到事件之后核对跨字段关系 | `tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts#decodeDemandEventSourcingPersistedEvent`，比对各版本读回字节与非法关系拒绝 |

成功追加之后刷新检查点。若刷新抛出已知仓储错误或中止，处理器返回 stale，已提交的事件仍在。

## 合同定位

- `src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json`
- `src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json`
- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v1.schema.json`
- `src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json`
- `src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json`
- `src/contracts/schemas/governance/result/target-result-v2.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [追加路径的直接依赖](./file-dependencies.md)
