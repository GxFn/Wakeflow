import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { TestContext } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { POD_TOOL } from "../../../src/capabilities/pod/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import type { WakeflowHostRuntime } from "../../../src/workspace/host/wakeflow-host.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { runGit } from "../../support/git-fixture.js";
import {
  type ObservedHookInput,
  writeObservedHookRecord,
} from "../../support/observed-hook-record.js";

/**
 * 窗口判断的工作区夹具（1.4.10 批 1）：status 与登记工具的 inspect 在同一种工作区上测——一个主 pod（四个窗口），
 * 一个 worktree pod `feature-x`（四个窗口，产品窗口的检出用真实的 `git worktree add` 造出），兄弟产品仓库带一个
 * 提交。宿主由测试代替：hook 记录经真实的观察器写下（1.4.12 T0b），观察器在那个状态下不写的记录夹具拒绝。夹具只准备，
 * 断言在用例里。
 *
 * Claude Code 的 fresh-initialize 把状态栏命令连同工作区的绝对路径写进本地设置，基线不可搬家，所以逐用例初始化
 * （与 `status-cleared-window.test.ts` 相同）。
 */

export const JUDGMENT_CLOCK = Object.freeze({
  clock: () => parseUtcInstant("2026-12-01T10:00:00.000Z"),
});

export interface JudgmentWindow {
  readonly windowId: string;
  readonly role: string;
  readonly podName: string;
  /** 窗口的执行根（绝对路径）：程序根、支撑面或产品仓库；worktree pod 的产品窗口是主检出（检出另给）。 */
  readonly root: string;
}

export interface JudgmentWorkspace {
  readonly base: string;
  readonly root: string;
  readonly product: string;
  readonly rooted: RootedDirectory;
  readonly windows: readonly JudgmentWindow[];
}

export function judgmentWindow(
  workspace: JudgmentWorkspace,
  podName: string,
  role: string,
): JudgmentWindow {
  const window = workspace.windows.find(
    (entry) => entry.podName === podName && entry.role === role,
  );
  if (window === undefined) throw new Error(`fixture lacks the ${podName}/${role} window`);
  return window;
}

/** 窗口标识换成 `pod/角色`，Demand 与认领的标识换成种类：每次初始化的标识都是新的，期望里写标签。 */
export function labelIdentifiers(workspace: JudgmentWorkspace, value: unknown): string {
  let text = JSON.stringify(value);
  for (const window of workspace.windows) {
    text = text.split(window.windowId).join(`<${window.podName}/${window.role}>`);
  }
  return text.replace(/demand_[0-9a-f-]{36}/gu, "<demand>");
}

async function maintain(runtime: Readonly<WakeflowHostRuntime>, root: string, request: unknown) {
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(runtime, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection: request },
  });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error("Expected a ready Fresh plan.");
  }
  await MAINTAIN_WORKSPACE_TOOL.run(runtime, {
    root,
    action: "fresh-initialize",
    mode: "apply",
    request: { selection: request },
    planDigest: preview.planDigest,
  });
}

async function createPod(runtime: Readonly<WakeflowHostRuntime>, root: string): Promise<void> {
  const intent = { kind: "create", name: "feature-x", idempotencyKey: "pod-judgment" };
  const preview = await POD_TOOL.run(runtime, { root, mode: "preview", intent }, JUDGMENT_CLOCK);
  const planDigest = (preview as { readonly planDigest?: string | null }).planDigest;
  if (typeof planDigest !== "string") throw new Error("Expected a ready pod plan.");
  await POD_TOOL.run(runtime, { root, mode: "apply", intent, planDigest }, JUDGMENT_CLOCK);
}

function windowsOf(root: string): readonly JudgmentWindow[] {
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const podName = new Map(config.pods.map((pod) => [pod.podId, pod.name] as const));
  return config.topology.windows.map((window) => {
    const placement =
      window.root.kind === "program"
        ? "."
        : window.root.kind === "repository"
          ? "../ProductA"
          : (config.topology.supportSurfaces.find(
              (surface) =>
                window.root.kind === "support-surface" &&
                surface.surfaceId === window.root.surfaceId,
            )?.path ?? ".");
    return {
      windowId: window.windowId,
      role: window.role,
      podName: podName.get(window.podId) ?? "?",
      root: realpathSync(path.resolve(root, placement)),
    };
  });
}

