import {
  readWakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import { openWakeflowLedgerRoot } from "../../configuration/wakeflow-workspace-authority.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  DurableAtomicFileStageAddressError,
  hasDurableAtomicFileStagePrefix,
  parseDurableAtomicFileStageFileName,
} from "../../foundation/filesystem/durable-atomic-file-stage-address.js";
import {
  ExactRegularFileUnlinkError,
  type ExactRegularFileUnlinkErrorReason,
  unlinkRegularFileExactly,
} from "../../foundation/filesystem/exact-regular-file-unlink.js";
import type { FileNodeSnapshot } from "../../foundation/filesystem/file-node-snapshot.js";
import type { PortableResourcePath } from "../../foundation/filesystem/portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import {
  readStableResourceDirectoryOrNull,
  type StableDirectoryEntry,
  StableDirectoryReadError,
} from "../../foundation/filesystem/stable-directory-read.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { isWakeflowError } from "../../kernel/error.js";
import { DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, demandFinalRootRef } from "../../kernel/layout.js";
import { withPodMutation } from "../pod/pod-mutation-lock.js";
import { locateLatestDemandArchive } from "./demand-archive-locator.js";
import { lifecycleJournalDirectoryEntry } from "./demand-lifecycle-journal-reading.js";

/**
 * Wakeflow Governance / Demand：生命周期日志目录里不属于任何 Demand 的残留（B21，裁定 R7）。
 *
 * 两种条目占着每一个 pod（活动 Demand 守卫的 `pod-lifecycle-residue`），却没有哪个 recover 会碰它们：名下
 * 的 Demand 在这里既没有活动根也没有归档的日志（与守卫的"位置未知"、status 与 verify 报的是同一组），以及
 * 目录里既不是日志、也不是写者暂存的外来条目。维护的 reconcile 把它们列成一份计划，用户确认之后删除，
 * 不留隔离副本。有根或有归档的 Demand 的日志从不列出——那是它的 recover 的事；活着或死掉的写者留下的
 * 暂存也不列，由下一次同目标写入回收。
 *
 * 只删能证明的：说不清有没有归档的日志不列；目录、链接与写者可能还在的暂存（名字合法、所有者说不清）
 * 只计数为 `kept`，从不删除。列举是纯函数（`planDemandLifecycleJournalResidue`），摘要绑定每个可删条目的
 * 名字与节点和 `kept`；退役在 pod 变更锁里重新观察、比对摘要，再按列出时的节点精确删除。
 */

/** apply 会删除的一个条目：日志目录里的普通文件，连同列出时的节点。 */
export interface DemandLifecycleJournalResidueEntry {
  readonly resourcePath: PortableResourcePath;
  readonly node: Readonly<FileNodeSnapshot>;
}

/** 目录里一个残留条目的事实：I/O 已经查过名下的 Demand 在不在、暂存的名字是否合法。 */
export type LifecycleJournalDirectoryFact =
  | Readonly<{
      readonly kind: "orphan-journal";
      readonly demandId: WakeflowDurableId<"demand">;
      readonly entry: Readonly<DemandLifecycleJournalResidueEntry>;
    }>
  | Readonly<{
      readonly kind: "foreign";
      /** 名字是合法的暂存名而所有者说不清：写者可能还在写，不删。 */
      readonly writerMayRun: boolean;
      readonly entry: Readonly<DemandLifecycleJournalResidueEntry>;
    }>;

export interface DemandLifecycleJournalResidue {
  /** apply 删除其日志的 Demand，按标识排序。 */
  readonly demandIds: readonly WakeflowDurableId<"demand">[];
  /** apply 删除的外来普通文件数（只数不列，名字不回显）。 */
  readonly foreignEntries: number;
  /** 留下的残留条目数：目录、链接与写者可能还在的暂存。 */
  readonly kept: number;
  /** apply 删除的条目，按名字排序。 */
  readonly entries: readonly Readonly<DemandLifecycleJournalResidueEntry>[];
  readonly digest: Sha256Digest;
}

export interface DemandLifecycleJournalResidueRetirement {
  readonly retired: number;
  /** 删除时节点已经变了或不在了的条目（只有 Wakeflow 之外的改动会这样）：没有删，下一次预览再看。 */
  readonly skipped: number;
}

