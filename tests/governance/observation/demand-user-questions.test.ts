import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import type { JudgmentDecisionRecord } from "../../../src/governance/observation/demand-judgment.js";
import {
  demandUserQuestionsOf,
  openUserQuestionsOf,
} from "../../../src/governance/observation/demand-user-questions.js";
import type { ControllerReviewWaitingOn } from "../../../src/governance/review/controller-review-decision-contract.js";

/**
 * 0 级（纯函数）：问过使用者的事（1.4.8）。两个函数只读它们用到的成员，这里按那几个成员手写输入：上报的问题、
 * 选项、建议与回答（按升级的事件标识对上），时刻都取记录的；搁置等使用者的问题连同带回的回答、再次搁置而没有
 * 回答、归档时还没有回答、回答带回来了而问题没有记下、等别的条件的搁置不是问题、写于 1.4.8 之前的搁置只计数；
 * 进度索引只列此刻还搁置着等使用者回答的问题。一份真实归档（golden-replay 里"上报后取消"的那条）走同一条路的
 * 用例在 1 级的 `demand-judgment-records.test.ts` 里。
 */

const TARGET = "target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const OTHER = "target-task_dddddddd-dddd-4ddd-8ddd-dddddddddddd";

function decision(
  overrides: Partial<JudgmentDecisionRecord> &
    Pick<JudgmentDecisionRecord, "targetReviewDecisionId">,
): JudgmentDecisionRecord {
  return {
    reviewedResultId: "target-result_1",
    decision: "blocked",
    decidedAt: "2026-11-30T01:00:00.000Z",
    knowsJudgmentFacts: true,
    checks: [],
    delegatedItems: [],
    waitingOn: null,
    resumption: null,
    residualRisks: [],
    ...overrides,
  };
}

function escalation(eventId: string, targetTaskId: string, recordedAt: string, issue: string) {
  return {
    sourceEvent: { eventId },
    escalation: {
      issue,
      options: [
        { option: "Keep", impact: "No migration." },
        { option: "Remove", impact: "Clients break." },
      ],
      recommendation: "Keep it for one release.",
      source: { targetTaskId },
    },
    recordedAt,
  };
}

const NO_ESCALATIONS = { escalations: [], decisionRecords: [] } as const;

test("上报：问题、选项、建议、回答与选的那项按记录的时刻列出；没有回答的上报照样列出", () => {
  const recorded = demandUserQuestionsOf(
    {
      escalations: [
        escalation("demand-event_1", TARGET, "2026-11-30T00:10:00.000Z", "Keep the old route?"),
        escalation("demand-event_2", OTHER, "2026-11-30T00:20:00.000Z", "Ship on Friday?"),
      ],
      decisionRecords: [
        {
          decision: { escalationEventId: "demand-event_1", text: "Keep it.", chosenOption: "Keep" },
          recordedAt: "2026-11-30T00:11:30.000Z",
        },
      ],
    },
    { targets: [] },
  );
  deepEqual(recorded.questions, [
    {
      path: "escalation",
      targetTaskId: TARGET,
      askedAt: "2026-11-30T00:10:00.000Z",
      question: "Keep the old route?",
      options: [
        { option: "Keep", impact: "No migration." },
        { option: "Remove", impact: "Clients break." },
      ],
      recommendation: "Keep it for one release.",
      answer: { answeredAt: "2026-11-30T00:11:30.000Z", text: "Keep it.", chosenOption: "Keep" },
      followedWithoutAnswer: null,
    },
    {
      path: "escalation",
      targetTaskId: OTHER,
      askedAt: "2026-11-30T00:20:00.000Z",
      question: "Ship on Friday?",
      options: [
        { option: "Keep", impact: "No migration." },
        { option: "Remove", impact: "Clients break." },
      ],
      recommendation: "Keep it for one release.",
      answer: null,
      followedWithoutAnswer: null,
    },
  ]);
  equal(recorded.blockedBeforeJudgmentFacts, 0);
});

