import { createWakeflowDurableId, } from "../../../contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../foundation/crypto/canonical-json-sha256.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
import { deriveUuidV4 } from "../../../foundation/identity/uuid-v4.js";
import { isCanonicalHumanText } from "../../../foundation/text/canonical-text.js";
import { assertDeliveryEnvelopeMatchesTaskPackage, } from "../../delivery/delivery-envelope.js";
import { createTargetDeliveryProductDefectRemediationContext } from "../../review/target-delivery-product-defect-remediation-context.js";
import { createTargetDeliveryReworkContext } from "../../review/target-delivery-rework-context.js";
import { targetResultRecordedEventIdFromResult, } from "../../result/target-result.js";
import { productDefectRemediationAuthorizedEventId, } from "../../review/controller-product-defect-remediation-authorization.js";
import { controllerReviewDecisionEventId, } from "../../review/controller-review-decision.js";
import { assertTestExecutionAttemptMatchesPackage } from "../../testing/test-execution-attempt.js";
import { prepareDeliveryInDemandAggregateState, rearmDeliveryInDemandAggregateState, recordDeliveryOutcomeInDemandAggregateState, } from "../model/demand-aggregate-state-delivery.js";
import { cancelDemandAggregateState, completeDemandAggregateState, continueDemandAggregateState, escalateDemandAggregateState, historicalTestTargetIdsAtContinuation, planTargetTaskInDemandAggregateState, recordDecisionInDemandAggregateState, recordManagedEvidenceInDemandAggregateState, } from "../model/demand-aggregate-state-lifecycle.js";
import { recordTargetResultInDemandAggregateState, reissueCallbackInDemandAggregateState, } from "../model/demand-aggregate-state-result.js";
import { authorizeProductDefectRemediationInDemandAggregateState, decideTargetResultReviewInDemandAggregateState, } from "../model/demand-aggregate-state-review.js";
import { createInitialDemandAggregateState } from "../model/demand-aggregate-state-wire.js";
import { computeDemandAuthorityDigest } from "../model/demand-authority.js";
import { admitDemandEscalation, assertDemandEventRelations, } from "./demand-event-sourcing-event.js";
class DemandEventSourcingDecisionError extends ModuleError {
    static code = "wakeflow-demand-event-sourcing-decision";
}
const fail = failWith(DemandEventSourcingDecisionError);
/**
 * 同一实现目标的第三次 rework 被刹车拒绝（ADR-0012 D5，W21 修法 B）：Controller 改记 escalate 交用户
 * 决定，用户回答后带 `decision-recorded` resumption 的 rework 放行一次。阈值进配置留作后续。
 */
export const DEMAND_REWORK_ESCALATION_THRESHOLD = 3;
/** 由决定与上一份结果投影出返工上下文，与信封里的那份比摘要。 */
function assertReworkContextMatchesEnvelope(decision, previousResult, envelope) {
    const projected = createTargetDeliveryReworkContext({
        decision,
        previousResult,
    });
    if (envelope.rework === undefined ||
        computeCanonicalJsonSha256Digest(projected) !==
            computeCanonicalJsonSha256Digest(envelope.rework)) {
        fail("target-delivery-rework-context", "$/reworkSource");
    }
}
/** 由授权与上一份结果投影出修复上下文，与信封里的那份比摘要。 */
function assertRemediationContextMatchesEnvelope(authorization, previousResult, envelope) {
    const projected = createTargetDeliveryProductDefectRemediationContext({
        authorization,
        previousResult,
    });
    if (envelope.productDefectRemediation === undefined ||
        computeCanonicalJsonSha256Digest(projected) !==
            computeCanonicalJsonSha256Digest(envelope.productDefectRemediation)) {
        fail("target-delivery-product-defect-remediation-context", "$/productDefectRemediationSource");
    }
}
/**
 * prepare 命令自己的关系（Schema 与类型都说不出）：信封与任务包对得上；test 投递的尝试属于这份任务包，
 * 并且不带返工或修复来源；两种来源不同在；信封里有返工（修复）上下文就必须带着来源，带着来源时由它投影出
 * 的上下文与信封里的那份摘要相同。
 */
