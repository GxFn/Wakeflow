import { types } from "node:util";
import {
  isWakeflowErrorCode,
  type WakeflowErrorCode,
} from "../contracts/vocabulary/wakeflow-error-code.js";
import { OperationAbortedError } from "../foundation/node/abort-signal.js";
import { readNodeSystemErrorCode } from "../foundation/node/node-system-error.js";
import {
  LEGACY_ERROR_CODE_FAMILIES,
  LEGACY_ERROR_DEFAULT_FAMILY,
} from "./legacy-error-families.js";

/**
 * Wakeflow Kernel / Error：整个运行时唯一的错误类型（ADR-0013 决定 D）。
 *
 * 一个错误由封闭错误码、短的 kebab-case 原因、结构路径和可重试标记组成，
 * 可选地附带少量短标识 `details`（例如恢复所需的 operationId）。
 * 这些字段都是稳定且可公开的：不含原始异常消息、绝对路径、句柄或用户文本；
 * `details` 的键与值都限定在短标识字符集内，写不进路径与自由文本。
 * 原始异常只保留在 `cause` 上供本地诊断，从不进入公共结果；唯一从 cause 链投影出来的是两个短
 * 记号（§13.165 G3）：第一个 Node 系统错误码（`EACCES`、`ENOSPC`…）为 `causeCode`，第一个内层
 * 错误的 kebab-case `reason` 为 `causeReason`。两者都不含路径与用户文本，是用户能据以行动的信息。
 */

const REASON_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;
const REASON_MAXIMUM_LENGTH = 64;
const PATH_PATTERN = /^\$[A-Za-z0-9_.[\]$/-]*$/u;
const PATH_MAXIMUM_LENGTH = 256;

export interface WakeflowErrorPublicDetails {
  readonly code: WakeflowErrorCode;
  readonly reason: string;
  readonly path: string;
  readonly retryable: boolean;
  /** 可公开的少量短标识，例如恢复所需的 operationId；没有则省略。 */
  readonly details?: Readonly<Record<string, string>>;
  /** cause 链上第一个 Node 系统错误码（`E…`）；没有则省略。 */
  readonly causeCode?: string;
  /** cause 链上第一个内层错误的 kebab-case `reason`；没有则省略。 */
  readonly causeReason?: string;
}

export interface WakeflowErrorOptions {
  readonly retryable?: boolean;
  readonly cause?: unknown;
  readonly details?: Readonly<Record<string, string>>;
}

const DETAIL_KEY_PATTERN = /^[a-z][A-Za-z0-9]{0,31}$/u;
const DETAIL_VALUE_PATTERN = /^[A-Za-z0-9_.:-]{1,128}$/u;
const DETAIL_MAXIMUM_ENTRIES = 8;

function assertDetails(
  details: Readonly<Record<string, string>> | undefined,
): Readonly<Record<string, string>> | null {
  if (details === undefined) return null;
  if (typeof details !== "object" || details === null || Array.isArray(details)) {
    throw new TypeError("WakeflowError details must be a plain record.");
  }
  const entries = Object.entries(details);
  if (entries.length === 0) return null;
  if (entries.length > DETAIL_MAXIMUM_ENTRIES) {
    throw new TypeError("WakeflowError details carry too many entries.");
  }
  for (const [key, value] of entries) {
    if (
      !DETAIL_KEY_PATTERN.test(key) ||
      typeof value !== "string" ||
      !DETAIL_VALUE_PATTERN.test(value)
    ) {
      throw new TypeError(
        "WakeflowError details must map short camelCase keys to short identifier values.",
      );
    }
  }
  return Object.freeze(Object.fromEntries(entries));
}

function assertReason(reason: string): string {
  if (
    reason.length === 0 ||
    reason.length > REASON_MAXIMUM_LENGTH ||
    !REASON_PATTERN.test(reason)
  ) {
    throw new TypeError("WakeflowError reason must be a short kebab-case token.");
  }
  return reason;
}

