import {
  wakeflowRearmablePhase,
  wakeflowTargetPhaseAdmission,
} from "../../contracts/vocabulary/wakeflow-target-phases.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import type {
  DeliveryAttemptStatus,
  DeliveryDisposition,
  DeliveryEvidenceKind,
  DeliveryReadbackStatus,
} from "../../governance/delivery/delivery-outcome.js";
import { DELIVERY_LANDING_SILENCE_MILLISECONDS } from "../../governance/delivery/delivery-outcome.js";
import { DELIVERY_REARM_LIMIT } from "../../governance/delivery/delivery-rearm.js";
import { findPromptLanding } from "../../kernel/prompt-digest.js";

/**
 * Wakeflow Capabilities / Delivery：投递切片的纯决定（能力卡 6，ADR-0009，ADR-0012 D2）。
 *
 * 这里没有 I/O：处置由证据派生，准备与 rearm 的阻塞项由状态派生，静默阈值只做时间比较。
 * 阈值按 ADR-0012 未决数值先作常量，由治理层 `delivery-outcome` 导出并进 status 的 policy 段（§13.94 D7）。
 */

/**
 * 目标窗口必须加载的技能：宿主差异只在指令文件名，技能路径两宿主一致。
 *
 * 技能集合按窗口角色切成四份后（gate-log §13.99 D1），实现目标只剩 target 一条——旧的
 * `wakeflow-target-craft` 已降级为 `skills/wakeflow-target/references/craft.md`，由 target
 * 技能按需加载，不再是投递 prompt 里的一条必需技能。测试目标仍是两条：测试窗口要先按 target
 * 懂交付形状，再读测试合同。路径以制品根为基准，与 `assets/agent-text/` 渲染出的路径逐字相同。
 */
export const DELIVERY_REQUIRED_SKILLS: Readonly<
  Record<"implementation" | "test", readonly string[]>
> = Object.freeze({
  implementation: Object.freeze(["skills/wakeflow-target/SKILL.md"]),
  test: Object.freeze(["skills/wakeflow-target/SKILL.md", "skills/wakeflow-test/SKILL.md"]),
});

export interface HookLandingRecord {
  readonly recordId: string;
  readonly promptDigest: Sha256Digest | null;
  /** 记录里的许可标识（ADR-0027）；早于该字段的记录是 null。 */
  readonly promptPermitIds: readonly string[] | null;
  readonly recordedAt: UtcInstant;
}

export interface DispositionInput {
  /**
   * 宿主发送调用的返回摘要能否当作落地证据：由宿主值里选出传输的 `landingEvidence` 给出（宿主工具同步投递的
   * 传输是 `send-return`），共享代码不按 hostId 或传输名推断。
   */
  readonly sendReturnProvesLanding: boolean;
  readonly attempt: Readonly<{
    readonly status: DeliveryAttemptStatus;
    readonly evidenceDigest: Sha256Digest | null;
  }>;
  readonly readback: Readonly<{
    readonly status: DeliveryReadbackStatus;
    readonly evidenceDigest: Sha256Digest | null;
  }>;
  /** 目标会话在许可签发之后的 `user-prompt-submit` 记录。 */
  readonly landingRecords: readonly Readonly<HookLandingRecord>[];
  readonly expectedPromptDigest: Sha256Digest;
  /** 本许可的标识（投递的 `deliveryId`）：摘要不符时凭它认出落地（ADR-0027 决定 3）。 */
  readonly permitId: string;
  readonly resolution: Readonly<{
    readonly disposition: "accepted" | "rejected-before-send";
    readonly hookRecordId: string | null;
    readonly rationale: string;
  }> | null;
  /** Controller 解决引用的记录是否真的存在于目标会话（issuedAt 之后）。 */
  readonly resolutionRecordFound: boolean;
  /** 当前 phase 是否已经是 indeterminate（显式解决只在这里允许）。 */
  readonly currentlyIndeterminate: boolean;
}

export type DispositionDecision =
  | Readonly<{
      readonly accepted: true;
      readonly disposition: DeliveryDisposition;
      readonly evidenceKind: DeliveryEvidenceKind;
      readonly hookRecordId: string | null;
      readonly rationale: string | null;
    }>
  | Readonly<{ readonly accepted: false; readonly blocker: string }>;

