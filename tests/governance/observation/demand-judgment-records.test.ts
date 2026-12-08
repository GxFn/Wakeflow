import { deepEqual, equal } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import type { DemandEventSourcingAggregate } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import {
  computeDemandEventSourcingCommandDigest,
  decideDemandEventSourcingCommand,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import {
  type AuditedControllerReviewDecisionSource,
  type AuditedDemandTargetResultHistory,
  DemandEventSourcingRepository,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  type DemandEventStreamCommit,
  parseDemandEventStreamCommitDocument,
  prepareDemandEventStreamCommit,
} from "../../../src/governance/demand/event-sourcing/demand-event-stream-commit.js";
import { demandArchivePageHistoryOf } from "../../../src/governance/observation/demand-archive-page.js";
import { judgeDemand } from "../../../src/governance/observation/demand-judgment.js";
import { demandJudgmentRecordsOf } from "../../../src/governance/observation/demand-judgment-records.js";
import type { ControllerReviewDecision } from "../../../src/governance/review/controller-review-decision.js";
import {
  DEMAND_EVENT_SOURCING_PIN_JOURNEYS,
  pinCommitId,
  pinCommitOptions,
} from "../demand/event-sourcing/demand-event-sourcing-byte-pins.fixture.js";

/**
 * The records the judgment reads, built from the audited history (1.4.8). Every case reads a real history,
 * audited in memory: the commit files of the golden-replay corpora (Demands written by earlier versions, read as
 * fixture text) and, where a case needs a shape no corpus has, the first steps of a byte-pin journey run through
 * the pure pipeline (the journeys reuse one review snapshot digest, so only their steps before a second decision
 * on one result audit). Covered: the ordinal is the planning order and the archive page uses it (not the target
 * task ids the snapshot sorts by); the current result after a rework;
 * a superseded result; a pending decision is appended and knows the judgment facts; `upTo` cuts what was recorded
 * later; when a decision knows the facts (stamp null, below, at and above 1.4.8, and each new member); the
 * supplement label from the record digest; bound evidence from the decision and from the report; which test
 * targets count (a retest replaces its generation, a continuation makes both history); the questions the archive
 * page lists for a real escalated archive (question, options, answer, the times Wakeflow recorded). Level 0
 * (pure): nothing is written and no process starts; the cases read the golden-replay corpora and the byte-pin
 * fixture, which the testing standard counts as repository text at level 0, and audit whole event streams in
 * memory. `wf test levels` classifies the file the same way. At about two seconds it is over the level-0 budget
 * and stays on the over-budget list.
 */

const CORPUS_ROOT = path.join(
  process.cwd(),
  "tests",
  "governance",
  "demand",
  "event-sourcing",
  "golden-replay",
);
const REWORK = "2026-09-24-rework-accepted";
const WITH_TEST = "2026-09-25-implementation-and-test";
const ESCALATED = "2026-09-24-escalated-cancelled";

const corpusCommits = new Map<string, readonly Readonly<DemandEventStreamCommit>[]>();
const corpusHistories = new Map<string, Readonly<AuditedDemandTargetResultHistory>>();

/** A corpus Demand's history up to and including commit `upTo` (the whole stream without it); parsed once. */
function corpusHistory(name: string, upTo?: number): Readonly<AuditedDemandTargetResultHistory> {
  const key = `${name}#${upTo ?? "all"}`;
  const cached = corpusHistories.get(key);
  if (cached !== undefined) return cached;
  let commits = corpusCommits.get(name);
  if (commits === undefined) {
    commits = readdirSync(path.join(CORPUS_ROOT, name))
      .sort()
      .map((file) =>
        parseDemandEventStreamCommitDocument(
          readFileSync(path.join(CORPUS_ROOT, name, file), "utf8"),
        ),
      );
    corpusCommits.set(name, commits);
  }
  const history = DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(
    commits.slice(0, upTo ?? commits.length),
  );
  corpusHistories.set(key, history);
  return history;
}

const journeySteps = new Map<
  string,
  Promise<readonly { label: string; commit: Readonly<DemandEventStreamCommit> }[]>
>();

/** A byte-pin journey through the pure pipeline (run once), audited up to and including the step with this label. */
async function journeyHistory(
  name: string,
  label: string,
): Promise<Readonly<AuditedDemandTargetResultHistory>> {
  const journey = DEMAND_EVENT_SOURCING_PIN_JOURNEYS.find((entry) => entry.name === name);
  if (journey === undefined) throw new Error(`No journey ${name}.`);
  let run = journeySteps.get(name);
  if (run === undefined) {
    run = (async () => {
      const steps: { label: string; commit: Readonly<DemandEventStreamCommit> }[] = [];
      let current: Readonly<DemandEventSourcingAggregate> | null = null;
      await journey.run(async (stepLabel, command) => {
        const ordinal = steps.length + 1;
        const prepared = prepareDemandEventStreamCommit(current, {
          commitId: pinCommitId(ordinal),
          commandDigest: computeDemandEventSourcingCommandDigest(command),
          events: decideDemandEventSourcingCommand(current?.state ?? null, command),
          ...pinCommitOptions(journey.name, ordinal),
        });
        current = prepared.aggregate;
        steps.push({ label: stepLabel, commit: prepared.commit });
        return prepared.aggregate;
      });
      return steps;
    })();
    journeySteps.set(name, run);
  }
  const steps = await run;
  const end = steps.findIndex((step) => step.label === label) + 1;
  if (end === 0) throw new Error(`No step ${label} in ${name}.`);
  return DemandEventSourcingRepository.auditTargetResultHistoryOfCommits(
    steps.slice(0, end).map((step) => step.commit),
  );
}

function targetIdOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
  workType: "implementation" | "test",
) {
  const source = history.taskPackages.find((entry) => entry.taskPackage.workType === workType);
  if (source === undefined) throw new Error(`No ${workType} target.`);
  return source.taskPackage.targetTaskId;
}

