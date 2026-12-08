import type { WakeflowConfigAuthoritySnapshot } from "../../configuration/wakeflow-config-authority-snapshot.js";
import { isClosedTestGenerationPhase } from "../../contracts/vocabulary/wakeflow-target-phases.js";
import type { UtcInstant } from "../../foundation/time/utc-instant.js";
import { REPLACEABLE_PHASES } from "../../governance/demand/model/demand-aggregate-state-lifecycle.js";
import {
  currentTestTargetsOf,
  type DemandAcceptedTargetTaskState,
  type DemandAggregateState,
} from "../../governance/demand/model/demand-aggregate-state-model.js";
import type {
  TaskPackageAcceptanceAnchor,
  TaskPackageLineage,
  TaskPackagePlanReview,
  TestImplementationBaseline,
} from "../../governance/tasking/task-package.js";
import {
  type AcceptanceCriterion,
  acceptanceCriterionLabel,
} from "../../governance/ledger/requirement-acceptance.js";
import {
  type ComparableContractStep,
  unchangedStepIn,
} from "../../governance/result/test-step-view.js";

/**
 * Wakeflow Capabilities / Tasking：纯决定。
 *
 * 验收标准条目从 requirement.md 切出；锚点引用、章节锚点、谱系、审阅门、拓扑与
 * 测试合同（步骤引用、规划准入、实现基线）都只看已读好的数据，不读文件、不看时钟。
 * 聚合在追加时再次执行谱系与基线规则；这里先把拒绝理由说清楚，让 Controller 不必猜。
 */

const ACCEPTANCE_CRITERIA_ANCHOR = "acceptance-criteria";

/** 并入 Demand 的一个 supplement 需求包的验收标准（Q7 裁决）：引用按记录摘要认包，条目在各自的包里编号。 */
export interface SupplementCriteria {
  readonly requirementId: string;
  readonly recordDigest: string;
  readonly criteria: readonly AcceptanceCriterion[];
}

export interface AnchorReferenceInput {
  readonly anchors: readonly Readonly<TaskPackageAcceptanceAnchor>[];
  /** Demand 谱系里的需求包记录摘要。 */
  readonly recordDigest: string;
  readonly criteria: readonly AcceptanceCriterion[];
  /** 并入的 supplement 包；省略即没有。 */
  readonly supplements?: readonly Readonly<SupplementCriteria>[];
}

interface CriteriaPackage {
  /** 源需求为 null，supplement 包为它的 requirementId。 */
  readonly requirementId: string | null;
  readonly recordDigest: string;
  readonly criteria: readonly AcceptanceCriterion[];
}

function criteriaPackages(
  input: Pick<AnchorReferenceInput, "recordDigest" | "criteria" | "supplements">,
): readonly CriteriaPackage[] {
  return [
    { requirementId: null, recordDigest: input.recordDigest, criteria: input.criteria },
    ...(input.supplements ?? []),
  ];
}

/** 一条引用命中的包；记录摘要哪个包都对不上为 null。 */
function packageOf(
  packages: readonly CriteriaPackage[],
  recordDigest: string,
): CriteriaPackage | null {
  return packages.find((entry) => entry.recordDigest === recordDigest) ?? null;
}

function hasItem(entry: CriteriaPackage | null, itemId: string): boolean {
  return entry?.criteria.some((criterion) => criterion.itemId === itemId) ?? false;
}

