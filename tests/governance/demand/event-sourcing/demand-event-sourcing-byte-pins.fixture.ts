import { parseDemandEventStreamRevision } from "../../../../src/contracts/identity/demand-event-stream-position.js";
import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
  type WakeflowDurableIdKind,
} from "../../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../../src/foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest, type Sha256Digest } from "../../../../src/foundation/crypto/sha256.js";
import { parsePortableResourcePath } from "../../../../src/foundation/filesystem/portable-resource-path.js";
import { parseUtcInstant, type UtcInstant } from "../../../../src/foundation/time/utc-instant.js";
import {
  computeDeliveryPromptDigest,
  createDeliveryEnvelope,
  type DeliveryEnvelope,
  deliveryTaskPackageRef,
  type TargetDeliveryProductDefectRemediationContext,
  type TargetDeliveryReworkContext,
} from "../../../../src/governance/delivery/delivery-envelope.js";
import {
  createDeliveryOutcome,
  type DeliveryOutcome,
} from "../../../../src/governance/delivery/delivery-outcome.js";
import { createDeliveryRearm } from "../../../../src/governance/delivery/delivery-rearm.js";
import {
  createWorkClaim,
  type WorkClaim,
} from "../../../../src/governance/delivery/work-claims.js";
import type { DemandEventSourcingAggregate } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-aggregate.js";
import type { DemandEventSourcingCommand } from "../../../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import type { DemandAggregateState } from "../../../../src/governance/demand/model/demand-aggregate-state-model.js";
import { decideTargetResultReviewInDemandAggregateState } from "../../../../src/governance/demand/model/demand-aggregate-state-review.js";
import { computeDemandAggregateStateDigest } from "../../../../src/governance/demand/model/demand-aggregate-state-wire.js";
import {
  computeDemandAuthorityDigest,
  createDemandAuthority,
  type DemandAuthority,
  type DemandTestingMode,
  parseDemandAuthority,
} from "../../../../src/governance/demand/model/demand-authority.js";
import { createDemandIdentity } from "../../../../src/governance/demand/model/demand-identity.js";
import { createManagedEvidenceManifest } from "../../../../src/governance/evidence/managed-evidence-manifest.js";
import { parseLedgerAuthorityMemberReference } from "../../../../src/governance/ledger/ledger-authority-reader.js";
import { parseRequirementLineageReference } from "../../../../src/governance/ledger/requirement-lineage.js";
import { createDemandCompletion } from "../../../../src/governance/lifecycle/demand-completion.js";
import { createImplementationTargetResult } from "../../../../src/governance/result/implementation-target-result.js";
import { createImplementationTargetResultReport } from "../../../../src/governance/result/implementation-target-result-report.js";
import type {
  TargetResult,
  TargetResultDeliveryBinding,
} from "../../../../src/governance/result/target-result.js";
import {
  computeTargetResultCallbackPromptDigest,
  deriveTargetResultCallbackId,
  type TargetResultCallbackRecord,
} from "../../../../src/governance/result/target-result-callback.js";
import { unobservedTargetSessionPrompts } from "../../../../src/governance/result/target-session-prompts.js";
import { createTestTargetResult } from "../../../../src/governance/result/test-target-result.js";
import { createTestTargetResultReport } from "../../../../src/governance/result/test-target-result-report.js";
import {
  type CreateControllerImplementationReviewDecisionInput,
  createControllerImplementationReviewDecision,
} from "../../../../src/governance/review/controller-implementation-review-decision.js";
import { createControllerProductDefectRemediationAuthorization } from "../../../../src/governance/review/controller-product-defect-remediation-authorization.js";
import {
  type CreateControllerTestReviewDecisionInput,
  createControllerTestReviewDecision,
} from "../../../../src/governance/review/controller-test-review-decision.js";
import { createTargetDeliveryProductDefectRemediationContext } from "../../../../src/governance/review/target-delivery-product-defect-remediation-context.js";
import { createTargetDeliveryReworkContext } from "../../../../src/governance/review/target-delivery-rework-context.js";
import {
  computeTaskPackageDigest,
  createTaskPackage,
  type ImplementationTaskPackage,
  type TaskPackage,
  type TestImplementationBaseline,
  type TestTaskLineage,
  type TestTaskPackage,
} from "../../../../src/governance/tasking/task-package.js";
import {
  createInitialTestExecutionAttempt,
  type TestExecutionAttempt,
} from "../../../../src/governance/testing/test-execution-attempt.js";
import {
  admitImplementationReportContent,
  admitTestReportContent,
} from "../../result/target-result-report-content.fixture.js";

/**
 * 字节钉子的夹具（open-items L27，主题 D 批 7 的 C0）：两段确定的 Demand 历程，每一步是一条带类型的命令。
 *
 * 历程只用批 7 不改签名的东西搭起来：领域构造器、领域解析器、品牌解析器；回调记录、重发、证据解析收据、
 * 越级观察与生命周期数据是按领域键序写下的带类型字面量。夹具不调用命令解析器、事件解析器与回调编解码的解析
 * 函数（它们在批 7 里消失或换签名），所以钉子文件在 C1、C2 里不需要改。
 *
 * 命令依赖演进中的状态（评审决定绑定状态摘要，完成绑定流的尾部），所以历程是一个过程：调用方给出"应用一条
 * 命令、返回新聚合"的函数，纯管线与落盘管线各给一个，走的是同一批命令。
 *
 * 第三段历程（`judgment-facts`，1.4.8 批 1）是新加的：评审决定带着 1.4.8 的可选成员。它排在最后、自成一段，
 * 前两段历程的命令与字节一个都不动。第四段（`contract-replacement`，1.4.11 B4）同样只增不改；反过来的那一串
 * （`runReplacementAfterRetestJourney`）不进钉子，给组件测试用。
 */

export type ApplyPinCommand = (
  label: string,
  command: Readonly<DemandEventSourcingCommand>,
) => Promise<Readonly<DemandEventSourcingAggregate>>;

export interface DemandEventSourcingPinJourney {
  readonly name: string;
  readonly run: (apply: ApplyPinCommand) => Promise<void>;
}

function uuid(value: number): string {
  return `${value.toString(16).padStart(8, "0")}-1111-4111-8111-111111111111`;
}

function id<Kind extends WakeflowDurableIdKind>(
  kind: Kind,
  value: number,
): WakeflowDurableId<Kind> {
  return parseWakeflowDurableIdOfKind(`${kind}_${uuid(value)}`, kind);
}

function digest(character: string): Sha256Digest {
  return parseSha256Digest(`sha256:${character.repeat(64)}`);
}

/** 历程里的时刻：同一天 08:00 起的第几分钟。 */
function at(minute: number): UtcInstant {
  const hour = String(8 + Math.floor(minute / 60)).padStart(2, "0");
  return parseUtcInstant(`2026-11-29T${hour}:${String(minute % 60).padStart(2, "0")}:00.000Z`);
}

/** 第几条提交的标识：两条管线用同一个，落盘的字节才比得上。 */
export function pinCommitId(ordinal: number): WakeflowDurableId<"demand-event-commit"> {
  return id("demand-event-commit", 0x1000 + ordinal);
}

/**
 * 提交自己的两个可选成员（客户端幂等绑定、写者戳）：偶数序号的提交带幂等绑定，三的倍数带写者戳，所以四种
 * 组合都出现。它们不进命令摘要与事件数据，只进提交记录的字节。
 */
export function pinCommitOptions(
  journey: string,
  ordinal: number,
): Readonly<{
  readonly idempotency?: Readonly<{ readonly key: string; readonly requestDigest: Sha256Digest }>;
  readonly writer?: Readonly<{ readonly version: string; readonly manifestDigest: Sha256Digest }>;
}> {
  return {
    ...(ordinal % 2 === 0
      ? { idempotency: { key: `pin:${journey}:${ordinal}`, requestDigest: digest("2") } }
      : {}),
    ...(ordinal % 3 === 0 ? { writer: { version: "1.4.5", manifestDigest: digest("3") } } : {}),
  };
}

const PROGRAM_ID = id("program", 1);
const DEMAND_ID = id("demand", 2);
const REQUIREMENT_ID = id("requirement", 3);
const REPOSITORY_ID = id("repository", 4);
const PRODUCT_WINDOW_ID = id("window", 5);
const TEST_WINDOW_ID = id("window", 6);
const CONTROLLER_WINDOW_ID = id("window", 7);
const BINDING_ID = parseWakeflowWindowHostBindingId(`window_binding_${uuid(8)}`);
const BINDING_DIGEST = digest("9");
const CONFIG_DIGEST = digest("f");
const IDENTITY_DIGEST = digest("1");
const RECORD_DIGEST = digest("b");
const REQUIREMENT_ROOT = `requirements/${REQUIREMENT_ID}`;
const EVIDENCE_ID = id("evidence", 0x50);
const EVIDENCE_REF = Object.freeze({
  ref: `artifacts/managed-evidence/${EVIDENCE_ID}/payload/content`,
  digest: digest("b"),
});

