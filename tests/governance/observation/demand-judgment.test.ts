import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  type AttentionItem,
  type DemandJudgmentRecords,
  type JudgmentCheckRecord,
  type JudgmentDecisionRecord,
  type JudgmentEvidenceRecord,
  type JudgmentResultRecord,
  type JudgmentTargetRecord,
  type JudgmentUnitRecord,
  judgeDemand,
  type UnitJudgment,
} from "../../../src/governance/observation/demand-judgment.js";

/**
 * The judgment of a Demand (1.4.8 design section 4): the rule table over small hand-built records. U1 the unit's
 * own record; U2 the Controller's checks on the current result; U3 how the two combine; U4 a check on an earlier
 * result is a note only; U5 the grounds of the accepting decision; C1 which units speak for a criterion; C2 the
 * weakest unit as a total order; decisions written before 1.4.8; and the seven kinds of "what you need to look
 * at", each with the nearest case that must not raise it, in the two lists of ruling R1 (the decision result's
 * list raises kinds 1 and 2 for every unit of the accepted result, the completion list only for units that speak
 * for their criterion). Level 0 (pure).
 */

const OID_A = "a".repeat(40);
const OID_B = "b".repeat(40);
const OID_C = "c".repeat(40);

function anchor(
  unitId: string,
  anchorStatus: JudgmentUnitRecord["anchorStatus"],
  extra: Partial<JudgmentUnitRecord> = {},
): JudgmentUnitRecord {
  return {
    kind: "anchor",
    unitId,
    criterion: "ac-1",
    anchorStatus,
    stepVerdict: null,
    carried: null,
    boundEvidenceIds: [],
    ...extra,
  };
}

function step(
  unitId: string,
  stepVerdict: JudgmentUnitRecord["stepVerdict"],
  extra: Partial<JudgmentUnitRecord> = {},
): JudgmentUnitRecord {
  return {
    kind: "step",
    unitId,
    criterion: "ac-1",
    anchorStatus: null,
    stepVerdict,
    carried: null,
    boundEvidenceIds: [],
    ...extra,
  };
}

function check(
  outcome: JudgmentCheckRecord["outcome"],
  unitIds: readonly string[],
  establishedBy: JudgmentCheckRecord["establishedBy"] = null,
): JudgmentCheckRecord {
  return { outcome, unitIds, establishedBy };
}

function decision(extra: Partial<JudgmentDecisionRecord> = {}): JudgmentDecisionRecord {
  return {
    targetReviewDecisionId: "decision-1",
    reviewedResultId: "result-1",
    decision: "accept",
    decidedAt: "2026-11-30T10:00:00.000Z",
    knowsJudgmentFacts: true,
    checks: [],
    delegatedItems: [],
    waitingOn: null,
    resumption: null,
    residualRisks: [],
    ...extra,
  };
}

function result(extra: Partial<JudgmentResultRecord> = {}): JudgmentResultRecord {
  return {
    targetResultId: "result-1",
    number: 1,
    superseded: false,
    importedAt: "2026-11-30T09:00:00.000Z",
    commits: [],
    repositoryId: "repository-1",
    disposition: "committed",
    declaredOutside: 0,
    outsidePrompts: null,
    ...extra,
  };
}

function target(extra: Partial<JudgmentTargetRecord> = {}): JudgmentTargetRecord {
  return {
    targetTaskId: "target-1",
    ordinal: 1,
    workType: "implementation",
    phase: "accepted",
    accepted: true,
    counted: true,
    commitExpected: false,
    units: [],
    results: [result()],
    currentResultId: "result-1",
    decisions: [decision()],
    ...extra,
  };
}

function testTarget(extra: Partial<JudgmentTargetRecord> = {}): JudgmentTargetRecord {
  return target({
    targetTaskId: "target-9",
    ordinal: 9,
    workType: "test",
    phase: "test-accepted",
    results: [result({ targetResultId: "result-9", repositoryId: null, disposition: null })],
    currentResultId: "result-9",
    decisions: [decision({ targetReviewDecisionId: "decision-9", reviewedResultId: "result-9" })],
    ...extra,
  });
}

function commitEvidence(
  evidenceId: string,
  commitOid: string,
  extra: Partial<NonNullable<JudgmentEvidenceRecord["commit"]>> = {},
): JudgmentEvidenceRecord {
  return {
    evidenceId,
    kind: "commit",
    commit: {
      repositoryId: "repository-1",
      commitOid,
      observed: true,
      changedPathCount: 3,
      keptPaths: 3,
      truncated: false,
      ...extra,
    },
  };
}

