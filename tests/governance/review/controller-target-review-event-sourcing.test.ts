import { deepEqual, equal, throws } from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";

import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { DemandEventSourcingAggregate } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import {
  computeDemandEventSourcingCommandDigest,
  type DemandEventSourcingCommand,
  decideDemandEventSourcingCommand,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import {
  applyDemandEventStreamCommit,
  DemandEventStreamCommitError,
  type PreparedDemandEventStreamCommit,
  prepareDemandEventStreamCommit,
} from "../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import { DemandEventSourcingRepository } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import { DemandFileEventStore } from "../../../src/governance/demand/event-sourcing/demand-file-event-store.js";
import { decideTargetResultReviewInDemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-review.js";
import {
  computeReportedReviewUnitDigest,
  type DemandResultReviewSnapshot,
  readDemandResultReviewSnapshot,
} from "../../../src/governance/demand/demand-result-review-snapshot.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  createDeliveryEnvelopeFixture,
  createDeliveryOutcomeFixture,
  createWorkClaimFixture,
} from "../delivery/delivery-records.fixture.js";
import {
  createTargetResultCallbackFixture,
  createTargetResultFixture,
} from "../result/target-result.fixture.js";
import {
  createTaskPackageFixture,
  TASKING_AUTHORITY_DIGEST,
  TASKING_DEMAND_ID,
} from "../tasking/task-package.fixture.js";
import {
  createControllerImplementationReviewDecisionForSnapshot,
  createControllerImplementationReviewDecisionForState,
} from "./controller-implementation-review-decision.fixture.js";

useDisposableDurability();

/**
 * 级别 1（组件）：Controller 评审决定经 Demand 事件流提交、落盘、读回（ADR-0012 D4 D5）。决定按精确的快照
 * 修订提交并可完整重放；escalate 在同一提交附带升级事件；blocked 之后带 resumption 的再决定回到同一结果。
 * 1.4.8 的判断事实成员（检查上的 `anchorIds` 与 `establishedBy`、`waitingOn`、`userAnswer`、
 * `delegatedItems`）随决定落盘，读回的评审快照、评审单元摘要与审计出的来源都认得它们。
 */

const PUBLICATION_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_01010101-0101-4101-8101-010101010101",
  "demand-event",
);
const PUBLICATION_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_02020202-0202-4202-8202-020202020202",
  "demand-event-commit",
);
const PLANNING_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_03030303-0303-4303-8303-030303030303",
  "demand-event",
);
const PLANNING_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_04040404-0404-4404-8404-040404040404",
  "demand-event-commit",
);
const DELIVERY_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_05050505-0505-4505-8505-050505050505",
  "demand-event",
);
const DELIVERY_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_06060606-0606-4606-8606-060606060606",
  "demand-event-commit",
);
const OUTCOME_EVENT_ID = parseWakeflowDurableIdOfKind(
  "demand-event_08080808-0808-4808-8808-080808080808",
  "demand-event",
);
const OUTCOME_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_09090909-0909-4909-8909-090909090909",
  "demand-event-commit",
);
const RESULT_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_0a0a0a0a-0a0a-4a0a-8a0a-0a0a0a0a0a0a",
  "demand-event-commit",
);
const DECISION_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_07070707-0707-4707-8707-070707070707",
  "demand-event-commit",
);
const RESUMED_COMMIT_ID = parseWakeflowDurableIdOfKind(
  "demand-event-commit_0b0b0b0b-0b0b-4b0b-8b0b-0b0b0b0b0b0b",
  "demand-event-commit",
);
const PUBLICATION_AT = parseUtcInstant("2026-08-29T09:00:00.000Z");
const IDENTITY_DIGEST = parseSha256Digest(`sha256:${"9".repeat(64)}`);

function appendCommand(
  current: Readonly<DemandEventSourcingAggregate> | null,
  command: Readonly<DemandEventSourcingCommand>,
  commitId: WakeflowDurableId<"demand-event-commit">,
  preparedCommits?: PreparedDemandEventStreamCommit[],
): Readonly<DemandEventSourcingAggregate> {
  const events = decideDemandEventSourcingCommand(current?.state ?? null, command);
  const prepared = prepareDemandEventStreamCommit(current, {
    commitId,
    commandDigest: computeDemandEventSourcingCommandDigest(command),
    events,
  });
  preparedCommits?.push(prepared);
  return prepared.aggregate;
}

