import { deepEqual, equal, ok } from "node:assert/strict";
import { test } from "node:test";
import { WINDOW_STALL_QUIET_MILLISECONDS } from "../../../src/application/observation/window-judgment.js";
import {
  collectEvidenceReferences,
  deriveCallbackLanding,
  deriveCompletionQuiet,
  deriveCredentialBlockers,
  deriveDelegatedItemBlockers,
  deriveImplementationAllowedDecisions,
  deriveImplementationDecisionBlockers,
  derivePrivacyRules,
  deriveResumptionBlockers,
  deriveTargetCompletion,
  deriveTestAllowedDecisions,
  deriveTestDecisionBlockers,
  planEvidenceLocator,
  reportTexts,
  stringLeavesOf,
  type TestAdmissionView,
  testContractDecisionOptions,
  testPhaseForDecision,
} from "../../../src/capabilities/result-review/decide.js";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { DEMAND_REWORK_ESCALATION_THRESHOLD } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { deriveTargetResultCallbackStatus } from "../../../src/governance/result/target-result-callback.js";
import {
  deriveStepViews,
  deriveUnionVerdict,
  type StepView,
  testAttemptWorkSet,
} from "../../../src/governance/result/test-step-view.js";
import type { TestTargetResultStep } from "../../../src/governance/result/test-target-result-report.js";
import type { TestContractStep } from "../../../src/governance/tasking/task-package.js";

/**
 * 结果导入与评审的纯决定（§13.87 D2 D3 D6 D7）：定位符计划、隐私规则、完成证据、回调状态、
 * 允许的决定与阻塞项（含第三次 rework 的刹车，W21 修法 B）、按 approved 基线与并集判定的路由、重跑范围
 * 恰为未决步骤（W23；逐步视图的推导本身在 `tests/governance/result/test-step-view.test.ts`）；1.4.8 的三条规则——检查点名的锚点或步骤必须在任务包里、搁置着等使用者的结果由
 * 结束等待的决定带回回答、决定所依的条目必须在需求里；1.4.11 B4 的合同替换——能点名的步骤、产品缺陷优先、选项由
 * Wakeflow 填与两个选项的影响说明；1.4.11 B7b——accept 看范围内的记录而不看标签，out-of-scope 与连续第二次的
 * flaky 也能点名；1.4.12 E1c——步骤全部通过而完成记录没确认时重跑恰为这次尝试的工作集，重跑的检查全部通过时点名
 * 拒绝，会话自己的结束也是完成证据；1.4.13 N——Controller 接回同一段对话写下的开始记录不挪再做一遍的钟（H60）。
 * 这里没有 I/O。级别 0（纯逻辑）。
 */

const EVIDENCE_ID = "evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

test("report admission shares credential detection without misclassifying regexes or Unicode slash lists", () => {
  deepEqual(
    derivePrivacyRules([String.raw`replace(/\s+/g, " ")`, "BigInt/Symbol/函数/数组/Number"]),
    [],
  );
  const secret = "synthetic".repeat(3);
  deepEqual(
    derivePrivacyRules([JSON.stringify({ password: secret }), `Authorization: Bearer ${secret}`]),
    ["credential-assignment"],
  );
  // 路径与 UUID 不再是命中（ADR-0031）：报告写产品里发生了什么，不因为一条路径被拒。
  deepEqual(
    derivePrivacyRules([
      String.raw`C:\Users\Example\private.txt`,
      "session 0f0f0f0f-0f0f-4f0f-8f0f-0f0f0f0f0f0f",
    ]),
    [],
  );
});
const DIGEST = parseSha256Digest(`sha256:${"1".repeat(64)}`);
const OTHER_DIGEST = parseSha256Digest(`sha256:${"2".repeat(64)}`);
const REPORTED_AT = parseUtcInstant("2026-08-29T12:10:00.000Z");
const ISSUED_AT = parseUtcInstant("2026-08-29T12:10:30.000Z");
const CALLBACK_ID = "target-delivery_00000000-0000-4000-8000-0000000000c1";
const TARGET_A =
  "target-task_99999999-9999-4999-8999-999999999999" as WakeflowDurableId<"target-task">;

test("证据定位符只解析同 Demand 受管证据记录内的 manifest 或 payload 成员", () => {
  deepEqual(planEvidenceLocator(`artifacts/managed-evidence/${EVIDENCE_ID}/manifest.json`), {
    evidenceId: EVIDENCE_ID,
    member: "manifest",
  });
  deepEqual(planEvidenceLocator(`artifacts/managed-evidence/${EVIDENCE_ID}/payload/logs/a.txt`), {
    evidenceId: EVIDENCE_ID,
    member: "payload",
    memberRef: "logs/a.txt",
  });
  equal(planEvidenceLocator(`artifacts/managed-evidence/${EVIDENCE_ID}/payload/`), null);
  equal(planEvidenceLocator(`artifacts/managed-evidence/${EVIDENCE_ID}/other.json`), null);
  equal(planEvidenceLocator("artifacts/managed-evidence/not-an-id/payload/x"), null);
  equal(planEvidenceLocator("reports/verification.json"), null);
  equal(planEvidenceLocator("/absolute/artifacts/managed-evidence/x"), null);
});

test("报告里的证据引用去重收集，自由文本按隐私规则只返回命中类别", () => {
  const ref = `artifacts/managed-evidence/${EVIDENCE_ID}/payload/content`;
  const references = collectEvidenceReferences({
    evidenceLocators: [{ ref, digest: DIGEST }],
    anchorEvidence: [
      {
        evidenceRefs: [
          { ref, digest: DIGEST },
          { ref, digest: OTHER_DIGEST },
        ],
      },
    ],
    steps: [{ evidence: { ref, digest: DIGEST } }],
  });
  equal(references.length, 2);
  equal(Object.isFrozen(references), true);
  // 同一 {ref, digest} 的两个定位符种类不同：两个种类都要与所引记录比对。
  const kinds = collectEvidenceReferences({
    evidenceLocators: [
      { ref, digest: DIGEST, kind: "test-output" },
      { ref, digest: DIGEST, kind: "screenshot" },
    ],
    steps: [{ evidence: { ref, digest: DIGEST } }],
  });
  deepEqual(
    kinds.map((entry) => entry.kind),
    ["test-output", "screenshot"],
  );
  const typedLater = collectEvidenceReferences({
    evidenceLocators: [{ ref, digest: DIGEST }],
    steps: [{ evidence: { ref, digest: DIGEST, kind: "test-output" } }],
  });
  deepEqual(
    typedLater.map((entry) => entry.kind),
    ["test-output"],
  );
  const texts = reportTexts({
    summary: "done",
    verification: ["node --test"],
    risks: [],
    steps: [
      { observed: "ok" },
      { observed: "failed", failure: { recommendedAction: "token = abcdefghijkl" } },
    ],
  });
  equal(texts.length, 5);
  deepEqual(derivePrivacyRules(texts), ["credential-assignment"]);
  deepEqual(
    derivePrivacyRules(["/Users/someone/private/path/file", "sk-ant-abcdefghijklmnopqrstu"]),
    ["provider-credential"],
  );
  deepEqual(derivePrivacyRules(["demand_22222222-2222-4222-8222-222222222222"]), []);
});

