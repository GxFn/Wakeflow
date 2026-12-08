import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import { WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES } from "../../../src/contracts/vocabulary/wakeflow-target-phases.js";
import { implementationTargetListedWhileAwaitingDecision } from "../../../src/governance/controller/demand-controller-route.js";

/**
 * 级别 0（纯逻辑）：升级等回答时哪些实现目标阶段列在路由里（1.4.12 批 N2，裁决第 3 项 d；评审 M1）。每个阶段一行，
 * 注明列出时路由点名的调用与它在等回答时的答案（逐条对过聚合与切片，能力级的走法在
 * `demand-controller-route-escalation.test.ts`）。阶段表多一个或少一个阶段、路由多排除或少排除一个阶段，这里都失败。
 * 等回答的那次升级的来源目标在哪个阶段都不列（旧的 rework 刹车把它留在 `rework-requested`）；路由传进来的是不是
 * 这个来源，钉在 `demand-controller-route.test.ts` 的旧来源一行。
 */

type Phase = keyof typeof WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES;

const LISTED_WHILE_AWAITING_DECISION = {
  planned: true, // 准备投递：接纳；依赖被升级目标的另带 dependency-pending
  "delivery-prepared": true, // 记结局：接纳
  "host-effect-accepted": true, // 导入（归窗口）：接纳
  "host-effect-indeterminate": true, // 导入，或再记一次结局：接纳
  "host-effect-rejected": true, // rearm，用尽之后准备新信封：接纳
  "result-reported": true, // 第一次评审：accept、rework、blocked 接纳；escalate 被拒（decision-rejected），检查不提供
  accepted: false, // 没有前沿
  "product-defect-rework-requested": true, // 准备修复投递：接纳
  "rework-requested": true, // 准备返工投递：接纳
  escalated: true, // 此前回答过的升级目标：带 decision-recorded 的再决定接纳；等回答的来源按标识不列
  "review-blocked": true, // 带 condition-cleared 的再决定：接纳
  superseded: false, // 没有前沿
} satisfies Record<Phase, boolean>;

test("升级等回答时列出的实现目标阶段钉在阶段表上：只有没有前沿的阶段不列；等回答的升级的来源目标在哪个阶段都不列", () => {
  deepEqual(
    Object.keys(WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES).sort(),
    Object.keys(LISTED_WHILE_AWAITING_DECISION).sort(),
  );
  for (const [phase, rule] of Object.entries(WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES) as [
    Phase,
    (typeof WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES)[Phase],
  ][]) {
    const listed = implementationTargetListedWhileAwaitingDecision(
      { targetTaskId: "other", phase },
      "escalated",
    );
    equal(listed, LISTED_WHILE_AWAITING_DECISION[phase], phase);
    // 列出的阶段恰好是有前沿的阶段。
    equal(listed, rule.frontier !== null, phase);
    equal(
      implementationTargetListedWhileAwaitingDecision(
        { targetTaskId: "escalated", phase },
        "escalated",
      ),
      false,
      phase,
    );
  }
});
