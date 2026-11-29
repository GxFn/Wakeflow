import { Buffer } from "node:buffer";
import { constants as fileSystemConstants } from "node:fs";
import { type FileHandle, open as openFileHandle } from "node:fs/promises";

import type { Sha256Digest } from "../crypto/sha256.js";
import { Sha256Hasher, Sha256HasherError } from "../crypto/sha256-hasher.js";
import { type Fail, failWith, ModuleError } from "../error/module-error.js";
import { throwIfAborted } from "../node/abort-signal.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import type { ByteCount } from "../numeric/byte-count.js";
import {
  createFileNodeSnapshot,
  type FileNodeSnapshot,
  sameFileAfterLinkChange,
  sameFileNodeSnapshot,
} from "./file-node-snapshot.js";
import { filesystemMutation } from "./filesystem-mutation.js";
import {
  type PortableResourcePath,
  PortableResourcePathError,
  parsePortableResourcePath,
} from "./portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
  type RootedResourceSnapshot,
} from "./rooted-directory.js";
import {
  RootedResourceParentHandle,
  type RootedResourceParentHandleError,
  translateParentHandleError,
} from "./rooted-resource-parent-handle.js";
import type { StableFileSource } from "./stable-file-read.js";

export interface DurableFileCopyContentExpectation {
  readonly byteCount: ByteCount;
  readonly digest: Sha256Digest;
  readonly expectedNode?: Readonly<FileNodeSnapshot>;
}

export interface DurableFileCopyCandidateOptions {
  readonly maximumBytes: ByteCount;
  readonly mode: number;
  readonly signal?: AbortSignal;
}

export interface DurableFileCopyCandidateResult {
  readonly source: Readonly<StableFileSource>;
  readonly candidate: Readonly<StableFileSource>;
}

export type DurableFileCopyCandidateErrorReason =
  | "input"
  | "capacity"
  | "source-root-scope"
  | "source-not-found"
  | "source-symlink"
  | "source-not-file"
  | "source-changed"
  | "source-mismatch"
  | "source-read-failure"
  | "destination-root-scope"
  | "destination-parent"
  | "target-exists"
  | "candidate-create-failure"
  | "candidate-write-failure"
  | "candidate-sync-failure"
  | "candidate-changed"
  | "durability-failure"
  | "cleanup-failure"
  | "close-failure";

/** 跨根流式文件候选失败的稳定、脱敏错误。 */
export class DurableFileCopyCandidateError extends ModuleError<DurableFileCopyCandidateErrorReason> {
  static override readonly code = "wakeflow-durable-file-copy-candidate";
}

const fail: Fail<DurableFileCopyCandidateErrorReason> = failWith(DurableFileCopyCandidateError);

/** 本层自己的资源路径词法复验（1.4.5 层次计划 A，R6：foundation/filesystem 内保留）。 */
function parseDurableFileCopyPath(value: unknown, path: string): PortableResourcePath {
  try {
    return parsePortableResourcePath(value, path);
  } catch (error: unknown) {
    if (error instanceof PortableResourcePathError) {
      fail("input", path, error);
    }
    throw error;
  }
}

function snapshotDurableFileCopyNode(
  value: unknown,
  reason: DurableFileCopyCandidateErrorReason,
  path: string,
): Readonly<FileNodeSnapshot> {
  try {
    return createFileNodeSnapshot(value, path);
  } catch (cause: unknown) {
    fail(reason, path, cause);
  }
}

const DURABLE_FILE_COPY_CANDIDATE_CHUNK_BYTES = 512 * 1024;

function allocateScratch(byteCount: ByteCount, path: "$source" | "$candidate"): Buffer {
  try {
    return Buffer.allocUnsafe(Math.min(DURABLE_FILE_COPY_CANDIDATE_CHUNK_BYTES, byteCount || 1));
  } catch (cause: unknown) {
    fail("capacity", path, cause);
  }
}

function createHasher(
  reason: "source-read-failure" | "candidate-changed",
  path: "$source" | "$candidate",
): Sha256Hasher {
  try {
    return new Sha256Hasher();
  } catch (error: unknown) {
    if (error instanceof Sha256HasherError) fail(reason, path, error);
    throw error;
  }
}

async function snapshotHandle(
  handle: FileHandle,
  reason: "source-changed" | "candidate-changed" | "cleanup-failure",
  path: "$source" | "$candidate",
): Promise<Readonly<FileNodeSnapshot>> {
  try {
    return snapshotDurableFileCopyNode(await handle.stat({ bigint: true }), reason, path);
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    fail(reason, path, error);
  }
}

