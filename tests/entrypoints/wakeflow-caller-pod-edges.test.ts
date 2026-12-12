import { deepEqual, equal } from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import {
  judgmentWindow,
  writeJudgmentRecord,
} from "../capabilities/observation/window-judgment-workspace.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import {
  boardCounts,
  type Caller,
  type CallerWorkspace,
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
  sessionOf,
} from "./wakeflow-caller-pod.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：调用者的 pod 的边（1.4.12 批 E3a）。
 *
 * - 每次调用拿当前配置核对：同一个服务进程两次调用之间它的窗口离开配置（这里是 pod 关闭第二段的结果：pod 与它的
 *   窗口都不在配置里了），第二次调用当作认不出——建 Demand 落在主 pod，status 与快速 Demand 照常，什么都不拒绝。
 * - pod 在关闭：pod 的 Controller 不带 `podId` 建 Demand 落在它自己在关闭的 pod，预览报 `pod-closing`（接受的代价），
 *   它的快速 Demand 的预览也报 `pod-closing`、应用被拒，看板上什么都没多；它的 pod 不能认领，status 的头是没有它的
 *   一步（`NO_NEXT`），认领照列。关闭的下一步（逐窗口的退役，1.4.12 批 E3d）排在认领之前，归主 pod 的 Controller：
 *   它照列在 pod 的 Controller 的动作里而不作头，是主 pod 的 Controller 的头。
 * - 别的 pod 的窗口路线（U8 的情形）：照旧排在 Demand 前沿之前，是 pod 的 Controller 的头——钉住此前的行为。
 * - Codex 认不出调用者：同样的进程号与绑定，建 Demand 不带 `podId` 仍落在主 pod、预览不说 pod，显式的 `podId` 落在
 *   工作树 pod、预览说出它；status 的头是第一项。
 */

interface Preview {
  readonly planDigest: string | null;
  readonly blockers: readonly string[];
  readonly pod?: { readonly podId: string; readonly name: string };
}

interface Quick {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly summary: { readonly pod?: { podId: string; name: string; branch: string | null } };
}

interface Status {
  readonly next: {
    readonly frontier: string | null;
    readonly owner: string;
    readonly suggestedTool: string | null;
  };
  readonly nextActions: readonly { reason: string; subject: string | null }[];
}

async function previewPod(
  workspace: CallerWorkspace,
  caller: Caller,
  setup: Caller,
  requirementId: string,
): Promise<string> {
  const request = { root: workspace.root, mode: "preview", requirementId, demand: DEMAND_TEXT };
  const landed = await caller.call<Preview>("wakeflow_create_demand", request);
  for (const [name, podId] of Object.entries(workspace.podIds)) {
    const explicit = await setup.call<Preview>("wakeflow_create_demand", { ...request, podId });
    if (explicit.planDigest !== null && explicit.planDigest === landed.planDigest) return name;
    if (explicit.planDigest === null && landed.planDigest === null) {
      if (JSON.stringify(explicit.blockers) === JSON.stringify(landed.blockers)) return name;
    }
  }
  return `unknown:${landed.blockers.join(",")}`;
}

test("每次调用拿当前配置核对：窗口离开配置之后，同一个服务进程的下一次调用当作认不出——建 Demand 落在主 pod，status 与快速 Demand 照常，什么都不拒绝", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const pod = await connectCaller(t, PIDS.podController);
  equal(await previewPod(workspace, pod, setup, requirementId), "feature-x");
  const quick = await pod.call<{ summary: { pod?: { name: string } } }>(
    "wakeflow_quick_demand",
    quickRequest(workspace),
  );
  equal(quick.summary.pod?.name, "feature-x");

  // pod 关闭第二段之后的配置：pod 与它的四个窗口都不在了。
  const file = path.join(workspace.root, "wakeflow.config.json");
  const config = JSON.parse(readFileSync(file, "utf8")) as {
    pods: { podId: string }[];
    topology: { windows: { podId: string }[] };
  };
  const featureX = workspace.podIds["feature-x"];
  config.pods = config.pods.filter((entry) => entry.podId !== featureX);
  config.topology.windows = config.topology.windows.filter((entry) => entry.podId !== featureX);
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);

  equal(await previewPod(workspace, pod, setup, requirementId), "main");
  const after = await pod.call<{ status: string; summary: { pod?: unknown } }>(
    "wakeflow_quick_demand",
    quickRequest(workspace),
  );
  deepEqual([after.status, after.summary.pod], ["ready", undefined]);
  const own = await pod.call<Status>("wakeflow_status", { root: workspace.root });
  const unrecognised = await setup.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual(own.next, unrecognised.next);
  deepEqual(own.nextActions, unrecognised.nextActions);
});

