import { constants as fileSystemConstants } from "node:fs";
import { type FileHandle, lstat, opendir, open as openFileHandle } from "node:fs/promises";
import nodePath from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import pLimit from "p-limit";

import { type Fail, failWith, ModuleError } from "../error/module-error.js";
import { readNodeSystemErrorCode } from "../node/node-system-error.js";
import { decodeUtf8, Utf8Error } from "../text/utf8.js";
import {
  createFileNodeSnapshot,
  type FileNodeSnapshot,
  sameFileNodeSnapshot,
} from "./file-node-snapshot.js";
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
import { throwIfAborted } from "../node/abort-signal.js";

/**
 * Wakeflow Foundation / Filesystem：根作用域内的一层稳定目录读取。
 *
 * 本模块对根目录或根目录内的资源目录执行不跟随符号链接的句柄复验、两次有界流式
 * 枚举、两次子节点 `lstat`，以及最终目录和根目录复验。返回项按确定的 UTF-16
 * 代码单元顺序排列，并携带可继续交给根作用域能力使用的 `PortableResourcePath`。
 *
 * 本层不递归、不读取文件内容、不信任 `Dirent` 类型、不跟随子符号链接，也不决定
 * 特殊节点、权限位、所有者、硬链接、大小写冲突、过滤或领域目录结构策略。
 * Node.js 未暴露 `openat` 或 `openat2`；路径名竞态边界与 `RootedDirectory` 相同。
 *
 * 读的过程中目录或某一项变了报 `source-changed`；没有钉住目录节点的读（不带 `expectedNode`）这时
 * 稍等后从头重读，一共至多三次（B20，与稳定文件读取同一条规则）。钉住了节点的读（分页的后续页）问的是
 * "还是不是那一个"，变了就是答案，不重读。
 */

export interface StableDirectoryReadOptions {
  /** 当前一层允许返回的最大目录项数；零只允许空目录。 */
  readonly maximumEntries: number;
  readonly expectedNode?: Readonly<FileNodeSnapshot>;
  readonly signal?: AbortSignal;
}

/** 一次稳定读取获得的冻结直属目录项。 */
export interface StableDirectoryEntry {
  readonly name: string;
  readonly resourcePath: PortableResourcePath;
  readonly node: Readonly<FileNodeSnapshot>;
}

/**
 * 一次稳定目录读取的冻结结果。
 *
 * `directoryResourcePath === null` 明确表示 RootedDirectory 自身；它不是持久化
 * 路径，也不会用空字符串或 `.` 冒充 `PortableResourcePath`。
 */
export interface StableDirectoryReadResult<
  DirectoryResourcePath extends PortableResourcePath | null = PortableResourcePath | null,
> {
  readonly directoryResourcePath: DirectoryResourcePath;
  readonly directoryNode: Readonly<FileNodeSnapshot>;
  readonly entries: readonly Readonly<StableDirectoryEntry>[];
}

/** 稳定目录读取失败的稳定分类。 */
export type StableDirectoryReadErrorReason =
  | "input"
  | "unsupported-platform"
  | "root-scope"
  | "not-found"
  | "symlink"
  | "not-directory"
  | "expectation-changed"
  | "too-many-entries"
  | "entry-path"
  | "io-failure"
  | "source-changed"
  | "close-failure";

/**
 * 稳定目录读取的公共错误。
 *
 * 错误不回显物理路径、资源引用、目录项名称、节点元数据、限制值、系统调用、
 * 取消原因或 Node.js 底层原因。
 */
export class StableDirectoryReadError extends ModuleError<StableDirectoryReadErrorReason> {
  static override readonly code = "wakeflow-stable-directory-read";
  /**
   * 读输给了并发的写者：没有钉住节点的读重读几次之后仍在变（`source-changed`），或分页读取的后一页发现
   * 目录已经不是第一页的那一个（`expectation-changed`）。重试能赢，公开边界据此报并发冲突（1.4.5 L24）。
   */
  readonly sourceChanged: boolean;

  constructor(reason: StableDirectoryReadErrorReason, path: string, options?: ErrorOptions) {
    super(reason, path, options);
    this.sourceChanged = reason === "source-changed" || reason === "expectation-changed";
  }
}

