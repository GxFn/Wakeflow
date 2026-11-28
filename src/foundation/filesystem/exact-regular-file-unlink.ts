import { type Fail, failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import {
  type FileNodeSnapshot,
  sameFileAfterLinkChange,
  sameFileNodeIdentity,
  sameFileNodeSnapshot,
} from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import type { PortableResourcePath } from "./portable-resource-path.js";
import type { RootedDirectory } from "./rooted-directory.js";
import {
  closeExactResourceHandle,
  RootedExactResourceHandle,
  type RootedExactResourceHandleError,
  translateExactResourceHandleError,
} from "./rooted-exact-resource-handle.js";
import {
  closeParentHandle,
  parentOpenRefusal,
  RootedResourceParentHandle,
  type RootedResourceParentHandleError,
  translateParentHandleError,
} from "./rooted-resource-parent-handle.js";

/**
 * Wakeflow Foundation / Filesystem：指定普通文件路径名的耐久删除。
 *
 * 调用方必须提供冻结的预期节点。本模块持有不跟随符号链接的源句柄和父目录句柄，
 * 并在提交前确认路径名、句柄和预期完全一致。默认结算策略要求删除后路径持续不存在；
 * 协调锁可以显式允许设备号或 inode 不同的后继资源立即取得原名。两种策略都要求
 * 已打开句柄仍指向原 inode、链接数精确减少 1，再同步父目录并完成最终复验。`fsync` 级别
 * 恰好一次同步（父目录）：被删的文件不再单独同步，删掉的是目录项，落盘靠父目录同步。
 *
 * 目标缺失不视为幂等成功，符号链接、目录和特殊节点都会被拒绝。删除调用后的失败
 * 不会尝试恢复路径名，也不会删除占据原名的后继资源。本基础操作必须在领域锁和恢复
 * 意图约束下使用；Node.js 没有暴露按预期 inode 条件执行的 `unlinkat` CAS。
 *
 * 本层不删除目录、不递归删除、不读取内容、不解释业务权威事实，也不负责目录树清理。
 */

export interface ExactRegularFileUnlinkOptions {
  readonly expectedNode: Readonly<FileNodeSnapshot>;
  /** 普通资源要求路径持续不存在；协调锁允许后继持有者立即取得同一路径名。 */
  readonly settlement?: "absent" | "replacement-allowed";
  /** `none` 只用于退休可重建的派生检查点或候选残留，跳过父目录同步。 */
  readonly durability?: "fsync" | "none";
  readonly signal?: AbortSignal;
}

/** `unlink` 成功后签发的进程内节点证明；不得持久化为线上协议记录。 */
export interface ExactRegularFileUnlinkReceipt {
  readonly resourcePath: PortableResourcePath;
  readonly nodeBefore: Readonly<FileNodeSnapshot>;
  readonly nodeAfterUnlink: Readonly<FileNodeSnapshot>;
  readonly replacementObserved: boolean;
}

/** 指定普通文件删除失败的分类。 */
export type ExactRegularFileUnlinkErrorReason =
  | "input"
  | "root-scope"
  | "parent-not-found"
  | "parent-symlink"
  | "parent-not-directory"
  | "parent-open-failure"
  | "parent-changed"
  | "source-not-found"
  | "source-symlink"
  | "source-not-file"
  | "source-open-failure"
  | "source-changed"
  | "unlink-failure"
  | "commit-uncertain"
  | "durability-failure"
  | "close-failure";

/**
 * 指定普通文件删除失败时返回的稳定错误。
 *
 * 错误不回显物理路径、资源引用、节点元数据、链接数、取消原因、系统调用或底层原因。
 * `unlink` 调用后的错误不得被解释为路径名一定仍然存在。
 */
export class ExactRegularFileUnlinkError extends ModuleError<ExactRegularFileUnlinkErrorReason> {
  static override readonly code = "wakeflow-exact-regular-file-unlink";
  /** `unlink` 调用之后的失败：路径名可能已经删掉，也可能没有。 */
  readonly commitUncertain: boolean;

  constructor(reason: ExactRegularFileUnlinkErrorReason, path: string, options?: ErrorOptions) {
    super(reason, path, options);
    this.commitUncertain =
      reason === "commit-uncertain" ||
      reason === "durability-failure" ||
      reason === "close-failure";
  }
}

const fail: Fail<ExactRegularFileUnlinkErrorReason> = failWith(ExactRegularFileUnlinkError);

function mapParentHandleError(
  error: RootedResourceParentHandleError,
  operation: "open" | "current" | "inspect" | "sync",
): never {
  if (operation === "sync" && error.reason === "sync-failure") {
    fail("durability-failure", "$resourcePath", error);
  }
  if (operation === "inspect" && error.reason === "target-inspection-failure") {
    fail("commit-uncertain", "$resourcePath", error);
  }
  // inspect 与 sync 只在 unlink 提交之后使用：此后的父目录漂移不能读作路径仍存在。
  if (operation === "inspect" || operation === "sync") {
    fail("commit-uncertain", "$resourcePath", error);
  }
  const refusal = operation === "open" ? parentOpenRefusal(error) : undefined;
  if (refusal !== undefined) fail(refusal, "$resourcePath", error);
  fail("parent-changed", "$resourcePath", error);
}

function openResourceParent(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
): Promise<RootedResourceParentHandle> {
  return translateParentHandleError(
    () => RootedResourceParentHandle.open(root, resourcePath, "$resourcePath"),
    (error) => mapParentHandleError(error, "open"),
  );
}

function assertParentCurrent(
  parent: RootedResourceParentHandle,
): Promise<Readonly<FileNodeSnapshot>> {
  return translateParentHandleError(
    () => parent.assertCurrent(),
    (error) => mapParentHandleError(error, "current"),
  );
}

function inspectParentTarget(
  parent: RootedResourceParentHandle,
): Promise<Readonly<FileNodeSnapshot> | null> {
  return translateParentHandleError(
    () => parent.inspectTarget(),
    (error) => mapParentHandleError(error, "inspect"),
  );
}

function syncParent(parent: RootedResourceParentHandle): Promise<Readonly<FileNodeSnapshot>> {
  return translateParentHandleError(
    () => parent.sync(),
    (error) => mapParentHandleError(error, "sync"),
  );
}

function closeParent(
  parent: RootedResourceParentHandle,
): Promise<ExactRegularFileUnlinkError | undefined> {
  return closeParentHandle(
    parent,
    (error) =>
      new ExactRegularFileUnlinkError(
        error.reason === "close-failure" ? "close-failure" : "parent-changed",
        "$resourcePath",
        { cause: error },
      ),
  );
}

function mapExactSourceError(
  error: RootedExactResourceHandleError,
  operation: "open" | "current" | "inspect-after-commit",
): never {
  if (operation === "inspect-after-commit") {
    fail("commit-uncertain", "$resourcePath", error);
  }
  if (operation === "current") fail("source-changed", "$resourcePath", error);
  if (error.reason === "input") fail("input", "$resourcePath", error);
  if (error.reason === "root-scope") fail("root-scope", "$resourcePath", error);
  if (error.reason === "resource-not-found") {
    fail("source-not-found", "$resourcePath", error);
  }
  if (error.reason === "resource-symlink") {
    fail("source-symlink", "$resourcePath", error);
  }
  if (error.reason === "resource-kind") {
    fail("source-not-file", "$resourcePath", error);
  }
  if (error.reason === "resource-open-failure") {
    fail("source-open-failure", "$resourcePath", error);
  }
  fail("source-changed", "$resourcePath", error);
}

function openExactSource(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  expectedNode: Readonly<FileNodeSnapshot>,
): Promise<RootedExactResourceHandle> {
  return translateExactResourceHandleError(
    () =>
      RootedExactResourceHandle.openRegularFile(root, resourcePath, expectedNode, "$resourcePath"),
    (error) => mapExactSourceError(error, "open"),
  );
}

function assertSourceCurrent(
  source: RootedExactResourceHandle,
): Promise<Readonly<FileNodeSnapshot>> {
  return translateExactResourceHandleError(
    () => source.assertPathCurrent(),
    (error) => mapExactSourceError(error, "current"),
  );
}

function inspectCommittedSource(
  source: RootedExactResourceHandle,
): Promise<Readonly<FileNodeSnapshot>> {
  return translateExactResourceHandleError(
    () => source.inspectOpenedNode(),
    (error) => mapExactSourceError(error, "inspect-after-commit"),
  );
}

function closeSource(
  source: RootedExactResourceHandle,
): Promise<ExactRegularFileUnlinkError | undefined> {
  return closeExactResourceHandle(
    source,
    (error) => new ExactRegularFileUnlinkError("close-failure", "$resourcePath", { cause: error }),
  );
}

async function observeSettlement(
  parent: RootedResourceParentHandle,
  retiredNode: Readonly<FileNodeSnapshot>,
  settlement: "absent" | "replacement-allowed",
): Promise<boolean> {
  const current = await inspectParentTarget(parent);
  if (current === null) return false;
  if (settlement === "absent" || sameFileNodeIdentity(current, retiredNode)) {
    fail("commit-uncertain", "$resourcePath");
  }
  // replacement-allowed 只接纳不同 dev/ino 的 successor；它不证明 successor 内容。
  return true;
}

/**
 * 耐久删除仍与指定冻结节点一致的普通文件路径名。
 *
 * 成功 receipt 始终证明原 inode linkCount-1。默认 settlement 还证明 pathname
 * absent；replacement-allowed 则只证明若原名已有 successor，它与原 inode 身份不同。
 * 调用方仍须使用领域锁和恢复意图解释后继资源，不能把该策略当作普通资源的通用宽松删除。
 */
export async function unlinkRegularFileExactly(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  options: ExactRegularFileUnlinkOptions,
): Promise<Readonly<ExactRegularFileUnlinkReceipt>> {
  const { expectedNode, settlement = "absent", durability = "fsync", signal } = options;
  throwIfAborted(signal);

  const parent = await openResourceParent(root, resourcePath);
  let source: RootedExactResourceHandle | undefined;
  let primaryError: unknown;
  let result: Readonly<ExactRegularFileUnlinkReceipt> | undefined;

  try {
    source = await openExactSource(root, resourcePath, expectedNode);
    if (source.resourceAbsolutePath !== parent.resourceAbsolutePath) {
      fail("root-scope", "$resourcePath");
    }
    await assertParentCurrent(parent);
    await assertSourceCurrent(source);
    throwIfAborted(signal);

    try {
      await filesystemMutation.unlink(parent.resourceAbsolutePath);
    } catch (error: unknown) {
      if (readNodeSystemErrorCode(error) === "ENOENT") {
        fail("source-changed", "$resourcePath", error);
      }
      fail("unlink-failure", "$resourcePath", error);
    }

    const nodeBefore = source.initialNodeSnapshot;
    const remainingLinkCount = nodeBefore.linkCount - 1n;
    let replacementObserved = await observeSettlement(parent, nodeBefore, settlement);
    const afterUnlink = await inspectCommittedSource(source);
    if (!sameFileAfterLinkChange(nodeBefore, afterUnlink, remainingLinkCount)) {
      fail("commit-uncertain", "$resourcePath");
    }
    if (durability === "fsync") await syncParent(parent);
    replacementObserved =
      (await observeSettlement(parent, nodeBefore, settlement)) || replacementObserved;
    const settled = await inspectCommittedSource(source);
    if (!sameFileNodeSnapshot(afterUnlink, settled)) {
      fail("commit-uncertain", "$resourcePath");
    }
    result = Object.freeze({
      resourcePath,
      nodeBefore,
      nodeAfterUnlink: settled,
      replacementObserved,
    });
  } catch (error: unknown) {
    primaryError = error;
  }

  if (source !== undefined) {
    const closeError = await closeSource(source);
    if (primaryError === undefined && closeError !== undefined) {
      primaryError = closeError;
    }
  }
  const parentCloseError = await closeParent(parent);
  if (primaryError === undefined && parentCloseError !== undefined) {
    primaryError = parentCloseError;
  }

  if (primaryError !== undefined) throw primaryError;
  if (result === undefined) {
    fail("commit-uncertain", "$resourcePath");
  }
  return result;
}
