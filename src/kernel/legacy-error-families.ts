import type { WakeflowErrorCode } from "../contracts/vocabulary/wakeflow-error-code.js";

/**
 * Wakeflow Kernel / Legacy Error Families：模块错误类（`code` 为 `wakeflow-<module>`）到封闭错误码的
 * 映射（ADR-0013 决定 D 的边界层，§13.166 批次 1；1.4.5 主题 B 的默认家族）。
 *
 * 模块错误类各自带一个模块级 `code` 与 kebab-case `reason`。切片的 `map*Error` 仍是主映射；凡是逃逸到
 * 内核命令壳或公共信封的模块错误，都按这里翻成封闭码；自带 `retryable: true` 的一律 `concurrency-conflict`。
 * 表外的 `wakeflow-*` 码落到默认家族 `precondition-failed`：中间层（kernel、configuration、workspace、
 * governance、hosts）的模块错误未经翻译走到边界，说的是工作区的状态不允许。表只列默认说不对或必须逐个
 * 决定的码：foundation 的每个码（文件系统、git、进程、时钟类是 `io-failure`，数据、文本、Schema、身份类
 * 是内部不变量被打破的 `unexpected`），contracts 的每个码，以及家族与默认不同的中间层码。
 * `tests/kernel/legacy-error-families.test.ts` 断言 foundation 与 contracts 声明的每个码都在表里、表里的
 * 每个码都有声明、每个声明的码都以 `wakeflow-` 开头、中间层的码只在家族不同于默认时列出：新增一个
 * 中间层错误类不用改这里。
 */
export const LEGACY_ERROR_DEFAULT_FAMILY: WakeflowErrorCode = "precondition-failed";

export const LEGACY_ERROR_CODE_FAMILIES: Readonly<Record<string, WakeflowErrorCode>> =
  Object.freeze({
    // ---- foundation/artifact ----
    "wakeflow-loaded-artifact-tree-identity": "unexpected",
    "wakeflow-loaded-artifact-tree-transfer-candidate": "io-failure",
    "wakeflow-loaded-artifact-tree-transfer-plan": "unexpected",
    // ---- foundation/crypto ----
    "wakeflow-sha256": "unexpected",
    "wakeflow-sha256-hasher": "unexpected",
    // ---- foundation/data ----
    "wakeflow-canonical-json": "unexpected",
    "wakeflow-deterministic-json-document": "unexpected",
    "wakeflow-json-value": "unexpected",
    "wakeflow-passive-own-data": "unexpected",
    // ---- foundation/event-sourcing ----
    "wakeflow-event-sourcing-version-evolution": "unexpected",
    // ---- foundation/filesystem ----
    "wakeflow-absolute-directory-materialization": "io-failure",
    "wakeflow-absolute-directory-placement": "io-failure",
    "wakeflow-absolute-node-observation": "io-failure",
    "wakeflow-bounded-directory-tree-scan": "io-failure",
    "wakeflow-durable-atomic-file-stage-address": "io-failure",
    "wakeflow-durable-atomic-file-stage-recovery": "io-failure",
    "wakeflow-durable-atomic-file-write": "io-failure",
    "wakeflow-durable-directory-materialization": "io-failure",
    "wakeflow-durable-directory-tree-candidate": "io-failure",
    "wakeflow-durable-directory-tree-candidate-retirement": "io-failure",
    "wakeflow-durable-directory-tree-publication": "io-failure",
    "wakeflow-durable-file-candidate": "io-failure",
    "wakeflow-durable-file-copy-candidate": "io-failure",
    "wakeflow-durable-regular-file-link": "io-failure",
    "wakeflow-durable-regular-file-settlement": "io-failure",
    "wakeflow-durable-resource-entry-settlement": "io-failure",
    "wakeflow-durable-resource-rename": "io-failure",
    "wakeflow-exact-regular-file-unlink": "io-failure",
    "wakeflow-file-byte-range": "io-failure",
    "wakeflow-file-node-snapshot": "io-failure",
    "wakeflow-kernel-file-lock": "io-failure",
    "wakeflow-portable-resource-path": "io-failure",
    "wakeflow-private-mode-convergence": "io-failure",
    "wakeflow-rooted-directory": "io-failure",
    "wakeflow-rooted-directory-tree-removal": "io-failure",
    "wakeflow-rooted-exact-resource-handle": "io-failure",
    "wakeflow-rooted-read-write-scope": "io-failure",
    "wakeflow-rooted-resource-parent-handle": "io-failure",
    "wakeflow-stable-directory-read": "io-failure",
    "wakeflow-stable-file-read": "io-failure",
    "wakeflow-stable-resource-tree-read": "io-failure",
    "wakeflow-strict-text-file": "io-failure",
    "wakeflow-whole-file-content-transition": "io-failure",
    // ---- foundation/git ----
    "wakeflow-git-commit-observation": "io-failure",
    "wakeflow-git-ignore-candidate-observation": "io-failure",
    "wakeflow-git-ignore-observation": "io-failure",
    "wakeflow-git-object-id": "io-failure",
    "wakeflow-git-read-only-process": "io-failure",
    // ---- foundation/identity ----
    "wakeflow-uuid-v4": "unexpected",
    // ---- foundation/numeric ----
    "wakeflow-byte-count": "unexpected",
    // ---- foundation/resource ----
    "wakeflow-resource-processing-contract": "unexpected",
    // ---- foundation/schema ----
    "wakeflow-runtime-json-schema": "unexpected",
    // ---- foundation/text ----
    "wakeflow-markdown-json-string-literal": "unexpected",
    "wakeflow-utf8": "unexpected",
    // ---- foundation/time ----
    "wakeflow-monotonic-clock": "io-failure",
    "wakeflow-monotonic-duration": "io-failure",
    "wakeflow-utc-instant": "io-failure",
    "wakeflow-utc-wall-clock": "io-failure",
    // ---- contracts/identity ----
    "wakeflow-demand-event-stream-position": "precondition-failed",
    "wakeflow-durable-id": "invalid-request",
    "wakeflow-window-host-binding-id": "precondition-failed",
    // ---- 家族与默认不同的中间层码 ----
    // 写者戳只有 `input` 一个原因（戳的形状不对）：按输入错误报，不是工作区的状态不允许（§13.215）。
    "wakeflow-maintenance-writer": "invalid-request",
  });
