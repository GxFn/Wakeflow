/**
 * 0 级纯逻辑测试：`src/kernel/error.ts` 这个唯一的错误类型（ADR-0013 决定 D）——封闭码、原因与路径的
 * 词法核验，`fail`、`failIo`（1.4.5 批 4）与锁出口的 `failLockUnavailable`（L24），cause 链投影（§13.165 G3），旧错误类与中止的边界翻译
 * （§13.166；1.4.5 批 1），details 的短标识约束与 `failWithBlockers`（§13.131）。
 */
import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";
import {
  isWakeflowErrorCode,
  WAKEFLOW_ERROR_CODES,
} from "../../src/contracts/vocabulary/wakeflow-error-code.js";
import { KernelFileLockError } from "../../src/foundation/filesystem/kernel-file-lock.js";
import { RootedReadWriteScopeError } from "../../src/foundation/filesystem/rooted-read-write-scope.js";
import { StableDirectoryReadError } from "../../src/foundation/filesystem/stable-directory-read.js";
import { StableFileReadError } from "../../src/foundation/filesystem/stable-file-read.js";
import { StableResourceTreeReadError } from "../../src/foundation/filesystem/stable-resource-tree-read.js";
import { OperationAbortedError, throwIfAborted } from "../../src/foundation/node/abort-signal.js";
import {
  fail,
  failIo,
  failLockUnavailable,
  failWithBlockers,
  isWakeflowError,
  toWakeflowError,
  translateLegacyError,
  WakeflowError,
} from "../../src/kernel/error.js";

test("WakeflowError 只接受封闭错误码、kebab-case 原因与结构路径", () => {
  const error = new WakeflowError("precondition-failed", "review-pending", "$.demandId", {
    retryable: false,
  });
  deepEqual(error.toPublicDetails(), {
    code: "precondition-failed",
    reason: "review-pending",
    path: "$.demandId",
    retryable: false,
  });
  equal(error.message, "precondition-failed: review-pending at $.demandId");
  equal(Object.isFrozen(error), true);
  throws(() => new WakeflowError("nope" as never, "x"), TypeError);
  throws(() => new WakeflowError("unexpected", "Not Kebab"), TypeError);
  throws(() => new WakeflowError("unexpected", "x", "request.root"), TypeError);
  equal(new WakeflowError("unexpected", "x", "$/events/0").path, "$/events/0");
  equal(WAKEFLOW_ERROR_CODES.length, 12);
  equal(isWakeflowErrorCode("io-failure"), true);
  equal(isWakeflowErrorCode("IoFailure"), false);
});

test("旧错误类按家族表翻成封闭码：retryable 为 concurrency-conflict，旧码与授权事实进 details，消息不复制（§13.166）", () => {
  class LockError extends Error {
    readonly code = "wakeflow-kernel-file-lock";
    readonly reason = "timeout";
    readonly path = "$lock";
    readonly retryable = true;
  }
  const lock = translateLegacyError(new LockError("/Users/someone/private lock"));
  ok(lock !== null);
  deepEqual(lock.toPublicDetails(), {
    code: "concurrency-conflict",
    reason: "timeout",
    path: "$lock",
    retryable: true,
    details: { legacyCode: "wakeflow-kernel-file-lock" },
    causeReason: "timeout",
  });
  equal(lock.message.includes("/Users"), false);
  const publication = translateLegacyError(
    Object.assign(new Error("x"), {
      code: "wakeflow-demand-event-sourcing-publication-transaction",
      reason: "Not A Token",
      path: "/Users/someone/not-a-structural-path",
      publicationAuthority: "recoverable",
      operationId: "maintenance_operation_11111111-1111-4111-8111-111111111111",
      bindingAuthority: "/Users/someone/leak",
    }),
    "$request",
  );
  ok(publication !== null);
  deepEqual(publication.toPublicDetails(), {
    code: "precondition-failed",
    reason: "legacy",
    path: "$request",
    retryable: false,
    details: {
      legacyCode: "wakeflow-demand-event-sourcing-publication-transaction",
      operationId: "maintenance_operation_11111111-1111-4111-8111-111111111111",
      publicationAuthority: "recoverable",
    },
  });
  // 表外的 wakeflow- 码落到默认家族 precondition-failed；不是旧错误形状的异常不翻译。
  deepEqual(
    translateLegacyError(
      Object.assign(new Error("x"), { code: "wakeflow-not-a-module", reason: "r" }),
    )?.toPublicDetails(),
    {
      code: "precondition-failed",
      reason: "r",
      path: "$",
      retryable: false,
      details: { legacyCode: "wakeflow-not-a-module" },
      causeReason: "r",
    },
  );
  equal(
    translateLegacyError(Object.assign(new Error("x"), { code: "legacy-conflict", reason: "r" })),
    null,
  );
  equal(translateLegacyError(new Error("plain")), null);
  equal(
    toWakeflowError(Object.assign(new Error("x"), { code: "wakeflow-json-value", reason: "shape" }))
      .code,
    "unexpected",
  );
  equal(
    toWakeflowError(Object.assign(new Error("x"), { code: "wakeflow-json-value", reason: "shape" }))
      .reason,
    "shape",
  );
});

