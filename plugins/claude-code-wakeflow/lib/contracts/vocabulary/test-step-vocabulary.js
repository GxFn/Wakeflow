/**
 * Wakeflow Contracts / Vocabulary：测试逐步记录的判定与失败分类词汇（ADR-0012 D4）。
 *
 * 判定由 Test 窗口逐步给出，整体判定由 Wakeflow 派生；失败分类决定机器路由：
 * product-defect 走授权返工，harness-defect、flaky、missing-evidence 再来一次，
 * environment 进入 blocked，out-of-scope 只记录，needs-decision 升级给用户。
 * 步骤本身写错、同一步改正后再跑也过不了时（1.4.11 B4），Test 判为 harness-defect 或 needs-decision 的未通过步骤
 * 可以经 `escalate{harness-defect}` 点名交给使用者，使用者选了换合同才授权一份替换合同。
 */
export const TEST_STEP_VERDICTS = Object.freeze([
    "pass",
    "fail",
    "blocked",
    "cannot-conclude",
]);
export const TEST_FAILURE_CLASSIFICATIONS = Object.freeze([
    "product-defect",
    "harness-defect",
    "environment",
    "flaky",
    "missing-evidence",
    "out-of-scope",
    "needs-decision",
]);
export const TEST_FAILURE_OWNERS = Object.freeze([
    "implementation",
    "test",
    "environment",
    "user",
]);
/** 允许 Test 任务再来一次的分类；其余分类各有自己的出口。 */
export const RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS = Object.freeze(["harness-defect", "flaky", "missing-evidence"]);
/** 测试合同里一步的标识：`ts-1` 到 `ts-99`，按编号排序。 */
export const TEST_STEP_ID_PATTERN = /^ts-[1-9][0-9]?$/u;