/** 一次读取的枚举界限：目录项上限、取消信号与（分页时的）名字游标。 */
interface DirectoryReadBounds {
  readonly maximumEntries: number;
  readonly signal: AbortSignal | undefined;
  readonly pageAfterName?: string;
}

interface DirectoryTarget<DirectoryResourcePath extends PortableResourcePath | null> {
  readonly directoryResourcePath: DirectoryResourcePath;
  readonly physicalPath: string;
  readonly node: Readonly<FileNodeSnapshot>;
  readonly errorPath: "$root" | "$resourcePath";
}

interface RawNameDirectoryEntry {
  readonly name: Buffer;
}

interface RawNameDirectory {
  read(): Promise<Readonly<RawNameDirectoryEntry> | null>;
  close(): Promise<void>;
}

/**
 * Node 24 支持以 `buffer` 编码返回原始目录项名称；当前 Node 类型声明仍把
 * `opendir` 收窄为字符编码。类型桥只保留实际使用的 read/close 表面，读取时还会
 * 复验名称确实是 Buffer，避免把有损字符串当成物理名称字节。
 */
const openRawNameDirectory = opendir as unknown as (
  physicalPath: string,
  options: Readonly<{ encoding: "buffer"; recursive: false }>,
) => Promise<RawNameDirectory>;

/** 单次目录项 `lstat` 使用的内部固定并发上限，不属于公开 API。 */
const STABLE_DIRECTORY_LSTAT_CONCURRENCY = 8;

/**
 * 没有钉住目录节点的读输给并发的目录项变化后，第二次、第三次读之前各等多久（B20）。目录的变化成串
 * 到来：一次原子写先建暂存，写完同步后改名或链接，新建再删暂存。量过一个 fsync 根上有 40 与 200 个
 * 认领状态的看板（2026-11-28）：一次认领替换加一次索引刷新让 `board/` 变四次，一个文件的那一串
 * 多在 4–9 毫秒、最长 18 毫秒，状态写完到索引写起隔着刷新的列举（22–32 毫秒），一次目录读 2–8 毫秒。
 * 所以先等过一串（10 毫秒），再等过下一串（40 毫秒）：一对写者整个过去之后的第三次仍输，才是目录正被
 * 连续改写。
 */
const UNPINNED_DIRECTORY_READ_RETRY_DELAYS_MILLISECONDS: readonly number[] = Object.freeze([
  10, 40,
]);

const fail: Fail<StableDirectoryReadErrorReason> = failWith(StableDirectoryReadError);

/**
 * 目录项上限界定一次枚举与它的内存：类型表达不了范围，NaN 或负数会让上限失效，所以在消费它的
 * 这里断言一次（1.4.5 层次计划 A，R4）。分页多读一项作为“还有”的证明，所以页的上限至少是一，
 * 加一之后仍是安全整数。
 */
function assertMaximumEntries(maximumEntries: number, page: boolean): void {
  if (
    !Number.isSafeInteger(maximumEntries) ||
    maximumEntries < (page ? 1 : 0) ||
    (page && maximumEntries >= Number.MAX_SAFE_INTEGER)
  ) {
    fail("input", "$options.maximumEntries");
  }
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sameNames(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((name, index) => name === right[index]);
}

function assertExpectedNode(
  actual: Readonly<FileNodeSnapshot>,
  expected: Readonly<FileNodeSnapshot> | undefined,
): void {
  if (expected !== undefined && !sameFileNodeSnapshot(actual, expected)) {
    fail("expectation-changed", "$options.expectedNode");
  }
}

function requiredOpenFlags(): number {
  const directory: unknown = fileSystemConstants.O_DIRECTORY;
  const noFollow: unknown = fileSystemConstants.O_NOFOLLOW;
  if (typeof directory !== "number" || typeof noFollow !== "number") {
    fail("unsupported-platform", "$root");
  }
  return fileSystemConstants.O_RDONLY | directory | noFollow;
}

async function inspectInitialRoot(root: RootedDirectory): Promise<Readonly<DirectoryTarget<null>>> {
  let node: Readonly<FileNodeSnapshot>;
  try {
    node = await root.assertCurrent("$root");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      if (error.reason === "unsupported-platform") {
        fail("unsupported-platform", "$root", error);
      }
      fail("root-scope", "$root", error);
    }
    throw error;
  }
  if (node.kind !== "directory") fail("root-scope", "$root");
  return Object.freeze({
    directoryResourcePath: null,
    physicalPath: root.absolutePath,
    node,
    errorPath: "$root",
  });
}