function authorityMember(memberPath: string, role: string, character: string) {
  return parseLedgerAuthorityMemberReference({
    artifactKind: "wakeflow-ledger-authority-member-reference",
    schemaVersion: 1,
    family: "requirement",
    recordId: REQUIREMENT_ID,
    recordRef: `${REQUIREMENT_ROOT}/record.json`,
    recordDigest: RECORD_DIGEST,
    memberPath,
    memberRef: `${REQUIREMENT_ROOT}/${memberPath}`,
    memberDigest: digest(character),
    role,
    mediaType: "text/markdown",
  });
}

const REQUIREMENT_MEMBER = authorityMember("requirement.md", "requirement", "c");
const LANDING_MEMBER = authorityMember("landing.md", "landing", "d");

/** 完成命令要一份与状态里的权威摘要对得上的 Authority：发布命令用的就是它的摘要。 */
function authorityFor(mode: DemandTestingMode): Readonly<DemandAuthority> {
  return parseDemandAuthority({
    artifactKind: "wakeflow-demand-authority",
    schemaVersion: 1,
    demandId: DEMAND_ID,
    identityDigest: IDENTITY_DIGEST,
    authorityRefs: [LANDING_MEMBER, REQUIREMENT_MEMBER],
    testingDecision: {
      mode,
      summary: "在已确认的真实环境里验证。",
      environmentMemberRef: null,
    },
  });
}

