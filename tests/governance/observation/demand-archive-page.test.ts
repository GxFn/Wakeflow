import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";

import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import {
  DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS,
  type DemandArchivePageFacts,
  type DemandArchivePageTarget,
  demandArchivePageLine,
  demandArchivePageMarker,
  demandArchiveResultAccountsOf,
  renderDemandArchivePage,
} from "../../../src/governance/observation/demand-archive-page.js";
import { renderDemandAttention } from "../../../src/governance/observation/demand-attention-text.js";
import {
  type AttentionItem,
  type CriterionJudgment,
  type DemandJudgment,
  type JudgmentBasis,
  judgeDemand,
  type TargetJudgment,
  type UnitJudgment,
} from "../../../src/governance/observation/demand-judgment.js";
import type { DemandUserQuestion } from "../../../src/governance/observation/demand-user-questions.js";
import { parseTargetSessionPromptObservation } from "../../../src/governance/result/target-session-prompts.js";
import {
  type LedgerHistoryEntry,
  renderLedgerHistoryIndex,
} from "../../../src/governance/observation/ledger-reading-pages.js";

/**
 * 0 级（纯函数）：已归档 Demand 的人读页面与历史索引的渲染（open-items I22，1.4 第 3 段；1.4.8 第 3 版）。
 * 页面有十段，"需要你看的"在最前：它印判断函数列出的矛盾（与完成的返回同一份措辞），验收条目表印判断函数按条目
 * 给出的结论、依据与凭什么接受，问过你的事列出上报与搁置两条路的问题、回答与等待（搁置的是上界），改了什么只有
 * 提交与提交记录的事实，验证了什么带逐条的结论与依据、报告里的验证行与决定里 1.4.8 的成员，时间线按目标，还剩
 * 什么带之前几轮的剩余风险。来自 Agent 的文字开不出标签、注释、链接、标题或表格列；记录版本 1 的报告与 1.4.8 之前
 * 的决定明说"未记录"；读不出评审历史的归档照样出一页；短的那一档保留"需要你看的"并说明还有多少没显示；历史
 * 索引新的在前，页面不是当前渲染的那一行不给链接。真实归档上的读写在能力级的 reading-pages 测试里。
 */

const DEMAND_ID = "demand_11111111-1111-4111-8111-111111111111";
const OTHER_DEMAND_ID = "demand_22222222-2222-4222-8222-222222222222";
const REQUIREMENT_ID = "requirement_33333333-3333-4333-8333-333333333333";
const TARGET_ID = "target-task_44444444-4444-4444-8444-444444444444";
const PENDING_ID = "target-task_66666666-6666-4666-8666-666666666666";
const MANIFEST_DIGEST = computeCanonicalJsonSha256Digest({ seed: "manifest" });

function unit(
  overrides: Partial<UnitJudgment> & Pick<UnitJudgment, "unitId" | "criterion">,
): UnitJudgment {
  return {
    kind: "anchor",
    conclusion: "met",
    basis: "target-word",
    grounds: [],
    groundsRecorded: true,
    own: { conclusion: "met", basis: "target-word" },
    earlierCheck: null,
    carried: null,
    boundKinds: [],
    speaks: true,
    ...overrides,
  };
}

function targetJudgment(overrides: Partial<TargetJudgment> = {}): TargetJudgment {
  return {
    targetTaskId: TARGET_ID,
    ordinal: 1,
    workType: "implementation",
    accepted: true,
    acceptedKnowingFacts: true,
    commitExpected: true,
    leftUncommitted: false,
    units: [
      unit({
        unitId: "ac-1",
        criterion: "ac-1",
        basis: "controller-own-run",
        boundKinds: [
          { kind: "commit", count: 1 },
          { kind: "test-output", count: 1 },
        ],
      }),
      unit({
        unitId: "ac-2",
        criterion: "ac-2",
        conclusion: "unknown",
        basis: "none",
        grounds: [{ kind: "delegated-item", itemId: "cd-1" }],
        own: { conclusion: "unknown", basis: "none" },
        earlierCheck: { resultNumber: 1, outcome: "failed", establishedBy: "reading" },
      }),
    ],
    attention: [],
    ...overrides,
  };
}

function criterion(
  overrides: Partial<CriterionJudgment> & Pick<CriterionJudgment, "criterion">,
): CriterionJudgment {
  return {
    conclusion: "met",
    basis: "target-word",
    grounds: [],
    groundsRecorded: true,
    decidedBy: { ordinal: 1, targetTaskId: TARGET_ID, unitId: overrides.criterion, accepted: true },
    references: { total: 1, met: 1, notMet: 0, unknown: 0 },
    ...overrides,
  };
}

const UNOBSERVED_COMMIT: AttentionItem = {
  kind: "commits-unobserved",
  ordinal: 1,
  unobserved: 1,
  reported: 2,
};

function judgment(overrides: Partial<DemandJudgment> = {}): DemandJudgment {
  return {
    targets: [targetJudgment()],
    criteria: [
      criterion({ criterion: "ac-1", basis: "controller-own-run" }),
      criterion({
        criterion: "ac-2",
        conclusion: "unknown",
        basis: "none",
        grounds: [{ kind: "delegated-item", itemId: "cd-1" }],
        references: { total: 1, met: 0, notMet: 0, unknown: 1 },
      }),
    ],
    attention: [UNOBSERVED_COMMIT],
    acceptsBeforeJudgmentFacts: 0,
    answersRecorded: 2,
    ...overrides,
  };
}

function target(overrides: Partial<DemandArchivePageTarget> = {}): DemandArchivePageTarget {
  return {
    targetTaskId: TARGET_ID,
    workType: "implementation",
    phase: "accepted",
    accepted: true,
    objective: "Add the sample endpoint.",
    repositoryId: "repository_55555555-5555-4555-8555-555555555555",
    anchors: [
      {
        anchorId: "ac-1",
        claim: "The endpoint answers 200.",
        result: { status: "passed", observed: "curl returned 200." },
      },
      {
        anchorId: "ac-2",
        claim: "The unit test passes.",
        result: { status: "not-run", observed: "No runner in this checkout." },
      },
    ],
    report: {
      outcome: "completed",
      summary: "Added the route and its test.",
      branch: "wakeflow/sample",
      commits: [
        "0000000000000000000000000000000000000000",
        "1111111111111111111111111111111111111111",
      ],
      risks: ["The route has no rate limit."],
      outsideInstructions: [
        { source: "user", summary: "Also rename the file.", handling: "declined" },
      ],
      test: null,
    },
    decisions: [
      {
        decision: "rework",
        decidedAt: "2026-11-17T00:07:00.000Z",
        rationale: "The test was missing.",
        delegatedItems: [],
        checks: [
          {
            method: "Read the diff",
            outcome: "failed",
            observation: "No test file.",
            unitIds: [],
            establishedBy: null,
          },
        ],
        blockingReasons: ["missing test"],
        residualRisks: ["The fixture data is synthetic."],
      },
      {
        decision: "accept",
        decidedAt: "2026-11-17T00:12:40.000Z",
        rationale: "Re-ran the test; it passes.",
        delegatedItems: ["cd-1"],
        checks: [
          {
            method: "npm test",
            outcome: "passed",
            observation: "1 passed.",
            unitIds: ["ac-1"],
            establishedBy: "own-run",
          },
        ],
        blockingReasons: [],
        residualRisks: ["Rate limiting is still open."],
      },
    ],
    sessionPrompts: parseTargetSessionPromptObservation({
      status: "observed",
      reason: null,
      from: "2026-11-17T00:03:00.000Z",
      until: "2026-11-17T00:10:40.000Z",
      permitPrompts: 1,
      nudgePrompts: 1,
      outsidePrompts: 2,
      outsideAt: ["2026-11-17T00:05:00.000Z", "2026-11-17T00:06:30.000Z"],
    }),
    earlierResults: [],
    judgment: targetJudgment(),
    verification: [
      { resultNumber: 1, current: false, lines: ["baseline: npm test, 3 failed"] },
      {
        resultNumber: 2,
        current: true,
        lines: ["after: npm test, 0 failed", "compared: the 3 failures are fixed"],
      },
    ],
    change: {
      disposition: "committed",
      reported: 2,
      observed: 1,
      unreportedRecords: 0,
      changedPaths: 3,
      distinctPaths: 3,
      directories: [
        { directory: "src", count: 2 },
        { directory: "", count: 1 },
      ],
      patchBytes: 2048,
      earlierCommits: 1,
    },
    ...overrides,
  };
}

