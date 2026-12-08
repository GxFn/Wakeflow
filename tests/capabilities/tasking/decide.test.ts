import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  deriveAnchorReferenceBlockers,
  deriveContractReplacementStepBlockers,
  deriveDependencyBlockers,
  deriveEscalationPlanningBlockers,
  deriveImplementationBaselines,
  deriveImplementationPlanningBlockers,
  deriveLineageBlockers,
  deriveLineageExpectation,
  derivePlanReview,
  deriveSectionAnchorBlockers,
  deriveTestContractCoverageBlockers,
  deriveTestPlanningBlockers,
  deriveTestStepReferenceBlockers,
  deriveTopologyBlockers,
} from "../../../src/capabilities/tasking/decide.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { DemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-model.js";
import { parseAcceptanceCriteria } from "../../../src/governance/ledger/requirement-acceptance.js";
import { FIXTURE_REQUIREMENT_MARKDOWN } from "../../governance/ledger/requirement-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * tasking 切片纯决定：验收标准条目切分、锚点引用、章节锚点、审阅门、仓库谱系、
 * 测试合同的步骤引用、规划准入与实现基线。
 */

const RECORD = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const OTHER = parseSha256Digest(`sha256:${"2".repeat(64)}`);
const AT = parseUtcInstant("2026-09-09T10:00:00.000Z");

function anchor(
  anchorId: string,
  itemId: string,
  recordDigest = RECORD,
  sectionAnchor = "acceptance-criteria",
) {
  return {
    anchorId,
    claim: "c",
    probe: "p",
    expected: "e",
    requirementRef: { recordDigest, sectionAnchor, itemId },
  };
}

test("验收标准条目按顶层列表项切分，围栏与续行按规则处理", () => {
  const criteria = parseAcceptanceCriteria(FIXTURE_REQUIREMENT_MARKDOWN);
  deepEqual(
    criteria.map((item) => item.itemId),
    ["ac-1", "ac-2"],
  );
  equal(criteria[0]?.text.startsWith("AC-1"), true);
  const nested = parseAcceptanceCriteria(
    "## 验收标准\n\n- first\n  continued line\n- second\n\n```\n- not an item\n```\n\n## 其他\n\n- not here\n",
  );
  deepEqual(
    nested.map((item) => item.text),
    ["first continued line", "second"],
  );
  deepEqual(parseAcceptanceCriteria("## 目标\n\n- no criteria section\n"), []);
});

test("锚点引用：记录摘要、节锚点、条目三处各自报出阻塞", () => {
  const criteria = parseAcceptanceCriteria(FIXTURE_REQUIREMENT_MARKDOWN);
  deepEqual(
    deriveAnchorReferenceBlockers({
      anchors: [anchor("a", "ac-1"), anchor("b", "ac-9"), anchor("c", "ac-2", OTHER, "goal")],
      recordDigest: RECORD,
      criteria,
    }),
    [
      "anchor-item-unknown:b:ac-9",
      "acceptance-items:2",
      "anchor-record-drift:c",
      "anchor-section:c:goal",
    ],
  );
  // 条数紧跟第一条阻塞：九条锚点阻塞时公开 details 的前八条里仍有它（L06 D5）。
  const nine = Array.from({ length: 9 }, (_, index) => anchor(`x${index}`, "ac-9"));
  equal(
    deriveAnchorReferenceBlockers({ anchors: nine, recordDigest: RECORD, criteria })
      .slice(0, 8)
      .includes("acceptance-items:2"),
    true,
  );
  deepEqual(deriveSectionAnchorBlockers(["goal", "nope"], ["goal", "landing-plan"]), [
    "section-anchor-unknown:nope",
  ]);
});

test("审阅门：user 要求确认时间，controller 不接受多余的确认", () => {
  deepEqual(derivePlanReview({ taskPlanReview: "user", confirmedAt: null }), {
    planReview: null,
    blocker: "task-plan-review-required",
  });
  deepEqual(derivePlanReview({ taskPlanReview: "user", confirmedAt: AT }), {
    planReview: { reviewer: "user", confirmedAt: AT },
    blocker: null,
  });
  deepEqual(derivePlanReview({ taskPlanReview: "controller", confirmedAt: null }), {
    planReview: { reviewer: "controller" },
    blocker: null,
  });
  deepEqual(derivePlanReview({ taskPlanReview: "controller", confirmedAt: AT }), {
    planReview: null,
    blocker: "task-plan-review-not-requested",
  });
});

