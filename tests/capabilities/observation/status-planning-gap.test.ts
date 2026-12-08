import { deepEqual, equal } from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  deliverFixtureTarget,
  prepareFixtureDelivery,
  recordFixtureDeliveryOutcome,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import { implementationReviewJudgmentWire } from "../../governance/review/controller-implementation-review-decision.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
  decideFixtureImplementation,
  fixtureImplementationDecisionRequest,
  importFixtureImplementationResult,
  inspectFixtureReview,
  recordFixtureEvidence,
  registerFixtureControllerWindow,
} from "../../governance/review/controller-implementation-review-decision-service.fixture.js";
import { PLANNING_POD_ID } from "../../governance/tasking/target-task-planning-service.fixture.js";

/**
 * 级别 2（能力）：一个验收条目没有被锚到（夹具的需求有 ac-1、ac-2，缺省的包只锚 ac-1）时，经规划、投递、导入、
 * 评审与状态工具的登记运行走一遍各个状态，看每次调用的结果与 `wakeflow_status` 给出的 `next`（1.4.12 批 N1 复审 M1）。
 * 规划缺口在实现规划仍被接纳的每个状态里都列出、带 `uncovered`；`next` 只在没有目标前沿可取时才选它：目标还开着时
 * 在它的仓库里规划会被拒（`lineage-replacement-required`），或只能取代一个只差做完的目标。所以窗口在做时 `next` 等
 * 窗口，搁置的评审照旧让 Demand 停住，接受之后 `next` 才是规划（不再是完成）。两个仓库时也一样：别的仓库里规划是
 * 接纳的，缺口却说不出属于哪个仓库。
 * 选择规则的表在 `tests/kernel/next-projection.test.ts`。
 */

useDisposableDurability();

const GAP_AC_2 = Object.freeze({
  scope: "demand",
  kind: "implementation-task-planning",
  owner: "target-task-planning",
  uncovered: ["ac-2"],
});

interface NextShape {
  readonly frontier: string | null;
  readonly owner: string;
  readonly suggestedTool: string | null;
  readonly blockers: readonly string[];
  readonly subject?: { readonly targetTaskId?: string };
}

interface StatusShape {
  readonly next: NextShape;
  readonly route: {
    readonly disposition: string;
    readonly frontiers: readonly Readonly<Record<string, unknown>>[];
  } | null;
}

/** 状态工具的结果（接纳之后是无原型对象，转成普通值再比）。 */
async function statusOf(
  fixture: Readonly<{ workspacePath: string; demandId: string }>,
): Promise<StatusShape> {
  const result = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: fixture.workspacePath,
    demandId: fixture.demandId,
  });
  return JSON.parse(JSON.stringify(result)) as StatusShape;
}

/** 前沿种类，目标的前沿后缀 `@target`。 */
function kinds(status: StatusShape): readonly string[] {
  return (status.route?.frontiers ?? []).map((frontier) =>
    frontier.scope === "target" ? `${String(frontier.kind)}@target` : String(frontier.kind),
  );
}

/** `next` 的四个字段与它的目标（没有目标时 undefined）。 */
function nextOf(next: NextShape) {
  return {
    frontier: next.frontier,
    owner: next.owner,
    suggestedTool: next.suggestedTool,
    blockers: next.blockers,
    target: next.subject?.targetTaskId,
  };
}