function records(
  targets: readonly JudgmentTargetRecord[],
  extra: Partial<DemandJudgmentRecords> = {},
): DemandJudgmentRecords {
  return { targets, evidence: [], answeredEscalationEventIds: [], criteria: null, ...extra };
}

function unitOf(targetRecord: JudgmentTargetRecord, unitId = "a1"): UnitJudgment {
  const judged = judgeDemand(records([targetRecord])).targets[0]?.units.find(
    (entry) => entry.unitId === unitId,
  );
  if (judged === undefined) throw new Error(`No unit ${unitId}.`);
  return judged;
}

function verdictOf(targetRecord: JudgmentTargetRecord, unitId = "a1") {
  const judged = unitOf(targetRecord, unitId);
  return { conclusion: judged.conclusion, basis: judged.basis };
}

function kinds(items: readonly AttentionItem[]): readonly string[] {
  return items.map((item) => item.kind);
}

test("U1: each anchor row gives the unit's own conclusion and basis", () => {
  // No decision yet (result reported), so the target's own record is all there is.
  const own = (unit: JudgmentUnitRecord, extra: Partial<JudgmentTargetRecord> = {}) =>
    verdictOf(
      target({ accepted: false, phase: "result-reported", decisions: [], units: [unit], ...extra }),
    );
  deepEqual(own(anchor("a1", null), { currentResultId: null, results: [] }), {
    conclusion: "unknown",
    basis: "none",
  });
  // A report of record version 1 holds no anchor results.
  deepEqual(own(anchor("a1", null)), { conclusion: "unknown", basis: "none" });
  deepEqual(own(anchor("a1", "passed")), { conclusion: "met", basis: "target-word" });
  deepEqual(own(anchor("a1", "failed")), { conclusion: "not-met", basis: "target-word" });
  deepEqual(own(anchor("a1", "blocked")), { conclusion: "unknown", basis: "target-word" });
  // The target's own word is that nobody looked: that is no basis at all.
  deepEqual(own(anchor("a1", "not-run")), { conclusion: "unknown", basis: "none" });
});

test("U1: each step row gives the step's own conclusion and basis, a carried baseline counts as met", () => {
  const own = (unit: JudgmentUnitRecord) =>
    verdictOf(
      testTarget({ accepted: false, phase: "test-result-reported", decisions: [], units: [unit] }),
      unit.unitId,
    );
  deepEqual(own(step("ts-1", "pass")), { conclusion: "met", basis: "test-step" });
  deepEqual(own(step("ts-1", "fail")), { conclusion: "not-met", basis: "test-step" });
  deepEqual(own(step("ts-1", "blocked")), { conclusion: "unknown", basis: "test-step" });
  deepEqual(own(step("ts-1", "cannot-conclude")), { conclusion: "unknown", basis: "test-step" });
  const carried = step("ts-1", null, { carried: { attemptOrdinal: 1, targetTaskId: "target-9" } });
  deepEqual(own(carried), { conclusion: "met", basis: "test-step" });
  deepEqual(unitOf(testTarget({ units: [carried] }), "ts-1").carried, {
    attemptOrdinal: 1,
    targetTaskId: "target-9",
  });
  deepEqual(own(step("ts-1", null)), { conclusion: "unknown", basis: "none" });
  deepEqual(
    verdictOf(
      testTarget({ units: [step("ts-1", "pass")], currentResultId: null, decisions: [] }),
      "ts-1",
    ),
    { conclusion: "met", basis: "test-step" },
    "the unit record already says what the current result holds",
  );
});

