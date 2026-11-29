import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import {
  readStableResourceDirectory,
  readStableResourceDirectoryOrNull,
  StableDirectoryReadError,
} from "../../foundation/filesystem/stable-directory-read.js";
import {
  OperationAbortedError,
  signalOptions,
  throwIfAborted,
} from "../../foundation/node/abort-signal.js";
import { deriveDurableId } from "../../kernel/ids.js";
import { demandFinalRootRef, WAKEFLOW_ACTIVE_CURRENT_ROOT_REF } from "../../kernel/layout.js";
import { DEMAND_RECOVERY_TOOLS } from "../../kernel/next-projection.js";
import { MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF } from "../evidence/managed-evidence-resource-paths.js";
import {
  type RequirementClaimState,
  readRequirementClaimState,
} from "../ledger/requirement-board.js";
import { TASK_PACKAGE_PROJECTIONS_ROOT_REF } from "../tasking/task-package-projection-paths.js";
import {
  type LocatedDemandArchiveSummary,
  locateLatestDemandArchive,
} from "./demand-archive-locator.js";
import {
  type DemandLifecycleJournalReading,
  readDemandLifecycleJournal,
} from "./demand-lifecycle-journal-reading.js";
import {
  closeDemandOperationRoot,
  openDemandOperationRoot,
} from "./demand-operation-authority-context.js";
import {
  DEMAND_EVENT_APPEND_CANDIDATES_ROOT_REF,
  DEMAND_EVENT_SOURCING_ARTIFACTS_ROOT_REF,
  DEMAND_EVENT_SOURCING_SNAPSHOTS_ROOT_REF,
  DEMAND_EVENT_SOURCING_TRANSACTIONS_ROOT_REF,
  DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
  DEMAND_EVENT_STREAM_INDEX_ROOT_REF,
} from "./event-sourcing/demand-event-sourcing-paths.js";
import { DemandEventSourcingRepository } from "./event-sourcing/demand-event-sourcing-repository.js";
import type { LoadedDemandEventSourcingRootAuthority } from "./event-sourcing/demand-event-sourcing-root-authority.js";
import { upcastDemandEventSourcingStoredEvent } from "./event-sourcing/demand-event-sourcing-upcaster.js";
import { DEMAND_PUBLICATION_MARKER_REF } from "./publication/demand-publication-paths.js";

/**
 * Wakeflow Governance / Demand：一个 Demand 停在哪一个被打断的事务上（1.4.1 段 1b），以及一个做到一半的
 * 完成、取消或续接只凭工作区怎样收场（B21）。
 *
 * 进程死在一个多步事务中途之后，盘面上留着那个事务自己的恢复记录：发布标记、受管证据的事务文件、事件
 * 追加的候选、生命周期日志。这里只读，回答"哪一类恢复接手"，不写任何东西。两处用同一个回答：生命周期
 * 命令的拒绝点名出口，status 与 verify 的下一步。（reconcile 不问这里：它只用一条更窄的规则决定跳过哪些
 * 根，见 `demand-runtime-recovery.ts`。）治理层不认识工具名之外的切片，所以回答是种类；工具名取自 kernel 的表。
 *
 * 判断按固定次序，先命中的算数：发布标记、追加候选、证据事务、生命周期。追加候选排在证据事务与生命周期
 * 之前，因为那两条 recover 都要先打开根，而根的清点在候选目录不空时一律拒绝。reconcile 收掉候选之后，再问
 * 一次就轮到下一类。读不出来的记录一律当作没有（返回 null，由调用方按原来的方式回答），只有中止会抛出。
 *
 * 生命周期一类由工作区说了算，日志只是辅助（B21，ADR-0014 补记）：终态事件的标识由 Demand、动作与修订号
 * 确定地推出，取消的原因在取消事件里，续接要用的归档与补充在续接事件里，做到一半的目录只在临时名字下，所以
 * 事件流、最近的归档与认领状态说得出每一步做到了哪里。日志能用、并且与工作区对得上时照它重放（与 1.4.4
 * 相同）；不能用、对不上或不在时按工作区收场。日志只提供两样工作区没有的东西：计划时的 verify 报告（终态
 * 事件已提交、归档还没封时，改为恢复时按完成时的那组门重新取），与续接的请求（续接事件还没写时，改为把刚
 * 放回的根退回归档）。只有 Wakeflow 之外的改动才造得出的矛盾状态不收场（`undecided`，拒绝列出看到的事实）；
 * 不属于这里任何 Demand 的日志归维护（`orphan`）。事实的读取（`readDemandLifecycleResidue`）与判定
 * （`classifyLifecycleResidue`，纯函数）分开，recover 在 pod 锁里用同一个判定决定做哪一步。
 */