test("Controller Review Event使用精确Snapshot revision提交并可完整重放", async () => {
  const preparedCommits: PreparedDemandEventStreamCommit[] = [];
  let aggregate = appendCommand(
    null,
    {
      commandType: "publication.publish-demand",
      commandVersion: 1,
      demandId: TASKING_DEMAND_ID,
      eventId: PUBLICATION_EVENT_ID,
      recordedAt: PUBLICATION_AT,
      identityDigest: IDENTITY_DIGEST,
      authorityDigest: TASKING_AUTHORITY_DIGEST,
    },
    PUBLICATION_COMMIT_ID,
    preparedCommits,
  );

  const taskPackage = createTaskPackageFixture();
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "tasking.plan-target-task",
      commandVersion: 1,
      eventId: PLANNING_EVENT_ID,
      taskPackage,
    },
    PLANNING_COMMIT_ID,
    preparedCommits,
  );
  const claim = createWorkClaimFixture();
  const envelope = createDeliveryEnvelopeFixture({
    claim,
    expectedStreamRevision: aggregate.streamRevision,
  });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.prepare-delivery",
      commandVersion: 1,
      eventId: DELIVERY_EVENT_ID,
      envelope,
      taskPackage,
    },
    DELIVERY_COMMIT_ID,
    preparedCommits,
  );
  const outcome = createDeliveryOutcomeFixture({ claim, envelope });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.record-delivery-outcome",
      commandVersion: 1,
      eventId: OUTCOME_EVENT_ID,
      outcome,
    },
    OUTCOME_COMMIT_ID,
    preparedCommits,
  );
  const result = createTargetResultFixture({ claim, envelope, outcome });
  const callback = createTargetResultCallbackFixture(result);
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "result.record-target-result",
      commandVersion: 1,
      result,
      callback,
      evidenceResolution: [],
    },
    RESULT_COMMIT_ID,
    preparedCommits,
  );
  equal(aggregate.streamRevision, 5);
  const reported = aggregate.state.targetTasks[0];
  equal(reported?.phase, "result-reported");
  if (reported?.phase !== "result-reported") throw new Error("Expected result-reported target.");
  equal(reported.currentDelivery.targetResult.callback.callbackId, callback.callbackId);

  const fixtureRoot = mkdtempSync(path.join(os.tmpdir(), "wakeflow-controller-review-event-"));
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const store = new DemandFileEventStore(root);
    await store.initialize();
    for (const candidate of preparedCommits) await store.append(candidate);
    const reportedSnapshot = await readDemandResultReviewSnapshot(root);
    const staleDecision = createControllerImplementationReviewDecisionForState(
      aggregate.stateDigest,
      "accept",
      aggregate.streamRevision - 1,
      result,
    );
    const staleCommand = Object.freeze({
      commandType: "review.decide-target-result" as const,
      commandVersion: 1 as const,
      decision: staleDecision,
    });
    throws(
      () =>
        prepareDemandEventStreamCommit(aggregate, {
          commitId: DECISION_COMMIT_ID,
          commandDigest: computeDemandEventSourcingCommandDigest(staleCommand),
          events: decideDemandEventSourcingCommand(aggregate.state, staleCommand),
        }),
      (error: unknown) =>
        error instanceof DemandEventStreamCommitError && error.reason === "relation",
    );
    const decision = createControllerImplementationReviewDecisionForSnapshot(reportedSnapshot);
    const command = Object.freeze({
      commandType: "review.decide-target-result" as const,
      commandVersion: 1 as const,
      decision,
    });
    const events = decideDemandEventSourcingCommand(aggregate.state, command);
    const prepared = prepareDemandEventStreamCommit(aggregate, {
      commitId: DECISION_COMMIT_ID,
      commandDigest: computeDemandEventSourcingCommandDigest(command),
      events,
    });
    equal(prepared.aggregate.streamRevision, 6);
    equal(prepared.aggregate.state.targetTasks[0]?.phase, "accepted");
    equal(prepared.commit.events[0]?.eventType, "review.target-result-decided");
    equal(prepared.commit.events[0]?.eventVersion, 1);
    deepEqual(applyDemandEventStreamCommit(aggregate, prepared.commit), prepared.aggregate);
    await store.append(prepared);
    const snapshot = await readDemandResultReviewSnapshot(root);
    const target = snapshot.targets[0];
    if (target?.status !== "review-decided") {
      throw new Error("Expected review-decided snapshot target.");
    }
    equal(target.phase, "accepted");
    equal(target.reviewDecision.decisionDigest, decision.decisionDigest);
    equal(target.reviewDecisionSourceEvent.streamRevision, prepared.aggregate.streamRevision);
  } finally {
    await root.close();
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});

