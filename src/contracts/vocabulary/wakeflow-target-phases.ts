/**
 * Wakeflow Contracts / Vocabulary：Target 阶段与各阶段允许的事（open-items L1，§13.174）。
 *
 * 实现目标与测试目标的阶段联合、每个阶段对"准备新信封 / rearm"的许可，以及 Controller Route 在该阶段给出
 * 的前沿，都只在这一张表里写一次：`capabilities/delivery/decide.ts` 的阻塞项与
 * `governance/controller/demand-controller-route.ts` 的实现前沿描述从它派生，
 * `tests/contracts/vocabulary/wakeflow-target-phases.test.ts` 核对聚合的阶段联合、Post-Acceptance 的 stage
 * 名与 decide 的许可都与它一致。rearm 的上限本身是 governance/delivery 的常量；这里只表达"rearm 用尽后
 * 才准备新信封"这一关系。聚合的转移守卫核对的是整条命令，不只阶段：其中能记投递结局的阶段读本文件末尾的
 * `wakeflowOutcomeRecording`，其余由同一份测试与聚合测试覆盖。
 */

export const WAKEFLOW_IMPLEMENTATION_TARGET_PHASES = Object.freeze([
  "planned",
  "delivery-prepared",
  "host-effect-accepted",
  "host-effect-indeterminate",
  "host-effect-rejected",
  "result-reported",
  "accepted",
  "product-defect-rework-requested",
  "rework-requested",
  "escalated",
  "review-blocked",
  "superseded",
] as const);
export type WakeflowImplementationTargetPhase =
  (typeof WAKEFLOW_IMPLEMENTATION_TARGET_PHASES)[number];

export const WAKEFLOW_TEST_TARGET_PHASES = Object.freeze([
  "planned",
  "test-delivery-prepared",
  "test-host-effect-accepted",
  "test-host-effect-indeterminate",
  "test-host-effect-rejected",
  "test-result-reported",
  "test-accepted",
  "test-another-attempt-requested",
  "test-product-defect",
  "test-review-blocked",
  "test-escalated",
  "test-harness-defect",
  "test-contract-replaced",
] as const);
export type WakeflowTestTargetPhase = (typeof WAKEFLOW_TEST_TARGET_PHASES)[number];

/**
 * 收尾的一代测试目标（1.4.11 B4）：它不再是未终结目标，留在状态里作历史，下一代由待复测授权。产品缺陷那一代
 * 由实现侧的修复接管；合同被换掉的那一代由使用者选了 `replace-test-contract` 的回答收尾。"至多一个未终结的
 * 测试目标"、规划准入、完成门与路由都用这一个判定，不各写一份。
 */
export const WAKEFLOW_CLOSED_TEST_GENERATION_PHASES = Object.freeze([
  "test-product-defect",
  "test-contract-replaced",
] as const);
export type WakeflowClosedTestGenerationPhase =
  (typeof WAKEFLOW_CLOSED_TEST_GENERATION_PHASES)[number];

export function isClosedTestGenerationPhase(
  phase: string,
): phase is WakeflowClosedTestGenerationPhase {
  return (WAKEFLOW_CLOSED_TEST_GENERATION_PHASES as readonly string[]).includes(phase);
}

/**
 * 测试评审 `escalate{harness-defect}` 时 Wakeflow 自己填的两个选项（1.4.11 B4）：使用者的回答记下其中一个记号，
 * 归约照记号走——`replace-test-contract` 收掉这一代并授权一份替换合同，`keep-test-contract` 只结束等待。
 */
export const TEST_CONTRACT_REPLACEMENT_OPTION = "replace-test-contract" as const;
export const TEST_CONTRACT_KEEP_OPTION = "keep-test-contract" as const;
export const TEST_CONTRACT_DECISION_OPTIONS = Object.freeze([
  TEST_CONTRACT_REPLACEMENT_OPTION,
  TEST_CONTRACT_KEEP_OPTION,
] as const);

export type WakeflowTargetWorkType = "implementation" | "test";

/**
 * 该阶段能否准备新信封：`yes`；`after-rearm-exhausted`——只有当前代际超过 rearm 上限、或窗口在信封签发之后
 * 被替换过（那份信封 rearm 不了）才换新信封，否则先 rearm；`after-binding-replaced`——只有窗口在信封签发之后被
 * 重新绑定过才换新信封（1.4.12 E1a，L07 DE1、H36）：换绑要先没有认领，认领只凭"持有它的会话不在了"的存活观察释放，
 * 所以那份信封再也等不到结局或导入；对它落没落地什么也不断定，旧围栏随当前投递一起作废；`no`。
 */
export type WakeflowTargetPrepareAdmission =
  | "yes"
  | "after-rearm-exhausted"
  | "after-binding-replaced"
  | "no";

