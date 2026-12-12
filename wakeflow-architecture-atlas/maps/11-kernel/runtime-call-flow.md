---
diagramId: "ts-11-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/entrypoints/wakeflow-public-mcp-tool.ts", "src/kernel/command-shell.ts", "src/kernel/error.ts", "src/kernel/incident.ts"]
schemaPaths: []
testPaths: ["tests/kernel/command-shell.test.ts", "tests/kernel/error.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:78120c8701bd72871b647e065a232fb7460432c543c38b796b72ca1ccc197714"
---

# 异常怎样变成可返回的字段

外壳清理后按统一错误边界报告失败，公共字段只投影有限的原因信息。

```mermaid
flowchart TB
  accTitle: 异常怎样变成可返回的字段
  accDescr: 外壳清理后按统一错误边界报告失败，公共字段只投影有限的原因信息。
    K["命令外壳"]
    E["错误归一"]
    T["公开字段"]
    R["原因投影"]
  K -->|"E-1103-01 归一"| E
  E -->|"E-1103-02 供调用端投影"| T
  T -->|"E-1103-03 提取"| R
```

### 本图术语说明

code 是错误类别，reason 是本出口的固定原因。下层原因可单独出现。稳定读取反复变化经 failIo 映为可重试的 concurrency-conflict 与 read-changed。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| K | `src/kernel/command-shell.ts#runCommandShell` | 命令外壳 | 受理请求、执行切片并关闭资源 |
| E | `src/kernel/error.ts#toWakeflowError` | 错误归一 | 保留已知拒绝，包装陌生异常 |
| T | `src/kernel/error.ts#WakeflowError.toPublicDetails` | 公开字段 | 只返回结构化原因与许可的细节 |
| R | `src/kernel/error.ts#causeProjection` | 原因投影 | 从原因链提取可公开的代码与原因 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1103-01` | K → E | 归一 | 未知错误变为 unexpected，原始异常保留在 cause | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |
| `E-1103-02` | E → T | 供调用端投影 | 公共适配器取错误对象的 toPublicDetails，不直接复制消息 | `tests/kernel/error.test.ts#toWakeflowError`，验证陌生异常消息不进入公共答复 |
| `E-1103-03` | T → R | 提取 | 从原因链选出 causeCode 和 causeReason | 间接覆盖：`tests/kernel/error.test.ts#failIo`，通过 I/O 拒绝检查 causeReason 与可重试的读取变化 |

入口对 unexpected 和 io-failure 另记事故。记录过程与返回的拒绝分开，用量记录也不承载异常原文。

[图谱目录](../README.md) · [本专题](./README.md) · [外壳与作用域导入](./file-dependencies.md)
