import path from "node:path";
import type { WakeflowConfigPod } from "../../configuration/wakeflow-config.js";
import type { WakeflowConfigAuthoritySnapshot } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { openWakeflowWorkspaceAuthority } from "../../configuration/wakeflow-workspace-authority.js";
import { computeCanonicalJsonSha256Digest } from "../../foundation/crypto/canonical-json-sha256.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import {
  type JsonObject,
  type JsonValue,
  parseJsonValue,
} from "../../foundation/data/json-value.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { observeRealPathOrNull } from "../../foundation/filesystem/absolute-node-observation.js";
import { readDeterministicJsonFile } from "../../foundation/filesystem/deterministic-json-file.js";
import { createFileAtomically } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import {
  DurableDirectoryMaterializationError,
  materializeDirectoryPath,
} from "../../foundation/filesystem/durable-directory-materialization.js";
import { ExactRegularFileUnlinkError } from "../../foundation/filesystem/exact-regular-file-unlink.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../../foundation/filesystem/portable-resource-path.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { StableFileReadError } from "../../foundation/filesystem/stable-file-read.js";
import type { UuidV4Factory } from "../../foundation/identity/uuid-v4.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import { parseByteCount } from "../../foundation/numeric/byte-count.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import { readUtcWallClock, type UtcWallClock } from "../../foundation/time/wall-clock.js";
import type { OperationToolSpec } from "../../application/command/tool-definition.js";
import {
  observeRepositoryPointers,
  type RepositoryPointerObservation,
} from "../../application/observation/repository-pointer-observation.js";
import {
  assembleWindowFacts,
  type WindowCheckoutSource,
  windowCheckoutFacts,
  windowGoneByRecords,
} from "../../application/observation/window-facts.js";
import {
  judgeWindow,
  type WindowDeliveryFacts,
  type WindowVerdict,
} from "../../application/observation/window-judgment.js";
import { deriveWindowRuntime } from "../../application/observation/window-runtime.js";
import { createClearedSessionLinkBuilder } from "../../application/observation/cleared-session-link.js";
import {
  clearedSessionChainOf,
  windowSessionChoicesOf,
} from "../../application/observation/window-session-choices.js";
import {
  createWindowSessionFactsBuilder,
  NO_WINDOW_SESSION_FACTS,
  type WindowSessionIndex,
} from "../../application/observation/window-session-facts.js";
import {
  type EarlierBindingDelivery,
  observeEarlierBindingDelivery,
  observeWindowDelivery,
} from "../../application/observation/window-delivery-facts.js";
import type { CommandExecution, WakeflowCallerWindow } from "../../kernel/command-shell.js";
import { fail, failIo, failLockUnavailable, isWakeflowError } from "../../kernel/error.js";
import {
  isHelperObservationFileReference,
  readHelperObservationFile,
} from "../../kernel/helper-observation-file.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  type HostHookObservation,
  readHostHookObservations,
  scanHostHookObservations,
} from "../../kernel/hook-observations.js";
import { demandFinalRootRef, hostRuntimeRootRef } from "../../kernel/layout.js";
import type { NextProjection } from "../../kernel/next-projection.js";
import {
  type AdmittedPodWorktree,
  admitPodWorktreeObservation,
  candidateWorktreePaths,
  createPodWorktreeReceipt,
  findPodWorktreeReceiptByPath,
  listPodWorktreeReceipts,
  observeWorktreeCheckout,
  type PodWorktreeReceipt,
  writePodWorktreeReceipt,
} from "../../governance/pod/pod-worktree-receipts.js";
import {
  inspectWorkClaim,
  isReleasableOrphanWorkClaim,
  releaseWorkClaim,
  WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
  type WorkClaim,
} from "../../governance/delivery/work-claims.js";
import {
  resolveWakeflowHostView,
  type WakeflowHost,
  type WakeflowHostRuntime,
  type WakeflowHostView,
} from "../../workspace/host/wakeflow-host.js";
import {
  createWindowLocatorRecord,
  readWindowLocator,
  retireWindowLocator,
  type WindowLocatorRecord,
  writeWindowLocator,
} from "../../workspace/host-runtime/wakeflow-window-locator-store.js";
import type {
  WakeflowWindowLivenessInput,
  WakeflowWindowPresenceObservation,
  WakeflowWindowTransportPort,
} from "../../workspace/host-runtime/wakeflow-window-transport-port.js";
import {
  createWakeflowWindowHostBinding,
  type WakeflowWindowHostBinding,
  type WakeflowWindowHostBindingLaunch,
} from "../../workspace/window-runtime/wakeflow-window-host-binding.js";
import { createWakeflowWindowHostBindingId } from "../../contracts/identity/wakeflow-window-host-binding-id.js";
import {
  createWakeflowWindowHostBindingInStore,
  inspectWakeflowWindowHostBindingInventory,
  replaceWakeflowWindowHostBindingInStore,
  retireWakeflowWindowHostBindingInStore,
  type WakeflowWindowHostBindingStoreAuthority,
  type WakeflowWindowHostBindingStoreContext,
  WakeflowWindowHostBindingStoreError,
  withWakeflowWindowHostBindingStore,
} from "../../workspace/window-runtime/wakeflow-window-host-binding-store.js";
import {
  parseWakeflowWindowHostHandle,
  type WakeflowWindowHostHandle,
} from "../../workspace/window-runtime/wakeflow-window-host-identity-profile.js";
import {
  compileWakeflowWindowLaunchIntents,
  computeWakeflowWindowLaunchExecutionDigest,
  type WakeflowWindowLaunchIntent,
} from "../../workspace/window-runtime/wakeflow-window-launch-intent.js";
import {
  compileWakeflowWindowRuntimeDesiredTopology,
  type WakeflowWindowRuntimeDesiredWindow,
} from "../../workspace/window-runtime/wakeflow-window-runtime-desired-topology.js";
import {
  wakeflowWindowHostBindingRef,
  wakeflowWindowHostBindingRootRef,
} from "../../workspace/wakeflow-window-runtime-paths.js";
import {
  type WakeflowWindowResolvedLaunchValues,
  type WakeflowWindowSessionChoices,
  wakeflowWindowCarriedSessionChoices,
  wakeflowWindowCarriedSessionValues,
  wakeflowWindowPassedEffort,
} from "../../workspace/wakeflow-window-session-values.js";
import { compileWakeflowWindowRuntimeRegisteredProjectionEntry } from "../../workspace/window-runtime/wakeflow-window-runtime-registered-projection.js";
import {
  compileWakeflowWindowRuntimeUnregisteredProjectionSet,
  type WakeflowWindowRuntimeUnregisteredProjectionEntry,
} from "../../workspace/window-runtime/wakeflow-window-runtime-unregistered-projection.js";
import {
  WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_SCHEMA_VERSION,
  WINDOW_BINDING_CONTRACT,
  type WindowBindingRequest,
} from "./contract.js";
import {
  type ClosureLiveness,
  decideEndpointCommand,
  type EndpointCommand,
  type EndpointState,
  rejectForeignHandleOwner,
} from "./decide.js";
import {
  deriveEndpointNext,
  type ProjectionReceipt,
  publishProjectionDocument,
} from "./projection.js";

/**
 * Wakeflow Capabilities / Endpoint：`wakeflow_register_window_binding` 的薄壳。
 *
 * 一次调用：一次加载（配置权威、期望拓扑、启动意图、绑定登记表、工作声明、定位器、
 * hook 观察），纯决定，然后在绑定登记表的互斥门内做一次变更，刷新投影，派生 `next`。
 * 锁外的加载快照只用于路由（早拒绝）；进锁后重读的 inventory 才是决定的依据——绑定摘要、
 * work claim 与跨窗口句柄唯一性都在锁内复验（open-items W1）。
 * 绑定不进 Demand 事件流；强制释放声明只删声明文件并留下回执，Demand 侧由 delivery
 * 切片对账。
 *
 * worktree pod 的产品窗口（ADR-0010 D4）：`register` 与 `replace` 的观察必须带 worktree
 * 原文；会话根宿主用 `session-start` cwd，项目聊天宿主用明确的 executionRoot 选择非主检出；在同一互斥
 * 门内写 worktree 回执，结果只回 HEAD、分支与锁定状态。Test 窗口的执行说明列出已有回执
 * 的 worktree（相对工作区根的路径）。宿主差异（会话从哪个根启动、worktree 执行根从哪来）是宿主值里选出
 * 传输的行为事实，传输本身只经它的端口到达。
 */

const BINDING_MAXIMUM_BYTES = parseByteCount(64 * 1024, "$binding.maximumBytes");
const BINDING_FILE_MODE = 0o600;
const RECEIPT_DIRECTORY_MODE = 0o700;

/** 助手落盘的一份宿主观察的引用（open-items K2）：相对工作区根的文件与它的字节摘要。 */
type ObservationFileReference = Readonly<{ file: string; digest: string }>;

/**
 * 引用解析之后的请求：凡是可以按引用给出的宿主观察（observation、closure、evidence.liveness）都已是内联的值。
 * 切片里除 `resolveObservationFiles` 之外的代码只见这个形状，所以按引用与内联走的是同一条准入与判定。
 */
type Resolved<Request> = Request extends { readonly operation: "inspect" }
  ? Omit<Request, "liveness"> & {
      readonly liveness?: Exclude<NonNullable<InspectLiveness>, ObservationFileReference>;
    }
  : Request extends { readonly observation: infer Observation }
    ? Omit<Request, "observation"> & {
        readonly observation: Exclude<Observation, ObservationFileReference>;
      }
    : Request extends { readonly closure: infer Closure }
      ? Omit<Request, "closure"> & { readonly closure: Exclude<Closure, ObservationFileReference> }
      : Request extends { readonly evidence: { readonly liveness: infer Liveness } }
        ? Omit<Request, "evidence"> & {
            readonly evidence: { readonly liveness: Exclude<Liveness, ObservationFileReference> };
          }
        : Request;
type ResolvedWindowBindingRequest = Resolved<WindowBindingRequest>;

type InspectRequest = Extract<WindowBindingRequest, { readonly operation: "inspect" }>;
type InspectLiveness = InspectRequest["liveness"];
/** inspect 之外的五种操作（按引用读回之后）。 */
type OperationRequest = Exclude<ResolvedWindowBindingRequest, { readonly operation: "inspect" }>;
type RegisterRequest = Extract<ResolvedWindowBindingRequest, { readonly operation: "register" }>;
type ReplaceRequest = Extract<ResolvedWindowBindingRequest, { readonly operation: "replace" }>;
type RelocateRequest = Extract<ResolvedWindowBindingRequest, { readonly operation: "relocate" }>;
type DecommissionRequest = Extract<
  ResolvedWindowBindingRequest,
  { readonly operation: "decommission" }