export type DemandLifecycleJournalResidueErrorReason = "changed" | "retire";

export class DemandLifecycleJournalResidueError extends ModuleError<DemandLifecycleJournalResidueErrorReason> {
  static override readonly code = "wakeflow-demand-lifecycle-journal-residue";
}

const fail: Fail<DemandLifecycleJournalResidueErrorReason> = failWith(
  DemandLifecycleJournalResidueError,
);

interface Options {
  readonly signal?: AbortSignal;
}

const DIRECTORY_MAXIMUM_ENTRIES = 4096;

/** 删除时说明列出的节点已经不在那个名字下的原因：跳过，不算失败。 */
const VANISHED: ReadonlySet<ExactRegularFileUnlinkErrorReason> = new Set([
  "source-not-found",
  "source-changed",
  "source-symlink",
  "source-not-file",
]);

function byResourcePath(
  left: Readonly<LifecycleJournalDirectoryFact>,
  right: Readonly<LifecycleJournalDirectoryFact>,
): number {
  const a = left.entry.resourcePath;
  const b = right.entry.resourcePath;
  return a < b ? -1 : a > b ? 1 : 0;
}

function retirable(fact: Readonly<LifecycleJournalDirectoryFact>): boolean {
  return fact.entry.node.kind === "file" && !(fact.kind === "foreign" && fact.writerMayRun);
}

/**
 * 纯函数：残留条目的事实变成计划。普通文件可删（外来的暂存名而写者可能还在的除外），其余计入 `kept`；
 * 没有可删的条目就没有计划（留下的仍由 verify 点名，是用户自己的事）。
 */
export function planDemandLifecycleJournalResidue(
  facts: readonly Readonly<LifecycleJournalDirectoryFact>[],
): Readonly<DemandLifecycleJournalResidue> | null {
  const listed = facts.filter(retirable).sort(byResourcePath);
  if (listed.length === 0) return null;
  const kept = facts.length - listed.length;
  const demandIds = listed.flatMap((fact) =>
    fact.kind === "orphan-journal" ? [fact.demandId] : [],
  );
  const entries = listed.map((fact) =>
    Object.freeze({ resourcePath: fact.entry.resourcePath, node: fact.entry.node }),
  );
  const digest = computeCanonicalJsonSha256Digest(
    {
      kind: "WakeflowLifecycleJournalResidueDigestBasis",
      entries: entries.map((entry) => [
        entry.resourcePath,
        entry.node.deviceId.toString(),
        entry.node.inodeId.toString(),
        entry.node.modifiedAtNanoseconds.toString(),
      ]),
      kept,
    },
    "$lifecycleJournalResidue",
  );
  return Object.freeze({
    demandIds: Object.freeze(demandIds),
    foreignEntries: listed.length - demandIds.length,
    kept,
    entries: Object.freeze(entries),
    digest,
  });
}

/** 日志目录的条目；目录不在是空，读不出也是空（verify 自己报 `journals:unreadable`，这里不删任何东西）。 */
async function listJournalDirectory(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<readonly Readonly<StableDirectoryEntry>[]> {
  try {
    const listing = await readStableResourceDirectoryOrNull(
      root,
      DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
      { maximumEntries: DIRECTORY_MAXIMUM_ENTRIES, ...signalOptions(signal) },
    );
    return listing?.entries ?? [];
  } catch (error: unknown) {
    if (error instanceof StableDirectoryReadError) return [];
    throw error;
  }
}

/** 配置里的账本根；配置或账本读不出时为 null（那时没有一份日志能证明无主）。 */
async function openLedgerOrNull(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<RootedDirectory | null> {
  try {
    const snapshot = await readWakeflowConfigAuthoritySnapshot(root, signalOptions(signal));
    return await openWakeflowLedgerRoot(root, snapshot);
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError || isWakeflowError(error)) {
      return null;
    }
    throw error;
  }
}

/**
 * 这个 Demand 在这里既没有活动根也没有归档（守卫的"位置未知"）。先看根、再看归档：正在收尾的完成先封存
 * 归档、再删根，所以这个次序看不到"两者都没有"的中间态。说不清的（读不出）不算无主。
 */
async function hasNeitherRootNorArchive(
  root: RootedDirectory,
  ledger: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<boolean> {
  try {
    if ((await root.inspectResourceOrNull(demandFinalRootRef(demandId))) !== null) return false;
    return (await locateLatestDemandArchive(ledger, demandId, signal)) === null;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError || isWakeflowError(error)) return false;
    throw error;
  }
}

/** 外来条目的名字是合法的暂存名：分类器只在所有者说不清时把它算作外来的。 */
function wellFormedStageName(name: string): boolean {
  if (!hasDurableAtomicFileStagePrefix(name)) return false;
  try {
    parseDurableAtomicFileStageFileName(name);
    return true;
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileStageAddressError) return false;
    throw error;
  }
}

