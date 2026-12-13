---
diagramId: "ts-15-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/capabilities/pod/service.ts", "src/configuration/wakeflow-config-authority-replacement.ts", "src/governance/pod/pod-mutation-lock.ts", "src/governance/pod/pod-worktree-receipts.ts"]
schemaPaths: ["src/contracts/schemas/configuration/wakeflow-config.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json"]
testPaths: ["tests/capabilities/pod/close-crash-occupied.test.ts", "tests/capabilities/pod/service.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:c0b1b688420521daeb8f49572f025874d43f64412d3cfdb85fd4b4254592bf27"
---

# 从关闭意向到移除配置

变更锁内复查配置与完整计划摘要，分两次关闭。恢复入口只处理回执。

```mermaid
flowchart TB
  accTitle: 从关闭意向到移除配置
  accDescr: 变更锁内复查配置与完整计划摘要，分两次关闭。
    G["变更入口"]
    H["写分派"]
    I["请求关闭"]
    J["完成关闭"]
    K["配置提交"]
    L["权威替换"]
    M["清理两端"]
    N["回执对账"]
  G -->|"E-1503-01 复算并分派"| H
  H -->|"E-1503-02 第一段"| I
  I -->|"E-1503-03 标记关闭"| K
  H -->|"E-1503-04 第二段"| J
  J -->|"E-1503-05 移除"| K
  K -->|"E-1503-06 替换"| L
  J -->|"E-1503-07 退休"| M
  N -->|"E-1503-08 补清"| M
```

### 本图术语说明

图上 H 的两条关闭分支由不同调用进入。每次应用都在 Pod 变更锁内核对配置，重新生成计划，要求计划就绪且摘要仍相符。创建分支在这张图中省略。

第一段把生命周期改为 `closing`，写下请求时间与各仓库分支的处置。第二段先从配置移走组及其窗口，再清理窗口投影和两个宿主下的回执。配置替换成功与回执清理成功之间存在可观察的中断点。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| G | `src/capabilities/pod/service.ts#applyPod` | 变更入口 | 在 Pod 变更锁内检查配置并重算计划 |
| H | `src/capabilities/pod/service.ts#applyPodLocked` | 写分派 | 区分创建、开始关闭与完成关闭 |
| I | `src/capabilities/pod/service.ts#applyCloseRequest` | 请求关闭 | 记录分支处置、请求时刻及 closing |
| J | `src/capabilities/pod/service.ts#applyCloseComplete` | 完成关闭 | 从配置移除窗口和 Pod，清理投影与回执 |
| K | `src/capabilities/pod/service.ts#replaceConfig` | 配置提交 | 以当前来源替换配置，刷新窗口投影 |
| L | `src/configuration/wakeflow-config-authority-replacement.ts#replaceWakeflowConfigAuthority` | 权威替换 | 比较来源、配置意图与当前文件 |
| M | `src/governance/pod/pod-worktree-receipts.ts#retirePodReceiptsAllHosts` | 清理两端 | 退休各宿主保留的回执目录 |
| N | `src/capabilities/pod/service.ts#recoverPod` | 回执对账 | 依据现有配置、检出及绑定清理 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1503-01` | G → H | 复算并分派 | 锁内重新规划，非 ready 或摘要改变均报 plan-drift | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-02` | H → I | 第一段 | 主 Pod 或仍有活动 Demand 被挡，已登记仓库要有分支处置 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-03` | I → K | 标记关闭 | 留下 closing 和分支处置，配置仍有窗口 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-04` | H → J | 第二段 | 任一宿主还有绑定、检出在场或无法确认均被挡 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-05` | J → K | 移除 | 身份与窗口从配置移除后再清理投影和回执 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-06` | K → L | 替换 | 按当前配置来源作条件写入 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-07` | J → M | 退休 | 清理所有宿主在该 Pod 下的回执 | 间接覆盖：`tests/capabilities/pod/service.test.ts#POD_TOOL`，驱动计划、幂等应用、工作树握手及跨宿主关闭 |
| `E-1503-08` | N → M | 补清 | 配置已无该 Pod 时仅退休孤儿回执目录 | 间接覆盖：`tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL`，在第二段关闭中断后对账，验证回执占用解除 |

关闭时先退役窗口，随后由宿主处置工作树。旧配置已删除而清理中断时，旧回执仍可造成 worktree-occupied，按原 Pod 标识 recover 清理。

## 一条回执何时能删

| 恢复时看到的事实 | `recoverPod` 的行为 | `retiredReceipts` 的计数口径 |
| --- | --- | --- |
| 配置中已经没有该 Pod | 在所有宿主下清理这个 Pod 的孤立回执目录 | 成功清掉的宿主目录数 |
| Pod 仍在，检出明确消失，或该窗口已有另一代绑定 | 逐条移除满足条件的回执 | 成功移除的记录数 |
| Pod 仍在，窗口无绑定，检出存在或无法确认 | 保留回执。没有绑定本身不足以证明检出已释放 | 这些保留项不计入 |

正常第二段关闭的计数又有区别。它先列出两个宿主的合并回执，再清理目录，`closed` 回执取清理之前的记录数。见 `src/capabilities/pod/service.ts#applyCloseComplete`。测试 `tests/capabilities/pod/close-crash-occupied.test.ts#POD_TOOL` 展示了为何配置中已找不到旧 Pod，新 Pod 登记同一检出时却仍收到 `worktree-occupied`。

## 合同定位

- `src/contracts/schemas/configuration/wakeflow-config.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-request.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-pod-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [配置、窗口和检出各自的依赖](./file-dependencies.md)
