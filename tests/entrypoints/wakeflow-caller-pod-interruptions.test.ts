import { deepEqual, equal } from "node:assert/strict";
import { rmSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import type { WakeflowDurableId } from "../../src/contracts/identity/wakeflow-durable-id.js";
import { filesystemMutation } from "../../src/foundation/filesystem/filesystem-mutation.js";
import {
  createPodWorktreeReceipt,
  readPodWorktreeReceipt,
  writePodWorktreeReceipt,
} from "../../src/governance/pod/pod-worktree-receipts.js";
import { podWorktreeReceiptRef } from "../../src/kernel/layout.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  boardCounts,
  type Caller,
  callerWorkspace,
  connectCaller,
  DEMAND_TEXT,
  MAIN_PIDS,
  openPod,
  PIDS,
  POD_PIDS,
  publishPackage,
  quickApply,
  quickRequest,
} from "./wakeflow-caller-pod.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：调用者的 pod 遇到被打断的事与预览之后变了的检出（1.4.12 批 E3a）。两个 pod 的工作区（主 pod
 * `main`、工作树 pod `feature-x`，八个窗口都开着并登记）。
 *
 * - 恢复：两个 pod 的 Demand 都停在被打断的取消上，各自的恢复先列给自己的 Controller、也只是它的头；经公共工具恢复
 *   第二个 pod 的之后，它的 Controller 的头是认领。
 * - 工作树 pod 的快速 Demand 认回执：回执的分支在预览与应用之间改了，应用是 `plan-drift`；回执没了，预览报
 *   `worktree-receipt-missing`，应用被拒，看板上什么都没有。
 */

interface Preview {
  readonly planDigest: string | null;
  readonly blockers: readonly string[];
}

interface Quick {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly summary: { readonly pod?: { podId: string; name: string; branch: string | null } };
}

interface Status {
  readonly next: { readonly frontier: string | null; readonly suggestedTool: string | null };
  readonly nextActions: readonly { reason: string; subject: string | null }[];
}

test("各 pod 的恢复先列给它自己的 Controller、也只是它的头：两个 pod 的 Demand 都停在被打断的取消上；经公共工具恢复第二个 pod 的之后它的头是认领", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t);
  const root = workspace.root;
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign);
  const first = await publishPackage(workspace, design, "first");
  const second = await publishPackage(workspace, design, "second");
  const third = await publishPackage(workspace, design, "third");
  const pod = await connectCaller(t, PIDS.podController);
  const main = await connectCaller(t, PIDS.mainController);

  // 取消停在看板上的认领状态改成终态之前：终态事件已提交、根还在、日志留着——这个 Demand 要恢复。
  const rename = filesystemMutation.rename;
  let failOn: string | null = null;
  t.mock.method(filesystemMutation, "rename", async (from: string, to: string) => {
    if (failOn !== null && to.endsWith(failOn)) {
      failOn = null;
      throw Object.assign(new Error("injected failure before rename"), { code: "EIO" });
    }
    await rename.call(filesystemMutation, from, to);
  });
  const interruptedCancel = async (caller: Caller, requirementId: string): Promise<string> => {
    const request = { root, requirementId, demand: DEMAND_TEXT };
    const preview = await caller.call<Preview>("wakeflow_create_demand", {
      ...request,
      mode: "preview",
    });
    const created = await caller.call<{ publication: { demandId: string } }>(
      "wakeflow_create_demand",
      { ...request, mode: "apply", planDigest: preview.planDigest },
    );
    const cancel = { root, demandId: created.publication.demandId, reason: "Stop this Demand." };
    const cancelPreview = await caller.call<Preview>("wakeflow_cancel_demand", {
      ...cancel,
      mode: "preview",
    });
    failOn = path.join("board", `${requirementId}.json`);
    await caller.refusal("wakeflow_cancel_demand", {
      ...cancel,
      mode: "apply",
      planDigest: cancelPreview.planDigest,
    });
    equal(failOn, null);
    return created.publication.demandId;
  };
  const podDemand = await interruptedCancel(pod, first.requirementId);
  const mainDemand = await interruptedCancel(main, second.requirementId);

  // 被打断的取消留下过期的派生页面（维护排在最前）；reconcile 重写它们，恢复留着。
  const maintenance = { root, action: "reconcile", request: {} };
  const reconcile = await setup.call<Preview>("wakeflow_maintain_workspace", {
    ...maintenance,
    mode: "preview",
  });
  await setup.call("wakeflow_maintain_workspace", {
    ...maintenance,
    mode: "apply",
    planDigest: reconcile.planDigest,
  });
  const view = async (caller: Caller) => {
    const status = await caller.call<Status>("wakeflow_status", { root });
    return {
      head: [status.next.frontier, status.next.suggestedTool],
      listed: status.nextActions.map((action) => [action.reason, action.subject]),
    };
  };
  // 两个 pod 都被占着，第三个包谁也认领不了，不列。
  deepEqual(
    { pod: await view(pod), main: await view(main) },
    {
      pod: {
        head: ["demand-recovery", "wakeflow_cancel_demand"],
        listed: [
          ["demand-recovery", podDemand],
          ["demand-recovery", mainDemand],
        ],
      },
      main: {
        head: ["demand-recovery", "wakeflow_cancel_demand"],
        listed: [
          ["demand-recovery", mainDemand],
          ["demand-recovery", podDemand],
        ],
      },
    },
  );
  const recovered = await pod.call<{ disposition: string }>("wakeflow_cancel_demand", {
    root,
    mode: "recover",
    operationId: podDemand,
  });
  equal(recovered.disposition, "recovered");
  deepEqual(await view(pod), {
    head: ["requirement-claim", "wakeflow_create_demand"],
    listed: [
      ["demand-recovery", mainDemand],
      ["requirement-claim", third.requirementId],
    ],
  });
});