test("完成证据取结果之后的首条 Stop/turn-complete 记录，回调落地取摘要相符的 user-prompt-submit", () => {
  const records = [
    {
      recordId: "r0",
      event: "stop",
      promptDigest: null,
      promptPermitIds: null,
      recordedAt: parseUtcInstant("2026-08-29T12:09:00.000Z"),
      startSource: null,
    },
    {
      recordId: "r2",
      event: "turn-complete",
      promptDigest: null,
      promptPermitIds: null,
      recordedAt: parseUtcInstant("2026-08-29T12:12:00.000Z"),
      startSource: null,
    },
    {
      recordId: "r1",
      event: "stop",
      promptDigest: null,
      promptPermitIds: null,
      recordedAt: parseUtcInstant("2026-08-29T12:11:00.000Z"),
      startSource: null,
    },
    {
      recordId: "r3",
      event: "user-prompt-submit",
      promptDigest: DIGEST,
      promptPermitIds: null,
      recordedAt: parseUtcInstant("2026-08-29T12:11:30.000Z"),
      startSource: null,
    },
  ];
  deepEqual(deriveTargetCompletion(records, REPORTED_AT), {
    status: "confirmed",
    recordId: "r1",
    event: "stop",
    observedAt: parseUtcInstant("2026-08-29T12:11:00.000Z"),
  });
  deepEqual(deriveTargetCompletion(records.slice(0, 1), REPORTED_AT), { status: "pending" });
  deepEqual(
    deriveCallbackLanding(records, { promptDigest: DIGEST, permitId: CALLBACK_ID }, ISSUED_AT),
    {
      recordId: "r3",
      landedAt: parseUtcInstant("2026-08-29T12:11:30.000Z"),
    },
  );
  equal(
    deriveCallbackLanding(
      records,
      { promptDigest: OTHER_DIGEST, permitId: CALLBACK_ID },
      ISSUED_AT,
    ),
    null,
  );
  // ADR-0027 决定 5：摘要不符但带着回调许可标识的记录也是落地；状态同样是 landed。
  const alteredCallback = [
    {
      recordId: "r4",
      event: "user-prompt-submit",
      promptDigest: OTHER_DIGEST,
      promptPermitIds: [CALLBACK_ID],
      recordedAt: parseUtcInstant("2026-08-29T12:11:40.000Z"),
      startSource: null,
    },
  ];
  deepEqual(
    deriveCallbackLanding(
      alteredCallback,
      { promptDigest: DIGEST, permitId: CALLBACK_ID },
      ISSUED_AT,
    ),
    { recordId: "r4", landedAt: parseUtcInstant("2026-08-29T12:11:40.000Z") },
  );
  equal(
    deriveTargetResultCallbackStatus({
      issuedAt: ISSUED_AT,
      promptDigest: DIGEST,
      callbackId: CALLBACK_ID,
      landingRecords: alteredCallback,
      acknowledged: false,
      now: parseUtcInstant("2026-08-29T12:21:00.000Z"),
      silenceMilliseconds: 10 * 60 * 1000,
    }).status,
    "landed",
  );
  equal(
    deriveCallbackLanding(
      records,
      { promptDigest: DIGEST, permitId: CALLBACK_ID },
      parseUtcInstant("2026-08-29T12:12:00.000Z"),
    ),
    null,
  );
  const silenceMilliseconds = 10 * 60 * 1000;
  equal(
    deriveTargetResultCallbackStatus({
      issuedAt: ISSUED_AT,
      promptDigest: DIGEST,
      callbackId: CALLBACK_ID,
      landingRecords: [],
      acknowledged: false,
      now: parseUtcInstant("2026-08-29T12:15:00.000Z"),
      silenceMilliseconds,
    }).status,
    "pending",
  );
  equal(
    deriveTargetResultCallbackStatus({
      issuedAt: ISSUED_AT,
      promptDigest: DIGEST,
      callbackId: CALLBACK_ID,
      landingRecords: [],
      acknowledged: false,
      now: parseUtcInstant("2026-08-29T12:21:00.000Z"),
      silenceMilliseconds,
    }).status,
    "silent",
  );
  equal(
    deriveTargetResultCallbackStatus({
      issuedAt: ISSUED_AT,
      promptDigest: DIGEST,
      callbackId: CALLBACK_ID,
      landingRecords: records,
      acknowledged: false,
      now: parseUtcInstant("2026-08-29T12:21:00.000Z"),
      silenceMilliseconds,
    }).status,
    "landed",
  );
  equal(
    deriveTargetResultCallbackStatus({
      issuedAt: ISSUED_AT,
      promptDigest: DIGEST,
      callbackId: CALLBACK_ID,
      landingRecords: [],
      acknowledged: true,
      now: parseUtcInstant("2026-08-29T12:21:00.000Z"),
      silenceMilliseconds,
    }).status,
    "acknowledged",
  );
});

test("会话自己的结束也是完成证据（1.4.12 E1c）：报告之后的 session-end 确认、事件记成 session-end；报告之前的不算；一轮结束与会话结束取早的那条", () => {
  const entry = (recordId: string, event: string, time: string) => ({
    recordId,
    event,
    promptDigest: null,
    promptPermitIds: null,
    recordedAt: parseUtcInstant(`2026-08-29T${time}.000Z`),
    startSource: null,
  });
  const ended = entry("end", "session-end", "12:15:00");
  // 记录视图不带结束原因：清空（reason clear）、关窗、退出都一样确认，原因从不读。
  deepEqual(deriveTargetCompletion([ended], REPORTED_AT), {
    status: "confirmed",
    recordId: "end",
    event: "session-end",
    observedAt: parseUtcInstant("2026-08-29T12:15:00.000Z"),
  });
  deepEqual(deriveTargetCompletion([ended], REPORTED_AT, true), {
    status: "confirmed",
    recordId: "end",
    event: "session-end",
    observedAt: parseUtcInstant("2026-08-29T12:15:00.000Z"),
  });
  // 报告之前结束的、只是开始的：都不算。
  const early = [
    entry("before", "session-end", "12:09:00"),
    entry("s", "session-start", "12:11:00"),
  ];
  deepEqual(deriveTargetCompletion(early, REPORTED_AT), { status: "pending" });
  deepEqual(deriveTargetCompletion(early, REPORTED_AT, true), { status: "session-replaced" });
  // 取早的那条，与次序无关。
  const stop = entry("stop", "stop", "12:12:00");
  const lateEnd = entry("late-end", "session-end", "12:13:00");
  const earlyEnd = entry("early-end", "session-end", "12:11:00");
  for (const records of [
    [lateEnd, stop],
    [stop, lateEnd],
  ]) {
    equal(confirmedRecordId(deriveTargetCompletion(records, REPORTED_AT)), "stop");
  }
  for (const records of [
    [stop, earlyEnd],
    [earlyEnd, stop],
  ]) {
    const completion = deriveTargetCompletion(records, REPORTED_AT);
    equal(confirmedRecordId(completion), "early-end");
    equal(completion.status === "confirmed" ? completion.event : null, "session-end");
  }
});

function confirmedRecordId(completion: ReturnType<typeof deriveTargetCompletion>) {
  return completion.status === "confirmed" ? completion.recordId : null;
}