function stateWith(targets: readonly Record<string, unknown>[]): Readonly<DemandAggregateState> {
  return { targetTasks: targets } as unknown as Readonly<DemandAggregateState>;
}

const REPO = "repository_11111111-1111-4111-8111-111111111111";

test("仓库谱系：空仓库不得声明谱系，未接受目标必须替代且可替代，已接受目标必须续接", () => {
  deepEqual(deriveLineageExpectation(stateWith([]), REPO), { kind: "none" });
  deepEqual(deriveLineageBlockers(null, { kind: "none" }), []);
  deepEqual(
    deriveLineageBlockers(
      { kind: "continuation", continuesTargetTaskId: "target-task_x" as never },
      { kind: "none" },
    ),
    ["lineage-unexpected"],
  );
  const open = stateWith([
    {
      workType: "implementation",
      repositoryId: REPO,
      phase: "rework-requested",
      targetTaskId: "t-open",
    },
    { workType: "test", windowId: "w", phase: "planned", targetTaskId: "t-test" },
  ]);
  deepEqual(deriveLineageExpectation(open, REPO), {
    kind: "replacement",
    targetTaskId: "t-open",
    replaceable: true,
  });
  deepEqual(
    deriveLineageBlockers(null, { kind: "replacement", targetTaskId: "t-open", replaceable: true }),
    ["lineage-replacement-required:t-open"],
  );
  deepEqual(
    deriveLineageBlockers(
      { kind: "replacement", replacesTargetTaskId: "t-other" as never },
      { kind: "replacement", targetTaskId: "t-open", replaceable: true },
    ),
    ["lineage-replacement-target:t-open"],
  );
  deepEqual(
    deriveLineageBlockers(
      { kind: "replacement", replacesTargetTaskId: "t-open" as never },
      { kind: "replacement", targetTaskId: "t-open", replaceable: false },
    ),
    ["lineage-target-in-flight:t-open"],
  );
  const inFlight = stateWith([
    {
      workType: "implementation",
      repositoryId: REPO,
      phase: "host-effect-accepted",
      targetTaskId: "t-live",
    },
  ]);
  deepEqual(deriveLineageExpectation(inFlight, REPO), {
    kind: "replacement",
    targetTaskId: "t-live",
    replaceable: false,
  });
  const rejected = stateWith([
    {
      workType: "implementation",
      repositoryId: REPO,
      phase: "host-effect-rejected",
      targetTaskId: "t-rejected",
    },
  ]);
  deepEqual(deriveLineageExpectation(rejected, REPO), {
    kind: "replacement",
    targetTaskId: "t-rejected",
    replaceable: true,
  });
  const accepted = stateWith([
    { workType: "implementation", repositoryId: REPO, phase: "accepted", targetTaskId: "t-done" },
    { workType: "implementation", repositoryId: REPO, phase: "superseded", targetTaskId: "t-old" },
  ]);
  deepEqual(deriveLineageExpectation(accepted, REPO), {
    kind: "continuation",
    targetTaskIds: ["t-done"],
  });
  deepEqual(
    deriveLineageBlockers(
      { kind: "continuation", continuesTargetTaskId: "t-old" as never },
      { kind: "continuation", targetTaskIds: ["t-done"] },
    ),
    ["lineage-continuation-target:t-done"],
  );
  deepEqual(
    deriveLineageBlockers(
      { kind: "continuation", continuesTargetTaskId: "t-done" as never },
      { kind: "continuation", targetTaskIds: ["t-done"] },
    ),
    [],
  );
  // 同一仓库两个已接受的目标：每个 id 各一条阻塞，不拼成一串（L06 D5）。
  const two = { kind: "continuation", targetTaskIds: ["t-a", "t-b"] } as const;
  deepEqual(deriveLineageBlockers(null, two), [
    "lineage-continuation-required:t-a",
    "lineage-continuation-required:t-b",
  ]);
  deepEqual(
    deriveLineageBlockers({ kind: "continuation", continuesTargetTaskId: "t-c" as never }, two),
    ["lineage-continuation-target:t-a", "lineage-continuation-target:t-b"],
  );
});