function assertPrepareDeliveryRelations(command) {
    const { envelope, taskPackage, reworkSource, productDefectRemediationSource } = command;
    if (reworkSource !== undefined && productDefectRemediationSource !== undefined) {
        fail("input", "$command");
    }
    assertDeliveryEnvelopeMatchesTaskPackage(envelope, taskPackage);
    if (envelope.workType === "test") {
        assertTestExecutionAttemptMatchesPackage(envelope.attempt, taskPackage);
        if (reworkSource !== undefined || productDefectRemediationSource !== undefined) {
            fail("input", "$command");
        }
    }
    if (reworkSource !== undefined) {
        assertReworkContextMatchesEnvelope(reworkSource.decision, reworkSource.previousResult, envelope);
    }
    else if (envelope.rework !== undefined) {
        fail("target-delivery-rework-context", "$/reworkSource");
    }
    if (productDefectRemediationSource !== undefined) {
        assertRemediationContextMatchesEnvelope(productDefectRemediationSource.authorization, productDefectRemediationSource.previousResult, envelope);
    }
    else if (envelope.productDefectRemediation !== undefined) {
        fail("target-delivery-product-defect-remediation-context", "$/productDefectRemediationSource");
    }
}
/** 完成命令自己的关系：Authority 与完成记录说的是同一个 Demand、同一种测试模式、同一份权威摘要。 */
function assertCompleteDemandRelations(command) {
    const { authority, completion } = command;
    if (authority.demandId !== completion.demandId ||
        completion.testingMode !== authority.testingDecision.mode ||
        computeDemandAuthorityDigest(authority) !== completion.authorityDigest) {
        fail("demand-completion", "$/completion");
    }
}
/**
 * 评审决定命令自己的关系：测试决定判出产品缺陷时（并且只在这时）带着修复授权，授权绑定的就是这份决定与它
 * 审查的快照，流位置是决定的流位置加一。
 */
function assertDecideTargetResultRelations(command) {
    const { decision, authorization } = command;
    const productDefect = decision.kind === "WakeflowControllerTestReviewDecision" &&
        decision.escalation?.classification === "product-defect";
    if (productDefect !== (authorization !== undefined))
        fail("input", "$/authorization");
    if (authorization === undefined)
        return;
    if (authorization.source.testReviewDecision.targetReviewDecisionId !==
        decision.targetReviewDecisionId ||
        authorization.source.testReviewDecision.decisionDigest !== decision.decisionDigest ||
        authorization.source.reviewSnapshotDigest !== decision.reviewed.snapshotDigest ||
        authorization.source.streamRevision !== decision.reviewed.streamRevision + 1) {
        fail("controller-product-defect-remediation-authorization", "$/authorization/source");
    }
}
/**
 * 命令自己的关系与文本规则：类型与 Schema 都说不出、又不看状态的那些。取消原因是规范文本；完成、准备投递
 * 与评审决定各有成员之间的关系。命令处理程序在读流之前查一次（不成立就是命令本身不合法），`decide` 开头
 * 再查一次，所以直接调用 `decide` 的一方也拿不到由不合法的命令决定出来的事件。
 */
