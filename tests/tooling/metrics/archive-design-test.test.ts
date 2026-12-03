/**
 * 级别 0（纯逻辑，放在 tests/tooling 下是因为被测的是维护者工具）：`wf metrics demands` 的 Test 半边与 Design/Test 设计
 * 第 7 节的两项（`archive-design-test.ts`）。
 *
 * 输入是内存里的升级过的事件与一份判断的"需要你看的"清单，不读文件。钉住：一个测试目标第一次尝试失败（一步
 * flaky）、要求再来一次、第二次通过——两次尝试、一次再来、逐步判定的计数、落地到导入与导入到测试评审的时长；
 * 一个产品缺陷之后的重测目标；一个使用者选了换合同之后的替换合同与每个 Demand 换过几次合同（1.4.11 B4）；实现结果
 * 的评审时间对报告里的提交数与提交证据观察到的路径数与补丁字节；"提交没有
 * 观察到"的报告数与观察到的数、超过导入上限的项；按 `ac-N` 开头的检查怎么数；汇总按运行时词汇列出零。
 */
import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  designTestAggregateOf,
  designTestOf,
  keyedChecksOf,
} from "../../../tooling/metrics/archive-design-test.js";
import type { TimedEvent } from "../../../tooling/metrics/archive-reading.js";
import type { RuntimeEvent, RuntimeJudgment } from "../../../tooling/metrics/archive-runtime.js";
import { walkStream } from "../../../tooling/metrics/archive-walk.js";

type Entry = readonly [time: string, eventType: RuntimeEvent["eventType"], data: unknown];

function timeline(entries: readonly Entry[]): TimedEvent[] {
  return entries.map(([time, eventType, data], index) => {
    const recordedAt = `2026-12-01T${time}.000Z`;
    return {
      commit: index + 1,
      revision: index + 1,
      at: Date.parse(recordedAt),
      event: { eventType, recordedAt, data } as RuntimeEvent,
    };
  });
}

const step = (stepId: string, itemId: string) => ({ stepId, requirementRef: { itemId } });
const prepared = (deliveryId: string, targetTaskId: string, workType: string) => ({
  envelope: { deliveryId, workType, target: { targetTaskId } },
});
const outcome = (deliveryId: string) => ({
  outcome: { deliveryId, generation: 1, disposition: "accepted" },
});
const decided = (decision: string, targetTaskId: string, targetResultId: string) => ({
  decision: { decision, targetTaskId, reviewed: { targetResultId } },
});
const testResult = (
  targetResultId: string,
  targetTaskId: string,
  deliveryId: string,
  verdict: string,
  steps: readonly unknown[],
  ordinal: number,
) => ({
  result: {
    targetResultId,
    targetTaskId,
    deliveryId,
    workType: "test",
    report: { verdict, steps },
    testExecution: { ordinal },
  },
});

const COMMIT_A = "a".repeat(40);
const COMMIT_B = "b".repeat(40);

