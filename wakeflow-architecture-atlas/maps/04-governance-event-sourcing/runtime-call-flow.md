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
sourcePaths: ["src/application/command/demand-append-tool.ts", "src/governance/demand/demand-append.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-event.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts", "src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts", "src/governance/demand/event-sourcing/demand-event-stream-commit.ts", "src/governance/demand/event-sourcing/demand-file-event-store.ts"]
schemaPaths: ["src/contracts/schemas/governance/demand/demand-event-sourcing-stored-event.schema.json", "src/contracts/schemas/governance/demand/demand-event-stream-commit.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v1.schema.json", "src/contracts/schemas/governance/demand/target-result-recorded-event-data-v2.schema.json", "src/contracts/schemas/governance/result/implementation-target-result-report-v2.schema.json", "src/contracts/schemas/governance/result/target-result-v2.schema.json"]
testPaths: ["tests/capabilities/tasking/service.test.ts", "tests/governance/demand/demand-append.test.ts", "tests/governance/demand/demand-event-sourcing-command-handler.test.ts", "tests/governance/demand/demand-file-event-store.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-byte-pins.test.ts", "tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d95ae44dd80f8288d2c2e1c7407693fa2c648d382c7d78eef524e9a5f9b918c8"
---

# 幂等查找先于新命令决策

以规划任务为例，控制窗口给出幂等键，业务切片据此生成命令，仓储最终按提交序号占用一个固定文件名。这三个位置检查的对象不同。若两次调用都看见“还没有这条提交”，后面的判断仍决定谁能写入。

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
  D -->|"E-0403-01 进入处理器"| H
  H -->|"E-0403-02 计算事件"| J
  H -->|"E-0403-03 准备整批"| K
  H -->|"E-0403-04 交给仓储"| R
  R -->|"E-0403-05 占用提交槽"| F
```

### 本图术语说明

图中的 H 是命令处理器。它接收切片已经组装好的命令，再由 J 计算允许产生的事件。K 在文件写入前把整批事件试算到新状态。**提交序号**（`commitSequence`）按批递增，**流修订**（`streamRevision`）按事件递增。一批有多个事件时，两者会分开增长。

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
| `E-0403-01` | D → H | 进入处理器 | 外层命中相同键和摘要时直接重放，只有新请求完成切片决策后才到这里 | 间接覆盖：`tests/governance/demand/demand-append.test.ts#appendDemandCommand`，同键重放只进入 replay，不再运行 decide |
| `E-0403-02` | H → J | 计算事件 | 处理器先校验命令内部关系，读取当前聚合后处理幂等与修订，再做领域决策 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`，命令关系错误先于读流返回 input |
| `E-0403-03` | H → K | 准备整批 | 准备函数检查前一批摘要、预期修订和事件应用结果 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`，核对规划提交、目标数量与按提交标识重放 |
| `E-0403-04` | H → R | 交给仓储 | 仓储收到准备结果，只有新提交才进入检查点刷新 | 间接覆盖：`tests/governance/demand/demand-event-sourcing-command-handler.test.ts#executeDemandEventSourcingCommand`，同命令重试返回 idempotent，沿用第一次的提交 |
| `E-0403-05` | R → F | 占用提交槽 | 同序号已有相同提交则复用，不同提交报竞争。新提交用不覆盖的硬链接发布 | 间接覆盖：`tests/governance/demand/demand-file-event-store.test.ts#DemandFileEventStore`，比较相同追加、不同提交争用同一序号及链接后中断 |

## 为什么会有两次幂等判断

| 时点 | 比较对象 | 命中或不匹配时 |
| --- | --- | --- |
| `appendDemandCommand` 打开工作后 | 客户端键与请求摘要 | 同键同摘要仍须核对首个事件种类，才交切片重放。摘要不同报 `idempotency-mismatch`，事件种类不合报 `commit-kind` |
| 处理器重新加载后 | 之前已查到的提交序号与本次序号 | 相等时复用“此键尚未绑定”的结论。序号改变时重新查键，发现并发提交就按赢家的摘要重放或拒绝 |
| 处理器看到预期修订不符 | 提交标识、命令摘要及原预期修订 | 查不到对应提交报并发冲突。查到但命令摘要或预期不同报幂等冲突。都相符才复用 |
| 文件发布时 | 固定提交槽与待写入的提交 | 已有完全相同的提交可以复用。尚无目标时还要验证物理流尾、候选和链接结果 |

外层在决定或追加抛错时逆序执行切片登记的释放动作。另一调用以同键同请求先落账、当前处理器返回 `idempotent` 时，走重放分支，不走失败补偿。见 `tests/governance/demand/demand-append.test.ts#appendDemandCommand` 中对两类竞争的执行顺序断言。

## 重放回执里的时间差

`src/governance/demand/demand-append.ts#demandAppendReceipt` 取原提交的**首个事件**标识与修订，取**最后一个事件**的结果状态摘要。`src/application/command/demand-append-tool.ts#defineDemandAppendTool` 则使用本轮取得的聚合和结算结果计算 `next`。重放同一次规划可以得到原提交的摘要，同时看见后来才出现的下一步。

[规划的提交后失败](../05-tasking-slice/runtime-call-flow.md) · [快照与完整审计](state-and-recovery.md)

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