test("一个仓库：规划之后 next 是准备投递；窗口在做时 next 是导入（归目标）；导入之后 next 是评审；缺口一直列着", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const planned = await statusOf(fixture);
    deepEqual(kinds(planned), [
      "implementation-delivery-planning@target",
      "implementation-task-planning",
    ]);
    deepEqual(planned.route?.frontiers[1], GAP_AC_2);
    deepEqual(nextOf(planned.next), {
      frontier: "implementation-delivery-planning",
      owner: "controller",
      suggestedTool: "wakeflow_prepare_delivery",
      blockers: [],
      target: fixture.targetTaskId,
    });

    await registerFixtureControllerWindow(fixture);
    const delivered = await deliverFixtureTarget(fixture);
    const toImport = {
      frontier: "implementation-target-result-import",
      owner: "target",
      suggestedTool: "wakeflow_import_target_result",
      blockers: [],
      target: fixture.targetTaskId,
    };
    deepEqual(nextOf(delivered.recorded.next), toImport);
    const atWindow = await statusOf(fixture);
    deepEqual(nextOf(atWindow.next), toImport);
    deepEqual(kinds(atWindow), [
      "implementation-target-result-import@target",
      "implementation-task-planning",
    ]);
    deepEqual(atWindow.route?.frontiers[1], GAP_AC_2);
    equal(atWindow.route?.disposition, "work-available");

    const evidence = await recordFixtureEvidence(fixture);
    const imported = await importFixtureImplementationResult(fixture, delivered, { evidence });
    const toReview = {
      frontier: "implementation-result-review",
      owner: "controller",
      suggestedTool: "wakeflow_record_implementation_review_decision",
      blockers: [],
      target: fixture.targetTaskId,
    };
    deepEqual(nextOf(imported.next), toReview);
    const reviewing = await statusOf(fixture);
    deepEqual(nextOf(reviewing.next), toReview);
    deepEqual(reviewing.route?.frontiers[1], GAP_AC_2);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("一个仓库：结局不确定（没有落地记录）时 next 仍是导入，落地阻塞项留在结果的 next 里；缺口列着", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    const prepared = await prepareFixtureDelivery(fixture);
    const recorded = await recordFixtureDeliveryOutcome(fixture, prepared);
    equal(recorded.outcome.disposition, "indeterminate");
    deepEqual(nextOf(recorded.next), {
      frontier: "implementation-target-result-import",
      owner: "target",
      suggestedTool: "wakeflow_import_target_result",
      blockers: ["landing-evidence-missing"],
      target: fixture.targetTaskId,
    });
    const status = await statusOf(fixture);
    equal(status.next.frontier, "implementation-target-result-import");
    equal(status.next.owner, "target");
    deepEqual(status.route?.frontiers[1], GAP_AC_2);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("一个仓库：搁置着等使用者时处置是 blocked、下一步归使用者；不写 waitingOn 再搁置时归 Controller、仍是 blocked；接受之后 next 是规划没锚到的 ac-2，不是完成；缺口一直列着", async () => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture();
  try {
    const parked = await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "gap-walk-parked-user",
        waitingOn: { party: "user", question: "Keep the old default?" },
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:16:00.000Z"),
        uuidFactory: () => "3d3d3d3d-3d3d-4d3d-8d3d-3d3d3d3d3d3d",
      },
    );
    const waitingOnUser = {
      frontier: "implementation-review-blocked",
      owner: "user",
      suggestedTool: null,
      blockers: ["external-condition"],
      target: fixture.targetTaskId,
    };
    deepEqual(nextOf(parked.next), waitingOnUser);
    const parkedStatus = await statusOf(fixture);
    deepEqual(nextOf(parkedStatus.next), waitingOnUser);
    equal(parkedStatus.route?.disposition, "blocked");
    deepEqual(kinds(parkedStatus), [
      "implementation-review-blocked@target",
      "implementation-task-planning",
    ]);
    deepEqual(parkedStatus.route?.frontiers[1], GAP_AC_2);

    // 再搁置，不写 waitingOn（再搁置不必带回答）：与 1.4.8 之前一样归 Controller。
    const waiting = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => parseUtcInstant("2026-08-29T12:17:00.000Z"),
    });
    const reparked = await decideFixtureImplementation(
      fixture,
      {
        ...implementationReviewJudgmentWire("blocked"),
        idempotencyKey: "gap-walk-parked-plain",
        expectedStreamRevision: parked.event.streamRevision,
        reviewUnitDigest: waiting.reviewUnit.reviewUnitDigest,
        resumption: {
          previousDecisionId: parked.decision.targetReviewDecisionId,
          basis: { kind: "condition-cleared" },
          summary: "The user answered; another condition is still open.",
        },
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:18:00.000Z"),
        uuidFactory: () => "3e3e3e3e-3e3e-4e3e-8e3e-3e3e3e3e3e3e",
      },
    );
    const plainPark = {
      frontier: "implementation-review-blocked",
      owner: "controller",
      suggestedTool: null,
      blockers: ["external-condition"],
      target: fixture.targetTaskId,
    };
    deepEqual(nextOf(reparked.next), plainPark);
    const reparkedStatus = await statusOf(fixture);
    deepEqual(nextOf(reparkedStatus.next), plainPark);
    equal(reparkedStatus.route?.disposition, "blocked");
    deepEqual(reparkedStatus.route?.frontiers[1], GAP_AC_2);

    // 条件解除后接受：目标都已接受，next 才是缺口规划（1.4.12 批 N1 的收获）。
    const resumed = await inspectFixtureReview(fixture, fixture.targetTaskId, {
      clock: () => parseUtcInstant("2026-08-29T12:19:00.000Z"),
    });
    const accepted = await decideFixtureImplementation(
      fixture,
      {
        ...fixtureImplementationDecisionRequest(
          fixture,
          resumed,
          reparked.event.streamRevision,
          "accept",
          "gap-walk-accept",
        ),
        resumption: {
          previousDecisionId: reparked.decision.targetReviewDecisionId,
          basis: { kind: "condition-cleared" },
          summary: "The condition cleared.",
        },
      },
      {
        clock: () => parseUtcInstant("2026-08-29T12:20:00.000Z"),
        uuidFactory: () => "3f3f3f3f-3f3f-4f3f-8f3f-3f3f3f3f3f3f",
      },
    );
    const toPlanning = {
      frontier: "implementation-task-planning",
      owner: "controller",
      suggestedTool: "wakeflow_plan_target_task",
      blockers: [],
      target: undefined,
    };
    deepEqual(nextOf(accepted.next), toPlanning);
    const acceptedStatus = await statusOf(fixture);
    deepEqual(nextOf(acceptedStatus.next), toPlanning);
    equal(acceptedStatus.route?.disposition, "work-available");
    deepEqual(acceptedStatus.route?.frontiers, [GAP_AC_2]);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});

