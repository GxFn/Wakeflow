import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import { WAKEFLOW_ERROR_CODES } from "../../src/contracts/vocabulary/wakeflow-error-code.js";
import { WakeflowError } from "../../src/kernel/error.js";
import {
  assertRefusalReasonsVisible,
  checkRefusalReference,
  isKernelReasonToken,
  RefusalReferenceCodegenError,
  refusalSliceOf,
  renderRefusalReference,
  scanRefusalReasons,
  WAKEFLOW_ERROR_CODE_VALUES,
} from "../../tooling/codegen/refusal-reference.js";

/**
 * 级别 5（制品与发布）：业务拒绝 reason 的参考表（open-items G5；1.4.5 批 6a 的生成器加固）。
 *
 * 参考随 Controller 技能发布，内容从源码里扫出来（swc 解析）。这里钉几件事——提交的参考与当前源码没有漂移；
 * 扫描认得拒绝在源码里的几种写法（内核 `fail` 与它的改名导入、第一个参数是 `WakeflowErrorCode` 的本地函数、
 * 表里的元组、模板、两支字面量的条件），不把别的模块自己的 `fail` 当成拒绝；三道检查各自在一个摆出来的违例
 * 上失败并给出文件与行；允许表外的违例与不再匹配的允许登记都让生成失败；注记点名的 reason 从源码里消失时
 * 生成失败；生成器抄的错误码表与原因文法和内核的相同。
 */

const KERNEL_IMPORT = 'import { fail } from "../../kernel/error.js";';

/** 拼出带插值的源码文本：`$` 与 `{` 分开写，这一行自己就不是一个漏写的模板。 */
function interpolated(before: string, after: string): string {
  return `${before}$${after}`;
}

test("提交的参考与源码里的拒绝 reason 没有漂移，并且在参考文件的行数预算之内", () => {
  const result = checkRefusalReference(process.cwd());
  ok(result.reasons > 100, `the scan found the refusal reasons (${result.reasons})`);
  ok(result.lines <= 400, `reference files stay within 400 lines (${result.lines})`);
});

test("扫描认得 fail、改名导入、reject、映射元组、模板与条件；别的模块自己的 fail、路径与展开调用不是 reason", () => {
  const scanned = scanRefusalReasons([
    {
      file: "src/capabilities/demand/service.ts",
      text: [
        KERNEL_IMPORT,
        'fail("concurrency-conflict", "stream-advanced", "$demandRoot", { retryable: true });',
        'const TABLE = { "idempotency-conflict": ["idempotency-mismatch", "request-digest", "$request.idempotencyKey"] };',
        // 模板字面量的写法（占位符拆开写，免得这一行自己被当成漏写的模板）。
        [
          'fail("precondition-failed", `lifecycle-$',
          "{snapshot.demand.lifecycle}`, path, { cause: error });",
        ].join(""),
        'fail(\n  "not-found",\n  "demand-unknown",\n  "$request.demandId",\n);',
        'fail("precondition-failed", ready ? "plan-blocked" : "plan-stale", "$request.planDigest");',
        // 展开调用的表由元组那一条看见；别的码不在参考里。
        "fail(...TABLE[key], path);",
        'fail("io-failure", "demand-root-remove", "$demandRoot");',
      ].join("\n"),
    },
    {
      file: "src/capabilities/endpoint/decide.ts",
      text: [
        'import type { WakeflowErrorCode } from "../../contracts/vocabulary/wakeflow-error-code.js";',
        "function reject(code: WakeflowErrorCode, reason: string, path: string) { return { code, reason, path }; }",
        'reject("precondition-failed", "claim-held", "$request.windowId");',
      ].join("\n"),
    },
    {
      file: "src/configuration/config.ts",
      text: [
        'import { fail as failWakeflow } from "../kernel/error.js";',
        'failWakeflow("precondition-failed", "config-authority", path, { cause: error });',
        // 本模块自己的 fail：第一个参数是本模块的原因，不是错误码。
        "function fail(reason: string, path: string) { throw new Error(reason + path); }",
        'fail("not-found", "$x");',
      ].join("\n"),
    },
  ]);
  deepEqual(
    [...scanned.byCode].map(([code, slices]) => [code, [...slices]]),
    [
      ["concurrency-conflict", [["demand", ["stream-advanced"]]]],
      ["idempotency-mismatch", [["demand", ["request-digest"]]]],
      [
        "precondition-failed",
        [
          ["configuration", ["config-authority"]],
          ["demand", ["lifecycle-<lifecycle>", "plan-blocked", "plan-stale"]],
          ["endpoint", ["claim-held"]],
        ],
      ],
      ["not-found", [["demand", ["demand-unknown"]]]],
    ],
  );
  deepEqual(scanned.violations, []);
  equal(refusalSliceOf("src/capabilities/result-review/service.ts"), "result-review");
  equal(refusalSliceOf("src/entrypoints/wakeflow-caller-role-gate.ts"), "entrypoints");
});

