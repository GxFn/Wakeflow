import { deepEqual, equal } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

import { parseWakeflowDurableIdOfKind } from "../../src/contracts/identity/wakeflow-durable-id.js";
import { filesystemMutation } from "../../src/foundation/filesystem/filesystem-mutation.js";
import { demandFinalRootRef } from "../../src/kernel/layout.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  type Caller,
  callerWorkspace,
  connectCaller,
  DEMAND_TEXT,
  MAIN_PIDS,
  openPod,
  PIDS,
  POD_PIDS,
  publishPackage,
} from "./wakeflow-caller-pod.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：一次创建在最后一次改名处被切断、只留下暂存根（1.4.12 批 E3d，H45 第一部分）。两个 pod 的工作区
 * （主 pod `main`、工作树 pod `feature-x`，八个窗口都开着并登记），三个包。
 *
 * - 走进：`feature-x` 的 Controller 认领第一个包，应用在暂存根改名到 `current/` 时失败。status 给每个调用者列出那一项
 *   恢复（`wakeflow_create_demand`，subject 是那个 Demand），它是 `feature-x` 的 Controller 与认不出的调用者的头；第一个包
 *   不再列出认领；主 pod 的 Controller 的头仍是认领第二个包，而且被收下。
 * - 两个 pod 都被占着：第三个包不列认领（以前 `feature-x` 仍算能认领，认领作头之后被拒 `pod-busy`）；认领的预览被挡下
 *   正是因为那个暂存根。
 * - 认出的情况变了之后（认不出的调用者落到主 pod）：原样重发同一个应用，主 pod 空着时是 `plan-drift`，主 pod 也被占着
 *   之后是 `plan-blocked`；照 `plan-drift` 重新预览，预览说就绪（同一个 demandId、没有阻塞项），应用却被拒
 *   `precondition-failed/publication`（暂存根记下的是另一个 pod 的事务）。那个调用者的 status 的头一直是那一项恢复。
 * - 走出：认不出的调用者照 status 的那一项恢复，被收下，Demand 落进 `feature-x`；status 不再列恢复，`feature-x` 的
 *   Controller 的头是它自己 Demand 的前沿，第三个包仍不列认领。
 */

interface Preview {
  readonly planDigest: string | null;
  readonly demandId: string | null;
  readonly blockers: readonly string[];
}

interface Status {
  readonly next: { readonly frontier: string | null; readonly suggestedTool: string | null };
  readonly nextActions: readonly {
    reason: string;
    tool: string | null;
    subject: string | null;
  }[];
  readonly demands: readonly { demandId: string; podId: string }[];
}

