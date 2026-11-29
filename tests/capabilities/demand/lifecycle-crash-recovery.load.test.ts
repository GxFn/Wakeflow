import { deepEqual, equal, ok } from "node:assert/strict";
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  rmSync,
} from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  CANCEL_DEMAND_TOOL,
  COMPLETE_DEMAND_TOOL,
  CONTINUE_DEMAND_TOOL,
} from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import type { WakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { DEMAND_REBUILDABLE_DIRECTORY_REFS } from "../../../src/governance/demand/demand-interruption.js";
import {
  DEMAND_EVENT_APPEND_CANDIDATES_ROOT_REF,
  DEMAND_EVENT_STREAM_COMMITS_ROOT_REF,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-paths.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  demandArchivesRootRef,
  demandFinalRootRef,
  demandLifecycleJournalRef,
  requirementClaimStateRef,
  WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
  workClaimRef,
} from "../../../src/kernel/layout.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
  prepareFixtureDelivery,
} from "../../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../../governance/lifecycle/demand-completion-service.fixture.js";
import { PLANNING_REQUIREMENT_ID } from "../../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { disposableRoot } from "../../support/temp-root.js";
import { startRecordingCrashProcess } from "./lifecycle-crash-recovery.fixture.js";

/**
 * 级别 2（能力），真实进程：完成、取消、续接在各个落盘点被 SIGKILL，之后删掉步骤日志，只照
 * `wakeflow_status` 点名的做（open-items B21，裁决 R9；设计第 2 节的状态表与第 5.2 节）。
 *
 * 同进程的 `lifecycle-journal-damage-*` 用注入停在每一步之后；这里起一个真实的 MCP 服务，在 apply 进行到
 * 这份工作区副本里第 N 次父目录同步时让它写下标记、停住，测试随即 SIGKILL 它
 * （`lifecycle-crash-recovery.fixture.ts`，与 `sync-crash-process` 同一道屏障）。屏障停住的是唯一一条在做事
 * 的异步链；标记出现时与杀掉之后，工作区与账本的指纹（每个条目的路径、大小、修改时间）相同，所以进程死在
 * 第 N 次落盘之后，没有再往前走。然后删掉日志——最难的情形，没有任何提示——按磁盘上的事实给这个点归到
 * 设计表的一行，跟着 status 点名的工具与标识走（点名维护就先对账），断言：
 *
 * - status 点名的 recover 与这一行在设计表里的出口一致；什么都不欠的行不点名：T0（终态事件还没写，重做
 *   一次完成）、T5 与 done（根已退役）、K0（续接还没动根）、K3 与 done（认领已要回）；其中进程死在派生页面
 *   刷新完之前的点，工作区一级点名维护（基线收敛过，此前不点名）；
 * - 一次 recover 到达表里的终态：归档、认领置终态、根与日志都不在、没有 `.retire-`/`.restore-`；续接
 *   事件已写时要回认领、根是活动的；续接事件没写时退回归档（根不在、归档原样、认领 archived）；
 * - 跟着 status 走完（它点名维护时照做一次对账：派生页面过期时它就点名维护）之后，没被打断的同一个事务
 *   之后通过的 verify 门，这时也都通过；
 * - 再来一次 recover：完成或取消（以及由 complete 接手的退回）回同一份回执，续接答
 *   `not-found/journal-absent`；退回之后可以再续接一次；
 * - 每个事务有一个点再留着日志跑一遍：照日志重放，到达同一个终态。
 *
 * 要杀的点取自同一个事务没被打断的一遍记下的落盘顺序：每一次同步都杀，只有两段例外——候选树（归档的
 * `.candidate-`、放回的 `.restore-`）里逐个文件的同步只杀第一次与最后一次（中间每一次留下的都是同一行：
 * 建了一半、名字是临时的候选树），删日志之前刷新派生页面（看板索引、账本里的人读页面、活动投影）的同步
 * 也只杀第一次与最后一次（中间每一次留下的都是同一行：日志还在、页面刷了一部分）。删日志是最后一个落盘
 * 步骤，之后若还有同步（外壳那一轮投影刷新，页面已经是新的就不写）只杀第一次与最后一次。中间那些点的
 * 盘面由同进程的矩阵覆盖。取消与完成走同一串落盘点，这里只杀取消自己的那一步：认领撤回之后窗口的工作
 * 声明还在、与声明刚放掉的两刻。
 */

// 本进程里的夹具、收场与重做不付 fsync；被杀的是另起的真实 MCP 进程，它照生产的耐久性落盘，屏障就挂在
// 它的父目录同步上。SIGKILL 不丢页缓存，所以这里验证的是各步的先后，不是掉电。
useDisposableDurability();

const UNUSABLE = "lifecycle-journal-unusable";
const PENDING = "lifecycle-journal-pending";
const CANCEL_REASON = "No longer wanted.";
const CONTINUATION = { kind: "optimization", summary: "Tighten the focused checks." } as const;