const EVENTS: readonly Entry[] = [
  ["09:00:00", "publication.demand-published", {}],
  [
    "09:01:00",
    "tasking.target-task-planned",
    { taskPackage: { targetTaskId: "impl", workType: "implementation" } },
  ],
  ["09:02:00", "delivery.delivery-prepared", prepared("d1", "impl", "implementation")],
  ["09:02:30", "delivery.delivery-outcome-recorded", outcome("d1")],
  [
    "09:10:00",
    "result.target-result-recorded",
    {
      result: {
        targetResultId: "r1",
        targetTaskId: "impl",
        deliveryId: "d1",
        workType: "implementation",
        report: {
          repositoryChange: {
            repositoryId: "repo",
            commits: [{ value: COMMIT_A }, { value: COMMIT_B }],
          },
        },
      },
    },
  ],
  [
    "09:10:05",
    "evidence.managed-evidence-recorded",
    {
      manifest: {
        source: {
          kind: "commit",
          repositoryId: "repo",
          commitOid: COMMIT_A,
          observation: { changedPathCount: 3, patch: { bytes: 120 } },
        },
      },
    },
  ],
  [
    "09:10:06",
    "evidence.managed-evidence-recorded",
    { manifest: { source: { kind: "document" } } },
  ],
  ["09:14:00", "review.target-result-decided", decided("accept", "impl", "r1")],
  [
    "09:15:00",
    "tasking.target-task-planned",
    {
      taskPackage: {
        targetTaskId: "check",
        workType: "test",
        testContract: { steps: [step("ts-1", "ac-1"), step("ts-2", "ac-2")] },
        lineage: null,
      },
    },
  ],
  ["09:16:00", "delivery.delivery-prepared", prepared("d2", "check", "test")],
  ["09:17:00", "delivery.delivery-outcome-recorded", outcome("d2")],
  [
    "09:20:00",
    "result.target-result-recorded",
    testResult(
      "r2",
      "check",
      "d2",
      "fail",
      [
        { stepId: "ts-1", verdict: "pass" },
        { stepId: "ts-2", verdict: "fail", failure: { classification: "flaky" } },
      ],
      1,
    ),
  ],
  ["09:21:00", "review.target-result-decided", decided("request-another-attempt", "check", "r2")],
  ["09:22:00", "delivery.delivery-prepared", prepared("d3", "check", "test")],
  ["09:22:30", "delivery.delivery-outcome-recorded", outcome("d3")],
  [
    "09:25:00",
    "result.target-result-recorded",
    testResult(
      "r3",
      "check",
      "d3",
      "pass",
      [
        { stepId: "ts-1", verdict: "pass" },
        { stepId: "ts-2", verdict: "pass" },
      ],
      2,
    ),
  ],
  ["09:27:00", "review.target-result-decided", decided("accept", "check", "r3")],
  [
    "09:30:00",
    "tasking.target-task-planned",
    {
      taskPackage: {
        targetTaskId: "retest",
        workType: "test",
        testContract: { steps: [step("ts-1", "ac-1")] },
        lineage: { kind: "retest" },
      },
    },
  ],
  ["09:31:00", "delivery.delivery-prepared", prepared("d4", "retest", "test")],
  ["09:31:10", "delivery.delivery-outcome-recorded", outcome("d4")],
  [
    "09:33:00",
    "result.target-result-recorded",
    testResult(
      "r4",
      "retest",
      "d4",
      "fail",
      [{ stepId: "ts-1", verdict: "fail", failure: { classification: "product-defect" } }],
      1,
    ),
  ],
];

const JUDGMENT: RuntimeJudgment = {
  targets: [],
  attention: [
    { kind: "accepted-unchecked", by: "controller" },
    { kind: "commits-unobserved", ordinal: 1, reported: 10, unobserved: 2 },
  ],
  acceptsBeforeJudgmentFacts: 0,
  answersRecorded: 0,
};

const VOCABULARY = {
  verdicts: ["pass", "fail", "blocked", "cannot-conclude"],
  classifications: [
    "product-defect",
    "harness-defect",
    "environment",
    "flaky",
    "missing-evidence",
    "out-of-scope",
    "needs-decision",
  ],
};

test("a test target that reran counts both attempts, the rerun, the step verdicts and its two timings", () => {
  const measured = designTestOf(walkStream(timeline(EVENTS)), JUDGMENT);
  deepEqual(measured.testTargets, [
    {
      target: 2,
      retest: false,
      contractReplacement: false,
      steps: 2,
      attempts: [
        {
          attempt: 1,
          verdict: "fail",
          failedSteps: { flaky: 1 },
          decision: "request-another-attempt",
        },
        { attempt: 2, verdict: "pass", failedSteps: {}, decision: "accept" },
      ],
      reruns: 1,
      stepVerdicts: { pass: 3, fail: 1 },
      // 落地到导入：09:17:00 → 09:20:00，09:22:30 → 09:25:00；导入到第一份决定：60 秒与 120 秒。
      landingToImport: [180, 150],
      importToDecision: [60, 120],
    },
    {
      target: 3,
      retest: true,
      contractReplacement: false,
      steps: 1,
      attempts: [
        { attempt: 1, verdict: "fail", failedSteps: { "product-defect": 1 }, decision: null },
      ],
      reruns: 0,
      stepVerdicts: { fail: 1 },
      landingToImport: [110],
      importToDecision: [],
    },
  ]);
  // 测试目标的 C1：重跑的那个第二份结果才被接受，重测的还没有决定。
  deepEqual(measured.testFirstResult, {
    targetsWithResult: 2,
    acceptedOnFirstResult: 0,
    decidedTargets: 1,
    firstDecisionAccept: 0,
  });
});

test("review time is set against the reported commits and what the commit evidence observed; lines are not recorded", () => {
  const measured = designTestOf(walkStream(timeline(EVENTS)), JUDGMENT);
  deepEqual(measured.reviewAgainstSize, [
    { target: 1, reviewSeconds: 240, commits: 2, observedCommits: 1, files: 3, patchBytes: 120 },
  ]);
  deepEqual(measured.commitsUnobserved, [{ target: 1, reported: 10, observed: 8 }]);
});

