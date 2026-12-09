import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import {
  createControllerImplementationReviewDecision,
  parseControllerImplementationReviewDecision,
} from "../../../src/governance/review/controller-implementation-review-decision.js";
import { controllerReviewDecisionEventId } from "../../../src/governance/review/controller-review-decision.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  CONTROLLER_REVIEW_DECIDED_AT,
  CONTROLLER_REVIEW_DECISION_UUID,
  controllerImplementationReviewDecisionInput,
  controllerReviewEscalationFixture,
  createControllerImplementationReviewDecisionFixture,
} from "./controller-implementation-review-decision.fixture.js";

useDisposableDurability();

/**
 * 级别 0（纯逻辑）：Controller 对单个 implementation 目标的评审决定记录——形状、最小一致性、摘要与解析
 * （ADR-0012 D5）。这里没有文件系统事实；`wf test levels` 按 `useDisposableDurability()` 把本目录的文件归
 * 1 级，沿用的是这个目录的一次性耐久约定。
 *
 * 1.4.8 批 1 的可选成员（检查上的 `anchorIds` 与 `establishedBy`、`waitingOn`、续接依据里的 `userAnswer`、
 * `delegatedItems`）：没写就是缺席，从不归一成 `null`，所以不带它们的决定摘要与加入它们之前相同——
 * `PRE_1_4_8_FIXTURE_DIGESTS` 是第 0 步在改动任何源码之前从 `7d1f378c` 量出的值。
 */

function createDecision(input = controllerImplementationReviewDecisionInput()) {
  return createControllerImplementationReviewDecision(input, {
    clock: () => CONTROLLER_REVIEW_DECIDED_AT,
    uuidFactory: () => CONTROLLER_REVIEW_DECISION_UUID,
  });
}

function isDecisionError(error: unknown): error is ModuleError<string> {
  return (
    error instanceof ModuleError &&
    error.code === "wakeflow-controller-implementation-review-decision"
  );
}

test("Controller Implementation Review Decision保存独立审查事实、完成证据并派生稳定Event身份", () => {
  const decision = createControllerImplementationReviewDecisionFixture();
  equal(decision.decision, "accept");
  equal(decision.assessment.requirementAlignment, "aligned");
  equal(decision.independentChecks[0].outcome, "passed");
  equal(decision.escalation, null);
  equal(decision.resumption, null);
  equal(decision.callbackLanding, null);
  equal(decision.targetCompletion?.event, "stop");
  equal(Object.isFrozen(decision), true);
  equal(Object.isFrozen(decision.reviewed), true);
  equal(Object.isFrozen(decision.independentChecks), true);
  equal(Object.isFrozen(decision.independentChecks[0]), true);
  equal(
    controllerReviewDecisionEventId(decision),
    `demand-event_${CONTROLLER_REVIEW_DECISION_UUID}`,
  );
});

