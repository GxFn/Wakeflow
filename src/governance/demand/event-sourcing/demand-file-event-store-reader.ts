import pLimit from "p-limit";

import { DeterministicJsonDocumentError } from "../../../foundation/data/deterministic-json-document.js";
import { ModuleError } from "../../../foundation/error/module-error.js";
import { readDeterministicJsonFile } from "../../../foundation/filesystem/deterministic-json-file.js";
import {
  type FileNodeSnapshot,
  sameFileNodeSnapshot,
} from "../../../foundation/filesystem/file-node-snapshot.js";
import type { PortableResourcePath } from "../../../foundation/filesystem/portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../../foundation/filesystem/rooted-directory.js";
import {
  readStableResourceDirectory,
  type StableDirectoryEntry,
  StableDirectoryReadError,
  type StableDirectoryReadResult,
} from "../../../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError } from "../../../foundation/filesystem/stable-file-read.js";
import { StrictTextFileError } from "../../../foundation/filesystem/strict-text-file.js";
import { encodeUtf8 } from "../../../foundation/text/utf8.js";
import {
  DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
  demandEventStreamCommitRef,
  parseDemandEventStreamCommitFileName,
} from "./demand-event-sourcing-paths.js";
import { computeDemandEventSourcingStoredEventDigest } from "./demand-event-sourcing-stored-event.js";
import {
  computeDemandEventStreamCommitDigest,
  type DemandEventStreamCommit,
  type PreparedDemandEventStreamCommit,
  parseDemandEventStreamCommitDocument,
  renderDemandEventStreamCommit,
} from "./demand-event-stream-commit.js";
import {
  DemandEventStreamPositionError,
  parseDemandEventCommitSequence,
} from "../../../contracts/identity/demand-event-stream-position.js";
import {
  assertDemandFileEventStoreDirectory,
  assertDemandFileEventStoreFile,
  DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES,
  DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS,
  DEMAND_FILE_EVENT_STORE_MAXIMUM_TOTAL_BYTES,
  type DemandFileEventStoreChainLink,
  type DemandFileEventStoreCursor,
  DemandFileEventStoreError,
  type DemandFileEventStoreReadResult,
  type DemandFileEventStoreTailReadResult,
  failDemandFileEventStore as fail,
} from "./demand-file-event-store-contract.js";

/** Demand 文件事件存储的稳定提交清单与读取边界。 */

const COMMIT_READ_CONCURRENCY = 8;

/**
 * 节点政策：活动 Demand 根的事件存储是私有的（当前用户、0700 / 0600）；ledger 里的归档包是
 * 可移植副本，模式与属主不作要求，只要求目录是目录、提交文件是只有一个链接的普通文件（§13.130）。
 * 两种政策的提交文件名、序号、摘要链与容量检查完全相同。
 */
export type DemandFileEventNodePolicy = "private" | "archived";

function assertDirectoryPolicy(
  node: Readonly<FileNodeSnapshot>,
  path: string,
  policy: DemandFileEventNodePolicy,
): void {
  if (policy === "private") {
    assertDemandFileEventStoreDirectory(node, path);
  } else if (node.kind !== "directory") {
    fail("node-policy", path);
  }
}

function assertFilePolicy(
  node: Readonly<FileNodeSnapshot>,
  path: string,
  policy: DemandFileEventNodePolicy,
  admittedLinkCounts: readonly bigint[] = [1n],
): void {
  if (policy === "private") {
    assertDemandFileEventStoreFile(node, path, admittedLinkCounts);
  } else if (node.kind !== "file" || node.linkCount !== 1n) {
    fail("node-policy", path);
  }
}

export interface LoadedDemandFileEventCommit {
  readonly commit: Readonly<DemandEventStreamCommit>;
  readonly node: Readonly<FileNodeSnapshot>;
  readonly text: string;
}

function sameDirectoryRead(
  left: Readonly<StableDirectoryReadResult<PortableResourcePath>>,
  right: Readonly<StableDirectoryReadResult<PortableResourcePath>>,
): boolean {
  return (
    sameFileNodeSnapshot(left.directoryNode, right.directoryNode) &&
    left.entries.length === right.entries.length &&
    left.entries.every((entry, index) => {
      const other = right.entries[index];
      return (
        other !== undefined &&
        entry.name === other.name &&
        entry.resourcePath === other.resourcePath &&
        sameFileNodeSnapshot(entry.node, other.node)
      );
    })
  );
}