const ESCALATION: DemandUserQuestion = {
  path: "escalation",
  targetTaskId: TARGET_ID,
  askedAt: "2026-11-17T00:07:30.000Z",
  question: "Keep the old route?",
  options: [
    { option: "Keep", impact: "No migration." },
    { option: "Remove", impact: "Clients break." },
  ],
  recommendation: "Keep it for one release.",
  answer: { answeredAt: "2026-11-17T00:09:00.000Z", text: "Keep it.", chosenOption: "Keep" },
  followedWithoutAnswer: null,
};

const PARK: DemandUserQuestion = {
  path: "park",
  targetTaskId: TARGET_ID,
  askedAt: "2026-11-17T00:11:00.000Z",
  question: "Is a 2 s timeout fine?",
  options: [],
  recommendation: null,
  answer: { answeredAt: "2026-11-17T02:41:00.000Z", text: "Yes.", chosenOption: null },
  followedWithoutAnswer: null,
};

function facts(overrides: Partial<DemandArchivePageFacts> = {}): DemandArchivePageFacts {
  return {
    demandId: DEMAND_ID,
    revision: "0000000012",
    outcome: "completed",
    archivedAt: "2026-11-17T00:13:00.000Z",
    manifestDigest: MANIFEST_DIGEST,
    identity: {
      title: "Sample endpoint",
      goal: "Ship the sample endpoint end to end.",
      completionDefinition: "The route answers and its test passes.",
      demandType: "requirement",
      requirementId: REQUIREMENT_ID,
      recordDigest: computeCanonicalJsonSha256Digest({ seed: "requirement" }),
    },
    verify: { gateCount: 14, failedCount: 0 },
    evidenceCount: 2,
    targets: [target()],
    pending: [],
    measures: {
      eventCommits: 9,
      resultImports: 2,
      targets: 1,
      authoredBytes: { total: 900, taskPackages: 600, decisions: 300, perTarget: 900 },
      reviewSeconds: { values: [240, 120], median: 180 },
    },
    judgment: judgment(),
    criterionTexts: new Map([
      ["ac-1", "The endpoint answers 200."],
      ["ac-2", "The unit test passes."],
    ]),
    delegatedItemTexts: new Map([["cd-1", "Skip the unit test when the runner is missing."]]),
    questions: { questions: [ESCALATION, PARK], blockedBeforeJudgmentFacts: 0 },
    timeline: [
      {
        targetTaskId: TARGET_ID,
        rows: [
          { at: "2026-11-17T00:01:00.000Z", step: { kind: "planned" } },
          { at: "2026-11-17T00:02:00.000Z", step: { kind: "delivery-prepared" } },
          {
            at: "2026-11-17T00:03:00.000Z",
            step: { kind: "delivery-outcome", disposition: "accepted", evidence: "hook-record" },
          },
          {
            at: "2026-11-17T00:04:30.000Z",
            step: { kind: "result-imported", resultNumber: 1, outcome: "completed" },
          },
          { at: "2026-11-17T00:07:00.000Z", step: { kind: "decided", decision: "rework" } },
          { at: "2026-11-17T00:07:30.000Z", step: { kind: "escalated" } },
          { at: "2026-11-17T00:09:00.000Z", step: { kind: "answer-recorded" } },
        ],
        deliveryToResultSeconds: 90,
        resultToDecisionSeconds: 9000,
      },
    ],
    commitRecords: 1,
    ...overrides,
  };
}

const SECTIONS_EN = [
  "## What you need to look at",
  "## What was asked",
  "## Acceptance criteria",
  "## Questions put to you",
  "## What changed",
  "## What was verified",
  "## Instructions outside the task package",
  "## Timeline",
  "## What remains",
  "## Measures",
];

const SECTIONS_ZH = [
  "## 需要你看的",
  "## 要求了什么",
  "## 验收条目",
  "## 问过你的事",
  "## 改了什么",
  "## 验证了什么",
  "## 任务包之外的指示",
  "## 时间线",
  "## 还剩什么",
  "## 度量",
];

function inOrder(page: string, headings: readonly string[]): boolean {
  const positions = headings.map((heading) => page.indexOf(`\n${heading}\n`));
  return positions.every(
    (position, index) => position !== -1 && position > (positions[index - 1] ?? -1),
  );
}

/** 一段的正文：从段名到下一个段名之前。 */
function section(page: string, heading: string): string {
  const start = page.indexOf(`\n${heading}\n`);
  if (start === -1) return "";
  const next = page.indexOf("\n## ", start + heading.length + 2);
  return page.slice(start, next === -1 ? undefined : next);
}

