import type { WakeflowDurableId } from "../contracts/identity/wakeflow-durable-id.js";
import { isWakeflowHostId, type WakeflowHostId } from "../contracts/vocabulary/wakeflow-host-id.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../foundation/filesystem/portable-resource-path.js";
import { UUID_V4_PATTERN_BODY } from "../foundation/identity/uuid-v4.js";
import { fail } from "./error.js";

/**
 * Wakeflow Kernel / Layout：工作区内私有运行时根的固定布局。
 *
 * `.wakeflow-local/runtime/hosts/<host>/` 下按宿主分开存放私有权威与观察；
 * 这里只给出路径事实，不创建目录、不解释内容。L1 的 workspace 切片把配置与
 * 布局的其余部分并入本模块。
 */

export const WAKEFLOW_LOCAL_RUNTIME_ROOT_REF = parsePortableResourcePath(
  ".wakeflow-local/runtime",
  "$layout",
);

export const WORKSPACE_MAINTENANCE_TRANSACTIONS_REF = parsePortableResourcePath(
  `${WAKEFLOW_LOCAL_RUNTIME_ROOT_REF}/maintenance/transactions`,
);
/** 边界事故记录目录（§13.166 G1）：私有、有界、可丢弃的诊断落点，不是任何状态权威。 */
export const WAKEFLOW_INCIDENTS_ROOT_REF = parsePortableResourcePath(
  `${WAKEFLOW_LOCAL_RUNTIME_ROOT_REF}/incidents`,
);

/** 钩子观察器的闭包也加载本模块：这里拼 UUID 片段，不引用 `contracts/identity` 的标识解析器（D1）。 */
const REQUIREMENT_ID_PATTERN = new RegExp(`^requirement_${UUID_V4_PATTERN_BODY}$`, "u");

/** 共享活动根：`.wakeflow-active`（0700）。 */
export const WAKEFLOW_ACTIVE_ROOT_REF = parsePortableResourcePath(".wakeflow-active", "$layout");

/** 共享活动根的当前段：`.wakeflow-active/current`。 */
export const WAKEFLOW_ACTIVE_CURRENT_ROOT_REF = parsePortableResourcePath(
  ".wakeflow-active/current",
  "$layout",
);

/** 工作区级导航投影（人读，确定性重写）。 */
export const WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF = parsePortableResourcePath(
  `${WAKEFLOW_ACTIVE_ROOT_REF}/index.md`,
  "$layout",
);

/** 工作区级当前状态投影（人读，确定性重写）。 */
export const WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF = parsePortableResourcePath(
  `${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/workspace-current-status.md`,
  "$layout",
);

/**
 * 每 Demand 一组人读页面所在的目录：`.wakeflow-active/projections/<demandId>/`。
 * 页面不进 Demand 根：根是带负载摘要的权威树，派生页面不能改变它的摘要。
 */
export const WAKEFLOW_ACTIVE_PROJECTIONS_ROOT_REF = parsePortableResourcePath(
  `${WAKEFLOW_ACTIVE_ROOT_REF}/projections`,
  "$layout",
);

export function demandProjectionRootRef(
  demandId: WakeflowDurableId<"demand">,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${WAKEFLOW_ACTIVE_PROJECTIONS_ROOT_REF}/${demandId}`,
    "$layout",
  );
}

export function demandProjectionIndexRef(
  demandId: WakeflowDurableId<"demand">,
): PortableResourcePath {
  return parsePortableResourcePath(`${demandProjectionRootRef(demandId)}/index.md`, "$layout");
}

export function demandProjectionProgressRef(
  demandId: WakeflowDurableId<"demand">,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${demandProjectionRootRef(demandId)}/developer-progress.md`,
    "$layout",
  );
}

/** 需求包看板：认领状态文件与人读索引所在目录（0700）。 */
export const REQUIREMENT_BOARD_ROOT_REF = parsePortableResourcePath(
  `${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/board`,
  "$layout",
);

/** 看板的人读投影，由认领状态确定性重写。 */
export const REQUIREMENT_BOARD_INDEX_REF = parsePortableResourcePath(
  `${REQUIREMENT_BOARD_ROOT_REF}/index.md`,
  "$layout",
);