test("测试合同步骤引用：记录摘要、节锚点、条目三处各自报出阻塞", () => {
  const criteria = parseAcceptanceCriteria(FIXTURE_REQUIREMENT_MARKDOWN);
  const step = (
    stepId: string,
    itemId: string,
    recordDigest = RECORD,
    sectionAnchor = "acceptance-criteria",
  ) => ({
    stepId,
    requirementRef: { recordDigest, sectionAnchor, itemId },
  });
  deepEqual(
    deriveTestStepReferenceBlockers({
      steps: [step("ts-1", "ac-1"), step("ts-2", "ac-2")],
      recordDigest: RECORD,
      criteria,
    }),
    [],
  );
  deepEqual(
    deriveTestStepReferenceBlockers({
      steps: [
        step("ts-1", "ac-9"),
        step("ts-2", "ac-1", OTHER),
        step("ts-3", "ac-2", RECORD, "goal"),
      ],
      recordDigest: RECORD,
      criteria,
    }),
    [
      "step-item-unknown:ts-1:ac-9",
      "acceptance-items:2",
      "step-record-drift:ts-2",
      "step-section:ts-3:goal",
    ],
  );
});

test("并入 supplement 包（Q7 裁决）：引用按记录摘要认包，条目在各自的包里编号；测试合同要覆盖源需求与各包的全部条目，包里的条目写作 <requirementId>/ac-N", () => {
  const criteria = parseAcceptanceCriteria(FIXTURE_REQUIREMENT_MARKDOWN);
  const SUPPLEMENT = "requirement_22222222-2222-4222-8222-222222222222";
  const supplements = [
    {
      requirementId: SUPPLEMENT,
      recordDigest: OTHER,
      criteria: parseAcceptanceCriteria("## 验收标准\n\n- AC-1 补充的行为。\n"),
    },
  ];
  const packages = { recordDigest: RECORD, criteria, supplements };
  // 同一个 ac-1 在两个包里各是一条：摘要决定它指的是哪一条。
  deepEqual(
    deriveAnchorReferenceBlockers({
      anchors: [anchor("a", "ac-1"), anchor("b", "ac-2"), anchor("c", "ac-1", OTHER)],
      ...packages,
    }),
    [],
  );
  // supplement 包只有一条：它的 ac-2 不存在，并且每个包各报有几条。
  deepEqual(deriveAnchorReferenceBlockers({ anchors: [anchor("a", "ac-2", OTHER)], ...packages }), [
    "anchor-item-unknown:a:ac-2",
    "acceptance-items:2",
    `acceptance-items:${SUPPLEMENT}:1`,
  ]);
  // 哪个包都对不上的摘要仍是 drift。
  const UNKNOWN = parseSha256Digest(`sha256:${"3".repeat(64)}`);
  deepEqual(
    deriveAnchorReferenceBlockers({ anchors: [anchor("a", "ac-1", UNKNOWN)], ...packages }),
    ["anchor-record-drift:a"],
  );
  // 没有并入时，别的摘要照旧是 drift（与只有一个包时的回答一致）。
  deepEqual(
    deriveAnchorReferenceBlockers({
      anchors: [anchor("a", "ac-1", OTHER)],
      recordDigest: RECORD,
      criteria,
    }),
    ["anchor-record-drift:a"],
  );

  const step = (stepId: string, itemId: string, recordDigest = RECORD) => ({
    stepId,
    requirementRef: { recordDigest, sectionAnchor: "acceptance-criteria", itemId },
  });
  const full = [step("ts-1", "ac-1"), step("ts-2", "ac-2"), step("ts-3", "ac-1", OTHER)];
  deepEqual(deriveTestStepReferenceBlockers({ steps: full, ...packages }), []);
  deepEqual(deriveTestContractCoverageBlockers({ steps: full, ...packages }), []);
  // 只覆盖了源需求：supplement 包的条目带着它的 requirementId 报出来。
  deepEqual(deriveTestContractCoverageBlockers({ steps: full.slice(0, 2), ...packages }), [
    `test-contract-uncovered:${SUPPLEMENT}/ac-1`,
  ]);
  // 只覆盖了 supplement 包的 ac-1：源需求的两条都没覆盖，同名条目不互相顶替。
  deepEqual(deriveTestContractCoverageBlockers({ steps: full.slice(2), ...packages }), [
    "test-contract-uncovered:ac-1",
    "test-contract-uncovered:ac-2",
  ]);
  deepEqual(
    deriveTestStepReferenceBlockers({ steps: [step("ts-1", "ac-3", OTHER)], ...packages }),
    ["step-item-unknown:ts-1:ac-3", "acceptance-items:2", `acceptance-items:${SUPPLEMENT}:1`],
  );
});

