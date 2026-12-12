import { deepEqual, equal, rejects } from "node:assert/strict";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { POD_TOOL } from "../../../src/capabilities/pod/tool.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import {
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentWindow,
  type JudgmentWorkspace,
} from "../observation/window-judgment-workspace.fixture.js";
import {
  CODEX,
  decommissionCodexWindow,
  openBothPods,
  openCodexWindow,
  podApply,
  worktreeObservation,
} from "./pod-walk.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：关闭在配置写下之后、回执退役之前断掉（1.4.12 批 E3d，L11 G7）。第二段 close 先把 pod 从配置里拿掉，
 * 再删它的回执目录；删的那一步注入失败（进程在那里被杀的样子），配置里已没有这个 pod，回执还指着它的检出。同一个
 * 检出再给一个新 pod 的产品窗口登记，被拒 `worktree-occupied`，`details.podId` 是已关掉的那个 pod；按参考说的
 * `wakeflow_pod` recover 那个 pod，留下的回执退役，再登记被接纳，新 pod 就绪。回执都由登记工具写下，不手摆。
 * 第二个断点更早（E3d 评审 N8）：配置写下之后、退役窗口投影之前。投影检查只读配置里的窗口，留下的投影文件没有
 * 读者；回执同样留着，出路与第一个断点相同。
 */

type Cut = (
  t: TestContext,
  closedPodId: string,
  windowIds: readonly string[],
) => (error: unknown) => boolean;

/** 删回执目录时断掉。 */
const RECEIPT_CUT: Cut = (t, closedPodId) => {
  const removeTree = filesystemMutation.removeTree;
  t.mock.method(filesystemMutation, "removeTree", async (target: string) => {
    if (target.includes(`${path.sep}pods${path.sep}${closedPodId}`)) {
      throw Object.assign(new Error("injected crash before the receipt retirement"), {
        code: "EIO",
      });
    }
    return removeTree.call(filesystemMutation, target);
  });
  return (error) =>
    isWakeflowError(error) &&
    `${error.code}/${error.reason}` === "io-failure/receipt-retire-directory";
};

/** 读第一份要退役的投影时断掉：一个不是投影错误的失败，安静的退役不吞它，像进程在那里被杀。 */
const PROJECTION_CUT: Cut = (t, _closedPodId, windowIds) => {
  const crash = new Error("injected crash before the projection retirement");
  const inspect = RootedDirectory.prototype.inspectResourceOrNull;
  t.mock.method(
    RootedDirectory.prototype,
    "inspectResourceOrNull",
    function (this: RootedDirectory, ...args: Parameters<typeof inspect>) {
      const ref = String(args[0]);
      if (ref.includes("/window-runtime/") && windowIds.some((id) => ref.includes(id))) throw crash;
      return inspect.apply(this, args);
    },
  );
  return (error) => isWakeflowError(error) && error.code === "unexpected" && error.cause === crash;
};

async function status(workspace: JudgmentWorkspace) {
  return STATUS_TOOL.run(CODEX, { root: workspace.root }, JUDGMENT_CLOCK);
}

async function walk(t: TestContext, cut: Cut): Promise<void> {
  const workspace = await createJudgmentWorkspace(t, CODEX);
  const pod = await openBothPods(workspace);
  const ready = await status(workspace);
  const feature = ready.pods.find((entry) => entry.name === "feature-x");
  const repositoryId = feature?.worktrees[0]?.repositoryId;
  if (feature === undefined || repositoryId === undefined) throw new Error("Expected feature-x.");
  const closedPodId = feature.podId;

  // 第一段、退役、删掉检出；第二段在删回执目录时断掉。
  const closing = await podApply(workspace, {
    kind: "close",
    podId: closedPodId,
    branches: [{ repositoryId, disposition: "abandoned" }],
  });
  equal(closing.disposition, "closing");
  for (const [windowId, binding] of pod.bindings) {
    await decommissionCodexWindow(workspace, windowId, binding);
  }
  runGit(workspace.product, "worktree", "remove", "--force", pod.checkout.checkout);
  const crashed = cut(t, closedPodId, [...pod.bindings.keys()]);
  await rejects(podApply(workspace, { kind: "close", podId: closedPodId, branches: [] }), crashed);
  t.mock.restoreAll();
  deepEqual(
    (await status(workspace)).pods.map((entry) => entry.podId).includes(closedPodId),
    false,
    "the configuration was written before the crash",
  );

  // 新 pod，同一个检出：Controller 与 Design 登记，产品窗口被拒 worktree-occupied。
  const created = await podApply(workspace, {
    kind: "create",
    name: "feature-y",
    idempotencyKey: "pod-after-crash",
  });
  const windowOf = (role: string): JudgmentWindow => {
    const window = created.windows.find((entry) => entry.role === role);
    if (window === undefined) throw new Error(`feature-y lacks ${role}`);
    return { windowId: window.windowId, role, podName: "feature-y", root: workspace.root };
  };
  await openCodexWindow(workspace, windowOf("controller"));
  await openCodexWindow(workspace, windowOf("design"));
  runGit(
    workspace.product,
    "worktree",
    "add",
    "--quiet",
    pod.checkout.checkout,
    "wakeflow-feature-x",
  );
  const product = windowOf("product");
  await rejects(openCodexWindow(workspace, product, worktreeObservation(pod.checkout)), (error) => {
    if (!isWakeflowError(error)) return false;
    deepEqual(
      [error.code, error.reason, error.toPublicDetails().details],
      ["precondition-failed", "worktree-occupied", { podId: closedPodId }],
    );
    return true;
  });

  // 没有开着的 pod 叫那个 podId：recover 它，留下的回执退役；再登记被接纳，Test 窗口登记之后新 pod 就绪。
  const recovered = await POD_TOOL.run(
    CODEX,
    { root: workspace.root, mode: "recover", podId: closedPodId },
    JUDGMENT_CLOCK,
  );
  deepEqual(
    recovered.kind === "WakeflowPodMutation" && [recovered.disposition, recovered.retiredReceipts],
    ["retired", 1],
  );
  await openCodexWindow(workspace, product, worktreeObservation(pod.checkout));
  await openCodexWindow(workspace, windowOf("test"));
  const after = await status(workspace);
  equal(after.pods.find((entry) => entry.podId === created.pod?.podId)?.state, "ready");
}

test(
  "第二段 close 在删回执目录时断掉：同一检出登记被拒 worktree-occupied，recover 那个 pod 之后登记被接纳、新 pod 就绪",
  {
    timeout: 90_000,
  },
  (t) => walk(t, RECEIPT_CUT),
);

test("第二段 close 在退役投影之前断掉：出路相同", { timeout: 90_000 }, (t) =>
  walk(t, PROJECTION_CUT),
);