export function assertDemandEventSourcingCommandRelations(command) {
    switch (command.commandType) {
        case "lifecycle.cancel-demand":
            if (!isCanonicalHumanText(command.reason, 8192))
                fail("text", "$/reason");
            return;
        case "lifecycle.complete-demand":
            assertCompleteDemandRelations(command);
            return;
        case "delivery.prepare-delivery":
            assertPrepareDeliveryRelations(command);
            return;
        case "review.decide-target-result":
            assertDecideTargetResultRelations(command);
            return;
        default:
            return;
    }
}
/** 计算命令的稳定幂等摘要（规范 JSON，与键序无关）；事件存储不接受调用方自行声明的摘要。 */
export function computeDemandEventSourcingCommandDigest(command) {
    return computeCanonicalJsonSha256Digest(command);
}
function singleEvent(event) {
    return Object.freeze([event]);
}
function freezeDeep(value) {
    if (typeof value !== "object" || value === null)
        return;
    for (const member of Object.values(value))
        freezeDeep(member);
    Object.freeze(value);
}
/**
 * 决策器建出的事件。字面量按持久化形状的键序写（确定性文档沿用键的创建顺序，写下去的字节由它决定）；事件
 * 自己的关系在这里查一次；事件引用着命令里的记录，所以连同它们一起递归冻结：交出去的事件是不可变的值。
 */