test("页面有十段，按固定顺序，需要你看的在最前；每一段说的是归档里有的东西", () => {
  const page = renderDemandArchivePage(facts(), "en");
  ok(page.startsWith("# Demand: Sample endpoint\n"), page);
  ok(page.indexOf(demandArchivePageMarker("en", MANIFEST_DIGEST)) < page.indexOf("\n## "));
  ok(inOrder(page, SECTIONS_EN), page);
  equal(page.split("\n## ").length - 1, 10);
  // 头部：归档包才是记录；链到需求包与历史索引（相对路径，页面在 archives/<demandId>/ 下）。
  ok(page.includes("Generated from the sealed archive beside this page (`0000000012/`)."));
  ok(page.includes(`- Demand: \`${DEMAND_ID}\` (requirement)`));
  ok(page.includes("- Outcome: completed · archived 2026-11-17T00:13:00.000Z"));
  ok(page.includes(`[\`${REQUIREMENT_ID}\`](../../requirements/${REQUIREMENT_ID}/)`));
  ok(page.includes("[Demand history](../../history.md)"));
  // 需要你看的：判断函数的清单，与完成的返回同样的措辞。
  equal(
    section(page, "## What you need to look at"),
    "\n## What you need to look at\n\n> Only contradictions in the record are listed: an accept the record does not explain, and places where what changed was not observed. A weak basis alone is not listed; the table below shows it.\n\n- Target 1: 1 of 2 reported commits has no commit record with an observation; what it changed is not in the record.\n",
  );
  // 要求了什么：目标、完成定义、每个目标的任务与锚点主张。
  ok(page.includes("Ship the sample endpoint end to end."));
  ok(page.includes("**Done when:** The route answers and its test passes."));
  ok(page.includes("- `ac-1` The endpoint answers 200."));
  // 验收条目：每条一行，结论、依据、凭什么接受与取自哪里都是判断函数给的；点名的 cd-N 在表下印原文。
  ok(
    page.includes(
      "| Criterion | Text | Conclusion | Basis | Accepted on | Taken from |\n| --- | --- | --- | --- | --- | --- |\n| `ac-1` | The endpoint answers 200. | met | the Controller ran it | — | Target 1 · `ac-1` |\n| `ac-2` | The unit test passes. | unknown | nothing | `cd-1` | Target 1 · `ac-2` |\n\n- `cd-1`: Skip the unit test when the runner is missing.\n",
    ),
    page,
  );
  // 问过你的事：上报与搁置各一条，回答与等待；搁置的等待是上界。
  ok(
    page.includes(
      "1. **escalated** · Target 1 · 2026-11-17T00:07:30.000Z — Keep the old route?\n   - options: Keep (No migration.); Remove (Clients break.)\n   - recommended: Keep it for one release.\n   - answered 2026-11-17T00:09:00.000Z: Keep it. (chosen: Keep)\n   - waited 90 s (question recorded to answer recorded)\n2. **parked** · Target 1 · 2026-11-17T00:11:00.000Z — Is a 2 s timeout fine?\n   - answered: Yes.\n   - at most 2 h 30 min (parked to resumed; an upper bound: the question may have been put later and answered earlier)\n",
    ),
    page,
  );
  // 改了什么：分支、最后一次提交、目标自己的摘要，以及提交与提交记录的事实；不猜路径是什么。
  ok(
    page.includes(
      "- **Target 1** · accepted · completed · branch `wakeflow/sample` · commit `1111111111111111111111111111111111111111`\n  Added the route and its test.\n  - 2 commits reported; 1 with a commit record that carries Wakeflow's observation\n  - changed paths: 3 over the observed commits (a path changed in two commits counts twice); in the kept lists 3 distinct, by top-level directory: src 2, (root) 1\n  - patch size, added up per commit: 2048 bytes\n  - earlier results reported 1 other commit\n",
    ),
    page,
  );
  ok(page.includes("> Facts only: the commits the report names"));
  // 验证了什么：逐条的目标结论与判断函数的结论、依据、绑定的证据；更早一轮的检查是注记。
  ok(
    page.includes(
      "| Anchor | Claim | Target's result | Observed | Conclusion | Basis | Bound evidence |\n| --- | --- | --- | --- | --- | --- | --- |\n| `ac-1` | The endpoint answers 200. | passed | curl returned 200. | met | the Controller ran it | commit 1, test-output 1 |\n| `ac-2` | The unit test passes. | not-run | No runner in this checkout. | unknown | nothing | — |\n\n- `ac-2`: the Controller's last check of it was on result 1 (failed, read it); not checked again on the current result\n",
    ),
    page,
  );
  // 报告里的验证行原样印：当前结果的在前，更早的标明第几份。
  ok(
    page.includes(
      "Verification lines in the report (the target's words, not observed by Wakeflow):\n\n- after: npm test, 0 failed\n- compared: the 3 failures are fixed\n- result 1: baseline: npm test, 3 failed\n",
    ),
    page,
  );
  // 决定：1.4.8 的成员在的时候印出来，不在的时候行不变。
  ok(page.includes("1. **rework** · 2026-11-17T00:07:00.000Z — The test was missing.\n"));
  ok(page.includes("   - check (failed): Read the diff → No test file."));
  ok(
    page.includes(
      "2. **accept** · 2026-11-17T00:12:40.000Z — Re-ran the test; it passes. · under `cd-1`\n   - check (passed · ran it · `ac-1`): npm test → 1 passed.\n",
    ),
    page,
  );
  ok(page.includes("- Managed evidence records: 2"));
  ok(page.includes("- Verification when archived: 14 gates, 0 failed"));
  // 任务包之外的指示单独一栏（ADR-0030 决定 7）：目标的申报与 Wakeflow 自己的观察并排，各自标明出处。
  ok(
    page.includes(
      "## Instructions outside the task package\n\n> Two accounts side by side: what each target declared it was told to do outside its task package, and what Wakeflow itself counted in the target's session. Neither replaces the other.\n\n- Target 1: declared by the target (user, declined) — Also rename the file.\n- Target 1: observed by Wakeflow between landing and result import: 2 prompts from outside the delivery, 1 carrying a Wakeflow permit, 1 matching a continue phrase the Controller pushed (at 2026-11-17T00:05:00.000Z, 2026-11-17T00:06:30.000Z)\n",
    ),
    page,
  );
  // 时间线：每个目标的步骤与时刻，最后一次投递的两段时长。
  equal(
    section(page, "## Timeline"),
    "\n## Timeline\n\n> Times are when Wakeflow recorded each step.\n\n### Target 1\n\n- 2026-11-17T00:01:00.000Z · planned\n- 2026-11-17T00:02:00.000Z · delivery prepared\n- 2026-11-17T00:03:00.000Z · landing recorded (hook-record)\n- 2026-11-17T00:04:30.000Z · result 1 imported (completed)\n- 2026-11-17T00:07:00.000Z · decided: rework\n- 2026-11-17T00:07:30.000Z · escalated\n- 2026-11-17T00:09:00.000Z · answer recorded\n\ndelivery to result: 90 s · result to decision: 2 h 30 min\n",
  );
  // 还剩什么：最后一次决定的剩余风险；之前几轮的标明是第几个决定；目标报告的风险；记录下来的分支。
  ok(page.includes("- Target 1: Residual risk — Rate limiting is still open."));
  ok(
    page.includes(
      "- Target 1: residual risk recorded by decision 1 of 2 (an earlier round; it may be resolved since) — The fixture data is synthetic.",
    ),
    page,
  );
  ok(page.includes("- Target 1: Risk the target reported — The route has no rate limit."));
  ok(page.includes("Branch `wakeflow/sample` was recorded by the accepted result"));
  // 度量：留下记录的步数不是调用数，页面自己说明。
  ok(page.includes("Recorded steps: 9 event commits, 2 of them result imports by target windows."));
  ok(page.includes("this is not the number of tool calls"));
  ok(page.includes("900 bytes over 1 target, 900 per target."));
  ok(page.includes("median 180 s (240, 120)."));
  ok(page.endsWith("\n") && !page.endsWith("\n\n"));
});

test("中文工作区的页面用中文的十个段名与新的措辞，标记带语言；同一份事实两种语言的标记不同", () => {
  const page = renderDemandArchivePage(facts(), "zh-Hans");
  ok(inOrder(page, SECTIONS_ZH), page);
  ok(page.includes("本页由旁边封存的归档包（`0000000012/`）生成。"));
  ok(
    page.includes(
      "- 目标 1：报告的 2 个提交里有 1 个没有带观察的提交记录，它们改了什么不在记录里。",
    ),
  );
  ok(page.includes("| 条目 | 原文 | 结论 | 依据 | 凭什么接受 | 取自 |"));
  ok(
    page.includes(
      "| `ac-1` | The endpoint answers 200. | 成立 | Controller 自己跑的 | — | 目标 1 · `ac-1` |",
    ),
  );
  ok(
    page.includes("| `ac-2` | The unit test passes. | 不知道 | 没有 | `cd-1` | 目标 1 · `ac-2` |"),
  );
  ok(page.includes("1. **上报** · 目标 1 · 2026-11-17T00:07:30.000Z — Keep the old route?"), page);
  ok(page.includes("   - 选项: Keep (No migration.)；Remove (Clients break.)"), page);
  ok(page.includes("   - 2026-11-17T00:09:00.000Z 的回答：Keep it.（选的是：Keep）"), page);
  ok(page.includes("   - 等了 90 秒（从记下问题到记下回答）"));
  ok(page.includes("2. **搁置** · 目标 1 · 2026-11-17T00:11:00.000Z — Is a 2 s timeout fine?"));
  ok(
    page.includes("   - 至多 2 小时 30 分钟（从搁置到恢复；这是上界：问得可能更晚，答得可能更早）"),
  );
  ok(page.includes("  - 报告了 2 个提交；其中 1 个有带 Wakeflow 观察的提交记录"));
  ok(page.includes("按顶层目录：src 2、（根目录） 1"), page);
  ok(page.includes("| 锚点 | 主张 | 目标的结论 | 实际看到的 | 结论 | 依据 | 绑定的证据 |"));
  ok(
    page.includes(
      "- `ac-2`: Controller 上一次核它是在第 1 份结果上（failed，读的）；当前这份结果上没有再核",
    ),
    page,
  );
  ok(page.includes("报告里的验证行（目标的原话，不是 Wakeflow 观察到的）："));
  ok(page.includes("- 第 1 份结果: baseline: npm test, 3 failed"), page);
  ok(page.includes("Re-ran the test; it passes. · 依 `cd-1`"));
  ok(page.includes("   - 检查 (passed · 自己跑的 · `ac-1`): npm test → 1 passed."), page);
  ok(page.includes("- 2026-11-17T00:03:00.000Z · 落地已记录（hook-record）"));
  ok(page.includes("投递到结果：90 秒 · 结果到决定：2 小时 30 分钟"));
  ok(
    page.includes(
      "- 目标 1: 第 1 个决定（共 2 个）记下的剩余风险（之前的一轮，可能已经解决） — The fixture data is synthetic.",
    ),
    page,
  );
  ok(page.includes("留下记录的步数：9 次事件提交，其中 2 次是目标窗口导入结果。"));
  ok(page.includes(demandArchivePageMarker("zh-Hans", MANIFEST_DIGEST)));
  equal(page.includes(demandArchivePageMarker("en", MANIFEST_DIGEST)), false);
});

