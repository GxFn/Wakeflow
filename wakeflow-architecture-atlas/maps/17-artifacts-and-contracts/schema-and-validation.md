---
diagramId: "ts-17-schema-and-validation"
viewType: "call-flow"
truthKind: "current-code"
reviewDepth: "L4"
verifiedAt: "2026-12-12"
baselineCommit: "095d1466"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
sourcePaths: ["tooling/codegen/helper-assets.ts", "tooling/codegen/refusal-reference.ts", "tooling/codegen/schema-types.ts"]
schemaPaths: []
testPaths: ["tests/codegen/helper-assets.test.ts", "tests/codegen/refusal-reference.test.ts", "tests/codegen/schema-types.test.ts"]
refreshTriggers: ["src/contracts/schemas/**/*.json", "src/contracts/generated/**/*.ts", "src/hosts/claude-code/assets/**/*.mjs"]
sourceFingerprint: "sha256:4cfda2affebf0f516e7d3752502c32a1e3dbccab3b649d0f9b967b59192c8774"
---

# 一百份 Schema 的生成边界

生成检查独立运行两轮，比较生成结果及源码中的派生文件。

```mermaid
flowchart TB
  accTitle: 一百份 Schema 的生成边界
  accDescr: 生成检查独立运行两轮，比较生成结果及源码中的派生文件。
    S["合同检查"]
    T["生成一轮"]
    U["合同目录"]
    V["发出模块"]
  S -->|"E-1704-01 生成两次"| T
  T -->|"E-1704-02 读取"| U
  T -->|"E-1704-03 生成"| V
```

### 本图术语说明

Schema 是可移植结构，生成模块供运行时校验和类型使用，跨记录关系仍由业务代码判断。

| 节点 | 文件与符号 | 图中含义 | 输入、输出与效果 |
| --- | --- | --- | --- |
| S | `tooling/codegen/schema-types.ts#checkSchemaTypes` | 合同检查 | 两次独立生成并与仓库输出比较 |
| T | `tooling/codegen/schema-types.ts#generateOnce` | 生成一轮 | 载入合同与引用关系，输出派生模块 |
| U | `tooling/codegen/schema-types.ts#loadSchemaCatalog` | 合同目录 | 收集 Schema 并校验引用 |
| V | `tooling/codegen/schema-types.ts#generateSchemaModule` | 发出模块 | 词法品牌与普通合同各有生成路径 |

### 逐边证据

| 编号 | 起点 → 终点 | 关系 | 代码依据 | 测试与断言 |
| --- | --- | --- | --- | --- |
| `E-1704-01` | S → T | 生成两次 | 分离两个输出根检查确定性 | `tests/codegen/schema-types.test.ts#checkSchemaTypes`，检查重复生成和派生文件漂移 |
| `E-1704-02` | T → U | 读取 | 只接受合同文件并检查标识与引用 | `tests/codegen/schema-types.test.ts#loadSchemaCatalog`，读合同目录核对引用闭合 |
| `E-1704-03` | T → V | 生成 | 普通合同和词法合同按对应路径发出模块 | 间接覆盖：`tests/codegen/schema-types.test.ts#checkSchemaTypes`，检查重复生成和派生文件漂移 |

配置 1、公共请求与结果 42、基础 6、治理 46、身份 1、工作区 4。

另有三份宿主脚本模板。`tooling/codegen/helper-assets.ts#assembleHelperAsset` 合并入口及共享片段，`tests/codegen/helper-assets.test.ts#checkHelperAssets` 比较已生成模板。拒绝参考由 `tooling/codegen/refusal-reference.ts#scanRefusalReasons` 取源码原因，见 `tests/codegen/refusal-reference.test.ts#scanRefusalReasons`。

[图谱目录](../README.md) · [本专题](./README.md) · [构建、检查和安装预检的直接导入](./file-dependencies.md) · [怎样判断制品与源码重建一致](./runtime-call-flow.md)