>;
type ReleaseClaimRequest = Extract<
  ResolvedWindowBindingRequest,
  { readonly operation: "release-claim" }
>;
type MutationRequest = RegisterRequest | ReplaceRequest | RelocateRequest | DecommissionRequest;
type CreationObservation = RegisterRequest["observation"];
type LivenessObservation = DecommissionRequest["closure"]["preClose"];
type MutationDecision = Extract<
  ReturnType<typeof decideEndpointCommand>,
  {
    readonly accepted: true;
    readonly operation: "register" | "replace" | "relocate" | "decommission";
  }
>;
type MutationDisposition = "registered" | "replayed" | "replaced" | "relocated" | "decommissioned";

interface EndpointContext {
  readonly root: RootedDirectory;
  /** 这个工作区对本宿主的看法（ADR-0025 D1）：配置选出的传输的 profile、端口与行为事实。 */
  readonly host: Readonly<WakeflowHostView>;
  /** 本宿主的值：启动说明与启动取值的渲染器与传输无关，从这里取。 */
  readonly currentHost: Readonly<WakeflowHost>;
  /** 本进程的制品身份：inspect 的窗口判断用它判窗口是不是版本旧了（与 status 同一条规则）；测试构建为 null。 */
  readonly artifact: WakeflowHostRuntime["artifact"];
  /** 组合根认出的调用窗口（1.4.10）：只用于窗口判断的"看的是自己的窗口"；认不出为 null。 */
  readonly caller: Readonly<WakeflowCallerWindow> | null;
  /** 选出的传输的端口（即 `host.transport.port`）；此后本上下文只调用这一份。 */
  readonly transport: Readonly<WakeflowWindowTransportPort>;
  readonly snapshot: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly windows: readonly Readonly<WakeflowWindowRuntimeDesiredWindow>[];
  readonly programId: string;
  readonly window: Readonly<WakeflowWindowRuntimeDesiredWindow> | null;
  readonly intent: Readonly<WakeflowWindowLaunchIntent> | null;
  readonly unregisteredEntry: Readonly<WakeflowWindowRuntimeUnregisteredProjectionEntry> | null;
  readonly authority: Readonly<WakeflowWindowHostBindingStoreAuthority>;
  /** 本窗口所属 pod 与本 pod 的全部窗口标识；`next` 只把同 pod 的未登记窗口列为阻塞。 */
  readonly pod: Readonly<WakeflowConfigPod> | null;
  readonly podWindowIds: ReadonlySet<string>;
  /** worktree pod 产品窗口的配置仓库主检出绝对路径；其他窗口为 null。 */
  readonly repositoryRoot: string | null;
  readonly signal: AbortSignal | undefined;
  readonly clock: UtcWallClock | undefined;
  readonly uuidFactory: UuidV4Factory | undefined;
}

interface HookSessions {
  readonly started: ReadonlySet<string>;
  /** 最新 `session-end` 晚于该会话最新 `session-start` 的会话（open-items W4；规则在 `window-session-facts`）。 */
  readonly ended: ReadonlySet<string>;
  /** `ended` 里最新那条 `session-end` 带清空原因的会话（`/clear`，登记簿 Y25）。 */
  readonly clearEnded: ReadonlySet<string>;
  /** 命中的 `session-start` 记录 cwd（最近一条）；worktree 准入用它选出会话所在的检出。 */
  readonly cwdBySession: ReadonlyMap<string, string>;
  /** 同一批记录上的会话事实（1.4.10）：inspect 的窗口判断读它。 */
  readonly index: Readonly<WindowSessionIndex>;
  /**
   * 绑定会话沿清空接替链的记录（1.4.11）：会话最后的权限模式与推理强度从这里取（`window-session-choices`）。只在
   * 要解析启动取值时（inspect、宿主带解析器的 replace）加载，否则为空。
   */
  readonly chainRecords: readonly Readonly<HostHookObservation>[];
}

interface LoadedState {
  readonly bindings: readonly Readonly<WakeflowWindowHostBinding>[];
  readonly binding: Readonly<WakeflowWindowHostBinding> | null;
  readonly bindingDigest: Sha256Digest | null;
  readonly claim: Readonly<WorkClaim> | null;
  readonly claimExpired: boolean;
  /** 声明是孤儿（`claimOrphanOf`）；没有声明为假。 */
  readonly claimOrphan: boolean;
  readonly locator: Readonly<WindowLocatorRecord> | null;
  readonly sessions: HookSessions;
  /**
   * 绑定窗口的会话最后有的取值（1.4.11）：接替链的记录与绑定里带过去的。没有绑定、或这次调用不解析启动取值时为
   * null（照配置）。
   */
  readonly sessionChoices: Readonly<WakeflowWindowSessionChoices> | null;
  /** worktree pod 里本 pod 已登记的 worktree 回执；Test 窗口的执行说明据此列附加目录。 */
  readonly worktreeReceipts: readonly Readonly<PodWorktreeReceipt>[];
  readonly now: UtcInstant;
}

interface WorktreeSummary {
  readonly head: string;
  readonly branch: string | null;
  readonly detached: boolean;
  readonly locked: boolean;
}

interface MutationOutcome {
  readonly disposition: MutationDisposition;
  readonly binding: Readonly<WakeflowWindowHostBinding> | null;
  readonly bindings: readonly Readonly<WakeflowWindowHostBinding>[];
  readonly worktree: Readonly<WorktreeSummary> | null;
  readonly verification: "machine-verified" | "manual-host-gate" | null;
  readonly projection: Readonly<ProjectionReceipt>;
}

interface AppliedBinding {
  readonly disposition: MutationDisposition;
  readonly binding: Readonly<WakeflowWindowHostBinding> | null;
  readonly worktree: Readonly<WorktreeSummary> | null;
}

function bindingDigestOf(binding: Readonly<WakeflowWindowHostBinding>): Sha256Digest {
  return computeCanonicalJsonSha256Digest(parseJsonValue(binding, "$binding"));
}

function mapBindingStoreError(error: unknown): never {
  if (error instanceof WakeflowWindowHostBindingStoreError) {
    if (error.reason === "lock-timeout") {
      fail("concurrency-conflict", "binding-lock", "$request.windowId", {
        cause: error,
        retryable: true,
      });
    }
    if (error.reason === "lock-unsafe") {
      failLockUnavailable("binding-lock", "$request.windowId", error);
    }
    if (error.reason === "recovery-required") {
      fail("recovery-required", "binding-store", "$request.windowId", { cause: error });
    }
    failIo("binding", "$request.windowId", error);
  }
  throw error;
}

async function openContext(
  root: RootedDirectory,
  runtime: Readonly<WakeflowHostRuntime>,
  envelope: Readonly<Pick<WindowBindingRequest, "windowId">>,
  options: Readonly<CommandExecution>,
): Promise<EndpointContext> {
  const { snapshot } = await openWakeflowWorkspaceAuthority(root, {
    ledger: false,
    signal: options.signal,
  });
  // ADR-0025 D1：按这个工作区配置的窗口传输解析一次；profile 与端口来自同一个传输条目，不会不一致。
  const host = resolveWakeflowHostView(runtime.current, snapshot.model);
  const topology = compileWakeflowWindowRuntimeDesiredTopology(
    snapshot.model,
    host.resourceProfile,
  );
  const intents = compileWakeflowWindowLaunchIntents(snapshot.model, host.resourceProfile);
  const unregistered = compileWakeflowWindowRuntimeUnregisteredProjectionSet(
    snapshot.model,
    host.resourceProfile,
  );
  const { windowId } = envelope;
  const intent = intents.intents.find((entry) => entry.windowId === windowId) ?? null;
  const pod = intent === null ? null : (snapshot.indexes.podById[intent.podId] ?? null);
  const scope = pod === null ? null : (snapshot.indexes.podScopes[pod.podId] ?? null);
  return Object.freeze({
    root,
    host,
    currentHost: runtime.current,
    artifact: runtime.artifact,
    caller: options.caller ?? null,
    transport: host.transport.port,
    snapshot,
    windows: topology.windows,
    programId: topology.programId,
    window: topology.windows.find((entry) => entry.windowId === windowId) ?? null,
    intent,
    unregisteredEntry: unregistered.entries.find((entry) => entry.windowId === windowId) ?? null,
    pod,
    podWindowIds: new Set(scope === null ? [] : scope.windows.map((entry) => entry.windowId)),
    repositoryRoot: intent === null ? null : worktreeRepositoryRoot(snapshot, intent),
    authority: Object.freeze({
      programId: topology.programId,
      resourceProfile: host.resourceProfile,
      identityProfile: host.identityProfile,
      bindingRefs: topology.windows.map((entry) =>
        wakeflowWindowHostBindingRef(host.resourceProfile, entry.windowId),
      ),
      bindingRootRef: wakeflowWindowHostBindingRootRef(host.resourceProfile),
    }),
    signal: options.signal,
    clock: options.clock,
    uuidFactory: options.uuidFactory,
  });
}

/** worktree pod 产品窗口的仓库主检出：配置位置报告里的绝对路径；不是 worktree 窗口即 null。 */
function worktreeRepositoryRoot(
  snapshot: Readonly<WakeflowConfigAuthoritySnapshot>,
  intent: Readonly<WakeflowWindowLaunchIntent>,
): string | null {
  if (intent.worktree === null) return null;
  const placement = snapshot.placements.roots.find(
    (entry) => entry.key === `repository.${intent.worktree?.repositoryId}.root`,
  );
  return placement?.absolutePath ?? null;
}

async function loadBindings(
  context: EndpointContext,
): Promise<readonly Readonly<WakeflowWindowHostBinding>[]> {
  try {
    const inventory = await inspectWakeflowWindowHostBindingInventory(
      context.root,
      context.authority,
      signalOptions(context.signal),
    );
    return inventory.bindings;
  } catch (error: unknown) {
    mapBindingStoreError(error);
  }
}

async function loadClaim(
  context: EndpointContext,
  windowId: WakeflowWindowRuntimeDesiredWindow["windowId"],
): Promise<Readonly<WorkClaim> | null> {
  // 声明根尚未建立（还没有任何投递）意味着没有声明，内核返回 absent 而不是布局故障。
  return (await inspectWorkClaim(context.root, windowId, signalOptions(context.signal))).claim;
}

