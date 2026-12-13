---
diagramId: "ts-09-host-effect-handshake"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/entrypoints/wakeflow-hook-observer.ts", "src/entrypoints/wakeflow-hook-workspaces.ts", "src/entrypoints/wakeflow-hook-write-guard.ts", "src/kernel/hook-observations.ts"]
schemaPaths: ["src/contracts/schemas/workspace/window-host-binding.schema.json"]
testPaths: ["tests/entrypoints/wakeflow-hook-observer.test.ts", "tests/entrypoints/wakeflow-hook-write-guard.test.ts"]
refreshTriggers: ["src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts"]
sourceFingerprint: "sha256:4c4d76896a0625b988dbd2574a6f5dd2f4b5e5703cb1afed3b6a734e09078abe"
---

# 会话观察写入哪个工作区

会话起止可以写入多个匹配工作区，提示提交与停止只写入已有该会话绑定的工作区。

```mermaid
flowchart TB
  accTitle: 会话观察写入哪个工作区
  accDescr: 会话起止可以写入多个匹配工作区，提示提交与停止只写入已有该会话绑定的工作区。
    U["观察入口"]
    V["解析事件"]
    W["匹配工作区"]
    X["记录到根"]
    Y["[观察]持久化"]
  U -->|"E-0904-01 解析"| V
  V -->|"E-0904-02 定位"| W
  W -->|"E-0904-03 筛选"| X
  X -->|"E-0904-04 写入"| Y
```

### 本图术语说明

session-start 支持登记，user-prompt-submit 为落地提供原始观察。是否确认结果另由评审读取。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| U | `src/entrypoints/wakeflow-hook-observer.ts#runWakeflowHookObserver` | 观察入口 | 从输入和环境生成有界结果 |
| V | `src/entrypoints/wakeflow-hook-observer.ts#observe` | 解析事件 | 核对宿主、事件与工作目录 |
| W | `src/entrypoints/wakeflow-hook-observer.ts#writeToMatchingWorkspaces` | 匹配工作区 | 遍历命中的工作区并判断当前绑定 |
| X | `src/entrypoints/wakeflow-hook-observer.ts#writeObservation` | 记录到根 | 打开工作区，收尾时关闭 |
| Y | `src/kernel/hook-observations.ts#writeHostHookObservation` | 【观察】持久化 | 写入或复用一条观察记录 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0904-01` | U → V | 解析 | 进程入口将载荷交给观察逻辑 | `tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，以同仓多工作区验证会话起止扇出和提示绑定门 |
| `E-0904-02` | V → W | 定位 | 解析 cwd 与环境后取得匹配主体 | 间接覆盖：`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，以同仓多工作区验证会话起止扇出和提示绑定门 |
| `E-0904-03` | W → X | 筛选 | 逐个检查会话绑定和允许未绑定的事件 | 间接覆盖：`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，以同仓多工作区验证会话起止扇出和提示绑定门 |
| `E-0904-04` | X → Y | 写入 | 工作区根上调用记录写入者并在收尾关闭 | 间接覆盖：`tests/entrypoints/wakeflow-hook-observer.test.ts#runWakeflowHookObserver`，以同仓多工作区验证会话起止扇出和提示绑定门 |

写入保护由另一路 `src/entrypoints/wakeflow-hook-write-guard.ts#runWakeflowWriteGuard` 判定。`tests/entrypoints/wakeflow-hook-write-guard.test.ts#runWakeflowWriteGuard` 对照已绑定产品、Design、Test 对受管目标的写入拒绝及 Controller 的区别。

## 合同定位

- `src/contracts/schemas/workspace/window-host-binding.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [端点、宿主与共享端口的引用](./file-dependencies.md) · [启动列出工具与调用授权](./runtime-call-flow.md)