test("fail 抛出内核错误，toWakeflowError 把陌生异常包成 unexpected 且不复制消息", () => {
  throws(
    () => fail("concurrency-conflict", "stream-revision", "$.expectedStreamRevision"),
    (error: unknown) =>
      isWakeflowError(error) && error.code === "concurrency-conflict" && error.retryable === false,
  );
  const wrapped = toWakeflowError(new Error("/Users/private/path leaked"), "$.request");
  equal(wrapped.code, "unexpected");
  equal(wrapped.reason, "unhandled");
  equal(wrapped.path, "$.request");
  equal(wrapped.message.includes("/Users/private"), false);
  equal((wrapped.cause as Error).message.includes("leaked"), true);
  const original = new WakeflowError("not-found", "demand");
  equal(toWakeflowError(original), original);
});

test("failIo 报 io-failure：原因就是出口的标签，下层错误是 cause、它的 reason 投影为 causeReason，不可重试、没有 details（1.4.5 批 4，L24）", () => {
  class StoreError extends Error {
    readonly reason = "commit-uncertain";
  }
  const cause = new StoreError("/Users/someone/private locator");
  throws(
    () => failIo("locator-write", "$locator", cause),
    (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      equal(error.cause, cause);
      equal(error.details, null);
      equal(error.message.includes("/Users"), false);
      deepEqual(error.toPublicDetails(), {
        code: "io-failure",
        reason: "locator-write",
        path: "$locator",
        retryable: false,
        causeReason: "commit-uncertain",
      });
      return true;
    },
  );
});

test("failIo：几次重读之后仍在变的稳定读取不是 I/O 失败，是可重试的 concurrency-conflict/read-changed，位置仍是出口的 path（L24）", () => {
  for (const cause of [
    new StableFileReadError("source-changed", "$resource"),
    new StableFileReadError("expectation-changed", "$resource"),
    new StableDirectoryReadError("expectation-changed", "$resource"),
    new StableResourceTreeReadError("source-changed", "$resource"),
  ]) {
    throws(
      () => failIo("locator-read", "$locator", cause),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        equal(error.cause, cause);
        deepEqual(error.toPublicDetails(), {
          code: "concurrency-conflict",
          reason: "read-changed",
          path: "$locator",
          retryable: true,
          causeReason: cause.reason,
        });
        return true;
      },
    );
  }
  throws(
    () => failIo("locator-read", "$locator", new StableFileReadError("not-found", "$resource")),
    (error: unknown) =>
      isWakeflowError(error) && error.code === "io-failure" && error.reason === "locator-read",
  );
});

test("failLockUnavailable：锁的 input 与 reentered（含被别的模块包住的那一层）是 unexpected，别的拿不到锁是 io-failure；原因是出口的标签，都不可重试（L24）", () => {
  const cases: readonly (readonly [Error & { readonly reason: string }, string])[] = [
    [new KernelFileLockError("input", "$options"), "unexpected"],
    [new KernelFileLockError("reentered", "$lock"), "unexpected"],
    [new RootedReadWriteScopeError("input", "$scope"), "unexpected"],
    [
      new RootedReadWriteScopeError("unsafe", "$scope", {
        cause: new KernelFileLockError("reentered", "$lock"),
      }),
      "unexpected",
    ],
    [new KernelFileLockError("unsafe-lock", "$lock"), "io-failure"],
    [new KernelFileLockError("unsupported", "$lock"), "io-failure"],
    [new KernelFileLockError("operation-failure", "$lock"), "io-failure"],
    [new RootedReadWriteScopeError("unsupported", "$scope"), "io-failure"],
  ];
  for (const [cause, code] of cases) {
    throws(
      () => failLockUnavailable("pod-lock", "$pod", cause),
      (error: unknown) => {
        if (!isWakeflowError(error)) return false;
        equal(error.cause, cause);
        deepEqual(error.toPublicDetails(), {
          code,
          reason: "pod-lock",
          path: "$pod",
          retryable: false,
          causeReason: cause.reason,
        });
        return true;
      },
    );
  }
});