test("创建在最后一次改名处被切断：status 对每个调用者列出那一项恢复、不再提供它的包、不把它占着的 pod 算作能认领；恢复从认不出的调用者被收下", {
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
  const podId = workspace.podIds["feature-x"];

  const view = async (caller: Caller) => {
    const status = await caller.call<Status>("wakeflow_status", { root });
    return {
      head: [status.next.frontier, status.next.suggestedTool],
      listed: status.nextActions.map((action) => [action.reason, action.tool, action.subject]),
    };
  };
  const preview = (caller: Caller, requirementId: string) =>
    caller.call<Preview>("wakeflow_create_demand", {
      root,
      requirementId,
      demand: DEMAND_TEXT,
      mode: "preview",
    });

  // 走进：`feature-x` 的 Controller 认领第一个包，暂存根建完、改名到最终位置时失败。
  const cut = await preview(pod, first.requirementId);
  if (cut.demandId === null || cut.planDigest === null) throw new Error("creation preview blocked");
  const staged = cut.demandId;
  const finalRoot = path.join(
    ...demandFinalRootRef(parseWakeflowDurableIdOfKind(staged, "demand")).split("/"),
  );
  const rename = filesystemMutation.rename;
  t.mock.method(filesystemMutation, "rename", async (from: string, to: string) => {
    if (to.endsWith(finalRoot)) {
      throw Object.assign(new Error("injected rename failure"), { code: "EIO" });
    }
    await rename.call(filesystemMutation, from, to);
  });
  const apply = { root, requirementId: first.requirementId, demand: DEMAND_TEXT, mode: "apply" };
  await pod.refusal("wakeflow_create_demand", { ...apply, planDigest: cut.planDigest });
  t.mock.restoreAll();

  const recovery = ["demand-recovery", "wakeflow_create_demand", staged];
  // 主 pod 还空着：它能认领，第二个包（第一个包是暂存根要认领的，不再列）。
  const claimSecond = ["requirement-claim", "wakeflow_create_demand", second.requirementId];
  const claimThird = ["requirement-claim", "wakeflow_create_demand", third.requirementId];
  deepEqual(
    { pod: await view(pod), main: await view(main), unrecognised: await view(setup) },
    {
      pod: {
        head: ["demand-recovery", "wakeflow_create_demand"],
        listed: [recovery, claimSecond, claimThird],
      },
      main: {
        head: ["requirement-claim", "wakeflow_create_demand"],
        listed: [recovery, claimSecond, claimThird],
      },
      unrecognised: {
        head: ["demand-recovery", "wakeflow_create_demand"],
        listed: [recovery, claimSecond, claimThird],
      },
    },
  );
  // 认出的情况变了之后原样重发同一个应用：认不出的调用者落到主 pod，计划不再是暂存根记下的那一份。
  const resend = () =>
    setup.refusal("wakeflow_create_demand", { ...apply, planDigest: cut.planDigest });
  deepEqual(await resend(), { code: "precondition-failed", reason: "plan-drift" });
  // 照 plan-drift 重新预览、再应用：预览给主 pod 的计划，应用撞上暂存根记下的那一份。预览说 ready 是登记了的
  // 故障（E3d 评审 S4，早于本批）：只有 recover 收得了这次创建。以后在 `src/capabilities/demand/` 里，预览的
  // demandId 有暂存根时以 `demand-publication:<id>` 阻塞、`next` 为 `demand-recovery`，这两条断言随之翻过来。
  const again = await preview(setup, first.requirementId);
  deepEqual([again.demandId, again.blockers], [staged, []]);
  deepEqual(
    await setup.refusal("wakeflow_create_demand", { ...apply, planDigest: again.planDigest }),
    { code: "precondition-failed", reason: "publication" },
  );
  // 主 pod 的 Controller 照它的头认领第二个包：被收下。
  const mainPreview = await preview(main, second.requirementId);
  const mainDemand = await main.call<{ publication: { demandId: string } }>(
    "wakeflow_create_demand",
    {
      root,
      requirementId: second.requirementId,
      demand: DEMAND_TEXT,
      mode: "apply",
      planDigest: mainPreview.planDigest,
    },
  );

  // 两个 pod 都被占着：第三个包谁也认领不了，不列；`feature-x` 的认领预览被那个暂存根挡下。
  const listedNow = (await view(setup)).listed;
  deepEqual(
    listedNow.filter(
      (action) => action[0] === "requirement-claim" || action[0] === "demand-recovery",
    ),
    [recovery],
  );
  deepEqual((await preview(pod, third.requirementId)).blockers, [`pod-busy:${staged}`]);

  // 主 pod 也被占着之后再重发：主 pod 的计划被挡下。
  deepEqual(await resend(), { code: "precondition-failed", reason: "plan-blocked" });

  // 走出：认不出的调用者照那一项恢复。
  const recovered = await setup.call<{ disposition: string; publication: { demandId: string } }>(
    "wakeflow_create_demand",
    { root, mode: "recover", operationId: staged },
  );
  deepEqual([recovered.disposition, recovered.publication.demandId], ["recovered", staged]);
  const after = await pod.call<Status>("wakeflow_status", { root });
  deepEqual(
    after.demands.map((demand) => [demand.demandId, demand.podId]).sort(),
    [
      [mainDemand.publication.demandId, workspace.podIds.main],
      [staged, podId],
    ].sort(),
  );
  const podView = await view(pod);
  deepEqual(
    podView.listed.filter(
      (action) => action[0] === "requirement-claim" || action[0] === "demand-recovery",
    ),
    [],
  );
  equal(podView.listed.find((action) => action[2] === staged)?.[0], podView.head[0]);
});