function recordsTarget(
  history: Readonly<AuditedDemandTargetResultHistory>,
  targetTaskId: string,
  options: Parameters<typeof demandJudgmentRecordsOf>[1] = {},
) {
  const found = demandJudgmentRecordsOf(history, options).targets.find(
    (entry) => entry.targetTaskId === targetTaskId,
  );
  if (found === undefined) throw new Error(`No target ${targetTaskId}.`);
  return found;
}

/** The history with the last review decision changed (its own review unit digest does not cover it). */
function withLastDecision(
  history: Readonly<AuditedDemandTargetResultHistory>,
  change: (
    source: Readonly<AuditedControllerReviewDecisionSource>,
  ) => AuditedControllerReviewDecisionSource,
): Readonly<AuditedDemandTargetResultHistory> {
  const last = history.targetReviewDecisions.at(-1);
  return {
    ...history,
    targetReviewDecisions: history.targetReviewDecisions.map((source) =>
      source === last ? change(source) : source,
    ),
  };
}

function implementationDecision(decision: Readonly<ControllerReviewDecision>) {
  if (decision.kind !== "WakeflowControllerImplementationReviewDecision") {
    throw new Error("Expected an implementation decision.");
  }
  return decision;
}

const STAMP_DIGEST = parseSha256Digest(`sha256:${"5".repeat(64)}`);
const OTHER_EVIDENCE_ID = parseWakeflowDurableIdOfKind(
  "evidence_00000077-1111-4111-8111-111111111111",
  "evidence",
);

