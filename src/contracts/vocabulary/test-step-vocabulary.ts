/**
 * Wakeflow Contracts / Vocabulary：测试逐步记录的判定与失败分类词汇（ADR-0012 D4）。
 *
 * 判定由 Test 窗口逐步给出，整体判定由 Wakeflow 派生；失败分类决定机器路由：
 * product-defect 走授权返工，harness-defect、flaky、missing-evidence 再来一次，
 * environment 进入 blocked，out-of-scope 只记录，needs-decision 升级给用户。
 * 步骤本身写错、同一步改正后再跑也过不了时（1.4.11 B4），再跑定不下来的未通过步骤（见
 * `isContractReplacementNameable`）可以经 `escalate{harness-defect}` 点名交给使用者，使用者选了换合同才授权一份
 * 替换合同。
 */

export const TEST_STEP_VERDICTS = Object.freeze([
  "pass",
  "fail",
  "blocked",
  "cannot-conclude",
] as const);

export type TestStepVerdict = (typeof TEST_STEP_VERDICTS)[number];

export const TEST_FAILURE_CLASSIFICATIONS = Object.freeze([
  "product-defect",
  "harness-defect",
  "environment",
  "flaky",
  "missing-evidence",
  "out-of-scope",
  "needs-decision",
] as const);

export type TestFailureClassification = (typeof TEST_FAILURE_CLASSIFICATIONS)[number];

export const TEST_FAILURE_OWNERS = Object.freeze([
  "implementation",
  "test",
  "environment",
  "user",
] as const);

export type TestFailureOwner = (typeof TEST_FAILURE_OWNERS)[number];

/** 允许 Test 任务再来一次的分类；其余分类各有自己的出口。 */
export const RERUNNABLE_TEST_FAILURE_CLASSIFICATIONS: readonly TestFailureClassification[] =
  Object.freeze(["harness-defect", "flaky", "missing-evidence"]);

/**
 * 一个未通过的步骤能不能在 `escalate{harness-defect}` 里点名、交给使用者换合同：Test 判为步骤本身错了
 * （harness-defect）、要使用者决定（needs-decision）或超出合同范围（out-of-scope）的（1.4.11 B4，out-of-scope 自
 * B7b），以及 flaky——只在它拒了重跑的那一次，即上一次尝试里同一步也判为 flaky（B7b）。这几种都再跑不出结论。
 * 评审切片记录时与事件流审计读的是这同一条规则。
 */
export function isContractReplacementNameable(
  classification: TestFailureClassification | undefined,
  flakyInPreviousAttempt: boolean,
): boolean {
  if (classification === "flaky") return flakyInPreviousAttempt;
  return (
    classification === "harness-defect" ||
    classification === "needs-decision" ||
    classification === "out-of-scope"
  );
}

/** 测试合同里一步的标识：`ts-1` 到 `ts-99`，按编号排序。 */
export const TEST_STEP_ID_PATTERN = /^ts-[1-9][0-9]?$/u;

/**
 * 一份测试合同至多这么多步（规划请求与任务包 Schema 的 `steps.maxItems` 是同一个数，有测试钉住）。合同对每条验收
 * 标准恰好一步、并入的 supplement 包的标准也算，所以真实环境测试的 Demand 至多这么多条验收标准（1.4.11）。
 */
export const TEST_CONTRACT_STEP_MAXIMUM = 20;

/**
 * 真实环境测试的验收标准超过合同的步骤上限时的阻塞项，两个数都点名：需求包发布的预览与 supplement 包并入 Demand
 * 的续接给的是同一个。超了的包发布、认领、实现都走得通，到测试规划才发现永远规划不了——这里在最早的地方挡住。
 */
export function realEnvironmentCriteriaBlockers(criteria: number): readonly string[] {
  return criteria > TEST_CONTRACT_STEP_MAXIMUM
    ? Object.freeze([
        `real-environment-criteria-exceeded:${criteria}:${TEST_CONTRACT_STEP_MAXIMUM}`,
      ])
    : Object.freeze([]);
}
