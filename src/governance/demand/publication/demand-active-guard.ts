import { readWakeflowConfigAuthoritySnapshot } from "../../../configuration/wakeflow-config-authority-snapshot.js";
import type { PidOwnedNodeEvidence } from "../../../foundation/node/process-instance.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../contracts/identity/wakeflow-durable-id.js";
import {
  type DurableAtomicFileStageAddress,
  DurableAtomicFileStageAddressError,
  hasDurableAtomicFileStagePrefix,
  parseDurableAtomicFileStageFileName,
  readDurableAtomicFileStageOwnerState,
} from "../../../foundation/filesystem/durable-atomic-file-stage-address.js";
import { parsePortableResourcePath } from "../../../foundation/filesystem/portable-resource-path.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectoryOrNull } from "../../../foundation/filesystem/stable-directory-read.js";
import { StableFileReadError } from "../../../foundation/filesystem/stable-file-read.js";
import {
  readStrictTextFile,
  StrictTextFileError,
} from "../../../foundation/filesystem/strict-text-file.js";
import { fail } from "../../../kernel/error.js";
import {
  DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
  demandFinalRootRef,
  WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
} from "../../../kernel/layout.js";
import {
  listRequirementClaimStates,
  type RequirementClaimState,
} from "../../ledger/requirement-board.js";
import { locateLatestDemandArchive } from "../demand-archive-locator.js";
import {
  closeDemandOperationRoot,
  DemandOperationAuthorityContextError,
  openDemandOperationRoot,
} from "../demand-operation-authority-context.js";
import { lifecycleJournalDirectoryEntry } from "../demand-lifecycle-journal-reading.js";
import { DEMAND_EVENT_SOURCING_IDENTITY_REF } from "../event-sourcing/demand-event-sourcing-paths.js";
import { DEMAND_IDENTITY_MAXIMUM_BYTES } from "../event-sourcing/demand-event-sourcing-root-authority.js";
import { DemandIdentityError, parseDemandIdentityDocument } from "../model/demand-identity.js";
import {
  publicationNodeOrNull,
  readPublicationTransactionAt,
} from "./demand-event-sourcing-publication-storage.js";
import {
  DEMAND_PUBLICATION_MARKER_REF,
  DEMAND_PUBLICATION_STAGES_ROOT_REF,
} from "./demand-publication-paths.js";

/**
 * Wakeflow Governance / Demand：活动 Demand 守卫（ADR-0011 D7，按 ADR-0010 D3 收窄到 pod）。
 *
 * 一个 pod 同一时刻只推进一个 Demand：看板上的包指向的 Demand 根还在、身份记录的 pod 等于目标
 * pod（或读不出），即占着该 pod——活动的根，以及终态事务或续接没做完时留在原位的根（B21：日志不在
 * 时也一样）。preview 与 apply 都检查。
 */

async function resourceExists(
  root: RootedDirectory,
  ref: ReturnType<typeof demandFinalRootRef>,
): Promise<boolean> {
  try {
    return (await root.inspectResourceOrNull(ref)) !== null;
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) {
      fail("io-failure", "demand-root-inspect", "$demandRoot", { cause: error });
    }
    throw error;
  }
}

/**
 * 身份记录的 pod；读不到或不合法时返回 null，调用方把它当作活动（不能证明属于别的 pod）。
 * 中止照常上抛。
 */
async function identityPodId(
  demandRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<WakeflowDurableId<"pod"> | null> {
  try {
    const read = await readStrictTextFile(demandRoot, DEMAND_EVENT_SOURCING_IDENTITY_REF, {
      maximumBytes: DEMAND_IDENTITY_MAXIMUM_BYTES,
      ...(signal === undefined ? {} : { signal }),
    });
    return parseDemandIdentityDocument(read.text).podId;
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) return null;
    if (error instanceof StrictTextFileError || error instanceof DemandIdentityError) return null;
    throw error;
  }
}

/**
 * 一个 Demand 的根还在 `current/` 里就占着它的 pod：活动的根，终态事件已提交而事务没做完的根，续接放回而
 * 认领还没回来的根（ADR-0014："没有做完的生命周期事务继续占着它的 pod"；日志被删掉时也一样，B21）。属于
 * 目标 pod，或身份记录读不出（不能证明属于别的 pod）时为 true。
 */
async function demandRootReservesPod(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
  podId: string | null,
): Promise<boolean> {
  if (!(await resourceExists(root, demandFinalRootRef(demandId)))) return false;
  if (podId === null) return true;
  let demandRoot: RootedDirectory;
  try {
    demandRoot = await openDemandOperationRoot(root, demandId);
  } catch (error: unknown) {
    if (error instanceof DemandOperationAuthorityContextError) return true;
    throw error;
  }
  let reserves = true;
  let failure: unknown;
  try {
    const ownerPodId = await identityPodId(demandRoot, signal);
    reserves = ownerPodId === null || ownerPodId === podId;
  } catch (error: unknown) {
    failure = error;
  }
  try {
    await closeDemandOperationRoot(demandRoot);
  } catch (error: unknown) {
    if (failure === undefined) failure = error;
  }
  if (failure !== undefined) {
    if (failure instanceof DemandOperationAuthorityContextError) {
      fail("io-failure", "demand-root-close", "$demandRoot", { cause: failure });
    }
    throw failure;
  }
  return reserves;
}

