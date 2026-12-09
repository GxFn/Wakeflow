import {
  readWakeflowConfigAuthoritySnapshot,
  type WakeflowConfigAuthoritySnapshot,
  WakeflowConfigAuthoritySnapshotError,
} from "../../configuration/wakeflow-config-authority-snapshot.js";
import { openWakeflowLedgerRoot } from "../../configuration/wakeflow-workspace-authority.js";
import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { WakeflowErrorCode } from "../../contracts/vocabulary/wakeflow-error-code.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import {
  sameFileNodeIdentity,
  sameFileNodeSnapshot,
} from "../../foundation/filesystem/file-node-snapshot.js";
import { isPrivateDirectory } from "../../foundation/filesystem/private-node-policy.js";
import {
  RootedDirectory,
  RootedDirectoryError,
} from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError } from "../../foundation/node/abort-signal.js";
import { fail as failWakeflow } from "../../kernel/error.js";
import { LedgerAuthorityStore } from "../ledger/ledger-authority-store.js";
import { locateLatestDemandArchive } from "./demand-archive-locator.js";
import {
  type LoadedDemandEventSourcingRootAuthority,
  loadDemandEventSourcingRootAuthority,
} from "./event-sourcing/demand-event-sourcing-root-authority.js";
import { demandFinalRootRef } from "../../kernel/layout.js";

/**
 * Wakeflow Governance / Demand：一次业务操作共享的只读组合权威上下文。
 *
 * 本模块只负责安全打开当前Config、Ledger root和一个已发布Demand root。Mutation入口
 * 与只读入口都走Snapshot + tail，并执行同一Demand/Ledger/Inventory闭包；严格审计由
 * 校验入口直接调用 `DemandEventSourcingRepository.audit`（见 demand-verify-gates）。它不解释Tasking、Delivery、Result或Review规则，也不写事件、投影或
 * 宿主状态；各领域owner在该上下文之上继续执行自己的准入。
 */

export interface DemandOperationAuthorityContext {
  readonly config: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly demandRoot: RootedDirectory;
  readonly ledgerRoot: RootedDirectory;
  readonly loaded: Readonly<LoadedDemandEventSourcingRootAuthority>;
}

export type DemandOperationAuthorityContextErrorReason =
  | "root"
  | "config"
  | "demand-authority"
  | "stale-config";

/** 通用Demand操作上下文无法安全打开、保持或关闭时的稳定错误。 */
export class DemandOperationAuthorityContextError extends ModuleError<DemandOperationAuthorityContextErrorReason> {
  static override readonly code = "wakeflow-demand-operation-authority-context";
}

const fail: Fail<DemandOperationAuthorityContextErrorReason> = failWith(
  DemandOperationAuthorityContextError,
);

/** 从Workspace root安全打开一个已发布Demand的私有根目录。 */
export async function openDemandOperationRoot(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
): Promise<RootedDirectory> {
  let observation: Awaited<ReturnType<RootedDirectory["inspectExistingResource"]>>;
  try {
    observation = await workspaceRoot.inspectExistingResource(
      demandFinalRootRef(demandId),
      "$demandRoot",
    );
  } catch (error: unknown) {
    if (error instanceof RootedDirectoryError) fail("root", "$demandRoot", error);
    throw error;
  }
  if (!isPrivateDirectory(observation.node)) fail("root", "$demandRoot");
  let demandRoot: RootedDirectory | undefined;
  try {
    demandRoot = await RootedDirectory.open(
      observation.physicalPath,
      "$demandRoot",
      // 派生根继承来源根的持久化级别：同一次调用打开的多个根不得对耐久性有分歧。
      { durability: workspaceRoot.durability },
    );
    const current = await demandRoot.assertCurrent("$demandRoot");
    if (!sameFileNodeIdentity(observation.node, current)) fail("root", "$demandRoot");
    return demandRoot;
  } catch (error: unknown) {
    if (demandRoot !== undefined) {
      try {
        await demandRoot.close();
      } catch {
        // 首个打开或身份准入错误优先。
      }
    }
    if (error instanceof DemandOperationAuthorityContextError) throw error;
    if (error instanceof RootedDirectoryError) fail("root", "$demandRoot", error);
    throw error;
  }
}