/**
 * 一个 Demand 的活动根：`.wakeflow-active/current/<demandId>`。本节的路径构造器只收带品牌的标识，
 * 标识在被证明的地方（请求或持久文档的 Schema、品牌构造器、目录名上的那一次解析）取得品牌（L22）。
 */
export function demandFinalRootRef(demandId: WakeflowDurableId<"demand">): PortableResourcePath {
  return parsePortableResourcePath(`${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/${demandId}`);
}

/** 生命周期事务（完成、取消、续接）的步骤日志目录（0700）；活动根删除后日志仍可恢复。 */
export const DEMAND_LIFECYCLE_JOURNALS_ROOT_REF = parsePortableResourcePath(
  `${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/lifecycle`,
  "$layout",
);

/** 一个 Demand 的生命周期事务日志：`.wakeflow-active/current/lifecycle/<demandId>.json`。 */
export function demandLifecycleJournalRef(
  demandId: WakeflowDurableId<"demand">,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${DEMAND_LIFECYCLE_JOURNALS_ROOT_REF}/${demandId}.json`,
    "$layout",
  );
}

/** Ledger 内归档包容器（tracked，0755）。 */
const LEDGER_ARCHIVES_ROOT_REF = parsePortableResourcePath("archives", "$layout");

/** 一个 Demand 归档包：`<ledger>/archives/<demandId>/<终态事件流修订号，十位>/`。 */
export function demandArchiveRef(
  demandId: WakeflowDurableId<"demand">,
  streamRevision: number,
): PortableResourcePath {
  if (!Number.isSafeInteger(streamRevision) || streamRevision < 2) {
    fail("invalid-request", "archive-stream-revision", "$streamRevision");
  }
  return parsePortableResourcePath(
    `${LEDGER_ARCHIVES_ROOT_REF}/${demandId}/${String(streamRevision).padStart(10, "0")}`,
    "$layout",
  );
}

/** `demandArchiveRef` 的反面：归档包引用的最后一段就是那次终态提交的流修订号。 */
export function demandArchiveStreamRevision(archiveRef: PortableResourcePath): number {
  return Number(archiveRef.slice(archiveRef.lastIndexOf("/") + 1));
}

/**
 * 一个归档包旁边的人读页面：`<ledger>/archives/<demandId>/<修订号>.md`（1.4 第 3 段）。它在修订目录的旁边
 * 而不是里面——归档包的负载是封存的，多一个文件就是漂移；找归档的两处枚举只认十位数字的目录名。
 */
export function demandArchivePageRef(archiveRef: PortableResourcePath): PortableResourcePath {
  return parsePortableResourcePath(`${archiveRef}.md`, "$layout");
}

/** Ledger 根的历史索引：每个归档过的 Demand 一行，从 `archives/` 确定地重写（1.4 第 3 段）。 */
export const LEDGER_HISTORY_INDEX_REF = parsePortableResourcePath("history.md", "$layout");

/** 一个 Demand 的全部归档包所在目录。 */
export function demandArchivesRootRef(demandId: WakeflowDurableId<"demand">): PortableResourcePath {
  return parsePortableResourcePath(`${LEDGER_ARCHIVES_ROOT_REF}/${demandId}`, "$layout");
}

/** 一个需求包的认领状态文件：`.wakeflow-active/current/board/<requirementId>.json`。 */
export function requirementClaimStateRef(requirementId: string): PortableResourcePath {
  if (!REQUIREMENT_ID_PATTERN.test(requirementId)) {
    fail("invalid-request", "requirement-id", "$requirementId");
  }
  return parsePortableResourcePath(
    `${REQUIREMENT_BOARD_ROOT_REF}/${requirementId}.json`,
    "$layout",
  );
}

export function parseWakeflowHostId(value: unknown, path = "$hostId"): WakeflowHostId {
  if (!isWakeflowHostId(value)) fail("invalid-request", "host-id", path);
  return value;
}

/** 所有宿主运行时命名空间的共享根：`.wakeflow-local/runtime/hosts`。 */
export function hostRuntimeProfilesRootRef(): PortableResourcePath {
  return parsePortableResourcePath(`${WAKEFLOW_LOCAL_RUNTIME_ROOT_REF}/hosts`, "$layout");
}

/** `.wakeflow-local/runtime/hosts/<host>`。 */
export function hostRuntimeRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(
    `${hostRuntimeProfilesRootRef()}/${parseWakeflowHostId(hostId)}`,
    "$layout",
  );
}

/**
 * 窗口定位器目录：`.wakeflow-local/runtime/hosts/<host>/identity/window-locators`（复审 J5）。locator store、
 * 资源目录声明与 tmux 助手资产里的字面量都以此为准；助手是 String.raw 资产，测试钉住它的字面量等于这里。
 */
export function hostWindowLocatorsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(
    `${hostRuntimeRootRef(hostId)}/identity/window-locators`,
    "$layout",
  );
}

/** 宿主 hook 观察记录目录：`.wakeflow-local/runtime/hosts/<host>/observations/hooks`。 */
export function hostHookObservationsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(`${hostRuntimeRootRef(hostId)}/observations/hooks`, "$layout");
}

/**
 * 助手落盘的宿主观察：`.wakeflow-local/runtime/hosts/<host>/observations/helper`（open-items K2）。助手把登记、
 * 关窗与存活观察写成这里的一份 JSON 文件并给出引用与摘要，登记工具按引用读入，不再由模型逐字转抄。
 */
export function hostHelperObservationsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(`${hostRuntimeRootRef(hostId)}/observations/helper`, "$layout");
}

/**
 * 宿主的观察目录：`.wakeflow-local/runtime/hosts/<host>/observations`。它不是初始化建出来的：第一条 hook
 * 记录或助手观察落盘时才出现，所以"它在"也说明首次初始化已经走完。
 */
export function hostObservationsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(`${hostRuntimeRootRef(hostId)}/observations`, "$layout");
}

/**
 * 公共工具调用的用量记录目录：`.wakeflow-local/runtime/hosts/<host>/observations/usage`（ADR-0034）。只有公共
 * MCP 入口往里追加，`src` 里没有任何模块读它。放在这里而不是 `runtime/` 的直接子目录里：维护计划的摘要盖住
 * `runtime` 自己与它每个直接子节点的修改时间，逐次调用的写入落在那一层会让预览之后的 apply 以 `plan-drift`
 * 被拒。
 */
export function hostUsageRecordsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(`${hostObservationsRootRef(hostId)}/usage`, "$layout");
}

/** pod 回执根：`.wakeflow-local/runtime/hosts/<host>/pods`（ADR-0010 D6：回执放本地运行时目录）。 */
export function hostPodReceiptsRootRef(hostId: WakeflowHostId): PortableResourcePath {
  return parsePortableResourcePath(`${hostRuntimeRootRef(hostId)}/pods`, "$layout");
}

/** 一个 pod 的回执目录：`.wakeflow-local/runtime/hosts/<host>/pods/<podId>`。 */
export function podReceiptRootRef(
  hostId: WakeflowHostId,
  podId: WakeflowDurableId<"pod">,
): PortableResourcePath {
  return parsePortableResourcePath(`${hostPodReceiptsRootRef(hostId)}/${podId}`, "$layout");
}

/** 一个 pod 内某仓库的 worktree 回执：`.../pods/<podId>/worktrees/<repositoryId>.json`。 */
export function podWorktreeReceiptRef(
  hostId: WakeflowHostId,
  podId: WakeflowDurableId<"pod">,
  repositoryId: WakeflowDurableId<"repository">,
): PortableResourcePath {
  return parsePortableResourcePath(
    `${podReceiptRootRef(hostId, podId)}/worktrees/${repositoryId}.json`,
    "$layout",
  );
}

/** 共享协调根下的窗口工作声明目录：`.wakeflow-local/runtime/shared/coordination/window-work-claims`。 */
export const WORK_CLAIMS_ROOT_REF = parsePortableResourcePath(
  `${WAKEFLOW_LOCAL_RUNTIME_ROOT_REF}/shared/coordination/window-work-claims`,
  "$layout",
);

/** 每个稳定窗口至多一份当前工作声明，路径只由 `windowId` 决定。 */
export function workClaimRef(windowId: string): PortableResourcePath {
  return parsePortableResourcePath(`${WORK_CLAIMS_ROOT_REF}/${windowId}.json`, "$layout");
}
