import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { createWakeflowCallerWindowResolver } from "../../src/entrypoints/wakeflow-caller-window.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { createWakeflowMcpServer } from "../../src/entrypoints/wakeflow-public-mcp-server.js";
import type { WakeflowHostRuntime } from "../../src/workspace/host/wakeflow-host.js";
import {
  addFeatureCheckout,
  createJudgmentWorkspace,
  type JudgmentWorkspace,
  judgmentWindow,
  writeJudgmentRecord,
} from "../capabilities/observation/window-judgment-workspace.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../governance/ledger/requirement-package.fixture.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import {
  connectWakeflowMcpServerForTest,
  wakeflowMcpTextContent,
} from "./wakeflow-public-mcp-server.fixture.js";

/**
 * 调用者 pod 的公共工具夹具（1.4.12 批 E3a）：一个 Claude Code 工作区（tmux 传输；也可以是 Codex），主 pod `main`
 * 与可选的工作树 pod `feature-x`（`window-judgment-workspace.fixture.ts`）。宿主由测试代替：每个窗口的开始记录经真实的观察器写下、
 * 带一个选定的宿主进程号，绑定由公共登记工具做；每个"窗口里的服务进程"是一个经内存 Transport 连上的生产服务体，
 * 它的调用者解析器以那个进程号为父进程——与组合根同一个构造（`wakeflow-public-mcp-server.ts`）。两个 Controller
 * 的工作目录都是工作区根，只有父进程号把它们分开（e3a 探针看到的就是这样）。夹具只准备，断言在用例里。
 */

const CALLER_RUNTIME: Readonly<WakeflowHostRuntime> = CLAUDE_CODE_TEST_HOST_RUNTIME;

/** 服务进程启动的时刻：开始记录在它之前十秒，落在解析器的容差之内。 */
const SERVER_STARTED_AT = Date.parse("2026-12-01T09:00:10.000Z");
const STARTED_RECORD_AT = "2026-12-01T09:00:00.000Z";

/** 每个窗口的宿主进程号：服务进程的父进程。没有绑定任何窗口的进程号给"认不出的调用者"。 */
export const PIDS = Object.freeze({
  mainController: 4101,
  mainDesign: 4102,
  mainProduct: 4103,
  mainTest: 4104,
  podController: 4201,
  podDesign: 4202,
  podProduct: 4203,
  podTest: 4204,
  unrecognised: 4999,
});

export interface CallerWorkspace extends JudgmentWorkspace {
  readonly runtime: Readonly<WakeflowHostRuntime>;
  readonly repositoryId: string;
  readonly podIds: Readonly<Record<string, string>>;
}

export type CallerRole = "controller" | "design" | "product" | "test";

let pane = 0;

function tmuxCoordinates() {
  pane += 1;
  return { socketName: null, sessionName: "wakeflow", windowId: `@${pane}`, paneId: `%${pane}` };
}

function configOf(root: string) {
  return parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
}

/** 一次性工作区；`pod: false` 只有主 pod，`runtime` 缺省是 Claude Code。 */
export async function callerWorkspace(
  t: TestContext,
  options: Readonly<{ pod?: boolean; runtime?: Readonly<WakeflowHostRuntime> }> = {},
): Promise<CallerWorkspace> {
  const runtime = options.runtime ?? CALLER_RUNTIME;
  const workspace = await createJudgmentWorkspace(t, runtime, undefined, options);
  const config = configOf(workspace.root);
  const product = config.topology.windows.find((window) => window.role === "product");
  if (product?.root.kind !== "repository") throw new Error("fixture lacks a product window");
  return Object.freeze({
    ...workspace,
    runtime,
    repositoryId: product.root.repositoryId,
    podIds: Object.freeze(Object.fromEntries(config.pods.map((pod) => [pod.name, pod.podId]))),
  });
}