function implementationPackage(
  value: number,
  authorityDigest: Sha256Digest,
): Readonly<ImplementationTaskPackage> {
  const taskPackage = createTaskPackage(
    {
      programId: PROGRAM_ID,
      configDigest: CONFIG_DIGEST,
      demandId: DEMAND_ID,
      demandAuthorityDigest: authorityDigest,
      taskPackageId: id("task-package", value),
      targetTaskId: id("target-task", value),
      assignment: { repositoryId: REPOSITORY_ID, windowId: PRODUCT_WINDOW_ID },
      workType: "implementation",
      objective: "实现确认后的切片",
      confirmedContext: ["Demand 已发布"],
      selectedAuthorityRefs: [REQUIREMENT_MEMBER],
      boundaries: {
        inScope: ["最小合同"],
        outOfScope: ["投递传输"],
        forbidden: ["直接发送"],
      },
      completionExpectations: ["合同可确定性渲染"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "anchor-1",
          claim: "合同有唯一表示",
          probe: "渲染后回读",
          expected: "值与摘要不变",
          requirementRef: {
            recordDigest: RECORD_DIGEST,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: null,
      planReview: { reviewer: "controller" },
      sectionAnchors: [],
    },
    { clock: () => at(value) },
  );
  if (taskPackage.workType !== "implementation")
    throw new Error("Expected an implementation package.");
  return taskPackage;
}

/** 已接受的实现目标在状态里的那一行，就是 test 任务包的实现基线。 */
function acceptedBaselineOf(
  state: Readonly<DemandAggregateState>,
  targetTaskId: WakeflowDurableId<"target-task">,
): Readonly<TestImplementationBaseline> {
  const target = state.targetTasks.find((entry) => entry.targetTaskId === targetTaskId);
  if (target === undefined || target.workType === "test" || target.phase !== "accepted") {
    throw new Error("Expected an accepted implementation target.");
  }
  return {
    targetTaskId: target.targetTaskId,
    taskPackageId: target.taskPackageId,
    taskPackageDigest: target.taskPackageDigest,
    repositoryId: target.repositoryId,
    windowId: target.windowId,
    targetResultId: target.currentDelivery.targetResult.targetResultId,
    resultDigest: target.currentDelivery.targetResult.resultDigest,
    targetReviewDecisionId: target.currentDelivery.reviewDecision.targetReviewDecisionId,
    decisionDigest: target.currentDelivery.reviewDecision.decisionDigest,
  };
}

function testPackage(
  value: number,
  authorityDigest: Sha256Digest,
  baseline: Readonly<TestImplementationBaseline>,
  lineage: TestTaskLineage,
  expected = "入口按需求响应",
): Readonly<TestTaskPackage> {
  const taskPackage = createTaskPackage(
    {
      programId: PROGRAM_ID,
      configDigest: CONFIG_DIGEST,
      demandId: DEMAND_ID,
      demandAuthorityDigest: authorityDigest,
      taskPackageId: id("task-package", value),
      targetTaskId: id("target-task", value),
      assignment: { windowId: TEST_WINDOW_ID },
      workType: "test",
      objective: "在已确认真实环境中验证已接受实现",
      confirmedContext: ["全部实现目标已被接受"],
      selectedAuthorityRefs: [REQUIREMENT_MEMBER],
      boundaries: {
        inScope: ["执行批准步骤"],
        outOfScope: ["修改产品代码"],
        forbidden: ["创建未批准环境"],
      },
      completionExpectations: ["每一步都返回可复核证据"],
      acceptanceAnchors: [],
      testContract: {
        question: "已接受实现能否保持目标行为？",
        objectBoundary: "仅观察当前 Demand 涉及的入口",
        steps: [
          {
            stepId: "ts-1",
            given: "已确认的真实环境",
            when: "执行冷启动",
            // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
            then: expected,
            requirementRef: {
              recordDigest: RECORD_DIGEST,
              sectionAnchor: "acceptance-criteria",
              itemId: "ac-1",
            },
          },
        ],
        environment: LANDING_MEMBER,
        allowedSkills: [],
        setupPolicy: "reuse-existing",
        maxAttempts: 2,
        stopConditions: ["环境与冻结权威不一致时立即停止"],
      },
      implementationBaselines: [baseline],
      lineage,
    },
    { clock: () => at(value) },
  );
  if (taskPackage.workType !== "test") throw new Error("Expected a test package.");
  return taskPackage;
}

function claimFor(
  taskPackage: Readonly<TaskPackage>,
  delivery: number,
  claim: number,
  generation: number,
  minute: number,
): Readonly<WorkClaim> {
  return createWorkClaim({
    claimId: id("work-claim", claim),
    hostId: "codex",
    windowId: taskPackage.assignment.windowId,
    bindingId: BINDING_ID,
    holder: {
      demandId: DEMAND_ID,
      targetTaskId: taskPackage.targetTaskId,
      deliveryId: id("target-delivery", delivery),
      generation,
    },
    claimedAt: at(minute),
  });
}

function envelopeBase(
  taskPackage: Readonly<TaskPackage>,
  claim: Readonly<WorkClaim>,
  expectedStreamRevision: number,
  minute: number,
) {
  const portablePrompt = `# Wakeflow delivery\n\nGoal: ${taskPackage.objective}\n\nReturn: wakeflow_import_target_result.`;
  return {
    deliveryId: claim.holder.deliveryId,
    programId: taskPackage.programId,
    configDigest: taskPackage.configDigest,
    demandId: taskPackage.demandId,
    target: {
      targetTaskId: taskPackage.targetTaskId,
      taskPackageId: taskPackage.taskPackageId,
      taskPackageRef: deliveryTaskPackageRef(taskPackage.demandId, taskPackage.taskPackageId),
      taskPackageDigest: computeTaskPackageDigest(taskPackage),
    },
    route: {
      hostId: "codex" as const,
      windowId: taskPackage.assignment.windowId,
      bindingId: BINDING_ID,
      bindingDigest: BINDING_DIGEST,
    },
    language: "zh-Hans" as const,
    portablePrompt,
    promptDigest: computeDeliveryPromptDigest(portablePrompt),
    fence: {
      claimId: claim.claimId,
      claimDigest: claim.claimDigest,
      expectedStreamRevision,
    },
    preparedAt: at(minute),
  };
}

function implementationEnvelope(
  taskPackage: Readonly<ImplementationTaskPackage>,
  claim: Readonly<WorkClaim>,
  expectedStreamRevision: number,
  minute: number,
  context: Readonly<{
    readonly rework?: Readonly<TargetDeliveryReworkContext>;
    readonly productDefectRemediation?: Readonly<TargetDeliveryProductDefectRemediationContext>;
  }> = {},
): Readonly<DeliveryEnvelope> {
  return createDeliveryEnvelope({
    ...envelopeBase(taskPackage, claim, expectedStreamRevision, minute),
    workType: "implementation",
    ...context,
  });
}

function testEnvelope(
  taskPackage: Readonly<TestTaskPackage>,
  claim: Readonly<WorkClaim>,
  expectedStreamRevision: number,
  minute: number,
  attempt: Readonly<TestExecutionAttempt>,
): Readonly<DeliveryEnvelope> {
  return createDeliveryEnvelope({
    ...envelopeBase(taskPackage, claim, expectedStreamRevision, minute),
    workType: "test",
    attempt,
  });
}

function outcomeFor(
  envelope: Readonly<DeliveryEnvelope>,
  claim: Readonly<WorkClaim>,
  minute: number,
  disposition: "accepted" | "rejected-before-send" = "accepted",
): Readonly<DeliveryOutcome> {
  const rejected = disposition === "rejected-before-send";
  return createDeliveryOutcome({
    deliveryId: envelope.deliveryId,
    generation: claim.holder.generation,
    fence: { claimId: claim.claimId, claimDigest: claim.claimDigest },
    disposition,
    attempt: {
      status: rejected ? "failed-before-send" : "sent",
      evidenceDigest: rejected ? null : digest("a"),
    },
    readback: {
      status: rejected ? "unavailable" : "pending",
      evidenceDigest: rejected ? null : digest("d"),
    },
    evidence: {
      kind: rejected ? "agent-declaration" : "hook-record",
      hookRecordId: rejected ? null : "hook-record-fixture-1",
      rationale: null,
    },
    observedAt: at(minute),
  });
}

function deliveryBindingOf(
  outcome: Readonly<DeliveryOutcome>,
): Readonly<TargetResultDeliveryBinding> {
  if (outcome.disposition === "rejected-before-send") {
    throw new Error("A rejected outcome cannot bind a TargetResult.");
  }
  return {
    generation: outcome.generation,
    fence: { claimId: outcome.fence.claimId, claimDigest: outcome.fence.claimDigest },
    outcomeDigest: outcome.outcomeDigest,
    disposition: outcome.disposition,
    readbackStatus: outcome.readback.status,
    observedAt: outcome.observedAt,
  };
}

function implementationResult(
  taskPackage: Readonly<ImplementationTaskPackage>,
  envelope: Readonly<DeliveryEnvelope>,
  outcome: Readonly<DeliveryOutcome>,
  minute: number,
) {
  const report = createImplementationTargetResultReport(
    admitImplementationReportContent({
      outcome: "completed",
      summary: "实现已完成，聚焦验证通过。",
      repositoryChange: {
        repositoryId: taskPackage.assignment.repositoryId,
        disposition: "left-uncommitted",
        branch: null,
        commits: [],
      },
      evidenceLocators: [{ kind: "test-output", ...EVIDENCE_REF }],
      verification: ["node --test：通过"],
      risks: [],
      anchorEvidence: taskPackage.acceptanceAnchors.map((anchor) => ({
        anchorId: anchor.anchorId,
        evidenceRefs: [EVIDENCE_REF],
      })),
      anchorResults: taskPackage.acceptanceAnchors.map((anchor) => ({
        anchorId: anchor.anchorId,
        status: "passed",
        observed: "聚焦验证输出与该锚点的要求一致。",
      })),
      outsideInstructions: [],
    }),
    { clock: () => at(minute) },
  );
  return createImplementationTargetResult({
    taskPackage,
    envelope,
    delivery: deliveryBindingOf(outcome),
    report,
  });
}

const PRODUCT_DEFECT_OBSERVED = "入口返回了错误的合同。";

/** 合同里那一步本身写错时 Test 的观察（1.4.11 B4 的历程）。 */
const HARNESS_DEFECT_OBSERVED = "入口按需求返回了 201，合同写的期望值是 200。";

function testResult(
  taskPackage: Readonly<TestTaskPackage>,
  envelope: Readonly<DeliveryEnvelope>,
  outcome: Readonly<DeliveryOutcome>,
  minute: number,
  verdict: "pass" | "fail",
  classification: "product-defect" | "harness-defect" = "product-defect",
) {
  const passed = { stepId: "ts-1", observed: "入口按需求响应。", evidence: EVIDENCE_REF, verdict };
  const report = createTestTargetResultReport(
    admitTestReportContent({
      outcome: "completed",
      summary: verdict === "pass" ? "全部步骤通过。" : "一步观察到产品缺陷。",
      evidenceLocators: [{ kind: "test-output", ...EVIDENCE_REF }],
      verification: [],
      risks: [],
      steps: [
        verdict === "pass"
          ? passed
          : classification === "harness-defect"
            ? {
                ...passed,
                observed: HARNESS_DEFECT_OBSERVED,
                failure: {
                  classification: "harness-defect",
                  likelyOwner: "test",
                  recommendedAction: "把这一步的期望值改成 201。",
                },
              }
            : {
                ...passed,
                observed: PRODUCT_DEFECT_OBSERVED,
                failure: {
                  classification: "product-defect",
                  likelyOwner: "implementation",
                  recommendedAction: "在原任务包边界内修复入口合同。",
                },
              },
      ],
      outsideInstructions: [],
    }),
    { clock: () => at(minute) },
  );
  return createTestTargetResult({
    taskPackage,
    envelope,
    delivery: deliveryBindingOf(outcome),
    report,
    carried: new Set(),
  });
}

/** 回调记录按领域键序写成带类型的字面量：命令不再经解析之后，落盘的键序就是这里的键序。 */
function callbackFor(
  result: Readonly<TargetResult>,
  minute: number,
): Readonly<TargetResultCallbackRecord> {
  const portablePrompt = `Wakeflow callback for ${result.targetResultId}`;
  return Object.freeze({
    callbackId: deriveTargetResultCallbackId(result.targetResultId),
    controllerWindowId: CONTROLLER_WINDOW_ID,
    bindingId: BINDING_ID,
    bindingDigest: BINDING_DIGEST,
    portablePrompt,
    promptDigest: computeTargetResultCallbackPromptDigest(portablePrompt),
    generation: 1,
    issuedAt: at(minute),
  });
}

/** 评审决定里不随状态变的那一半：快照与评审单元的摘要只是两个固定值，聚合不核对它们。 */
function reviewedOf(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  result: Readonly<TargetResult>,
) {
  return {
    snapshotDigest: digest("1"),
    reviewUnitDigest: digest("2"),
    stateDigest: computeDemandAggregateStateDigest(aggregate.state),
    streamRevision: parseDemandEventStreamRevision(aggregate.streamRevision),
    taskPackageId: result.taskPackage.taskPackageId,
    taskPackageDigest: result.taskPackage.digest,
    targetResultId: result.targetResultId,
    targetResultDigest: result.resultDigest,
    targetResultOutcome: result.report.outcome,
    targetResultReportedAt: result.report.reportedAt,
  };
}

function implementationDecision(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  result: Readonly<TargetResult>,
  decision: "accept" | "rework" | "blocked" | "escalate",
  minute: number,
  overrides: Partial<CreateControllerImplementationReviewDecisionInput> = {},
) {
  const outcome =
    decision === "accept" ? "passed" : decision === "rework" ? "failed" : "inconclusive";
  return createControllerImplementationReviewDecision(
    {
      programId: result.programId,
      demandId: result.demandId,
      targetTaskId: result.targetTaskId,
      controllerWindowId: CONTROLLER_WINDOW_ID,
      reviewed: reviewedOf(aggregate, result),
      decision,
      assessment:
        decision === "accept"
          ? { requirementAlignment: "aligned", implementationQuality: "satisfactory" }
          : decision === "rework"
            ? { requirementAlignment: "aligned", implementationQuality: "defective" }
            : { requirementAlignment: "unresolved", implementationQuality: "unverified" },
      independentChecks: [
        {
          checkId: `controller-${decision}`,
          method: "重新读取变更并运行新增 TypeScript 聚焦测试",
          outcome,
          observation:
            outcome === "passed"
              ? "实现与任务合同一致，聚焦测试通过。"
              : outcome === "failed"
                ? "独立检查复现了实现缺陷。"
                : "当前输入不足以形成可接受结论。",
        },
      ],
      rationale: `Controller完成独立检查并决定${decision}。`,
      blockingReasons: decision === "blocked" ? ["缺少继续判断所需的外部事实。"] : [],
      residualRisks: [],
      escalation: null,
      resumption: null,
      callbackLanding: null,
      // accept 必须带目标会话在结果之后的 Stop 记录。
      targetCompletion:
        decision === "accept"
          ? {
              recordId: "20260829T121000000Z-stop-fixture",
              event: "stop",
              observedAt: parseUtcInstant("2026-08-29T12:11:00.000Z"),
            }
          : null,
      anchorEvidence: null,
      ...overrides,
    },
    { clock: () => at(minute), uuidFactory: () => uuid(0x700 + minute) },
  );
}

/** 缺省是一份 accept；升级的两种情形由调用方覆盖判断字段。 */
function testDecision(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  result: ReturnType<typeof testResult>,
  minute: number,
  overrides: Partial<CreateControllerTestReviewDecisionInput> = {},
) {
  return createControllerTestReviewDecision(
    {
      programId: result.programId,
      demandId: result.demandId,
      targetTaskId: result.targetTaskId,
      controllerWindowId: CONTROLLER_WINDOW_ID,
      reviewed: reviewedOf(aggregate, result),
      testExecution: { testAttemptId: result.testExecution.testAttemptId },
      decision: "accept",
      assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
      independentChecks: [
        {
          checkId: "controller-test-evidence",
          method: "重新读取逐步Evidence并复验冻结Test问题。",
          outcome: "passed",
          observation: "全部批准步骤的Evidence闭合且未观察到产品缺陷。",
        },
      ],
      rationale: "Controller独立检查已关闭当前真实环境风险。",
      blockingReasons: [],
      residualRisks: ["该决定不替代后续Demand completion检查。"],
      stepIds: null,
      escalation: null,
      resumption: null,
      callbackLanding: null,
      targetCompletion: {
        recordId: "20260829T123430000Z-stop-fixture",
        event: "stop",
        observedAt: parseUtcInstant("2026-08-29T12:34:30.000Z"),
      },
      ...overrides,
    },
    { clock: () => at(minute), uuidFactory: () => uuid(0x700 + minute) },
  );
}

function completionFor(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  authority: Readonly<DemandAuthority>,
  minute: number,
) {
  return createDemandCompletion(
    {
      controllerWindowId: CONTROLLER_WINDOW_ID,
      routeSource: {
        status: "completion-preflight",
        testingClosure: { mode: authority.testingDecision.mode },
        programId: PROGRAM_ID,
        demandId: DEMAND_ID,
        authorityDigest: computeDemandAuthorityDigest(authority),
        routeDigest: digest("5"),
        reviewSnapshotDigest: digest("6"),
        observedState: {
          streamRevision: aggregate.streamRevision,
          stateDigest: aggregate.stateDigest,
          lastEventId: aggregate.lastEvent.eventId,
          lastEventDigest: aggregate.lastEventDigest,
        },
      },
      packageSource: {
        requirementId: REQUIREMENT_ID,
        recordRef: parsePortableResourcePath(`${REQUIREMENT_ROOT}/record.json`),
        recordDigest: RECORD_DIGEST,
        claimStateRevision: 2,
        claimStateDigest: digest("7"),
      },
    },
    { clock: () => at(minute) },
  );
}

function managedEvidenceManifest(authorityDigest: Sha256Digest, minute: number) {
  const treeManifest = {
    artifactKind: "wakeflow-loaded-artifact-tree",
    schemaVersion: 1,
    fileCount: 1,
    files: [{ bytes: 5, digest: digest("c"), executable: false, ref: "content" }],
    totalBytes: 5,
  };
  return createManagedEvidenceManifest(
    {
      evidenceId: EVIDENCE_ID,
      programId: PROGRAM_ID,
      demandId: DEMAND_ID,
      demandAuthorityDigest: authorityDigest,
      kind: "test-output",
      recordedBy: { windowId: CONTROLLER_WINDOW_ID, configDigest: CONFIG_DIGEST },
      source: {
        kind: "managed-path",
        root: { kind: "repository", repositoryId: REPOSITORY_ID },
        path: "artifacts/result.txt",
        resourceType: "file",
      },
      payload: { artifactDigest: computeCanonicalJsonSha256Digest(treeManifest), treeManifest },
      contentReview: { disposition: "not-required", opaqueFileRefs: [], privacyFindings: [] },
    },
    { clock: () => at(minute) },
  );
}

function awaitedEscalationEventId(
  aggregate: Readonly<DemandEventSourcingAggregate>,
): WakeflowDurableId<"demand-event"> {
  const awaiting = aggregate.state.awaitingDecision;
  if (awaiting === undefined) throw new Error("Expected an unanswered escalation.");
  return awaiting.escalationEventId;
}

/**
 * 真实环境测试的 Demand：十五种事件都出现一次以上。实现目标先被拒发再 rearm，结果带越级观察与证据解析
 * 收据，回调重发，返工，升级与用户决定，受管证据；测试目标判出产品缺陷（决定与授权同一提交），实现目标
 * 修复，复测先升级给用户再接受；完成，续接（带着续接前的 test 目标），取消。
 */
async function runRealEnvironmentJourney(apply: ApplyPinCommand): Promise<void> {
  const authority = authorityFor("real-environment");
  const authorityDigest = computeDemandAuthorityDigest(authority);
  let aggregate = await apply("publish", {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 1),
    recordedAt: at(0),
    identityDigest: IDENTITY_DIGEST,
    authorityDigest,
  });

  const implementation = implementationPackage(0x10, authorityDigest);
  aggregate = await apply("plan-implementation", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 2),
    taskPackage: implementation,
  });

  // 第一次投递：发送前被拒，rearm 到第二代再被接受。
  const firstClaim = claimFor(implementation, 0x20, 0x30, 1, 11);
  const firstEnvelope = implementationEnvelope(
    implementation,
    firstClaim,
    aggregate.streamRevision,
    12,
  );
  aggregate = await apply("prepare-implementation", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 3),
    envelope: firstEnvelope,
    taskPackage: implementation,
  });
  const rejected = outcomeFor(firstEnvelope, firstClaim, 13, "rejected-before-send");
  aggregate = await apply("outcome-rejected-before-send", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 4),
    outcome: rejected,
  });
  const rearmedClaim = claimFor(implementation, 0x20, 0x31, 2, 14);
  aggregate = await apply("rearm-delivery", {
    commandType: "delivery.rearm-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 5),
    rearm: createDeliveryRearm({
      deliveryId: firstEnvelope.deliveryId,
      previousGeneration: 1,
      generation: 2,
      previousFence: { claimId: firstClaim.claimId, claimDigest: firstClaim.claimDigest },
      rejectedOutcomeDigest: rejected.outcomeDigest,
      fence: {
        claimId: rearmedClaim.claimId,
        claimDigest: rearmedClaim.claimDigest,
        expectedStreamRevision: aggregate.streamRevision,
      },
      rearmedAt: at(15),
    }),
  });
  const firstOutcome = outcomeFor(firstEnvelope, rearmedClaim, 16);
  aggregate = await apply("outcome-accepted", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 6),
    outcome: firstOutcome,
  });

  // 结果：带越级观察（可选成员在）与一条证据解析收据。
  const firstResult = implementationResult(implementation, firstEnvelope, firstOutcome, 17);
  const firstCallback = callbackFor(firstResult, 17);
  aggregate = await apply("record-result-with-session-prompts", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: firstResult,
    callback: firstCallback,
    evidenceResolution: [
      {
        ref: parsePortableResourcePath(EVIDENCE_REF.ref),
        digest: EVIDENCE_REF.digest,
        evidenceId: EVIDENCE_ID,
        bytes: 5,
      },
    ],
    sessionPrompts: {
      status: "observed",
      reason: null,
      from: at(16),
      until: at(17),
      permitPrompts: 1,
      nudgePrompts: 0,
      outsidePrompts: 1,
      outsideAt: [at(16)],
    },
  });
  aggregate = await apply("reissue-callback", {
    commandType: "result.reissue-callback",
    commandVersion: 1,
    eventId: id("demand-event", 8),
    reissue: {
      targetResultId: firstResult.targetResultId,
      callbackId: firstCallback.callbackId,
      previousGeneration: 1,
      generation: 2,
      controllerWindowId: CONTROLLER_WINDOW_ID,
      bindingId: BINDING_ID,
      bindingDigest: BINDING_DIGEST,
      promptDigest: firstCallback.promptDigest,
      issuedAt: at(30),
    },
  });

  // 返工：决定，带返工来源的第二次投递，结果（没有越级观察、没有证据解析收据）。
  const rework = implementationDecision(aggregate, firstResult, "rework", 31);
  aggregate = await apply("decide-rework", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: rework,
  });
  const reworkClaim = claimFor(implementation, 0x21, 0x32, 1, 32);
  const reworkEnvelope = implementationEnvelope(
    implementation,
    reworkClaim,
    aggregate.streamRevision,
    33,
    {
      rework: createTargetDeliveryReworkContext({ decision: rework, previousResult: firstResult }),
    },
  );
  aggregate = await apply("prepare-rework", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 10),
    envelope: reworkEnvelope,
    taskPackage: implementation,
    reworkSource: { decision: rework, previousResult: firstResult },
  });
  const reworkOutcome = outcomeFor(reworkEnvelope, reworkClaim, 34);
  aggregate = await apply("outcome-rework", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 11),
    outcome: reworkOutcome,
  });
  const reworkResult = implementationResult(implementation, reworkEnvelope, reworkOutcome, 35);
  aggregate = await apply("record-result-plain", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: reworkResult,
    callback: callbackFor(reworkResult, 35),
    evidenceResolution: [],
  });

  // 实现评审升级：决定与升级同一提交；用户回答；带恢复依据的接受。
  const escalated = implementationDecision(aggregate, reworkResult, "escalate", 36, {
    escalation: {
      issue: "需求包对回退策略的表述与产品现状冲突。",
      requirementRefs: [{ recordDigest: RECORD_DIGEST, sectionAnchor: "acceptance-criteria" }],
      evidence: [
        {
          kind: "target-result",
          id: reworkResult.targetResultId,
          digest: reworkResult.resultDigest,
        },
      ],
      options: [
        { option: "按当前实现接受。", impact: "需要补充需求说明。" },
        { option: "按原表述返工。", impact: "再进入一轮返工。" },
      ],
      recommendation: "先与需求作者确认。",
    },
  });
  aggregate = await apply("decide-escalate", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: escalated,
  });
  const escalationEventId = awaitedEscalationEventId(aggregate);
  aggregate = await apply("record-decision-with-chosen-option", {
    commandType: "lifecycle.record-decision",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 13),
    recordedAt: at(37),
    decision: { escalationEventId, text: "按当前实现接受。", chosenOption: "按当前实现接受。" },
  });
  aggregate = await apply("decide-accept-after-decision", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: implementationDecision(aggregate, reworkResult, "accept", 38, {
      resumption: {
        previousDecisionId: escalated.targetReviewDecisionId,
        basis: { kind: "decision-recorded", escalationEventId },
        summary: "用户已回答升级。",
      },
    }),
  });

  aggregate = await apply("record-managed-evidence", {
    commandType: "evidence.record-managed-evidence",
    commandVersion: 1,
    eventId: id("demand-event", 15),
    manifest: managedEvidenceManifest(authorityDigest, 39),
  });

  // 测试目标：一步判出产品缺陷，决定与修复授权同一提交。
  const firstTest = testPackage(
    0x11,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    null,
  );
  aggregate = await apply("plan-test", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 16),
    taskPackage: firstTest,
  });
  const firstTestClaim = claimFor(firstTest, 0x22, 0x33, 1, 41);
  const firstTestEnvelope = testEnvelope(
    firstTest,
    firstTestClaim,
    aggregate.streamRevision,
    42,
    createInitialTestExecutionAttempt({
      testAttemptId: id("test-attempt", 0x60),
      taskPackage: firstTest,
    }),
  );
  aggregate = await apply("prepare-test", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 17),
    envelope: firstTestEnvelope,
    taskPackage: firstTest,
  });
  const firstTestOutcome = outcomeFor(firstTestEnvelope, firstTestClaim, 43);
  aggregate = await apply("outcome-test", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 18),
    outcome: firstTestOutcome,
  });
  const defectResult = testResult(firstTest, firstTestEnvelope, firstTestOutcome, 44, "fail");
  aggregate = await apply("record-test-result-product-defect", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: defectResult,
    callback: callbackFor(defectResult, 44),
    evidenceResolution: [],
  });
  const defectDecision = testDecision(aggregate, defectResult, 45, {
    decision: "escalate",
    assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-test-evidence",
        method: "重新读取逐步证据。",
        outcome: "failed",
        observation: "入口合同与需求不符。",
      },
    ],
    rationale: "真实环境证据证明已接受实现存在产品缺陷。",
    escalation: {
      classification: "product-defect",
      remediation: {
        affectedTargets: [
          {
            targetTaskId: implementation.targetTaskId,
            failedStepIds: ["ts-1"],
            correctionObjective: "在原任务包边界内恢复批准的入口合同。",
          },
        ],
        authorizationRationale: "真实环境证据证明已接受实现存在产品缺陷。",
      },
    },
  });
  const authorization = createControllerProductDefectRemediationAuthorization(
    {
      decision: defectDecision,
      routeSource: {
        reviewSnapshotDigest: defectDecision.reviewed.snapshotDigest,
        stateDigest: computeDemandAggregateStateDigest(
          decideTargetResultReviewInDemandAggregateState(aggregate.state, defectDecision),
        ),
        streamRevision: parseDemandEventStreamRevision(defectDecision.reviewed.streamRevision + 1),
      },
      testTaskPackage: {
        taskPackageId: firstTest.taskPackageId,
        taskPackageDigest: defectResult.taskPackage.digest,
      },
      failedSteps: [{ stepId: "ts-1", observed: PRODUCT_DEFECT_OBSERVED }],
      baselines: firstTest.implementationBaselines,
    },
    { clock: () => at(45), uuidFactory: () => uuid(0x800) },
  );
  aggregate = await apply("decide-test-product-defect-with-authorization", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: defectDecision,
    authorization,
  });

  // 产品缺陷修复：带授权来源的实现投递，结果，接受。
  const remediationClaim = claimFor(implementation, 0x23, 0x34, 1, 46);
  const remediationEnvelope = implementationEnvelope(
    implementation,
    remediationClaim,
    aggregate.streamRevision,
    47,
    {
      productDefectRemediation: createTargetDeliveryProductDefectRemediationContext({
        authorization,
        previousResult: reworkResult,
      }),
    },
  );
  aggregate = await apply("prepare-product-defect-remediation", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 22),
    envelope: remediationEnvelope,
    taskPackage: implementation,
    productDefectRemediationSource: { authorization, previousResult: reworkResult },
  });
  const remediationOutcome = outcomeFor(remediationEnvelope, remediationClaim, 48);
  aggregate = await apply("outcome-remediation", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 23),
    outcome: remediationOutcome,
  });
  const remediationResult = implementationResult(
    implementation,
    remediationEnvelope,
    remediationOutcome,
    49,
  );
  aggregate = await apply("record-remediation-result-unobserved", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: remediationResult,
    callback: callbackFor(remediationResult, 49),
    evidenceResolution: [],
    sessionPrompts: unobservedTargetSessionPrompts("landing-record-absent", at(49)),
  });
  aggregate = await apply("decide-accept-remediation", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: implementationDecision(aggregate, remediationResult, "accept", 50),
  });

  // 复测：带复测谱系的 test 任务包；先升级给用户（决定与升级同一提交），用户回答后接受。
  const retest = testPackage(
    0x12,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    {
      kind: "retest",
      retestsTargetTaskId: firstTest.targetTaskId,
      productDefectRemediationId: authorization.productDefectRemediationId,
      authorizationDigest: authorization.authorizationDigest,
    },
  );
  aggregate = await apply("plan-retest", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 26),
    taskPackage: retest,
  });
  const retestClaim = claimFor(retest, 0x24, 0x35, 1, 52);
  const retestEnvelope = testEnvelope(
    retest,
    retestClaim,
    aggregate.streamRevision,
    53,
    createInitialTestExecutionAttempt({
      testAttemptId: id("test-attempt", 0x61),
      taskPackage: retest,
    }),
  );
  aggregate = await apply("prepare-retest", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 27),
    envelope: retestEnvelope,
    taskPackage: retest,
  });
  const retestOutcome = outcomeFor(retestEnvelope, retestClaim, 54);
  aggregate = await apply("outcome-retest", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 28),
    outcome: retestOutcome,
  });
  const retestResult = testResult(retest, retestEnvelope, retestOutcome, 55, "pass");
  aggregate = await apply("record-retest-result-pass", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result: retestResult,
    callback: callbackFor(retestResult, 55),
    evidenceResolution: [],
  });
  const needsDecision = testDecision(aggregate, retestResult, 56, {
    decision: "escalate",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-test-evidence",
        method: "重新读取逐步证据。",
        outcome: "inconclusive",
        observation: "环境策略需要用户决定。",
      },
    ],
    rationale: "需要用户决定是否接受当前环境策略。",
    escalation: {
      classification: "needs-decision",
      userDecision: {
        issue: "测试环境策略需要用户决定。",
        requirementRefs: [],
        evidence: [],
        options: [{ option: "接受当前环境。", impact: "按现有证据关闭测试。" }],
        recommendation: "接受当前环境。",
      },
    },
  });
  aggregate = await apply("decide-test-needs-decision", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: needsDecision,
  });
  const testEscalationEventId = awaitedEscalationEventId(aggregate);
  aggregate = await apply("record-decision-without-chosen-option", {
    commandType: "lifecycle.record-decision",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 31),
    recordedAt: at(57),
    decision: {
      escalationEventId: testEscalationEventId,
      text: "接受当前环境。",
      chosenOption: null,
    },
  });
  aggregate = await apply("decide-test-accept-after-decision", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: testDecision(aggregate, retestResult, 58, {
      resumption: {
        previousDecisionId: needsDecision.targetReviewDecisionId,
        basis: { kind: "decision-recorded", escalationEventId: testEscalationEventId },
        summary: "用户已回答升级。",
      },
    }),
  });

  // 完成，续接（没有 supplement；续接前有 test 目标，事件带着它们），取消。
  aggregate = await apply("complete-real-environment", {
    commandType: "lifecycle.complete-demand",
    commandVersion: 1,
    eventId: id("demand-event", 33),
    authority,
    completion: completionFor(aggregate, authority, 59),
  });
  aggregate = await apply("continue-with-historical-test-targets", {
    commandType: "lifecycle.continue-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 34),
    recordedAt: at(60),
    continuation: {
      kind: "optimization",
      summary: "收紧聚焦检查。",
      archiveRef: `archive/demands/${DEMAND_ID}`,
      archiveManifestDigest: digest("8"),
      previousStreamRevision: aggregate.streamRevision,
    },
  });
  await apply("cancel", {
    commandType: "lifecycle.cancel-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 35),
    recordedAt: at(61),
    reason: "用户终止该 Demand",
  });
}