test("实现决定：accept 要求 completed 与完成证据；resumption 只接在 blocked/escalated 之后", () => {
  const confirmed = {
    status: "confirmed" as const,
    recordId: "r1",
    event: "stop" as const,
    observedAt: REPORTED_AT,
  };
  const view = (
    outcome: "completed" | "blocked" | "needs-review",
    targetCompletion: Parameters<
      typeof deriveImplementationAllowedDecisions
    >[0]["targetCompletion"],
    managedEvidenceIds: readonly string[] = [],
  ) => ({
    outcome,
    targetCompletion,
    acceptanceAnchorIds: ["ac-1", "ac-2"],
    managedEvidenceIds,
    reworkCount: 0,
    escalationAnswered: false,
  });
  deepEqual(deriveImplementationAllowedDecisions(view("completed", confirmed)), [
    "accept",
    "rework",
    "blocked",
    "escalate",
  ]);
  // 第三次 rework 被刹车拒绝（W21 修法 B）：允许集去掉 rework，记录时阻塞 rework-brake:<reworkCount>；
  // 第二次照常；用户回答当前升级后恢复的单元放行一次；escalate 本身不受刹车影响。
  const braked = {
    ...view("completed", confirmed),
    reworkCount: DEMAND_REWORK_ESCALATION_THRESHOLD - 1,
  };
  deepEqual(deriveImplementationAllowedDecisions(braked), ["accept", "blocked", "escalate"]);
  deepEqual(deriveImplementationDecisionBlockers("rework", braked, [{ outcome: "failed" }]), [
    `rework-brake:${DEMAND_REWORK_ESCALATION_THRESHOLD - 1}`,
  ]);
  deepEqual(
    deriveImplementationDecisionBlockers("rework", {
      ...braked,
      reworkCount: DEMAND_REWORK_ESCALATION_THRESHOLD - 2,
    }),
    [],
  );
  deepEqual(
    deriveImplementationDecisionBlockers("rework", { ...braked, escalationAnswered: true }),
    [],
  );
  deepEqual(deriveImplementationAllowedDecisions({ ...braked, escalationAnswered: true }), [
    "accept",
    "rework",
    "blocked",
    "escalate",
  ]);
  deepEqual(deriveImplementationDecisionBlockers("escalate", braked), []);
  deepEqual(deriveImplementationDecisionBlockers("accept", braked), []);
  deepEqual(deriveImplementationAllowedDecisions(view("completed", { status: "pending" })), [
    "rework",
    "blocked",
    "escalate",
  ]);
  deepEqual(deriveImplementationAllowedDecisions(view("blocked", confirmed)), [
    "rework",
    "blocked",
    "escalate",
  ]);
  // rework 带上独立检查时至少一条 failed；不带检查（允许集推导）时不阻塞（§13.119）。
  const needsReview = view("needs-review", confirmed);
  deepEqual(deriveImplementationDecisionBlockers("rework", needsReview, [{ outcome: "passed" }]), [
    "rework-checks:no-failed",
  ]);
  deepEqual(
    deriveImplementationDecisionBlockers("rework", needsReview, [
      { outcome: "passed" },
      { outcome: "failed" },
    ]),
    [],
  );
  deepEqual(deriveImplementationDecisionBlockers("rework", needsReview), []);
  // needs-review 的 accept（§13.121 D7）：允许集只看本 Demand 有没有托管证据；记录时逐锚点核对绑定。
  const E1 = "evidence_11111111-1111-4111-8111-111111111111";
  const E2 = "evidence_22222222-2222-4222-8222-222222222222";
  deepEqual(deriveImplementationDecisionBlockers("accept", needsReview, [{ outcome: "passed" }]), [
    "anchor-evidence:no-managed-evidence",
  ]);
  deepEqual(deriveImplementationAllowedDecisions(needsReview), ["rework", "blocked", "escalate"]);
  const withEvidence = view("needs-review", confirmed, [E1]);
  deepEqual(deriveImplementationAllowedDecisions(withEvidence), [
    "accept",
    "rework",
    "blocked",
    "escalate",
  ]);
  const passed = [{ outcome: "passed" as const }];
  deepEqual(deriveImplementationDecisionBlockers("accept", withEvidence, passed, null), [
    "anchor-evidence:missing",
  ]);
  deepEqual(
    deriveImplementationDecisionBlockers("accept", withEvidence, passed, [
      { anchorId: "ac-1", evidenceIds: [E1] },
    ]),
    ["anchor-evidence:uncovered:ac-2"],
  );
  deepEqual(
    deriveImplementationDecisionBlockers("accept", withEvidence, passed, [
      { anchorId: "ac-1", evidenceIds: [E1] },
      { anchorId: "ac-2", evidenceIds: [E2] },
      { anchorId: "ac-9", evidenceIds: [E1] },
    ]),
    [`anchor-evidence:unknown-evidence:${E2}`, "anchor-evidence:unknown-anchor:ac-9"],
  );
  deepEqual(
    deriveImplementationDecisionBlockers("accept", withEvidence, passed, [
      { anchorId: "ac-1", evidenceIds: [E1] },
      { anchorId: "ac-2", evidenceIds: [E1] },
    ]),
    [],
  );
  deepEqual(
    deriveImplementationDecisionBlockers("accept", view("blocked", confirmed, [E1]), passed),
    ["outcome:blocked"],
  );
  const reported = {
    status: "reported" as const,
    currentDecisionId: null,
    escalationEventId: null,
    escalationAnswered: false,
    waitingOnUser: false,
  };
  deepEqual(deriveResumptionBlockers(reported, undefined, "accept"), []);
  deepEqual(
    deriveResumptionBlockers(
      reported,
      { previousDecisionId: "x", basis: { kind: "condition-cleared" } },
      "accept",
    ),
    ["resumption-unexpected"],
  );
  const blocked = {
    status: "review-blocked" as const,
    currentDecisionId: "d1",
    escalationEventId: null,
    escalationAnswered: false,
    waitingOnUser: false,
  };
  deepEqual(deriveResumptionBlockers(blocked, undefined, "accept"), ["resumption-missing"]);
  deepEqual(
    deriveResumptionBlockers(
      blocked,
      { previousDecisionId: "d1", basis: { kind: "condition-cleared" } },
      "accept",
    ),
    [],
  );
  deepEqual(
    deriveResumptionBlockers(
      blocked,
      { previousDecisionId: "d0", basis: { kind: "decision-recorded", escalationEventId: "e1" } },
      "accept",
    ),
    ["resumption-previous-decision", "resumption-basis:decision-recorded"],
  );
  const escalated = {
    status: "escalated" as const,
    currentDecisionId: "d1",
    escalationEventId: "e1",
    escalationAnswered: false,
    waitingOnUser: false,
  };
  deepEqual(
    deriveResumptionBlockers(
      escalated,
      { previousDecisionId: "d1", basis: { kind: "decision-recorded", escalationEventId: "e1" } },
      "accept",
    ),
    ["awaiting-decision"],
  );
  deepEqual(
    deriveResumptionBlockers(
      { ...escalated, escalationAnswered: true },
      { previousDecisionId: "d1", basis: { kind: "decision-recorded", escalationEventId: "e2" } },
      "accept",
    ),
    ["resumption-escalation-event"],
  );
});