test("中止只在边界翻一次：OperationAbortedError 成为 io-failure/aborted/$signal，不可重试、没有 details 与 cause（1.4.5 批 1）", () => {
  const abort = new OperationAbortedError({ cause: new Error("/Users/private abort reason") });
  const failure = toWakeflowError(abort, "$request");
  equal(failure.code, "io-failure");
  equal(failure.reason, "aborted");
  equal(failure.path, "$signal");
  equal(failure.retryable, false);
  equal(failure.details, null);
  equal(failure.cause, undefined);
  equal(failure.message.includes("/Users"), false);
  deepEqual(failure.toPublicDetails(), {
    code: "io-failure",
    reason: "aborted",
    path: "$signal",
    retryable: false,
  });
  throws(() => throwIfAborted(AbortSignal.abort()), OperationAbortedError);
  equal(throwIfAborted(new AbortController().signal), undefined);
  equal(throwIfAborted(undefined), undefined);
});

test("公共细节沿 cause 链投影第一个 Node errno 与第一个内层 reason，不复制消息（§13.165 G3）", () => {
  const errno = Object.assign(new Error("EACCES: permission denied, rm '/Users/someone/x'"), {
    code: "EACCES",
  });
  class LegacyError extends Error {
    readonly reason = "stage-recovery-required";
  }
  const nested = new WakeflowError("io-failure", "demand-root-remove", "$demandRoot", {
    cause: new LegacyError("legacy", { cause: errno }),
  });
  deepEqual(nested.toPublicDetails(), {
    code: "io-failure",
    reason: "demand-root-remove",
    path: "$demandRoot",
    retryable: false,
    causeCode: "EACCES",
    causeReason: "stage-recovery-required",
  });
  equal(JSON.stringify(nested.toPublicDetails()).includes("/Users"), false);
  // 只有 errno：没有 causeReason；内层 reason 不是 kebab 记号时省略；没有 cause 时两者都不出现。
  deepEqual(
    new WakeflowError("io-failure", "receipt-read", "$receipt", { cause: errno }).toPublicDetails(),
    {
      code: "io-failure",
      reason: "receipt-read",
      path: "$receipt",
      retryable: false,
      causeCode: "EACCES",
    },
  );
  const loud = Object.assign(new Error("x"), { reason: "Not A Token /Users/someone" });
  equal(Object.hasOwn(toWakeflowError(loud).toPublicDetails(), "causeReason"), false);
  equal(Object.hasOwn(new WakeflowError("unexpected", "x").toPublicDetails(), "causeCode"), false);
  // 内核错误套内核错误：内层 reason 进入 causeReason；自引用的链在 16 层处停止。
  const inner = new WakeflowError("concurrency-conflict", "lock-held", "$lock");
  equal(
    new WakeflowError("io-failure", "wrapped", "$", { cause: inner }).toPublicDetails().causeReason,
    "lock-held",
  );
  const loop: { cause?: unknown } = {};
  loop.cause = loop;
  deepEqual(new WakeflowError("unexpected", "x", "$", { cause: loop }).toPublicDetails(), {
    code: "unexpected",
    reason: "x",
    path: "$",
    retryable: false,
  });
  // 上限是 16 层（r5 R5-3）：第 16 层的 errno 与 reason 还投影，第 17 层的不再读。
  const chainEndingAt = (depth: number): object => {
    let node: object = Object.assign(new Error("deepest"), { code: "ENOENT", reason: "deepest" });
    for (let level = 1; level < depth; level += 1) node = { cause: node };
    return node;
  };
  deepEqual(
    new WakeflowError("unexpected", "x", "$", { cause: chainEndingAt(16) }).toPublicDetails(),
    {
      code: "unexpected",
      reason: "x",
      path: "$",
      retryable: false,
      causeCode: "ENOENT",
      causeReason: "deepest",
    },
  );
  deepEqual(
    new WakeflowError("unexpected", "x", "$", { cause: chainEndingAt(17) }).toPublicDetails(),
    { code: "unexpected", reason: "x", path: "$", retryable: false },
  );
});