test("U2: failed beats inconclusive beats passed, and the basis is the strongest of the deciding checks", () => {
  const judged = (checks: readonly JudgmentCheckRecord[]) =>
    verdictOf(target({ units: [anchor("a1", "passed")], decisions: [decision({ checks })] }));
  deepEqual(
    judged([
      check("passed", ["a1"], "own-run"),
      check("failed", ["a1"], "reading"),
      check("inconclusive", ["a1"]),
    ]),
    { conclusion: "not-met", basis: "controller-reading" },
  );
  deepEqual(
    judged([check("passed", ["a1"], "own-run"), check("inconclusive", ["a1"], "reported-runs")]),
    {
      conclusion: "unknown",
      basis: "controller-reported-runs",
    },
  );
  deepEqual(
    judged([
      check("passed", ["a1"], "reading"),
      check("passed", ["a1"], "own-run"),
      check("passed", ["a1"]),
    ]),
    { conclusion: "met", basis: "controller-own-run" },
  );
  deepEqual(judged([check("failed", ["a1"]), check("failed", ["a1"], "reading")]), {
    conclusion: "not-met",
    basis: "controller-reading",
  });
  // A check that names no unit changes nothing.
  deepEqual(judged([check("failed", [], "own-run")]), { conclusion: "met", basis: "target-word" });
  deepEqual(judged([check("failed", ["a2"], "own-run")]), {
    conclusion: "met",
    basis: "target-word",
  });
});

test("U2: the latest decision on the current result that names the unit decides; a parked check stands when the accept names none", () => {
  const parked = decision({
    targetReviewDecisionId: "decision-1",
    decision: "blocked",
    checks: [check("inconclusive", ["a1"], "reading")],
  });
  const settled = decision({
    targetReviewDecisionId: "decision-2",
    checks: [check("passed", ["a1"], "own-run")],
  });
  deepEqual(verdictOf(target({ units: [anchor("a1", "failed")], decisions: [parked, settled] })), {
    conclusion: "met",
    basis: "controller-own-run",
  });
  const silent = decision({ targetReviewDecisionId: "decision-2", checks: [check("passed", [])] });
  deepEqual(verdictOf(target({ units: [anchor("a1", "failed")], decisions: [parked, silent] })), {
    conclusion: "unknown",
    basis: "controller-reading",
  });
});

test("U3: agreeing sources take the stronger basis, a disagreeing check takes its own", () => {
  const passedCheck = decision({ checks: [check("passed", ["a1"], "reading")] });
  deepEqual(verdictOf(target({ units: [anchor("a1", "passed")], decisions: [passedCheck] })), {
    conclusion: "met",
    basis: "controller-reading",
  });
  deepEqual(verdictOf(target({ units: [anchor("a1", "failed")], decisions: [passedCheck] })), {
    conclusion: "met",
    basis: "controller-reading",
  });
  // A step and a check that agree stay a test step: the step's evidence is the stronger source.
  const stepCheck = decision({
    targetReviewDecisionId: "decision-9",
    reviewedResultId: "result-9",
    checks: [check("passed", ["ts-1"], "own-run")],
  });
  deepEqual(
    verdictOf(testTarget({ units: [step("ts-1", "pass")], decisions: [stepCheck] }), "ts-1"),
    {
      conclusion: "met",
      basis: "test-step",
    },
  );
  const failedStepCheck = decision({
    targetReviewDecisionId: "decision-9",
    reviewedResultId: "result-9",
    checks: [check("failed", ["ts-1"], "own-run")],
  });
  deepEqual(
    verdictOf(testTarget({ units: [step("ts-1", "pass")], decisions: [failedStepCheck] }), "ts-1"),
    {
      conclusion: "not-met",
      basis: "controller-own-run",
    },
  );
});

test("U4: a check on an earlier result of the same target is a note, never the conclusion or the basis", () => {
  const judged = unitOf(
    target({
      units: [anchor("a1", "passed")],
      results: [result({ targetResultId: "result-0", number: 1 }), result({ number: 2 })],
      decisions: [
        decision({
          targetReviewDecisionId: "decision-0",
          reviewedResultId: "result-0",
          decision: "rework",
          checks: [check("failed", ["a1"], "own-run")],
        }),
        decision({ targetReviewDecisionId: "decision-1", checks: [check("passed", [])] }),
      ],
    }),
  );
  deepEqual(
    { conclusion: judged.conclusion, basis: judged.basis },
    { conclusion: "met", basis: "target-word" },
  );
  deepEqual(judged.earlierCheck, { resultNumber: 1, outcome: "failed", establishedBy: "own-run" });
  equal(unitOf(target({ units: [anchor("a1", "passed")] })).earlierCheck, null);
});