/**
 * Wakeflow Foundation / Filesystem：跨根流式复制的具名文件候选。
 *
 * 本能力把来源 `RootedDirectory` 中一个真实普通文件流式复制到目标根内尚不存在的
 * 具名候选路径。来源在打开前、复制后同时复验 pathname、inode 与完整节点快照；
 * 复制过程按固定分块计算 SHA-256，并与调用方给出的字节数和摘要预期比较。目标先以
 * `0600` exclusive/no-follow 创建，采用最终权限位后重新流式读取并散列，随后同步文件
 * 和父目录。
 *
 * 本能力不创建父目录、不发布最终树、不删除来源、不解释 executable 语义，也不把
 * 候选视为权威资源。失败时只删除仍可证明由本次调用独占、单链接且 inode 未变化的
 * 候选。公共数据、容量、错误与路径复验在本模块开头；预期与选项是类型化的，不再被动准入
 * （1.4.5 层次计划 A）。
 */

async function inspectInitialSource(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  expectation: DurableFileCopyContentExpectation,
  maximumBytes: ByteCount,
): Promise<Readonly<RootedResourceSnapshot>> {
  let source: Readonly<RootedResourceSnapshot>;
  try {
    source = await root.inspectExistingResource(resourcePath, "$source");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      if (error.reason === "resource-not-found") {
        fail("source-not-found", "$source", error);
      }
      if (error.reason === "resource-path") {
        fail("input", "$sourceResourcePath", error);
      }
      if (error.reason === "resource-changed" || error.reason === "resource-alias") {
        fail("source-changed", "$source", error);
      }
      fail("source-root-scope", "$sourceRoot", error);
    }
    throw error;
  }
  if (source.node.kind === "symbolic-link") {
    fail("source-symlink", "$source");
  }
  if (source.node.kind !== "file") fail("source-not-file", "$source");
  if (source.node.byteCount > maximumBytes || expectation.byteCount > maximumBytes) {
    fail("capacity", "$source");
  }
  if (
    source.node.byteCount !== expectation.byteCount ||
    (expectation.expectedNode !== undefined &&
      !sameFileNodeSnapshot(source.node, expectation.expectedNode))
  ) {
    fail("source-changed", "$source");
  }
  return source;
}

function sourceOpenFlags(): number {
  const noFollow: unknown = fileSystemConstants.O_NOFOLLOW;
  if (typeof noFollow !== "number") fail("source-root-scope", "$sourceRoot");
  const nonBlocking =
    typeof fileSystemConstants.O_NONBLOCK === "number" ? fileSystemConstants.O_NONBLOCK : 0;
  return fileSystemConstants.O_RDONLY | noFollow | nonBlocking;
}

function candidateOpenFlags(): number {
  const noFollow: unknown = fileSystemConstants.O_NOFOLLOW;
  if (typeof noFollow !== "number") {
    fail("destination-root-scope", "$destinationRoot");
  }
  return (
    fileSystemConstants.O_RDWR | fileSystemConstants.O_CREAT | fileSystemConstants.O_EXCL | noFollow
  );
}

async function openSource(source: Readonly<RootedResourceSnapshot>): Promise<FileHandle> {
  try {
    return await openFileHandle(source.physicalPath, sourceOpenFlags());
  } catch (error: unknown) {
    const code = readNodeSystemErrorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
      fail("source-changed", "$source", error);
    }
    fail("source-read-failure", "$source", error);
  }
}

function openDestinationParent(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
): Promise<RootedResourceParentHandle> {
  return translateParentHandleError(
    () => RootedResourceParentHandle.open(root, resourcePath, "$candidateResourcePath"),
    (error) => {
      if (error.reason === "input") fail("input", "$candidateResourcePath", error);
      if (error.reason === "root-scope") {
        fail("destination-root-scope", "$destinationRoot", error);
      }
      fail("destination-parent", "$candidateResourcePath", error);
    },
  );
}

function failDestinationParent(
  error: RootedResourceParentHandleError,
  reason: "destination-parent" | "candidate-changed",
): never {
  fail(reason, reason === "destination-parent" ? "$candidateResourcePath" : "$candidate", error);
}

function assertDestinationParentCurrent(
  parent: RootedResourceParentHandle,
  reason: "destination-parent" | "candidate-changed",
): Promise<Readonly<FileNodeSnapshot>> {
  return translateParentHandleError(
    () => parent.assertCurrent(),
    (error) => failDestinationParent(error, reason),
  );
}