function assertPath(path: string): string {
  if (path.length > PATH_MAXIMUM_LENGTH || !PATH_PATTERN.test(path)) {
    throw new TypeError("WakeflowError path must be a structural $-path.");
  }
  return path;
}

/** cause 链最多读的层数（公共投影与事故记录共用）：只为挡住环，深到能装下最深的翻译链。 */
export const CAUSE_CHAIN_MAXIMUM_DEPTH = 16;

/**
 * 一个被抛出的值能不能读它的属性：对象，且不是 Proxy。Proxy 上的任何反射都会执行陷阱里的代码、可能抛错，
 * 所以公共投影、边界翻译与事故记录读 cause 链上的一层之前都先问这里（r5 R5-4）；Proxy 那一层什么也不读，
 * 链照常经它的 `cause` 往下走。与 `readNodeSystemErrorCode` 先排除 Proxy 是同一道护栏。
 */
export function isInspectableErrorValue(value: unknown): value is object {
  return typeof value === "object" && value !== null && !types.isProxy(value);
}

function ownReasonToken(value: object): string | null {
  if (!isInspectableErrorValue(value)) return null;
  const descriptor = Object.getOwnPropertyDescriptor(value, "reason");
  const reason =
    descriptor !== undefined && Object.hasOwn(descriptor, "value") ? descriptor.value : null;
  return typeof reason === "string" &&
    reason.length > 0 &&
    reason.length <= REASON_MAXIMUM_LENGTH &&
    REASON_PATTERN.test(reason)
    ? reason
    : null;
}

/**
 * 沿 cause 链（最多 16 层）取第一个 Node 系统错误码与第一个内层 `reason` 记号；两者都按词法核验，
 * 既不复制消息，也不读取访问器或原型字段。
 */
function causeChain(cause: unknown): readonly object[] {
  const chain: object[] = [];
  let current: unknown = cause;
  while (
    chain.length < CAUSE_CHAIN_MAXIMUM_DEPTH &&
    typeof current === "object" &&
    current !== null
  ) {
    chain.push(current);
    try {
      current = (current as { cause?: unknown }).cause;
    } catch {
      break;
    }
  }
  return chain;
}

function causeProjection(cause: unknown): Readonly<{ causeCode?: string; causeReason?: string }> {
  const chain = causeChain(cause);
  const causeCode = chain
    .map((node) => readNodeSystemErrorCode(node))
    .find((code) => code !== undefined);
  const causeReason = chain.map((node) => ownReasonToken(node)).find((reason) => reason !== null);
  return {
    ...(causeCode === undefined ? {} : { causeCode }),
    ...(causeReason === null || causeReason === undefined ? {} : { causeReason }),
  };
}

export class WakeflowError extends Error {
  override readonly name = "WakeflowError";
  readonly code: WakeflowErrorCode;
  readonly reason: string;
  readonly path: string;
  readonly retryable: boolean;
  readonly details: Readonly<Record<string, string>> | null;

  constructor(
    code: WakeflowErrorCode,
    reason: string,
    path = "$",
    options: WakeflowErrorOptions = {},
  ) {
    if (!isWakeflowErrorCode(code)) {
      throw new TypeError("WakeflowError code must come from the closed table.");
    }
    const admittedReason = assertReason(reason);
    const admittedPath = assertPath(path);
    const admittedDetails = assertDetails(options.details);
    super(`${code}: ${admittedReason} at ${admittedPath}`, {
      cause: options.cause,
    });
    this.code = code;
    this.reason = admittedReason;
    this.path = admittedPath;
    this.retryable = options.retryable === true;
    this.details = admittedDetails;
    Object.freeze(this);
  }