test("U5: delegated items, a park answer and an answered escalation are grounds, alone and together", () => {
  const groundsOf = (accept: Partial<JudgmentDecisionRecord>, answered: readonly string[] = []) =>
    judgeDemand(
      records([target({ units: [anchor("a1", "failed")], decisions: [decision(accept)] })], {
        answeredEscalationEventIds: answered,
      }),
    ).targets[0]?.units[0]?.grounds;
  deepEqual(groundsOf({ delegatedItems: ["cd-1"] }), [{ kind: "delegated-item", itemId: "cd-1" }]);
  const park = {
    resumption: {
      previousDecisionId: "decision-0",
      kind: "condition-cleared" as const,
      userAnswer: "Keep it.",
    },
  };
  deepEqual(groundsOf(park), [{ kind: "user-answer", path: "park" }]);
  const escalation = {
    resumption: {
      previousDecisionId: "decision-0",
      kind: "decision-recorded" as const,
      escalationEventId: "event-7",
    },
  };
  deepEqual(groundsOf(escalation, ["event-7"]), [{ kind: "user-answer", path: "escalation" }]);
  deepEqual(groundsOf(escalation), [], "an escalation nobody answered is no ground");
  deepEqual(
    groundsOf({
      ...park,
      resumption: { ...park.resumption, userAnswer: null },
      delegatedItems: ["cd-1", "cd-2"],
    }),
    [
      { kind: "delegated-item", itemId: "cd-1" },
      { kind: "delegated-item", itemId: "cd-2" },
    ],
    "a resumption that brings no answer is no ground",
  );
  deepEqual(groundsOf({ ...park, delegatedItems: ["cd-2"] }), [
    { kind: "delegated-item", itemId: "cd-2" },
    { kind: "user-answer", path: "park" },
  ]);
  const unaccepted = judgeDemand(
    records([
      target({
        accepted: false,
        phase: "review-blocked",
        units: [anchor("a1", "failed")],
        decisions: [decision({ decision: "blocked", delegatedItems: ["cd-1"] })],
      }),
    ]),
  ).targets[0]?.units[0];
  deepEqual(unaccepted?.grounds, []);
  equal(unaccepted?.groundsRecorded, true);
});

test("Basis: every one of the eight values is produced by its own record", () => {
  const ofAnchor = (
    status: JudgmentUnitRecord["anchorStatus"],
    checks: readonly JudgmentCheckRecord[],
    knows = true,
  ) =>
    verdictOf(
      target({
        units: [anchor("a1", status)],
        decisions: [decision({ checks, knowsJudgmentFacts: knows })],
      }),
    ).basis;
  deepEqual(
    [
      verdictOf(testTarget({ units: [step("ts-1", "pass")] }), "ts-1").basis,
      ofAnchor("failed", [check("passed", ["a1"], "own-run")]),
      ofAnchor("failed", [check("passed", ["a1"], "reported-runs")]),
      ofAnchor("failed", [check("passed", ["a1"], "reading")]),
      ofAnchor("failed", [check("passed", ["a1"])]),
      ofAnchor("passed", []),
      ofAnchor("not-run", []),
      ofAnchor("passed", [], false),
    ],
    [
      "test-step",
      "controller-own-run",
      "controller-reported-runs",
      "controller-reading",
      "controller-unstated",
      "target-word",
      "none",
      "not-recorded",
    ],
  );
});

test("C1: steps of a counted test target speak for their criterion, anchors otherwise; a retested or superseded target does not count", () => {
  const implementation = target({
    units: [anchor("a1", "failed"), anchor("a2", "passed", { criterion: "ac-2" })],
  });
  const tested = testTarget({ units: [step("ts-1", "pass")] });
  const judgment = judgeDemand(records([implementation, tested]));
  deepEqual(
    judgment.criteria.map((row) => [
      row.criterion,
      row.decidedBy?.unitId,
      row.conclusion,
      row.basis,
    ]),
    [
      ["ac-1", "ts-1", "met", "test-step"],
      ["ac-2", "a2", "met", "target-word"],
    ],
  );
  deepEqual(
    judgment.targets.map((entry) => entry.units.map((unit) => [unit.unitId, unit.speaks])),
    [
      [
        ["a1", false],
        ["a2", true],
      ],
      [["ts-1", true]],
    ],
  );
  // The failed generation that a retest replaced does not outvote its own retest.
  const retested = testTarget({ counted: false, units: [step("ts-1", "fail")] });
  const retest = testTarget({
    targetTaskId: "target-10",
    ordinal: 10,
    units: [step("ts-1", "pass")],
  });
  deepEqual(
    judgeDemand(records([retested, retest])).criteria[0]?.decidedBy?.targetTaskId,
    "target-10",
  );
  // A superseded implementation target is not counted: before any test target the anchors of the others speak.
  const superseded = target({
    counted: false,
    accepted: false,
    phase: "superseded",
    units: [anchor("a1", "failed")],
  });
  const replacement = target({
    targetTaskId: "target-2",
    ordinal: 2,
    units: [anchor("a1", "passed")],
  });
  const row = judgeDemand(records([superseded, replacement])).criteria[0];
  deepEqual(
    [row?.decidedBy?.targetTaskId, row?.conclusion, row?.references.total],
    ["target-2", "met", 1],
  );
});