type RecoverTool =
  | "wakeflow_complete_demand"
  | "wakeflow_cancel_demand"
  | "wakeflow_continue_demand";

const RECOVER_TOOLS = {
  wakeflow_complete_demand: COMPLETE_DEMAND_TOOL,
  wakeflow_cancel_demand: CANCEL_DEMAND_TOOL,
  wakeflow_continue_demand: CONTINUE_DEMAND_TOOL,
} as const;

/** 一份基线：放着 `Workspace/` 与 `wakeflow-ledger/` 的目录，每个落盘点复制一份。 */
interface Baseline {
  readonly base: string;
  readonly demandId: WakeflowDurableId<"demand">;
  /** 持有工作声明的窗口（取消的基线）；其余基线为 null。 */
  readonly windowId: string | null;
}

interface Paths {
  readonly current: string;
  readonly root: string;
  readonly journal: string;
  readonly claim: string;
  readonly archives: string;
  readonly workClaim: string | null;
}

function pathsOf(base: string, baseline: Baseline): Paths {
  const inWorkspace = (ref: string) => path.join(base, "Workspace", ...ref.split("/"));
  return {
    current: inWorkspace(WAKEFLOW_ACTIVE_CURRENT_ROOT_REF),
    root: inWorkspace(demandFinalRootRef(baseline.demandId)),
    journal: inWorkspace(demandLifecycleJournalRef(baseline.demandId)),
    claim: inWorkspace(requirementClaimStateRef(PLANNING_REQUIREMENT_ID)),
    archives: path.join(
      base,
      "wakeflow-ledger",
      ...demandArchivesRootRef(baseline.demandId).split("/"),
    ),
    workClaim: baseline.windowId === null ? null : inWorkspace(workClaimRef(baseline.windowId)),
  };
}

/** 基线的一份副本；`fs.cp` 按 umask 新建目录，私有目录的权限位按源对齐。 */
function copyOf(t: TestContext, source: string): string {
  const base = disposableRoot(t, "wakeflow-lifecycle-crash-");
  cpSync(source, base, { recursive: true, verbatimSymlinks: true, preserveTimestamps: true });
  const align = (from: string, to: string): void => {
    chmodSync(to, lstatSync(from).mode & 0o7777);
    for (const entry of readdirSync(from, { withFileTypes: true })) {
      if (entry.isDirectory()) align(path.join(from, entry.name), path.join(to, entry.name));
    }
  };
  align(source, base);
  return base;
}

/** 工作区与账本里每个条目的路径、种类、大小与修改时间：屏障时与杀掉之后应当相同。 */
function fingerprint(base: string): string {
  const lines: string[] = [];
  const visit = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      const stat = lstatSync(absolute);
      lines.push(
        `${path.relative(base, absolute)} ${entry.isDirectory()} ${stat.size} ${stat.mtimeMs}`,
      );
      if (entry.isDirectory()) visit(absolute);
    }
  };
  for (const tree of ["Workspace", "wakeflow-ledger"]) visit(path.join(base, tree));
  return lines.sort().join("\n");
}

/** 判定这个点在设计表里是哪一行要的磁盘事实。 */
interface Facts {
  readonly journal: boolean;
  readonly root: boolean;
  readonly commits: number;
  readonly appendCandidates: number;
  readonly rebuildable: number;
  readonly archives: readonly string[];
  readonly claim: string;
  readonly retire: number;
  readonly restore: number;
  readonly workClaim: boolean | null;
}

function entries(directory: string): readonly string[] {
  return existsSync(directory) ? readdirSync(directory) : [];
}

function factsOf(paths: Paths, demandId: string): Facts {
  const inRoot = (ref: string) => path.join(paths.root, ...ref.split("/"));
  const current = entries(paths.current);
  const claim = JSON.parse(readFileSync(paths.claim, "utf8")) as { status: string };
  return {
    journal: existsSync(paths.journal),
    root: existsSync(paths.root),
    commits: entries(inRoot(DEMAND_EVENT_STREAM_COMMITS_ROOT_REF)).length,
    appendCandidates: entries(inRoot(DEMAND_EVENT_APPEND_CANDIDATES_ROOT_REF)).length,
    rebuildable: DEMAND_REBUILDABLE_DIRECTORY_REFS.filter((ref) => existsSync(inRoot(ref))).length,
    archives: entries(paths.archives).filter((name) => /^[0-9]{10}$/u.test(name)),
    claim: claim.status,
    retire: current.filter((name) => name.startsWith(`.retire-${demandId}-`)).length,
    restore: current.filter((name) => name.startsWith(`.restore-${demandId}-`)).length,
    workClaim: paths.workClaim === null ? null : existsSync(paths.workClaim),
  };
}