function decidedEvent(event) {
    assertDemandEventRelations(event);
    freezeDeep(event);
    return event;
}
function decidePublishDemand(state, command) {
    if (state !== null)
        fail("transition", "$state");
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.demandId,
        recordedAt: command.recordedAt,
        eventType: "publication.demand-published",
        data: {
            identityRef: "identity.json",
            identityDigest: command.identityDigest,
            authorityRef: "authority.json",
            authorityDigest: command.authorityDigest,
        },
    }));
}
function decideRecordManagedEvidence(state, command) {
    if (state.demandId !== command.manifest.demandId) {
        fail("identity", "$/manifest/demandId");
    }
    recordManagedEvidenceInDemandAggregateState(state, command.manifest);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.manifest.demandId,
        recordedAt: command.manifest.capturedAt,
        eventType: "evidence.managed-evidence-recorded",
        data: { manifest: command.manifest },
    }));
}
function decideCompleteDemand(state, command) {
    if (state.demandId !== command.completion.demandId) {
        fail("identity", "$/completion/demandId");
    }
    completeDemandAggregateState(state, command.completion);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.completion.demandId,
        recordedAt: command.completion.completedAt,
        eventType: "lifecycle.demand-completed",
        data: { completion: command.completion },
    }));
}
function decideRecordTargetResult(state, command) {
    recordTargetResultInDemandAggregateState(state, command.result, command.callback);
    return singleEvent(decidedEvent({
        eventId: targetResultRecordedEventIdFromResult(command.result),
        demandId: command.result.demandId,
        recordedAt: command.result.report.reportedAt,
        eventType: "result.target-result-recorded",
        data: {
            result: command.result,
            callback: command.callback,
            evidenceResolution: command.evidenceResolution,
            ...(command.sessionPrompts === undefined ? {} : { sessionPrompts: command.sessionPrompts }),
        },
    }));
}
function decideReissueCallback(state, command) {
    reissueCallbackInDemandAggregateState(state, command.reissue);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: state.demandId,
        recordedAt: command.reissue.issuedAt,
        eventType: "result.callback-reissued",
        data: { reissue: command.reissue },
    }));
}
function decideRearmDelivery(state, command) {
    rearmDeliveryInDemandAggregateState(state, command.rearm);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: state.demandId,
        recordedAt: command.rearm.rearmedAt,
        eventType: "delivery.delivery-rearmed",
        data: { rearm: command.rearm },
    }));
}
function decideRecordDeliveryOutcome(state, command) {
    recordDeliveryOutcomeInDemandAggregateState(state, command.outcome);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: state.demandId,
        recordedAt: command.outcome.observedAt,
        eventType: "delivery.delivery-outcome-recorded",
        data: { outcome: command.outcome },
    }));
}
function decidePrepareDelivery(state, command) {
    if (state.demandId !== command.envelope.demandId) {
        fail("identity", "$/envelope/demandId");
    }
    prepareDeliveryInDemandAggregateState(state, command.envelope);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.envelope.demandId,
        recordedAt: command.envelope.preparedAt,
        eventType: "delivery.delivery-prepared",
        data: { envelope: command.envelope },
    }));
}
function decidePlanTargetTask(state, command) {
    if (state.demandId !== command.taskPackage.demandId) {
        fail("identity", "$/taskPackage/demandId");
    }
    planTargetTaskInDemandAggregateState(state, command.taskPackage);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.taskPackage.demandId,
        recordedAt: command.taskPackage.createdAt,
        eventType: "tasking.target-task-planned",
        data: { taskPackage: command.taskPackage },
    }));
}
function decideEscalateDemand(state, command) {
    escalateDemandAggregateState(state, command.escalation, command.eventId);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.demandId,
        recordedAt: command.recordedAt,
        eventType: "lifecycle.demand-escalated",
        data: { escalation: command.escalation },
    }));
}
function decideRecordDecision(state, command) {
    recordDecisionInDemandAggregateState(state, command.decision, command.eventId);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.demandId,
        recordedAt: command.recordedAt,
        eventType: "lifecycle.decision-recorded",
        data: { decision: command.decision },
    }));
}
function decideContinueDemand(state, command) {
    // 续接边界是决策事实：续接前已有的 test 目标随事件持久化，归约器只照抄事件携带的边界。
    const historicalTestTargetIds = historicalTestTargetIdsAtContinuation(state);
    continueDemandAggregateState(state, command.continuation.kind, command.eventId, historicalTestTargetIds, command.continuation.supplement);
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.demandId,
        recordedAt: command.recordedAt,
        eventType: "lifecycle.demand-continued",
        data: {
            continuation: command.continuation,
            ...(historicalTestTargetIds.length === 0 ? {} : { historicalTestTargetIds }),
        },
    }));
}
function decideCancelDemand(state, command) {
    if (state.lifecycle !== "active")
        fail("transition", "$state/lifecycle");
    return singleEvent(decidedEvent({
        eventId: command.eventId,
        demandId: command.demandId,
        recordedAt: command.recordedAt,
        eventType: "lifecycle.demand-cancelled",
        data: { reason: command.reason },
    }));
}
/** 根据当前状态对一条业务命令作出纯事件决策。 */
export function decideDemandEventSourcingCommand(state, command) {
    assertDemandEventSourcingCommandRelations(command);
    if (command.commandType === "publication.publish-demand") {
        return decidePublishDemand(state, command);
    }
    if (state === null)
        fail("transition", "$state");
    // 这一组命令各自在聚合的守卫里核对归属，不在这里比对 demandId。
    switch (command.commandType) {
        case "evidence.record-managed-evidence":
            return decideRecordManagedEvidence(state, command);
        case "lifecycle.complete-demand":
            return decideCompleteDemand(state, command);
        case "review.decide-target-result":
            return decideReview(state, command);
        case "result.record-target-result":
            return decideRecordTargetResult(state, command);
        case "result.reissue-callback":
            return decideReissueCallback(state, command);
        case "delivery.rearm-delivery":
            return decideRearmDelivery(state, command);
        case "delivery.record-delivery-outcome":
            return decideRecordDeliveryOutcome(state, command);
        case "delivery.prepare-delivery":
            return decidePrepareDelivery(state, command);
        case "tasking.plan-target-task":
            return decidePlanTargetTask(state, command);
        default:
            break;
    }
    if (state.demandId !== command.demandId)
        fail("identity", "$/demandId");
    switch (command.commandType) {
        case "lifecycle.escalate-demand":
            return decideEscalateDemand(state, command);
        case "lifecycle.record-decision":
            return decideRecordDecision(state, command);
        case "lifecycle.continue-demand":
            return decideContinueDemand(state, command);
        default:
            return decideCancelDemand(state, command);
    }
}
/**
 * 评审决定的事件组：决定事件之后，escalate 附带升级（实现 escalate 与测试 needs-decision、harness-defect），
 * 测试 product-defect 附带缺陷修复授权，rework 达阈值附带刹车升级。
 */