test("the ordinal is the planning order and the archive page uses it; a target waiting for its result keeps its number", () => {
  const whole = corpusHistory(WITH_TEST);
  const planned = whole.taskPackages.map((source) => source.taskPackage.targetTaskId);
  const page = demandArchivePageHistoryOf(whole);
  const records = demandJudgmentRecordsOf(whole);
  deepEqual(
    records.targets.map((entry) => [entry.ordinal, entry.targetTaskId, entry.workType]),
    planned.map((targetTaskId, index) => [
      index + 1,
      targetTaskId,
      index === 0 ? "implementation" : "test",
    ]),
  );
  deepEqual(
    page.targets.map((entry) => entry.targetTaskId),
    planned,
  );
  // Planned the other way round, the numbers follow: the target task ids (the snapshot's sort key) do not decide.
  const reversed = { ...whole, taskPackages: [...whole.taskPackages].reverse() };
  deepEqual(
    demandJudgmentRecordsOf(reversed).targets.map((entry) => [entry.ordinal, entry.targetTaskId]),
    [...planned].reverse().map((targetTaskId, index) => [index + 1, targetTaskId]),
  );
  deepEqual(
    demandArchivePageHistoryOf(reversed).targets.map((entry) => entry.targetTaskId),
    [...planned].reverse(),
  );
  // Commit 13 plans the test target: it waits for its result and has no current result, but its number is fixed.
  const waiting = demandJudgmentRecordsOf(corpusHistory(WITH_TEST, 13));
  deepEqual(
    waiting.targets.map((entry) => [entry.workType, entry.ordinal, entry.currentResultId === null]),
    [
      ["implementation", 1, false],
      ["test", 2, true],
    ],
  );
  deepEqual(
    waiting.targets[1]?.units.map((unit) => [unit.unitId, unit.criterion, unit.stepVerdict]),
    ["ts-1", "ts-2", "ts-3", "ts-4", "ts-5"].map((stepId, index) => [
      stepId,
      `ac-${index + 1}`,
      null,
    ]),
  );
});

test("after a rework the current result is the second one; results are numbered; decisions keep stream order", () => {
  const history = corpusHistory(REWORK);
  const target = recordsTarget(history, targetIdOf(history, "implementation"));
  deepEqual(
    target.results.map((entry) => [
      entry.number,
      entry.superseded,
      entry.disposition,
      entry.declaredOutside,
    ]),
    [
      [1, false, "left-uncommitted", null],
      [2, false, "left-uncommitted", null],
    ],
  );
  equal(target.currentResultId, target.results[1]?.targetResultId);
  deepEqual(
    target.decisions.map((entry) => [
      entry.decision,
      entry.reviewedResultId === target.currentResultId,
      entry.knowsJudgmentFacts,
    ]),
    [
      ["rework", false, false],
      ["accept", true, false],
    ],
  );
  deepEqual(
    [target.accepted, target.phase, target.counted, target.commitExpected],
    [true, "accepted", true, false],
  );
  // Reports of record version 1 hold no anchor results.
  equal(target.units.length, 5);
  deepEqual(new Set(target.units.map((unit) => unit.anchorStatus)), new Set([null]));
  const judged = judgeDemand(demandJudgmentRecordsOf(history));
  deepEqual(new Set(judged.targets[0]?.units.map((unit) => unit.basis)), new Set(["not-recorded"]));
  deepEqual(judged.attention, []);
  equal(judged.acceptsBeforeJudgmentFacts, 1);
});

test("a result named by a later result's supersedes is marked superseded", () => {
  const history = corpusHistory(REWORK, 5);
  const first = history.targetResults[0];
  if (first === undefined) throw new Error("Expected a result.");
  const correction = {
    ...first,
    result: {
      ...first.result,
      targetResultId: parseWakeflowDurableIdOfKind(
        "target-result_00000099-1111-4111-8111-111111111111",
        "target-result",
      ),
      supersedes: first.result.targetResultId,
    },
  };
  deepEqual(
    recordsTarget(
      { ...history, targetResults: [first, correction] },
      targetIdOf(history, "implementation"),
    ).results.map((entry) => [entry.number, entry.superseded]),
    [
      [1, true],
      [2, false],
    ],
  );
});