/** 完成与取消的行（设计 §2.1）；T0' 是终态事件的提交已链接、追加候选还没清。 */
function terminalRow(facts: Facts, before: Facts): string {
  if (!facts.root) return facts.retire > 0 ? "T5r" : facts.journal ? "T5" : "done";
  if (facts.appendCandidates > 0) return "T0'";
  if (facts.commits === before.commits) return "T0";
  if (facts.archives.length === before.archives.length) return "T1";
  if (facts.claim === "claimed") return "T2";
  return facts.workClaim === false ? "T4" : "T3";
}

/** 续接的行（设计 §2.2）；`archived` 是归档负载里的提交数，K2' 同 T0'。 */
function continueRow(facts: Facts, archived: number): string {
  if (!facts.root) return facts.restore > 0 ? "K1c" : "K0";
  if (facts.rebuildable < DEMAND_REBUILDABLE_DIRECTORY_REFS.length) return "K1r";
  if (facts.appendCandidates > 0) return "K2'";
  if (facts.commits === archived) return "K1";
  if (facts.claim === "archived") return "K2";
  return facts.journal ? "K3" : "done";
}

type End = "archived" | "undone" | "active" | "redo";

interface Expectation {
  /** status 点名的 recover；null 时什么都不点名。 */
  readonly tool: RecoverTool | null;
  readonly end: End;
}

function terminalExpectations(tool: RecoverTool): Readonly<Record<string, Expectation>> {
  return {
    T0: { tool: null, end: "redo" },
    "T0'": { tool, end: "archived" },
    T1: { tool, end: "archived" },
    T2: { tool, end: "archived" },
    T3: { tool, end: "archived" },
    T4: { tool, end: "archived" },
    T5r: { tool, end: "archived" },
    T5: { tool: null, end: "archived" },
    done: { tool: null, end: "archived" },
  };
}

const CONTINUE_EXPECTATIONS: Readonly<Record<string, Expectation>> = {
  K0: { tool: null, end: "undone" },
  K1c: { tool: "wakeflow_complete_demand", end: "undone" },
  K1r: { tool: "wakeflow_complete_demand", end: "undone" },
  K1: { tool: "wakeflow_complete_demand", end: "undone" },
  "K2'": { tool: "wakeflow_continue_demand", end: "active" },
  K2: { tool: "wakeflow_continue_demand", end: "active" },
  K3: { tool: null, end: "active" },
  done: { tool: null, end: "active" },
};

/**
 * 要杀的点（从 1 数）：记下的每一次同步，除了候选树里逐个文件的同步与删日志之前刷新派生页面的同步（各段
 * 里只留第一次与最后一次），以及删日志之后的同步（只留第一次与最后一次）。
 */
function killPoints(syncs: readonly string[], journal: string): readonly number[] {
  const insideCandidate = (label: string | undefined) =>
    label !== undefined && /\/\.(?:candidate|restore)-[^/]+\//u.test(label);
  const page = (label: string | undefined) =>
    label !== undefined &&
    (label.endsWith("/board/index.md") ||
      label.endsWith("/.wakeflow-active/index.md") ||
      label.endsWith("/workspace-current-status.md") ||
      label.includes("/.wakeflow-active/projections/") ||
      (label.startsWith("/wakeflow-ledger/") && label.endsWith(".md")));
  const journalDeleted = syncs.lastIndexOf(journal);
  ok(journalDeleted > 0, "the recorded run deletes its journal");
  const points: number[] = [];
  syncs.forEach((label, index) => {
    if (index > journalDeleted + 1 && index < syncs.length - 1) return;
    for (const run of [insideCandidate, page]) {
      if (run(syncs[index - 1]) && run(label) && run(syncs[index + 1])) return;
    }
    points.push(index + 1);
  });
  return points;
}

/**
 * 调用的结局：成功时是可比较的回执，被拒时是 `code/reason`。`releasedClaims` 不在里面：它数的是这一次调用
 * 放掉的工作声明，放掉声明的那次 recover 是 1，之后再 recover 是 0。
 */
async function outcome(call: Promise<unknown>): Promise<string> {
  try {
    const value: Record<string, unknown> = JSON.parse(JSON.stringify(await call));
    if (!("archive" in value)) return `${value.disposition}`;
    return JSON.stringify([value.disposition, value.terminalEvent, value.archive, value.package]);
  } catch (error: unknown) {
    if (isWakeflowError(error)) return `${error.code}/${error.reason}`;
    throw error;
  }
}

function recover(root: string, tool: RecoverTool, operationId: string): Promise<unknown> {
  return RECOVER_TOOLS[tool].run(CODEX_TEST_HOST_RUNTIME, { root, mode: "recover", operationId });
}