function decided(
  disposition: DeliveryDisposition,
  evidenceKind: DeliveryEvidenceKind,
  hookRecordId: string | null = null,
  rationale: string | null = null,
): DispositionDecision {
  return Object.freeze({
    accepted: true as const,
    disposition,
    evidenceKind,
    hookRecordId,
    rationale,
  });
}

function resolutionDecision(input: DispositionInput): DispositionDecision {
  const resolution = input.resolution;
  if (resolution === null)
    return Object.freeze({ accepted: false as const, blocker: "resolution-missing" });
  if (!input.currentlyIndeterminate) {
    return Object.freeze({ accepted: false as const, blocker: "resolution-phase" });
  }
  if (resolution.disposition === "accepted") {
    if (resolution.hookRecordId === null || !input.resolutionRecordFound) {
      return Object.freeze({ accepted: false as const, blocker: "resolution-evidence-missing" });
    }
    return decided(
      "accepted",
      "controller-resolution",
      resolution.hookRecordId,
      resolution.rationale,
    );
  }
  return decided("rejected-before-send", "controller-resolution", null, resolution.rationale);
}

/**
 * 处置派生（能力卡 6 修订；ADR-0027）：摘要相符的 hook 记录 → accepted（`hook-record`）；摘要不符但
 * 带着许可标识的记录 → accepted（`hook-record-identity`，文本被宿主改动）；发送调用失败且未触碰会话 →
 * rejected-before-send；Codex 的发送返回摘要 → accepted；其余 indeterminate。显式解决优先。
 */
export function deriveDeliveryDisposition(input: Readonly<DispositionInput>): DispositionDecision {
  if (input.resolution !== null) return resolutionDecision(input);
  const landed = findPromptLanding(input.landingRecords, {
    promptDigest: input.expectedPromptDigest,
    permitId: input.permitId,
  });
  if (landed !== null) {
    return decided(
      "accepted",
      landed.match === "digest" ? "hook-record" : "hook-record-identity",
      landed.record.recordId,
    );
  }
  if (input.attempt.status === "failed-before-send") {
    if (input.currentlyIndeterminate) {
      return Object.freeze({ accepted: false as const, blocker: "attempt-status" });
    }
    return decided("rejected-before-send", "agent-declaration");
  }
  if (
    input.sendReturnProvesLanding &&
    input.attempt.status === "sent" &&
    input.attempt.evidenceDigest !== null
  ) {
    return decided("accepted", "host-send-return");
  }
  if (input.currentlyIndeterminate) {
    return Object.freeze({ accepted: false as const, blocker: "landing-evidence-missing" });
  }
  return decided("indeterminate", "agent-declaration");
}

/** 静默是否超过阈值：以当前代际第一次 indeterminate 结局的记录时刻为起点。 */
export function landingSilenceExceeded(
  silenceStartedAt: UtcInstant,
  now: UtcInstant,
  thresholdMilliseconds = DELIVERY_LANDING_SILENCE_MILLISECONDS,
): boolean {
  return Date.parse(now) - Date.parse(silenceStartedAt) > thresholdMilliseconds;
}

export interface PrepareTargetView {
  readonly workType: "implementation" | "test";
  readonly phase: string;
  readonly generation: number | null;
  /** 任务包 `dependsOn` 里尚未接受的实现目标（R4）：排在阶段许可之前。 */
  readonly pendingDependencies?: readonly string[];
  /**
   * 当前信封签发时的绑定已经不是窗口当前的绑定——窗口在那之后被替换过。那份信封再也 rearm 不了
   * （`binding-changed`），所以不再要求"先把 rearm 用完"，直接换新信封；投递还在飞的阶段也只在这时换新信封。
   */
  readonly bindingReplaced?: boolean;
  /**
   * 这个目标是 Demand 正在等回答的那次升级的来源。通常它的阶段已经挡住准备；1.4.12 之前的 rework 刹车把它留在
   * `rework-requested`，阶段表不挡，这一条挡（`awaiting-decision`）。
   */
  readonly escalated?: boolean;
}

