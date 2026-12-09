import { deepEqual, equal, notEqual } from "node:assert/strict";
import { test } from "node:test";

import { useDisposableDurability } from "../support/disposable-durability.js";
import {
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
  quickRequest,
  taskPackageFor,
} from "./wakeflow-caller-pod.fixture.js";
import { judgmentWindow } from "../capabilities/observation/window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：认出的 Controller 缺省落在自己的 pod（1.4.12 批 E3a，路线图 2026-12-07 的裁决"两处都默认
 * 自己的 pod"）。两个 pod 的工作区（主 pod `main`、工作树 pod `feature-x`，八个窗口都开着并登记），三个调用者——
 * 第二个 pod 的 Controller、主 pod 的 Controller、认不出的调用者——各经自己的服务进程调建 Demand（预览与应用）、
 * status 与快速 Demand：
 *
 * - 建 Demand 不带 `podId`：pod 的 Controller 落在它的 pod，主 pod 的 Controller、认不出的调用者与别的角色落在主
 *   pod；显式的 `podId` 优先；同一个窗口的预览与应用一致，另一个窗口带这份预览的摘要应用是 `plan-drift`。预览只在
 *   不是主 pod 时说出 pod（`pod`），别的预览没有这一项。
 * - status：`nextActions` 一个不少，调用者自己 pod 的 Demand 排在前面；`next` 是它自己 pod 的第一项；带 `demandId`
 *   的 status 的 `next` 是那个 Demand 的一步。两个 pod 的 Design 与产品窗口拿到的与认不出的调用者相同。
 * - 快速 Demand：pod 的 Controller 的计划在它的 pod 的检出里，预览说出 pod 与分支；Design 与产品窗口的预览与认不出
 *   的调用者相同。
 *
 * 走出去：pod 的 Controller 建出的 Demand 被规划、在那个 pod 里准备一次投递，每一步之前它的 status `next` 都说出
 * 了这一步。
 */

interface Preview {
  readonly status: string;
  readonly planDigest: string | null;
  readonly blockers: readonly string[];
  readonly pod?: { readonly podId: string; readonly name: string };
}

interface Next {
  readonly frontier: string | null;
  readonly owner: string;
  readonly suggestedTool: string | null;
}

interface Status {
  readonly next: Next;
  readonly nextActions: readonly { reason: string; tool: string | null; subject?: string }[];
  readonly demands: readonly { demandId: string; podId: string | null }[];
}

async function twoPods(t: Parameters<typeof callerWorkspace>[0]) {
  const workspace = await callerWorkspace(t);
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  await openPod(workspace, setup, "feature-x", POD_PIDS);
  return { workspace, setup };
}

/** 显式 `podId` 的建 Demand 预览摘要：拿来认出缺省落在哪个 pod。 */
async function explicitDigests(
  workspace: CallerWorkspace,
  setup: Caller,
  requirementId: string,
): Promise<Readonly<Record<string, string | null>>> {
  const digests: Record<string, string | null> = {};
  for (const [name, podId] of Object.entries(workspace.podIds)) {
    const preview = await setup.call<Preview>("wakeflow_create_demand", {
      root: workspace.root,
      mode: "preview",
      requirementId,
      demand: DEMAND_TEXT,
      podId,
    });
    digests[name] = preview.planDigest;
  }
  return digests;
}

function podOf(digests: Readonly<Record<string, string | null>>, preview: Preview): string {
  const found = Object.entries(digests).find(([, digest]) => digest === preview.planDigest);
  return found?.[0] ?? `unknown:${preview.blockers.join(",")}`;
}

