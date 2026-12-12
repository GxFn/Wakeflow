import { equal } from "node:assert/strict";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { POD_TOOL } from "../../../src/capabilities/pod/tool.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  addFeatureCheckout,
  JUDGMENT_CLOCK,
  type JudgmentWindow,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  removeFeatureCheckout,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";

/**
 * 经公共工具走一个 worktree pod 的一生（1.4.12 批 E3d）：Codex 线程在工作区根里开始（session-start 经真实的观察器
 * 写下），登记工具 inspect 再 register，产品窗口带检出的 git 原文，所以回执由登记工具写下；关闭是 pod 工具的两段，
 * 中间逐窗口退役、`git worktree remove` 删掉检出。工作区来自 `window-judgment-workspace.fixture.ts`。夹具只准备，
 * 断言在用例里。
 */

export const CODEX = CODEX_TEST_HOST_RUNTIME;

export type WalkBinding = Readonly<{ bindingId: string; bindingDigest: string }>;

export const POD_ROLES = Object.freeze(["controller", "design", "product", "test"] as const);

/** 窗口的 Codex 线程：每个窗口一段，按 `pod-角色` 命名。 */
export function threadOf(window: JudgmentWindow): string {
  return `codex-thread:${window.podName}-${window.role}`;
}

/** 一个 Codex 线程在工作区根里开始，登记工具 inspect 再 register；`observation` 是 worktree 原文（产品窗口）。 */
export async function openCodexWindow(
  workspace: JudgmentWorkspace,
  window: JudgmentWindow,
  observation: Readonly<Record<string, unknown>> = {},
): Promise<WalkBinding> {
  const sessionId = threadOf(window);
  await writeJudgmentRecord(workspace, {
    hostId: "codex",
    event: "session-start",
    sessionId,
    cwd: workspace.root,
    at: "2026-12-01T09:00:00.000Z",
  });
  return registerJudgmentWindow(
    workspace,
    CODEX,
    window.windowId,
    { kind: "codex-thread", value: sessionId },
    observation,
  );
}

/** 产品窗口登记要的 worktree 原文（Codex 带执行根）。 */
export function worktreeObservation(checkout: ReturnType<typeof addFeatureCheckout>) {
  return {
    worktree: {
      porcelain: checkout.porcelain,
      commonDir: checkout.commonDir,
      executionRoot: checkout.checkout,
    },
  };
}

export async function decommissionCodexWindow(
  workspace: JudgmentWorkspace,
  windowId: string,
  binding: WalkBinding,
): Promise<void> {
  const result = await WINDOW_BINDING_TOOL.run(
    CODEX,
    {
      root: workspace.root,
      operation: "decommission",
      windowId,
      expectedBindingId: binding.bindingId,
      expectedBindingDigest: binding.bindingDigest,
      closure: {
        preClose: { kind: "codex-thread", status: "active" },
        closeResult: { status: "closed" },
        postClose: { kind: "codex-thread", status: "archived" },
      },
    },
    JUDGMENT_CLOCK,
  );
  if (result.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected a mutation.");
  equal(result.disposition, "decommissioned");
}

/** pod 工具的一次变更：预览就绪，按预览的摘要应用。 */
export async function podApply(
  workspace: JudgmentWorkspace,
  intent: Readonly<Record<string, unknown>>,
) {
  const preview = await POD_TOOL.run(
    CODEX,
    { root: workspace.root, mode: "preview", intent },
    JUDGMENT_CLOCK,
  );
  if (preview.kind !== "WakeflowPodPreview" || preview.planDigest === null) {
    throw new Error(`Expected a ready pod plan: ${JSON.stringify(preview).slice(0, 400)}`);
  }
  const applied = await POD_TOOL.run(
    CODEX,
    { root: workspace.root, mode: "apply", intent, planDigest: preview.planDigest },
    JUDGMENT_CLOCK,
  );
  if (applied.kind !== "WakeflowPodMutation") throw new Error(applied.kind);
  return applied;
}

export interface ReadyFeaturePod {
  readonly checkout: ReturnType<typeof addFeatureCheckout>;
  readonly bindings: ReadonlyMap<string, WalkBinding>;
}

/** 两个 pod 的八个窗口都登记好（`feature-x` 的产品窗口带检出）：`feature-x` 就绪。 */
export async function openBothPods(workspace: JudgmentWorkspace): Promise<ReadyFeaturePod> {
  const bindings = new Map<string, WalkBinding>();
  for (const role of POD_ROLES)
    await openCodexWindow(workspace, judgmentWindow(workspace, "main", role));
  const checkout = addFeatureCheckout(workspace);
  for (const role of POD_ROLES) {
    const window = judgmentWindow(workspace, "feature-x", role);
    const observation = role === "product" ? worktreeObservation(checkout) : {};
    bindings.set(window.windowId, await openCodexWindow(workspace, window, observation));
  }
  return { checkout, bindings };
}

/** 关掉 `feature-x`：第一段带一条分支处置，逐窗口退役，删掉检出，第二段 close（返回它的结果）。 */
export async function closeFeaturePod(
  workspace: JudgmentWorkspace,
  podId: string,
  repositoryId: string,
  pod: Readonly<ReadyFeaturePod>,
) {
  const closing = await podApply(workspace, {
    kind: "close",
    podId,
    branches: [{ repositoryId, disposition: "abandoned" }],
  });
  equal(closing.disposition, "closing");
  for (const [windowId, binding] of pod.bindings) {
    await decommissionCodexWindow(workspace, windowId, binding);
  }
  removeFeatureCheckout(workspace, pod.checkout.checkout);
  return podApply(workspace, { kind: "close", podId, branches: [] });
}