test("a pending decision is appended to its target and knows the facts; the judgment equals the recorded one's", () => {
  const whole = corpusHistory(REWORK);
  const reported = corpusHistory(REWORK, 12);
  const targetTaskId = targetIdOf(whole, "implementation");
  const accept = whole.targetReviewDecisions.at(-1)?.decision;
  if (accept === undefined) throw new Error("Expected the accept.");
  const before = recordsTarget(reported, targetTaskId);
  deepEqual(
    [before.accepted, before.phase, before.decisions.length],
    [false, "result-reported", 1],
  );
  const pending = recordsTarget(reported, targetTaskId, { pending: accept });
  deepEqual([pending.accepted, pending.phase, pending.decisions.length], [true, "accepted", 2]);
  equal(pending.decisions[1]?.knowsJudgmentFacts, true);
  // The recorded accept knows the facts once its stamp says 1.4.8: then the two judgments are the same.
  const stamped = withLastDecision(whole, (source) => ({
    ...source,
    writer: { version: "1.4.8", manifestDigest: STAMP_DIGEST },
  }));
  deepEqual(
    judgeDemand(demandJudgmentRecordsOf(reported, { pending: accept })),
    judgeDemand(demandJudgmentRecordsOf(stamped)),
  );
  // An accept that knows the facts but checked none of the anchors of a version 1 report: every anchor is kind 2.
  deepEqual(
    new Set(
      judgeDemand(demandJudgmentRecordsOf(stamped)).targets[0]?.attention.map((item) => item.kind),
    ),
    new Set(["accepted-unchecked"]),
  );
});

test("upTo ignores what was recorded after the replayed decision", () => {
  const whole = corpusHistory(REWORK);
  const rework = whole.targetReviewDecisions[0]?.decision;
  if (rework === undefined) throw new Error("Expected the rework.");
  const records = demandJudgmentRecordsOf(whole, { upTo: rework.targetReviewDecisionId });
  const cut = records.targets.find((entry) => entry.targetTaskId === rework.targetTaskId);
  deepEqual(
    [
      cut?.decisions.length,
      cut?.results.length,
      cut?.accepted,
      cut?.currentResultId === rework.reviewed.targetResultId,
    ],
    [1, 1, false, true],
  );
  equal(records.evidence.length, 3);
  equal(demandJudgmentRecordsOf(whole).evidence.length, 3);
  // The implementation accept of the real-environment corpus, replayed on the whole stream: the test target's
  // evidence and result are cut, and the implementation target reads as it did at that accept.
  const withTest = corpusHistory(WITH_TEST);
  const implementation = targetIdOf(withTest, "implementation");
  const acceptId = withTest.targetReviewDecisions[0]?.decision.targetReviewDecisionId;
  if (acceptId === undefined) throw new Error("Expected the implementation accept.");
  const replayed = demandJudgmentRecordsOf(withTest, { upTo: acceptId });
  deepEqual([replayed.evidence.length, demandJudgmentRecordsOf(withTest).evidence.length], [6, 12]);
  deepEqual(replayed.targets.find((entry) => entry.workType === "test")?.results, []);
  // What the decision result reads (units without `speaks`, which depends on the test target planned later,
  // and the decision's own list) is what it was at that accept.
  const decisionView = (records: ReturnType<typeof demandJudgmentRecordsOf>) => {
    const judged = judgeDemand(records).targets.find(
      (entry) => entry.targetTaskId === implementation,
    );
    return {
      units: judged?.units.map(({ speaks: _speaks, ...unit }) => unit),
      attention: judged?.attention,
      acceptedKnowingFacts: judged?.acceptedKnowingFacts,
    };
  };
  deepEqual(
    decisionView(replayed),
    decisionView(demandJudgmentRecordsOf(corpusHistory(WITH_TEST, 12))),
  );
});

