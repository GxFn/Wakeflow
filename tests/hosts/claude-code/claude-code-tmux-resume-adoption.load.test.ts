import { deepEqual, equal, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import {
  CLAUDE_CODE_HOST_ASSETS,
  executeClaudeCodeHostAssetOperation,
  planClaudeCodeHostAssetOperation,
} from "../../../src/hosts/claude-code/claude-code-host-asset-operation.js";
import { CLAUDE_CODE_TMUX_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeFakeCli } from "../../support/fake-cli.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";

useDisposableDurability();

/**
 * 级别 2（能力）：tmux 助手的 `resume` 在 relocate 与 mark 之前又跑一次（1.4.12 E3c，L03 D2 与 L03 E1；决定 14）。
 * 上一次 resume 开的窗格还活着、它的 claude 进程续的就是绑定的会话：助手什么也不起，只在一条开始记录点名那个进程时
 * 收养它（会话原来的记录点名的是已经结束的进程，不算），否则打印 pending 并提示再跑一次；worktree 窗口的那次重跑
 * 打印带检出的完整 observation。助手是构建出的脚本，tmux、ps、git 是桩，开始记录经真实的观察器写下。
 */

const PROGRAM_ID = "program_11111111-1111-4111-8111-111111111111";
const PRODUCT_WINDOW_ID = "window_88888888-8888-4888-8888-888888888888";
const FOREIGN_WINDOW_ID = "window_66666666-6666-4666-8666-666666666666";
const INTENT_DIGEST = `sha256:${"ab".repeat(32)}`;
const BINDING_ID = "binding_77777777-7777-4777-8777-777777777777";
const LOCATOR_ID = "locator_99999999-9999-4999-8999-999999999999";
const SESSION = "0f0f0f0f-1111-4222-8333-444444444444";
const OTHER_SESSION = "1e1e1e1e-2222-4333-8444-555555555555";
/** 会话原来的进程（已经结束）与 resume 在新窗格里起的进程。 */
const ENDED_PROCESS = 4100;
const RESUMED_PROCESS = 4200;
const RUNTIME = ".wakeflow-local/runtime/hosts/claude-code";
const FIELDS = "~|~";
const SEPARATOR = "\u001f";
const PENDING_HINT =
  "the resumed session has not started yet: once it is up, run the same resume again - it starts nothing and prints the complete observation";

/** 开窗口时把 `opened-pane.txt` 的那一行加进窗格清单：resume 开的窗格从此在 list-panes 里。 */
const TMUX_STUB = `#!/bin/bash
set -u
if [ "\${1:-}" = "-L" ]; then shift 2; fi
cmd="\${1:-}"
shift || true
{ printf '%s' "$cmd"; for arg in "$@"; do printf '\\x1f%s' "$arg"; done; printf '\\n'; } >> "$WAKEFLOW_STUB_LOG"
case "$cmd" in
  -V) echo "tmux 3.6b" ;;
  has-session) exit 1 ;;
  new-session|new-window)
    if [ -f "$WAKEFLOW_STUB_STATE/opened-pane.txt" ]; then cat "$WAKEFLOW_STUB_STATE/opened-pane.txt" >> "$WAKEFLOW_STUB_STATE/panes.txt"; fi
    echo "@1~|~%1" ;;
  list-panes) if [ -f "$WAKEFLOW_STUB_STATE/panes.txt" ]; then cat "$WAKEFLOW_STUB_STATE/panes.txt"; fi ;;
  *) : ;;
esac
`;

const PS_STUB = `#!/bin/bash
if [ "\${1:-}" = "-o" ] && [ "\${2:-}" = "args=" ]; then
  if [ -f "$WAKEFLOW_STUB_STATE/args-\${4:-}.txt" ]; then cat "$WAKEFLOW_STUB_STATE/args-\${4:-}.txt"; exit 0; fi
  exit 1
fi
if [ -f "$WAKEFLOW_STUB_STATE/ps.txt" ]; then cat "$WAKEFLOW_STUB_STATE/ps.txt"; fi
`;

const GIT_STUB = `#!/bin/bash
case "$1 $2" in
  "worktree list") printf 'worktree %s\\nHEAD 0123456789abcdef0123456789abcdef01234567\\nbranch refs/heads/wakeflow-feature\\n\\n' "$PWD" ;;
  "rev-parse --git-common-dir") echo "/stub/common/.git" ;;
  *) exit 2 ;;
esac
`;

interface Fixture {
  readonly parent: string;
  readonly root: string;
  readonly product: string;
  readonly assetPath: string;
  readonly state: string;
  readonly log: string;
  readonly bin: string;
  readonly rooted: RootedDirectory;
}

async function fixture(t: TestContext): Promise<Fixture> {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-tmux-resume-")));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const root = path.join(parent, "workspace");
  const product = path.join(parent, "ProductA");
  mkdirSync(root, { recursive: true });
  mkdirSync(product, { recursive: true });
  const config = createMinimalWakeflowConfig();
  (config.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  writeFileSync(path.join(root, "wakeflow.config.json"), `${JSON.stringify(config, null, 2)}\n`);
  for (const directory of [
    "identity/window-locators",
    "identity/window-bindings",
    "observations/hooks",
    "operations",
  ]) {
    mkdirSync(path.join(root, ...RUNTIME.split("/"), ...directory.split("/")), {
      recursive: true,
      mode: 0o700,
    });
  }
  const bin = path.join(parent, "bin");
  mkdirSync(bin);
  writeFakeCli(bin, "tmux", TMUX_STUB);
  writeFakeCli(bin, "claude", `#!/bin/bash\necho "9.9.9 (Claude Code)"\n`);
  writeFakeCli(bin, "ps", PS_STUB);
  writeFakeCli(bin, "git", GIT_STUB);
  const state = path.join(parent, "state");
  mkdirSync(state);
  const log = path.join(parent, "tmux.log");
  writeFileSync(log, "");
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const planned = await planClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux);
  ok(planned !== null, "missing asset must plan one operation");
  await executeClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux, {
    operation: planned.payload,
    recoveringAffectedOperation: false,
  });
  const identity = (directory: string) =>
    path.join(root, ...RUNTIME.split("/"), "identity", directory, `${PRODUCT_WINDOW_ID}.json`);
  const common = { programId: PROGRAM_ID, hostId: "claude-code", windowId: PRODUCT_WINDOW_ID };
  writeFileSync(
    identity("window-bindings"),
    JSON.stringify({
      kind: "WakeflowWindowHostBinding",
      schemaVersion: 1,
      ...common,
      bindingId: BINDING_ID,
      handle: { kind: "claude-session", value: SESSION },
    }),
  );
  // 定位器指向会话原来的窗格（@5/%9），它已经不在清单里了：这是要 resume 的窗口。
  writeFileSync(
    identity("window-locators"),
    JSON.stringify({
      kind: "WakeflowWindowLocator",
      schemaVersion: 1,
      locatorId: LOCATOR_ID,
      ...common,
      bindingId: BINDING_ID,
      provider: "tmux",
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%9" },
      registeredAt: "2026-12-01T09:00:00.000Z",
    }),
  );
  writeFileSync(path.join(state, "panes.txt"), "");
  return Object.freeze({
    parent,
    root,
    product,
    assetPath: path.join(root, ...CLAUDE_CODE_TMUX_ASSET_REF.split("/")),
    state,
    log,
    bin,
    rooted,
  });
}