test("搁置：带回的回答、再次搁置、还没回答、问题没有记下；等条件的不是问题；1.4.8 之前的搁置只计数；两条路按时刻排", () => {
  const user = (question: string): ControllerReviewWaitingOn => ({ party: "user", question });
  const decisions = [
    decision({
      targetReviewDecisionId: "d1",
      decidedAt: "2026-11-30T01:00:00.000Z",
      waitingOn: user("Keep the legacy route?"),
    }),
    decision({
      targetReviewDecisionId: "d2",
      decidedAt: "2026-11-30T02:00:00.000Z",
      waitingOn: user("Ship it on Friday?"),
      resumption: { previousDecisionId: "d1", kind: "condition-cleared", userAnswer: "Keep it." },
    }),
    decision({
      targetReviewDecisionId: "d3",
      decidedAt: "2026-11-30T03:00:00.000Z",
      waitingOn: user("Rename the flag?"),
      resumption: { previousDecisionId: "d2", kind: "condition-cleared", userAnswer: null },
    }),
    decision({
      targetReviewDecisionId: "d4",
      decidedAt: "2026-11-30T04:00:00.000Z",
      waitingOn: { party: "condition" },
    }),
    decision({
      targetReviewDecisionId: "d5",
      decision: "accept",
      decidedAt: "2026-11-30T05:00:00.000Z",
      resumption: { previousDecisionId: "d4", kind: "condition-cleared", userAnswer: "Yes, go." },
    }),
    decision({
      targetReviewDecisionId: "d0",
      decidedAt: "2026-11-29T00:00:00.000Z",
      knowsJudgmentFacts: false,
    }),
  ];
  const recorded = demandUserQuestionsOf(
    {
      escalations: [escalation("demand-event_1", OTHER, "2026-11-30T02:30:00.000Z", "Escalated?")],
      decisionRecords: [],
    },
    { targets: [{ targetTaskId: TARGET, decisions }] },
  );
  deepEqual(
    recorded.questions.map((entry) => [
      entry.path,
      entry.askedAt.slice(11, 16),
      entry.question,
      entry.answer === null ? null : [entry.answer.answeredAt.slice(11, 16), entry.answer.text],
      entry.followedWithoutAnswer,
    ]),
    [
      ["park", "01:00", "Keep the legacy route?", ["02:00", "Keep it."], null],
      [
        "park",
        "02:00",
        "Ship it on Friday?",
        null,
        { decision: "blocked", at: "2026-11-30T03:00:00.000Z" },
      ],
      ["escalation", "02:30", "Escalated?", null, null],
      ["park", "03:00", "Rename the flag?", null, null],
      // d4 等的是条件；d5 带回了回答，问题因此没有记下，问的时刻取被恢复的那份。
      ["park", "04:00", null, ["05:00", "Yes, go."], null],
    ],
  );
  equal(
    recorded.questions
      .filter((entry) => entry.path === "park")
      .every((entry) => entry.targetTaskId === TARGET && entry.options.length === 0),
    true,
  );
  equal(recorded.blockedBeforeJudgmentFacts, 1);
  deepEqual(demandUserQuestionsOf(NO_ESCALATIONS, { targets: [] }), {
    questions: [],
    blockedBeforeJudgmentFacts: 0,
  });
});

test("进度索引：只列此刻搁置着等使用者回答的问题；等条件的、没写在等谁的、不在搁置阶段的都不列", () => {
  const parked = (phase: string, waitingOn?: ControllerReviewWaitingOn) => ({
    status: "review-decided",
    phase,
    reviewDecision: waitingOn === undefined ? {} : { waitingOn },
  });
  deepEqual(
    openUserQuestionsOf({
      targets: [
        { status: "awaiting-result", phase: "planned" },
        { status: "reported" },
        parked("review-blocked", { party: "user", question: "Keep the legacy route?" }),
        parked("test-review-blocked", { party: "user", question: "Accept the flaky step?" }),
        parked("review-blocked", { party: "condition" }),
        parked("review-blocked"),
        // 已经接受的决定上留着等使用者的成员：不在搁置阶段，不算还在等。
        parked("accepted", { party: "user", question: "Stale?" }),
      ],
    }),
    ["Keep the legacy route?", "Accept the flaky step?"],
  );
  deepEqual(openUserQuestionsOf({ targets: [] }), []);
});
