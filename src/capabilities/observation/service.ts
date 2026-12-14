import path from "node:path";

import type { WakeflowConfigWindow } from "../../configuration/wakeflow-config.js";
import {
  callerControllerPodId,
  readWakeflowConfigAuthoritySnapshot,
  WAKEFLOW_CONFIG_FILE_REF,
  WAKEFLOW_DETACHED_CONFIG_FILE_REF,
  type WakeflowConfigAuthoritySnapshot,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import {
  closeWakeflowWorkspaceAuthority,
  openWakeflowWorkspaceAuthority,
} from "../../configuration/wakeflow-workspace-authority.js";
import {
  parseWakeflowDurableIdOfKindOrNull,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { WakeflowToolName } from "../../contracts/vocabulary/wakeflow-tool-names.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { readStableResourceDirectoryOrNull } from "../../foundation/filesystem/stable-directory-read.js";
import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import {
  type DemandRootReading,
  demandRecoveryReason,
  demandRecoveryTool,
  demandRootReadingOf,
  inspectDemandRecoveryRoute,
  temporaryDemandRootOwners,
} from "../../governance/demand/demand-interruption.js";
import type { WorkClaim } from "../../governance/delivery/work-claims.js";
import { lifecycleJournalDirectoryEntry } from "../../governance/demand/demand-lifecycle-journal-reading.js";
import {
  closeDemandOperationRoot,
  openDemandOperationRoot,
} from "../../governance/demand/demand-operation-authority-context.js";
import {
  demandWindowIds,
  evaluateVerifyGates,
  type VerifyReport,
} from "../../governance/demand/demand-verify-gates.js";
import { DemandEventSourcingRepository } from "../../governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  listStagedDemandCreations,
  type StagedDemandCreation,
} from "../../governance/demand/publication/demand-active-guard.js";
import { loadDemandEventSourcingRootAuthority } from "../../governance/demand/event-sourcing/demand-event-sourcing-root-authority.js";
import { inspectLedgerAuthorityLayout } from "../../governance/ledger/ledger-authority-layout.js";
import { LedgerAuthorityStore } from "../../governance/ledger/ledger-authority-store.js";
import {
  observeProjectionTargets,
  unmergedAcceptedFacts,
} from "../../application/observation/active-projection-facts.js";
import {
  describeDemandArchive,
  locateLatestDemandArchive,
} from "../../governance/demand/demand-archive-locator.js";
import {
  deriveOverallStatus,
  type ObservationHost,
  type ObservedDemand,
  type ObservedDomain,
  type ObservedPod,
  observeWorkspace,
  orphanWorkClaims,
  releasableOrphanWorkClaims,
  type WorkspaceObservation,
  type WorkspaceOverallStatus,
} from "../../application/observation/workspace-observation.js";
import {
  type EarlierBindingDelivery,
  earlierBindingDeliveryOfAggregate,
  observeWindowDelivery,
} from "../../application/observation/window-delivery-facts.js";
import {
  assembleWindowFacts,
  NO_WINDOW_TRANSPORT_FACTS,
  type WindowCheckoutSource,
  type WindowTransportFacts,
  windowCheckoutFacts,
} from "../../application/observation/window-facts.js";
import {
  judgeWindow,
  type WindowFacts,
  type WindowVerdict,
} from "../../application/observation/window-judgment.js";
import {
  deriveWindowRuntime,
  type WindowRuntimeView,
} from "../../application/observation/window-runtime.js";
import { NO_WINDOW_SESSION_FACTS } from "../../application/observation/window-session-facts.js";
import {
  ACTIVE_PROJECTION_MODE_DRIFT,
  type ActiveProjectionTargetInspection,
} from "../../workspace/active-projection/active-projection.js";
import type { ReadToolSpec } from "../../application/command/tool-definition.js";
import type { CommandExecution } from "../../kernel/command-shell.js";
import { fail } from "../../kernel/error.js";
import { DEMAND_LIFECYCLE_JOURNALS_ROOT_REF } from "../../kernel/layout.js";
import {
  DEMAND_RECOVERY_FRONTIER,
  NO_NEXT,
  nextAt,
  type NextProjection,
} from "../../kernel/next-projection.js";
import { podNext } from "../../governance/pod/pod-state.js";
import type { WorktreeCheckoutObservation } from "../../governance/pod/pod-worktree-receipts.js";
import { worktreeDisposalGuidance } from "../../governance/pod/worktree-disposal.js";
import {
  type RequirementClaimState,
  type RequirementWithdrawalCause,
  readRequirementClaimState,
  requirementWithdrawalCause,
  supplementAttachTarget,
} from "../../governance/ledger/requirement-board.js";
import { newestWakeflowArtifactVersion } from "../../kernel/wakeflow-artifact-identity.js";
import {
  resolveWakeflowHostViews,
  type WakeflowHostRuntime,
} from "../../workspace/host/wakeflow-host.js";
import { peekWakeflowMaintenanceIntentWriter } from "../../workspace/maintenance/wakeflow-maintenance-execution-intent-store.js";
import {
  inspectWakeflowPrivateModes,
  wakeflowPrivateModeAreas,
} from "../../workspace/maintenance/wakeflow-private-mode-census.js";
import { previewWakeflowStaticMaterialization } from "../../workspace/maintenance/wakeflow-static-materialization-preview.js";
import {
  inspectWakeflowWorkspaceCoreLayout,
  type WakeflowWorkspaceCoreLayoutInspection,
  WakeflowWorkspaceCoreLayoutInspectionError,
} from "../../workspace/maintenance/wakeflow-workspace-core-layout-inspection.js";
import { isWakeflowWindowCarriedSessionValueName } from "../../workspace/wakeflow-window-session-values.js";
import type { WakeflowWindowHostBindingLaunch } from "../../workspace/window-runtime/wakeflow-window-host-binding.js";
import {
  compileWakeflowWindowLaunchIntents,
  computeWakeflowWindowLaunchExecutionDigest,
} from "../../workspace/window-runtime/wakeflow-window-launch-intent.js";
import {
  STATUS_CONTRACT,
  type StatusRequest,
  VERIFY_CONTRACT,
  type VerifyRequest,
  WAKEFLOW_OBSERVATION_PUBLIC_SCHEMA_VERSION,
} from "./contract.js";
import {
  capStatusList,
  controllerLaunchWindows,
  controllerRestartWindows,
  DETACHED_WORKSPACE_NEXT,
  type DemandRecoveryAction,
  demandRouteNext,
  deriveNextActions,
  deriveServerRuntime,
  deriveWorkspaceGates,
  detachedWorkspaceGates,
  hostAssetsNeedRepair,
  callerNextFromActions,
  type NextActionInput,
  type PodLifecycleStep,
  projectionFreshness,
  STATUS_LIST_MAXIMUMS,
  summarizeGates,
  type VerifyGateStatus,
  verifyNext,
  type WindowRouteInput,
  withGateRepairs,
  type WorkspaceGateFacts,
} from "./decide.js";

/**
 * Wakeflow Capabilities / Observation：两个读工具的执行器（gate-log §13.94 D1、D3、D4）。
 *
 * 打开上下文时就完成一次观察（绑定句柄、hook 会话、worktree 路径由此进入脱敏边界）；主体只把
 * 观察记录压成公共投影。status 与 verify 各自观察一次，不设跨调用令牌。verify 另做工作区级
 * 加读（配置复读、本地布局、ledger 布局、每个活动 Demand 的门），仍然零写。
 */

/**
 * 维护协议的状态（§13.129，旧实现的 maintenance 域与 maintenance-gate 门）：与维护工具的预览
 * 同一份核心布局检查——`idle` 才没有事情要做，`busy` 是另一次维护正在进行，`recovery-required`
 * 是一次被打断的 apply 留下了事务残留（intent 或失活的锁），`conflict` 是锁不安全，
 * `absent` / `bootstrap-prefix` 是协议根尚未建好。verify 的 local-layout 门经预览已经报它
 * （`maintenance-protocol-<状态>`）；status 在这里把它变成 `overall: maintenance` 与下一步，
 * 让 Controller 不必等到下一次维护才发现。
 */
interface MaintenanceObservation {
  readonly status: "observed" | "unavailable";
  readonly protocol: WakeflowWorkspaceCoreLayoutInspection["local"]["status"] | "unknown";
  /** transactions 目录里的条目（§13.130）；检查读不出时为空。 */
  readonly residues: WakeflowWorkspaceCoreLayoutInspection["local"]["residues"];
  /**
   * 协议冲突时私有模式普查只见安全漂移（例如协议目录被改成 0755）：reconcile 先收敛模式（`privateModePlan`），冲突
   * 挡不下它。只在冲突时普查。
   */
  readonly conflictConverges: boolean;
}

/** status 的残留列表上限（wire 的 maxItems）；超出只报略去的条数。 */
const MAINTENANCE_RESIDUES_MAXIMUM = 64;
const RESIDUE_NAME_MAXIMUM = 128;

/**
 * 残留文件名进公共结果前单行化并有界（singleLineText 不收控制字符）：它是 Wakeflow 自有目录
 * 里的一个名字，不是路径，但名字本身可以是任何字节，所以只保留可打印字符。
 */
function residueDisplayName(name: string): string {
  let cleaned = "";
  for (const character of name) {
    const codePoint = character.codePointAt(0) ?? 0;
    cleaned += codePoint < 0x20 || (codePoint >= 0x7f && codePoint <= 0x9f) ? "?" : character;
  }
  const bounded = truncateToCodePoints(cleaned, RESIDUE_NAME_MAXIMUM);
  return bounded.trim().length === 0 ? "?" : bounded;
}

function maintenanceView(maintenance: Readonly<MaintenanceObservation>) {
  const residues = capStatusList(maintenance.residues, MAINTENANCE_RESIDUES_MAXIMUM);
  return {
    status: maintenance.status,
    protocol: maintenance.protocol,
    residues: residues.entries.map((residue) => ({
      name: residueDisplayName(residue.name),
      kind: residue.kind,
      operationId: residue.operationId,
      // busy 时条目属于正在进行的维护，不是可恢复的残留（§13.130 审查 P1-7）。
      recoverable: residue.operationId !== null && maintenance.protocol !== "busy",
    })),
    residuesOmitted: residues.omitted,
  };
}

interface SliceContext {
  readonly root: RootedDirectory;
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  /** 终态（ADR-0024）：配置文件不在而退役文件在，快照来自 `wakeflow.detached.json`。 */
  readonly detached: boolean;
  readonly ledgerRoot: RootedDirectory;
  /** 组合根固定的宿主运行时：本进程的制品身份从这里读。 */
  readonly runtime: Readonly<WakeflowHostRuntime>;
  /** 观察眼中的全部宿主（本宿主在首位），都按这个工作区的配置解析过。 */
  readonly hosts: readonly Readonly<ObservationHost>[];
  /** 其中本宿主的那一条。 */
  readonly current: Readonly<ObservationHost>;
  /**
   * 本宿主选出的传输的行为事实（`clearedSessionRebind`、`sessionEndMeansGone`、`restartInPlace`、`windowLaunch`）：
   * 窗口判断按它们决定本宿主的窗口能不能被认出清空、不在场或检出没了（open-items Y22、Y26；1.4.10）。对端宿主的
   * 传输只有数据，它的窗口用 `NO_WINDOW_TRANSPORT_FACTS`，这些路线都不给。
   */
  readonly transport: Readonly<WindowTransportFacts>;
  readonly options: Readonly<CommandExecution>;
  readonly observation: Readonly<WorkspaceObservation>;
  /** 投影目标的分类，从同一份观察派生（观察之后单独一步，见 active-projection-facts）。 */
  readonly projection: ObservedDomain<readonly Readonly<ActiveProjectionTargetInspection>[]>;
  readonly maintenance: Readonly<MaintenanceObservation>;
}

const PENDING_PACKAGES_MAXIMUM = 64;
const PRIORITY_ORDER: Readonly<Record<string, number>> = Object.freeze({
  P0: 0,
  P1: 1,
  P2: 2,
  P3: 3,
});
const DIRECTORY_MAXIMUM_ENTRIES = 4096;

/** verify 的加读把"域读不出"降级成 unavailable，但中止不是域故障：原样上抛，由命令边界翻译。 */
function failIfAborted(error: unknown): void {
  if (error instanceof OperationAbortedError) throw error;
}

// ---- 上下文 ----------------------------------------------------------------------

/** 检查读不出即 unavailable（不猜 idle），中止照常上抛；检查本身零写。 */
async function observeMaintenance(
  root: RootedDirectory,
  signal: AbortSignal | undefined,
): Promise<Readonly<MaintenanceObservation>> {
  try {
    const core = await inspectWakeflowWorkspaceCoreLayout(root, signalOptions(signal));
    return Object.freeze({
      status: "observed" as const,
      protocol: core.local.status,
      residues: core.local.residues,
      conflictConverges: core.local.status === "conflict" && (await modesOnlyDrift(root, signal)),
    });
  } catch (error: unknown) {
    if (!(error instanceof WakeflowWorkspaceCoreLayoutInspectionError)) throw error;
    return Object.freeze({
      status: "unavailable" as const,
      protocol: "unknown" as const,
      residues: Object.freeze([]),
      conflictConverges: false,
    });
  }
}

async function modesOnlyDrift(root: RootedDirectory, signal: AbortSignal | undefined) {
  try {
    return (await inspectWakeflowPrivateModes(root, signalOptions(signal))).status === "safe-drift";
  } catch (error: unknown) {
    failIfAborted(error);
    return false;
  }
}

/**
 * ADR-0025 D1、D6：观察眼中的宿主由宿主视图建出，profile 与资产期望都是这个工作区配置选出的那种传输的。本宿主
 * 的条目带它选出传输的资产期望、本进程的制品身份与启动取值渲染器（open-items G14）；对端宿主是另一份安装，
 * 本进程读不到它的资产与制品摘要，两项都为 null，它的窗口按整份意图摘要比（R-ROOT-04）。
 */
function observationHostsOf(
  runtime: Readonly<WakeflowHostRuntime>,
  model: Readonly<WakeflowConfigAuthoritySnapshot["model"]>,
): Readonly<{
  readonly current: Readonly<ObservationHost>;
  readonly all: readonly Readonly<ObservationHost>[];
  readonly transport: Readonly<WindowTransportFacts>;
}> {
  const views = resolveWakeflowHostViews(runtime, model);
  const current: Readonly<ObservationHost> = Object.freeze({
    hostId: views.current.hostId,
    resourceProfile: views.current.resourceProfile,
    identityProfile: views.current.identityProfile,
    assets: views.current.transport.assets,
    artifact: runtime.artifact,
    renderLaunchValues: runtime.current.renderLaunchValues,
  });
  const peers = views.all
    .filter((view) => view !== views.current)
    .map(
      (peer): Readonly<ObservationHost> =>
        Object.freeze({
          hostId: peer.hostId,
          resourceProfile: peer.resourceProfile,
          identityProfile: peer.identityProfile,
          assets: null,
          artifact: null,
        }),
    );
  const transport = views.current.transport;
  return Object.freeze({
    current,
    all: Object.freeze([current, ...peers]),
    transport: Object.freeze({
      clearedSessionRebind: transport.clearedSessionRebind,
      clearedSessionReturn: transport.clearedSessionReturn,
      sessionEndMeansGone: transport.sessionEndMeansGone,
      restartInPlace: transport.restartInPlace,
      windowLaunch: transport.windowLaunch,
      windowClose: transport.windowClose,
    }),
  });
}

async function openContext(
  root: RootedDirectory,
  runtime: Readonly<WakeflowHostRuntime>,
  options: Readonly<CommandExecution>,
): Promise<SliceContext> {
  // 配置文件不在而 `wakeflow.detached.json` 在时以退役文件为只读来源（ADR-0024 终态）。
  const authority = await openWakeflowWorkspaceAuthority(root, {
    ledger: true,
    detachedFallback: true,
    signal: options.signal,
  });
  const { snapshot, detached, ledgerRoot } = authority;
  try {
    // ADR-0025 D1：每个宿主按这个工作区配置的窗口传输解析一次；此后本上下文只读这些条目。
    const hosts = observationHostsOf(runtime, snapshot.model);
    const observation = await observeWorkspace(root, snapshot, ledgerRoot, {
      hosts: hosts.all,
      currentHostId: hosts.current.hostId,
      scope: "full",
      ...signalOptions(options.signal),
      ...(options.clock === undefined ? {} : { clock: options.clock }),
    });
    const projection = await observeProjectionTargets(root, observation, options.signal);
    const maintenance = await observeMaintenance(root, options.signal);
    return Object.freeze({
      root,
      snapshot,
      detached,
      ledgerRoot,
      runtime,
      hosts: hosts.all,
      current: hosts.current,
      transport: hosts.transport,
      options,
      observation,
      projection,
      maintenance,
    });
  } catch (error: unknown) {
    await closeWakeflowWorkspaceAuthority(authority);
    throw error;
  }
}

/** 非 idle 的维护协议压过其他一切（旧实现的 maintenance 状态）：先维护，再谈别的；读不出不算。 */
function maintenancePending(maintenance: Readonly<MaintenanceObservation>): boolean {
  return maintenance.status === "observed" && maintenance.protocol !== "idle";
}

/**
 * 维护的闩被占着，或者留着维护的事务文件：这两种协议状态下任何变更（含 Demand 的 recover）都会被操作
 * 范围的 `assertNoMaintenanceReservation` 挡下，所以 verify 的下一步不指向 Demand 的恢复。
 */
function maintenanceReservesWorkspace(maintenance: Readonly<MaintenanceObservation>): boolean {
  return (
    maintenance.status === "observed" &&
    (maintenance.protocol === "busy" || maintenance.protocol === "recovery-required")
  );
}

/**
 * 维护工具收得了的协议状态（1.4.12 批 E2a）：留着事务（维护的 recover），或协议目录缺了一段（reconcile
 * 的 `core:local-protocol` 一步，静态预览）。冲突与正在跑的维护不是：前者归使用者，后者等它跑完。
 */
function maintenanceProtocolStep(maintenance: Readonly<MaintenanceObservation>): boolean {
  if (maintenance.status !== "observed") return false;
  const { protocol } = maintenance;
  return (
    protocol === "recovery-required" || protocol === "absent" || protocol === "bootstrap-prefix"
  );
}

/**
 * status 一侧的"维护的计划被整个挡下"：verify 的 `maintenancePlanBlocked` 里 status 握有事实的几条——维护正在跑、维护
 * 协议冲突（只是模式漂移、reconcile 先收敛的除外）、有活动 Demand 读不出、有窗口运行投影 unsafe；留着事务时那一步是
 * 维护的 recover，它不经预览，不算挡下。手改的托管块与派生页面之外不安全的私有节点 status 看不到，只有 verify 的
 * local-layout 门报它们。
 */
function maintenancePlanBlocked(context: SliceContext): boolean {
  const { maintenance, observation } = context;
  if (maintenance.status === "observed") {
    if (maintenance.protocol === "recovery-required") return false;
    if (maintenance.protocol === "busy") return true;
    if (maintenance.protocol === "conflict" && !maintenance.conflictConverges) return true;
  }
  if ((observation.demands.value ?? []).some((demand) => demand.status === "unavailable")) {
    return true;
  }
  return observation.projections.some((host) =>
    host.windows.some((window) => window.status === "unsafe"),
  );
}

/** status 的总体状态：观察层的五个值加终态 `detached`（ADR-0024），终态压过维护与一切。 */
type StatusOverall = WorkspaceOverallStatus | "detached";

function overallOf(context: SliceContext): StatusOverall {
  if (context.detached) return "detached";
  return maintenancePending(context.maintenance)
    ? "maintenance"
    : deriveOverallStatus(context.observation);
}

/** 观察里出现过的每个私有值都进脱敏边界：句柄、hook 会话、worktree 路径、放置根。 */
function privateValues(context: SliceContext): Iterable<string> {
  const values = new Set<string>([context.snapshot.ledgerRoot]);
  for (const entry of context.snapshot.placements.roots) {
    values.add(entry.absolutePath);
    if (entry.realPath !== null) values.add(entry.realPath);
  }
  for (const host of context.observation.bindings) {
    for (const binding of host.bindings) values.add(binding.handle.value);
  }
  for (const host of context.observation.hooks) {
    for (const sessionId of host.latestBySession.keys()) values.add(sessionId);
  }
  for (const pod of context.observation.pods.value ?? []) {
    for (const entry of pod.receipts) values.add(entry.receipt.path);
  }
  return values;
}

// ---- status ----------------------------------------------------------------------

/** 看板自己的顺序：优先级，再发布时间（status 的 `board.pending` 与待认领的动作读同一个顺序，L12 D5）。 */
function pendingInBoardOrder(
  states: readonly RequirementClaimState[],
): readonly RequirementClaimState[] {
  return states
    .filter((state) => state.status === "pending")
    .sort((left, right) => {
      const priority = (PRIORITY_ORDER[left.priority] ?? 9) - (PRIORITY_ORDER[right.priority] ?? 9);
      return priority !== 0 ? priority : left.publishedAt.localeCompare(right.publishedAt);
    });
}

/** 一个 supplement 包的父需求撤回了没有、为什么（1.4.12 批 E2a，H37）；不是 supplement 或父需求没撤回为 null。 */
function parentWithdrawalOf(
  states: readonly RequirementClaimState[],
  state: RequirementClaimState,
): RequirementWithdrawalCause | null {
  if (state.supplements === undefined) return null;
  const parent = states.find((entry) => entry.requirementId === state.supplements);
  return parent === undefined ? null : requirementWithdrawalCause(parent);
}

/** 父需求撤回了的 supplement 包在等什么、出路是什么：被替代时改发给后继，否则撤回它（Design 的一步）。 */
function parentWithdrawalView(cause: RequirementWithdrawalCause) {
  if (cause.kind === "superseded") {
    return {
      kind: cause.kind,
      successorId: cause.successorId,
      wayOut: `Its parent was replaced by ${cause.successorId} and will never complete: in Design, publish this package again as a supplement to ${cause.successorId} with supersedes set to this package, or withdraw it.`,
    };
  }
  return {
    kind: cause.kind,
    ...(cause.kind === "demand-cancelled" ? { demandId: cause.demandId } : {}),
    wayOut:
      "Its parent was withdrawn and will never complete: in Design, withdraw this package, or publish the work as a new package.",
  };
}

function boardView(observation: Readonly<WorkspaceObservation>) {
  const board = observation.board.value;
  const states = board?.states ?? [];
  const pending = pendingInBoardOrder(states)
    .slice(0, PENDING_PACKAGES_MAXIMUM)
    .map((state) => {
      const attachTo = supplementAttachTarget(states, state);
      const parentWithdrawal = parentWithdrawalOf(states, state);
      return {
        requirementId: state.requirementId,
        title: state.title,
        priority: state.priority,
        ...(state.supplements === undefined || attachTo === undefined
          ? {}
          : { supplements: state.supplements, attachTo }),
        ...(parentWithdrawal === null
          ? {}
          : { parentWithdrawal: parentWithdrawalView(parentWithdrawal) }),
      };
    });
  return {
    status: observation.board.status,
    issue: observation.board.issue,
    counts: board?.counts ?? { pending: 0, parked: 0, claimed: 0, withdrawn: 0, archived: 0 },
    pending,
    skipped: board?.skipped ?? 0,
  };
}

/** 一个停在被打断的事务上的 Demand：接手的工具、拒绝会给的原因，以及根读得出时的流修订号。 */
interface DemandRecovery {
  readonly demandId: string;
  readonly tool: WakeflowToolName;
  readonly reason: string;
  readonly streamRevision: number | null;
  /** 根读得出时身份记录的 pod；读不出或没有根时为 null。 */
  readonly podId: string | null;
}

type DemandRecoveries = ReadonlyMap<string, Readonly<DemandRecovery>>;

const NO_DEMAND_RECOVERIES: DemandRecoveries = new Map();

/**
 * 生命周期日志目录：每一份日志的 Demand，加上既不是日志、也不是写者暂存的条目数（只数不列，名字不回显）。
 * 目录不在是空，读不出为 null。
 */
interface LifecycleJournalDirectory {
  readonly demandIds: readonly WakeflowDurableId<"demand">[];
  readonly foreign: number;
}

const EMPTY_JOURNAL_DIRECTORY: LifecycleJournalDirectory = Object.freeze({
  demandIds: Object.freeze([]),
  foreign: 0,
});

async function journalDirectory(context: SliceContext): Promise<LifecycleJournalDirectory | null> {
  try {
    const listing = await readStableResourceDirectoryOrNull(
      context.root,
      DEMAND_LIFECYCLE_JOURNALS_ROOT_REF,
      {
        maximumEntries: DIRECTORY_MAXIMUM_ENTRIES,
        ...signalOptions(context.options.signal),
      },
    );
    if (listing === null) return EMPTY_JOURNAL_DIRECTORY;
    const demandIds: WakeflowDurableId<"demand">[] = [];
    let foreign = 0;
    for (const entry of listing.entries) {
      const kind = lifecycleJournalDirectoryEntry(entry);
      if (kind.kind === "journal") demandIds.push(kind.demandId);
      else if (kind.kind === "foreign") foreign += 1;
    }
    return Object.freeze({ demandIds: Object.freeze(demandIds.sort()), foreign });
  } catch (error: unknown) {
    failIfAborted(error);
    return null;
  }
}

/**
 * 一个根读得出的 Demand 要不要问：名下有日志、生命周期已是终态，或它的状态里列着的某个包在看板上不是由它
 * 认领着。看板读不出时不知道谁认领着什么，不因此去问每一个活动根。
 */
function loadedRootNeedsAsking(
  context: SliceContext,
  loaded: NonNullable<ObservedDemand["loaded"]>,
  journalIds: ReadonlySet<string>,
): boolean {
  const demandId = loaded.identity.demandId;
  if (journalIds.has(demandId) || loaded.aggregate.state.lifecycle !== "active") return true;
  const states = context.observation.board.value?.states;
  if (states === undefined) return false;
  const claimedBy = new Map(
    states.map((state) => [
      state.requirementId,
      state.status === "claimed" ? (state.claim?.demandId ?? null) : null,
    ]),
  );
  return [
    loaded.identity.source.requirementId,
    ...(loaded.aggregate.state.supplements ?? []).map((entry) => entry.requirementId),
  ].some((requirementId) => claimedBy.get(requirementId) !== demandId);
}

/**
 * 哪些 Demand 停在被打断的事务上（1.4.1 段 1b，B21）。判断在治理层的 `inspectDemandRecoveryRoute`，与生命
 * 周期命令的拒绝用的是同一个；这里只决定问谁：读不出的活动根都问；读得出的根在名下有日志、生命周期已是
 * 终态（终态事件提交了而根还在，日志在不在都一样），或它的状态里列着的某个包在看板上不是由它认领着（续接
 * 事件写了、认领还没全回来）时问；不在活动集合里而日志或带临时名字的目录（退役根、恢复候选树）还在的按根
 * 不在问。健康的工作区上多读日志目录与 `current/` 各一次。
 */
async function demandRecoveries(
  context: SliceContext,
  journals: Readonly<LifecycleJournalDirectory> | null,
  staged: StagedCreations,
): Promise<DemandRecoveries> {
  const domain = context.observation.demands;
  if (context.detached || domain.status !== "observed") return NO_DEMAND_RECOVERIES;
  const demands = domain.value ?? [];
  const journalIds = new Set<string>(journals?.demandIds ?? []);
  const recoveries = new Map<string, Readonly<DemandRecovery>>();
  const ask = async (
    demandId: WakeflowDurableId<"demand">,
    reading: Readonly<DemandRootReading>,
    streamRevision: number | null,
    podId: string | null,
  ) => {
    const route = await inspectDemandRecoveryRoute(
      context.root,
      context.ledgerRoot,
      demandId,
      reading,
      signalOptions(context.options.signal),
    );
    if (route === null) return;
    recoveries.set(
      demandId,
      Object.freeze({
        demandId,
        tool: demandRecoveryTool(route),
        reason: demandRecoveryReason(route),
        streamRevision,
        podId,
      }),
    );
  };
  for (const demand of demands) {
    if (demand.loaded === null) {
      await ask(demand.demandId, { root: "unloadable" }, null, null);
    } else if (loadedRootNeedsAsking(context, demand.loaded, journalIds)) {
      await ask(
        demand.demandId,
        demandRootReadingOf(demand.loaded),
        demand.loaded.aggregate.streamRevision,
        demand.loaded.identity.podId,
      );
    }
  }
  const active = new Set<string>(demands.map((demand) => demand.demandId));
  const withoutRoot = new Set<WakeflowDurableId<"demand">>(journals?.demandIds ?? []);
  for (const owner of await temporaryTreeOwners(context)) withoutRoot.add(owner);
  for (const demandId of [...withoutRoot].sort()) {
    if (!active.has(demandId)) await ask(demandId, { root: "absent" }, null, null);
  }
  addStagedCreationRecoveries(recoveries, active, staged);
  return recoveries;
}

/**
 * 在最后一次改名之前被打断的创建只留下暂存根（1.4.12 批 E3d，H45）：create 的 recover 从任何调用者都收它，把 Demand
 * 落进标记记下的 pod。
 */
function addStagedCreationRecoveries(
  recoveries: Map<string, Readonly<DemandRecovery>>,
  active: ReadonlySet<string>,
  staged: StagedCreations,
): void {
  const publication = { kind: "publication" } as const;
  const tool = demandRecoveryTool(publication);
  const reason = demandRecoveryReason(publication);
  for (const { demandId, podId } of staged ?? []) {
    if (active.has(demandId) || recoveries.has(demandId)) continue;
    recoveries.set(
      demandId,
      Object.freeze({ demandId, tool, reason, streamRevision: null, podId }),
    );
  }
}

/** 只有暂存根的创建；终态的工作区没有，读不出为 null（不知道：认领照旧列出，由认领的预览说）。 */
type StagedCreations = readonly Readonly<StagedDemandCreation>[] | null;

async function stagedCreationsOf(context: SliceContext): Promise<StagedCreations> {
  if (context.detached) return [];
  try {
    return await listStagedDemandCreations(context.root, context.options.signal);
  } catch (error: unknown) {
    failIfAborted(error);
    return null;
  }
}

/**
 * 不属于这里任何 Demand 的日志：不在活动集合里、也没有归档。它占着每一个 pod（`pod-lifecycle-residue`），
 * 出口是维护的 reconcile。归档读不出时不算（那不是"没有归档"）。
 */
async function orphanJournalIds(
  context: SliceContext,
  journals: Readonly<LifecycleJournalDirectory> | null,
): Promise<readonly string[]> {
  if (context.detached || journals === null) return [];
  const domain = context.observation.demands;
  if (domain.status !== "observed") return [];
  const active = new Set<string>((domain.value ?? []).map((demand) => demand.demandId));
  const orphans: string[] = [];
  for (const demandId of journals.demandIds) {
    if (active.has(demandId)) continue;
    try {
      const archive = await locateLatestDemandArchive(
        context.ledgerRoot,
        demandId,
        context.options.signal,
      );
      if (archive === null) orphans.push(demandId);
    } catch (error: unknown) {
      failIfAborted(error);
    }
  }
  return Object.freeze(orphans);
}

/** `current/` 里带临时名字的目录（退役根、恢复候选树）属于哪些 Demand；读不出时当作没有。 */
async function temporaryTreeOwners(
  context: SliceContext,
): Promise<readonly WakeflowDurableId<"demand">[]> {
  try {
    const owners = await temporaryDemandRootOwners(context.root, context.options.signal);
    return [...owners].flatMap((owner) => {
      const demandId = parseWakeflowDurableIdOfKindOrNull(owner, "demand");
      return demandId === null ? [] : [demandId];
    });
  } catch (error: unknown) {
    failIfAborted(error);
    return [];
  }
}

/** 生命周期日志目录里有无主的日志或外来的条目：维护的 reconcile 是它们的出口。 */
async function lifecycleResidueNeedsMaintenance(
  context: SliceContext,
  journals: Readonly<LifecycleJournalDirectory> | null,
): Promise<boolean> {
  if (journals === null) return false;
  return journals.foreign > 0 || (await orphanJournalIds(context, journals)).length > 0;
}

function recoveryActions(recoveries: DemandRecoveries): readonly Readonly<DemandRecoveryAction>[] {
  return [...recoveries.values()]
    .map((recovery) => ({
      demandId: recovery.demandId,
      tool: recovery.tool,
      podId: recovery.podId,
    }))
    .sort((left, right) => left.demandId.localeCompare(right.demandId));
}

/** status 带 demandId 时的下一步：这个 Demand 的恢复出口；根读得出才带 subject。 */
function recoveryNext(recovery: Readonly<DemandRecovery>): Readonly<NextProjection> {
  return nextAt(DEMAND_RECOVERY_FRONTIER, {
    tool: recovery.tool,
    blockers: [recovery.reason],
    ...(recovery.streamRevision === null
      ? {}
      : {
          subject: Object.freeze({
            demandId: recovery.demandId,
            streamRevision: recovery.streamRevision,
          }),
        }),
  });
}

function demandView(demand: Readonly<ObservedDemand>, recovery?: Readonly<DemandRecovery>) {
  const routed = demand.next;
  const next =
    recovery === undefined ? routed : nextAt(DEMAND_RECOVERY_FRONTIER, { tool: recovery.tool });
  return {
    demandId: demand.demandId,
    status: demand.status,
    issue: demand.issue,
    title: demand.loaded?.identity.title ?? null,
    demandType: demand.loaded?.identity.demandType ?? null,
    podId: demand.loaded?.identity.podId ?? null,
    lifecycle: demand.loaded?.aggregate.state.lifecycle ?? null,
    disposition: demand.route?.disposition ?? null,
    frontier: next?.frontier ?? null,
    owner: next?.owner ?? null,
    suggestedTool: next?.suggestedTool ?? null,
    blockerCount: demand.route?.blockers.length ?? 0,
    streamRevision: demand.loaded?.aggregate.streamRevision ?? null,
  };
}

interface WindowBindingView {
  readonly hostId: WakeflowHostId;
  readonly bindingId: string;
  readonly handleValue: string;
  /** 登记（或替换）握手时观察到的启动意图摘要；relocate 不更新它（C18）。 */
  readonly launchIntentDigest: Sha256Digest;
  /** 握手时记下的启动事实；1.3.0 之前的绑定没有。 */
  readonly launch: Readonly<WakeflowWindowHostBindingLaunch> | null;
}

/** 窗口当前的绑定（任一宿主）；未登记为 null。 */
function windowBindingOf(
  observation: Readonly<WorkspaceObservation>,
  windowId: string,
): WindowBindingView | null {
  for (const host of observation.bindings) {
    const binding = host.bindings.find((entry) => entry.windowId === windowId);
    if (binding !== undefined) {
      return {
        hostId: host.hostId,
        bindingId: binding.bindingId,
        handleValue: binding.handle.value,
        launchIntentDigest: binding.source.launchIntentDigest,
        launch: binding.launch ?? null,
      };
    }
  }
  return null;
}

/** 观察眼中这个宿主的条目；没有宿主（未绑定）或宿主不在观察里都是 undefined。 */
function hostOf(
  context: SliceContext,
  hostId: WakeflowHostId | undefined,
): Readonly<ObservationHost> | undefined {
  return context.hosts.find((entry) => entry.hostId === hostId);
}

/**
 * 绑定窗口的运行身份：判定方式来自绑定所在宿主的画像（`surfaces.runtimeStaleness`）；版本对照本进程
 * 的制品版本（可跨宿主），摘要只对照绑定宿主条目自己读出的磁盘制品——对端宿主没有条目身份，摘要不比
 * （R-ROOT-04）。规则本身在 decide.ts 的 `deriveWindowRuntime`。
 */
function windowRuntimeOf(
  context: SliceContext,
  binding: WindowBindingView | null,
  bindingsObserved: boolean,
  runtime: Readonly<RuntimeFacts>,
): Readonly<WindowRuntimeView> {
  const host = hostOf(context, binding?.hostId);
  const latest =
    binding === null
      ? undefined
      : context.observation.hooks
          .find((entry) => entry.hostId === binding.hostId)
          ?.latestBySession.get(binding.handleValue);
  return deriveWindowRuntime({
    bound: binding !== null,
    bindingsObserved,
    staleness: host?.resourceProfile.surfaces.runtimeStaleness ?? "unverified",
    serverVersion: runtime.version,
    installedManifestDigest:
      binding === null ? null : (runtime.installedByHost.get(binding.hostId) ?? null),
    sessionStartObserverManifestDigest: latest?.sessionStartObserverManifestDigest ?? null,
    sessionStartArtifactVersion: latest?.sessionStartArtifactVersion ?? null,
  });
}

/** 处于某一运行身份的绑定窗口（按拓扑顺序）；磁盘上的制品摘要每次调用只读一次。 */
function runtimeWindowIds(
  context: SliceContext,
  status: "stale" | "unverified",
): readonly string[] {
  const bindingsObserved = context.observation.bindings.every((host) => host.status === "observed");
  const runtime = readRuntime(context);
  return context.snapshot.model.topology.windows
    .filter((window) => {
      const binding = windowBindingOf(context.observation, window.windowId);
      return (
        binding !== null &&
        windowRuntimeOf(context, binding, bindingsObserved, runtime).status === status
      );
    })
    .map((window) => window.windowId);
}

/**
 * 本进程的制品状态（§13.127；版本轴 §3.6 C6）：启动时与现在磁盘上的 manifest 摘要不同即 `changed`；
 * 任一宿主的会话曾在更高版本下启动即 `superseded`（规则在 decide.ts 的 `deriveServerRuntime`）。一次
 * 调用只读一次磁盘：`view` 是 wire 上的 runtime 字段，其余供门与窗口比较使用——`installedByHost` 是
 * 每个带身份的宿主条目读出的磁盘摘要，只有本进程所属的宿主带身份（R-ROOT-04）。
 */
function readRuntime(context: SliceContext) {
  const artifact = context.runtime.artifact;
  const manifestDigest = artifact?.manifestDigest ?? null;
  const version = artifact?.version ?? null;
  const onDiskDigest = artifact?.readCurrentManifestDigest() ?? null;
  const installedByHost = new Map<WakeflowHostId, Sha256Digest | null>(
    context.hosts.map(
      (host) => [host.hostId, host.artifact?.readCurrentManifestDigest() ?? null] as const,
    ),
  );
  const newestSessionStartVersion = newestWakeflowArtifactVersion(
    context.observation.hooks.flatMap((host) =>
      [...host.latestBySession.values()].map((latest) => latest.sessionStartArtifactVersion),
    ),
  );
  const server = deriveServerRuntime({
    version,
    manifestDigest,
    onDiskDigest,
    newestSessionStartVersion,
  });
  return {
    version,
    onDiskDigest,
    newestSessionStartVersion,
    supersededBy: server.supersededBy,
    installedByHost,
    view: {
      artifactManifestDigest: manifestDigest,
      artifactVersion: version,
      artifactOnDisk: server.artifactOnDisk,
    },
  };
}

type RuntimeFacts = ReturnType<typeof readRuntime>;

/** 绑定会话最近一条 hook 记录；没有绑定或没有记录为 null。 */
function lastObservationOf(
  observation: Readonly<WorkspaceObservation>,
  binding: WindowBindingView | null,
) {
  if (binding === null) return null;
  const latest = observation.hooks
    .find((entry) => entry.hostId === binding.hostId)
    ?.latestBySession.get(binding.handleValue);
  return latest === undefined
    ? null
    : {
        event: latest.event,
        recordedAt: latest.recordedAt,
        observerManifestDigest: latest.observerManifestDigest,
      };
}

/**
 * 窗口是否在等用户（open-items A7，§13.167；I14）：规则在 `window-session-facts`（绑定会话最近一条记录是空闲提示
 * 以外的 Notification），窗口判断读同一个事实。没有绑定或没有记录为 null。
 */
function attentionOf(
  observation: Readonly<WorkspaceObservation>,
  binding: WindowBindingView | null,
) {
  if (binding === null) return null;
  return (
    observation.hooks
      .find((entry) => entry.hostId === binding.hostId)
      ?.sessions.attentionOf(binding.handleValue) ?? null
  );
}

function claimViewOf(observation: Readonly<WorkspaceObservation>, windowId: string) {
  const claim = (observation.claims.value?.claims ?? []).find(
    (entry) => entry.windowId === windowId,
  );
  return claim === undefined
    ? { status: "free", demandId: null, deliveryId: null, generation: null }
    : {
        status: "held",
        demandId: claim.holder.demandId,
        deliveryId: claim.holder.deliveryId,
        generation: claim.holder.generation,
      };
}

/**
 * 一个窗口的运行投影新鲜度（G6，§13.111）：每个宿主各有一份，取最差的一份；任一宿主的投影组
 * 读不出即 unavailable（空列表不是"都新鲜"）。
 */
function windowProjectionOf(
  observation: Readonly<WorkspaceObservation>,
  windowId: string,
): "current" | "stale" | "missing" | "unsafe" | "unavailable" {
  if (observation.projections.some((host) => host.status !== "observed")) return "unavailable";
  const statuses = observation.projections.flatMap((host) =>
    host.windows.filter((window) => window.windowId === windowId),
  );
  return statuses.length === 0 ? "unavailable" : projectionFreshness(statuses);
}

/** reconcile 能修的投影缺陷：缺失或过期；unsafe 只由 verify 报出。 */
/**
 * 变更之后才刷新的派生页面停在旧的那份或还没写（B21 后续）：看板索引与认领状态对不上，或活动 Demand 的
 * 投影过期、缺失（手写的不算，那是用户的选择）。一个工具在提交之后、刷新页面之前被杀，什么事务都不欠，
 * 只剩这一条；维护的任何一次 apply 都按当前状态重写它们，所以出口是 `workspace-maintenance`。
 */
function derivedPagesNeedRepair(context: SliceContext): boolean {
  const board = context.observation.board.value;
  if (board !== null && board.indexDigest !== board.expectedIndexDigest) return true;
  const targets = context.projection.value ?? [];
  // 有 unsafe 的页面时整轮发布零写（`publishActiveProjection`）：兄弟页面的过期维护修不了，出路归使用者（L12 D1）。
  if (projectionPagesUnsafe(context)) return false;
  return targets.some(
    (target) => target.status === "stale" || target.status === "missing" || pageModeDrift(target),
  );
}

/** 只是模式漂移的页面：reconcile 先收回模式再重写，不交给使用者。 */
function pageModeDrift(target: Readonly<{ status: string; reason: string | null }>): boolean {
  return target.status === "unsafe" && target.reason === ACTIVE_PROJECTION_MODE_DRIFT;
}

/** 有派生页面被手改或不是私有的普通文件（模式漂移除外）：发布因此零写，status 把出路交给使用者（L12 D1）。 */
function projectionPagesUnsafe(context: SliceContext): boolean {
  return (context.projection.value ?? []).some(
    (target) => target.status === "unsafe" && !pageModeDrift(target),
  );
}

function projectionsNeedRepair(observation: Readonly<WorkspaceObservation>): boolean {
  return observation.projections.some((host) =>
    host.windows.some((window) => window.status === "stale" || window.status === "missing"),
  );
}

function windowRuntimeDomainView(observation: Readonly<WorkspaceObservation>) {
  const unavailable = observation.projections.find((host) => host.status !== "observed");
  return unavailable === undefined
    ? { status: "observed" as const, issue: null }
    : {
        status: "unavailable" as const,
        issue: `${unavailable.hostId}:${unavailable.issue ?? "unavailable"}`,
      };
}

/** 一个配置窗口的事实与判断（1.4.10）：status 与登记工具的 inspect 用同一个汇集与同一个判断。 */
interface WindowJudgment {
  readonly windowId: string;
  readonly facts: Readonly<WindowFacts>;
  readonly verdict: Readonly<WindowVerdict>;
  /** 这个窗口上等新信封的目标（`earlierBindingDeliveryOf`），判断是 `prepare-delivery` 时随路线走。 */
  readonly earlier: Readonly<EarlierBindingDelivery> | null;
}

/**
 * 窗口检出的来源（open-items Y26）：开着的 worktree pod 的产品窗口、它的回执（当前绑定那一代优先）与检出观察、
 * 产品仓库的指针观察。规则在 `windowCheckoutFacts`，登记工具用同一个。
 */
function checkoutSourceOf(
  observation: Readonly<WorkspaceObservation>,
  windowId: string,
  binding: WindowBindingView | null,
): Readonly<WindowCheckoutSource> {
  const pod = (observation.pods.value ?? []).find((entry) =>
    entry.pod.worktrees.some((worktree) => worktree.windowId === windowId),
  );
  const worktree = pod?.pod.worktrees.find((entry) => entry.windowId === windowId);
  if (pod === undefined || worktree === undefined) {
    return {
      worktreeWindowOfOpenPod: false,
      currentBindingId: null,
      receipt: null,
      checkout: null,
      repository: null,
    };
  }
  const receipts = pod.receipts.filter(
    (entry) => entry.receipt.repositoryId === worktree.repositoryId,
  );
  const entry =
    receipts.find((candidate) => candidate.receipt.bindingId === binding?.bindingId) ??
    receipts[0] ??
    null;
  return {
    worktreeWindowOfOpenPod: pod.pod.lifecycle === "open",
    currentBindingId: binding?.bindingId ?? null,
    receipt: entry === null ? null : entry.receipt,
    checkout: entry?.checkout ?? null,
    repository:
      (observation.repositories.value ?? []).find(
        (repository) => repository.repositoryId === worktree.repositoryId,
      ) ?? null,
  };
}

/**
 * status 读的投递事实：只为持有认领而检出没了或在本宿主上版本旧了的窗口读（见 `windowJudgmentsOf`）。每个这样的窗口一次
 * Demand 根的打开、两次事件查找、至多一条 hook 记录与一次有界的清单读、一次推动记录的列举；别的窗口不读。
 */
async function statusDeliveryOf(
  context: SliceContext,
  hostId: WakeflowHostId,
  claim: Readonly<WorkClaim> | null,
  checkout: WindowFacts["checkout"],
  stale: boolean,
): Promise<WindowFacts["delivery"]> {
  if (claim === null || (checkout !== "missing" && !stale)) return null;
  return await observeWindowDelivery({
    root: context.root,
    hostId,
    claim,
    now: context.observation.observedAt,
    signal: context.options.signal,
  });
}

/**
 * 这个窗口上等新信封的目标（1.4.12 E3c，H40）：从观察已读出的活动 Demand 聚合里找，与 inspect 同一个函数
 * （`earlierBindingDeliveryOfAggregate`），不多读；认领在不在由汇集看。它的 Demand 与目标随路线走，带 demandId 的
 * status 以它给出那个 Demand 的 `next`。
 */
function earlierBindingDeliveryOf(
  observation: Readonly<WorkspaceObservation>,
  windowId: string,
  binding: WindowBindingView | null,
  currentHostId: string,
): Readonly<EarlierBindingDelivery> | null {
  // 换绑之后的重新准备只在持有这个窗口绑定的宿主上说（第二评审 F3）；别的宿主上没有这件事实。
  if (binding === null || binding.hostId !== currentHostId) return null;
  for (const demand of observation.demands.value ?? []) {
    if (demand.loaded === null) continue;
    const found = earlierBindingDeliveryOfAggregate(
      demand.loaded.aggregate,
      windowId,
      binding.bindingId,
    );
    if (found !== null) return found;
  }
  return null;
}

/** 判断带来的路线状况；换绑之后只差重新准备的窗口判断是 nominal，路线跟随动作（1.4.12 E3c，H40）。 */
function routedConditionOf(
  verdict: Readonly<WindowVerdict>,
): WindowRouteInput["condition"] | undefined {
  return (
    ROUTED_CONDITIONS[verdict.condition] ??
    (verdict.action === "prepare-delivery" ? "replaced" : undefined)
  );
}

/**
 * 每个配置窗口的事实与判断，按拓扑顺序。事实的汇集在 `assembleWindowFacts`：绑定（任一宿主）、该宿主的会话事实、
 * 运行身份、检出、认领，以及传输的行为事实——绑定在本宿主上的窗口用选出的那种传输的，对端宿主的窗口用
 * `NO_WINDOW_TRANSPORT_FACTS`。status 不带观察，所以要观察的那几行（在场、屏幕、让它继续）这里不成立。投递事实只为
 * 持有认领而检出没了或在本宿主上版本旧了的窗口读（与 inspect 同一个读法）：检出没了的那一行按投递落没落地分成请使用者与
 * Controller 重开；版本旧了的那一行在助手不能原地重启的传输上只在手里有已落地的活时成立（1.4.12 批 E3d，H48），
 * 路线随之出现；别的行里投递事实只改步骤，不改路线。
 */
async function windowJudgmentsOf(
  context: SliceContext,
  runtime: Readonly<RuntimeFacts>,
): Promise<readonly WindowJudgment[]> {
  const { observation } = context;
  const bindingsObserved = observation.bindings.every((host) => host.status === "observed");
  const boundByHost = new Map(
    observation.bindings.map(
      (host) =>
        [host.hostId, new Set(host.bindings.map((binding) => binding.handle.value))] as const,
    ),
  );
  const judgments: WindowJudgment[] = [];
  for (const window of context.snapshot.model.topology.windows) {
    const binding = windowBindingOf(observation, window.windowId);
    const hostId = binding?.hostId ?? context.current.hostId;
    const hooks = observation.hooks.find((entry) => entry.hostId === hostId);
    const checkout = windowCheckoutFacts(checkoutSourceOf(observation, window.windowId, binding));
    const claim =
      (observation.claims.value?.claims ?? []).find(
        (entry) => entry.windowId === window.windowId,
      ) ?? null;
    const earlier = earlierBindingDeliveryOf(
      observation,
      window.windowId,
      binding,
      context.current.hostId,
    );
    const stale =
      binding?.hostId === context.current.hostId &&
      windowRuntimeOf(context, binding, bindingsObserved, runtime).status === "stale";
    const facts = assembleWindowFacts({
      binding:
        binding !== null
          ? { sessionId: binding.handleValue }
          : bindingsObserved
            ? null
            : "unobserved",
      boundSessionIds: boundByHost.get(hostId) ?? new Set(),
      sessions: hooks?.status === "observed" ? hooks.sessions : NO_WINDOW_SESSION_FACTS,
      stale,
      checkout,
      claimHeld: claim !== null,
      delivery: await statusDeliveryOf(context, hostId, claim, checkout.checkout, stale),
      earlierBindingDelivery: earlier !== null,
      observation: null,
      self: false,
      transport: hostId === context.current.hostId ? context.transport : NO_WINDOW_TRANSPORT_FACTS,
    });
    judgments.push(
      Object.freeze({ windowId: window.windowId, facts, verdict: judgeWindow(facts), earlier }),
    );
  }
  return judgments;
}

/** status 的窗口路线：每个被点名的窗口带判断的状况与动作，路线由动作定（`windowActionRoute`）。 */
interface WindowRoutes {
  readonly routes: readonly Readonly<WindowRouteInput>[];
  /** 被窗口路线点名、摘要档因此也要列出的窗口（过期窗口本来就在摘要里）。 */
  readonly named: ReadonlySet<string>;
}

/** 判断的状况落到 status 的路线组上；别的状况只在版本旧了而由 Controller 重启时也算作 `stale`。 */
const ROUTED_CONDITIONS: Readonly<Partial<Record<string, WindowRouteInput["condition"]>>> =
  Object.freeze({
    "absent-resumable": "absent",
    "absent-not-resumable": "absent",
    "checkout-missing": "checkout-missing",
    cleared: "cleared",
    switched: "switched",
    stale: "stale",
  });

/**
 * 路线的动作：判断点名的照判断的动作。重启集合里的窗口判断说不用动：status 的判断没有对端宿主的传输事实
 * （`NO_WINDOW_TRANSPORT_FACTS`），对端窗口的过期路线由重启集合定（对话过的恢复、没对话过的重开）。
 */
function routeActionOf(
  routed: WindowRouteInput["condition"] | undefined,
  verdict: Readonly<WindowVerdict>,
  facts: Readonly<WindowFacts>,
): WindowRouteInput["action"] {
  const idle = routed === undefined && (verdict.action === "none" || verdict.action === "continue");
  if (!idle) return verdict.action;
  return facts.conversed ? "restart-in-place" : "launch-and-bind";
}

/**
 * status 点名哪些窗口（1.4.10 批 1 起），路线怎么走由判断的动作定（1.4.12 批 E2a，G20）：
 *
 * - 不在场（第 2、3 行；记录说窗口不在的传输上，即窗格被关掉的 tmux 窗口，故障表 R1）、检出没了（第 4 行，Y26）、
 *   被清空（第 5 行，Y22）、换了会话（第 6 行，L37；status 不带观察，只有记录认得出的才有，`switchedByRecords`）
 *   总被点名；版本旧了的那一行（第 7 行）成立时也点名：助手能原地重启，或手里有已落地的活（H48）；
 * - 其余状况只在版本旧了而由 Controller 重启时点名（`surfaces.runtimeRefresh`，W41），记作 `stale`。
 *
 * 不在场的窗口没有在跑的服务：它的 `artifactStale` 恒为 false（E1）。
 */
function windowRoutesOf(
  context: SliceContext,
  judgments: readonly WindowJudgment[],
): Readonly<WindowRoutes> {
  const restart = new Set(staleWindowIdsByRefresh(context).restart);
  const routes: Readonly<WindowRouteInput>[] = [];
  const named = new Set<string>();
  for (const { windowId, facts, verdict, earlier } of judgments) {
    const routed = routedConditionOf(verdict);
    if (routed === undefined && !restart.has(windowId)) continue;
    const condition = routed ?? "stale";
    routes.push(
      Object.freeze({
        windowId,
        condition,
        action: routeActionOf(routed, verdict, facts),
        artifactStale: condition === "stale",
        claimHeld: facts.claimHeld,
        ...(condition === "replaced" ? { prepare: earlier } : {}),
      }),
    );
    if (routed !== undefined) named.add(windowId);
  }
  return Object.freeze({ routes, named });
}

function windowViews(context: SliceContext) {
  const { observation, snapshot } = context;
  const bindingsObserved = observation.bindings.every((host) => host.status === "observed");
  const runtime = readRuntime(context);
  const intents = new Map<WakeflowHostId, ReadonlyMap<string, CurrentWindowLaunch> | null>();
  return snapshot.model.topology.windows.map((window) => {
    const binding = windowBindingOf(observation, window.windowId);
    return {
      windowId: window.windowId,
      podId: window.podId,
      role: window.role,
      identity: binding !== null ? "registered" : bindingsObserved ? "unregistered" : "unobserved",
      hostId: binding?.hostId ?? null,
      bindingId: binding?.bindingId ?? null,
      claim: claimViewOf(observation, window.windowId),
      lastObservation: lastObservationOf(observation, binding),
      attention: attentionOf(observation, binding),
      projection: windowProjectionOf(observation, window.windowId),
      runtime: windowRuntimeOf(context, binding, bindingsObserved, runtime),
      launchIntent: launchIntentOf(context, binding, window.windowId, intents),
      session: sessionFactsOf(context, binding, window.windowId, intents),
    };
  });
}

/**
 * 摘要档（open-items K5）留在列表里的窗口：有任何一项需要 Controller 或用户看一眼。其余窗口——已登记、投影
 * 是当前的、没有工作占用、没有待处理的宿主提示、运行身份没有判为陈旧——只计数。status 是每一步的第一次读取，
 * 窗口列表占它的大半，而平常的一步里绝大多数窗口什么都不用做。权限模式或模型与配置不同不算要处理的事：那是
 * 使用者在那个会话里的选择（open-items H17；1.4.9 的 tmux 现场一轮里，它曾让一个窗口留在摘要里，Controller 因此
 * 主动提了一句）。启动取值的漂移也不算（1.4.10 设计 4.1）：现场见过的漂移来自升级，旧绑定里也说不出是哪一项；
 * `launchIntent` 字段照报，只是不再让窗口留在摘要里。
 */
function windowNeedsHandling(window: ReturnType<typeof windowViews>[number]): boolean {
  return (
    window.identity !== "registered" ||
    window.projection !== "current" ||
    window.claim.status === "held" ||
    window.attention?.status === "needed" ||
    window.runtime.status === "stale"
  );
}

/** 一个窗口当前编译出的启动意图：整份意图摘要，以及（宿主给了取值渲染器时）窗口自己的启动摘要与取值。 */
interface CurrentWindowLaunch {
  readonly intentDigest: Sha256Digest;
  readonly execution: Readonly<{
    readonly digest: Sha256Digest;
    readonly values: Readonly<Record<string, string | null>>;
  }> | null;
}

/**
 * 登记时与现在不同的取值，按名字排序；两边都没有的名字不出现。Wakeflow 带过去的会话取值（1.4.11 起绑定取值表里的
 * `sessionPermissionMode`、`sessionEffort`）不是配置的启动取值，不比较：执行摘要也不覆盖它们。
 */
function launchValueChanges(
  registered: Readonly<Record<string, string | null>>,
  current: Readonly<Record<string, string | null>>,
) {
  return [...new Set([...Object.keys(registered), ...Object.keys(current)])]
    .sort()
    .filter((field) => !isWakeflowWindowCarriedSessionValueName(field))
    .filter((field) => (registered[field] ?? null) !== (current[field] ?? null))
    .map((field) => ({
      field,
      registered: registered[field] ?? null,
      current: current[field] ?? null,
    }));
}

/**
 * 窗口的启动参数是否还是登记时的那一套（C18，open-items G14）。1.3.0 起的绑定带着握手时的启动事实：按这个
 * 窗口自己的启动摘要比较（`comparison: "window"`），不同即 `drifted`，`changes` 逐项列出变了的取值——空表
 * 说明变的是取值之外的窗口事实（根、pod、标题或宿主画像）。更早的绑定只有整份意图摘要
 * （`comparison: "config"`）：`hosts` 段里任何改动都会让它显示 drifted，说不出是哪一项。relocate 不改登记
 * 的事实，只有替换握手会刷新。每个宿主的意图集只编译一次；画像编不出意图（不该发生，Config 已经过权威
 * 校验）时给 null，不让 status 失败。
 */
function launchIntentOf(
  context: SliceContext,
  binding: WindowBindingView | null,
  windowId: string,
  intents: Map<WakeflowHostId, ReadonlyMap<string, CurrentWindowLaunch> | null>,
) {
  if (binding === null) return null;
  const current = currentLaunchOf(context, binding, windowId, intents);
  if (current === null) return null;
  const digests = {
    registeredDigest: binding.launchIntentDigest,
    currentDigest: current.intentDigest,
    hostVersion: binding.launch?.hostVersion ?? null,
  };
  if (binding.launch !== null && current.execution !== null) {
    const drifted = binding.launch.executionDigest !== current.execution.digest;
    return Object.freeze({
      status: drifted ? ("drifted" as const) : ("current" as const),
      ...digests,
      comparison: "window" as const,
      changes: drifted ? launchValueChanges(binding.launch.values, current.execution.values) : [],
    });
  }
  return Object.freeze({
    status:
      current.intentDigest === binding.launchIntentDigest
        ? ("current" as const)
        : ("drifted" as const),
    ...digests,
    comparison: "config" as const,
    changes: [],
  });
}

/** 绑定所在宿主此刻为这个窗口编译出的启动意图；每个宿主只编译一次。 */
function currentLaunchOf(
  context: SliceContext,
  binding: WindowBindingView,
  windowId: string,
  intents: Map<WakeflowHostId, ReadonlyMap<string, CurrentWindowLaunch> | null>,
): CurrentWindowLaunch | null {
  if (!intents.has(binding.hostId)) {
    const host = hostOf(context, binding.hostId);
    const profile = host?.resourceProfile;
    let compiled: ReadonlyMap<string, CurrentWindowLaunch> | null = null;
    if (profile !== undefined) {
      try {
        const model = context.snapshot.model;
        compiled = new Map(
          compileWakeflowWindowLaunchIntents(model, profile).intents.map((intent) => {
            const values = host?.renderLaunchValues?.({ model, intent, profile }) ?? null;
            return [
              intent.windowId,
              {
                intentDigest: intent.intentDigest,
                execution:
                  values === null
                    ? null
                    : {
                        digest: computeWakeflowWindowLaunchExecutionDigest(
                          intent,
                          values,
                          model.storage.ledgerRoot,
                        ),
                        values,
                      },
              },
            ] as const;
          }),
        );
      } catch {
        compiled = null;
      }
    }
    intents.set(binding.hostId, compiled);
  }
  return intents.get(binding.hostId)?.get(windowId) ?? null;
}

/**
 * 宿主在 hook 记录里报告的会话事实，与这个窗口现在配置的启动取值并排给出（open-items X28、X4、H17）。模型与权限
 * 模式都只并排、不比较：启动之后这两样是使用者在那个会话里可以随时改的，不同不是故障（使用者 2026-12-01）。配置里
 * 的模型还可以写别名（`opus`），宿主报的是完整标识，本来也不能机械比较。观察到的模型是会话最近一次报告的（会话
 * 开始或一轮结束时，1.4.13 H19），不证明此刻在用；宿主没报过的那一项是 null。没有绑定为 null。
 */
function sessionFactsOf(
  context: SliceContext,
  binding: WindowBindingView | null,
  windowId: string,
  intents: Map<WakeflowHostId, ReadonlyMap<string, CurrentWindowLaunch> | null>,
) {
  if (binding === null) return null;
  const latest = context.observation.hooks
    .find((entry) => entry.hostId === binding.hostId)
    ?.latestBySession.get(binding.handleValue);
  const configured = currentLaunchOf(context, binding, windowId, intents)?.execution?.values ?? {};
  return {
    model: { configured: configured.model ?? null, observed: latest?.lastReportedModel ?? null },
    permissionMode: {
      configured: configured.permissionMode ?? null,
      observed: latest?.permissionMode ?? null,
    },
  };
}

function claimViews(observation: Readonly<WorkspaceObservation>) {
  const orphans = new Set(orphanWorkClaims(observation).map((claim) => claim.claimId));
  const all = [...(observation.claims.value?.claims ?? [])]
    .sort((left, right) => left.claimId.localeCompare(right.claimId))
    .map((claim) => ({
      windowId: claim.windowId,
      claimId: claim.claimId,
      demandId: claim.holder.demandId,
      targetTaskId: claim.holder.targetTaskId,
      deliveryId: claim.holder.deliveryId,
      generation: claim.holder.generation,
      claimedAt: claim.claimedAt,
      orphan: orphans.has(claim.claimId),
    }));
  return capStatusList(all, STATUS_LIST_MAXIMUMS.claims);
}

function unmergedAcceptedViews(observation: Readonly<WorkspaceObservation>) {
  const all = [...unmergedAcceptedFacts(observation)].sort((left, right) => {
    const demand = left.demandId.localeCompare(right.demandId);
    if (demand !== 0) return demand;
    const target = left.targetTaskId.localeCompare(right.targetTaskId);
    return target !== 0 ? target : left.repositoryId.localeCompare(right.repositoryId);
  });
  return capStatusList(all, STATUS_LIST_MAXIMUMS.unmergedAccepted);
}

function podViews(context: SliceContext) {
  const { observation, root } = context;
  // 处置引导按本宿主选出的 profile 的 worktree 启动方式给出。
  const worktreeLaunch = context.current.resourceProfile.surfaces.worktree.launch;
  return (observation.pods.value ?? []).map((pod) => ({
    podId: pod.pod.podId,
    name: pod.pod.name,
    placement: pod.pod.placement,
    lifecycle: pod.pod.lifecycle,
    state: pod.state ?? "unobserved",
    activeDemandId: pod.activeDemandId,
    windows: { total: pod.windowIds.length, bound: pod.boundWindowIds.length },
    worktrees: pod.pod.worktrees.map((worktree) => {
      const receipt = pod.receipts.find(
        (entry) => entry.receipt.repositoryId === worktree.repositoryId,
      );
      const present = receipt?.checkout === "present";
      return {
        repositoryId: worktree.repositoryId,
        receipt: receiptStateView(receipt?.checkout),
        disposal:
          pod.pod.lifecycle === "closing" && present && receipt !== undefined
            ? worktreeDisposalGuidance(
                worktreeLaunch,
                path.relative(root.absolutePath, receipt.receipt.path) || ".",
                receipt.receipt.locked,
              )
            : null,
      };
    }),
  }));
}

function repositoryViews(observation: Readonly<WorkspaceObservation>) {
  let omitted = 0;
  const all = (observation.repositories.value ?? []).map((repository) => {
    const worktrees = capStatusList(
      // 码元比较：截断到上限时哪些条目留下不随 ICU 区域变化。
      [...repository.worktrees].sort((left, right) =>
        left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
      ),
      STATUS_LIST_MAXIMUMS.worktrees,
    );
    omitted += worktrees.omitted;
    return {
      repositoryId: repository.repositoryId,
      status: repository.status,
      issue: repository.issue,
      head: repository.head,
      branch: repository.branch,
      detached: repository.detached,
      branches: repository.branches.length,
      worktrees: worktrees.entries.map((worktree) => ({
        name: worktree.name,
        branch: worktree.branch,
        prunable: worktree.prunable,
      })),
    };
  });
  // 仓库本身也有 wire 上限；两个略去计数分开报，读者才知道少的是仓库还是某个仓库的 worktree。
  const capped = capStatusList(
    [...all].sort((left, right) => left.repositoryId.localeCompare(right.repositoryId)),
    STATUS_LIST_MAXIMUMS.repositories,
  );
  return Object.freeze({
    entries: capped.entries,
    omitted: Object.freeze({ repositories: capped.omitted, worktrees: omitted }),
  });
}

/** 回执的公开视图（G7）：unknown 以 checkout-unknown 报出，不冒充缺席。 */
function receiptStateView(
  checkout: WorktreeCheckoutObservation | undefined,
): "absent" | "present" | "checkout-missing" | "checkout-unknown" {
  if (checkout === undefined) return "absent";
  if (checkout === "present") return "present";
  return checkout === "absent" ? "checkout-missing" : "checkout-unknown";
}

function hookViews(observation: Readonly<WorkspaceObservation>) {
  return observation.hooks.map((host) => ({
    hostId: host.hostId,
    status: host.status,
    issue: host.issue,
    directory: host.directory,
    records: host.records,
    skipped: host.skipped,
  }));
}

/**
 * 派生页面 unsafe 时的出路（1.4.12 批 E2a，L12 D1）：维护与刷新都不碰它们，整轮零写，直到使用者处理。只在有
 * unsafe 的目标时给出。
 */
const PROJECTION_UNSAFE_WAY_OUT =
  "Pages under .wakeflow-active are derived and none is refreshed while a target is unsafe: restore the Wakeflow marker line of a page marked handwritten, or move it elsewhere or delete it; move or delete a page unsafe for another reason. Wakeflow writes them again on the next refresh.";

function projectionView(context: SliceContext) {
  const targets = context.projection.value;
  return {
    status: projectionFreshness(targets),
    targets: (targets ?? []).map((target) => ({
      resourcePath: target.resourcePath,
      status: target.status,
      reason: target.reason,
    })),
    ...(projectionPagesUnsafe(context) ? { wayOut: PROJECTION_UNSAFE_WAY_OUT } : {}),
  };
}

/** 等目标导入结果的两个前沿。 */
const TARGET_RESULT_IMPORT_FRONTIERS: ReadonlySet<string | null> = new Set([
  "implementation-target-result-import",
  "test-target-result-import",
]);

/**
 * Demand 的 `next` 等的是一个目标的导入，而那个目标的窗口换过绑定、路线里有它的重新准备（`replaced`，1.4.12 E3c）：
 * 这一步已经过时，列表里只留那份准备（1.4.13 N，登记 H59 ①）。按目标比，不按 Demand：同一个 Demand 别的目标在等
 * 导入时，`next` 点名的是那个目标，照列。路线只在持有这个窗口绑定的宿主上有准备，别的宿主上照旧列出。
 */
function importAwaitsReplacedEnvelope(
  next: Readonly<NextProjection>,
  demandId: string,
  windowRoutes: readonly Readonly<WindowRouteInput>[],
): boolean {
  const targetTaskId = next.subject?.targetTaskId;
  return (
    TARGET_RESULT_IMPORT_FRONTIERS.has(next.frontier) &&
    targetTaskId !== undefined &&
    windowRoutes.some(
      (route) =>
        route.condition === "replaced" &&
        route.prepare?.demandId === demandId &&
        route.prepare.targetTaskId === targetTaskId,
    )
  );
}

function nextActionInput(
  context: SliceContext,
  runtime: Readonly<RuntimeFacts>,
  recoveries: DemandRecoveries,
  lifecycleResidue: boolean,
  routes: Readonly<WindowRoutes>,
  staged: StagedCreations,
): Readonly<NextActionInput> {
  const { observation, snapshot } = context;
  const blocked = maintenancePlanBlocked(context);
  const protocolStep = maintenanceProtocolStep(context.maintenance);
  const bound = new Set(
    observation.bindings.flatMap((host) => host.bindings.map((binding) => binding.windowId)),
  );
  const bindingsObserved = observation.bindings.every((host) => host.status === "observed");
  const pods = observation.pods.value ?? [];
  const demands = (observation.demands.value ?? []).flatMap((demand) => {
    if (demand.route === null || demand.next === null || demand.loaded === null) return [];
    const next = demand.next;
    const placement =
      snapshot.indexes.podById[demand.loaded.identity.podId]?.placement ?? "worktree";
    return [
      {
        demandId: demand.demandId,
        podId: demand.loaded.identity.podId,
        placement,
        disposition: demand.route.disposition,
        // 前沿置空即不出前沿那一条（`demandFrontierActions`）；这个 Demand 照旧算进调用者的归属（`callerNextFromActions`）。
        frontier: importAwaitsReplacedEnvelope(next, demand.demandId, routes.routes)
          ? null
          : next.frontier,
        owner: next.owner,
        suggestedTool: next.suggestedTool,
      },
    ];
  });
  // pod 域读不出时 pods 是空列表，不是"没有 pod"：登记动作只在真的观察到 pod 时才排得出来。
  const podsObserved = observation.pods.status === "observed";
  return Object.freeze({
    artifactServerOutdated:
      runtime.view.artifactOnDisk === "changed" || runtime.view.artifactOnDisk === "superseded",
    artifactServerSupersededBy: runtime.supersededBy,
    artifactServerRefreshOwner: artifactServerRefreshOwnerOf(context),
    // 窗口路线由判断挑出（`windowRoutesOf`）：被清空的窗口只走重新接上的那一条（Y22，过期路线会 --resume 旧会话、
    // 撤销用户的清空），不在场的走逐窗口过期路线，检出没了的走 `window-launch`，换成了别的对话的归使用者（L37）。
    windowRoutes: routes.routes,
    artifactServerUnavailable:
      context.runtime.artifact !== null &&
      (runtime.view.artifactManifestDigest === null || runtime.view.artifactOnDisk === "unknown"),
    // 缺失或过期的窗口运行投影由 reconcile 重建（G5），所以也把下一步指向维护（G6）；过期的看板索引与
    // 活动投影、生命周期日志目录里无主的日志与外来的条目同样由维护收拾（B21）。维护的计划被整个挡下时一条
    // 都不点名：工具不收的一步不点名。
    maintenance:
      !blocked &&
      (protocolStep ||
        projectionsNeedRepair(observation) ||
        derivedPagesNeedRepair(context) ||
        lifecycleResidue),
    hostAssetsNeedRepair: !blocked && hostAssetsNeedRepair(observation.assets),
    maintenanceProtocolPending: !blocked && protocolStep,
    unregisteredWindows:
      bindingsObserved && podsObserved
        ? snapshot.model.topology.windows
            .filter((window) => !bound.has(window.windowId))
            .map((window) => {
              const pod = pods.find((entry) => entry.pod.podId === window.podId);
              return {
                windowId: window.windowId,
                podId: window.podId,
                placement: pod?.pod.placement ?? "worktree",
                podActive:
                  pod !== undefined &&
                  (pod.pod.placement === "primary" || pod.activeDemandId !== null),
              };
            })
        : [],
    podLifecycle: podLifecycleOf(pods, snapshot.model.topology.windows),
    primaryPodId: snapshot.indexes.primaryPod.pod.podId,
    demands,
    recoveries: recoveryActions(recoveries),
    // 比 `claims[].orphan` 窄：只点 release-claim 也会放行的孤儿（`releasableOrphanWorkClaims`），否则这一步会以
    // `claim-active` 被拒；标记与 work-claims 门照旧报那个更宽的事实。
    orphanClaimWindows: releasableOrphanWorkClaims(observation, context.current.hostId).map(
      (claim) => claim.windowId,
    ),
    // 暂存根要认领的包不再列出：它的出口是那一项恢复（H45）。
    pendingPackages: pendingPackagesOf(observation, snapshot).filter(
      (entry) => !(staged ?? []).some((creation) => creation.requirementId === entry.requirementId),
    ),
    claimablePodIds: claimablePodIdsOf(observation, staged),
    // 读不出的活动 Demand（又没有恢复记录）与域：不是空闲（L12 D2）。
    unavailableDemands: (observation.demands.value ?? [])
      .filter(
        (demand) =>
          (demand.route === null || demand.next === null) && !recoveries.has(demand.demandId),
      )
      .map((demand) => demand.demandId),
    unavailableDomains: [
      ...(observation.demands.status === "observed" ? [] : (["demands"] as const)),
      ...(observation.board.status === "observed" ? [] : (["board"] as const)),
    ],
    projectionPagesUnsafe: projectionPagesUnsafe(context),
  });
}

/**
 * 创建或关闭到一半的 worktree pod 的一步（1.4.12 批 E3d，L11 G1）：与 pod 工具变更之后的 `next` 同一个函数
 * （`podNext`）。创建中的 pod 只在名下还没有活动 Demand 时算，一步是登记它未登记的窗口（有了 Demand 的照旧走
 * `unregisteredWindows`）；退役逐个绑定的窗口；处置检出与第二段 close 以 pod 为主语。绑定没观察到时状态是 null，
 * 没有这一步。
 */
function podLifecycleOf(
  pods: readonly Readonly<ObservedPod>[],
  windows: readonly WakeflowConfigWindow[],
): PodLifecycleStep[] {
  // Test 的启动目录取自产品窗口登记的回执（windows-and-pods.md）。
  const group = { controller: 0, design: 0, product: 1, test: 2 };
  return pods.flatMap((pod) => {
    const next = podNext(pod);
    if (pod.pod.placement !== "worktree" || next.frontier === null) return [];
    const registration = next.frontier === "pod-window-registration";
    const subjects = registration
      ? pod.activeDemandId === null
        ? windows
            .filter((w) => w.podId === pod.pod.podId && !pod.boundWindowIds.includes(w.windowId))
            .sort((a, b) => group[a.role] - group[b.role] || a.windowId.localeCompare(b.windowId))
            .map((w) => w.windowId)
        : []
      : next.frontier === "pod-window-decommission"
        ? pod.boundWindowIds.toSorted()
        : [pod.pod.podId];
    if (subjects.length === 0) return [];
    const { frontier, owner, suggestedTool: tool } = next;
    return [{ podId: pod.pod.podId, frontier, owner, tool, subjects }];
  });
}

/**
 * 看板顺序里的 pending 包，各带并入的目标与父需求是否撤回了（L12 D5、H37）；并入的目标的 pod 取自归档观察已经读过的
 * 清单（`podIdByDemandId`），没读到就不带——不知道。
 */
function pendingPackagesOf(
  observation: Readonly<WorkspaceObservation>,
  snapshot: SliceContext["snapshot"],
): NextActionInput["pendingPackages"] {
  const states = observation.board.value?.states ?? [];
  const podIdByDemandId = observation.archives.value?.podIdByDemandId ?? {};
  return pendingInBoardOrder(states).map((state) => {
    const attachTo = supplementAttachTarget(states, state);
    const podId =
      typeof attachTo === "string" && Object.hasOwn(podIdByDemandId, attachTo)
        ? podIdByDemandId[attachTo]
        : undefined;
    // 续接读同一份清单的 `podId`（`archivedPodId`）：它不在配置里时续接以 `pod-unknown` 拒绝（L11 E1，决定 15）。
    const podUnknown = podId !== undefined && !Object.hasOwn(snapshot.indexes.podById, podId);
    return {
      requirementId: state.requirementId,
      ...(attachTo === undefined ? {} : { attachToDemandId: attachTo }),
      ...(podId === undefined ? {} : { podId }),
      ...(parentWithdrawalOf(states, state) === null ? {} : { stranded: true }),
      ...(podUnknown ? { podUnknown: true } : {}),
    };
  });
}

/**
 * 现在能认领一个需求包的 pod，逐 pod 算（L12 D5；批 E3 可以收窄到调用者的 pod）：开着、primary 或已就绪、名下没有
 * 活动集合里的 Demand 根（`pod-busy` 的同一条：根还在就占着 pod），也没有只留下暂存根的创建。pod、Demand 或暂存
 * 读不出、有 Demand 读不出它的 pod 时为 null——不知道，认领照旧列出，由认领的预览说。生命周期日志不在这里看：它的
 * 恢复没有根时不带 pod，对谁都排在认领之前。比认领的预览窄一处：预览也收还在 `creating` 的 worktree
 * pod（`deriveCreationBlockers` 不看就绪），这里要它已就绪，所以认领在它就绪之后才列出。
 */
function claimablePodIdsOf(
  observation: Readonly<WorkspaceObservation>,
  staged: StagedCreations,
): readonly string[] | null {
  if (
    observation.pods.status !== "observed" ||
    observation.demands.status !== "observed" ||
    staged === null
  ) {
    return null;
  }
  // 只有暂存根的创建占着标记记下的 pod（`pod-busy` 的同一份标记，H45）。
  const occupied = new Set<string>(staged.map((creation) => creation.podId));
  for (const demand of observation.demands.value ?? []) {
    if (demand.loaded === null) return null;
    occupied.add(demand.loaded.identity.podId);
  }
  return (observation.pods.value ?? [])
    .filter(
      (pod) =>
        pod.pod.lifecycle === "open" &&
        (pod.pod.placement === "primary" || pod.state === "ready") &&
        !occupied.has(pod.pod.podId),
    )
    .map((pod) => pod.pod.podId)
    .sort();
}

/**
 * 已归档 Demand 的下一步：根已退役而日志还在时先把被打断的事务收尾；否则没有 Controller 的下一步（1.4.12 批 E2a，
 * L10 C1）——续接从使用者的愿望开始，路线里没有它。
 */
function archivedNext(recovery: Readonly<DemandRecovery> | undefined): Readonly<NextProjection> {
  return recovery === undefined ? NO_NEXT : recoveryNext(recovery);
}

/**
 * 活动集合里一个 Demand 的路线一节：路线与 `next` 是同一次观察读出的。它的一个目标的窗口换绑之后还没重新准备时，
 * `next` 是那个目标的准备（1.4.12 E3c，H40），与 inspect 给那个窗口的同一步；被打断的事务先收尾。先后在纯函数
 * `demandRouteNext` 里。
 */
function activeRouteSection(
  active: Readonly<ObservedDemand>,
  recovery: Readonly<DemandRecovery> | undefined,
  windows: readonly Readonly<WindowRouteInput>[],
): Readonly<{ route: unknown; archive: unknown; next: Readonly<NextProjection> }> {
  // 停在被打断的事务上：读不出的根不再只是拒绝，下一步指向接手的 recover（有路线时路线照给）。
  const recovered = recovery === undefined ? null : recoveryNext(recovery);
  const next = demandRouteNext(recovered, active.next, windows, active.demandId);
  if (next === null || (recovered === null && active.route === null)) {
    // 读不出它的那个错误作 cause：这个 Demand 卡在哪一步由 `causeReason` 说（L24）。
    fail("precondition-failed", "demand-unavailable", "$request.demandId", {
      ...(active.cause === null ? {} : { cause: active.cause }),
    });
  }
  return Object.freeze({ route: active.route, archive: null, next });
}

async function routeSection(
  context: SliceContext,
  demandId: WakeflowDurableId<"demand"> | undefined,
  recoveries: DemandRecoveries,
  windows: readonly Readonly<WindowRouteInput>[],
): Promise<Readonly<{ route: unknown; archive: unknown; next: Readonly<NextProjection> | null }>> {
  if (demandId === undefined) return Object.freeze({ route: null, archive: null, next: null });
  const recovery = recoveries.get(demandId);
  // demands 域读不出时"不在活动集合里"不是事实：别让一个还活着的 Demand 显示成 not-found。
  const domain = context.observation.demands;
  if (domain.status !== "observed") {
    fail("precondition-failed", "demands-unavailable", "$request.demandId");
  }
  const active = (domain.value ?? []).find((demand) => demand.demandId === demandId);
  if (active !== undefined) return activeRouteSection(active, recovery, windows);
  const archive = await locateLatestDemandArchive(
    context.ledgerRoot,
    demandId,
    context.options.signal,
  );
  if (archive === null) fail("not-found", "demand-unknown", "$request.demandId");
  // 裁决 R8（复审 G7/G1）：归档回执带业务读回——标题、目标、测试模式、证据数、verify 计数、已接受目标的落点。
  const readback = await describeDemandArchive(context.ledgerRoot, archive, context.options.signal);
  return Object.freeze({
    route: null,
    archive: {
      demandId: archive.demandId,
      outcome: archive.outcome,
      archiveRef: archive.archiveRef,
      archivedAt: archive.archivedAt,
      terminalEvent: archive.terminalEvent,
      manifestDigest: archive.manifestDigest,
      title: readback.title,
      goal: readback.goal,
      testingMode: readback.testingMode,
      evidenceCount: readback.evidenceCount,
      verify: archive.verify,
      acceptedTargets: readback.acceptedTargets,
    },
    next: archivedNext(recovery),
  });
}

/** 每个域的观察状态都要看得见（§13.94 D1）：空列表与"读不出"必须能分辨，而不是只有 overall 暗示。 */
function domainViews(context: SliceContext) {
  const { observation, projection } = context;
  return {
    demands: { status: observation.demands.status, issue: observation.demands.issue },
    claims: { status: observation.claims.status, issue: observation.claims.issue },
    pods: { status: observation.pods.status, issue: observation.pods.issue },
    projection: { status: projection.status, issue: projection.issue },
    windowRuntime: windowRuntimeDomainView(observation),
    archives: archivesDomainView(observation),
  };
}

/**
 * 归档域（§13.130）：读不出沿用观察的 issue；读得出但有归档读不出时仍是 observed，issue 报出
 * 读不出的条数——那几个归档里的已接受分支这一轮看不见，不等于没有。
 */
function archivesDomainView(observation: Readonly<WorkspaceObservation>) {
  const archives = observation.archives;
  const unreadable = archives.value?.unreadable ?? 0;
  return {
    status: archives.status,
    issue: archives.issue ?? (unreadable > 0 ? `archives:unreadable-${unreadable}` : null),
  };
}

const LEGACY_RESIDUE_MAXIMUM_ITEMS = 64;

/**
 * 遗留残留（ADR-0020，F4，§13.168）：旧插件留下的内容，用户所有的发现，只报告——给出根、文件与行号，
 * Controller 转告用户自己删；status 不替任何根写东西。读不出的计数单独报出，不是"没有"。
 */
function legacyResidueView(observation: Readonly<WorkspaceObservation>) {
  const scan = observation.legacyResidue;
  const items = capStatusList(scan.value?.items ?? [], LEGACY_RESIDUE_MAXIMUM_ITEMS);
  return {
    status: scan.status,
    issue: scan.issue,
    items: items.entries.map((item) => ({
      root: item.root,
      kind: item.kind,
      path: item.path,
      line: item.line,
      detail: item.detail,
    })),
    itemsOmitted: items.omitted + (scan.value?.omitted ?? 0),
    unreadable: scan.value?.unreadable ?? 0,
  };
}

async function assembleStatus(context: SliceContext, request: StatusRequest) {
  const { observation, snapshot } = context;
  const runtime = readRuntime(context);
  // 终态没有下一步动作：工作区已停用，next 无 owner（ADR-0024）。
  const journals = context.detached ? null : await journalDirectory(context);
  const staged = await stagedCreationsOf(context);
  const recoveries = context.detached
    ? NO_DEMAND_RECOVERIES
    : await demandRecoveries(context, journals, staged);
  const routes = windowRoutesOf(context, await windowJudgmentsOf(context, runtime));
  const unscoped = context.detached
    ? null
    : nextActionInput(
        context,
        runtime,
        recoveries,
        await lifecycleResidueNeedsMaintenance(context, journals),
        routes,
        staged,
      );
  // 认出的 Controller 的 pod（ADR-0010 D3）：它自己 pod 的事排在前面、`next` 取它自己 pod 的第一项；别的调用者照旧。
  const input =
    unscoped === null
      ? null
      : {
          ...unscoped,
          callerPodId: callerControllerPodId(context.snapshot, context.options.caller),
        };
  const actions = input === null ? [] : deriveNextActions(input);
  const section = await routeSection(context, request.demandId, recoveries, routes.routes);
  const claims = claimViews(observation);
  const repositories = repositoryViews(observation);
  const unmergedAccepted = unmergedAcceptedViews(observation);
  // 每个数组都有 wire 上限：越界的结果会被整份拒绝，所以先确定性排序再截断并报出略去的条数。
  const demands = capStatusList(
    [...(observation.demands.value ?? [])]
      .sort((left, right) => left.demandId.localeCompare(right.demandId))
      .map((demand) => demandView(demand, recoveries.get(demand.demandId))),
    STATUS_LIST_MAXIMUMS.demands,
  );
  const everyWindow = windowViews(context);
  const summary = request.detail === "summary";
  // 被窗口路线点名的窗口（被清空、不在场、检出没了、换了对话）摘要档也列出，尽管它的投影、认领与运行身份可能都没有异样。
  const listedWindows = summary
    ? everyWindow.filter(
        (window) => windowNeedsHandling(window) || routes.named.has(window.windowId),
      )
    : everyWindow;
  const windows = capStatusList(listedWindows, STATUS_LIST_MAXIMUMS.windows);
  const pods = capStatusList(podViews(context), STATUS_LIST_MAXIMUMS.pods);
  return {
    kind: "WakeflowStatus",
    schemaVersion: WAKEFLOW_OBSERVATION_PUBLIC_SCHEMA_VERSION,
    tool: STATUS_CONTRACT.name,
    observedAt: observation.observedAt,
    overall: overallOf(context),
    config: {
      schemaVersion: snapshot.model.schemaVersion,
      programId: snapshot.model.program.programId,
      displayName: snapshot.model.program.displayName,
      language: snapshot.model.presentation.language,
      configDigest: snapshot.configDigest,
      pods: snapshot.model.pods.length,
      windows: snapshot.model.topology.windows.length,
      repositories: snapshot.model.topology.repositories.length,
    },
    board: boardView(observation),
    demands: demands.entries,
    windows: windows.entries,
    // 只在摘要档出现：完整档的结果与此前逐字节相同。
    ...(summary
      ? { detail: "summary" as const, windowsQuiet: everyWindow.length - listedWindows.length }
      : {}),
    claims: claims.entries,
    pods: pods.entries,
    repositories: repositories.entries,
    hooks: hookViews(observation),
    unmergedAccepted: unmergedAccepted.entries,
    domains: domainViews(context),
    runtime: runtime.view,
    maintenance: maintenanceView(context.maintenance),
    hostAssets: observation.assets.map((asset) => ({
      hostId: asset.hostId,
      status: asset.status,
      settings: asset.settings,
      companion: asset.companion,
    })),
    legacyResidue: legacyResidueView(observation),
    truncated: {
      demands: demands.omitted,
      windows: windows.omitted,
      claims: claims.omitted,
      pods: pods.omitted,
      repositories: repositories.omitted.repositories,
      worktrees: repositories.omitted.worktrees,
      unmergedAccepted: unmergedAccepted.omitted,
      archives: observation.archives.value?.skipped ?? 0,
    },
    projection: projectionView(context),
    policy: observation.policy,
    route: section.route,
    archive: section.archive,
    next:
      section.next ??
      (input === null ? DETACHED_WORKSPACE_NEXT : callerNextFromActions(input, actions)),
    nextActions: actions,
  };
}

/** `wakeflow_status` 的读规格；登记在本切片的 `tool.ts`。status 与 verify 各自观察一次。 */
export const STATUS_SPEC: ReadToolSpec<StatusRequest, SliceContext> = {
  open: (root, _request, host, execution) => openContext(root, host, execution),
  close: closeWakeflowWorkspaceAuthority,
  privateValues,
  body: assembleStatus,
};

// ---- verify ----------------------------------------------------------------------

async function configRecheck(context: SliceContext): Promise<WorkspaceGateFacts["configRecheck"]> {
  try {
    const current = await readWakeflowConfigAuthoritySnapshot(
      context.root,
      signalOptions(context.options.signal),
    );
    return current.configDigest === context.snapshot.configDigest ? "current" : "changed";
  } catch (error: unknown) {
    failIfAborted(error);
    return "unavailable";
  }
}

/**
 * 私有树的模式普查（§13.124 D8，§13.130）：安全漂移或不安全节点让 local-layout 门带数量与区域
 * （前三段路径，至多三个）点名，例如 `private-mode-drift-12:.wakeflow-local/runtime`；安全漂移由
 * reconcile 收回，不安全节点只报告。普查读不出不遮蔽布局预览。
 */
async function privateModeCodes(context: SliceContext): Promise<readonly string[]> {
  try {
    const census = await inspectWakeflowPrivateModes(
      context.root,
      signalOptions(context.options.signal),
    );
    const named = (prefix: string, paths: Parameters<typeof wakeflowPrivateModeAreas>[0]) =>
      `${prefix}-${paths.length}:${wakeflowPrivateModeAreas(paths)
        .map((area) => area.replace(/[^A-Za-z0-9./-]/gu, "-"))
        .join(",")}`;
    if (census.status === "unsafe")
      return Object.freeze([named("private-mode-unsafe", census.unsafe)]);
    if (census.status === "safe-drift") {
      return Object.freeze([
        named(
          "private-mode-drift",
          census.drifted.map((entry) => entry.resourcePath),
        ),
      ]);
    }
    return Object.freeze([]);
  } catch (error: unknown) {
    failIfAborted(error);
    return Object.freeze([]);
  }
}

/**
 * local-layout 门的事实（§13.94 D3）：静态资源矩阵经宿主中立的零写对账预览核对——当前配置、
 * 当前宿主 profile 与全部宿主 profile；ready 且没有计划步骤才是 ready，否则 blocked 并带阻塞码
 * 与步骤种类；预览本身抛错即 unavailable。
 */
async function localLayout(context: SliceContext): Promise<WorkspaceGateFacts["local"]> {
  const modes = await privateModeCodes(context);
  if (modes.length > 0) return Object.freeze({ status: "blocked" as const, codes: modes });
  try {
    const preview = await previewWakeflowStaticMaterialization(context.root, {
      action: "reconcile",
      desiredConfig: null,
      currentHostProfile: context.current.resourceProfile,
      hostProfiles: Object.freeze(context.hosts.map((host) => host.resourceProfile)),
      ...signalOptions(context.options.signal),
    });
    const ready = preview.status === "ready" && preview.steps.length === 0;
    return Object.freeze({
      status: ready ? ("ready" as const) : ("blocked" as const),
      codes: Object.freeze([
        ...preview.blockerCodes,
        ...preview.steps.map((step) => `step:${step.kind}`),
      ]),
    });
  } catch (error: unknown) {
    failIfAborted(error);
    return Object.freeze({ status: "unavailable" as const, codes: Object.freeze([]) });
  }
}

async function ledgerLayout(context: SliceContext): Promise<string> {
  try {
    return (await inspectLedgerAuthorityLayout(context.ledgerRoot, context.options.signal)).status;
  } catch (error: unknown) {
    failIfAborted(error);
    return "unavailable";
  }
}

/** primary pod 的主检出：`.git` 缺失或是 worktree 指针即 false；其他读不出为 null（未观察）。 */
function primaryCheckoutsOf(
  repositories:
    | readonly Readonly<{ readonly status: string; readonly issue: string | null }>[]
    | null,
): boolean | null {
  if (repositories === null) return null;
  let unobserved = false;
  for (const repository of repositories) {
    if (repository.status === "observed") continue;
    if (repository.issue === "git-directory-missing" || repository.issue === "root-is-worktree") {
      return false;
    }
    unobserved = true;
  }
  return unobserved ? null : true;
}

/**
 * verify 的"还留着的日志"：Demand 不在活动集合里的，加上活动 Demand 名下点得出恢复出口的。活动 Demand
 * 名下点不出出口的日志（终态事件没有提交的旧意图）不算：下一次完成、取消或续接会改写它。
 */
function pendingJournals(
  journals: readonly string[] | null,
  activeDemandIds: ReadonlySet<string>,
  recoveries: DemandRecoveries,
): readonly string[] | null {
  if (journals === null) return null;
  return journals.filter((demandId) => !activeDemandIds.has(demandId) || recoveries.has(demandId));
}

/**
 * 点得出生命周期恢复、名下却没有日志文件的 Demand（日志被删掉了，B21）：不报它，每道门都绿、verify 的下一步
 * 为空，而 status 指着它的 recover。目录读不出时不报（门已经是 unavailable）。
 */
function lifecycleWithoutJournal(
  journals: Readonly<LifecycleJournalDirectory> | null,
  recoveries: DemandRecoveries,
): readonly string[] {
  if (journals === null) return [];
  const present = new Set<string>(journals.demandIds);
  return [...recoveries.values()]
    .filter(
      (recovery) =>
        recovery.reason === "lifecycle-journal-unusable" && !present.has(recovery.demandId),
    )
    .map((recovery) => recovery.demandId)
    .sort();
}

/** 一个活动 Demand 在 verify 里的加读：治理层的门报告，加流里写者戳的版本轴（C11）。 */
interface DemandVerifyReading {
  /** 复用 demand 切片的门（治理层）：不扫描负载正文，所以没有 payload-privacy 门；根读不出为 null。 */
  readonly report: Readonly<VerifyReport> | null;
  /** 流里全部提交 `writer.version` 的最高值（没有戳为 null）；流读不出即 unavailable。 */
  readonly writer: WorkspaceGateFacts["demands"][number]["writer"];
}

const UNREADABLE_WRITER: DemandVerifyReading["writer"] = Object.freeze({
  status: "unavailable",
  newestVersion: null,
});
const UNREADABLE_DEMAND_READING: Readonly<DemandVerifyReading> = Object.freeze({
  report: null,
  writer: UNREADABLE_WRITER,
});

async function readDemandForVerify(
  context: SliceContext,
  demand: Readonly<ObservedDemand>,
): Promise<Readonly<DemandVerifyReading>> {
  if (demand.loaded === null) return UNREADABLE_DEMAND_READING;
  let demandRoot: RootedDirectory | null = null;
  let writer: DemandVerifyReading["writer"] = UNREADABLE_WRITER;
  try {
    demandRoot = await openDemandOperationRoot(context.root, demand.demandId);
    // 写者戳先于门报告：只读提交、不回放，根一打开就能读；之后门报告失败也不改变它。
    const writers = await new DemandEventSourcingRepository(demandRoot).readWriters(
      signalOptions(context.options.signal),
    );
    writer = Object.freeze({
      status: "observed",
      newestVersion: newestWakeflowArtifactVersion(writers.map((entry) => entry?.version ?? null)),
    });
    const loaded = await loadDemandEventSourcingRootAuthority(
      demandRoot,
      new LedgerAuthorityStore(context.ledgerRoot),
      signalOptions(context.options.signal),
    );
    const claim = await readRequirementClaimState(
      context.root,
      loaded.identity.source.requirementId,
      context.options.signal,
    );
    const report = await evaluateVerifyGates({
      workspaceRoot: context.root,
      ledgerRoot: context.ledgerRoot,
      snapshot: context.snapshot,
      demandRoot,
      loaded,
      claim,
      windowIds: demandWindowIds(loaded.aggregate.state),
      payloadBlockers: null,
      signal: context.options.signal,
    });
    return Object.freeze({ report, writer });
  } catch (error: unknown) {
    failIfAborted(error);
    return Object.freeze({ report: null, writer });
  } finally {
    if (demandRoot !== null) await closeDemandOperationRoot(demandRoot);
  }
}

/**
 * 维护事务残留里写者戳版本的最高值（C11）：维护协议读不出即 unavailable；没有残留、残留没有戳或戳读不出
 * 为 null。只看 `intent` 类残留，并且只读出戳本身——另一版制品写的 intent 本构建未必解析得了，戳照样
 * 读得出。零写。
 */
async function maintenanceWriterFacts(
  context: SliceContext,
): Promise<WorkspaceGateFacts["maintenanceWriter"]> {
  if (context.maintenance.status !== "observed") return UNREADABLE_WRITER;
  const versions: (string | null)[] = [];
  for (const residue of context.maintenance.residues) {
    if (residue.kind !== "intent") continue;
    const writer = await peekWakeflowMaintenanceIntentWriter(context.root, residue.operationId);
    versions.push(writer?.version ?? null);
  }
  return Object.freeze({
    status: "observed",
    newestVersion: newestWakeflowArtifactVersion(versions),
  });
}

function gateStatus(report: Readonly<VerifyReport> | null, name: string): VerifyGateStatus {
  const found = report?.gates.find((entry) => entry.gate === name);
  return found?.status ?? "unavailable";
}

async function gateFacts(
  context: SliceContext,
  readings: ReadonlyMap<string, Readonly<DemandVerifyReading>>,
  journals: Readonly<LifecycleJournalDirectory> | null,
  recoveries: DemandRecoveries,
  routes: Readonly<WindowRoutes>,
): Promise<Readonly<WorkspaceGateFacts>> {
  const { observation, snapshot } = context;
  const demands = observation.demands.value ?? [];
  const activeIds = new Set<string>(demands.map((demand) => demand.demandId));
  const board = observation.board.value;
  const orphans = new Set(orphanWorkClaims(observation).map((claim) => claim.claimId));
  const bindingsObserved = observation.bindings.every((host) => host.status === "observed");
  const bound = new Set(
    observation.bindings.flatMap((host) => host.bindings.map((b) => b.windowId)),
  );
  const repositories = observation.repositories.value;
  const demandsObserved = observation.demands.status === "observed";
  const runtime = readRuntime(context);
  return Object.freeze({
    runtime: {
      server:
        context.runtime.artifact === null
          ? null
          : {
              version: runtime.version,
              manifestDigest: runtime.view.artifactManifestDigest,
              onDiskDigest: runtime.onDiskDigest,
              newestSessionStartVersion: runtime.newestSessionStartVersion,
            },
      // 只数路线是 Controller 换代的窗口：与 status 的汇总项同一组（不在场的、交给使用者的、被清空的不在内）。
      staleWindows: [...controllerRestartWindows(routes.routes)],
      refreshPendingWindows: staleWindowIdsByRefresh(context).pending,
      unverifiedWindows: runtimeWindowIds(context, "unverified"),
    },
    domains: {
      demands: { status: observation.demands.status, issue: observation.demands.issue },
      claims: { status: observation.claims.status, issue: observation.claims.issue },
      pods: { status: observation.pods.status, issue: observation.pods.issue },
    },
    configRecheck: await configRecheck(context),
    configRef: WAKEFLOW_CONFIG_FILE_REF,
    configDigest: snapshot.configDigest,
    layout: observation.layout.value?.status ?? "unavailable",
    local: await localLayout(context),
    ledger: await ledgerLayout(context),
    board: {
      status: observation.board.status,
      skipped: board?.skipped ?? 0,
      indexCurrent: board === null ? null : board.indexDigest === board.expectedIndexDigest,
      // 活动 Demand 集合读不出时这道对账无从做起；门自己会因 demands 域不可用而 unavailable。
      claimedWithoutRoot: demandsObserved
        ? (board?.states ?? [])
            .filter(
              (state): state is typeof state & { claim: NonNullable<typeof state.claim> } =>
                state.status === "claimed" &&
                state.claim !== null &&
                !activeIds.has(state.claim.demandId),
            )
            .map((state) => state.claim.demandId)
        : [],
    },
    demands: demands.map((demand) => {
      const reading = readings.get(demand.demandId) ?? UNREADABLE_DEMAND_READING;
      return {
        demandId: demand.demandId,
        status: demand.status,
        audit: gateStatus(reading.report, "demand-root-audit"),
        evidence: gateStatus(reading.report, "evidence-integrity"),
        writer: reading.writer,
      };
    }),
    pendingJournals: pendingJournals(journals?.demandIds ?? null, activeIds, recoveries),
    lifecycleWithoutJournal: lifecycleWithoutJournal(journals, recoveries),
    foreignJournals: journals?.foreign ?? 0,
    recoveries: recoveryActions(recoveries),
    maintenanceWriter: await maintenanceWriterFacts(context),
    claims: (observation.claims.value?.claims ?? []).map((claim) => ({
      windowId: claim.windowId,
      orphan: orphans.has(claim.claimId),
    })),
    claimsUnreadable: observation.claims.value?.unreadable ?? 0,
    hooks: observation.hooks.map((host) => ({
      hostId: host.hostId,
      current: host.current,
      status: host.status,
      directory: host.directory,
      records: host.records,
      skipped: host.skipped,
      stageResidue: host.stageResidue,
      writeFailures: host.writeFailures,
      latestWriteFailureAt: host.latestWriteFailureAt,
    })),
    windows: snapshot.model.topology.windows.map((window) => ({
      windowId: window.windowId,
      identity: bound.has(window.windowId)
        ? ("registered" as const)
        : bindingsObserved
          ? ("unregistered" as const)
          : ("unobserved" as const),
    })),
    windowRuntime: observation.projections.map((host) => ({
      hostId: host.hostId,
      status: host.status,
      issue: host.issue,
      windows: host.windows.map((window) => ({
        windowId: window.windowId,
        status: window.status,
      })),
    })),
    pods: (observation.pods.value ?? []).map((pod) => ({
      podId: pod.pod.podId,
      placement: pod.pod.placement,
      lifecycle: pod.pod.lifecycle,
      state: pod.state ?? ("unobserved" as const),
      worktrees: pod.pod.worktrees.map((worktree) => {
        const receipt = pod.receipts.find(
          (entry) => entry.receipt.repositoryId === worktree.repositoryId,
        );
        return {
          repositoryId: worktree.repositoryId,
          receipt: receiptStateView(receipt?.checkout),
        };
      }),
    })),
    primaryCheckouts: primaryCheckoutsOf(repositories),
    assets: observation.assets.map((asset) => ({
      hostId: asset.hostId,
      status: asset.status,
      settings: asset.settings,
      companion: asset.companion,
    })),
    legacyResidue: {
      status: observation.legacyResidue.status,
      items: observation.legacyResidue.value?.items.length ?? 0,
    },
    projection: {
      status: context.projection.status,
      targets: (context.projection.value ?? []).map((target) => ({
        resourcePath: target.resourcePath,
        status: target.status,
        reason: target.reason,
        digest: target.currentDigest,
      })),
    },
  });
}

/** 带 demandId 的 verify 附该 Demand 的门：活动即 current，归档即 archived，都不是即 unknown。 */
async function verifyDemandSection(
  context: SliceContext,
  demandId: WakeflowDurableId<"demand">,
  readings: ReadonlyMap<string, Readonly<DemandVerifyReading>>,
): Promise<unknown> {
  // 活动集合本身读不出时不能替这个 Demand 下结论：它可能活着，只是这轮看不见（与 status 同一裁决）。
  if (!readings.has(demandId) && context.observation.demands.status !== "observed") {
    fail("precondition-failed", "demands-unavailable", "$request.demandId");
  }
  // 在活动集合里但读不出（报告为 null）仍然是 current：它不是归档，也不是未知，只是这轮没有门。
  if (readings.has(demandId)) {
    const report = readings.get(demandId)?.report ?? null;
    return {
      demandId,
      status: "current",
      gates: report?.gates ?? [],
      observationDigest: report?.observationDigest ?? null,
    };
  }
  const archive = await locateLatestDemandArchive(
    context.ledgerRoot,
    demandId,
    context.options.signal,
  );
  return {
    demandId,
    status: archive === null ? "unknown" : "archived",
    gates: [],
    observationDigest: null,
  };
}

async function assembleVerify(context: SliceContext, request: VerifyRequest) {
  const demands = context.observation.demands.value ?? [];
  const readings = new Map<string, Readonly<DemandVerifyReading>>();
  for (const demand of demands)
    readings.set(demand.demandId, await readDemandForVerify(context, demand));
  const journals = context.detached ? EMPTY_JOURNAL_DIRECTORY : await journalDirectory(context);
  const recoveries = await demandRecoveries(context, journals, await stagedCreationsOf(context));
  // 窗口的路线与 status 同一份判断：verify 数的重启集合与开窗口的出路都取自它。
  const routes = windowRoutesOf(context, await windowJudgmentsOf(context, readRuntime(context)));
  const launches = launchCheckoutsOf(context, routes);
  // 终态只报一门且通过（ADR-0024）：已停用的工作区不再评布局、投影与宿主资产。
  const gates = context.detached
    ? detachedWorkspaceGates(WAKEFLOW_DETACHED_CONFIG_FILE_REF, context.snapshot.configDigest)
    : withGateRepairs(
        deriveWorkspaceGates(await gateFacts(context, readings, journals, recoveries, routes)),
        artifactServerRefreshOwnerOf(context),
        recoveryActions(recoveries),
        launches,
      );
  const { ok, summary } = summarizeGates(gates);
  const demandSection =
    request.demandId === undefined
      ? null
      : await verifyDemandSection(context, request.demandId, readings);
  // 维护占着工作区时不点 Demand 的恢复：它会被维护的保留挡下，先做的是维护。
  const namedRecoveries = maintenanceReservesWorkspace(context.maintenance)
    ? []
    : recoveryActions(recoveries);
  return {
    kind: "WakeflowVerification",
    schemaVersion: WAKEFLOW_OBSERVATION_PUBLIC_SCHEMA_VERSION,
    tool: VERIFY_CONTRACT.name,
    observedAt: context.observation.observedAt,
    configDigest: context.snapshot.configDigest,
    ok,
    summary,
    gates,
    demand: demandSection,
    repairsApplied: false,
    observationDigest: computeGatesDigest(gates),
    next: context.detached
      ? DETACHED_WORKSPACE_NEXT
      : verifyNext(gates, artifactServerRefreshOwnerOf(context), namedRecoveries, launches),
  };
}

/**
 * 在旧制品下启动的绑定窗口按其宿主画像的 `surfaces.runtimeRefresh` 分两类：`controller-in-place` 的由
 * Controller 重启（门失败、逐窗口路线）；其余的由宿主在窗口的下一回合自行换代（只作信息）。画像由观察准入
 * 按工作区配置选出，这里不认识传输名。
 */
function staleWindowIdsByRefresh(
  context: SliceContext,
): Readonly<{ readonly restart: readonly string[]; readonly pending: readonly string[] }> {
  const restart: string[] = [];
  const pending: string[] = [];
  for (const windowId of runtimeWindowIds(context, "stale")) {
    const hostId = windowBindingOf(context.observation, windowId)?.hostId;
    const refresh = hostOf(context, hostId)?.resourceProfile.surfaces.runtimeRefresh;
    (refresh === "controller-in-place" ? restart : pending).push(windowId);
  }
  return Object.freeze({ restart: Object.freeze(restart), pending: Object.freeze(pending) });
}

/**
 * 路线是 Controller 开窗口的检出，写成 pod-execution-location 门码的前缀 `<podId>:<repositoryId>`：检出没了的
 * 码只在这时归 `window-launch`。
 */
function launchCheckoutsOf(context: SliceContext, routes: Readonly<WindowRoutes>): string[] {
  const launches = new Set(controllerLaunchWindows(routes.routes));
  return (context.observation.pods.value ?? []).flatMap(({ pod }) =>
    pod.worktrees
      .filter((worktree) => launches.has(worktree.windowId))
      .map((worktree) => `${pod.podId}:${worktree.repositoryId}`),
  );
}

/** 过期服务进程由谁换代：本进程所属宿主选出的画像的 `surfaces.runtimeRefresh`（C17）。 */
function artifactServerRefreshOwnerOf(context: SliceContext): "controller" | "user" {
  return context.current.resourceProfile.surfaces.runtimeRefresh === "controller-in-place"
    ? "controller"
    : "user";
}

function computeGatesDigest(
  gates: readonly Readonly<{
    readonly name: string;
    readonly status: string;
    readonly code: string | null;
  }>[],
): string {
  return computeCanonicalJsonSha256Digest({
    kind: "WakeflowVerificationObservation",
    gates: gates.map((entry) => ({ name: entry.name, status: entry.status, code: entry.code })),
  });
}

/** `wakeflow_verify` 的读规格；登记在本切片的 `tool.ts`。 */
export const VERIFY_SPEC: ReadToolSpec<VerifyRequest, SliceContext> = {
  open: (root, _request, host, execution) => openContext(root, host, execution),
  close: closeWakeflowWorkspaceAuthority,
  privateValues,
  body: assembleVerify,
};