/** 锚点引用的阻塞：记录摘要、节锚点与条目都必须命中（ADR-0012 D5）。 */
export function deriveAnchorReferenceBlockers(
  input: Readonly<AnchorReferenceInput>,
): readonly string[] {
  const packages = criteriaPackages(input);
  const blockers: string[] = [];
  for (const anchor of input.anchors) {
    const reference = anchor.requirementRef;
    const referenced = packageOf(packages, reference.recordDigest);
    if (referenced === null) {
      blockers.push(`anchor-record-drift:${anchor.anchorId}`);
    }
    if (reference.sectionAnchor !== ACCEPTANCE_CRITERIA_ANCHOR) {
      blockers.push(`anchor-section:${anchor.anchorId}:${reference.sectionAnchor}`);
    }
    // 摘要对不上时按源需求的条目判：与只有一个包时的回答一致。
    if (!hasItem(referenced ?? packages[0] ?? null, reference.itemId)) {
      blockers.push(`anchor-item-unknown:${anchor.anchorId}:${reference.itemId}`);
    }
  }
  return Object.freeze(withKnownItems(blockers, packages));
}

/**
 * 条目引用不存在时附上需求包实际有几条（ac-1 … ac-N 按顶层列表位置编号），Controller 不必再数。并入了
 * supplement 包时每个包各报一条，带它的 requirementId。条数紧跟第一条阻塞（它定拒绝原因），排在其余的
 * 锚点阻塞之前，公开 details 至多八条时不会被挤掉（L06 D5）。
 */
function withKnownItems(
  blockers: readonly string[],
  packages: readonly CriteriaPackage[],
): readonly string[] {
  const [first, ...rest] = blockers;
  return first !== undefined && blockers.some((blocker) => blocker.includes("-item-unknown:"))
    ? [
        first,
        ...packages.map((entry) =>
          entry.requirementId === null
            ? `acceptance-items:${entry.criteria.length}`
            : `acceptance-items:${entry.requirementId}:${entry.criteria.length}`,
        ),
        ...rest,
      ]
    : blockers;
}

/** 章节锚点必须在需求包记录的 sections 里。 */
export function deriveSectionAnchorBlockers(
  sectionAnchors: readonly string[],
  recordSectionAnchors: readonly string[],
): readonly string[] {
  const known = new Set(recordSectionAnchors);
  return Object.freeze(
    sectionAnchors
      .filter((anchor) => !known.has(anchor))
      .map((anchor) => `section-anchor-unknown:${anchor}`),
  );
}

export interface PlanReviewInput {
  readonly taskPlanReview: "controller" | "user";
  readonly confirmedAt: UtcInstant | null;
}

/** 需求包要求用户过目任务清单时，请求必须带确认时间；否则确认时间不得出现。 */
export function derivePlanReview(input: Readonly<PlanReviewInput>): Readonly<{
  readonly planReview: TaskPackagePlanReview | null;
  readonly blocker: string | null;
}> {
  if (input.taskPlanReview === "user") {
    return input.confirmedAt === null
      ? Object.freeze({ planReview: null, blocker: "task-plan-review-required" })
      : Object.freeze({
          planReview: Object.freeze({ reviewer: "user" as const, confirmedAt: input.confirmedAt }),
          blocker: null,
        });
  }
  return input.confirmedAt === null
    ? Object.freeze({
        planReview: Object.freeze({ reviewer: "controller" as const }),
        blocker: null,
      })
    : Object.freeze({ planReview: null, blocker: "task-plan-review-not-requested" });
}

export type LineageExpectation =
  | Readonly<{ readonly kind: "none" }>
  | Readonly<{
      readonly kind: "replacement";
      readonly targetTaskId: string;
      readonly replaceable: boolean;
    }>
  | Readonly<{ readonly kind: "continuation"; readonly targetTaskIds: readonly string[] }>;

/** 仓库里的谱系头：有未接受且未被替代的目标就必须替代它；只剩已接受目标就必须续接。 */
export function deriveLineageExpectation(
  state: Readonly<DemandAggregateState>,
  repositoryId: string,
): LineageExpectation {
  const sameRepository = state.targetTasks.filter(
    (target) => target.workType !== "test" && target.repositoryId === repositoryId,
  );
  const open = sameRepository.find(
    (target) => target.phase !== "accepted" && target.phase !== "superseded",
  );
  if (open !== undefined) {
    return Object.freeze({
      kind: "replacement",
      targetTaskId: open.targetTaskId,
      replaceable: REPLACEABLE_PHASES.includes(open.phase),
    });
  }
  const accepted = sameRepository.filter((target) => target.phase === "accepted");
  if (accepted.length > 0) {
    return Object.freeze({
      kind: "continuation",
      targetTaskIds: Object.freeze(accepted.map((target) => target.targetTaskId)),
    });
  }
  return Object.freeze({ kind: "none" });
}