function decideReview(state, command) {
    const decided = decideTargetResultReviewInDemandAggregateState(state, command.decision);
    assertReworkBrakeReleased(state, command.decision);
    const reviewEvent = decidedEvent({
        eventId: controllerReviewDecisionEventId(command.decision),
        demandId: command.decision.demandId,
        recordedAt: command.decision.decidedAt,
        eventType: "review.target-result-decided",
        data: { decision: command.decision },
    });
    const authorization = command.authorization;
    if (authorization !== undefined) {
        authorizeProductDefectRemediationInDemandAggregateState(decided, authorization);
        return Object.freeze([
            reviewEvent,
            decidedEvent({
                eventId: productDefectRemediationAuthorizedEventId(authorization),
                demandId: authorization.demandId,
                recordedAt: authorization.authorizedAt,
                eventType: "review.product-defect-remediation-authorized",
                data: { authorization },
            }),
        ]);
    }
    const escalation = reviewEscalation(decided, command.decision, reviewEvent);
    return escalation === null ? singleEvent(reviewEvent) : Object.freeze([reviewEvent, escalation]);
}
/**
 * 第三次 rework 刹车（ADR-0012 D5，W21 修法 B）：实现目标累计 rework 达到阈值减一后，再记 rework
 * 被拒——Controller 改记 escalate 交用户决定；用户回答后带 `decision-recorded` resumption 的 rework
 * 放行一次（resumption 的合法性已由聚合转换核对）。旧刹车附带的 `rework-brake` 升级事件留在历史流里，
 * 仍按事件重放。
 */
function assertReworkBrakeReleased(state, decision) {
    if (decision.kind !== "WakeflowControllerImplementationReviewDecision" ||
        decision.decision !== "rework" ||
        decision.resumption?.basis.kind === "decision-recorded") {
        return;
    }
    const target = state.targetTasks.find((entry) => entry.targetTaskId === decision.targetTaskId);
    if (target !== undefined &&
        target.workType !== "test" &&
        (target.reworkCount ?? 0) >= DEMAND_REWORK_ESCALATION_THRESHOLD - 1) {
        fail("transition", "$state/targetTasks/reworkCount");
    }
}
function reviewEscalationContent(decision) {
    if (decision.decision !== "escalate")
        return null;
    if (decision.kind === "WakeflowControllerImplementationReviewDecision") {
        return decision.escalation;
    }
    // 产品缺陷走授权返工；需要决策的与合同里步骤写错的（1.4.11 B4）都交给使用者回答。
    return decision.escalation === null || decision.escalation.classification === "product-defect"
        ? null
        : decision.escalation.userDecision;
}
/** escalate 决定同一提交附带 `lifecycle.demand-escalated{source: review-decision}`。 */
function reviewEscalation(decided, decision, reviewEvent) {
    const content = reviewEscalationContent(decision);
    if (content === null)
        return null;
    // 评审决定里的升级内容是手写类型；事件数据是生成类型，由事件 Schema 认定一次。
    const escalation = admitDemandEscalation({
        issue: content.issue,
        requirementRefs: content.requirementRefs,
        evidence: content.evidence,
        options: content.options,
        recommendation: content.recommendation,
        source: {
            kind: "review-decision",
            targetTaskId: decision.targetTaskId,
            targetReviewDecisionId: decision.targetReviewDecisionId,
            decisionDigest: decision.decisionDigest,
        },
    });
    const eventId = derivedEventId("demand-event:review-escalation", reviewEvent.eventId);
    escalateDemandAggregateState(decided, escalation, eventId);
    return decidedEvent({
        eventId,
        demandId: decision.demandId,
        recordedAt: decision.decidedAt,
        eventType: "lifecycle.demand-escalated",
        data: { escalation },
    });
}
function derivedEventId(namespace, decisionEventId) {
    return createWakeflowDurableId("demand-event", deriveUuidV4(namespace, decisionEventId));
}
function applyManagedEvidenceRecorded(state, event) {
    return recordManagedEvidenceInDemandAggregateState(state, event.data.manifest);
}
function applyTargetTaskPlanned(state, event) {
    return planTargetTaskInDemandAggregateState(state, event.data.taskPackage);
}
function applyDeliveryPrepared(state, event) {
    return prepareDeliveryInDemandAggregateState(state, event.data.envelope);
}
function applyDeliveryOutcomeRecorded(state, event) {
    return recordDeliveryOutcomeInDemandAggregateState(state, event.data.outcome);
}
function applyDeliveryRearmed(state, event) {
    return rearmDeliveryInDemandAggregateState(state, event.data.rearm);
}
function applyTargetResultRecorded(state, event) {
    return recordTargetResultInDemandAggregateState(state, event.data.result, event.data.callback);
}
function applyCallbackReissued(state, event) {
    return reissueCallbackInDemandAggregateState(state, event.data.reissue);
}
function applyTargetResultDecided(state, event) {
    return decideTargetResultReviewInDemandAggregateState(state, event.data.decision);
}
function applyProductDefectRemediationAuthorized(state, event) {
    return authorizeProductDefectRemediationInDemandAggregateState(state, event.data.authorization);
}
function applyDemandEscalated(state, event) {
    return escalateDemandAggregateState(state, event.data.escalation, event.eventId);
}
function applyDecisionRecorded(state, event) {
    return recordDecisionInDemandAggregateState(state, event.data.decision, event.eventId);
}
function applyDemandContinued(state, event) {
    return continueDemandAggregateState(state, event.data.continuation.kind, event.eventId, event.data.historicalTestTargetIds, event.data.continuation.supplement);
}
function applyDemandCompleted(state, event) {
    return completeDemandAggregateState(state, event.data.completion);
}
/** 取消事件只带原因，状态的转移不看它。 */
function applyDemandCancelled(state) {
    return cancelDemandAggregateState(state);
}
/**
 * 将一个事件确定性应用到状态。状态是归约器自己的输出（或快照解析认定过的值），事件是决策器建出的或解码
 * 得到的带类型的值：这里不再解析它们，各转移照旧以整份状态的解析收尾。
 */
