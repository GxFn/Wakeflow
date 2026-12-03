import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  computePayloadTreeDigest,
  deriveContinueBlockers,
  deriveCreationBlockers,
  deriveSupplementAttachBlockers,
  deriveDecisionBlockers,
  deriveDemandCreationIds,
  deriveTerminalBlockers,
  isArchivePayloadPath,
  payloadPrivacyBlockers,
  pendingReviewTargets,
  textPrivacyBlockers,
} from "../../../src/capabilities/demand/decide.js";
import { deriveLifecycleIds } from "../../../src/governance/demand/demand-interruption.js";
import { demandWindowIds } from "../../../src/governance/demand/demand-verify-gates.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { TEST_CONTRACT_STEP_MAXIMUM } from "../../../src/contracts/vocabulary/test-step-vocabulary.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { parsePortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  DEMAND_REWORK_ESCALATION_THRESHOLD,
  decideDemandEventSourcingCommand,
  evolveDemandEventSourcingState,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import type { DemandAggregateState } from "../../../src/governance/demand/model/demand-aggregate-state-model.js";
import {
  computeDemandAggregateStateDigest,
  parseDemandAggregateState,
} from "../../../src/governance/demand/model/demand-aggregate-state-wire.js";
import { deriveNextProjection } from "../../../src/kernel/next-projection.js";
import {
  createDeliveryEnvelopeFixture,
  createDeliveryOutcomeFixture,
  createWorkClaimFixture,
} from "../../governance/delivery/delivery-records.fixture.js";
import {
  createTargetResultCallbackFixture,
  createTargetResultFixture,
} from "../../governance/result/target-result.fixture.js";
import { createControllerImplementationReviewDecisionForState } from "../../governance/review/controller-implementation-review-decision.fixture.js";
import {
  createTaskPackageFixture,
  TASKING_AUTHORITY_DIGEST,
  TASKING_DEMAND_ID,
} from "../../governance/tasking/task-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * demand 切片纯决定：标识派生、归档负载筛选、凭证扫描、阻塞项派生；
 * 决定器侧：第三次 rework 被刹车拒绝、escalate 附带升级事件、用户回答清除升级并放行恢复的
 * accept 与一次 rework（W21 修法 B）、续接回到 active。级别 0（纯逻辑）。
 */

const REQUIREMENT_ID = "requirement_11111111-1111-4111-8111-111111111111";
const DIGEST_A = parseSha256Digest(`sha256:${"a".repeat(64)}`);
const DIGEST_B = parseSha256Digest(`sha256:${"b".repeat(64)}`);
const AT = parseUtcInstance("2026-09-04T10:00:00.000Z");

function parseUtcInstance(value: string) {
  return parseUtcInstant(value);
}

function eventId(hex: string) {
  return parseWakeflowDurableIdOfKind(`demand-event_${hex}`, "demand-event");
}

test("标识由来源确定性派生：同一认领状态同一 Demand，动作与修订号区分生命周期事件", () => {
  const first = deriveDemandCreationIds(REQUIREMENT_ID, DIGEST_A);
  deepEqual(deriveDemandCreationIds(REQUIREMENT_ID, DIGEST_A), first);
  equal(deriveDemandCreationIds(REQUIREMENT_ID, DIGEST_B).demandId === first.demandId, false);
  equal(first.demandId.startsWith("demand_"), true);
  equal(first.eventId.startsWith("demand-event_"), true);
  equal(first.commitId.startsWith("demand-event-commit_"), true);
  const complete = deriveLifecycleIds(first.demandId, "complete", 7);
  deepEqual(deriveLifecycleIds(first.demandId, "complete", 7), complete);
  equal(deriveLifecycleIds(first.demandId, "cancel", 7).eventId === complete.eventId, false);
  equal(deriveLifecycleIds(first.demandId, "complete", 8).commitId === complete.commitId, false);
});

test("归档负载排除可重建检查点，树摘要与顺序无关，只有凭证类命中阻塞", () => {
  equal(isArchivePayloadPath("event-sourcing/commits/0000000001.json"), true);
  equal(isArchivePayloadPath("identity.json"), true);
  equal(isArchivePayloadPath("event-sourcing/snapshots/0000000001.json"), false);
  equal(isArchivePayloadPath("event-sourcing/index/0000000001.json"), false);
  // 任务包目录里死写者留下的原子暂存不是任务包（1.4.1 段 1b）；别处同样前缀的名字不受影响。
  const stageName =
    ".wakeflow-atomic-create-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.tmp";
  equal(isArchivePayloadPath(`artifacts/task-packages/${stageName}`), false);
  equal(
    isArchivePayloadPath(
      "artifacts/task-packages/task-package_11111111-1111-4111-8111-111111111111.json",
    ),
    true,
  );
  equal(isArchivePayloadPath(`artifacts/managed-evidence/${stageName}`), true);
  equal(isArchivePayloadPath("event-sourcing/append-candidates"), false);
  const files = [
    { resourcePath: parsePortableResourcePath("identity.json"), byteCount: 10, digest: DIGEST_A },
    { resourcePath: parsePortableResourcePath("authority.json"), byteCount: 20, digest: DIGEST_B },
  ];
  equal(computePayloadTreeDigest(files), computePayloadTreeDigest([...files].reverse()));
  deepEqual(
    payloadPrivacyBlockers([
      { resourcePath: "artifacts/a.md", text: "see /Users/someone/private and demand_x\n" },
      { resourcePath: "artifacts/b.md", text: "token = abcdefgh12345678\n" },
    ]),
    ["payload-privacy:artifacts/b.md:1:credential-assignment"],
  );
});

test("archive rescans decorated and structured credentials instead of trusting capture-time review", () => {
  const secret = "synthetic".repeat(3);
  for (const text of [
    JSON.stringify({ password: secret }),
    `\u001b[32mDATABASE_PASS\u001b[0mWORD=${secret}`,
    `\u0000PASSWORD=${secret}`,
    `Authorization: Bearer ${secret}`,
  ])
    equal(
      payloadPrivacyBlockers([{ resourcePath: "artifacts/log.txt", text }]).some((b) =>
        b.endsWith("credential-assignment"),
      ),
      true,
    );
});

test("阻塞项派生：完成看路由与门，取消看待评审，continue 看归档结果，认领看看板", () => {
  const claim = {
    status: "claimed" as const,
    claim: { demandId: "demand_00000000-0000-4000-8000-000000000000", claimedAt: AT },
    archive: null,
  } as unknown as Parameters<typeof deriveTerminalBlockers>[0]["claim"];
  const passing = [
    { gate: "config-authority", status: "pass" as const, detail: null },
    { gate: "board-claim", status: "unavailable" as const, detail: "io" },
  ];
  deepEqual(
    deriveTerminalBlockers({
      action: "complete",
      lifecycle: "active",
      awaitingDecision: true,
      postAcceptanceStage: "not-ready",
      demandId: "demand_00000000-0000-4000-8000-000000000000",
      claim,
      pendingReviews: ["target-task_1"],
      gates: passing,
      payloadBlockers: ["payload-privacy:x:1:private-key"],
      archiveConflict: true,
    }),
    [
      "awaiting-decision",
      "route:not-ready",
      "verify:board-claim:unavailable",
      "payload-privacy:x:1:private-key",
      "archive-conflict",
    ],
  );
  deepEqual(
    deriveTerminalBlockers({
      action: "cancel",
      lifecycle: "completed",
      awaitingDecision: false,
      postAcceptanceStage: "not-ready",
      demandId: "demand_ffffffff-ffff-4fff-8fff-ffffffffffff",
      claim,
      pendingReviews: ["target-task_1"],
      gates: [],
      payloadBlockers: [],
      archiveConflict: false,
    }),
    ["lifecycle:completed", "pending-review:target-task_1", "package-claim:claimed"],
  );
  // R4（§13.210）：required-evidence 门失败阻塞完成；取消与 research-evidence 一样跳过它。
  const requiredEvidenceFailing = [
    ...passing.filter((gate) => gate.gate !== "board-claim"),
    { gate: "required-evidence", status: "fail" as const, detail: "missing:commit" },
  ];
  const base = {
    lifecycle: "active" as const,
    awaitingDecision: false,
    postAcceptanceStage: "completion-preflight" as const,
    demandId: "demand_00000000-0000-4000-8000-000000000000",
    claim,
    pendingReviews: [],
    gates: requiredEvidenceFailing,
    payloadBlockers: [],
    archiveConflict: false,
  };
  deepEqual(
    deriveTerminalBlockers({ ...base, action: "complete" }).filter((blocker) =>
      blocker.startsWith("verify:required-evidence"),
    ),
    ["verify:required-evidence:fail"],
  );
  deepEqual(
    deriveTerminalBlockers({ ...base, action: "cancel" }).filter((blocker) =>
      blocker.startsWith("verify:required-evidence"),
    ),
    [],
  );
  deepEqual(
    deriveContinueBlockers({
      rootPresent: true,
      archiveOutcome: "cancelled",
      demandId: "demand_00000000-0000-4000-8000-000000000000",
      claim: null,
      otherActiveDemandId: "demand_11111111-1111-4111-8111-111111111111",
    }),
    [
      "demand-root-present",
      "archive-outcome:cancelled",
      "package-unknown",
      "pod-busy:demand_11111111-1111-4111-8111-111111111111",
    ],
  );
  const archivedClaim = {
    status: "archived",
    archive: { demandId: "demand_00000000-0000-4000-8000-000000000000" },
  } as unknown as Parameters<typeof deriveContinueBlockers>[0]["claim"];
  const archivedContinue = {
    rootPresent: false,
    archiveOutcome: "completed",
    demandId: "demand_00000000-0000-4000-8000-000000000000",
    claim: archivedClaim,
    otherActiveDemandId: null,
    archivedPodId: "pod_00000000-0000-4000-8000-000000000000",
  } as const;
  deepEqual(deriveContinueBlockers({ ...archivedContinue, pod: null }), [
    "pod-unknown:pod_00000000-0000-4000-8000-000000000000",
  ]);
  deepEqual(
    deriveContinueBlockers({
      ...archivedContinue,
      pod: { podId: "pod_00000000-0000-4000-8000-000000000000", lifecycle: "closing" },
    }),
    ["pod-closing:pod_00000000-0000-4000-8000-000000000000"],
  );
  deepEqual(
    deriveContinueBlockers({
      rootPresent: false,
      archiveOutcome: "completed",
      demandId: "demand_00000000-0000-4000-8000-000000000000",
      claim: {
        status: "archived",
        demandType: "research",
        archive: { demandId: "demand_00000000-0000-4000-8000-000000000000" },
      } as unknown as Parameters<typeof deriveContinueBlockers>[0]["claim"],
      otherActiveDemandId: null,
    }),
    ["demand-type:research"],
  );
  deepEqual(
    deriveDecisionBlockers({ rootPresent: true, lifecycle: "active", awaitingDecision: false }),
    ["no-escalation-pending"],
  );
  // 合同替换的一问（1.4.11 B4）只认两个记号：没选、选了别的都不记，null 不当作照旧；别的升级照旧是自由文本。
  const answer = (chosenOption: string | null) =>
    deriveDecisionBlockers({
      rootPresent: true,
      lifecycle: "active",
      awaitingDecision: true,
      testContractChoice: { chosenOption },
    });
  deepEqual(answer(null), ["decision-option-missing"]);
  deepEqual(answer("换掉合同"), ["decision-option-unknown"]);
  deepEqual(answer("replace-test-contract"), []);
  deepEqual(answer("keep-test-contract"), []);
  deepEqual(
    deriveDecisionBlockers({ rootPresent: true, lifecycle: "active", awaitingDecision: true }),
    [],
  );
  deepEqual(
    deriveCreationBlockers({
      claim: { status: "parked" } as unknown as Parameters<
        typeof deriveCreationBlockers
      >[0]["claim"],
      programMatches: false,
      recordMatches: true,
      pod: {
        podId: "pod_99999999-9999-4999-8999-999999999999",
        lifecycle: "closing",
        activeDemandId: "demand_11111111-1111-4111-8111-111111111111",
      },
      requestedPodId: "pod_99999999-9999-4999-8999-999999999999",
    }),
    [
      "package-claim:parked",
      "package-program",
      "pod-closing:pod_99999999-9999-4999-8999-999999999999",
      "pod-busy:demand_11111111-1111-4111-8111-111111111111",
    ],
  );
  deepEqual(
    deriveCreationBlockers({
      claim: { status: "pending" } as unknown as Parameters<
        typeof deriveCreationBlockers
      >[0]["claim"],
      programMatches: true,
      recordMatches: true,
      pod: null,
      requestedPodId: "pod_00000000-0000-4000-8000-000000000000",
    }),
    ["pod-unknown:pod_00000000-0000-4000-8000-000000000000"],
  );
});

test("supplement 包并入 Demand（Q7 裁决）：requirement-supplement 续接必须带包、别的谱系不能带；包要 pending、记录与看板一致、补充的正是本 Demand 的源需求；它不单独认领，终态与续接都把它和源需求包一起结算", () => {
  const demandId = "demand_00000000-0000-4000-8000-000000000000";
  const source = "requirement_11111111-1111-4111-8111-111111111111";
  const supplementId = "requirement_22222222-2222-4222-8222-222222222222";
  type Claim = NonNullable<Parameters<typeof deriveContinueBlockers>[0]["claim"]>;
  const claim = (fields: Record<string, unknown>) => fields as unknown as Claim;
  const record = {
    recordDigest: "sha256:aa",
    programMatches: true,
    demandType: "supplement",
    supplements: source,
  } as const;
  const attach = {
    kind: "requirement-supplement",
    requirementId: supplementId,
    claim: claim({ status: "pending", recordDigest: "sha256:aa" }),
    record,
    sourceRequirementId: source,
  } as const;
  deepEqual(deriveSupplementAttachBlockers(attach), []);
  // 谱系与包必须相配。
  deepEqual(deriveSupplementAttachBlockers({ ...attach, requirementId: null }), [
    "supplement-package-required",
  ]);
  for (const kind of ["optimization", "verified-bug"] as const) {
    deepEqual(deriveSupplementAttachBlockers({ ...attach, kind, requirementId: null }), []);
    deepEqual(deriveSupplementAttachBlockers({ ...attach, kind }), [
      `supplement-package-kind:${kind}`,
    ]);
  }
  // 包本身：看板或 Ledger 上没有、已被认领、不属于本程序、记录与看板不一致、不是 supplement、补充的是别的需求。
  deepEqual(deriveSupplementAttachBlockers({ ...attach, claim: null }), [
    "supplement-package-unknown",
  ]);
  deepEqual(deriveSupplementAttachBlockers({ ...attach, record: null }), [
    "supplement-package-unknown",
  ]);
  deepEqual(
    deriveSupplementAttachBlockers({
      ...attach,
      claim: claim({ status: "claimed", recordDigest: "sha256:bb" }),
      record: { ...record, programMatches: false },
    }),
    [
      "supplement-package-claim:claimed",
      "supplement-package-program",
      "supplement-package-record-drift",
    ],
  );
  deepEqual(
    deriveSupplementAttachBlockers({
      ...attach,
      record: { ...record, demandType: "requirement", supplements: null },
    }),
    ["supplement-package-type:requirement"],
  );
  deepEqual(
    deriveSupplementAttachBlockers({
      ...attach,
      record: { ...record, supplements: "requirement_33333333-3333-4333-8333-333333333333" },
    }),
    ["supplement-package-parent:requirement_33333333-3333-4333-8333-333333333333"],
  );
  deepEqual(
    deriveSupplementAttachBlockers({ ...attach, record: { ...record, supplements: null } }),
    ["supplement-package-parent:none"],
  );
  // 1.4.11：真实环境测试的 Demand，并入之后验收标准超过测试合同的步骤上限就不能并入（与发布预览同一个阻塞项）；
  // 到上限为止照常；别的模式不给总数。
  deepEqual(
    deriveSupplementAttachBlockers({
      ...attach,
      realEnvironmentCriteria: TEST_CONTRACT_STEP_MAXIMUM,
    }),
    [],
  );
  deepEqual(
    deriveSupplementAttachBlockers({
      ...attach,
      realEnvironmentCriteria: TEST_CONTRACT_STEP_MAXIMUM + 1,
    }),
    [
      `real-environment-criteria-exceeded:${TEST_CONTRACT_STEP_MAXIMUM + 1}:${TEST_CONTRACT_STEP_MAXIMUM}`,
    ],
  );

  // 续接：此前并入的包必须仍由本 Demand 归档；续接的阻塞项里排在包级检查之后。
  const archived = claim({ status: "archived", archive: { demandId } });
  const continued = {
    rootPresent: false,
    archiveOutcome: "completed",
    demandId,
    claim: archived,
    otherActiveDemandId: null,
  } as const;
  deepEqual(
    deriveContinueBlockers({
      ...continued,
      supplement: attach,
      attachedSupplements: [{ requirementId: supplementId, claim: archived }],
    }),
    [],
  );
  deepEqual(
    deriveContinueBlockers({
      ...continued,
      supplement: { ...attach, requirementId: null },
      attachedSupplements: [
        { requirementId: supplementId, claim: null },
        {
          requirementId: "requirement_44444444-4444-4444-8444-444444444444",
          claim: claim({ status: "withdrawn", archive: null }),
        },
        {
          requirementId: "requirement_55555555-5555-4555-8555-555555555555",
          claim: claim({
            status: "archived",
            archive: { demandId: "demand_99999999-9999-4999-8999-999999999999" },
          }),
        },
      ],
    }),
    [
      "supplement-package-required",
      `supplement-package-unknown:${supplementId}`,
      "supplement-package-claim:requirement_44444444-4444-4444-8444-444444444444:withdrawn",
      "supplement-package-claim:requirement_55555555-5555-4555-8555-555555555555:archived",
    ],
  );

  // 认领：声明了父需求的包不单独认领，阻塞项带父需求的标识。
  const creation = {
    claim: claim({ status: "pending" }),
    programMatches: true,
    recordMatches: true,
    pod: {
      podId: "pod_99999999-9999-4999-8999-999999999999",
      lifecycle: "open",
      activeDemandId: null,
    },
    requestedPodId: "pod_99999999-9999-4999-8999-999999999999",
  } as const;
  deepEqual(deriveCreationBlockers(creation), []);
  deepEqual(deriveCreationBlockers({ ...creation, supplements: null }), []);
  deepEqual(deriveCreationBlockers({ ...creation, supplements: source }), [
    `supplement-of:${source}`,
  ]);
});

/** 纯链：发布 → 规划 → 投递 → 认领 → 观察 → 结果，得到一个 result-reported 的实现目标。 */
function reportedState() {
  const [published] = decideDemandEventSourcingCommand(null, {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: TASKING_DEMAND_ID,
    eventId: eventId("22222222-2222-4222-8222-222222222222"),
    recordedAt: parseUtcInstant("2026-08-26T10:00:00.000Z"),
    identityDigest: DIGEST_A,
    authorityDigest: TASKING_AUTHORITY_DIGEST,
  });
  const active = evolveDemandEventSourcingState(null, published);
  const taskPackage = createTaskPackageFixture();
  const [planned] = decideDemandEventSourcingCommand(active, {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: eventId("33333333-3333-4333-8333-333333333333"),
    taskPackage,
  });
  const tasking = evolveDemandEventSourcingState(active, planned);
  const claim = createWorkClaimFixture();
  const envelope = createDeliveryEnvelopeFixture({ claim });
  const [prepared] = decideDemandEventSourcingCommand(tasking, {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: eventId("88888888-8888-4888-8888-888888888888"),
    envelope,
    taskPackage,
  });
  const deliveryPrepared = evolveDemandEventSourcingState(tasking, prepared);
  const outcome = createDeliveryOutcomeFixture({ claim, envelope });
  const [observed] = decideDemandEventSourcingCommand(deliveryPrepared, {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: eventId("a1a1a1a1-a1a1-4a1a-8a1a-a1a1a1a1a1a1"),
    outcome,
  });
  const hostEffectObserved = evolveDemandEventSourcingState(deliveryPrepared, observed);
  const targetResult = createTargetResultFixture({ claim, envelope, outcome });
  const [resultEvent] = decideDemandEventSourcingCommand(hostEffectObserved, {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: targetResult,
    callback: createTargetResultCallbackFixture(targetResult),
    evidenceResolution: [],
  });
  return { state: evolveDemandEventSourcingState(hostEffectObserved, resultEvent), targetResult };
}

function reworkCountOf(state: Readonly<DemandAggregateState>): number | undefined {
  const target = state.targetTasks[0];
  return target === undefined || target.workType === "test" ? undefined : target.reworkCount;
}

function withReworkCount(state: Readonly<DemandAggregateState>, reworkCount: number) {
  return parseDemandAggregateState({
    ...state,
    targetTasks: state.targetTasks.map((target) => ({ ...target, reworkCount })),
  });
}

test("第三次 rework 刹车：阈值前照常记录；达到阈值的 rework 被拒，escalate 附带升级并等待用户；回答后带 resumption 的 accept 与一次 rework 可达", () => {
  const { state: reported, targetResult } = reportedState();
  equal(demandWindowIds(reported).length, 1);
  deepEqual(pendingReviewTargets(reported), [reported.targetTasks[0]?.targetTaskId]);
  const review = (
    state: Readonly<DemandAggregateState>,
    decision: ReturnType<typeof createControllerImplementationReviewDecisionForState>,
  ) =>
    decideDemandEventSourcingCommand(state, {
      commandType: "review.decide-target-result",
      commandVersion: 1,
      decision,
    });

  const secondRework = withReworkCount(reported, DEMAND_REWORK_ESCALATION_THRESHOLD - 2);
  const events = review(
    secondRework,
    createControllerImplementationReviewDecisionForState(
      computeDemandAggregateStateDigest(secondRework),
      "rework",
      8,
      targetResult,
    ),
  );
  equal(events.length, 1, "below the threshold the rework is recorded without an escalation");
  const reworked = evolveDemandEventSourcingState(secondRework, events[0]);
  equal(reworkCountOf(reworked), DEMAND_REWORK_ESCALATION_THRESHOLD - 1);

  // 第三次 rework 不再"先记录再升级"：决定器直接拒绝，计数不动，目标仍在 result-reported。
  const atThreshold = withReworkCount(reported, DEMAND_REWORK_ESCALATION_THRESHOLD - 1);
  throws(
    () =>
      review(
        atThreshold,
        createControllerImplementationReviewDecisionForState(
          computeDemandAggregateStateDigest(atThreshold),
          "rework",
          8,
          targetResult,
        ),
      ),
    (error: unknown) =>
      error instanceof ModuleError &&
      error.code === "wakeflow-demand-event-sourcing-decision" &&
      error.reason === "transition",
  );

  // Controller 改记 escalate：同一提交附带 review-decision 来源的升级事件，Demand 等待用户。
  const escalateDecision = createControllerImplementationReviewDecisionForState(
    computeDemandAggregateStateDigest(atThreshold),
    "escalate",
    8,
    targetResult,
  );
  const escalated = review(atThreshold, escalateDecision);
  equal(escalated.length, 2);
  const escalation = escalated[1];
  if (escalation?.eventType !== "lifecycle.demand-escalated")
    throw new Error("expected escalation");
  equal(escalation.data.escalation.source.kind, "review-decision");
  let state = evolveDemandEventSourcingState(atThreshold, escalated[0]);
  state = evolveDemandEventSourcingState(state, escalation);
  equal(state.awaitingDecision?.escalationEventId, escalation.eventId);
  equal(state.targetTasks[0]?.phase, "escalated");
  equal(
    reworkCountOf(state),
    DEMAND_REWORK_ESCALATION_THRESHOLD - 1,
    "a refused rework is not counted",
  );

  const [recorded] = decideDemandEventSourcingCommand(state, {
    commandType: "lifecycle.record-decision",
    commandVersion: 1,
    demandId: TASKING_DEMAND_ID,
    eventId: eventId("44444444-4444-4444-8444-444444444444"),
    recordedAt: AT,
    decision: {
      escalationEventId: escalation.eventId,
      text: "Accept the current result with the recorded residual risks.",
      chosenOption: "Accept the current result with the recorded residual risks.",
    },
  });
  equal(recorded.eventType, "lifecycle.decision-recorded");
  const answered = evolveDemandEventSourcingState(state, recorded);
  equal(answered.awaitingDecision, undefined);
  equal(answered.lifecycle, "active");

  // 回答后经既有 resumption 路径：accept 可达；用户要求再返工时同一依据放行这一次 rework，计数继续累计。
  const resumption = {
    previousDecisionId: escalateDecision.targetReviewDecisionId,
    basis: { kind: "decision-recorded" as const, escalationEventId: escalation.eventId },
    summary: "用户已回答升级。",
  };
  const answeredDigest = computeDemandAggregateStateDigest(answered);
  const accepted = review(
    answered,
    createControllerImplementationReviewDecisionForState(
      answeredDigest,
      "accept",
      8,
      targetResult,
      {
        resumption,
      },
    ),
  );
  equal(accepted.length, 1);
  equal(evolveDemandEventSourcingState(answered, accepted[0]).targetTasks[0]?.phase, "accepted");
  const reworkedAgain = review(
    answered,
    createControllerImplementationReviewDecisionForState(
      answeredDigest,
      "rework",
      8,
      targetResult,
      {
        resumption,
      },
    ),
  );
  equal(reworkedAgain.length, 1, "the answered escalation releases the brake once");
  const afterAnswer = evolveDemandEventSourcingState(answered, reworkedAgain[0]);
  equal(afterAnswer.targetTasks[0]?.phase, "rework-requested");
  equal(reworkCountOf(afterAnswer), DEMAND_REWORK_ESCALATION_THRESHOLD);
});

test("续接：已完成状态回到 active 并要求先规划；活动状态不能续接", () => {
  const { state: reported, targetResult } = reportedState();
  const [acceptedEvent] = decideDemandEventSourcingCommand(reported, {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: createControllerImplementationReviewDecisionForState(
      computeDemandAggregateStateDigest(reported),
      "accept",
      8,
      targetResult,
    ),
  });
  const accepted = evolveDemandEventSourcingState(reported, acceptedEvent);
  const completedLike = parseDemandAggregateState({ ...accepted, lifecycle: "completed" });
  const [continued] = decideDemandEventSourcingCommand(completedLike, {
    commandType: "lifecycle.continue-demand",
    commandVersion: 1,
    demandId: TASKING_DEMAND_ID,
    eventId: eventId("55555555-5555-4555-8555-555555555555"),
    recordedAt: AT,
    continuation: {
      kind: "optimization",
      summary: "Tighten the focused checks after the first delivery.",
      archiveRef: "archives/demand_x/0000000009",
      archiveManifestDigest: DIGEST_A,
      previousStreamRevision: 9,
    },
  });
  equal(continued.eventType, "lifecycle.demand-continued");
  const reopened = evolveDemandEventSourcingState(completedLike, continued);
  equal(reopened.lifecycle, "active");
  equal(reopened.continuation?.planningRequired, true);
  throws(
    () =>
      decideDemandEventSourcingCommand(reported, {
        commandType: "lifecycle.continue-demand",
        commandVersion: 1,
        demandId: TASKING_DEMAND_ID,
        eventId: eventId("77777777-7777-4777-8777-777777777777"),
        recordedAt: AT,
        continuation: {
          kind: "verified-bug",
          summary: "x",
          archiveRef: "archives/demand_x/0000000009",
          archiveManifestDigest: DIGEST_A,
          previousStreamRevision: 9,
        },
      }),
    // 活动状态的续接由聚合状态模块拒绝；命令处理器把它报成 decision-rejected。
    (error: unknown) => {
      ok(error instanceof ModuleError);
      equal(error.reason, "transition");
      return true;
    },
  );
});

test("等待用户决策的路由把下一步交给用户并建议 wakeflow_continue_demand", () => {
  const next = deriveNextProjection({
    disposition: "awaiting-decision",
    frontiers: [{ kind: "decision-required" }],
    blockers: [{ kind: "awaiting-decision" }],
  });
  equal(next.owner, "user");
  equal(next.suggestedTool, "wakeflow_continue_demand");
});

test("取消理由、决定正文与续接摘要只拒凭证类命中（复审 G3）", () => {
  deepEqual(textPrivacyBlockers("reason", "The optimization is no longer wanted."), []);
  deepEqual(textPrivacyBlockers("reason", "pasted by mistake:\n-----BEGIN PRIVATE KEY-----\nabc"), [
    "privacy:reason:2:private-key",
  ]);
  // 路径与裸 UUID 不是凭证：终态文本里允许出现（归档扫描同一策略）。
  deepEqual(
    textPrivacyBlockers("decision", "see /tmp/notes and 0f0f0f0f-1111-4222-8333-444444444444"),
    [],
  );
});
