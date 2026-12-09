import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { controllerReviewDecisionEventId } from "../../../src/governance/review/controller-review-decision.js";
import {
  type CreateControllerTestReviewDecisionInput,
  createControllerTestReviewDecision,
  parseControllerTestReviewDecision,
} from "../../../src/governance/review/controller-test-review-decision.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  productDefectEscalation,
  TEST_REVIEW_REPORTED_AT as REPORTED_AT,
  testReviewDecisionBaseInput,
} from "./controller-test-review-decision.fixture.js";

useDisposableDurability();

/**
 * 级别 0（纯逻辑）：Controller 对单个 test 目标的评审决定记录——形状、最小一致性、摘要与解析（ADR-0012 D4）。
 * 这里没有文件系统事实；`wf test levels` 按 `useDisposableDurability()` 把本目录的文件归 1 级，沿用的是这个
 * 目录的一次性耐久约定。
 *
 * 1.4.8 批 1 的可选成员（检查上的 `stepIds` 与 `establishedBy`、`waitingOn`、续接依据里的 `userAnswer`）：
 * 没写就是缺席，从不归一成 `null`，所以不带它们的决定摘要与加入它们之前相同——`PRE_1_4_8_FIXTURE_DIGEST`
 * 是第 0 步在改动任何源码之前从 `7d1f378c` 量出的值。
 */

const DECIDED_AT = parseUtcInstant("2026-08-29T12:35:00.000Z");
const ROLLED_BACK_AT = parseUtcInstant("2026-08-29T12:33:00.000Z");
const DECISION_UUID = "e5e5e5e5-e5e5-45e5-85e5-e5e5e5e5e5e5";
const EQUAL_TIME_DECISION_UUID = "e6e6e6e6-e6e6-46e6-86e6-e6e6e6e6e6e6";
const ROLLBACK_DECISION_UUID = "e7e7e7e7-e7e7-47e7-87e7-e7e7e7e7e7e7";

function createDecision(input: CreateControllerTestReviewDecisionInput) {
  return createControllerTestReviewDecision(input, {
    clock: () => DECIDED_AT,
    uuidFactory: () => DECISION_UUID,
  });
}

function isDecisionError(error: unknown): error is ModuleError<string> {
  return error instanceof ModuleError && error.code === "wakeflow-controller-test-review-decision";
}

