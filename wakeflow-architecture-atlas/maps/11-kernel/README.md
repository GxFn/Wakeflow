---
diagramId: "ts-11-readme"
viewType: "vertical-slice"
truthKind: "current-code"
reviewDepth: "L2"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["reader", "maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["src/application/command/publication-tool.ts", "src/capabilities/demand/lifecycle.ts", "src/capabilities/demand/service.ts", "src/capabilities/endpoint/service.ts", "src/capabilities/evidence/service.ts", "src/entrypoints/wakeflow-public-mcp-tool.ts", "src/governance/demand/demand-append.ts", "src/kernel/command-shell.ts", "src/kernel/error.ts", "src/kernel/public-request.ts", "src/kernel/publication-transaction.ts", "src/kernel/redaction.ts", "src/kernel/workspace-operation-scope.ts"]
schemaPaths: []
testPaths: ["tests/kernel/command-shell.test.ts", "tests/kernel/publication-transaction.test.ts", "tests/kernel/workspace-operation-scope.test.ts"]
refreshTriggers: []
sourceFingerprint: "sha256:758cfdfa8e5f2a38ec25040eae778916450007dc2bc03e3a17abacc5551149d0"
---

# 同一条命令怎样避免误写或重复执行

公开工具共用一层命令处理代码。它解析请求、打开工作区、检查允许返回的内容，并在成功和失败时都释放资源。**具体任务是否满足条件，由各业务能力判断。**

先分辨调用属于哪一种。要做的事情不同，重试时所需的依据也不同。

| 调用意图 | 例子 | 重新调用时依据什么 |
| --- | --- | --- |
| 读取当前事实 | `wakeflow_status` | 重新观察。返回状态不改变 Demand，公共入口另记本机用量 |
| 应用一份计划 | `wakeflow_maintain_workspace` | 应用前复算并比较摘要。维护中断后按原操作号恢复 |
| 追加一个决定 | 规划任务或接受实现 | 同键先比请求内容，重复的请求读回已提交事件 |
| 操作一个端点 | `wakeflow_register_window_binding` | inspect 只读。换绑须核对旧绑定的身份和摘要 |

## 同样写着 apply，计划不满足条件时会怎样

| 传入的请求 | 执行分支 | 计划没有就绪时 |
| --- | --- | --- |
| `preview` | 计算计划并返回预览 | 返回状态与阻塞原因 |
| 带摘要的 `apply` | 先判断计划是否就绪，再比较摘要 | 未就绪报 `plan-blocked`，就绪但摘要不同报 `plan-drift` |
| 允许直接应用的命令省略摘要 | 现场计算，就绪时执行 | 返回预览形状和阻塞原因，未执行应用 |
| 普通命令省略应用摘要 | 在发布模式准入时拒绝 | `plan-digest-required`，还没有进入计划回调 |
| `recover` | 按合同指定的操作标识调用恢复 | 不重新计算一份新计划 |

只在 `src/kernel/publication-transaction.ts#runPublicationTransaction` 的适用范围内比较。创建工作、完成工作和登记证据允许直接应用。传了摘要就要核对。不同路径的断言见 `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`。入口组合的[快速需求](../10-end-to-end-business-flow/runtime-call-flow.md)另有自己的计划摘要。

## 以一条发布命令为例

“命令外壳”是包住具体业务回调的共用代码。“读取请求数据”只接受请求数据，随后由工具合同检查字段。工作区范围限制并发，结果边界阻止私有路径和句柄进入答复。

```mermaid
flowchart TB
  accTitle: 同一条命令怎样避免误写或重复执行
  accDescr: 能力层给出计划与效果，发布事务按模式调度，命令外壳统一管理准入和资源。
  subgraph G0["① 绑定发布规则"]
    A["装配发布工具"]
    P["发布事务"]
  end
  subgraph G1["② 选择执行模式"]
    K["命令外壳"]
    Q["读取请求数据"]
  end
  subgraph G2["③ 限制输入和结果"]
    U["工作区范围"]
    D["结果边界"]
  end
  A -->|"E-1101-01 绑定"| P
  P -->|"E-1101-02 进入"| K
  K -->|"E-1101-03 解析"| Q
  K -->|"E-1101-04 协调并发"| U
  K -->|"E-1101-05 检查可公开内容"| D
```

### 本图术语说明

planDigest 锁定预览内容。recover 只传规格指定的操作标识。声明 directApply 的命令可以省摘要，计划阻塞时返回预览，给摘要仍逐字比较。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| A | `src/application/command/publication-tool.ts#definePublicationTool` | 装配发布工具 | 绑定能力合同和规格 |
| P | `src/kernel/publication-transaction.ts#runPublicationTransaction` | 发布事务 | 区分预览、应用及凭操作标识恢复 |
| K | `src/kernel/command-shell.ts#runCommandShell` | 命令外壳 | 受理请求、执行切片并关闭资源 |
| Q | `src/kernel/public-request.ts#parsePublicRequestJson` | 读取请求数据 | 接受可解析的 JSON 值 |
| U | `src/kernel/workspace-operation-scope.ts#withWorkspaceOperationScope` | 工作区范围 | 取得操作权限或借用当前调用链 |
| D | `src/kernel/redaction.ts#assertPublicJson` | 结果边界 | 拦截工作区私有值 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1101-01` | A → P | 绑定 | 将规格与合同交给公共发布事务 | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1101-02` | P → K | 进入 | preview 使用 read，变更沿用事务规定的范围 | `tests/kernel/publication-transaction.test.ts#runPublicationTransaction`，验证摘要漂移、恢复不规划与直接应用受阻返回预览 |
| `E-1101-03` | K → Q | 解析 | 先读被动 JSON 和字节上限，再交合同解析 | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |
| `E-1101-04` | K → U | 协调并发 | 共享或独占经工作区准入，read 和 maintenance 直接执行上下文 | `tests/kernel/workspace-operation-scope.test.ts#withWorkspaceOperationScope`，核对嵌套、维护占位和超时分类 |
| `E-1101-05` | K → D | 检查可公开内容 | 上下文中补入私有值，检查返回 JSON 和结果大小 | `tests/kernel/command-shell.test.ts#runCommandShell`，核对解析、写前守卫、结果私有值及关闭顺序 |

请求摘要先去掉 root，再按规范 JSON 计算。非 read 请求在解析通过之后、打开根之前调用制品变更守卫。维护路径自行持门。

## 一份拒绝结果怎样读

先看 code 区别输入、前提、冲突或读写问题。再看 reason 和 path 定位哪一处检查失败。causeReason 只透露获准公开的下层原因，不复制任意异常文本。是否能直接重试还需看 retryable 和已提交记录。

[错误如何返回](runtime-call-flow.md) · [为什么共享范围不能升为独占](workspace-operation-scope.md) · [凭证扫描边界](privacy-boundary.md) · [投递观察的保留](hook-history.md)

[图谱目录](../README.md) · [外壳与作用域导入](./file-dependencies.md) · [异常怎样变成可返回的字段](./runtime-call-flow.md) · [嵌套范围和维护保留](./workspace-operation-scope.md) · [观察历史如何写入和读取](./hook-history.md) · [凭证扫描怎样保留原文位置](./privacy-boundary.md) · [基础原语](../02-foundation/README.md) · [配置与工作区](../03-configuration-workspace/README.md) · [公共入口与宿主](../09-public-mcp-host-seams/README.md) · [受管证据](../14-evidence/README.md)