/** 把声明的谱系与仓库现状对照，给出可读的拒绝理由；空即可以追加。 */
export function deriveLineageBlockers(
  lineage: TaskPackageLineage,
  expectation: LineageExpectation,
): readonly string[] {
  if (expectation.kind === "none") {
    return lineage === null ? Object.freeze([]) : Object.freeze(["lineage-unexpected"]);
  }
  if (expectation.kind === "replacement") {
    if (lineage === null || lineage.kind !== "replacement") {
      return Object.freeze([`lineage-replacement-required:${expectation.targetTaskId}`]);
    }
    if (lineage.replacesTargetTaskId !== expectation.targetTaskId) {
      return Object.freeze([`lineage-replacement-target:${expectation.targetTaskId}`]);
    }
    return expectation.replaceable
      ? Object.freeze([])
      : Object.freeze([`lineage-target-in-flight:${expectation.targetTaskId}`]);
  }
  // 每个可续接的目标各一条阻塞：拼在一起的 id 过不了公开 details 的字符集，一个也留不下（L06 D5）。
  const each = (code: string) => expectation.targetTaskIds.map((id) => `${code}:${id}`);
  if (lineage === null || lineage.kind !== "continuation") {
    return Object.freeze(each("lineage-continuation-required"));
  }
  return expectation.targetTaskIds.includes(lineage.continuesTargetTaskId)
    ? Object.freeze([])
    : Object.freeze(each("lineage-continuation-target"));
}

export interface TopologyInput {
  readonly config: Readonly<WakeflowConfigAuthoritySnapshot>;
  readonly repositoryId: string;
  readonly windowId: string;
  /** Demand 所在 pod：实现任务只能派给该 pod 的产品窗口（ADR-0010 D2）。 */
  readonly podId: string;
}

function lookup<Value>(record: Readonly<Record<string, Value>>, key: string): Value | undefined {
  return Object.hasOwn(record, key) ? record[key] : undefined;
}

/**
 * 实现任务的窗口由仓库推出（ADR-0029 决定 5）：本 pod 里根是这个仓库的 product 窗口。恰好一个就是它；
 * 没有时返回 `repository-window-missing`，不止一个时返回 `repository-window-ambiguous`（那时由调用方点名）。
 * 请求里给了窗口就不走这里，照旧由 `deriveTopologyBlockers` 核对。
 */
export function deriveImplementationWindow(
  input: Readonly<Omit<TopologyInput, "windowId">>,
): Readonly<{ windowId: string }> | Readonly<{ blocker: string }> {
  if (lookup(input.config.indexes.repositoryById, input.repositoryId) === undefined) {
    return Object.freeze({ blocker: "repository-unknown" });
  }
  const candidates = Object.values(input.config.indexes.windowById).filter(
    (window) =>
      window.role === "product" &&
      window.podId === input.podId &&
      window.root.kind === "repository" &&
      window.root.repositoryId === input.repositoryId,
  );
  const [only, ...others] = candidates;
  if (only === undefined) return Object.freeze({ blocker: "repository-window-missing" });
  if (others.length > 0) return Object.freeze({ blocker: "repository-window-ambiguous" });
  return Object.freeze({ windowId: only.windowId });
}