export function evolveDemandEventSourcingState(state, event) {
    if (event.eventType === "publication.demand-published") {
        if (state !== null)
            fail("transition", "$state");
        return createInitialDemandAggregateState(event.demandId, event.data.authorityDigest);
    }
    if (state === null)
        fail("transition", "$state");
    if (state.demandId !== event.demandId)
        fail("identity", "$/demandId");
    switch (event.eventType) {
        case "evidence.managed-evidence-recorded":
            return applyManagedEvidenceRecorded(state, event);
        case "tasking.target-task-planned":
            return applyTargetTaskPlanned(state, event);
        case "delivery.delivery-prepared":
            return applyDeliveryPrepared(state, event);
        case "delivery.delivery-outcome-recorded":
            return applyDeliveryOutcomeRecorded(state, event);
        case "delivery.delivery-rearmed":
            return applyDeliveryRearmed(state, event);
        case "result.target-result-recorded":
            return applyTargetResultRecorded(state, event);
        case "result.callback-reissued":
            return applyCallbackReissued(state, event);
        case "review.target-result-decided":
            return applyTargetResultDecided(state, event);
        case "review.product-defect-remediation-authorized":
            return applyProductDefectRemediationAuthorized(state, event);
        case "lifecycle.demand-escalated":
            return applyDemandEscalated(state, event);
        case "lifecycle.decision-recorded":
            return applyDecisionRecorded(state, event);
        case "lifecycle.demand-continued":
            return applyDemandContinued(state, event);
        case "lifecycle.demand-completed":
            return applyDemandCompleted(state, event);
        case "lifecycle.demand-cancelled":
            return applyDemandCancelled(state);
        default:
            return unhandledEvent(event);
    }
}
/** 穷尽性守卫：事件联合多出成员时这里编译不过，新事件不会落进任何兜底分支。 */
function unhandledEvent(_event) {
    fail("event", "$/eventType");
}