test("测试规划准入：真实环境、全部实现已接受、单一未终结测试目标、谱系对上待消费复测", () => {
  const accepted = (targetTaskId: string) => ({
    workType: "implementation",
    repositoryId: REPO,
    phase: "accepted",
    targetTaskId,
    taskPackageId: `tp-${targetTaskId}`,
    taskPackageDigest: `sha256:${"a".repeat(64)}`,
    windowId: "w",
    currentDelivery: {
      targetResult: {
        targetResultId: `tr-${targetTaskId}`,
        resultDigest: `sha256:${"b".repeat(64)}`,
      },
      reviewDecision: {
        targetReviewDecisionId: `rd-${targetTaskId}`,
        decisionDigest: `sha256:${"c".repeat(64)}`,
      },
    },
  });
  const active = (
    targets: readonly Record<string, unknown>[],
    extra: Record<string, unknown> = {},
  ) =>
    ({ lifecycle: "active", targetTasks: targets, ...extra }) as unknown as Parameters<
      typeof deriveTestPlanningBlockers
    >[0]["state"];
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "controller-only",
      state: active([], { awaitingDecision: {} }),
      lineage: null,
    }),
    ["testing-mode:controller-only", "awaiting-decision", "implementation-targets-missing"],
  );
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: active([
        { ...accepted("t-1"), phase: "rework-requested" },
        {
          workType: "test",
          windowId: "w",
          phase: "test-delivery-prepared",
          targetTaskId: "t-test",
        },
      ]),
      lineage: null,
    }),
    ["implementation-target-not-accepted:t-1", "test-target-open:t-test"],
  );
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: active([accepted("t-1")]),
      lineage: { kind: "retest", retestsTargetTaskId: "t-old" },
    }),
    ["lineage-unexpected"],
  );
  const defect = active([
    accepted("t-1"),
    { workType: "test", windowId: "w", phase: "test-product-defect", targetTaskId: "t-old" },
  ]);
  deepEqual(
    deriveTestPlanningBlockers({ testingMode: "real-environment", state: defect, lineage: null }),
    ["test-retest-not-authorized"],
  );
  const pending = active(
    [
      accepted("t-1"),
      { workType: "test", windowId: "w", phase: "test-product-defect", targetTaskId: "t-old" },
    ],
    { pendingTestRetest: { previousTestTarget: { targetTaskId: "t-old" } } },
  );
  deepEqual(
    deriveTestPlanningBlockers({ testingMode: "real-environment", state: pending, lineage: null }),
    ["lineage-retest-required:t-old"],
  );
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: pending,
      lineage: { kind: "retest", retestsTargetTaskId: "t-other" },
    }),
    ["lineage-retest-target:t-old"],
  );
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: pending,
      lineage: { kind: "retest", retestsTargetTaskId: "t-old" },
    }),
    [],
  );
  // 合同被换掉的那一代（1.4.11 B4）同样收尾：没有授权时不能开新合同，有合同替换的待复测时要带谱系。
  const replaced = {
    workType: "test",
    windowId: "w",
    phase: "test-contract-replaced",
    targetTaskId: "t-old",
  };
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: active([accepted("t-1"), replaced]),
      lineage: null,
    }),
    ["test-retest-not-authorized"],
  );
  const replacement = active([accepted("t-1"), replaced], {
    pendingTestRetest: {
      kind: "test-contract-replacement",
      previousTestTarget: { targetTaskId: "t-old" },
    },
  });
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: replacement,
      lineage: null,
    }),
    ["lineage-retest-required:t-old"],
  );
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: replacement,
      lineage: { kind: "retest", retestsTargetTaskId: "t-old" },
    }),
    [],
  );
  // 步骤写错、照旧之后的那一代仍是未终结的测试目标。
  deepEqual(
    deriveTestPlanningBlockers({
      testingMode: "real-environment",
      state: active([
        accepted("t-1"),
        { workType: "test", windowId: "w", phase: "test-harness-defect", targetTaskId: "t-open" },
      ]),
      lineage: null,
    }),
    ["test-target-open:t-open"],
  );
  deepEqual(
    deriveImplementationBaselines(
      active([
        accepted("t-1"),
        { ...accepted("t-2"), phase: "superseded" },
        { workType: "test", phase: "planned" },
      ]),
    ),
    [
      {
        targetTaskId: "t-1",
        taskPackageId: "tp-t-1",
        taskPackageDigest: `sha256:${"a".repeat(64)}`,
        repositoryId: REPO,
        windowId: "w",
        targetResultId: "tr-t-1",
        resultDigest: `sha256:${"b".repeat(64)}`,
        targetReviewDecisionId: "rd-t-1",
        decisionDigest: `sha256:${"c".repeat(64)}`,
      },
    ],
  );
  deepEqual(
    deriveTopologyBlockers({
      config: { indexes: { repositoryById: {}, windowById: {} } } as never,
      repositoryId: "r",
      windowId: "w",
      podId: "p",
    }),
    ["repository-unknown", "window-unknown"],
  );
  deepEqual(
    deriveTopologyBlockers({
      config: {
        indexes: {
          repositoryById: { r: {} },
          windowById: {
            w: { role: "product", root: { kind: "repository", repositoryId: "r" }, podId: "other" },
          },
        },
      } as never,
      repositoryId: "r",
      windowId: "w",
      podId: "p",
    }),
    ["assignment-window-pod-mismatch:other"],
  );
});