test("C2: the weakest unit decides the row, key by key, and an unreferenced criterion has no deciding unit", () => {
  const rowOf = (
    units: readonly JudgmentUnitRecord[],
    extra: Partial<JudgmentDecisionRecord> = {},
  ) => judgeDemand(records([target({ units, decisions: [decision(extra)] })])).criteria[0];
  // 1. conclusion: not met below unknown below met.
  equal(
    rowOf([anchor("a1", "passed"), anchor("a2", "blocked"), anchor("a3", "failed")])?.decidedBy
      ?.unitId,
    "a3",
  );
  equal(rowOf([anchor("a1", "passed"), anchor("a2", "blocked")])?.decidedBy?.unitId, "a2");
  // 2. basis strength, with the conclusion equal.
  equal(
    rowOf([anchor("a1", "passed"), anchor("a2", "passed")], {
      checks: [check("passed", ["a1"], "own-run")],
    })?.decidedBy?.unitId,
    "a2",
  );
  // 3. grounds: a unit whose accept names none ranks below one whose accept names one.
  const withGrounds = target({
    targetTaskId: "target-1",
    units: [anchor("a1", "failed")],
    decisions: [decision({ delegatedItems: ["cd-1"] })],
  });
  const without = target({ targetTaskId: "target-2", ordinal: 2, units: [anchor("a9", "failed")] });
  equal(judgeDemand(records([withGrounds, without])).criteria[0]?.decidedBy?.unitId, "a9");
  // 4. target ordinal, no ordinal first.
  const first = target({ targetTaskId: "target-1", ordinal: 1, units: [anchor("a1", "passed")] });
  const second = target({ targetTaskId: "target-2", ordinal: 2, units: [anchor("a1", "passed")] });
  const pendingTarget = target({
    targetTaskId: "target-3",
    ordinal: null,
    accepted: false,
    phase: "rework-requested",
    currentResultId: null,
    units: [anchor("a1", "passed")],
  });
  equal(judgeDemand(records([second, first])).criteria[0]?.decidedBy?.targetTaskId, "target-1");
  equal(
    judgeDemand(records([first, pendingTarget])).criteria[0]?.decidedBy?.targetTaskId,
    "target-3",
  );
  // 5. position in the task package.
  equal(rowOf([anchor("a2", "passed"), anchor("a1", "passed")])?.decidedBy?.unitId, "a2");
  const row = rowOf([anchor("a1", "passed"), anchor("a2", "blocked"), anchor("a3", "failed")]);
  deepEqual(row?.references, { total: 3, met: 1, notMet: 1, unknown: 1 });
  const unreferenced = judgeDemand(records([first], { criteria: ["ac-1", "ac-2"] })).criteria[1];
  deepEqual(unreferenced, {
    criterion: "ac-2",
    conclusion: "unknown",
    basis: "none",
    grounds: [],
    groundsRecorded: true,
    decidedBy: null,
    references: { total: 0, met: 0, notMet: 0, unknown: 0 },
  });
  // Without the requirement text the rows follow the labels: source criteria first, by number.
  const labelled = judgeDemand(
    records([
      target({
        units: [
          anchor("a1", "passed", { criterion: "requirement_x/ac-1" }),
          anchor("a2", "passed", { criterion: "ac-10" }),
          anchor("a3", "passed", { criterion: "ac-2" }),
        ],
      }),
    ]),
  );
  deepEqual(
    labelled.criteria.map((entry) => entry.criterion),
    ["ac-2", "ac-10", "requirement_x/ac-1"],
  );
});