test("ControllerTestReviewDecision接受完整Evidence与完成证据但不自动完成Demand", () => {
  const decision = createDecision(testReviewDecisionBaseInput());
  equal(decision.kind, "WakeflowControllerTestReviewDecision");
  equal(decision.decision, "accept");
  equal(decision.stepIds, null);
  equal(decision.escalation, null);
  equal(decision.targetCompletion?.event, "stop");
  equal(Object.hasOwn(decision, "demandCompletion"), false);
  equal(controllerReviewDecisionEventId(decision), `demand-event_${DECISION_UUID}`);
  // 1.4.11 B7b：accept 不看被评结果的标签，每一步都记了的 needs-review 也能接受（覆盖由切片核对）。
  const base = testReviewDecisionBaseInput();
  equal(
    createDecision({ ...base, reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" } })
      .decision,
    "accept",
  );
  throws(
    () => createDecision({ ...testReviewDecisionBaseInput(), targetCompletion: null }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
});

test("ControllerTestReviewDecision区分带范围的另一次attempt、产品缺陷升级、需要决定的升级与阻塞", () => {
  const base = testReviewDecisionBaseInput();
  const anotherAttempt = createDecision({
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" },
    decision: "request-another-attempt",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
    independentChecks: [
      {
        checkId: "controller-test-inconclusive",
        method: "复验当前Evidence覆盖范围。",
        outcome: "inconclusive",
        observation: "环境读取中断，现有Evidence不足以关闭问题。",
      },
    ],
    rationale: "需要后续owner规划另一logical Test attempt。",
    stepIds: ["ts-2"],
    targetCompletion: null,
  });
  equal(anotherAttempt.decision, "request-another-attempt");
  equal(anotherAttempt.stepIds?.[0], "ts-2");
  throws(
    () => createDecision({ ...base, decision: "accept", stepIds: ["ts-1"] }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );

  const productDefect = createDecision({
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" },
    decision: "escalate",
    assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-product-defect",
        method: "独立复现Test Evidence中的产品行为。",
        outcome: "failed",
        observation: "已接受实现在线上等价环境稳定复现缺陷。",
      },
    ],
    rationale: "保留Evidence并升级到产品remediation，不重派Test。",
    escalation: productDefectEscalation(),
    targetCompletion: null,
  });
  equal(productDefect.decision, "escalate");
  equal(productDefect.escalation?.classification, "product-defect");

  const needsDecision = createDecision({
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" },
    decision: "escalate",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-needs-decision",
        method: "对照需求包与真实环境行为。",
        outcome: "inconclusive",
        observation: "需求对该行为没有明确表述，需要用户裁定。",
      },
    ],
    rationale: "Controller 不能单方面裁定需求含义。",
    escalation: {
      classification: "needs-decision",
      userDecision: {
        issue: "真实环境行为与需求表述冲突，需要用户裁定。",
        requirementRefs: [],
        evidence: [],
        options: [{ option: "按当前行为接受。", impact: "需求包需要补充说明。" }],
        recommendation: "建议补充需求说明后接受。",
      },
    },
    targetCompletion: null,
  });
  equal(needsDecision.escalation?.classification, "needs-decision");

  const blocked = createDecision({
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "blocked" },
    decision: "blocked",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
    independentChecks: [
      {
        checkId: "controller-environment-blocked",
        method: "复核Test环境访问边界。",
        outcome: "inconclusive",
        observation: "外部环境当前不可访问。",
      },
    ],
    rationale: "等待外部环境事实。",
    blockingReasons: ["Test环境所有者尚未恢复访问。"],
    targetCompletion: null,
  });
  equal(blocked.decision, "blocked");
});