test("escalate 决定在同一提交附带升级事件；blocked 之后带 resumption 的再决定回到同一结果", () => {
  const preparedCommits: PreparedDemandEventStreamCommit[] = [];
  let aggregate = appendCommand(
    null,
    {
      commandType: "publication.publish-demand",
      commandVersion: 1,
      demandId: TASKING_DEMAND_ID,
      eventId: PUBLICATION_EVENT_ID,
      recordedAt: PUBLICATION_AT,
      identityDigest: IDENTITY_DIGEST,
      authorityDigest: TASKING_AUTHORITY_DIGEST,
    },
    PUBLICATION_COMMIT_ID,
    preparedCommits,
  );
  const taskPackage = createTaskPackageFixture();
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "tasking.plan-target-task",
      commandVersion: 1,
      eventId: PLANNING_EVENT_ID,
      taskPackage,
    },
    PLANNING_COMMIT_ID,
  );
  const claim = createWorkClaimFixture();
  const envelope = createDeliveryEnvelopeFixture({
    claim,
    expectedStreamRevision: aggregate.streamRevision,
  });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.prepare-delivery",
      commandVersion: 1,
      eventId: DELIVERY_EVENT_ID,
      envelope,
      taskPackage,
    },
    DELIVERY_COMMIT_ID,
  );
  const outcome = createDeliveryOutcomeFixture({ claim, envelope });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.record-delivery-outcome",
      commandVersion: 1,
      eventId: OUTCOME_EVENT_ID,
      outcome,
    },
    OUTCOME_COMMIT_ID,
  );
  const result = createTargetResultFixture({ claim, envelope, outcome });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "result.record-target-result",
      commandVersion: 1,
      result,
      callback: createTargetResultCallbackFixture(result),
      evidenceResolution: [],
    },
    RESULT_COMMIT_ID,
  );

  const escalate = createControllerImplementationReviewDecisionForState(
    aggregate.stateDigest,
    "escalate",
    aggregate.streamRevision,
    result,
  );
  const escalatedEvents = decideDemandEventSourcingCommand(aggregate.state, {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: escalate,
  });
  equal(escalatedEvents.length, 2);
  equal(escalatedEvents[1]?.eventType, "lifecycle.demand-escalated");
  const escalatedCommit = prepareDemandEventStreamCommit(aggregate, {
    commitId: DECISION_COMMIT_ID,
    commandDigest: parseSha256Digest(`sha256:${"5".repeat(64)}`),
    events: escalatedEvents,
  });
  equal(escalatedCommit.aggregate.state.targetTasks[0]?.phase, "escalated");
  equal(
    escalatedCommit.aggregate.state.awaitingDecision?.escalationEventId,
    escalatedEvents[1]?.eventId,
  );

  const blocked = createControllerImplementationReviewDecisionForState(
    aggregate.stateDigest,
    "blocked",
    aggregate.streamRevision,
    result,
  );
  const blockedCommit = prepareDemandEventStreamCommit(aggregate, {
    commitId: DECISION_COMMIT_ID,
    commandDigest: parseSha256Digest(`sha256:${"6".repeat(64)}`),
    events: decideDemandEventSourcingCommand(aggregate.state, {
      commandType: "review.decide-target-result",
      commandVersion: 1,
      decision: blocked,
    }),
  });
  equal(blockedCommit.aggregate.state.targetTasks[0]?.phase, "review-blocked");
  const resumed = createControllerImplementationReviewDecisionForState(
    blockedCommit.aggregate.stateDigest,
    "rework",
    blockedCommit.aggregate.streamRevision,
    result,
    {
      resumption: {
        previousDecisionId: blocked.targetReviewDecisionId,
        basis: { kind: "condition-cleared" },
        summary: "外部依赖已恢复，可以继续评审。",
      },
    },
  );
  const resumedEvents = decideDemandEventSourcingCommand(blockedCommit.aggregate.state, {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: resumed,
  });
  equal(resumedEvents.length, 1);
  const resumedCommit = prepareDemandEventStreamCommit(blockedCommit.aggregate, {
    commitId: RESUMED_COMMIT_ID,
    commandDigest: parseSha256Digest(`sha256:${"7".repeat(64)}`),
    events: resumedEvents,
  });
  equal(resumedCommit.aggregate.state.targetTasks[0]?.phase, "rework-requested");
  const withoutResumption = createControllerImplementationReviewDecisionForState(
    blockedCommit.aggregate.stateDigest,
    "rework",
    blockedCommit.aggregate.streamRevision,
    result,
    {},
    "eaeaeaea-eaea-4aea-8aea-eaeaeaeaeaea",
  );
  // 与已记录的 blocked 决定使用不同的 id，才能越过重复决定检查，真正命中 resumption 规则。
  throws(
    () =>
      decideTargetResultReviewInDemandAggregateState(
        blockedCommit.aggregate.state,
        withoutResumption,
      ),
    (error: unknown) =>
      error instanceof ModuleError &&
      error.code === "wakeflow-demand-aggregate-state" &&
      error.reason === "transition" &&
      error.path === "$/targetTasks/resumption",
  );
  // 经决策器的同一个决定同样被拒绝；命令处理器把它报成 decision-rejected。
  throws(
    () =>
      decideDemandEventSourcingCommand(blockedCommit.aggregate.state, {
        commandType: "review.decide-target-result",
        commandVersion: 1,
        decision: withoutResumption,
      }),
    (error: unknown) => error instanceof ModuleError,
  );
});

