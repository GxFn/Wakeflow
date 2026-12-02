/**
 * 级别 0（纯逻辑，放在 tests/tooling 下是因为被测的是维护者工具）：一个归档的结局（`archive-outcome.ts`，登记 D17）。
 *
 * 输入是内存里的升级过的事件（严格读法交出的形状），不读文件。钉住 D17 的三处：续接过的 Demand 完成两次，终态取
 * 清单记的最后那一次而不是第一个终态事件（旧的读法在这里量出 15 分钟，应是 1 小时）；"一次通过"只有一个定义——
 * 接受的那份结果就是第一份结果——先搁置、随后在同一份结果上接受的目标算在里面，旧的"第一个决定就是 accept"另给
 * 出、不算它；目标干活与评审两段与 `wf metrics demands` 的 B3、C3 同一次走读。
 */
import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { archiveOutcomeOf } from "../../../tooling/metrics/archive-outcome.js";
import type { TimedEvent } from "../../../tooling/metrics/archive-reading.js";
import type { RuntimeEvent } from "../../../tooling/metrics/archive-runtime.js";

type Entry = readonly [minute: string, eventType: RuntimeEvent["eventType"], data: unknown];

/** 每条事件一个提交；修订号从 1 起，与提交号相同。 */
function timeline(entries: readonly Entry[]): TimedEvent[] {
  return entries.map(([minute, eventType, data], index) => {
    const recordedAt = `2026-12-01T${minute}:00.000Z`;
    return {
      commit: index + 1,
      revision: index + 1,
      at: Date.parse(recordedAt),
      event: { eventType, recordedAt, data } as RuntimeEvent,
    };
  });
}

const planned = (targetTaskId: string, workType = "implementation") => ({
  taskPackage: { targetTaskId, workType },
});
const prepared = (deliveryId: string, targetTaskId: string) => ({
  envelope: { deliveryId, workType: "implementation", target: { targetTaskId } },
});
const outcome = (deliveryId: string) => ({
  outcome: { deliveryId, generation: 1, disposition: "accepted" },
});
const result = (targetResultId: string, targetTaskId: string, deliveryId: string) => ({
  result: { targetResultId, targetTaskId, deliveryId },
});
const decided = (decision: string, targetTaskId: string, targetResultId: string) => ({
  decision: { decision, targetTaskId, reviewed: { targetResultId } },
});

/**
 * 续接过的 Demand：t1 的第一份结果先搁置、再接受，完成一次；续接之后 t2 返工一次再接受，第二次完成。
 */
const CONTINUED: readonly Entry[] = [
  ["10:00", "publication.demand-published", {}],
  ["10:01", "tasking.target-task-planned", planned("t1")],
  ["10:02", "delivery.delivery-prepared", prepared("d1", "t1")],
  ["10:03", "delivery.delivery-outcome-recorded", outcome("d1")],
  ["10:05", "result.target-result-recorded", result("r1", "t1", "d1")],
  ["10:06", "review.target-result-decided", decided("blocked", "t1", "r1")],
  ["10:10", "review.target-result-decided", decided("accept", "t1", "r1")],
  ["10:15", "lifecycle.demand-completed", {}],
  ["10:20", "lifecycle.demand-continued", { continuation: { kind: "optimization" } }],
  ["10:21", "tasking.target-task-planned", planned("t2")],
  ["10:22", "delivery.delivery-prepared", prepared("d2", "t2")],
  ["10:23", "delivery.delivery-outcome-recorded", outcome("d2")],
  ["10:30", "result.target-result-recorded", result("r2", "t2", "d2")],
  ["10:31", "review.target-result-decided", decided("rework", "t2", "r2")],
  ["10:32", "delivery.delivery-prepared", prepared("d3", "t2")],
  ["10:33", "delivery.delivery-outcome-recorded", outcome("d3")],
  ["10:40", "result.target-result-recorded", result("r3", "t2", "d3")],
  ["10:41", "review.target-result-decided", decided("accept", "t2", "r3")],
  ["11:00", "lifecycle.demand-completed", {}],
];

test("a continued Demand ends at the archive's terminal event, the last completion, not the first", () => {
  const events = timeline(CONTINUED);
  const measured = archiveOutcomeOf({ events, terminalRevision: 19, outcome: "completed" });
  equal(measured.terminal, "completed");
  equal(measured.leadSeconds, 3600);
  equal(measured.terminalAt, Date.parse("2026-12-01T11:00:00.000Z"));
  // 清单若记的是第一次完成（旧的读法取到的那一个），量出来的就是 15 分钟：终态由清单定，不由事件种类定。
  equal(archiveOutcomeOf({ events, terminalRevision: 8, outcome: "completed" }).leadSeconds, 900);
});

test("first pass has one definition: the accepted result is the target's first; first decision accept is the older number", () => {
  const measured = archiveOutcomeOf({
    events: timeline(CONTINUED),
    terminalRevision: 19,
    outcome: "completed",
  });
  deepEqual(measured.firstResult, {
    targetsWithResult: 2,
    // t1：第一份结果被接受（先搁置不影响）；t2：返工之后的第二份结果才被接受。
    acceptedOnFirstResult: 1,
    decidedTargets: 2,
    // 旧的数：t1 的第一个决定是 blocked，t2 的是 rework。
    firstDecisionAccept: 0,
  });
  deepEqual(measured.targets, { implementation: 2, test: 0 });
  deepEqual(measured.decisions, { blocked: 1, accept: 2, rework: 1 });
  // 落地到导入（B3）与导入到每一份决定（C3），与 wf metrics demands 同一次走读。
  deepEqual(measured.targetWorkSeconds, [120, 420, 420]);
  deepEqual(measured.reviewSeconds, [60, 300, 60, 60]);
});

test("a cancelled archive and an archive whose terminal revision is missing are measured without inventing a lead time", () => {
  const cancelled = timeline([
    ["09:00", "publication.demand-published", {}],
    ["09:30", "lifecycle.demand-cancelled", {}],
  ]);
  const measured = archiveOutcomeOf({
    events: cancelled,
    terminalRevision: 2,
    outcome: "cancelled",
  });
  deepEqual([measured.terminal, measured.leadSeconds], ["cancelled", 1800]);
  deepEqual(measured.firstResult, {
    targetsWithResult: 0,
    acceptedOnFirstResult: 0,
    decidedTargets: 0,
    firstDecisionAccept: 0,
  });
  const missing = archiveOutcomeOf({ events: cancelled, terminalRevision: 9, outcome: null });
  deepEqual([missing.terminal, missing.leadSeconds, missing.terminalAt], [null, null, null]);
  equal(archiveOutcomeOf({ events: [], terminalRevision: 1, outcome: null }).leadSeconds, null);
});