/**
 * resume 开出的窗格：带本窗口三个标识、没有绑定与定位器标识（mark 之前），窗格进程 `panePid` 下面跑着 claude
 * 进程 `claudePid`，它的 argv 续的是 `sessionId`。`windowId` 换掉窗口标识（另一个窗口的窗格）。
 */
function resumedPaneRow(paneId: string, panePid: number, windowId = PRODUCT_WINDOW_ID): string {
  return [
    "wakeflow",
    paneId.replace("%", "@"),
    paneId,
    "0",
    "2.1.283",
    PROGRAM_ID,
    "claude-code",
    windowId,
    "",
    "",
    String(panePid),
    "Product A",
  ].join(FIELDS);
}

function processesOf(current: Fixture, panes: readonly (readonly [number, number, string])[]) {
  const rows = panes.flatMap(([panePid, claudePid]) => [
    `  ${panePid}     1 /bin/zsh`,
    `  ${claudePid}   ${panePid} /opt/claude/bin/claude`,
  ]);
  writeFileSync(path.join(current.state, "ps.txt"), `${rows.join("\n")}\n`);
  for (const [, claudePid, sessionId] of panes) {
    writeFileSync(
      path.join(current.state, `args-${claudePid}.txt`),
      `/opt/claude/bin/claude --effort max --resume ${sessionId} --allowedTools x\n`,
    );
  }
}