/**
 * 宿主 hook 报告的 cwd 可能是符号链接路径（例如 macOS 的临时目录），而工作区根是
 * 规范路径；先按字面比较，再按 realpath 比较，目录已不存在时视为不匹配。
 */
async function isWindowRoot(cwd: string, expectedRoot: string): Promise<boolean> {
  const literal = path.resolve(cwd);
  if (literal === expectedRoot) return true;
  return (await observeRealPathOrNull(literal)) === expectedRoot;
}

/**
 * `session-start` 记录属于本窗口的判据：项目聊天按程序根；会话根宿主的普通窗口按配置根，worktree 产品窗口按
 * 观察里 porcelain 列出的非主检出（登记与换代），没有观察时按已有回执的检出路径。
 */
async function sessionRootMatcher(
  context: EndpointContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  observation: CreationObservation | null,
  receipts: readonly Readonly<PodWorktreeReceipt>[],
): Promise<(cwd: string) => Promise<boolean>> {
  // Project chats start in the program root. Their assigned execution directory is
  // independent of that host fact; it never widens the accepted SessionStart roots.
  if (context.host.transport.sessionRoot === "program-root") {
    return (cwd) => isWindowRoot(cwd, context.root.absolutePath);
  }
  if (
    context.intent === null ||
    context.intent.worktree === null ||
    context.repositoryRoot === null
  ) {
    const expectedRoot = path.resolve(context.root.absolutePath, window.configuredPlacement);
    return (cwd) => isWindowRoot(cwd, expectedRoot);
  }
  const candidates = new Set(
    observation?.worktree === undefined
      ? receipts
          .filter((receipt) => receipt.windowId === window.windowId)
          .map((receipt) => receipt.path)
      : await candidateWorktreePaths(observation.worktree.porcelain, context.repositoryRoot),
  );
  // 主检出里的会话也算"这个窗口的会话"，好让准入报 main-checkout 而不是缺 hook 证据。
  const repositoryReal = await observeRealPathOrNull(context.repositoryRoot);
  if (observation?.worktree !== undefined && repositoryReal !== null)
    candidates.add(repositoryReal);
  return async (cwd) => {
    const real = await observeRealPathOrNull(cwd);
    return real !== null && candidates.has(real);
  };
}

/** 一次有界的事件查询；超出保留上限或有读不出的记录都证明不了"没有"，按读不出失败。 */
async function queryHookRecords(
  context: EndpointContext,
  filter: Readonly<{
    event?: "session-start" | "session-end" | "user-prompt-submit";
    sessionId?: string;
  }>,
) {
  const result = await readHostHookObservations(
    context.root,
    context.host.hostId,
    { ...filter, limit: HOST_HOOK_RECORDS_MAXIMUM },
    signalOptions(context.signal),
  );
  if (!result.complete) fail("io-failure", "observation-query-incomplete", "$observations");
  if (result.unreadable > 0) fail("io-failure", "observation-query-unavailable", "$observations");
  return result.records;
}

/**
 * 这几个会话自己的其余记录（提示、停止、通知……）：一遍流式扫描，开始与结束由全部会话的那两次查询给出，这里不
 * 重复。会话过滤在读完文件之后（内核读每个记录文件），所以一个会话与几个会话的代价相同；超出保留上限或有读不出的
 * 记录都证明不了"没有"，按读不出失败。
 */
async function sessionRecordsOf(
  context: EndpointContext,
  sessionIds: ReadonlySet<string>,
): Promise<readonly Readonly<HostHookObservation>[]> {
  if (sessionIds.size === 0) return Object.freeze([]);
  const records: Readonly<HostHookObservation>[] = [];
  const scan = await scanHostHookObservations(
    context.root,
    context.host.hostId,
    {},
    (record) => {
      if (!sessionIds.has(record.sessionId)) return;
      if (record.event === "session-start" || record.event === "session-end") return;
      if (records.length >= HOST_HOOK_RECORDS_MAXIMUM)
        fail("io-failure", "observation-query-incomplete", "$observations");
      records.push(record);
    },
    signalOptions(context.signal),
  );
  if (scan.unreadable > 0) fail("io-failure", "observation-query-unavailable", "$observations");
  return Object.freeze(records);
}

/** 这次加载要读哪几个会话自己的记录：给窗口判断的绑定会话（inspect），与要解析启动取值的绑定会话的接替链。 */
interface HookSessionSubjects {
  /** 窗口判断要它的提示与通知（对话过没有、在不在等使用者）；不判断为 null。 */
  readonly judged: string | null;
  /** 要解析启动取值：沿它的清空接替链取记录（1.4.11）；不解析为 null。 */
  readonly choices: string | null;
}

/** 由开始与结束记录建清空链接，取会话与它的前任；不解析启动取值时为空。 */
function chainOf(
  subject: string | null,
  starts: readonly Readonly<HostHookObservation>[],
  ends: readonly Readonly<HostHookObservation>[],
): readonly string[] {
  if (subject === null) return Object.freeze([]);
  const links = createClearedSessionLinkBuilder(HOST_HOOK_RECORDS_MAXIMUM);
  for (const record of starts) links.add(record);
  for (const record of ends) links.add(record);
  return clearedSessionChainOf(links.build(), subject);
}

/**
 * hook 观察是端点的会话证据：`session-start` 按窗口根匹配（登记证据）；会话的窗口事实——结束了没有、是不是
 * 被清空、对话过没有、清空之后的接续、进程后来跑了谁、在哪份制品下启动——按 `window-session-facts` 的规则从同一批
 * 记录汇总，与 status 是同一条规则（1.4.10）。端点先按事件查询全部开始与结束记录；要给窗口判断时（inspect）再加
 * 绑定会话自己的其余记录（对话过没有；宿主在不在等使用者，A7）。接续规则要看绑定会话最新的一条记录是不是清空的
 * 结束；会话被清空之后宿主不再为它写提示、停止或通知记录，所以不必为别的会话把全部记录收下（status 收下全部）。
 * 要解析启动取值时（1.4.11）再收绑定会话沿清空接替链各会话的记录，与判断要的那一个会话同一遍扫描。release-claim
 * 不把清空的结束、也不把进程接着跑了别的会话时的结束算作窗口没了（Y25；`windowGoneByRecords`，1.4.11 批 B8）；
 * 退役核实只看"已结束"，不分原因。
 */
async function loadHookSessions(
  context: EndpointContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  observation: CreationObservation | null,
  receipts: readonly Readonly<PodWorktreeReceipt>[],
  subjects: Readonly<HookSessionSubjects>,
): Promise<HookSessions> {
  const matches = await sessionRootMatcher(context, window, observation, receipts);
  const started = new Set<string>();
  const cwdBySession = new Map<string, string>();
  const facts = createWindowSessionFactsBuilder(HOST_HOOK_RECORDS_MAXIMUM);
  const starts = await queryHookRecords(context, { event: "session-start" });
  for (const record of starts) {
    // 会话的生命周期按它全部的 start 记录算（resume 从别的目录起也是活过来）；窗口根匹配只决定登记证据。
    facts.add(record);
    if (!(await matches(record.cwd))) continue;
    started.add(record.sessionId);
    cwdBySession.set(record.sessionId, record.cwd);
  }
  const ends = await queryHookRecords(context, { event: "session-end" });
  for (const record of ends) facts.add(record);
  const chain = new Set(chainOf(subjects.choices, starts, ends));
  const others = await sessionRecordsOf(
    context,
    new Set([...chain, ...(subjects.judged === null ? [] : [subjects.judged])]),
  );
  for (const record of others) if (record.sessionId === subjects.judged) facts.add(record);
  const index = facts.build();
  const ended = new Set<string>();
  const clearEnded = new Set<string>();
  for (const { sessionId } of ends) {
    const end = index.endedBy(sessionId);
    if (end === null) continue;
    ended.add(sessionId);
    if (end === "clear") clearEnded.add(sessionId);
  }
  const chainRecords = Object.freeze(
    [...starts, ...others].filter((record) => chain.has(record.sessionId)),
  );
  return Object.freeze({ started, ended, clearEnded, cwdBySession, index, chainRecords });
}

async function loadWorktreeReceipts(
  context: EndpointContext,
): Promise<readonly Readonly<PodWorktreeReceipt>[]> {
  if (context.pod === null || context.pod.placement !== "worktree") return Object.freeze([]);
  return listPodWorktreeReceipts(
    context.root,
    context.host.hostId,
    context.pod.podId,
    signalOptions(context.signal),
  );
}

function claimExpiredAt(claim: Readonly<WorkClaim>, now: UtcInstant): boolean {
  return Date.parse(claim.claimedAt) + WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS <= Date.parse(now);
}

/**
 * 持有者在共享活动根下有没有条目：它的目录（`.wakeflow-active/current/<demandId>`）——观察列出活动 Demand 集合用的
 * 就是这条判据。这里只看一个条目，不打开 Ledger 也不加载 Demand。读不出为 null：不能据此把认领当成孤儿。
 */
async function holderDemandListed(
  context: EndpointContext,
  demandId: WorkClaim["holder"]["demandId"],
): Promise<boolean | null> {
  try {
    const entry = await context.root.inspectResourceOrNull(
      demandFinalRootRef(demandId),
      "$demandRoot",
    );
    return entry !== null && entry.node.kind === "directory";
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) return null;
    throw error;
  }
}

/**
 * 声明是否孤儿：`isReleasableOrphanWorkClaim`，status 点 `work-claim-recovery` 用的也是它。本宿主的登记表此刻已经
 * 读出（读不出时调用已经失败），所以绑定一侧总是可比的。
 */
async function claimOrphanOf(
  context: EndpointContext,
  claim: Readonly<WorkClaim>,
  binding: Readonly<WakeflowWindowHostBinding> | null,
): Promise<boolean> {
  return isReleasableOrphanWorkClaim(claim, {
    hostId: context.host.hostId,
    currentBindingId: binding?.bindingId ?? null,
    holderListed: await holderDemandListed(context, claim.holder.demandId),
  });
}

/**
 * 这次调用要读什么：`judge` 要给窗口判断（inspect），会话事实里还要读绑定会话的提示记录；`choices` 要解析启动
 * 取值（inspect，与把带上的会话取值写进绑定的 replace），读绑定会话沿接替链的记录（1.4.11）。
 */
interface LoadNeeds {
  readonly judge: boolean;
  readonly choices: boolean;
}