/**
 * 一次性工作区：`runtime` 做 fresh-initialize 与建 pod；`hosts` 是配置的 `hosts` 段（选 Claude 的传输时用）；
 * `pod: false` 只留主 pod（一个 pod 的工作区）。
 */
export async function createJudgmentWorkspace(
  t: TestContext,
  runtime: Readonly<WakeflowHostRuntime>,
  hosts?: Readonly<Record<string, unknown>>,
  options: Readonly<{ pod?: boolean }> = {},
): Promise<JudgmentWorkspace> {
  const base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-window-judgment-")));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = path.join(base, "Workspace");
  const product = path.join(base, "ProductA");
  mkdirSync(root);
  mkdirSync(product);
  runGit(root, "init", "--quiet");
  runGit(product, "init", "--quiet", "--initial-branch=main");
  runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  if (hosts !== undefined) (selection as Record<string, unknown>).hosts = hosts;
  await maintain(runtime, root, selection);
  if (options.pod !== false) await createPod(runtime, root);
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  return { base, root, product, rooted, windows: windowsOf(root) };
}

export type JudgmentRecord = ObservedHookInput;

/** 一件宿主事件经观察器写进工作区（`tests/support/observed-hook-record.ts`）；观察器写不出的抛错。 */
export async function writeJudgmentRecord(
  workspace: JudgmentWorkspace,
  input: JudgmentRecord,
): Promise<void> {
  await writeObservedHookRecord(workspace.rooted, input);
}

/** `feature-x` 产品窗口的检出：`git worktree add -b wakeflow-feature-x`，返回检出路径与登记要的 git 原文。 */
export function addFeatureCheckout(workspace: JudgmentWorkspace) {
  const checkout = path.join(workspace.root, ".wakeflow-test-worktrees", "wt-feature-x");
  runGit(workspace.product, "worktree", "add", "--quiet", checkout, "-b", "wakeflow-feature-x");
  return {
    checkout: realpathSync(checkout),
    porcelain: runGit(checkout, "worktree", "list", "--porcelain"),
    commonDir: runGit(checkout, "rev-parse", "--git-common-dir").trim(),
  };
}

/** 检出被删掉（open-items Y26）：`git worktree remove`，分支留着——这是常见的情形。 */
export function removeFeatureCheckout(workspace: JudgmentWorkspace, checkout: string): void {
  runGit(workspace.product, "worktree", "remove", "--force", checkout);
}

export async function inspectWindow(
  workspace: JudgmentWorkspace,
  runtime: Readonly<WakeflowHostRuntime>,
  windowId: string,
) {
  const result = await WINDOW_BINDING_TOOL.run(
    runtime,
    { root: workspace.root, operation: "inspect", windowId },
    JUDGMENT_CLOCK,
  );
  if (result.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return result;
}

/** 登记一个窗口：`observation` 是宿主那一段（tmux 坐标、桌面会话 id 或 worktree 原文），句柄与意图摘要由这里补上。 */
export async function registerJudgmentWindow(
  workspace: JudgmentWorkspace,
  runtime: Readonly<WakeflowHostRuntime>,
  windowId: string,
  handle: Readonly<{ readonly kind: string; readonly value: string }>,
  observation: Readonly<Record<string, unknown>>,
) {
  const inspected = await inspectWindow(workspace, runtime, windowId);
  const result = await WINDOW_BINDING_TOOL.run(
    runtime,
    {
      root: workspace.root,
      operation: "register",
      windowId,
      observation: {
        handle,
        launchIntentDigest: inspected.launchIntent.intentDigest,
        observedAt: "2026-12-01T09:00:30.000Z",
        ...observation,
      },
    },
    JUDGMENT_CLOCK,
  );
  if (result.kind !== "WakeflowWindowBindingMutation" || result.binding === null) {
    throw new Error("Expected a registered binding.");
  }
  return result.binding;
}
