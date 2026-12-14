import { deepEqual, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import {
  createWakeflowDurableId,
  parseWakeflowDurableIdOfKind,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { parseWakeflowWindowHostBindingId } from "../../../src/contracts/identity/wakeflow-window-host-binding-id.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createWorkClaim, takeWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import {
  createJudgmentWorkspace,
  JUDGMENT_CLOCK,
  type JudgmentWorkspace,
  judgmentWindow,
  registerJudgmentWindow,
  writeJudgmentRecord,
} from "../observation/window-judgment-workspace.fixture.js";

useDisposableDurability();

/**
 * 级别 2（能力）：登记工具的 inspect 带一份存活观察（1.4.10 批 2）。观察可以内联，也可以是助手落盘的观察文件引用，
 * 与别的操作同形；经窗口传输端口分类成窗口判断的在场。tmux 窗格行多出的两项（claude 的进程号、屏幕类别）有就用，
 * 没有时与今天一样；桌面只有 app 的会话清单能说不在场，进程视图说不了。读不出的引用是"观察不了"，inspect 不失败。
 * 结果里的步骤由传输端口渲染。窗格行多出的两项不改变释放认领的内联形状。批 3：清单写明为哪个窗口取的（`windowId`）
 * 与是否截过（`truncated`）——为这个窗口取的清单缺了它是不在，为别的窗口取的清单不覆盖它，没写为谁取而截过的清单缺了
 * 这一行说不出在不在；inspect 的在场与释放认领的门读同一个分类。
 */

const CLAUDE = CLAUDE_CODE_TEST_HOST_RUNTIME;
const SESSION = "e7e7e7e7-7777-4777-8777-777777777777";
const OTHER = "e8e8e8e8-8888-4888-8888-888888888888";
const PROCESS = 7070;
const TMUX = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@4",
  paneId: "%4",
});

interface LocatorFile {
  readonly programId: string;
  readonly locatorId: string;
  readonly bindingId: string;
}

function locatorOf(workspace: JudgmentWorkspace, windowId: string): LocatorFile {
  return JSON.parse(
    readFileSync(
      path.join(
        workspace.root,
        ".wakeflow-local/runtime/hosts/claude-code/identity/window-locators",
        `${windowId}.json`,
      ),
      "utf8",
    ),
  ) as LocatorFile;
}

async function bindDesign(
  workspace: JudgmentWorkspace,
  observation: Readonly<Record<string, unknown>>,
): Promise<string> {
  const design = judgmentWindow(workspace, "main", "design");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  await registerJudgmentWindow(
    workspace,
    CLAUDE,
    design.windowId,
    { kind: "claude-session", value: SESSION },
    observation,
  );
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "user-prompt-submit",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:05:00.000Z",
  });
  return design.windowId;
}

async function judge(workspace: JudgmentWorkspace, windowId: string, liveness: unknown) {
  const result = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: workspace.root, operation: "inspect", windowId, liveness },
    JUDGMENT_CLOCK,
  );
  if (result.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  const { condition, action, reason, steps } = result.judgment;
  return { verdict: [condition, action, reason] as const, steps: steps.map((step) => step.kind) };
}

/** 助手落盘的一份观察：本宿主的观察目录、私有权限、字节摘要。 */
function observationFile(workspace: JudgmentWorkspace, name: string, content: unknown) {
  const directory = path.join(
    workspace.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/helper",
  );
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const bytes = Buffer.from(JSON.stringify(content));
  const absolute = path.join(directory, name);
  writeFileSync(absolute, bytes);
  chmodSync(absolute, 0o600);
  return {
    file: `.wakeflow-local/runtime/hosts/claude-code/observations/helper/${name}`,
    digest: computeSha256Digest(bytes),
  };
}