async function inspectInitialResource(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
): Promise<Readonly<DirectoryTarget<PortableResourcePath>>> {
  let resource: Readonly<RootedResourceSnapshot>;
  try {
    resource = await root.inspectExistingResource(resourcePath, "$resourcePath");
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      if (error.reason === "resource-not-found") {
        fail("not-found", "$resourcePath", error);
      }
      if (error.reason === "resource-path") fail("input", "$resourcePath", error);
      if (error.reason === "resource-changed" || error.reason === "resource-alias") {
        fail("source-changed", "$resourcePath", error);
      }
      if (error.reason === "unsupported-platform") {
        fail("unsupported-platform", "$resourcePath", error);
      }
      fail("root-scope", "$resourcePath", error);
    }
    throw error;
  }
  if (resource.node.kind === "symbolic-link") {
    fail("symlink", "$resourcePath");
  }
  if (resource.node.kind !== "directory") {
    fail("not-directory", "$resourcePath");
  }
  return Object.freeze({
    directoryResourcePath: resourcePath,
    physicalPath: resource.physicalPath,
    node: resource.node,
    errorPath: "$resourcePath",
  });
}

async function inspectFinalTarget<DirectoryResourcePath extends PortableResourcePath | null>(
  root: RootedDirectory,
  target: Readonly<DirectoryTarget<DirectoryResourcePath>>,
): Promise<Readonly<FileNodeSnapshot>> {
  try {
    if (target.directoryResourcePath === null) {
      return await root.assertCurrent("$root");
    }
    const resource = await root.inspectExistingResource(
      target.directoryResourcePath,
      "$resourcePath",
    );
    return resource.node;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("source-changed", target.errorPath, error);
    }
    throw error;
  }
}

async function openStableDirectory<DirectoryResourcePath extends PortableResourcePath | null>(
  target: Readonly<DirectoryTarget<DirectoryResourcePath>>,
): Promise<FileHandle> {
  const flags = requiredOpenFlags();
  try {
    return await openFileHandle(target.physicalPath, flags);
  } catch (error: unknown) {
    const code = readNodeSystemErrorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
      fail("source-changed", target.errorPath, error);
    }
    fail("io-failure", target.errorPath, error);
  }
}

async function snapshotOpenedDirectory(
  handle: FileHandle,
  errorPath: string,
): Promise<Readonly<FileNodeSnapshot>> {
  try {
    return createFileNodeSnapshot(await handle.stat({ bigint: true }), errorPath);
  } catch (cause: unknown) {
    fail("source-changed", errorPath, cause);
  }
}

function decodeDirectoryEntryName(value: Buffer): string {
  try {
    return decodeUtf8(value, "$entries");
  } catch (error: unknown) {
    if (error instanceof Utf8Error) fail("entry-path", "$entries", error);
    throw error;
  }
}

