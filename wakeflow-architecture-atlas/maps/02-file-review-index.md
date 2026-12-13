---
diagramId: "ts-review-index"
viewType: "evidence"
truthKind: "current-code"
reviewDepth: "L5"
verifiedAt: "2026-12-13"
baselineCommit: "dfba763c"
audience: ["maintainer"]
documentationOwner: "Wakeflow Architecture Atlas"
generatedBy: "mixed"
testEvidence: "anchored"
reviewSnapshot: "plans/review-2026-12-13-flows"
sourcePaths: ["src/**/*.mjs", "src/**/*.ts", "tooling/**/*.cjs", "tooling/**/*.mjs", "tooling/**/*.ts"]
schemaPaths: ["src/contracts/schemas/**/*.json"]
testPaths: ["tests/**/*"]
refreshTriggers: ["src/**/tsconfig*.json", "tooling/**/*.md", "tooling/**/*.json", "tooling/git-hooks/pre-push", "assets/release/version.json", ".dependency-cruiser.cjs"]
sourceFingerprint: "sha256:b3a108b3697cf4da4843a5e27de8ff65dcde138ccb96441b7df3a8d36d2067bf"
---

# 从文件定位到专题

`095d1466` · 1.4.12 · 2026-12-12。下表按仓库路径列出 471 份运行时手写 TS/MJS 和 101 份工具 TS/MJS/CJS，包含声明。源码库存按 Git 跟踪的文件计，表内的「引用页」只计在入门页或专题页的来源、合同、测试及触发清单中明确点名该文件的页面。“—”表示没有页面单独点名该文件。下表的引用页对应本轮内容，基线库存中的 pages 保留首次源码重审时的列表。

合入版本分支时（`ebb40097`，2026-12-13）按当时的内容重读了基线之后改过的两份工具文件：`tooling/live/round-facts.ts` 与 `tooling/testing/run-typescript-tests.ts`。这两行的 SHA-256 前缀是重读时的内容，其余各行与基线相同；基线文件库存保留基线时的摘要。经过见[本轮复核](../plans/review-2026-12-12-paths/ledger.md)末段。

[图谱入口](README.md) · [逐图台账](01-diagram-review-ledger.md) · [基线文件库存](../plans/review-2026-12-12-1.4.12/source-inventory.json) · [TS 静态邻接表](../plans/review-2026-12-12-1.4.12/import-graph.json) · [逐页依据](../plans/review-2026-12-12-depth/validation-provenance.md)

## 如何查

- 网页中输入 `withRootedReadWriteScope` 或 `E-0202-01`，选择 `rooted-read-write-scope.ts`。上游列出引用它的模块，下游列出它引用的模块。选择文件可继续走一层，浏览器后退回到上一层。符号和编号来自图中标注，范围小于静态邻接表。
- 从具体符号回查用页面的节点编号和边编号。文件名相同的服务按完整目录区分。
- 「入 / 出」分别为本目录 SWC 索引中直接引用此文件的模块数、该文件直接引用的模块数。657 个 TS 文件共 4,945 条不同的内部边，含类型引用和再导出。MJS、CJS、外部包、动态加载与测试引用不计在此图中。
- JSON 库存有 1,480 个文件。源码 679 份含 100 份 Schema、103 份生成模块与 5 份编译配置。工具 108 份另含 7 份非 TS/MJS/CJS 输入。测试 693 份含 547 份 `.test.ts`、75 份其他 TS 和 71 份其他材料。清单给出完整摘要，每页指纹另按文件名、内容及触发路径计算。

## 目录分布

| 目录 | 手写 TS / MJS / CJS | Schema | 生成 | 其他 |
| --- | ---: | ---: | ---: | ---: |
| src/foundation | 80 | 0 | 0 | 0 |
| src/contracts | 18 | 100 | 100 | 0 |
| src/kernel | 23 | 0 | 0 | 0 |
| src/configuration | 12 | 0 | 0 | 0 |
| src/governance | 128 | 0 | 0 | 0 |
| src/workspace | 76 | 0 | 0 | 0 |
| src/application | 18 | 0 | 0 | 0 |
| src/capabilities | 47 | 0 | 0 | 0 |
| src/hosts | 53 | 0 | 3 | 3 |
| src/entrypoints | 16 | 0 | 0 | 1 |
| src 根目录 | 0 | 0 | 0 | 1 |
| tooling | 101 | 0 | 0 | 7 |

## Schema 的入口

配置 1 份。公共输入、输出各 21 份，在[公共工具表](01-overall-architecture/review-evidence.md)按名称查。治理 46 份覆盖认领、事件、任务、测试、评审和发布记录。基础 6 份、身份 1 份、工作区 4 份。独立的[合同检查](17-artifacts-and-contracts/schema-and-validation.md)解释生成与使用。