function inspectDestinationTarget(
  parent: RootedResourceParentHandle,
  reason: "destination-parent" | "candidate-changed",
): Promise<Readonly<FileNodeSnapshot> | null> {
  return translateParentHandleError(
    () => parent.inspectTarget(),
    (error) => failDestinationParent(error, reason),
  );
}

function syncDestinationParent(
  parent: RootedResourceParentHandle,
): Promise<Readonly<FileNodeSnapshot>> {
  return translateParentHandleError(
    () => parent.sync(),
    (error) => fail("durability-failure", "$candidate", error),
  );
}

async function writeChunk(
  handle: FileHandle,
  bytes: Buffer,
  length: number,
  position: number,
  signal: AbortSignal | undefined,
): Promise<void> {
  let written = 0;
  while (written < length) {
    throwIfAborted(signal);
    let bytesWritten: number;
    try {
      ({ bytesWritten } = await handle.write(bytes, written, length - written, position + written));
    } catch (cause: unknown) {
      throwIfAborted(signal);
      fail("candidate-write-failure", "$candidate", cause);
    }
    if (bytesWritten <= 0 || bytesWritten > length - written) {
      fail("candidate-write-failure", "$candidate");
    }
    written += bytesWritten;
  }
}

async function copySourceBytes(
  sourceHandle: FileHandle,
  candidateHandle: FileHandle,
  expectation: DurableFileCopyContentExpectation,
  signal: AbortSignal | undefined,
): Promise<Sha256Digest> {
  const scratch = allocateScratch(expectation.byteCount, "$source");
  const hasher = createHasher("source-read-failure", "$source");
  let position = 0;
  while (position < expectation.byteCount) {
    throwIfAborted(signal);
    const length = Math.min(scratch.byteLength, expectation.byteCount - position);
    let bytesRead: number;
    try {
      ({ bytesRead } = await sourceHandle.read(scratch, 0, length, position));
    } catch (cause: unknown) {
      throwIfAborted(signal);
      fail("source-read-failure", "$source", cause);
    }
    if (bytesRead <= 0 || bytesRead > length) {
      fail("source-changed", "$source");
    }
    try {
      hasher.update(scratch.subarray(0, bytesRead), "$source");
    } catch (error: unknown) {
      if (error instanceof Sha256HasherError) {
        fail("source-read-failure", "$source", error);
      }
      throw error;
    }
    await writeChunk(candidateHandle, scratch, bytesRead, position, signal);
    position += bytesRead;
  }

  throwIfAborted(signal);
  try {
    const probe = await sourceHandle.read(scratch, 0, 1, position);
    if (probe.bytesRead !== 0) fail("source-changed", "$source");
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    throwIfAborted(signal);
    fail("source-read-failure", "$source", error);
  }
  try {
    const hashed = hasher.digest();
    if (hashed.byteCount !== expectation.byteCount) {
      fail("source-changed", "$source");
    }
    return hashed.digest;
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    if (error instanceof Sha256HasherError) {
      fail("source-read-failure", "$source", error);
    }
    throw error;
  }
}

async function inspectFinalSource(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  sourceHandle: FileHandle,
  initial: Readonly<FileNodeSnapshot>,
): Promise<Readonly<FileNodeSnapshot>> {
  let opened: Readonly<FileNodeSnapshot>;
  let pathNode: Readonly<FileNodeSnapshot>;
  try {
    opened = await snapshotHandle(sourceHandle, "source-changed", "$source");
    pathNode = (await root.inspectExistingResource(resourcePath, "$source")).node;
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    fail("source-changed", "$source", error);
  }
  if (
    opened.kind !== "file" ||
    pathNode.kind !== "file" ||
    !sameFileNodeSnapshot(initial, opened) ||
    !sameFileNodeSnapshot(opened, pathNode)
  ) {
    fail("source-changed", "$source");
  }
  return pathNode;
}

