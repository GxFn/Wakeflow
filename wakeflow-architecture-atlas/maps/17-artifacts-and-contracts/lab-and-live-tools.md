---
diagramId: "ts-17-lab-and-live-tools"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/lab/inventory.ts", "tooling/lab/lab.ts", "tooling/live/attempts.ts", "tooling/live/evidence.ts", "tooling/live/plan.ts", "tooling/live/receipt.ts", "tooling/verification/record-io.ts"]
schemaPaths: []
testPaths: ["tests/tooling/lab/lab.test.ts", "tests/tooling/live/live.test.ts", "tests/tooling/live/receipt.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:455e5788aaf65924bb43af16ad08ed5a36e0fa54f15583772b6f923bad73c477"
---

# 实验、原生尝试与导入回执

实验只处置自己建的根。原生计划、尝试和导入的请求返回各自保留来源，不能推导会话已经验收。

```mermaid
flowchart TB
  accTitle: 实验、原生尝试与导入回执
  accDescr: 实验只处置自己建的根。
    AE["新实验"]
    AF["处置"]
    AO["项目行动单"]
    AP["尝试登记"]
    AQ["观察核对"]
    AR["导入回执"]
    AS["钉住源文件"]
  AE -->|"E-1708-01 提供清单"| AF
  AO -->|"E-1708-02 分配尝试"| AP
  AO -->|"E-1708-03 对照计划"| AQ
  AR -->|"E-1708-04 导入字节"| AS
```

### 本图术语说明

lab 的宿主为合成夹具。live receipt 私有保存请求和返回，导入声明不建立发送权限或落地事实。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| AE | `tooling/lab/lab.ts#createLab` | 新实验 | 核对新根，初始化后才封存资源 |
| AF | `tooling/lab/lab.ts#disposeLab` | 处置 | 预览冻结清单摘要，应用前复查 |
| AO | `tooling/live/plan.ts#planLiveProject` | 项目行动单 | 记录观察到的工作区与候选资料 |
| AP | `tooling/live/attempts.ts#recordLiveAttempt` | 尝试登记 | 复读窗口状态后仅登记一次 |
| AQ | `tooling/live/evidence.ts#verifyLiveEvidence` | 观察核对 | 对照计划及既有尝试检查导入观察 |
| AR | `tooling/live/receipt.ts#captureHostReceipt` | 导入回执 | 私有封存外部请求与完整返回字节 |
| AS | `tooling/verification/record-io.ts#readObservedFile` | 钉住源文件 | 按预算读取源字节和身份 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1708-01` | AE → AF | 提供清单 | 新实验成功后冻结资源，处置以预览摘要和当前清单复核 | `tests/tooling/lab/lab.test.ts#disposeLab`，检查清理范围及冻结清单 |
| `E-1708-02` | AO → AP | 分配尝试 | 重读计划与当前工作区，已绑定或重复尝试时不再分配 | `tests/tooling/live/live.test.ts#recordLiveAttempt`，检查重复尝试和重新规划 |
| `E-1708-03` | AO → AQ | 对照计划 | 导入观察按计划与已登记尝试核对，来源仍未验证 | `tests/tooling/live/live.test.ts#verifyLiveEvidence`，检查错配身份与导入自述的边界 |
| `E-1708-04` | AR → AS | 导入字节 | 请求与完整返回分别读取，每份上限4 MiB | `tests/tooling/live/receipt.test.ts#captureHostReceipt`，对比原始返回和解析后重新序列化的两种摘要 |

原文件摘要覆盖精确字节，结果 JSON 摘要覆盖解析后按原键序再次序列化的完整返回。两者都随记录保存。记录 I/O 由 `tooling/verification/record-io.ts#writeExclusive` 只建不改。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