/**
 * 看板上一个包指向的 Demand：认领它的（claimed），归档它的（archived），或撤回前认领它的（withdrawn，取消就
 * 是这样）。别的状态不指向任何 Demand。
 */
function boardHolderOf(state: RequirementClaimState): WakeflowDurableId<"demand"> | null {
  if (state.status === "claimed" || state.status === "withdrawn")
    return state.claim?.demandId ?? null;
  if (state.status === "archived") return state.archive?.demandId ?? null;
  return null;
}

/**
 * 目标 pod 已有活动 Demand 时拒绝再认领任何需求包（`pod-busy`，details 带占用的 demandId）；
 * `excluding` 让 continue 忽略自己；`podId` 为 null 时退回全局守卫。看板上的包指向的 Demand 根还在就占着
 * pod：认领着的是活动的或终态事务没做完的，归档着或撤回了的是终态事务删根之前、或续接放回之后的。
 */
export async function assertNoActiveDemand(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
  excluding: string | null = null,
  podId: string | null = null,
): Promise<void> {
  await assertNoPendingPodMutation(root, signal, excluding, podId);
  const states = (await listRequirementClaimStates(root, signal)).states;
  const checked = new Set<string>();
  for (const state of states) {
    const holder = boardHolderOf(state);
    if (holder === null || holder === excluding || checked.has(holder)) continue;
    checked.add(holder);
    if (await demandRootReservesPod(root, holder, signal, podId)) {
      fail("precondition-failed", "pod-busy", "$board", { details: { demandId: holder } });
    }
  }
}

/** 一个 Demand 在这个工作区里的位置：它所属的 pod，以及它是否既没有根也没有归档。 */
interface DemandLocation {
  readonly podId: WakeflowDurableId<"pod"> | null;
  /** 既没有活动根也没有归档：名下的生命周期日志不属于这里任何 Demand（B21）。 */
  readonly unknown: boolean;
}

/**
 * 活动根或最近归档中的 pod 身份；旧或损坏数据无法定位时为 null，守卫保持保守。
 * 活动根在而身份记录读不出时同样落到归档（open-items W19）：终态事务删根中断留下的残根不是权威，
 * 它的 Demand 属于归档清单记下的 pod。两条路上的 pod 都带品牌：身份记录由它的 Schema 证明，归档清单是手读的，
 * 由 `locateLatestDemandArchive` 在读它的地方解析一次。
 */
async function readDemandLocation(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<DemandLocation> {
  const rootPresent = await resourceExists(root, demandFinalRootRef(demandId));
  if (rootPresent) {
    const demandRoot = await openDemandOperationRoot(root, demandId);
    let podId: WakeflowDurableId<"pod"> | null;
    try {
      podId = await identityPodId(demandRoot, signal);
    } finally {
      await closeDemandOperationRoot(demandRoot);
    }
    if (podId !== null) return Object.freeze({ podId, unknown: false });
  }
  const options = signal === undefined ? {} : { signal };
  const config = await readWakeflowConfigAuthoritySnapshot(root, options);
  const ledger = await RootedDirectory.open(config.ledgerRoot, "$ledgerRoot", {
    durability: root.durability,
  });
  try {
    const archive = await locateLatestDemandArchive(ledger, demandId, signal);
    return Object.freeze({
      podId: archive?.podId ?? null,
      unknown: !rootPresent && archive === null,
    });
  } finally {
    await ledger.close();
  }
}

/** 活动根或最近归档中的 pod 身份；无法定位时返回 null（见 `readDemandLocation`）。 */
export async function readDemandPodId(
  root: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal?: AbortSignal,
): Promise<WakeflowDurableId<"pod"> | null> {
  return (await readDemandLocation(root, demandId, signal)).podId;
}

async function pendingEntries(root: RootedDirectory, ref: string, signal: AbortSignal | undefined) {
  const listing = await readStableResourceDirectoryOrNull(root, parsePortableResourcePath(ref), {
    maximumEntries: 4096,
    ...(signal === undefined ? {} : { signal }),
  });
  return listing?.entries ?? [];
}

/**
 * 目录里 foundation 自己的原子暂存文件不是发布意图（§13.161 B3-2）：活着的写者正在落一个事务，
 * 按可重试冲突让调用方稍后再来；死写者留下的暂存由下一次同目标写入回收，守卫跳过且不删除；
 * 所有者未知时仍按残留保守拒绝。
 */
function isDeadWriterStage(
  entry: Readonly<{ readonly name: string; readonly node: Readonly<PidOwnedNodeEvidence> }>,
): boolean {
  const name = entry.name;
  if (!hasDurableAtomicFileStagePrefix(name)) return false;
  let stage: Readonly<DurableAtomicFileStageAddress>;
  try {
    stage = parseDurableAtomicFileStageFileName(name);
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileStageAddressError) return false;
    throw error;
  }
  const owner = readDurableAtomicFileStageOwnerState(stage, entry.node);
  if (owner === "active") {
    fail("concurrency-conflict", "pod-lifecycle-in-flight", "$board", { retryable: true });
  }
  return owner === "inactive";
}