test("Old records: an accept written before 1.4.8 records nothing about anchors, keeps the steps, and raises neither kind 1 nor 2", () => {
  const old = decision({ knowsJudgmentFacts: false });
  const oldImplementation = target({
    units: [anchor("a1", "failed"), anchor("a2", "not-run")],
    decisions: [old],
  });
  const oldTest = testTarget({
    units: [step("ts-1", "pass")],
    decisions: [
      decision({
        targetReviewDecisionId: "decision-9",
        reviewedResultId: "result-9",
        knowsJudgmentFacts: false,
      }),
    ],
  });
  const judgment = judgeDemand(records([oldImplementation, oldTest]));
  deepEqual(
    judgment.targets.flatMap((entry) =>
      entry.units.map((unit) => [unit.unitId, unit.conclusion, unit.basis, unit.groundsRecorded]),
    ),
    [
      ["a1", "not-met", "not-recorded", false],
      ["a2", "unknown", "not-recorded", false],
      ["ts-1", "met", "test-step", false],
    ],
  );
  deepEqual(judgment.attention, []);
  deepEqual(judgment.targets[0]?.attention, []);
  equal(judgment.targets[0]?.acceptedKnowingFacts, false);
  equal(judgment.acceptsBeforeJudgmentFacts, 2);
  // An old accept after an answered escalation still names the answer: old records hold it.
  const answered = judgeDemand(
    records(
      [
        target({
          units: [anchor("a1", "failed")],
          decisions: [
            decision({
              knowsJudgmentFacts: false,
              resumption: {
                previousDecisionId: "decision-0",
                kind: "decision-recorded",
                escalationEventId: "event-7",
              },
            }),
          ],
        }),
      ],
      { answeredEscalationEventIds: ["event-7"] },
    ),
  );
  deepEqual(answered.targets[0]?.units[0]?.grounds, [{ kind: "user-answer", path: "escalation" }]);
});

test("Kind 1: an accepted unit the record says is not met or unknown, with no ground; not raised once a ground is named or the record says met", () => {
  const accepted = (
    units: readonly JudgmentUnitRecord[],
    extra: Partial<JudgmentDecisionRecord> = {},
  ) => judgeDemand(records([target({ units, decisions: [decision(extra)] })])).attention;
  deepEqual(accepted([anchor("a1", "failed")]), [
    {
      kind: "accepted-not-met",
      ordinal: 1,
      criterion: "ac-1",
      unit: "anchor",
      unitId: "a1",
      conclusion: "not-met",
      by: "target",
    },
  ]);
  deepEqual(
    accepted([anchor("a1", "passed")], { checks: [check("inconclusive", ["a1"], "reading")] }).map(
      (item) => (item.kind === "accepted-not-met" ? [item.conclusion, item.by] : []),
    ),
    [["unknown", "controller"]],
  );
  deepEqual(accepted([anchor("a1", "failed")], { delegatedItems: ["cd-1"] }), []);
  deepEqual(
    accepted([anchor("a1", "passed")]),
    [],
    "an anchor reported passed and checked by nobody is not listed",
  );
  deepEqual(
    kinds(
      judgeDemand(
        records([
          target({ accepted: false, phase: "rework-requested", units: [anchor("a1", "failed")] }),
        ]),
      ).attention,
    ),
    [],
    "a target that is not accepted is not listed",
  );
  // A failed check on a step of an accepted test target names the test window's own record as well.
  const stepCheck = decision({
    targetReviewDecisionId: "decision-9",
    reviewedResultId: "result-9",
    checks: [check("failed", ["ts-1"], "own-run")],
  });
  deepEqual(
    judgeDemand(
      records([testTarget({ units: [step("ts-1", "pass")], decisions: [stepCheck] })]),
    ).attention.map((item) => (item.kind === "accepted-not-met" ? [item.unit, item.by] : [])),
    [["step", "controller"]],
  );
});

test("Kind 2: an accepted unit nothing checked; not raised when a check names it", () => {
  const accepted = (
    units: readonly JudgmentUnitRecord[],
    extra: Partial<JudgmentDecisionRecord> = {},
  ) => judgeDemand(records([target({ units, decisions: [decision(extra)] })])).attention;
  deepEqual(accepted([anchor("a1", "not-run"), anchor("a2", null)]), [
    {
      kind: "accepted-unchecked",
      ordinal: 1,
      criterion: "ac-1",
      unit: "anchor",
      unitId: "a1",
      own: "not-run",
    },
    {
      kind: "accepted-unchecked",
      ordinal: 1,
      criterion: "ac-1",
      unit: "anchor",
      unitId: "a2",
      own: "no-result",
    },
  ]);
  deepEqual(
    accepted([anchor("a1", "not-run")], { checks: [check("passed", ["a1"], "own-run")] }),
    [],
  );
  deepEqual(
    kinds(accepted([anchor("a1", "not-run")], { checks: [check("inconclusive", ["a1"])] })),
    ["accepted-not-met"],
    "a check that names it moves it from kind 2 to kind 1",
  );
});