test("搁置着等使用者的结果：结束等待的决定必须带回答，再搁置与升级不必；没写 waitingOn 的搁置照旧（1.4.8）", () => {
  const parked = (waitingOnUser: boolean) => ({
    status: "review-blocked" as const,
    currentDecisionId: "d1",
    escalationEventId: null,
    escalationAnswered: false,
    waitingOnUser,
  });
  const plain = { previousDecisionId: "d1", basis: { kind: "condition-cleared" as const } };
  const answered = {
    previousDecisionId: "d1",
    basis: { kind: "condition-cleared" as const, userAnswer: "Keep the old default." },
  };
  // 等使用者：接受、打回、再跑一次都要回答；再搁置与升级不要。
  for (const decision of ["accept", "rework", "request-another-attempt"] as const) {
    deepEqual(
      deriveResumptionBlockers(parked(true), plain, decision),
      ["resumption-user-answer-missing"],
      decision,
    );
    deepEqual(deriveResumptionBlockers(parked(true), answered, decision), [], decision);
  }
  for (const decision of ["blocked", "escalate"] as const) {
    deepEqual(deriveResumptionBlockers(parked(true), plain, decision), [], decision);
    deepEqual(deriveResumptionBlockers(parked(true), answered, decision), [], decision);
  }
  // 没写 waitingOn（1.4.8 之前的会话，或等的是别的条件）：任何决定都不要回答，带了也收。
  for (const decision of [
    "accept",
    "rework",
    "request-another-attempt",
    "blocked",
    "escalate",
  ] as const) {
    deepEqual(deriveResumptionBlockers(parked(false), plain, decision), [], decision);
    deepEqual(deriveResumptionBlockers(parked(false), answered, decision), [], decision);
  }
  // 指错了上一份决定时那一条排在前面，是拒绝的原因；缺回答跟在后面。
  deepEqual(
    deriveResumptionBlockers(parked(true), { ...plain, previousDecisionId: "d0" }, "accept"),
    ["resumption-previous-decision", "resumption-user-answer-missing"],
  );
  // 依据的种类不对时只报种类：回答属于 condition-cleared，没有它可挂的地方。
  deepEqual(
    deriveResumptionBlockers(
      parked(true),
      { previousDecisionId: "d1", basis: { kind: "decision-recorded", escalationEventId: "e1" } },
      "accept",
    ),
    ["resumption-basis:decision-recorded"],
  );
});

test("检查点名的锚点必须是任务包的验收锚点：每种决定都核对，排在已有阻塞项之后，同一个只报一次（1.4.8）", () => {
  const confirmed = {
    status: "confirmed" as const,
    recordId: "r1",
    event: "stop" as const,
    observedAt: REPORTED_AT,
  };
  const view = {
    outcome: "completed" as const,
    targetCompletion: confirmed,
    acceptanceAnchorIds: ["ac-1", "ac-2"],
    managedEvidenceIds: [],
    reworkCount: 0,
    escalationAnswered: false,
  };
  for (const decision of ["accept", "rework", "blocked", "escalate"] as const) {
    const outcome = decision === "rework" ? ("failed" as const) : ("passed" as const);
    // 点名的都在任务包里、同一个锚点由两条检查核、有的检查不点名：都不阻塞。
    deepEqual(
      deriveImplementationDecisionBlockers(decision, view, [
        { outcome, anchorIds: ["ac-1"] },
        { outcome, anchorIds: ["ac-1", "ac-2"] },
        { outcome },
      ]),
      [],
      decision,
    );
    deepEqual(
      deriveImplementationDecisionBlockers(decision, view, [
        { outcome, anchorIds: ["ac-9", "ac-1"] },
        { outcome, anchorIds: ["ac-9", "anchor.other"] },
      ]),
      ["check-anchors:unknown-anchor:ac-9", "check-anchors:unknown-anchor:anchor.other"],
      decision,
    );
  }
  // 已有的阻塞项照旧排在前面（它是拒绝的原因）。
  deepEqual(
    deriveImplementationDecisionBlockers("rework", view, [
      { outcome: "passed", anchorIds: ["ac-9"] },
    ]),
    ["rework-checks:no-failed", "check-anchors:unknown-anchor:ac-9"],
  );
  deepEqual(
    deriveImplementationDecisionBlockers(
      "accept",
      { ...view, targetCompletion: { status: "pending" } },
      [{ outcome: "passed", anchorIds: ["ac-9"] }],
    ),
    ["target-completion-pending", "check-anchors:unknown-anchor:ac-9"],
  );
  // 允许集推导不给检查，不受影响。
  deepEqual(deriveImplementationAllowedDecisions(view), [
    "accept",
    "rework",
    "blocked",
    "escalate",
  ]);
});

test("决定所依的条目必须是需求里交给 Controller 直接决定的事项；需求没有那一节时每一条都不认识（1.4.8）", () => {
  deepEqual(deriveDelegatedItemBlockers(["cd-1", "cd-2"], ["cd-2"]), []);
  deepEqual(deriveDelegatedItemBlockers(["cd-1", "cd-2"], ["cd-1", "cd-3", "cd-12"]), [
    "delegated-items:unknown-item:cd-3",
    "delegated-items:unknown-item:cd-12",
  ]);
  deepEqual(deriveDelegatedItemBlockers([], ["cd-1"]), ["delegated-items:unknown-item:cd-1"]);
});

function contractStep(stepId: string, then: string): TestContractStep {
  return {
    stepId,
    given: "given",
    when: "when",
    then,
    requirementRef: {
      recordDigest: DIGEST,
      sectionAnchor: "acceptance-criteria",
      itemId: `ac-${stepId.slice("ts-".length)}`,
    },
  };
}

function step(
  stepId: string,
  verdict: TestTargetResultStep["verdict"],
  classification?: TestTargetResultStep["failure"] extends infer F
    ? F extends { readonly classification: infer C }
      ? C
      : never
    : never,
): TestTargetResultStep {
  const evidence = {
    ref: `artifacts/managed-evidence/${EVIDENCE_ID}/payload/content` as never,
    digest: DIGEST,
  };
  return classification === undefined
    ? { stepId, observed: `${stepId} observed`, evidence, verdict }
    : {
        stepId,
        observed: `${stepId} observed`,
        evidence,
        verdict,
        failure: { classification, likelyOwner: "test", recommendedAction: "retry" },
      };
}

function admission(
  steps: readonly Readonly<StepView>[],
  overrides: Partial<TestAdmissionView> = {},
): TestAdmissionView {
  return {
    outcome: "completed",
    targetCompletion: {
      status: "confirmed",
      recordId: "r1",
      event: "stop",
      observedAt: REPORTED_AT,
    },
    steps,
    attemptStepIds: null,
    completionQuiet: false,
    attemptCount: 1,
    maxAttempts: 3,
    previouslyFlakyStepIds: [],
    resumed: false,
    ...overrides,
  };
}

