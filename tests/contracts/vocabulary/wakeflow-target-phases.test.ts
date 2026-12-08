import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  derivePrepareBlockers,
  deriveRearmBlockers,
} from "../../../src/capabilities/delivery/decide.js";
import {
  isClosedTestGenerationPhase,
  TEST_CONTRACT_DECISION_OPTIONS,
  TEST_CONTRACT_KEEP_OPTION,
  TEST_CONTRACT_REPLACEMENT_OPTION,
  WAKEFLOW_CLOSED_TEST_GENERATION_PHASES,
  WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES,
  WAKEFLOW_IMPLEMENTATION_TARGET_PHASES,
  WAKEFLOW_TEST_TARGET_PHASE_RULES,
  WAKEFLOW_TEST_TARGET_PHASES,
  type WakeflowImplementationTargetPhase,
  type WakeflowTestPostAcceptanceStage,
  type WakeflowTestTargetPhase,
  wakeflowRearmablePhase,
  wakeflowTargetPhaseAdmission,
} from "../../../src/contracts/vocabulary/wakeflow-target-phases.js";
import {
  type DemandControllerImplementationTargetPhase,
  type DemandControllerPostAcceptanceStageStatus,
  resolveDemandControllerImplementationFrontierDescriptor,
} from "../../../src/governance/controller/demand-controller-route.js";
import { DELIVERY_REARM_LIMIT } from "../../../src/governance/delivery/delivery-rearm.js";
import type { DemandTargetTaskState } from "../../../src/governance/demand/model/demand-aggregate-state-model.js";

type AggregateImplementationPhase = Exclude<
  DemandTargetTaskState,
  { readonly workType: "test" }
>["phase"];
type AggregateTestPhase = Extract<DemandTargetTaskState, { readonly workType: "test" }>["phase"];

/**
 * 类型层面的同一性（open-items L1）：阶段表的两个联合必须与聚合的阶段联合、Route 的实现阶段联合逐字相等，
 * 测试侧的 stage 名必须是 Post-Acceptance 的 stage status；多一个或少一个阶段都在这里编译失败。
 */
const PHASE_TYPE_COVERAGE = {
  implementationMatchesAggregate: true,
  implementationMatchesRoute: true,
  testMatchesAggregate: true,
  stagesArePostAcceptanceStatuses: true,
} as const satisfies Readonly<{
  readonly implementationMatchesAggregate: [
    Exclude<AggregateImplementationPhase, WakeflowImplementationTargetPhase>,
    Exclude<WakeflowImplementationTargetPhase, AggregateImplementationPhase>,
  ] extends [never, never]
    ? true
    : false;
  readonly implementationMatchesRoute: [
    Exclude<DemandControllerImplementationTargetPhase, WakeflowImplementationTargetPhase>,
    Exclude<WakeflowImplementationTargetPhase, DemandControllerImplementationTargetPhase>,
  ] extends [never, never]
    ? true
    : false;
  readonly testMatchesAggregate: [
    Exclude<AggregateTestPhase, WakeflowTestTargetPhase>,
    Exclude<WakeflowTestTargetPhase, AggregateTestPhase>,
  ] extends [never, never]
    ? true
    : false;
  readonly stagesArePostAcceptanceStatuses: Exclude<
    WakeflowTestPostAcceptanceStage,
    DemandControllerPostAcceptanceStageStatus
  > extends never
    ? true
    : false;
}>;

test("Target 阶段表与聚合、Route 的阶段联合同一，每个阶段恰有一条规则（L1）", () => {
  deepEqual(PHASE_TYPE_COVERAGE, {
    implementationMatchesAggregate: true,
    implementationMatchesRoute: true,
    testMatchesAggregate: true,
    stagesArePostAcceptanceStatuses: true,
  });
  deepEqual(
    [...Object.keys(WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES)].sort(),
    [...WAKEFLOW_IMPLEMENTATION_TARGET_PHASES].sort(),
  );
  deepEqual(
    [...Object.keys(WAKEFLOW_TEST_TARGET_PHASE_RULES)].sort(),
    [...WAKEFLOW_TEST_TARGET_PHASES].sort(),
  );
  equal(Object.isFrozen(WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES), true);
  equal(Object.isFrozen(WAKEFLOW_TEST_TARGET_PHASE_RULES), true);
  // 原型键不是阶段。
  equal(wakeflowTargetPhaseAdmission("implementation", "constructor"), null);
  equal(wakeflowTargetPhaseAdmission("test", "__proto__"), null);
  equal(wakeflowTargetPhaseAdmission("implementation", "test-delivery-prepared"), null);
});

test("Route 的实现前沿与 decide 的准备 / rearm 许可都从同一张表派生，而不是各自编码（L1）", () => {
  for (const phase of WAKEFLOW_IMPLEMENTATION_TARGET_PHASES) {
    const rule = WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES[phase];
    const descriptor = resolveDemandControllerImplementationFrontierDescriptor(phase);
    deepEqual(descriptor, rule.frontier === null ? null : { scope: "target", ...rule.frontier });
    if (descriptor !== null) equal(Object.isFrozen(descriptor), true);
    checkAdmission("implementation", phase, rule);
  }
  for (const phase of WAKEFLOW_TEST_TARGET_PHASES) {
    checkAdmission("test", phase, WAKEFLOW_TEST_TARGET_PHASE_RULES[phase]);
  }
  // 另一种工作类型的阶段在这边不是阶段：实现阶段不能当测试目标准备，反之亦然。
  deepEqual(derivePrepareBlockers({ workType: "test", phase: "rework-requested", generation: 1 }), [
    "target-phase:rework-requested",
  ]);
  deepEqual(
    derivePrepareBlockers({
      workType: "implementation",
      phase: "test-another-attempt-requested",
      generation: 1,
    }),
    ["target-phase:test-another-attempt-requested"],
  );
  equal(wakeflowRearmablePhase("delivery-prepared"), false);
  equal(wakeflowRearmablePhase("nonsense"), false);
});