function intent(extraArguments: readonly string[] = []): string {
  return JSON.stringify({
    windowId: PRODUCT_WINDOW_ID,
    launchIntent: {
      intentDigest: INTENT_DIGEST,
      role: "product",
      podId: "pod_99999999-9999-4999-8999-999999999999",
      podName: "main",
      podPlacement: "primary",
      displayTitle: "Product A",
      root: { kind: "program", rootId: PROGRAM_ID, configuredPlacement: "../ProductA" },
      worktree: null,
      attachedWorktrees: [],
      execution: {
        kind: "claude-code",
        tmux: {
          socketName: null,
          sessionName: "wakeflow",
          windowName: "Product A",
          cwd: "../ProductA",
        },
        command: "claude",
        arguments: [
          "--session-id",
          "<uuid-v4 generated by the Agent>",
          "--effort",
          "max",
          ...extraArguments,
        ],
        sessionIdPolicy: "agent-generates-uuid-v4",
        registration: "report handle kind claude-session",
        worktree: null,
        attachedWorktrees: [],
      },
    },
  });
}

function resume(current: Fixture, input: string, allowPaths = false) {
  writeFileSync(current.log, "");
  const result = spawnSync(
    process.execPath,
    [current.assetPath, "resume", "--window", PRODUCT_WINDOW_ID, "--wait", "0"],
    {
      cwd: os.tmpdir(),
      encoding: "utf8",
      input,
      env: {
        PATH: `${current.bin}${path.delimiter}${process.env.PATH ?? ""}`,
        HOME: current.parent,
        WAKEFLOW_STUB_STATE: current.state,
        WAKEFLOW_STUB_LOG: current.log,
      },
    },
  );
  const lines = result.stdout.split("\n").filter((line) => line.length > 0);
  equal(lines.length, 1, `helper must print exactly one line: ${result.stdout} ${result.stderr}`);
  equal(result.stderr, "", "helper stderr must be empty");
  if (!allowPaths) equal(lines[0]?.includes(current.parent), false, "no absolute paths");
  const opened = readFileSync(current.log, "utf8")
    .split("\n")
    .filter((line) => /^new-(?:session|window)/u.test(line.split(SEPARATOR)[0] ?? "")).length;
  return { status: result.status, json: JSON.parse(lines[0] ?? "null"), opened };
}

/** 会话的开始记录，经真实的观察器写下；`hostProcessId` 是写下它的那个 claude 进程。 */
async function sessionStart(
  current: Fixture,
  at: string,
  hostProcessId: number,
  startSource: "startup" | "resume",
  cwd = current.product,
): Promise<void> {
  await writeObservedHookRecord(current.rooted, {
    hostId: "claude-code",
    event: "session-start",
    sessionId: SESSION,
    cwd,
    at,
    startSource,
    hostProcessId,
  });
}