test("a decision knows the judgment facts by a stamp of 1.4.8 or later, or by any new member", () => {
  const history = corpusHistory(REWORK);
  const targetTaskId = targetIdOf(history, "implementation");
  const knows = (changed: Readonly<AuditedDemandTargetResultHistory>) =>
    recordsTarget(changed, targetTaskId).decisions.map((entry) => entry.knowsJudgmentFacts);
  const stamped = (version: string | null) =>
    knows(
      withLastDecision(history, (source) => ({
        ...source,
        writer: version === null ? null : { version, manifestDigest: STAMP_DIGEST },
      })),
    );
  deepEqual(stamped(null), [false, false]);
  deepEqual(stamped("1.4.7"), [false, false]);
  deepEqual(stamped("1.4.8"), [false, true]);
  deepEqual(stamped("1.4.8-dev.1"), [false, true]);
  deepEqual(stamped("1.5.0"), [false, true]);
  // Each new member alone, on the accept, without a stamp.
  const accept = implementationDecision(
    history.targetReviewDecisions.at(-1)?.decision as ControllerReviewDecision,
  );
  const [firstCheck, ...otherChecks] = accept.independentChecks;
  const changes: readonly ControllerReviewDecision[] = [
    { ...accept, waitingOn: { party: "condition" } },
    { ...accept, delegatedItems: ["cd-1"] },
    {
      ...accept,
      resumption: {
        previousDecisionId: accept.targetReviewDecisionId,
        basis: { kind: "condition-cleared", userAnswer: "Yes." },
        summary: "Answered.",
      },
    },
    {
      ...accept,
      independentChecks: [{ ...firstCheck, anchorIds: ["ac-1-regular-file"] }, ...otherChecks],
    },
    { ...accept, independentChecks: [{ ...firstCheck, establishedBy: "reading" }, ...otherChecks] },
  ];
  for (const decision of changes) {
    deepEqual(knows(withLastDecision(history, (source) => ({ ...source, decision }))), [
      false,
      true,
    ]);
  }
  // A test decision knows by the steps its checks name.
  const withTest = corpusHistory(WITH_TEST);
  const testAccept = withTest.targetReviewDecisions.at(-1)?.decision;
  if (testAccept === undefined || testAccept.kind !== "WakeflowControllerTestReviewDecision") {
    throw new Error("Expected the test accept.");
  }
  const [testCheck, ...testOthers] = testAccept.independentChecks;
  const named = withLastDecision(withTest, (source) => ({
    ...source,
    decision: {
      ...testAccept,
      independentChecks: [{ ...testCheck, stepIds: ["ts-2"] }, ...testOthers],
    },
  }));
  const testTarget = recordsTarget(named, testAccept.targetTaskId);
  deepEqual(
    testTarget.decisions.map((entry) => entry.knowsJudgmentFacts),
    [true],
  );
  deepEqual(testTarget.decisions[0]?.checks[0]?.unitIds, ["ts-2"]);
  equal(recordsTarget(withTest, testAccept.targetTaskId).decisions[0]?.knowsJudgmentFacts, false);
});

test("a criterion of a supplement package is labelled with its requirement id, found by the record digest", async () => {
  const history = await journeyHistory("research", "plan-after-continuation");
  const supplement = history.aggregate.state.supplements?.[0];
  const planned = history.taskPackages[0];
  if (
    supplement === undefined ||
    planned === undefined ||
    planned.taskPackage.workType !== "implementation"
  ) {
    throw new Error("Expected a supplement and an implementation package.");
  }
  const targetTaskId = planned.taskPackage.targetTaskId;
  deepEqual(
    recordsTarget(history, targetTaskId).units.map((unit) => unit.criterion),
    ["ac-1"],
  );
  const [firstAnchor, ...otherAnchors] = planned.taskPackage.acceptanceAnchors;
  const pointed = {
    ...planned,
    taskPackage: {
      ...planned.taskPackage,
      acceptanceAnchors: [
        {
          ...firstAnchor,
          requirementRef: { ...firstAnchor.requirementRef, recordDigest: supplement.recordDigest },
        },
        ...otherAnchors,
      ] as const,
    },
  };
  const target = recordsTarget({ ...history, taskPackages: [pointed] }, targetTaskId);
  deepEqual(
    target.units.map((unit) => unit.criterion),
    [`${supplement.requirementId}/ac-1`],
  );
  deepEqual([target.ordinal, target.currentResultId, target.accepted], [1, null, false]);
});