test("cause 链上的 Proxy 不投影 reason，也不让公共细节抛错（r5 R5-4）", () => {
  const { proxy: revoked, revoke } = Proxy.revocable({ reason: "revoked-reason" }, {});
  revoke();
  const trapping = new Proxy(
    { reason: "trapped-reason" },
    {
      getOwnPropertyDescriptor() {
        throw new Error("trap at /Users/someone");
      },
    },
  );
  const transparent = new Proxy({ reason: "proxied-reason" }, {});
  for (const proxy of [revoked, trapping, transparent]) {
    deepEqual(new WakeflowError("unexpected", "x", "$", { cause: proxy }).toPublicDetails(), {
      code: "unexpected",
      reason: "x",
      path: "$",
      retryable: false,
    });
  }
  // Proxy 只是被跳过：它后面的真实错误照样投影。
  const behind = new Proxy(
    { reason: "trapped-reason", cause: new WakeflowError("concurrency-conflict", "lock-held") },
    {
      getOwnPropertyDescriptor() {
        throw new Error("trap");
      },
    },
  );
  equal(
    new WakeflowError("io-failure", "wrapped", "$", { cause: behind }).toPublicDetails()
      .causeReason,
    "lock-held",
  );
});

test("WakeflowError details 只接受少量短标识并进入公共细节", () => {
  const operationId = "maintenance_operation_11111111-1111-4111-8111-111111111111";
  const error = new WakeflowError("recovery-required", "journal", "$request.root", {
    details: { operationId },
  });
  deepEqual(error.toPublicDetails(), {
    code: "recovery-required",
    reason: "journal",
    path: "$request.root",
    retryable: false,
    details: { operationId },
  });
  equal(Object.isFrozen(error.details), true);
  equal(new WakeflowError("unexpected", "x", "$", { details: {} }).details, null);
  equal(Object.hasOwn(new WakeflowError("unexpected", "x").toPublicDetails(), "details"), false);
  throws(
    () => new WakeflowError("unexpected", "x", "$", { details: { path: "/Users/someone/x" } }),
    TypeError,
  );
  throws(
    () => new WakeflowError("unexpected", "x", "$", { details: { "bad key": "v" } }),
    TypeError,
  );
  throws(
    () => new WakeflowError("unexpected", "x", "$", { details: { note: "has space" } }),
    TypeError,
  );
});

test("failWithBlockers：阻塞码是原因，details 至多 8 项，非标识阻塞项只留阻塞码（§13.131 审查）", () => {
  const blockers = [
    "section-anchor-unknown:性能约束",
    ...Array.from({ length: 9 }, (_, index) => `step-uncovered:ts-${index + 1}`),
  ];
  throws(
    () => failWithBlockers(blockers, "$request.sectionAnchors"),
    (error: unknown) => {
      if (!isWakeflowError(error)) return false;
      const details = error.toPublicDetails();
      equal(details.code, "precondition-failed");
      equal(details.reason, "section-anchor-unknown");
      equal(details.path, "$request.sectionAnchors");
      equal(Object.keys(details.details ?? {}).length, 8);
      equal(details.details?.blocker, "section-anchor-unknown");
      equal(details.details?.blocker2, "step-uncovered:ts-1");
      return true;
    },
  );
  throws(
    () => failWithBlockers([], "$"),
    (error: unknown) => isWakeflowError(error) && error.reason === "empty-blockers",
  );
  // 翻译来的阻塞拒绝带上它接住的错误（r5 R5-5）：内层 reason 投影为 causeReason。
  const caught = new WakeflowError("precondition-failed", "relation", "$route");
  throws(
    () => failWithBlockers(["test-environment-authority"], "$request.taskPackage", caught),
    (error: unknown) =>
      isWakeflowError(error) &&
      error.cause === caught &&
      error.toPublicDetails().causeReason === "relation",
  );
});