async function enumerateNames(
  physicalPath: string,
  maximumEntries: number,
  signal: AbortSignal | undefined,
  pageAfterName?: string,
): Promise<readonly string[]> {
  let directory: RawNameDirectory;
  try {
    directory = await openRawNameDirectory(physicalPath, {
      encoding: "buffer",
      recursive: false,
    });
  } catch (error: unknown) {
    const code = readNodeSystemErrorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
      fail("source-changed", "$entries", error);
    }
    fail("io-failure", "$entries", error);
  }

  const names: string[] = [];
  let primaryError: unknown;
  try {
    while (true) {
      throwIfAborted(signal);
      let entry: Readonly<RawNameDirectoryEntry> | null;
      try {
        entry = await directory.read();
      } catch (error: unknown) {
        throwIfAborted(signal);
        const code = readNodeSystemErrorCode(error);
        if (code === "ENOENT" || code === "ENOTDIR" || code === "ELOOP") {
          fail("source-changed", "$entries", error);
        }
        fail("io-failure", "$entries", error);
      }
      if (entry === null) break;
      const rawName: unknown = entry.name;
      if (!Buffer.isBuffer(rawName)) fail("io-failure", "$entries");
      const name = decodeDirectoryEntryName(rawName);
      if (pageAfterName === undefined) {
        if (names.length >= maximumEntries) fail("too-many-entries", "$entries");
        names.push(name);
      } else if (name > pageAfterName) {
        // Keep only the smallest page, regardless of filesystem enumeration order.
        // The extra lookahead name proves whether another page exists.
        if (names.length === maximumEntries && name > (names.at(-1) as string)) continue;
        let low = 0;
        let high = names.length;
        while (low < high) {
          const middle = (low + high) >>> 1;
          if ((names[middle] as string) < name) low = middle + 1;
          else high = middle;
        }
        if (names[low] === name) fail("entry-path", "$entries");
        names.splice(low, 0, name);
        if (names.length > maximumEntries) names.pop();
      }
    }
  } catch (error: unknown) {
    primaryError = error;
  }

  try {
    await directory.close();
  } catch (cause: unknown) {
    if (primaryError === undefined) fail("close-failure", "$entries", cause);
  }
  if (primaryError !== undefined) throw primaryError;
  throwIfAborted(signal);

  names.sort(compareText);
  for (let index = 1; index < names.length; index += 1) {
    if (names[index - 1] === names[index]) fail("entry-path", "$entries");
  }
  return Object.freeze(names);
}

function entryResourcePath(
  directoryResourcePath: PortableResourcePath | null,
  name: string,
  index: number,
): PortableResourcePath {
  const candidate = directoryResourcePath === null ? name : `${directoryResourcePath}/${name}`;
  try {
    return parsePortableResourcePath(candidate, `$entries/${index}`);
  } catch (error: unknown) {
    if (error instanceof PortableResourcePathError) {
      fail("entry-path", `$entries/${index}`, error);
    }
    throw error;
  }
}

async function inspectEntry(
  target: Readonly<DirectoryTarget<PortableResourcePath | null>>,
  name: string,
  index: number,
  signal: AbortSignal | undefined,
  verification: boolean,
): Promise<Readonly<StableDirectoryEntry>> {
  throwIfAborted(signal);
  const resourcePath = entryResourcePath(target.directoryResourcePath, name, index);
  let node: Readonly<FileNodeSnapshot>;
  try {
    const stats = await lstat(nodePath.join(target.physicalPath, name), { bigint: true });
    node = createFileNodeSnapshot(stats, `$entries/${index}.node`);
  } catch (error: unknown) {
    if (verification) fail("source-changed", `$entries/${index}`, error);
    if (readNodeSystemErrorCode(error) === "ENOENT") {
      fail("source-changed", `$entries/${index}`, error);
    }
    fail("io-failure", `$entries/${index}`, error);
  }
  return Object.freeze({ name, resourcePath, node });
}

async function inspectEntries(
  target: Readonly<DirectoryTarget<PortableResourcePath | null>>,
  names: readonly string[],
  signal: AbortSignal | undefined,
  verification: boolean,
): Promise<readonly Readonly<StableDirectoryEntry>[]> {
  const limit = pLimit(STABLE_DIRECTORY_LSTAT_CONCURRENCY);
  const tasks = names.map((name, index) =>
    limit(inspectEntry, target, name, index, signal, verification),
  );
  const settled = await Promise.allSettled(tasks);
  const entries: Readonly<StableDirectoryEntry>[] = [];
  for (const result of settled) {
    if (result.status === "rejected") throw result.reason;
    entries.push(result.value);
  }
  return Object.freeze(entries);
}

function sameEntries(
  left: readonly Readonly<StableDirectoryEntry>[],
  right: readonly Readonly<StableDirectoryEntry>[],
): boolean {
  return (
    left.length === right.length &&
    left.every((entry, index) => {
      const other = right[index];
      return (
        other !== undefined &&
        entry.name === other.name &&
        entry.resourcePath === other.resourcePath &&
        sameFileNodeSnapshot(entry.node, other.node)
      );
    })
  );
}

