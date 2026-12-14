import { deepEqual, equal } from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";

import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import type { WakeflowCallerWindow } from "../../../src/kernel/command-shell.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  CODEX,
  decommissionCodexWindow,
  openCodexWindow,
  POD_ROLES,
  podApply,
  worktreeObservation,
} from "../pod/pod-walk.fixture.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  labelIdentifiers,
  removeFeatureCheckout,
} from "./window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：status 说出创建或关闭到一半的 pod 的下一步（1.4.12 批 E3d，L11 G1）。一步取自 pod 工具变更之后的
 * `next` 的同一个函数（`podNext`），只经公共工具走进走出（决定 12）：pod 工具建出 `feature-x`、主 pod 的四个窗口登记好，
 * status 点名 `feature-x` 每个未登记窗口的登记，登记一个就少一个，四个都登记、pod 就绪之后 status 回到空闲；两段关闭的
 * 第一段之后点名逐窗口的退役，退役完是处置检出（主语是 pod，`pods[]` 给出命令），检出没了是第二段 close，close 之后
 * 回到空闲。这些步骤归 primary pod 的 Controller：`feature-x` 认出的 Controller 照列而不取作头，主 pod 的 Controller
 * 取作头；退役开始时两者的列表逐条相同（1.4.13 N，H64）。回执由登记工具写下，不手摆。
 */

const POD_REASONS = new Set([
  "pod-window-registration",
  "pod-window-decommission",
  "pod-worktree-disposal",
  "pod-close-apply",
]);

type Status = Awaited<ReturnType<typeof STATUS_TOOL.run>>;

async function status(workspace: JudgmentWorkspace, caller?: Readonly<WakeflowCallerWindow>) {
  return STATUS_TOOL.run(
    CODEX,
    { root: workspace.root },
    { ...JUDGMENT_CLOCK, ...(caller === undefined ? {} : { caller }) },
  );
}

/** pod 的那几步，窗口与 pod 的标识换成标签。 */
function podSteps(workspace: JudgmentWorkspace, result: Status, podId: string): unknown {
  return JSON.parse(
    labelIdentifiers(
      workspace,
      result.nextActions
        .filter((action) => POD_REASONS.has(action.reason))
        .map((action) => [action.reason, action.owner, action.tool, action.subject]),
    )
      .split(podId)
      .join("<feature-x>"),
  );
}

function head(result: Status) {
  return [result.next.frontier, result.next.owner, result.next.suggestedTool];
}

