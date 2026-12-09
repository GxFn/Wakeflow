import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import {
  renderDemandAttention,
  renderUnavailableDemandAttention,
} from "../../../src/governance/observation/demand-attention-text.js";
import {
  type AttentionItem,
  judgeDemand,
} from "../../../src/governance/observation/demand-judgment.js";

/**
 * The wording of "what you need to look at" (1.4.8): each of the seven kinds in English and in Chinese, in the
 * completion result's scope ("Target N") and the decision result's ("This result", without the "Target N, "
 * prefix of kinds 1 and 2); the cap of 24 lines and `omitted`; the summaries, with the sentence about accepts
 * written before 1.4.8; and no line carries text an agent wrote. Level 0 (pure).
 */

const OID = `${"0123456789ab"}${"c".repeat(28)}`;

const ITEMS: readonly AttentionItem[] = [
  {
    kind: "accepted-not-met",
    ordinal: 2,
    criterion: "ac-1",
    unit: "anchor",
    unitId: "green",
    conclusion: "not-met",
    by: "target",
  },
  {
    kind: "accepted-unchecked",
    ordinal: 2,
    criterion: "ac-3",
    unit: "step",
    unitId: "ts-3",
    own: "no-result",
  },
  { kind: "bound-commit-unreported", ordinal: 2, commitOid: OID, unitIds: ["a", "b"] },
  { kind: "outside-prompts-undeclared", ordinal: 2, resultNumber: 2, results: 2, prompts: 1 },
  { kind: "commits-unobserved", ordinal: 2, unobserved: 2, reported: 10 },
  { kind: "left-uncommitted", ordinal: 2 },
  { kind: "changed-paths-truncated", ordinal: 2, commitOid: OID, total: 501, kept: 500 },
];

function lines(
  items: readonly AttentionItem[],
  language: "en" | "zh-Hans",
  scope: "demand" | "decision",
): readonly string[] {
  return renderDemandAttention({ items, language, scope, acceptsBeforeJudgmentFacts: 0 }).lines;
}

test("every kind in English, in the completion result's scope", () => {
  deepEqual(lines(ITEMS, "en", "demand"), [
    "Target 2, ac-1 (anchor `green`): accepted, but the record says not met (the target's own report), and the decision names no delegated item and no answer of yours.",
    "Target 2, ac-3 (step `ts-3`): counted as covered, but nothing checked it: the report holds no result for it, and no check of the Controller names it.",
    "Target 2: anchors `a`, `b` are bound to commit record `0123456789ab`, a commit that no result of this target reported.",
    "Target 2, result 2: Wakeflow counted 1 prompt from outside the delivery in the target's session; the report declares none.",
    "Target 2: 2 of 10 reported commits have no commit record with an observation; what they changed is not in the record. Only the first 8 are recorded at import.",
    "Target 2: accepted with the change left uncommitted although the task package asked for a commit; nothing of the change was observed.",
    "Target 2: commit `0123456789ab` changed 501 paths; the record keeps the first 500.",
  ]);
});

test("every kind in Chinese, in the completion result's scope", () => {
  deepEqual(lines(ITEMS, "zh-Hans", "demand"), [
    "目标 2，ac-1（锚点 `green`）：已被接受，而记录里的结论是不成立（目标自己的报告），决定里没有写凭哪一项，也没有你的回答。",
    "目标 2，ac-3（步骤 `ts-3`）：算作已覆盖，但没有任何核对：报告里没有它的结论，Controller 的检查也没有点名它。",
    "目标 2：锚点 `a`、`b` 绑定的提交记录 `0123456789ab` 不在这个目标任何一份结果报告的提交里。",
    "目标 2，第 2 份结果：Wakeflow 在目标会话里数到 1 条投递之外的 prompt，报告一条也没有申报。",
    "目标 2：报告的 10 个提交里有 2 个没有带观察的提交记录，它们改了什么不在记录里。导入时只自动记前 8 个。",
    "目标 2：任务包要求提交，被接受的结果却把改动留着没提交；改了什么没有任何观察。",
    "目标 2：提交 `0123456789ab` 改了 501 条路径，记录里只保留前 500 条。",
  ]);
});