export interface Caller {
  /** 调一个工具并要求成功，返回结构化结果。 */
  readonly call: <Result = Record<string, unknown>>(
    name: string,
    args: Readonly<Record<string, unknown>>,
  ) => Promise<Result>;
  /** 调一个工具并要求它被拒，返回错误信封里的 `code` 与 `reason`。 */
  readonly refusal: (
    name: string,
    args: Readonly<Record<string, unknown>>,
  ) => Promise<Readonly<{ code: string; reason: string }>>;
  /** 原样的工具结果（成功或被拒的文本），用来逐字节比较。 */
  readonly raw: (name: string, args: Readonly<Record<string, unknown>>) => Promise<string>;
}

/**
 * 一个窗口里的服务进程：生产服务体（全部公共工具、按工作目录的角色门），调用者解析器的父进程号是 `pid`，是否
 * 启用按宿主值的 `callerResolution`（与组合根同一个构造）。同一个连接里的每次调用都经同一个解析器——它的记忆与
 * 组合根里一个服务进程的一生相同。
 */
export async function connectCaller(
  t: TestContext,
  pid: number,
  runtime: Readonly<WakeflowHostRuntime> = CALLER_RUNTIME,
): Promise<Caller> {
  const callerWindows = createWakeflowCallerWindowResolver({
    hostId: runtime.current.hostId,
    enabled: runtime.current.callerResolution === "server-parent-process",
    parentPid: pid,
    startedAt: SERVER_STARTED_AT,
  });
  const { client, close } = await connectWakeflowMcpServerForTest(
    createWakeflowMcpServer(runtime, "1.0.0-test", null, WAKEFLOW_PUBLIC_TOOLS, callerWindows),
  );
  t.after(close);
  const raw = async (name: string, args: Readonly<Record<string, unknown>>) =>
    wakeflowMcpTextContent(await client.callTool({ name, arguments: args }));
  return Object.freeze({
    raw,
    call: async <Result>(name: string, args: Readonly<Record<string, unknown>>) => {
      const result = await client.callTool({ name, arguments: args });
      if (result.isError === true) throw new Error(`${name}: ${wakeflowMcpTextContent(result)}`);
      return result.structuredContent as Result;
    },
    refusal: async (name: string, args: Readonly<Record<string, unknown>>) => {
      const result = await client.callTool({ name, arguments: args });
      if (result.isError !== true) {
        throw new Error(`${name} was expected to refuse: ${wakeflowMcpTextContent(result)}`);
      }
      const envelope = JSON.parse(wakeflowMcpTextContent(result)) as {
        error: { code: string; reason: string };
      };
      return Object.freeze({ code: envelope.error.code, reason: envelope.error.reason });
    },
  });
}

/** 一个宿主进程开始的会话（每个进程一段）。 */
export function sessionOf(pid: number): string {
  return `c0ffee00-0000-4000-8000-${String(pid).padStart(12, "0")}`;
}

/**
 * 开一个窗口并登记：它的会话以 `pid` 为宿主进程开始（观察器写下的 session-start），`setup` 经公共登记工具 inspect 再
 * register。工作树 pod 的产品窗口先用 `git worktree add` 造出检出，会话在检出里开始，登记带 worktree 的原文。
 */
