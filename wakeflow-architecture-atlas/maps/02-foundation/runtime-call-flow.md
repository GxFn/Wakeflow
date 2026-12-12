---
diagramId: "ts-02-runtime-call-flow"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/foundation/filesystem/durable-atomic-file-stage-io.ts", "src/foundation/filesystem/durable-atomic-file-target-io.ts", "src/foundation/filesystem/durable-atomic-file-write.ts", "src/foundation/filesystem/stable-file-read.ts"]
schemaPaths: ["src/contracts/schemas/foundation/portable-resource-path.schema.json"]
testPaths: ["tests/foundation/filesystem/durable-atomic-file-write.test.ts", "tests/foundation/filesystem/stable-file-read.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:d671656626c21bfd67679be75a6b0f7cbf470784c853622bd0f25b2eb35529bc"
---

# 一次原子文件写入

两个请求同时创建同一个文件，后来者在什么时刻知道自己输了？目标名称第一次检查为空，仍有别的进程能抢先创建。决定结果的是最后那次**不覆盖已有目标的硬链接**。替换已有内容则采用另一条路径。

```mermaid
flowchart TB
  accTitle: 一次原子文件写入
  accDescr: 创建和替换共用写入过程，先检查遗留暂存，再准备本次内容。
    C["创建文件"]
    R["替换文件"]
    P["发布过程"]
    B["写前清理"]
    I["准备暂存"]
    T["复验目标"]
  C -->|"E-0203-01 指定创建"| P
  R -->|"E-0203-02 指定替换"| P
  P -->|"E-0203-03 恢复"| B
  P -->|"E-0203-04 准备"| I
  P -->|"E-0203-05 检查"| T
```

### 本图术语说明

**暂存**是本次待发布的新文件。创建与替换都先恢复旧暂存，再准备新暂存。两条路径的差异集中在发布前的比较、目标名称改变的时刻和随后要同步的目录项。

| 阶段 | 创建新文件 | 替换已知文件 |
| --- | --- | --- |
| 写入前 | 确认目标名不存在 | 目标路径必须对应传入的期望，先快速检查节点 |
| 发布前 | 再查目标名。两次都不存在仍要处理链接时的竞争 | 在重命名前完整比对原文件期望，后续还复验父目录与暂存 |
| 名称变化 | `link` 成功后，目标名和暂存名暂指向同一文件 | `rename` 成功后，暂存名已经移到目标位置 |
| 有效同步级别为 `fsync` | 先同步内容，链接后同步父目录，去掉暂存名后再同步父目录 | 先同步内容，重命名后同步父目录 |
| 正常返回 | 核对最终节点只剩一个链接 | 回执还带调用方给出的旧值期望 `previous` |

根目录的持久性级别为 `none` 时，两条路径都跳过同步。创建还可以为单次调用降低级别。替换跟随根目录的级别。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| C | `src/foundation/filesystem/durable-atomic-file-write.ts#createFileAtomically` | 创建文件 | 新内容通过硬链接占用空目标 |
| R | `src/foundation/filesystem/durable-atomic-file-write.ts#replaceFileAtomically` | 替换文件 | 调用者给旧节点与摘要，重命名替换 |
| P | `src/foundation/filesystem/durable-atomic-file-write.ts#performWrite` | 发布过程 | 调入暂存、目标复验及清理 |
| B | `src/foundation/filesystem/durable-atomic-file-stage-io.ts#recoverDurableAtomicFileStagesBeforeWrite` | 写前清理 | 只在允许的目标范围处理残留 |
| I | `src/foundation/filesystem/durable-atomic-file-stage-io.ts#prepareDurableAtomicFileStage` | 准备暂存 | 写完整字节并按耐久级别同步 |
| T | `src/foundation/filesystem/durable-atomic-file-target-io.ts#inspectCommittedDurableAtomicFileTarget` | 复验目标 | 检查发布后的节点、模式与链接数 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0203-01` | C → P | 指定创建 | 传 created 和空的旧值期望 | `tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`，并发创建只发布一份，核对同步顺序 |
| `E-0203-02` | R → P | 指定替换 | 传预期节点与旧内容身份，结果带 previous | `tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`，替换同步跟随根的级别，检查重命名时点 |
| `E-0203-03` | P → B | 恢复 | 在创建本次暂存前调用，随后检查取消 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`，并发创建只发布一份，核对同步顺序 |
| `E-0203-04` | P → I | 准备 | 字节写入独占暂存，fsync 级别先同步内容 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically`，并发创建只发布一份，核对同步顺序 |
| `E-0203-05` | P → T | 检查 | 提交后核对最终节点，返回前再确认父目录 | 间接覆盖：`tests/foundation/filesystem/durable-atomic-file-write.test.ts#replaceFileAtomically`，替换同步跟随根的级别，检查重命名时点 |

## 并发替换时稳定读如何判定

未固定来源的读取只为 source-changed 重试，最多读三次。

```mermaid
flowchart TB
  accTitle: 并发替换时稳定读如何判定
  accDescr: 未固定来源的读取只为 source-changed 重试，最多读三次。
    SR["字节读取"]
    SV["重读策略"]
    SO["单次读取"]
    SE["精确读"]
    SF["末次检查"]
  SR -->|"E-0251-01 选择模式"| SV
  SV -->|"E-0251-02 开始一轮"| SO
  SO -->|"E-0251-03 按长度读取"| SE
  SO -->|"E-0251-04 核对路径"| SF
```

### 本图术语说明

固定节点的读取必须证明同一个来源，不能以重试换来的新节点替代原来源。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| SR | `src/foundation/filesystem/stable-file-read.ts#readStableFile` | 字节读取 | 传入字节上限和可选预期节点 |
| SV | `src/foundation/filesystem/stable-file-read.ts#readStableFileVersion` | 重读策略 | 看节点是否已固定 |
| SO | `src/foundation/filesystem/stable-file-read.ts#readStableFileVersionOnce` | 单次读取 | 确认初始节点，打开句柄并检查快照 |
| SE | `src/foundation/filesystem/stable-file-read.ts#readExactFile` | 精确读 | 按声明长度读完并探测额外字节 |
| SF | `src/foundation/filesystem/stable-file-read.ts#inspectFinalResource` | 末次检查 | 对路径重新定位并核对节点 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-0251-01` | SR → SV | 选择模式 | 字节模式保留内容，摘要模式只累计摘要 | `tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`，通过并发替换对照无固定节点的重读和固定节点的失败 |
| `E-0251-02` | SV → SO | 开始一轮 | 已给 expectedNode 或 listed 为真就只尝试一次 | 间接覆盖：`tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`，通过并发替换对照无固定节点的重读和固定节点的失败 |
| `E-0251-03` | SO → SE | 按长度读取 | 打开后比快照，再根据文件长度读取 | 间接覆盖：`tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`，通过并发替换对照无固定节点的重读和固定节点的失败 |
| `E-0251-04` | SO → SF | 核对路径 | 读后再看句柄，普通路径读还要重新检查路径身份 | 间接覆盖：`tests/foundation/filesystem/stable-file-read.test.ts#readStableFile`，通过并发替换对照无固定节点的重读和固定节点的失败 |

## 已有同名文件，到底能证明什么

创建路径有三处同名检查。两次查重或最终链接撞名时，均可返回 `target-exists`。有效级别为 `fsync` 时，代码先同步父目录，以免把另一个写入者刚链接、尚未同步的目录项当作已持久化。级别为 `none` 时，只知道名字已存在。两种情况下，是否就是调用方期望的内容仍要另行核对。

同步失败会暴露 `durability-failure`。如果原本要报 `target-exists`，但清理自己创建的暂存失败，调用方收到的是 `stage-cleanup-failure`。具体分支见 `src/foundation/filesystem/durable-atomic-file-write.ts#settleExistingTargetBeforeReport` 和 `tests/foundation/filesystem/durable-atomic-file-write.test.ts#createFileAtomically` 中的同名竞争、同步失败和清理失败断言。

## 合同定位

- `src/contracts/schemas/foundation/portable-resource-path.schema.json`

[图谱目录](../README.md) · [本专题](./README.md) · [准入与发布的直接依赖](./file-dependencies.md)