/**
 * 绑定会话最后有的取值：接替链的记录加绑定里带过去的，与这次启动传的推理强度（1.4.13 第 S 批：绑定会话自己新启动
 * 的那一段以它为起点）；没有绑定或不解析时为 null。inspect 与 replace 都经这里，读的是同一份。
 */
function sessionChoicesOf(
  binding: Readonly<WakeflowWindowHostBinding> | null,
  sessions: HookSessions,
  needs: Readonly<LoadNeeds>,
): Readonly<WakeflowWindowSessionChoices> | null {
  if (binding === null || !needs.choices) return null;
  const passedEffort = wakeflowWindowPassedEffort(binding.launch?.values);
  return windowSessionChoicesOf({
    records: sessions.chainRecords,
    carried: wakeflowWindowCarriedSessionChoices(binding.launch?.values),
    launched:
      passedEffort === null ? null : { sessionId: binding.handle.value, effort: passedEffort },
  });
}

async function loadState(
  context: EndpointContext,
  observation: CreationObservation | null,
  needs: Readonly<LoadNeeds>,
): Promise<LoadedState> {
  const bindings = await loadBindings(context);
  const now = readUtcWallClock(context.clock);
  const window = context.window;
  if (window === null) {
    return Object.freeze({
      bindings,
      binding: null,
      bindingDigest: null,
      claim: null,
      claimExpired: false,
      claimOrphan: false,
      locator: null,
      sessions: Object.freeze({
        started: new Set<string>(),
        ended: new Set<string>(),
        clearEnded: new Set<string>(),
        cwdBySession: new Map<string, string>(),
        index: NO_WINDOW_SESSION_FACTS,
        chainRecords: Object.freeze([]),
      }),
      sessionChoices: null,
      worktreeReceipts: Object.freeze([]),
      now,
    });
  }
  const worktreeReceipts = await loadWorktreeReceipts(context);
  const binding = bindings.find((entry) => entry.windowId === window.windowId) ?? null;
  const claim = await loadClaim(context, window.windowId);
  const locator = context.transport.hasLocator
    ? await readWindowLocator(
        context.root,
        context.host.hostId,
        window.windowId,
        context.transport.locatorCodecs,
        context.signal,
      )
    : null;
  const boundSessionId = binding?.handle.value ?? null;
  const sessions = await loadHookSessions(context, window, observation, worktreeReceipts, {
    judged: needs.judge ? boundSessionId : null,
    choices: needs.choices ? boundSessionId : null,
  });
  return Object.freeze({
    bindings,
    binding,
    bindingDigest: binding === null ? null : bindingDigestOf(binding),
    claim,
    claimExpired: claim !== null && claimExpiredAt(claim, now),
    claimOrphan: claim !== null && (await claimOrphanOf(context, claim, binding)),
    locator,
    sessions,
    sessionChoices: sessionChoicesOf(binding, sessions, needs),
    worktreeReceipts,
    now,
  });
}

/** 句柄值到持有窗口的映射：锁外用加载快照路由，锁内用重读的 inventory 复验（open-items W1）。 */
function handleOwnersOf(
  bindings: readonly Readonly<WakeflowWindowHostBinding>[],
): ReadonlyMap<string, string> {
  const handleOwners = new Map<string, string>();
  for (const binding of bindings) handleOwners.set(binding.handle.value, binding.windowId);
  return handleOwners;
}

/** 本宿主所有绑定的会话：窗口判断与 `holderGone` 都不认已经绑在别的窗口上的会话为"接着跑的别的会话"。 */
function boundSessionIdsOf(
  bindings: readonly Readonly<WakeflowWindowHostBinding>[],
): ReadonlySet<string> {
  return new Set(bindings.map((entry) => entry.handle.value));
}

function endpointState(context: EndpointContext, loaded: LoadedState): EndpointState {
  return Object.freeze({
    windowKnown: context.window !== null && context.intent !== null,
    launchIntentDigest: context.intent?.intentDigest ?? "",
    hasLocator: context.transport.hasLocator,
    relocation: context.transport.relocation,
    worktreeRequired: context.intent !== null && context.intent.worktree !== null,
    binding:
      loaded.binding === null || loaded.bindingDigest === null
        ? null
        : Object.freeze({
            bindingId: loaded.binding.bindingId,
            bindingDigest: loaded.bindingDigest,
            handleValue: loaded.binding.handle.value,
            launchIntentDigest: loaded.binding.source.launchIntentDigest,
          }),
    claim:
      loaded.claim === null
        ? null
        : Object.freeze({
            claimId: loaded.claim.claimId,
            claimDigest: loaded.claim.claimDigest,
            expired: loaded.claimExpired,
            orphan: loaded.claimOrphan,
          }),
    handleOwners: handleOwnersOf(loaded.bindings),
    startedSessions: loaded.sessions.started,
    endedSessions: loaded.sessions.ended,
    clearEndedSessions: loaded.sessions.clearEnded,
    holderGone:
      loaded.binding !== null &&
      windowGoneByRecords(
        loaded.sessions.index,
        loaded.binding.handle.value,
        boundSessionIdsOf(loaded.bindings),
        context.host.transport,
      ),
  });
}

function admitHandle(
  context: EndpointContext,
  observation: CreationObservation,
): Readonly<WakeflowWindowHostHandle> {
  try {
    return parseWakeflowWindowHostHandle(context.host.identityProfile, observation.handle);
  } catch (error: unknown) {
    if (error instanceof ModuleError) {
      fail("invalid-request", "handle", "$request.observation.handle", { cause: error });
    }
    throw error;
  }
}

/**
 * 交给窗口传输端口的一份存活观察与它要对照的一切：在判断的窗口（请求的 `windowId`；观察说自己是为别的窗口取的就
 * 不覆盖它）、当前绑定、落盘的定位记录与配置的 `hosts` 段。释放认领、退役与 inspect 都从这里取。
 */
function livenessInputOf(
  context: EndpointContext,
  loaded: LoadedState,
  windowId: string,
  observation: LivenessObservation,
): WakeflowWindowLivenessInput {
  return {
    windowId,
    binding:
      loaded.binding === null
        ? null
        : { bindingId: loaded.binding.bindingId, handleValue: loaded.binding.handle.value },
    locator: loaded.locator,
    observation,
    hosts: context.snapshot.model.hosts,
  };
}

/**
 * 存活观察交给窗口传输端口分类（open-items L6）：观察的种类不是本传输的、定位记录是另一种传输留下的、
 * 没有绑定可对照，或观察是为别的窗口取的时，端口的结论都是"什么也证明不了"。
 */
function classifyLiveness(
  context: EndpointContext,
  loaded: LoadedState,
  windowId: string,
  observation: LivenessObservation,
): ClosureLiveness {
  return context.transport.classifyLiveness(
    livenessInputOf(context, loaded, windowId, observation),
  );
}

function creationCommand(context: EndpointContext, observation: CreationObservation) {
  return Object.freeze({
    handleValue: observation.handle.value,
    launchIntentDigest: observation.launchIntentDigest,
    locatorRefusal: context.transport.admitCreationLocator(observation),
    hasWorktreeObservation: observation.worktree !== undefined,
  });
}

function toCommand(
  context: EndpointContext,
  loaded: LoadedState,
  request: Exclude<ResolvedWindowBindingRequest, { readonly operation: "inspect" }>,
): EndpointCommand {
  switch (request.operation) {
    case "register":
      return Object.freeze({
        operation: "register" as const,
        observation: creationCommand(context, request.observation),
      });
    case "replace":
      return Object.freeze({
        operation: "replace" as const,
        observation: creationCommand(context, request.observation),
        expectedBindingId: request.expectedBindingId,
        expectedBindingDigest: request.expectedBindingDigest,
      });
    case "relocate":
      return Object.freeze({
        operation: "relocate" as const,
        observation: creationCommand(context, request.observation),
        expectedBindingId: request.expectedBindingId,
        expectedBindingDigest: request.expectedBindingDigest,
      });
    case "decommission":
      return Object.freeze({
        operation: "decommission" as const,
        expectedBindingId: request.expectedBindingId,
        expectedBindingDigest: request.expectedBindingDigest,
        preClose: classifyLiveness(context, loaded, request.windowId, request.closure.preClose),
        closeResult: request.closure.closeResult.status,
        postClose: classifyLiveness(context, loaded, request.windowId, request.closure.postClose),
      });
    case "release-claim":
      return Object.freeze({
        operation: "release-claim" as const,
        expectedClaimDigest: request.expectedClaimDigest,
        liveness: classifyLiveness(context, loaded, request.windowId, request.evidence.liveness),
      });
  }
}

type AttachedWorktreeView = {
  readonly repositoryId: string;
  readonly status: "receipt-present" | "receipt-missing";
  /** 从工作区根到 worktree 检出的相对路径；没有回执时为 null。 */
  readonly pathFromWorkspaceRoot: string | null;
};

/** Test 窗口要读的 worktree：有回执的给相对工作区根的路径，没有的只报缺失。 */
function attachedWorktreeViews(
  context: EndpointContext,
  intent: Readonly<WakeflowWindowLaunchIntent>,
  receipts: readonly Readonly<PodWorktreeReceipt>[],
): readonly AttachedWorktreeView[] {
  return intent.attachedWorktrees.map((attached) => {
    const receipt = receipts.find((entry) => entry.repositoryId === attached.repositoryId);
    return Object.freeze({
      repositoryId: attached.repositoryId,
      status: receipt === undefined ? ("receipt-missing" as const) : ("receipt-present" as const),
      pathFromWorkspaceRoot:
        receipt === undefined
          ? null
          : relativeCheckoutPath(context.root.absolutePath, context.repositoryRoot, receipt.path),
    });
  });
}