/** 实现任务只派给本 pod 的 product 窗口，且窗口根仓库必须等于任务仓库（能力卡 5 角色门）。 */
export function deriveTopologyBlockers(input: Readonly<TopologyInput>): readonly string[] {
  const repository = lookup(input.config.indexes.repositoryById, input.repositoryId);
  const window = lookup(input.config.indexes.windowById, input.windowId);
  const blockers: string[] = [];
  if (repository === undefined) blockers.push("repository-unknown");
  if (window === undefined) blockers.push("window-unknown");
  else if (window.role !== "product") blockers.push(`window-role:${window.role}`);
  else if (window.root.kind !== "repository" || window.root.repositoryId !== input.repositoryId) {
    blockers.push("window-repository-mismatch");
  } else if (window.podId !== input.podId) {
    blockers.push(`assignment-window-pod-mismatch:${window.podId}`);
  }
  return Object.freeze(blockers);
}

// ---- 测试合同（能力卡 5 修订 5.2，§13.85 D1–D3） -----------------------------------

export interface TestStepReferenceInput {
  readonly steps: readonly Readonly<{
    readonly stepId: string;
    readonly requirementRef: Readonly<{
      readonly recordDigest: string;
      readonly sectionAnchor: string;
      readonly itemId: string;
    }>;
  }>[];
  readonly recordDigest: string;
  readonly criteria: readonly AcceptanceCriterion[];
  /** 并入的 supplement 包；省略即没有。 */
  readonly supplements?: readonly Readonly<SupplementCriteria>[];
}

/** 测试合同每一步的 requirementRef 都必须命中需求包验收标准的一条，规则同验收锚点。 */
export function deriveTestStepReferenceBlockers(
  input: Readonly<TestStepReferenceInput>,
): readonly string[] {
  const packages = criteriaPackages(input);
  const blockers: string[] = [];
  for (const step of input.steps) {
    const reference = step.requirementRef;
    const referenced = packageOf(packages, reference.recordDigest);
    if (referenced === null) {
      blockers.push(`step-record-drift:${step.stepId}`);
    }
    if (reference.sectionAnchor !== ACCEPTANCE_CRITERIA_ANCHOR) {
      blockers.push(`step-section:${step.stepId}:${reference.sectionAnchor}`);
    }
    if (!hasItem(referenced ?? packages[0] ?? null, reference.itemId)) {
      blockers.push(`step-item-unknown:${step.stepId}:${reference.itemId}`);
    }
  }
  return Object.freeze(withKnownItems(blockers, packages));
}

/**
 * 测试合同必须覆盖需求包验收标准的全部条目（§13.161 B4-1）：一个 Demand 当前代际只有一份测试
 * 合同，完成门又要求当前代际已接受的测试覆盖全集，漏掉的条目在规划时就拒绝，而不是归档时才发现
 * 无路可走。复测合同同样列全；第一轮跑的是工作集——没被谱系沿用的步骤（1.4.12 E1）。
 * 并入了 supplement 包时全集是源需求与各包验收标准之和，包里的条目写作 `<requirementId>/ac-N`。
 */
export function deriveTestContractCoverageBlockers(
  input: Readonly<TestStepReferenceInput>,
): readonly string[] {
  const packages = criteriaPackages(input);
  // 源需求的条目照旧只按条目号计（摘要对不上另有 step-record-drift）；supplement 包的条目按包认。
  const covered = new Set(
    input.steps.map(({ requirementRef }) =>
      acceptanceCriterionLabel(
        packageOf(packages, requirementRef.recordDigest)?.requirementId ?? null,
        requirementRef.itemId,
      ),
    ),
  );
  return Object.freeze(
    packages.flatMap((entry) =>
      entry.criteria
        .map((criterion) => acceptanceCriterionLabel(entry.requirementId, criterion.itemId))
        .filter((label) => !covered.has(label))
        .map((label) => `test-contract-uncovered:${label}`),
    ),
  );
}

export interface TestPlanningInput {
  readonly testingMode: string;
  readonly state: Readonly<DemandAggregateState>;
  readonly lineage: Readonly<{
    readonly kind: "retest";
    readonly retestsTargetTaskId: string;
  }> | null;
}