test("tmux：窗格行没带两项时在场说不出会话与屏幕（不用动）；带上进程号与屏幕类别后对话框请使用者、换了会话请使用者；窗格没了找回来；按引用与内联同一个结果", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const windowId = await bindDesign(workspace, { tmux: TMUX });
  const locator = locatorOf(workspace, windowId);
  const row = (extra: Record<string, unknown> = {}) => ({
    ...TMUX,
    paneWindowId: TMUX.windowId,
    paneDead: false,
    currentCommand: "claude",
    options: {
      programId: locator.programId,
      hostId: "claude-code",
      windowId,
      bindingId: locator.bindingId,
      locatorId: locator.locatorId,
    },
    ...extra,
  });
  const panes = (...rows: unknown[]) => ({ kind: "tmux-panes", panes: rows });

  deepEqual(await judge(workspace, windowId, panes(row())), {
    verdict: ["nominal", "none", null],
    steps: [],
  });
  deepEqual(await judge(workspace, windowId, panes(row({ pid: PROCESS, screen: "dialog" }))), {
    verdict: ["awaiting-user", "ask-user", "dialog"],
    steps: ["ask-user"],
  });
  deepEqual(await judge(workspace, windowId, panes(row({ pid: PROCESS, screen: "idle" }))), {
    verdict: ["nominal", "none", null],
    steps: [],
  });
  deepEqual(await judge(workspace, windowId, panes()), {
    verdict: ["absent-resumable", "recover-session", null],
    steps: ["helper", "registration", "helper"],
  });
  // 清单超过上限被截断（1.4.10 批 3）：没写为谁取的清单缺了这一行说不出窗口不在，不去找回来；写明完整的清单照旧
  // 是不在。为这个窗口取的清单（`panes --window`）缺了它就是不在，截没截过都一样；为别的窗口取的清单没有覆盖它。
  const absentResumable = {
    verdict: ["absent-resumable", "recover-session", null],
    steps: ["helper", "registration", "helper"],
  };
  deepEqual(await judge(workspace, windowId, { ...panes(), truncated: true }), {
    verdict: ["nominal", "none", null],
    steps: [],
  });
  deepEqual(await judge(workspace, windowId, { ...panes(), truncated: false }), absentResumable);
  deepEqual(
    await judge(workspace, windowId, { ...panes(), windowId, truncated: true }),
    absentResumable,
  );
  deepEqual(
    await judge(workspace, windowId, {
      ...panes(row()),
      windowId: judgmentWindow(workspace, "main", "product").windowId,
    }),
    {
      verdict: ["unobservable", "ask-user", "observation-unavailable"],
      steps: ["ask-user"],
    },
  );
  const file = observationFile(workspace, "20261201T091000000Z-panes-1.json", panes());
  deepEqual(await judge(workspace, windowId, file), {
    verdict: ["absent-resumable", "recover-session", null],
    steps: ["helper", "registration", "helper"],
  });
  // 宿主停在权限提示上（绑定会话最近一条记录是通知，A7，1.4.10）：屏幕看着空闲也请使用者；之后又有一条记录就不再等。
  const design = judgmentWindow(workspace, "main", "design");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "notification",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:10:00.000Z",
    notificationType: "permission_prompt",
  });
  const idleRow = panes(row({ pid: PROCESS, screen: "idle" }));
  deepEqual(await judge(workspace, windowId, idleRow), {
    verdict: ["awaiting-user", "ask-user", "dialog"],
    steps: ["ask-user"],
  });
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "stop",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:11:00.000Z",
  });
  deepEqual(await judge(workspace, windowId, idleRow), {
    verdict: ["nominal", "none", null],
    steps: [],
  });
  // 会话内的 /resume 换进来另一段对话：窗格的进程现在跑的是它。
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: OTHER,
    cwd: judgmentWindow(workspace, "main", "design").root,
    at: "2026-12-01T09:20:00.000Z",
    startSource: "resume",
    hostProcessId: PROCESS,
  });
  deepEqual(await judge(workspace, windowId, panes(row({ pid: PROCESS, screen: "idle" }))), {
    verdict: ["switched", "ask-user", "session-switched"],
    steps: ["ask-user"],
  });
  // 换进来的那段对话结束了、窗格也没了（1.4.11 B3 的独立评审第 1 条）：判断照旧是不在场、能恢复，步骤是找回来；
  // status 不再把它点给使用者。
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-end",
    sessionId: OTHER,
    cwd: design.root,
    at: "2026-12-01T09:25:00.000Z",
    endReason: "prompt_input_exit",
    hostProcessId: PROCESS,
  });
  deepEqual(await judge(workspace, windowId, panes()), absentResumable);
  const status = await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK);
  deepEqual(
    status.nextActions
      .filter((action) => action.subject === windowId)
      .map((action) => action.reason),
    [],
  );
});