test("实现规划准入：非活动 Demand、待消费复测与已有 test 目标都在规划前说清楚", () => {
  deepEqual(
    deriveImplementationPlanningBlockers({
      lifecycle: "active",
      targetTasks: [{ workType: "implementation", targetTaskId: "t-impl" }],
    } as unknown as Readonly<DemandAggregateState>),
    [],
  );
  deepEqual(
    deriveImplementationPlanningBlockers({
      lifecycle: "completed",
      pendingTestRetest: {},
      targetTasks: [{ workType: "test", targetTaskId: "t-test" }],
    } as unknown as Readonly<DemandAggregateState>),
    ["demand-lifecycle:completed", "test-retest-pending", "test-target-present:t-test"],
  );
});

test("R4（§13.210）：dependsOn 只能指向本 Demand 已规划的实现目标；未知与 test 目标逐条点名，缺席即无阻塞", () => {
  const implementation = "target-task_0a0a0a0a-0a0a-40a0-80a0-0a0a0a0a0a0a";
  const testTarget = "target-task_0b0b0b0b-0b0b-40b0-80b0-0b0b0b0b0b0b";
  const unknown = "target-task_0c0c0c0c-0c0c-40c0-80c0-0c0c0c0c0c0c";
  const state = {
    targetTasks: [
      { targetTaskId: implementation, workType: "implementation" },
      { targetTaskId: testTarget, workType: "test" },
    ],
  } as unknown as DemandAggregateState;
  deepEqual(deriveDependencyBlockers(state, undefined), []);
  deepEqual(deriveDependencyBlockers(state, [implementation]), []);
  deepEqual(deriveDependencyBlockers(state, [implementation, testTarget, unknown]), [
    `dependency-unknown:${testTarget}`,
    `dependency-unknown:${unknown}`,
  ]);
});