/** 实现侧准入：现存实现目标至少一个且全部已接受。 */
function implementationReadinessBlockers(state: Readonly<DemandAggregateState>): readonly string[] {
  const implementation = state.targetTasks.filter(
    (target) => target.workType !== "test" && target.phase !== "superseded",
  );
  if (implementation.length === 0) return Object.freeze(["implementation-targets-missing"]);
  return Object.freeze(
    implementation
      .filter((target) => target.phase !== "accepted")
      .map((target) => `implementation-target-not-accepted:${target.targetTaskId}`),
  );
}

/**
 * 测试侧准入：至多一个未终结 test 目标；谱系必须对上待消费复测（产品缺陷修复之后的，或合同替换的），收尾的一代
 * 没有授权时不能开新合同。
 */
function testLineageBlockers(
  state: Readonly<DemandAggregateState>,
  lineage: TestPlanningInput["lineage"],
): readonly string[] {
  // 只看当前测试代际：续接前留下的 test 目标是历史，与聚合的规划转换同一口径。
  const testTargets = currentTestTargetsOf(state);
  const openTestTargets = testTargets.filter(
    (target) => !isClosedTestGenerationPhase(target.phase),
  );
  const blockers = openTestTargets.map((target) => `test-target-open:${target.targetTaskId}`);
  const pending = state.pendingTestRetest;
  if (pending !== undefined) {
    const previous = pending.previousTestTarget.targetTaskId;
    if (lineage === null) blockers.push(`lineage-retest-required:${previous}`);
    else if (lineage.retestsTargetTaskId !== previous) {
      blockers.push(`lineage-retest-target:${previous}`);
    }
  } else if (testTargets.length > 0 && openTestTargets.length === 0) {
    blockers.push("test-retest-not-authorized");
  } else if (lineage !== null) {
    blockers.push("lineage-unexpected");
  }
  return Object.freeze(blockers);
}

/**
 * 替换合同（1.4.11 B4）里没被点名的步骤逐字不动：旧合同里每一个没点名的步骤，在新合同里都要有没变的那一步
 * （`unchangedStepIn`：同一条验收标准——记录摘要加条目——given/when/then 逐字相同），否则
 * `contract-step-changed:<旧 stepId>`。步骤标识按位置编号，换了次序也按条目对得上；并入 supplement 包时两个包各有
 * 自己的 ac-1，所以不只按条目号。点名的步骤可以改（问题也可能在合同的别的成员里，环境与设置策略也可以随替换改），
 * 合同的其余成员与任何一次复测一样由 Controller 写。“步骤没变”是沿用读的同一个定义（1.4.12 E1）：没点名、没变的
 * 步骤在新一代沿用它在被换掉的那一代的有效通过，前提是环境与设置策略也没变。
 */
export function deriveContractReplacementStepBlockers(
  previousSteps: readonly Readonly<ComparableContractStep>[],
  nextSteps: readonly Readonly<ComparableContractStep>[],
  namedStepIds: readonly string[],
): readonly string[] {
  return Object.freeze(
    previousSteps
      .filter((step) => !namedStepIds.includes(step.stepId))
      .filter((step) => unchangedStepIn(nextSteps, step) === null)
      .map((step) => `contract-step-changed:${step.stepId}`),
  );
}

/** `dependsOn` 只能指向本 Demand 已规划的实现目标（R4）：未知的、或指向 test 目标的，逐条点名。 */
export function deriveDependencyBlockers(
  state: Readonly<DemandAggregateState>,
  dependsOn: readonly string[] | undefined,
): readonly string[] {
  if (dependsOn === undefined) return Object.freeze([]);
  const implementationTargets = new Set<string>(
    state.targetTasks
      .filter((target) => target.workType !== "test")
      .map((target) => target.targetTaskId),
  );
  return Object.freeze(
    dependsOn
      .filter((targetTaskId) => !implementationTargets.has(targetTaskId))
      .map((targetTaskId) => `dependency-unknown:${targetTaskId}`),
  );
}

