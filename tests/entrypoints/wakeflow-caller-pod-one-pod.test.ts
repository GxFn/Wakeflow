import { deepEqual, equal } from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  type Caller,
  type CallerWorkspace,
  callerWorkspace,
  connectCaller,
  DEMAND_TEXT,
  labelled,
  MAIN_PIDS,
  openPod,
  PIDS,
  publishPackage,
  quickRequest,
} from "./wakeflow-caller-pod.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：只有主 pod 的工作区里，调用者的 pod 不改变任何结果（1.4.12 批 E3a）。主 pod 的 Controller、
 * Design 与产品窗口各经自己的服务进程调 `wakeflow_status`（全档与摘要档的 `next` 与 `nextActions`）、
 * `wakeflow_create_demand` 预览与 `wakeflow_quick_demand` 预览，空闲时一轮、Controller 建出 Demand 之后再一轮；
 * 结果与改动之前的代码对同一个夹具给出的字节相同（标识、摘要与时刻换成标签之后的摘要，2026-12-08 在基线
 * `4d82e737` 上跑出来钉住）。三个调用者的结果彼此也相同：认出的调用者在主 pod 里就是缺省。
 */

async function round(workspace: CallerWorkspace, caller: Caller, requirementId: string) {
  const root = workspace.root;
  const status = JSON.parse(await caller.raw("wakeflow_status", { root }));
  const summary = JSON.parse(await caller.raw("wakeflow_status", { root, detail: "summary" }));
  return labelled(workspace, {
    status: { next: status.next, nextActions: status.nextActions },
    summary: { next: summary.next, nextActions: summary.nextActions },
    create: JSON.parse(
      await caller.raw("wakeflow_create_demand", {
        root,
        mode: "preview",
        requirementId,
        demand: DEMAND_TEXT,
      }),
    ),
    quick: JSON.parse(await caller.raw("wakeflow_quick_demand", quickRequest(workspace))),
  });
}

function digestOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

test("一个 pod 的工作区：主 pod 的 Controller、Design 与产品窗口调 status、create 预览与快速 Demand 预览，空闲时与有 Demand 时的结果都与改动之前逐字节相同", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await callerWorkspace(t, { pod: false });
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  const callers = {
    controller: await connectCaller(t, PIDS.mainController),
    design: await connectCaller(t, PIDS.mainDesign),
    product: await connectCaller(t, PIDS.mainProduct),
  };
  const { requirementId } = await publishPackage(workspace, callers.design, "first");

  const idle = await round(workspace, callers.controller, requirementId);
  deepEqual(await round(workspace, callers.design, requirementId), idle);
  deepEqual(await round(workspace, callers.product, requirementId), idle);
  const request = { root: workspace.root, requirementId, demand: DEMAND_TEXT };
  const preview = await callers.controller.call<{ planDigest: string }>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
  });
  const applied = labelled(
    workspace,
    JSON.parse(
      await callers.controller.raw("wakeflow_create_demand", {
        ...request,
        mode: "apply",
        planDigest: preview.planDigest,
      }),
    ),
  );
  const busy = await round(workspace, callers.controller, requirementId);
  deepEqual(await round(workspace, callers.design, requirementId), busy);
  deepEqual(await round(workspace, callers.product, requirementId), busy);

  // 读得懂的两处：空闲时的头是认领，有 Demand 时是它的规划。
  equal(
    JSON.stringify((idle as { status: unknown }).status),
    '{"next":{"blockers":[],"frontier":"requirement-claim","owner":"controller","suggestedTool":"wakeflow_create_demand"},"nextActions":[{"owner":"controller","reason":"requirement-claim","subject":"<requirement-1>","tool":"wakeflow_create_demand"}]}',
  );
  equal(
    JSON.stringify((busy as { status: unknown }).status),
    '{"next":{"blockers":[],"frontier":"implementation-task-planning","owner":"controller","suggestedTool":"wakeflow_plan_target_task"},"nextActions":[{"owner":"controller","reason":"implementation-task-planning","subject":"<demand-1>","tool":"wakeflow_plan_target_task"}]}',
  );
  equal(
    digestOf(idle),
    "4130ef0d8cfcdcd84fc02494c1b3bc61bfcb1dffb8a1f423b98e36511c85de48",
    JSON.stringify(idle),
  );
  equal(
    digestOf(applied),
    "56e21d33d2b0ee8745bb0f27d1fc28280c2e32dd446e9071b2363276f0d1665e",
    JSON.stringify(applied),
  );
  equal(
    digestOf(busy),
    "3cbdbb2bb15dadb770560c073cafb622a3387d479ef6610a4f1ddc306a0f36d2",
    JSON.stringify(busy),
  );
});