test("resume 两次、中间没有 relocate：第二次不起进程；会话原来的记录点名的是结束了的进程，只打印 pending；点名窗格进程的记录到了才收养", async (t) => {
  if (loadSensitive(t, "runs the built tmux helper as a real node subprocess with stub programs"))
    return;
  const current = await fixture(t);
  await sessionStart(current, "2026-12-01T09:00:00.000Z", ENDED_PROCESS, "startup");
  writeFileSync(path.join(current.state, "opened-pane.txt"), `${resumedPaneRow("%1", 700)}\n`);
  processesOf(current, [[700, RESUMED_PROCESS, SESSION]]);

  // 第一次：开一个窗格；它的开始记录没到（--wait 0），待定，提示再跑一次同一个 resume。
  const first = resume(current, intent());
  equal(first.status, 0, JSON.stringify(first.json));
  equal(first.opened, 1);
  equal(first.json.adopted, undefined);
  deepEqual(first.json.hook, { sessionStart: "pending" });
  deepEqual(first.json.observation.tmux, {
    socketName: null,
    sessionName: "wakeflow",
    windowId: "@1",
    paneId: "%1",
  });
  equal(first.json.hint, PENDING_HINT);

  // 第二次（inspect 把那个还没登记的窗格看成不相干、又判了恢复）：什么也不起；唯一的开始记录点名的是已经结束的进程，
  // 不收养成"已观察"，打印同一个窗格、hook 待定。
  writeFileSync(path.join(current.state, "opened-pane.txt"), "");
  const second = resume(current, intent());
  equal(second.status, 0, JSON.stringify(second.json));
  equal(second.opened, 0, "a second resume starts no second process");
  equal(second.json.adopted, true);
  deepEqual(second.json.hook, { sessionStart: "pending" });
  deepEqual(second.json.observation.tmux, first.json.observation.tmux);
  equal(second.json.observation.handle.value, SESSION);
  equal(second.json.window.created, "adopted");
  equal(second.json.hint, PENDING_HINT);

  // 窗格里的进程写下了自己的开始记录：再跑一次，收养、hook 已观察、没有提示，仍不起进程。
  await sessionStart(current, "2026-12-01T09:05:00.000Z", RESUMED_PROCESS, "resume");
  const third = resume(current, intent());
  equal(third.status, 0, JSON.stringify(third.json));
  equal(third.opened, 0);
  equal(third.json.adopted, true);
  deepEqual(third.json.hook, { sessionStart: "observed" });
  deepEqual(third.json.observation.tmux, first.json.observation.tmux);
  equal(third.json.hint, undefined);

  // 另一个窗格续的是别的会话：不是这一次 resume 开的，不算；两个窗格都续绑定的会话时拒绝，绝不再起一个。
  writeFileSync(
    path.join(current.state, "panes.txt"),
    `${resumedPaneRow("%2", 800)}\n${resumedPaneRow("%3", 900)}\n`,
  );
  processesOf(current, [
    [800, 4300, OTHER_SESSION],
    [900, 4400, SESSION],
  ]);
  const unrelated = resume(current, intent());
  equal(unrelated.opened, 0);
  equal(unrelated.json.observation.tmux.paneId, "%3");
  deepEqual(unrelated.json.hook, { sessionStart: "pending" });
  processesOf(current, [
    [800, 4300, SESSION],
    [900, 4400, SESSION],
  ]);
  const ambiguous = resume(current, intent());
  equal(ambiguous.status, 1);
  equal(ambiguous.json.reason, "window-ambiguous");
  equal(ambiguous.json.count, 2);
  equal(ambiguous.opened, 0);

  // 带另一个窗口的标识、续的也是绑定的会话（第二评审 T1）：不是本窗口的窗格，不收养，照常开一个。
  writeFileSync(
    path.join(current.state, "panes.txt"),
    `${resumedPaneRow("%4", 950, FOREIGN_WINDOW_ID)}\n`,
  );
  writeFileSync(path.join(current.state, "opened-pane.txt"), `${resumedPaneRow("%1", 700)}\n`);
  processesOf(current, [[950, 4500, SESSION]]);
  const foreign = resume(current, intent());
  equal(foreign.status, 0, JSON.stringify(foreign.json));
  equal(foreign.json.adopted, undefined);
  equal(foreign.opened, 1);
});

test("worktree pod 的窗口：resume 等不到开始记录时 observation 不带检出、worktreeObservation 待定并提示再跑；记录到了，同一个 resume 打印带检出的完整 observation", async (t) => {
  if (loadSensitive(t, "runs the built tmux helper as a real node subprocess with stub programs"))
    return;
  const current = await fixture(t);
  await sessionStart(current, "2026-12-01T09:00:00.000Z", ENDED_PROCESS, "startup");
  const checkout = path.join(current.product, ".claude", "worktrees", "wakeflow-feature");
  mkdirSync(checkout, { recursive: true });
  writeFileSync(path.join(current.state, "opened-pane.txt"), `${resumedPaneRow("%1", 700)}\n`);
  processesOf(current, [[700, RESUMED_PROCESS, SESSION]]);
  const worktreeIntent = intent(["--worktree", "wakeflow-feature"]);

  const pending = resume(current, worktreeIntent);
  equal(pending.status, 0, JSON.stringify(pending.json));
  equal(pending.opened, 1);
  equal(pending.json.observation.worktree, undefined);
  equal(pending.json.worktreeObservation, "pending");
  equal(pending.json.hint, PENDING_HINT);

  writeFileSync(path.join(current.state, "opened-pane.txt"), "");
  await sessionStart(current, "2026-12-01T09:01:30.000Z", RESUMED_PROCESS, "resume", checkout);
  const complete = resume(current, worktreeIntent, true);
  equal(complete.status, 0, JSON.stringify(complete.json));
  equal(complete.opened, 0);
  equal(complete.json.adopted, true);
  deepEqual(complete.json.hook, { sessionStart: "observed" });
  deepEqual(complete.json.observation.worktree, {
    porcelain: `worktree ${checkout}\nHEAD 0123456789abcdef0123456789abcdef01234567\nbranch refs/heads/wakeflow-feature\n\n`,
    commonDir: "/stub/common/.git",
  });
  equal(complete.json.worktreeObservation, undefined);
  equal(complete.json.hint, undefined);
});