/**
 * 实现规划准入：聚合拒绝的条件在这里先说清楚——Demand 须活动，且测试一旦开始（待消费复测或
 * 已有 test 目标）就不再接受新的实现包。
 */
export function deriveImplementationPlanningBlockers(
  state: Readonly<DemandAggregateState>,
): readonly string[] {
  const blockers: string[] = [];
  if (state.lifecycle !== "active") blockers.push(`demand-lifecycle:${state.lifecycle}`);
  if (state.pendingTestRetest !== undefined) blockers.push("test-retest-pending");
  for (const target of currentTestTargetsOf(state)) {
    blockers.push(`test-target-present:${target.targetTaskId}`);
  }
  return Object.freeze(blockers);
}

/**
 * 升级等回答时（1.4.12 批 N2，路线图裁决第 3 项 d）：取代被升级的实现目标、或依赖它的包要等回答（`awaiting-decision`），
 * 回答或取消之后照旧；别的实现规划照样接纳。被升级的是测试目标时实现规划已因 `test-target-present` 被拒，这里不再加。
 * 只在命令准入，归约不镜像：重放已存事件经 `applyTargetTaskPlanned` 走规划的归约，此前接纳的这种包会让历史读不出。
 */
export function deriveEscalationPlanningBlockers(
  state: Readonly<DemandAggregateState>,
  lineage: TaskPackageLineage,
  dependsOn: readonly string[] | undefined,
): readonly string[] {
  const escalatedId = state.awaitingDecision?.source.targetTaskId;
  const escalated = state.targetTasks.find((target) => target.targetTaskId === escalatedId);
  if (escalated === undefined || escalated.workType === "test") return Object.freeze([]);
  const replaces = lineage?.kind === "replacement" && lineage.replacesTargetTaskId === escalatedId;
  return replaces || (dependsOn ?? []).includes(escalated.targetTaskId)
    ? Object.freeze(["awaiting-decision"])
    : Object.freeze([]);
}

/**
 * 测试规划准入：真实环境模式、活动 Demand 无待答升级、全部现存实现目标已接受、
 * 没有未终结 test 目标；待消费复测要求 retest 谱系指向前一 test 目标。
 */
export function deriveTestPlanningBlockers(input: Readonly<TestPlanningInput>): readonly string[] {
  const { state, lineage } = input;
  const blockers: string[] = [];
  if (input.testingMode !== "real-environment") blockers.push(`testing-mode:${input.testingMode}`);
  if (state.lifecycle !== "active") blockers.push(`demand-lifecycle:${state.lifecycle}`);
  if (state.awaitingDecision !== undefined) blockers.push("awaiting-decision");
  blockers.push(...implementationReadinessBlockers(state), ...testLineageBlockers(state, lineage));
  return Object.freeze(blockers);
}

/** 测试基线由 Wakeflow 从聚合派生：全部现存实现目标的已接受结果与审查决定。 */
export function deriveImplementationBaselines(
  state: Readonly<DemandAggregateState>,
): readonly Readonly<TestImplementationBaseline>[] {
  return Object.freeze(
    state.targetTasks
      .filter(
        (target): target is Readonly<DemandAcceptedTargetTaskState> =>
          target.workType !== "test" && target.phase === "accepted",
      )
      .map((target) =>
        Object.freeze({
          targetTaskId: target.targetTaskId,
          taskPackageId: target.taskPackageId,
          taskPackageDigest: target.taskPackageDigest,
          repositoryId: target.repositoryId,
          windowId: target.windowId,
          targetResultId: target.currentDelivery.targetResult.targetResultId,
          resultDigest: target.currentDelivery.targetResult.resultDigest,
          targetReviewDecisionId: target.currentDelivery.reviewDecision.targetReviewDecisionId,
          decisionDigest: target.currentDelivery.reviewDecision.decisionDigest,
        }),
      ),
  );
}