/**
 * research（not-applicable）Demand：零目标完成；带 supplement 包的续接（续接前没有 test 目标，事件不带那一项）；
 * 续接后规划；命令直接发出的升级（旧刹车的来源形状）；等待决定时取消。
 */
async function runResearchJourney(apply: ApplyPinCommand): Promise<void> {
  const authority = authorityFor("not-applicable");
  const authorityDigest = computeDemandAuthorityDigest(authority);
  let aggregate = await apply("publish", {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x101),
    recordedAt: at(0),
    identityDigest: IDENTITY_DIGEST,
    authorityDigest,
  });
  aggregate = await apply("complete-not-applicable", {
    commandType: "lifecycle.complete-demand",
    commandVersion: 1,
    eventId: id("demand-event", 0x102),
    authority,
    completion: completionFor(aggregate, authority, 1),
  });
  const supplementId = id("requirement", 0x90);
  aggregate = await apply("continue-with-supplement", {
    commandType: "lifecycle.continue-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x103),
    recordedAt: at(2),
    continuation: {
      kind: "requirement-supplement",
      summary: "并入补充需求包。",
      archiveRef: `archive/demands/${DEMAND_ID}`,
      archiveManifestDigest: digest("8"),
      previousStreamRevision: aggregate.streamRevision,
      supplement: {
        requirementId: supplementId,
        recordRef: `requirements/${supplementId}/record.json`,
        recordDigest: digest("e"),
      },
    },
  });
  const implementation = implementationPackage(0x13, authorityDigest);
  aggregate = await apply("plan-after-continuation", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x104),
    taskPackage: implementation,
  });
  aggregate = await apply("escalate-by-command", {
    commandType: "lifecycle.escalate-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x105),
    recordedAt: at(4),
    escalation: {
      issue: "同一目标的返工次数达到阈值。",
      requirementRefs: [],
      evidence: [],
      options: [{ option: "继续返工。", impact: "再进入一轮返工。" }],
      recommendation: "由用户决定是否继续返工。",
      source: { kind: "rework-brake", targetTaskId: implementation.targetTaskId, reworkCount: 3 },
    },
  });
  await apply("cancel-while-awaiting-decision", {
    commandType: "lifecycle.cancel-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x106),
    recordedAt: at(5),
    reason: "用户终止该 Demand",
  });
}