## src/foundation

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/foundation/artifact/loaded-artifact-tree-identity.ts` | 6 / 11 | — | `58444725d4a6` |
| `src/foundation/artifact/loaded-artifact-tree-transfer-candidate.ts` | 1 / 10 | — | `346b268a19b4` |
| `src/foundation/artifact/loaded-artifact-tree-transfer-plan.ts` | 2 / 7 | — | `624b2257fe9b` |
| `src/foundation/crypto/canonical-json-sha256.ts` | 92 / 2 | — | `5e08946fd459` |
| `src/foundation/crypto/sha256-hasher.ts` | 3 / 3 | — | `4ee37552665a` |
| `src/foundation/crypto/sha256.ts` | 267 / 2 | — | `81d2f96dea1e` |
| `src/foundation/data/canonical-json.ts` | 7 / 3 | — | `1f8c5ee62419` |
| `src/foundation/data/deterministic-json-document.ts` | 36 / 2 | — | `0a9249711cc3` |
| `src/foundation/data/json-value.ts` | 90 / 2 | — | `26887225d402` |
| `src/foundation/data/passive-own-data.ts` | 27 / 1 | — | `58dffd908be5` |
| `src/foundation/error/module-error.ts` | 215 / 0 | — | `02378b948e04` |
| `src/foundation/event-sourcing/event-sourcing-version-evolution.ts` | 1 / 2 | — | `9ad99ac6b13d` |
| `src/foundation/filesystem/absolute-directory-materialization.ts` | 2 / 7 | — | `58fd27b5c90f` |
| `src/foundation/filesystem/absolute-directory-placement.ts` | 2 / 5 | — | `736a64798bde` |
| `src/foundation/filesystem/absolute-node-observation.ts` | 4 / 4 | — | `966abdfc9c4a` |
| `src/foundation/filesystem/bounded-directory-tree-scan.ts` | 3 / 6 | — | `7895c36512d2` |
| `src/foundation/filesystem/deterministic-json-file.ts` | 24 / 6 | — | `c7bcc1cfdf80` |
| `src/foundation/filesystem/directory-tree-candidate-inspection.ts` | 9 / 9 | [02·依赖](02-foundation/file-dependencies.md)、[02·整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | `93694d35f68a` |
| `src/foundation/filesystem/directory-tree-candidate-plan.ts` | 14 / 9 | — | `0d723c2dbafe` |
| `src/foundation/filesystem/durable-atomic-file-stage-address.ts` | 11 / 6 | — | `71d4909b56cf` |
| `src/foundation/filesystem/durable-atomic-file-stage-io.ts` | 2 / 11 | [02·依赖](02-foundation/file-dependencies.md)、[02·硬链接创建与残留分类](02-foundation/file-publication-and-recovery.md)、[02·调用](02-foundation/runtime-call-flow.md) | `ecef76c3bee0` |
| `src/foundation/filesystem/durable-atomic-file-stage-recovery.ts` | 8 / 12 | [02·依赖](02-foundation/file-dependencies.md)、[02·硬链接创建与残留分类](02-foundation/file-publication-and-recovery.md) | `dc97b8bbf5be` |
| `src/foundation/filesystem/durable-atomic-file-target-io.ts` | 1 / 7 | [02·依赖](02-foundation/file-dependencies.md)、[02·调用](02-foundation/runtime-call-flow.md) | `ba4f8548422c` |
| `src/foundation/filesystem/durable-atomic-file-write-contract.ts` | 37 / 6 | — | `237b41db82a2` |
| `src/foundation/filesystem/durable-atomic-file-write.ts` | 32 / 10 | [02·总览](02-foundation/README.md)、[02·依赖](02-foundation/file-dependencies.md)、[02·硬链接创建与残留分类](02-foundation/file-publication-and-recovery.md)、[02·调用](02-foundation/runtime-call-flow.md) | `cd512146fcaa` |
| `src/foundation/filesystem/durable-directory-materialization.ts` | 33 / 8 | — | `e8c5cf15af02` |
| `src/foundation/filesystem/durable-directory-tree-candidate-retirement.ts` | 4 / 14 | [02·整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | `4313558d568a` |
| `src/foundation/filesystem/durable-directory-tree-candidate.ts` | 2 / 9 | — | `b73eb36c1047` |
| `src/foundation/filesystem/durable-directory-tree-publication.ts` | 3 / 8 | [02·总览](02-foundation/README.md)、[02·依赖](02-foundation/file-dependencies.md)、[02·整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | `8d2c8fc7de15` |
| `src/foundation/filesystem/durable-file-candidate.ts` | 3 / 11 | — | `0e9f9905e1bb` |
| `src/foundation/filesystem/durable-file-copy-candidate.ts` | 2 / 11 | — | `e0359ee46174` |
| `src/foundation/filesystem/durable-regular-file-link.ts` | 1 / 10 | — | `0c9a158fe328` |
| `src/foundation/filesystem/durable-regular-file-settlement.ts` | 2 / 7 | — | `280cc9acdaf3` |
| `src/foundation/filesystem/durable-resource-entry-settlement.ts` | 4 / 6 | — | `2fd03b55ce65` |
| `src/foundation/filesystem/durable-resource-rename.ts` | 4 / 10 | [02·依赖](02-foundation/file-dependencies.md)、[02·整树发布与精确退休](02-foundation/tree-publication-and-recovery.md) | `8369c112ab57` |
| `src/foundation/filesystem/durable-source-transition-steps.ts` | 2 / 6 | — | `475aebf96fce` |
| `src/foundation/filesystem/exact-regular-file-unlink.ts` | 24 / 9 | — | `ec2a584c2028` |
| `src/foundation/filesystem/file-byte-range.ts` | 1 / 2 | — | `bba4cdeb3547` |
| `src/foundation/filesystem/file-node-snapshot.ts` | 76 / 3 | — | `712e26311693` |
| `src/foundation/filesystem/filesystem-mutation.ts` | 12 / 0 | — | `2043f08157df` |
| `src/foundation/filesystem/kernel-file-lock.ts` | 16 / 11 | [02·总览](02-foundation/README.md)、[02·依赖](02-foundation/file-dependencies.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md) | `d0d1fdf65a6a` |
| `src/foundation/filesystem/portable-resource-path.ts` | 151 / 2 | — | `b3c2b0bdabc5` |
| `src/foundation/filesystem/private-file-append.ts` | 1 / 4 | — | `33ebfa1fac60` |
| `src/foundation/filesystem/private-mode-convergence.ts` | 2 / 8 | — | `0cd3886a2082` |
| `src/foundation/filesystem/private-node-policy.ts` | 16 / 2 | — | `d540c7fe21d6` |
| `src/foundation/filesystem/rooted-directory-tree-removal.ts` | 5 / 6 | — | `9aa4234911f1` |
| `src/foundation/filesystem/rooted-directory.ts` | 170 / 6 | — | `d4fc17a6b2ae` |
| `src/foundation/filesystem/rooted-exact-resource-handle.ts` | 6 / 5 | — | `5df2c51507d3` |
| `src/foundation/filesystem/rooted-read-write-scope.ts` | 1 / 8 | [02·总览](02-foundation/README.md)、[02·依赖](02-foundation/file-dependencies.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md)、[11·依赖](11-kernel/file-dependencies.md)、[11·嵌套范围和维护保留](11-kernel/workspace-operation-scope.md) | `65741de1e298` |
| `src/foundation/filesystem/rooted-resource-parent-handle.ts` | 16 / 5 | — | `5d4b2193bf0c` |
| `src/foundation/filesystem/stable-directory-read.ts` | 34 / 7 | — | `90e6df2a8111` |
| `src/foundation/filesystem/stable-file-read.ts` | 59 / 9 | [02·总览](02-foundation/README.md)、[02·调用](02-foundation/runtime-call-flow.md) | `db6c310c03dd` |
| `src/foundation/filesystem/stable-resource-tree-read.ts` | 5 / 8 | — | `6c175d0d4469` |
| `src/foundation/filesystem/strict-text-file.ts` | 28 / 5 | — | `dbf39bd9d141` |
| `src/foundation/filesystem/whole-file-content-transition.ts` | 1 / 3 | — | `36e5f2c7eecd` |
| `src/foundation/git/git-commit-observation.ts` | 2 / 7 | — | `78f867c6f5fd` |
| `src/foundation/git/git-ignore-candidate-observation.ts` | 1 / 8 | — | `ec295e44d5c4` |
| `src/foundation/git/git-ignore-observation.ts` | 2 / 6 | — | `e231efa55963` |
| `src/foundation/git/git-object-id.ts` | 4 / 4 | — | `f358fd841ac6` |
| `src/foundation/git/git-read-only-process.ts` | 2 / 4 | — | `befe761cea0f` |
| `src/foundation/identity/uuid-v4.ts` | 120 / 4 | [01·依赖](01-overall-architecture/file-dependencies.md) | `a5d64786d98d` |
| `src/foundation/node/abort-signal.ts` | 130 / 0 | — | `b7206f051106` |
| `src/foundation/node/advisory-lock-flags.ts` | 1 / 0 | [02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md) | `8fab93d87617` |
| `src/foundation/node/current-user.ts` | 21 / 0 | — | `cfb06269a7da` |
| `src/foundation/node/filesystem-type.ts` | 1 / 0 | — | `122172412077` |
| `src/foundation/node/node-system-error.ts` | 23 / 0 | — | `f2c32ee6ee23` |
| `src/foundation/node/process-instance.ts` | 4 / 1 | — | `40bb4a1fce74` |
| `src/foundation/node/user-home-directory.ts` | 1 / 0 | — | `9d313629c4fb` |
| `src/foundation/numeric/byte-count.ts` | 62 / 1 | — | `3edb589e5860` |
| `src/foundation/resource/resource-processing-contract.ts` | 19 / 2 | — | `401e73eca6e5` |
| `src/foundation/schema/runtime-json-schema.ts` | 134 / 3 | — | `49a09842692c` |
| `src/foundation/text/bounded-text.ts` | 12 / 0 | — | `00a07c39aada` |
| `src/foundation/text/canonical-text.ts` | 19 / 0 | — | `440d053025ea` |
| `src/foundation/text/markdown-json-string-literal.ts` | 4 / 1 | — | `dde05295216f` |
| `src/foundation/text/utf8.ts` | 69 / 1 | — | `2218dcf1d1f1` |
| `src/foundation/time/monotonic-clock.ts` | 4 / 1 | — | `8c9167afd9c3` |
| `src/foundation/time/monotonic-deadline.ts` | 2 / 2 | — | `7a350d16071f` |
| `src/foundation/time/monotonic-duration.ts` | 4 / 1 | — | `55277886ec29` |
| `src/foundation/time/utc-instant.ts` | 50 / 2 | — | `4d6e5d075b85` |
| `src/foundation/time/wall-clock.ts` | 21 / 2 | — | `b9d332d19c9b` |

## src/contracts

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/contracts/identity/demand-event-stream-position.ts` | 20 / 1 | — | `0271f99c1044` |
| `src/contracts/identity/wakeflow-durable-id.ts` | 133 / 3 | [01·依赖](01-overall-architecture/file-dependencies.md) | `ebe0bc83ffcf` |
| `src/contracts/identity/wakeflow-typed-id-prefixes.ts` | 3 / 0 | — | `556639041b15` |
| `src/contracts/identity/wakeflow-window-host-binding-id.ts` | 9 / 3 | — | `393a4e78216e` |
| `src/contracts/vocabulary/evidence-kinds.ts` | 6 / 0 | — | `a5b04970b16c` |
| `src/contracts/vocabulary/requirement-sections.ts` | 3 / 0 | — | `086234b96bae` |
| `src/contracts/vocabulary/review-identifiers.ts` | 4 / 0 | — | `49b6ea84ba0f` |
| `src/contracts/vocabulary/test-step-vocabulary.ts` | 10 / 0 | [08·总览](08-real-environment-testing/README.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[08·调用](08-real-environment-testing/runtime-call-flow.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `7122d37dbdeb` |
| `src/contracts/vocabulary/wakeflow-config-identity.ts` | 7 / 0 | — | `1aff5b17cf1f` |
| `src/contracts/vocabulary/wakeflow-error-code.ts` | 9 / 0 | — | `a144a0087d04` |
| `src/contracts/vocabulary/wakeflow-hook-protocol.ts` | 4 / 0 | — | `a0dd4915a5cc` |
| `src/contracts/vocabulary/wakeflow-host-id.ts` | 39 / 0 | — | `0946ac2c1c9f` |
| `src/contracts/vocabulary/wakeflow-host-worktree-launch.ts` | 2 / 0 | — | `21126833bb60` |
| `src/contracts/vocabulary/wakeflow-role-tool-access.ts` | 10 / 1 | [项目总览](00-project-overview.md)、[01·总览](01-overall-architecture/README.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[09·调用](09-public-mcp-host-seams/runtime-call-flow.md)、[10·总览](10-end-to-end-business-flow/README.md) | `f3bc3368ba9c` |
| `src/contracts/vocabulary/wakeflow-runtime-engines.ts` | 1 / 0 | — | `1f7efbc63d86` |
| `src/contracts/vocabulary/wakeflow-target-phases.ts` | 12 / 0 | [核心对象](00-core-objects.md)、[06·总览](06-implementation-delivery-review/README.md)、[06·依赖](06-implementation-delivery-review/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md) | `8cd0176fd16b` |
| `src/contracts/vocabulary/wakeflow-tool-names.ts` | 14 / 0 | [项目总览](00-project-overview.md)、[01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[01·调用](01-overall-architecture/runtime-call-flow.md) | `6c9614d96f4d` |
| `src/contracts/vocabulary/wakeflow-window-judgment.ts` | 5 / 0 | — | `37abb3de45e1` |

## src/kernel

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/kernel/active-layout.ts` | 5 / 10 | — | `257eff075e5a` |
| `src/kernel/command-shell.ts` | 21 / 15 | [01·依赖](01-overall-architecture/file-dependencies.md)、[01·调用](01-overall-architecture/runtime-call-flow.md)、[02·总览](02-foundation/README.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md)、[11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md)、[11·调用](11-kernel/runtime-call-flow.md) | `78ca3176d686` |
| `src/kernel/error.ts` | 72 / 4 | [01·依赖](01-overall-architecture/file-dependencies.md)、[11·总览](11-kernel/README.md)、[11·调用](11-kernel/runtime-call-flow.md) | `85c97716f42d` |
| `src/kernel/helper-observation-file.ts` | 4 / 13 | — | `3863d6ebb209` |
| `src/kernel/hook-observation-directory.ts` | 1 / 9 | — | `7799ce818d7a` |
| `src/kernel/hook-observations.ts` | 19 / 26 | [06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[09·会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md)、[11·观察历史如何写入和读取](11-kernel/hook-history.md) | `3ab36a29630f` |
| `src/kernel/ids.ts` | 12 / 3 | — | `c06bf20268f9` |
| `src/kernel/incident.ts` | 3 / 17 | [11·调用](11-kernel/runtime-call-flow.md) | `4c3941728865` |
| `src/kernel/layout.ts` | 47 / 5 | — | `0502d72893c2` |
| `src/kernel/legacy-error-families.ts` | 1 / 1 | — | `50f7e03974fe` |
| `src/kernel/limits.ts` | 6 / 3 | — | `75ba8455f9d3` |
| `src/kernel/markdown-sections.ts` | 3 / 2 | — | `4f58c8afaa20` |
| `src/kernel/next-projection.ts` | 19 / 1 | — | `d8a750e65e27` |
| `src/kernel/privacy-scan.ts` | 5 / 0 | [11·凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md)、[14·确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | `bbf9bda3da88` |
| `src/kernel/prompt-digest.ts` | 11 / 3 | [06·依赖](06-implementation-delivery-review/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md) | `5d4076c6dd20` |
| `src/kernel/public-request.ts` | 3 / 2 | [11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md) | `bf594b8828f2` |
| `src/kernel/publication-transaction.ts` | 7 / 7 | [11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md)、[13·确认页何时可以展示正文](13-requirement/privacy-preview.md) | `bacfca9017a0` |
| `src/kernel/redaction.ts` | 2 / 2 | [11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md)、[11·凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md) | `05aa5e7d8efd` |
| `src/kernel/tool-registry.ts` | 15 / 5 | [01·调用](01-overall-architecture/runtime-call-flow.md) | `ea3f9ab634d3` |
| `src/kernel/wakeflow-artifact-identity.ts` | 22 / 2 | — | `425dd9958f59` |
| `src/kernel/workspace-locks.ts` | 22 / 7 | — | `8dd9acfdd585` |
| `src/kernel/workspace-operation-scope.ts` | 5 / 13 | [02·总览](02-foundation/README.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md)、[11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md)、[11·嵌套范围和维护保留](11-kernel/workspace-operation-scope.md) | `423c5bed5506` |
| `src/kernel/workspace-resource-declaration.ts` | 19 / 5 | — | `36607fd8d4bd` |

## src/configuration

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/configuration/wakeflow-config-authority-publication.ts` | 1 / 13 | — | `b29080c4097e` |
| `src/configuration/wakeflow-config-authority-replacement-contract.ts` | 3 / 15 | — | `5248518fabc3` |
| `src/configuration/wakeflow-config-authority-replacement.ts` | 2 / 10 | [03·依赖](03-configuration-workspace/file-dependencies.md)、[03·配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md)、[15·依赖](15-pod/file-dependencies.md)、[15·调用](15-pod/runtime-call-flow.md) | `053fec9ba47c` |
| `src/configuration/wakeflow-config-authority-retirement.ts` | 1 / 9 | [03·总览](03-configuration-workspace/README.md) | `663fd0db564f` |
| `src/configuration/wakeflow-config-authority-snapshot.ts` | 35 / 18 | [15·总览](15-pod/README.md) | `4fea15defe64` |
| `src/configuration/wakeflow-config-detach.ts` | 3 / 3 | — | `d611a36e7098` |
| `src/configuration/wakeflow-config-document.ts` | 6 / 3 | — | `10eca21a0543` |
| `src/configuration/wakeflow-config-resource-catalog.ts` | 1 / 2 | — | `8ce4824834eb` |
| `src/configuration/wakeflow-config-root-placement.ts` | 11 / 4 | — | `290122fbeed0` |
| `src/configuration/wakeflow-config.ts` | 61 / 9 | [01·依赖](01-overall-architecture/file-dependencies.md)、[03·总览](03-configuration-workspace/README.md) | `558bd73ba688` |
| `src/configuration/wakeflow-fresh-config-selection.ts` | 1 / 9 | — | `b097c0299584` |
| `src/configuration/wakeflow-workspace-authority.ts` | 10 / 4 | — | `9c8d9eda6a61` |

## src/governance

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/governance/controller/demand-controller-route.ts` | 4 / 14 | [05·依赖](05-tasking-slice/file-dependencies.md)、[05·缺口怎样进入下一步](05-tasking-slice/planning-frontier.md) | `4e8d4c6c6eaa` |
| `src/governance/delivery/delivery-envelope.ts` | 14 / 29 | [核心对象](00-core-objects.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md) | `9ecabbc68458` |
| `src/governance/delivery/delivery-outcome.ts` | 9 / 14 | [06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md) | `aacf467f2af5` |
| `src/governance/delivery/delivery-prompt-capacity.ts` | 3 / 4 | — | `5296752e3822` |
| `src/governance/delivery/delivery-rearm.ts` | 8 / 15 | [06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md) | `6d5c42b0d024` |
| `src/governance/delivery/work-claims.ts` | 14 / 23 | [06·总览](06-implementation-delivery-review/README.md)、[06·依赖](06-implementation-delivery-review/file-dependencies.md) | `471a784f92e2` |
| `src/governance/demand/delivery-permit-prompt-file.ts` | 2 / 14 | — | `75a1682c5ecf` |
| `src/governance/demand/demand-acceptance-coverage.ts` | 5 / 13 | [核心对象](00-core-objects.md)、[05·总览](05-tasking-slice/README.md)、[10·总览](10-end-to-end-business-flow/README.md)、[13·总览](13-requirement/README.md) | `1128944c979e` |
| `src/governance/demand/demand-append.ts` | 5 / 17 | [项目总览](00-project-overview.md)、[设计原则](00-design-principles.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md)、[11·总览](11-kernel/README.md) | `e973f1efa2d1` |
| `src/governance/demand/demand-archive-locator.ts` | 8 / 17 | — | `730e1a9d473d` |
| `src/governance/demand/demand-archive-measures.ts` | 4 / 0 | — | `a2176d56fcd3` |
| `src/governance/demand/demand-interruption.ts` | 3 / 22 | [04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md) | `e0e0f77c993a` |
| `src/governance/demand/demand-lifecycle-journal-reading.ts` | 6 / 19 | — | `ed61a109ba5e` |
| `src/governance/demand/demand-lifecycle-journal-residue.ts` | 1 / 18 | — | `a8a3cd5b408b` |
| `src/governance/demand/demand-operation-authority-context.ts` | 16 / 14 | — | `6c086b6bee9f` |
| `src/governance/demand/demand-planning-facts.ts` | 2 / 7 | [05·总览](05-tasking-slice/README.md)、[05·依赖](05-tasking-slice/file-dependencies.md)、[05·缺口怎样进入下一步](05-tasking-slice/planning-frontier.md) | `48c88f6b9d3f` |
| `src/governance/demand/demand-post-acceptance-route.ts` | 3 / 11 | — | `427be7d97ddd` |
| `src/governance/demand/demand-resource-catalog.ts` | 5 / 8 | — | `800c3ba77d29` |
| `src/governance/demand/demand-result-review-snapshot.ts` | 9 / 14 | — | `454d2bb53967` |
| `src/governance/demand/demand-runtime-recovery.ts` | 1 / 20 | — | `0bc1e2f197d7` |
| `src/governance/demand/demand-test-step-views.ts` | 3 / 5 | [08·总览](08-real-environment-testing/README.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `21dc9c2f1e29` |
| `src/governance/demand/demand-verify-gates.ts` | 4 / 21 | [16·依赖](16-observation/file-dependencies.md)、[16·调用](16-observation/runtime-call-flow.md) | `eb914b9424b1` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.ts` | 11 / 10 | — | `eb0ba37e1e09` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-command-handler.ts` | 4 / 11 | [设计原则](00-design-principles.md)、[04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md) | `529667229abc` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-decider.ts` | 11 / 31 | [04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[07·总览](07-review-rework-completion/README.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md) | `c34eaf1784c1` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.ts` | 3 / 41 | [04·调用](04-governance-event-sourcing/runtime-call-flow.md) | `30a39bea367c` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-event.ts` | 7 / 36 | [04·调用](04-governance-event-sourcing/runtime-call-flow.md) | `8ba188485619` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-paths.ts` | 12 / 5 | — | `9c3e97c79e9b` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-persisted-event-envelope.ts` | 6 / 12 | — | `0348383ff127` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-repository.ts` | 20 / 22 | [设计原则](00-design-principles.md)、[04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md)、[05·调用](05-tasking-slice/runtime-call-flow.md) | `af24538cb88d` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-root-authority.ts` | 18 / 21 | — | `4c72afd2ab05` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-root-inventory.ts` | 2 / 12 | — | `4329b494577b` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-snapshot.ts` | 2 / 21 | [04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md) | `8030eaa49be7` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-state-version.ts` | 5 / 1 | — | `767e7c4daccb` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-stored-event.ts` | 6 / 9 | — | `ab1143064f11` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-upcaster.ts` | 9 / 3 | [04·调用](04-governance-event-sourcing/runtime-call-flow.md) | `9f1322a6ae58` |
| `src/governance/demand/event-sourcing/demand-event-sourcing-version-compatibility.ts` | 1 / 4 | — | `7cbb39557993` |
| `src/governance/demand/event-sourcing/demand-event-stream-commit.ts` | 17 / 23 | [04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md) | `76522378a784` |
| `src/governance/demand/event-sourcing/demand-event-stream-index.ts` | 2 / 16 | — | `b5e354ce5dba` |
| `src/governance/demand/event-sourcing/demand-file-event-snapshot-store.ts` | 2 / 22 | — | `ba03b53ecf92` |
| `src/governance/demand/event-sourcing/demand-file-event-store-contract.ts` | 11 / 7 | — | `e2c8602265b0` |
| `src/governance/demand/event-sourcing/demand-file-event-store-reader.ts` | 2 / 15 | — | `af2f3594bd16` |
| `src/governance/demand/event-sourcing/demand-file-event-store.ts` | 4 / 22 | [04·依赖](04-governance-event-sourcing/file-dependencies.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[04·状态与恢复](04-governance-event-sourcing/state-and-recovery.md) | `962073a233c8` |
| `src/governance/demand/event-sourcing/demand-stage-residue.ts` | 4 / 14 | — | `3f1d2dcf2f16` |
| `src/governance/demand/managed-evidence/managed-evidence-publication-transaction-store.ts` | 5 / 17 | — | `c435808d8325` |
| `src/governance/demand/managed-evidence/managed-evidence-publication-transaction.ts` | 9 / 18 | — | `ede4ce3443b7` |
| `src/governance/demand/managed-evidence/managed-evidence-record-set-inventory.ts` | 1 / 15 | — | `ad3f2fb251e5` |
| `src/governance/demand/model/demand-aggregate-state-delivery.ts` | 3 / 10 | [06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md) | `faed0969e17e` |
| `src/governance/demand/model/demand-aggregate-state-lifecycle.ts` | 4 / 7 | [核心对象](00-core-objects.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md)、[10·状态与恢复](10-end-to-end-business-flow/state-and-recovery.md) | `38beda8a1102` |
| `src/governance/demand/model/demand-aggregate-state-model.ts` | 25 / 16 | — | `d53ca2d39f48` |
| `src/governance/demand/model/demand-aggregate-state-result.ts` | 1 / 6 | [06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md) | `1ad59920f743` |
| `src/governance/demand/model/demand-aggregate-state-review.ts` | 2 / 4 | [07·总览](07-review-rework-completion/README.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `c814b6431b49` |
| `src/governance/demand/model/demand-aggregate-state-wire.ts` | 10 / 24 | — | `dc6325c24519` |
| `src/governance/demand/model/demand-authority.ts` | 7 / 18 | — | `d0ed1fa14fad` |
| `src/governance/demand/model/demand-identity.ts` | 8 / 17 | [核心对象](00-core-objects.md) | `356474036c4d` |
| `src/governance/demand/publication/demand-active-guard.ts` | 6 / 20 | [04·总览](04-governance-event-sourcing/README.md) | `e2cac0c0ff7c` |
| `src/governance/demand/publication/demand-event-sourcing-publication-contract.ts` | 5 / 6 | — | `5046d1f66666` |
| `src/governance/demand/publication/demand-event-sourcing-publication-package.ts` | 1 / 5 | [04·总览](04-governance-event-sourcing/README.md) | `b88e3a5629eb` |
| `src/governance/demand/publication/demand-event-sourcing-publication-service.ts` | 1 / 18 | [04·总览](04-governance-event-sourcing/README.md) | `0e821819443a` |
| `src/governance/demand/publication/demand-event-sourcing-publication-stage.ts` | 1 / 23 | [04·总览](04-governance-event-sourcing/README.md) | `ac1106bb4c19` |
| `src/governance/demand/publication/demand-event-sourcing-publication-storage.ts` | 3 / 26 | — | `ef19aec3832d` |
| `src/governance/demand/publication/demand-event-sourcing-publication-transaction.ts` | 6 / 24 | — | `8953bb62e801` |
| `src/governance/demand/publication/demand-publication-paths.ts` | 7 / 3 | — | `4291c1e2b7d7` |
| `src/governance/demand/task-package-projection-store.ts` | 1 / 19 | [05·总览](05-tasking-slice/README.md)、[05·依赖](05-tasking-slice/file-dependencies.md)、[05·调用](05-tasking-slice/runtime-call-flow.md) | `f7c8d7686fe1` |
| `src/governance/evidence-publication/managed-evidence-capture-planning-service.ts` | 2 / 28 | [11·凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md)、[14·总览](14-evidence/README.md)、[14·依赖](14-evidence/file-dependencies.md)、[14·确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | `f18d520f5bfc` |
| `src/governance/evidence-publication/managed-evidence-commit-recording.ts` | 1 / 8 | [14·确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | `9aea8ecf1746` |
| `src/governance/evidence-publication/managed-evidence-publication-application-service.ts` | 2 / 20 | [14·总览](14-evidence/README.md)、[14·依赖](14-evidence/file-dependencies.md)、[14·调用](14-evidence/runtime-call-flow.md) | `2af1da659195` |
| `src/governance/evidence-publication/managed-evidence-publication-payload-materializer.ts` | 1 / 16 | [14·调用](14-evidence/runtime-call-flow.md) | `f14d47dd9755` |
| `src/governance/evidence-publication/managed-evidence-publication-record-publisher.ts` | 1 / 15 | — | `090eef03ecaa` |
| `src/governance/evidence-publication/managed-evidence-publication-stage-materializer.ts` | 1 / 21 | [14·调用](14-evidence/runtime-call-flow.md) | `489e239e80c9` |
| `src/governance/evidence-publication/managed-evidence-publication-transaction-settlement.ts` | 1 / 17 | [14·总览](14-evidence/README.md)、[14·依赖](14-evidence/file-dependencies.md)、[14·调用](14-evidence/runtime-call-flow.md) | `ea5091a7e121` |
| `src/governance/evidence/managed-evidence-capture-plan.ts` | 4 / 6 | — | `85c4a6c3ed85` |
| `src/governance/evidence/managed-evidence-commit-observation.ts` | 2 / 6 | [14·总览](14-evidence/README.md)、[14·确认能解除哪些内容阻塞](14-evidence/privacy-and-source-consistency.md) | `9c9314dba90b` |
| `src/governance/evidence/managed-evidence-configured-source-root.ts` | 4 / 8 | — | `8e94ad6d3557` |
| `src/governance/evidence/managed-evidence-event-identity.ts` | 2 / 2 | — | `5776f07ef918` |
| `src/governance/evidence/managed-evidence-manifest.ts` | 14 / 22 | — | `29f2269689ef` |
| `src/governance/evidence/managed-evidence-record-reader.ts` | 2 / 16 | [核心对象](00-core-objects.md)、[14·总览](14-evidence/README.md) | `68b41f1b9cff` |
| `src/governance/evidence/managed-evidence-record-tree-plan.ts` | 6 / 11 | — | `98857bb342c2` |
| `src/governance/evidence/managed-evidence-resource-catalog.ts` | 3 / 5 | — | `67a2ae5e489a` |
| `src/governance/evidence/managed-evidence-resource-paths.ts` | 14 / 4 | — | `d702682b9a2f` |
| `src/governance/evidence/managed-evidence-source-projection.ts` | 2 / 4 | [14·总览](14-evidence/README.md) | `5300f452985e` |
| `src/governance/evidence/managed-evidence-source-selection.ts` | 6 / 10 | — | `6fac92493cf2` |
| `src/governance/ledger/ledger-authority-layout.ts` | 5 / 10 | — | `41966f3273de` |
| `src/governance/ledger/ledger-authority-paths.ts` | 9 / 3 | — | `5b428bbba03b` |
| `src/governance/ledger/ledger-authority-reader.ts` | 6 / 19 | — | `13e64111641e` |
| `src/governance/ledger/ledger-authority-record.ts` | 12 / 16 | — | `137c15dbd0c2` |
| `src/governance/ledger/ledger-authority-storage-policy.ts` | 7 / 1 | — | `170ab033476d` |
| `src/governance/ledger/ledger-authority-store-contract.ts` | 16 / 9 | — | `72a0471c3d0b` |
| `src/governance/ledger/ledger-authority-store.ts` | 17 / 7 | [13·依赖](13-requirement/file-dependencies.md)、[13·调用](13-requirement/runtime-call-flow.md) | `1d2e328ebbbd` |
| `src/governance/ledger/ledger-record-publication-storage.ts` | 1 / 14 | — | `cf1d94199cbd` |
| `src/governance/ledger/ledger-record-publisher.ts` | 1 / 11 | [13·依赖](13-requirement/file-dependencies.md)、[13·调用](13-requirement/runtime-call-flow.md) | `6daf71f6f200` |
| `src/governance/ledger/ledger-resource-catalog.ts` | 4 / 6 | — | `6422f0e86eed` |
| `src/governance/ledger/requirement-acceptance.ts` | 7 / 2 | — | `d1ba0a2ef718` |
| `src/governance/ledger/requirement-board.ts` | 16 / 29 | [13·总览](13-requirement/README.md)、[13·依赖](13-requirement/file-dependencies.md) | `d2ec53acf78c` |
| `src/governance/ledger/requirement-lineage.ts` | 5 / 10 | — | `69d0e7fe3721` |
| `src/governance/lifecycle/demand-completion.ts` | 4 / 14 | — | `b562c9a9d5cf` |
| `src/governance/observation/archived-demand-observation.ts` | 3 / 9 | — | `2d641e993255` |
| `src/governance/observation/demand-archive-page.ts` | 1 / 19 | — | `ec08e58834d1` |
| `src/governance/observation/demand-archive-timeline.ts` | 2 / 1 | — | `4b3ee95aafcf` |
| `src/governance/observation/demand-attention-text.ts` | 3 / 2 | — | `dfc38671f1d5` |
| `src/governance/observation/demand-judgment-records.ts` | 3 / 12 | — | `6db2fde204e1` |
| `src/governance/observation/demand-judgment.ts` | 6 / 0 | — | `9c80685956c3` |
| `src/governance/observation/demand-user-questions.ts` | 2 / 2 | — | `5276b0648533` |
| `src/governance/observation/ledger-reading-pages.ts` | 2 / 23 | — | `8370ed0e0cc3` |
| `src/governance/pod/pod-mutation-lock.ts` | 4 / 5 | [15·调用](15-pod/runtime-call-flow.md) | `d821f1713fdb` |
| `src/governance/pod/pod-state.ts` | 3 / 2 | [项目总览](00-project-overview.md)、[15·总览](15-pod/README.md)、[15·依赖](15-pod/file-dependencies.md) | `04c2c478f738` |
| `src/governance/pod/pod-worktree-receipts.ts` | 10 / 26 | [12·会话开始与检出准入分两步](12-endpoint/execution-roots.md)、[12·依赖](12-endpoint/file-dependencies.md)、[15·总览](15-pod/README.md)、[15·依赖](15-pod/file-dependencies.md)、[15·调用](15-pod/runtime-call-flow.md) | `bcf792c898b7` |
| `src/governance/pod/worktree-disposal.ts` | 2 / 2 | — | `8dd133c3ce33` |
| `src/governance/result/implementation-target-result-report.ts` | 5 / 19 | — | `d3829205a606` |
| `src/governance/result/implementation-target-result.ts` | 2 / 7 | — | `08336913addb` |
| `src/governance/result/target-result-callback.ts` | 6 / 12 | [设计原则](00-design-principles.md)、[07·总览](07-review-rework-completion/README.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md)、[07·依赖](07-review-rework-completion/file-dependencies.md)、[07·调用](07-review-rework-completion/runtime-call-flow.md) | `609f36d37ca3` |
| `src/governance/result/target-result-outside-instructions.ts` | 3 / 0 | — | `8e79d5b68a67` |
| `src/governance/result/target-result-report-contract.ts` | 5 / 3 | — | `469b37c99147` |
| `src/governance/result/target-result.ts` | 14 / 25 | [核心对象](00-core-objects.md) | `2e33a4653c88` |
| `src/governance/result/target-session-prompts.ts` | 5 / 2 | — | `8f8cedfa42c2` |
| `src/governance/result/test-step-view.ts` | 7 / 4 | [08·总览](08-real-environment-testing/README.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[08·调用](08-real-environment-testing/runtime-call-flow.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `dce3e4c96b57` |
| `src/governance/result/test-target-result-report.ts` | 4 / 17 | [08·调用](08-real-environment-testing/runtime-call-flow.md) | `d116e3b95ae3` |
| `src/governance/result/test-target-result.ts` | 1 / 10 | [08·总览](08-real-environment-testing/README.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `1d482814633d` |
| `src/governance/review/controller-implementation-review-decision.ts` | 7 / 19 | [核心对象](00-core-objects.md) | `87fbd22b65d5` |
| `src/governance/review/controller-product-defect-remediation-authorization.ts` | 5 / 17 | — | `9a14d696996b` |
| `src/governance/review/controller-review-decision-contract.ts` | 5 / 9 | — | `65275cdfab93` |
| `src/governance/review/controller-review-decision.ts` | 8 / 6 | — | `47a21e6cbe6a` |
| `src/governance/review/controller-test-review-decision.ts` | 5 / 19 | — | `2af58c88afe4` |
| `src/governance/review/target-delivery-product-defect-remediation-context.ts` | 2 / 4 | — | `1db66c4f59e2` |
| `src/governance/review/target-delivery-rework-context.ts` | 2 / 4 | — | `24419866cf8a` |
| `src/governance/tasking/task-package-projection-paths.ts` | 8 / 4 | — | `3e674dc96d31` |
| `src/governance/tasking/task-package.ts` | 23 / 19 | [核心对象](00-core-objects.md) | `a99ad84de2a5` |
| `src/governance/testing/test-execution-attempt.ts` | 8 / 8 | [08·总览](08-real-environment-testing/README.md) | `61620cd6e715` |

## src/workspace

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/workspace/active-projection/active-projection.ts` | 6 / 27 | [16·状态读取与变更后刷新](16-observation/projection-recovery.md) | `351a1c677944` |
| `src/workspace/active-projection/wakeflow-active-fresh-projection.ts` | 2 / 3 | — | `b0eba6611a74` |
| `src/workspace/host-runtime/wakeflow-host-assets.ts` | 3 / 3 | — | `3d4a82e126a8` |
| `src/workspace/host-runtime/wakeflow-host-capability-layout-authority.ts` | 3 / 8 | — | `063cb04f2a5b` |
| `src/workspace/host-runtime/wakeflow-host-capability-layout-materialization.ts` | 2 / 14 | — | `9e723b4573e3` |
| `src/workspace/host-runtime/wakeflow-window-locator-store.ts` | 2 / 19 | [12·调用](12-endpoint/runtime-call-flow.md) | `d06a45694a4e` |
| `src/workspace/host-runtime/wakeflow-window-transport-port.ts` | 8 / 5 | [01·总览](01-overall-architecture/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md) | `0587c64ef6e2` |
| `src/workspace/host/wakeflow-host.ts` | 22 / 10 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[09·总览](09-public-mcp-host-seams/README.md) | `d7bccceb783f` |
| `src/workspace/host/wakeflow-window-route.ts` | 3 / 21 | [项目总览](00-project-overview.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[09·项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md)、[11·观察历史如何写入和读取](11-kernel/hook-history.md)、[12·总览](12-endpoint/README.md) | `d8389be6824a` |
| `src/workspace/maintenance/wakeflow-detach-step-authority.ts` | 2 / 3 | — | `5376b27fa21e` |
| `src/workspace/maintenance/wakeflow-file-lock-residue.ts` | 1 / 6 | — | `da98a0dec9c0` |
| `src/workspace/maintenance/wakeflow-host-maintenance-capability.ts` | 8 / 9 | — | `b7e7b46c8f00` |
| `src/workspace/maintenance/wakeflow-host-maintenance-contribution.ts` | 10 / 6 | — | `f40ba8db319b` |
| `src/workspace/maintenance/wakeflow-maintenance-execution-intent-store.ts` | 2 / 23 | [03·总览](03-configuration-workspace/README.md)、[03·依赖](03-configuration-workspace/file-dependencies.md)、[03·调用](03-configuration-workspace/runtime-call-flow.md) | `5094497dcd70` |
| `src/workspace/maintenance/wakeflow-maintenance-execution-intent.ts` | 2 / 18 | — | `06958caea313` |
| `src/workspace/maintenance/wakeflow-maintenance-execution-plan.ts` | 4 / 8 | — | `6e5057669d46` |
| `src/workspace/maintenance/wakeflow-maintenance-execution-preview.ts` | 2 / 12 | [03·总览](03-configuration-workspace/README.md)、[03·依赖](03-configuration-workspace/file-dependencies.md) | `f99a72373097` |
| `src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts` | 1 / 21 | [03·总览](03-configuration-workspace/README.md)、[03·依赖](03-configuration-workspace/file-dependencies.md)、[03·调用](03-configuration-workspace/runtime-call-flow.md) | `420399520f42` |
| `src/workspace/maintenance/wakeflow-maintenance-gate-residue.ts` | 1 / 8 | [03·总览](03-configuration-workspace/README.md) | `450b1dc92344` |
| `src/workspace/maintenance/wakeflow-maintenance-gate.ts` | 9 / 13 | — | `b374c4af3789` |
| `src/workspace/maintenance/wakeflow-maintenance-operation-id.ts` | 5 / 5 | — | `148bc5d6943e` |
| `src/workspace/maintenance/wakeflow-maintenance-writer.ts` | 1 / 4 | — | `4c4d6020fb77` |
| `src/workspace/maintenance/wakeflow-private-mode-census.ts` | 2 / 9 | — | `e68f2e7599ac` |
| `src/workspace/maintenance/wakeflow-static-materialization-preview-contract.ts` | 13 / 8 | — | `3d6bd83d0e79` |
| `src/workspace/maintenance/wakeflow-static-materialization-preview.ts` | 2 / 48 | — | `f933b59d0f3c` |
| `src/workspace/maintenance/wakeflow-static-materialization-step-executor.ts` | 1 / 51 | [03·总览](03-configuration-workspace/README.md)、[03·依赖](03-configuration-workspace/file-dependencies.md)、[03·配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md) | `10fce714586f` |
| `src/workspace/maintenance/wakeflow-window-runtime-projection-maintenance.ts` | 4 / 25 | — | `9dec17d5f8e9` |
| `src/workspace/maintenance/wakeflow-workspace-core-layout-inspection.ts` | 6 / 15 | — | `1be398c87c7c` |
| `src/workspace/managed-integration/wakeflow-external-instruction-body-authority.ts` | 3 / 10 | — | `42e897fd3cb9` |
| `src/workspace/managed-integration/wakeflow-external-instruction-inspection.ts` | 2 / 12 | — | `73ed133af6df` |
| `src/workspace/managed-integration/wakeflow-external-instruction-recomposition.ts` | 1 / 4 | — | `d615d24bc971` |
| `src/workspace/managed-integration/wakeflow-gitignore-body-authority.ts` | 6 / 10 | — | `f04a5fccff4f` |
| `src/workspace/managed-integration/wakeflow-gitignore-inspection.ts` | 2 / 19 | — | `7ada5a51f891` |
| `src/workspace/managed-integration/wakeflow-gitignore-recomposition.ts` | 1 / 15 | — | `f1c8fe9c8209` |
| `src/workspace/managed-integration/wakeflow-managed-block-file.ts` | 4 / 14 | — | `50c9967758c8` |
| `src/workspace/managed-integration/wakeflow-managed-text-authority-transition.ts` | 3 / 4 | — | `1a1ff6e892be` |
| `src/workspace/managed-integration/wakeflow-managed-text-envelope.ts` | 12 / 6 | — | `5b841f66d7d8` |
| `src/workspace/managed-integration/wakeflow-managed-text-history.ts` | 6 / 3 | [03·配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md) | `b37cfc8891f5` |
| `src/workspace/managed-integration/wakeflow-program-instruction-body-authority.ts` | 3 / 10 | — | `fa4bb369a0ae` |
| `src/workspace/managed-integration/wakeflow-program-instruction-inspection.ts` | 2 / 16 | [03·配置替换的比较基线](03-configuration-workspace/operation-scope-and-config-baseline.md) | `029d094b51dc` |
| `src/workspace/managed-integration/wakeflow-program-instruction-recomposition.ts` | 1 / 12 | — | `c99ecd8d34f8` |
| `src/workspace/managed-integration/wakeflow-support-gitignore-body-authority.ts` | 2 / 8 | — | `b95b6b2ff762` |
| `src/workspace/support/wakeflow-managed-support-resource-catalog.ts` | 4 / 7 | — | `93f87966dab3` |
| `src/workspace/support/wakeflow-managed-support-root-materialization.ts` | 3 / 16 | — | `b6abdf9dad4d` |
| `src/workspace/support/wakeflow-support-memory-authority.ts` | 3 / 9 | — | `49485a0c7908` |
| `src/workspace/support/wakeflow-support-memory-inspection.ts` | 2 / 18 | — | `b62fe982cb94` |
| `src/workspace/support/wakeflow-support-memory-publication.ts` | 1 / 9 | — | `4545c348efb5` |
| `src/workspace/wakeflow-active-static-resource-catalog.ts` | 3 / 5 | — | `ef209bbecaca` |
| `src/workspace/wakeflow-legacy-residue-scan.ts` | 3 / 1 | — | `6d42bf567322` |
| `src/workspace/wakeflow-maintenance-resource-catalog.ts` | 10 / 4 | — | `78767414215c` |
| `src/workspace/wakeflow-managed-integration-resource-catalog.ts` | 5 / 2 | — | `9c61d73f1e38` |
| `src/workspace/wakeflow-shared-coordination-layout.ts` | 3 / 11 | — | `6fa672fed7bd` |
| `src/workspace/wakeflow-window-runtime-paths.ts` | 12 / 4 | — | `c00e2abcbb1f` |
| `src/workspace/wakeflow-window-session-values.ts` | 6 / 0 | — | `845fd1d38de1` |
| `src/workspace/wakeflow-workspace-static-resource-matrix.ts` | 10 / 16 | — | `08d6a0ff261a` |
| `src/workspace/wakeflow-workspace-static-resource-operation-context.ts` | 2 / 6 | — | `910ce98af082` |
| `src/workspace/window-runtime/wakeflow-window-host-binding-resource-catalog.ts` | 1 / 5 | — | `8a8a48ca1712` |
| `src/workspace/window-runtime/wakeflow-window-host-binding-store-authority.ts` | 5 / 9 | — | `d1803bce7942` |
| `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts` | 9 / 31 | [12·依赖](12-endpoint/file-dependencies.md)、[12·调用](12-endpoint/runtime-call-flow.md) | `8446b6283aa3` |
| `src/workspace/window-runtime/wakeflow-window-host-binding.ts` | 9 / 13 | [核心对象](00-core-objects.md) | `b3821089ce86` |
| `src/workspace/window-runtime/wakeflow-window-host-identity-profile.ts` | 10 / 4 | — | `7eb2749abbc3` |
| `src/workspace/window-runtime/wakeflow-window-launch-instructions.ts` | 4 / 5 | — | `3b581b52cf2d` |
| `src/workspace/window-runtime/wakeflow-window-launch-intent.ts` | 7 / 8 | — | `d8b6ccb058e2` |
| `src/workspace/window-runtime/wakeflow-window-runtime-desired-topology.ts` | 7 / 7 | — | `8f800ae7bf8d` |
| `src/workspace/window-runtime/wakeflow-window-runtime-fresh-authority.ts` | 3 / 10 | — | `f909b9166d21` |
| `src/workspace/window-runtime/wakeflow-window-runtime-fresh-publication.ts` | 1 / 26 | — | `fececa82a7bb` |
| `src/workspace/window-runtime/wakeflow-window-runtime-projection-document.ts` | 5 / 12 | — | `32889fd8dbcf` |
| `src/workspace/window-runtime/wakeflow-window-runtime-projection-inspection.ts` | 4 / 16 | — | `427fd63f1ee3` |
| `src/workspace/window-runtime/wakeflow-window-runtime-registered-projection.ts` | 2 / 19 | — | `b06088dd808f` |
| `src/workspace/window-runtime/wakeflow-window-runtime-resource-catalog.ts` | 1 / 4 | — | `0c2eda1a1033` |
| `src/workspace/window-runtime/wakeflow-window-runtime-unregistered-projection.ts` | 7 / 16 | — | `7d8e25ef7fa4` |
| `src/workspace/workspace-host-resource-catalog.ts` | 3 / 6 | — | `eb02d52b77a3` |
| `src/workspace/workspace-host-resource-profile.ts` | 46 / 5 | — | `eddd4b5efe73` |
| `src/workspace/workspace-host-runtime-paths.ts` | 7 / 3 | — | `c6858d24a595` |
| `src/workspace/workspace-host-runtime-resource-catalog.ts` | 2 / 2 | — | `9a0198d09b5b` |
| `src/workspace/workspace-shared-runtime-resource-catalog.ts` | 2 / 3 | — | `6b711036c051` |

## src/application

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/application/command/demand-append-tool.ts` | 6 / 11 | [项目总览](00-project-overview.md)、[设计原则](00-design-principles.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·调用](01-overall-architecture/runtime-call-flow.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md)、[04·调用](04-governance-event-sourcing/runtime-call-flow.md)、[05·总览](05-tasking-slice/README.md)、[06·总览](06-implementation-delivery-review/README.md) | `69728190a8b7` |
| `src/application/command/publication-tool.ts` | 11 / 8 | [11·总览](11-kernel/README.md)、[11·依赖](11-kernel/file-dependencies.md) | `bd6585322672` |
| `src/application/command/tool-definition.ts` | 15 / 6 | [16·总览](16-observation/README.md)、[16·状态读取与变更后刷新](16-observation/projection-recovery.md) | `8e1fd6e62cde` |
| `src/application/observation/active-projection-facts.ts` | 2 / 9 | [16·总览](16-observation/README.md)、[16·依赖](16-observation/file-dependencies.md)、[16·状态读取与变更后刷新](16-observation/projection-recovery.md) | `34a1ac6b79d7` |
| `src/application/observation/active-projection-refresh.ts` | 5 / 10 | [设计原则](00-design-principles.md)、[16·状态读取与变更后刷新](16-observation/projection-recovery.md) | `98919a83741e` |
| `src/application/observation/cleared-session-chain-read.ts` | 2 / 5 | [设计原则](00-design-principles.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md) | `f3b8fc80f57e` |
| `src/application/observation/cleared-session-link.ts` | 5 / 2 | [07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md)、[12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `7d6804404986` |
| `src/application/observation/observation-policy.ts` | 1 / 5 | — | `d208792fef07` |
| `src/application/observation/repository-pointer-observation.ts` | 4 / 8 | — | `9ead98c5f6a3` |
| `src/application/observation/target-completion-sessions.ts` | 1 / 1 | [设计原则](00-design-principles.md)、[07·总览](07-review-rework-completion/README.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md) | `bfede1216b2a` |
| `src/application/observation/window-delivery-facts.ts` | 4 / 17 | [12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `7470ff6c48d5` |
| `src/application/observation/window-facts.ts` | 3 / 7 | [12·依赖](12-endpoint/file-dependencies.md)、[12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `e6a979b207cf` |
| `src/application/observation/window-judgment.ts` | 6 / 2 | [08·调用](08-real-environment-testing/runtime-call-flow.md)、[12·总览](12-endpoint/README.md)、[12·依赖](12-endpoint/file-dependencies.md)、[12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `d741f9af982e` |
| `src/application/observation/window-runtime.ts` | 2 / 2 | [16·依赖](16-observation/file-dependencies.md)、[16·哪个进程的版本过旧](16-observation/runtime-evidence.md) | `03a90594cbf0` |
| `src/application/observation/window-session-choices.ts` | 1 / 4 | — | `7b4456e34215` |
| `src/application/observation/window-session-facts.ts` | 6 / 3 | — | `49360ede7cf1` |
| `src/application/observation/window-switched-records.ts` | 1 / 7 | — | `9d2572d61eb3` |
| `src/application/observation/workspace-observation.ts` | 6 / 47 | [16·总览](16-observation/README.md)、[16·依赖](16-observation/file-dependencies.md)、[16·状态读取与变更后刷新](16-observation/projection-recovery.md) | `1b0889dfcfa9` |

## src/capabilities

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/capabilities/delivery/contract.ts` | 3 / 7 | [01·核验依据](01-overall-architecture/review-evidence.md) | `279936179898` |
| `src/capabilities/delivery/decide.ts` | 2 / 6 | [项目总览](00-project-overview.md)、[设计原则](00-design-principles.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[06·总览](06-implementation-delivery-review/README.md)、[06·依赖](06-implementation-delivery-review/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md)、[09·总览](09-public-mcp-host-seams/README.md)、[10·总览](10-end-to-end-business-flow/README.md) | `4053fd268681` |
| `src/capabilities/delivery/prompt.ts` | 1 / 10 | [06·总览](06-implementation-delivery-review/README.md) | `df5c8edde2d4` |
| `src/capabilities/delivery/service.ts` | 1 / 49 | [01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[06·总览](06-implementation-delivery-review/README.md)、[06·依赖](06-implementation-delivery-review/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md)、[08·总览](08-real-environment-testing/README.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[10·总览](10-end-to-end-business-flow/README.md) | `61cdd3714493` |
| `src/capabilities/delivery/tool.ts` | 2 / 3 | [01·依赖](01-overall-architecture/file-dependencies.md)、[10·总览](10-end-to-end-business-flow/README.md)、[10·依赖](10-end-to-end-business-flow/file-dependencies.md)、[10·核验依据](10-end-to-end-business-flow/review-evidence.md)、[10·调用](10-end-to-end-business-flow/runtime-call-flow.md) | `37aa1a1c095b` |
| `src/capabilities/demand/archive.ts` | 3 / 33 | [07·依赖](07-review-rework-completion/file-dependencies.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md) | `fe520d2417f5` |
| `src/capabilities/demand/context.ts` | 2 / 17 | — | `69b009253897` |
| `src/capabilities/demand/contract.ts` | 4 / 9 | [01·核验依据](01-overall-architecture/review-evidence.md) | `9a6c1a309379` |
| `src/capabilities/demand/decide.ts` | 3 / 15 | [10·状态与恢复](10-end-to-end-business-flow/state-and-recovery.md) | `6492d31a6d52` |
| `src/capabilities/demand/lifecycle-journal.ts` | 1 / 13 | [07·依赖](07-review-rework-completion/file-dependencies.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md) | `55ed306459d3` |
| `src/capabilities/demand/lifecycle.ts` | 1 / 45 | [01·核验依据](01-overall-architecture/review-evidence.md)、[07·依赖](07-review-rework-completion/file-dependencies.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md)、[10·总览](10-end-to-end-business-flow/README.md)、[10·状态与恢复](10-end-to-end-business-flow/state-and-recovery.md)、[11·总览](11-kernel/README.md)、[13·总览](13-requirement/README.md) | `b2990f6d60ce` |
| `src/capabilities/demand/service.ts` | 2 / 33 | [01·核验依据](01-overall-architecture/review-evidence.md)、[04·总览](04-governance-event-sourcing/README.md)、[10·总览](10-end-to-end-business-flow/README.md)、[11·总览](11-kernel/README.md)、[15·总览](15-pod/README.md) | `03aa9f382e33` |
| `src/capabilities/demand/tool.ts` | 2 / 4 | [10·总览](10-end-to-end-business-flow/README.md)、[10·依赖](10-end-to-end-business-flow/file-dependencies.md) | `1feb3b37ff91` |
| `src/capabilities/endpoint/contract.ts` | 2 / 3 | [01·核验依据](01-overall-architecture/review-evidence.md) | `c810717d0781` |
| `src/capabilities/endpoint/decide.ts` | 1 / 2 | [12·总览](12-endpoint/README.md)、[12·会话开始与检出准入分两步](12-endpoint/execution-roots.md)、[12·依赖](12-endpoint/file-dependencies.md)、[12·调用](12-endpoint/runtime-call-flow.md) | `4c110bf93023` |
| `src/capabilities/endpoint/projection.ts` | 1 / 6 | [12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `ab9c985c2d3d` |
| `src/capabilities/endpoint/service.ts` | 1 / 55 | [01·核验依据](01-overall-architecture/review-evidence.md)、[09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[11·总览](11-kernel/README.md)、[12·总览](12-endpoint/README.md)、[12·会话开始与检出准入分两步](12-endpoint/execution-roots.md)、[12·依赖](12-endpoint/file-dependencies.md)、[12·调用](12-endpoint/runtime-call-flow.md)、[12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md)、[15·总览](15-pod/README.md) | `894e1dafff34` |
| `src/capabilities/endpoint/tool.ts` | 1 / 3 | — | `2cb4f5b7fc68` |
| `src/capabilities/evidence/contract.ts` | 2 / 3 | [01·核验依据](01-overall-architecture/review-evidence.md) | `049d1ac3c3fa` |
| `src/capabilities/evidence/decide.ts` | 1 / 6 | — | `6a30bd319ce4` |
| `src/capabilities/evidence/service.ts` | 1 / 31 | [01·核验依据](01-overall-architecture/review-evidence.md)、[11·总览](11-kernel/README.md)、[14·总览](14-evidence/README.md)、[14·依赖](14-evidence/file-dependencies.md) | `3c32e7ea2dcf` |
| `src/capabilities/evidence/tool.ts` | 1 / 3 | — | `a6f8cb862156` |
| `src/capabilities/observation/contract.ts` | 2 / 5 | [01·核验依据](01-overall-architecture/review-evidence.md) | `56fd6a05ee78` |
| `src/capabilities/observation/decide.ts` | 1 / 9 | [13·总览](13-requirement/README.md)、[16·总览](16-observation/README.md)、[16·依赖](16-observation/file-dependencies.md)、[16·调用](16-observation/runtime-call-flow.md)、[16·哪个进程的版本过旧](16-observation/runtime-evidence.md) | `db97412e1013` |
| `src/capabilities/observation/service.ts` | 1 / 51 | [项目总览](00-project-overview.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[16·总览](16-observation/README.md)、[16·依赖](16-observation/file-dependencies.md)、[16·调用](16-observation/runtime-call-flow.md)、[16·哪个进程的版本过旧](16-observation/runtime-evidence.md) | `7443a7dd213d` |
| `src/capabilities/observation/tool.ts` | 2 / 3 | [16·总览](16-observation/README.md) | `76feb11abe0e` |
| `src/capabilities/pod/contract.ts` | 2 / 3 | [01·核验依据](01-overall-architecture/review-evidence.md) | `77f16ef8dfa8` |
| `src/capabilities/pod/decide.ts` | 1 / 4 | [15·总览](15-pod/README.md)、[15·依赖](15-pod/file-dependencies.md) | `5efe0b63f155` |
| `src/capabilities/pod/service.ts` | 1 / 33 | [01·核验依据](01-overall-architecture/review-evidence.md)、[15·总览](15-pod/README.md)、[15·依赖](15-pod/file-dependencies.md)、[15·调用](15-pod/runtime-call-flow.md) | `15c82aa12007` |
| `src/capabilities/pod/tool.ts` | 1 / 3 | — | `b3648adb1abf` |
| `src/capabilities/requirement/contract.ts` | 2 / 5 | [01·核验依据](01-overall-architecture/review-evidence.md) | `5109eb1f4cac` |
| `src/capabilities/requirement/decide.ts` | 1 / 14 | [11·凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md)、[13·依赖](13-requirement/file-dependencies.md)、[13·确认页何时可以展示正文](13-requirement/privacy-preview.md) | `9a7c1b1372f4` |
| `src/capabilities/requirement/projection.ts` | 1 / 3 | — | `8974bcca05c5` |
| `src/capabilities/requirement/service.ts` | 1 / 32 | [项目总览](00-project-overview.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[10·总览](10-end-to-end-business-flow/README.md)、[13·总览](13-requirement/README.md)、[13·依赖](13-requirement/file-dependencies.md)、[13·确认页何时可以展示正文](13-requirement/privacy-preview.md)、[13·调用](13-requirement/runtime-call-flow.md) | `4ecdcdb6fe0e` |
| `src/capabilities/requirement/tool.ts` | 2 / 4 | [10·总览](10-end-to-end-business-flow/README.md)、[10·依赖](10-end-to-end-business-flow/file-dependencies.md) | `37688f81746b` |
| `src/capabilities/result-review/contract.ts` | 4 / 9 | [01·核验依据](01-overall-architecture/review-evidence.md) | `583bbaa7e628` |
| `src/capabilities/result-review/decide.ts` | 1 / 16 | [设计原则](00-design-principles.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[07·总览](07-review-rework-completion/README.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md)、[07·依赖](07-review-rework-completion/file-dependencies.md)、[07·状态与恢复](07-review-rework-completion/state-and-recovery.md)、[08·总览](08-real-environment-testing/README.md)、[08·调用](08-real-environment-testing/runtime-call-flow.md)、[10·总览](10-end-to-end-business-flow/README.md)、[11·凭证扫描怎样保留原文位置](11-kernel/privacy-boundary.md) | `d96718f723d3` |
| `src/capabilities/result-review/prompt.ts` | 1 / 6 | [07·依赖](07-review-rework-completion/file-dependencies.md)、[07·调用](07-review-rework-completion/runtime-call-flow.md) | `58737929a6c3` |
| `src/capabilities/result-review/service.ts` | 1 / 66 | [项目总览](00-project-overview.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[06·总览](06-implementation-delivery-review/README.md)、[06·状态与恢复](06-implementation-delivery-review/state-and-recovery.md)、[07·总览](07-review-rework-completion/README.md)、[07·工作会话和控制会话证明不同事实](07-review-rework-completion/callback-trust-and-review.md)、[07·依赖](07-review-rework-completion/file-dependencies.md)、[07·调用](07-review-rework-completion/runtime-call-flow.md)、[08·依赖](08-real-environment-testing/file-dependencies.md)、[08·调用](08-real-environment-testing/runtime-call-flow.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md)、[10·总览](10-end-to-end-business-flow/README.md)、[14·总览](14-evidence/README.md) | `4835333ab0c1` |
| `src/capabilities/result-review/tool.ts` | 1 / 4 | [10·总览](10-end-to-end-business-flow/README.md)、[10·接受之后可以紧接哪一步](10-end-to-end-business-flow/quick-and-follow-up.md)、[10·核验依据](10-end-to-end-business-flow/review-evidence.md) | `d6b1d8c9a264` |
| `src/capabilities/tasking/contract.ts` | 3 / 3 | [01·总览](01-overall-architecture/README.md)、[01·核验依据](01-overall-architecture/review-evidence.md) | `4c0c321f6a48` |
| `src/capabilities/tasking/decide.ts` | 1 / 8 | [01·总览](01-overall-architecture/README.md)、[05·总览](05-tasking-slice/README.md)、[05·依赖](05-tasking-slice/file-dependencies.md)、[05·调用](05-tasking-slice/runtime-call-flow.md) | `67a0995fb44a` |
| `src/capabilities/tasking/service.ts` | 1 / 26 | [01·总览](01-overall-architecture/README.md)、[05·总览](05-tasking-slice/README.md)、[05·依赖](05-tasking-slice/file-dependencies.md)、[05·调用](05-tasking-slice/runtime-call-flow.md)、[08·有效通过、失败和未决的来源](08-real-environment-testing/step-working-set.md) | `aa7df6bfd955` |
| `src/capabilities/tasking/tool.ts` | 2 / 3 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[05·总览](05-tasking-slice/README.md)、[05·依赖](05-tasking-slice/file-dependencies.md)、[10·总览](10-end-to-end-business-flow/README.md)、[10·依赖](10-end-to-end-business-flow/file-dependencies.md)、[10·调用](10-end-to-end-business-flow/runtime-call-flow.md) | `2a5f4dba9a05` |
| `src/capabilities/workspace/contract.ts` | 2 / 3 | [01·核验依据](01-overall-architecture/review-evidence.md) | `d4b63a918e9b` |
| `src/capabilities/workspace/maintain-workspace.ts` | 1 / 46 | [01·核验依据](01-overall-architecture/review-evidence.md)、[02·维护在等谁，后来者又在等谁](02-foundation/read-write-admission.md)、[03·总览](03-configuration-workspace/README.md)、[03·依赖](03-configuration-workspace/file-dependencies.md) | `8bd34434257f` |
| `src/capabilities/workspace/tool.ts` | 1 / 3 | — | `0725de041263` |

## src/hosts

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/hosts/claude-code/assets/build-values.d.ts` | 0 / 0 | — | `652cf19f2c19` |
| `src/hosts/claude-code/assets/desktop.mjs` | — | [09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `1135909c82eb` |
| `src/hosts/claude-code/assets/helper-types.d.ts` | 0 / 0 | — | `d7c7d6d44b17` |
| `src/hosts/claude-code/assets/shared/cleared-session-records.mjs` | — | — | `08322bb1039d` |
| `src/hosts/claude-code/assets/shared/cleared-session.mjs` | — | [12·先识别窗口状态，再决定能否继续](12-endpoint/window-judgment.md) | `e6514ee639f5` |
| `src/hosts/claude-code/assets/shared/failure.mjs` | — | — | `fcaef6fae4aa` |
| `src/hosts/claude-code/assets/shared/hook-records.mjs` | — | — | `04a45987a885` |
| `src/hosts/claude-code/assets/shared/host-process.mjs` | — | — | `a95d1e40722a` |
| `src/hosts/claude-code/assets/shared/observation-files.mjs` | — | — | `f81f8c621a34` |
| `src/hosts/claude-code/assets/shared/prompt-rules.mjs` | — | — | `684e6b257c0f` |
| `src/hosts/claude-code/assets/shared/stdin.mjs` | — | — | `83a2a0a0a11d` |
| `src/hosts/claude-code/assets/shared/text.mjs` | — | — | `bb8c9825c531` |
| `src/hosts/claude-code/assets/shared/workspace.mjs` | — | — | `c27bd79de693` |
| `src/hosts/claude-code/assets/shared/worktree.mjs` | — | — | `241f87a77237` |
| `src/hosts/claude-code/assets/statusline.mjs` | — | — | `83c9c88f788d` |
| `src/hosts/claude-code/assets/tmux.mjs` | — | [09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `c7aa444e6a9f` |
| `src/hosts/claude-code/claude-code-agent-text-profile.ts` | 0 / 2 | — | `da5c16a5afb2` |
| `src/hosts/claude-code/claude-code-desktop-asset.ts` | 3 / 2 | — | `5d3a61a16241` |
| `src/hosts/claude-code/claude-code-desktop-session-classification.ts` | 1 / 0 | [09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `56ee02da8d60` |
| `src/hosts/claude-code/claude-code-helper-asset-template.ts` | 4 / 11 | — | `b12154c6c19c` |
| `src/hosts/claude-code/claude-code-hook-fragment.ts` | 0 / 2 | — | `44f3544a2ce1` |
| `src/hosts/claude-code/claude-code-hook-observation.ts` | 0 / 1 | — | `5b4c54d8b893` |
| `src/hosts/claude-code/claude-code-host-asset-operation.ts` | 2 / 16 | — | `9519bba0bb5b` |
| `src/hosts/claude-code/claude-code-host-data.ts` | 3 / 3 | [09·总览](09-public-mcp-host-seams/README.md) | `9f933b8f3ba2` |
| `src/hosts/claude-code/claude-code-host.ts` | 1 / 8 | [设计原则](00-design-principles.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md)、[12·会话开始与检出准入分两步](12-endpoint/execution-roots.md) | `911c43289c59` |
| `src/hosts/claude-code/claude-code-maintenance-capability.ts` | 1 / 15 | — | `aac3025f6f60` |
| `src/hosts/claude-code/claude-code-mcp-configuration.ts` | 0 / 0 | — | `53be7cd3fb5f` |
| `src/hosts/claude-code/claude-code-mcp-permission-rules.ts` | 2 / 1 | — | `88831197dc89` |
| `src/hosts/claude-code/claude-code-portable-settings-composition.ts` | 3 / 13 | — | `f9f895e3f582` |
| `src/hosts/claude-code/claude-code-portable-settings-operation-executor.ts` | 1 / 12 | — | `72fc42a260c8` |
| `src/hosts/claude-code/claude-code-portable-settings-publication.ts` | 3 / 15 | — | `45120714cbbf` |
| `src/hosts/claude-code/claude-code-portable-settings-transition.ts` | 3 / 9 | — | `4556ad61cca3` |
| `src/hosts/claude-code/claude-code-statusline-asset.ts` | 2 / 3 | — | `15e2d9cb1160` |
| `src/hosts/claude-code/claude-code-statusline-settings-operation.ts` | 2 / 23 | — | `b41d3d15e65c` |
| `src/hosts/claude-code/claude-code-tmux-asset.ts` | 3 / 3 | — | `db677fbc1af2` |
| `src/hosts/claude-code/claude-code-tmux-pane-classification.ts` | 1 / 0 | [09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `be335cef2cf3` |
| `src/hosts/claude-code/claude-code-window-host-identity-profile.ts` | 3 / 1 | — | `1bd5150f8ee6` |
| `src/hosts/claude-code/claude-code-window-launch-instructions.ts` | 2 / 4 | — | `caae73959281` |
| `src/hosts/claude-code/claude-code-window-steps.ts` | 1 / 2 | [01·总览](01-overall-architecture/README.md)、[09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `36a475916d46` |
| `src/hosts/claude-code/claude-code-window-transport-ports.ts` | 1 / 6 | [01·总览](01-overall-architecture/README.md)、[09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `ff6972366734` |
| `src/hosts/claude-code/claude-code-window-transport-retirement.ts` | 1 / 25 | — | `fc937b839db9` |
| `src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts` | 2 / 1 | [09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md)、[09·项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md)、[09·调用](09-public-mcp-host-seams/runtime-call-flow.md)、[09·窗格与桌面怎样执行继续动作](09-public-mcp-host-seams/window-transports.md) | `1559683cc75c` |
| `src/hosts/codex/codex-agent-text-profile.ts` | 0 / 0 | — | `48a0f3796696` |
| `src/hosts/codex/codex-hook-fragment.ts` | 0 / 3 | — | `7a2661e0f634` |
| `src/hosts/codex/codex-hook-observation.ts` | 0 / 1 | — | `5c29264dc373` |
| `src/hosts/codex/codex-host-data.ts` | 2 / 3 | [09·总览](09-public-mcp-host-seams/README.md) | `386d0247e494` |
| `src/hosts/codex/codex-host.ts` | 1 / 5 | [设计原则](00-design-principles.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md)、[12·会话开始与检出准入分两步](12-endpoint/execution-roots.md) | `7fa7fb76f2da` |
| `src/hosts/codex/codex-maintenance-capability.ts` | 1 / 8 | — | `f6cc3613e11c` |
| `src/hosts/codex/codex-process-launch-profile.ts` | 1 / 0 | — | `0bb95dd97787` |
| `src/hosts/codex/codex-window-host-identity-profile.ts` | 2 / 1 | — | `547703516f18` |
| `src/hosts/codex/codex-window-launch-instructions.ts` | 1 / 2 | [09·项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md) | `5b969b34de17` |
| `src/hosts/codex/codex-window-transport-port.ts` | 1 / 1 | [09·总览](09-public-mcp-host-seams/README.md)、[09·依赖](09-public-mcp-host-seams/file-dependencies.md)、[09·项目线程与执行目录](09-public-mcp-host-seams/project-chats-and-execution-roots.md) | `dab3cb952819` |
| `src/hosts/codex/wakeflow-workspace-host-resource-profile.ts` | 1 / 1 | — | `8a205c9dee13` |

## src/entrypoints

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `src/entrypoints/claude-code-wakeflow-mcp.ts` | 0 / 5 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md) | `f2c22ca036c1` |
| `src/entrypoints/codex-wakeflow-mcp.ts` | 0 / 5 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md) | `aed403c09fc1` |
| `src/entrypoints/wakeflow-artifact-identity.ts` | 3 / 6 | [17·相同版本目录是否可复用](17-artifacts-and-contracts/installation-and-runtime-identity.md) | `09d117204da9` |
| `src/entrypoints/wakeflow-caller-role-gate.ts` | 2 / 6 | [01·调用](01-overall-architecture/runtime-call-flow.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[09·调用](09-public-mcp-host-seams/runtime-call-flow.md) | `1c1c99b9eb4a` |
| `src/entrypoints/wakeflow-caller-window.ts` | 2 / 7 | [09·调用](09-public-mcp-host-seams/runtime-call-flow.md) | `b72083aa7937` |
| `src/entrypoints/wakeflow-hook-observer.ts` | 0 / 11 | [项目总览](00-project-overview.md)、[06·调用](06-implementation-delivery-review/runtime-call-flow.md)、[09·会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md)、[10·总览](10-end-to-end-business-flow/README.md) | `9be9c20776c1` |
| `src/entrypoints/wakeflow-hook-workspaces.ts` | 4 / 4 | [09·会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md) | `8ed4ccf927b5` |
| `src/entrypoints/wakeflow-hook-write-guard.ts` | 1 / 3 | [09·会话观察写入哪个工作区](09-public-mcp-host-seams/host-effect-handshake.md) | `c2a87aeaebc1` |
| `src/entrypoints/wakeflow-mcp-stdio.ts` | 1 / 0 | — | `413124083833` |
| `src/entrypoints/wakeflow-public-mcp-catalog.ts` | 1 / 14 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[10·接受之后可以紧接哪一步](10-end-to-end-business-flow/quick-and-follow-up.md) | `8276c7ecb750` |
| `src/entrypoints/wakeflow-public-mcp-follow-up.ts` | 1 / 9 | [01·核验依据](01-overall-architecture/review-evidence.md)、[10·接受之后可以紧接哪一步](10-end-to-end-business-flow/quick-and-follow-up.md) | `6283040d4d03` |
| `src/entrypoints/wakeflow-public-mcp-quick-demand-contract.ts` | 1 / 3 | [01·核验依据](01-overall-architecture/review-evidence.md) | `7de79f4fbce5` |
| `src/entrypoints/wakeflow-public-mcp-quick-demand.ts` | 1 / 23 | [01·核验依据](01-overall-architecture/review-evidence.md)、[10·总览](10-end-to-end-business-flow/README.md)、[10·依赖](10-end-to-end-business-flow/file-dependencies.md)、[10·调用](10-end-to-end-business-flow/runtime-call-flow.md) | `1d2731847221` |
| `src/entrypoints/wakeflow-public-mcp-server.ts` | 2 / 11 | [项目总览](00-project-overview.md)、[01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·调用](01-overall-architecture/runtime-call-flow.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[09·调用](09-public-mcp-host-seams/runtime-call-flow.md) | `ea27cfd099bc` |
| `src/entrypoints/wakeflow-public-mcp-tool.ts` | 1 / 19 | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[01·调用](01-overall-architecture/runtime-call-flow.md)、[09·调用](09-public-mcp-host-seams/runtime-call-flow.md)、[11·总览](11-kernel/README.md)、[11·调用](11-kernel/runtime-call-flow.md) | `680e968c412b` |
| `src/entrypoints/wakeflow-tool-usage-record.ts` | 1 / 17 | [01·调用](01-overall-architecture/runtime-call-flow.md) | `b560258e9d22` |

## tooling

| 源文件 | 入 / 出 | 引用页 | SHA-256 前缀 |
| --- | ---: | --- | --- |
| `tooling/architecture/check-dependencies.ts` | 0 / 0 | — | `40edd9786920` |
| `tooling/architecture/layer-map.cjs` | — | [01·总览](01-overall-architecture/README.md)、[01·依赖](01-overall-architecture/file-dependencies.md)、[01·核验依据](01-overall-architecture/review-evidence.md)、[01·调用](01-overall-architecture/runtime-call-flow.md) | `dc91a7a06870` |
| `tooling/artifacts/build-plugin-artifacts.ts` | 1 / 3 | [17·总览](17-artifacts-and-contracts/README.md)、[17·依赖](17-artifacts-and-contracts/file-dependencies.md)、[17·调用](17-artifacts-and-contracts/runtime-call-flow.md) | `a70b4d197bd0` |
| `tooling/artifacts/check-plugin-artifacts.ts` | 9 / 3 | [17·依赖](17-artifacts-and-contracts/file-dependencies.md)、[17·相同版本目录是否可复用](17-artifacts-and-contracts/installation-and-runtime-identity.md)、[17·调用](17-artifacts-and-contracts/runtime-call-flow.md) | `b4dccf0a8ffb` |
| `tooling/artifacts/inspect-local-installation.ts` | 0 / 2 | [17·依赖](17-artifacts-and-contracts/file-dependencies.md)、[17·相同版本目录是否可复用](17-artifacts-and-contracts/installation-and-runtime-identity.md)、[17·调用](17-artifacts-and-contracts/runtime-call-flow.md) | `b9fdefadc6d5` |
| `tooling/artifacts/plugin-dependency-closure.ts` | 1 / 0 | [17·总览](17-artifacts-and-contracts/README.md)、[17·依赖](17-artifacts-and-contracts/file-dependencies.md) | `ebbc072cdaa5` |
| `tooling/artifacts/plugin-metadata.ts` | 7 / 0 | [17·总览](17-artifacts-and-contracts/README.md)、[17·依赖](17-artifacts-and-contracts/file-dependencies.md) | `4b5aa77fdb3e` |
| `tooling/artifacts/smoke-plugin-artifacts.ts` | 0 / 2 | [17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `72a0e73e6110` |
| `tooling/atlas/drift.ts` | 1 / 1 | — | `afad33ada1ac` |
| `tooling/build-lock.mjs` | — | — | `418b04215829` |
| `tooling/build-lock.ts` | 4 / 0 | — | `7648b3d41bcd` |
| `tooling/cli.ts` | 0 / 51 | [17·受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | `10ff895c3ddc` |
| `tooling/codegen/helper-assets.ts` | 0 / 1 | [17·一百份 Schema 的生成边界](17-artifacts-and-contracts/schema-and-validation.md) | `813305853d49` |
| `tooling/codegen/open-items-register.mjs` | — | — | `c6e891c04548` |
| `tooling/codegen/refusal-reference.ts` | 0 / 0 | [17·一百份 Schema 的生成边界](17-artifacts-and-contracts/schema-and-validation.md) | `5bad95d2a24f` |
| `tooling/codegen/schema-types.ts` | 0 / 0 | [17·一百份 Schema 的生成边界](17-artifacts-and-contracts/schema-and-validation.md) | `718f3505a667` |
| `tooling/codex/error.ts` | 3 / 0 | — | `1ea1ca289e65` |
| `tooling/codex/prepare.ts` | 1 / 2 | [17·受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | `60831e1a9014` |
| `tooling/codex/profile.ts` | 2 / 0 | [17·受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | `b0a2a09efb4f` |
| `tooling/codex/run.ts` | 1 / 2 | [17·受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | `19f4ee93ad0d` |
| `tooling/codex/scan.ts` | 1 / 0 | [17·受限审阅副本的四个入口](17-artifacts-and-contracts/review-copy.md) | `165e4aa1a869` |
| `tooling/diagnostics/bundle.ts` | 2 / 4 | [17·故障包如何生成可分享摘要](17-artifacts-and-contracts/diagnostic-bundles.md) | `535865b22824` |
| `tooling/diagnostics/doctor.ts` | 1 / 4 | — | `35a122322354` |
| `tooling/diagnostics/public-summary.ts` | 1 / 3 | [17·总览](17-artifacts-and-contracts/README.md)、[17·故障包如何生成可分享摘要](17-artifacts-and-contracts/diagnostic-bundles.md) | `c528dcb500bc` |
| `tooling/diagnostics/workspace.ts` | 2 / 4 | — | `b6b94b27933b` |
| `tooling/handoff/dependency-audit.ts` | 1 / 2 | — | `10210e4121eb` |
| `tooling/handoff/handoff.ts` | 1 / 6 | — | `394c63320523` |
| `tooling/impact/change-impact.ts` | 1 / 1 | — | `8b126796a0d3` |
| `tooling/lab/inventory.ts` | 16 / 1 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `457639cdaaa3` |
| `tooling/lab/lab.ts` | 1 / 7 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `37be0f597055` |
| `tooling/lab/mcp-session.ts` | 4 / 2 | — | `d92b1e0af066` |
| `tooling/lab/scenarios.ts` | 2 / 2 | — | `564e57f012d1` |
| `tooling/lab/synthetic-host.ts` | 5 / 2 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `a08fb144f8c0` |
| `tooling/lab/workflow-context.ts` | 9 / 2 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `88b804bd4744` |
| `tooling/lab/workflow-demand.ts` | 3 / 2 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `23ea0af51052` |
| `tooling/lab/workflow-judgment.ts` | 1 / 5 | [17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `7ab50b3da508` |
| `tooling/lab/workflow-pod.ts` | 1 / 4 | [17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `98d8f95d6746` |
| `tooling/lab/workflow-target.ts` | 4 / 4 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `a915124b3f19` |
| `tooling/lab/workflow-test.ts` | 1 / 5 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `0f30d88c39c9` |
| `tooling/lab/workflow.ts` | 1 / 8 | [项目总览](00-project-overview.md)、[核心对象](00-core-objects.md)、[10·总览](10-end-to-end-business-flow/README.md)、[17·总览](17-artifacts-and-contracts/README.md)、[17·固定业务实验核对到哪里](17-artifacts-and-contracts/lab-business-scenarios.md) | `463b466ebf35` |
| `tooling/live/attempts.ts` | 2 / 3 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `db8047b3ea0f` |
| `tooling/live/contracts.ts` | 7 / 1 | — | `5109468770ab` |
| `tooling/live/evidence.ts` | 1 / 4 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `e5c8ddfd0e61` |
| `tooling/live/plan.ts` | 3 / 5 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `26014ae6b76a` |
| `tooling/live/receipt.ts` | 1 / 3 | [17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `c3e2013de216` |
| `tooling/live/round-catalog.ts` | 2 / 8 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `8264ce98b137` |
| `tooling/live/round-check.ts` | 2 / 8 | [17·总览](17-artifacts-and-contracts/README.md)、[17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `04133ec998b9` |
| `tooling/live/round-facts.ts` | 2 / 8 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `4c70a73ae2e6` |
| `tooling/live/round-mark.ts` | 4 / 6 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `85bd9c957c0c` |
| `tooling/live/round-predicates.ts` | 1 / 7 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `92b0f859ff67` |
| `tooling/live/round-report-text.ts` | 1 / 1 | — | `9888be78ec51` |
| `tooling/live/round-runtime.ts` | 3 / 3 | — | `b4a22a849085` |
| `tooling/live/round-vocabulary.ts` | 12 / 0 | — | `e49b6a076323` |
| `tooling/live/rounds/desktop-1.4.11.ts` | 1 / 1 | — | `5cbb9a3ed72d` |
| `tooling/live/rounds/desktop-1.4.12.ts` | 1 / 1 | — | `acb092cd55cb` |
| `tooling/live/rounds/tmux-1.4.11-supplement.ts` | 1 / 1 | — | `73358c91aa36` |
| `tooling/live/rounds/tmux-1.4.11.ts` | 1 / 1 | — | `840391d83c43` |
| `tooling/live/rounds/tmux-1.4.12.ts` | 1 / 1 | — | `f1b57634acff` |
| `tooling/live/rounds/walk-1.4.11.ts` | 1 / 1 | — | `06f5f911179e` |
| `tooling/live/rounds/walk-1.4.12.ts` | 1 / 1 | — | `afae1f740a19` |
| `tooling/main-module.ts` | 8 / 0 | — | `d99ce56eb112` |
| `tooling/mcp/call.ts` | 1 / 4 | — | `065596e06363` |
| `tooling/metrics/archive-design-test.ts` | 2 / 3 | — | `8b624f494564` |
| `tooling/metrics/archive-metrics.ts` | 4 / 4 | — | `e5d2d7cc321c` |
| `tooling/metrics/archive-outcome.ts` | 1 / 3 | — | `31379b5d8d20` |
| `tooling/metrics/archive-reading.ts` | 8 / 1 | — | `3305e0ce2693` |
| `tooling/metrics/archive-report-text.ts` | 3 / 5 | — | `5f8df18046b1` |
| `tooling/metrics/archive-runtime.ts` | 12 / 2 | — | `e876c876367e` |
| `tooling/metrics/archive-walk.ts` | 5 / 2 | — | `b6828ca4e23b` |
| `tooling/metrics/catalogue-table.ts` | 1 / 8 | — | `e4c27161beb6` |
| `tooling/metrics/census-report-text.ts` | 1 / 3 | — | `7855dad9db1b` |
| `tooling/metrics/demand-metrics.ts` | 2 / 1 | — | `a1edaa3950f7` |
| `tooling/metrics/host-transcript.ts` | 2 / 0 | — | `32e49b664bc3` |
| `tooling/metrics/next-adherence.ts` | 3 / 3 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `b3a16f7d62e2` |
| `tooling/metrics/storage-metrics.ts` | 1 / 2 | — | `0af60722ccda` |
| `tooling/metrics/transcript-time.ts` | 1 / 1 | — | `30d91681cb64` |
| `tooling/metrics/usage-metrics.ts` | 6 / 3 | [17·现场判定与下一步度量](17-artifacts-and-contracts/rounds-and-metrics.md) | `ba52db2aecf2` |
| `tooling/metrics/usage-report-text.ts` | 4 / 1 | — | `52a5f86fedab` |
| `tooling/metrics/workspace-census.ts` | 7 / 2 | — | `9857897cd5fd` |
| `tooling/release/bump-version.ts` | 1 / 1 | — | `415b425003b6` |
| `tooling/release/cache-refresh.ts` | 1 / 3 | — | `d936670f1d2f` |
| `tooling/release/check-release-consistency.ts` | 0 / 3 | [17·调用](17-artifacts-and-contracts/runtime-call-flow.md) | `d827026447e0` |
| `tooling/release/remote-gate.ts` | 2 / 0 | — | `187139087c53` |
| `tooling/sandbox-gate.mjs` | — | — | `d4fb347503d0` |
| `tooling/scaffold/scaffold.ts` | 1 / 1 | — | `22e3243b51b3` |
| `tooling/testing/fault-suites.ts` | 1 / 1 | — | `f87069992c13` |
| `tooling/testing/flaky.ts` | 1 / 3 | — | `2b7adc616e24` |
| `tooling/testing/impacted-tests.ts` | 5 / 0 | — | `c813df975b86` |
| `tooling/testing/model-options.ts` | 3 / 0 | [17·持续集成报告的证明范围](17-artifacts-and-contracts/ci-and-model-evidence.md) | `8307cf64f401` |
| `tooling/testing/run-typescript-tests.ts` | 3 / 4 | [17·验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | `1c6a9275dee6` |
| `tooling/testing/test-duration-report.ts` | 2 / 4 | — | `95856aa28040` |
| `tooling/testing/test-event-reporter.ts` | 1 / 0 | — | `872521ccfdd3` |
| `tooling/testing/test-levels.ts` | 1 / 2 | — | `a5bf8b85f10f` |
| `tooling/testing/test-recording.ts` | 4 / 1 | [17·验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | `77c6f29ad7fb` |
| `tooling/verification/export-ci.ts` | 1 / 4 | [17·持续集成报告的证明范围](17-artifacts-and-contracts/ci-and-model-evidence.md) | `590fd36a6e3c` |
| `tooling/verification/files.ts` | 34 / 0 | — | `770ed67ebfda` |
| `tooling/verification/input-identity.ts` | 2 / 1 | [17·验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | `a9fcc01f6a3c` |
| `tooling/verification/node-pin.ts` | 3 / 0 | — | `f65b13144919` |
| `tooling/verification/process.ts` | 6 / 0 | — | `f380ed835368` |
| `tooling/verification/record-io.ts` | 4 / 2 | [17·故障包如何生成可分享摘要](17-artifacts-and-contracts/diagnostic-bundles.md)、[17·实验、原生尝试与导入回执](17-artifacts-and-contracts/lab-and-live-tools.md) | `6614f34a4e71` |
| `tooling/verification/verify.ts` | 2 / 9 | [17·总览](17-artifacts-and-contracts/README.md)、[17·持续集成报告的证明范围](17-artifacts-and-contracts/ci-and-model-evidence.md)、[17·验证回执怎样结算](17-artifacts-and-contracts/maintainer-verification.md) | `7a1ff153300e` |
