import { deepEqual, equal, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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
import { PINNED_CONTINUE_PHRASES } from "./controller-phrases.fixture.js";

useDisposableDurability();

/**
 * Claude tmux 助手的 `rebind`（open-items Y22；2 级能力测试，与 `claude-code-tmux-asset.test.ts` 同一种桩）：用户在
 * 已绑定的窗口里输入 `/clear` 之后，助手找到窗口活着、带标识的 pane，取它的 claude 进程号，按共享片段的规则从 hook
 * 记录里挑出接着绑定会话的新会话，打印 `replace` 用的 observation；不碰 tmux 的任何写操作。没有链接、链接的进程
 * 不在窗格里、窗口不在运行时拒绝。同一条链接让 `resume`（`--in-place` 与 `--force`）拒绝为 `session-cleared`——
 * 它会 `--resume` 旧会话、撤销清空；收养在进程之后又开始过别的会话时拒绝为 `adopt-session-cleared`。
 */

const PROGRAM_ID = "program_11111111-1111-4111-8111-111111111111";
const PRODUCT_WINDOW_ID = "window_88888888-8888-4888-8888-888888888888";
const CONTROLLER_WINDOW_ID = "window_55555555-5555-4555-8555-555555555555";
const INTENT_DIGEST = `sha256:${"ab".repeat(32)}`;
const BINDING_ID = "binding_77777777-7777-4777-8777-777777777777";
const LOCATOR_ID = "locator_99999999-9999-4999-8999-999999999999";
const SESSION_A = "0f0f0f0f-1111-4222-8333-444444444444";
const SESSION_B = "1e1e1e1e-2222-4333-8444-555555555555";
const SESSION_C = "2d2d2d2d-3333-4444-8555-666666666666";
const CLAUDE_PID = 601;
const RUNTIME = ".wakeflow-local/runtime/hosts/claude-code";
const FIELDS = "~|~";
const SEPARATOR = "\u001f";

const TMUX_STUB = `#!/bin/bash
set -u
if [ "\${1:-}" = "-L" ]; then shift 2; fi
cmd="\${1:-}"
shift || true
{ printf '%s' "$cmd"; for arg in "$@"; do printf '\\x1f%s' "$arg"; done; printf '\\n'; } >> "$WAKEFLOW_STUB_LOG"
case "$cmd" in
  -V) echo "tmux 3.6b" ;;
  list-panes) if [ -f "$WAKEFLOW_STUB_STATE/panes.txt" ]; then cat "$WAKEFLOW_STUB_STATE/panes.txt"; fi ;;
  capture-pane) if [ -f "$WAKEFLOW_STUB_STATE/capture.txt" ]; then cat "$WAKEFLOW_STUB_STATE/capture.txt"; fi ;;
  has-session) exit 1 ;;
  *) : ;;
esac
`;

const CLAUDE_STUB = `#!/bin/bash
echo "9.9.9 (Claude Code)"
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
  "worktree list") printf 'worktree %s\\nHEAD 0123456789abcdef0123456789abcdef01234567\\nbranch refs/heads/worktree-feature\\n\\n' "$PWD" ;;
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
  readonly hooks: string;
}

async function fixture(t: TestContext): Promise<Fixture> {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-tmux-rebind-")));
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
  writeFakeCli(bin, "claude", CLAUDE_STUB);
  writeFakeCli(bin, "ps", PS_STUB);
  writeFakeCli(bin, "git", GIT_STUB);
  const state = path.join(parent, "state");
  mkdirSync(state);
  const log = path.join(parent, "tmux.log");
  writeFileSync(log, "");
  const rooted = await RootedDirectory.open(root);
  try {
    const planned = await planClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux);
    ok(planned !== null, "missing asset must plan one operation");
    await executeClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux, {
      operation: planned.payload,
      recoveringAffectedOperation: false,
    });
  } finally {
    await rooted.close();
  }
  return Object.freeze({
    parent,
    root,
    product,
    assetPath: path.join(root, ...CLAUDE_CODE_TMUX_ASSET_REF.split("/")),
    state,
    log,
    bin,
    hooks: path.join(root, ...RUNTIME.split("/"), "observations", "hooks"),
  });
}

interface HelperRun {
  readonly status: number | null;
  readonly json: Record<string, unknown>;
}

function runHelper(
  current: Fixture,
  args: readonly string[],
  options: { readonly input?: string; readonly env?: Readonly<Record<string, string>> } = {},
): HelperRun {
  writeFileSync(current.log, "");
  const result = spawnSync(process.execPath, [current.assetPath, ...args], {
    cwd: os.tmpdir(),
    encoding: "utf8",
    input: options.input ?? "",
    env: {
      PATH: `${current.bin}${path.delimiter}${process.env.PATH ?? ""}`,
      HOME: process.env.HOME ?? current.parent,
      WAKEFLOW_STUB_STATE: current.state,
      WAKEFLOW_STUB_LOG: current.log,
      ...(options.env ?? {}),
    },
  });
  const lines = result.stdout.split("\n").filter((line) => line.length > 0);
  equal(lines.length, 1, `helper must print exactly one line: ${result.stdout} ${result.stderr}`);
  equal(result.stderr, "", "helper stderr must be empty");
  return Object.freeze({
    status: result.status,
    json: JSON.parse(lines[0] ?? "null") as Record<string, unknown>,
  });
}

function tmuxCommands(current: Fixture): readonly string[] {
  return readFileSync(current.log, "utf8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => line.split(SEPARATOR)[0] ?? "");
}

function intent(extraArguments: readonly string[] = [], windowId = PRODUCT_WINDOW_ID): string {
  return JSON.stringify({
    windowId,
    launchIntent: {
      intentDigest: INTENT_DIGEST,
      role: windowId === CONTROLLER_WINDOW_ID ? "controller" : "product",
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
          "--permission-mode",
          "auto",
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

function runtimeFile(current: Fixture, directory: string, name: string): string {
  return path.join(current.root, ...RUNTIME.split("/"), "identity", directory, name);
}

function registerWindow(current: Fixture, sessionId: string, windowId = PRODUCT_WINDOW_ID): void {
  writeFileSync(
    runtimeFile(current, "window-bindings", `${windowId}.json`),
    JSON.stringify({
      kind: "WakeflowWindowHostBinding",
      schemaVersion: 1,
      programId: PROGRAM_ID,
      hostId: "claude-code",
      windowId,
      bindingId: BINDING_ID,
      handle: { kind: "claude-session", value: sessionId },
    }),
  );
  writeFileSync(
    runtimeFile(current, "window-locators", `${windowId}.json`),
    JSON.stringify({
      kind: "WakeflowWindowLocator",
      schemaVersion: 1,
      locatorId: LOCATOR_ID,
      programId: PROGRAM_ID,
      hostId: "claude-code",
      windowId,
      bindingId: BINDING_ID,
      provider: "tmux",
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%9" },
      registeredAt: "2026-11-30T09:00:00.000Z",
    }),
  );
}

/** pane 行（12 列，与助手的格式同序）；`marked` 带本窗口的五个标识。 */
function paneRow(options: {
  readonly dead?: boolean;
  readonly marked?: "bound" | "launched";
  readonly windowId?: string;
}) {
  const windowId = options.windowId ?? PRODUCT_WINDOW_ID;
  const marks =
    options.marked === "launched"
      ? [PROGRAM_ID, "claude-code", windowId, "", ""]
      : [PROGRAM_ID, "claude-code", windowId, BINDING_ID, LOCATOR_ID];
  return [
    "wakeflow",
    "@5",
    "%9",
    options.dead === true ? "1" : "0",
    "2.1.283",
    ...marks,
    "600",
    "Product A",
  ].join(FIELDS);
}

function paneRuns(current: Fixture, claudePid: number, row = paneRow({})): void {
  writeFileSync(path.join(current.state, "panes.txt"), `${row}\n`);
  writeFileSync(
    path.join(current.state, "ps.txt"),
    ["  600     1 /bin/zsh", `  ${claudePid}   600 /opt/claude/bin/claude`, ""].join("\n"),
  );
}

/** 一条按内核形状写下的 hook 记录（平铺的 v1 文件名，助手照样读）。 */
function hookRecord(
  current: Fixture,
  sessionId: string,
  event: "session-start" | "session-end" | "user-prompt-submit",
  recordedAt: string,
  extra: Readonly<Record<string, unknown>> = {},
): void {
  const recordId = randomUUID();
  writeFileSync(
    path.join(current.hooks, `${recordedAt.replace(/[-:.]/gu, "")}-${event}-${recordId}.json`),
    JSON.stringify({
      kind: "WakeflowHostHookObservation",
      schemaVersion: 1,
      recordId,
      hostId: "claude-code",
      event,
      sessionId,
      cwd: current.product,
      recordedAt,
      turnId: null,
      promptDigest: null,
      lastAssistantMessageDigest: null,
      transcriptRef: null,
      startSource: null,
      endReason: null,
      hostProcessId: null,
      ...extra,
    }),
  );
}

/**
 * 绑定会话 A 在进程 CLAUDE_PID 里启动、对话过、被清空；同一个进程随后以清空开始 B。`extra` 加到每一条记录上
 * （新版观察器多写的键）。
 */
function clearedWindow(
  current: Fixture,
  extra: Readonly<Record<string, unknown>> = {},
  windowId = PRODUCT_WINDOW_ID,
): void {
  registerWindow(current, SESSION_A, windowId);
  paneRuns(current, CLAUDE_PID, paneRow({ windowId }));
  hookRecord(current, SESSION_A, "session-start", "2026-11-30T09:00:00.000Z", {
    startSource: "startup",
    hostProcessId: CLAUDE_PID,
    ...extra,
  });
  hookRecord(current, SESSION_A, "user-prompt-submit", "2026-11-30T09:05:00.000Z", extra);
  hookRecord(current, SESSION_A, "session-end", "2026-11-30T09:30:00.000Z", {
    endReason: "clear",
    hostProcessId: CLAUDE_PID,
    ...extra,
  });
  hookRecord(current, SESSION_B, "session-start", "2026-11-30T09:30:00.150Z", {
    startSource: "clear",
    hostProcessId: CLAUDE_PID,
    ...extra,
  });
}

test("rebind prints the replace observation of the session the pane's claude process started with the clear, and writes nothing to tmux", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  const rebound = runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], {
    input: intent(),
  });
  equal(rebound.status, 0, JSON.stringify(rebound.json));
  equal(rebound.json.command, "rebind");
  equal(rebound.json.windowId, PRODUCT_WINDOW_ID);
  const observation = rebound.json.observation as Record<string, unknown>;
  deepEqual(observation.handle, { kind: "claude-session", value: SESSION_B });
  equal(observation.launchIntentDigest, INTENT_DIGEST);
  deepEqual(observation.tmux, {
    socketName: null,
    sessionName: "wakeflow",
    windowId: "@5",
    paneId: "%9",
  });
  equal(observation.hostVersion, "9.9.9 (Claude Code)");
  equal(observation.worktree, undefined);
  deepEqual(rebound.json.hook, { sessionStart: "observed" });
  ok(typeof (rebound.json.observationFile as { file?: unknown }).file === "string");
  deepEqual(tmuxCommands(current), ["list-panes"]);
  equal(JSON.stringify(rebound.json).includes(current.parent), false, "no absolute paths");

  // 清空了两次才重新接上：同一个进程最近的那一次开始是接续。
  hookRecord(current, SESSION_C, "session-start", "2026-11-30T09:40:00.000Z", {
    startSource: "clear",
    hostProcessId: CLAUDE_PID,
  });
  const twice = runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], { input: intent() });
  equal(twice.status, 0, JSON.stringify(twice.json));
  deepEqual((twice.json.observation as { handle: unknown }).handle, {
    kind: "claude-session",
    value: SESSION_C,
  });
});

test("the helper reads hook records that carry a key it does not know: rebind still finds the clear's successor（1.4.10）", async (t) => {
  const current = await fixture(t);
  // 下一版的观察器可能在每条记录里多写一个键（会话最后一次的强度，登记在 1.4.11）。更新途中助手读到这样的记录
  // 不能当作没有记录：共享片段只看它认得的键。
  clearedWindow(current, { effortLevel: "high" });
  const rebound = runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], {
    input: intent(),
  });
  equal(rebound.status, 0, JSON.stringify(rebound.json));
  deepEqual((rebound.json.observation as { handle: unknown }).handle, {
    kind: "claude-session",
    value: SESSION_B,
  });
  deepEqual(rebound.json.hook, { sessionStart: "observed" });
});

test("rebind of a worktree pod's product window observes the checkout from the clear start's working directory", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  const rebound = runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], {
    input: intent(["--worktree", "feature"]),
  });
  equal(rebound.status, 0, JSON.stringify(rebound.json));
  const worktree = (rebound.json.observation as { worktree?: { commonDir?: string } }).worktree;
  equal(worktree?.commonDir, "/stub/common/.git");
  equal(rebound.json.worktreeObservation, undefined);
});

test("rebind refuses without a link, when the link's process is not the pane's claude, when the window is not running or not registered", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  const rebind = () =>
    runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], { input: intent() });

  // 窗格里跑的是另一个 claude 进程（窗口在清空之后重启过）。
  paneRuns(current, 777);
  const elsewhere = rebind();
  equal(elsewhere.status, 1);
  equal(elsewhere.json.reason, "clear-process-mismatch");
  equal(typeof elsewhere.json.hint, "string");

  // 窗格已死：没有可以接上的会话。
  paneRuns(current, CLAUDE_PID, paneRow({ dead: true }));
  const dead = rebind();
  equal(dead.json.reason, "pane-dead");
  ok(String(dead.json.hint).includes("not running"));

  // 绑定会话以别的原因结束（不是 /clear）：没有链接。
  paneRuns(current, CLAUDE_PID);
  hookRecord(current, SESSION_A, "session-end", "2026-11-30T09:50:00.000Z", {
    endReason: "other",
    hostProcessId: CLAUDE_PID,
  });
  const notCleared = rebind();
  equal(notCleared.json.reason, "session-not-cleared");
  equal(typeof notCleared.json.hint, "string");
  deepEqual(tmuxCommands(current), ["list-panes"]);

  rmSync(runtimeFile(current, "window-bindings", `${PRODUCT_WINDOW_ID}.json`));
  equal(rebind().json.reason, "binding-missing");
});

test("resume refuses a cleared window in place and under --force instead of resuming the old session; the Controller's own pane included", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  const inPlace = runHelper(current, ["resume", "--window", PRODUCT_WINDOW_ID, "--in-place"], {
    input: intent(),
  });
  equal(inPlace.status, 1);
  equal(inPlace.json.reason, "session-cleared");
  ok(String(inPlace.json.hint).includes("rebind"));
  deepEqual(tmuxCommands(current), ["list-panes"], "no capture, no respawn");

  const forced = runHelper(current, ["resume", "--window", PRODUCT_WINDOW_ID, "--force"], {
    input: intent(),
  });
  equal(forced.json.reason, "session-cleared");
  equal(
    tmuxCommands(current).some((command) => ["new-window", "new-session"].includes(command)),
    false,
  );

  // 产品窗口自己清空之后的会话只能发回调（B7a 评审 S1）：它重启自己的窗口被拒绝，不碰 tmux。
  const ownEnvironment = {
    TMUX_PANE: "%9",
    TMUX: "/private/tmp/tmux-501/default,111,0",
    CLAUDE_CODE_SESSION_ID: SESSION_B,
  };
  const product = runHelper(current, ["resume", "--window", PRODUCT_WINDOW_ID, "--in-place"], {
    input: intent(),
    env: ownEnvironment,
  });
  equal(product.json.reason, "caller-not-controller");

  // 助手跑在 Controller 自己的窗格里（Controller 重启自己）：环境里已是新会话，先报清空而不是 self-mismatch。
  const controller = await fixture(t);
  clearedWindow(controller, {}, CONTROLLER_WINDOW_ID);
  const own = runHelper(controller, ["resume", "--window", CONTROLLER_WINDOW_ID, "--in-place"], {
    input: intent([], CONTROLLER_WINDOW_ID),
    env: ownEnvironment,
  });
  equal(own.json.reason, "session-cleared");
});

test("resume --in-place --undo-clear brings the bound session back in a cleared window's pane: the path for a window cleared while it holds a work claim", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  // 清空之后的窗格是闲置的：空输入框，没有在跑的回合。
  writeFileSync(
    path.join(current.state, "capture.txt"),
    "──────────\n❯ \n──────────\n  ⏵⏵ auto mode on (shift+tab to cycle)\n",
  );
  const refusal = runHelper(current, ["resume", "--window", PRODUCT_WINDOW_ID, "--in-place"], {
    input: intent(),
  });
  equal(refusal.json.reason, "session-cleared");
  ok(String(refusal.json.hint).includes("--undo-clear"), "the refusal names the claim-held path");

  const undone = runHelper(
    current,
    ["resume", "--window", PRODUCT_WINDOW_ID, "--in-place", "--undo-clear", "--wait", "0"],
    { input: intent() },
  );
  equal(undone.status, 0, JSON.stringify(undone.json));
  equal(undone.json.command, "resume");
  equal(undone.json.resumed, true);
  equal(undone.json.inPlace, true);
  // 绑定的会话，不是清空之后的那个：绑定、定位器与认领都指着它，所以之后不用登记。
  deepEqual((undone.json.observation as { handle: unknown }).handle, {
    kind: "claude-session",
    value: SESSION_A,
  });
  const respawn = readFileSync(current.log, "utf8")
    .split("\n")
    .find((line) => line.startsWith("respawn-pane"));
  ok(respawn !== undefined, "the pane is restarted in place");
  // 命令是加了 shell 引号的一串：只核对它带 --resume 与绑定的会话。
  ok(respawn.includes("--resume") && respawn.includes(SESSION_A), respawn);
  // 续行的那一句随重启一起给（nudge 只管停在 API 报错上的窗口）：缺省的那一句——工作区语言的、说明是 Wakeflow 的
  // Controller 发的（L38）——或 --text 给的。
  ok(respawn.includes(PINNED_CONTINUE_PHRASES.en), respawn);
  equal(undone.json.continued, true);
  equal(typeof undone.json.textDigest, "string");
  // 这一句与 nudge 推的一样留一条记录：导入时 Wakeflow 据此把它认作 Controller 推的，不算窗口外的提示。
  const helperDirectory = path.join(current.root, ...RUNTIME.split("/"), "observations", "helper");
  const pushed = readdirSync(helperDirectory)
    .filter((name) => name.includes("-nudge-"))
    .map(
      (name) =>
        JSON.parse(readFileSync(path.join(helperDirectory, name), "utf8")) as Record<
          string,
          unknown
        >,
    );
  equal(pushed.length, 1);
  equal(pushed[0]?.kind, "WakeflowWindowNudge");
  equal(pushed[0]?.windowId, PRODUCT_WINDOW_ID);
  equal(pushed[0]?.textDigest, undone.json.textDigest);
  const worded = runHelper(
    current,
    [
      "resume",
      "--window",
      PRODUCT_WINDOW_ID,
      "--in-place",
      "--undo-clear",
      "--text",
      "继续",
      "--wait",
      "0",
    ],
    { input: intent() },
  );
  equal(worded.status, 0, JSON.stringify(worded.json));
  ok(
    readFileSync(current.log, "utf8")
      .split("\n")
      .some((line) => line.startsWith("respawn-pane") && line.includes("继续")),
  );
  equal(respawn.includes(SESSION_B), false, "the session the clear started is not resumed");
  equal(
    tmuxCommands(current).some((command) => ["new-window", "new-session"].includes(command)),
    false,
    "no new pane",
  );

  // 不带 --in-place 的 resume（新开一个 pane）不认这个开关：窗格还活着，清空的守卫照旧。
  const forced = runHelper(
    current,
    ["resume", "--window", PRODUCT_WINDOW_ID, "--force", "--undo-clear"],
    { input: intent() },
  );
  equal(forced.json.reason, "session-cleared");
});

test("resume --in-place --undo-clear --no-continue brings the bound session back without the continue phrase: the path for a cleared window whose delivery has not landed", async (t) => {
  const current = await fixture(t);
  clearedWindow(current);
  writeFileSync(
    path.join(current.state, "capture.txt"),
    "──────────\n❯ \n──────────\n  ⏵⏵ auto mode on (shift+tab to cycle)\n",
  );
  const quiet = runHelper(
    current,
    [
      "resume",
      "--window",
      PRODUCT_WINDOW_ID,
      "--in-place",
      "--undo-clear",
      "--no-continue",
      "--wait",
      "0",
    ],
    { input: intent() },
  );
  equal(quiet.status, 0, JSON.stringify(quiet.json));
  equal(quiet.json.resumed, true);
  deepEqual((quiet.json.observation as { handle: unknown }).handle, {
    kind: "claude-session",
    value: SESSION_A,
  });
  const respawn = readFileSync(current.log, "utf8")
    .split("\n")
    .find((line) => line.startsWith("respawn-pane"));
  ok(respawn !== undefined, "the pane is restarted in place");
  ok(respawn.includes("--resume") && respawn.includes(SESSION_A), respawn);
  // 没有可接着做的：命令里没有那一句，结果不说 continued，也没有推送记录。
  equal(respawn.includes(PINNED_CONTINUE_PHRASES.en), false, respawn);
  equal(quiet.json.continued, undefined);
  equal(quiet.json.textDigest, undefined);
  const helperDirectory = path.join(current.root, ...RUNTIME.split("/"), "observations", "helper");
  equal(
    existsSync(helperDirectory) &&
      readdirSync(helperDirectory).some((name) => name.includes("-nudge-")),
    false,
    "no nudge record",
  );
});

test("launch refuses to adopt an unregistered window whose claude process started another session after its launch session", async (t) => {
  const current = await fixture(t);
  paneRuns(current, CLAUDE_PID, paneRow({ marked: "launched" }));
  writeFileSync(
    path.join(current.state, `args-${CLAUDE_PID}.txt`),
    `/opt/claude/bin/claude --session-id ${SESSION_A} --permission-mode auto\n`,
  );
  hookRecord(current, SESSION_A, "session-start", "2026-11-30T09:00:00.000Z", {
    startSource: "startup",
    hostProcessId: CLAUDE_PID,
  });
  // 还没有清空：照常收养 argv 里的会话。
  const adopted = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID, "--wait", "0"], {
    input: intent(),
  });
  equal(adopted.status, 0, JSON.stringify(adopted.json));
  equal(adopted.json.adopted, true);
  // 清空之后（未绑定的会话不写结束记录，只有新会话的开始）：argv 里的会话已经不是窗口里跑的那个。
  hookRecord(current, SESSION_B, "session-start", "2026-11-30T09:30:00.150Z", {
    startSource: "clear",
    hostProcessId: CLAUDE_PID,
  });
  const refused = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID, "--wait", "0"], {
    input: intent(),
  });
  equal(refused.status, 1);
  equal(refused.json.reason, "adopt-session-cleared");
  deepEqual(refused.json.tmux, { windowId: "@5", paneId: "%9" });
  deepEqual(tmuxCommands(current), ["list-panes"]);
});