/**
 * 1.4.8 的判断事实成员：一个实现目标的结果被搁置三次再接受，每一步的决定带着不同的成员——检查点名的
 * 锚点与得出的办法、等条件的搁置；不带回答的再搁置、等使用者的问题；带回答的接受与所依的条目。可选成员
 * 在与不在的情形因此各有一步（不在的情形是前两段历程里的每一份决定）。
 */
async function runJudgmentFactsJourney(apply: ApplyPinCommand): Promise<void> {
  const authority = authorityFor("controller-only");
  const authorityDigest = computeDemandAuthorityDigest(authority);
  let aggregate = await apply("publish", {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x301),
    recordedAt: at(0),
    identityDigest: IDENTITY_DIGEST,
    authorityDigest,
  });
  const implementation = implementationPackage(0x14, authorityDigest);
  aggregate = await apply("plan-implementation", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x302),
    taskPackage: implementation,
  });
  const claim = claimFor(implementation, 0x25, 0x36, 1, 11);
  const envelope = implementationEnvelope(implementation, claim, aggregate.streamRevision, 12);
  aggregate = await apply("prepare-implementation", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", 0x303),
    envelope,
    taskPackage: implementation,
  });
  const outcome = outcomeFor(envelope, claim, 13);
  aggregate = await apply("outcome-accepted", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", 0x304),
    outcome,
  });
  const result = implementationResult(implementation, envelope, outcome, 14);
  aggregate = await apply("record-result", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result,
    callback: callbackFor(result, 14),
    evidenceResolution: [],
  });

  const check = (
    outcomeOfCheck: "passed" | "inconclusive",
    establishedBy: "own-run" | "reported-runs" | "reading",
  ) => ({
    checkId: "controller-anchor-check",
    method: "核对报告里点名的前后两次运行，再自己跑一遍聚焦测试。",
    outcome: outcomeOfCheck,
    observation: "该锚点的输出与任务合同一致。",
    anchorIds: ["anchor-1"] as const,
    establishedBy,
  });
  // 检查点名锚点与得出的办法；搁置等的是别的条件。
  const waitingOnCondition = implementationDecision(aggregate, result, "blocked", 15, {
    independentChecks: [check("inconclusive", "reported-runs")],
    waitingOn: { party: "condition" },
  });
  aggregate = await apply("decide-with-check-anchors", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: waitingOnCondition,
  });
  // 再搁置一次（续接不带回答），这次等使用者回答。
  const waitingOnUser = implementationDecision(aggregate, result, "blocked", 16, {
    resumption: {
      previousDecisionId: waitingOnCondition.targetReviewDecisionId,
      basis: { kind: "condition-cleared" },
      summary: "外部条件已满足，剩下一个要使用者决定的问题。",
    },
    waitingOn: { party: "user", question: "保留旧的默认值，还是按新需求改掉？" },
  });
  aggregate = await apply("decide-blocked-waiting-on-user", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: waitingOnUser,
  });
  // 带着使用者的回答接受，并写明依的是需求里交出去的哪一条。
  await apply("decide-accept-with-user-answer", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: implementationDecision(aggregate, result, "accept", 17, {
      independentChecks: [check("passed", "own-run")],
      resumption: {
        previousDecisionId: waitingOnUser.targetReviewDecisionId,
        basis: { kind: "condition-cleared", userAnswer: "保留旧的默认值。" },
        summary: "使用者已回答搁置的问题。",
      },
      delegatedItems: ["cd-1"],
    }),
  });
}