interface Followed {
  /** 走过的每一步：`工具:blockers`。 */
  readonly route: readonly string[];
  /** status 在工作区一级点名维护、照做了一次对账。 */
  readonly maintained: boolean;
  /** 最后一次 recover 的回执（没有 recover 时为 null）。 */
  readonly recovered: string | null;
  /** 不再点名时这个 Demand 的 status。 */
  readonly status: Awaited<ReturnType<typeof STATUS_TOOL.run>>;
}

/** 预览并应用一次对账；被挡住时让测试失败。 */
async function reconcile(root: string, label: string): Promise<void> {
  const request = { root, action: "reconcile", request: {} } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error(`${label}: reconcile is blocked: ${JSON.stringify(preview)}`);
  }
  await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
}

/**
 * 只照 status 点名的做：这个 Demand 的 next 停在 `demand-recovery` 时，取工作区 status 里点名它的那条动作
 * 给出的工具与标识，点名维护就先对账，点名生命周期工具就以那个标识 recover；直到不再点名为止。之后工作区
 * status 还点名维护（派生页面过期也在其中）就再对账一次，并再看一遍这个 Demand 不再被点名。
 */
async function followStatus(root: string, demandId: string, label: string): Promise<Followed> {
  const followed = await followRecoveries(root, demandId, label);
  const overall = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  if (!overall.nextActions.some((action) => action.reason === "workspace-maintenance")) {
    return followed;
  }
  await reconcile(root, `${label} (workspace maintenance)`);
  const again = await followRecoveries(root, demandId, `${label} after maintenance`);
  deepEqual(again.route, [], `${label}: maintenance left a recovery behind`);
  return { ...followed, maintained: true, status: again.status };
}

async function followRecoveries(root: string, demandId: string, label: string): Promise<Followed> {
  const route: string[] = [];
  let recovered: string | null = null;
  for (let step = 0; step < 4; step += 1) {
    const [scoped, overall] = await Promise.all([
      STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, demandId }),
      STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root }),
    ]);
    const named = overall.nextActions.filter(
      (action) => action.reason === "demand-recovery" && action.subject === demandId,
    );
    if (scoped.next.frontier !== "demand-recovery") {
      deepEqual(named, [], `${label}: the workspace status still names a recovery`);
      return { route, maintained: false, recovered, status: scoped };
    }
    const tool = scoped.next.suggestedTool;
    equal(named.length, 1, `${label}: ${JSON.stringify(overall.nextActions)}`);
    equal(named[0]?.tool, tool, label);
    const operationId = named[0]?.subject ?? "";
    route.push(`${tool}:${scoped.next.blockers.join(",")}`);
    if (tool === "wakeflow_maintain_workspace") {
      await reconcile(root, label);
      continue;
    }
    if (
      tool !== "wakeflow_complete_demand" &&
      tool !== "wakeflow_cancel_demand" &&
      tool !== "wakeflow_continue_demand"
    ) {
      throw new Error(`${label}: status names ${tool}`);
    }
    recovered = await outcome(recover(root, tool, operationId));
    ok(recovered.includes("recovered"), `${label}: ${recovered}`);
  }
  throw new Error(`${label}: status still names demand-recovery after ${route.join(" -> ")}`);
}

/** verify 的门：名字 → `状态` 或 `状态:代码`。 */
async function verifyGates(root: string): Promise<ReadonlyMap<string, string>> {
  const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  return new Map(
    verified.gates.map((gate) => [
      gate.name,
      gate.code === null ? gate.status : `${gate.status}:${gate.code}`,
    ]),
  );
}

/** 没被打断时通过、这里不过的门（`名字:代码`）。 */
function lostGates(
  after: ReadonlyMap<string, string>,
  reference: ReadonlyMap<string, string>,
): readonly string[] {
  return [...reference]
    .filter(([name, status]) => status === "pass" && after.get(name) !== "pass")
    .map(([name]) => `${name}:${(after.get(name) ?? "absent").replace(/^[a-z]+:?/u, "")}`);
}

/** 一次 apply 的处置（预览没有处置）。 */
function dispositionOf(result: object): string {
  return "disposition" in result ? String(result.disposition) : JSON.stringify(result);
}

async function completeApply(root: string, demandId: string): Promise<string> {
  return dispositionOf(
    await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, mode: "apply", demandId }),
  );
}

async function cancelRequest(root: string, demandId: string) {
  const request = { root, demandId, reason: CANCEL_REASON } as const;
  const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready cancellation preview.");
  }
  return { ...request, mode: "apply", planDigest: preview.planDigest } as const;
}

async function continueRequest(root: string, demandId: string) {
  const request = { root, demandId, action: "continue", continuation: CONTINUATION } as const;
  const preview = await CONTINUE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandContinuationPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready continuation preview.");
  }
  return { ...request, mode: "apply", planDigest: preview.planDigest } as const;
}

type ApplyCall = (
  root: string,
) => Promise<Readonly<{ name: string; arguments: Record<string, unknown> }>>;

