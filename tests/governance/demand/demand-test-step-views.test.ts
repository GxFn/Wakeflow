import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  demandTestCarriedSources,
  demandTestStepViews,
} from "../../../src/governance/demand/demand-test-step-views.js";
import type { AuditedDemandTargetResultHistory } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import type { TestTargetResult } from "../../../src/governance/result/target-result.js";
import {
  deriveUnionVerdict,
  testAttemptWorkSet,
} from "../../../src/governance/result/test-step-view.js";
import type { TestTargetResultStep } from "../../../src/governance/result/test-target-result-report.js";
import type { TestTaskPackage } from "../../../src/governance/tasking/task-package.js";

/**
 * 谱系沿用（1.4.12 E1，登记 H29）：前一代的有效通过只沿用到没变的链接上——实现基线相等（被测的产品没变）、环境与
 * 设置策略相等、同一条验收标准的那一步逐字没变——并且一代代传下去，来源是最初观察到通过的那份结果；工作集在今天
 * 的两条路上都不为空。审计历史是按需拼的最小值（只有这些读者读的成员）。级别 0（纯逻辑）。
 */

const DIGEST = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const EVIDENCE = {
  ref: "artifacts/managed-evidence/evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/payload/content",
  digest: DIGEST,
};
const TARGETS = ["a", "b", "c"].map(
  (letter) =>
    `target-task_${letter.repeat(8)}-${letter.repeat(4)}-4${letter.repeat(3)}-8${letter.repeat(3)}-${letter.repeat(12)}` as WakeflowDurableId<"target-task">,
);

interface GenerationSpec {
  readonly thens?: readonly [string, string];
  readonly lineage?: number;
  /** 被测落地的已接受结果：缺陷修复之后的返工换成另一份。 */
  readonly acceptedResult?: string;
  readonly environmentMember?: string;
  readonly setupPolicy?: string;
  readonly steps: readonly TestTargetResultStep[];
}

function pass(stepId: string): TestTargetResultStep {
  return { stepId, observed: `${stepId} observed`, evidence: EVIDENCE as never, verdict: "pass" };
}

function harnessFailure(stepId: string): TestTargetResultStep {
  return {
    ...pass(stepId),
    verdict: "fail",
    failure: { classification: "harness-defect", likelyOwner: "test", recommendedAction: "fix" },
  };
}

function generation(index: number, spec: GenerationSpec) {
  const targetTaskId = TARGETS[index] as WakeflowDurableId<"target-task">;
  const taskPackageId = `task-package-${index}`;
  const lineageTarget = spec.lineage === undefined ? null : TARGETS[spec.lineage];
  const thens = spec.thens ?? ["A", "B"];
  const taskPackage = {
    taskPackageId,
    targetTaskId,
    workType: "test",
    testContract: {
      steps: thens.map((then, position) => ({
        stepId: `ts-${position + 1}`,
        given: "given",
        when: "when",
        then,
        requirementRef: {
          recordDigest: DIGEST,
          sectionAnchor: "acceptance-criteria",
          itemId: `ac-${position + 1}`,
        },
      })),
      environment: { recordDigest: DIGEST, memberRef: spec.environmentMember ?? "landing.md" },
      setupPolicy: spec.setupPolicy ?? "reuse-existing",
    },
    implementationBaselines: [
      { targetTaskId: "target-task-impl", targetResultId: spec.acceptedResult ?? "result-1" },
    ],
    lineage:
      lineageTarget === null || lineageTarget === undefined
        ? null
        : {
            kind: "contract-replacement",
            retestsTargetTaskId: lineageTarget,
            escalationEventId: "e",
            decisionEventId: "d",
          },
  } as unknown as TestTaskPackage;
  const result = {
    workType: "test",
    targetResultId: `result-${index}`,
    targetTaskId,
    taskPackage: { taskPackageId },
    testExecution: { ordinal: 1, stepIds: null },
    report: { steps: spec.steps },
  } as unknown as TestTargetResult;
  return { taskPackage, result };
}

function historyOf(
  generations: readonly ReturnType<typeof generation>[],
): AuditedDemandTargetResultHistory {
  return {
    taskPackages: generations.map(({ taskPackage }) => ({ taskPackage })),
    targetResults: generations.map(({ result }) => ({ result })),
  } as unknown as AuditedDemandTargetResultHistory;
}

function viewsOf(generations: readonly ReturnType<typeof generation>[], index: number) {
  const entry = generations[index];
  if (entry === undefined) throw new Error("Expected a generation.");
  return demandTestStepViews(historyOf(generations), entry.taskPackage, entry.result);
}