/** 一次测试投递：签发声明与信封、准备、结局 accepted；返回信封与结局。 */
async function deliverTestAttempt(
  apply: ApplyPinCommand,
  aggregate: Readonly<DemandEventSourcingAggregate>,
  taskPackage: Readonly<TestTaskPackage>,
  ids: Readonly<{ delivery: number; claim: number; attempt: number; event: number }>,
  minute: number,
  label: string,
) {
  const claim = claimFor(taskPackage, ids.delivery, ids.claim, 1, minute);
  const envelope = testEnvelope(
    taskPackage,
    claim,
    aggregate.streamRevision,
    minute,
    createInitialTestExecutionAttempt({
      testAttemptId: id("test-attempt", ids.attempt),
      taskPackage,
    }),
  );
  await apply(`prepare-${label}`, {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", ids.event),
    envelope,
    taskPackage,
  });
  const outcome = outcomeFor(envelope, claim, minute + 1);
  const next = await apply(`outcome-${label}`, {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", ids.event + 1),
    outcome,
  });
  return { envelope, outcome, aggregate: next };
}

/**
 * `escalate{harness-defect}` 的评审决定（1.4.11 B4）：点名 ts-1，两个选项是 Wakeflow 的记号（影响说明在服务里按
 * 工作区语言写，这里是固定文字）。
 */
function harnessDefectDecision(
  aggregate: Readonly<DemandEventSourcingAggregate>,
  result: ReturnType<typeof testResult>,
  minute: number,
  overrides: Partial<CreateControllerTestReviewDecisionInput> = {},
) {
  return testDecision(aggregate, result, minute, {
    decision: "escalate",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-test-evidence",
        method: "对照验收标准读 ts-1 的期望值。",
        outcome: "failed",
        observation: "期望值写错了，入口的行为符合标准。",
      },
    ],
    rationale: "合同里的这一步本身错了，改正后再跑同一步也过不了。",
    escalation: {
      classification: "harness-defect",
      stepIds: ["ts-1"],
      userDecision: {
        issue: "ts-1 的期望值与验收标准矛盾。",
        requirementRefs: [],
        evidence: [],
        options: [
          {
            option: "replace-test-contract",
            impact: "这一代测试收尾，授权一份替换合同。\nts-1 (ac-1): 把这一步的期望值改成 201。",
          },
          { option: "keep-test-contract", impact: "冻结合同不变。" },
        ],
        recommendation: "换合同。",
      },
    },
    ...overrides,
  });
}

/** 实现目标的一轮产品缺陷修复：带授权来源的投递、结局、结果、接受。 */
async function remediateImplementation(
  apply: ApplyPinCommand,
  aggregate: Readonly<DemandEventSourcingAggregate>,
  implementation: Readonly<ImplementationTaskPackage>,
  authorization: ReturnType<typeof createControllerProductDefectRemediationAuthorization>,
  previousResult: Readonly<TargetResult>,
  ids: Readonly<{ delivery: number; claim: number; event: number }>,
  minute: number,
): Promise<Readonly<DemandEventSourcingAggregate>> {
  const claim = claimFor(implementation, ids.delivery, ids.claim, 1, minute);
  const envelope = implementationEnvelope(implementation, claim, aggregate.streamRevision, minute, {
    productDefectRemediation: createTargetDeliveryProductDefectRemediationContext({
      authorization,
      previousResult,
    }),
  });
  await apply("prepare-product-defect-remediation", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", ids.event),
    envelope,
    taskPackage: implementation,
    productDefectRemediationSource: { authorization, previousResult },
  });
  const outcome = outcomeFor(envelope, claim, minute + 1);
  let next = await apply("outcome-remediation", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", ids.event + 1),
    outcome,
  });
  const result = implementationResult(implementation, envelope, outcome, minute + 2);
  next = await apply("record-remediation-result", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result,
    callback: callbackFor(result, minute + 2),
    evidenceResolution: [],
  });
  return apply("decide-accept-remediation", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: implementationDecision(next, result, "accept", minute + 3),
  });
}

