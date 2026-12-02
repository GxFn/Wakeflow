import { deepEqual, rejects } from "node:assert/strict";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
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
 * 结果里的步骤由传输端口渲染。窗格行多出的两项不改变释放认领的内联形状。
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
  const file = observationFile(workspace, "20261201T091000000Z-panes-1.json", panes());
  deepEqual(await judge(workspace, windowId, file), {
    verdict: ["absent-resumable", "recover-session", null],
    steps: ["helper", "registration", "helper"],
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
});

test("读不出的引用（摘要不符、文件不在、内容不合 Schema）与没有覆盖这个窗口的观察都是观察不了，inspect 不失败；窗格行的两项不改变释放认领的内联形状", {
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
  // 释放认领带着有两项新事实的窗格行：形状合 Schema，拒绝的是没有认领。
  await rejects(
    WINDOW_BINDING_TOOL.run(
      CLAUDE,
      {
        root: workspace.root,
        operation: "release-claim",
        windowId,
        expectedClaimDigest: `sha256:${"1".repeat(64)}`,
        evidence: {
          liveness: {
            kind: "tmux-panes",
            panes: [
              {
                ...TMUX,
                paneWindowId: TMUX.windowId,
                paneDead: false,
                currentCommand: "claude",
                pid: PROCESS,
                screen: "working",
                options: {
                  programId: null,
                  hostId: null,
                  windowId: null,
                  bindingId: null,
                  locatorId: null,
                },
              },
            ],
          },
        },
      },
      JUDGMENT_CLOCK,
    ),
    (error: unknown) =>
      error instanceof WakeflowError &&
      `${error.code}/${error.reason}` === "not-found/claim-absent",
  );
});

test("桌面：只有会话清单能说不在场——归档的找回来（unarchive），不在清单的重开并换绑；进程视图与不带来源的观察里没有这一行不用动", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const windowId = await bindDesign(workspace, { desktop: { sessionId: `local_${SESSION}` } });
  const desktop = (source: string | null, sessions: unknown[]) => ({
    kind: "desktop-sessions",
    ...(source === null ? {} : { source }),
    sessions,
  });
  deepEqual(
    await judge(
      workspace,
      windowId,
      desktop("session-list", [{ sessionId: SESSION, status: "idle", archived: true }]),
    ),
    { verdict: ["absent-resumable", "recover-session", null], steps: ["host-tool"] },
  );
  deepEqual(await judge(workspace, windowId, desktop("session-list", [])), {
    verdict: ["absent-not-resumable", "launch-and-bind", null],
    steps: ["helper", "registration", "host-tool", "host-tool"],
  });
  for (const source of ["process-view", null]) {
    deepEqual(await judge(workspace, windowId, desktop(source, [])), {
      verdict: ["nominal", "none", null],
      steps: [],
    });
  }
  deepEqual(
    await judge(
      workspace,
      windowId,
      desktop("session-list", [{ sessionId: SESSION, status: "busy" }]),
    ),
    { verdict: ["nominal", "none", null], steps: [] },
  );
});
