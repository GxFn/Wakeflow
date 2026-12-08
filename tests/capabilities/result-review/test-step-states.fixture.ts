import { CONTINUE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import type { TestReviewDecisionRequest } from "../../../src/capabilities/result-review/contract.js";
import { TEST_REVIEW_DECISION_TOOL } from "../../../src/capabilities/result-review/tool.js";
import type { WakeflowTargetResultReviewInspectionResultV1 as TargetResultReviewInspectionResult } from "../../../src/contracts/generated/entrypoints/wakeflow-target-result-review-inspection-result.generated.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  type DeliveryWindowRoute,
  landFixturePrompt,
  loadFixtureDeliveryEnvelope,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
  registerFixtureWindowRoute,
  withFixtureDemandRoot,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import type { TestDeliveryWorkspaceFixture } from "../../governance/delivery/test-delivery-workspace.fixture.js";
import { FIXTURE_REQUIREMENT_MARKDOWN } from "../../governance/ledger/requirement-package.fixture.js";
import {
  currentFixtureStreamRevision,
  inspectFixtureReview,
  landFixtureTargetCompletion,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import {
  fixtureTestDecisionRequest,
  importFixtureTestResult,
  type TestStepContent,
} from "../../governance/review/controller-test-review-decision-service.fixture.js";
import {
  cleanupTestTaskPlanningWorkspaceFixture,
  createTestTaskPlanningWorkspaceFixture,
  planFixtureTestTask,
} from "../../governance/tasking/test-task-planning.fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { at, decisionOptions } from "./service.fixture.js";

/**
 * 一步的三种状态（1.4.12 E1）的能力测试共用的几步，每份记录都由它真实的写入者写（hook 记录经观察器夹具）：
 * 一次投递（时刻都在给的那一小时里）、一次尝试、点名步骤的 `escalate{harness-defect}`、使用者选换合同、规划替换
 * 合同，以及三步合同的测试投递工作区（停下的规则要有没开始的步骤）。
 */

type TestContract = TestDeliveryWorkspaceFixture["testTaskRequest"]["taskPackage"]["testContract"];
type HarnessStepIds = NonNullable<NonNullable<TestReviewDecisionRequest["escalation"]>["stepIds"]>;

/** 第 `sequence` 份决定的标识：一个 Demand 里各不相同。 */
export function decideTest(
  request: Readonly<TestReviewDecisionRequest>,
  time: string,
  sequence: number,
) {
  return TEST_REVIEW_DECISION_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    request,
    decisionOptions(at(time), `00000000-0000-4000-8000-${sequence.toString(16).padStart(12, "0")}`),
  );
}

/** 准备、目标会话落地、记结局，时刻是 `hour` 点整之后的 0、1、2 秒。 */
export async function deliverAt(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  targetTaskId: string,
  route: Readonly<DeliveryWindowRoute>,
  hour: string,
) {
  const prepared = await prepareFixtureDelivery(
    { workspacePath: fixture.workspacePath, demandId: fixture.demandId, targetTaskId },
    {
      expectedStreamRevision: await currentFixtureStreamRevision(fixture),
      idempotencyKey: `states-prepare-${hour}`,
    },
    { clock: () => at(`${hour}:00:00`), durability: "none" },
  );
  const landed = await landFixturePrompt(
    fixture,
    route,
    prepared.permit.prompt,
    at(`${hour}:00:01`),
  );
  const recorded = await recordFixtureDeliveryOutcome(
    fixture,
    prepared,
    { idempotencyKey: `states-outcome-${hour}`, observedAt: at(`${hour}:00:02`) },
    { clock: () => at(`${hour}:00:02`), durability: "none" },
  );
  const envelope = await loadFixtureDeliveryEnvelope(fixture, prepared.delivery.deliveryId);
  return { prepared, landed, recorded, envelope };
}

/** 一次测试尝试：投递，导入逐步记录，测试会话的 Stop 记录，检查评审单元（`hour` 点的 1、2、3 分）。 */
export async function attemptRound(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  hour: string,
  steps: readonly TestStepContent[],
  outcome: "completed" | "blocked" | "needs-review" = "completed",
) {
  const delivered = await deliverAt(fixture, fixture.testTargetTaskId, fixture.testRoute, hour);
  const imported = await importFixtureTestResult(fixture, delivered, {
    idempotencyKey: `states-import-${hour}`,
    reportedAt: at(`${hour}:01:00`),
    steps,
    outcome,
  });
  await landFixtureTargetCompletion(fixture, fixture.testRoute, at(`${hour}:02:00`));
  const inspection = await inspectFixtureReview(fixture, fixture.testTargetTaskId, {
    clock: () => at(`${hour}:03:00`),
  });
  return { delivered, imported, inspection };
}

export const RERUN_JUDGMENT = {
  decision: "request-another-attempt",
  assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
  independentChecks: [
    {
      checkId: "controller-rerun-check",
      method: "Read every step's record against the contract.",
      outcome: "inconclusive",
      observation: "The steps named here are not a valid pass yet.",
    },
  ],
} as const satisfies Pick<
  TestReviewDecisionRequest,
  "decision" | "assessment" | "independentChecks"
>;

/** 点名步骤的 `escalate{harness-defect}`：选项由 Wakeflow 写。 */
export async function escalateHarness(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  inspection: Readonly<TargetResultReviewInspectionResult>,
  stepIds: HarnessStepIds,
  time: string,
  sequence: number,
) {
  return decideTest(
    {
      ...fixtureTestDecisionRequest(
        fixture,
        inspection,
        await currentFixtureStreamRevision(fixture),
        `states-escalate-${sequence}`,
      ),
      decision: "escalate",
      assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
      independentChecks: [
        {
          checkId: "controller-harness-check",
          method: "Read the named steps against the acceptance criteria.",
          outcome: "failed",
          observation: "As written, these steps cannot reach a conclusion.",
        },
      ],
      escalation: {
        classification: "harness-defect",
        stepIds,
        userDecision: {
          issue: "The named steps cannot reach a conclusion as written.",
          requirementRefs: [],
          evidence: [],
          recommendation: "Replace the contract: change only the named steps.",
        },
      },
    },
    time,
    sequence,
  );
}

/** 使用者选了换合同：经续接的预览与应用记下回答。 */
export async function answerReplace(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  const request = {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
    action: "record-decision" as const,
    decision: { text: "Replace it.", chosenOption: "replace-test-contract" },
  };
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready continuation preview.");
  }
  const recorded = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (recorded.kind !== "WakeflowDemandContinuationMutation") {
    throw new Error("Expected a continuation mutation.");
  }
  return recorded;
}