/** 一份测试结果判出产品缺陷：决定与修复授权同一提交。 */
async function escalateProductDefect(
  apply: ApplyPinCommand,
  aggregate: Readonly<DemandEventSourcingAggregate>,
  taskPackage: Readonly<TestTaskPackage>,
  result: ReturnType<typeof testResult>,
  implementation: Readonly<ImplementationTaskPackage>,
  minute: number,
  authorizationUuid: number,
) {
  const decision = testDecision(aggregate, result, minute, {
    decision: "escalate",
    assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-test-evidence",
        method: "重新读取逐步证据。",
        outcome: "failed",
        observation: "入口合同与需求不符。",
      },
    ],
    rationale: "真实环境证据证明已接受实现存在产品缺陷。",
    escalation: {
      classification: "product-defect",
      remediation: {
        affectedTargets: [
          {
            targetTaskId: implementation.targetTaskId,
            failedStepIds: ["ts-1"],
            correctionObjective: "在原任务包边界内恢复批准的入口合同。",
          },
        ],
        authorizationRationale: "真实环境证据证明已接受实现存在产品缺陷。",
      },
    },
  });
  const authorization = createControllerProductDefectRemediationAuthorization(
    {
      decision,
      routeSource: {
        reviewSnapshotDigest: decision.reviewed.snapshotDigest,
        stateDigest: computeDemandAggregateStateDigest(
          decideTargetResultReviewInDemandAggregateState(aggregate.state, decision),
        ),
        streamRevision: parseDemandEventStreamRevision(decision.reviewed.streamRevision + 1),
      },
      testTaskPackage: {
        taskPackageId: taskPackage.taskPackageId,
        taskPackageDigest: result.taskPackage.digest,
      },
      failedSteps: [{ stepId: "ts-1", observed: PRODUCT_DEFECT_OBSERVED }],
      baselines: taskPackage.implementationBaselines,
    },
    { clock: () => at(minute), uuidFactory: () => uuid(authorizationUuid) },
  );
  const next = await apply("decide-test-product-defect-with-authorization", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision,
    authorization,
  });
  return { aggregate: next, authorization };
}

/** 实现目标走到接受：规划、投递、结局、结果、接受；返回包、最后的结果与聚合。 */
async function acceptedImplementation(
  apply: ApplyPinCommand,
  authorityDigest: Sha256Digest,
  firstEvent: number,
) {
  const implementation = implementationPackage(0x40, authorityDigest);
  let aggregate = await apply("plan-implementation", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", firstEvent),
    taskPackage: implementation,
  });
  const claim = claimFor(implementation, 0x40, 0x40, 1, 101);
  const envelope = implementationEnvelope(implementation, claim, aggregate.streamRevision, 101);
  await apply("prepare-implementation", {
    commandType: "delivery.prepare-delivery",
    commandVersion: 1,
    eventId: id("demand-event", firstEvent + 1),
    envelope,
    taskPackage: implementation,
  });
  const outcome = outcomeFor(envelope, claim, 102);
  aggregate = await apply("outcome-implementation", {
    commandType: "delivery.record-delivery-outcome",
    commandVersion: 1,
    eventId: id("demand-event", firstEvent + 2),
    outcome,
  });
  const result = implementationResult(implementation, envelope, outcome, 103);
  aggregate = await apply("record-implementation-result", {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result,
    callback: callbackFor(result, 103),
    evidenceResolution: [],
  });
  aggregate = await apply("decide-accept-implementation", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: implementationDecision(aggregate, result, "accept", 104),
  });
  return { implementation, result, aggregate };
}

/** 测试目标的结果导入：结果与回调同一条命令。 */
function recordTestResult(
  apply: ApplyPinCommand,
  result: ReturnType<typeof testResult>,
  minute: number,
  label: string,
) {
  return apply(label, {
    commandType: "result.record-target-result",
    commandVersion: 1,
    result,
    callback: callbackFor(result, minute),
    evidenceResolution: [],
  });
}

/** 使用者对合同替换的回答：记下 Wakeflow 的记号之一。 */
function answerContractQuestion(
  apply: ApplyPinCommand,
  aggregate: Readonly<DemandEventSourcingAggregate>,
  event: number,
  minute: number,
  chosenOption: "replace-test-contract" | "keep-test-contract",
) {
  return apply(`record-decision-${chosenOption}`, {
    commandType: "lifecycle.record-decision",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", event),
    recordedAt: at(minute),
    decision: {
      escalationEventId: awaitedEscalationEventId(aggregate),
      text: chosenOption === "replace-test-contract" ? "换合同。" : "照旧。",
      chosenOption,
    },
  });
}

/**
 * 合同替换（1.4.11 B4）之后再出产品缺陷：第一代的那一步本身写错，escalate{harness-defect}（决定与升级同一提交），
 * 使用者选了换合同，第一代收尾为 `test-contract-replaced` 并写下一份合同替换的待复测；替换合同（谱系
 * contract-replacement，点名的那一步改了期望值）判出产品缺陷，修复之后第三代复测通过；完成。第四段历程，
 * 只增不改。
 */
async function runContractReplacementJourney(apply: ApplyPinCommand): Promise<void> {
  const authority = authorityFor("real-environment");
  const authorityDigest = computeDemandAuthorityDigest(authority);
  await apply("publish", {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x401),
    recordedAt: at(100),
    identityDigest: IDENTITY_DIGEST,
    authorityDigest,
  });
  const accepted = await acceptedImplementation(apply, authorityDigest, 0x402);
  const { implementation } = accepted;
  let aggregate = accepted.aggregate;

  const firstTest = testPackage(
    0x41,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    null,
  );
  aggregate = await apply("plan-test", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x410),
    taskPackage: firstTest,
  });
  const first = await deliverTestAttempt(
    apply,
    aggregate,
    firstTest,
    { delivery: 0x41, claim: 0x41, attempt: 0x70, event: 0x411 },
    110,
    "test",
  );
  const harnessResult = testResult(
    firstTest,
    first.envelope,
    first.outcome,
    112,
    "fail",
    "harness-defect",
  );
  aggregate = await recordTestResult(
    apply,
    harnessResult,
    112,
    "record-test-result-harness-defect",
  );
  aggregate = await apply("decide-test-harness-defect", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: harnessDefectDecision(aggregate, harnessResult, 113),
  });
  const escalationEventId = awaitedEscalationEventId(aggregate);
  const decisionEventId = id("demand-event", 0x420);
  aggregate = await answerContractQuestion(apply, aggregate, 0x420, 114, "replace-test-contract");

  const replacement = testPackage(
    0x42,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    {
      kind: "contract-replacement",
      retestsTargetTaskId: firstTest.targetTaskId,
      escalationEventId,
      decisionEventId,
    },
    "入口按需求返回 201",
  );
  aggregate = await apply("plan-contract-replacement", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x421),
    taskPackage: replacement,
  });
  const second = await deliverTestAttempt(
    apply,
    aggregate,
    replacement,
    { delivery: 0x42, claim: 0x42, attempt: 0x71, event: 0x422 },
    120,
    "contract-replacement",
  );
  const defectResult = testResult(replacement, second.envelope, second.outcome, 122, "fail");
  aggregate = await recordTestResult(
    apply,
    defectResult,
    122,
    "record-replacement-result-product-defect",
  );
  const defect = await escalateProductDefect(
    apply,
    aggregate,
    replacement,
    defectResult,
    implementation,
    123,
    0x810,
  );
  aggregate = await remediateImplementation(
    apply,
    defect.aggregate,
    implementation,
    defect.authorization,
    accepted.result,
    { delivery: 0x43, claim: 0x43, event: 0x430 },
    124,
  );

  const retest = testPackage(
    0x43,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    {
      kind: "retest",
      retestsTargetTaskId: replacement.targetTaskId,
      productDefectRemediationId: defect.authorization.productDefectRemediationId,
      authorizationDigest: defect.authorization.authorizationDigest,
    },
    "入口按需求返回 201",
  );
  aggregate = await apply("plan-retest-after-replacement", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x440),
    taskPackage: retest,
  });
  const third = await deliverTestAttempt(
    apply,
    aggregate,
    retest,
    { delivery: 0x44, claim: 0x44, attempt: 0x72, event: 0x441 },
    130,
    "retest",
  );
  const passResult = testResult(retest, third.envelope, third.outcome, 132, "pass");
  aggregate = await recordTestResult(apply, passResult, 132, "record-retest-result-pass");
  aggregate = await apply("decide-test-accept", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: testDecision(aggregate, passResult, 133),
  });
  await apply("complete-after-contract-replacement", {
    commandType: "lifecycle.complete-demand",
    commandVersion: 1,
    eventId: id("demand-event", 0x450),
    authority,
    completion: completionFor(aggregate, authority, 134),
  });
}