/** Controller Route 对实现目标阶段给出的前沿：种类与所有者成对出现。 */
export type WakeflowImplementationFrontierDescriptor =
  | Readonly<{
      readonly kind: "implementation-delivery-planning";
      readonly owner: "target-delivery-preparation";
    }>
  | Readonly<{
      readonly kind: "implementation-host-effect-execution";
      readonly owner: "agent-host";
    }>
  | Readonly<{
      readonly kind: "implementation-target-result-import";
      readonly owner: "target-result-import";
    }>
  | Readonly<{
      readonly kind: "implementation-host-effect-rearm";
      readonly owner: "target-host-effect-rearm";
    }>
  | Readonly<{
      readonly kind: "implementation-result-review";
      readonly owner: "controller-implementation-review";
    }>
  | Readonly<{
      /** blocked 之后等待外部条件解除；解除后 Controller 带 resumption 再决定（§13.87 D4）。 */
      readonly kind: "implementation-review-blocked";
      readonly owner: "controller-implementation-review";
    }>;

/** 唯一未终结 test 目标处于该阶段时 Post-Acceptance Route 的 stage status。 */
export type WakeflowTestPostAcceptanceStage =
  | "test-delivery-planning"
  | "test-host-effect-execution"
  | "test-result-planning"
  | "test-delivery-rearm-planning"
  | "test-result-review-planning"
  | "completion-preflight"
  | "test-another-attempt-planning"
  | "test-review-blocked"
  | "test-review-escalated";

export interface WakeflowTargetPhaseAdmission {
  readonly prepare: WakeflowTargetPrepareAdmission;
  readonly rearm: boolean;
}

export interface WakeflowImplementationTargetPhaseRule extends WakeflowTargetPhaseAdmission {
  /** 终态（accepted、superseded）不产生前沿。 */
  readonly frontier: WakeflowImplementationFrontierDescriptor | null;
}

export interface WakeflowTestTargetPhaseRule extends WakeflowTargetPhaseAdmission {
  /**
   * 收尾的一代（`test-product-defect`、`test-contract-replaced`）不是未终结目标，为 null：缺陷代际由实现侧的
   * 修复目标接管，合同被换掉的那一代由替换合同接管。
   */
  readonly stage: WakeflowTestPostAcceptanceStage | null;
}

const DELIVERY_PLANNING = Object.freeze({
  kind: "implementation-delivery-planning" as const,
  owner: "target-delivery-preparation" as const,
});
const RESULT_IMPORT = Object.freeze({
  kind: "implementation-target-result-import" as const,
  owner: "target-result-import" as const,
});
const RESULT_REVIEW = Object.freeze({
  kind: "implementation-result-review" as const,
  owner: "controller-implementation-review" as const,
});

export const WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES = Object.freeze({
  planned: Object.freeze({ prepare: "yes", rearm: false, frontier: DELIVERY_PLANNING }),
  // 投递在飞的三个阶段：窗口没换绑时不准备新信封；持有它的会话不在了、窗口重开换绑之后换新信封（E1a）。
  "delivery-prepared": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    frontier: Object.freeze({
      kind: "implementation-host-effect-execution" as const,
      owner: "agent-host" as const,
    }),
  }),
  "host-effect-accepted": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    frontier: RESULT_IMPORT,
  }),
  "host-effect-indeterminate": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    frontier: RESULT_IMPORT,
  }),
  // 发送前被拒：先 rearm；三次用尽后前沿回到准备新信封（route 按代际切换，见 demand-controller-route）。
  "host-effect-rejected": Object.freeze({
    prepare: "after-rearm-exhausted",
    rearm: true,
    frontier: Object.freeze({
      kind: "implementation-host-effect-rearm" as const,
      owner: "target-host-effect-rearm" as const,
    }),
  }),
  "result-reported": Object.freeze({ prepare: "no", rearm: false, frontier: RESULT_REVIEW }),
  accepted: Object.freeze({ prepare: "no", rearm: false, frontier: null }),
  "product-defect-rework-requested": Object.freeze({
    prepare: "yes",
    rearm: false,
    frontier: DELIVERY_PLANNING,
  }),
  "rework-requested": Object.freeze({ prepare: "yes", rearm: false, frontier: DELIVERY_PLANNING }),
  // escalated 期间由 Demand 的 awaiting-decision 前沿覆盖；回答后回到评审。
  escalated: Object.freeze({ prepare: "no", rearm: false, frontier: RESULT_REVIEW }),
  "review-blocked": Object.freeze({
    prepare: "no",
    rearm: false,
    frontier: Object.freeze({
      kind: "implementation-review-blocked" as const,
      owner: "controller-implementation-review" as const,
    }),
  }),
  superseded: Object.freeze({ prepare: "no", rearm: false, frontier: null }),
}) satisfies Readonly<
  Record<WakeflowImplementationTargetPhase, Readonly<WakeflowImplementationTargetPhaseRule>>
>;