interface Run {
  readonly base: string;
  /** false：apply 在屏障之前就做完了。 */
  readonly reached: boolean;
  readonly syncs: readonly string[];
}

interface Paused {
  readonly reached: boolean;
  /** 杀掉停在屏障上的进程（没停住时等 apply 做完），核对指纹，交回这一遍。 */
  readonly finish: () => Promise<Run>;
}

/**
 * 复制一份基线，起一个真实 MCP 去 apply，等它停在这份副本里第 `occurrence` 次计入的父目录同步之后（`scope`
 * 缺省是副本目录的名字：副本里的每一次落盘都计入）；标记一出现就记下指纹，`finish` 杀掉进程后再比一次，
 * 必须相同。`occurrence` 为 0 时不停，apply 必须做完。
 */
async function startApply(
  t: TestContext,
  baseline: Baseline,
  occurrence: number,
  call: ApplyCall,
  scope?: string,
): Promise<Paused> {
  const base = copyOf(t, baseline.base);
  const request = await call(path.join(base, "Workspace"));
  const server = await startRecordingCrashProcess(
    path.join(base, "barrier"),
    scope ?? path.basename(base),
    occurrence,
    path.join(base, "syncs"),
  );
  t.after(() => server.close());
  const applying = server.client
    .callTool(request)
    .catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
  const reached = await server.paused(applying);
  const atBarrier = reached ? fingerprint(base) : null;
  return {
    reached,
    finish: async () => {
      try {
        if (atBarrier === null) {
          const settled = await applying;
          equal(settled instanceof Error ? settled.message : settled.isError, undefined);
        } else {
          server.crash();
          await applying;
          equal(
            fingerprint(base),
            atBarrier,
            `point ${occurrence}: the disk moved after the barrier`,
          );
        }
        return { base, reached, syncs: server.syncs() };
      } finally {
        await server.close();
      }
    },
  };
}

/**
 * 逐点杀掉，交回每个被杀的点。收拾这一点的同时下一个点的进程已经在跑、停在它的屏障上：两边各在自己的
 * 副本上，屏障时与杀掉时的指纹照样比对。
 */
async function* killedRuns(
  t: TestContext,
  baseline: Baseline,
  points: readonly number[],
  call: ApplyCall,
): AsyncGenerator<readonly [number, Run]> {
  const start = (index: number): Promise<Paused> | null => {
    const occurrence = points[index];
    if (occurrence === undefined) return null;
    const paused = startApply(t, baseline, occurrence, call);
    paused.catch(() => undefined);
    return paused;
  };
  let next = start(0);
  for (let index = 0; next !== null; index += 1) {
    const run = await (await next).finish();
    equal(run.reached, true, `point ${points[index]}`);
    next = start(index + 1);
    yield [points[index] ?? 0, run];
  }
}

/** 一个被杀的点：删掉（或留着）日志之后跟着 status 走，断言终态、门与第二次 recover。 */
interface CloseOut {
  readonly baseline: Baseline;
  readonly base: string;
  readonly label: string;
  readonly expectation: Expectation;
  readonly blocker: string;
  /** 归档的结局由哪个终态工具给出。 */
  readonly terminalTool: "wakeflow_complete_demand" | "wakeflow_cancel_demand";
  readonly reference: ReadonlyMap<string, string>;
  /** 退回时归档应当原样：续接之前那份归档的名字。 */
  readonly archivesBefore?: readonly string[];
  /** 退回之后再续接一次（每一种退回的行做一次）。 */
  readonly continueAgain?: boolean;
}

