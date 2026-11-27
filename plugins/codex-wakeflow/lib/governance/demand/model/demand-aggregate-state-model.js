import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
/**
 * Wakeflow Governance / Demand Model / Aggregate Model：聚合状态的形状：每个阶段的目标状态、投递与结果的摘要、聚合错误。只有类型、错误与两个不读状态以外任何东西的小函数。
 *
 * 从 `demand-aggregate-state.ts` 按关注点分出来的一段（open-items L5，gate-log §13.255）；对外的入口仍是那个
 * 文件，它只转出别处在用的公开名字。
 */
export const DEMAND_AGGREGATE_STATE_ARTIFACT_KIND = "wakeflow-demand-aggregate-state";
export const DEMAND_AGGREGATE_STATE_SCHEMA_VERSION = 1;
/** 谱系是非空元组，最后一项必然存在；`Array.prototype.at` 不做元组推断，所以在这里收窄一次。 */
export function lastTestAttempt(lineage) {
    return lineage[lineage.length - 1] ?? lineage[0];
}
/** 当前测试代际的 test 目标：排除续接前留下的历史 test 目标。 */
export function currentTestTargetsOf(state) {
    const historical = state.continuation?.historicalTestTargetIds ?? [];
    return state.targetTasks.filter((target) => target.workType === "test" && !historical.includes(target.targetTaskId));
}
export class DemandAggregateStateError extends ModuleError {
    static code = "wakeflow-demand-aggregate-state";
}
export const fail = failWith(DemandAggregateStateError);