test("R1: the decision list raises kinds 1 and 2 for every unit of the accepted result, the completion list only where the unit speaks", () => {
  const implementation = target({
    units: [anchor("a1", "not-run"), anchor("a2", "failed", { criterion: "ac-2" })],
  });
  const tested = testTarget({ units: [step("ts-1", "pass")] });
  const judgment = judgeDemand(records([implementation, tested]));
  deepEqual(
    judgment.targets[0]?.attention.map((item) => ("unitId" in item ? item.unitId : item.kind)),
    ["a2", "a1"],
    "decision list: kind 1 before kind 2, both anchors",
  );
  deepEqual(
    judgment.attention.map((item) => ("unitId" in item ? item.unitId : item.kind)),
    ["a2"],
    "completion list: the test step speaks for ac-1, so a1 is not listed",
  );
});

test("Kind 3: an anchor bound to a commit no result of its target reported, or in another repository; not raised for a reported commit", () => {
  const judged = (
    boundEvidenceIds: readonly string[],
    evidence: readonly JudgmentEvidenceRecord[],
  ) =>
    judgeDemand(
      records(
        [
          target({
            units: [
              anchor("a1", "passed", { boundEvidenceIds }),
              anchor("a2", "passed", { boundEvidenceIds }),
            ],
            results: [
              result({ targetResultId: "result-0", number: 1, commits: [OID_A] }),
              result({ number: 2, commits: [OID_B] }),
            ],
          }),
        ],
        { evidence },
      ),
    ).attention;
  const observedB = commitEvidence("e-b", OID_B);
  deepEqual(judged(["e-a", "e-b"], [commitEvidence("e-a", OID_A), observedB]), []);
  deepEqual(judged(["e-c"], [observedB, commitEvidence("e-c", OID_C)]), [
    { kind: "bound-commit-unreported", ordinal: 1, commitOid: OID_C, unitIds: ["a1", "a2"] },
  ]);
  deepEqual(
    kinds(
      judged(["e-x"], [observedB, commitEvidence("e-x", OID_B, { repositoryId: "repository-2" })]),
    ),
    ["bound-commit-unreported"],
  );
});

test("Kind 4: outside prompts counted while the report declares none, for every imported result; not raised when one is declared", () => {
  const judged = (
    resultRecord: Partial<JudgmentResultRecord>,
    extra: Partial<JudgmentTargetRecord> = {},
  ) => judgeDemand(records([target({ results: [result(resultRecord)], ...extra })])).attention;
  deepEqual(judged({ outsidePrompts: 2, declaredOutside: 0 }), [
    { kind: "outside-prompts-undeclared", ordinal: 1, resultNumber: 1, results: 1, prompts: 2 },
  ]);
  deepEqual(kinds(judged({ outsidePrompts: 1, declaredOutside: null })), [
    "outside-prompts-undeclared",
  ]);
  deepEqual(judged({ outsidePrompts: 3, declaredOutside: 1 }), []);
  deepEqual(judged({ outsidePrompts: 0, declaredOutside: 0 }), []);
  deepEqual(judged({ outsidePrompts: null, declaredOutside: 0 }), []);
  deepEqual(
    kinds(judged({ outsidePrompts: 1 }, { accepted: false, phase: "rework-requested" })),
    ["outside-prompts-undeclared"],
    "raised whether or not the target was accepted",
  );
});

test("Kind 5: reported commits without an observed commit record, also when the Demand has no commit record at all (L08 G1)", () => {
  const judged = (commits: readonly string[], evidence: readonly JudgmentEvidenceRecord[]) =>
    judgeDemand(records([target({ results: [result({ commits })] })], { evidence })).attention;
  deepEqual(
    judged(
      [OID_A, OID_B],
      [commitEvidence("e-a", OID_A), commitEvidence("e-b", OID_B, { observed: false })],
    ),
    [{ kind: "commits-unobserved", ordinal: 1, unobserved: 1, reported: 2 }],
  );
  deepEqual(judged([OID_A], [commitEvidence("e-a", OID_A)]), []);
  deepEqual(
    judged([OID_A, OID_B], []),
    [{ kind: "commits-unobserved", ordinal: 1, unobserved: 2, reported: 2 }],
    "no commit record in the Demand and at most eight commits: nothing was observed, and the list says so",
  );
  const many = Array.from({ length: 9 }, (_, index) => String(index).repeat(40));
  deepEqual(judged(many, []), [
    { kind: "commits-unobserved", ordinal: 1, unobserved: 9, reported: 9 },
  ]);
});