async function openWindow(
  workspace: CallerWorkspace,
  setup: Caller,
  podName: string,
  role: CallerRole,
  pid: number,
): Promise<string> {
  const window = judgmentWindow(workspace, podName, role);
  const worktree = podName !== "main" && role === "product" ? addFeatureCheckout(workspace) : null;
  const claude = workspace.runtime.current.hostId === "claude-code";
  // Controller 都在工作区根里开始（主 pod 与工作树 pod 一样），工作目录分不出它们；Codex 的每个窗口都在项目根里。
  const cwd = claude ? (worktree?.checkout ?? window.root) : workspace.root;
  const sessionId = sessionOf(pid);
  // Codex 不报启动来源（调研 L13）。
  await writeJudgmentRecord(workspace, {
    hostId: workspace.runtime.current.hostId,
    event: "session-start",
    sessionId,
    cwd,
    at: STARTED_RECORD_AT,
    ...(claude ? { startSource: "startup" } : {}),
    hostProcessId: pid,
  });
  const inspected = await setup.call<{ launchIntent: { intentDigest: string } }>(
    "wakeflow_register_window_binding",
    { root: workspace.root, operation: "inspect", windowId: window.windowId },
  );
  await setup.call("wakeflow_register_window_binding", {
    root: workspace.root,
    operation: "register",
    windowId: window.windowId,
    observation: {
      handle: { kind: claude ? "claude-session" : "codex-thread", value: sessionId },
      launchIntentDigest: inspected.launchIntent.intentDigest,
      observedAt: "2026-12-01T09:00:30.000Z",
      ...(claude ? { tmux: tmuxCoordinates() } : {}),
      ...(worktree === null
        ? {}
        : {
            worktree: {
              porcelain: worktree.porcelain,
              commonDir: worktree.commonDir,
              ...(claude ? {} : { executionRoot: worktree.checkout }),
            },
          }),
    },
  });
  return window.windowId;
}

const ROLES: readonly CallerRole[] = ["controller", "design", "product", "test"];

/** 一个 pod 的四个窗口都开起来并登记（不留未登记的窗口，status 的头不被登记动作占去）。 */
export async function openPod(
  workspace: CallerWorkspace,
  setup: Caller,
  podName: string,
  pids: Readonly<Record<CallerRole, number>>,
): Promise<void> {
  for (const role of ROLES) await openWindow(workspace, setup, podName, role, pids[role]);
}

export const MAIN_PIDS = Object.freeze({
  controller: PIDS.mainController,
  design: PIDS.mainDesign,
  product: PIDS.mainProduct,
  test: PIDS.mainTest,
});

export const POD_PIDS = Object.freeze({
  controller: PIDS.podController,
  design: PIDS.podDesign,
  product: PIDS.podProduct,
  test: PIDS.podTest,
});

export interface PublishedPackage {
  readonly requirementId: string;
  readonly recordDigest: string;
}