async function verifyCandidate(
  handle: FileHandle,
  expectation: DurableFileCopyContentExpectation,
  signal: AbortSignal | undefined,
): Promise<Readonly<FileNodeSnapshot>> {
  throwIfAborted(signal);
  const before = await snapshotHandle(handle, "candidate-changed", "$candidate");
  const scratch = allocateScratch(expectation.byteCount, "$candidate");
  const hasher = createHasher("candidate-changed", "$candidate");
  let position = 0;
  while (position < expectation.byteCount) {
    throwIfAborted(signal);
    const length = Math.min(scratch.byteLength, expectation.byteCount - position);
    let bytesRead: number;
    try {
      ({ bytesRead } = await handle.read(scratch, 0, length, position));
    } catch (cause: unknown) {
      throwIfAborted(signal);
      fail("candidate-changed", "$candidate", cause);
    }
    if (bytesRead <= 0 || bytesRead > length) {
      fail("candidate-changed", "$candidate");
    }
    try {
      hasher.update(scratch.subarray(0, bytesRead), "$candidate");
    } catch (error: unknown) {
      if (error instanceof Sha256HasherError) {
        fail("candidate-changed", "$candidate", error);
      }
      throw error;
    }
    position += bytesRead;
  }
  throwIfAborted(signal);
  try {
    if ((await handle.read(scratch, 0, 1, position)).bytesRead !== 0) {
      fail("candidate-changed", "$candidate");
    }
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    throwIfAborted(signal);
    fail("candidate-changed", "$candidate", error);
  }
  let digest: Sha256Digest;
  throwIfAborted(signal);
  try {
    const hashed = hasher.digest();
    if (hashed.byteCount !== expectation.byteCount) {
      fail("candidate-changed", "$candidate");
    }
    digest = hashed.digest;
  } catch (error: unknown) {
    if (error instanceof DurableFileCopyCandidateError) throw error;
    if (error instanceof Sha256HasherError) {
      fail("candidate-changed", "$candidate", error);
    }
    throw error;
  }
  const after = await snapshotHandle(handle, "candidate-changed", "$candidate");
  if (digest !== expectation.digest || !sameFileNodeSnapshot(before, after)) {
    fail("candidate-changed", "$candidate");
  }
  return after;
}

async function closeHandle(
  handle: FileHandle | undefined,
  path: string,
): Promise<DurableFileCopyCandidateError | undefined> {
  if (handle === undefined) return undefined;
  try {
    await handle.close();
    return undefined;
  } catch (error: unknown) {
    return new DurableFileCopyCandidateError("close-failure", path, { cause: error });
  }
}

async function closeParent(
  parent: RootedResourceParentHandle | undefined,
): Promise<DurableFileCopyCandidateError | undefined> {
  if (parent === undefined) return undefined;
  try {
    await parent.close();
    return undefined;
  } catch (error: unknown) {
    return new DurableFileCopyCandidateError("close-failure", "$candidate", { cause: error });
  }
}

/**
 * 按内容预期把一个来源普通文件流式复制为目标根内具名、非权威、已同步的候选文件。
 */