test("读不出的引用（摘要不符、文件不在、内容不合 Schema）与没有覆盖这个窗口的观察都是观察不了，inspect 不失败；窗格行的两项不改变释放认领的内联形状；认领在手时，截过而没写为谁取的清单与别的窗口的清单不放行，这个窗口的清单缺了它放行", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const windowId = await bindDesign(workspace, { tmux: TMUX });
  const unobservable = {
    verdict: ["unobservable", "ask-user", "observation-unavailable"],
    steps: ["ask-user"],
  };
  const good = observationFile(workspace, "20261201T091000000Z-panes-2.json", {
    kind: "tmux-panes",
    panes: [],
  });
  deepEqual(
    await judge(workspace, windowId, { ...good, digest: `sha256:${"0".repeat(64)}` }),
    unobservable,
  );
  deepEqual(
    await judge(workspace, windowId, {
      file: ".wakeflow-local/runtime/hosts/claude-code/observations/helper/missing.json",
      digest: good.digest,
    }),
    unobservable,
  );
  const malformed = observationFile(workspace, "20261201T091000000Z-panes-3.json", {
    kind: "tmux-panes",
    panes: [{ paneId: "%9" }],
  });
  deepEqual(await judge(workspace, windowId, malformed), unobservable);
  // 桌面的会话清单在 tmux 窗口上没有覆盖它。
  deepEqual(
    await judge(workspace, windowId, {
      kind: "desktop-sessions",
      source: "session-list",
      sessions: [],
    }),
    unobservable,
  );
  // 释放认领带着窗格观察：今天的形状、有两项新事实的窗格行（批 2）、写明清单是否完整（批 3）都合 Schema，拒绝的
  // 是没有认领。
  const paneRow = (extra: Record<string, unknown>) => ({
    ...TMUX,
    paneWindowId: TMUX.windowId,
    paneDead: false,
    currentCommand: "claude",
    ...extra,
    options: { programId: null, hostId: null, windowId: null, bindingId: null, locatorId: null },
  });
  const release = (liveness: unknown, expectedClaimDigest: string) =>
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root: workspace.root,
        operation: "release-claim",
        windowId,
        expectedClaimDigest,
        evidence: { liveness },
      },
      JUDGMENT_CLOCK,
    );
  for (const liveness of [
    { kind: "tmux-panes", panes: [paneRow({})] },
    { kind: "tmux-panes", panes: [paneRow({ pid: PROCESS, screen: "working" })] },
    { kind: "tmux-panes", panes: [paneRow({ pid: PROCESS, screen: "idle" })], truncated: true },
    { kind: "tmux-panes", panes: [], truncated: false },
    { kind: "tmux-panes", panes: [], windowId, truncated: true },
  ]) {
    await rejects(
      release(liveness, `sha256:${"1".repeat(64)}`),
      (error: unknown) =>
        error instanceof WakeflowError &&
        `${error.code}/${error.reason}` === "not-found/claim-absent",
      JSON.stringify(liveness),
    );
  }

  // 认领在手、会话没结束、也没过期（1.4.10）：只有"窗口确定不在了"放行。没写为谁取而截过的清单缺了这一行、为别的
  // 窗口取的清单，都不是这个证据——拒绝为 claim-active，details 的 presence 是 unknown；为这个窗口取的清单缺了它，
  // 截过也是不在了，放行。
  const claimDigest = await takeLiveClaim(workspace, windowId);
  const otherWindowId = judgmentWindow(workspace, "main", "product").windowId;
  for (const liveness of [
    { kind: "tmux-panes", panes: [], truncated: true },
    { kind: "tmux-panes", panes: [], windowId: otherWindowId, truncated: false },
    { kind: "tmux-panes", panes: [], windowId: otherWindowId, truncated: true },
  ]) {
    await rejects(
      release(liveness, claimDigest),
      (error: unknown) =>
        error instanceof WakeflowError &&
        `${error.code}/${error.reason}` === "precondition-failed/claim-active" &&
        error.details?.presence === "unknown",
      JSON.stringify(liveness),
    );
  }
  const released = await release(
    { kind: "tmux-panes", panes: [], windowId, truncated: true },
    claimDigest,
  );
  deepEqual(
    released.kind === "WakeflowWindowBindingMutation" ? released.disposition : released.kind,
    "claim-released",
  );
});

/** 一份活着的认领：持有者在共享活动根下有目录，认领记下窗口当前绑定的那一代；返回认领的摘要。 */
async function takeLiveClaim(workspace: JudgmentWorkspace, windowId: string): Promise<string> {
  const demandId = createWakeflowDurableId("demand");
  mkdirSync(path.join(workspace.root, ".wakeflow-active", "current", demandId), {
    recursive: true,
    mode: 0o700,
  });
  const claim = createWorkClaim({
    claimId: createWakeflowDurableId("work-claim"),
    hostId: "claude-code",
    windowId: parseWakeflowDurableIdOfKind(windowId, "window"),
    bindingId: parseWakeflowWindowHostBindingId(locatorOf(workspace, windowId).bindingId),
    holder: {
      demandId,
      targetTaskId: createWakeflowDurableId("target-task"),
      deliveryId: createWakeflowDurableId("target-delivery"),
      generation: 1,
    },
    claimedAt: parseUtcInstant("2026-12-01T09:50:00.000Z"),
  });
  await takeWorkClaim(workspace.rooted, claim);
  return claim.claimDigest;
}