  /** 可进入公共结果与 MCP 错误信封的稳定字段：四个必有字段、details 与 cause 链的两个记号。 */
  toPublicDetails(): Readonly<WakeflowErrorPublicDetails> {
    return Object.freeze({
      code: this.code,
      reason: this.reason,
      path: this.path,
      retryable: this.retryable,
      ...(this.details === null ? {} : { details: this.details }),
      ...causeProjection(this.cause),
    });
  }
}

export function isWakeflowError(value: unknown): value is WakeflowError {
  return value instanceof WakeflowError;
}

/** 抛出一个 `WakeflowError`；作为 `never` 表达式用在校验分支里。 */
export function fail(
  code: WakeflowErrorCode,
  reason: string,
  path = "$",
  options: WakeflowErrorOptions = {},
): never {
  throw new WakeflowError(code, reason, path, options);
}

/**
 * 把下层的 I/O 失败报成 `io-failure`：原因就是出口的固定标签（`locator-read`），下层错误留作 cause——
 * 它的 `reason` 经 `causeReason` 公开（`not-found`、`commit-uncertain`），不可重试，没有 details
 * （1.4.5 L24：一个出口一个固定原因）。下层是一次稳定读取、几次重读之后仍在变（`sourceChanged`）时不是
 * I/O 失败：读输给了并发的写者，重试能赢，报可重试的 `concurrency-conflict/read-changed`，位置仍是 `path`。
 */
export function failIo(
  label: string,
  path: string,
  error: { readonly reason: string; readonly sourceChanged?: boolean },
): never {
  if (error.sourceChanged === true) {
    fail("concurrency-conflict", "read-changed", path, { cause: error, retryable: true });
  }
  fail("io-failure", label, path, { cause: error });
}

/** 锁原语（`KernelFileLockError`、`RootedReadWriteScopeError`）里说明是 Wakeflow 自己出错的两个原因。 */
const LOCK_FAULT_REASONS: ReadonlySet<string> = new Set(["input", "reentered"]);

/**
 * 拿不到锁、又不是等到超时（超时由出口自己写成可重试的 `concurrency-conflict/<标签>`）：原因是出口的
 * 标签，锁的失败留作 cause（1.4.5 L24）。锁的引用或选项不对（`input`）、同一条调用链又拿同一把锁
 * （`reentered`）是 Wakeflow 自己拼错了值，报 `unexpected`；其余——锁文件不安全、卷不支持咨询锁、锁目录
 * 建不出、系统调用失败——是环境，报 `io-failure`。两者都不可重试。分类看 cause 链上锁原语自己的原因：
 * 把锁的失败包进自己词汇的模块（窗口绑定存储的 `lock-unsafe`）在它下面留着那一层。
 */
export function failLockUnavailable(
  label: string,
  path: string,
  error: { readonly reason: string },
): never {
  if (causeChain(error).some((node) => LOCK_FAULT_REASONS.has(ownReasonToken(node) ?? ""))) {
    fail("unexpected", label, path, { cause: error });
  }
  fail("io-failure", label, path, { cause: error });
}

/**
 * 以阻塞项拒绝：第一个阻塞项冒号前的阻塞码是原因，全部阻塞项按 `blocker`、`blocker2`… 进入公开
 * details（至多 8 个）。details 的值只能是短标识，所以带别的字符的阻塞项（例如 Unicode 章节锚点
 * `section-anchor-unknown:性能约束`）只留下阻塞码（§13.131 审查）。
 */
export function failWithBlockers(
  blockers: readonly string[],
  path: string,
  cause?: unknown,
): never {
  const first = blockers[0];
  if (first === undefined) fail("unexpected", "empty-blockers", path);
  const identifier = (blocker: string): string => {
    if (DETAIL_VALUE_PATTERN.test(blocker)) return blocker;
    const code = blocker.split(":")[0] ?? "";
    return DETAIL_VALUE_PATTERN.test(code) ? code : "blocker";
  };
  fail("precondition-failed", first.split(":")[0] ?? first, path, {
    ...(cause === undefined ? {} : { cause }),
    details: Object.fromEntries(
      blockers
        .slice(0, DETAIL_MAXIMUM_ENTRIES)
        .map((blocker, index) => [
          index === 0 ? "blocker" : `blocker${index + 1}`,
          identifier(blocker),
        ]),
    ),
  });
}