export type DemandRootReading =
  | { readonly root: "absent" }
  | { readonly root: "unloadable" }
  | {
      readonly root: "loads";
      readonly lifecycle: "active" | "completed" | "cancelled";
      readonly streamRevision: number;
      readonly lastEventId: string;
      /** 源需求包在前，之后是状态里并入的 supplement 包（续接事件带来的那一个也在里面）。 */
      readonly requirementIds: readonly string[];
    };

export type DemandRecoveryRoute =
  | { readonly kind: "publication" }
  | { readonly kind: "evidence" }
  | { readonly kind: "append-candidates" }
  | {
      readonly kind: "lifecycle";
      readonly action: "complete" | "cancel" | "continue";
      /** usable：照能用的日志重放；unusable：日志不能用、对不上或不在，按工作区收场。 */
      readonly journal: "usable" | "unusable";
    };

export type DemandRecoveryReason =
  | "demand-publication"
  | "evidence-publication-pending"
  | "append-candidates-pending"
  | "lifecycle-journal-pending"
  | "lifecycle-journal-unusable";

/**
 * 归档负载里没有、恢复时补齐的空目录。continue 放回根之后逐个补建；少了其中一个的根打不开，而补建
 * 正是 continue recover 的最后一段。
 */
export const DEMAND_REBUILDABLE_DIRECTORY_REFS: readonly PortableResourcePath[] = Object.freeze([
  DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
  DEMAND_EVENT_SOURCING_SNAPSHOTS_ROOT_REF,
  DEMAND_EVENT_STREAM_INDEX_ROOT_REF,
  DEMAND_EVENT_APPEND_CANDIDATES_ROOT_REF,
  DEMAND_EVENT_SOURCING_ARTIFACTS_ROOT_REF,
  TASK_PACKAGE_PROJECTIONS_ROOT_REF,
  DEMAND_EVENT_SOURCING_TRANSACTIONS_ROOT_REF,
]);

const APPEND_CANDIDATES_MAXIMUM_ENTRIES = 4096;
const CURRENT_DIRECTORY_MAXIMUM_ENTRIES = 4096;

/**
 * 退役中的 Demand 根在 `current/` 里的名字：`.retire-<demandId>-<uuid>`（1.4.1 段 1b）。它只由
 * `retireDemandRoot` 在摘要比对（或日志授权）通过之后改名得到，所以带这个名字的目录里只剩已经归档过的
 * 字节，清掉它不需要再比对。`current/` 的每个读者都只认 `demand_` 开头的名字，看不见它。
 */
