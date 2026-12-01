import { equal } from "node:assert/strict";
import { test } from "node:test";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  deriveStepViews,
  deriveUnionVerdict,
} from "../../../src/governance/result/test-step-view.js";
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
    itemIdByStepId: new Map([
      ["ts-1", "ac-1"],
      ["ts-2", "ac-2"],
      ["ts-3", "ac-3"],
    ]),
  };
  const retested = {
    targetTaskId: TARGET_B,
    attemptOrdinal: 1,
    steps: [step("ts-7", "pass")],
    // 复测合同的 ts-7 引用与上一代 ts-3 相同的验收条目；措辞可以不同。
    itemIdByStepId: new Map([["ts-7", "ac-3"]]),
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
