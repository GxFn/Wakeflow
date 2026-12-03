import { equal } from "node:assert/strict";
import { test } from "node:test";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  deriveStepViews,
  deriveUnionVerdict,
  testCriterionKey,
} from "../../../src/governance/result/test-step-view.js";
import { demandTestStepViews } from "../../../src/governance/demand/demand-test-step-views.js";
import type { AuditedDemandTargetResultHistory } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import type { TestTargetResult } from "../../../src/governance/result/target-result.js";
import type { TestTargetResultStep } from "../../../src/governance/result/test-target-result-report.js";
import type { TestContractStep } from "../../../src/governance/tasking/task-package.js";

/**
 * 测试结果的逐步视图与并集判定（D6）：范围外步骤沿用同目标更早尝试或 retest 链里引用同一需求条目的步骤的
 * 通过记录，并集判定按合同全集。1.4.8 把推导从结果评审能力切片挪到治理层，这个用例随它从
 * `tests/capabilities/result-review/decide.test.ts` 挪过来，断言不变。级别 0（纯逻辑）。
 */

const EVIDENCE_ID = "evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DIGEST = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const TARGET_A =
  "target-task_99999999-9999-4999-8999-999999999999" as WakeflowDurableId<"target-task">;
const TARGET_B =
  "target-task_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as WakeflowDurableId<"target-task">;

function criterion(itemId: string): string {
  return testCriterionKey({ recordDigest: DIGEST, itemId });
}

function contractStep(stepId: string, then: string): TestContractStep {
  return {
    stepId,
    given: "given",
    when: "when",
    then,
    requirementRef: {
      recordDigest: DIGEST,
      sectionAnchor: "acceptance-criteria",
      itemId: `ac-${stepId.slice("ts-".length)}`,
    },
  };
}

function step(
  stepId: string,
  verdict: TestTargetResultStep["verdict"],
  classification?: TestTargetResultStep["failure"] extends infer F
    ? F extends { readonly classification: infer C }
      ? C
      : never
    : never,
): TestTargetResultStep {
  const evidence = {
    ref: `artifacts/managed-evidence/${EVIDENCE_ID}/payload/content` as never,
    digest: DIGEST,
  };
  return classification === undefined
    ? { stepId, observed: `${stepId} observed`, evidence, verdict }
    : {
        stepId,
        observed: `${stepId} observed`,
        evidence,
        verdict,
        failure: { classification, likelyOwner: "test", recommendedAction: "retry" },
      };
}

test("逐步视图：范围外步骤沿用同目标更早尝试或 retest 链里引用同一需求条目的步骤的通过记录；并集判定按合同全集", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  const priorAttempt = {
    targetTaskId: TARGET_A,
    attemptOrdinal: 1,
    steps: [
      step("ts-1", "pass"),
      step("ts-2", "fail", "flaky"),
      step("ts-3", "fail", "product-defect"),
    ],
    criterionKeyByStepId: new Map([
      ["ts-1", criterion("ac-1")],
      ["ts-2", criterion("ac-2")],
      ["ts-3", criterion("ac-3")],
    ]),
  };
  const retested = {
    targetTaskId: TARGET_B,
    attemptOrdinal: 1,
    steps: [step("ts-7", "pass")],
    // 复测合同的 ts-7 引用与上一代 ts-3 相同的验收条目；措辞可以不同。
    criterionKeyByStepId: new Map([["ts-7", criterion("ac-3")]]),
  };
  const views = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [priorAttempt],
    [retested],
  );
  equal(views.length, 3);
  equal(views[0]?.observed, null);
  equal(views[0]?.baseline?.attemptOrdinal, 1);
  equal(views[0]?.baseline?.targetTaskId, TARGET_A);
  equal(views[1]?.verdict, "pass");
  equal(views[1]?.baseline, null);
  equal(views[2]?.baseline?.targetTaskId, TARGET_B);
  equal(views[2]?.expected, "C");
  equal(deriveUnionVerdict(views), "pass");
  const missing = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [],
    [],
  );
  equal(deriveUnionVerdict(missing), "cannot-conclude");
  const failing = deriveStepViews(
    contract,
    {
      steps: [
        step("ts-1", "pass"),
        step("ts-2", "fail", "harness-defect"),
        step("ts-3", "blocked", "environment"),
      ],
      stepIds: null,
    },
    [],
    [],
  );
  equal(deriveUnionVerdict(failing), "fail");
  equal(deriveUnionVerdict(failing.filter((view) => view.stepId !== "ts-2")), "blocked");
});