test("聚合的 rearm 守卫与 Post-Acceptance 的 stage 也从这张表派生（L1，1.3.0 批 8）", () => {
  // rearm 守卫用 `wakeflowRearmablePhase` 收窄目标状态：它认的阶段恰是表里 rearm 为 true 的那些。
  const rearmable = [
    ...WAKEFLOW_IMPLEMENTATION_TARGET_PHASES.filter(
      (phase) => WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES[phase].rearm,
    ),
    ...WAKEFLOW_TEST_TARGET_PHASES.filter((phase) => WAKEFLOW_TEST_TARGET_PHASE_RULES[phase].rearm),
  ];
  deepEqual(rearmable, ["host-effect-rejected", "test-host-effect-rejected"]);
  for (const phase of [...WAKEFLOW_IMPLEMENTATION_TARGET_PHASES, ...WAKEFLOW_TEST_TARGET_PHASES]) {
    equal(wakeflowRearmablePhase(phase), (rearmable as readonly string[]).includes(phase), phase);
  }
  // 类型层面：表里某个阶段的 stage 是字面量，Post-Acceptance 的分支直接取它；这里钉住取到的就是那个值。
  const stage: "test-delivery-planning" = WAKEFLOW_TEST_TARGET_PHASE_RULES.planned.stage;
  equal(stage, "test-delivery-planning");
  const rearmStage: "test-delivery-rearm-planning" =
    WAKEFLOW_TEST_TARGET_PHASE_RULES["test-host-effect-rejected"].stage;
  equal(rearmStage, "test-delivery-rearm-planning");
  // 没有未终结 stage 的阶段恰是收尾的一代（1.4.11 B4：产品缺陷与合同被换掉），与收尾判定是同一张表。
  deepEqual(
    WAKEFLOW_TEST_TARGET_PHASES.filter(
      (phase) => WAKEFLOW_TEST_TARGET_PHASE_RULES[phase].stage === null,
    ),
    [...WAKEFLOW_CLOSED_TEST_GENERATION_PHASES],
  );
});

test("收尾的一代与合同替换的两个记号（1.4.11 B4）", () => {
  deepEqual(
    [...WAKEFLOW_CLOSED_TEST_GENERATION_PHASES],
    ["test-product-defect", "test-contract-replaced"],
  );
  for (const phase of WAKEFLOW_TEST_TARGET_PHASES) {
    equal(
      isClosedTestGenerationPhase(phase),
      phase === "test-product-defect" || phase === "test-contract-replaced",
      phase,
    );
  }
  equal(isClosedTestGenerationPhase("superseded"), false);
  // 步骤写错的升级等回答时与需要决策的升级同一个 stage；照旧之后回到评审。
  equal(WAKEFLOW_TEST_TARGET_PHASE_RULES["test-harness-defect"].stage, "test-review-escalated");
  deepEqual(
    [...TEST_CONTRACT_DECISION_OPTIONS],
    [TEST_CONTRACT_REPLACEMENT_OPTION, TEST_CONTRACT_KEEP_OPTION],
  );
  deepEqual(
    [TEST_CONTRACT_REPLACEMENT_OPTION, TEST_CONTRACT_KEEP_OPTION],
    ["replace-test-contract", "keep-test-contract"],
  );
});

function checkAdmission(
  workType: "implementation" | "test",
  phase: string,
  rule: Readonly<{
    readonly prepare: "yes" | "after-rearm-exhausted" | "after-binding-replaced" | "no";
    readonly rearm: boolean;
  }>,
): void {
  const fresh = derivePrepareBlockers({ workType, phase, generation: null });
  const withinLimit = derivePrepareBlockers({ workType, phase, generation: 1 });
  const exhausted = derivePrepareBlockers({
    workType,
    phase,
    generation: DELIVERY_REARM_LIMIT + 1,
  });
  switch (rule.prepare) {
    case "yes":
      deepEqual([fresh, withinLimit, exhausted], [[], [], []], `${workType}/${phase}`);
      break;
    case "after-rearm-exhausted":
      deepEqual(fresh, [], `${workType}/${phase} without a generation`);
      deepEqual(withinLimit, ["rearm-available:1"], `${workType}/${phase} within the limit`);
      deepEqual(exhausted, [], `${workType}/${phase} after the limit`);
      break;
    case "after-binding-replaced":
      deepEqual(
        [fresh, withinLimit, exhausted],
        [[`target-phase:${phase}`], [`target-phase:${phase}`], [`target-phase:${phase}`]],
        `${workType}/${phase} on the same binding`,
      );
      deepEqual(
        derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: true }),
        [],
        `${workType}/${phase} after the window was bound anew`,
      );
      break;
    case "no":
      deepEqual(
        [fresh, withinLimit, exhausted],
        [[`target-phase:${phase}`], [`target-phase:${phase}`], [`target-phase:${phase}`]],
        `${workType}/${phase}`,
      );
      deepEqual(
        derivePrepareBlockers({ workType, phase, generation: 1, bindingReplaced: true }),
        [`target-phase:${phase}`],
        `${workType}/${phase} after the window was bound anew`,
      );
      break;
  }
  const rearm = deriveRearmBlockers({ phase, generation: 1 });
  deepEqual(rearm, rule.rearm ? [] : [`target-phase:${phase}`], `${workType}/${phase} rearm`);
  equal(wakeflowRearmablePhase(phase), rule.rearm);
}