test("测试决定的分类路由：accept、可重跑分类、容量、连续 flaky、environment 阻塞与产品缺陷映射", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const allPass = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "pass")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(deriveTestAllowedDecisions(admission(allPass)), ["accept", "escalate"]);
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "accept" },
      admission(allPass, { targetCompletion: { status: "pending" } }),
    ),
    ["target-completion-pending"],
  );
  const flaky = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(deriveTestAllowedDecisions(admission(flaky)), ["request-another-attempt", "escalate"]);
  deepEqual(deriveTestDecisionBlockers({ decision: "accept" }, admission(flaky)), ["verdict:fail"]);
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      admission(flaky, { attemptCount: 3 }),
    ),
    ["attempt-capacity:3"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-1"] },
      admission(flaky),
    ),
    ["step-scope:ts-1", "step-uncovered:ts-2"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      admission(flaky, { previouslyFlakyStepIds: ["ts-2"] }),
    ),
    ["flaky-repeat:ts-2"],
  );
  const defect = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "fail", "product-defect")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(deriveTestAllowedDecisions(admission(defect)), ["escalate"]);
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      admission(defect),
    ),
    ["classification:ts-2:product-defect"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "product-defect",
          remediation: { affectedTargets: [{ failedStepIds: ["ts-1"] }] },
        },
      },
      admission(defect),
    ),
    ["remediation-step:ts-1", "remediation-uncovered:ts-2"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "product-defect",
          remediation: { affectedTargets: [{ failedStepIds: ["ts-2"] }] },
        },
      },
      admission(allPass),
    ),
    ["product-defect-missing", "remediation-step:ts-2"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "escalate", escalation: { classification: "needs-decision" } },
      admission(defect),
    ),
    [],
  );
  const twoDefects = deriveStepViews(
    contract,
    {
      steps: [step("ts-1", "fail", "product-defect"), step("ts-2", "fail", "product-defect")],
      stepIds: null,
    },
    [],
    new Map(),
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "product-defect",
          remediation: { affectedTargets: [{ failedStepIds: ["ts-1"] }] },
        },
      },
      admission(twoDefects),
    ),
    ["remediation-uncovered:ts-2"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "product-defect",
          remediation: { affectedTargets: [{ failedStepIds: ["ts-1", "ts-2"] }] },
        },
      },
      admission(twoDefects),
    ),
    [],
  );
  const environment = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "blocked", "environment")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(deriveTestAllowedDecisions(admission(environment, { outcome: "blocked" })), [
    "blocked",
    "escalate",
  ]);
  deepEqual(deriveTestDecisionBlockers({ decision: "blocked" }, admission(allPass)), [
    "blocked-basis",
  ]);
  // completed 报告里 environment 分类本身就允许 blocked，不依赖 outcome: blocked。
  equal(deriveTestAllowedDecisions(admission(environment)).includes("blocked"), true);
  deepEqual(deriveTestDecisionBlockers({ decision: "blocked" }, admission(environment)), []);
  // environment 失败平时不能重跑；blocked 之后以 condition-cleared、或已回答的 escalate 之后恢复时可以（§13.135 现场），
  // 容量与范围规则照旧。
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      admission(environment),
    ),
    ["classification:ts-2:environment"],
  );
  const cleared = admission(environment, { resumed: true });
  deepEqual(deriveTestAllowedDecisions(cleared), [
    "request-another-attempt",
    "blocked",
    "escalate",
  ]);
  deepEqual(
    deriveTestDecisionBlockers({ decision: "request-another-attempt", stepIds: ["ts-2"] }, cleared),
    [],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      admission(environment, { resumed: true, attemptCount: 3 }),
    ),
    ["attempt-capacity:3"],
  );
  // 条件解除只放开 environment：同一结果里的产品缺陷仍不能靠重跑绕过。
  const mixed = deriveStepViews(
    contract,
    {
      steps: [step("ts-1", "fail", "product-defect"), step("ts-2", "blocked", "environment")],
      stepIds: null,
    },
    [],
    new Map(),
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-1", "ts-2"] },
      admission(mixed, { resumed: true }),
    ),
    ["classification:ts-1:product-defect"],
  );
});

test("限定范围的重跑必须恰好覆盖未决步骤：失败的，加上未观察且无基线的（W23）", () => {
  const contract = [contractStep("ts-2", "A"), contractStep("ts-3", "B")];
  const rerun = (stepIds: readonly string[], view: TestAdmissionView) =>
    deriveTestDecisionBlockers({ decision: "request-another-attempt", stepIds }, view);
  const twoFailed = deriveStepViews(
    contract,
    { steps: [step("ts-2", "fail", "flaky"), step("ts-3", "fail", "flaky")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(rerun(["ts-3"], admission(twoFailed)), ["step-uncovered:ts-2"]);
  deepEqual(rerun(["ts-2", "ts-3"], admission(twoFailed)), []);
  // needs-review 报告漏报的步骤没有记录也没有基线：它是未决步骤，必须和失败步骤一起点名补跑。
  const unreported = deriveStepViews(
    contract,
    { steps: [step("ts-2", "fail", "flaky")], stepIds: null },
    [],
    new Map(),
  );
  equal(unreported[1]?.verdict, null);
  equal(unreported[1]?.baseline, null);
  deepEqual(deriveTestAllowedDecisions(admission(unreported, { outcome: "needs-review" })), [
    "request-another-attempt",
    "escalate",
  ]);
  deepEqual(rerun(["ts-2"], admission(unreported)), ["step-uncovered:ts-3"]);
  deepEqual(rerun(["ts-2", "ts-3"], admission(unreported)), []);
  // 第一步重跑通过、第二步仍未观察：没有失败步骤也不是终点——并集 cannot-conclude 挡住 accept，
  // 第二步可以单独补跑；已通过的第一步不能再点名。
  const stillUnobserved = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2", "ts-3"] },
    [],
    new Map(),
  );
  equal(deriveUnionVerdict(stillUnobserved), "cannot-conclude");
  deepEqual(deriveTestAllowedDecisions(admission(stillUnobserved)), [
    "request-another-attempt",
    "escalate",
  ]);
  // 未决的那一步也由 `step-unreported` 点名（1.4.12 E1：点名每一个未决的步骤）。
  deepEqual(deriveTestDecisionBlockers({ decision: "accept" }, admission(stillUnobserved)), [
    "verdict:cannot-conclude",
    "step-unreported:ts-3",
  ]);
  deepEqual(rerun(["ts-3"], admission(stillUnobserved)), []);
  deepEqual(rerun(["ts-2", "ts-3"], admission(stillUnobserved)), ["step-scope:ts-2"]);
  // 有有效通过来源的未观察步骤不是未决步骤：全部步骤都是有效通过时没有可补跑的步骤。
  const baselined = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [{ targetTaskId: TARGET_A, attemptOrdinal: 1, steps: [step("ts-3", "pass")] }],
    new Map(),
  );
  equal(deriveUnionVerdict(baselined), "pass");
  deepEqual(rerun(["ts-3"], admission(baselined)), ["no-pending-step", "step-scope:ts-3"]);
  deepEqual(deriveTestAllowedDecisions(admission(baselined)), ["accept", "escalate"]);
});

test("重跑记下的范围就是下一次尝试的工作集（1.4.12 E1）：准入只认恰为不是有效通过的那些步骤，与算出的集合相同", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  const views = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky")], stepIds: null },
    [],
    new Map(),
  );
  const notValidPass = views
    .filter((view) => view.verdict !== "pass" && (view.verdict !== null || view.baseline === null))
    .map((view) => view.stepId);
  deepEqual(notValidPass, ["ts-2", "ts-3"]);
  const rerun = (stepIds: readonly string[]) =>
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds },
      admission(views, { outcome: "needs-review" }),
    );
  deepEqual(rerun(["ts-2"]), ["step-uncovered:ts-3"]);
  deepEqual(rerun(["ts-1", "ts-2", "ts-3"]), ["step-scope:ts-1"]);
  deepEqual(rerun(["ts-2", "ts-3"]), []);
  deepEqual(testAttemptWorkSet(contract, ["ts-2", "ts-3"], new Set(["ts-1"])), notValidPass);
});

