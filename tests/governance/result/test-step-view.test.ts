import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  deriveStepViews,
  deriveUnionVerdict,
  type StepBaselineView,
  testAttemptWorkSet,
  undecidedStepIds,
  unchangedStepIn,
} from "../../../src/governance/result/test-step-view.js";
import type { TestTargetResultStep } from "../../../src/governance/result/test-target-result-report.js";
import type { TestContractStep } from "../../../src/governance/tasking/task-package.js";

/**
 * 测试结果的逐步视图与并集判定（D6），一步的三种状态与一次尝试的工作集（1.4.12 E1）：本次尝试的记录优先，否则同
 * 目标更早尝试里最近的那条记录，否则谱系沿用的来源；“步骤没变”是替换合同的守卫与沿用共用的比较。谱系的链接与
 * 一代代沿用在 `tests/governance/demand/demand-test-step-views.test.ts`。级别 0（纯逻辑）。
 */

const EVIDENCE_ID = "evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DIGEST = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const TARGET_A =
  "target-task_99999999-9999-4999-8999-999999999999" as WakeflowDurableId<"target-task">;
const TARGET_B =
  "target-task_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa" as WakeflowDurableId<"target-task">;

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

function source(targetTaskId: WakeflowDurableId<"target-task">): StepBaselineView {
  return {
    attemptOrdinal: 1,
    targetTaskId,
    observed: "carried observed",
    evidence: { ref: "artifacts/managed-evidence/x/payload/content", digest: DIGEST },
  };
}

test("逐步视图：没有记录的步骤取同目标更早尝试的通过记录，否则取谱系沿用的来源；并集判定按合同全集", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  const priorAttempt = {
    targetTaskId: TARGET_A,
    attemptOrdinal: 1,
    steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky")],
  };
  const views = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [priorAttempt],
    new Map([["ts-3", source(TARGET_B)]]),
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
  deepEqual(undecidedStepIds(views), []);
  const missing = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [],
    new Map(),
  );
  equal(deriveUnionVerdict(missing), "cannot-conclude");
  deepEqual(undecidedStepIds(missing), ["ts-1", "ts-3"]);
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
    new Map(),
  );
  equal(deriveUnionVerdict(failing), "fail");
  equal(deriveUnionVerdict(failing.filter((view) => view.stepId !== "ts-2")), "blocked");
});

test("同目标更早的尝试以最近一份记录为准（1.4.12 E1）：第 1 次失败、第 2 次漏报是未决；更早的通过不越过更近的失败，也不让谱系的来源越过", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const attempt = (ordinal: number, steps: readonly TestTargetResultStep[]) => ({
    targetTaskId: TARGET_A,
    attemptOrdinal: ordinal,
    steps,
  });
  const failedThenOmitted = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass")], stepIds: ["ts-1", "ts-2"] },
    [attempt(1, [step("ts-1", "fail", "flaky"), step("ts-2", "fail", "flaky")])],
    new Map([["ts-2", source(TARGET_B)]]),
  );
  equal(failedThenOmitted[1]?.verdict, null);
  equal(failedThenOmitted[1]?.baseline, null);
  deepEqual(undecidedStepIds(failedThenOmitted), ["ts-2"]);
  equal(deriveUnionVerdict(failedThenOmitted), "cannot-conclude");
  // 第 1 次通过、第 2 次失败、第 3 次漏报：读的是第 2 次（今天之前跳过失败、落到第 1 次的通过）。
  const passFailOmitted = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass")], stepIds: ["ts-1", "ts-2"] },
    [attempt(1, [step("ts-2", "pass")]), attempt(2, [step("ts-2", "fail", "missing-evidence")])],
    new Map(),
  );
  deepEqual(undecidedStepIds(passFailOmitted), ["ts-2"]);
  // 最近一份记了它的是通过：有效通过，来源是那一次。
  const failPassOmitted = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass")], stepIds: ["ts-1"] },
    [attempt(2, [step("ts-2", "pass")]), attempt(1, [step("ts-2", "fail", "flaky")])],
    new Map(),
  );
  equal(failPassOmitted[1]?.baseline?.attemptOrdinal, 2);
  equal(deriveUnionVerdict(failPassOmitted), "pass");
});

test("谱系沿用的那一步本次自己有记录（1.4.12 E1b）：记录为准，沿用的通过不盖过它", () => {
  const views = deriveStepViews(
    [contractStep("ts-1", "A"), contractStep("ts-2", "B")],
    { steps: [step("ts-1", "fail", "flaky"), step("ts-2", "pass")], stepIds: null },
    [],
    new Map([["ts-1", source(TARGET_B)]]),
  );
  equal(views[0]?.verdict, "fail");
  equal(views[0]?.baseline, null);
  equal(deriveUnionVerdict(views), "fail");
});

test("步骤没变（1.4.12 E1）：同一条验收标准（记录摘要加条目），given/when/then 逐字相同；守卫与沿用共用", () => {
  const OTHER_DIGEST = parseSha256Digest(`sha256:${"2".repeat(64)}`);
  const second = contractStep("ts-2", "B");
  const previous = [contractStep("ts-1", "A"), second];
  // 换了次序、换了编号也按条目对得上。
  const reordered = { ...contractStep("ts-1", "B"), requirementRef: second.requirementRef };
  equal(unchangedStepIn([reordered], second), reordered);
  equal(unchangedStepIn(previous, contractStep("ts-2", "B changed")), null);
  equal(unchangedStepIn(previous, { ...contractStep("ts-2", "B"), given: "other given" }), null);
  // 另一个包里同号的条目不是同一条验收标准。
  const otherPackage = {
    ...contractStep("ts-2", "B"),
    requirementRef: {
      recordDigest: OTHER_DIGEST,
      sectionAnchor: "acceptance-criteria",
      itemId: "ac-2",
    },
  };
  equal(unchangedStepIn(previous, otherPackage), null);
});

test("一次尝试的工作集（1.4.12 E1）：带决定范围的就是那份范围，否则是谱系没沿用的步骤；是整份合同时为 null", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  // 第一代的首次尝试：什么都不沿用，整份合同。
  equal(testAttemptWorkSet(contract, null, new Set()), null);
  // 谱系沿用了两步的首次尝试：只剩没沿用的那一步。
  deepEqual(testAttemptWorkSet(contract, null, new Set(["ts-1", "ts-3"])), ["ts-2"]);
  // 重跑：决定的范围，与沿用无关；范围点了每一步时是整份合同。
  deepEqual(testAttemptWorkSet(contract, ["ts-3"], new Set(["ts-3"])), ["ts-3"]);
  equal(testAttemptWorkSet(contract, ["ts-3", "ts-1", "ts-2"], new Set()), null);
});