function isInside(parent: string, candidate: string): boolean {
  const relative = path.relative(parent, candidate);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

/**
 * 产品检出允许的位置：工作区根之内或它的父目录之内（Codex 的外层项目把仓库和检出放在工作区旁边，
 * §13.158；Claude 的检出建在仓库内的 `.claude/worktrees/`），或产品仓库自己的目录之内。别处的检出被
 * 拒绝：公开结果只写相对工作区的路径，这样它最多以一级 `../` 开头，任意位置的 realpath 不会以
 * `../../…` 的形式带出本机目录结构（§13.161 B5-3）。
 */
function checkoutWithinBounds(
  workspace: string,
  repositoryRoot: string | null,
  candidate: string,
): boolean {
  return (
    isInside(path.dirname(workspace), candidate) ||
    (repositoryRoot !== null && isInside(repositoryRoot, candidate))
  );
}

/** 检出相对工作区根的路径；越界的旧回执给 null，不写 `../../…`。 */
function relativeCheckoutPath(
  workspace: string,
  repositoryRoot: string | null,
  candidate: string,
): string | null {
  return checkoutWithinBounds(workspace, repositoryRoot, candidate)
    ? path.relative(workspace, candidate)
    : null;
}

/** The host renders tool/CLI instructions; this slice supplies only current domain facts. */
function executionInstructions(
  context: EndpointContext,
  intent: Readonly<WakeflowWindowLaunchIntent>,
  receipts: readonly Readonly<PodWorktreeReceipt>[],
  resolved: Readonly<WakeflowWindowResolvedLaunchValues> | null,
): JsonObject {
  return context.currentHost.renderLaunchInstructions({
    model: context.snapshot.model,
    intent,
    profile: context.host.resourceProfile,
    attachedWorktrees: attachedWorktreeViews(context, intent, receipts),
    resolved,
  });
}

/**
 * 这一次的启动取值（1.4.11，open-items H18、L36）：宿主的解析器拿配置与绑定会话最后有的取值定下每一项用什么，
 * inspect 的启动参数、这种传输的步骤与结果的 `launchValues` 用同一份，登记与换绑用它写带上的会话取值。宿主没有
 * 解析器（Codex）时为 null，一律照配置。
 */
function resolvedLaunchValuesOf(
  context: EndpointContext,
  session: Readonly<WakeflowWindowSessionChoices> | null,
): Readonly<WakeflowWindowResolvedLaunchValues> | null {
  const resolve = context.currentHost.resolveLaunchValues;
  if (resolve === undefined || context.intent === null) return null;
  return resolve({
    model: context.snapshot.model,
    intent: context.intent,
    profile: context.host.resourceProfile,
    session,
  });
}

/**
 * `next` 看的声明事实：加载时的声明、它是不是孤儿，与判断是否以释放它开头（inspect 才有判断）；声明已释放时为全假。
 */
type ClaimNextFacts = Readonly<{
  claimHeld: boolean;
  claimOrphan: boolean;
  judgmentReleasesClaim: boolean;
}>;

const NO_CLAIM: ClaimNextFacts = Object.freeze({
  claimHeld: false,
  claimOrphan: false,
  judgmentReleasesClaim: false,
});

function claimNextFacts(
  loaded: LoadedState,
  judgment: Readonly<WindowVerdict> | null = null,
): ClaimNextFacts {
  if (loaded.claim === null) return NO_CLAIM;
  return Object.freeze({
    claimHeld: true,
    claimOrphan: loaded.claimOrphan,
    judgmentReleasesClaim: judgment?.action === "release-claim-and-launch",
  });
}

function nextFor(
  context: EndpointContext,
  bindings: readonly Readonly<WakeflowWindowHostBinding>[],
  registered: boolean,
  claim: ClaimNextFacts,
  prepare: Readonly<EarlierBindingDelivery> | null = null,
): Readonly<NextProjection> {
  const bound = new Set(bindings.map((entry) => entry.windowId));
  const unregisteredWindowIds = context.windows
    .filter(
      (entry) =>
        context.podWindowIds.has(entry.windowId) &&
        !bound.has(entry.windowId) &&
        entry.windowId !== context.window?.windowId,
    )
    .map((entry) => entry.windowId);
  return deriveEndpointNext({ registered, ...claim, prepare, unregisteredWindowIds });
}

/**
 * 握手时的启动事实（open-items G14、A3）：取值与摘要由服务端按此刻的 Config 与宿主画像为这个窗口算出，
 * 不取 Agent 的说法；宿主版本是助手读出、Agent 转报的，原样记下。门面没有取值渲染器时不记。
 *
 * 1.4.11（B1）：服务端照 inspect 的做法再解析一次（被换下的绑定会话的接替链与它带过去的取值，加此刻的配置），
 * 被带上的会话取值（`source: session`）写进取值表的 `sessionPermissionMode` / `sessionEffort`；用的是配置取值时
 * 不写。执行摘要仍只覆盖配置的取值，所以带上的取值不让 status 显示漂移。重开之后还没对话过的会话再被重开时，
 * 链上没有观察，就从这里取回上一次带过去的。
 */
function launchFactsFor(
  context: EndpointContext,
  observation: CreationObservation,
  loaded: LoadedState,
): { readonly launch?: Readonly<WakeflowWindowHostBindingLaunch> } {
  const render = context.currentHost.renderLaunchValues;
  if (render === undefined || context.intent === null) return {};
  const values = render({
    model: context.snapshot.model,
    intent: context.intent,
    profile: context.host.resourceProfile,
  });
  const carried = wakeflowWindowCarriedSessionValues(
    resolvedLaunchValuesOf(context, loaded.sessionChoices),
  );
  return {
    launch: Object.freeze({
      executionDigest: computeWakeflowWindowLaunchExecutionDigest(
        context.intent,
        values,
        context.snapshot.model.storage.ledgerRoot,
      ),
      values: Object.freeze({ ...values, ...carried }),
      hostVersion: observation.hostVersion ?? null,
    }),
  };
}

/**
 * 重开之后要对使用者说的启动取值：来源不是 `configured` 的那几项，只在登记与换绑的结果里、只在新会话是新启动的
 * 进程时给一次（清空之后认下的会话接着原来的进程跑，没有重开）。投递不读启动取值：要说的话在重开的这一步说完。
 * 都是配置的取值、宿主不解析启动取值、或别的操作时为 null。
 */
function launchValuesNotConfiguredOf(
  context: EndpointContext,
  loaded: LoadedState,
  request: MutationRequest,
): Readonly<WakeflowWindowResolvedLaunchValues> | null {
  if (request.operation !== "register" && request.operation !== "replace") return null;
  if (loaded.sessions.index.continuesInProcess(request.observation.handle.value)) return null;
  const resolved = resolvedLaunchValuesOf(context, loaded.sessionChoices);
  const named = Object.entries(resolved ?? {}).filter(([, value]) => value.source !== "configured");
  return named.length === 0 ? null : Object.freeze(Object.fromEntries(named));
}

function bindingSummary(binding: Readonly<WakeflowWindowHostBinding>) {
  return {
    bindingId: binding.bindingId,
    bindingDigest: bindingDigestOf(binding),
    registeredAt: binding.registeredAt,
    launchIntentDigest: binding.source.launchIntentDigest,
  };
}

function claimSummary(claim: Readonly<WorkClaim> | null, expired: boolean) {
  if (claim === null) return { status: "absent" };
  return {
    status: "held",
    claimId: claim.claimId,
    claimDigest: claim.claimDigest,
    demandId: claim.holder.demandId,
    claimedAt: claim.claimedAt,
    expiresAt: new Date(
      Date.parse(claim.claimedAt) + WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
    ).toISOString(),
    expired,
  };
}

/** 产品仓库的指针观察（不 spawn git）；仓库根不在场时为 null。 */
async function repositoryObservationOf(
  context: EndpointContext,
  repositoryId: string,
): Promise<Readonly<RepositoryPointerObservation> | null> {
  const placement = context.snapshot.placements.roots.find(
    (entry) => entry.key === `repository.${repositoryId}.root`,
  );
  if (placement === undefined || placement.state !== "present" || placement.realPath === null) {
    return null;
  }
  return observeRepositoryPointers({
    repositoryId,
    absolutePath: placement.realPath,
    ...signalOptions(context.signal),
  });
}

/**
 * 检出的来源（open-items Y26）：worktree pod 的产品窗口、它的回执（当前绑定那一代优先）与检出观察；检出确定
 * 不在时再读产品仓库的分支清单。规则在 `windowCheckoutFacts`，status 用同一个。
 */
async function checkoutSourceOf(
  context: EndpointContext,
  loaded: LoadedState,
): Promise<Readonly<WindowCheckoutSource>> {
  const worktree = context.intent?.worktree ?? null;
  const currentBindingId = loaded.binding?.bindingId ?? null;
  if (worktree === null || context.pod === null) {
    return {
      worktreeWindowOfOpenPod: false,
      currentBindingId,
      receipt: null,
      checkout: null,
      repository: null,
    };
  }
  const receipts = loaded.worktreeReceipts.filter(
    (receipt) => receipt.repositoryId === worktree.repositoryId,
  );
  const receipt =
    receipts.find((candidate) => candidate.bindingId === currentBindingId) ?? receipts[0] ?? null;
  const checkout = receipt === null ? null : await observeWorktreeCheckout(receipt);
  return {
    worktreeWindowOfOpenPod: context.pod.lifecycle === "open",
    currentBindingId,
    receipt,
    checkout,
    repository:
      checkout === "absent" ? await repositoryObservationOf(context, worktree.repositoryId) : null,
  };
}

const UNOBSERVABLE: Readonly<WakeflowWindowPresenceObservation> = Object.freeze({
  kind: "unobservable",
});

/** 交给 inspect 的存活观察经窗口传输端口分类成判断的在场；读不出是"观察不了"；没有给为 null。 */
function presenceObservationOf(
  context: EndpointContext,
  loaded: LoadedState,
  windowId: string,
  liveness: LivenessObservation | "unreadable" | null,
): Readonly<WakeflowWindowPresenceObservation> | null {
  if (liveness === null) return null;
  if (liveness === "unreadable") return UNOBSERVABLE;
  return context.transport.observePresence(livenessInputOf(context, loaded, windowId, liveness));
}

/**
 * 这个窗口的状况与唯一的动作（1.4.10 设计 4.2）：与 status 同一个汇集（`assembleWindowFacts`）、同一个判断
 * （`judgeWindow`）。inspect 带了存活观察时由窗口传输端口分类成在场；手里有认领时读这份投递的事实（第 8 行）；
 * 不持有认领的已登记窗口找它的目标有没有一份签发给先前绑定、准备换得掉的投递（1.4.12 E3c，H40），找到的随判断交回，
 * `next` 据此点名那个目标；认出调用窗口就是这个窗口时，Controller 重启自己不先确认空闲。判断读到的投递事实也一并交回
 * （没有认领或读不出为 null），inspect 结果从它取落地之后的外来提示数（1.4.13 J1，H54），不再读第二遍。
 */
async function windowJudgmentOf(
  context: EndpointContext,
  loaded: LoadedState,
  windowId: string,
  liveness: LivenessObservation | "unreadable" | null,
): Promise<
  Readonly<{
    verdict: Readonly<WindowVerdict>;
    earlier: Readonly<EarlierBindingDelivery> | null;
    delivery: Readonly<WindowDeliveryFacts> | null;
  }>
> {
  const binding = loaded.binding;
  const earlier =
    binding === null || loaded.claim !== null
      ? null
      : await observeEarlierBindingDelivery({
          root: context.root,
          windowId,
          bindingId: binding.bindingId,
          signal: context.signal,
        });
  const delivery =
    loaded.claim === null
      ? null
      : await observeWindowDelivery({
          root: context.root,
          hostId: context.host.hostId,
          claim: loaded.claim,
          now: loaded.now,
          signal: context.signal,
        });
  const index = loaded.sessions.index;
  const started = binding === null ? null : index.runtimeOf(binding.handle.value);
  const stale =
    deriveWindowRuntime({
      bound: binding !== null,
      bindingsObserved: true,
      staleness: context.host.resourceProfile.surfaces.runtimeStaleness,
      serverVersion: context.artifact?.version ?? null,
      installedManifestDigest: context.artifact?.readCurrentManifestDigest() ?? null,
      sessionStartObserverManifestDigest: started?.manifestDigest ?? null,
      sessionStartArtifactVersion: started?.version ?? null,
    }).status === "stale";
  const verdict = judgeWindow(
    assembleWindowFacts({
      binding: binding === null ? null : { sessionId: binding.handle.value },
      boundSessionIds: boundSessionIdsOf(loaded.bindings),
      sessions: index,
      stale,
      checkout: windowCheckoutFacts(await checkoutSourceOf(context, loaded)),
      claimHeld: loaded.claim !== null,
      delivery,
      earlierBindingDelivery: earlier !== null,
      observation: presenceObservationOf(context, loaded, windowId, liveness),
      self: context.caller !== null && context.caller.windowId === context.window?.windowId,
      transport: context.host.transport,
    }),
  );
  return Object.freeze({ verdict, earlier, delivery });
}

/**
 * 落地之后到达绑定会话、既没带 Wakeflow 许可也对不上推过的短句的提示条数（1.4.13 J1，H54）：判断的 `stalled` 一行
 * 要它为零，Controller 从这里看得出 `none` 是不是因为有人在那个会话里说过话。只在这份投递的事实读得出、已落地、结果
 * 还没导入时给，零照实给；数不出（没有认领、没落地、事实读不全、已导入）就没有这个成员，不是零。数说不出是谁发的。
 */
function sinceLandingOf(
  delivery: Readonly<WindowDeliveryFacts> | null,
): Readonly<{ sinceLanding?: { outsidePrompts: number } }> {
  if (delivery === null || delivery.landing === null || delivery.resultImported) return {};
  return { sinceLanding: { outsidePrompts: delivery.outsidePromptsSinceLanding } };
}

/**
 * inspect 结果里的定位：在不在；定位记下的宿主会话（桌面 app 的 `local_` id，由传输端口给出，没有为空）也一并给出，
 * Controller 按它查那一个会话来取为这个窗口的观察，不按标题找（1.4.10）。
 */
function locatorSummary(context: EndpointContext, locator: Readonly<WindowLocatorRecord> | null) {
  if (!context.transport.hasLocator) return { status: "not-applicable" as const };
  if (locator === null) return { status: "absent" as const };
  const sessionId = context.transport.sessionIdOf(locator);
  return { status: "present" as const, ...(sessionId === null ? {} : { sessionId }) };
}

async function inspectionResult(
  context: EndpointContext,
  loaded: LoadedState,
  liveness: LivenessObservation | "unreadable" | null,
) {
  if (context.window === null || context.intent === null) {
    fail("not-found", "window-unknown", "$request.windowId");
  }
  const {
    verdict: judgment,
    earlier,
    delivery,
  } = await windowJudgmentOf(context, loaded, context.window.windowId, liveness);
  const launchValues = resolvedLaunchValuesOf(context, loaded.sessionChoices);
  return {
    kind: "WakeflowWindowBindingInspection",
    schemaVersion: WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_SCHEMA_VERSION,
    tool: WINDOW_BINDING_CONTRACT.name,
    hostId: context.host.hostId,
    windowId: context.window.windowId,
    role: context.window.role,
    launchIntent: {
      intentDigest: context.intent.intentDigest,
      podId: context.intent.podId,
      podName: context.intent.podName,
      podPlacement: context.intent.podPlacement,
      // 宿主助手按意图里的 role 选 --allowedTools；顶层 role 只是窗口身份（§13.182 F-L1-8）。
      role: context.intent.role,
      displayTitle: context.intent.displayTitle,
      root: {
        kind: context.intent.root.kind,
        rootId: context.intent.root.rootId,
        configuredPlacement: context.intent.root.configuredPlacement,
      },
      worktree: context.intent.worktree,
      attachedWorktrees: context.intent.attachedWorktrees,
      execution: executionInstructions(
        context,
        context.intent,
        loaded.worktreeReceipts,
        launchValues,
      ),
    },
    // 1.4.11：这一次用的启动取值与它们怎么定的；不是 `configured` 的，Controller 在重开之后、投递之前说出来。
    launchValues,
    binding:
      loaded.binding === null
        ? { status: "unregistered" }
        : { status: "registered", ...bindingSummary(loaded.binding) },
    claim: claimSummary(loaded.claim, loaded.claimExpired),
    locator: locatorSummary(context, loaded.locator),
    judgment: {
      condition: judgment.condition,
      action: judgment.action,
      reason: judgment.reason,
      // 这种传输上做这个动作的步骤，由传输端口渲染（共享代码不认传输名）。
      steps: context.transport.renderSteps({
        action: judgment.action,
        reason: judgment.reason,
        windowId: context.window.windowId,
        bound: loaded.binding !== null,
        launchValues,
      }),
    },
    ...sinceLandingOf(delivery),
    next: nextFor(
      context,
      loaded.bindings,
      loaded.binding !== null,
      claimNextFacts(loaded, judgment),
      judgment.action === "prepare-delivery" ? earlier : null,
    ),
  };
}

async function readBindingSource(context: EndpointContext, ref: PortableResourcePath) {
  try {
    return await readDeterministicJsonFile(context.root, ref, {
      maximumBytes: BINDING_MAXIMUM_BYTES,
      ...signalOptions(context.signal),
    });
  } catch (error: unknown) {
    if (error instanceof StableFileReadError) {
      fail("concurrency-conflict", "binding-changed", "$request.windowId", {
        cause: error,
        retryable: true,
      });
    }
    throw error;
  }
}

/**
 * 绑定变了就把定位记录换成新的一代：定位由传输端口从创建观察里取出（ADR-0025 D3；准入已保证它在场，
 * 缺席只会出现在退役路径），没有绑定或没有定位时删掉记录。没有定位子的传输什么也不做。
 */
async function refreshLocator(
  context: EndpointContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  binding: Readonly<WakeflowWindowHostBinding> | null,
  observation: CreationObservation | null,
): Promise<void> {
  const transport = context.transport;
  if (!transport.hasLocator) return;
  const target = binding === null || observation === null ? null : transport.locatorOf(observation);
  if (binding === null || target === null) {
    await retireWindowLocator(
      context.root,
      context.host.hostId,
      window.windowId,
      transport.locatorCodecs,
      context.signal,
    );
    return;
  }
  await writeWindowLocator(
    context.root,
    createWindowLocatorRecord(
      {
        programId: context.programId,
        hostId: context.host.hostId,
        windowId: binding.windowId,
        bindingId: binding.bindingId,
        registeredAt: binding.registeredAt,
        target,
      },
      transport.locatorCodecs,
    ),
    transport.locatorCodecs,
    context.signal,
  );
}

async function refreshProjection(
  context: EndpointContext,
  entry: Readonly<WakeflowWindowRuntimeUnregisteredProjectionEntry>,
  binding: Readonly<WakeflowWindowHostBinding> | null,
): Promise<Readonly<ProjectionReceipt>> {
  const target =
    binding === null
      ? entry
      : compileWakeflowWindowRuntimeRegisteredProjectionEntry(
          context.host.resourceProfile,
          entry.projection,
          binding,
        );
  return publishProjectionDocument(
    context.root,
    {
      resourceRef: target.resourceRef,
      document: target.document,
      documentDigest: target.documentDigest,
      projectionDigest: target.projection.projectionDigest,
    },
    context.signal,
  );
}

/** worktree pod 产品窗口：准入观察里的 git 事实（文件系统核对），返回可写进回执的检出。 */
async function admitWorktree(
  context: EndpointContext,
  loaded: LoadedState,
  observation: CreationObservation,
): Promise<Readonly<AdmittedPodWorktree> | null> {
  if (context.intent === null || context.intent.worktree === null) return null;
  if (observation.worktree === undefined) {
    fail("invalid-request", "worktree-receipt-required", "$request.observation.worktree");
  }
  if (context.repositoryRoot === null) {
    fail("precondition-failed", "worktree-repository-unavailable", "$request.observation.worktree");
  }
  const sessionCwd = loaded.sessions.cwdBySession.get(observation.handle.value);
  if (sessionCwd === undefined) {
    fail("precondition-failed", "hook-evidence-missing", "$request.observation.handle");
  }
  const observedRoot = context.host.transport.worktreeExecutionRoot === "observed";
  const executionRoot = observedRoot ? observation.worktree.executionRoot : sessionCwd;
  if (executionRoot === undefined || !path.isAbsolute(executionRoot)) {
    fail(
      "invalid-request",
      "worktree-execution-root-required",
      "$request.observation.worktree.executionRoot",
    );
  }
  if (!observedRoot && observation.worktree.executionRoot !== undefined) {
    fail(
      "invalid-request",
      "worktree-execution-root-unexpected",
      "$request.observation.worktree.executionRoot",
    );
  }
  const admitted = await admitPodWorktreeObservation({
    observation: observation.worktree,
    executionRoot,
    repositoryRoot: context.repositoryRoot,
  });
  // 检出必须在工作区根、它的父目录或产品仓库之内：公开结果与提示只写它相对工作区的路径（§13.161 B5-3）。
  if (!checkoutWithinBounds(context.root.absolutePath, context.repositoryRoot, admitted.path)) {
    fail(
      "precondition-failed",
      "worktree-outside-workspace",
      "$request.observation.worktree.executionRoot",
    );
  }
  // 一个检出同一时刻只属于一个 pod（§13.128）：另一 pod 的回执还指着它就拒绝，不覆盖那份归属。
  const occupied = await findPodWorktreeReceiptByPath(
    context.root,
    context.host.hostId,
    admitted.path,
    context.intent.podId,
    signalOptions(context.signal),
  );
  if (occupied !== null) {
    fail("precondition-failed", "worktree-occupied", "$request.observation.worktree", {
      details: { podId: occupied.podId },
    });
  }
  return admitted;
}

async function recordWorktree(
  context: EndpointContext,
  binding: Readonly<WakeflowWindowHostBinding>,
  worktree: Readonly<AdmittedPodWorktree> | null,
  observedAt: string,
): Promise<Readonly<WorktreeSummary> | null> {
  if (worktree === null || context.intent === null || context.intent.worktree === null) return null;
  await writePodWorktreeReceipt(
    context.root,
    createPodWorktreeReceipt({
      hostId: context.host.hostId,
      podId: context.intent.podId,
      windowId: binding.windowId,
      repositoryId: context.intent.worktree.repositoryId,
      bindingId: binding.bindingId,
      worktree,
      observedAt: parseUtcInstant(observedAt, "$request.observation.observedAt"),
    }),
    signalOptions(context.signal),
  );
  return Object.freeze({
    head: worktree.head,
    branch: worktree.branch,
    detached: worktree.branch === null,
    locked: worktree.locked,
  });
}

async function applyRegister(
  context: EndpointContext,
  store: WakeflowWindowHostBindingStoreContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  current: Readonly<WakeflowWindowHostBinding> | null,
  request: RegisterRequest,
  replayed: boolean,
  loaded: LoadedState,
): Promise<AppliedBinding> {
  const observation = request.observation;
  const worktree = await admitWorktree(context, loaded, observation);
  if (replayed) {
    // 同句柄重放：绑定不动；worktree 回执缺失或换过检出时按当前观察补写，保持幂等。
    const summary =
      current === null
        ? null
        : await recordWorktree(context, current, worktree, observation.observedAt);
    return Object.freeze({ disposition: "replayed" as const, binding: current, worktree: summary });
  }
  const binding = await createWakeflowWindowHostBindingInStore(
    context.root,
    {
      ...context.authority,
      windowId: window.windowId,
      bindingRef: wakeflowWindowHostBindingRef(context.host.resourceProfile, window.windowId),
      launchIntentDigest: observation.launchIntentDigest,
      handle: admitHandle(context, observation),
      observedAt: parseUtcInstant(observation.observedAt, "$request.observation.observedAt"),
      ...launchFactsFor(context, observation, loaded),
    },
    store,
  );
  const summary = await recordWorktree(context, binding, worktree, observation.observedAt);
  return Object.freeze({ disposition: "registered" as const, binding, worktree: summary });
}

async function applyReplace(
  context: EndpointContext,
  store: WakeflowWindowHostBindingStoreContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  current: Readonly<WakeflowWindowHostBinding> | null,
  request: ReplaceRequest,
  loaded: LoadedState,
): Promise<AppliedBinding> {
  if (current === null) fail("not-found", "binding-absent", "$request.windowId");
  const worktree = await admitWorktree(context, loaded, request.observation);
  const bindingRef = wakeflowWindowHostBindingRef(context.host.resourceProfile, window.windowId);
  const source = await readBindingSource(context, bindingRef);
  const registeredAt = readUtcWallClock(store.wallClock);
  if (Date.parse(registeredAt) <= Date.parse(current.registeredAt)) {
    fail("precondition-failed", "registered-at-not-monotonic", "$request.observation.observedAt");
  }
  const observation = request.observation;
  const replacement = createWakeflowWindowHostBinding(
    {
      programId: current.programId,
      hostId: current.hostId,
      windowId: current.windowId,
      bindingId: createWakeflowWindowHostBindingId(store.uuidFactory),
      handle: admitHandle(context, observation),
      launchIntentDigest: observation.launchIntentDigest,
      observedAt: parseUtcInstant(observation.observedAt, "$request.observation.observedAt"),
      registeredAt,
      ...launchFactsFor(context, observation, loaded),
    },
    context.host.identityProfile,
  );
  try {
    // 写入经绑定存储（L31）：它在这把锁里按刚读到的源替换，写原语的失败原样交回这里命名。
    await replaceWakeflowWindowHostBindingInStore(
      context.root,
      { ...context.authority, source, binding: replacement },
      store,
    );
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileWriteError)
      failIo("binding-replace", "$request.windowId", error);
    throw error;
  }
  const summary = await recordWorktree(context, replacement, worktree, observation.observedAt);
  return Object.freeze({
    disposition: "replaced" as const,
    binding: replacement,
    worktree: summary,
  });
}