test("每一步都通过而完成记录没有确认（pending 或 session-replaced）：窗口现在的会话把这次尝试再做一遍，重跑恰为它的工作集；到容量只剩上报，确认之后照旧（1.4.12 E1c）", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  const rerun = (stepIds: readonly string[], view: TestAdmissionView) =>
    deriveTestDecisionBlockers({ decision: "request-another-attempt", stepIds }, view);
  const unconfirmed = [{ status: "pending" as const }, { status: "session-replaced" as const }];
  // 没有范围的尝试（工作集是整份合同）：点名每一步才准入。
  const wholeContract = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "pass"), step("ts-3", "pass")], stepIds: null },
    [],
    new Map(),
  );
  // 读的会话已经静够了（pending 的准入另见下一个测试）。
  for (const targetCompletion of unconfirmed) {
    const view = admission(wholeContract, { targetCompletion, completionQuiet: true });
    deepEqual(deriveTestAllowedDecisions(view), ["request-another-attempt", "escalate"]);
    deepEqual(rerun(["ts-1", "ts-2", "ts-3"], view), []);
    deepEqual(rerun(["ts-1", "ts-3"], view), ["step-uncovered:ts-2"]);
  }
  // 带范围的尝试：只重跑过 ts-2，另两步是更早尝试的有效通过。工作集之外的一步是 step-scope，少一步是 step-uncovered。
  const scoped = deriveStepViews(
    contract,
    { steps: [step("ts-2", "pass")], stepIds: ["ts-2"] },
    [
      {
        targetTaskId: TARGET_A,
        attemptOrdinal: 1,
        steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky"), step("ts-3", "pass")],
      },
    ],
    new Map(),
  );
  equal(deriveUnionVerdict(scoped), "pass");
  for (const targetCompletion of unconfirmed) {
    const view = admission(scoped, {
      targetCompletion,
      completionQuiet: true,
      attemptStepIds: ["ts-2"],
      attemptCount: 2,
    });
    deepEqual(deriveTestAllowedDecisions(view), ["request-another-attempt", "escalate"]);
    deepEqual(rerun(["ts-2"], view), []);
    deepEqual(rerun(["ts-1", "ts-2"], view), ["step-scope:ts-1"]);
    deepEqual(rerun(["ts-1"], view), ["step-scope:ts-1", "step-uncovered:ts-2"]);
    // 到尝试上限：重跑照旧被拒，只剩上报。
    const full = { ...view, attemptCount: 3 };
    deepEqual(rerun(["ts-2"], full), ["attempt-capacity:3"]);
    deepEqual(deriveTestAllowedDecisions(full), ["escalate"]);
  }
  // 完成记录确认之后照旧：没有要再跑的步骤，点名已通过的步骤是 step-scope。
  const confirmed = admission(scoped, { attemptStepIds: ["ts-2"], attemptCount: 2 });
  deepEqual(rerun(["ts-2"], confirmed), ["no-pending-step", "step-scope:ts-2"]);
  deepEqual(deriveTestAllowedDecisions(confirmed), ["accept", "escalate"]);
  // 有失败步骤的结果不变（E1b）：完成记录没确认也只能点名不是有效通过的步骤。
  const flaky = deriveStepViews(
    contract,
    {
      steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky"), step("ts-3", "pass")],
      stepIds: null,
    },
    [],
    new Map(),
  );
  const flakyPending = admission(flaky, { targetCompletion: { status: "session-replaced" } });
  deepEqual(rerun(["ts-2"], flakyPending), []);
  deepEqual(rerun(["ts-1", "ts-2", "ts-3"], flakyPending), ["step-scope:ts-1", "step-scope:ts-3"]);
});

test("pending 里再做一遍等读的会话静够了（窗口判断 stalled 的那段静）：之前允许集与拒绝同这一批之前（target-completion-pending），之后准入；session-replaced 立即准入；边界（1.4.12 E1c）", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const allPass = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "pass")], stepIds: null },
    [],
    new Map(),
  );
  const rerun = (view: TestAdmissionView) =>
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-1", "ts-2"] },
      view,
    );
  const waiting = admission(allPass, { targetCompletion: { status: "pending" } });
  deepEqual(deriveTestAllowedDecisions(waiting), ["escalate"]);
  deepEqual(rerun(waiting), ["target-completion-pending"]);
  const quiet = admission(allPass, {
    targetCompletion: { status: "pending" },
    completionQuiet: true,
  });
  deepEqual(deriveTestAllowedDecisions(quiet), ["request-another-attempt", "escalate"]);
  deepEqual(rerun(quiet), []);
  // 那条记录来不了：不等。
  const replaced = admission(allPass, { targetCompletion: { status: "session-replaced" } });
  deepEqual(deriveTestAllowedDecisions(replaced), ["request-another-attempt", "escalate"]);
  deepEqual(rerun(replaced), []);
  // 静够了指报告与它之后最后一条记录离现在至少那段静：恰好是那段静算，少一毫秒不算；之后的记录把起点往后挪。
  const after = (milliseconds: number) =>
    parseUtcInstant(new Date(Date.parse(REPORTED_AT) + milliseconds).toISOString());
  const quietTime = WINDOW_STALL_QUIET_MILLISECONDS;
  equal(deriveCompletionQuiet([], REPORTED_AT, after(quietTime)), true);
  equal(deriveCompletionQuiet([], REPORTED_AT, after(quietTime - 1)), false);
  const prompt = {
    recordId: "r-prompt",
    event: "user-prompt-submit",
    promptDigest: null,
    promptPermitIds: null,
    recordedAt: after(60_000),
    startSource: null,
  };
  equal(deriveCompletionQuiet([prompt], REPORTED_AT, after(quietTime)), false);
  equal(deriveCompletionQuiet([prompt], REPORTED_AT, after(60_000 + quietTime)), true);
});

test("Controller 接回同一段对话写下的开始记录（来源 resume）不把再做一遍的钟往后挪；来源 compact 的、没有来源的（Codex、旧记录）开始，提示、通知与结束照旧挪（1.4.13 N，登记 H60）", () => {
  const after = (milliseconds: number) =>
    parseUtcInstant(new Date(Date.parse(REPORTED_AT) + milliseconds).toISOString());
  const quietTime = WINDOW_STALL_QUIET_MILLISECONDS;
  const record = (event: string, startSource: string | null = null) => ({
    recordId: `r-${event}-${String(startSource)}`,
    event,
    promptDigest: null,
    promptPermitIds: null,
    recordedAt: after(200),
    startSource,
  });
  // 走查第 4 行：报告之后 0.2 秒接回，那是报告之后唯一的一条记录；钟仍从报告算。
  const resumed = record("session-start", "resume");
  equal(deriveCompletionQuiet([resumed], REPORTED_AT, after(quietTime)), true);
  equal(deriveCompletionQuiet([resumed], REPORTED_AT, after(quietTime - 1)), false);
  for (const moving of [
    record("session-start", "compact"),
    record("session-start"),
    record("user-prompt-submit"),
    record("notification"),
    record("stop"),
    record("session-end"),
  ]) {
    equal(deriveCompletionQuiet([moving], REPORTED_AT, after(quietTime)), false, moving.recordId);
    equal(
      deriveCompletionQuiet([moving], REPORTED_AT, after(200 + quietTime)),
      true,
      moving.recordId,
    );
    // 接回之后窗口真接着干活：那条记录照旧挪钟，接回的开始记录不抵消它。
    equal(
      deriveCompletionQuiet([resumed, moving], REPORTED_AT, after(quietTime)),
      false,
      moving.recordId,
    );
  }
});