async function readStableDirectory<DirectoryResourcePath extends PortableResourcePath | null>(
  root: RootedDirectory,
  target: Readonly<DirectoryTarget<DirectoryResourcePath>>,
  options: Readonly<DirectoryReadBounds>,
): Promise<Readonly<StableDirectoryReadResult<DirectoryResourcePath>>> {
  const handle = await openStableDirectory(target);
  let primaryError: unknown;
  let result: Readonly<StableDirectoryReadResult<DirectoryResourcePath>> | undefined;
  try {
    const opened = await snapshotOpenedDirectory(handle, target.errorPath);
    if (opened.kind !== "directory" || !sameFileNodeSnapshot(target.node, opened)) {
      fail("source-changed", target.errorPath);
    }

    const firstNames = await enumerateNames(
      target.physicalPath,
      options.maximumEntries,
      options.signal,
      options.pageAfterName,
    );
    const firstEntries = await inspectEntries(target, firstNames, options.signal, false);
    const secondNames = await enumerateNames(
      target.physicalPath,
      options.maximumEntries,
      options.signal,
      options.pageAfterName,
    );
    if (!sameNames(firstNames, secondNames)) {
      fail("source-changed", "$entries");
    }
    const secondEntries = await inspectEntries(target, secondNames, options.signal, true);
    if (!sameEntries(firstEntries, secondEntries)) {
      fail("source-changed", "$entries");
    }

    const afterHandle = await snapshotOpenedDirectory(handle, target.errorPath);
    const afterPath = await inspectFinalTarget(root, target);
    if (
      afterPath.kind !== "directory" ||
      !sameFileNodeSnapshot(opened, afterHandle) ||
      !sameFileNodeSnapshot(afterHandle, afterPath)
    ) {
      fail("source-changed", target.errorPath);
    }
    throwIfAborted(options.signal);
    result = Object.freeze({
      directoryResourcePath: target.directoryResourcePath,
      directoryNode: afterPath,
      entries: firstEntries,
    });
  } catch (error: unknown) {
    primaryError = error;
  }

  try {
    await handle.close();
  } catch (cause: unknown) {
    if (primaryError === undefined) fail("close-failure", target.errorPath, cause);
  }
  if (primaryError !== undefined) throw primaryError;
  if (result === undefined) fail("io-failure", target.errorPath);
  return result;
}

/**
 * 从核对起点到读完的一次读取：没有钉住目录节点时，以 `source-changed` 结束的那一次按等待表稍等后从头
 * 再读，一共至多三次（B20）；钉住了节点的读与别的失败原样抛出。
 */
async function readRetryingUnpinned<Result>(
  expectedNode: Readonly<FileNodeSnapshot> | undefined,
  signal: AbortSignal | undefined,
  read: () => Promise<Result>,
): Promise<Result> {
  for (let attempt = 0; ; attempt += 1) {
    const wait = UNPINNED_DIRECTORY_READ_RETRY_DELAYS_MILLISECONDS[attempt];
    try {
      return await read();
    } catch (error: unknown) {
      if (
        expectedNode !== undefined ||
        wait === undefined ||
        !(error instanceof StableDirectoryReadError) ||
        error.reason !== "source-changed"
      ) {
        throw error;
      }
    }
    // 输掉的那一次不再往上报：等过这一串变化，中止优先于下一次读。
    await delay(wait);
    throwIfAborted(signal);
  }
}

/** 稳定读取 RootedDirectory 自身的一层直属目录项。 */
export async function readStableRootDirectory(
  root: RootedDirectory,
  options: StableDirectoryReadOptions,
): Promise<Readonly<StableDirectoryReadResult<null>>> {
  const { maximumEntries, expectedNode, signal } = options;
  assertMaximumEntries(maximumEntries, false);
  throwIfAborted(signal);
  return readRetryingUnpinned(expectedNode, signal, async () => {
    const target = await inspectInitialRoot(root);
    assertExpectedNode(target.node, expectedNode);
    throwIfAborted(signal);
    return readStableDirectory(root, target, { maximumEntries, signal });
  });
}

