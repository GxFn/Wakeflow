import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import { ModuleError } from "../../../src/foundation/error/module-error.js";
import type { DemandEventSourcingAggregate } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import {
  computeDemandEventSourcingCommandDigest,
  type DemandEventSourcingCommand,
  decideDemandEventSourcingCommand,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  type DemandEventStreamCommit,
  prepareDemandEventStreamCommit,
} from "../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import type { DemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-model.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  type ApplyPinCommand,
  DEMAND_EVENT_SOURCING_PIN_JOURNEYS,
  pinCommitId,
  runReplacementAfterRetestJourney,
} from "./event-sourcing/demand-event-sourcing-byte-pins.fixture.js";

useDisposableDurability();

/**
 * 合同替换（1.4.11 B4）在聚合与仓库审计上的样子，级别 1（组件）：命令经纯管线（决策、预备提交）走完两段历程——
 * 合同替换之后再出产品缺陷（字节钉子的第四段），与反过来的产品缺陷复测之后再换合同（中间先答一次照旧、再上报一次）
 * ——每段的提交交给仓库的完整审计；途中在等回答、换了合同但还没规划这两处探状态：只认两个记号、照旧只结束等待、
 * 取消、种类不配的谱系。夹具的评审单元摘要是固定值，评审快照与判断读不了它，判断在 2 级的服务测试里看。没有文件系统；
 * 归 1 级而不是 0 级，是因为它把聚合、决策器与仓库的完整审计连起来跑（组件），两段历程约 3 秒，超出 0 级每文件 1 秒的
 * 预算；`useDisposableDurability()` 沿用 `tests/governance/demand/` 目录的一次性耐久约定，`wf test levels` 按它归级。
 */

interface Run {
  readonly commits: readonly Readonly<DemandEventStreamCommit>[];
  readonly aggregate: Readonly<DemandEventSourcingAggregate>;
}

type Probe = (label: string, aggregate: Readonly<DemandEventSourcingAggregate>) => void;

/** 纯管线：每条命令决策、预备提交；`probe` 在每一步之后看一眼聚合。 */
async function runPure(
  journey: (apply: ApplyPinCommand) => Promise<void>,
  probe: Probe = () => {},
): Promise<Run> {
  let current: Readonly<DemandEventSourcingAggregate> | null = null;
  const commits: Readonly<DemandEventStreamCommit>[] = [];
  await journey(async (label, command) => {
    const prepared = prepareDemandEventStreamCommit(current, {
      commitId: pinCommitId(commits.length + 1),
      commandDigest: computeDemandEventSourcingCommandDigest(command),
      events: decideDemandEventSourcingCommand(current?.state ?? null, command),
    });
    current = prepared.aggregate;
    commits.push(prepared.commit);
    probe(label, current);
    return current;
  });
  if (current === null) throw new Error("The journey appended nothing.");
  return { commits, aggregate: current };
}

function testPhases(state: Readonly<DemandAggregateState>): readonly string[] {
  return state.targetTasks
    .filter((target) => target.workType === "test")
    .map((target) => target.phase);
}

function isAggregateError(error: unknown): boolean {
  return (
    error instanceof ModuleError &&
    error.code === "wakeflow-demand-aggregate-state" &&
    error.reason === "transition"
  );
}

function recordDecision(
  state: Readonly<DemandAggregateState>,
  chosenOption: string | null,
): DemandEventSourcingCommand {
  const awaiting = state.awaitingDecision;
  if (awaiting === undefined) throw new Error("Expected an unanswered escalation.");
  return {
    commandType: "lifecycle.record-decision",
    commandVersion: 1,
    demandId: state.demandId,
    eventId: "demand-event_0000ffff-1111-4111-8111-111111111111" as never,
    recordedAt: "2026-11-29T12:00:00.000Z" as never,
    decision: { escalationEventId: awaiting.escalationEventId, text: "回答。", chosenOption },
  };
}

function cancel(state: Readonly<DemandAggregateState>): DemandEventSourcingCommand {
  return {
    commandType: "lifecycle.cancel-demand",
    commandVersion: 1,
    demandId: state.demandId,
    eventId: "demand-event_0000fffe-1111-4111-8111-111111111111" as never,
    recordedAt: "2026-11-29T12:00:00.000Z" as never,
    reason: "使用者终止该 Demand",
  };
}

/** 一条命令落到这个状态上之后的状态（纯决策加预备提交，不落盘）。 */
function after(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  command: DemandEventSourcingCommand,
): Readonly<DemandAggregateState> {
  return prepareDemandEventStreamCommit(aggregate, {
    commitId: pinCommitId(999),
    commandDigest: computeDemandEventSourcingCommandDigest(command),
    events: decideDemandEventSourcingCommand(aggregate.state, command),
  }).aggregate.state;
}