/** 关闭一个Demand操作持有的RootedDirectory。 */
export async function closeDemandOperationRoot(root: RootedDirectory): Promise<void> {
  try {
    await root.close();
  } catch (error: unknown) {
    fail("root", "$demandRoot", error);
  }
}

/**
 * 打开当前Config、Ledger与Demand组合上下文；按 ADR-0005 默认走快照加尾部，
 * 校验类入口应直接用仓储的 `audit` 从 Commit 1 完整审计。
 */
export async function openDemandOperationAuthorityContext(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  signal: AbortSignal | undefined,
): Promise<Readonly<DemandOperationAuthorityContext>> {
  let config: Readonly<WakeflowConfigAuthoritySnapshot>;
  try {
    config = await readWakeflowConfigAuthoritySnapshot(
      workspaceRoot,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      fail("config", "$config", error);
    }
    throw error;
  }
  let ledgerRoot: RootedDirectory | undefined;
  let demandRoot: RootedDirectory | undefined;
  try {
    // 与各工具同一个打开法；它的拒绝已是公开回答（`$request.root`），下面的翻译认不出它，原样上行。
    ledgerRoot = await openWakeflowLedgerRoot(workspaceRoot, config);
    demandRoot = await openDemandOperationRoot(workspaceRoot, demandId);
    const loaded = await loadDemandEventSourcingRootAuthority(
      demandRoot,
      new LedgerAuthorityStore(ledgerRoot),
      signal === undefined ? {} : { signal },
    );
    return Object.freeze({ config, demandRoot, ledgerRoot, loaded });
  } catch (error: unknown) {
    if (demandRoot !== undefined) {
      try {
        await demandRoot.close();
      } catch {
        // 首个权威加载错误优先。
      }
    }
    if (ledgerRoot !== undefined) {
      try {
        await ledgerRoot.close();
      } catch {
        // 首个权威加载错误优先。
      }
    }
    if (error instanceof DemandOperationAuthorityContextError) throw error;
    if (error instanceof RootedDirectoryError) fail("root", error.path, error);
    // 其余模块失败都出自加载这个 Demand 的权威（清点、身份、权威、Ledger、事件流），对调用方是同一件事。
    if (error instanceof ModuleError) fail("demand-authority", "$demandRoot", error);
    throw error;
  }
}

/** 关闭组合上下文持有的Demand与Ledger根，首个关闭失败优先。 */
export async function closeDemandOperationAuthorityContext(
  context: Readonly<DemandOperationAuthorityContext>,
): Promise<void> {
  let failure: { readonly path: string; readonly error: unknown } | undefined;
  try {
    await context.demandRoot.close();
  } catch (error: unknown) {
    failure = { path: "$demandRoot", error };
  }
  try {
    await context.ledgerRoot.close();
  } catch (error: unknown) {
    if (failure === undefined) failure = { path: "$ledgerRoot", error };
  }
  if (failure !== undefined) fail("root", failure.path, failure.error);
}

/** Apply提交前复验同一Config字节与物理节点仍是Preview读取的权威。 */
export async function assertDemandOperationConfigCurrent(
  workspaceRoot: RootedDirectory,
  expected: Readonly<WakeflowConfigAuthoritySnapshot>,
  signal: AbortSignal | undefined,
): Promise<void> {
  let current: Awaited<ReturnType<typeof readWakeflowConfigAuthoritySnapshot>>;
  try {
    current = await readWakeflowConfigAuthoritySnapshot(
      workspaceRoot,
      signal === undefined ? undefined : { signal },
    );
  } catch (error: unknown) {
    if (error instanceof WakeflowConfigAuthoritySnapshotError) {
      fail("config", "$config", error);
    }
    throw error;
  }
  if (
    current.configDigest !== expected.configDigest ||
    current.source.digest !== expected.source.digest ||
    !sameFileNodeSnapshot(current.source.node, expected.source.node)
  ) {
    fail("stale-config", "$config");
  }
}