export const WAKEFLOW_TEST_TARGET_PHASE_RULES = Object.freeze({
  planned: Object.freeze({ prepare: "yes", rearm: false, stage: "test-delivery-planning" }),
  "test-delivery-prepared": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    stage: "test-host-effect-execution",
  }),
  "test-host-effect-accepted": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    stage: "test-result-planning",
  }),
  "test-host-effect-indeterminate": Object.freeze({
    prepare: "after-binding-replaced",
    rearm: false,
    stage: "test-result-planning",
  }),
  "test-host-effect-rejected": Object.freeze({
    prepare: "after-rearm-exhausted",
    rearm: true,
    stage: "test-delivery-rearm-planning",
  }),
  "test-result-reported": Object.freeze({
    prepare: "no",
    rearm: false,
    stage: "test-result-review-planning",
  }),
  "test-accepted": Object.freeze({ prepare: "no", rearm: false, stage: "completion-preflight" }),
  "test-another-attempt-requested": Object.freeze({
    prepare: "yes",
    rearm: false,
    stage: "test-another-attempt-planning",
  }),
  "test-product-defect": Object.freeze({ prepare: "no", rearm: false, stage: null }),
  "test-review-blocked": Object.freeze({
    prepare: "no",
    rearm: false,
    stage: "test-review-blocked",
  }),
  "test-escalated": Object.freeze({ prepare: "no", rearm: false, stage: "test-review-escalated" }),
  // 合同里的步骤本身错了、升级给使用者（1.4.11 B4）：等回答时由 awaiting-decision 前沿覆盖，"照旧"之后回到评审。
  "test-harness-defect": Object.freeze({
    prepare: "no",
    rearm: false,
    stage: "test-review-escalated",
  }),
  "test-contract-replaced": Object.freeze({ prepare: "no", rearm: false, stage: null }),
}) satisfies Readonly<Record<WakeflowTestTargetPhase, Readonly<WakeflowTestTargetPhaseRule>>>;

/** 该工作类型下某个阶段字符串的许可；不是该工作类型的阶段（含原型键）为 null。 */
export function wakeflowTargetPhaseAdmission(
  workType: WakeflowTargetWorkType,
  phase: string,
): Readonly<WakeflowTargetPhaseAdmission> | null {
  const table: Readonly<Record<string, Readonly<WakeflowTargetPhaseAdmission>>> =
    workType === "test"
      ? WAKEFLOW_TEST_TARGET_PHASE_RULES
      : WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES;
  return Object.hasOwn(table, phase) ? (table[phase] ?? null) : null;
}

/**
 * 准备新信封就是换掉当前这份的阶段（rearm 用尽之后，或窗口换绑之后）：新信封与当前的同一个用途，测试目标是同一次
 * 尝试。切片据此先读窗口当前的绑定、把当前信封的返工依据与测试尝试原样带过去，聚合据此核对换绑或代际。
 */
export function wakeflowPrepareReplacesCurrentEnvelope(
  workType: WakeflowTargetWorkType,
  phase: string,
): boolean {
  const prepare = wakeflowTargetPhaseAdmission(workType, phase)?.prepare;
  return prepare === "after-rearm-exhausted" || prepare === "after-binding-replaced";
}

/** 表里 `rearm: true` 的那些键：从表的字面量类型算出来，不另写一份。 */
type RearmablePhaseOf<Rules> = {
  [Phase in keyof Rules]: Rules[Phase] extends { readonly rearm: true } ? Phase : never;
}[keyof Rules];

/**
 * 两种工作类型里允许 rearm 的阶段（open-items L1）。聚合的 rearm 守卫用它收窄目标的状态：守卫认哪些阶段
 * 与预览认哪些阶段是同一张表的同一列，改表即同时改两处。
 */
export type WakeflowRearmableTargetPhase =
  | RearmablePhaseOf<typeof WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES>
  | RearmablePhaseOf<typeof WAKEFLOW_TEST_TARGET_PHASE_RULES>;

/** 两种工作类型里允许 rearm 的阶段名（rearm 请求不带工作类型，按信封自己的阶段判定）。 */
export function wakeflowRearmablePhase(phase: string): phase is WakeflowRearmableTargetPhase {
  return (
    wakeflowTargetPhaseAdmission("implementation", phase)?.rearm === true ||
    wakeflowTargetPhaseAdmission("test", phase)?.rearm === true
  );
}

/**
 * 能记下投递结局的阶段（1.4.12 T0c）：投递准备好了是第一次处置，indeterminate 之后再记一次（落地记录到了，或
 * Controller 显式解决）。与 rearm 那一列同一个用意：投递切片的守卫（别的阶段拒绝 `target-phase:<阶段>`）、聚合的
 * 转移守卫与窗口步骤的测试读这一张表，改表即同时改这几处。
 */
const WAKEFLOW_OUTCOME_RECORDING_PHASES = Object.freeze({
  "delivery-prepared": "first",
  "test-delivery-prepared": "first",
  "host-effect-indeterminate": "reevaluation",
  "test-host-effect-indeterminate": "reevaluation",
}) satisfies Readonly<
  Partial<Record<WakeflowImplementationTargetPhase | WakeflowTestTargetPhase, string>>
>;

/** 该阶段记下的投递结局是第一次还是再记一次；不能记为 null。 */
export function wakeflowOutcomeRecording(phase: string): "first" | "reevaluation" | null {
  const table: Readonly<Record<string, "first" | "reevaluation">> =
    WAKEFLOW_OUTCOME_RECORDING_PHASES;
  return Object.hasOwn(table, phase) ? (table[phase] ?? null) : null;
}