test("三道检查各自在摆出的违例上报出检查名、文件与行：原样转出的原因、违反原因文法的原因、以插值开头的模板", () => {
  const scanned = scanRefusalReasons([
    {
      file: "src/capabilities/planted/service.ts",
      text: [
        KERNEL_IMPORT,
        'fail("precondition-failed", error.reason, "$request", { cause: error });',
        'const ROWS = { stale: ["precondition-failed", null, "$request.planDigest"] };',
        ['fail("concurrency-conflict", `evidence-lock-$', '{error.reason}`, "$x");'].join(""),
        'fail("precondition-failed", "package-claim:pending", "$board");',
        ['fail("precondition-failed", `package-claim:$', '{state.status}`, "$board");'].join(""),
        'fail("io-failure", "Board_Index", "$board");',
        ['fail("concurrency-conflict", `$', '{scope}-in-flight`, "$board");'].join(""),
        "fail(code, reason ?? error.reason, path);",
      ].join("\n"),
    },
  ]);
  deepEqual(
    scanned.violations.map(({ check, line, reason }) => [check, line, reason]),
    [
      ["nonliteral", 2, "error.reason"],
      ["nonliteral", 3, "null"],
      ["nonliteral", 4, interpolated("`evidence-lock-", "{error.reason}`")],
      ["grammar", 5, '"package-claim:pending"'],
      ["grammar", 6, interpolated("`package-claim:", "{state.status}`")],
      ["grammar", 7, '"Board_Index"'],
      ["leading-interpolation", 8, interpolated("`", "{scope}-in-flight`")],
      ["nonliteral", 9, "reason ?? error.reason"],
    ],
  );
  throws(
    () => assertRefusalReasonsVisible(scanned, []),
    (error: unknown) =>
      error instanceof RefusalReferenceCodegenError &&
      error.code === "wakeflow-refusal-reference-grammar" &&
      error.message.includes("src/capabilities/planted/service.ts:2: reason error.reason") &&
      error.message.includes(
        'src/capabilities/planted/service.ts:5: reason "package-claim:pending"',
      ) &&
      error.message.includes(
        interpolated("src/capabilities/planted/service.ts:8: reason `", "{scope}-in-flight`"),
      ),
  );
});

test("允许表盖住第 1、3 道的违例而不盖语法违例；次数不符或不再匹配的登记让生成失败", () => {
  const planted = (lines: readonly string[]) =>
    scanRefusalReasons([
      { file: "src/capabilities/planted/allowed.ts", text: [KERNEL_IMPORT, ...lines].join("\n") },
    ]);
  const passthrough = planted([
    'fail("precondition-failed", error.reason, "$a");',
    'fail("precondition-failed", error.reason, "$b");',
  ]);
  const twice = {
    file: "src/capabilities/planted/allowed.ts",
    reason: "error.reason",
    count: 2,
    why: "test",
  };
  assertRefusalReasonsVisible(passthrough, [twice]);
  throws(
    () => assertRefusalReasonsVisible(passthrough, [{ ...twice, count: 1 }]),
    (error: unknown) =>
      error instanceof RefusalReferenceCodegenError &&
      error.code === "wakeflow-refusal-reference-nonliteral" &&
      error.message.includes("expects 1 call site(s) and the scan finds 2"),
  );
  throws(
    () =>
      assertRefusalReasonsVisible(planted(['fail("precondition-failed", "plan-stale", "$a");']), [
        twice,
      ]),
    (error: unknown) =>
      error instanceof RefusalReferenceCodegenError &&
      error.code === "wakeflow-refusal-reference-allowlist-stale",
  );
  throws(
    () =>
      assertRefusalReasonsVisible(planted(['fail("precondition-failed", "Plan_Stale", "$a");']), [
        { file: "src/capabilities/planted/allowed.ts", reason: '"Plan_Stale"', why: "test" },
      ]),
    (error: unknown) =>
      error instanceof RefusalReferenceCodegenError &&
      error.code === "wakeflow-refusal-reference-grammar",
  );
});