test("pod 在关闭：pod 的 Controller 不带 podId 建 Demand 落在它自己的 pod，预览报 pod-closing；它的 status 头是 NO_NEXT 而退役与认领照列，主 pod 的 Controller 的头是退役", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const main = await connectCaller(t, PIDS.mainController);
  const pod = await connectCaller(t, PIDS.podController);
  const open = await pod.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  equal(open.status, "ready", open.blockers.join(","));
  const counts = await boardCounts(workspace, setup);
  const featureX = workspace.podIds["feature-x"];
  const intent = {
    kind: "close",
    podId: featureX,
    branches: [{ repositoryId: workspace.repositoryId, disposition: "abandoned" }],
  };
  const closePreview = await main.call<{ planDigest: string | null; blockers: string[] }>(
    "wakeflow_pod",
    { root: workspace.root, mode: "preview", intent },
  );
  equal(closePreview.planDigest === null, false, closePreview.blockers.join(","));
  await main.call("wakeflow_pod", {
    root: workspace.root,
    mode: "apply",
    intent,
    planDigest: closePreview.planDigest,
  });

  const preview = await pod.call<Preview>("wakeflow_create_demand", {
    root: workspace.root,
    mode: "preview",
    requirementId,
    demand: DEMAND_TEXT,
  });
  deepEqual(preview.blockers, [`pod-closing:${featureX}`]);
  // 快速 Demand 在关闭中的 pod：预览报同一个原因，应用在发布之前被拒，看板上什么都没多。
  const quick = await pod.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  deepEqual([quick.blockers, quick.planDigest], [[`pod-closing:${featureX}`], null]);
  deepEqual(await pod.refusal("wakeflow_quick_demand", quickApply(workspace, open.planDigest)), {
    code: "precondition-failed",
    reason: "pod-closing",
  });
  deepEqual(await boardCounts(workspace, setup), counts);
  const status = await pod.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual(status.next, { frontier: null, owner: "none", suggestedTool: null, blockers: [] });
  const featureWindows = workspace.windows
    .filter((window) => window.podName === "feature-x")
    .map((window) => window.windowId)
    .sort();
  const listed = [
    ...featureWindows.map((windowId) => ["pod-window-decommission", windowId]),
    ["requirement-claim", requirementId],
  ];
  deepEqual(
    status.nextActions.map((action) => [action.reason, action.subject]),
    listed,
  );
  const mainStatus = await main.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual(
    [mainStatus.next.frontier, mainStatus.next.suggestedTool],
    ["pod-window-decommission", "wakeflow_register_window_binding"],
  );
});

test("别的 pod 的窗口路线照旧排在 Demand 前沿之前，是 pod 的 Controller 的头（U8 的情形，钉住此前的行为）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const pod = await connectCaller(t, PIDS.podController);
  const request = { root: workspace.root, requirementId, demand: DEMAND_TEXT };
  const preview = await pod.call<Preview>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
  });
  const created = await pod.call<{ publication: { demandId: string } }>("wakeflow_create_demand", {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  // 主 pod 的 Design 窗口被清空：同一个宿主进程以清空开始一个新的会话（Y22）。
  const mainDesign = judgmentWindow(workspace, "main", "design");
  await writeClear(workspace, PIDS.mainDesign, mainDesign.root);
  const status = await pod.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual(
    [status.next.frontier, status.next.suggestedTool],
    ["window-session-cleared", "wakeflow_register_window_binding"],
  );
  deepEqual(
    status.nextActions.map((action) => [action.reason, action.subject]),
    [
      ["window-session-cleared", mainDesign.windowId],
      ["implementation-task-planning", created.publication.demandId],
    ],
  );
  const unrecognised = await setup.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual([status.next, status.nextActions], [unrecognised.next, unrecognised.nextActions]);
});

/** 清空：绑定的会话以 `clear` 结束，同一个宿主进程随即以 `clear` 开始一个没有绑定的会话（观察器写下）。 */
async function writeClear(workspace: CallerWorkspace, pid: number, cwd: string) {
  const common = { hostId: "claude-code", cwd, hostProcessId: pid } as const;
  await writeJudgmentRecord(workspace, {
    ...common,
    event: "session-end",
    sessionId: sessionOf(pid),
    at: "2026-12-01T09:20:00.000Z",
    endReason: "clear",
  });
  await writeJudgmentRecord(workspace, {
    ...common,
    event: "session-start",
    sessionId: "c1ea0000-0000-4000-8000-000000000001",
    at: "2026-12-01T09:20:00.500Z",
    startSource: "clear",
  });
}

test("Codex 认不出调用者：第二个 pod 的 Controller 的进程号与绑定都在，建 Demand 不带 podId 仍落在主 pod", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t, { runtime: CODEX_TEST_HOST_RUNTIME });
  const setup = await connectCaller(t, PIDS.unrecognised, CODEX_TEST_HOST_RUNTIME);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign, CODEX_TEST_HOST_RUNTIME);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const pod = await connectCaller(t, PIDS.podController, CODEX_TEST_HOST_RUNTIME);
  equal(await previewPod(workspace, pod, setup, requirementId), "main");
  // 预览不说 pod 就是主 pod，显式的 `podId` 选别的 pod：Codex 上同样成立。
  const request = { root: workspace.root, mode: "preview", requirementId, demand: DEMAND_TEXT };
  const featureX = workspace.podIds["feature-x"];
  deepEqual(
    [
      (await pod.call<Preview>("wakeflow_create_demand", request)).pod,
      (await pod.call<Preview>("wakeflow_create_demand", { ...request, podId: featureX })).pod,
    ],
    [undefined, { podId: featureX, name: "feature-x" }],
  );
  const own = await pod.call<Status>("wakeflow_status", { root: workspace.root });
  const unrecognised = await setup.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual([own.next, own.nextActions], [unrecognised.next, unrecognised.nextActions]);
});
