import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { TestStepVerdict } from "../../contracts/vocabulary/test-step-vocabulary.js";
import type { TestContractStep } from "../tasking/task-package.js";
import type { TestTargetResultStep } from "./test-target-result-report.js";

/**
 * Wakeflow Governance / Result：测试结果的逐步视图与并集判定（D6），以及一步的三种状态（1.4.12 E1，登记 H29）。
 *
 * 一步只有三种状态：有效通过、失败、未决。本次尝试在范围内记了它，按记录（通过是有效通过，其余是失败）；决定
 * 范围点名了它而没有记录，未决（1.4.12 E1c）；否则看同目标更早的尝试里记了它的最近一份：通过是有效通过，不通过
 * 是未决——最近一份记录为准，更早的通过不越过它；再否则看谱系的前一代沿用过来的来源（`demandTestStepViews` 按
 * 没变的链接算好、按 stepId 传进来，可以一代代传下去）；都没有是未决。视图里的读法：verdict 为 pass，或 verdict
 * 为 null 而 baseline 是来源，是有效通过；有记录而不通过是失败；verdict 与 baseline 都为 null 是未决。评审的允许集、
 * `step-unreported`、导入的覆盖、投递的“只跑”与 1.4.8 的判断函数读的都是这一份，所以它在治理层（1.4.8 从结果评审
 * 能力切片挪下来）。这里没有 I/O。
 */

/** 逐步记录里的证据引用：路径与摘要，种类由整份报告的定位符表达。 */
export interface StepEvidenceRef {
  readonly ref: string;
  readonly digest: string;
}

/** 有效通过的来源：最初观察到这一步通过的那份结果（目标与尝试序号）与它的记录。 */
export interface StepBaselineView {
  readonly attemptOrdinal: number;
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly observed: string;
  readonly evidence: Readonly<StepEvidenceRef>;
}

/** 逐步视图：合同的 GWT 加本次尝试的记录；没有记录的步骤带有效通过的来源，或什么都不带（未决）。 */
export interface StepView {
  readonly stepId: string;
  readonly given: string;
  readonly when: string;
  readonly expected: string;
  readonly observed: string | null;
  readonly evidence: Readonly<StepEvidenceRef> | null;
  readonly verdict: TestStepVerdict | null;
  readonly failure: Readonly<TestTargetResultStep["failure"]> | null;
  readonly baseline: Readonly<StepBaselineView> | null;
}

export interface PriorTestResultView {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly attemptOrdinal: number;
  readonly steps: readonly Readonly<TestTargetResultStep>[];
}

/** 一步引用的那一条验收标准：记录摘要加条目号（1.4.11 B4）；两个包各有的 ac-1 是两条。 */
function testCriterionKey(
  requirementRef: Readonly<{ readonly recordDigest: string; readonly itemId: string }>,
): string {
  return `${requirementRef.recordDigest}\u0000${requirementRef.itemId}`;
}

/** 合同步骤的比较输入：given/when/then 与它引用的验收条目。 */
export interface ComparableContractStep {
  readonly stepId: string;
  readonly given: string;
  readonly when: string;
  readonly then: string;
  readonly requirementRef: Readonly<{ readonly recordDigest: string; readonly itemId: string }>;
}

/**
 * 一步在另一份合同里没变的那一步（1.4.12 E1）：引用同一条验收标准（`testCriterionKey`），given/when/then 逐字
 * 相同；找不到或有一个字不同即 null。替换合同的守卫（没点名的步骤逐字不动，1.4.11 B4）与沿用（前一代的有效
 * 通过只带到没变的步骤上）读的都是它。合同对每条验收标准写一步；万一同键有两步，比的是最后那一步（与 B4 守卫
 * 按键建表时一样）。
 */
export function unchangedStepIn<Step extends Readonly<ComparableContractStep>>(
  steps: readonly Step[],
  step: Readonly<ComparableContractStep>,
): Step | null {
  const key = testCriterionKey(step.requirementRef);
  const match = steps.findLast((entry) => testCriterionKey(entry.requirementRef) === key);
  return match !== undefined &&
    match.given === step.given &&
    match.when === step.when &&
    match.then === step.then
    ? match
    : null;
}

/**
 * 同目标更早的尝试里这一步的状态（第 2 条）：记了它的最近一份是通过即来源，不通过即 null（未决，更早的通过不越过
 * 它）；没有一份记了它时 undefined，交给谱系沿用。
 */
function earlierAttemptSource(
  latestFirst: readonly Readonly<PriorTestResultView>[],
  stepId: string,
): Readonly<StepBaselineView> | null | undefined {
  for (const result of latestFirst) {
    const step = result.steps.find((entry) => entry.stepId === stepId);
    if (step === undefined) continue;
    if (step.verdict !== "pass") return null;
    return Object.freeze({
      attemptOrdinal: result.attemptOrdinal,
      targetTaskId: result.targetTaskId,
      observed: step.observed,
      evidence: step.evidence,
    });
  }
  return undefined;
}