test("四类Controller决定：accept 要求完成证据，escalate 当且仅当携带升级，blocked 要求阻塞原因", () => {
  for (const decisionType of ["accept", "rework", "blocked", "escalate"] as const) {
    const decision = createDecision(controllerImplementationReviewDecisionInput(decisionType));
    equal(decision.decision, decisionType);
    equal(decision.escalation !== null, decisionType === "escalate");
  }
  // needs-review 结果的 accept 必须带锚点→托管证据绑定；绑定只属于 accept（§13.121 D7）。
  const evidenceId = parseWakeflowDurableIdOfKind(
    "evidence_11111111-1111-4111-8111-111111111111",
    "evidence",
    "$evidence",
  );
  const acceptInput = controllerImplementationReviewDecisionInput("accept");
  const needsReviewInput = {
    ...acceptInput,
    reviewed: { ...acceptInput.reviewed, targetResultOutcome: "needs-review" as const },
  };
  throws(
    () => createDecision(needsReviewInput),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  const bound = createDecision({
    ...needsReviewInput,
    anchorEvidence: [{ anchorId: "ac-1", evidenceIds: [evidenceId] }],
  });
  equal(bound.anchorEvidence?.length, 1);
  equal(bound.reviewed.targetResultOutcome, "needs-review");
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("rework"),
        anchorEvidence: [{ anchorId: "ac-1", evidenceIds: [evidenceId] }],
      }),
    // The Schema itself now requires anchorEvidence null outside accept; the codec relation check backs it.
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  // rework 的实现质量是 Controller 的判断：改动没问题只是报告要重做记 satisfactory，无法核实记 unverified（§13.120 D6）。
  for (const quality of ["satisfactory", "unverified", "defective"] as const) {
    const decision = createDecision({
      ...controllerImplementationReviewDecisionInput("rework"),
      assessment: { requirementAlignment: "aligned", implementationQuality: quality },
    });
    equal(decision.assessment.implementationQuality, quality);
  }
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("accept"),
        targetCompletion: null,
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("accept"),
        assessment: { requirementAlignment: "aligned", implementationQuality: "defective" },
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("rework"),
        escalation: controllerReviewEscalationFixture(),
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("escalate"),
        escalation: null,
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  throws(
    () =>
      createDecision({
        ...controllerImplementationReviewDecisionInput("blocked"),
        blockingReasons: [],
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
});

test("resumption 记录 blocked 或 escalated 之后再决定的依据，并进入摘要", () => {
  const resumed = createDecision({
    ...controllerImplementationReviewDecisionInput("rework"),
    resumption: {
      previousDecisionId: parseWakeflowDurableIdOfKind(
        "target-review-decision_dededede-dede-4ded-8ded-dededededede",
        "target-review-decision",
      ),
      basis: {
        kind: "decision-recorded",
        escalationEventId: parseWakeflowDurableIdOfKind(
          "demand-event_efefefef-efef-4efe-8efe-efefefefefef",
          "demand-event",
        ),
      },
      summary: "用户已回答升级：按原表述返工。",
    },
  });
  equal(resumed.resumption?.basis.kind, "decision-recorded");
  const plain = createDecision(controllerImplementationReviewDecisionInput("rework"));
  equal(resumed.decisionDigest === plain.decisionDigest, false);
});

test("Controller Implementation Review Decision拒绝重复check、非法时间、非NFC文本和摘要漂移", () => {
  const base = controllerImplementationReviewDecisionInput();
  throws(
    () =>
      createDecision({
        ...base,
        independentChecks: [base.independentChecks[0], base.independentChecks[0]],
      }),
    (error: unknown) =>
      isDecisionError(error) && (error.reason === "schema" || error.reason === "relation"),
  );
  equal(
    createControllerImplementationReviewDecision(base, {
      clock: () => base.reviewed.targetResultReportedAt,
      uuidFactory: () => CONTROLLER_REVIEW_DECISION_UUID,
    }).decidedAt,
    base.reviewed.targetResultReportedAt,
  );
  throws(
    () =>
      createControllerImplementationReviewDecision(base, {
        clock: () => "not-a-utc-instant" as never,
        uuidFactory: () => CONTROLLER_REVIEW_DECISION_UUID,
      }),
    // 时钟的错误原样上抛：墙上时钟自己说清是结果不合法，决定不再另起一层名字。
    (error: unknown) =>
      error instanceof ModuleError &&
      error.code === "wakeflow-utc-wall-clock" &&
      error.reason === "clock-result",
  );
  throws(
    () => createDecision({ ...base, rationale: "Café" }),
    (error: unknown) => isDecisionError(error) && error.reason === "text",
  );
  // 升级备选的上限按 UTF-16 码元计（共享的 `reviewText`）：Schema 按码点放行 1024 个 emoji，记录仍以
  // `text` 拒绝；512 个（1024 个码元）恰好放行。
  const withOption = (option: string) => ({
    ...controllerImplementationReviewDecisionInput("escalate"),
    escalation: {
      ...controllerReviewEscalationFixture(),
      options: [{ option, impact: "本目标再进入一轮返工。" }],
    },
  });
  equal(createDecision(withOption("😀".repeat(512))).escalation?.options[0]?.option.length, 1024);
  throws(
    () => createDecision(withOption("😀".repeat(1024))),
    (error: unknown) => isDecisionError(error) && error.reason === "text",
  );
  const decision = createDecision(base);
  throws(
    () =>
      parseControllerImplementationReviewDecision({
        ...decision,
        decisionDigest: `sha256:${"0".repeat(64)}`,
      }),
    (error: unknown) => isDecisionError(error) && error.reason === "digest",
  );
});

/** 1.4.8 批 1 第 0 步：四类夹具决定的摘要，在加入可选成员之前从 `7d1f378c` 量出。不随代码改动而更新。 */
const PRE_1_4_8_FIXTURE_DIGESTS = {
  accept: "sha256:a14a3baaa7afccf655baad9dbf173b23a3e81bcd622f06afa9a83bf910532f12",
  rework: "sha256:dff809356d7147e833309948437b9a2165d43ef8a758a94a76dd81c704fca596",
  blocked: "sha256:ef0720f3657834b9b60a99e2c5e27bf8b0bc08ea79ceac9d22e2d7679e29a63c",
  escalate: "sha256:99011cc31c3557a530b262c81271d6042a87cd128815d925f3e310f2518a8af9",
} as const;

const PRE_1_4_8_DECISION_KEYS = [
  "anchorEvidence",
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
  "targetCompletion",
  "targetReviewDecisionId",
  "targetTaskId",
];

test("不带 1.4.8 新成员的决定：摘要与加入这些成员之前相同，解析出的值里没有这些键", () => {
  for (const decisionType of ["accept", "rework", "blocked", "escalate"] as const) {
    const decision = createControllerImplementationReviewDecisionFixture(decisionType);
    equal(decision.decisionDigest, PRE_1_4_8_FIXTURE_DIGESTS[decisionType], decisionType);
    equal(Object.keys(decision).sort().join(","), PRE_1_4_8_DECISION_KEYS.join(","), decisionType);
    equal(
      Object.keys(decision.independentChecks[0]).sort().join(","),
      "checkId,method,observation,outcome",
      decisionType,
    );
  }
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
  return parseControllerImplementationReviewDecision(JSON.parse(JSON.stringify(decision)));
}

function rejects(
  input: Parameters<typeof createDecision>[0],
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

test("1.4.8 的可选成员逐个往返：写了就在记录里并进摘要，读回的值深度冻结", () => {
  const blockedInput = controllerImplementationReviewDecisionInput("blocked");
  const [check] = blockedInput.independentChecks;
  const plain = createDecision(blockedInput);

  // 检查上的 anchorIds 与 establishedBy：三个取值都收，键跟在四个必有成员之后。
  for (const establishedBy of ["own-run", "reported-runs", "reading"] as const) {
    const decision = createDecision({
      ...blockedInput,
      independentChecks: [{ ...check, anchorIds: ["ac-1", "ac-2"], establishedBy }],
    });
    deepEqual(decision.independentChecks[0], {
      ...check,
      anchorIds: ["ac-1", "ac-2"],
      establishedBy,
    });
    deepEqual(Object.keys(decision.independentChecks[0]), [
      "checkId",
      "method",
      "outcome",
      "observation",
      "anchorIds",
      "establishedBy",
    ]);
    ok(decision.decisionDigest !== plain.decisionDigest);
    ok(deepFrozen(decision));
    deepEqual(reparsed(decision), decision);
  }
  // 只写其中一个：另一个键不出现。
  const onlyAnchors = createDecision({
    ...blockedInput,
    independentChecks: [{ ...check, anchorIds: ["ac-1"] }],
  });
  equal(Object.hasOwn(onlyAnchors.independentChecks[0], "establishedBy"), false);
  const onlyEstablished = createDecision({
    ...blockedInput,
    independentChecks: [{ ...check, establishedBy: "reading" }],
  });
  equal(Object.hasOwn(onlyEstablished.independentChecks[0], "anchorIds"), false);

  // waitingOn 的两种形状。
  const waitingOnUser = createDecision({
    ...blockedInput,
    waitingOn: { party: "user", question: "保留旧的默认值，还是按新需求改掉？" },
  });
  deepEqual(waitingOnUser.waitingOn, {
    party: "user",
    question: "保留旧的默认值，还是按新需求改掉？",
  });
  const waitingOnCondition = createDecision({ ...blockedInput, waitingOn: { party: "condition" } });
  deepEqual(waitingOnCondition.waitingOn, { party: "condition" });
  equal(
    new Set([plain.decisionDigest, waitingOnUser.decisionDigest, waitingOnCondition.decisionDigest])
      .size,
    3,
  );
  for (const decision of [waitingOnUser, waitingOnCondition]) {
    ok(deepFrozen(decision));
    deepEqual(reparsed(decision), decision);
  }

  // 续接依据里的 userAnswer：只在 condition-cleared 上；不带时与此前的续接是同一个值。
  const resumption = {
    previousDecisionId: PREVIOUS_DECISION_ID,
    basis: { kind: "condition-cleared" as const },
    summary: "使用者已回答搁置的问题。",
  };
  const acceptInput = controllerImplementationReviewDecisionInput("accept");
  const resumed = createDecision({ ...acceptInput, resumption });
  deepEqual(resumed.resumption?.basis, { kind: "condition-cleared" });
  const answered = createDecision({
    ...acceptInput,
    resumption: {
      ...resumption,
      basis: { kind: "condition-cleared", userAnswer: "保留旧的默认值。" },
    },
  });
  deepEqual(answered.resumption?.basis, {
    kind: "condition-cleared",
    userAnswer: "保留旧的默认值。",
  });
  ok(answered.decisionDigest !== resumed.decisionDigest);
  ok(deepFrozen(answered));
  deepEqual(reparsed(answered), answered);

  // delegatedItems：任何一种决定都可以带。
  for (const decisionType of ["accept", "rework", "blocked", "escalate"] as const) {
    const input = controllerImplementationReviewDecisionInput(decisionType);
    const delegated = createDecision({ ...input, delegatedItems: ["cd-1", "cd-12"] });
    deepEqual(delegated.delegatedItems, ["cd-1", "cd-12"]);
    ok(delegated.decisionDigest !== createDecision(input).decisionDigest);
    ok(deepFrozen(delegated));
    deepEqual(reparsed(delegated), delegated);
  }
});

test("1.4.8 的可选成员的拒绝：重复的锚点与条目、blocked 之外的 waitingOn、问题与等待方不配、过长的回答、null", () => {
  const blockedInput = controllerImplementationReviewDecisionInput("blocked");
  const [check] = blockedInput.independentChecks;
  rejects(
    { ...blockedInput, independentChecks: [{ ...check, anchorIds: ["ac-1", "ac-1"] }] },
    ["schema", "relation"],
    "$/independentChecks/0/anchorIds",
  );
  // 锚点标识与 checkId 同一条词法。
  rejects({ ...blockedInput, independentChecks: [{ ...check, anchorIds: ["ac 1"] }] }, [
    "schema",
    "text",
  ]);

  // waitingOn 只属于 blocked：位置指到它自己（服务据此答 invalid-request 而不是记录的前置条件）。
  for (const decisionType of ["accept", "rework", "escalate"] as const) {
    rejects(
      {
        ...controllerImplementationReviewDecisionInput(decisionType),
        waitingOn: { party: "condition" },
      },
      ["schema", "relation"],
      "$/waitingOn",
    );
  }
  // 等使用者必须带问题；等条件不能带问题。位置指到 question。
  rejects({ ...blockedInput, waitingOn: { party: "user" } }, ["text"], "$/waitingOn/question");
  rejects(
    { ...blockedInput, waitingOn: { party: "condition", question: "还要等多久？" } },
    ["text"],
    "$/waitingOn/question",
  );
  rejects(
    { ...blockedInput, waitingOn: { party: "user", question: " 前面有空格" } },
    ["text"],
    "$/waitingOn/question",
  );

  // 回答至多 1024 个码元：恰好 1024 收，多一个拒绝；整段贴进来的消息放不下。
  const answer = (userAnswer: string) => ({
    ...controllerImplementationReviewDecisionInput("accept"),
    resumption: {
      previousDecisionId: PREVIOUS_DECISION_ID,
      basis: { kind: "condition-cleared" as const, userAnswer },
      summary: "使用者已回答搁置的问题。",
    },
  });
  const longest = createDecision(answer("答".repeat(1024))).resumption?.basis;
  equal(longest?.kind === "condition-cleared" ? longest.userAnswer?.length : null, 1024);
  rejects(answer("答".repeat(1025)), ["text"], "$/resumption/basis/userAnswer");

  // delegatedItems：重复、不是 cd-N、空列表。
  rejects({ ...blockedInput, delegatedItems: ["cd-1", "cd-1"] }, ["schema", "relation"]);
  rejects({ ...blockedInput, delegatedItems: ["ac-1"] }, ["schema"]);
  rejects({ ...blockedInput, delegatedItems: ["cd-0"] }, ["schema"]);

  // 没写就是缺席，从不是 null：存下来的记录里这些键为 null 时不读。
  const stored = JSON.parse(JSON.stringify(createDecision(blockedInput)));
  for (const member of ["waitingOn", "delegatedItems"]) {
    throws(
      () => parseControllerImplementationReviewDecision({ ...stored, [member]: null }),
      (error: unknown) => isDecisionError(error) && error.reason === "schema",
      member,
    );
  }
  // 回答挂不到 decision-recorded 上：那条路的回答是记录决定事件。
  throws(
    () =>
      parseControllerImplementationReviewDecision({
        ...stored,
        resumption: {
          previousDecisionId: PREVIOUS_DECISION_ID,
          basis: {
            kind: "decision-recorded",
            escalationEventId: "demand-event_efefefef-efef-4efe-8efe-efefefefefef",
            userAnswer: "保留旧的默认值。",
          },
          summary: "用户已回答升级。",
        },
      }),
    (error: unknown) => isDecisionError(error) && error.reason === "schema",
  );
});

test("会话自己的结束也是完成证据（1.4.12 E1c）：带 session-end 的 accept 解析、往返摘要不变；不认识的事件仍是 Schema 拒绝", () => {
  const input = controllerImplementationReviewDecisionInput("accept");
  const completion = input.targetCompletion;
  if (completion === null) throw new Error("Expected the accept fixture to carry a completion.");
  const decision = createDecision({
    ...input,
    targetCompletion: { ...completion, event: "session-end" },
  });
  equal(decision.targetCompletion?.event, "session-end");
  // 事件进摘要：与带 stop 的夹具摘要不同。
  ok(String(decision.decisionDigest) !== PRE_1_4_8_FIXTURE_DIGESTS.accept);
  const back = reparsed(decision);
  equal(back.decisionDigest, decision.decisionDigest);
  deepEqual(back, decision);
  const stored = JSON.parse(JSON.stringify(decision));
  throws(
    () =>
      parseControllerImplementationReviewDecision({
        ...stored,
        targetCompletion: { ...stored.targetCompletion, event: "session-start" },
      }),
    (error: unknown) => isDecisionError(error) && error.reason === "schema",
  );
});