const replacementJourney = DEMAND_EVENT_SOURCING_PIN_JOURNEYS.find(
  (journey) => journey.name === "contract-replacement",
);

test("合同替换之后再出产品缺陷：只认两个记号，照旧只结束等待，等回答时可以取消；审计闭合", async () => {
  if (replacementJourney === undefined) throw new Error("The pinned journey is missing.");
  const probed: string[] = [];
  const run = await runPure(replacementJourney.run, (label, aggregate) => {
    const state = aggregate.state;
    if (label === "decide-test-harness-defect") {
      deepEqual(testPhases(state), ["test-harness-defect"]);
      equal(state.awaitingDecision?.source.kind, "review-decision");
      // 记号以外的回答（null 也是）被拒，等待照旧。
      for (const chosenOption of [null, "换合同", "按当前结果接受。"]) {
        throws(() => after(aggregate, recordDecision(state, chosenOption)), isAggregateError);
      }
      const kept = after(aggregate, recordDecision(state, "keep-test-contract"));
      deepEqual(testPhases(kept), ["test-harness-defect"]);
      equal(kept.awaitingDecision, undefined);
      equal(kept.pendingTestRetest, undefined);
      const cancelled = after(aggregate, cancel(state));
      equal(cancelled.lifecycle, "cancelled");
      deepEqual(testPhases(cancelled), ["test-harness-defect"]);
      probed.push(label);
    }
    if (label === "record-decision-replace-test-contract") {
      deepEqual(testPhases(state), ["test-contract-replaced"]);
      equal(state.awaitingDecision, undefined);
      equal(state.pendingTestRetest?.kind, "test-contract-replacement");
      probed.push(label);
    }
  });
  deepEqual(probed, ["decide-test-harness-defect", "record-decision-replace-test-contract"]);
  deepEqual(testPhases(run.aggregate.state), [
    "test-contract-replaced",
    "test-product-defect",
    "test-accepted",
  ]);
  equal(run.aggregate.state.lifecycle, "completed");
  const history = DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(run.commits);
  equal(history.replayedCommitCount, run.commits.length);
  equal(history.decisionRecords.length, 1);
});

test("产品缺陷复测之后再换合同（先答照旧、再上报一次）：换了之后还没规划时，种类不配与不带谱系的规划被拒，取消照常；审计闭合", async () => {
  const stopped = await runPure((apply) =>
    runReplacementAfterRetestJourney(apply, "after-replace"),
  );
  const state = stopped.aggregate.state;
  deepEqual(testPhases(state), ["test-product-defect", "test-contract-replaced"]);
  const pending = state.pendingTestRetest;
  if (pending?.kind !== "test-contract-replacement") throw new Error("Expected a replacement.");
  const harnessDecisions = DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(
    stopped.commits,
  ).targetReviewDecisions.filter(
    (entry) =>
      entry.decision.kind === "WakeflowControllerTestReviewDecision" &&
      entry.decision.escalation?.classification === "harness-defect",
  );
  // 照旧那一次的回答没有授权任何东西：待复测指的是再上报那一次。
  equal(harnessDecisions.length, 2);
  equal(
    pending.testReviewDecision.targetReviewDecisionId,
    harnessDecisions[1]?.decision.targetReviewDecisionId,
  );
  const cancelled = after(stopped.aggregate, cancel(state));
  equal(cancelled.lifecycle, "cancelled");
  equal(cancelled.pendingTestRetest?.kind, "test-contract-replacement");

  // 完整走完：第三代是替换合同，通过并接受，Demand 完成；审计把每份回答与谱系一一对上。
  const run = await runPure((apply) => runReplacementAfterRetestJourney(apply));
  deepEqual(testPhases(run.aggregate.state), [
    "test-product-defect",
    "test-contract-replaced",
    "test-accepted",
  ]);
  const history = DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(run.commits);
  const replacement = history.taskPackages.at(-1)?.taskPackage;
  ok(replacement?.workType === "test" && replacement.lineage?.kind === "contract-replacement");
  equal(replacement.lineage.decisionEventId, pending.userDecision.decisionEventId);
  // 同一份替换合同换成不带谱系、带缺陷修复谱系：在换了合同、还没规划的那一刻，聚合都拒绝（种类必须与待复测相配）。
  for (const lineage of [
    null,
    {
      kind: "retest" as const,
      retestsTargetTaskId: replacement.lineage.retestsTargetTaskId,
      productDefectRemediationId:
        "product-defect-remediation_00000811-1111-4111-8111-111111111111" as never,
      authorizationDigest: `sha256:${"0".repeat(64)}` as never,
    },
  ]) {
    throws(
      () =>
        after(stopped.aggregate, {
          commandType: "tasking.plan-target-task",
          commandVersion: 1,
          eventId: "demand-event_0000fffd-1111-4111-8111-111111111111" as never,
          taskPackage: { ...replacement, lineage },
        }),
      isAggregateError,
    );
  }
});