/** 合同里第 `index` 步换一个字段的措辞（点名的步骤可以改）。 */
export function reworded(
  contract: TestContract,
  index: number,
  field: "given" | "then",
  text: string,
): TestContract {
  return {
    ...contract,
    steps: contract.steps.map((step, position) =>
      position === index ? { ...step, [field]: text } : step,
    ) as unknown as TestContract["steps"],
  };
}

/** 规划替换合同（复测谱系指向被换掉的这一代），交回下一代的夹具。 */
export async function planReplacement(
  fixture: Readonly<TestDeliveryWorkspaceFixture>,
  testContract: TestContract,
  key: string,
): Promise<Readonly<TestDeliveryWorkspaceFixture>> {
  const planned = await planFixtureTestTask(fixture, await currentFixtureStreamRevision(fixture), {
    idempotencyKey: key,
    taskPackage: {
      lineage: { kind: "retest", retestsTargetTaskId: fixture.testTargetTaskId },
      testContract,
    },
  });
  return {
    ...fixture,
    testTargetTaskId: planned.targetTask.targetTaskId,
    testTaskPackageId: planned.targetTask.taskPackageId,
    testTaskRequest: {
      ...fixture.testTaskRequest,
      taskPackage: { ...fixture.testTaskRequest.taskPackage, testContract },
    },
  };
}

export function history(fixture: Readonly<TestDeliveryWorkspaceFixture>) {
  return withFixtureDemandRoot(fixture, (root) =>
    new DemandEventSourcingRepository(root).auditTargetResultHistory(),
  );
}

/**
 * 三步合同的测试投递工作区：需求多一条验收标准 AC-3（一份合同里两步不能对同一条），第三步对它，换一组输入。
 */
export async function createThreeStepTestFixture(
  maxAttempts: number,
): Promise<Readonly<TestDeliveryWorkspaceFixture>> {
  const planning = await createTestTaskPlanningWorkspaceFixture({
    maxAttempts,
    requirementMarkdown: FIXTURE_REQUIREMENT_MARKDOWN.replace(
      /^- AC-2.*$/mu,
      (line) => `${line}\n- AC-3 第二组输入同样被记录。`,
    ),
  });
  try {
    const taskPackage = planning.testTaskRequest.taskPackage;
    const [first, second] = taskPackage.testContract.steps;
    if (first === undefined || second === undefined) throw new Error("Expected two steps.");
    const third = {
      ...second,
      when: "按需求记录第二组输入、输出与日志",
      requirementRef: { ...second.requirementRef, itemId: "ac-3" },
    };
    const steps = [first, second, third];
    const testTaskRequest = {
      ...planning.testTaskRequest,
      taskPackage: {
        ...taskPackage,
        testContract: { ...taskPackage.testContract, steps } as unknown as TestContract,
      },
    };
    const fixture = { ...planning, testTaskRequest, testStepIds: ["ts-1", "ts-2", "ts-3"] };
    const planned = await planFixtureTestTask(fixture, 7);
    const testRoute = await registerFixtureWindowRoute(fixture, planned.targetTask.windowId, {
      value: "codex-host-thread:test-step-states",
      uuid: "a5a5a5a5-a5a5-45a5-85a5-a5a5a5a5a5a5",
      observedAt: parseUtcInstant("2026-08-29T12:30:00.000Z"),
      registeredAt: parseUtcInstant("2026-08-29T12:29:00.000Z"),
    });
    return {
      ...fixture,
      testTargetTaskId: planned.targetTask.targetTaskId,
      testTaskPackageId: planned.targetTask.taskPackageId,
      testRoute,
    };
  } catch (error: unknown) {
    await cleanupTestTaskPlanningWorkspaceFixture(planning);
    throw error;
  }
}
