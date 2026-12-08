import { deriveDemandRouteNext } from "../../governance/controller/demand-controller-route.js";
import { appendDemandCommand, closeDemandToolAuthority, demandAppendReceipt, demandEventLookup, openDemandToolAuthority, } from "../../governance/demand/demand-append.js";
import { runCommandShell } from "../../kernel/command-shell.js";
import { resolveWakeflowHostView, } from "../../workspace/host/wakeflow-host.js";
import { afterMutationRefresh } from "../observation/active-projection-refresh.js";
import { defineTool } from "./tool-definition.js";
async function openDemandAppendScope(workspaceRoot, demandId, host, execution) {
    const authority = await openDemandToolAuthority(workspaceRoot, demandId, execution.signal);
    return Object.freeze({
        workspaceRoot,
        authority,
        // ADR-0025 D1：这个工作区配置的窗口传输决定 profile 与资产期望；此后本次调用只读这一份。
        host: resolveWakeflowHostView(host.current, authority.config.model),
        events: demandEventLookup(authority.demandRoot, execution.signal),
        execution,
    });
}
/** 登记一个追加工具：合同加规格；`execution` 原样交给命令外壳（取消、过期制品守卫、写者戳）。 */
export function defineDemandAppendTool(contract, spec) {
    return defineTool(contract, (host, value, execution = {}) => runCommandShell({
        tool: contract.name,
        scope: () => "shared",
        parseRequest: (json) => {
            const request = contract.parseRequest(json);
            return { envelope: request, input: spec.input(request) };
        },
        open: (root, request) => openDemandAppendScope(root, request.demandId, host, execution),
        close: (scope) => closeDemandToolAuthority(scope.authority),
        privateValues: (scope) => [scope.authority.ledgerRoot.absolutePath],
    }, value, () => undefined, async (scope, binding) => {
        const appended = await afterMutationRefresh(binding.workspaceRoot, execution.signal, async () => {
            const result = await appendDemandCommand(scope, binding.envelope, binding.requestDigest, binding.input, spec, { writer: execution.writer ?? null, signal: execution.signal });
            const settled = spec.settle === undefined
                ? result
                : await spec.settle(scope, result.outcome, result.aggregate);
            return { ...result, aggregate: settled.aggregate, outcome: settled.outcome };
        });
        const routed = await deriveDemandRouteNext(scope.authority.demandRoot, scope.authority.ledgerRoot, { ...scope.authority.loaded, aggregate: appended.aggregate }, { errorPath: "$request.demandId", signal: execution.signal });
        const blockers = spec.nextBlockers?.(appended.outcome) ?? [];
        return contract.admitResult({
            kind: spec.kind,
            schemaVersion: spec.schemaVersion,
            tool: contract.name,
            status: appended.disposition === "committed"
                ? (spec.committedStatus ?? "committed")
                : "idempotent",
            demandId: binding.envelope.demandId,
            ...spec.body(appended.outcome, appended.aggregate),
            ...demandAppendReceipt(appended.commit),
            next: blockers.length === 0
                ? routed
                : { ...routed, blockers: [...routed.blockers, ...blockers] },
        });
    }, execution));
}