test("需要你看的与完成的返回是同一份：判断函数算出的清单原样成行；没有时只有一句", () => {
  // 一个被接受的实现目标：锚点 `probe` 目标报告没跑，接受的决定知道判断事实、没写凭什么——第二种。
  const computed = judgeDemand({
    targets: [
      {
        targetTaskId: TARGET_ID,
        ordinal: 1,
        workType: "implementation",
        phase: "accepted",
        accepted: true,
        counted: true,
        commitExpected: true,
        units: [
          {
            kind: "anchor",
            unitId: "probe",
            criterion: "ac-1",
            anchorStatus: "not-run",
            stepVerdict: null,
            carried: null,
            boundEvidenceIds: [],
          },
        ],
        results: [
          {
            targetResultId: "target-result_1",
            number: 1,
            superseded: false,
            importedAt: "2026-11-17T00:04:30.000Z",
            commits: [],
            repositoryId: null,
            disposition: "no-changes",
            declaredOutside: 0,
            outsidePrompts: null,
          },
        ],
        currentResultId: "target-result_1",
        decisions: [
          {
            targetReviewDecisionId: "target-review-decision_1",
            reviewedResultId: "target-result_1",
            decision: "accept",
            decidedAt: "2026-11-17T00:12:40.000Z",
            knowsJudgmentFacts: true,
            checks: [{ outcome: "passed", unitIds: [], establishedBy: "reading" }],
            delegatedItems: [],
            waitingOn: null,
            resumption: null,
            residualRisks: [],
          },
        ],
      },
    ],
    evidence: [],
    answeredEscalationEventIds: [],
    criteria: null,
  });
  const expected = renderDemandAttention({
    items: computed.attention,
    language: "en",
    scope: "demand",
    acceptsBeforeJudgmentFacts: 0,
  });
  equal(expected.lines.length, 1);
  const page = renderDemandArchivePage(facts({ judgment: computed }), "en");
  ok(page.includes(`\n- ${expected.lines[0]}\n`), page);
  ok(
    page.includes(
      "| `ac-1` | The endpoint answers 200. | unknown | nothing | none named | Target 1 · `probe` |",
    ),
    page,
  );
  // 没有矛盾：这一段只有一句。
  const quiet = renderDemandArchivePage(facts({ judgment: judgment({ attention: [] }) }), "en");
  equal(
    section(quiet, "## What you need to look at"),
    "\n## What you need to look at\n\nNothing in the record needs your attention.\n",
  );
  equal(
    section(
      renderDemandArchivePage(facts({ judgment: judgment({ attention: [] }) }), "zh-Hans"),
      "## 需要你看的",
    ),
    "\n## 需要你看的\n\n记录里没有需要你看的。\n",
  );
});

test("验收条目表：每一种结论、每一种依据、凭什么接受的每一种写法与取自哪里", () => {
  const bases: readonly JudgmentBasis[] = [
    "test-step",
    "controller-own-run",
    "controller-reported-runs",
    "controller-reading",
    "controller-unstated",
    "target-word",
    "none",
    "not-recorded",
  ];
  const rows: CriterionJudgment[] = bases.map((basis, index) =>
    criterion({ criterion: `ac-${index + 1}`, conclusion: "met", basis }),
  );
  // 第一行取自沿用基线的步骤。
  rows[0] = criterion({
    criterion: "ac-1",
    basis: "test-step",
    decidedBy: { ordinal: 1, targetTaskId: TARGET_ID, unitId: "ts-1", accepted: true },
  });
  rows.push(
    // 不成立，点名了交出去的事项与你的回答（两条路的回答只印一次）。
    criterion({
      criterion: "ac-9",
      conclusion: "not-met",
      basis: "target-word",
      grounds: [
        { kind: "delegated-item", itemId: "cd-2" },
        { kind: "user-answer", path: "park" },
        { kind: "user-answer", path: "escalation" },
      ],
      references: { total: 3, met: 1, notMet: 1, unknown: 1 },
    }),
    // 不知道，没写凭什么；接受决定写于 1.4.8 之前：未记录。
    criterion({ criterion: "ac-10", conclusion: "unknown", basis: "not-recorded" }),
    criterion({
      criterion: "ac-11",
      conclusion: "unknown",
      basis: "not-recorded",
      groundsRecorded: false,
    }),
    // 取自没被接受的目标：凭什么接受不印。
    criterion({
      criterion: "ac-12",
      conclusion: "not-met",
      basis: "test-step",
      decidedBy: { ordinal: null, targetTaskId: PENDING_ID, unitId: "ts-2", accepted: false },
    }),
    // 没有目标引用。
    criterion({
      criterion: `${REQUIREMENT_ID}/ac-1`,
      conclusion: "unknown",
      basis: "none",
      decidedBy: null,
      references: { total: 0, met: 0, notMet: 0, unknown: 0 },
    }),
  );
  const carried = targetJudgment({
    workType: "test",
    units: [
      unit({
        kind: "step",
        unitId: "ts-1",
        criterion: "ac-1",
        basis: "test-step",
        carried: { attemptOrdinal: 1, targetTaskId: TARGET_ID },
      }),
    ],
  });
  const page = renderDemandArchivePage(
    facts({
      judgment: judgment({ criteria: rows, targets: [carried] }),
      criterionTexts: new Map([["ac-1", "The endpoint answers 200."]]),
      delegatedItemTexts: new Map([
        ["cd-1", "Unused item."],
        ["cd-2", "Accept a missing load test."],
      ]),
    }),
    "en",
  );
  const table = section(page, "## Acceptance criteria");
  const expected = [
    "| `ac-1` | The endpoint answers 200. | met | a test step, with evidence | — | Target 1 · `ts-1` (carried from attempt 1) |",
    "| `ac-2` | (requirement text not read) | met | the Controller ran it | — | Target 1 · `ac-2` |",
    "| `ac-3` | (requirement text not read) | met | the Controller relied on the report's baseline and after runs | — | Target 1 · `ac-3` |",
    "| `ac-4` | (requirement text not read) | met | the Controller read it | — | Target 1 · `ac-4` |",
    "| `ac-5` | (requirement text not read) | met | the Controller checked it (how: not stated) | — | Target 1 · `ac-5` |",
    "| `ac-6` | (requirement text not read) | met | the target's word only | — | Target 1 · `ac-6` |",
    "| `ac-7` | (requirement text not read) | met | nothing | — | Target 1 · `ac-7` |",
    "| `ac-8` | (requirement text not read) | met | not recorded (before 1.4.8) | — | Target 1 · `ac-8` |",
    "| `ac-9` | (requirement text not read) | not met | the target's word only | `cd-2`; your answer | Target 1 · `ac-9` (weakest of 3: 1 met, 1 not met, 1 unknown) |",
    "| `ac-10` | (requirement text not read) | unknown | not recorded (before 1.4.8) | none named | Target 1 · `ac-10` |",
    "| `ac-11` | (requirement text not read) | unknown | not recorded (before 1.4.8) | not recorded (before 1.4.8) | Target 1 · `ac-11` |",
    `| \`ac-12\` | (requirement text not read) | not met | a test step, with evidence | — | \`${PENDING_ID}\` · \`ts-2\` (not accepted) |`,
    `| \`${REQUIREMENT_ID}/ac-1\` | (requirement text not read) | unknown | nothing | — | no target refers to it |`,
  ];
  for (const row of expected) ok(table.includes(`\n${row}\n`), `${row}\n${table}`);
  // 表下只印凭什么接受那一列真的点名了的 cd-N。
  ok(table.includes("\n- `cd-2`: Accept a missing load test.\n"), table);
  equal(table.includes("cd-1"), false, table);
  // 中文：结论与凭什么接受的写法。
  const zh = section(
    renderDemandArchivePage(
      facts({ judgment: judgment({ criteria: rows, targets: [carried] }) }),
      "zh-Hans",
    ),
    "## 验收条目",
  );
  ok(
    zh.includes(
      "| 不成立 | 只有目标自己说的 | `cd-2`；你的回答 | 目标 1 · `ac-9`（3 个里最弱的：1 成立，1 不成立，1 不知道） |",
    ),
    zh,
  );
  ok(zh.includes("| 不知道 | 未记录（早于 1.4.8） | 没有写 |"), zh);
  ok(zh.includes("| 不知道 | 未记录（早于 1.4.8） | 未记录（早于 1.4.8） |"), zh);
  ok(zh.includes("（沿用第 1 次尝试的通过）"), zh);
  ok(zh.includes("（未被接受）"), zh);
  ok(zh.includes("没有目标引用它"), zh);
  ok(zh.includes("（没有读到需求原文）"), zh);
  // 没有验收条目的 Demand（研究）：一句话。
  const none = renderDemandArchivePage(facts({ judgment: judgment({ criteria: [] }) }), "en");
  ok(none.includes("## Acceptance criteria\n\nThis Demand has no acceptance criteria.\n"), none);
});