test("the decision result's scope says 'This result' and drops the target prefix of kinds 1 and 2", () => {
  const english = lines(ITEMS, "en", "decision");
  equal(
    english[0],
    "ac-1 (anchor `green`): accepted, but the record says not met (the target's own report), and the decision names no delegated item and no answer of yours.",
  );
  ok(english[1]?.startsWith("ac-3 (step `ts-3`): counted as covered"));
  ok(english[2]?.startsWith("This result: anchors `a`, `b` are bound"));
  ok(english[3]?.startsWith("Result 2 of this target: Wakeflow counted 1 prompt"));
  ok(english[5]?.startsWith("This result: accepted with the change left uncommitted"));
  const chinese = lines(ITEMS, "zh-Hans", "decision");
  ok(chinese[0]?.startsWith("ac-1（锚点 `green`）：已被接受"));
  ok(chinese[2]?.startsWith("这份结果：锚点 `a`、`b`"));
  ok(chinese[3]?.startsWith("这个目标的第 2 份结果：Wakeflow"));
});

test("the other words of kinds 1, 2, 3, 4 and 5 follow the item", () => {
  const variants: readonly AttentionItem[] = [
    {
      kind: "accepted-not-met",
      ordinal: 1,
      criterion: "ac-2",
      unit: "anchor",
      unitId: "x",
      conclusion: "unknown",
      by: "controller",
    },
    {
      kind: "accepted-not-met",
      ordinal: 1,
      criterion: "ac-2",
      unit: "step",
      unitId: "ts-1",
      conclusion: "not-met",
      by: "test-step",
    },
    {
      kind: "accepted-unchecked",
      ordinal: 1,
      criterion: "ac-2",
      unit: "anchor",
      unitId: "x",
      own: "not-run",
    },
    {
      kind: "bound-commit-unreported",
      ordinal: 1,
      commitOid: OID,
      unitIds: ["a", "b", "c", "d", "e", "f"],
    },
    { kind: "bound-commit-unreported", ordinal: 1, commitOid: OID, unitIds: ["a"] },
    { kind: "outside-prompts-undeclared", ordinal: 1, resultNumber: 1, results: 1, prompts: 3 },
    { kind: "commits-unobserved", ordinal: 1, unobserved: 1, reported: 2 },
  ];
  deepEqual(lines(variants, "en", "demand"), [
    "Target 1, ac-2 (anchor `x`): accepted, but the record says unknown (the Controller's own check), and the decision names no delegated item and no answer of yours.",
    "Target 1, ac-2 (step `ts-1`): accepted, but the record says not met (the test step), and the decision names no delegated item and no answer of yours.",
    "Target 1, ac-2 (anchor `x`): counted as covered, but nothing checked it: the target reported it as not run, and no check of the Controller names it.",
    "Target 1: anchors `a`, `b`, `c`, `d` +2 are bound to commit record `0123456789ab`, a commit that no result of this target reported.",
    "Target 1: anchor `a` is bound to commit record `0123456789ab`, a commit that no result of this target reported.",
    "Target 1: Wakeflow counted 3 prompts from outside the delivery in the target's session; the report declares none.",
    "Target 1: 1 of 2 reported commits has no commit record with an observation; what it changed is not in the record.",
  ]);
  deepEqual(lines(variants, "zh-Hans", "demand").slice(0, 3), [
    "目标 1，ac-2（锚点 `x`）：已被接受，而记录里的结论是不知道（Controller 自己的检查），决定里没有写凭哪一项，也没有你的回答。",
    "目标 1，ac-2（步骤 `ts-1`）：已被接受，而记录里的结论是不成立（测试步骤），决定里没有写凭哪一项，也没有你的回答。",
    "目标 1，ac-2（锚点 `x`）：算作已覆盖，但没有任何核对：目标报告没跑，Controller 的检查也没有点名它。",
  ]);
});

test("at most 24 lines; omitted says how many more there are", () => {
  const many: readonly AttentionItem[] = Array.from({ length: 30 }, (_, index) => ({
    kind: "left-uncommitted" as const,
    ordinal: index + 1,
  }));
  const rendered = renderDemandAttention({
    items: many,
    language: "en",
    scope: "demand",
    acceptsBeforeJudgmentFacts: 0,
  });
  equal(rendered.lines.length, 24);
  equal(rendered.omitted, 6);
  equal(rendered.state, "listed");
  equal(rendered.summary, "30 things in this Demand's record need your attention:");
  ok(rendered.lines[23]?.startsWith("Target 24: "));
});

