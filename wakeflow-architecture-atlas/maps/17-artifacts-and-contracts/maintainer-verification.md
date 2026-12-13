---
diagramId: "ts-17-maintainer-verification"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-13"
baselineCommit: "ebb40097"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/testing/test-recording.ts", "tooling/verification/input-identity.ts", "tooling/verification/verify.ts"]
schemaPaths: []
testPaths: ["tests/tooling/verification/verify.test.ts"]
refreshTriggers: ["package.json", ".nvmrc", "tooling/testing/run-typescript-tests.ts"]
sourceFingerprint: "sha256:3fbd0f5af378b1a8c0d33250a7aa3dd3a0a6a743d505b9ebaa1bf73ddc8a53e3"
---

# 验证回执怎样结算

验证按档位选择阶段，最后核对测试记录、输入摘要与提交。

```mermaid
flowchart TB
  accTitle: 验证回执怎样结算
  accDescr: 验证按档位选择阶段，最后核对测试记录、输入摘要与提交。
    W["维护验证"]
    X["输入身份"]
    Y["受管执行"]
    Z["测试记录"]
  W -->|"E-1706-01 前后采样"| X
  W -->|"E-1706-02 执行"| Y
  W -->|"E-1706-03 结算"| Z
```

### 本图术语说明

quick 有六项静态检查，有选中测试才再跑聚焦项。gate 运行完整门，先查 Node 与模型参数。artifact 依次比对重建和跑冒烟。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| W | `tooling/verification/verify.ts#verifyRepository` | 维护验证 | 选择验证档位，记录运行与最终状态 |
| X | `tooling/verification/input-identity.ts#captureVerificationInput` | 输入身份 | 枚举受管路径和内容，另记提交 |
| Y | `tooling/verification/verify.ts#runPhasesUnderLock` | 受管执行 | 在构建锁内按序运行阶段 |
| Z | `tooling/testing/test-recording.ts#inspectTestRecording` | 测试记录 | 比对选择、事件与汇总 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1706-01` | W → X | 前后采样 | 比较输入摘要和提交，期间改变时不能记通过 | `tests/tooling/verification/verify.test.ts#verifyRepository`，对比取消、输入变化、固定环境与缺少测试证据 |
| `E-1706-02` | W → Y | 执行 | 先保存运行中回执，分阶段记录命令结果 | `tests/tooling/verification/verify.test.ts#verifyRepository`，对比取消、输入变化、固定环境与缺少测试证据 |
| `E-1706-03` | W → Z | 结算 | 通过 testOutcome 查验所需测试选择与事件，缺失或失败阻止通过 | `tests/tooling/verification/verify.test.ts#verifyRepository`，对比取消、输入变化、固定环境与缺少测试证据 |

输入包括顶层文件以及 src、tests、tooling、assets、plugins、市场与工作流目录。图谱子目录不在这一集合。沙箱门另以提交为单位运行。以上为代码路径，未在本轮运行。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
