import path from "node:path";

import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import { errorReasonOf } from "../../foundation/error/module-error.js";
import { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import {
  type DemandResultReviewSnapshot,
  readArchivedDemandResultReviewSnapshot,
  readArchivedDemandTargetResultHistory,
} from "../demand/demand-result-review-snapshot.js";
import { locateLatestDemandArchive } from "../demand/demand-archive-locator.js";
import type { AuditedDemandTargetResultHistory } from "../demand/event-sourcing/demand-event-sourcing-repository.js";
import { type DemandJudgment, judgeDemand } from "./demand-judgment.js";
import { demandJudgmentRecordsOf } from "./demand-judgment-records.js";

/**
 * Wakeflow Governance / Observation：仍在配置里的 worktree pod 的已归档 Demand（gate-log §13.130）。
 *
 * `unmergedAccepted` 原本只从活动 Demand 派生：Demand 归档后，它接受过、还没合并的 worktree
 * 分支就从 status 里消失，直到 pod 关闭的第一段逼出分支处置。这里在全作用域里按看板的终态记录
 * （完成归档的与取消撤回的，gate-log §13.130）新的在前读归档清单的 `podId`，只保留仍是配置里
 * worktree pod 的那些，再从归档包的 `payload/`（Demand 根的副本，事件提交齐全）读评审快照。
 * 两个上限分开（gate-log §13.130）：清单至多读新的 1024 个（只读一个小文件）；评审快照只对
 * worktree pod 的归档读、至多 64 个。primary pod 的归档随工作区只增不减，只占清单预算、从不占
 * 快照预算；worktree pod 的归档随 pod 关闭自然退出候选。两个上限截掉的都计入 `skipped`。
 * 读不出的归档只计数，从不抛出；中止照常上抛。本模块只读。
 *
 * 1.4.8：完成的返回从刚封好的归档读同一份历史，算出这条 Demand 的判断（`readArchivedDemandJudgment`）——完成、
 * 恢复与找到归档已封的应用都只有归档可读，所以三者的回答相同。
 */

export const ARCHIVED_DEMAND_SCAN_MAXIMUM = 64;
const ARCHIVED_DEMAND_MANIFEST_SCAN_MAXIMUM = 1024;

/** 看板上一条终态（归档或因取消撤回）的需求包指向的 Demand 与终态时间（排序用）。 */
export interface ArchivedDemandCandidate {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly archivedAt: string;
}

export interface ObservedArchivedDemand {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly podId: WakeflowDurableId<"pod">;
  readonly reviewSnapshot: Readonly<DemandResultReviewSnapshot>;
}

export interface ObservedArchivedDemands {
  readonly demands: readonly Readonly<ObservedArchivedDemand>[];
  /**
   * 读过的每一份清单的 pod，worktree 或 primary（上面的过滤之前）：status 用它说出 supplement 包并入的那个 Demand 在
   * 哪个 pod 重开，不另读一次。截掉的、读不出的与清单里没有 pod 的不在里面。
   */
  readonly podIdByDemandId: Readonly<Record<string, WakeflowDurableId<"pod">>>;
  /** 读过评审快照的 worktree pod 归档数（至多 `ARCHIVED_DEMAND_SCAN_MAXIMUM`）。 */
  readonly scanned: number;
  /** 超过清单上限或快照上限而没读的候选数。 */
  readonly skipped: number;
  /** 清单或评审快照读不出的归档数。 */
  readonly unreadable: number;
}

const NOTHING_TO_SCAN: Readonly<ObservedArchivedDemands> = Object.freeze({
  demands: Object.freeze([]),
  podIdByDemandId: Object.freeze({}),
  scanned: 0,
  skipped: 0,
  unreadable: 0,
});

/** 新的在前；同一时刻按 demandId，保证截断确定。 */
function newestFirst(
  left: Readonly<ArchivedDemandCandidate>,
  right: Readonly<ArchivedDemandCandidate>,
): number {
  if (left.archivedAt !== right.archivedAt) return left.archivedAt < right.archivedAt ? 1 : -1;
  return left.demandId < right.demandId ? -1 : left.demandId > right.demandId ? 1 : 0;
}

/** 打开一个归档包的 `payload/`（Demand 根的副本）读一样东西，读完关掉。 */
async function readFromArchivePayload<Value>(
  ledgerRoot: RootedDirectory,
  archiveRef: string,
  read: (payload: RootedDirectory, options: { readonly signal?: AbortSignal }) => Promise<Value>,
  signal: AbortSignal | undefined,
): Promise<Value> {
  const payload = await RootedDirectory.open(
    path.join(ledgerRoot.absolutePath, ...`${archiveRef}/payload`.split("/")),
    "$archive/payload",
    { durability: ledgerRoot.durability },
  );
  try {
    return await read(payload, signal === undefined ? {} : { signal });
  } finally {
    await payload.close();
  }
}

/** 从一个归档包的 `payload/` 读评审快照。 */
async function readArchivedReviewSnapshot(
  ledgerRoot: RootedDirectory,
  archiveRef: string,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandResultReviewSnapshot>> {
  return readFromArchivePayload(
    ledgerRoot,
    archiveRef,
    readArchivedDemandResultReviewSnapshot,
    signal,
  );
}

/**
 * 从一个归档包的 `payload/` 读完整审计出的历史：完成的返回由它算判断，人读页面（`ledger-reading-pages.ts`）由它
 * 同时得到评审快照与判断，只读一次。读不出时带原因上抛，中止照常上抛。
 */
export async function readArchivedDemandHistory(
  ledgerRoot: RootedDirectory,
  archiveRef: string,
  signal: AbortSignal | undefined,
): Promise<Readonly<AuditedDemandTargetResultHistory>> {
  return readFromArchivePayload(
    ledgerRoot,
    archiveRef,
    readArchivedDemandTargetResultHistory,
    signal,
  );
}

/**
 * 一个归档包的判断（1.4.8）：按单元、按验收条目与"需要你看的"那份清单，连同记下的使用者回答数。读不出时带
 * 原因上抛（调用方把它说成"没算出来"），中止照常上抛。
 */
export async function readArchivedDemandJudgment(
  ledgerRoot: RootedDirectory,
  archiveRef: string,
  signal: AbortSignal | undefined,
  options: Readonly<{ answersShownThrough?: number }> = {},
): Promise<Readonly<DemandJudgment>> {
  return judgeDemand(
    demandJudgmentRecordsOf(
      await readArchivedDemandHistory(ledgerRoot, archiveRef, signal),
      options.answersShownThrough === undefined
        ? {}
        : { answersShownThrough: options.answersShownThrough },
    ),
  );
}

/** 两个扫描上限；测试可以调低，运行时用默认值。 */
export interface ArchivedDemandScanLimits {
  readonly manifests: number;
  readonly snapshots: number;
}

const DEFAULT_SCAN_LIMITS: Readonly<ArchivedDemandScanLimits> = Object.freeze({
  manifests: ARCHIVED_DEMAND_MANIFEST_SCAN_MAXIMUM,
  snapshots: ARCHIVED_DEMAND_SCAN_MAXIMUM,
});

/** 带原因的错误计为读不出；中止与没有原因的错误原样上抛。 */
function countUnreadable(error: unknown): void {
  if (errorReasonOf(error) === null || error instanceof OperationAbortedError) throw error;
}

/**
 * 读候选里属于 `worktreePodIds` 的终态 Demand 的评审快照。没有候选时什么都不读；读哪些候选由调用方定（没有 worktree
 * pod 时只交 pending 的 supplement 包要并入的那几个，1.4.12 批 E3d：它们只读清单，不读快照）。
 * 候选先按终态时间新到旧排序；清单至多读 `limits.manifests` 个，pod 过滤在快照上限之前，
 * 快照至多读 `limits.snapshots` 个（gate-log §13.130）。每个归档独立失败。
 */
export async function observeArchivedDemands(
  ledgerRoot: RootedDirectory,
  candidates: readonly Readonly<ArchivedDemandCandidate>[],
  worktreePodIds: ReadonlySet<string>,
  signal: AbortSignal | undefined,
  limits: Readonly<ArchivedDemandScanLimits> = DEFAULT_SCAN_LIMITS,
): Promise<Readonly<ObservedArchivedDemands>> {
  if (candidates.length === 0) return NOTHING_TO_SCAN;
  const ordered = [...candidates].sort(newestFirst);
  const manifestScan = ordered.slice(0, limits.manifests);
  let skipped = ordered.length - manifestScan.length;
  const demands: Readonly<ObservedArchivedDemand>[] = [];
  const podIdByDemandId: Record<string, WakeflowDurableId<"pod">> = {};
  let scanned = 0;
  let unreadable = 0;
  for (const candidate of manifestScan) {
    try {
      const located = await locateLatestDemandArchive(ledgerRoot, candidate.demandId, signal);
      if (located !== null && located.podId !== null) {
        podIdByDemandId[candidate.demandId] = located.podId;
      }
      if (located === null || located.podId === null || !worktreePodIds.has(located.podId)) {
        continue;
      }
      if (scanned >= limits.snapshots) {
        skipped += 1;
        continue;
      }
      scanned += 1;
      const reviewSnapshot = await readArchivedReviewSnapshot(
        ledgerRoot,
        located.archiveRef,
        signal,
      );
      demands.push(
        Object.freeze({ demandId: candidate.demandId, podId: located.podId, reviewSnapshot }),
      );
    } catch (error: unknown) {
      countUnreadable(error);
      unreadable += 1;
    }
  }
  return Object.freeze({
    demands: Object.freeze(demands),
    podIdByDemandId: Object.freeze(podIdByDemandId),
    scanned,
    skipped,
    unreadable,
  });
}
