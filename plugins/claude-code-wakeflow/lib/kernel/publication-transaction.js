import { runCommandShell, } from "./command-shell.js";
import { fail } from "./error.js";
const NO_NEXT = Object.freeze({
    frontier: null,
    owner: "none",
    suggestedTool: null,
    blockers: Object.freeze([]),
});
function admitEnvelope(binding, directApply) {
    const { mode, planDigest, operationId } = binding.envelope;
    if (mode === "apply" && planDigest === null && !directApply) {
        fail("invalid-request", "plan-digest-required", "$request.planDigest");
    }
    if (mode !== "apply" && planDigest !== null) {
        fail("invalid-request", "plan-digest-unexpected", "$request.planDigest");
    }
    if (mode === "recover" && operationId === null) {
        fail("invalid-request", "operation-id-required", "$request.operationId");
    }
    if (mode !== "recover" && operationId !== null) {
        fail("invalid-request", "operation-id-unexpected", "$request.operationId");
    }
}
/** 执行一个效果型公共命令；`options` 是注入的执行选项，不是请求的一部分。 */
export async function runPublicationTransaction(spec, value, options = {}) {
    return runCommandShell({
        ...spec,
        scope: ({ envelope }) => (envelope.mode === "preview" ? "read" : spec.mutationScope),
    }, value, (binding) => admitEnvelope(binding, spec.directApply === true), async (context, binding) => {
        const { envelope, input } = binding;
        const phase = await runPhase(spec, context, envelope, input);
        const next = spec.next === undefined ? NO_NEXT : await spec.next(context, phase);
        return spec.result(envelope, input, phase, next);
    }, options);
}
async function runPhase(spec, context, envelope, input) {
    if (envelope.mode === "recover") {
        // 准入（`admitEnvelope`）已保证 recover 带着操作标识；这里只去掉 null。
        const operationId = envelope.operationId;
        const outcome = await spec.recover(context, operationId);
        return Object.freeze({ mode: "recover", operationId, outcome });
    }
    const planned = await spec.plan(context, input);
    if (envelope.mode === "preview") {
        return Object.freeze({ mode: "preview", planned });
    }
    const ready = planned.status === "ready" && planned.plan !== null && planned.digest !== null;
    // 一次调用即应用：准入已保证只有声明了 directApply 的命令走到这里。阻塞时不写，交回 preview。
    if (envelope.planDigest === null && !ready) {
        return Object.freeze({ mode: "preview", planned });
    }
    if (planned.status !== "ready" || planned.plan === null || planned.digest === null) {
        fail("precondition-failed", "plan-blocked", "$request.planDigest");
    }
    if (envelope.planDigest !== null && planned.digest !== envelope.planDigest) {
        fail("precondition-failed", "plan-drift", "$request.planDigest");
    }
    const outcome = await spec.apply(context, input, planned.plan);
    return Object.freeze({ mode: "apply", planned, plan: planned.plan, outcome });
}