test("桌面（1.4.10）：inspect 给出定位记下的桌面会话；归档的找回来（unarchive），为这个窗口查过、查无此会话的重开并换绑；默认的会话清单、进程视图与不带来源的观察里没有这一行不用动，为别的窗口取的观察不覆盖它；清空之后认下接替的会话（rebind、replace），持有认领时请使用者，status 的路线照旧", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const windowId = await bindDesign(workspace, { desktop: { sessionId: `local_${SESSION}` } });
  // 查那一个会话要的桌面 id 由 inspect 给出（端口从定位记录里取），不按标题找。
  const plain = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    { root: workspace.root, operation: "inspect", windowId },
    JUDGMENT_CLOCK,
  );
  if (plain.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  deepEqual({ ...plain.locator }, { status: "present", sessionId: `local_${SESSION}` });
  const desktop = (
    source: string | null,
    sessions: unknown[],
    scope: Readonly<{ windowId?: string }> = {},
  ) => ({
    kind: "desktop-sessions",
    ...(source === null ? {} : { source }),
    ...scope,
    sessions,
  });
  const forThisWindow = { windowId };
  deepEqual(
    await judge(
      workspace,
      windowId,
      desktop("session-list", [{ sessionId: SESSION, status: "idle", archived: true }]),
    ),
    { verdict: ["absent-resumable", "recover-session", null], steps: ["host-tool"] },
  );
  deepEqual(await judge(workspace, windowId, desktop("session-list", [], forThisWindow)), {
    verdict: ["absent-not-resumable", "launch-and-bind", null],
    // 开、换绑，再设模式、强度（1.4.13 X40）与标题。
    steps: ["helper", "registration", "host-tool", "host-tool", "host-tool"],
  });
  for (const source of ["session-list", "process-view", null]) {
    deepEqual(await judge(workspace, windowId, desktop(source, [])), {
      verdict: ["nominal", "none", null],
      steps: [],
    });
  }
  deepEqual(
    await judge(
      workspace,
      windowId,
      desktop("session-list", [], {
        windowId: judgmentWindow(workspace, "main", "product").windowId,
      }),
    ),
    { verdict: ["unobservable", "ask-user", "observation-unavailable"], steps: ["ask-user"] },
  );
  const live = desktop("session-list", [{ sessionId: SESSION, status: "busy" }], forThisWindow);
  deepEqual(await judge(workspace, windowId, live), {
    verdict: ["nominal", "none", null],
    steps: [],
  });

  // 清空（X37，1.4.9 的桌面一轮量过）：桌面 id 与宿主进程不变，旧会话的结束（clear）与接替会话的开始（clear）带同一个
  // 进程号。观察里的行说不出里面跑的是哪个会话（行的 sessionId 就是桌面 id 去掉前缀），接替由记录认出。
  const design = judgmentWindow(workspace, "main", "design");
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-end",
    sessionId: SESSION,
    cwd: design.root,
    at: "2026-12-01T09:30:00.000Z",
    endReason: "clear",
    hostProcessId: PROCESS,
  });
  await writeJudgmentRecord(workspace, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: OTHER,
    cwd: design.root,
    at: "2026-12-01T09:30:00.150Z",
    startSource: "clear",
    hostProcessId: PROCESS,
  });
  const routes = async () =>
    (await STATUS_TOOL.run(CLAUDE, { root: workspace.root }, JUDGMENT_CLOCK)).nextActions
      .filter((action) => action.subject === windowId)
      .map((action) => [action.reason, action.tool]);
  deepEqual(await judge(workspace, windowId, live), {
    verdict: ["cleared", "adopt-session", null],
    steps: ["helper", "registration"],
  });
  deepEqual(await routes(), [["window-session-cleared", "wakeflow_register_window_binding"]]);
  // 持有认领：在途的投递属于原来的对话，桌面上没有量过回去的办法——请使用者；status 的路线照旧，不带工具。
  await takeLiveClaim(workspace, windowId);
  deepEqual(await judge(workspace, windowId, live), {
    verdict: ["cleared", "ask-user", "cleared-holding-work"],
    steps: ["ask-user"],
  });
  deepEqual(await routes(), [["window-session-cleared", null]]);
});