test("an anchor's bound evidence comes from the decisions on the current result and from the report's references", () => {
  // The accept of the real-environment corpus binds every anchor to managed evidence.
  const withTest = corpusHistory(WITH_TEST);
  const accept = implementationDecision(
    withTest.targetReviewDecisions[0]?.decision as ControllerReviewDecision,
  );
  const implementation = recordsTarget(withTest, accept.targetTaskId);
  deepEqual(
    implementation.units.map((unit) => unit.boundEvidenceIds),
    implementation.units.map(
      (unit) =>
        accept.anchorEvidence?.find((entry) => entry.anchorId === unit.unitId)?.evidenceIds ?? [],
    ),
  );
  equal(
    implementation.units.every((unit) => unit.boundEvidenceIds.length > 0),
    true,
  );
  // Steps are bound through the result's resolution receipts.
  const tested = recordsTarget(withTest, targetIdOf(withTest, "test"));
  deepEqual(
    tested.units.map((unit) => [unit.stepVerdict, unit.boundEvidenceIds.length]),
    [
      ["pass", 1],
      ["pass", 1],
      ["pass", 1],
      ["pass", 1],
      ["pass", 1],
    ],
  );
  // The reworked result's report binds its anchors to evidence resolved at import; a pending accept that binds
  // one anchor to another record adds that record first.
  const reworked = corpusHistory(REWORK);
  const reportedIds = new Set<string>(
    reworked.targetResults[1]?.evidenceResolution.map((entry) => entry.evidenceId),
  );
  const reportBound = recordsTarget(reworked, targetIdOf(reworked, "implementation")).units;
  deepEqual(
    reportBound.map((unit) => unit.boundEvidenceIds.length),
    [2, 2, 1, 1, 2],
  );
  equal(
    reportBound.every((unit) =>
      unit.boundEvidenceIds.every((evidenceId) => reportedIds.has(evidenceId)),
    ),
    true,
  );
  const reworkAccept = implementationDecision(
    reworked.targetReviewDecisions.at(-1)?.decision as ControllerReviewDecision,
  );
  const pending = {
    ...reworkAccept,
    anchorEvidence: [
      { anchorId: "ac-3-status-one-new-entry", evidenceIds: [OTHER_EVIDENCE_ID] as const },
    ],
  };
  deepEqual(
    recordsTarget(corpusHistory(REWORK, 12), reworkAccept.targetTaskId, { pending }).units[2]
      ?.boundEvidenceIds,
    [OTHER_EVIDENCE_ID, ...(reportBound[2]?.boundEvidenceIds ?? [])],
  );
});

test("commit records carry the commit and whether Wakeflow observed it; kinds 3 to 7 hold for old records", () => {
  const history = corpusHistory("2026-11-02-tmux-1.2.0");
  const records = demandJudgmentRecordsOf(history);
  const commitRecord = records.evidence.find((entry) => entry.kind === "commit");
  const target = records.targets[0];
  deepEqual(
    [
      commitRecord?.commit?.observed,
      commitRecord?.commit?.changedPathCount,
      commitRecord?.commit?.truncated,
    ],
    [false, null, false],
  );
  deepEqual(target?.results[0]?.commits, [commitRecord?.commit?.commitOid]);
  equal(target?.commitExpected, true);
  // The anchors are bound to the record of the reported commit (no kind 3); the record has no observation, so
  // what the commit changed is not in the record (kind 5) even though the accept was written by 1.2.0.
  const judgment = judgeDemand(records);
  deepEqual(judgment.attention, [
    { kind: "commits-unobserved", ordinal: 1, unobserved: 1, reported: 1 },
  ]);
  equal(judgment.acceptsBeforeJudgmentFacts, 1);
});

