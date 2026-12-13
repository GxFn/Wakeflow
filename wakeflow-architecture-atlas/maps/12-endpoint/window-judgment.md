---
diagramId: "ts-12-window-judgment"
viewType: "recovery"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/observation/cleared-session-link.ts", "src/application/observation/window-delivery-facts.ts", "src/application/observation/window-facts.ts", "src/application/observation/window-judgment.ts", "src/capabilities/endpoint/projection.ts", "src/capabilities/endpoint/service.ts"]
schemaPaths: ["src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json", "src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json", "src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/application/observation/window-judgment.test.ts", "tests/capabilities/endpoint/checkout-missing-desktop.test.ts", "tests/capabilities/endpoint/nudge-limit.test.ts", "tests/capabilities/endpoint/projection.test.ts"]
refreshTriggers: ["src/hosts/claude-code/assets/shared/cleared-session.mjs"]
sourceFingerprint: "sha256:bdcfebdf86eba1d472d7e0fd1302d8c8c7840de80b41399124e5be206b52ca4c"
---

# 先识别窗口状态，再决定能否继续

判断表只取第一条成立的规则，输入由活跃投递、观察和绑定代际组成。

```mermaid
flowchart TB
  accTitle: 先识别窗口状态，再决定能否继续
  accDescr: 判断表只取第一条成立的规则，输入由活跃投递、观察和绑定代际组成。
    J["窗口判断入口"]
    K["组合事实"]
    N["取首个匹配"]
    T["[视图]下一步"]
  J -->|"E-1205-01 汇集"| K
  J -->|"E-1205-02 求值"| N
  N -->|"E-1205-03 消费"| T
```

### 本图术语说明

清空接替要求同一宿主进程中的 clear 结束、clear 开始、未绑定的候选与能回溯到原会话的链。切换对话走另一行。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| J | `src/capabilities/endpoint/service.ts#windowJudgmentOf` | 窗口判断入口 | 处理持有声明的投递或旧绑定遗留投递 |
| K | `src/application/observation/window-facts.ts#assembleWindowFacts` | 组合事实 | 汇集会话、清空链、检出、在场、版本与工作 |
| N | `src/application/observation/window-judgment.ts#judgeWindow` | 取首个匹配 | 行条件给出状况、动作与原因 |
| T | `src/capabilities/endpoint/projection.ts#deriveEndpointNext` | 【视图】下一步 | 根据判断与声明状态给出可执行操作 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1205-01` | J → K | 汇集 | 有声明时读当前投递，无声明且已绑定时查早一代遗留 | 间接覆盖：`tests/capabilities/endpoint/nudge-limit.test.ts#judged`，通过桌面观察检查第三次继续后的停点 |
| `E-1205-02` | J → N | 求值 | 把组合后的事实交给 judgeWindow，按规则顺序返回 | `tests/application/observation/window-judgment.test.ts#judgeWindow`，按动作表对比有无声明及先后顺序 |
| `E-1205-03` | N → T | 消费 | 端点结果据动作引导释放或重新准备，并保留目标标识 | `tests/capabilities/endpoint/projection.test.ts#deriveEndpointNext`，验证恢复认领、重新准备及登记的优先次序 |

| 顺序 | 适用条件与动作 |
| --- | --- |
| 1–4 | 未登记、观察不可用、可恢复的缺席、不可恢复的缺席。能恢复且已有落地工作时恢复并继续。 |
| 5–8 | 缺检出、清空、切换、版本过期。缺检出且持有落地或不可读的投递时先请用户处理。桌面上关闭窗口另需用户同意。清空而无声明时可认下接替者。 |
| 9 | 有声明、在场空闲、会话相容、已落地未导入、没有额外提示且静默至少十分钟，才有继续动作。已催三次则请用户处理。 |
| 10–11 | 正在等用户时点明原因。普通状态下，早一代仍有投递且无声明时给 prepare-delivery，否则无动作。 |

`tests/capabilities/endpoint/checkout-missing-desktop.test.ts#WINDOW_BINDING_TOOL` 比较桌面缺检出时未持有、持有未落地及已落地三种操作顺序。

## 合同定位

- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-request.schema.json`
- `src/contracts/schemas/workspace/window-host-binding.schema.json`
- `src/contracts/schemas/entrypoints/wakeflow-window-host-binding-registration-result.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [绑定写者与窗口判断的导入](./file-dependencies.md) · [为什么锁外读到空闲仍会被拒](./runtime-call-flow.md)