async function applyDecommission(
  context: EndpointContext,
  store: WakeflowWindowHostBindingStoreContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  current: Readonly<WakeflowWindowHostBinding> | null,
): Promise<AppliedBinding> {
  if (current === null) fail("not-found", "binding-absent", "$request.windowId");
  const bindingRef = wakeflowWindowHostBindingRef(context.host.resourceProfile, window.windowId);
  const source = await readBindingSource(context, bindingRef);
  try {
    await retireWakeflowWindowHostBindingInStore(
      context.root,
      { ...context.authority, windowId: window.windowId, node: source.node },
      store,
    );
  } catch (error: unknown) {
    if (error instanceof ExactRegularFileUnlinkError)
      failIo("binding-retire", "$request.windowId", error);
    throw error;
  }
  return Object.freeze({ disposition: "decommissioned" as const, binding: null, worktree: null });
}

async function applyMutation(
  context: EndpointContext,
  store: WakeflowWindowHostBindingStoreContext,
  window: Readonly<WakeflowWindowRuntimeDesiredWindow>,
  current: Readonly<WakeflowWindowHostBinding> | null,
  request: MutationRequest,
  decision: MutationDecision,
  loaded: LoadedState,
): Promise<AppliedBinding> {
  switch (request.operation) {
    case "register":
      return applyRegister(
        context,
        store,
        window,
        current,
        request,
        decision.disposition === "replayed",
        loaded,
      );
    case "replace":
      return applyReplace(context, store, window, current, request, loaded);
    case "relocate":
      // 绑定不动：只有随后的 refreshLocator 用新坐标写新的定位器代际（§13.125）。
      if (current === null) fail("not-found", "binding-absent", "$request.windowId");
      return Object.freeze({ disposition: "relocated" as const, binding: current, worktree: null });
    case "decommission":
      return applyDecommission(context, store, window, current);
  }
}