test("创建到一半的 pod：status 逐窗口点名登记、登记被接纳、就绪后回到空闲；关闭到一半：退役、处置检出、第二段 close 依次被点名并被接纳；都归主 pod 的 Controller", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CODEX);
  for (const role of POD_ROLES)
    await openCodexWindow(workspace, judgmentWindow(workspace, "main", role));
  const pods = (await status(workspace)).pods;
  const feature = pods.find((pod) => pod.name === "feature-x");
  const mainPod = pods.find((pod) => pod.placement === "primary");
  if (feature === undefined || mainPod === undefined) throw new Error("Expected two pods.");
  const podId = feature.podId;
  const featureCaller = {
    windowId: judgmentWindow(workspace, "feature-x", "controller").windowId,
    role: "controller",
    podId,
    podPlacement: "worktree",
  } as const;
  const mainCaller = {
    windowId: judgmentWindow(workspace, "main", "controller").windowId,
    role: "controller",
    podId: mainPod.podId,
    podPlacement: "primary",
  } as const;
  const registration = (role: string) => [
    "pod-window-registration",
    "controller",
    "wakeflow_register_window_binding",
    `<feature-x/${role}>`,
  ];
  const byWindowId = (a: string, b: string) =>
    judgmentWindow(workspace, "feature-x", a).windowId.localeCompare(
      judgmentWindow(workspace, "feature-x", b).windowId,
    );

  // 创建到一半：pod 刚建出，四个窗口都没登记。
  const created = await status(workspace);
  equal(feature.state, "creating");
  deepEqual(
    podSteps(workspace, created, podId),
    [...["controller", "design"].sort(byWindowId), "product", "test"].map(registration),
  );
  deepEqual(head(created), [
    "pod-window-registration",
    "controller",
    "wakeflow_register_window_binding",
  ]);

  // 第一步被接纳：登记 feature-x 的 Controller 窗口，status 少了它那一条。
  const bindings = new Map<string, Readonly<{ bindingId: string; bindingDigest: string }>>();
  const featureController = judgmentWindow(workspace, "feature-x", "controller");
  bindings.set(featureController.windowId, await openCodexWindow(workspace, featureController));
  const afterFirst = await status(workspace);
  deepEqual(
    podSteps(workspace, afterFirst, podId),
    ["design", "product", "test"].map(registration),
  );
  // 这几步是主 pod 的 Controller 的：feature-x 认出的 Controller 照列而没有它的一步。
  const featureView = await status(workspace, featureCaller);
  deepEqual(podSteps(workspace, featureView, podId), podSteps(workspace, afterFirst, podId));
  deepEqual(head(featureView), [null, "none", null]);
  deepEqual(head(await status(workspace, mainCaller)), head(afterFirst));

  // 其余三个窗口登记（产品窗口带检出）：pod 就绪，status 不再点名它，回到空闲。
  const checkout = addFeatureCheckout(workspace);
  runGit(workspace.product, "worktree", "lock", checkout.checkout);
  checkout.porcelain = runGit(workspace.product, "worktree", "list", "--porcelain");
  for (const role of ["design", "product", "test"]) {
    const window = judgmentWindow(workspace, "feature-x", role);
    const observation = role === "product" ? worktreeObservation(checkout) : {};
    bindings.set(window.windowId, await openCodexWindow(workspace, window, observation));
  }
  const ready = await status(workspace);
  equal(ready.pods.find((pod) => pod.podId === podId)?.state, "ready");
  deepEqual(podSteps(workspace, ready, podId), []);
  deepEqual(head(ready), ["requirement-authoring", "user", null]);

  // 关闭到一半：第一段之后点名逐窗口的退役。
  const repositoryId = ready.pods.find((pod) => pod.podId === podId)?.worktrees[0]?.repositoryId;
  const closing = await podApply(workspace, {
    kind: "close",
    podId,
    branches: [{ repositoryId, disposition: "abandoned" }],
  });
  equal(closing.disposition, "closing");
  const decommissioning = await status(workspace);
  const decommission4 = [...POD_ROLES]
    .sort(byWindowId)
    .map((role) => [
      "pod-window-decommission",
      "controller",
      "wakeflow_register_window_binding",
      `<feature-x/${role}>`,
    ]);
  deepEqual(podSteps(workspace, decommissioning, podId), decommission4);
  deepEqual(head(decommissioning), [
    "pod-window-decommission",
    "controller",
    "wakeflow_register_window_binding",
  ]);
  // 退役开始时两个 Controller 读到同一张列表，头一条不同：列表说的是整个工作区，`next` 只算认出的调用者
  // （1.4.13 N，H64：状态命令把这几步归给主 pod 的 Controller）。
  const featureClosing = await status(workspace, featureCaller);
  const mainClosing = await status(workspace, mainCaller);
  deepEqual(featureClosing.nextActions, mainClosing.nextActions);
  deepEqual(podSteps(workspace, featureClosing, podId), decommission4);
  deepEqual(head(featureClosing), [null, "none", null]);
  deepEqual(head(mainClosing), head(decommissioning));

  // 退役被接纳；四个都退役之后是处置检出，主语是 pod，命令在 pods[] 里。
  for (const [windowId, binding] of bindings) {
    await decommissionCodexWindow(workspace, windowId, binding);
  }
  const disposal = await status(workspace);
  deepEqual(podSteps(workspace, disposal, podId), [
    ["pod-worktree-disposal", "controller", null, "<feature-x>"],
  ]);
  const relative = path.relative(workspace.root, checkout.checkout);
  equal(
    disposal.pods.find((pod) => pod.podId === podId)?.worktrees[0]?.disposal?.suggested,
    `git -C ${relative} worktree unlock .; git -C ${relative} worktree remove .`,
  );

  // 检出没了：第二段 close 被点名，被接纳，pod 离开配置，status 回到空闲。
  runGit(workspace.product, "worktree", "unlock", checkout.checkout);
  removeFeatureCheckout(workspace, checkout.checkout);
  const closeApply = await status(workspace);
  deepEqual(podSteps(workspace, closeApply, podId), [
    ["pod-close-apply", "controller", "wakeflow_pod", "<feature-x>"],
  ]);
  const closed = await podApply(workspace, { kind: "close", podId, branches: [] });
  equal(closed.disposition, "closed");
  const after = await status(workspace);
  deepEqual(podSteps(workspace, after, podId), []);
  deepEqual(head(after), ["requirement-authoring", "user", null]);
});
