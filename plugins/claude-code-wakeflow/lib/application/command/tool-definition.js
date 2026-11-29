import { runCommandShell } from "../../kernel/command-shell.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";
async function closeNothing() { }
/**
 * 合同加一个现成的运行：组合工具（快速 Demand、续接一步）用它，追加与效果工具在批 A、P 换上自己的外壳之前
 * 也用它包住今天的入口。
 */
export function defineTool(contract, run) {
    return Object.freeze({ ...contract, run });
}
/**
 * 操作工具：范围不是 `read` 的调用在共享范围里跑主体，主体交回之后刷新一次活动投影（刷新失败不否定已经
 * 落下的结果，取消只跳过刷新）；然后才准入结果。被拒绝的决定在主体里抛出，不会刷新。
 */
export function defineOperationTool(contract, spec) {
    return defineTool(contract, (host, value, execution = {}) => runCommandShell({
        tool: contract.name,
        scope: ({ input }) => spec.scope(input),
        parseRequest: (json) => {
            const request = contract.parseRequest(json);
            return { envelope: request, input: request };
        },
        open: (root, request) => spec.open(root, request, host, execution),
        close: spec.close ?? closeNothing,
        ...(spec.privateValues === undefined ? {} : { privateValues: spec.privateValues }),
        ...(spec.requestPrivacyExemptPaths === undefined
            ? {}
            : { requestPrivacyExemptPaths: spec.requestPrivacyExemptPaths }),
    }, value, () => undefined, async (context, binding) => {
        const assemble = () => spec.body(context, binding.input);
        const assembled = spec.scope(binding.input) === "read"
            ? await assemble()
            : await afterMutationRefresh(binding.workspaceRoot, execution.signal, assemble);
        return contract.admitResult(assembled);
    }, execution));
}
/** 读工具：范围恒为 `read` 的操作工具，从不过过期制品守卫，也从不刷新。 */
export function defineReadTool(contract, spec) {
    return defineOperationTool(contract, { ...spec, scope: () => "read" });
}