test("a check counts for a criterion when a testing-decision item starts with its ac-N", () => {
  equal(
    keyedChecksOf(
      ["ac-1", "ac-2", "ac-3"],
      [
        "ac-1：对种子数据调用导出，核对行数",
        "AC-3: compare the checksum",
        "ac-12 is not ac-1",
        "note",
      ],
    ),
    2,
  );
  equal(keyedChecksOf(["ac-1"], []), 0);
});

test("the ledger aggregate lists every term of the runtime's vocabulary, buckets review time by size and flags reports above the import cap", () => {
  const designTest = designTestOf(walkStream(timeline(EVENTS)), JUDGMENT);
  const aggregate = designTestAggregateOf(
    [
      {
        testing: { mode: "real-environment", criteria: 2, keyedChecks: 2, unreadable: null },
        designTest,
      },
      {
        testing: { mode: null, criteria: null, keyedChecks: null, unreadable: "stream-invalid" },
        designTest: {
          testTargets: [],
          testFirstResult: designTest.testFirstResult,
          commitsUnobserved: [],
          reviewAgainstSize: [],
        },
      },
    ],
    VOCABULARY,
  );
  deepEqual(aggregate.testing, { demands: 2, modes: { "real-environment": 1 }, unreadable: 1 });
  deepEqual(aggregate.criteria, { demands: 1, criteria: 2, keyedChecks: 2, demandsFullyKeyed: 1 });
  deepEqual(aggregate.tests.verdicts, { pass: 1, fail: 2, blocked: 0, "cannot-conclude": 0 });
  deepEqual(aggregate.tests.failedSteps, {
    "product-defect": 1,
    "harness-defect": 0,
    environment: 0,
    flaky: 1,
    "missing-evidence": 0,
    "out-of-scope": 0,
    "needs-decision": 0,
  });
  deepEqual(
    [
      aggregate.tests.targets,
      aggregate.tests.retests,
      aggregate.tests.attempts,
      aggregate.tests.reruns,
    ],
    [2, 1, 3, 1],
  );
  deepEqual(aggregate.tests.attemptsPerTarget, { "1": 1, "2": 1 });
  deepEqual(aggregate.commitsUnobserved, {
    results: 1,
    demands: 1,
    reportedTotal: 10,
    observedTotal: 8,
    reported: { "10": 1 },
    aboveImportCap: 1,
  });
  deepEqual(aggregate.reviewAgainstSize, {
    results: 1,
    withObservation: 1,
    byCommits: [{ bucket: "2-3 commits", results: 1, medianSeconds: 240 }],
    byFiles: [{ bucket: "1-5 files", results: 1, medianSeconds: 240 }],
  });
});

test("a replacement contract counts as a contract replaced in its Demand (1.4.11 B4)", () => {
  const replaced = designTestOf(
    walkStream(
      timeline([
        ["09:00:00", "publication.demand-published", {}],
        [
          "09:01:00",
          "tasking.target-task-planned",
          {
            taskPackage: {
              targetTaskId: "first",
              workType: "test",
              testContract: { steps: [step("ts-1", "ac-1")] },
              lineage: null,
            },
          },
        ],
        [
          "09:05:00",
          "tasking.target-task-planned",
          {
            taskPackage: {
              targetTaskId: "replacement",
              workType: "test",
              testContract: { steps: [step("ts-1", "ac-1")] },
              lineage: { kind: "contract-replacement" },
            },
          },
        ],
      ]),
    ),
    JUDGMENT,
  );
  deepEqual(
    replaced.testTargets.map((target) => [
      target.target,
      target.retest,
      target.contractReplacement,
    ]),
    [
      [1, false, false],
      [2, false, true],
    ],
  );
  const aggregate = designTestAggregateOf(
    [
      {
        testing: { mode: "real-environment", criteria: 1, keyedChecks: 1, unreadable: null },
        designTest: replaced,
      },
      {
        testing: { mode: "real-environment", criteria: 2, keyedChecks: 2, unreadable: null },
        designTest: designTestOf(walkStream(timeline(EVENTS)), JUDGMENT),
      },
    ],
    VOCABULARY,
  );
  // 一个 Demand 换过一次，另一个没有换过；没有测试目标的 Demand 不计。
  deepEqual(aggregate.tests.contractsReplacedPerDemand, { "0": 1, "1": 1 });
  equal(aggregate.tests.retests, 1);
});