test("两个仓库、第一个仓库的目标在窗口里：next 是导入（归目标），缺口带 ac-2 列着、不被选中", async () => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    // 加第二个产品仓库与它的窗口（同一个 pod）：缺口照样说不出 ac-2 属于哪一个仓库。
    const configPath = path.join(fixture.workspacePath, "wakeflow.config.json");
    const config = JSON.parse(readFileSync(configPath, "utf8"));
    mkdirSync(path.join(fixture.fixtureRoot, "ProductB"), { recursive: true, mode: 0o755 });
    config.topology.repositories.push({
      repositoryId: "repository_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      path: "../ProductB",
      displayName: "Product B",
      instructionManagement: "owner-managed",
    });
    config.topology.windows.push({
      windowId: "window_dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      podId: PLANNING_POD_ID,
      role: "product",
      displayName: "Product B",
      root: { kind: "repository", repositoryId: "repository_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb" },
    });
    writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`, { mode: 0o644 });

    const delivered = await deliverFixtureTarget(fixture);
    const toImport = {
      frontier: "implementation-target-result-import",
      owner: "target",
      suggestedTool: "wakeflow_import_target_result",
      blockers: [],
      target: fixture.targetTaskId,
    };
    deepEqual(nextOf(delivered.recorded.next), toImport);
    const status = await statusOf(fixture);
    deepEqual(nextOf(status.next), toImport);
    deepEqual(kinds(status), [
      "implementation-target-result-import@target",
      "implementation-task-planning",
    ]);
    deepEqual(status.route?.frontiers[1], GAP_AC_2);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});