/** 目录条目里的残留：外来的条目，与名下 Demand 既没有根也没有归档的日志。 */
async function directoryFacts(
  root: RootedDirectory,
  listing: readonly Readonly<StableDirectoryEntry>[],
  signal: AbortSignal | undefined,
): Promise<readonly Readonly<LifecycleJournalDirectoryFact>[]> {
  const facts: Readonly<LifecycleJournalDirectoryFact>[] = [];
  const journals: [WakeflowDurableId<"demand">, Readonly<StableDirectoryEntry>][] = [];
  for (const entry of listing) {
    const kind = lifecycleJournalDirectoryEntry(entry);
    if (kind.kind === "journal") journals.push([kind.demandId, entry]);
    else if (kind.kind === "foreign") {
      facts.push(
        Object.freeze({ kind: "foreign", writerMayRun: wellFormedStageName(entry.name), entry }),
      );
    }
  }
  if (journals.length === 0) return facts;
  const ledger = await openLedgerOrNull(root, signal);
  if (ledger === null) return facts;
  try {
    for (const [demandId, entry] of journals) {
      if (await hasNeitherRootNorArchive(root, ledger, demandId, signal)) {
        facts.push(Object.freeze({ kind: "orphan-journal", demandId, entry }));
      }
    }
  } finally {
    await ledger.close();
  }
  return facts;
}

/** 只读：日志目录里现在的残留计划；没有可删的条目为 null。 */
export async function inspectDemandLifecycleJournalResidue(
  root: RootedDirectory,
  options: Options = {},
): Promise<Readonly<DemandLifecycleJournalResidue> | null> {
  const listing = await listJournalDirectory(root, options.signal);
  if (listing.length === 0) return null;
  return planDemandLifecycleJournalResidue(await directoryFacts(root, listing, options.signal));
}

/** 按列出时的节点删除一个条目；节点已经不在那个名字下时返回 false。 */
async function unlinkListed(
  root: RootedDirectory,
  entry: Readonly<DemandLifecycleJournalResidueEntry>,
  signal: AbortSignal | undefined,
): Promise<boolean> {
  try {
    await unlinkRegularFileExactly(root, entry.resourcePath, {
      expectedNode: entry.node,
      ...signalOptions(signal),
    });
    return true;
  } catch (error: unknown) {
    // 中止与别的失败原样上抛；只有删除自己的分类在这里分开。
    if (!(error instanceof ExactRegularFileUnlinkError)) throw error;
    if (VANISHED.has(error.reason)) return false;
    fail("retire", "$residue", error);
  }
}

/**
 * 退役列出的残留：在 pod 变更锁里（与创建、生命周期与 pod 关闭的守卫同一把，ADR-0033）重新观察，摘要
 * 对不上以 `changed` 拒绝、什么都不删；对得上就按列出时的节点逐个精确删除。
 */
export async function retireDemandLifecycleJournalResidue(
  root: RootedDirectory,
  expected: Readonly<DemandLifecycleJournalResidue>,
  options: Options = {},
): Promise<Readonly<DemandLifecycleJournalResidueRetirement>> {
  return withPodMutation(
    root,
    async () => {
      const current = await inspectDemandLifecycleJournalResidue(root, options);
      if (current === null || current.digest !== expected.digest) fail("changed", "$residue");
      let retired = 0;
      for (const entry of expected.entries) {
        if (await unlinkListed(root, entry, options.signal)) retired += 1;
      }
      return Object.freeze({ retired, skipped: expected.entries.length - retired });
    },
    options.signal,
  );
}