test("重跑的记录关系逐项点名：检查全部通过是 rerun-checks，判断与阻塞原因是 rerun-assessment 与 rerun-blocking-reasons，不落成记录的关系错误；允许集推导不给它们（1.4.12 E1c）", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const allPass = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "pass")], stepIds: null },
    [],
    new Map(),
  );
  const replaced = admission(allPass, { targetCompletion: { status: "session-replaced" } });
  const rerun = (outcomes: readonly ("passed" | "failed" | "inconclusive")[]) =>
    deriveTestDecisionBlockers(
      {
        decision: "request-another-attempt",
        stepIds: ["ts-1", "ts-2"],
        independentChecks: outcomes.map((outcome) => ({ outcome })),
      },
      replaced,
    );
  deepEqual(rerun(["passed"]), ["rerun-checks:no-failed-or-inconclusive"]);
  deepEqual(rerun(["passed", "passed"]), ["rerun-checks:no-failed-or-inconclusive"]);
  deepEqual(rerun(["passed", "inconclusive"]), []);
  deepEqual(rerun(["failed"]), []);
  // 关系的另两项也点名（N1）：判断既不是 inconclusive 也不是 insufficient、阻塞原因不空。
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "request-another-attempt",
        stepIds: ["ts-1", "ts-2"],
        assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
        independentChecks: [{ outcome: "inconclusive" }],
        blockingReasons: ["The record never came."],
      },
      replaced,
    ),
    ["rerun-assessment:not-inconclusive-or-insufficient", "rerun-blocking-reasons:not-empty"],
  );
  // 同一条规则也管重跑失败的步骤：它是记录的规则，不只属于再做一遍。
  const flaky = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "fail", "flaky")], stepIds: null },
    [],
    new Map(),
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "request-another-attempt",
        stepIds: ["ts-2"],
        independentChecks: [{ outcome: "passed" }],
      },
      admission(flaky),
    ),
    ["rerun-checks:no-failed-or-inconclusive"],
  );
});

test("检查点名的步骤必须是这份测试合同的步骤：每种决定都核对，排在路由阻塞项之后（1.4.8）", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const allPass = admission(
    deriveStepViews(
      contract,
      { steps: [step("ts-1", "pass"), step("ts-2", "pass")], stepIds: null },
      [],
      new Map(),
    ),
  );
  // 点名的都在合同里、两条检查核同一步、有的检查不点名：不阻塞。
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "accept",
        independentChecks: [
          { outcome: "passed", stepIds: ["ts-1"] },
          { outcome: "passed", stepIds: ["ts-1", "ts-2"] },
          { outcome: "passed" },
        ],
      },
      allPass,
    ),
    [],
  );
  // 不在合同里的步骤：每种决定都报，同一步只报一次；路由自己的阻塞项照旧排在前面。
  const strangers = [
    { outcome: "passed" as const, stepIds: ["ts-9", "ts-1"] },
    { outcome: "passed" as const, stepIds: ["ts-9", "ts-7"] },
  ];
  deepEqual(
    deriveTestDecisionBlockers({ decision: "accept", independentChecks: strangers }, allPass),
    ["check-steps:unknown-step:ts-9", "check-steps:unknown-step:ts-7"],
  );
  deepEqual(
    deriveTestDecisionBlockers({ decision: "escalate", independentChecks: strangers }, allPass),
    ["check-steps:unknown-step:ts-9", "check-steps:unknown-step:ts-7"],
  );
  deepEqual(
    deriveTestDecisionBlockers({ decision: "blocked", independentChecks: strangers }, allPass),
    ["blocked-basis", "check-steps:unknown-step:ts-9", "check-steps:unknown-step:ts-7"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-1"], independentChecks: strangers },
      allPass,
    ),
    [
      "no-pending-step",
      "step-scope:ts-1",
      "rerun-checks:no-failed-or-inconclusive",
      "check-steps:unknown-step:ts-9",
      "check-steps:unknown-step:ts-7",
    ],
  );
  // 允许集推导不给检查，不受影响。
  deepEqual(deriveTestAllowedDecisions(allPass), ["accept", "escalate"]);
});

test("Controller 决定文本只拒凭证类命中，字符串叶子递归收集（复审 G3）", () => {
  deepEqual(
    deriveCredentialBlockers(["rationale mentions /Users/someone/file and a token word"]),
    [],
  );
  deepEqual(deriveCredentialBlockers(["-----BEGIN RSA PRIVATE KEY-----", "fine"]), [
    "privacy:private-key",
  ]);
  deepEqual(stringLeavesOf({ a: "x", b: ["y", { c: "z", d: 3, e: null }] }), ["x", "y", "z"]);
});

test("合同替换的升级（1.4.11 B4）：点名的步骤是本次未通过、判为 harness-defect 或 needs-decision 的；产品缺陷先走缺陷修复；选项由 Wakeflow 填", () => {
  const contract = [
    contractStep("ts-1", "A"),
    contractStep("ts-2", "B"),
    contractStep("ts-3", "C"),
  ];
  const views = (third: TestTargetResultStep) =>
    deriveStepViews(
      contract,
      {
        steps: [step("ts-1", "pass"), step("ts-2", "fail", "harness-defect"), third],
        stepIds: null,
      },
      [],
      new Map(),
    );
  // 一步写错（harness-defect），一步需要决定（needs-decision，标准与检查矛盾时 Test 也可能这样判）：两步都能点名。
  const mixed = admission(views(step("ts-3", "fail", "needs-decision")));
  const escalate = (
    escalation: NonNullable<Parameters<typeof deriveTestDecisionBlockers>[0]["escalation"]>,
  ) => deriveTestDecisionBlockers({ decision: "escalate", escalation }, mixed);
  deepEqual(escalate({ classification: "harness-defect", stepIds: ["ts-2", "ts-3"] }), []);
  deepEqual(escalate({ classification: "harness-defect", stepIds: ["ts-1", "ts-2", "ts-9"] }), [
    "harness-step:ts-1",
    "harness-step:ts-9",
  ]);
  deepEqual(escalate({ classification: "harness-defect" }), ["harness-steps-missing"]);
  deepEqual(
    escalate({
      classification: "harness-defect",
      stepIds: ["ts-2"],
      userDecision: { options: [] },
    }),
    ["escalation-options-fixed"],
  );
  // 需要决策的升级照旧要 Controller 写选项；不是合同替换的升级不许点名步骤。
  deepEqual(escalate({ classification: "needs-decision", userDecision: {} }), [
    "escalation-options-missing",
  ]);
  deepEqual(
    escalate({
      classification: "needs-decision",
      userDecision: { options: [{}] },
      stepIds: ["ts-2"],
    }),
    ["escalation-steps-unexpected"],
  );
  // 同一结果里有产品缺陷：那一步点不了，并且先走缺陷修复（那条路的复测本来就是一份新合同）。
  const defect = admission(views(step("ts-3", "fail", "product-defect")));
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: { classification: "harness-defect", stepIds: ["ts-2", "ts-3"] },
      },
      defect,
    ),
    ["harness-step:ts-3", "harness-product-defect:ts-3"],
  );
  deepEqual(
    deriveTestDecisionBlockers(
      {
        decision: "escalate",
        escalation: {
          classification: "product-defect",
          stepIds: ["ts-3"],
          remediation: { affectedTargets: [{ failedStepIds: ["ts-3"] }] },
        },
      },
      defect,
    ),
    ["escalation-steps-unexpected"],
  );
  // 允许集推导不给升级内容，不受影响；阶段按分类。
  deepEqual(deriveTestAllowedDecisions(mixed), ["escalate"]);
  equal(testPhaseForDecision("escalate", "harness-defect"), "test-harness-defect");
  equal(testPhaseForDecision("escalate", "needs-decision"), "test-escalated");
});

