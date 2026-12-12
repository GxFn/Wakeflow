import { deepEqual, equal } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

import { COMPLETE_DEMAND_TOOL, CREATE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { POD_TOOL } from "../../../src/capabilities/pod/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { LedgerAuthorityStore } from "../../../src/governance/ledger/ledger-authority-store.js";
import type { WakeflowCallerWindow } from "../../../src/kernel/command-shell.js";
import { registerFixtureWindowRoute } from "../../governance/delivery/delivery-workspace.fixture.js";
import { placePendingClaimState } from "../../governance/demand/requirement-board.fixture.js";
import { publishFixtureRequirement } from "../../governance/ledger/requirement-package.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import {
  PLANNING_POD_ID,
  PLANNING_REQUIREMENT_ID,
} from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { DISPOSABLE_ROOT_OPTIONS } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：status 给 pending 的 supplement 包它要并入的已归档 Demand 的 pod（1.4.12 批 E3a，ADR-0010 D3）。
 * 主 pod 的 Demand 完成归档、看板上一份补充它的 supplement 包、主 pod 又被第二个 Demand 占着，pod 工具另开了一个
 * worktree pod。那个 pod 认出的 Controller 问 status：supplement 的并入是主 pod 的事，照列而不作它的头；主 pod 的
 * Controller 与认不出的调用者得到的头与不带调用者时相同。包的 pod 只来自归档清单，所以这一条钉住的是从归档域到
 * 看板条目的那一段接线，纯判定的测试够不着它。
 */

const CLOCK = parseUtcInstant("2026-09-18T09:00:00.000Z");
const SUPPLEMENT_ID = parseWakeflowDurableIdOfKind(
  "requirement_77777777-7777-4777-8777-777777777777",
  "requirement",
);
const SECOND_ID = parseWakeflowDurableIdOfKind(
  "requirement_66666666-6666-4666-8666-666666666666",
  "requirement",
);
/** 最小配置里主 pod 的 Controller 窗口。 */
const MAIN_CONTROLLER = "window_55555555-5555-4555-8555-555555555555";

/** 经公共的 pod 工具开一个 worktree pod，返回它与它的 Controller 窗口。 */
async function openFeaturePod(root: string) {
  const intent = { kind: "create", name: "feature", idempotencyKey: "caller-pod-supplement" };
  const preview = await POD_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, mode: "preview", intent });
  if (preview.kind !== "WakeflowPodPreview" || preview.planDigest === null) {
    throw new Error(`Expected a ready pod plan: ${JSON.stringify(preview).slice(0, 600)}`);
  }
  const created = await POD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    intent,
    planDigest: preview.planDigest,
  });
  const controller =
    created.kind === "WakeflowPodMutation"
      ? created.windows.find((window) => window.role === "controller")
      : undefined;
  if (created.kind !== "WakeflowPodMutation" || created.pod === null || controller === undefined) {
    throw new Error("Expected a created pod.");
  }
  return { podId: created.pod.podId, controller: controller.windowId };
}

test("pending 的 supplement 包属于它要并入的已归档 Demand 的 pod：别的 pod 认出的 Controller 的头不是并入，主 pod 的 Controller 与认不出的调用者照旧", async (t) => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  const root = fixture.workspacePath;
  const completed = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    demandId: fixture.demandId,
  });
  equal(completed.kind, "WakeflowDemandCompletionMutation");
  // 主 pod 的 Design 与 Test 窗口也登记上：未登记窗口的登记动作对谁都作头，会把要看的头盖住。
  for (const [index, windowId] of [
    "window_66666666-6666-4666-8666-666666666666",
    "window_77777777-7777-4777-8777-777777777777",
  ].entries()) {
    await registerFixtureWindowRoute(fixture, windowId, {
      value: `codex-host-thread:caller-pod-${index}`,
      uuid: `a${index}a${index}a${index}a${index}-a${index}a${index}-4a${index}a-8a${index}a-a${index}a${index}a${index}a${index}a${index}a${index}`,
      observedAt: parseUtcInstant(`2026-09-18T08:5${index}:00.000Z`),
      registeredAt: parseUtcInstant(`2026-09-18T08:5${index}:30.000Z`),
    });
  }

  const ledgerRoot = await RootedDirectory.open(
    path.join(fixture.fixtureRoot, "wakeflow-ledger"),
    "$root",
    DISPOSABLE_ROOT_OPTIONS,
  );
  try {
    const store = new LedgerAuthorityStore(ledgerRoot);
    const supplement = await publishFixtureRequirement(store, {
      requirementId: SUPPLEMENT_ID,
      title: "Supplement for the archived Demand",
      demandType: "supplement",
      supplements: PLANNING_REQUIREMENT_ID,
    });
    await placePendingClaimState(fixture.workspaceRoot, supplement);
    const second = await publishFixtureRequirement(store, {
      requirementId: SECOND_ID,
      title: "The main pod's next Demand",
    });
    await placePendingClaimState(fixture.workspaceRoot, second);
  } finally {
    await ledgerRoot.close();
  }
  const request = {
    root,
    requirementId: SECOND_ID,
    demand: {
      title: "Main pod busy",
      goal: "Implement the second requirement.",
      completionDefinition: "The implementation is accepted.",
    },
  };
  const preview = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCreationPreview" || preview.planDigest === null) {
    throw new Error(`Expected a ready Demand plan: ${JSON.stringify(preview).slice(0, 600)}`);
  }
  const created = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (created.kind !== "WakeflowDemandCreationMutation") throw new Error(created.kind);
  const feature = await openFeaturePod(root);

  const status = (caller?: Readonly<WakeflowCallerWindow>) =>
    STATUS_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root },
      { clock: () => CLOCK, ...(caller === undefined ? {} : { caller }) },
    );
  const unrecognised = await status();
  const featureStatus = await status({
    windowId: feature.controller,
    role: "controller",
    podId: feature.podId,
    podPlacement: "worktree",
  });
  const main = await status({
    windowId: MAIN_CONTROLLER,
    role: "controller",
    podId: PLANNING_POD_ID,
    podPlacement: "primary",
  });
  type Status = Awaited<ReturnType<typeof status>>;
  const head = (result: Status) => [result.next.frontier, result.next.suggestedTool];
  const listed = (result: Status) =>
    result.nextActions.map((action) => [action.reason, action.subject]);
  // 刚建出的 worktree pod 四个窗口都没登记：它的登记排在 Demand 前沿之前，是主 pod 的 Controller 的事（1.4.12 E3d，
  // L11 G1；此前不列，头是规划）。
  const registrations = listed(unrecognised).filter(
    ([reason]) => reason === "pod-window-registration",
  );
  equal(registrations.length, 4);
  const both = [
    ...registrations,
    ["implementation-task-planning", created.publication.demandId],
    ["supplement-attach", SUPPLEMENT_ID],
  ];
  deepEqual(head(unrecognised), ["pod-window-registration", "wakeflow_register_window_binding"]);
  deepEqual(head(main), head(unrecognised));
  // 都是主 pod 的事：worktree pod 的 Controller 没有它的一步。包若没有 pod，并入会作它的头。
  deepEqual(head(featureStatus), [null, null]);
  deepEqual([listed(unrecognised), listed(main), listed(featureStatus)], [both, both, both]);
});
