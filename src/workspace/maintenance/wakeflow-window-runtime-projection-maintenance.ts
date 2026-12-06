import type { WakeflowConfigModel } from "../../configuration/wakeflow-config.js";
import {
  readWakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { createFileAtomically } from "../../foundation/filesystem/durable-atomic-file-write.js";
import { DurableAtomicFileWriteError } from "../../foundation/filesystem/durable-atomic-file-write-contract.js";
import {
  DurableDirectoryMaterializationError,
  materializeDirectoryPath,
} from "../../foundation/filesystem/durable-directory-materialization.js";
import {
  ExactRegularFileUnlinkError,
  unlinkRegularFileExactly,
} from "../../foundation/filesystem/exact-regular-file-unlink.js";
import {
  type RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { signalOptions, throwIfAborted } from "../../foundation/node/abort-signal.js";
import { encodeUtf8 } from "../../foundation/text/utf8.js";
import { isWakeflowError } from "../../kernel/error.js";
import { withWorkspaceOperationScope } from "../../kernel/workspace-operation-scope.js";
import type {
  ExecuteWakeflowHostMaintenanceOperationRequest,
  PlanWakeflowHostMaintenanceContributionRequest,
  WakeflowHostMaintenanceOperationReceipt,
} from "./wakeflow-host-maintenance-capability.js";
import type {
  WakeflowHostMaintenanceOperation,
  WakeflowHostMaintenanceOperationInput,
} from "./wakeflow-host-maintenance-contribution.js";
import type { WakeflowStaticMaterializationAction } from "./wakeflow-static-materialization-preview-contract.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";
import {
  WAKEFLOW_HOST_RUNTIME_PROFILES_ROOT_REF,
  wakeflowHostIdentityRootRef,
  wakeflowHostProjectionsRootRef,
  wakeflowHostRuntimeRootRef,
} from "../workspace-host-runtime-paths.js";
import {
  inspectStrayWakeflowWindowHostBindingFiles,
  WakeflowWindowHostBindingStoreError,
  withWakeflowWindowHostBindingStore,
} from "../window-runtime/wakeflow-window-host-binding-store.js";
import {
  compileWakeflowWindowHostBindingStoreAuthority,
  WakeflowWindowHostBindingStoreAuthorityError,
} from "../window-runtime/wakeflow-window-host-binding-store-authority.js";
import type { WakeflowWindowHostIdentityProfile } from "../window-runtime/wakeflow-window-host-identity-profile.js";
import {
  wakeflowWindowHostBindingRootRef,
  wakeflowWindowRuntimeProjectionRef,
  wakeflowWindowRuntimeProjectionRootRef,
} from "../wakeflow-window-runtime-paths.js";
import {
  inspectWakeflowWindowRuntimeProjectionDocument,
  publishWakeflowWindowRuntimeProjectionDocument,
  WAKEFLOW_WINDOW_RUNTIME_PROJECTION_FILE_MODE,
} from "../window-runtime/wakeflow-window-runtime-projection-document.js";
import {
  compileWakeflowWindowRuntimeProjectionExpectedEntries,
  failWindowRuntimeProjection,
  inspectWakeflowWindowRuntimeProjectionEntries,
  resolveWakeflowWindowRuntimeProjectionExpectedEntries,
  type WakeflowWindowRuntimeProjectionExpectedEntries,
  type WakeflowWindowRuntimeProjectionExpectedEntry,
  type WakeflowWindowRuntimeProjectionInputs,
} from "../window-runtime/wakeflow-window-runtime-projection-inspection.js";
import {
  compileWakeflowWindowRuntimeUnregisteredProjectionSet,
  WakeflowWindowRuntimeUnregisteredProjectionError,
} from "../window-runtime/wakeflow-window-runtime-unregistered-projection.js";

/**
 * Wakeflow Workspace / Maintenance：对账时窗口运行投影的重建（能力卡 1 §1.4 自动修复）。
 *
 * 每个窗口的目标文档由当前 Config 与当前 Binding inventory 重算（观察缝
 * `wakeflow-window-runtime-projection-inspection.ts`，与 `wakeflow_status` / `wakeflow_verify`
 * 共用同一份判定）。磁盘文档缺失或过期（合法但内容不同）出一条宿主维护操作，由宿主 capability
 * 在维护事务内执行；读不出或不是确定性 JSON 的文档只报告 `window-runtime-projection-unsafe`，
 * 不覆盖。宿主运行时根尚未发布时，共享骨架步骤发布目录骨架与全部未登记投影，本模块只为仍有
 * Binding 的窗口出（已登记投影的）操作（§13.114 D2）。fresh 由共享步骤发布全部未登记投影。
 *
 * 目标文档需要宿主的 identity profile，所以本模块经宿主 capability 端口进入维护事务，
 * 而不是静态预览：共享层不能选择宿主身份。两个宿主的 capability 都经同一组贡献函数
 * （`planWakeflowHostWindowRuntimeProjections`、`isWakeflowWindowRuntimeProjectionOperation`、
 * `executeWakeflowHostWindowRuntimeProjectionOperation`）进入，只各自给出 identity profile。
 */

const WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OPERATION_KIND = "window-runtime-projection" as const;
const WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OWNER_ID = "window-runtime-projection" as const;
const WAKEFLOW_WINDOW_RUNTIME_PROJECTION_UNSAFE_BLOCKER =
  "window-runtime-projection-unsafe" as const;
const WAKEFLOW_WINDOW_RUNTIME_PROJECTION_UNAVAILABLE_BLOCKER =
  "window-runtime-projection-unavailable" as const;

export interface PlanWakeflowWindowRuntimeProjectionMaintenanceRequest
  extends WakeflowWindowRuntimeProjectionInputs {
  readonly action: WakeflowStaticMaterializationAction;
  readonly signal?: AbortSignal;
}

export interface WakeflowWindowRuntimeProjectionMaintenancePlan {
  readonly operations: readonly WakeflowHostMaintenanceOperationInput[];
  readonly blockerCodes: readonly string[];
}

export interface ExecuteWakeflowWindowRuntimeProjectionOperationRequest
  extends WakeflowWindowRuntimeProjectionInputs {
  readonly operationId: string;
  readonly targetKey: string;
  readonly targetDigest: Sha256Digest;
  readonly signal?: AbortSignal;
}

export interface WakeflowWindowRuntimeProjectionOperationReceipt {
  readonly operationId: string;
  readonly disposition: "current" | "created" | "updated";
  readonly observationDigest: Sha256Digest;
}

function operationFor(
  entry: Readonly<WakeflowWindowRuntimeProjectionExpectedEntry>,
  sourceDigest: Sha256Digest | null,
): WakeflowHostMaintenanceOperationInput {
  return {
    operationId: `window-runtime-projection:${entry.windowId}`,
    operationKind: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OPERATION_KIND,
    ownerId: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OWNER_ID,
    targetKey: entry.windowId,
    sourceDigest,
    targetDigest: entry.target.documentDigest,
    payload: {
      windowId: entry.windowId,
      resourceRef: entry.target.resourceRef,
      registered: entry.registered,
      projectionDigest: entry.target.projectionDigest,
    },
  };
}

/** 零写入规划：缺失或过期的投影各出一条操作；读不稳的投影与读不出的 inventory 只报告。 */
export async function planWakeflowWindowRuntimeProjectionMaintenance(
  rootValue: RootedDirectory,
  request: PlanWakeflowWindowRuntimeProjectionMaintenanceRequest,
): Promise<Readonly<WakeflowWindowRuntimeProjectionMaintenancePlan>> {
  throwIfAborted(request.signal);
  const inputs: WakeflowWindowRuntimeProjectionInputs = request;
  // fresh 由共享步整体发布投影；detach-workspace 的共享步整体退役投影（ADR-0024），宿主不再补发。
  if (request.action === "fresh-initialize" || request.action === "detach-workspace") {
    return Object.freeze({ operations: Object.freeze([]), blockerCodes: Object.freeze([]) });
  }
  let expected = await resolveWakeflowWindowRuntimeProjectionExpectedEntries(
    rootValue,
    inputs,
    request.signal,
  );
  // 宿主运行时根缺失：共享预览在同一事务里先补目录骨架与未登记投影（§13.114 D2），本贡献只为
  // 仍有 Binding 的窗口出 registered 投影操作；未登记窗口由骨架步骤发布。
  const runtimeMissing = expected.kind === "runtime-missing";
  if (runtimeMissing) {
    expected = await resolveWakeflowWindowRuntimeProjectionExpectedEntries(
      rootValue,
      inputs,
      request.signal,
      { projectionRootRequired: false },
    );
  }
  if (expected.kind === "runtime-missing") {
    return Object.freeze({ operations: Object.freeze([]), blockerCodes: Object.freeze([]) });
  }
  if (expected.kind === "inventory-unavailable") {
    // 对账的共享步先删掉不属于配置的窗口留下的登记文件（1.4.11，V1 L01 F1）：登记表读不出正是因为它们时
    // 这里不挡，投影留给下一次对账。
    const strays =
      request.action === "reconcile"
        ? await inspectStrayWakeflowWindowHostBindingFiles(
            rootValue,
            request.resourceProfile,
            new Set<string>(request.config.topology.windows.map((window) => window.windowId)),
            request.signal,
          ).catch((error: unknown) => {
            if (error instanceof WakeflowWindowHostBindingStoreError) return [];
            throw error;
          })
        : [];
    return Object.freeze({
      operations: Object.freeze([]),
      blockerCodes: Object.freeze(
        strays.length > 0 ? [] : [WAKEFLOW_WINDOW_RUNTIME_PROJECTION_UNAVAILABLE_BLOCKER],
      ),
    });
  }
  const operations: WakeflowHostMaintenanceOperationInput[] = [];
  let unsafe = false;
  const inspected = await inspectWakeflowWindowRuntimeProjectionEntries(
    rootValue,
    expected.entries,
    request.signal,
  );
  for (const item of inspected) {
    if (runtimeMissing && !item.entry.registered) continue;
    if (item.status === "current") continue;
    if (item.status === "unsafe") {
      unsafe = true;
      continue;
    }
    operations.push(operationFor(item.entry, item.currentDigest));
  }
  return Object.freeze({
    operations: Object.freeze(operations),
    blockerCodes: Object.freeze(unsafe ? [WAKEFLOW_WINDOW_RUNTIME_PROJECTION_UNSAFE_BLOCKER] : []),
  });
}

export interface RefreshWakeflowWindowRuntimeProjectionsRequest {
  readonly resourceProfile: Readonly<WakeflowWorkspaceHostResourceProfile>;
  readonly identityProfile: Readonly<WakeflowWindowHostIdentityProfile>;
  readonly signal?: AbortSignal;
}

/** Rendering inputs and publication share the registration lock; observation remains zero-write. */
async function withCurrentProjectionEntries<Result>(
  root: RootedDirectory,
  source:
    | WakeflowWindowRuntimeProjectionInputs
    | (() => Promise<WakeflowWindowRuntimeProjectionInputs>),
  signal: AbortSignal | undefined,
  operation: (expected: WakeflowWindowRuntimeProjectionExpectedEntries) => Promise<Result>,
): Promise<Result> {
  let inputs = typeof source === "function" ? await source() : source;
  let authority: ReturnType<typeof compileWakeflowWindowHostBindingStoreAuthority>;
  try {
    authority = compileWakeflowWindowHostBindingStoreAuthority(
      inputs.config,
      inputs.resourceProfile,
      inputs.identityProfile,
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowWindowHostBindingStoreAuthorityError) {
      failWindowRuntimeProjection("topology", error.path, error);
    }
    throw error;
  }
  for (const resourceRef of [
    wakeflowWindowRuntimeProjectionRootRef(inputs.resourceProfile),
    authority.bindingRootRef,
  ]) {
    let present: boolean;
    try {
      present = (await root.inspectResourceOrNull(resourceRef, "$projectionRoot")) !== null;
    } catch (error: unknown) {
      if (error instanceof RootedDirectoryError) {
        failWindowRuntimeProjection("input", "$root", error);
      }
      throw error;
    }
    if (!present) return operation({ kind: "runtime-missing" });
  }
  let first = true;
  const loadAuthority = async () => {
    if (!first && typeof source === "function") inputs = await source();
    first = false;
    return compileWakeflowWindowHostBindingStoreAuthority(
      inputs.config,
      inputs.resourceProfile,
      inputs.identityProfile,
    );
  };
  try {
    return await withWakeflowWindowHostBindingStore(
      root,
      loadAuthority,
      signal === undefined ? {} : { signal },
      async (store) =>
        operation({
          kind: "entries",
          entries: compileWakeflowWindowRuntimeProjectionExpectedEntries(inputs, store.inventory),
        }),
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowWindowHostBindingStoreError) {
      return operation({ kind: "inventory-unavailable" });
    }
    throw error;
  }
}

/**
 * 配置事务收尾：窗口集变了（pod 创建 / 关闭）就把本宿主缺失或过期的窗口投影收敛到新 Config 与
 * 当前 Binding 的重算；每份投影的指纹覆盖整个期望拓扑，所以别的窗口增减也会让它过期
 * （G6，§13.111 D5）。unsafe 原样保留；宿主运行时根未发布或 inventory 读不出时不写。
 */
export async function refreshWakeflowWindowRuntimeProjections(
  rootValue: RootedDirectory,
  request: RefreshWakeflowWindowRuntimeProjectionsRequest,
): Promise<void> {
  throwIfAborted(request.signal);
  const loadInputs = async () => {
    let snapshot: Awaited<ReturnType<typeof readWakeflowConfigAuthoritySnapshot>>;
    try {
      snapshot = await readWakeflowConfigAuthoritySnapshot(
        rootValue,
        request.signal === undefined ? {} : { signal: request.signal },
      );
    } catch (error: unknown) {
      if (error instanceof WakeflowConfigAuthoritySnapshotError) {
        failWindowRuntimeProjection("input", "$config", error);
      }
      throw error;
    }
    return Object.freeze({
      config: snapshot.model,
      resourceProfile: request.resourceProfile,
      identityProfile: request.identityProfile,
    });
  };
  // 操作域与投影发布抛出的公共错误原样穿出：唯一的调用方（pod 的安静刷新）把它与投影错误一样吞下。
  return withWorkspaceOperationScope(
    rootValue,
    "shared",
    () =>
      withCurrentProjectionEntries(rootValue, loadInputs, request.signal, async (expected) => {
        if (expected.kind !== "entries") return;
        const inspected = await inspectWakeflowWindowRuntimeProjectionEntries(
          rootValue,
          expected.entries,
          request.signal,
        );
        for (const item of inspected) {
          // 读不出的投影原样保留，只由 verify 报出。
          if (item.status === "current" || item.status === "unsafe") continue;
          await publishWakeflowWindowRuntimeProjectionDocument(
            rootValue,
            item.entry.target,
            request.signal,
          );
        }
      }),
    request.signal === undefined ? {} : { signal: request.signal },
  );
}

export interface EnsureWakeflowWindowRuntimeSkeletonRequest {
  readonly config: WakeflowConfigModel;
  readonly resourceProfile: Readonly<WakeflowWorkspaceHostResourceProfile>;
  readonly signal?: AbortSignal;
}

export interface WakeflowWindowRuntimeSkeletonReceipt {
  readonly created: boolean;
  readonly directoriesCreated: number;
  readonly projectionsPublished: number;
}

/**
 * 对账 / 重配置补齐本宿主运行时的目录骨架（与 fresh 同一组六个 0700 目录）与缺失的未登记
 * 投影（§13.114 D2）；已有投影一律不动——过期的由宿主 capability 的逐窗口操作重建，读不出的
 * 只报告。只需资源 profile，所以可以在共享执行器里跑。
 */
export async function ensureWakeflowWindowRuntimeSkeleton(
  rootValue: RootedDirectory,
  request: EnsureWakeflowWindowRuntimeSkeletonRequest,
): Promise<Readonly<WakeflowWindowRuntimeSkeletonReceipt>> {
  throwIfAborted(request.signal);
  const { config, resourceProfile } = request;
  let unregistered: ReturnType<typeof compileWakeflowWindowRuntimeUnregisteredProjectionSet>;
  try {
    unregistered = compileWakeflowWindowRuntimeUnregisteredProjectionSet(config, resourceProfile);
  } catch (error: unknown) {
    if (error instanceof WakeflowWindowRuntimeUnregisteredProjectionError) {
      failWindowRuntimeProjection("topology", error.path, error);
    }
    throw error;
  }
  const signal = request.signal;
  let directoriesCreated = 0;
  for (const resourceRef of [
    WAKEFLOW_HOST_RUNTIME_PROFILES_ROOT_REF,
    wakeflowHostRuntimeRootRef(resourceProfile),
    wakeflowHostIdentityRootRef(resourceProfile),
    wakeflowHostProjectionsRootRef(resourceProfile),
    wakeflowWindowHostBindingRootRef(resourceProfile),
    wakeflowWindowRuntimeProjectionRootRef(resourceProfile),
  ]) {
    let present: boolean;
    try {
      present = (await rootValue.inspectResourceOrNull(resourceRef, "$skeleton")) !== null;
    } catch (error: unknown) {
      if (!(error instanceof RootedDirectoryError)) throw error;
      failWindowRuntimeProjection("effect", `$skeleton/${resourceRef}`, error);
    }
    try {
      await materializeDirectoryPath(rootValue, resourceRef, {
        mode: 0o700,
        ...(signal === undefined ? {} : { signal }),
      });
    } catch (error: unknown) {
      if (error instanceof DurableDirectoryMaterializationError) {
        failWindowRuntimeProjection("effect", `$skeleton/${resourceRef}`, error);
      }
      throw error;
    }
    if (!present) directoriesCreated += 1;
  }
  let projectionsPublished = 0;
  for (const entry of unregistered.entries) {
    const target = Object.freeze({
      resourceRef: entry.resourceRef,
      document: entry.document,
      documentDigest: entry.documentDigest,
      projectionDigest: entry.projection.projectionDigest,
    });
    try {
      const inspection = await inspectWakeflowWindowRuntimeProjectionDocument(
        rootValue,
        target,
        signal,
      );
      if (inspection.status !== "missing") continue;
      // A registration may publish after the missing observation. Skeleton repair only
      // creates: it must never reinterpret the new document as stale and replace it.
      await createFileAtomically(
        rootValue,
        target.resourceRef,
        encodeUtf8(target.document, "$projection"),
        {
          mode: WAKEFLOW_WINDOW_RUNTIME_PROJECTION_FILE_MODE,
          ...(signal === undefined ? {} : { signal }),
        },
      );
    } catch (error: unknown) {
      if (error instanceof DurableAtomicFileWriteError) {
        if (error.reason === "target-exists") continue;
        failWindowRuntimeProjection("effect", "$projection", error);
      }
      throw error;
    }
    projectionsPublished += 1;
  }
  return Object.freeze({
    created: directoriesCreated + projectionsPublished > 0,
    directoriesCreated,
    projectionsPublished,
  });
}

export interface RetireWakeflowWindowRuntimeProjectionsRequest {
  readonly resourceProfile: Readonly<WakeflowWorkspaceHostResourceProfile>;
  readonly windowIds: readonly WakeflowDurableId<"window">[];
  readonly signal?: AbortSignal;
}

export interface WakeflowWindowRuntimeProjectionRetirementReceipt {
  /** 精确删除的投影文件数。 */
  readonly retired: number;
  /** 本来就不存在的投影文件数。 */
  readonly absent: number;
}

/**
 * 窗口离开配置（pod 关闭）后退役本宿主的投影文件（§13.114 D3）：只按已知 windowId 精确删除，
 * 不枚举投影目录；文件不在即 absent。投影是派生物，退役失败由调用方决定是否只报告。
 */
export async function retireWakeflowWindowRuntimeProjections(
  rootValue: RootedDirectory,
  request: RetireWakeflowWindowRuntimeProjectionsRequest,
): Promise<Readonly<WakeflowWindowRuntimeProjectionRetirementReceipt>> {
  throwIfAborted(request.signal);
  const { resourceProfile } = request;
  let retired = 0;
  let absent = 0;
  for (const windowId of request.windowIds) {
    const resourceRef = wakeflowWindowRuntimeProjectionRef(resourceProfile, windowId);
    let resource: Awaited<ReturnType<RootedDirectory["inspectResourceOrNull"]>>;
    try {
      resource = await rootValue.inspectResourceOrNull(resourceRef, "$projection");
    } catch (error: unknown) {
      if (!(error instanceof RootedDirectoryError)) throw error;
      failWindowRuntimeProjection("effect", "$projection", error);
    }
    if (resource === null) {
      absent += 1;
      continue;
    }
    const node = resource.node;
    try {
      await unlinkRegularFileExactly(rootValue, resourceRef, {
        expectedNode: node,
        ...(request.signal === undefined ? {} : { signal: request.signal }),
      });
    } catch (error: unknown) {
      if (error instanceof ExactRegularFileUnlinkError) {
        failWindowRuntimeProjection("effect", "$projection", error);
      }
      throw error;
    }
    retired += 1;
  }
  return Object.freeze({ retired, absent });
}

/** 在维护事务内重算同一窗口的目标文档，核对与计划一致后发布；目标已相同即 current。 */
export async function executeWakeflowWindowRuntimeProjectionOperation(
  rootValue: RootedDirectory,
  request: ExecuteWakeflowWindowRuntimeProjectionOperationRequest,
): Promise<Readonly<WakeflowWindowRuntimeProjectionOperationReceipt>> {
  throwIfAborted(request.signal);
  return withCurrentProjectionEntries(rootValue, request, request.signal, async (expected) => {
    if (expected.kind !== "entries") failWindowRuntimeProjection("plan", "$operation");
    const entry = expected.entries.find((candidate) => candidate.windowId === request.targetKey);
    if (
      entry === undefined ||
      request.operationId !== `window-runtime-projection:${entry.windowId}` ||
      entry.target.documentDigest !== request.targetDigest
    ) {
      failWindowRuntimeProjection("plan", "$operation");
    }
    let receipt: Awaited<ReturnType<typeof publishWakeflowWindowRuntimeProjectionDocument>>;
    try {
      receipt = await publishWakeflowWindowRuntimeProjectionDocument(
        rootValue,
        entry.target,
        request.signal,
      );
    } catch (error: unknown) {
      if (isWakeflowError(error)) {
        failWindowRuntimeProjection("effect", "$projection", error);
      }
      throw error;
    }
    return Object.freeze({
      operationId: request.operationId,
      disposition:
        receipt.disposition === "current"
          ? ("current" as const)
          : receipt.disposition === "created"
            ? ("created" as const)
            : ("updated" as const),
      observationDigest: receipt.documentDigest,
    });
  });
}

/** 宿主贡献的投影部分：计划输入取自宿主维护请求，宿主只给出自己的 identity profile。 */
export function planWakeflowHostWindowRuntimeProjections(
  rootValue: RootedDirectory,
  request: PlanWakeflowHostMaintenanceContributionRequest,
  identityProfile: Readonly<WakeflowWindowHostIdentityProfile>,
): Promise<Readonly<WakeflowWindowRuntimeProjectionMaintenancePlan>> {
  return planWakeflowWindowRuntimeProjectionMaintenance(rootValue, {
    action: request.action,
    config: request.config,
    resourceProfile: request.profile,
    identityProfile,
    ...signalOptions(request.signal),
  });
}

/** 宿主闭合分派里的投影一支：种类与 owner 都是本模块的。 */
export function isWakeflowWindowRuntimeProjectionOperation(
  operation: Readonly<WakeflowHostMaintenanceOperation>,
): boolean {
  return (
    operation.operationKind === WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OPERATION_KIND &&
    operation.ownerId === WAKEFLOW_WINDOW_RUNTIME_PROJECTION_OWNER_ID
  );
}

/** 执行宿主维护事务里的一条投影操作；宿主只给出自己的 identity profile。 */
export function executeWakeflowHostWindowRuntimeProjectionOperation(
  rootValue: RootedDirectory,
  request: ExecuteWakeflowHostMaintenanceOperationRequest,
  identityProfile: Readonly<WakeflowWindowHostIdentityProfile>,
): Promise<Readonly<WakeflowHostMaintenanceOperationReceipt>> {
  return executeWakeflowWindowRuntimeProjectionOperation(rootValue, {
    config: request.config,
    resourceProfile: request.profile,
    identityProfile,
    operationId: request.operation.operationId,
    targetKey: request.operation.targetKey,
    targetDigest: request.operation.targetDigest,
    ...signalOptions(request.signal),
  });
}
