import { computeSha256Digest } from "../foundation/crypto/sha256.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import { fail, toWakeflowError } from "../kernel/error.js";
function recordOf(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : null;
}
/** 请求里的后续一步；两样都没带即 null。形状不对的交给决定自己的 Schema 去拒绝。 */
function followUpOf(value) {
    const request = recordOf(value);
    if (request === null || typeof request.idempotencyKey !== "string")
        return null;
    const thenPlan = recordOf(request.thenPlan);
    const complete = request.thenComplete === true;
    if (thenPlan === null && !complete)
        return null;
    return Object.freeze({
        root: request.root,
        demandId: request.demandId,
        idempotencyKey: request.idempotencyKey,
        decision: request.decision,
        plan: thenPlan === null
            ? null
            : Object.freeze({ taskPackage: thenPlan.taskPackage, planReview: thenPlan.planReview }),
        complete,
    });
}
/** 在记下任何东西之前拒绝说不通的组合。 */
function assertFollowUp(followUp) {
    if (followUp.plan !== null && followUp.complete) {
        fail("invalid-request", "then-plan-and-then-complete", "$request.thenComplete");
    }
    if (followUp.decision !== "accept") {
        fail("invalid-request", followUp.complete ? "then-complete-requires-accept" : "then-plan-requires-accept", followUp.complete ? "$request.thenComplete" : "$request.thenPlan");
    }
}
/** 规划这一步的幂等键：由决定的键派生，长度固定，所以同一次调用重放时两步都重放。 */
function followUpIdempotencyKey(decisionKey) {
    const digest = computeSha256Digest(encodeUtf8(decisionKey, "$request.idempotencyKey"));
    return `then-plan.${digest.slice("sha256:".length, "sha256:".length + 40)}`;
}
/**
 * 规划所依据的流修订：决定事件自己的修订。accept 的那次提交只有这一个事件，所以它就是决定落账之后的
 * 那一刻；取它而不取结果里 `next` 的修订，是因为重放时 `next` 说的是现在——规划的请求必须与第一次
 * 逐字节相同，幂等重放才认它。两步之间若有别的窗口先提交了，规划以修订不符被拒并随结果交回。
 */
function revisionAfter(decided) {
    return decided.event.streamRevision;
}
/** 第二步的已归类拒绝随结果交回；取消与没人认领的错误（编程错误的出口）照常上抛。 */
function refusalOf(error, step, path) {
    if (step.execution.signal?.aborted === true)
        throw error;
    const failure = toWakeflowError(error, path);
    if (failure.code === "unexpected")
        throw error;
    return failure.toPublicDetails();
}
async function planNext(decided, followUp, plan, step) {
    try {
        const planning = await plan.run(step.host, {
            root: followUp.root,
            demandId: followUp.demandId,
            idempotencyKey: followUpIdempotencyKey(followUp.idempotencyKey),
            expectedStreamRevision: revisionAfter(decided),
            taskPackage: followUp.plan?.taskPackage,
            ...(followUp.plan?.planReview === undefined
                ? {}
                : { planReview: followUp.plan.planReview }),
        }, step.execution);
        // 下一步从规划的结果继续：决定自己的 `next` 说的是规划之前的那一刻。
        return Object.freeze({
            ...decided,
            next: planning.next,
            thenPlan: Object.freeze({ status: "planned", planning }),
        });
    }
    catch (error) {
        return Object.freeze({
            ...decided,
            thenPlan: Object.freeze({
                status: "refused",
                error: refusalOf(error, step, "$request.thenPlan"),
            }),
        });
    }
}
async function completeNow(decided, followUp, complete, step) {
    try {
        const request = { root: followUp.root, demandId: followUp.demandId };
        const preview = await complete.run(step.host, { ...request, mode: "preview" }, step.execution);
        if (preview.kind !== "WakeflowDemandCompletionPreview") {
            fail("unexpected", "completion-preview", "$request.thenComplete");
        }
        if (preview.status !== "ready" || preview.planDigest === null) {
            // 还有别的目标没做完、还缺证据……完成的门说了算；accept 已经记下，next 仍是决定给出的那一步。
            return Object.freeze({
                ...decided,
                thenComplete: Object.freeze({ status: "blocked", blockers: preview.blockers }),
            });
        }
        const completion = await complete.run(step.host, { ...request, mode: "apply", planDigest: preview.planDigest }, step.execution);
        return Object.freeze({
            ...decided,
            next: completion.next,
            thenComplete: Object.freeze({ status: "completed", completion }),
        });
    }
    catch (error) {
        return Object.freeze({
            ...decided,
            thenComplete: Object.freeze({
                status: "refused",
                error: refusalOf(error, step, "$request.thenComplete"),
            }),
        });
    }
}
/**
 * 完成或取消工具加工作区的下一步：同一个合同，`run` 先跑归档的工具；结果是归档的变更（`apply` 或 `recover`——
 * 已完成、已取消、已在先前提交、或恢复补完，四种都意味着 Demand 已归档）时，再读不带 Demand 的 status，用它的
 * `next` 换掉空的那个。预览原样交回，不带 planDigest 直接应用的完成被阻塞时也是（它交回的是带阻塞项的预览）；只有
 * 被拒的调用在那一读之前就抛出。那一读的已归类拒绝丢下、结果原样交回（变更已经提交，不让它报错）；取消与没人认领的错误照常上抛。
 */
export function withWorkspaceNext(tool, status) {
    return Object.freeze({
        ...tool,
        run: async (host, value, execution = {}) => {
            const archived = await tool.run(host, value, execution);
            if (archived.mode === "preview")
                return archived;
            const step = Object.freeze({ host, execution });
            try {
                const workspace = await status.run(host, { root: recordOf(value)?.root }, execution);
                return Object.freeze({ ...archived, next: workspace.next });
            }
            catch (error) {
                refusalOf(error, step, "$request.root");
                return archived;
            }
        },
    });
}
/** 决定工具加续接一步：同一个合同，`run` 先记下决定，再按请求规划下一份或完成。 */
export function withFollowUp(decision, inner) {
    return Object.freeze({
        ...decision,
        run: async (host, value, execution = {}) => {
            const followUp = followUpOf(value);
            if (followUp !== null)
                assertFollowUp(followUp);
            const decided = await decision.run(host, value, execution);
            if (followUp === null)
                return decided;
            const step = Object.freeze({ host, execution });
            return followUp.plan !== null
                ? planNext(decided, followUp, inner.plan, step)
                : completeNow(decided, followUp, inner.complete, step);
        },
    });
}