export async function copyFileToCandidateDurably(
  sourceRootValue: RootedDirectory,
  destinationRootValue: RootedDirectory,
  sourceResourcePathValue: PortableResourcePath,
  candidateResourcePathValue: PortableResourcePath,
  expectation: DurableFileCopyContentExpectation,
  options: DurableFileCopyCandidateOptions,
): Promise<Readonly<DurableFileCopyCandidateResult>> {
  throwIfAborted(options.signal);
  const sourceResourcePath = parseDurableFileCopyPath(
    sourceResourcePathValue,
    "$sourceResourcePath",
  );
  const candidateResourcePath = parseDurableFileCopyPath(
    candidateResourcePathValue,
    "$candidateResourcePath",
  );
  if (expectation.byteCount > options.maximumBytes) {
    fail("capacity", "$source");
  }

  const initialSource = await inspectInitialSource(
    sourceRootValue,
    sourceResourcePath,
    expectation,
    options.maximumBytes,
  );
  let sourceHandle: FileHandle | undefined;
  let parent: RootedResourceParentHandle | undefined;
  let candidateHandle: FileHandle | undefined;
  let candidateCreated = false;
  let primaryError: unknown;
  let result: Readonly<DurableFileCopyCandidateResult> | undefined;

  try {
    sourceHandle = await openSource(initialSource);
    const openedSource = await snapshotHandle(sourceHandle, "source-changed", "$source");
    if (openedSource.kind !== "file" || !sameFileNodeSnapshot(initialSource.node, openedSource)) {
      fail("source-changed", "$source");
    }

    parent = await openDestinationParent(destinationRootValue, candidateResourcePath);
    await assertDestinationParentCurrent(parent, "destination-parent");
    if ((await inspectDestinationTarget(parent, "destination-parent")) !== null) {
      fail("target-exists", "$candidateResourcePath");
    }
    try {
      candidateHandle = await filesystemMutation.openExclusive(
        parent.resourceAbsolutePath,
        candidateOpenFlags(),
        0o600,
      );
      candidateCreated = true;
    } catch (error: unknown) {
      if (readNodeSystemErrorCode(error) === "EEXIST") {
        fail("target-exists", "$candidateResourcePath", error);
      }
      fail("candidate-create-failure", "$candidate", error);
    }

    const copiedDigest = await copySourceBytes(
      sourceHandle,
      candidateHandle,
      expectation,
      options.signal,
    );
    const finalSourceNode = await inspectFinalSource(
      sourceRootValue,
      sourceResourcePath,
      sourceHandle,
      openedSource,
    );
    if (copiedDigest !== expectation.digest) {
      fail("source-mismatch", "$source");
    }
    throwIfAborted(options.signal);
    try {
      await candidateHandle.chmod(options.mode);
    } catch (cause: unknown) {
      fail("candidate-write-failure", "$candidate", cause);
    }
    let candidateNode = await verifyCandidate(candidateHandle, expectation, options.signal);
    if (
      candidateNode.kind !== "file" ||
      candidateNode.linkCount !== 1n ||
      candidateNode.permissionBits !== options.mode ||
      candidateNode.byteCount !== expectation.byteCount
    ) {
      fail("candidate-changed", "$candidate");
    }
    // 候选内容的同步由目的地根的持久化级别决定；`none` 只省掉这次 `fsync`，
    // 复制、权限收紧与逐次复验都照常执行。
    if (destinationRootValue.durability === "fsync") {
      try {
        await candidateHandle.sync();
      } catch (cause: unknown) {
        fail("candidate-sync-failure", "$candidate", cause);
      }
    }
    candidateNode = await verifyCandidate(candidateHandle, expectation, options.signal);
    await assertDestinationParentCurrent(parent, "candidate-changed");
    const pathNode = await inspectDestinationTarget(parent, "candidate-changed");
    if (pathNode === null || !sameFileNodeSnapshot(candidateNode, pathNode)) {
      fail("candidate-changed", "$candidate");
    }
    await syncDestinationParent(parent);
    const finalHandleNode = await snapshotHandle(
      candidateHandle,
      "candidate-changed",
      "$candidate",
    );
    const finalPathNode = await inspectDestinationTarget(parent, "candidate-changed");
    if (
      finalPathNode === null ||
      !sameFileNodeSnapshot(candidateNode, finalHandleNode) ||
      !sameFileNodeSnapshot(finalHandleNode, finalPathNode)
    ) {
      fail("candidate-changed", "$candidate");
    }
    result = Object.freeze({
      source: Object.freeze({
        resourcePath: sourceResourcePath,
        node: finalSourceNode,
        byteCount: expectation.byteCount,
        digest: expectation.digest,
      }),
      candidate: Object.freeze({
        resourcePath: candidateResourcePath,
        node: finalPathNode,
        byteCount: expectation.byteCount,
        digest: expectation.digest,
      }),
    });
  } catch (error: unknown) {
    primaryError = error;
  }

  if (
    candidateCreated &&
    result === undefined &&
    candidateHandle !== undefined &&
    parent !== undefined
  ) {
    try {
      const opened = await snapshotHandle(candidateHandle, "cleanup-failure", "$candidate");
      const current = await parent.inspectTarget();
      if (
        current === null ||
        opened.kind !== "file" ||
        current.kind !== "file" ||
        opened.linkCount !== 1n ||
        !sameFileNodeSnapshot(opened, current)
      ) {
        fail("cleanup-failure", "$candidate");
      }
      await filesystemMutation.unlink(parent.resourceAbsolutePath);
      const retired = await snapshotHandle(candidateHandle, "cleanup-failure", "$candidate");
      if (!sameFileAfterLinkChange(opened, retired, 0n) || opened.linkCount !== 1n) {
        fail("cleanup-failure", "$candidate");
      }
      await parent.sync();
    } catch (error: unknown) {
      primaryError =
        error instanceof DurableFileCopyCandidateError
          ? error
          : new DurableFileCopyCandidateError("cleanup-failure", "$candidate", { cause: error });
    }
  }

  for (const closeError of [
    await closeHandle(candidateHandle, "$candidate"),
    await closeHandle(sourceHandle, "$source"),
    await closeParent(parent),
  ]) {
    if (primaryError === undefined && closeError !== undefined) {
      primaryError = closeError;
    }
  }
  if (primaryError !== undefined) throw primaryError;
  if (result === undefined) {
    fail("candidate-changed", "$candidate");
  }
  return result;
}