const LEGACY_CODE_PATTERN = /^wakeflow-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
/** 旧发布与锁错误携带的授权事实：值是短记号，进入 `details` 原样转告。只列还有错误类设置的字段。 */
const LEGACY_DETAIL_FIELDS = Object.freeze([
  "operationId",
  "bindingAuthority",
  "publicationAuthority",
] as const);

function ownStringProperty(value: object, key: string): string | null {
  const descriptor = Object.getOwnPropertyDescriptor(value, key);
  return descriptor !== undefined &&
    Object.hasOwn(descriptor, "value") &&
    typeof descriptor.value === "string"
    ? descriptor.value
    : null;
}

/**
 * 旧错误类的边界翻译（ADR-0013 决定 D，§13.166 批次 1）：自带 `wakeflow-<module>` 码与 kebab
 * `reason` 的异常按 `LEGACY_ERROR_CODE_FAMILIES` 翻成封闭码，表外的码落到默认家族
 * `LEGACY_ERROR_DEFAULT_FAMILY`（`precondition-failed`）；`retryable: true` 的一律是
 * `concurrency-conflict`；`reason` 与结构 `path` 只有通过词法核验才沿用，旧码进入
 * `details.legacyCode`，授权事实字段按短记号进入 `details`；原异常留在 `cause`（消息不复制，errno
 * 经 `causeCode` 投影）。不是旧错误形状时返回 null；Proxy 不读（`isInspectableErrorValue`），也返回 null。
 */
export function translateLegacyError(error: unknown, path = "$"): WakeflowError | null {
  if (!isInspectableErrorValue(error)) return null;
  const code = ownStringProperty(error, "code");
  const reason = ownStringProperty(error, "reason");
  if (code === null || reason === null || !LEGACY_CODE_PATTERN.test(code)) return null;
  const retryable = Object.getOwnPropertyDescriptor(error, "retryable")?.value === true;
  const family = LEGACY_ERROR_CODE_FAMILIES[code] ?? LEGACY_ERROR_DEFAULT_FAMILY;
  const legacyPath = ownStringProperty(error, "path");
  const details: Record<string, string> = { legacyCode: code };
  for (const field of LEGACY_DETAIL_FIELDS) {
    const value = ownStringProperty(error, field);
    if (value !== null && DETAIL_VALUE_PATTERN.test(value)) details[field] = value;
  }
  return new WakeflowError(
    retryable ? "concurrency-conflict" : family,
    reason.length > 0 && reason.length <= REASON_MAXIMUM_LENGTH && REASON_PATTERN.test(reason)
      ? reason
      : "legacy",
    legacyPath !== null && legacyPath.length <= PATH_MAXIMUM_LENGTH && PATH_PATTERN.test(legacyPath)
      ? legacyPath
      : path,
    { retryable, cause: error, details },
  );
}

/**
 * 把任意异常收敛为 `WakeflowError`：已是内核错误则原样返回，中止翻成 `io-failure` / `aborted` /
 * `$signal`，旧错误类按边界翻译，其余包成 `unexpected`，原始异常只作为 `cause` 保留，消息不复制。
 */
export function toWakeflowError(error: unknown, path = "$"): WakeflowError {
  if (isWakeflowError(error)) return error;
  // 不带 cause：中止没有更深的原因可报，公开细节与此前内核预检抛出的字节相同（没有 causeReason）。
  if (error instanceof OperationAbortedError) {
    return new WakeflowError("io-failure", "aborted", "$signal");
  }
  return (
    translateLegacyError(error, path) ??
    new WakeflowError("unexpected", "unhandled", path, { cause: error })
  );
}