const RETIRED_ROOT_NAME =
  /^\.retire-(demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** `name` 是哪个 Demand 的退役根；不是退役根的名字返回 null。 */
export function retiredDemandRootOwner(name: string): string | null {
  return RETIRED_ROOT_NAME.exec(name)?.[1] ?? null;
}

/**
 * 放回活动根用的候选树在 `current/` 里的名字：`.restore-<demandId>-<uuid>`（`restoreDemandRoot` 自己起的）。
 * 候选树建到一半进程死了，它就留在那里；下一次放回另建一棵。
 */
const RESTORE_CANDIDATE_NAME =
  /^\.restore-(demand_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

/** `name` 是哪个 Demand 的恢复候选树；不是的名字返回 null。 */
export function restoreCandidateOwner(name: string): string | null {
  return RESTORE_CANDIDATE_NAME.exec(name)?.[1] ?? null;
}

/**
 * `current/` 里带临时名字（退役根、恢复候选树）的目录属于哪些 Demand（B21）：终态事务删根、续接放回做到
 * 一半而日志不在时，这是唯一留下的痕迹。`current/` 不在是空集；读的失败照常抛出。
 */
export async function temporaryDemandRootOwners(
  workspaceRoot: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<ReadonlySet<string>> {
  const listing = await readStableResourceDirectoryOrNull(
    workspaceRoot,
    WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
    { maximumEntries: CURRENT_DIRECTORY_MAXIMUM_ENTRIES, ...signalOptions(signal) },
  );
  const owners = new Set<string>();
  for (const entry of listing?.entries ?? []) {
    if (entry.node.kind !== "directory") continue;
    const owner = retiredDemandRootOwner(entry.name) ?? restoreCandidateOwner(entry.name);
    if (owner !== null) owners.add(owner);
  }
  return owners;
}

export type LifecycleAction = "complete" | "cancel" | "continue" | "record-decision";

export interface LifecycleIds {
  readonly eventId: WakeflowDurableId<"demand-event">;
  readonly commitId: WakeflowDurableId<"demand-event-commit">;
}

/**
 * 生命周期事件的标识由 Demand、动作与期望修订号派生：同一前置状态上的重试命中同一提交，恢复也凭它认出
 * 流里的终态事件与续接事件是不是这份代码写的。
 */
export function deriveLifecycleIds(
  demandId: string,
  action: LifecycleAction,
  expectedStreamRevision: number,
): LifecycleIds {
  const revision = String(expectedStreamRevision);
  return Object.freeze({
    eventId: deriveDurableId("demand-event", `lifecycle-${action}`, demandId, revision),
    commitId: deriveDurableId("demand-event-commit", `lifecycle-${action}`, demandId, revision),
  });
}

/** 接手这条恢复路径的公共工具。 */
export function demandRecoveryTool(route: Readonly<DemandRecoveryRoute>): WakeflowToolName {
  return route.kind === "lifecycle"
    ? DEMAND_RECOVERY_TOOLS[route.action]
    : DEMAND_RECOVERY_TOOLS[route.kind];
}

/** 这条恢复路径对应的拒绝原因；status 与 verify 把它放进 blockers。 */
export function demandRecoveryReason(route: Readonly<DemandRecoveryRoute>): DemandRecoveryReason {
  if (route.kind === "publication") return "demand-publication";
  if (route.kind === "evidence") return "evidence-publication-pending";
  if (route.kind === "append-candidates") return "append-candidates-pending";
  return route.journal === "usable" ? "lifecycle-journal-pending" : "lifecycle-journal-unusable";
}

/** 能打开的根在恢复判定里的读法：生命周期、修订号、最后一个事件与这个 Demand 的需求包。 */
export function demandRootReadingOf(
  loaded: Readonly<LoadedDemandEventSourcingRootAuthority>,
): DemandRootReading {
  const state = loaded.aggregate.state;
  return Object.freeze({
    root: "loads",
    lifecycle: state.lifecycle,
    streamRevision: loaded.aggregate.streamRevision,
    lastEventId: loaded.aggregate.lastEvent.eventId,
    requirementIds: Object.freeze([
      loaded.identity.source.requirementId,
      ...(state.supplements ?? []).map((supplement) => supplement.requirementId),
    ]),
  });
}

// ---- 生命周期：事实 ---------------------------------------------------------

export type LifecycleJournalFact =
  | { readonly status: "absent" }
  | { readonly status: "unusable" }
  /** 名字下不是一个能读完的普通文件：没有哪一步会碰它。 */
  | { readonly status: "not-a-file" }
  | {
      readonly status: "usable";
      readonly action: "complete" | "cancel" | "continue";
      /** 计划里的事件标识。 */
      readonly eventId: string;
      readonly expectedStreamRevision: number;
      /** 续接计划要放回的归档的清单摘要；终态计划为 null。 */
      readonly archiveManifestDigest: string | null;
    };

export type LifecycleRootFact =
  /** `temporaryTrees`：`current/` 里还有这个 Demand 的退役根或恢复候选树。 */
  | { readonly status: "absent"; readonly temporaryTrees: boolean }
  /** `rebuildableMissing`：根里只是少了可重建的空目录（续接放回之后还没补齐）。 */
  | { readonly status: "unloadable"; readonly rebuildableMissing: boolean }
  | {
      readonly status: "loads";
      readonly lifecycle: "active" | "completed" | "cancelled";
      readonly streamRevision: number;
      readonly lastEventId: string;
    };

export interface LifecycleArchiveFact {
  readonly outcome: "completed" | "cancelled";
  readonly terminalEventId: string;
  readonly terminalStreamRevision: number;
  readonly manifestDigest: string;
}

/** 一个需求包在看板上的现状；`holder` 是认领、归档或撤回它的 Demand。 */
export interface LifecycleClaimFact {
  readonly requirementId: string;
  readonly status: RequirementClaimState["status"] | "unknown";
  readonly holder: string | null;
}

/** 从最近的归档续接时写下的续接事件：它放回的归档，与这一次并入的 supplement 包。 */
export interface LifecycleContinuationFact {
  readonly archiveManifestDigest: string;
  readonly supplementRequirementId: string | null;
}

export interface LifecycleResidueFacts {
  readonly demandId: string;
  readonly journal: LifecycleJournalFact;
  readonly root: LifecycleRootFact;
  readonly archive: LifecycleArchiveFact | null;
  /** 源需求包在前；根打不开或不在时只有最近归档记下的源需求包（没有归档时为空）。 */
  readonly claims: readonly LifecycleClaimFact[];
  /** 根是 active、最近的归档在它之前时，按派生标识找到的续接事件；不找或找不到为 null。 */
  readonly continuation: LifecycleContinuationFact | null;
}

/** 读出的事实，连同读到的日志本身（recover 重放要它，写者与删除要它读到的那份文件）。 */
export interface DemandLifecycleResidueReading {
  readonly facts: Readonly<LifecycleResidueFacts>;
  readonly journal: DemandLifecycleJournalReading;
}

/** 节点种类；不在为 null，看不清为 "unreadable"。 */
async function nodeKind(
  workspaceRoot: RootedDirectory,
  ref: PortableResourcePath,
): Promise<string | null> {
  try {
    return (await workspaceRoot.inspectResourceOrNull(ref, "$demandRoot"))?.node.kind ?? null;
  } catch {
    return "unreadable";
  }
}

function inDemandRoot(
  demandId: WakeflowDurableId<"demand">,
  ref: PortableResourcePath,
): PortableResourcePath {
  return parsePortableResourcePath(`${demandFinalRootRef(demandId)}/${ref}`, "$demandRoot");
}

async function hasAppendCandidates(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<boolean> {
  try {
    const listing = await readStableResourceDirectory(
      workspaceRoot,
      inDemandRoot(demandId, DEMAND_EVENT_APPEND_CANDIDATES_ROOT_REF),
      { maximumEntries: APPEND_CANDIDATES_MAXIMUM_ENTRIES, ...signalOptions(signal) },
    );
    return listing.entries.length > 0;
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
    return error instanceof StableDirectoryReadError && error.reason === "too-many-entries";
  }
}

async function rebuildableDirectoryMissing(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
): Promise<boolean> {
  for (const directory of DEMAND_REBUILDABLE_DIRECTORY_REFS) {
    if ((await nodeKind(workspaceRoot, inDemandRoot(demandId, directory))) === null) return true;
  }
  return false;
}

function journalFact(reading: DemandLifecycleJournalReading): LifecycleJournalFact {
  if (reading.status === "absent") return Object.freeze({ status: "absent" });
  if (reading.status === "unusable") {
    return Object.freeze({ status: reading.stored === null ? "not-a-file" : "unusable" });
  }
  const plan = reading.journal.plan;
  return Object.freeze({
    status: "usable",
    action: plan.action,
    eventId: plan.eventId,
    expectedStreamRevision: plan.expectedStreamRevision,
    archiveManifestDigest: plan.action === "continue" ? plan.archiveManifestDigest : null,
  });
}

function archiveFact(
  archive: Readonly<LocatedDemandArchiveSummary> | null,
): LifecycleArchiveFact | null {
  if (archive === null) return null;
  return Object.freeze({
    outcome: archive.outcome,
    terminalEventId: archive.terminalEvent.eventId,
    terminalStreamRevision: archive.terminalEvent.streamRevision,
    manifestDigest: archive.manifestDigest,
  });
}

async function claimFact(
  workspaceRoot: RootedDirectory,
  requirementId: string,
  signal: AbortSignal | undefined,
): Promise<LifecycleClaimFact> {
  const source = await readRequirementClaimState(workspaceRoot, requirementId, signal);
  if (source === null) return Object.freeze({ requirementId, status: "unknown", holder: null });
  const state = source.state;
  const holder =
    state.status === "archived"
      ? (state.archive?.demandId ?? null)
      : state.status === "claimed" || state.status === "withdrawn"
        ? (state.claim?.demandId ?? null)
        : null;
  return Object.freeze({ requirementId, status: state.status, holder });
}

/**
 * 从最近的归档（终态修订号 `archivedRevision`）续接时写下的续接事件：标识按派生规则找；不在、不是续接
 * 事件或解不开都是 null（那就不是这份代码从那份归档续接的）。读提交与打开根的失败照常抛出。
 */
async function readContinuation(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  archivedRevision: number,
  signal: AbortSignal | undefined,
): Promise<LifecycleContinuationFact | null> {
  const demandRoot = await openDemandOperationRoot(workspaceRoot, demandId);
  try {
    const commit = await new DemandEventSourcingRepository(demandRoot).findCommitById(
      deriveLifecycleIds(demandId, "continue", archivedRevision).commitId,
      signalOptions(signal),
    );
    if (commit === null) return null;
    let event: ReturnType<typeof upcastDemandEventSourcingStoredEvent>;
    try {
      event = upcastDemandEventSourcingStoredEvent(commit.events[0]);
    } catch (error: unknown) {
      if (error instanceof ModuleError) return null;
      throw error;
    }
    if (event.eventType !== "lifecycle.demand-continued") return null;
    return Object.freeze({
      archiveManifestDigest: event.data.continuation.archiveManifestDigest,
      supplementRequirementId: event.data.continuation.supplement?.requirementId ?? null,
    });
  } finally {
    await closeDemandOperationRoot(demandRoot);
  }
}

function rootFact(
  reading: Readonly<DemandRootReading>,
  rebuildableMissing: boolean,
  temporaryTrees: boolean,
) {
  if (reading.root === "absent")
    return Object.freeze({ status: "absent", temporaryTrees } as const);
  if (reading.root === "unloadable") {
    return Object.freeze({ status: "unloadable", rebuildableMissing } as const);
  }
  return Object.freeze({
    status: "loads",
    lifecycle: reading.lifecycle,
    streamRevision: reading.streamRevision,
    lastEventId: reading.lastEventId,
  } as const);
}

/**
 * 读出判定一个 Demand 的生命周期收场要的事实：日志、根（根不在时连同 `current/` 里它的临时名字目录）、
 * 最近的归档、这个 Demand 的需求包，以及根是 active 而最近的归档在它之前时的续接事件。读的失败照常抛出
 * （日志的读失败是基础层的错误，其余各读者自己翻译），只有调用方知道怎样回答。
 */
export async function readDemandLifecycleResidue(
  workspaceRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  reading: Readonly<DemandRootReading>,
  signal: AbortSignal | undefined,
): Promise<DemandLifecycleResidueReading> {
  const journal = await readDemandLifecycleJournal(workspaceRoot, demandId, signal);
  const temporaryTrees =
    reading.root === "absent" &&
    (await temporaryDemandRootOwners(workspaceRoot, signal)).has(demandId);
  const archive = await locateLatestDemandArchive(ledgerRoot, demandId, signal);
  const requirementIds =
    reading.root === "loads"
      ? reading.requirementIds
      : archive === null || archive.requirementId === null
        ? []
        : [archive.requirementId];
  const claims: LifecycleClaimFact[] = [];
  for (const requirementId of requirementIds) {
    claims.push(await claimFact(workspaceRoot, requirementId, signal));
  }
  const continuation =
    reading.root === "loads" &&
    reading.lifecycle === "active" &&
    archive !== null &&
    archive.outcome === "completed" &&
    archive.terminalEvent.streamRevision < reading.streamRevision
      ? await readContinuation(
          workspaceRoot,
          demandId,
          archive.terminalEvent.streamRevision,
          signal,
        )
      : null;
  const rebuildableMissing =
    reading.root === "unloadable" && (await rebuildableDirectoryMissing(workspaceRoot, demandId));
  return Object.freeze({
    facts: Object.freeze({
      demandId,
      journal: journalFact(journal),
      root: rootFact(reading, rebuildableMissing, temporaryTrees),
      archive: archiveFact(archive),
      claims: Object.freeze(claims),
      continuation,
    }),
    journal,
  });
}

// ---- 生命周期：判定 ---------------------------------------------------------

/** 工作区说不出怎样收场时拒绝列出的事实（`lifecycle-state-undecided` 的 `details`）。 */
export interface LifecycleUndecidedDetails {
  readonly root: "absent" | "unloadable" | "active" | "completed" | "cancelled";
  readonly archive: "none" | "completed" | "cancelled" | "unbound";
  readonly claim:
    | "claimed"
    | "archived"
    | "withdrawn"
    | "pending"
    | "parked"
    | "other-demand"
    | "unknown";
  readonly journal: "absent" | "file" | "not-a-file";
}

/**
 * 一个 Demand 的生命周期收场：
 * - `none`：没有要恢复的（终态事件没有提交的旧日志、续接已收尾的旧日志、正常的归档状态）；
 * - `replay`：日志能用并且与工作区对得上，照它重放；`routed` 为 false 只有一种——终态事件还没提交的
 *   计划（根仍是 active）：recover 照旧可以重放它，但 status 不点名；
 * - `finish-terminal`：终态事件已提交，按工作区做完（`sealed`：绑定这个终态事件的归档已封）；
 * - `settle-absent`：根已退役、最近的归档在：这个操作已经收尾。`residue` 为 true 时还留着日志或退役、
 *   放回到一半的目录（认领已按归档的结局到位才是这样），收尾清掉它们，status 点名；为 false 时是正常的
 *   归档状态，不点名，recover 照 1.4.4 从归档读回回执；
 * - `undo-continue`：续接放回了根、续接事件还没写，日志又不能用：把根退回归档；
 * - `finish-continue`：续接事件已写，认领还没全回来；
 * - `orphan`：日志所属的 Demand 这里既没有根也没有归档；
 * - `undecided`：只有 Wakeflow 之外的改动才造得出的矛盾状态。
 */
export type LifecycleResidue =
  | { readonly kind: "none" }
  | { readonly kind: "orphan" }
  | { readonly kind: "undecided"; readonly details: LifecycleUndecidedDetails }
  | {
      readonly kind: "replay";
      readonly action: "complete" | "cancel" | "continue";
      readonly routed: boolean;
    }
  | {
      readonly kind: "finish-terminal";
      readonly action: "complete" | "cancel";
      readonly sealed: boolean;
    }
  | {
      readonly kind: "settle-absent";
      readonly action: "complete" | "cancel";
      readonly residue: boolean;
    }
  | { readonly kind: "undo-continue" }
  | { readonly kind: "finish-continue" };

const NONE: LifecycleResidue = Object.freeze({ kind: "none" });
const ORPHAN: LifecycleResidue = Object.freeze({ kind: "orphan" });
const UNDO_CONTINUE: LifecycleResidue = Object.freeze({ kind: "undo-continue" });
const FINISH_CONTINUE: LifecycleResidue = Object.freeze({ kind: "finish-continue" });
const UNKNOWN_CLAIM: LifecycleClaimFact = Object.freeze({
  requirementId: "",
  status: "unknown",
  holder: null,
});

type UsableJournalFact = Extract<LifecycleJournalFact, { readonly status: "usable" }>;

function replay(action: UsableJournalFact["action"], routed: boolean): LifecycleResidue {
  return Object.freeze({ kind: "replay", action, routed });
}

function actionOf(outcome: "completed" | "cancelled"): "complete" | "cancel" {
  return outcome === "completed" ? "complete" : "cancel";
}

function held(claim: LifecycleClaimFact, status: "claimed" | "archived", demandId: string) {
  return claim.status === status && claim.holder === demandId;
}

/** 认领已经按归档的结局到位：完成是由本 Demand 归档，取消是由本 Demand 撤回。 */
function settledAs(
  claim: LifecycleClaimFact,
  outcome: "completed" | "cancelled",
  demandId: string,
): boolean {
  return outcome === "completed"
    ? held(claim, "archived", demandId)
    : claim.status === "withdrawn" && claim.holder === demandId;
}

/** 能用的日志与最近的归档对得上：终态计划的事件就是归档的终态事件，续接计划放回的就是这份归档。 */
function boundToArchive(journal: UsableJournalFact, archive: LifecycleArchiveFact): boolean {
  if (journal.action === "continue")
    return journal.archiveManifestDigest === archive.manifestDigest;
  return (
    journal.eventId === archive.terminalEventId && actionOf(archive.outcome) === journal.action
  );
}

function claimDetail(
  claim: LifecycleClaimFact,
  demandId: string,
): LifecycleUndecidedDetails["claim"] {
  if (claim.status === "unknown") return "unknown";
  if (claim.status === "pending" || claim.status === "parked") return claim.status;
  return claim.holder === demandId ? claim.status : "other-demand";
}

function undecided(facts: Readonly<LifecycleResidueFacts>): LifecycleResidue {
  const { root, archive, journal } = facts;
  let archiveDetail: LifecycleUndecidedDetails["archive"] =
    archive === null ? "none" : archive.outcome;
  if (archive !== null && root.status === "loads") {
    const bound =
      root.lifecycle === "active"
        ? facts.continuation?.archiveManifestDigest === archive.manifestDigest
        : archive.terminalEventId === root.lastEventId;
    if (!bound) archiveDetail = "unbound";
  }
  return Object.freeze({
    kind: "undecided",
    details: Object.freeze({
      root: root.status === "loads" ? root.lifecycle : root.status,
      archive: archiveDetail,
      claim: claimDetail(facts.claims[0] ?? UNKNOWN_CLAIM, facts.demandId),
      journal:
        journal.status === "absent"
          ? "absent"
          : journal.status === "not-a-file"
            ? "not-a-file"
            : "file",
    }),
  });
}

function classifyAbsentRoot(
  facts: Readonly<LifecycleResidueFacts>,
  temporaryTrees: boolean,
): LifecycleResidue {
  const { archive, journal, demandId } = facts;
  if (archive === null) return journal.status === "absent" ? NONE : ORPHAN;
  if (journal.status === "usable" && boundToArchive(journal, archive)) {
    return replay(journal.action, true);
  }
  const action = actionOf(archive.outcome);
  // 日志与临时名字的目录都不在：正常的归档状态，什么都不用清（认领怎样都不在这里判，与 1.4.4 相同）。
  if (journal.status === "absent" && !temporaryTrees) {
    return Object.freeze({ kind: "settle-absent", action, residue: false });
  }
  if (!settledAs(facts.claims[0] ?? UNKNOWN_CLAIM, archive.outcome, demandId)) {
    return undecided(facts);
  }
  return Object.freeze({ kind: "settle-absent", action, residue: true });
}

function classifyUnloadableRoot(
  facts: Readonly<LifecycleResidueFacts>,
  rebuildableMissing: boolean,
): LifecycleResidue {
  const { archive, journal, demandId } = facts;
  // 能用的终态日志、绑定它的归档已封：根里剩下的是 1.4.0 删根中断的残根，照日志重放（W19）。
  if (
    journal.status === "usable" &&
    journal.action !== "continue" &&
    archive !== null &&
    boundToArchive(journal, archive)
  ) {
    return replay(journal.action, true);
  }
  if (!rebuildableMissing) return undecided(facts);
  if (
    journal.status === "usable" &&
    journal.action === "continue" &&
    archive !== null &&
    boundToArchive(journal, archive)
  ) {
    return replay("continue", true);
  }
  if (
    archive?.outcome !== "completed" ||
    !held(facts.claims[0] ?? UNKNOWN_CLAIM, "archived", demandId)
  ) {
    return undecided(facts);
  }
  return UNDO_CONTINUE;
}

/** 能用的日志与终态的根对得上：终态计划的事件就是根上的终态事件，续接计划放回的就是绑定它的归档。 */
function journalBoundToTerminalRoot(
  journal: LifecycleJournalFact,
  root: Extract<LifecycleRootFact, { readonly status: "loads" }>,
  action: "complete" | "cancel",
  archive: LifecycleArchiveFact | null,
): UsableJournalFact | null {
  if (journal.status !== "usable") return null;
  const bound =
    journal.action === "continue"
      ? archive !== null && journal.archiveManifestDigest === archive.manifestDigest
      : journal.action === action && journal.eventId === root.lastEventId;
  return bound ? journal : null;
}

/**
 * 绑定这个终态事件的归档已封（续接放回了根、事件还没写，也是这个样子：两者做的是同一件事）：认领只能是
 * 还由本 Demand 认领着，或已经按结局到位。
 */
function classifySealedTerminalRoot(
  facts: Readonly<LifecycleResidueFacts>,
  root: Extract<LifecycleRootFact, { readonly status: "loads" }>,
  outcome: "completed" | "cancelled",
  archive: LifecycleArchiveFact,
): LifecycleResidue {
  const action = actionOf(outcome);
  if (archive.outcome !== outcome) return undecided(facts);
  const bound = journalBoundToTerminalRoot(facts.journal, root, action, archive);
  if (bound !== null) return replay(bound.action, true);
  const reachable = facts.claims.every(
    (claim) => held(claim, "claimed", facts.demandId) || settledAs(claim, outcome, facts.demandId),
  );
  return reachable
    ? Object.freeze({ kind: "finish-terminal", action, sealed: true })
    : undecided(facts);
}

function classifyTerminalRoot(
  facts: Readonly<LifecycleResidueFacts>,
  root: Extract<LifecycleRootFact, { readonly status: "loads" }>,
  outcome: "completed" | "cancelled",
): LifecycleResidue {
  const { archive, demandId } = facts;
  const action = actionOf(outcome);
  if (archive !== null && archive.terminalEventId === root.lastEventId) {
    return classifySealedTerminalRoot(facts, root, outcome, archive);
  }
  // 名字是这个修订号的归档只能由这一次封档写下：它在而不绑定这个终态事件，是外来的；终态事件的标识
  // 不是派生的那一个，也不是这份代码写的。
  const foreignArchive = archive !== null && archive.terminalStreamRevision >= root.streamRevision;
  const derivedEvent = deriveLifecycleIds(demandId, action, root.streamRevision - 1).eventId;
  if (foreignArchive || root.lastEventId !== derivedEvent) return undecided(facts);
  if (journalBoundToTerminalRoot(facts.journal, root, action, null) !== null) {
    return replay(action, true);
  }
  // 归档没封之前认领一个都还没动。
  if (!facts.claims.every((claim) => held(claim, "claimed", demandId))) return undecided(facts);
  return Object.freeze({ kind: "finish-terminal", action, sealed: false });
}

/**
 * 根是 active、所有认领都由它持有时，一份能用的终态日志只是终态事件还没提交的计划：recover 照 1.4.4 重放它
 * （流已经前进时由追加答 `stream-advanced`），status 不点名。
 */
function staleTerminalPlan(journal: LifecycleJournalFact): LifecycleResidue {
  return journal.status === "usable" && journal.action !== "continue"
    ? replay(journal.action, false)
    : NONE;
}

/**
 * 续接事件已写之后各个包的样子：都由本 Demand 认领着是 `reclaimed`；还有包由它归档着、或这一次并入的
 * supplement 包还 pending 是 `pending`；别的样子是外来的。
 */
function continuationClaims(
  facts: Readonly<LifecycleResidueFacts>,
  continuation: LifecycleContinuationFact,
): "reclaimed" | "pending" | "foreign" {
  let reclaimed = true;
  for (const claim of facts.claims) {
    if (held(claim, "claimed", facts.demandId)) continue;
    reclaimed = false;
    const expected =
      held(claim, "archived", facts.demandId) ||
      (claim.status === "pending" && claim.requirementId === continuation.supplementRequirementId);
    if (!expected) return "foreign";
  }
  return reclaimed ? "reclaimed" : "pending";
}

function classifyActiveRoot(facts: Readonly<LifecycleResidueFacts>): LifecycleResidue {
  const { archive, journal, demandId, continuation } = facts;
  if (
    archive === null ||
    continuation === null ||
    continuation.archiveManifestDigest !== archive.manifestDigest
  ) {
    // 包由本 Demand 归档着、根却是 active，又找不到从最近归档续接的事件：外来的。
    if (archive !== null && facts.claims.some((claim) => held(claim, "archived", demandId))) {
      return undecided(facts);
    }
    return staleTerminalPlan(journal);
  }
  if (
    journal.status === "usable" &&
    journal.action === "continue" &&
    journal.archiveManifestDigest === archive.manifestDigest
  ) {
    return replay("continue", true);
  }
  const claims = continuationClaims(facts, continuation);
  if (claims === "foreign") return undecided(facts);
  return claims === "reclaimed" ? staleTerminalPlan(journal) : FINISH_CONTINUE;
}

/** 按读出的事实判定怎样收场；纯函数，不读文件。 */
export function classifyLifecycleResidue(facts: Readonly<LifecycleResidueFacts>): LifecycleResidue {
  if (facts.journal.status === "not-a-file") return undecided(facts);
  const root = facts.root;
  if (root.status === "absent") return classifyAbsentRoot(facts, root.temporaryTrees);
  if (root.status === "unloadable") return classifyUnloadableRoot(facts, root.rebuildableMissing);
  if (root.lifecycle === "active") return classifyActiveRoot(facts);
  return classifyTerminalRoot(facts, root, root.lifecycle);
}

/** 接手这个收场的工具对应的动作；没有要接手的为 null。续接事件还没写时的退回归档由 complete 接手。 */
export function lifecycleResidueAction(
  residue: LifecycleResidue,
): "complete" | "cancel" | "continue" | null {
  switch (residue.kind) {
    case "replay":
    case "finish-terminal":
    case "settle-absent":
      return residue.action;
    case "undo-continue":
      return "complete";
    case "finish-continue":
      return "continue";
    default:
      return null;
  }
}

/**
 * status 与拒绝点名的出口：不点名的（没有要恢复的、正常的归档状态、外来的、无主的、终态事件还没提交的
 * 计划）为 null。
 */
export function lifecycleResidueRoute(
  residue: LifecycleResidue,
): Readonly<DemandRecoveryRoute> | null {
  if (residue.kind === "replay" && !residue.routed) return null;
  if (residue.kind === "settle-absent" && !residue.residue) return null;
  const action = lifecycleResidueAction(residue);
  if (action === null) return null;
  return Object.freeze({
    kind: "lifecycle",
    action,
    journal: residue.kind === "replay" ? "usable" : "unusable",
  });
}

async function lifecycleRoute(
  workspaceRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  reading: Readonly<DemandRootReading>,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandRecoveryRoute> | null> {
  let residue: LifecycleResidue;
  try {
    const { facts } = await readDemandLifecycleResidue(
      workspaceRoot,
      ledgerRoot,
      demandId,
      reading,
      signal,
    );
    residue = classifyLifecycleResidue(facts);
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError) throw error;
    return null;
  }
  return lifecycleResidueRoute(residue);
}

/**
 * 根里的三种恢复记录（发布标记、追加候选、证据事务）点出的出口；没有为 null。生命周期的 recover 在判定
 * 之前先问它：这三种排在生命周期之前，有它们时生命周期的判定无从谈起（根打不开或正被别的事务占着）。
 */
export async function inspectDemandRecordRoute(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  reading: Readonly<DemandRootReading>,
  options: Readonly<{ readonly signal?: AbortSignal }> = {},
): Promise<Readonly<DemandRecoveryRoute> | null> {
  throwIfAborted(options.signal);
  if (reading.root !== "absent") {
    if (
      (await nodeKind(workspaceRoot, inDemandRoot(demandId, DEMAND_PUBLICATION_MARKER_REF))) ===
      "file"
    ) {
      return Object.freeze({ kind: "publication" } as const);
    }
  }
  if (
    reading.root === "unloadable" &&
    (await hasAppendCandidates(workspaceRoot, demandId, options.signal))
  ) {
    return Object.freeze({ kind: "append-candidates" } as const);
  }
  if (reading.root !== "absent") {
    const evidence = inDemandRoot(demandId, MANAGED_EVIDENCE_PUBLICATION_TRANSACTION_REF);
    if ((await nodeKind(workspaceRoot, evidence)) === "file") {
      return Object.freeze({ kind: "evidence" } as const);
    }
  }
  return null;
}

/** 这个 Demand 停在哪一个被打断的事务上；没有就是 null。只读。 */
export async function inspectDemandRecoveryRoute(
  workspaceRoot: RootedDirectory,
  ledgerRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  reading: Readonly<DemandRootReading>,
  options: Readonly<{ readonly signal?: AbortSignal }> = {},
): Promise<Readonly<DemandRecoveryRoute> | null> {
  return (
    (await inspectDemandRecordRoute(workspaceRoot, demandId, reading, options)) ??
    lifecycleRoute(workspaceRoot, ledgerRoot, demandId, reading, options.signal)
  );
}
