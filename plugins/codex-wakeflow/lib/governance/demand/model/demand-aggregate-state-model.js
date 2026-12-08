import { isClosedTestGenerationPhase } from "../../../contracts/vocabulary/wakeflow-target-phases.js";
import { failWith, ModuleError } from "../../../foundation/error/module-error.js";
/**
 * Wakeflow Governance / Demand Model / Aggregate Model：聚合状态的形状：每个阶段的目标状态、投递与结果的摘要、聚合错误。只有类型、错误与两个不读状态以外任何东西的小函数。
 *
 * 本状态不保存事件流修订号、事件尾部、身份/权威关系摘要或更新时间；这些事实
 * 属于事件溯源的持久化封装或快照。`authorityDigest` 让纯 Decider 能验证新任务绑定
 * publication 时冻结的 Authority；`targetTasks` 只保存调度前真正需要的最小摘要，
 * 完整 TaskPackage、Delivery Envelope、Delivery Outcome、Delivery Rearm、TargetResult
 * 与 Controller Review Decision 仍属于事件数据；状态只保存当前 Delivery（含围栏与
 * 结局摘要）、Result（含 wake-controller 回调的当前代际）和 Review 的最小摘要，工作声明
 * 本身在内核的共享协调根。测试合同在 test 任务包里；已经
 * 观察到产品缺陷的旧Test Target继续作为历史代际保留自己的attempt、Result与
 * Decision；合同被换掉的旧Test Target（1.4.11 B4）同样作为历史代际保留。`managedEvidence`只在首个Evidence
 * Event后出现，且只保存Manifest与payload 的精确selector；完整Manifest仍由Event拥有。`pendingTestRetest`只记录
 * 尚待创建的一代复测——产品缺陷修复之后的，或使用者选了换合同之后的——不复制完整Authorization、回答或事件
 * 历史。Pod归属记录在Demand身份 （identity.podId）里，不在聚合状态里。
 *
 * 聚合按关注点分在六个模块里（open-items L5，gate-log §13.255）：形状与错误（model，本模块）、准入与归一
 * （wire）、投递（delivery）、结果（result）、评审（review）、Demand 自己的转移（lifecycle）。依赖只有一个
 * 方向——model ← wire ← 其余四个。没有总入口：每个名字从声明它的模块导入（1.4.5 主题 D 批 1）。
 */
export const DEMAND_AGGREGATE_STATE_ARTIFACT_KIND = "wakeflow-demand-aggregate-state";
export const DEMAND_AGGREGATE_STATE_SCHEMA_VERSION = 1;
/** 当前投递是 `deliveryId` 的那个目标；没有或不止一个都是 null，由调用方说出自己的 `not-found`。 */
export function deliveryBearingTargetOf(state, deliveryId) {
    const candidates = state.targetTasks.filter((entry) => entry.phase !== "planned" &&
        entry.phase !== "superseded" &&
        entry.currentDelivery.deliveryId === deliveryId);
    return candidates.length === 1 ? (candidates[0] ?? null) : null;
}
/** 谱系是非空元组，最后一项必然存在；`Array.prototype.at` 不做元组推断，所以在这里收窄一次。 */
export function lastTestAttempt(lineage) {
    return lineage[lineage.length - 1] ?? lineage[0];
}
/** 当前测试代际的 test 目标：排除续接前留下的历史 test 目标。 */
export function currentTestTargetsOf(state) {
    const historical = state.continuation?.historicalTestTargetIds ?? [];
    return state.targetTasks.filter((target) => target.workType === "test" && !historical.includes(target.targetTaskId));
}
/**
 * 实现规划仍被接纳：没有待消费的复测，当前测试代际里也没有 test 目标——测试一旦开始，这一代不再接受新的实现包。
 * 聚合的规划转换与 Controller 路由的规划缺口读这同一条（tasking 的准入另按目标逐条点名同样的两件事）。
 */
export function implementationPlanningAdmitted(state) {
    return state.pendingTestRetest === undefined && currentTestTargetsOf(state).length === 0;
}
/**
 * Demand 当前的目标：没有被替换的实现目标，加上当前测试代际里没有收尾的 test 目标（产品缺陷修复或合同替换收掉的
 * 代际不算，`isClosedTestGenerationPhase`）。验收覆盖（只数其中已接受的）、required-evidence 门与完成的转换
 * 读的是这同一份：后来的记录替换掉的包不再算数（1.4.11 B7b）。
 */
export function currentTargetsOf(state) {
    return Object.freeze([
        ...state.targetTasks.filter((target) => target.workType !== "test" && target.phase !== "superseded"),
        ...currentTestTargetsOf(state).filter((target) => !isClosedTestGenerationPhase(target.phase)),
    ]);
}
class DemandAggregateStateError extends ModuleError {
    static code = "wakeflow-demand-aggregate-state";
}
export const fail = failWith(DemandAggregateStateError);