test("问过你的事：两条路、答了与没答、再次搁置、问题没有记下；1.4.8 之前的搁置与接受各有一句说明", () => {
  const questions: DemandUserQuestion[] = [
    { ...ESCALATION, answer: null },
    {
      ...PARK,
      answer: null,
      followedWithoutAnswer: { decision: "blocked", at: "2026-11-17T00:20:00.000Z" },
    },
    { ...PARK, askedAt: "2026-11-17T00:20:00.000Z", answer: null },
    {
      ...PARK,
      askedAt: "2026-11-17T00:30:00.000Z",
      question: null,
      answer: { answeredAt: "2026-11-17T00:31:30.000Z", text: "Go ahead.", chosenOption: null },
    },
    {
      ...PARK,
      askedAt: "2026-11-17T00:40:00.000Z",
      answer: null,
      followedWithoutAnswer: { decision: "accept", at: "2026-11-17T00:41:00.000Z" },
    },
  ];
  const page = renderDemandArchivePage(
    facts({ questions: { questions, blockedBeforeJudgmentFacts: 2 } }),
    "en",
  );
  const block = section(page, "## Questions put to you");
  ok(
    block.includes(
      "1. **escalated** · Target 1 · 2026-11-17T00:07:30.000Z — Keep the old route?\n   - options:",
    ),
    block,
  );
  ok(
    block.includes("   - recommended: Keep it for one release.\n   - not answered when archived\n"),
    block,
  );
  ok(
    block.includes(
      "2. **parked** · Target 1 · 2026-11-17T00:11:00.000Z — Is a 2 s timeout fine?\n   - parked again 2026-11-17T00:20:00.000Z without a recorded answer\n",
    ),
    block,
  );
  ok(
    block.includes(
      "3. **parked** · Target 1 · 2026-11-17T00:20:00.000Z — Is a 2 s timeout fine?\n   - not answered when archived\n",
    ),
    block,
  );
  ok(
    block.includes(
      "4. **parked** · Target 1 · 2026-11-17T00:30:00.000Z — (the question was not recorded)\n   - answered: Go ahead.\n   - at most 90 s (parked to resumed;",
    ),
    block,
  );
  ok(
    block.includes(
      "5. **parked** · Target 1 · 2026-11-17T00:40:00.000Z — Is a 2 s timeout fine?\n   - followed by accept 2026-11-17T00:41:00.000Z without a recorded answer\n",
    ),
    block,
  );
  ok(
    block.includes(
      "\n2 blocked decisions written before 1.4.8 do not record whom they waited for.\n",
    ),
    block,
  );
  // 中文与"没有问过"。
  const zh = section(
    renderDemandArchivePage(
      facts({ questions: { questions, blockedBeforeJudgmentFacts: 1 } }),
      "zh-Hans",
    ),
    "## 问过你的事",
  );
  ok(zh.includes("   - 归档时还没有回答"), zh);
  ok(zh.includes("   - 2026-11-17T00:20:00.000Z 再次搁置，没有记下回答"), zh);
  ok(zh.includes("（问题没有记录）"), zh);
  ok(zh.includes("   - 回答：Go ahead."), zh);
  ok(zh.includes("有 1 个搁置决定写于 1.4.8 之前，没有记录在等谁。"), zh);
  const nothing = renderDemandArchivePage(
    facts({ questions: { questions: [], blockedBeforeJudgmentFacts: 0 } }),
    "en",
  );
  equal(
    section(nothing, "## Questions put to you"),
    "\n## Questions put to you\n\nNo question to you is recorded.\n",
  );
  // 一小时以上、两分钟以上的等待各有写法。
  const longWait = renderDemandArchivePage(
    facts({
      questions: {
        questions: [
          {
            ...ESCALATION,
            answer: {
              answeredAt: "2026-11-17T00:17:31.000Z",
              text: "Keep it.",
              chosenOption: null,
            },
          },
        ],
        blockedBeforeJudgmentFacts: 0,
      },
    }),
    "en",
  );
  ok(longWait.includes("   - waited 10 min (question recorded to answer recorded)"), longWait);
  ok(longWait.includes("   - answered 2026-11-17T00:17:31.000Z: Keep it.\n"), longWait);
});

test("旧记录：1.4.8 之前的接受在需要你看的里说明提不出前两类，依据与凭什么接受印未记录", () => {
  const old = judgment({
    attention: [],
    acceptsBeforeJudgmentFacts: 1,
    criteria: [
      criterion({
        criterion: "ac-1",
        conclusion: "met",
        basis: "not-recorded",
        groundsRecorded: false,
      }),
      criterion({
        criterion: "ac-2",
        conclusion: "not-met",
        basis: "not-recorded",
        groundsRecorded: false,
      }),
    ],
    targets: [
      targetJudgment({
        acceptedKnowingFacts: false,
        units: [
          unit({
            unitId: "ac-1",
            criterion: "ac-1",
            basis: "not-recorded",
            groundsRecorded: false,
          }),
          unit({
            unitId: "ac-2",
            criterion: "ac-2",
            conclusion: "not-met",
            basis: "not-recorded",
            groundsRecorded: false,
          }),
        ],
      }),
    ],
  });
  const page = renderDemandArchivePage(
    facts({ judgment: old, targets: [target({ judgment: old.targets[0] ?? null })] }),
    "en",
  );
  equal(
    section(page, "## What you need to look at"),
    "\n## What you need to look at\n\nNothing in the record needs your attention.\n\n1 accept decision in this archive was written before 1.4.8 and does not record what it rested on; the first two kinds of finding cannot be raised for it.\n",
  );
  ok(
    page.includes(
      "| `ac-2` | The unit test passes. | not met | not recorded (before 1.4.8) | not recorded (before 1.4.8) | Target 1 · `ac-2` |",
    ),
    page,
  );
  ok(
    page.includes(
      "| not-run | No runner in this checkout. | not met | not recorded (before 1.4.8) | — |",
    ),
    page,
  );
  const zh = renderDemandArchivePage(
    facts({ judgment: { ...old, acceptsBeforeJudgmentFacts: 2 } }),
    "zh-Hans",
  );
  ok(
    zh.includes(
      "这份归档里有 2 个接受决定写于 1.4.8 之前，没有记录凭什么接受；对它们提不出前两类问题。",
    ),
    zh,
  );
  ok(
    renderDemandArchivePage(
      facts({ judgment: { ...old, acceptsBeforeJudgmentFacts: 3 } }),
      "en",
    ).includes(
      "3 accept decisions in this archive were written before 1.4.8 and do not record what they rested on; the first two kinds of finding cannot be raised for them.",
    ),
  );
});

