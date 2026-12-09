import { runCommandShell } from "./command-shell.js";
import { fail } from "./error.js";
import { blockedNext, NEXT_FRONTIER_TABLE, nextAt, } from "./next-projection.js";
function isRecover(request) {
    return request.mode === "recover";
}
function isEffect(request) {
    return request.mode === "preview" || request.mode === "apply";
}
/** 只有声明了 `directApply` 的命令可以不带摘要 apply；preview 与 recover 从不带摘要。 */
function admitPlanDigest(request, directApply) {
    if (request.mode === "apply" && request.planDigest === undefined && !directApply) {
        fail("invalid-request", "plan-digest-required", "$request.planDigest");
    }
    if (request.mode !== "apply" && request.planDigest !== undefined) {
        fail("invalid-request", "plan-digest-unexpected", "$request.planDigest");
    }
}
function previewNextOf(rule, context, planned) {
    if (typeof rule === "function")
        return rule(planned);
    const plan = planned.plan;
    if (planned.status === "ready" && plan !== null) {
        const frontier = typeof rule.ready === "function" ? rule.ready(plan) : rule.ready;
        return nextAt(frontier, rule.readyOwner === undefined ? {} : { owner: rule.readyOwner(plan, context) });
    }
    // 只被路由挡下（`route:<前沿>`）的预览点名那个前沿：那就是此刻要做的一步（1.4.12 批 E2a）。
    const route = /^route:(.+)$/u.exec(planned.blockers.length === 1 ? (planned.blockers[0] ?? "") : "");
    const routed = route?.[1];
    if (rule.blocked === undefined && routed !== undefined && isFrontier(routed)) {
        return nextAt(routed, { blockers: planned.blockers });
    }
    if (rule.blocked === undefined)
        return blockedNext(planned.blockers, "controller", rule.cap);
    return nextAt(rule.blocked, {
        blockers: planned.blockers,
        ...(rule.cap === undefined ? {} : { cap: rule.cap }),
    });
}
function isFrontier(value) {
    return Object.hasOwn(NEXT_FRONTIER_TABLE, value);
}
async function closeNothing() { }
/**
 * 执行一个效果型公共命令；`execution` 是注入的执行选项，不是请求的一部分，原样交给命令外壳（取消信号、
 * 过期制品守卫、写者戳）。
 */
export async function runPublicationTransaction(transaction, value, execution = {}) {
    const { result, tool } = transaction;
    const previewResult = async (context, request, planned) => {
        const next = previewNextOf(transaction.previewNext, context, planned);
        if ("assemble" in result) {
            return result.assemble(context, Object.freeze({ mode: "preview", request, planned }), next);
        }
        return {
            kind: result.previewKind,
            schemaVersion: result.schemaVersion,
            tool,
            mode: "preview",
            status: planned.status,
            blockers: planned.blockers,
            planDigest: planned.digest,
            next,
            ...(await result.previewBody(context, request, planned)),
        };
    };
    const mutationResult = async (context, phase) => {
        if ("assemble" in result) {
            return result.assemble(context, phase, await result.mutationNext(context, phase));
        }
        const { body, next } = await result.mutation(context, phase);
        return {
            kind: result.mutationKind,
            schemaVersion: result.schemaVersion,
            tool,
            mode: phase.mode,
            next,
            ...body,
        };
    };
    /** 按模式走一遍：recover 直接恢复；preview 与 apply 先计划，apply 再核对并执行。 */
    const settle = async (context, request) => {
        if (isRecover(request)) {
            const outcome = await transaction.recover(context, request[transaction.operationIdField]);
            return mutationResult(context, Object.freeze({ mode: "recover", outcome }));
        }
        // 请求 Schema 只认这三种模式；外壳不认识 Schema，所以自己再说一次。
        if (!isEffect(request))
            fail("invalid-request", "mode", "$request.mode");
        const planned = await transaction.plan(context, request);
        const { plan, digest } = planned;
        const ready = planned.status === "ready" && plan !== null && digest !== null;
        // 一次调用即应用：准入已保证只有声明了 directApply 的命令能不带摘要走到这里。阻塞时不写，交回 preview。
        if (request.mode === "preview" || (request.planDigest === undefined && !ready)) {
            return previewResult(context, request, planned);
        }
        if (planned.status !== "ready" || plan === null || digest === null) {
            fail("precondition-failed", "plan-blocked", "$request.planDigest");
        }
        if (request.planDigest !== undefined && digest !== request.planDigest) {
            fail("precondition-failed", "plan-drift", "$request.planDigest");
        }
        const outcome = await transaction.apply(context, request, plan);
        return mutationResult(context, Object.freeze({ mode: "apply", request, plan, outcome }));
    };
    return runCommandShell({
        tool,
        scope: ({ input }) => (input.mode === "preview" ? "read" : transaction.scope),
        parseRequest: (json) => {
            const request = transaction.parseRequest(json);
            return { envelope: request, input: request };
        },
        open: transaction.open,
        close: transaction.close ?? closeNothing,
        ...(transaction.privateValues === undefined
            ? {}
            : { privateValues: transaction.privateValues }),
    }, value, ({ input }) => admitPlanDigest(input, transaction.directApply === true), async (context, { input }) => transaction.admitResult(await settle(context, input)), execution);
}