/** Design 发布一份 controller-only 的需求包（设计面里的两份草稿，确认之后再预览一次拿 planDigest）。 */
export async function publishPackage(
  workspace: CallerWorkspace,
  design: Caller,
  name: string,
): Promise<PublishedPackage> {
  const config = configOf(workspace.root);
  const surface = config.topology.supportSurfaces.find((entry) => entry.capability === "design");
  if (surface === undefined) throw new Error("fixture lacks a design surface");
  const drafts = path.join(workspace.root, surface.path, "drafts", name);
  mkdirSync(drafts, { recursive: true });
  writeFileSync(path.join(drafts, "requirement.md"), FIXTURE_REQUIREMENT_MARKDOWN, { mode: 0o644 });
  writeFileSync(path.join(drafts, "landing.md"), FIXTURE_LANDING_MARKDOWN, { mode: 0o644 });
  const packageInput = {
    designSurfaceId: surface.surfaceId,
    title: `Package ${name}`,
    demandType: "requirement",
    priority: "P2",
    originWindowId: judgmentWindow(workspace, "main", "design").windowId,
    testingDecision: { mode: "controller-only", summary: "The Controller checks the result." },
    requirementPath: `drafts/${name}/requirement.md`,
    landingPath: `drafts/${name}/landing.md`,
    confirmation: { confirmedAt: "2026-12-01T09:10:00.000Z" },
  };
  const request = { root: workspace.root, action: "publish", package: packageInput };
  const preview = await design.call<{ planDigest: string | null; blockers: string[] }>(
    "wakeflow_publish_requirement",
    { ...request, mode: "preview" },
  );
  if (preview.planDigest === null) {
    throw new Error(`publication preview blocked: ${preview.blockers.join(",")}`);
  }
  const applied = await design.call<{ package: PublishedPackage }>("wakeflow_publish_requirement", {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  return Object.freeze({
    requirementId: applied.package.requirementId,
    recordDigest: applied.package.recordDigest,
  });
}

export const DEMAND_TEXT = Object.freeze({
  title: "Caller pod demand",
  goal: "Implement the confirmed requirement.",
  completionDefinition: "The confirmed implementation is accepted.",
});

/** 规划一个实现目标的任务包：锚到需求包的两条验收标准。 */
export function taskPackageFor(workspace: CallerWorkspace, published: PublishedPackage) {
  return {
    assignment: { repositoryId: workspace.repositoryId },
    workType: "implementation",
    objective: "Implement the confirmed requirement.",
    confirmedContext: ["The requirement package is confirmed."],
    selectedAuthorityMemberRefs: [
      `requirements/${published.requirementId}/requirement.md`,
      `requirements/${published.requirementId}/landing.md`,
    ],
    boundaries: {
      inScope: ["The smallest change that meets the goal."],
      outOfScope: ["Anything beyond the goal."],
      forbidden: ["Changing another repository."],
    },
    completionExpectations: ["Both acceptance criteria hold.", "The change is committed."],
    commitExpectation: "commit",
    acceptanceAnchors: ["ac-1", "ac-2"].map((itemId) => ({
      anchorId: itemId,
      claim: `Criterion ${itemId} holds.`,
      probe: "Check the change against this criterion.",
      expected: "The criterion holds as written.",
      requirementRef: {
        recordDigest: published.recordDigest,
        sectionAnchor: "acceptance-criteria",
        itemId,
      },
    })),
    lineage: null,
    sectionAnchors: ["goal"],
  };
}

/** 快速 Demand 的请求（预览）。 */
export function quickRequest(
  workspace: CallerWorkspace,
  overrides: Readonly<Record<string, unknown>> = {},
) {
  return {
    root: workspace.root,
    mode: "preview",
    repositoryId: workspace.repositoryId,
    title: "Add an install line to the README",
    request: "Add one install command at the top of the README.",
    doneWhen: ["The README starts with an install command"],
    ...overrides,
  };
}

/** 快速 Demand 的应用请求：带预览给的摘要与使用者确认的时刻。 */
export function quickApply(workspace: CallerWorkspace, planDigest: string | null) {
  return quickRequest(workspace, {
    mode: "apply",
    planDigest,
    confirmation: { confirmedAt: "2026-12-01T09:10:00.000Z" },
  });
}

/** 看板上各状态的包数（列表视图的计数）。 */
export async function boardCounts(workspace: CallerWorkspace, caller: Caller) {
  const list = await caller.call<{ counts: Record<string, number> }>("wakeflow_inspect_board", {
    root: workspace.root,
    view: "list",
  });
  return list.counts;
}

/**
 * 结果里每次运行都不同的值换成标签：窗口按 `pod/角色`，pod 按名字，其余标识与摘要按种类与首次出现的次序，时刻一律
 * `<instant>`（服务体用真实时钟），临时根换成 `<base>`。
 */
export function labelled(workspace: CallerWorkspace, value: unknown): unknown {
  let text = JSON.stringify(value).split(workspace.base).join("<base>");
  text = text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/gu, "<instant>");
  for (const window of workspace.windows) {
    text = text.split(window.windowId).join(`<${window.podName}/${window.role}>`);
  }
  for (const [name, podId] of Object.entries(workspace.podIds)) {
    text = text.split(podId).join(`<pod:${name}>`);
  }
  text = text.split(workspace.repositoryId).join("<repository>");
  const seen = new Map<string, string>();
  text = text.replace(
    /\b(sha256:[0-9a-f]{64}|[0-9a-f]{40}|[a-z][a-z_-]*_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})\b/gu,
    (match) => {
      const known = seen.get(match);
      if (known !== undefined) return known;
      const kind = match.startsWith("sha256:")
        ? "digest"
        : /^[0-9a-f]{40}$/u.test(match)
          ? "commit"
          : match.slice(0, match.length - 37);
      const label = `<${kind}-${[...seen.values()].filter((entry) => entry.startsWith(`<${kind}-`)).length + 1}>`;
      seen.set(match, label);
      return label;
    },
  );
  return JSON.parse(text);
}