test("Kind 6: accepted with the change left uncommitted only when the task package asked for a commit", () => {
  const judged = (commitExpected: boolean) =>
    judgeDemand(
      records([target({ commitExpected, results: [result({ disposition: "left-uncommitted" })] })]),
    );
  deepEqual(judged(true).attention, [{ kind: "left-uncommitted", ordinal: 1 }]);
  deepEqual(judged(false).attention, []);
  equal(judged(false).targets[0]?.leftUncommitted, true);
  deepEqual(
    judgeDemand(
      records([target({ commitExpected: true, results: [result({ disposition: "no-changes" })] })]),
    ).attention,
    [],
  );
});

test("Kind 7: a commit record of a reported commit keeps only part of the changed paths; not raised for a whole list", () => {
  const judged = (truncated: boolean) =>
    judgeDemand(
      records([target({ results: [result({ commits: [OID_A] })] })], {
        evidence: [
          commitEvidence("e-a", OID_A, { truncated, changedPathCount: 501, keptPaths: 500 }),
        ],
      }),
    ).attention;
  deepEqual(judged(true), [
    { kind: "changed-paths-truncated", ordinal: 1, commitOid: OID_A, total: 501, kept: 500 },
  ]);
  deepEqual(judged(false), []);
});

test("The completion list is ordered by kind, then target ordinal, then unit position; research has nothing", () => {
  const first = target({
    targetTaskId: "target-1",
    ordinal: 1,
    units: [anchor("a1", "failed"), anchor("a2", "not-run")],
    results: [result({ outsidePrompts: 1 })],
  });
  const second = target({ targetTaskId: "target-2", ordinal: 2, units: [anchor("b1", "failed")] });
  deepEqual(
    judgeDemand(records([first, second])).attention.map((item) => [
      item.kind,
      item.ordinal,
      "unitId" in item ? item.unitId : null,
    ]),
    [
      ["accepted-not-met", 1, "a1"],
      ["accepted-not-met", 2, "b1"],
      ["accepted-unchecked", 1, "a2"],
      ["outside-prompts-undeclared", 1, null],
    ],
  );
  deepEqual(judgeDemand(records([])), {
    targets: [],
    criteria: [],
    attention: [],
    acceptsBeforeJudgmentFacts: 0,
    answersRecorded: 0,
  });
});

test("Answers recorded: answered escalations plus answers brought back to parked results", () => {
  const judgment = judgeDemand(
    records(
      [
        target({
          decisions: [
            decision({ targetReviewDecisionId: "decision-0", decision: "blocked" }),
            decision({
              resumption: {
                previousDecisionId: "decision-0",
                kind: "condition-cleared",
                userAnswer: "Keep it.",
              },
            }),
          ],
        }),
      ],
      { answeredEscalationEventIds: ["event-1", "event-2"] },
    ),
  );
  equal(judgment.answersRecorded, 3);
});

test("Bound evidence is summarised as kinds and counts", () => {
  const judged = unitOf(
    target({
      units: [anchor("a1", "passed", { boundEvidenceIds: ["e-a", "e-t", "e-b", "missing"] })],
    }),
  );
  const unitJudgment = judgeDemand(
    records(
      [
        target({
          units: [anchor("a1", "passed", { boundEvidenceIds: ["e-a", "e-t", "e-b", "missing"] })],
        }),
      ],
      {
        evidence: [
          commitEvidence("e-a", OID_A),
          commitEvidence("e-b", OID_B),
          { evidenceId: "e-t", kind: "test-output", commit: null },
        ],
      },
    ),
  ).targets[0]?.units[0];
  deepEqual(judged.boundKinds, [], "evidence the Demand does not hold is not counted");
  deepEqual(unitJudgment?.boundKinds, [
    { kind: "commit", count: 2 },
    { kind: "test-output", count: 1 },
  ]);
  deepEqual(unitJudgment?.own, { conclusion: "met", basis: "target-word" });
});