/**
 * 一步的三种状态写成逐步视图（见文件头）：本次尝试范围内的记录；决定范围点名而没有记录时未决；否则同目标
 * 更早尝试里最近的那条记录；否则 `carried`——这一代开始时从谱系沿用的来源，按 stepId（`demandTestStepViews` 按
 * 没变的链接算，1.4.12 E1）。
 */
export function deriveStepViews(
  contractSteps: readonly Readonly<TestContractStep>[],
  current: Readonly<{
    readonly steps: readonly Readonly<TestTargetResultStep>[];
    readonly stepIds: readonly string[] | null;
  }>,
  priorAttempts: readonly Readonly<PriorTestResultView>[],
  carried: ReadonlyMap<string, Readonly<StepBaselineView>>,
): readonly Readonly<StepView>[] {
  const attempts = [...priorAttempts].sort(
    (left, right) => right.attemptOrdinal - left.attemptOrdinal,
  );
  return Object.freeze(
    contractSteps.map((contractStep) => {
      const recorded = current.steps.find((step) => step.stepId === contractStep.stepId);
      const inScope = current.stepIds === null || current.stepIds.includes(contractStep.stepId);
      if (recorded !== undefined && inScope) {
        return Object.freeze({
          stepId: contractStep.stepId,
          given: contractStep.given,
          when: contractStep.when,
          expected: contractStep.then,
          observed: recorded.observed,
          evidence: recorded.evidence,
          verdict: recorded.verdict,
          failure: recorded.failure ?? null,
          baseline: null,
        });
      }
      // 这次尝试的决定范围点名了它却没有记录：不取更早的来源，未决（1.4.12 E1c）。E1b 的路上点名的步骤决定时就是
      // 失败或未决，照旧；再做一遍时它们是完成没来的通过，跳过它的那次尝试没有证明任何新的东西。
      const earlier =
        current.stepIds !== null && inScope
          ? null
          : earlierAttemptSource(attempts, contractStep.stepId);
      return Object.freeze({
        stepId: contractStep.stepId,
        given: contractStep.given,
        when: contractStep.when,
        expected: contractStep.then,
        observed: null,
        evidence: null,
        verdict: null,
        failure: null,
        baseline: earlier === undefined ? (carried.get(contractStep.stepId) ?? null) : earlier,
      });
    }),
  );
}

/** 未决的步骤（没有记录、也没有有效的来源）：accept 逐一以 `step-unreported:<id>` 点名，重跑范围必须含它们。 */
export function undecidedStepIds(views: readonly Readonly<StepView>[]): readonly string[] {
  return Object.freeze(
    views
      .filter((view) => view.verdict === null && view.baseline === null)
      .map((view) => view.stepId),
  );
}

/**
 * 一次尝试的工作集（1.4.12 E1）：带着决定范围的尝试（重跑）就是那份范围——决定的准入要求它恰为失败加未决的步骤，
 * 只有每一步都通过而完成记录没确认时恰为上一次尝试的工作集（1.4.12 E1c）；其余的尝试是谱系没有沿用的每一步，
 * 即它开始时不是有效通过的合同步骤。null 表示整份合同。投递的“只跑”、
 * `completed` 导入要覆盖的步骤、检查结果的 `attemptScope.stepIds` 都是它，没有哪一个读者另算。
 * 今天的两条路上它不会是空的：替换合同至少点名一个在被换掉的那一代没通过的步骤（点名的步骤不沿用），产品缺陷
 * 修复至少换掉一项实现基线（什么都不沿用）；没有第三条路，所以这里不为空集写分支（ADR-0031）。
 */
export function testAttemptWorkSet(
  contractSteps: readonly Readonly<Pick<TestContractStep, "stepId">>[],
  decisionScope: readonly string[] | null,
  carried: Readonly<Pick<ReadonlySet<string>, "has">>,
): readonly string[] | null {
  const stepIds =
    decisionScope ??
    contractSteps.map((step) => step.stepId).filter((stepId) => !carried.has(stepId));
  const members = new Set(stepIds);
  return contractSteps.every((step) => members.has(step.stepId))
    ? null
    : Object.freeze([...stepIds]);
}

/** 并集判定：本次 fail 即 fail，含 blocked 即 blocked，任何合同步骤既未通过也无基线即 cannot-conclude。 */
export function deriveUnionVerdict(views: readonly Readonly<StepView>[]): TestStepVerdict {
  if (views.some((view) => view.verdict === "fail")) return "fail";
  if (views.some((view) => view.verdict === "blocked")) return "blocked";
  if (views.some((view) => view.verdict !== "pass" && view.baseline === null)) {
    return "cannot-conclude";
  }
  return "pass";
}