test("生成器抄的错误码表与原因文法和内核的相同", () => {
  deepEqual([...WAKEFLOW_ERROR_CODE_VALUES], [...WAKEFLOW_ERROR_CODES]);
  for (const reason of [
    "plan-stale",
    "a",
    "root-not-found",
    "x".repeat(64),
    "x".repeat(65),
    "package-claim:pending",
    "Plan",
    "plan_stale",
    "plan--stale",
    "-plan",
    "plan-",
    "1plan",
    "plan.stale",
    "",
  ]) {
    let kernelAccepts = true;
    try {
      new WakeflowError("precondition-failed", reason);
    } catch {
      kernelAccepts = false;
    }
    equal(isKernelReasonToken(reason), kernelAccepts, JSON.stringify(reason));
  }
});

test("参考按 code 给出处理办法与各切片的 reason；注记点名的 reason 不在源码里时生成失败", () => {
  const complete = scanRefusalReasons([
    {
      file: "src/capabilities/all/service.ts",
      text: [
        KERNEL_IMPORT,
        ...[
          "request-digest",
          "stream-advanced",
          "review-unit-stale",
          "fence-mismatch",
          "window-claimed",
          "binding-changed",
          "window-session-switched",
          "claim-held",
          "claim-active",
          "pod-busy",
          "pod-unknown",
          "worktree-occupied",
          "hook-evidence-missing",
          "lifecycle-journal-pending",
          "lifecycle-journal-unusable",
          "archive-outcome",
          "lifecycle-state-undecided",
          "pod-lifecycle-residue",
          "append-candidates-pending",
          "evidence-publication-pending",
          "demand-publication",
          "creation-abandoned",
          "demand-archived",
          "demand-authority",
          "authority-reference-unknown",
          "package-claim",
          "public-result-bytes",
          "capability",
          "read-changed",
          "observation-file",
          "demand-unavailable",
          "evidence-locator-invalid",
          "evidence-unknown",
          "evidence-member-missing",
          "evidence-digest-mismatch",
          "evidence-kind-mismatch",
          "evidence-unreadable",
          "shared-preview",
          "contribution",
        ].map((reason) => `fail("precondition-failed", "${reason}", "$x");`),
      ].join("\n"),
    },
  ]);
  const text = renderRefusalReference(complete);
  ok(text.startsWith("# Refusals by code and reason\n"));
  ok(text.includes("## `idempotency-mismatch` - this idempotency key already belongs"));
  ok(text.includes("## `root-invalid` - a directory Wakeflow must hold"));
  ok(
    text.includes(
      "- **all**: `append-candidates-pending`, `archive-outcome`, `authority-reference-unknown`, `binding-changed`, `capability`, `claim-active`, `claim-held`",
    ),
  );
  ok(text.includes("- `request-digest` - the key was used with a different request body."));
  ok(text.includes("- `read-changed` - the file or directory at `path` kept changing"));
  ok(
    text.includes(
      "- `shared-preview`, `contribution` - the maintenance preview could not be put together",
    ),
  );
  throws(
    () => renderRefusalReference(scanRefusalReasons([])),
    (error: unknown) =>
      error instanceof RefusalReferenceCodegenError &&
      error.code === "wakeflow-refusal-reference-note",
  );
  // pod 预览的阻塞码（1.4.12 E3d）：照印的一张表，不与源码核对；被阻塞的预览不带下一步，三个码由关闭步骤讲。
  ok(text.includes("## Pod preview blockers\n"));
  ok(text.includes("The close steps in\n`windows-and-pods.md` cover `demand-active`"));
  ok(text.includes("- `name-mismatch` - this idempotency key already created a pod"));
  ok(text.includes("- `worktree-occupied` - the checkout in the observation is still held"));
});