test("沿用一代代传下去（1.4.12 E1，翻过 1.4.11 B4 只看一代的那一条）：两次换合同都没点名的 ts-1 在第三代沿用，来源仍是第一代那份结果", () => {
  // 第一代 ts-1 过、ts-2 写错；第二代换了 ts-2 的措辞，还是写错；第三代再换，ts-2 过。三代都只有 ts-2 的记录在后两代。
  const generations = [
    generation(0, { steps: [pass("ts-1"), harnessFailure("ts-2")] }),
    generation(1, { lineage: 0, thens: ["A", "B2"], steps: [harnessFailure("ts-2")] }),
    generation(2, { lineage: 1, thens: ["A", "B3"], steps: [pass("ts-2")] }),
  ];
  const second = viewsOf(generations, 1);
  equal(second.steps[0]?.baseline?.targetTaskId, TARGETS[0]);
  deepEqual(second.workSet, ["ts-2"]);
  const third = viewsOf(generations, 2);
  equal(third.steps[0]?.verdict, null);
  equal(third.steps[0]?.baseline?.targetTaskId, TARGETS[0]);
  equal(third.steps[0]?.baseline?.attemptOrdinal, 1);
  equal(third.steps[0]?.baseline?.observed, "ts-1 observed");
  equal(deriveUnionVerdict(third.steps), "pass");
  // 第三代首次尝试的工作集只剩 ts-2。
  deepEqual(third.workSet, ["ts-2"]);
});

test("链接变了什么都不沿用（决定 2）：产品变了、环境变了、设置策略变了；步骤的措辞变了只挡住那一步", () => {
  const first = generation(0, { steps: [pass("ts-1"), pass("ts-2")] });
  const cases: readonly [string, GenerationSpec, readonly (string | null)[]][] = [
    ["product", { acceptedResult: "result-reworked", steps: [] }, [null, null]],
    ["environment", { environmentMember: "other-landing.md", steps: [] }, [null, null]],
    ["setup policy", { setupPolicy: "fresh-once", steps: [] }, [null, null]],
    ["step text", { thens: ["A", "B changed"], steps: [] }, [TARGETS[0] ?? null, null]],
    ["nothing", { steps: [] }, [TARGETS[0] ?? null, TARGETS[0] ?? null]],
  ];
  for (const [label, spec, expected] of cases) {
    const generations = [first, generation(1, { lineage: 0, ...spec })];
    const views = viewsOf(generations, 1);
    deepEqual(
      views.steps.map((view) => view.baseline?.targetTaskId ?? null),
      expected,
      label,
    );
    equal(
      deriveUnionVerdict(views.steps),
      expected.every((entry) => entry !== null) ? "pass" : "cannot-conclude",
      label,
    );
  }
});

test("沿用读前一代最近一份有效结果（1.4.12 E1b）：第 1 次两步都失败、第 2 次重跑 ts-1 过了，新一代沿用的来源是第 2 次", () => {
  const first = generation(0, {
    steps: [
      {
        ...pass("ts-1"),
        verdict: "fail",
        failure: { classification: "flaky", likelyOwner: "test", recommendedAction: "rerun" },
      },
      harnessFailure("ts-2"),
    ],
  });
  const rerun = {
    ...first,
    result: {
      ...first.result,
      targetResultId: "result-0-attempt-2",
      testExecution: { ordinal: 2, stepIds: ["ts-1", "ts-2"] },
      report: { steps: [pass("ts-1"), harnessFailure("ts-2")] },
    } as unknown as TestTargetResult,
  };
  const replacement = generation(1, { lineage: 0, thens: ["A", "B changed"], steps: [] });
  const carried = demandTestCarriedSources(
    historyOf([first, rerun, replacement]),
    replacement.taskPackage,
  );
  deepEqual([...carried.keys()], ["ts-1"]);
  equal(carried.get("ts-1")?.attemptOrdinal, 2);
  equal(carried.get("ts-1")?.targetTaskId, TARGETS[0]);
});

test("链环里一环变了，后面的代际就接不上更早的通过；前一代自己是失败时这一步不沿用（决定 2 的第四条）", () => {
  const generations = [
    generation(0, { steps: [pass("ts-1"), pass("ts-2")] }),
    // 第二代改了 ts-1 的措辞、没跑它；第三代改回第一代的措辞：3 与 2 不同，接不上第一代。
    generation(1, { lineage: 0, thens: ["A changed", "B"], steps: [harnessFailure("ts-1")] }),
    generation(2, { lineage: 1, steps: [] }),
  ];
  const third = viewsOf(generations, 2).steps;
  equal(third[0]?.baseline, null);
  equal(third[1]?.baseline?.targetTaskId, TARGETS[0]);
});

test("工作集在今天的两条路上都不为空（决定 5）：替换合同点名的失败步骤不沿用；产品缺陷修复换掉了基线，整份合同", () => {
  const failed = generation(0, { steps: [pass("ts-1"), harnessFailure("ts-2")] });
  // 替换：点名的 ts-2 可以改也可以不改，它在被换掉的那一代是失败，不沿用。
  for (const thens of [
    ["A", "B changed"],
    ["A", "B"],
  ] as const) {
    const replacement = generation(1, { lineage: 0, thens, steps: [] });
    const generations = [failed, replacement];
    const carried = demandTestCarriedSources(historyOf(generations), replacement.taskPackage);
    deepEqual([...carried.keys()], ["ts-1"]);
    deepEqual(testAttemptWorkSet(replacement.taskPackage.testContract.steps, null, carried), [
      "ts-2",
    ]);
  }
  // 修复之后的复测：基线不同，什么都不沿用，工作集是整份合同。
  const retest = generation(1, { lineage: 0, acceptedResult: "result-reworked", steps: [] });
  const carried = demandTestCarriedSources(historyOf([failed, retest]), retest.taskPackage);
  equal(carried.size, 0);
  equal(testAttemptWorkSet(retest.taskPackage.testContract.steps, null, carried), null);
});