async function closeOut(entry: CloseOut): Promise<string> {
  const { baseline, base, label, expectation } = entry;
  const root = path.join(base, "Workspace");
  const demandId = baseline.demandId;
  const followed = await followStatus(root, demandId, label);
  if (expectation.tool === null) {
    deepEqual(followed.route, [], `${label}: nothing is owed here`);
  } else {
    equal(
      followed.route.at(-1),
      `${expectation.tool}:${entry.blocker}`,
      `${label}: ${followed.route.join(" -> ")}`,
    );
    ok(
      followed.route.slice(0, -1).every((step) => step.startsWith("wakeflow_maintain_workspace:")),
      `${label}: ${followed.route.join(" -> ")}`,
    );
  }
  const facts = factsOf(pathsOf(base, baseline), demandId);
  equal(facts.journal, false, `${label}: journal`);
  equal(facts.retire + facts.restore, 0, `${label}: retire or restore trees`);
  const outcomeName = entry.terminalTool === "wakeflow_cancel_demand" ? "cancelled" : "completed";
  switch (expectation.end) {
    case "redo": {
      equal(facts.root, true, label);
      equal(facts.claim, "claimed", label);
      equal(
        await outcome(recover(root, entry.terminalTool, demandId)),
        "not-found/journal-absent",
        label,
      );
      equal(await completeApply(root, demandId), outcomeName, `${label}: redo`);
      break;
    }
    case "archived":
    case "undone": {
      equal(facts.root, false, `${label}: root`);
      equal(facts.claim, outcomeName === "completed" ? "archived" : "withdrawn", label);
      if (facts.workClaim !== null) equal(facts.workClaim, false, `${label}: work claim`);
      if (entry.archivesBefore !== undefined) {
        deepEqual(facts.archives, entry.archivesBefore, `${label}: archives`);
      }
      equal(followed.status.archive?.outcome, outcomeName, label);
      // 第二次 recover 回同一份回执；什么都没点名时，这里的两次就是第一次与第二次。
      const tool = entry.terminalTool;
      const first = followed.recovered ?? (await outcome(recover(root, tool, demandId)));
      ok(first.includes("recovered"), `${label}: ${first}`);
      equal(await outcome(recover(root, tool, demandId)), first, `${label}: second recover`);
      break;
    }
    case "active": {
      equal(facts.root, true, `${label}: root`);
      equal(facts.claim, "claimed", label);
      ok(followed.status.route !== null, label);
      equal(
        await outcome(recover(root, "wakeflow_continue_demand", demandId)),
        "not-found/journal-absent",
        `${label}: second recover`,
      );
      break;
    }
  }
  const lost = lostGates(await verifyGates(root), entry.reference);
  deepEqual(lost, [], `${label}: gates that pass after an uninterrupted run fail here`);
  if (entry.continueAgain === true) {
    // 退回归档之后可以再续接一次。
    const again = await CONTINUE_DEMAND_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      await continueRequest(root, demandId),
    );
    equal(dispositionOf(again), "continued", `${label}: continue again`);
  }
  const route = followed.route.length === 0 ? "(nothing named)" : followed.route.join(" -> ");
  return `${route}${followed.maintained ? " + maintenance" : ""} => ${expectation.end}`;
}

/** 已 accept、可以完成的 Demand 的基线。 */
/**
 * 夹具的工作区不是 git 仓库，本地布局因此挡在 `gitignore-git-repository` 上，status 一开始就点名维护、对账
 * 又被挡住。把它变成仓库并对账到 status 不再点名维护：之后点名维护的只有被杀留下的东西（追加候选、过期的
 * 派生页面），跟着 status 走才有意义。
 */
async function convergeWorkspace(base: string): Promise<void> {
  const root = path.join(base, "Workspace");
  runGit(root, "init", "--quiet");
  // 第一次对账只走完协议的引导段，第二次才把本地布局补齐。
  for (let round = 0; round < 3; round += 1) {
    const overall = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
    if (!overall.nextActions.some((action) => action.reason === "workspace-maintenance")) return;
    await reconcile(root, `baseline round ${round + 1}`);
  }
  throw new Error("the baseline still names workspace maintenance");
}

async function readyBaseline(t: TestContext): Promise<Baseline> {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture();
  t.after(() => cleanupAcceptedDemandCompletionWorkspaceFixture(fixture));
  await convergeWorkspace(fixture.fixtureRoot);
  return { base: fixture.fixtureRoot, demandId: fixture.demandId, windowId: null };
}

function journalLabel(baseline: Baseline): string {
  return `/Workspace/${demandLifecycleJournalRef(baseline.demandId)}`;
}

/** 归档清单除封存时间（与随之变的清单摘要）之外的字段。 */
function manifestWithoutTime(paths: Paths, name: string): string {
  const manifest = JSON.parse(
    readFileSync(path.join(paths.archives, name, "manifest.json"), "utf8"),
  ) as Record<string, unknown>;
  const { archivedAt: _archivedAt, manifestDigest: _manifestDigest, ...rest } = manifest;
  return JSON.stringify(rest);
}

function assertRows(seen: readonly string[], rows: readonly string[]): void {
  for (const row of rows) {
    ok(
      seen.some((line) => line.includes(` ${row}: `)),
      `${row}: ${seen.join("\n")}`,
    );
  }
}