test("等回答时（1.4.12 批 N2，裁决第 3 项 d）：取代或依赖被升级的实现目标是 awaiting-decision，别的包没有；升级来自测试目标时不加第二条理由", () => {
  const escalated = "target-task_0d0d0d0d-0d0d-40d0-80d0-0d0d0d0d0d0d";
  const other = "target-task_0e0e0e0e-0e0e-40e0-80e0-0e0e0e0e0e0e";
  const stateWith = (workType: "implementation" | "test", awaiting: boolean) =>
    ({
      targetTasks: [
        { targetTaskId: escalated, workType },
        { targetTaskId: other, workType: "implementation" },
      ],
      ...(awaiting ? { awaitingDecision: { source: { targetTaskId: escalated } } } : {}),
    }) as unknown as DemandAggregateState;
  const replacing = (targetTaskId: string) =>
    ({ kind: "replacement", replacesTargetTaskId: targetTaskId }) as never;
  const awaiting = stateWith("implementation", true);
  deepEqual(deriveEscalationPlanningBlockers(awaiting, replacing(escalated), undefined), [
    "awaiting-decision",
  ]);
  deepEqual(deriveEscalationPlanningBlockers(awaiting, null, [other, escalated]), [
    "awaiting-decision",
  ]);
  deepEqual(deriveEscalationPlanningBlockers(awaiting, replacing(other), [other]), []);
  deepEqual(deriveEscalationPlanningBlockers(awaiting, null, undefined), []);
  deepEqual(
    deriveEscalationPlanningBlockers(stateWith("implementation", false), replacing(escalated), [
      escalated,
    ]),
    [],
  );
  deepEqual(
    deriveEscalationPlanningBlockers(stateWith("test", true), replacing(escalated), [escalated]),
    [],
  );
});

test("替换合同（1.4.11 B4）：没点名的步骤按记录摘要加条目逐字不动，点名的可以改，换了次序也对得上", () => {
  const step = (stepId: string, itemId: string, then: string, recordDigest: string = RECORD) => ({
    stepId,
    given: "given",
    when: "when",
    then,
    requirementRef: { recordDigest, itemId },
  });
  const previous = [
    step("ts-1", "ac-1", "A"),
    step("ts-2", "ac-2", "B"),
    step("ts-3", "ac-3", "C"),
  ];
  // 点名的 ts-2 改了，其余逐字：通过；次序换了也按条目对上。
  deepEqual(
    deriveContractReplacementStepBlockers(
      previous,
      [step("ts-1", "ac-3", "C"), step("ts-2", "ac-1", "A"), step("ts-3", "ac-2", "B'")],
      ["ts-2"],
    ),
    [],
  );
  // 点名的步骤不必改：问题也可能在合同的别的成员里。
  deepEqual(deriveContractReplacementStepBlockers(previous, previous, ["ts-2"]), []);
  // 没点名的 ts-1 改了措辞、ts-3 没了：各报一条，点的是旧合同里的步骤标识。
  deepEqual(
    deriveContractReplacementStepBlockers(
      previous,
      [step("ts-1", "ac-1", "A'"), step("ts-2", "ac-2", "B")],
      ["ts-2"],
    ),
    ["contract-step-changed:ts-1", "contract-step-changed:ts-3"],
  );
  // 并入 supplement 包的 Demand 里两个包各有 ac-1：按记录摘要分开，换了包的那一步不算同一步。
  const withSupplement = [step("ts-1", "ac-1", "A"), step("ts-2", "ac-1", "S", OTHER)];
  deepEqual(
    deriveContractReplacementStepBlockers(
      withSupplement,
      [step("ts-1", "ac-1", "S", OTHER), step("ts-2", "ac-1", "A")],
      [],
    ),
    [],
  );
  deepEqual(
    deriveContractReplacementStepBlockers(
      withSupplement,
      [step("ts-1", "ac-1", "A"), step("ts-2", "ac-1", "A", OTHER)],
      ["ts-1"],
    ),
    ["contract-step-changed:ts-2"],
  );
});