/** 稳定读取 `RootedDirectory` 内一个已有资源目录的直属目录项。 */
export async function readStableResourceDirectory(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  options: StableDirectoryReadOptions,
): Promise<Readonly<StableDirectoryReadResult<PortableResourcePath>>> {
  const { maximumEntries, expectedNode, signal } = options;
  assertMaximumEntries(maximumEntries, false);
  throwIfAborted(signal);
  return readRetryingUnpinned(expectedNode, signal, async () => {
    const target = await inspectInitialResource(root, resourcePath);
    assertExpectedNode(target.node, expectedNode);
    throwIfAborted(signal);
    return readStableDirectory(root, target, { maximumEntries, signal });
  });
}

/**
 * 与 `readStableResourceDirectory` 相同的读取，只是目录不在时返回 `null`（1.4.5）："不在"恰好是那边抛出
 * `not-found` 的情形，不更宽；其余失败照旧抛出同样的错误。抛出的形式要保留 `not-found` 的原因链（公共
 * 错误投影读它），所以这里接住它。
 */
export async function readStableResourceDirectoryOrNull(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  options: StableDirectoryReadOptions,
): Promise<Readonly<StableDirectoryReadResult<PortableResourcePath>> | null> {
  try {
    return await readStableResourceDirectory(root, resourcePath, options);
  } catch (error: unknown) {
    if (error instanceof StableDirectoryReadError && error.reason === "not-found") return null;
    throw error;
  }
}

export interface StableDirectoryPageOptions extends StableDirectoryReadOptions {
  /** Exclusive UTF-16 name cursor; omit for the first page. */
  readonly afterName?: string;
}

export interface StableDirectoryPage<
  DirectoryResourcePath extends PortableResourcePath | null = PortableResourcePath,
> extends StableDirectoryReadResult<DirectoryResourcePath> {
  readonly hasMore: boolean;
}

/** 页的界限：多读一项作为“还有”的证明；游标是上一页最后一项的名字，第一页从空名之后读起。 */
function pageBounds(options: StableDirectoryPageOptions): Readonly<DirectoryReadBounds> {
  assertMaximumEntries(options.maximumEntries, true);
  return {
    maximumEntries: options.maximumEntries + 1,
    signal: options.signal,
    pageAfterName: options.afterName ?? "",
  };
}

function directoryPage<Ref extends PortableResourcePath | null>(
  page: Readonly<StableDirectoryReadResult<Ref>>,
  maximumEntries: number,
): Readonly<StableDirectoryPage<Ref>> {
  return Object.freeze({
    ...page,
    entries: Object.freeze(page.entries.slice(0, maximumEntries - 1)),
    hasMore: page.entries.length === maximumEntries,
  });
}

/**
 * Read a bounded page without bounding the directory's total entry count.
 * Two full name enumerations retain only the smallest page plus one lookahead;
 * node reads and memory are bounded by maximumEntries. Pass the first page's
 * directoryNode as expectedNode on every subsequent page to reject changes
 * between pages. A page is not a complete directory inventory when hasMore.
 */
export async function readStableResourceDirectoryPage(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  options: StableDirectoryPageOptions,
): Promise<Readonly<StableDirectoryPage>> {
  const bounds = pageBounds(options);
  throwIfAborted(bounds.signal);
  return readRetryingUnpinned(options.expectedNode, bounds.signal, async () => {
    const target = await inspectInitialResource(root, resourcePath);
    assertExpectedNode(target.node, options.expectedNode);
    return directoryPage(await readStableDirectory(root, target, bounds), bounds.maximumEntries);
  });
}

/** Same paged contract at an already opened root, avoiding repeated ancestor walks. */
export async function readStableRootDirectoryPage(
  root: RootedDirectory,
  options: StableDirectoryPageOptions,
): Promise<Readonly<StableDirectoryPage<null>>> {
  const bounds = pageBounds(options);
  throwIfAborted(bounds.signal);
  return readRetryingUnpinned(options.expectedNode, bounds.signal, async () => {
    const target = await inspectInitialRoot(root);
    assertExpectedNode(target.node, options.expectedNode);
    return directoryPage(await readStableDirectory(root, target, bounds), bounds.maximumEntries);
  });
}