const DEMAND_DIRECTORY_NAME = /^demand_[0-9a-f-]+$/u;

/**
 * 一次还没收尾的创建占着的 pod：暂存根或已经改名的 Demand 根里还留着发布标记（标记带着完整的事务，
 * 认领做完才退役）。没有标记的暂存根什么都没有记下，不占 pod。
 */
async function pendingPublicationPodId(
  root: RootedDirectory,
  containerRef: string,
  name: string,
  signal: AbortSignal | undefined,
): Promise<string | null> {
  return (await pendingPublication(root, containerRef, name, signal))?.identity.podId ?? null;
}

async function pendingPublication(
  root: RootedDirectory,
  containerRef: string,
  name: string,
  signal: AbortSignal | undefined,
) {
  const id = parseWakeflowDurableIdOfKind(name, "demand");
  const markerRef = parsePortableResourcePath(
    `${containerRef}/${id}/${DEMAND_PUBLICATION_MARKER_REF}`,
  );
  const node = await publicationNodeOrNull(root, markerRef);
  if (node === null) return null;
  const stored = await readPublicationTransactionAt(root, markerRef, node, signal);
  if (stored.transaction.demandId !== id)
    fail("precondition-failed", "pod-publication-residue", "$pod");
  return stored.transaction;
}

/** 一次在最后一次改名之前被打断的创建：它的 Demand、标记记下的 pod 与它要认领的包。 */
export interface StagedDemandCreation {
  readonly demandId: WakeflowDurableId<"demand">;
  readonly podId: string;
  readonly requirementId: string;
}

/**
 * 只有暂存根的创建（1.4.12 批 E3d，H45）：暂存目录里带标记、`current/` 里还没有根的每一个，按 demandId 排序。它占着
 * 记下的 pod（与 `assertNoPendingPodMutation` 同一份标记），包在看板上仍是 pending，出口是 create 的 recover。只读。
 */
export async function listStagedDemandCreations(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<readonly Readonly<StagedDemandCreation>[]> {
  const creations: Readonly<StagedDemandCreation>[] = [];
  for (const entry of await pendingEntries(root, DEMAND_PUBLICATION_STAGES_ROOT_REF, signal)) {
    if (!DEMAND_DIRECTORY_NAME.test(entry.name)) continue;
    const pending = await pendingPublication(
      root,
      DEMAND_PUBLICATION_STAGES_ROOT_REF,
      entry.name,
      signal,
    );
    if (pending === null || (await resourceExists(root, demandFinalRootRef(pending.demandId))))
      continue;
    const { demandId, requirementId } = pending;
    creations.push(Object.freeze({ demandId, podId: pending.identity.podId, requirementId }));
  }
  return creations.sort((left, right) => left.demandId.localeCompare(right.demandId));
}

/**
 * 崩溃释放进程锁不代表业务已结清：还没收尾的创建和生命周期日志继续保留 pod 占用。日志所属的 Demand 这里
 * 既没有根也没有归档时，它不属于任何 pod，占着每一个 pod，出口是维护的 reconcile（`pod-lifecycle-residue`，
 * `details.demandId`，B21）；日志目录里外来的条目也是这个原因，不带标识。
 */
async function assertNoPendingPodMutation(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
  excluding: string | null,
  podId: string | null,
) {
  for (const containerRef of [
    DEMAND_PUBLICATION_STAGES_ROOT_REF,
    WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
  ]) {
    for (const entry of await pendingEntries(root, containerRef, signal)) {
      if (!DEMAND_DIRECTORY_NAME.test(entry.name) || entry.name === excluding) continue;
      const owner = await pendingPublicationPodId(root, containerRef, entry.name, signal);
      if (owner !== null && (podId === null || owner === podId)) {
        fail("precondition-failed", "pod-busy", "$board", { details: { demandId: entry.name } });
      }
    }
  }
  for (const entry of await pendingEntries(root, DEMAND_LIFECYCLE_JOURNALS_ROOT_REF, signal)) {
    const kind = lifecycleJournalDirectoryEntry(entry);
    if (kind.kind !== "journal") {
      if (isDeadWriterStage(entry)) continue;
      fail("precondition-failed", "pod-lifecycle-residue", "$pod");
    }
    const id = kind.demandId;
    if (id === excluding) continue;
    const location = await readDemandLocation(root, id, signal);
    if (location.unknown) {
      fail("precondition-failed", "pod-lifecycle-residue", "$pod", { details: { demandId: id } });
    }
    if (podId === null || location.podId === null || location.podId === podId) {
      fail("precondition-failed", "pod-busy", "$board", { details: { demandId: id } });
    }
  }
}