/**
 * Demand 操作上下文打不开、保持不住或关不上时的公开回答（层次计划 §10.6，RC6a）：五个能力出口与下面
 * pod 互斥区里的复验共用这一张表。Config 的失败指向 `$config`，另外两种指向调用方的 Demand
 * （`$request.demandId` 或 `$demandRoot`）。
 */
const DEMAND_OPERATION_CONTEXT_REFUSALS = Object.freeze({
  root: ["root-invalid", "demand-root"],
  config: ["precondition-failed", "config-authority"],
  "stale-config": ["precondition-failed", "config-stale"],
  "demand-authority": ["precondition-failed", "demand-authority"],
} as const satisfies Readonly<
  Record<DemandOperationAuthorityContextErrorReason, readonly [WakeflowErrorCode, string]>
>);

export function failDemandOperationContext(
  error: DemandOperationAuthorityContextError,
  demandPath: string,
): never {
  const [code, reason] = DEMAND_OPERATION_CONTEXT_REFUSALS[error.reason];
  const path =
    error.reason === "config" || error.reason === "stale-config" ? "$config" : demandPath;
  failWakeflow(code, reason, path, { cause: error });
}

/**
 * 根打不开时先看这个 Demand 是不是已经收尾（1.4.12 批 E2a，L10 D1）：根不在而账本里有它的归档，就以
 * `demand-archived` 拒绝，`details.outcome` 是归档的结局——它不再接受导入、决定与证据，代替"重试或手改都修不好"。
 * 只是指引：没有调用因此被放行。根在、没有归档或这一步自己读不出时什么都不说，调用方照原来的表拒绝；中止照常上抛。
 * `error` 是捕到的错误：上下文错误本身，或以它为 cause 的错误（证据的计划把它包了一层）；拒绝以它为 cause。
 */
export async function failIfDemandArchived(
  workspaceRoot: RootedDirectory,
  demandId: WakeflowDurableId<"demand">,
  error: unknown,
  demandPath: string,
  signal: AbortSignal | undefined,
): Promise<void> {
  const contextError =
    error instanceof DemandOperationAuthorityContextError
      ? error
      : error instanceof Error && error.cause instanceof DemandOperationAuthorityContextError
        ? error.cause
        : null;
  if (contextError?.reason !== "root") return;
  let outcome: "completed" | "cancelled" | null = null;
  try {
    if (
      (await workspaceRoot.inspectResourceOrNull(demandFinalRootRef(demandId), "$demandRoot")) !==
      null
    ) {
      return;
    }
    const config = await readWakeflowConfigAuthoritySnapshot(
      workspaceRoot,
      signal === undefined ? undefined : { signal },
    );
    const ledgerRoot = await openWakeflowLedgerRoot(workspaceRoot, config);
    try {
      outcome = (await locateLatestDemandArchive(ledgerRoot, demandId, signal))?.outcome ?? null;
    } finally {
      await ledgerRoot.close();
    }
  } catch (readError: unknown) {
    if (readError instanceof OperationAbortedError) throw readError;
    return;
  }
  if (outcome === null) return;
  failWakeflow("precondition-failed", "demand-archived", demandPath, {
    cause: error,
    details: { outcome, demandId },
  });
}

/**
 * pod 互斥区内的同一复验，直接以内核错误拒绝（§13.161 B3-1）：Config 过期是前置条件失败，
 * 调用方要重新 preview；读不到 Config 按 Config 权威失败；中止按 io-failure/aborted。
 * 不再把上下文错误漏给命令壳当作 unexpected。
 */
export async function assertDemandOperationConfigCurrentOrFail(
  workspaceRoot: RootedDirectory,
  expected: Readonly<WakeflowConfigAuthoritySnapshot>,
  signal: AbortSignal | undefined,
): Promise<void> {
  try {
    await assertDemandOperationConfigCurrent(workspaceRoot, expected, signal);
  } catch (error: unknown) {
    if (error instanceof DemandOperationAuthorityContextError) {
      failDemandOperationContext(error, "$config");
    }
    throw error;
  }
}
