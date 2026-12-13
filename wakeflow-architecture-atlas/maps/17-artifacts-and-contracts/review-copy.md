---
diagramId: "ts-17-review-copy"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-13"
baselineCommit: "dfba763c"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/cli.ts", "tooling/codex/prepare.ts", "tooling/codex/profile.ts", "tooling/codex/run.ts", "tooling/codex/scan.ts"]
schemaPaths: []
testPaths: ["tests/tooling/codex/prepare.load.test.ts", "tests/tooling/codex/run.load.test.ts"]
refreshTriggers: ["tooling/codex/assets/*.md"]
sourceFingerprint: "sha256:e08a3ae318e30bc1196e00c991a490fadefd683b2336a93e748b81d2b669da80"
---

# 受限审阅副本的四个入口

维护 CLI 分派副本准备、进程运行、命令验证与已有记录扫描。

```mermaid
flowchart TB
  accTitle: 受限审阅副本的四个入口
  accDescr: 维护 CLI 分派副本准备、进程运行、命令验证与已有记录扫描。
    BE["维护命令"]
    BF["准备副本"]
    BG["受限运行"]
    BH["命令运行"]
    BI["记录扫描"]
  BE -->|"E-1712-01 准备"| BF
  BE -->|"E-1712-02 执行"| BG
  BE -->|"E-1712-03 执行命令"| BH
  BE -->|"E-1712-04 扫描"| BI
```

### 本图术语说明

tree 分出两个比较面，只有工作侧带构建。repo 取限定历史且无远端。read 只给提交文件，不复制依赖或构建。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| BE | `tooling/cli.ts#runCodexCommand` | 维护命令 | 将四个动作分派给独立入口 |
| BF | `tooling/codex/prepare.ts#prepareTask` | 准备副本 | 从给定提交提取所选布局 |
| BG | `tooling/codex/run.ts#runTask` | 受限运行 | 核对权限探测后启动进程 |
| BH | `tooling/codex/run.ts#sandboxTask` | 命令运行 | 以相同配置在工作目录内执行命令 |
| BI | `tooling/codex/scan.ts#scanTask` | 记录扫描 | 读事件与运行回执，统计命令和用量 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1712-01` | BE → BF | 准备 | 按命名提交提取 tree、repo 或 read，已存在工作目录时拒绝 | `tests/tooling/codex/prepare.load.test.ts#prepareTask`，核对三类副本的内容与拒绝复用 |
| `E-1712-02` | BE → BG | 执行 | 先探测目录限制、Node 与工作目录写入，未通过不启动模型 | 间接覆盖：`tests/tooling/codex/run.load.test.ts#invoke`，以替身调用命令，检查预检失败、再次运行拒绝及退出码 |
| `E-1712-03` | BE → BH | 执行命令 | 限定在工作目录或其子目录，返回子进程退出码 | 间接覆盖：`tests/tooling/codex/run.load.test.ts#invoke`，以替身调用命令，检查预检失败、再次运行拒绝及退出码 |
| `E-1712-04` | BE → BI | 扫描 | 读取运行记录和事件，汇总时长、用量及命令计数 | 间接覆盖：`tests/tooling/codex/run.load.test.ts#invoke`，以替身调用命令，检查预检失败、再次运行拒绝及退出码 |

运行要求模型和推理强度。已有运行回执时拒绝重跑。聚焦测试用替身检查命令与退出，不证明真实登录或模型答复。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