/** 锁内复核：绑定摘要与（replace / decommission 时）work claim 都必须与加载快照一致。 */
async function assertUnchangedUnderLock(
  context: EndpointContext,
  loaded: LoadedState,
  request: MutationRequest,
  current: Readonly<WakeflowWindowHostBinding> | null,
): Promise<void> {
  const currentDigest = current === null ? null : bindingDigestOf(current);
  if (currentDigest !== loaded.bindingDigest) {
    fail("concurrency-conflict", "binding-changed", "$request.windowId", { retryable: true });
  }
  // 在锁内重读 work claim：加载快照后被投递抢占的窗口不能被替换或撤除。完全互斥还需要
  // 投递在取得 claim 后复核绑定摘要（或取得绑定锁）；这里只关闭本侧的窗口期。
  if (request.operation !== "replace" && request.operation !== "decommission") return;
  const windowId = context.window?.windowId;
  if (windowId === undefined) fail("not-found", "window-unknown", "$request.windowId");
  const claim = await loadClaim(context, windowId);
  if ((claim?.claimDigest ?? null) !== (loaded.claim?.claimDigest ?? null)) {
    fail("concurrency-conflict", "claim-changed", "$request.windowId", { retryable: true });
  }
}

/**
 * 锁内复验跨窗口句柄唯一性（open-items W1）：加载快照里的 handleOwners 只用于路由（早拒绝），两个窗口
 * 可以都在锁外看到对方尚未登记；进锁后用重读的 inventory 再算一次，别的窗口已持有同一句柄即
 * handle-conflict——否则绑定库（只查 bindingId 唯一）会写下第二份同句柄绑定，inventory 从此读不出来。
 */
function assertHandleUnclaimedUnderLock(
  bindings: readonly Readonly<WakeflowWindowHostBinding>[],
  windowId: string,
  request: MutationRequest,
): void {
  if (request.operation === "decommission") return;
  const rejection = rejectForeignHandleOwner(
    handleOwnersOf(bindings),
    request.observation.handle.value,
    windowId,
  );
  if (rejection !== null) fail(rejection.code, rejection.reason, rejection.path);
}

async function mutateBinding(
  context: EndpointContext,
  loaded: LoadedState,
  request: MutationRequest,
  decision: MutationDecision,
): Promise<MutationOutcome> {
  const window = context.window;
  const entry = context.unregisteredEntry;
  if (window === null || entry === null) fail("not-found", "window-unknown", "$request.windowId");
  const storeOptions = {
    ...signalOptions(context.signal),
    ...(context.clock === undefined ? {} : { wallClock: context.clock }),
    ...(context.uuidFactory === undefined ? {} : { uuidFactory: context.uuidFactory }),
  };
  try {
    return await withWakeflowWindowHostBindingStore(
      context.root,
      context.authority,
      storeOptions,
      async (store) => {
        const current =
          store.inventory.bindings.find((candidate) => candidate.windowId === window.windowId) ??
          null;
        await assertUnchangedUnderLock(context, loaded, request, current);
        assertHandleUnclaimedUnderLock(store.inventory.bindings, window.windowId, request);
        const applied = await applyMutation(
          context,
          store,
          window,
          current,
          request,
          decision,
          loaded,
        );
        const observation = request.operation === "decommission" ? null : request.observation;
        await refreshLocator(context, window, applied.binding, observation);
        const projection = await refreshProjection(context, entry, applied.binding);
        const bindings = store.inventory.bindings
          .filter((candidate) => candidate.windowId !== window.windowId)
          .concat(applied.binding === null ? [] : [applied.binding]);
        return Object.freeze({
          disposition: applied.disposition,
          binding: applied.binding,
          bindings,
          worktree: applied.worktree,
          verification: decision.operation === "decommission" ? decision.verification : null,
          projection,
        });
      },
    );
  } catch (error: unknown) {
    mapBindingStoreError(error);
  }
}