test("1.4.11 B7b：accept 不看结果的标签，看有没有未决的步骤（1.4.12 E1）；out-of-scope 与连续第二次的 flaky 也能在合同替换里点名", () => {
  const contract = [contractStep("ts-1", "A"), contractStep("ts-2", "B")];
  const allPass = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass"), step("ts-2", "pass")], stepIds: null },
    [],
    new Map(),
  );
  // 每一步都记了、都过了的 needs-review：和 completed 一样能接受。
  const allPassNeedsReview = admission(allPass, { outcome: "needs-review" });
  deepEqual(deriveTestAllowedDecisions(allPassNeedsReview), ["accept", "escalate"]);
  deepEqual(deriveTestDecisionBlockers({ decision: "accept" }, allPassNeedsReview), []);
  // H29 的死路翻过来（1.4.12 E1）：漏报的一步在同目标上一次尝试里通过，是有效通过，接受被接受；上一次的记录是
  // 失败时它是未决，`step-unreported` 点名它（更早的通过不越过最近的那条记录）。
  const earlier = (verdict: "pass" | "fail") => [
    {
      targetTaskId: TARGET_A,
      attemptOrdinal: 1,
      steps: [verdict === "pass" ? step("ts-2", "pass") : step("ts-2", "fail", "flaky")],
    },
  ];
  const carried = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass")], stepIds: null },
    earlier("pass"),
    new Map(),
  );
  equal(deriveUnionVerdict(carried), "pass");
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "accept" },
      admission(carried, { outcome: "needs-review" }),
    ),
    [],
  );
  const undecided = deriveStepViews(
    contract,
    { steps: [step("ts-1", "pass")], stepIds: null },
    earlier("fail"),
    new Map(),
  );
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "accept" },
      admission(undecided, { outcome: "needs-review" }),
    ),
    ["verdict:cannot-conclude", "step-unreported:ts-2"],
  );

  const escalate = (view: TestAdmissionView, stepIds: readonly string[]) =>
    deriveTestDecisionBlockers(
      { decision: "escalate", escalation: { classification: "harness-defect", stepIds } },
      view,
    );
  const failedOnce = (classification: "out-of-scope" | "flaky") =>
    deriveStepViews(
      contract,
      { steps: [step("ts-1", "pass"), step("ts-2", "fail", classification)], stepIds: null },
      [],
      new Map(),
    );
  // out-of-scope 没有再跑的路，能点名。
  deepEqual(escalate(admission(failedOnce("out-of-scope")), ["ts-2"]), []);
  // 第一次 flaky 还能再跑，点不了；上一次也是 flaky 的那一步再跑被拒，能点名。
  deepEqual(escalate(admission(failedOnce("flaky")), ["ts-2"]), ["harness-step:ts-2"]);
  const repeated = admission(failedOnce("flaky"), { previouslyFlakyStepIds: ["ts-2"] });
  deepEqual(
    deriveTestDecisionBlockers(
      { decision: "request-another-attempt", stepIds: ["ts-2"] },
      repeated,
    ),
    ["flaky-repeat:ts-2"],
  );
  deepEqual(escalate(repeated, ["ts-2"]), []);
  deepEqual(escalate(repeated, ["ts-1", "ts-2"]), ["harness-step:ts-1"]);
});

test("合同替换的两个选项（1.4.11 B4）：换合同一行一条 Test 的建议、守在 2,048 之内；照旧写明还能不能再跑", () => {
  const options = testContractDecisionOptions({
    language: "en",
    namedSteps: [
      { stepId: "ts-2", criterion: "ac-2", recommendedAction: "Expect 201,\n not 200." },
    ],
    rerunAdmissible: true,
    attemptCount: 1,
    maxAttempts: 2,
  });
  deepEqual(
    options.map((entry) => entry.option),
    ["replace-test-contract", "keep-test-contract"],
  );
  equal(options[0].impact.endsWith("\nts-2 (ac-2): Expect 201, not 200."), true, options[0].impact);
  // 换合同之后沿用的条件写在影响说明里（1.4.12 E1，决定 4）。
  ok(
    options[0].impact.includes(
      "Steps that were not named and had passed keep their passes when the replacement leaves the environment and the setup policy as they are; otherwise every step runs again.",
    ),
  );
  equal(options[1].impact.includes("still possible (1 of 2 attempts used)"), true);
  const exhausted = testContractDecisionOptions({
    language: "zh-Hans",
    namedSteps: [{ stepId: "ts-1", criterion: "ac-1", recommendedAction: "期望值应为 201。" }],
    rerunAdmissible: false,
    attemptCount: 2,
    maxAttempts: 2,
  });
  equal(exhausted[0].impact.startsWith("这一代测试收尾"), true);
  ok(
    exhausted[0].impact.includes(
      "替换合同不改环境与设置策略时，没点名、已通过的步骤保留它们的通过；否则每一步都重跑。",
    ),
  );
  equal(exhausted[1].impact.includes("2 次都用了"), true, exhausted[1].impact);
  equal(exhausted[1].impact.includes("只剩再次上报或取消"), true);
  const classified = testContractDecisionOptions({
    language: "en",
    namedSteps: [{ stepId: "ts-1", criterion: "ac-1", recommendedAction: "Ask the user." }],
    rerunAdmissible: false,
    attemptCount: 1,
    maxAttempts: 3,
  });
  equal(classified[1].impact.includes("classification does not allow a rerun"), true);
  // 二十个点名步骤、每条建议都很长（含代理对）：影响说明仍在记录的上限之内，每一行仍以步骤开头。
  const crowded = testContractDecisionOptions({
    language: "en",
    namedSteps: Array.from({ length: 20 }, (_, index) => ({
      stepId: `ts-${index + 1}`,
      criterion: `ac-${index + 1}`,
      recommendedAction: "😀".repeat(3000),
    })),
    rerunAdmissible: false,
    attemptCount: 1,
    maxAttempts: 1,
  });
  equal(crowded[0].impact.length <= 2048, true, String(crowded[0].impact.length));
  equal(crowded[0].impact.isWellFormed(), true);
  const lines = crowded[0].impact.split("\n");
  equal(lines.length, 21);
  equal(lines[20]?.startsWith("ts-20 (ac-20): 😀"), true);
});