/**
 * 准备投递的目标 phase 阻塞项；rearm 未用尽的 rejected 目标必须先 rearm。等用户回答一次升级不挡别的目标（1.4.12
 * 批 N2，裁决第 3 项 d）：被升级的目标按它的阶段被拒（阶段不挡时按 `escalated`），依赖它的按 `dependency-pending`。
 *
 * 例外是窗口已被替换（`bindingReplaced`）：rearm 拒绝 `binding-changed`，这里若仍拒绝 `rearm-available`，两条路
 * 互相挡住，目标既不能重签也不能重新准备（1.3.0 终验的桌面一轮：窗口的会话已不在，投递记为发送前被拒，
 * 窗口替换之后 Demand 卡死）。投递还在飞（已准备、已落地或说不定）而窗口换过绑的，同一条理由（1.4.12 E1a，
 * L07 DE1、H36）：结局与 rearm 都拒绝 `binding-changed`，导入也再没有会话能做；窗口没换绑时照旧 `target-phase`。
 */
export function derivePrepareBlockers(target: Readonly<PrepareTargetView>): readonly string[] {
  if (target.pendingDependencies !== undefined && target.pendingDependencies.length > 0) {
    return Object.freeze(
      target.pendingDependencies.map((targetTaskId) => `dependency-pending:${targetTaskId}`),
    );
  }
  // 阶段许可只有一份：contracts 的 Target 阶段表（open-items L1）。
  const admission = wakeflowTargetPhaseAdmission(target.workType, target.phase);
  if (
    admission === null ||
    admission.prepare === "no" ||
    (admission.prepare === "after-binding-replaced" && target.bindingReplaced !== true)
  ) {
    return Object.freeze([`target-phase:${target.phase}`]);
  }
  if (target.escalated === true) return Object.freeze(["awaiting-decision"]);
  if (
    admission.prepare === "after-rearm-exhausted" &&
    target.bindingReplaced !== true &&
    target.generation !== null &&
    target.generation <= DELIVERY_REARM_LIMIT
  ) {
    return Object.freeze([`rearm-available:${target.generation}`]);
  }
  return Object.freeze([]);
}

export interface RearmTargetView {
  readonly phase: string;
  readonly generation: number;
}

/** rearm 的阻塞项：只有 rejected-before-send 的当前代际可以 rearm，且不超过上限。 */
export function deriveRearmBlockers(target: Readonly<RearmTargetView>): readonly string[] {
  if (!wakeflowRearmablePhase(target.phase)) {
    return Object.freeze([`target-phase:${target.phase}`]);
  }
  if (target.generation > DELIVERY_REARM_LIMIT)
    return Object.freeze([`rearm-limit:${target.generation}`]);
  return Object.freeze([]);
}

export interface ClaimHolderView {
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly deliveryId: string;
}

/**
 * 窗口声明占用判定：另一 Demand 或另一目标持有即阻塞；同一目标的孤儿声明（聚合里没有
 * 对应投递）允许回收。孤儿判定基于调用方加载时的聚合快照，持有者可能是一次尚未追加的并发
 * prepare，所以回收由调用方在自己的追加以流修订 CAS 提交之后执行（open-items W13）。
 * `releaseAuthorized`：这份声明的围栏正是本 Demand 一次已提交 `rejected-before-send` 结局准许释放的围栏，
 * 只是释放没做完（进程在提交与释放之间退出）——它和孤儿一样回收（L07 DE2）。
 */
export function deriveClaimBlocker(
  holder: Readonly<ClaimHolderView> | null,
  demandId: string,
  targetTaskId: string,
  knownDeliveryIds: readonly string[],
  releaseAuthorized = false,
): Readonly<{ readonly blocker: string | null; readonly reclaim: boolean }> {
  if (holder === null) return Object.freeze({ blocker: null, reclaim: false });
  if (holder.demandId !== demandId) {
    return Object.freeze({ blocker: `window-claimed:${holder.demandId}`, reclaim: false });
  }
  if (releaseAuthorized) return Object.freeze({ blocker: null, reclaim: true });
  if (holder.targetTaskId !== targetTaskId) {
    return Object.freeze({ blocker: `window-claimed:${holder.targetTaskId}`, reclaim: false });
  }
  if (knownDeliveryIds.includes(holder.deliveryId)) {
    return Object.freeze({ blocker: `window-claimed:${holder.deliveryId}`, reclaim: false });
  }
  return Object.freeze({ blocker: null, reclaim: true });
}