const WRITER_1_4_8 = Object.freeze({
  version: "1.4.8",
  manifestDigest: parseSha256Digest(`sha256:${"8".repeat(64)}`),
});

/** 一份决定的 `reviewed`：取自刚读出的快照，评审单元摘要由调用方给（已报告的单元与被搁置的单元算法不同）。 */
function reviewedAt(
  snapshot: Readonly<DemandResultReviewSnapshot>,
  reviewUnitDigest: Sha256Digest,
) {
  const target = snapshot.targets[0];
  if (target === undefined || target.status === "awaiting-result") {
    throw new Error("Expected a result-bearing review target.");
  }
  return Object.freeze({
    snapshotDigest: snapshot.snapshotDigest,
    reviewUnitDigest,
    stateDigest: snapshot.eventStream.stateDigest,
    streamRevision: snapshot.eventStream.streamRevision,
    taskPackageId: target.taskPackage.taskPackageId,
    taskPackageDigest: target.targetResult.taskPackage.digest,
    targetResultId: target.targetResult.targetResultId,
    targetResultDigest: target.targetResult.resultDigest,
    targetResultOutcome: target.targetResult.report.outcome,
    targetResultReportedAt: target.targetResult.report.reportedAt,
  });
}

test("1.4.8 的判断事实成员随决定落盘：搁置着等使用者、带回答的接受，读回的快照、评审单元摘要与审计来源都认得", async () => {
  const QUESTION = "保留旧的默认值，还是按新需求改掉？";
  const ANSWER = "保留旧的默认值。";
  const preparedCommits: PreparedDemandEventStreamCommit[] = [];
  let aggregate = appendCommand(
    null,
    {
      commandType: "publication.publish-demand",
      commandVersion: 1,
      demandId: TASKING_DEMAND_ID,
      eventId: PUBLICATION_EVENT_ID,
      recordedAt: PUBLICATION_AT,
      identityDigest: IDENTITY_DIGEST,
      authorityDigest: TASKING_AUTHORITY_DIGEST,
    },
    PUBLICATION_COMMIT_ID,
    preparedCommits,
  );
  const taskPackage = createTaskPackageFixture();
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "tasking.plan-target-task",
      commandVersion: 1,
      eventId: PLANNING_EVENT_ID,
      taskPackage,
    },
    PLANNING_COMMIT_ID,
    preparedCommits,
  );
  const claim = createWorkClaimFixture();
  const envelope = createDeliveryEnvelopeFixture({
    claim,
    expectedStreamRevision: aggregate.streamRevision,
  });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.prepare-delivery",
      commandVersion: 1,
      eventId: DELIVERY_EVENT_ID,
      envelope,
      taskPackage,
    },
    DELIVERY_COMMIT_ID,
    preparedCommits,
  );
  const outcome = createDeliveryOutcomeFixture({ claim, envelope });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "delivery.record-delivery-outcome",
      commandVersion: 1,
      eventId: OUTCOME_EVENT_ID,
      outcome,
    },
    OUTCOME_COMMIT_ID,
    preparedCommits,
  );
  const result = createTargetResultFixture({ claim, envelope, outcome });
  aggregate = appendCommand(
    aggregate,
    {
      commandType: "result.record-target-result",
      commandVersion: 1,
      result,
      callback: createTargetResultCallbackFixture(result),
      evidenceResolution: [],
    },
    RESULT_COMMIT_ID,
    preparedCommits,
  );
  const anchorId = taskPackage.acceptanceAnchors[0]?.anchorId;
  if (anchorId === undefined) throw new Error("Expected an acceptance anchor in the fixture.");

  const fixtureRoot = mkdtempSync(path.join(os.tmpdir(), "wakeflow-controller-review-facts-"));
  const root = await RootedDirectory.open(fixtureRoot);
  try {
    const store = new DemandFileEventStore(root);
    await store.initialize();
    for (const candidate of preparedCommits) await store.append(candidate);

    // 搁置，等使用者回答；检查点名它核的锚点与得出的办法。
    const reported = await readDemandResultReviewSnapshot(root);
    const reportedTarget = reported.targets[0];
    if (reportedTarget?.status !== "reported") throw new Error("Expected a reported target.");
    const plainBlocked = createControllerImplementationReviewDecisionForState(
      aggregate.stateDigest,
      "blocked",
      aggregate.streamRevision,
      result,
    );
    const [check] = plainBlocked.independentChecks;
    const parked = createControllerImplementationReviewDecisionForState(
      aggregate.stateDigest,
      "blocked",
      aggregate.streamRevision,
      result,
      {
        reviewed: reviewedAt(reported, reportedTarget.reviewUnitDigest),
        independentChecks: [{ ...check, anchorIds: [anchorId], establishedBy: "own-run" }],
        waitingOn: { party: "user", question: QUESTION },
      },
      "e1e1e1e1-e1e1-4e1e-8e1e-e1e1e1e1e1e1",
    );
    const parkedCommand = Object.freeze({
      commandType: "review.decide-target-result" as const,
      commandVersion: 1 as const,
      decision: parked,
    });
    const parkedCommit = prepareDemandEventStreamCommit(aggregate, {
      commitId: DECISION_COMMIT_ID,
      commandDigest: computeDemandEventSourcingCommandDigest(parkedCommand),
      events: decideDemandEventSourcingCommand(aggregate.state, parkedCommand),
    });
    equal(parkedCommit.aggregate.state.targetTasks[0]?.phase, "review-blocked");
    await store.append(parkedCommit);

    // 读回：决定带着问题，检查带着锚点；下一份决定的评审单元摘要把这份搁置计入历史。
    const waiting = await readDemandResultReviewSnapshot(root);
    const waitingTarget = waiting.targets[0];
    if (waitingTarget?.status !== "review-decided") throw new Error("Expected a decided target.");
    equal(waitingTarget.phase, "review-blocked");
    deepEqual(waitingTarget.reviewDecision.waitingOn, { party: "user", question: QUESTION });
    deepEqual(waitingTarget.reviewDecision.independentChecks, [
      { ...check, anchorIds: [anchorId], establishedBy: "own-run" },
    ]);
    equal(waitingTarget.reviewDecision.decisionDigest, parked.decisionDigest);
    const resumedUnitDigest = computeReportedReviewUnitDigest(
      waitingTarget.targetTaskId,
      waitingTarget.taskPackageSourceEvent,
      waitingTarget.taskPackage,
      waitingTarget.targetResultSourceEvent,
      waitingTarget.targetResult,
      [
        ...waitingTarget.priorReviewHistory,
        {
          sourceEvent: waitingTarget.reviewDecisionSourceEvent,
          decision: waitingTarget.reviewDecision,
        },
      ],
    );

    // 带着使用者的回答接受，并写明依的是需求里交出去的哪一条；这条提交带写者戳。
    const accepted = createControllerImplementationReviewDecisionForState(
      parkedCommit.aggregate.stateDigest,
      "accept",
      parkedCommit.aggregate.streamRevision,
      result,
      {
        reviewed: reviewedAt(waiting, resumedUnitDigest),
        resumption: {
          previousDecisionId: parked.targetReviewDecisionId,
          basis: { kind: "condition-cleared", userAnswer: ANSWER },
          summary: "使用者已回答搁置的问题。",
        },
        delegatedItems: ["cd-1"],
      },
      "e2e2e2e2-e2e2-4e2e-8e2e-e2e2e2e2e2e2",
    );
    const acceptedCommand = Object.freeze({
      commandType: "review.decide-target-result" as const,
      commandVersion: 1 as const,
      decision: accepted,
    });
    const acceptedCommit = prepareDemandEventStreamCommit(parkedCommit.aggregate, {
      commitId: RESUMED_COMMIT_ID,
      commandDigest: computeDemandEventSourcingCommandDigest(acceptedCommand),
      events: decideDemandEventSourcingCommand(parkedCommit.aggregate.state, acceptedCommand),
      writer: WRITER_1_4_8,
    });
    equal(acceptedCommit.aggregate.state.targetTasks[0]?.phase, "accepted");
    deepEqual(
      applyDemandEventStreamCommit(parkedCommit.aggregate, acceptedCommit.commit),
      acceptedCommit.aggregate,
    );
    await store.append(acceptedCommit);

    // 从提交 1 重建：存下的评审单元摘要按带着新成员的历史复现；接受的决定带着回答与条目。
    const decided = await readDemandResultReviewSnapshot(root);
    const decidedTarget = decided.targets[0];
    if (decidedTarget?.status !== "review-decided") throw new Error("Expected a decided target.");
    equal(decidedTarget.phase, "accepted");
    equal(decidedTarget.reviewUnitDigest, resumedUnitDigest);
    const final = decidedTarget.reviewDecision;
    if (final.kind !== "WakeflowControllerImplementationReviewDecision") {
      throw new Error("Expected an implementation decision.");
    }
    deepEqual(final.resumption?.basis, { kind: "condition-cleared", userAnswer: ANSWER });
    deepEqual(final.delegatedItems, ["cd-1"]);
    equal(Object.hasOwn(final, "waitingOn"), false);
    deepEqual(
      decidedTarget.priorReviewHistory.map((entry) => entry.decision.waitingOn),
      [{ party: "user", question: QUESTION }],
    );

    // 审计出的来源：每份决定带着它所在提交的写者戳（没有盖戳的提交为 null）。
    const history = await new DemandEventSourcingRepository(root).auditTargetResultHistory();
    deepEqual(
      history.targetReviewDecisions.map((source) => [
        source.decision.targetReviewDecisionId,
        source.writer,
      ]),
      [
        [parked.targetReviewDecisionId, null],
        [accepted.targetReviewDecisionId, WRITER_1_4_8],
      ],
    );
  } finally {
    await root.close();
    rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
