import { deepEqual, equal, ok, partialDeepStrictEqual } from "node:assert/strict";
import { type TestContext, test } from "node:test";

import type {
  MutationResult,
  PreviewResult,
} from "../../src/contracts/generated/entrypoints/wakeflow-quick-demand-result.generated.js";
import { fail } from "../../src/kernel/error.js";
import { judgmentWindow } from "../capabilities/observation/window-judgment-workspace.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  callerWorkspace,
  connectCaller,
  DEMAND_TEXT,
  MAIN_PIDS,
  openPod,
  PIDS,
  POD_PIDS,
  quickApply,
  quickRequest,
} from "./wakeflow-caller-pod.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：快速 Demand 重放只在确认的 pod 里继续（§13.375，E3a）。
 * 发布后、认领前制品被换掉，另一个 Controller 可以从同一块看板认领这个包。
 */
async function cutAfterPublish(t: TestContext, pid: number) {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);

  // 整次应用与发布通过守卫，认领时拒绝。重连后原样重放。
  let guarded = 0;
  const caller = await connectCaller(t, pid, {
    ...workspace.runtime,
    artifact: {
      version: null,
      manifestDigest: null,
      readCurrentManifestDigest: () => null,
      assertUnchanged() {
        guarded += 1;
        if (guarded > 2) fail("precondition-failed", "runtime-artifact-outdated", "$runtime");
      },
    },
  });
  const preview = await caller.call<PreviewResult>(
    "wakeflow_quick_demand",
    quickRequest(workspace),
  );
  equal(preview.status, "ready");
  equal(preview.summary.pod?.name, pid === PIDS.podController ? "feature-x" : undefined);
  const apply = quickApply(workspace, preview.planDigest);
  const cut = await caller.call<MutationResult>("wakeflow_quick_demand", apply);
  equal(cut.stoppedAt, "claim");
  equal(cut.steps[1]?.error?.reason, "runtime-artifact-outdated");
  ok(cut.requirementId);
  const reconnected = await connectCaller(t, pid);
  return {
    workspace,
    requirementId: cut.requirementId,
    replay: () => reconnected.call<MutationResult>("wakeflow_quick_demand", apply),
  };
}

for (const [from, to] of [
  ["feature-x", "main"],
  ["main", "feature-x"],
] as const) {
  test(`${from} 的快速 Demand 重放停在认领，不推进 ${to} 已认领的 Demand`, async (t) => {
    const { workspace, requirementId, replay } = await cutAfterPublish(
      t,
      from === "main" ? PIDS.mainController : PIDS.podController,
    );
    const root = workspace.root;
    const podId = workspace.podIds[to];
    const other = await connectCaller(t, to === "main" ? PIDS.mainController : PIDS.podController);
    const created = await other.call<{ publication: { demandId: string } }>(
      "wakeflow_create_demand",
      {
        root,
        mode: "apply",
        requirementId,
        demand: DEMAND_TEXT,
        ...(to === "main" ? {} : { podId }),
      },
    );
    const demandId = created.publication.demandId;
    const result = await replay();
    equal(result.status, "stopped");
    equal(result.stoppedAt, "claim");
    equal(result.requirementId, requirementId);
    equal(result.targetTaskId, null);
    equal(result.delivery, undefined);
    deepEqual(
      result.steps.map(({ step, status }) => [step, status]),
      [
        ["publish", "current"],
        ["claim", "refused"],
      ],
    );
    const blocker = `package-claim:claimed:${demandId}:${podId}`;
    equal(result.steps[1]?.error?.reason, "package-claim");
    equal(result.steps[1]?.error?.details?.blocker, blocker);
    equal(result.next.suggestedTool, null);
    deepEqual(result.next.blockers, [blocker]);

    const status = await other.call("wakeflow_status", { root, demandId });
    partialDeepStrictEqual(status.demands, [
      { demandId, podId, streamRevision: 1, frontier: "implementation-task-planning" },
    ]);
  });
}

test("没有别的认领时重放在原 pod 准备投递，再重放沿用同一个 Demand", async (t) => {
  const { workspace, requirementId, replay } = await cutAfterPublish(t, PIDS.podController);
  const prepared = await replay();
  equal(prepared.status, "prepared");
  equal(prepared.requirementId, requirementId);
  equal(prepared.steps[1]?.status, "created");
  const again = await replay();
  equal(again.status, "prepared");
  equal(again.demandId, prepared.demandId);
  equal(again.steps[1]?.status, "current");
  partialDeepStrictEqual(again.delivery, {
    permit: {
      hostAction: { windowId: judgmentWindow(workspace, "feature-x", "product").windowId },
    },
  });
});