export async function readDemandFileEventDirectory(
  root: RootedDirectory,
  ref: PortableResourcePath,
  maximumEntries: number,
  signal: AbortSignal | undefined,
  expectedNode?: Readonly<FileNodeSnapshot>,
  policy: DemandFileEventNodePolicy = "private",
): Promise<Readonly<StableDirectoryReadResult<PortableResourcePath>>> {
  try {
    const result = await readStableResourceDirectory(root, ref, {
      maximumEntries,
      ...(expectedNode === undefined ? {} : { expectedNode }),
      ...(signal === undefined ? {} : { signal }),
    });
    assertDirectoryPolicy(result.directoryNode, `$${ref}`, policy);
    return result;
  } catch (error: unknown) {
    if (error instanceof DemandFileEventStoreError) throw error;
    if (error instanceof StableDirectoryReadError) {
      if (error.reason === "not-found") fail("not-initialized", `$${ref}`, error);
      if (error.reason === "too-many-entries") fail("capacity", `$${ref}`, error);
      if (error.reason === "root-scope") fail("root-scope", "$root", error);
      fail("stream-changed", `$${ref}`, error);
    }
    throw error;
  }
}

export async function readDemandFileEventCommit(
  root: RootedDirectory,
  resourcePath: PortableResourcePath,
  expectedNode: Readonly<FileNodeSnapshot>,
  signal: AbortSignal | undefined,
  path: string,
  admittedLinkCounts: readonly bigint[] = [1n],
  policy: DemandFileEventNodePolicy = "private",
): Promise<Readonly<LoadedDemandFileEventCommit>> {
  assertFilePolicy(expectedNode, path, policy, admittedLinkCounts);
  let read: Awaited<ReturnType<typeof readDeterministicJsonFile>>;
  try {
    read = await readDeterministicJsonFile(root, resourcePath, {
      maximumBytes: DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES,
      expectedNode,
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error: unknown) {
    if (error instanceof DemandFileEventStoreError) throw error;
    if (error instanceof StableFileReadError) {
      if (error.reason === "root-scope" || error.reason === "unsupported-platform") {
        fail("root-scope", "$root", error);
      }
      if (
        error.reason === "not-found" ||
        error.reason === "expectation-changed" ||
        error.reason === "source-changed"
      ) {
        fail("stream-changed", path, error);
      }
      if (error.reason === "too-large") fail("capacity", path, error);
      if (error.reason === "symlink" || error.reason === "not-file") {
        fail("stream-invalid", path, error);
      }
      fail("operation-failure", path, error);
    }
    if (error instanceof StrictTextFileError || error instanceof DeterministicJsonDocumentError) {
      fail("stream-invalid", path, error);
    }
    throw error;
  }
  try {
    return Object.freeze({
      commit: parseDemandEventStreamCommitDocument(read.text),
      node: read.node,
      text: read.text,
    });
  } catch (error: unknown) {
    // 读出的提交记录解析不过，不论哪一层报的，都是事件流本身坏了。
    if (error instanceof ModuleError) fail("stream-invalid", path, error);
    throw error;
  }
}

function assertCommitChain(commits: readonly Readonly<DemandEventStreamCommit>[]): void {
  let previous: Readonly<DemandEventStreamCommit> | null = null;
  const commitIds = new Set<string>();
  const eventIds = new Set<string>();
  for (const [index, commit] of commits.entries()) {
    if (
      commit.commitSequence !== index + 1 ||
      commitIds.has(commit.commitId) ||
      (previous === null &&
        (commit.expectedStreamRevision !== 0 || commit.previousCommitDigest !== null)) ||
      (previous !== null &&
        (commit.demandId !== previous.demandId ||
          commit.expectedStreamRevision !== previous.lastStreamRevision ||
          commit.previousCommitDigest !== computeDemandEventStreamCommitDigest(previous)))
    ) {
      fail("stream-invalid", `$commits/${index}`);
    }
    commitIds.add(commit.commitId);
    for (const event of commit.events) {
      if (eventIds.has(event.eventId)) {
        fail("stream-invalid", `$commits/${index}/events`);
      }
      eventIds.add(event.eventId);
    }
    previous = commit;
  }
}

async function readCommitEntries(
  root: RootedDirectory,
  entries: readonly Readonly<StableDirectoryEntry>[],
  indexOffset: number,
  signal: AbortSignal | undefined,
  policy: DemandFileEventNodePolicy = "private",
): Promise<readonly Readonly<LoadedDemandFileEventCommit>[]> {
  const limit = pLimit(COMMIT_READ_CONCURRENCY);
  const settled = await Promise.allSettled(
    entries.map((entry, index) =>
      limit(() =>
        readDemandFileEventCommit(
          root,
          entry.resourcePath,
          entry.node,
          signal,
          `$commits/${indexOffset + index}`,
          [1n],
          policy,
        ),
      ),
    ),
  );
  const loaded: Readonly<LoadedDemandFileEventCommit>[] = [];
  for (const result of settled) {
    if (result.status === "rejected") throw result.reason;
    loaded.push(result.value);
  }
  return Object.freeze(loaded);
}

function assertInventoryNames(
  read: Readonly<StableDirectoryReadResult<PortableResourcePath>>,
  policy: DemandFileEventNodePolicy = "private",
): void {
  let totalBytes = 0;
  read.entries.forEach((entry, index) => {
    let parsed: ReturnType<typeof parseDemandEventStreamCommitFileName>;
    try {
      parsed = parseDemandEventStreamCommitFileName(entry.name);
    } catch (error: unknown) {
      if (error instanceof ModuleError) fail("stream-invalid", `$commits/${index}`, error);
      throw error;
    }
    assertFilePolicy(entry.node, `$commits/${index}`, policy);
    if (parsed.commitSequence !== index + 1) {
      fail("stream-invalid", `$commits/${index}`);
    }
    if (entry.node.byteCount > DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES) {
      fail("capacity", `$commits/${index}`);
    }
    totalBytes += entry.node.byteCount;
  });
  if (totalBytes > DEMAND_FILE_EVENT_STORE_MAXIMUM_TOTAL_BYTES) {
    fail("capacity", "$commits");
  }
}

export async function readAllDemandFileEventCommits(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
  policy: DemandFileEventNodePolicy = "private",
): Promise<Readonly<DemandFileEventStoreReadResult>> {
  const before = await readDemandFileEventDirectory(
    root,
    DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
    DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS,
    signal,
    undefined,
    policy,
  );
  assertInventoryNames(before, policy);
  const loaded = await readCommitEntries(root, before.entries, 0, signal, policy);
  const after = await readDemandFileEventDirectory(
    root,
    DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
    DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS,
    signal,
    before.directoryNode,
    policy,
  );
  if (!sameDirectoryRead(before, after)) fail("stream-changed", "$commits");
  const commits = Object.freeze(loaded.map((entry) => entry.commit));
  assertCommitChain(commits);
  return Object.freeze({ commits });
}

export async function readDemandFileEventCommitsAfter(
  root: RootedDirectory,
  cursor: Readonly<DemandFileEventStoreCursor>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandFileEventStoreTailReadResult>> {
  // 尾部读取按序号逐文件探测，不枚举整个提交目录：成本只与尾部长度有关。
  const anchorLoaded = await readDemandFileEventCommitOrNull(
    root,
    demandEventStreamCommitRef(cursor.commitSequence),
    signal,
  );
  const anchor = anchorLoaded?.commit;
  if (
    anchor === undefined ||
    anchor.commitSequence !== cursor.commitSequence ||
    anchor.lastStreamRevision !== cursor.streamRevision ||
    computeDemandEventStreamCommitDigest(anchor) !== cursor.lastCommitDigest
  ) {
    fail("stream-invalid", "$cursor");
  }
  const tail = await readDemandFileEventCommitsLinkedAfter(
    root,
    {
      demandId: anchor.demandId,
      commitSequence: cursor.commitSequence,
      streamRevision: cursor.streamRevision,
      commitDigest: cursor.lastCommitDigest,
    },
    signal,
  );
  return Object.freeze({ anchorCommit: anchor, commits: tail.commits });
}

/**
 * 读接在一条提交后面的尾部，不读那条提交本身（K19）：尾部的第一条必须以它为前序——同一条流、紧接的序号、
 * 它之后的流修订、它的摘要——之后每一条接在前一条后面，接不上即 `stream-invalid`。按序号逐文件探测到第一个
 * 空槽为止；尾部为空时一个提交文件都不读。
 */
export async function readDemandFileEventCommitsLinkedAfter(
  root: RootedDirectory,
  link: Readonly<DemandFileEventStoreChainLink>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandFileEventStoreReadResult>> {
  const commits: Readonly<DemandEventStreamCommit>[] = [];
  let previous = link;
  for (
    let sequence = link.commitSequence + 1;
    sequence <= DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS;
    sequence += 1
  ) {
    const loaded = await readDemandFileEventCommitOrNull(
      root,
      demandEventStreamCommitRef(parseDemandEventCommitSequence(sequence, "$tail")),
      signal,
    );
    if (loaded === null) break;
    const commit = loaded.commit;
    if (
      commit.commitSequence !== sequence ||
      commit.demandId !== previous.demandId ||
      commit.expectedStreamRevision !== previous.streamRevision ||
      commit.previousCommitDigest !== previous.commitDigest
    ) {
      fail("stream-invalid", `$tail/${commits.length}`);
    }
    commits.push(commit);
    previous = {
      demandId: commit.demandId,
      commitSequence: sequence,
      streamRevision: commit.lastStreamRevision,
      commitDigest: computeDemandEventStreamCommitDigest(commit),
    };
  }
  return Object.freeze({ commits: Object.freeze(commits) });
}

export async function readDemandFileEventCommitOrNull(
  root: RootedDirectory,
  ref: PortableResourcePath,
  signal: AbortSignal | undefined,
  admittedLinkCounts: readonly bigint[] = [1n],
): Promise<Readonly<LoadedDemandFileEventCommit> | null> {
  let resource: Awaited<ReturnType<RootedDirectory["inspectResourceOrNull"]>>;
  try {
    resource = await root.inspectResourceOrNull(ref);
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) fail("root-scope", "$root", error);
    throw error;
  }
  if (resource === null) return null;
  return readDemandFileEventCommit(root, ref, resource.node, signal, "$commit", admittedLinkCounts);
}

export async function readDemandFileEventCommitAt(
  root: RootedDirectory,
  sequenceValue: number,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandEventStreamCommit> | null> {
  // 序号可能来自磁盘上的身份索引：在这里把数值造成提交序号品牌。
  let sequence: ReturnType<typeof parseDemandEventCommitSequence>;
  try {
    sequence = parseDemandEventCommitSequence(sequenceValue);
  } catch (error: unknown) {
    if (error instanceof DemandEventStreamPositionError) {
      fail("input", "$sequence", error);
    }
    throw error;
  }
  const loaded = await readDemandFileEventCommitOrNull(
    root,
    demandEventStreamCommitRef(sequence),
    signal,
  );
  if (loaded === null) return null;
  if (loaded.commit.commitSequence !== sequence) {
    fail("stream-invalid", "$commit/commitSequence");
  }
  return loaded.commit;
}

/** 对一段已读入的完整前缀执行同一套追加准入检查，不做任何 I/O。 */
export function assertDemandFileEventAppendAdmissionAgainstPrefix(
  prefixCommits: readonly Readonly<DemandEventStreamCommit>[],
  prepared: Readonly<PreparedDemandEventStreamCommit>,
): void {
  const { commit, sourceExpectation } = prepared;
  const prefix = { commits: prefixCommits };
  if (prefix.commits.length !== commit.commitSequence - 1) {
    fail("concurrency-conflict", "$commit/commitSequence");
  }
  const currentBytes = prefix.commits.reduce(
    (total, current) => total + encodeUtf8(renderDemandEventStreamCommit(current)).byteLength,
    0,
  );
  const commitBytes = encodeUtf8(renderDemandEventStreamCommit(commit)).byteLength;
  if (
    prefix.commits.length >= DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMITS ||
    commitBytes > DEMAND_FILE_EVENT_STORE_MAXIMUM_COMMIT_BYTES ||
    currentBytes + commitBytes > DEMAND_FILE_EVENT_STORE_MAXIMUM_TOTAL_BYTES
  ) {
    fail("capacity", "$commit");
  }
  if (commit.commitSequence === 1) {
    if (commit.expectedStreamRevision !== 0 || commit.previousCommitDigest !== null) {
      fail("concurrency-conflict", "$commit");
    }
    if (sourceExpectation.lastEventDigest !== null || sourceExpectation.stateDigest !== null) {
      fail("append-provenance-conflict", "$preparedCommit/sourceExpectation");
    }
  } else {
    const previous = prefix.commits.at(-1);
    if (previous === undefined) fail("stream-invalid", "$commits");
    if (
      previous.lastStreamRevision !== commit.expectedStreamRevision ||
      computeDemandEventStreamCommitDigest(previous) !== commit.previousCommitDigest ||
      previous.demandId !== commit.demandId
    ) {
      fail("concurrency-conflict", "$commit");
    }
    const previousLastEvent = previous.events.at(-1);
    if (previousLastEvent === undefined) fail("stream-invalid", "$commits/last");
    if (
      sourceExpectation.stateDigest !== previousLastEvent.resultingStateDigest ||
      sourceExpectation.lastEventDigest !==
        computeDemandEventSourcingStoredEventDigest(previousLastEvent)
    ) {
      fail("append-provenance-conflict", "$preparedCommit/sourceExpectation");
    }
  }

  if (prefix.commits.some((current) => current.commitId === commit.commitId)) {
    fail("append-identity-conflict", "$commit/commitId");
  }
  if (
    commit.idempotency !== undefined &&
    prefix.commits.some((current) => current.idempotency?.key === commit.idempotency?.key)
  ) {
    fail("append-identity-conflict", "$commit/idempotency/key");
  }
  const eventIds = new Set<string>();
  for (const current of prefix.commits) {
    for (const event of current.events) eventIds.add(event.eventId);
  }
  for (const [index, event] of commit.events.entries()) {
    if (eventIds.has(event.eventId)) {
      fail("append-identity-conflict", `$commit/events/${index}/eventId`);
    }
  }
}