test("ControllerTestReviewDecision拒绝矛盾结论、无升级的 escalate 并允许wall clock重复或回拨", () => {
  const base = testReviewDecisionBaseInput();
  throws(
    () =>
      createDecision({
        ...base,
        independentChecks: [{ ...base.independentChecks[0], outcome: "failed" }],
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  throws(
    () =>
      createDecision({
        ...base,
        decision: "escalate",
        assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
        targetCompletion: null,
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  const equalTime = createControllerTestReviewDecision(base, {
    clock: () => REPORTED_AT,
    uuidFactory: () => EQUAL_TIME_DECISION_UUID,
  });
  equal(equalTime.decidedAt, REPORTED_AT);
  const rolledBack = createControllerTestReviewDecision(base, {
    clock: () => ROLLED_BACK_AT,
    uuidFactory: () => ROLLBACK_DECISION_UUID,
  });
  equal(rolledBack.decidedAt, ROLLED_BACK_AT);
  throws(
    () =>
      createDecision({
        ...base,
        reviewed: { ...base.reviewed, targetResultOutcome: "blocked" },
        decision: "escalate",
        assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
        independentChecks: [{ ...base.independentChecks[0], outcome: "failed" }],
        escalation: productDefectEscalation(),
        targetCompletion: null,
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
});

/** 1.4.8 批 1 第 0 步：夹具 accept 决定的摘要，在加入可选成员之前从 `7d1f378c` 量出。不随代码改动而更新。 */
const PRE_1_4_8_FIXTURE_DIGEST =
  "sha256:6e595f907ed54b11dbc144541d09769b7c44c45e30f9e835b5e3f86f0b140dc6";

test("不带 1.4.8 新成员的决定：摘要与加入这些成员之前相同，解析出的值里没有这些键", () => {
  const decision = createDecision(testReviewDecisionBaseInput());
  equal(decision.decisionDigest, PRE_1_4_8_FIXTURE_DIGEST);
  equal(
    Object.keys(decision).sort().join(","),
    [
      "assessment",
      "blockingReasons",
      "callbackLanding",
      "controllerWindowId",
      "decidedAt",
      "decision",
      "decisionDigest",
      "demandId",
      "escalation",
      "independentChecks",
      "kind",
      "programId",
      "rationale",
      "residualRisks",
      "resumption",
      "reviewed",
      "schemaVersion",
      "stepIds",
      "targetCompletion",
      "targetReviewDecisionId",
      "targetTaskId",
      "testExecution",
    ].join(","),
  );
  equal(
    Object.keys(decision.independentChecks[0]).sort().join(","),
    "checkId,method,observation,outcome",
  );
});

const PREVIOUS_DECISION_ID = parseWakeflowDurableIdOfKind(
  "target-review-decision_dededede-dede-4ded-8ded-dededededede",
  "target-review-decision",
);

function deepFrozen(value: unknown): boolean {
  if (value === null || typeof value !== "object") return true;
  return Object.isFrozen(value) && Object.values(value).every(deepFrozen);
}

/** 记录落盘再读回：JSON 往返之后解析，值与摘要都不变。 */
function reparsed(decision: ReturnType<typeof createDecision>) {
  return parseControllerTestReviewDecision(JSON.parse(JSON.stringify(decision)));
}

function rejects(
  input: CreateControllerTestReviewDecisionInput,
  reasons: readonly string[],
  path?: string,
): void {
  throws(
    () => createDecision(input),
    (error: unknown) =>
      isDecisionError(error) &&
      reasons.includes(error.reason) &&
      (path === undefined || error.path === path),
  );
}

/** 环境失败之后搁置的测试结果：blocked 的最小合法判断。 */
function blockedInput(): CreateControllerTestReviewDecisionInput {
  const base = testReviewDecisionBaseInput();
  return {
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "blocked" },
    decision: "blocked",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
    independentChecks: [
      {
        checkId: "controller-environment-blocked",
        method: "复核Test环境访问边界。",
        outcome: "inconclusive",
        observation: "外部环境当前不可访问。",
      },
    ],
    rationale: "等待外部环境事实。",
    blockingReasons: ["Test环境所有者尚未恢复访问。"],
    targetCompletion: null,
  };
}

test("1.4.8 的可选成员逐个往返：写了就在记录里并进摘要，读回的值深度冻结", () => {
  const base = testReviewDecisionBaseInput();
  const [check] = base.independentChecks;
  const plain = createDecision(base);

  // 检查上的 stepIds 与 establishedBy（两个取值）；它与决定顶层的重跑范围 stepIds 是两个成员。
  for (const establishedBy of ["own-run", "reading"] as const) {
    const decision = createDecision({
      ...base,
      independentChecks: [{ ...check, stepIds: ["ts-1", "ts-2"], establishedBy }],
    });
    deepEqual(decision.independentChecks[0], {
      ...check,
      stepIds: ["ts-1", "ts-2"],
      establishedBy,
    });
    deepEqual(Object.keys(decision.independentChecks[0]), [
      "checkId",
      "method",
      "outcome",
      "observation",
      "stepIds",
      "establishedBy",
    ]);
    equal(decision.stepIds, null);
    ok(decision.decisionDigest !== plain.decisionDigest);
    ok(deepFrozen(decision));
    deepEqual(reparsed(decision), decision);
  }

  // waitingOn 的两种形状，都在 blocked 上。
  const parked = createDecision(blockedInput());
  const waitingOnUser = createDecision({
    ...blockedInput(),
    waitingOn: { party: "user", question: "测试环境由谁恢复访问？" },
  });
  deepEqual(waitingOnUser.waitingOn, { party: "user", question: "测试环境由谁恢复访问？" });
  const waitingOnCondition = createDecision({
    ...blockedInput(),
    waitingOn: { party: "condition" },
  });
  deepEqual(waitingOnCondition.waitingOn, { party: "condition" });
  equal(
    new Set([
      parked.decisionDigest,
      waitingOnUser.decisionDigest,
      waitingOnCondition.decisionDigest,
    ]).size,
    3,
  );
  for (const decision of [waitingOnUser, waitingOnCondition]) {
    ok(deepFrozen(decision));
    deepEqual(reparsed(decision), decision);
  }

  // 续接依据里的 userAnswer。
  const resumption = {
    previousDecisionId: PREVIOUS_DECISION_ID,
    basis: { kind: "condition-cleared" as const },
    summary: "环境已恢复。",
  };
  const resumed = createDecision({ ...base, resumption });
  deepEqual(resumed.resumption?.basis, { kind: "condition-cleared" });
  const answered = createDecision({
    ...base,
    resumption: {
      ...resumption,
      basis: { kind: "condition-cleared", userAnswer: "由我来恢复，已经可以访问。" },
    },
  });
  deepEqual(answered.resumption?.basis, {
    kind: "condition-cleared",
    userAnswer: "由我来恢复，已经可以访问。",
  });
  ok(answered.decisionDigest !== resumed.decisionDigest);
  ok(deepFrozen(answered));
  deepEqual(reparsed(answered), answered);
});

test("1.4.8 的可选成员的拒绝：重复的步骤、测试检查没有 reported-runs、blocked 之外的 waitingOn、过长的回答、没有 delegatedItems", () => {
  const base = testReviewDecisionBaseInput();
  const [check] = base.independentChecks;
  rejects(
    { ...base, independentChecks: [{ ...check, stepIds: ["ts-1", "ts-1"] }] },
    ["schema", "relation"],
    "$/independentChecks/0/stepIds",
  );
  rejects({ ...base, independentChecks: [{ ...check, stepIds: ["ac-1"] }] }, ["schema"]);
  // 测试报告没有前后两次运行：封闭词汇里没有 reported-runs。
  rejects(
    // @ts-expect-error 测试检查的 establishedBy 只有 own-run 与 reading。
    { ...base, independentChecks: [{ ...check, establishedBy: "reported-runs" }] },
    ["schema"],
  );

  // waitingOn 只属于 blocked。
  rejects({ ...base, waitingOn: { party: "condition" } }, ["schema", "relation"], "$/waitingOn");
  rejects(
    {
      ...base,
      reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" },
      decision: "request-another-attempt",
      assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
      independentChecks: [{ ...check, outcome: "inconclusive" }],
      stepIds: ["ts-2"],
      targetCompletion: null,
      waitingOn: { party: "user", question: "要不要再跑一次？" },
    },
    ["schema", "relation"],
    "$/waitingOn",
  );
  rejects({ ...blockedInput(), waitingOn: { party: "user" } }, ["text"], "$/waitingOn/question");
  rejects(
    { ...blockedInput(), waitingOn: { party: "condition", question: "还要等多久？" } },
    ["text"],
    "$/waitingOn/question",
  );

  const answer = (userAnswer: string): CreateControllerTestReviewDecisionInput => ({
    ...base,
    resumption: {
      previousDecisionId: PREVIOUS_DECISION_ID,
      basis: { kind: "condition-cleared", userAnswer },
      summary: "环境已恢复。",
    },
  });
  const longest = createDecision(answer("答".repeat(1024))).resumption?.basis;
  equal(longest?.kind === "condition-cleared" ? longest.userAnswer?.length : null, 1024);
  rejects(answer("答".repeat(1025)), ["text"], "$/resumption/basis/userAnswer");

  // delegatedItems 只在实现决定上：测试记录把它当作不认识的成员；可选成员为 null 时不读。
  const stored = JSON.parse(JSON.stringify(createDecision(base)));
  for (const extra of [{ delegatedItems: ["cd-1"] }, { waitingOn: null }]) {
    throws(
      () => parseControllerTestReviewDecision({ ...stored, ...extra }),
      (error: unknown) => isDecisionError(error) && error.reason === "schema",
    );
  }
});

test("1.4.11 B4：escalate{harness-defect} 带点名的步骤与 Wakeflow 的两个选项；缺步骤、选项不是那两个记号、别的分类点名步骤、结论 satisfied 各被拒", () => {
  const base = testReviewDecisionBaseInput();
  const userDecision = {
    issue: "ts-2 的期望值与验收标准矛盾，改正后再跑同一步也过不了。",
    requirementRefs: [],
    evidence: [],
    options: [
      { option: "replace-test-contract", impact: "这一代收尾，授权一份替换合同。" },
      { option: "keep-test-contract", impact: "冻结合同不变。" },
    ],
    recommendation: "换合同。",
  };
  const harness: CreateControllerTestReviewDecisionInput = {
    ...base,
    reviewed: { ...base.reviewed, targetResultOutcome: "needs-review" },
    decision: "escalate",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-harness-defect",
        method: "对照验收标准读 ts-2 的期望值。",
        outcome: "failed",
        observation: "期望值写错了，产品行为符合标准。",
      },
    ],
    rationale: "步骤本身错了，交给使用者在换合同与照旧之间选。",
    escalation: { classification: "harness-defect", stepIds: ["ts-2"], userDecision },
    targetCompletion: null,
  };
  const decision = createDecision(harness);
  const escalation = decision.escalation;
  if (escalation?.classification !== "harness-defect") throw new Error("Expected harness-defect.");
  deepEqual(escalation.stepIds, ["ts-2"]);
  deepEqual(
    escalation.userDecision.options.map((option) => option.option),
    ["replace-test-contract", "keep-test-contract"],
  );
  equal(parseControllerTestReviewDecision(decision).decisionDigest, decision.decisionDigest);
  const refused = (input: CreateControllerTestReviewDecisionInput, path: string) =>
    throws(
      () => createDecision(input),
      (error: unknown) => isDecisionError(error) && error.path.startsWith(path),
    );
  refused(
    { ...harness, escalation: { classification: "harness-defect", userDecision } },
    "$/escalation/stepIds",
  );
  refused(
    {
      ...harness,
      escalation: {
        classification: "harness-defect",
        stepIds: ["ts-2"],
        userDecision: { ...userDecision, options: [...userDecision.options].reverse() },
      },
    },
    "$/escalation/userDecision/options",
  );
  const { options: _options, ...withoutOptions } = userDecision;
  refused(
    {
      ...harness,
      escalation: {
        classification: "harness-defect",
        stepIds: ["ts-2"],
        userDecision: withoutOptions,
      },
    },
    "$/escalation/userDecision/options",
  );
  refused(
    {
      ...harness,
      escalation: { classification: "needs-decision", stepIds: ["ts-2"], userDecision },
    },
    "$/escalation/stepIds",
  );
  refused(
    { ...harness, assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" } },
    "$/decision",
  );
  // 记录 Schema 同样把关：点名的步骤只与 harness-defect 同在。
  const stored = JSON.parse(JSON.stringify(decision));
  throws(
    () =>
      parseControllerTestReviewDecision({
        ...stored,
        escalation: { ...stored.escalation, classification: "needs-decision" },
      }),
    (error: unknown) => isDecisionError(error) && error.reason === "schema",
  );
});

test("会话自己的结束也是完成证据（1.4.12 E1c）：带 session-end 的 accept 解析、往返摘要不变；不认识的事件仍是 Schema 拒绝", () => {
  const input = testReviewDecisionBaseInput();
  const completion = input.targetCompletion;
  if (completion === null) throw new Error("Expected the accept fixture to carry a completion.");
  const decision = createDecision({
    ...input,
    targetCompletion: { ...completion, event: "session-end" },
  });
  equal(decision.targetCompletion?.event, "session-end");
  // 事件进摘要：与带 stop 的夹具摘要不同。
  ok(String(decision.decisionDigest) !== PRE_1_4_8_FIXTURE_DIGEST);
  const back = reparsed(decision);
  equal(back.decisionDigest, decision.decisionDigest);
  deepEqual(back, decision);
  const stored = JSON.parse(JSON.stringify(decision));
  throws(
    () =>
      parseControllerTestReviewDecision({
        ...stored,
        targetCompletion: { ...stored.targetCompletion, event: "session-start" },
      }),
    (error: unknown) => isDecisionError(error) && error.reason === "schema",
  );
});