test("改了什么：观察到的、没观察到的、归档里没有提交记录、留着没提交、没有改动、别的提交记录与目录上限", () => {
  const base = target().change;
  if (base === null) throw new Error("fixture target has no change");
  const unobserved = renderDemandArchivePage(
    facts({
      targets: [
        target({
          change: {
            ...base,
            observed: 0,
            changedPaths: 0,
            distinctPaths: 0,
            directories: [],
            patchBytes: 0,
            unreportedRecords: 2,
            earlierCommits: 0,
          },
        }),
      ],
      commitRecords: 0,
    }),
    "en",
  );
  const block = section(unobserved, "## What changed");
  ok(block.includes("\nThis archive holds no commit record.\n"), block);
  ok(
    block.includes(
      "  - 2 commits reported; 0 with a commit record that carries Wakeflow's observation\n  - 2 more commit records of this repository are not among the commits the results of this Demand reported\n",
    ),
    block,
  );
  equal(block.includes("changed paths"), false, block);
  equal(block.includes("patch size"), false, block);
  const left = renderDemandArchivePage(
    facts({
      targets: [
        target({
          change: {
            ...base,
            disposition: "left-uncommitted",
            reported: 0,
            observed: 0,
            earlierCommits: 0,
          },
        }),
      ],
    }),
    "en",
  );
  ok(left.includes("  - left uncommitted: no commit was reported\n"), left);
  const unchanged = renderDemandArchivePage(
    facts({
      targets: [
        target({
          change: {
            ...base,
            disposition: "no-changes",
            reported: 0,
            observed: 0,
            earlierCommits: 0,
          },
        }),
      ],
    }),
    "zh-Hans",
  );
  ok(unchanged.includes("  - 报告没有改动\n"), unchanged);
  // 顶层目录多于上限：其余的写还有几个。
  const directories = Array.from({ length: 9 }, (_, index) => ({
    directory: `dir${index}`,
    count: 9 - index,
  }));
  const compact = renderDemandArchivePage(
    facts({ targets: [target({ change: { ...base, directories } })] }),
    "en",
    DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS,
  );
  ok(
    compact.includes(
      "by top-level directory: dir0 9, dir1 8, dir2 7, dir3 6, dir4 5, dir5 4, … 3 more not shown",
    ),
    compact,
  );
  // 测试目标没有改了什么这一行。
  const testOnly = renderDemandArchivePage(
    facts({
      targets: [
        target({
          workType: "test",
          change: null,
          report: { ...(target().report ?? fail()), test: { verdict: "pass", steps: [] } },
        }),
      ],
    }),
    "en",
  );
  ok(testOnly.includes("## What changed\n\nNo implementation result was recorded.\n"), testOnly);
});

test("测试目标的步骤表带依据：沿用基线的步骤在表里，观察一格是横线；验证行只有一份时不标份数，没有时明说", () => {
  const steps = targetJudgment({
    workType: "test",
    units: [
      unit({ kind: "step", unitId: "ts-1", criterion: "ac-1", basis: "test-step" }),
      unit({
        kind: "step",
        unitId: "ts-2",
        criterion: "ac-2",
        basis: "test-step",
        carried: { attemptOrdinal: 1, targetTaskId: TARGET_ID },
      }),
    ],
  });
  const page = renderDemandArchivePage(
    facts({
      targets: [
        target({
          workType: "test",
          anchors: [],
          change: null,
          judgment: steps,
          verification: [{ resultNumber: 1, current: true, lines: [] }],
          report: {
            ...(target().report ?? fail()),
            branch: null,
            commits: [],
            test: {
              verdict: "pass",
              steps: [{ stepId: "ts-1", verdict: "pass", observed: "200 OK" }],
            },
          },
        }),
      ],
    }),
    "en",
  );
  ok(
    page.includes(
      "| Step | Verdict | Observed | Basis |\n| --- | --- | --- | --- |\n| `ts-1` | pass | 200 OK | a test step, with evidence |\n| `ts-2` | — | — | a test step, with evidence (carried from attempt 1) |\n",
    ),
    page,
  );
  ok(page.includes("\nThe report has no verification line.\n"), page);
  // 只有一份结果：验证行不带份数；短的那一档不印更早的几份。
  const compact = renderDemandArchivePage(facts(), "en", DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS);
  ok(compact.includes("- after: npm test, 0 failed\n"), compact);
  equal(compact.includes("- result 1: baseline"), false, compact);
});

test("还剩什么：任务包要求留着不提交的改动说一句它只在工作树里；不要求时不在这里（它在需要你看的里）", () => {
  const asked = renderDemandArchivePage(
    facts({
      targets: [
        target({ judgment: targetJudgment({ leftUncommitted: true, commitExpected: false }) }),
      ],
    }),
    "en",
  );
  ok(
    asked.includes(
      "- Target 1: the change was left uncommitted, as the task package asked; it exists only in the working tree and nothing of it was observed.",
    ),
    asked,
  );
  const expected = renderDemandArchivePage(
    facts({
      targets: [
        target({ judgment: targetJudgment({ leftUncommitted: true, commitExpected: true }) }),
      ],
    }),
    "zh-Hans",
  );
  equal(expected.includes("改动按任务包的要求留着没提交"), false);
  ok(
    renderDemandArchivePage(
      facts({
        targets: [
          target({ judgment: targetJudgment({ leftUncommitted: true, commitExpected: false }) }),
        ],
      }),
      "zh-Hans",
    ).includes("- 目标 1: 改动按任务包的要求留着没提交；它只在工作树里，改了什么没有任何观察。"),
  );
});

test("记录版本 1 的报告没有逐条结论与任务包之外的指示：页面明说未记录，不当作没有", () => {
  const legacy = target({
    anchors: target().anchors.map((anchor) => ({ ...anchor, result: null })),
    report: { ...(target().report ?? fail()), outsideInstructions: null },
    // 1.4 之前的结果事件也没有 Wakeflow 的观察：页面不为它编一行。
    sessionPrompts: null,
  });
  const page = renderDemandArchivePage(facts({ targets: [legacy] }), "en");
  ok(page.includes("The target's result per anchor was not recorded (report record version 1)."));
  ok(page.includes("- Target 1: not recorded (report record version 1)"), page);
  equal(page.includes("observed by Wakeflow between landing"), false);
  equal(page.includes("could not observe"), false);
  equal(page.includes("| Anchor | Claim |"), false);
});

function fail(): never {
  throw new Error("fixture target has no report");
}

test("没做完的归档：未被接受的目标、归档时没有结果的目标都列在还剩什么里；什么都没剩时明说", () => {
  const cancelled = renderDemandArchivePage(
    facts({
      outcome: "cancelled",
      targets: [target({ phase: "rework-requested", accepted: false })],
      pending: [{ targetTaskId: PENDING_ID, workType: "test", phase: "test-delivery-prepared" }],
    }),
    "en",
  );
  ok(cancelled.includes("- Target 1: Not accepted when archived (rework-requested)"));
  ok(
    cancelled.includes(
      `- \`${PENDING_ID}\` (test): No result when archived (test-delivery-prepared)`,
    ),
  );
  // 没被接受的结果记下的分支不算留给使用者的东西。
  equal(cancelled.includes("was recorded by the accepted result"), false);

  const clean = target({
    report: { ...(target().report ?? fail()), branch: null, risks: [], outsideInstructions: [] },
    decisions: target().decisions.map((decision) => ({ ...decision, residualRisks: [] })),
    sessionPrompts: null,
  });
  const nothing = renderDemandArchivePage(facts({ targets: [clean] }), "en");
  ok(nothing.includes("## What remains\n\nNothing was recorded as left open.\n"), nothing);
  ok(nothing.includes("\n\nNone was declared.\n\n## Timeline"), nothing);
});