async function writeClaimReleaseReceipt(
  context: EndpointContext,
  claim: Readonly<WorkClaim>,
  loaded: LoadedState,
  request: ReleaseClaimRequest,
): Promise<void> {
  const receipt = {
    kind: "WakeflowWorkClaimForcedRelease",
    schemaVersion: 1,
    hostId: context.host.hostId,
    windowId: claim.windowId,
    claimId: claim.claimId,
    claimDigest: claim.claimDigest,
    demandId: claim.holder.demandId,
    releasedAt: loaded.now,
    evidence: request.evidence.liveness.kind,
    claimExpired: loaded.claimExpired,
  };
  const options = signalOptions(context.signal);
  const directory = `${hostRuntimeRootRef(context.host.hostId)}/observations/claim-releases`;
  try {
    await materializeDirectoryPath(
      context.root,
      parsePortableResourcePath(directory, "$claimRelease"),
      {
        mode: RECEIPT_DIRECTORY_MODE,
        ...options,
      },
    );
    await createFileAtomically(
      context.root,
      parsePortableResourcePath(`${directory}/${claim.claimId}.json`, "$claimRelease"),
      encodeUtf8(`${JSON.stringify(receipt, null, 2)}\n`, "$claimRelease"),
      { mode: BINDING_FILE_MODE, ...options },
    );
  } catch (error: unknown) {
    if (error instanceof DurableAtomicFileWriteError && error.reason === "target-exists") return;
    if (
      error instanceof DurableAtomicFileWriteError ||
      error instanceof DurableDirectoryMaterializationError
    )
      failIo("claim-release-receipt", "$request.windowId", error);
    throw error;
  }
}

async function releaseClaim(
  context: EndpointContext,
  loaded: LoadedState,
  request: ReleaseClaimRequest,
): Promise<Readonly<{ readonly claimId: string; readonly claimDigest: Sha256Digest }>> {
  const claim = loaded.claim;
  if (claim === null) fail("not-found", "claim-absent", "$request.windowId");
  // 回执先于删除：回执写入失败时 claim 仍在，同一请求可重试；回执已存在视为幂等。
  await writeClaimReleaseReceipt(context, claim, loaded, request);
  await releaseWorkClaim(context.root, claim, signalOptions(context.signal));
  return Object.freeze({ claimId: claim.claimId, claimDigest: claim.claimDigest });
}

interface MutationResultInput {
  readonly disposition: MutationDisposition | "claim-released";
  readonly binding: Readonly<WakeflowWindowHostBinding> | null;
  readonly worktree: Readonly<WorktreeSummary> | null;
  readonly verification: "machine-verified" | "manual-host-gate" | null;
  readonly claim: Readonly<{ readonly claimId: string; readonly claimDigest: Sha256Digest }> | null;
  readonly projection: Readonly<ProjectionReceipt> | null;
  readonly launchValuesNotConfigured: Readonly<WakeflowWindowResolvedLaunchValues> | null;
  readonly next: Readonly<NextProjection>;
}

function mutationResult(
  context: EndpointContext,
  request: Exclude<ResolvedWindowBindingRequest, { readonly operation: "inspect" }>,
  outcome: Readonly<MutationResultInput>,
) {
  return {
    kind: "WakeflowWindowBindingMutation",
    schemaVersion: WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_SCHEMA_VERSION,
    tool: WINDOW_BINDING_CONTRACT.name,
    hostId: context.host.hostId,
    windowId: request.windowId,
    operation: request.operation,
    disposition: outcome.disposition,
    binding: outcome.binding === null ? null : bindingSummary(outcome.binding),
    worktree: outcome.worktree,
    verification: outcome.verification,
    claim: outcome.claim,
    projection: outcome.projection,
    launchValuesNotConfigured: outcome.launchValuesNotConfigured,
    next: outcome.next,
  };
}

function isObservationFileReference(value: unknown): value is ObservationFileReference {
  return isHelperObservationFileReference(value);
}

/** 请求里按引用给出的那一项观察在哪里：字段路径、引用本身，以及换成内联值之后的请求。 */
function observationFileSlot(request: WindowBindingRequest): Readonly<{
  path: string;
  reference: ObservationFileReference;
  inline: (value: JsonValue) => JsonValue;
}> | null {
  const raw = request as unknown as JsonObject;
  if ("liveness" in request && isObservationFileReference(request.liveness)) {
    return {
      path: "$request.liveness",
      reference: request.liveness,
      inline: (value) => ({ ...raw, liveness: value }),
    };
  }
  if ("observation" in request && isObservationFileReference(request.observation)) {
    return {
      path: "$request.observation",
      reference: request.observation,
      inline: (value) => ({ ...raw, observation: value }),
    };
  }
  if ("closure" in request && isObservationFileReference(request.closure)) {
    return {
      path: "$request.closure",
      reference: request.closure,
      inline: (value) => ({ ...raw, closure: value }),
    };
  }
  if ("evidence" in request && isObservationFileReference(request.evidence.liveness)) {
    return {
      path: "$request.evidence.liveness",
      reference: request.evidence.liveness,
      inline: (value) => ({ ...raw, evidence: { liveness: value } }),
    };
  }
  return null;
}

/**
 * 宿主观察按引用（open-items K2）：助手把观察落在本宿主的私有观察目录里并给出文件与摘要，Agent 传引用而不是
 * 把几千字的 JSON 逐字抄一遍。这里按引用读回——只认本宿主那个目录里的文件、有界、不跟随符号链接、字节摘要
 * 必须相符——再把内容放回请求原处，用同一份 Schema 重新准入。从此以后它与内联给出的观察没有区别：它仍是
 * Agent 转报的宿主观察，不因为走了文件就多一分可信。
 */
async function resolveObservationFiles(
  context: EndpointContext,
  request: WindowBindingRequest,
): Promise<ResolvedWindowBindingRequest> {
  const slot = observationFileSlot(request);
  if (slot === null) return request as ResolvedWindowBindingRequest;
  const content = await readHelperObservationFile(
    context.root,
    context.host.hostId,
    slot.reference,
    slot.path,
    context.signal,
  );
  // 文件里不许再是一个引用：内联之后重新准入的请求必须已经没有引用。
  const resolved = WINDOW_BINDING_CONTRACT.parseRequest(slot.inline(content));
  if (observationFileSlot(resolved) !== null) {
    fail("precondition-failed", "observation-file-content", `${slot.path}.file`);
  }
  return resolved as ResolvedWindowBindingRequest;
}

/**
 * inspect 的存活观察（1.4.10）：给了引用就按引用读回并用同一份 Schema 重新准入，与别的操作同一条路。读不出、摘要
 * 不符、内容不合 Schema 都不让 inspect 失败——窗口判断把它当作"观察不了"，请使用者，而不是猜。
 */
async function inspectLiveness(
  context: EndpointContext,
  request: InspectRequest,
): Promise<LivenessObservation | "unreadable" | null> {
  if (request.liveness === undefined) return null;
  try {
    const resolved = await resolveObservationFiles(context, request);
    return resolved.operation === "inspect" ? (resolved.liveness ?? null) : null;
  } catch (error: unknown) {
    if (!isWakeflowError(error) || context.signal?.aborted === true) throw error;
    return "unreadable";
  }
}

async function inspectOperation(context: EndpointContext, request: InspectRequest) {
  const liveness = await inspectLiveness(context, request);
  const needs = { judge: true, choices: context.currentHost.resolveLaunchValues !== undefined };
  return inspectionResult(context, await loadState(context, null, needs), liveness);
}

/**
 * 换绑把带上的会话取值写进绑定（1.4.11）：只有宿主既记启动事实、又解析启动取值时才读接替链的记录。登记的窗口
 * 没有绑定（有的话是重放或被拒），relocate 不动绑定，都不读。
 */
function operationNeeds(context: EndpointContext, request: OperationRequest): Readonly<LoadNeeds> {
  const host = context.currentHost;
  return {
    judge: false,
    choices:
      request.operation === "replace" &&
      host.renderLaunchValues !== undefined &&
      host.resolveLaunchValues !== undefined,
  };
}

async function executeOperation(context: EndpointContext, request: OperationRequest) {
  const loaded = await loadState(
    context,
    request.operation === "register" ||
      request.operation === "replace" ||
      request.operation === "relocate"
      ? request.observation
      : null,
    operationNeeds(context, request),
  );
  const decision = decideEndpointCommand(
    request.windowId,
    endpointState(context, loaded),
    toCommand(context, loaded, request),
  );
  if (!decision.accepted) {
    fail(
      decision.code,
      decision.reason,
      decision.path,
      decision.details === undefined ? {} : { details: decision.details },
    );
  }
  if (decision.operation === "release-claim") {
    const claim = await releaseClaim(context, loaded, request as ReleaseClaimRequest);
    return mutationResult(context, request, {
      disposition: "claim-released",
      binding: loaded.binding,
      worktree: null,
      verification: null,
      claim,
      projection: null,
      launchValuesNotConfigured: null,
      next: nextFor(context, loaded.bindings, loaded.binding !== null, NO_CLAIM),
    });
  }
  const outcome = await mutateBinding(context, loaded, request as MutationRequest, decision);
  return mutationResult(context, request, {
    disposition: outcome.disposition,
    binding: outcome.binding,
    worktree: outcome.worktree,
    verification: outcome.verification,
    claim: null,
    projection: outcome.projection,
    launchValuesNotConfigured: launchValuesNotConfiguredOf(
      context,
      loaded,
      request as MutationRequest,
    ),
    next: nextFor(context, outcome.bindings, outcome.binding !== null, claimNextFacts(loaded)),
  });
}

/**
 * `wakeflow_register_window_binding` 的操作规格；登记在本切片的 `tool.ts`。声明释放与绑定变更都改变活动投影的
 * 事实（pod 的 worktree 回执、窗口身份），操作工具在提交后重算投影（§13.128）；inspect 只读。
 */
export const WINDOW_BINDING_SPEC: OperationToolSpec<WindowBindingRequest, EndpointContext> = {
  scope: (request) => (request.operation === "inspect" ? "read" : "shared"),
  // worktree 观察是 git 原文，检出路径必然在工作区根或 home 之下；内核准入要原文，
  // 回执是私有的，公共结果只回 head / branch / locked（§13.128）。
  requestPrivacyExemptPaths: ["observation.worktree"],
  open: (root, request, host, execution) => openContext(root, host, request, execution),
  privateValues: (context) => [context.snapshot.ledgerRoot],
  body: async (context, request) => {
    if (request.operation === "inspect") return inspectOperation(context, request);
    // 按引用读回只换掉观察那一项，操作不变。
    return executeOperation(
      context,
      (await resolveObservationFiles(context, request)) as OperationRequest,
    );
  },
};