test("完成在落盘点被 SIGKILL、日志被删：status 点名的 recover 一次做完，门与没被打断时一样，第二次 recover 回同一份回执；留着日志时照日志重放到同一个终态", {
  timeout: 300_000,
}, async (t) => {
  if (loadSensitive(t, "a real MCP process is killed at the durable points of a complete")) {
    return;
  }
  const baseline = await readyBaseline(t);
  const before = factsOf(pathsOf(baseline.base, baseline), baseline.demandId);
  const call: ApplyCall = async (root) => ({
    name: "wakeflow_complete_demand",
    arguments: { root, mode: "apply", demandId: baseline.demandId },
  });
  // 没被打断的一遍：记下落盘顺序，并给出之后通过的门。
  const recorded = await (await startApply(t, baseline, 0, call)).finish();
  equal(recorded.reached, false);
  const reference = await verifyGates(path.join(recorded.base, "Workspace"));
  const points = killPoints(recorded.syncs, journalLabel(baseline));
  const expectations = terminalExpectations("wakeflow_complete_demand");
  const seen: string[] = [];
  let replayed = false;
  for await (const [occurrence, killed] of killedRuns(t, baseline, points, call)) {
    const paths = pathsOf(killed.base, baseline);
    const row = terminalRow(factsOf(paths, baseline.demandId), before);
    const expectation = expectations[row];
    if (expectation === undefined) throw new Error(`point ${occurrence}: row ${row}`);
    const label = `complete point ${occurrence} (${row})`;
    const intact: string | null = !replayed && row === "T1" ? copyOf(t, killed.base) : null;
    rmSync(paths.journal, { force: true });
    const entry = {
      baseline,
      label,
      expectation,
      terminalTool: "wakeflow_complete_demand",
      reference,
    } as const;
    seen.push(
      `${occurrence} ${row}: ${await closeOut({ ...entry, base: killed.base, blocker: UNUSABLE })}`,
    );
    if (intact === null) continue;
    replayed = true;
    const replay = await closeOut({
      ...entry,
      base: intact,
      label: `${label} with the journal`,
      blocker: PENDING,
    });
    seen.push(`${occurrence} ${row} with the journal: ${replay}`);
    // 两条路封的是同一份归档：清单除了封存时间都一样（日志不能用时 verify 报告是恢复时重新取的）。
    const sealed = factsOf(paths, baseline.demandId).archives;
    const intactPaths = pathsOf(intact, baseline);
    deepEqual(factsOf(intactPaths, baseline.demandId).archives, sealed, label);
    equal(
      manifestWithoutTime(intactPaths, sealed.at(-1) ?? ""),
      manifestWithoutTime(paths, sealed.at(-1) ?? ""),
      `${label}: the seal re-taken from the workspace differs from the replayed one`,
    );
  }
  t.diagnostic(
    `complete: ${recorded.syncs.length} durable points, killed at ${points.length}\n${seen.join("\n")}`,
  );
  ok(replayed, "a T1 point was replayed with its journal");
  assertRows(seen, ["T0", "T0'", "T1", "T2", "T3", "T5r", "T5", "done"]);
});

test("续接在落盘点被 SIGKILL、日志被删：续接事件没写时 complete 的 recover 把根退回归档、之后可以再续接，写了时 continue 的 recover 要回认领；留着日志时照日志重放到同一个终态", {
  timeout: 300_000,
}, async (t) => {
  if (loadSensitive(t, "a real MCP process is killed at the durable points of a continue")) {
    return;
  }
  const ready = await readyBaseline(t);
  // 归档了的 Demand 的基线：在一份副本上完成一次。
  const archivedBase = copyOf(t, ready.base);
  equal(await completeApply(path.join(archivedBase, "Workspace"), ready.demandId), "completed");
  const baseline: Baseline = { ...ready, base: archivedBase };
  const archivedPaths = pathsOf(archivedBase, baseline);
  const archivesBefore = factsOf(archivedPaths, baseline.demandId).archives;
  equal(archivesBefore.length, 1);
  const archivedCommits = entries(
    path.join(
      archivedPaths.archives,
      archivesBefore[0] ?? "",
      "payload",
      ...DEMAND_EVENT_STREAM_COMMITS_ROOT_REF.split("/"),
    ),
  ).length;
  const archivedReference = await verifyGates(path.join(copyOf(t, archivedBase), "Workspace"));
  const call: ApplyCall = async (root) => ({
    name: "wakeflow_continue_demand",
    arguments: await continueRequest(root, baseline.demandId),
  });
  const recorded = await (await startApply(t, baseline, 0, call)).finish();
  equal(recorded.reached, false);
  const activeReference = await verifyGates(path.join(recorded.base, "Workspace"));
  const points = killPoints(recorded.syncs, journalLabel(baseline));
  const seen: string[] = [];
  const continuedAgain = new Set<string>();
  let replayed = false;
  for await (const [occurrence, killed] of killedRuns(t, baseline, points, call)) {
    const paths = pathsOf(killed.base, baseline);
    const row = continueRow(factsOf(paths, baseline.demandId), archivedCommits);
    const expectation = CONTINUE_EXPECTATIONS[row];
    if (expectation === undefined) throw new Error(`point ${occurrence}: row ${row}`);
    const label = `continue point ${occurrence} (${row})`;
    const intact: string | null = !replayed && row === "K2" ? copyOf(t, killed.base) : null;
    rmSync(paths.journal, { force: true });
    const undone = expectation.end === "undone";
    const entry = {
      baseline,
      label,
      expectation,
      terminalTool: "wakeflow_complete_demand",
      reference: undone ? archivedReference : activeReference,
      ...(undone ? { archivesBefore, continueAgain: !continuedAgain.has(row) } : {}),
    } as const;
    if (undone) continuedAgain.add(row);
    seen.push(
      `${occurrence} ${row}: ${await closeOut({ ...entry, base: killed.base, blocker: UNUSABLE })}`,
    );
    if (intact === null) continue;
    replayed = true;
    const replay = await closeOut({
      ...entry,
      base: intact,
      label: `${label} with the journal`,
      blocker: PENDING,
    });
    seen.push(`${occurrence} ${row} with the journal: ${replay}`);
    // 两条路要回的是同一份认领：认领文件除了两个时间（更新、认领）都一样。
    const claimOf = (base: string) => {
      const {
        updatedAt: _updatedAt,
        claim,
        ...rest
      } = JSON.parse(readFileSync(pathsOf(base, baseline).claim, "utf8")) as Record<
        string,
        unknown
      >;
      const { claimedAt: _claimedAt, ...held } = claim as Record<string, unknown>;
      return JSON.stringify({ ...rest, claim: held });
    };
    equal(claimOf(intact), claimOf(killed.base), label);
  }
  t.diagnostic(
    `continue: ${recorded.syncs.length} durable points, killed at ${points.length}\n${seen.join("\n")}`,
  );
  ok(replayed, "a K2 point was replayed with its journal");
  assertRows(seen, ["K0", "K1c", "K1r", "K1", "K2'", "K2", "K3", "done"]);
});