test("工作树 pod 的快速 Demand 认回执：分支在预览与应用之间改了，应用是 plan-drift；回执没了，预览报 worktree-receipt-missing，应用被拒，看板上什么都没有", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const pod = await connectCaller(t, PIDS.podController);
  const counts = await boardCounts(workspace, setup);
  const before = await pod.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  equal(before.summary.pod?.branch, "wakeflow-feature-x");

  // 检出换了分支、回执跟着换代（同一个写入者），在预览与应用之间。
  const hostId = workspace.runtime.current.hostId;
  const podId = workspace.podIds["feature-x"] as WakeflowDurableId<"pod">;
  const repositoryId = workspace.repositoryId as WakeflowDurableId<"repository">;
  const receipt = await readPodWorktreeReceipt(workspace.rooted, hostId, podId, repositoryId);
  if (receipt === null) throw new Error("Expected the feature-x receipt.");
  await writePodWorktreeReceipt(
    workspace.rooted,
    createPodWorktreeReceipt({
      hostId,
      podId,
      windowId: receipt.windowId,
      repositoryId,
      bindingId: receipt.bindingId,
      worktree: {
        path: receipt.path,
        head: receipt.head,
        branch: "wakeflow-feature-y",
        locked: receipt.locked,
      },
      observedAt: receipt.observedAt,
    }),
  );
  deepEqual(await pod.refusal("wakeflow_quick_demand", quickApply(workspace, before.planDigest)), {
    code: "precondition-failed",
    reason: "plan-drift",
  });
  const rewritten = await pod.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  equal(rewritten.summary.pod?.branch, "wakeflow-feature-y");

  rmSync(
    path.join(workspace.root, ...podWorktreeReceiptRef(hostId, podId, repositoryId).split("/")),
  );
  const missing = await pod.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  deepEqual(
    [missing.blockers, missing.planDigest],
    [[`worktree-receipt-missing:${workspace.repositoryId}`], null],
  );
  const refused = await pod.refusal(
    "wakeflow_quick_demand",
    quickApply(workspace, rewritten.planDigest),
  );
  equal(refused.code, "precondition-failed");
  deepEqual(await boardCounts(workspace, setup), counts);
});