test("前代的基线按记录摘要加条目找（1.4.11 B4）：另一个包里同号的条目不是同一条验收标准", () => {
  const OTHER_DIGEST = parseSha256Digest(`sha256:${"2".repeat(64)}`);
  const contract = [contractStep("ts-1", "A")];
  const otherPackage = {
    targetTaskId: TARGET_B,
    attemptOrdinal: 1,
    steps: [step("ts-1", "pass")],
    criterionKeyByStepId: new Map([
      ["ts-1", testCriterionKey({ recordDigest: OTHER_DIGEST, itemId: "ac-1" })],
    ]),
  };
  const views = deriveStepViews(contract, { steps: [], stepIds: [] }, [], [otherPackage]);
  equal(views[0]?.baseline, null);
  equal(deriveUnionVerdict(views), "cannot-conclude");
  const samePackage = {
    ...otherPackage,
    criterionKeyByStepId: new Map([["ts-1", criterion("ac-1")]]),
  };
  equal(
    deriveStepViews(contract, { steps: [], stepIds: [] }, [], [samePackage])[0]?.baseline
      ?.targetTaskId,
    TARGET_B,
  );
});

test("基线只往回看一代（1.4.11 B4，登记 H24 ④）：第二代沿用第一代的通过，第三代只看第二代，第二代自己沿用的那一条传不到第三代", () => {
  const TARGET_C =
    "target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc" as WakeflowDurableId<"target-task">;
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const generation = (
    targetTaskId: WakeflowDurableId<"target-task">,
    retests: WakeflowDurableId<"target-task"> | null,
    steps: readonly TestTargetResultStep[],
  ) => ({
    taskPackage: {
      taskPackageId: `package-${targetTaskId}`,
      targetTaskId,
      workType: "test",
      testContract: { steps: contract },
      lineage:
        retests === null
          ? null
          : {
              kind: "contract-replacement",
              retestsTargetTaskId: retests,
              escalationEventId: "e",
              decisionEventId: "d",
            },
    },
    result: {
      workType: "test",
      targetTaskId,
      taskPackage: { taskPackageId: `package-${targetTaskId}` },
      testExecution: { ordinal: 1, stepIds: null },
      report: { steps },
    },
  });
  // 第一代两步都过；第二代、第三代的报告都只记了 ts-2（needs-review 的报告可以漏报）。
  const generations = [
    generation(TARGET_A, null, [step("ts-1", "pass"), step("ts-2", "pass")]),
    generation(TARGET_B, TARGET_A, [step("ts-2", "pass")]),
    generation(TARGET_C, TARGET_B, [step("ts-2", "pass")]),
  ];
  const history = {
    taskPackages: generations.map(({ taskPackage }) => ({ taskPackage })),
    targetResults: generations.map(({ result }) => ({ result })),
  } as unknown as AuditedDemandTargetResultHistory;
  const viewsOf = (index: number) => {
    const entry = generations[index];
    if (entry === undefined) throw new Error("Expected a generation.");
    return demandTestStepViews(
      history,
      entry.taskPackage as never,
      entry.result as unknown as TestTargetResult,
    ).steps;
  };
  const second = viewsOf(1);
  equal(second[0]?.baseline?.targetTaskId, TARGET_A);
  equal(deriveUnionVerdict(second), "pass");
  const third = viewsOf(2);
  equal(third[0]?.baseline, null);
  equal(deriveUnionVerdict(third), "cannot-conclude");
});