test("建 Demand 不带 podId：pod 的 Controller 落在它的 pod，主 pod 的 Controller、认不出的调用者与别的角色落在主 pod；显式 podId 优先；另一个窗口带这份预览的摘要应用是 plan-drift，同一个窗口应用建在它的 pod", {
  timeout: 60_000,
}, async (t) => {
  const { workspace, setup } = await twoPods(t);
  const design = await connectCaller(t, PIDS.mainDesign);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const digests = await explicitDigests(workspace, setup, requirementId);
  notEqual(digests.main, digests["feature-x"]);
  const request = { root: workspace.root, requirementId, demand: DEMAND_TEXT };
  const callers = {
    podController: await connectCaller(t, PIDS.podController),
    mainController: await connectCaller(t, PIDS.mainController),
    unrecognised: setup,
    podDesign: await connectCaller(t, PIDS.podDesign),
    podProduct: await connectCaller(t, PIDS.podProduct),
  };
  const landed: Record<string, string> = {};
  const named: Record<string, unknown> = {};
  for (const [name, caller] of Object.entries(callers)) {
    const preview = await caller.call<Preview>("wakeflow_create_demand", {
      ...request,
      mode: "preview",
    });
    landed[name] = podOf(digests, preview);
    named[name] = preview.pod;
  }
  deepEqual(landed, {
    podController: "feature-x",
    mainController: "main",
    unrecognised: "main",
    podDesign: "main",
    podProduct: "main",
  });
  // 预览只在 Demand 不开在主 pod 时说出 pod；开在主 pod 的预览没有这一项。
  const featureX = { podId: workspace.podIds["feature-x"], name: "feature-x" };
  deepEqual(named, {
    podController: featureX,
    mainController: undefined,
    unrecognised: undefined,
    podDesign: undefined,
    podProduct: undefined,
  });
  const explicitMain = await callers.podController.call<Preview>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
    podId: workspace.podIds.main,
  });
  equal(podOf(digests, explicitMain), "main", "an explicit podId wins");
  deepEqual(explicitMain.pod, undefined);
  const explicitPod = await setup.call<Preview>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
    podId: featureX.podId,
  });
  deepEqual(explicitPod.pod, featureX);

  const own = await callers.podController.call<Preview>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
  });
  deepEqual(
    await callers.mainController.refusal("wakeflow_create_demand", {
      ...request,
      mode: "apply",
      planDigest: own.planDigest,
    }),
    { code: "precondition-failed", reason: "plan-drift" },
  );
  const applied = await callers.podController.call<{ disposition: string; demandId?: string }>(
    "wakeflow_create_demand",
    { ...request, mode: "apply", planDigest: own.planDigest },
  );
  equal(applied.disposition, "created");
  const status = await setup.call<Status>("wakeflow_status", { root: workspace.root });
  deepEqual(
    status.demands.map((demand) => demand.podId),
    [workspace.podIds["feature-x"]],
  );
});

interface Quick {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly summary: { readonly pod?: { podId: string; name: string; branch: string | null } };
}

function heads(status: Status) {
  return [status.next.frontier, status.next.suggestedTool];
}

/**
 * 两个 pod 的 Design 与产品窗口不是 Controller：它们的 status 头、`nextActions` 与快速 Demand 的预览都与认不出的
 * 调用者相同（角色不是 Controller 就不按 pod 排）。
 */
async function assertWindowsLikeUnrecognised(
  workspace: CallerWorkspace,
  windows: Readonly<Record<string, Caller>>,
  unrecognised: Caller,
): Promise<void> {
  const view = async (caller: Caller) => {
    const status = await caller.call<Status>("wakeflow_status", { root: workspace.root });
    const quick = await caller.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
    return { next: status.next, nextActions: status.nextActions, quick };
  };
  const expected = await view(unrecognised);
  for (const [name, caller] of Object.entries(windows)) {
    deepEqual(await view(caller), expected, name);
  }
}