test("目标的编号只有一份：页面印判断给出的编号（规划的先后），不按列出的位置另编；归档时没有结果的目标也带它的号", () => {
  // The target with a result was planned second; the one still waiting was planned first.
  const page = renderDemandArchivePage(
    facts({
      judgment: judgment({
        targets: [
          targetJudgment({ targetTaskId: PENDING_ID, ordinal: 1, units: [], accepted: false }),
          targetJudgment({ ordinal: 2 }),
        ],
        criteria: [
          criterion({
            criterion: "ac-1",
            basis: "controller-own-run",
            decidedBy: { ordinal: 2, targetTaskId: TARGET_ID, unitId: "ac-1", accepted: true },
          }),
        ],
        attention: [{ ...UNOBSERVED_COMMIT, ordinal: 2 }],
      }),
      pending: [{ targetTaskId: PENDING_ID, workType: "test", phase: "test-delivery-prepared" }],
    }),
    "en",
  );
  for (const expected of [
    "- Target 2: 1 of 2 reported commits has no commit record with an observation; what it changed is not in the record.",
    "| `ac-1` | The endpoint answers 200. | met | the Controller ran it | — | Target 2 · `ac-1` |",
    "### Target 2 · implementation · `repository_55555555-5555-4555-8555-555555555555` · accepted",
    "- **Target 2** · accepted · completed · branch `wakeflow/sample` · commit `1111111111111111111111111111111111111111`",
    "- Target 2: Residual risk — Rate limiting is still open.",
    "### Target 2\n\n- 2026-11-17T00:01:00.000Z · planned",
    "- Target 1 (test): No result when archived (test-delivery-prepared)",
  ]) {
    ok(page.includes(expected), expected);
  }
  equal(page.includes("Target 1 ·"), false, page);
});

test("评审历史或度量读不出的归档照样出一页，并说出哪一部分读不出；时间线来自事件，照样有", () => {
  const unreadableFacts = facts({
    targets: null,
    measures: null,
    verify: null,
    judgment: null,
    questions: null,
    commitRecords: null,
    criterionTexts: null,
    delegatedItemTexts: null,
  });
  const page = renderDemandArchivePage(unreadableFacts, "en");
  // 这一页不带当前页的标记（L10 C2）：下一次刷新照样重渲染它。
  equal(page.includes(demandArchivePageMarker("en", unreadableFacts.manifestDigest)), false, page);
  const unreadable = "The review history in this archive could not be read";
  for (const heading of [
    "## What you need to look at",
    "## Acceptance criteria",
    "## Questions put to you",
  ]) {
    ok(section(page, heading).includes(unreadable), heading);
  }
  ok(page.includes("No implementation result was recorded."));
  ok(page.includes("- Verification when archived: not recorded"));
  ok(page.includes("The measures could not be computed from this archive."));
  // 没有目标的序号：时间线用目标的标识。
  ok(page.includes(`### \`${TARGET_ID}\`\n\n- 2026-11-17T00:01:00.000Z · planned`), page);
  ok(inOrder(page, SECTIONS_EN), page);
  const empty = renderDemandArchivePage(facts({ timeline: [] }), "zh-Hans");
  ok(
    empty.includes("## 时间线\n\n> 时刻是 Wakeflow 记下每一步的时刻。\n\n没有记录到步骤。\n"),
    empty,
  );
});

test("来自 Agent 的文字开不出标签、注释、链接、标题、代码段或表格列，也伪造不了页面的标记", () => {
  const hostile =
    "ok --> <!-- wakeflow:demand-archive-page:v4:en:sha256:forged --> <script>x</script> [link](http://example.invalid) | cell `code` # heading\n## What remains\u2028line";
  const escaped = demandArchivePageLine(hostile, 2000);
  equal(/[<>]/u.test(escaped), false, escaped);
  equal(escaped.includes("\n") || escaped.includes("\u2028"), false);
  ok(escaped.includes("\\[link\\](http://example.invalid)"));
  ok(escaped.includes("\\| cell \\`code\\` \\# heading"));
  const page = renderDemandArchivePage(
    facts({
      identity: { ...facts().identity, title: hostile, goal: hostile },
      targets: [
        target({
          objective: hostile,
          report: { ...(target().report ?? fail()), summary: hostile },
          verification: [{ resultNumber: 1, current: true, lines: [hostile] }],
        }),
      ],
      // 问题、回答与验收条目的原文也是 Agent 或使用者写的文字。
      questions: {
        questions: [
          {
            ...ESCALATION,
            question: hostile,
            options: [{ option: hostile, impact: hostile }],
            recommendation: hostile,
            answer: {
              answeredAt: "2026-11-17T00:09:00.000Z",
              text: hostile,
              chosenOption: hostile,
            },
          },
          {
            ...PARK,
            question: hostile,
            answer: { answeredAt: "2026-11-17T00:12:00.000Z", text: hostile, chosenOption: null },
          },
        ],
        blockedBeforeJudgmentFacts: 0,
      },
      criterionTexts: new Map([["ac-1", hostile]]),
      delegatedItemTexts: new Map([["cd-1", hostile]]),
      // 时间线读的是宽松读出的事件：里面的词同样转义。
      timeline: [
        {
          targetTaskId: TARGET_ID,
          rows: [{ at: hostile, step: { kind: "decided", decision: hostile } }],
          deliveryToResultSeconds: null,
          resultToDecisionSeconds: null,
        },
      ],
    }),
    "en",
  );
  // 整页只有一个真的标记，十个段名各出现一次。
  equal(page.split("<!-- wakeflow:demand-archive-page:").length - 1, 1);
  for (const heading of SECTIONS_EN) equal(page.split(`\n${heading}\n`).length - 1, 1, heading);
  equal(page.includes("<script>"), false);
  // 验收条目表仍是六列：原文里的竖线被转义了。
  const row = page.split("\n").find((line) => line.startsWith("| `ac-1` |")) ?? "";
  equal(row.split(" | ").length, 6, row);
  // 按码点截断：上限处的 emoji 不被切开。
  const bounded = demandArchivePageLine(`${"t".repeat(9)}😀tail`, 10);
  equal(bounded.isWellFormed(), true);
  equal(Array.from(bounded).length, 10);
});

test("短的那一档把每段文字与每个列表都收短，并说明还有多少没显示；需要你看的仍在最前", () => {
  const many = target({
    anchors: Array.from({ length: 9 }, (_, index) => ({
      anchorId: `ac-${index + 1}`,
      // 长过详的一格（400）：两档的差别主要在这几格上。
      claim: "c".repeat(600),
      result: { status: "passed", observed: "o".repeat(600) },
    })),
  });
  const items: AttentionItem[] = Array.from({ length: 30 }, (_, index) => ({
    kind: "accepted-unchecked",
    ordinal: 1,
    criterion: `ac-${index + 1}`,
    unit: "anchor",
    unitId: `a${index + 1}`,
    own: "not-run",
  }));
  const rows = Array.from({ length: 50 }, (_, index) =>
    criterion({ criterion: `ac-${index + 1}` }),
  );
  const questions = Array.from({ length: 10 }, () => PARK);
  const plain = facts({ targets: [many] });
  ok(
    renderDemandArchivePage(plain, "en", DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS).length <
      renderDemandArchivePage(plain, "en").length / 2,
  );
  const rich = facts({
    targets: [many],
    judgment: judgment({ attention: items, criteria: rows }),
    questions: { questions, blockedBeforeJudgmentFacts: 0 },
  });
  const full = renderDemandArchivePage(rich, "en");
  const compact = renderDemandArchivePage(rich, "en", DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS);
  ok(inOrder(compact, SECTIONS_EN), compact);
  // 需要你看的：短的那一档列 24 行，其余写还有几个。
  const attention = section(compact, "## What you need to look at");
  equal(attention.split("\n- Target 1, ").length - 1, 24, attention);
  ok(attention.includes("\n- … 6 more not shown\n"), attention);
  ok(section(full, "## What you need to look at").split("\n- Target 1, ").length - 1 === 30);
  ok(section(compact, "## Acceptance criteria").includes("\n- … 2 more not shown\n"), compact);
  ok(section(compact, "## Questions put to you").includes("\n- … 2 more not shown\n"), compact);
  ok(compact.includes("- … 3 more not shown"), compact);
  ok(compact.includes("## What remains"));
});

