import { runPublicationTransaction, } from "../../kernel/publication-transaction.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";
import { defineTool } from "./tool-definition.js";
/** 效果型工具：合同加发布事务；`execution` 原样交给命令外壳（取消信号、过期制品守卫、写者戳）。 */
export function definePublicationTool(contract, spec) {
    return defineTool(contract, (host, value, given) => {
        // 同一份选项，两种看法：外壳读公共的那几项，切片的 `open` 还读工具自己的扩展。
        const execution = given ?? {};
        const sliceExecution = given ?? {};
        return runPublicationTransaction({
            ...spec,
            tool: contract.name,
            parseRequest: contract.parseRequest,
            admitResult: contract.admitResult,
            open: (root, request) => spec.open(root, request, host, sliceExecution),
            apply: (context, request, plan) => afterMutationRefresh(context.root, execution.signal, () => spec.apply(context, request, plan)),
            recover: (context, operationId) => afterMutationRefresh(context.root, execution.signal, () => spec.recover(context, operationId)),
        }, value, execution);
    });
}