test("status 与快速 Demand：空闲时三个调用者的头都是认领，快速 Demand 只有 pod 的 Controller 在它的 pod 与分支里；pod 的 Controller 建出 Demand 之后各自的头是自己 pod 的一步，nextActions 一条不少；走出去：规划与准备投递之前它的 next 都说出了那一步，投递落在它的 pod 的产品窗口", {
  timeout: 60_000,
}, async (t) => {
  const { workspace, setup } = await twoPods(t);
  const design = await connectCaller(t, PIDS.mainDesign);
  const first = await publishPackage(workspace, design, "first");
  const second = await publishPackage(workspace, design, "second");
  const root = workspace.root;
  const pod = await connectCaller(t, PIDS.podController);
  const main = await connectCaller(t, PIDS.mainController);
  const callers = { pod, main, unrecognised: setup };
  const featureX = workspace.podIds["feature-x"];
  const windows = {
    mainDesign: design,
    mainProduct: await connectCaller(t, PIDS.mainProduct),
    podDesign: await connectCaller(t, PIDS.podDesign),
    podProduct: await connectCaller(t, PIDS.podProduct),
  };

  const idle: Record<string, unknown> = {};
  const quick: Record<string, Quick> = {};
  for (const [name, caller] of Object.entries(callers)) {
    idle[name] = heads(await caller.call<Status>("wakeflow_status", { root }));
    quick[name] = await caller.call<Quick>("wakeflow_quick_demand", quickRequest(workspace));
  }
  deepEqual(idle, {
    pod: ["requirement-claim", "wakeflow_create_demand"],
    main: ["requirement-claim", "wakeflow_create_demand"],
    unrecognised: ["requirement-claim", "wakeflow_create_demand"],
  });
  deepEqual(
    Object.fromEntries(
      Object.entries(quick).map(([name, result]) => [name, [result.status, result.summary.pod]]),
    ),
    {
      pod: ["ready", { podId: featureX, name: "feature-x", branch: "wakeflow-feature-x" }],
      main: ["ready", undefined],
      unrecognised: ["ready", undefined],
    },
  );
  notEqual(quick.pod?.planDigest, quick.main?.planDigest);
  equal(quick.main?.planDigest, quick.unrecognised?.planDigest);
  await assertWindowsLikeUnrecognised(workspace, windows, setup);

  // pod 的 Controller 认领第一个包：它的 status 先说了认领，建在它的 pod。
  const request = { root, requirementId: first.requirementId, demand: DEMAND_TEXT };
  const preview = await pod.call<Preview>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
  });
  const created = await pod.call<{ publication: { demandId: string } }>("wakeflow_create_demand", {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  const demandId = created.publication.demandId;

  const busy: Record<string, unknown> = {};
  for (const [name, caller] of Object.entries(callers)) {
    const status = await caller.call<Status>("wakeflow_status", { root });
    busy[name] = {
      head: heads(status),
      actions: status.nextActions.map((action) => [action.reason, action.subject]),
      quick: (await caller.call<Quick>("wakeflow_quick_demand", quickRequest(workspace))).blockers,
    };
  }
  const planning = ["implementation-task-planning", demandId];
  const claimSecond = ["requirement-claim", second.requirementId];
  deepEqual(busy, {
    pod: {
      head: ["implementation-task-planning", "wakeflow_plan_target_task"],
      actions: [planning, claimSecond],
      quick: [`pod-busy:${demandId}`],
    },
    // 主 pod 的 Controller：pod 的 Demand 照列，它的头是它的 pod 能认领的包。
    main: {
      head: ["requirement-claim", "wakeflow_create_demand"],
      actions: [planning, claimSecond],
      quick: [],
    },
    // 认不出的调用者：与此前相同，头是第一项。
    unrecognised: {
      head: ["implementation-task-planning", "wakeflow_plan_target_task"],
      actions: [planning, claimSecond],
      quick: [],
    },
  });
  await assertWindowsLikeUnrecognised(workspace, windows, setup);
  // 带 `demandId` 的 status：`next` 是那个 Demand 的一步，即使调用者是别的 pod 的 Controller。
  const scoped = await main.call<Status>("wakeflow_status", { root, demandId });
  deepEqual(
    [heads(scoped), scoped.nextActions.map((action) => [action.reason, action.subject])],
    [
      ["implementation-task-planning", "wakeflow_plan_target_task"],
      [planning, claimSecond],
    ],
  );

  // 走出去：规划，再准备投递；每一步之前 pod 的 Controller 的 next 都说出了它。
  const planned = await pod.call<{
    targetTask: { targetTaskId: string };
    event: { streamRevision: number };
  }>("wakeflow_plan_target_task", {
    root,
    demandId,
    idempotencyKey: "caller-pod.plan",
    expectedStreamRevision: 1,
    taskPackage: taskPackageFor(workspace, first),
  });
  const beforePrepare = await pod.call<Status>("wakeflow_status", { root });
  equal(
    beforePrepare.next.suggestedTool,
    "wakeflow_prepare_delivery",
    beforePrepare.next.frontier ?? "",
  );
  const prepared = await pod.call<{ permit: { hostAction: { windowId: string } } }>(
    "wakeflow_prepare_delivery",
    {
      root,
      demandId,
      idempotencyKey: "caller-pod.prepare",
      expectedStreamRevision: planned.event.streamRevision,
      targetTaskId: planned.targetTask.targetTaskId,
      authored: {
        goal: "Implement the confirmed requirement.",
        focus: ["Both acceptance criteria hold."],
        boundary: "Stay inside this repository.",
      },
    },
  );
  equal(
    prepared.permit.hostAction.windowId,
    judgmentWindow(workspace, "feature-x", "product").windowId,
  );
  deepEqual(heads(await main.call<Status>("wakeflow_status", { root })), [
    "requirement-claim",
    "wakeflow_create_demand",
  ]);
});