test("the summaries in both languages, both scopes, and the sentence about accepts written before 1.4.8", () => {
  const summary = (
    items: readonly AttentionItem[],
    language: "en" | "zh-Hans",
    scope: "demand" | "decision",
    acceptsBeforeJudgmentFacts = 0,
  ) => renderDemandAttention({ items, language, scope, acceptsBeforeJudgmentFacts }).summary;
  const one = ITEMS.slice(5, 6);
  deepEqual(
    [
      summary([], "en", "demand"),
      summary(one, "en", "demand"),
      summary([], "en", "decision"),
      summary(ITEMS, "en", "decision"),
      summary([], "en", "demand", 1),
      summary(one, "en", "demand", 2),
    ],
    [
      "Nothing in this Demand's record needs your attention.",
      "1 thing in this Demand's record needs your attention:",
      "This accept leaves nothing in the record that needs the user's attention.",
      "This accept leaves 7 things in the record that need the user's attention; completion lists those the Demand's outcome rests on:",
      "Nothing in this Demand's record needs your attention. 1 accept was written before 1.4.8 and does not record what it rested on.",
      "1 thing in this Demand's record needs your attention: 2 accepts were written before 1.4.8 and do not record what they rested on.",
    ],
  );
  deepEqual(
    [
      summary([], "zh-Hans", "demand"),
      summary(one, "zh-Hans", "demand"),
      summary([], "zh-Hans", "decision"),
      summary(ITEMS, "zh-Hans", "decision"),
      summary([], "zh-Hans", "demand", 3),
    ],
    [
      "这条 Demand 的记录里没有需要你看的。",
      "这条 Demand 的记录里有 1 处需要你看：",
      "这次接受没有在记录里留下需要使用者看的事。",
      "这次接受在记录里留下 7 处需要使用者看的事；完成时列出的是 Demand 的结果所依的那些：",
      "这条 Demand 的记录里没有需要你看的。有 3 个接受决定写于 1.4.8 之前，没有记录凭什么接受。",
    ],
  );
  equal(
    renderDemandAttention({
      items: [],
      language: "en",
      scope: "demand",
      acceptsBeforeJudgmentFacts: 0,
    }).state,
    "none",
  );
  deepEqual(renderUnavailableDemandAttention("en"), {
    state: "unavailable",
    summary:
      "The archive could not be read back, so this list was not computed; the page lists it at the first refresh that can read the archive.",
    lines: [],
    omitted: 0,
  });
  equal(
    renderUnavailableDemandAttention("zh-Hans").summary,
    "归档没能读回，这份清单没有算出来；页面在第一次读得出归档的刷新时列出它。",
  );
});

test("no line carries text an agent wrote: questions, answers and risks stay out of the list", () => {
  const sentinel = "AGENT-WRITTEN-SENTINEL";
  const judgment = judgeDemand({
    targets: [
      {
        targetTaskId: "target-1",
        ordinal: 1,
        workType: "implementation",
        phase: "accepted",
        accepted: true,
        counted: true,
        commitExpected: true,
        units: [
          {
            kind: "anchor",
            unitId: "a1",
            criterion: "ac-1",
            anchorStatus: "failed",
            stepVerdict: null,
            carried: null,
            boundEvidenceIds: [],
          },
        ],
        results: [
          {
            targetResultId: "result-1",
            number: 1,
            superseded: false,
            importedAt: "2026-11-30T09:00:00.000Z",
            commits: [],
            repositoryId: "repository-1",
            disposition: "left-uncommitted",
            declaredOutside: 0,
            outsidePrompts: 2,
          },
        ],
        currentResultId: "result-1",
        decisions: [
          {
            targetReviewDecisionId: "decision-0",
            reviewedResultId: "result-1",
            decision: "blocked",
            decidedAt: "2026-11-30T09:30:00.000Z",
            knowsJudgmentFacts: true,
            checks: [],
            delegatedItems: [],
            waitingOn: { party: "user", question: `${sentinel} question` },
            resumption: null,
            residualRisks: [`${sentinel} risk`],
          },
          {
            targetReviewDecisionId: "decision-1",
            reviewedResultId: "result-1",
            decision: "accept",
            decidedAt: "2026-11-30T10:00:00.000Z",
            knowsJudgmentFacts: true,
            checks: [{ outcome: "inconclusive", unitIds: ["a1"], establishedBy: "reading" }],
            delegatedItems: [],
            waitingOn: null,
            resumption: {
              previousDecisionId: "decision-0",
              kind: "condition-cleared",
              userAnswer: null,
            },
            residualRisks: [`${sentinel} risk`],
          },
        ],
      },
    ],
    evidence: [],
    answeredEscalationEventIds: [],
    criteria: null,
  });
  for (const language of ["en", "zh-Hans"] as const) {
    const rendered = renderDemandAttention({
      items: judgment.attention,
      language,
      scope: "demand",
      acceptsBeforeJudgmentFacts: judgment.acceptsBeforeJudgmentFacts,
    });
    equal(rendered.lines.length, 3);
    ok(rendered.lines.every((line) => !line.includes(sentinel)));
    ok(!rendered.summary.includes(sentinel));
  }
});
