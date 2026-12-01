import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import type { DemandArchiveEvent } from "../../../src/governance/demand/demand-archive-measures.js";
import { demandArchiveTimelineOf } from "../../../src/governance/observation/demand-archive-timeline.js";

/**
 * 0 级（纯函数）：已归档 Demand 每个目标的时间线（1.4.8）。时刻一律取事件的 `recordedAt`；投递按信封里的目标归属，
 * 结局与重新武装按投递标识；返工给出两次投递与两份结果；"回答已记录"由调用方从严格历史交进来，按时刻插进它的
 * 目标；认不出形状的事件跳过；最后一次投递的两段时长与维护者工具的配对法相同。
 */

const TARGET_A = "target-task_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const TARGET_B = "target-task_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function event(eventType: string, recordedAt: string, data: Record<string, unknown>) {
  return { eventType, recordedAt, data } satisfies DemandArchiveEvent;
}

function prepared(at: string, deliveryId: string, targetTaskId: string) {
  return event("delivery.delivery-prepared", at, {
    envelope: { deliveryId, target: { targetTaskId } },
  });
}

function outcome(at: string, deliveryId: string, disposition: string) {
  return event("delivery.delivery-outcome-recorded", at, {
    outcome: {
      deliveryId,
      disposition,
      evidence: { kind: "hook-record" },
      // 目标或宿主报的时刻不进时间线。
      observedAt: "2020-01-01T00:00:00.000Z",
    },
  });
}

function imported(at: string, deliveryId: string, resultId: string, reportOutcome: string) {
  return event("result.target-result-recorded", at, {
    result: {
      targetTaskId: TARGET_A,
      targetResultId: resultId,
      deliveryId,
      report: { outcome: reportOutcome, reportedAt: "2020-01-01T00:00:00.000Z" },
    },
  });
}

function decided(at: string, resultId: string, decision: string) {
  return event("review.target-result-decided", at, {
    decision: { targetTaskId: TARGET_A, decision, reviewed: { targetResultId: resultId } },
  });
}

test("一个目标的步骤按时刻排；返工给两次投递与两份结果；两段时长取最后一次投递", () => {
  const timelines = demandArchiveTimelineOf([
    event("publication.demand-published", "2026-11-30T00:00:00.000Z", {}),
    event("tasking.target-task-planned", "2026-11-30T00:01:00.000Z", {
      taskPackage: { targetTaskId: TARGET_A },
    }),
    prepared("2026-11-30T00:02:00.000Z", "delivery_1", TARGET_A),
    outcome("2026-11-30T00:02:30.000Z", "delivery_1", "indeterminate"),
    event("delivery.delivery-rearmed", "2026-11-30T00:03:00.000Z", {
      rearm: { deliveryId: "delivery_1" },
    }),
    outcome("2026-11-30T00:03:30.000Z", "delivery_1", "accepted"),
    imported("2026-11-30T00:10:00.000Z", "delivery_1", "result_1", "needs-review"),
    decided("2026-11-30T00:12:00.000Z", "result_1", "rework"),
    prepared("2026-11-30T00:13:00.000Z", "delivery_2", TARGET_A),
    outcome("2026-11-30T00:13:20.000Z", "delivery_2", "accepted"),
    imported("2026-11-30T00:15:20.000Z", "delivery_2", "result_2", "completed"),
    decided("2026-11-30T00:16:00.000Z", "result_2", "blocked"),
    decided("2026-11-30T00:40:00.000Z", "result_2", "accept"),
    event("lifecycle.demand-completed", "2026-11-30T00:41:00.000Z", {}),
  ]);
  equal(timelines.length, 1);
  const [only] = timelines;
  deepEqual(
    only?.rows.map((row) => [row.at.slice(11, 19), row.step]),
    [
      ["00:01:00", { kind: "planned" }],
      ["00:02:00", { kind: "delivery-prepared" }],
      [
        "00:02:30",
        { kind: "delivery-outcome", disposition: "indeterminate", evidence: "hook-record" },
      ],
      ["00:03:00", { kind: "delivery-rearmed" }],
      ["00:03:30", { kind: "delivery-outcome", disposition: "accepted", evidence: "hook-record" }],
      ["00:10:00", { kind: "result-imported", resultNumber: 1, outcome: "needs-review" }],
      ["00:12:00", { kind: "decided", decision: "rework" }],
      ["00:13:00", { kind: "delivery-prepared" }],
      ["00:13:20", { kind: "delivery-outcome", disposition: "accepted", evidence: "hook-record" }],
      ["00:15:20", { kind: "result-imported", resultNumber: 2, outcome: "completed" }],
      ["00:16:00", { kind: "decided", decision: "blocked" }],
      ["00:40:00", { kind: "decided", decision: "accept" }],
    ],
  );
  // 最后一次投递：结局 00:13:20 → 结果 00:15:20 是 120 秒；结果 → 针对它的第一个决定（搁置）是 40 秒。
  equal(only?.deliveryToResultSeconds, 120);
  equal(only?.resultToDecisionSeconds, 40);
});

test("上报与回答已记录进它的目标；目标按第一次出现的先后；认不出形状的事件跳过", () => {
  const timelines = demandArchiveTimelineOf(
    [
      event("tasking.target-task-planned", "2026-11-30T00:01:00.000Z", {
        taskPackage: { targetTaskId: TARGET_B },
      }),
      event("tasking.target-task-planned", "2026-11-30T00:02:00.000Z", {
        taskPackage: { targetTaskId: TARGET_A },
      }),
      // 形状不对：没有目标、没有投递标识、投递属于不认识的信封。
      event("tasking.target-task-planned", "2026-11-30T00:02:30.000Z", { taskPackage: 7 }),
      event("delivery.delivery-prepared", "2026-11-30T00:02:40.000Z", { envelope: {} }),
      outcome("2026-11-30T00:02:50.000Z", "delivery_unknown", "accepted"),
      event("review.target-result-decided", "2026-11-30T00:02:55.000Z", { decision: null }),
      event("lifecycle.demand-escalated", "2026-11-30T00:03:00.000Z", {
        escalation: { source: { kind: "rework-brake", targetTaskId: TARGET_A } },
      }),
    ],
    [
      { targetTaskId: TARGET_A, recordedAt: "2026-11-30T00:09:00.000Z" },
      { targetTaskId: TARGET_A, recordedAt: "2026-11-30T00:02:15.000Z" },
    ],
  );
  deepEqual(
    timelines.map((entry) => entry.targetTaskId),
    [TARGET_B, TARGET_A],
  );
  deepEqual(
    timelines[1]?.rows.map((row) => [row.at.slice(11, 19), row.step.kind]),
    [
      ["00:02:00", "planned"],
      ["00:02:15", "answer-recorded"],
      ["00:03:00", "escalated"],
      ["00:09:00", "answer-recorded"],
    ],
  );
  // 没有投递就没有两段时长。
  equal(timelines[1]?.deliveryToResultSeconds, null);
  equal(timelines[1]?.resultToDecisionSeconds, null);
  deepEqual(demandArchiveTimelineOf([]), []);
});
