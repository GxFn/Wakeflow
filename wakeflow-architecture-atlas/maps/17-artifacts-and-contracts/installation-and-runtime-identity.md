---
diagramId: "ts-17-installation-and-runtime-identity"
viewType: "authority"
truthKind: "current-code"
reviewDepth: "L1"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/entrypoints/wakeflow-artifact-identity.ts", "tooling/artifacts/check-plugin-artifacts.ts", "tooling/artifacts/inspect-local-installation.ts"]
schemaPaths: []
testPaths: ["tests/artifacts/immutable-local-installation.test.ts", "tests/entrypoints/wakeflow-artifact-mutation-guard.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:0874e93ff35be731101998d757d6fe225835adc6ceea23511a776471372920f3"
---

# 相同版本目录是否可复用

安装预检读取候选清单并核对目标目录名。已有版本仅在清单字节一致时为 already-current。

```mermaid
flowchart TB
  accTitle: 相同版本目录是否可复用
  accDescr: 安装预检读取候选清单并核对目标目录名。
    I["安装预检"]
    H["清单验证"]
  I -->|"E-1705-01 预检"| H
```

### 本图术语说明

预检不创建目录。进程装载后的身份检查另有来源。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| I | `tooling/artifacts/inspect-local-installation.ts#inspectLocalInstallation` | 安装预检 | 核实候选与目标版本目录，返回处置 |
| H | `tooling/artifacts/check-plugin-artifacts.ts#verifyArtifactAgainstManifest` | 清单验证 | 校验文件集合、字节和摘要 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1705-01` | I → H | 预检 | 候选与已有目标分别核对，拒绝同版本替换，不选择宿主安装位置 | `tests/artifacts/immutable-local-installation.test.ts#inspectLocalInstallation`，比较新版本、相同版本及不可替换目录 |

组合根的 `src/entrypoints/wakeflow-artifact-identity.ts#wakeflowHostRuntimeAt` 在装载时取得身份。有初始清单时，变更前发现当前清单消失或不同会拒绝。见 `tests/entrypoints/wakeflow-artifact-mutation-guard.test.ts#wakeflowHostRuntimeAt`。状态与核验如何解释窗口身份见第十六组。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