test("取消自己的那一步：认领已撤回而窗口的工作声明还在、与声明刚放掉时被 SIGKILL，日志被删，status 点名 cancel 的 recover，一次做完", {
  timeout: 120_000,
}, async (t) => {
  if (loadSensitive(t, "a real MCP process is killed while a cancel releases a work claim")) {
    return;
  }
  const fixture = await createDeliveryWorkspaceFixture();
  t.after(() => cleanupDeliveryWorkspaceFixture(fixture));
  equal((await prepareFixtureDelivery(fixture)).status, "committed");
  await convergeWorkspace(fixture.fixtureRoot);
  const baseline: Baseline = {
    base: fixture.fixtureRoot,
    demandId: fixture.demandId,
    windowId: fixture.route.windowId,
  };
  const before = factsOf(pathsOf(baseline.base, baseline), baseline.demandId);
  equal(before.workClaim, true);
  const referenceRoot = path.join(copyOf(t, baseline.base), "Workspace");
  const cancelled = await CANCEL_DEMAND_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    await cancelRequest(referenceRoot, baseline.demandId),
  );
  if (cancelled.kind !== "WakeflowDemandCancellationMutation") {
    throw new Error("Expected a mutation.");
  }
  equal(cancelled.releasedClaims, 1);
  const reference = await verifyGates(referenceRoot);
  const expectations = terminalExpectations("wakeflow_cancel_demand");
  const call: ApplyCall = async (root) => ({
    name: "wakeflow_cancel_demand",
    arguments: await cancelRequest(root, baseline.demandId),
  });
  const seen: string[] = [];
  // 只计入认领状态文件（撤回）或工作声明（放掉）的落盘，各杀在第一次之后。
  for (const [scope, expectedRow] of [
    ["/.wakeflow-active/current/board/requirement_", "T3"],
    ["/window-work-claims/", "T4"],
  ] as const) {
    const killed = await (await startApply(t, baseline, 1, call, scope)).finish();
    equal(killed.reached, true, scope);
    const paths = pathsOf(killed.base, baseline);
    const row = terminalRow(factsOf(paths, baseline.demandId), before);
    equal(row, expectedRow, scope);
    const expectation = expectations[row];
    if (expectation === undefined) throw new Error(row);
    // 声明还在的那一刻再留着日志跑一遍：照日志重放也要放掉它。
    const intact: string | null = row === "T3" ? copyOf(t, killed.base) : null;
    rmSync(paths.journal, { force: true });
    const entry = {
      baseline,
      label: `cancel (${row})`,
      expectation,
      terminalTool: "wakeflow_cancel_demand",
      reference,
    } as const;
    const route = await closeOut({ ...entry, base: killed.base, blocker: UNUSABLE });
    seen.push(`after the first sync under ${scope} ${row}: ${route}`);
    if (intact === null) continue;
    const replay = await closeOut({
      ...entry,
      base: intact,
      label: `cancel (${row}) with the journal`,
      blocker: PENDING,
    });
    seen.push(`after the first sync under ${scope} ${row} with the journal: ${replay}`);
    deepEqual(
      factsOf(pathsOf(intact, baseline), baseline.demandId),
      factsOf(paths, baseline.demandId),
      `cancel (${row}): the replayed end state differs`,
    );
  }
  t.diagnostic(`cancel:\n${seen.join("\n")}`);
});