test("历史索引：每个归档过的 Demand 一行、新的在前；页面不是当前渲染的不给链接；没有归档时明说", () => {
  const entries: LedgerHistoryEntry[] = [
    {
      demandId: DEMAND_ID,
      revision: "0000000012",
      title: "Older | one",
      demandType: "requirement",
      outcome: "completed",
      archivedAt: "2026-11-16T00:00:00.000Z",
      pageCurrent: true,
    },
    {
      demandId: OTHER_DEMAND_ID,
      revision: "0000000007",
      title: "",
      demandType: null,
      outcome: "cancelled",
      archivedAt: "2026-11-17T00:00:00.000Z",
      pageCurrent: false,
    },
  ];
  const index = renderLedgerHistoryIndex(entries, "en");
  equal(
    index,
    renderLedgerHistoryIndex([...entries].reverse(), "en"),
    "order of input is irrelevant",
  );
  const rows = index.split("\n").filter((line) => line.startsWith("| 2026-"));
  equal(rows.length, 2);
  equal(
    rows[0],
    `| 2026-11-17T00:00:00.000Z | (no title recorded) | — | cancelled | \`${OTHER_DEMAND_ID}\` |`,
  );
  equal(
    rows[1],
    `| 2026-11-16T00:00:00.000Z | Older \\| one | requirement | completed | [\`${DEMAND_ID}\`](archives/${DEMAND_ID}/0000000012.md) |`,
  );
  ok(index.includes("<!-- wakeflow:ledger-history:v1:en -->"));
  const zh = renderLedgerHistoryIndex(entries, "zh-Hans");
  ok(zh.startsWith("# Wakeflow Demand 历史\n\n<!-- wakeflow:ledger-history:v1:zh-Hans -->\n"));
  ok(zh.includes("| 归档时间 | Demand | 类型 | 结局 | 页面 |"));
  ok(renderLedgerHistoryIndex([], "en").includes("No Demand has been archived yet."));
});

test("返工之前那几份结果的申报与观察也在页面上：每份结果各列一次并标明第几份；只有一份结果的目标照旧（1.4 第 6 段桌面现场）", () => {
  const observed = (outsidePrompts: number, outsideAt: readonly string[]) =>
    parseTargetSessionPromptObservation({
      status: "observed",
      reason: null,
      from: "2026-11-17T00:03:00.000Z",
      until: "2026-11-17T00:10:40.000Z",
      permitPrompts: 0,
      nudgePrompts: 0,
      outsidePrompts,
      outsideAt: [...outsideAt],
    });
  const page = renderDemandArchivePage(
    facts({
      targets: [
        target({
          // 第一次尝试途中使用者直接对目标说了一句话，目标没有照做；那一次被判返工。
          earlierResults: [
            {
              outsideInstructions: [
                { source: "user", summary: "Uppercase the title too.", handling: "declined" },
              ],
              sessionPrompts: observed(1, ["2026-11-17T00:05:00.000Z"]),
            },
          ],
          report: { ...(target().report ?? fail()), outsideInstructions: [] },
          sessionPrompts: observed(0, []),
        }),
      ],
    }),
    "en",
  );
  ok(
    page.includes(
      "- Target 1 · result 1: declared by the target (user, declined) — Uppercase the title too.\n- Target 1 · result 1: observed by Wakeflow between landing and result import: 1 prompt from outside the delivery, 0 carrying a Wakeflow permit, 0 matching a continue phrase the Controller pushed (at 2026-11-17T00:05:00.000Z)\n- Target 1 · result 2: observed by Wakeflow between landing and result import: 0 prompts from outside the delivery",
    ),
    page,
  );
  // 记录版本 1 的较早结果没有申报这一项：明说未记录。
  const versionOne = renderDemandArchivePage(
    facts({
      targets: [target({ earlierResults: [{ outsideInstructions: null, sessionPrompts: null }] })],
    }),
    "zh-Hans",
  );
  ok(versionOne.includes("- 目标 1 · 第 1 份结果: 未记录（报告的记录版本为 1）\n"), versionOne);
  ok(versionOne.includes("- 目标 1 · 第 2 份结果: 目标申报 (user, declined)"), versionOne);
  // 只有一份结果：不带"第几份"。
  ok(renderDemandArchivePage(facts(), "en").includes("- Target 1: declared by the target"));

  // 归档事件原文里每份结果的申报按先后取出；认不出的条目跳过，申报形状不对的当作未记录。
  const accounts = demandArchiveResultAccountsOf([
    { eventType: "tasking.target-task-planned", data: {} },
    {
      eventType: "result.target-result-recorded",
      data: {
        result: {
          targetTaskId: "target-task_a",
          targetResultId: "target-result_1",
          report: {
            outsideInstructions: [{ source: "user", summary: "First.", handling: "declined" }],
          },
        },
      },
    },
    { eventType: "result.target-result-recorded", data: { result: { targetTaskId: 7 } } },
    {
      eventType: "result.target-result-recorded",
      data: {
        result: { targetTaskId: "target-task_a", targetResultId: "target-result_2", report: {} },
      },
    },
    {
      eventType: "result.target-result-recorded",
      data: {
        result: {
          targetTaskId: "target-task_a",
          targetResultId: "target-result_3",
          report: { outsideInstructions: [{ source: "someone", summary: 1 }] },
        },
      },
    },
  ]);
  deepEqual(
    accounts.map((entry) => [entry.targetResultId, entry.outsideInstructions]),
    [
      ["target-result_1", [{ source: "user", summary: "First.", handling: "declined" }]],
      ["target-result_2", null],
      ["target-result_3", null],
    ],
  );
});

test("越级观察（H13）：没有落地记录可当起点时页面说没能观察、不是零条；观察到零条时照实写零", () => {
  const unobserved = renderDemandArchivePage(
    facts({
      targets: [
        target({
          sessionPrompts: parseTargetSessionPromptObservation({
            status: "unobserved",
            reason: "landing-record-absent",
            from: null,
            until: "2026-11-17T00:10:40.000Z",
            permitPrompts: 0,
            nudgePrompts: 0,
            outsidePrompts: 0,
            outsideAt: [],
          }),
        }),
      ],
    }),
    "en",
  );
  ok(
    unobserved.includes(
      "- Target 1: Wakeflow could not observe the target session (landing-record-absent); this is not a count of zero",
    ),
    unobserved,
  );
  const quiet = renderDemandArchivePage(
    facts({
      targets: [
        target({
          sessionPrompts: parseTargetSessionPromptObservation({
            status: "observed",
            reason: null,
            from: "2026-11-17T00:03:00.000Z",
            until: "2026-11-17T00:10:40.000Z",
            permitPrompts: 0,
            nudgePrompts: 0,
            outsidePrompts: 0,
            outsideAt: [],
          }),
        }),
      ],
    }),
    "zh-Hans",
  );
  ok(
    quiet.includes(
      "Wakeflow 在落地到结果导入之间观察到：0 条投递之外的 prompt，0 条带 Wakeflow 的许可，0 条与 Controller 推过的续跑短句相符\n",
    ),
    quiet,
  );
});