test("a test target counts in the current generation unless a retest of that generation replaced it", () => {
  const history = corpusHistory(WITH_TEST);
  const testSource = history.taskPackages.find((entry) => entry.taskPackage.workType === "test");
  const testState = history.aggregate.state.targetTasks.find((entry) => entry.workType === "test");
  if (
    testSource === undefined ||
    testSource.taskPackage.workType !== "test" ||
    testState === undefined
  ) {
    throw new Error("Expected the test target.");
  }
  deepEqual(
    demandJudgmentRecordsOf(history).targets.map((entry) => [entry.workType, entry.counted]),
    [
      ["implementation", true],
      ["test", true],
    ],
  );
  // A retest of the same generation: the replaced target no longer counts, the retest does.
  const retestTargetId = parseWakeflowDurableIdOfKind(
    "target-task_ffffffff-1111-4111-8111-111111111111",
    "target-task",
  );
  const retestPackageId = parseWakeflowDurableIdOfKind(
    "task-package_ffffffff-1111-4111-8111-111111111111",
    "task-package",
  );
  const retestPackage = {
    ...testSource,
    taskPackage: {
      ...testSource.taskPackage,
      taskPackageId: retestPackageId,
      targetTaskId: retestTargetId,
      lineage: {
        kind: "retest" as const,
        retestsTargetTaskId: testSource.taskPackage.targetTaskId,
        productDefectRemediationId: parseWakeflowDurableIdOfKind(
          "product-defect-remediation_ffffffff-1111-4111-8111-111111111111",
          "product-defect-remediation",
        ),
        authorizationDigest: STAMP_DIGEST,
      },
    },
  };
  const retested = {
    ...history,
    taskPackages: [...history.taskPackages, retestPackage],
    aggregate: {
      ...history.aggregate,
      state: {
        ...history.aggregate.state,
        targetTasks: [
          ...history.aggregate.state.targetTasks,
          {
            targetTaskId: retestTargetId,
            taskPackageId: retestPackageId,
            taskPackageDigest: testState.taskPackageDigest,
            workType: "test" as const,
            windowId: testState.windowId,
            phase: "planned" as const,
          },
        ],
      },
    },
  };
  const records = demandJudgmentRecordsOf(retested);
  deepEqual(
    records.targets.map((entry) => [entry.workType, entry.counted, entry.ordinal]),
    [
      ["implementation", true, 1],
      ["test", false, 2],
      // The retest is planned last: it takes the next number although it has no result yet.
      ["test", true, 3],
    ],
  );
  // The retest speaks for ac-1 to ac-5 although it has no result yet: the replaced generation does not.
  deepEqual(
    judgeDemand(records)
      .criteria.slice(0, 5)
      .map((row) => [row.decidedBy?.targetTaskId, row.conclusion]),
    Array.from({ length: 5 }, () => [retestTargetId, "unknown"]),
  );
  // After a continuation both generations are history: neither counts and the anchors speak again.
  const continued = {
    ...history,
    aggregate: {
      ...history.aggregate,
      state: {
        ...history.aggregate.state,
        continuation: {
          eventId: history.aggregate.lastEvent.eventId,
          kind: "optimization" as const,
          planningRequired: true,
          historicalTestTargetIds: [testState.targetTaskId],
        },
      },
    },
  };
  const afterContinuation = demandJudgmentRecordsOf(continued);
  deepEqual(
    afterContinuation.targets.map((entry) => entry.counted),
    [true, false],
  );
  deepEqual(
    judgeDemand(afterContinuation)
      .criteria.slice(0, 5)
      .map((row) => row.decidedBy?.unitId.startsWith("ac-")),
    [true, true, true, true, true],
  );
});

test("the archive page's questions for a real escalated archive: the question, its options and the answer, timed by Wakeflow", () => {
  const history = corpusHistory(ESCALATED);
  const [source] = history.escalations;
  const [answer] = history.decisionRecords;
  if (source === undefined || answer === undefined)
    throw new Error("corpus has no answered escalation");
  const { questions } = demandArchivePageHistoryOf(history);
  deepEqual(
    questions.questions.map((entry) => [
      entry.path,
      entry.targetTaskId,
      entry.askedAt,
      entry.question,
      entry.options.length,
      entry.answer,
    ]),
    [
      [
        "escalation",
        source.escalation.source.targetTaskId,
        "2026-09-24T23:45:07.776Z",
        source.escalation.issue,
        4,
        {
          answeredAt: "2026-09-24T23:46:52.767Z",
          text: answer.decision.text,
          chosenOption: answer.decision.chosenOption,
        },
      ],
    ],
  );
  equal(questions.blockedBeforeJudgmentFacts, 0);
});