/**
 * 反过来的那一串（1.4.11 B4，不进字节钉子，供仓库审计与判断的组件测试用）：第一代判出产品缺陷、修复、带 retest
 * 谱系的第二代；第二代的那一步本身写错，escalate{harness-defect}，使用者先答照旧、Controller 再上报一次，使用者选了
 * 换合同；第三代是替换合同，通过并接受；完成。`stop` 给了时，历程在那一步之后停下（用来在中途探状态）。
 */
export async function runReplacementAfterRetestJourney(
  apply: ApplyPinCommand,
  stop?: "after-replace",
): Promise<void> {
  const authority = authorityFor("real-environment");
  const authorityDigest = computeDemandAuthorityDigest(authority);
  await apply("publish", {
    commandType: "publication.publish-demand",
    commandVersion: 1,
    demandId: DEMAND_ID,
    eventId: id("demand-event", 0x501),
    recordedAt: at(100),
    identityDigest: IDENTITY_DIGEST,
    authorityDigest,
  });
  const accepted = await acceptedImplementation(apply, authorityDigest, 0x502);
  const { implementation } = accepted;
  let aggregate = accepted.aggregate;
  const firstTest = testPackage(
    0x41,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    null,
  );
  aggregate = await apply("plan-test", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x510),
    taskPackage: firstTest,
  });
  const first = await deliverTestAttempt(
    apply,
    aggregate,
    firstTest,
    { delivery: 0x41, claim: 0x41, attempt: 0x70, event: 0x511 },
    110,
    "test",
  );
  const defectResult = testResult(firstTest, first.envelope, first.outcome, 112, "fail");
  aggregate = await recordTestResult(apply, defectResult, 112, "record-test-result-product-defect");
  const defect = await escalateProductDefect(
    apply,
    aggregate,
    firstTest,
    defectResult,
    implementation,
    113,
    0x811,
  );
  aggregate = await remediateImplementation(
    apply,
    defect.aggregate,
    implementation,
    defect.authorization,
    accepted.result,
    { delivery: 0x43, claim: 0x43, event: 0x520 },
    114,
  );
  const retest = testPackage(
    0x42,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    {
      kind: "retest",
      retestsTargetTaskId: firstTest.targetTaskId,
      productDefectRemediationId: defect.authorization.productDefectRemediationId,
      authorizationDigest: defect.authorization.authorizationDigest,
    },
  );
  aggregate = await apply("plan-retest", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x530),
    taskPackage: retest,
  });
  const second = await deliverTestAttempt(
    apply,
    aggregate,
    retest,
    { delivery: 0x42, claim: 0x42, attempt: 0x71, event: 0x531 },
    120,
    "retest",
  );
  const harnessResult = testResult(
    retest,
    second.envelope,
    second.outcome,
    122,
    "fail",
    "harness-defect",
  );
  aggregate = await recordTestResult(
    apply,
    harnessResult,
    122,
    "record-retest-result-harness-defect",
  );
  const kept = harnessDefectDecision(aggregate, harnessResult, 123);
  aggregate = await apply("decide-test-harness-defect", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: kept,
  });
  const keptEscalationEventId = awaitedEscalationEventId(aggregate);
  aggregate = await answerContractQuestion(apply, aggregate, 0x540, 124, "keep-test-contract");
  // 照旧之后在同一份结果上再上报一次（续接依据是那次回答）；评审快照已经不是上一次的那份。
  const again = harnessDefectDecision(aggregate, harnessResult, 125, {
    reviewed: { ...reviewedOf(aggregate, harnessResult), snapshotDigest: digest("4") },
    resumption: {
      previousDecisionId: kept.targetReviewDecisionId,
      basis: { kind: "decision-recorded", escalationEventId: keptEscalationEventId },
      summary: "使用者答了照旧；再跑同一步仍过不了，再问一次。",
    },
  });
  aggregate = await apply("decide-test-harness-defect-again", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: again,
  });
  const escalationEventId = awaitedEscalationEventId(aggregate);
  const decisionEventId = id("demand-event", 0x541);
  aggregate = await answerContractQuestion(apply, aggregate, 0x541, 126, "replace-test-contract");
  if (stop === "after-replace") return;
  const replacement = testPackage(
    0x43,
    authorityDigest,
    acceptedBaselineOf(aggregate.state, implementation.targetTaskId),
    {
      kind: "contract-replacement",
      retestsTargetTaskId: retest.targetTaskId,
      escalationEventId,
      decisionEventId,
    },
    "入口按需求返回 201",
  );
  aggregate = await apply("plan-contract-replacement", {
    commandType: "tasking.plan-target-task",
    commandVersion: 1,
    eventId: id("demand-event", 0x550),
    taskPackage: replacement,
  });
  const third = await deliverTestAttempt(
    apply,
    aggregate,
    replacement,
    { delivery: 0x44, claim: 0x44, attempt: 0x72, event: 0x551 },
    130,
    "contract-replacement",
  );
  const passResult = testResult(replacement, third.envelope, third.outcome, 132, "pass");
  aggregate = await recordTestResult(apply, passResult, 132, "record-replacement-result-pass");
  aggregate = await apply("decide-test-accept", {
    commandType: "review.decide-target-result",
    commandVersion: 1,
    decision: testDecision(aggregate, passResult, 133),
  });
  await apply("complete-after-contract-replacement", {
    commandType: "lifecycle.complete-demand",
    commandVersion: 1,
    eventId: id("demand-event", 0x560),
    authority,
    completion: completionFor(aggregate, authority, 134),
  });
}

export const DEMAND_EVENT_SOURCING_PIN_JOURNEYS: readonly DemandEventSourcingPinJourney[] =
  Object.freeze([
    Object.freeze({ name: "real-environment", run: runRealEnvironmentJourney }),
    Object.freeze({ name: "research", run: runResearchJourney }),
    Object.freeze({ name: "judgment-facts", run: runJudgmentFactsJourney }),
    // 1.4.11 B4：合同替换之后再出产品缺陷（三种新的持久化形状：harness-defect 的决定、两个阶段与合同替换的待复测、
    // contract-replacement 谱系的任务包）。
    Object.freeze({ name: "contract-replacement", run: runContractReplacementJourney }),
  ]);

/**
 * 发布日志（`publication-transaction.json`）的输入：一份真实的身份与同它对得上的权威记录，事件身份与记录时间
 * 是带品牌的值（今天的草稿类型是字符串，批 7 之后是品牌类型，带品牌的值两边都收）。
 */
export function pinPublicationTransactionDraft() {
  const identity = createDemandIdentity(
    {
      programId: PROGRAM_ID,
      demandId: DEMAND_ID,
      title: "钉住发布日志的字节",
      goal: "发布日志渲染出的字节不随批 7 变化",
      completionDefinition: "日志与初始提交逐字节相同",
      demandType: "requirement",
      source: parseRequirementLineageReference({
        artifactKind: "wakeflow-requirement-lineage",
        schemaVersion: 1,
        requirementId: REQUIREMENT_ID,
        recordRef: `${REQUIREMENT_ROOT}/record.json`,
        recordDigest: RECORD_DIGEST,
      }),
      podId: id("pod", 9),
    },
    { clock: () => at(0) },
  );
  const authority = createDemandAuthority(identity, {
    authorityRefs: [REQUIREMENT_MEMBER, LANDING_MEMBER],
    testingDecision: {
      mode: "controller-only",
      summary: "由 Controller 独立验证。",
      environmentMemberRef: null,
    },
  });
  return {
    identity,
    authority,
    eventId: id("demand-event", 0x201),
    commitId: id("demand-event-commit", 0x202),
    recordedAt: at(1),
    expectedClaimStateDigest: digest("4"),
  };
}

/** 受管证据 capture plan 的三个事实：配置摘要、对 Demand 流尾部的期望、一份完整的 Manifest。 */
export function pinManagedEvidenceCapturePlanInput() {
  return {
    configDigest: CONFIG_DIGEST,
    expectedDemand: {
      streamRevision: parseDemandEventStreamRevision(15),
      stateDigest: digest("a"),
      lastEventId: id("demand-event", 14),
      lastEventDigest: digest("b"),
    },
    manifest: managedEvidenceManifest(digest("e"), 39),
  };
}

/** 受管证据发布事务的一次性身份。 */
export function pinManagedEvidencePublicationIds() {
  return {
    eventId: id("demand-event", 0x203),
    commitId: id("demand-event-commit", 0x204),
  };
}
