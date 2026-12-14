import { deepEqual, equal, match, notEqual, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { pathToFileURL } from "node:url";
import { WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA } from "../../../src/contracts/generated/entrypoints/wakeflow-window-host-binding-registration-result.generated.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type { WakeflowWindowRole } from "../../../src/contracts/vocabulary/wakeflow-role-tool-access.js";
import { WAKEFLOW_NODE_ENGINES } from "../../../src/contracts/vocabulary/wakeflow-runtime-engines.js";
import { computeSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseJsonValue } from "../../../src/foundation/data/json-value.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { createRuntimeJsonSchemaValidator } from "../../../src/foundation/schema/runtime-json-schema.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { computeDeliveryPromptDigest } from "../../../src/governance/delivery/delivery-envelope.js";
import { classifyTargetSessionPrompts } from "../../../src/governance/result/target-session-prompts.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_COMMAND,
  CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
  CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
  CLAUDE_CODE_DESKTOP_ASSET_REF,
  WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE,
} from "../../../src/hosts/claude-code/claude-code-desktop-asset.js";
import {
  CLAUDE_CODE_HOST_ASSETS,
  executeClaudeCodeHostAssetOperation,
  planClaudeCodeHostAssetOperation,
} from "../../../src/hosts/claude-code/claude-code-host-asset-operation.js";
import { claudeCodeMcpPermissionRulesFor } from "../../../src/hosts/claude-code/claude-code-mcp-permission-rules.js";
import { listHelperNudgeRecords } from "../../../src/kernel/helper-observation-file.js";
import { readHostHookObservations } from "../../../src/kernel/hook-observations.js";
import {
  hostHelperObservationsRootRef,
  hostWindowLocatorsRootRef,
} from "../../../src/kernel/layout.js";
import { renderPromptPermitIdLine } from "../../../src/kernel/prompt-digest.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { clearClaudeSessionThroughObserver } from "../../support/claude-hook-observer.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeFakeCli } from "../../support/fake-cli.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { writeObservedHookRecord } from "../../support/observed-hook-record.js";
import { jsonValueSchema } from "../../support/typed-fixture-values.js";
import {
  expectedClaudeCodeRuleArguments,
  expectedClaudeCodeWriteDenyReport,
} from "./claude-code-session-rules.fixture.js";
import {
  PINNED_CONTINUE_PHRASES,
  PRE_1_4_11_CONTINUE_PHRASE,
  setPresentationLanguage,
} from "./controller-phrases.fixture.js";

useDisposableDurability();

/**
 * Claude 桌面会话助手资产（ADR-0025 D4；2 级能力测试）：资产由仓库测试用 node 直接执行，claude、script、ps 与
 * git 都是记录 argv 并按状态目录应答的桩，所以三步开窗的精确序列（prompt 在 --bg 之后、--name、意图参数、
 * --allowedTools 最后；没有 --session-id 与 --worktree）、每个拒绝码、stdout 的一行 JSON、退出码与"输出里没有
 * 绝对路径"都能精确断言，而不依赖机器上有没有桌面 app。hook 记录由桩按观察器的文件名约定写进一次性工作区。
 */

const PROGRAM_ID = "program_11111111-1111-4111-8111-111111111111";
const CONTROLLER_WINDOW_ID = "window_55555555-5555-4555-8555-555555555555";
const PRODUCT_WINDOW_ID = "window_88888888-8888-4888-8888-888888888888";
const DESIGN_WINDOW_ID = "window_66666666-6666-4666-8666-666666666666";
const INTENT_DIGEST = `sha256:${"ab".repeat(32)}`;
const PROMPT_DIGEST = `sha256:${"cd".repeat(32)}`;
/** 宿主分配的会话 id（hook 的 session_id）与 `claude --bg` 打印的短 id。 */
const SESSION_ID = "0f0f0f0f-1111-4222-8333-444444444444";
const SHORT_ID = "0f0f0f0f";
const CONTROLLER_SESSION_ID = "9c9c9c9c-2222-4333-8444-555555555555";
const BINDING_ID = "binding_77777777-7777-4777-8777-777777777777";
const LOCATOR_ID = "locator_99999999-9999-4999-8999-999999999999";
const RUNTIME = ".wakeflow-local/runtime/hosts/claude-code";
const SEPARATOR = "\u001f";

/**
 * claude 桩：--bg 记录 cwd、写首条 session-start 记录并打印 "backgrounded · <短 id> · <名字>"；agents 按状态目录里
 * 的 agents-<n>.json（第 n 次调用）或 agents.json 应答；--desktop --resume 写第二条 session-start 记录并打印
 * Opening session；各失败形态由状态目录里的标记文件触发。
 */
const CLAUDE_STUB = `#!/bin/bash
set -u
state="$WAKEFLOW_STUB_STATE"
log="$WAKEFLOW_STUB_LOG"
{ printf '%s' "claude"; for arg in "$@"; do printf '\\x1f%s' "$arg"; done; printf '\\n'; } >> "$log"
if [ -n "\${WAKEFLOW_STUB_ENV:-}" ]; then env > "$WAKEFLOW_STUB_ENV"; fi
if [ "\${WAKEFLOW_STUB_HANG:-}" = "\${1:-}" ]; then sleep 30; fi
sid="${SESSION_ID}"
if [ -f "$state/session-id.txt" ]; then sid="$(<"$state/session-id.txt")"; fi
hook() {
  if [ -n "\${WAKEFLOW_STUB_HOOKS:-}" ]; then
    cwd="$PWD"
    if [ -n "\${WAKEFLOW_STUB_SESSION_CWD:-}" ]; then cwd="$WAKEFLOW_STUB_SESSION_CWD"; fi
    n=0
    if [ -f "$state/hook-counter" ]; then n="$(<"$state/hook-counter")"; fi
    n=$((n + 1)); printf '%s\\n' "$n" > "$state/hook-counter"
    # 桩写的残缺开始记录（T0b 点名的手写处）：不是观察器写的，kind stub 只带助手认会话开始的几个键，source 是宿主
    # 输入的键名（内核记录里叫 startSource）；测的是助手按文件名与这几个键读。
    printf '{"kind":"stub","event":"session-start","sessionId":"%s","cwd":"%s","source":"%s"}\\n' "$sid" "$cwd" "$2" > "$WAKEFLOW_STUB_HOOKS/$1-session-start-0000000$n-0000-4000-8000-000000000000.json"
  fi
}
case "\${1:-}" in
  --version) echo "9.9.9 (Claude Code)" ;;
  --bg)
    printf '%s\\n' "$PWD" > "$state/bg-cwd.txt"
    if [ -e "$state/bg-not-trusted" ]; then echo "Workspace not trusted: run claude in $PWD once and accept the dialog" >&2; exit 1; fi
    if [ -e "$state/bg-fail" ]; then echo "stub: bg failed at /private/stub/path" >&2; exit 1; fi
    if [ -e "$state/bg-garbled" ]; then echo "started something"; exit 0; fi
    name=""; prev=""
    for arg in "$@"; do if [ "$prev" = "--name" ]; then name="$arg"; fi; prev="$arg"; done
    hook 20260924T000000000Z startup
    echo "backgrounded · ${SHORT_ID} · $name" ;;
  agents)
    if [ -e "$state/agents-fail" ]; then echo "stub: agents failed" >&2; exit 1; fi
    n=0
    if [ -f "$state/agents-counter" ]; then n="$(<"$state/agents-counter")"; fi
    n=$((n + 1)); printf '%s\\n' "$n" > "$state/agents-counter"
    if [ -f "$state/agents-$n.json" ]; then printf '%s\\n' "$(<"$state/agents-$n.json")"
    elif [ -f "$state/agents.json" ]; then printf '%s\\n' "$(<"$state/agents.json")"
    else echo "[]"; fi ;;
  stop)
    if [ -e "$state/stop-fail" ]; then echo "stub: stop failed" >&2; exit 1; fi
    : > "$state/stopped-\${2:-}" ;;
  --desktop)
    if [ -e "$state/desktop-not-running" ]; then echo "Claude Desktop is not running; start it and sign in" >&2; exit 1; fi
    if [ "\${2:-}" != "--resume" ]; then
      if [ -e "$state/desktop-open-fail" ]; then echo "stub: could not open the folder" >&2; exit 1; fi
      : > "$state/opened-folder"; printf '%s\\n' "$PWD" > "$state/opened-folder"
      echo "Opening $PWD in Claude Desktop"; exit 0
    fi
    if [ -e "$state/desktop-no-session" ]; then echo "No session found with id \${3:-} under /private/stub/sessions" >&2; exit 1; fi
    if [ -e "$state/desktop-silent" ]; then exit 0; fi
    if [ ! -e "$state/desktop-no-hook" ]; then hook 20260924T000001000Z resume; fi
    echo "Opening session \${3:-} in Claude Desktop" ;;
  *) echo "stub: unknown claude invocation" >&2; exit 2 ;;
esac
`;

/** script(1) 桩：记录 argv，丢掉 -q 与 typescript 文件参数后直接执行命令（真实的 script 多开一个伪终端）。 */
const SCRIPT_STUB = `#!/bin/bash
set -u
{ printf '%s' "script"; for arg in "$@"; do printf '\\x1f%s' "$arg"; done; printf '\\n'; } >> "$WAKEFLOW_STUB_LOG"
if [ "\${1:-}" = "-q" ]; then shift; fi
shift
exec "$@"
`;

/** 进程表来自 ps.txt（只用 bash 内建，PATH 里没有 coreutils 时也能应答）。 */
const PS_STUB = `#!/bin/bash
set -u
{ printf '%s' "ps"; for arg in "$@"; do printf '\\x1f%s' "$arg"; done; printf '\\n'; } >> "$WAKEFLOW_STUB_LOG"
if [ -f "$WAKEFLOW_STUB_STATE/ps.txt" ]; then printf '%s\\n' "$(<"$WAKEFLOW_STUB_STATE/ps.txt")"; fi
`;

const GIT_STUB = `#!/bin/bash
if [ -n "\${WAKEFLOW_REAL_GIT:-}" ]; then exec "$WAKEFLOW_REAL_GIT" "$@"; fi
case "$1 $2" in
  "worktree list") printf 'worktree %s\\nHEAD 0123456789abcdef0123456789abcdef01234567\\nbranch refs/heads/worktree-wakeflow-feature\\n\\n' "$PWD" ;;
  "rev-parse --git-common-dir") echo "/stub/common/.git" ;;
  *) exit 2 ;;
esac
`;

/** 桌面 app 在运行的进程表：主进程、一个 Helper 渲染进程与 app 内置的小写 claude 二进制（后两者不算 app）。 */
const PS_WITH_APP = [
  "  501 /Applications/Claude.app/Contents/MacOS/Claude",
  "  502 /Applications/Claude.app/Contents/Frameworks/Claude Helper (Renderer).app/Contents/MacOS/Claude Helper (Renderer) --type=renderer",
  "  503 /Volumes/stub/Application Support/Claude/claude-code/9.9.9/abc/claude.app/Contents/MacOS/claude --desktop-ipc",
].join("\n");
const PS_WITHOUT_APP = PS_WITH_APP.split("\n").slice(1).join("\n");

/** `claude agents --json --all` 的两种行（现场 L17 的字段）：--bg 起的后台作业与桌面侧栏里的 interactive 会话。 */
function backgroundRow(state: string, sessionId = SESSION_ID): Record<string, unknown> {
  return {
    id: SHORT_ID,
    cwd: "/stub/ProductA",
    kind: "background",
    startedAt: 1793320287562,
    sessionId,
    name: "Product A",
    state,
  };
}

function interactiveRow(
  sessionId: string,
  status: string,
  name = "Controller",
  pid = 4242,
): Record<string, unknown> {
  return {
    pid,
    cwd: "/stub/workspace",
    kind: "interactive",
    startedAt: 1793389527288,
    sessionId,
    name,
    status,
  };
}

interface Fixture {
  readonly parent: string;
  readonly root: string;
  readonly assetPath: string;
  readonly bin: string;
  readonly state: string;
  readonly log: string;
  readonly hooks: string;
}

async function fixture(t: TestContext, prefix = "wakeflow-desktop-asset-"): Promise<Fixture> {
  // realpath：助手从自身位置推导根时经过 ESM 加载器的符号链接解析，断言要比同一形态的路径。
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), prefix)));
  const root = path.join(parent, "workspace");
  mkdirSync(root, { recursive: true });
  mkdirSync(path.join(parent, "ProductA"), { recursive: true });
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
  writeFakeCli(bin, "claude", CLAUDE_STUB);
  writeFakeCli(bin, "script", SCRIPT_STUB);
  writeFakeCli(bin, "ps", PS_STUB);
  writeFakeCli(bin, "git", GIT_STUB);
  const state = path.join(parent, "state");
  mkdirSync(state);
  writeFileSync(path.join(state, "ps.txt"), `${PS_WITH_APP}\n`);
  writeFileSync(
    path.join(state, "agents.json"),
    JSON.stringify([backgroundRow("done"), interactiveRow(CONTROLLER_SESSION_ID, "busy")]),
  );
  const log = path.join(parent, "calls.log");
  writeFileSync(log, "");
  const rooted = await RootedDirectory.open(root);
  try {
    const planned = await planClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.desktop);
    ok(planned !== null, "missing asset must plan one operation");
    await executeClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.desktop, {
      operation: planned.payload,
      recoveringAffectedOperation: false,
    });
  } finally {
    await rooted.close();
  }
  t.after(() => {
    rmSync(parent, { recursive: true, force: true });
  });
  return Object.freeze({
    parent,
    root,
    assetPath: path.join(root, ...CLAUDE_CODE_DESKTOP_ASSET_REF.split("/")),
    bin,
    state,
    log,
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
  options: {
    readonly input?: string;
    readonly env?: Readonly<Record<string, string>>;
    /** worktree 观察按合同原样携带 `git worktree list --porcelain`，其中有检出的绝对路径。 */
    readonly allowPaths?: boolean;
  } = {},
): HelperRun {
  // 环境从零构造：测试本身可能跑在 Claude Code 或 tmux 里，不能把宿主的会话变量漏给助手。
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
  if (options.allowPaths !== true) {
    equal(lines[0]?.includes(current.parent), false, "helper output must not carry absolute paths");
  }
  return Object.freeze({
    status: result.status,
    json: JSON.parse(lines[0] ?? "null") as Record<string, unknown>,
  });
}

function callLog(current: Fixture): readonly (readonly string[])[] {
  return readFileSync(current.log, "utf8")
    .split("\n")
    .filter((line) => line.length > 0)
    .map((line) => line.split(SEPARATOR));
}

function resetLog(current: Fixture): void {
  writeFileSync(current.log, "");
}

function marker(current: Fixture, name: string): void {
  writeFileSync(path.join(current.state, name), "");
}

function clearMarker(current: Fixture, name: string): void {
  rmSync(path.join(current.state, name), { force: true });
}

function setAgents(current: Fixture, rows: readonly Record<string, unknown>[]): void {
  writeFileSync(path.join(current.state, "agents.json"), JSON.stringify(rows));
  rmSync(path.join(current.state, "agents-counter"), { force: true });
}

/** 与桌面渲染器（claude-code-window-launch-instructions.ts）同形的意图：没有 --session-id，没有 --worktree。 */
function launchIntent(
  displayTitle: string,
  cwd: string,
  extraArguments: readonly string[] = [],
  role: WakeflowWindowRole = displayTitle === "Controller" ? "controller" : "product",
): Record<string, unknown> {
  return {
    intentDigest: INTENT_DIGEST,
    role,
    podId: "pod_99999999-9999-4999-8999-999999999999",
    podName: "main",
    podPlacement: "primary",
    displayTitle,
    root: { kind: "program", rootId: PROGRAM_ID, configuredPlacement: cwd },
    worktree: null,
    attachedWorktrees: [],
    execution: {
      kind: "claude-code-desktop",
      desktop: { title: displayTitle, cwd },
      command: "claude",
      arguments: [
        "--permission-mode",
        "auto",
        "--effort",
        "xhigh",
        "--add-dir",
        "<workspace root>",
        ...extraArguments,
      ],
      sessionIdPolicy: "host-assigned",
      registration:
        "report handle kind claude-session with the host-assigned session id read back from claude --bg, plus desktop.sessionId local_<that id>",
      worktree: null,
      attachedWorktrees: [],
    },
  };
}

/** 助手在 --bg 之后传的固定启动提示（脚本里的 startupPrompt；设计 §3.3，裁定 3）。 */
function startupPrompt(windowId: string, role: string, title: string): string {
  return `Wakeflow: this Claude Code session is the ${role} window ${windowId} (${title}) of a Wakeflow workspace, opened by the Wakeflow Controller through the desktop transport; its execution root is the current working directory. Do not load skills, call tools or start any work now: the Controller will send the first real prompt into this session. On this first turn reply with exactly: ok`;
}

function launch(
  current: Fixture,
  intent: Record<string, unknown>,
  args: readonly string[] = [],
  options: {
    readonly env?: Readonly<Record<string, string>>;
    readonly allowPaths?: boolean;
    readonly windowId?: string;
  } = {},
): HelperRun {
  const windowId = options.windowId ?? PRODUCT_WINDOW_ID;
  return runHelper(current, ["launch", "--window", windowId, "--wait", "1", ...args], {
    input: JSON.stringify(intent),
    env: { WAKEFLOW_STUB_HOOKS: current.hooks, ...(options.env ?? {}) },
    ...(options.allowPaths === undefined ? {} : { allowPaths: options.allowPaths }),
  });
}

function writeLocator(current: Fixture, windowId: string, sessionId: string): void {
  writeFileSync(
    path.join(
      current.root,
      ...RUNTIME.split("/"),
      "identity",
      "window-locators",
      `${windowId}.json`,
    ),
    JSON.stringify({
      kind: "WakeflowWindowLocator",
      schemaVersion: 1,
      locatorId: LOCATOR_ID,
      programId: PROGRAM_ID,
      hostId: "claude-code",
      windowId,
      bindingId: BINDING_ID,
      provider: "desktop",
      desktop: { sessionId: `local_${sessionId}` },
      registeredAt: "2026-09-24T00:00:00.000Z",
    }),
  );
}

function writeBinding(current: Fixture, windowId: string, sessionId: string): void {
  writeFileSync(
    path.join(
      current.root,
      ...RUNTIME.split("/"),
      "identity",
      "window-bindings",
      `${windowId}.json`,
    ),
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
}

/**
 * 观察器的记录文件名约定：`<时间紧凑形>-<事件>-<recordId>.json`，新记录在 UTC 日 / 摘要前缀分片下。故意手写的残缺记录
 * （只有助手读的几个键，观察器从不这样写）：测的是助手按它认得的键读；助手读观察器真实写下的记录由
 * `tests/capabilities/endpoint/helper-observation-join.load.test.ts` 管（T0b）。
 */
function writeHookRecord(
  directory: string,
  compact: string,
  event: string,
  record: Readonly<Record<string, unknown>>,
): string {
  mkdirSync(directory, { recursive: true });
  const recordId = record.recordId as string;
  const file = path.join(directory, `${compact}-${event}-${recordId}.json`);
  writeFileSync(file, JSON.stringify({ event, ...record }));
  return file;
}

/** launch 的启动命令以恰好一次 --allowedTools 结尾：该角色的 MCP 规则加助手的绝对路径规则。 */
function assertSessionPermissionRules(
  current: Fixture,
  words: readonly string[],
  role: WakeflowWindowRole = "product",
): void {
  const expected = expectedClaudeCodeRuleArguments({
    role,
    root: current.root,
    ledgerRoot: "Ledger",
    assetPath: current.assetPath,
    peerSubcommand: "landing",
  });
  deepEqual(words.slice(-expected.length), expected);
  equal(words.filter((word) => word === "--allowedTools").length, 1, words.join(" "));
  equal(
    words.filter((word) => word === "--disallowedTools").length,
    role === "controller" ? 0 : 1,
    words.join(" "),
  );
}

test("desktop asset is a fixed 0600 file whose command and permission rule agree, carries no paths or unfilled build tokens, and its operation plans, publishes and recovers byte-exactly", async (t) => {
  const current = await fixture(t);
  equal(statSync(current.assetPath).mode & 0o777, 0o600);
  equal(computeSha256Digest(readFileSync(current.assetPath)), CLAUDE_CODE_DESKTOP_ASSET_DIGEST);
  equal(readFileSync(current.assetPath, "utf8"), CLAUDE_CODE_DESKTOP_ASSET_CONTENT);
  // 发布字节是装配后的模板：构建期记号必须全部换成了字面量（批 1，§13.238）。
  equal(/__WAKEFLOW_[A-Z0-9_]+__/u.test(CLAUDE_CODE_DESKTOP_ASSET_CONTENT), false);
  equal(CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes("/Users/"), false);
  equal(CLAUDE_CODE_DESKTOP_ASSET_CONTENT.endsWith("\n"), true);
  // 助手里的定位器目录字面量等于内核布局常量（助手是自包含脚本，不能 import 运行时）。
  ok(
    CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes(
      `const LOCATORS = \`\${RUNTIME}${hostWindowLocatorsRootRef("claude-code").slice(RUNTIME.length)}\`;`,
    ),
    "the helper reads locators from the kernel's locator directory",
  );
  // 助手永不 claude rm（L17 E6）；意图里只收渲染器给出的四个旗标，--session-id 与 --worktree 不在其中（E6、E7；
  // 1.4.11 起是允许表，取代禁用表，V7 L14 F1）。
  equal(CLAUDE_CODE_DESKTOP_ASSET_CONTENT.includes('"rm"'), false);
  ok(
    /const DESKTOP_LAUNCH_FLAGS = Object\.freeze\(\[\s*"--permission-mode",\s*"--effort",\s*"--model",\s*"--add-dir",\s*\]\);/u.test(
      CLAUDE_CODE_DESKTOP_ASSET_CONTENT,
    ),
    "the helper admits only the renderer's flags, so --session-id and --worktree are refused",
  );
  equal(CLAUDE_CODE_DESKTOP_ASSET_COMMAND, `node ${CLAUDE_CODE_DESKTOP_ASSET_REF}`);
  equal(
    WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE,
    `Bash(${CLAUDE_CODE_DESKTOP_ASSET_COMMAND} *)`,
  );
  const asset = CLAUDE_CODE_HOST_ASSETS.desktop;
  equal(asset.operationKind, "desktop-asset");
  equal(asset.ownerId, "claude-code-desktop-asset");
  equal(asset.blocker, "claude-desktop-asset-unreadable");
  const rooted = await RootedDirectory.open(current.root);
  try {
    equal(await planClaudeCodeHostAssetOperation(rooted, asset), null);
    writeFileSync(current.assetPath, `${CLAUDE_CODE_DESKTOP_ASSET_CONTENT}// drift\n`, {
      mode: 0o600,
    });
    const drifted = await planClaudeCodeHostAssetOperation(rooted, asset);
    ok(drifted !== null, "byte drift must plan one operation");
    equal(drifted.operationId, "claude-desktop-asset:install");
    equal(drifted.operationKind, asset.operationKind);
    equal(drifted.ownerId, asset.ownerId);
    equal(drifted.targetKey, "asset:claude-code:desktop");
    equal(drifted.sourceDigest, computeSha256Digest(readFileSync(current.assetPath)));
    equal(drifted.targetDigest, CLAUDE_CODE_DESKTOP_ASSET_DIGEST);
    deepEqual(drifted.payload, {
      fileName: "desktop.mjs",
      digest: CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
    });
    const updated = await executeClaudeCodeHostAssetOperation(rooted, asset, {
      operation: drifted.payload,
      recoveringAffectedOperation: false,
    });
    deepEqual(updated, {
      operationId: "claude-desktop-asset:install",
      disposition: "updated",
      targetDigest: CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
    });
    equal(computeSha256Digest(readFileSync(current.assetPath)), CLAUDE_CODE_DESKTOP_ASSET_DIGEST);
    equal(statSync(current.assetPath).mode & 0o777, 0o600);
    // affected 恢复：目标已是期望字节即 current，不再写。
    const recovered = await executeClaudeCodeHostAssetOperation(rooted, asset, {
      operation: drifted.payload,
      recoveringAffectedOperation: true,
    });
    equal(recovered.disposition, "current");
  } finally {
    await rooted.close();
  }
});

test("the desktop launch intent fixture is the public launchIntent shape the server emits", () => {
  const schemaId = WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA.$id;
  if (typeof schemaId !== "string") throw new Error("Expected the result Schema $id.");
  const validate = createRuntimeJsonSchemaValidator(
    jsonValueSchema({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      $id: "urn:wakeflow:test:desktop-asset:launch-intent",
      $ref: `${schemaId}#/$defs/inspectionResult/properties/launchIntent`,
    }),
    [WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA],
  );
  for (const intent of [
    launchIntent("Controller", "."),
    launchIntent("Product A", "../ProductA"),
  ]) {
    const admitted = validate(parseJsonValue(intent));
    equal(admitted.ok, true, JSON.stringify(admitted));
  }
});

test("preflight 的 supported 按 Node 范围的每一段判断：每段的下界与段内的版本算数，下界之前、两段之间与上界之外不算（A6）", async (t) => {
  const current = await fixture(t);
  // 让助手看到指定的 Node 版本：预加载模块在助手之前换掉 `process.versions`，跑的仍是本进程的这个二进制，
  // 所以结果不取决于机器上装着哪些 Node。
  const preload = path.join(current.parent, "present-node.mjs");
  writeFileSync(
    preload,
    'Object.defineProperty(process, "versions", { value: Object.freeze({ ...process.versions, node: process.env.WAKEFLOW_TEST_PRESENTED_NODE }), enumerable: true, configurable: true });\n',
  );
  for (const [version, supported] of [
    ["24.22.3", true],
    ["24.999.0", true],
    ["26.13.1", true],
    ["26.999.0", true],
    ["24.22.2", false],
    ["25.0.0", false],
    ["26.13.0", false],
    ["27.0.0", false],
  ] as const) {
    const run = runHelper(current, ["preflight"], {
      env: {
        NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
        WAKEFLOW_TEST_PRESENTED_NODE: version,
      },
    });
    equal(run.status, 0, version);
    const node = run.json.node as { readonly engines?: unknown; readonly supported?: unknown };
    equal(node.engines, WAKEFLOW_NODE_ENGINES, version);
    equal(node.supported, supported, version);
  }
});

test("preflight reports node, claude, the pseudo-terminal wrapper, the desktop app process and the session proof without touching anything", async (t) => {
  const current = await fixture(t);
  const run = runHelper(current, ["preflight"]);
  equal(run.status, 0, JSON.stringify(run.json));
  deepEqual(run.json.node, {
    available: true,
    version: process.version,
    path: process.execPath,
    engines: WAKEFLOW_NODE_ENGINES,
    supported: true,
  });
  deepEqual(run.json.claude, {
    available: true,
    version: "9.9.9 (Claude Code)",
    install: "wrapper",
  });
  deepEqual(run.json.script, { available: true });
  deepEqual(run.json.desktop, { appRunning: true, processTable: "available" });
  equal(run.json.sessionIdVisible, false);
  equal(run.json.sessionProven, null);
  deepEqual(
    callLog(current).map((entry) => entry.slice(0, 2)),
    [
      ["ps", "-axo"],
      ["claude", "--version"],
    ],
  );
  // 只有 Helper 渲染进程与 app 内置的小写 claude 二进制：app 不在运行。
  writeFileSync(path.join(current.state, "ps.txt"), `${PS_WITHOUT_APP}\n`);
  deepEqual(runHelper(current, ["preflight"]).json.desktop, {
    appRunning: false,
    processTable: "available",
  });
  // 本会话的 session-start 记录决定 sessionProven（§13.188）：没有记录的是引导会话。
  const own = { CLAUDE_CODE_SESSION_ID: CONTROLLER_SESSION_ID };
  equal(runHelper(current, ["preflight"], { env: own }).json.sessionProven, false);
  writeHookRecord(
    path.join(current.hooks, "20260924", "ee"),
    "20260924T000000000Z",
    "session-start",
    {
      recordId: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
      sessionId: CONTROLLER_SESSION_ID,
      recordedAt: "2026-09-24T00:00:00.000Z",
    },
  );
  const proven = runHelper(current, ["preflight"], { env: own });
  equal(proven.json.sessionIdVisible, true);
  equal(proven.json.sessionProven, true);
  // script(1) 不在 PATH 上：preflight 如实报告，launch 在碰任何宿主命令之前拒绝。
  rmSync(path.join(current.bin, "script"));
  const noScript = runHelper(current, ["preflight"], { env: { PATH: current.bin } });
  deepEqual(noScript.json.script, { available: false });
  resetLog(current);
  const refused = launch(current, launchIntent("Product A", "../ProductA"), [], {
    env: { PATH: current.bin },
  });
  equal(refused.status, 1);
  equal(refused.json.reason, "script-unavailable");
  deepEqual(callLog(current), []);
});

test("desktop helper admits only the current config version and refuses to run outside a workspace", async (t) => {
  const current = await fixture(t);
  const configPath = path.join(current.root, "wakeflow.config.json");
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  for (const version of [1, 3, "2"]) {
    writeFileSync(configPath, `${JSON.stringify({ ...config, schemaVersion: version })}\n`);
    const run = runHelper(current, ["preflight"]);
    equal(run.status, 1);
    equal(run.json.reason, "config-invalid");
  }
  writeFileSync(configPath, `${JSON.stringify(config)}\n`);
  // tmux 助手的子命令不属于桌面助手。
  const unknown = runHelper(current, ["teardown"]);
  equal(unknown.status, 1);
  equal(unknown.json.reason, "command-unknown");
  rmSync(configPath);
  const outside = runHelper(current, ["preflight"]);
  equal(outside.status, 1);
  equal(outside.json.reason, "root-unresolved");
  equal(existsSync(current.assetPath), true);
});

test("the helper strips every Claude session and host variable before running claude and keeps only the user's Claude configuration（§13.132）", async (t) => {
  const current = await fixture(t);
  const dump = path.join(current.state, "env.txt");
  const run = runHelper(current, ["preflight"], {
    env: {
      WAKEFLOW_STUB_ENV: dump,
      CLAUDE_CONFIG_DIR: "claude-config",
      CLAUDE_CODE_USE_BEDROCK: "1",
      CLAUDECODE: "1",
      CLAUDE_CODE_ENTRYPOINT: "cli",
      CLAUDE_CODE_SSE_PORT: "12345",
      CLAUDE_CODE_SESSION_ID: SESSION_ID,
      CLAUDE_PROJECT_DIR: "project",
      CLAUDE_EFFORT: "max",
      CLAUDE_CODE_DESKTOP_APP_VERSION: "9.9.9",
      CLAUDE_CODE_SKIP_BEDROCK_AUTH: "1",
      CLAUDE_CODE_OAUTH_TOKEN: "user-token",
      ANTHROPIC_BASE_URL: "https://example.invalid",
      TMUX: "/private/stub/tmux-501/default,1,0",
      TMUX_PANE: "%3",
      LANG: "C",
    },
  });
  equal(run.status, 0, JSON.stringify(run.json));
  const names = new Map(
    readFileSync(dump, "utf8")
      .split("\n")
      .filter((line) => line.includes("="))
      .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
  );
  equal(names.get("CLAUDE_CONFIG_DIR"), "claude-config");
  equal(names.get("CLAUDE_CODE_USE_BEDROCK"), "1");
  equal(names.get("CLAUDE_CODE_SKIP_BEDROCK_AUTH"), "1");
  equal(names.get("CLAUDE_CODE_OAUTH_TOKEN"), "user-token");
  equal(names.get("ANTHROPIC_BASE_URL"), "https://example.invalid");
  equal(names.get("LANG"), "en_US.UTF-8");
  equal(names.get("LC_ALL"), "en_US.UTF-8");
  for (const stripped of [
    "CLAUDECODE",
    "CLAUDE_CODE_ENTRYPOINT",
    "CLAUDE_CODE_SSE_PORT",
    "CLAUDE_CODE_SESSION_ID",
    "CLAUDE_PROJECT_DIR",
    "CLAUDE_EFFORT",
    "CLAUDE_CODE_DESKTOP_APP_VERSION",
    "TMUX",
    "TMUX_PANE",
  ]) {
    equal(names.has(stripped), false, stripped);
  }
});

test("launch runs the three steps in order: claude --bg with the prompt first and --allowedTools last, agents until done, stop, a pseudo-terminal --desktop --resume, then the new session-start record becomes the observation", async (t) => {
  const current = await fixture(t, "wakeflow desktop asset ");
  ok(current.assetPath.includes(" "));
  const run = launch(current, launchIntent("Product A", "../ProductA", ["--model", "opus"]));
  equal(run.status, 0, JSON.stringify(run.json));
  equal(run.json.ok, true);
  equal(run.json.windowId, PRODUCT_WINDOW_ID);
  equal(run.json.created, "launched");
  deepEqual(run.json.hook, { sessionStart: "observed" });
  deepEqual(run.json.window, { name: "Product A", cwd: "../ProductA" });
  deepEqual(run.json.background, { id: SHORT_ID, firstTurn: "done", stopped: true });
  equal(run.json.worktreePrepared, "not-requested");
  equal(run.json.worktreeObservation, undefined);
  // 受管路径的写拒绝（F1）：规则随后台会话的启动参数带入，结果报数目，并如实标出接管进桌面之后它们
  // 不再跟着会话（1.3.0 终验实测，open-items X30）。
  deepEqual(run.json.writeDeny, {
    ...expectedClaudeCodeWriteDenyReport("product"),
    afterTakeover: "not-carried",
  });
  const observation = run.json.observation as Record<string, unknown>;
  deepEqual(Object.keys(observation).sort(), [
    "desktop",
    "handle",
    "hostVersion",
    "launchIntentDigest",
    "observedAt",
  ]);
  // 宿主版本随握手用的 observation 交给登记（open-items A3）：就是 claude --version 的第一行。
  equal(observation.hostVersion, "9.9.9 (Claude Code)");
  deepEqual(observation.handle, { kind: "claude-session", value: SESSION_ID });
  equal(observation.launchIntentDigest, INTENT_DIGEST);
  match(observation.observedAt as string, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
  deepEqual(observation.desktop, { sessionId: `local_${SESSION_ID}` });

  const log = callLog(current);
  // 准备：没有定位器就不查 agents；先看 app 在不在跑。
  deepEqual(log[0], ["ps", "-axo", "pid=,args="]);
  // 第一步：--bg、启动提示紧随其后、--name、意图参数、最后一次 --allowedTools；没有 --session-id 与 --worktree。
  const started = log[1] ?? [];
  equal(started[0], "claude");
  equal(started[1], "--bg");
  equal(started[2], startupPrompt(PRODUCT_WINDOW_ID, "product", "Product A"));
  deepEqual(started.slice(3, 5), ["--name", "Product A"]);
  deepEqual(started.slice(5, 15), [
    "--permission-mode",
    "auto",
    "--effort",
    "xhigh",
    "--add-dir",
    current.root,
    "--model",
    "opus",
    "--allowedTools",
    ...claudeCodeMcpPermissionRulesFor("product").slice(0, 1),
  ]);
  assertSessionPermissionRules(current, started.slice(1));
  equal(started.includes("--session-id"), false);
  equal(started.includes("--worktree"), false);
  equal(started.includes("<workspace root>"), false);
  equal(
    readFileSync(path.join(current.state, "bg-cwd.txt"), "utf8").trim(),
    path.join(current.parent, "ProductA"),
  );
  // 读回 id、首回合 done、stop。
  deepEqual(log[2], ["claude", "agents", "--json", "--all"]);
  deepEqual(log[3], ["claude", "stop", SHORT_ID]);
  equal(existsSync(path.join(current.state, `stopped-${SHORT_ID}`)), true);
  // 第三步：伪终端包装的 --desktop --resume <uuid>，claude 按绝对路径给出。
  deepEqual(log[4], [
    "script",
    "-q",
    "/dev/null",
    path.join(current.bin, "claude"),
    "--desktop",
    "--resume",
    SESSION_ID,
  ]);
  deepEqual(log[5], ["claude", "--desktop", "--resume", SESSION_ID]);
  // 成功之后才读一次宿主版本：失败的启动不为它多付一次调用。
  deepEqual(log[6], ["claude", "--version"]);
  equal(log.length, 7);

  // Controller 角色拿整服务器的 MCP 规则；意图里缺 role 时回退到 inspect 结果顶层的 role（§13.182 F-L1-8）。
  resetLog(current);
  const { role: _role, ...withoutRole } = launchIntent("Controller", ".");
  const controller = runHelper(
    current,
    ["launch", "--window", CONTROLLER_WINDOW_ID, "--wait", "1"],
    {
      input: JSON.stringify({
        kind: "WakeflowWindowBindingInspection",
        windowId: CONTROLLER_WINDOW_ID,
        role: "controller",
        launchIntent: withoutRole,
      }),
      env: { WAKEFLOW_STUB_HOOKS: current.hooks },
    },
  );
  equal(controller.status, 0, JSON.stringify(controller.json));
  const controllerStart = callLog(current)[1] ?? [];
  equal(controllerStart[2], startupPrompt(CONTROLLER_WINDOW_ID, "controller", "Controller"));
  assertSessionPermissionRules(current, controllerStart.slice(1), "controller");
  deepEqual(controller.json.writeDeny, {
    ...expectedClaudeCodeWriteDenyReport("controller"),
    afterTakeover: "not-carried",
  });
  deepEqual(controller.json.window, { name: "Controller", cwd: "." });
  equal(readFileSync(path.join(current.state, "bg-cwd.txt"), "utf8").trim(), current.root);
});

test("launch keeps polling claude agents every two seconds until the first turn is done（裁定 3）", async (t) => {
  if (loadSensitive(t, "real stub subprocess polling with a two second wall-clock wait")) return;
  const current = await fixture(t);
  writeFileSync(
    path.join(current.state, "agents-1.json"),
    JSON.stringify([backgroundRow("running")]),
  );
  writeFileSync(
    path.join(current.state, "agents-2.json"),
    JSON.stringify([backgroundRow("running")]),
  );
  const started = Date.now();
  const run = launch(current, launchIntent("Product A", "../ProductA"), ["--wait", "10"]);
  equal(run.status, 0, JSON.stringify(run.json));
  deepEqual(run.json.background, { id: SHORT_ID, firstTurn: "done", stopped: true });
  equal(callLog(current).filter((entry) => entry[1] === "agents").length, 3);
  const elapsed = Date.now() - started;
  ok(elapsed >= 3_500 && elapsed < 20_000, `two polls of two seconds each: ${elapsed} ms`);
});

test("launch refuses each failure of the three steps with a stable code and never reaches the next step", async (t) => {
  const current = await fixture(t);
  const intent = launchIntent("Product A", "../ProductA");
  const calls = (): readonly string[] =>
    callLog(current).map((entry) =>
      entry[0] === "claude" ? `claude ${entry[1]}` : (entry[0] ?? ""),
    );

  // app 不在运行：在 --bg 之前拒绝，一个 claude 都不调。
  writeFileSync(path.join(current.state, "ps.txt"), `${PS_WITHOUT_APP}\n`);
  const noApp = launch(current, intent);
  equal(noApp.status, 1);
  equal(noApp.json.reason, "desktop-unavailable");
  equal(noApp.json.stage, "preflight");
  equal(noApp.json.appRunning, false);
  deepEqual(calls(), ["ps"]);
  writeFileSync(path.join(current.state, "ps.txt"), `${PS_WITH_APP}\n`);

  // 目录未信任：--bg 的 stderr 说 not trusted。
  resetLog(current);
  marker(current, "bg-not-trusted");
  const untrusted = launch(current, intent);
  equal(untrusted.status, 1);
  equal(untrusted.json.reason, "not-trusted");
  equal(untrusted.json.cwd, "../ProductA");
  // 桩 git 答不出顶层目录时，要信任的就是这个目录自己。
  equal(untrusted.json.trustRoot, "../ProductA");
  deepEqual(calls(), ["ps", "claude --bg"]);
  clearMarker(current, "bg-not-trusted");

  // --bg 以别的原因失败：有界 detail，不带绝对路径。
  resetLog(current);
  marker(current, "bg-fail");
  const failed = launch(current, intent);
  equal(failed.json.reason, "launch-start-failed");
  equal(failed.json.status, 1);
  equal(failed.json.detail, "stub: bg failed at <path>");
  clearMarker(current, "bg-fail");

  // --bg 的输出里读不出 id：不去问 agents。
  resetLog(current);
  marker(current, "bg-garbled");
  const garbled = launch(current, intent);
  equal(garbled.json.reason, "launch-id-unparsed");
  equal(garbled.json.detail, "started something");
  equal(calls().includes("claude agents"), false);
  clearMarker(current, "bg-garbled");

  // 清单里没有这个 id：等到 --wait 用完仍未出现；后台作业已经起来，尽力停掉它并说停了（1.4.12 E3c，L04 G4）。
  resetLog(current);
  setAgents(current, [interactiveRow(CONTROLLER_SESSION_ID, "busy")]);
  const unlisted = launch(current, intent, ["--wait", "0"]);
  equal(unlisted.json.reason, "launch-session-unlisted");
  equal(unlisted.json.id, SHORT_ID);
  deepEqual(unlisted.json.background, { id: SHORT_ID, stopped: true });
  deepEqual(calls(), ["ps", "claude --bg", "claude agents", "claude stop"]);

  // 行出现了而读不出会话 id（不是 uuid，短 id 也不是）：同样拒绝 launch-session-unlisted（`field: "sessionId"`），
  // 起来了的后台作业尽力停掉（1.4.12 E3c，复审 N8）。
  resetLog(current);
  setAgents(current, [backgroundRow("running", "not-a-session-id")]);
  const idless = launch(current, intent);
  equal(idless.json.reason, "launch-session-unlisted");
  equal(idless.json.field, "sessionId");
  deepEqual(idless.json.background, { id: SHORT_ID, stopped: true });
  deepEqual(calls(), ["ps", "claude --bg", "claude agents", "claude stop"]);

  // 首回合超时：尽力 stop 掉后台会话后拒绝，不进入 --desktop。
  resetLog(current);
  setAgents(current, [backgroundRow("running")]);
  const timeout = launch(current, intent, ["--wait", "0"]);
  equal(timeout.status, 1);
  equal(timeout.json.reason, "launch-first-turn-timeout");
  equal(timeout.json.state, "running");
  equal(timeout.json.waitedSeconds, 0);
  deepEqual(timeout.json.handle, { kind: "claude-session", value: SESSION_ID });
  deepEqual(timeout.json.background, { id: SHORT_ID, stopped: true });
  deepEqual(calls(), ["ps", "claude --bg", "claude agents", "claude stop"]);

  // 首回合失败：会话已不在跑，不 stop 也不 --desktop。
  resetLog(current);
  setAgents(current, [backgroundRow("failed")]);
  const firstTurnFailed = launch(current, intent);
  equal(firstTurnFailed.json.reason, "launch-first-turn-failed");
  equal(firstTurnFailed.json.state, "failed");
  deepEqual(calls(), ["ps", "claude --bg", "claude agents"]);

  // agents 本身不可用：拒绝，带有界 detail；起来了的后台作业同样尽力停掉（L04 G4）。
  resetLog(current);
  setAgents(current, [backgroundRow("done")]);
  marker(current, "agents-fail");
  const agentsFailed = launch(current, intent);
  equal(agentsFailed.json.reason, "agents-unavailable");
  equal(agentsFailed.json.detail, "stub: agents failed");
  deepEqual(agentsFailed.json.background, { id: SHORT_ID, stopped: true });
  clearMarker(current, "agents-fail");

  // --desktop 说 app 不在运行 / 未登录：desktop-unavailable（resume 阶段），后台会话已 stop、对话保留。
  resetLog(current);
  marker(current, "desktop-not-running");
  const desktopDown = launch(current, intent);
  equal(desktopDown.status, 1);
  equal(desktopDown.json.reason, "desktop-unavailable");
  equal(desktopDown.json.stage, "resume");
  equal(desktopDown.json.status, 1);
  deepEqual(desktopDown.json.handle, { kind: "claude-session", value: SESSION_ID });
  deepEqual(calls(), [
    "ps",
    "claude --bg",
    "claude agents",
    "claude stop",
    "script",
    "claude --desktop",
  ]);
  clearMarker(current, "desktop-not-running");

  // --desktop 拒绝 resume（会话从未对话或仍在运行）：stderr 首行进 detail，路径换成占位符。
  resetLog(current);
  marker(current, "desktop-no-session");
  const noSession = launch(current, intent);
  equal(noSession.json.reason, "desktop-resume-refused");
  equal(noSession.json.status, 1);
  equal(noSession.json.detail, `No session found with id ${SESSION_ID} under <path>`);
  clearMarker(current, "desktop-no-session");

  // 退出 0 却没有 Opening session：同样不算打开。
  resetLog(current);
  marker(current, "desktop-silent");
  const silent = launch(current, intent);
  equal(silent.json.reason, "desktop-resume-refused");
  equal(silent.json.status, 0);
  equal(silent.json.detail, undefined);
  clearMarker(current, "desktop-silent");

  // Opening session 打印了，却没有新的 session-start 记录：--bg 时那一条不算。
  resetLog(current);
  marker(current, "desktop-no-hook");
  const noHook = launch(current, intent, ["--wait-session-start", "0"]);
  equal(noHook.status, 1);
  equal(noHook.json.reason, "desktop-session-start-missing");
  deepEqual(noHook.json.handle, { kind: "claude-session", value: SESSION_ID });
  deepEqual(noHook.json.desktop, { sessionId: `local_${SESSION_ID}` });
  equal(noHook.json.waitedSeconds, 0);
  clearMarker(current, "desktop-no-hook");

  // stop 失败不阻止 resume：结果如实报告 stopped false。
  resetLog(current);
  marker(current, "stop-fail");
  const stopFailed = launch(current, intent);
  equal(stopFailed.status, 0, JSON.stringify(stopFailed.json));
  deepEqual(stopFailed.json.background, { id: SHORT_ID, firstTurn: "done", stopped: false });
  clearMarker(current, "stop-fail");
});

test("后台作业起来之后清单读不成 JSON（1.4.12 E3c，L04 G4）：拒绝 agents-json-invalid 之前尽力停掉那个作业，拒绝说停没停，不进入 --desktop", async (t) => {
  const current = await fixture(t);
  const intent = launchIntent("Product A", "../ProductA");
  writeFileSync(path.join(current.state, "agents.json"), "agents: not json");
  const refused = launch(current, intent);
  equal(refused.status, 1);
  equal(refused.json.reason, "agents-json-invalid");
  deepEqual(refused.json.background, { id: SHORT_ID, stopped: true });
  equal(existsSync(path.join(current.state, `stopped-${SHORT_ID}`)), true);
  deepEqual(
    callLog(current).map((entry) => entry.slice(0, 2).join(" ")),
    ["ps -axo", "claude --bg", "claude agents", "claude stop"],
  );
  // 停也失败了：照实说没停。
  resetLog(current);
  marker(current, "stop-fail");
  const unstopped = launch(current, intent);
  equal(unstopped.json.reason, "agents-json-invalid");
  deepEqual(unstopped.json.background, { id: SHORT_ID, stopped: false });
});

test("launch 印出接管之后要设的权限模式与推理强度（1.4.12 E3c，X41；强度 1.4.13 X40）：交来的 inspect 结果解析出的 launchValues.<名字>.used；只交意图时取意图里的 --permission-mode 与 --effort；都没有时为 null；带过去的 low 与启动参数是同一个", async (t) => {
  const current = await fixture(t);
  const intent = launchIntent("Product A", "../ProductA");
  const execution = intent.execution as { arguments: string[] };
  const inspectWith = (launchIntent: Record<string, unknown>, effortUsed: string) =>
    JSON.stringify({
      kind: "WakeflowWindowBindingInspection",
      windowId: PRODUCT_WINDOW_ID,
      launchIntent,
      launchValues: {
        permissionMode: {
          configured: "auto",
          observed: "default",
          used: "default",
          source: "session",
        },
        effort:
          effortUsed === "xhigh"
            ? { configured: "xhigh", observed: null, used: "xhigh", source: "configured" }
            : { configured: "xhigh", observed: effortUsed, used: effortUsed, source: "session" },
      },
    });
  const piped = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID, "--wait", "1"], {
    input: inspectWith(intent, "xhigh"),
    env: { WAKEFLOW_STUB_HOOKS: current.hooks },
  });
  equal(piped.status, 0, JSON.stringify(piped.json));
  deepEqual(piped.json.afterTakeover, { permissionMode: "default", effort: "xhigh" });
  equal((piped.json.writeDeny as { afterTakeover?: unknown }).afterTakeover, "not-carried");
  // 会话里改过的 low：inspect 的启动参数带 `--effort low`，接管之后要设的也是 low。
  resetLog(current);
  const lowIntent = {
    ...intent,
    execution: {
      ...execution,
      arguments: execution.arguments.map((value) => (value === "xhigh" ? "low" : value)),
    },
  };
  const carried = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID, "--wait", "1"], {
    input: inspectWith(lowIntent, "low"),
    env: { WAKEFLOW_STUB_HOOKS: current.hooks },
  });
  equal(carried.status, 0, JSON.stringify(carried.json));
  deepEqual(carried.json.afterTakeover, { permissionMode: "default", effort: "low" });
  const background = callLog(current).find((entry) => entry[0] === "claude" && entry[1] === "--bg");
  equal(background?.[(background?.indexOf("--effort") ?? -2) + 1], "low");
  const bare = launch(current, intent);
  deepEqual(bare.json.afterTakeover, { permissionMode: "auto", effort: "xhigh" });
  const withoutMode = launch(current, {
    ...intent,
    execution: { ...execution, arguments: execution.arguments.slice(2) },
  });
  deepEqual(withoutMode.json.afterTakeover, { permissionMode: null, effort: "xhigh" });
  const withoutEither = launch(current, {
    ...intent,
    execution: { ...execution, arguments: execution.arguments.slice(4) },
  });
  deepEqual(withoutEither.json.afterTakeover, { permissionMode: null, effort: null });
});

test("launch refuses malformed or forbidden intents before touching any host command, and the prompt-position self-check holds", async (t) => {
  const current = await fixture(t);
  const refusal = (intent: Record<string, unknown>, args: readonly string[] = []): HelperRun => {
    resetLog(current);
    const run = launch(current, intent, args);
    equal(run.status, 1, JSON.stringify(run.json));
    deepEqual(callLog(current), [], "a refused intent never reaches ps or claude");
    return run;
  };
  const withArguments = (extra: readonly string[]): Record<string, unknown> =>
    launchIntent("Product A", "../ProductA", extra);
  for (const [flag, value] of [
    ["--session-id", "<uuid-v4 generated by the Agent>"],
    ["--worktree", "feature"],
    ["--resume", SESSION_ID],
    ["--allowedTools", "Bash(ls)"],
    ["--disallowedTools", "Edit"],
    ["--name", "other"],
  ] as const) {
    const run = refusal(withArguments([flag, value]));
    equal(run.json.reason, "intent-invalid");
    equal(run.json.field, "arguments");
    equal(run.json.argument, flag);
  }
  // tmux 意图交给桌面助手：执行种类不对。
  const tmuxIntent = launchIntent("Product A", "../ProductA");
  (tmuxIntent.execution as Record<string, unknown>).kind = "claude-code";
  deepEqual(refusal(tmuxIntent).json, {
    ok: false,
    command: "launch",
    reason: "intent-invalid",
    field: "execution",
  });
  const unknownRole = launchIntent("Product A", "../ProductA");
  unknownRole.role = "observer";
  equal(refusal(unknownRole).json.field, "role");
  const badDigest = launchIntent("Product A", "../ProductA");
  badDigest.intentDigest = "sha256:short";
  equal(refusal(badDigest).json.field, "intentDigest");
  const placeholder = withArguments(["--add-dir", "<ledger root>"]);
  equal(refusal(placeholder).json.reason, "placeholder-unresolved");
  const missingCwd = launchIntent("Product A", "../Missing");
  equal(refusal(missingCwd).json.reason, "cwd-missing");
  const badWorktree = launchIntent("Product A", "../ProductA");
  badWorktree.worktree = {
    repositoryId: "repository_12345678-1234-4123-8123-123456789abc",
    suggestedName: "Feature X",
    basePolicy: "local-head",
  };
  equal(refusal(badWorktree).json.field, "worktree");
  const badTitle = launchIntent("Product A", "../ProductA");
  (badTitle.execution as { desktop: Record<string, unknown> }).desktop.title = 7;
  equal(refusal(badTitle).json.field, "desktop.title");
  // 位置参数不进意图（1.4.11）：多出的一个启动提示在参数检查里就被拒绝，报出它的位置。
  const positional = withArguments([startupPrompt(PRODUCT_WINDOW_ID, "product", "Product A")]);
  const positionalRun = refusal(positional);
  equal(positionalRun.json.reason, "intent-invalid");
  equal(positionalRun.json.field, "arguments");
  equal(typeof positionalRun.json.index, "number");
  // 自检：启动提示作为某个旗标的取值再出现一次，prompt 就不再是唯一的首个位置参数。
  const doubled = launchIntent("Product A", "../ProductA");
  (doubled.execution as { arguments: string[] }).arguments.push(
    "--model",
    startupPrompt(PRODUCT_WINDOW_ID, "product", "Product A"),
  );
  equal(refusal(doubled).json.reason, "prompt-position");
  // 没有 stdin、没有 --window、未知参数。
  const empty = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID]);
  equal(empty.json.reason, "stdin-empty");
  const noWindow = runHelper(current, ["launch"], {
    input: JSON.stringify(launchIntent("Product A", "../ProductA")),
  });
  equal(noWindow.json.reason, "window-required");
  const unknownArgument = runHelper(current, [
    "launch",
    "--window",
    PRODUCT_WINDOW_ID,
    "--in-place",
  ]);
  equal(unknownArgument.json.reason, "argument-unknown");
  const badWait = runHelper(current, ["launch", "--window", PRODUCT_WINDOW_ID, "--wait", "601"]);
  equal(badWait.json.reason, "wait-invalid");
});

test("launch admits only a configured window with its configured role and only the renderer's flags, and a session known to belong to a non-Controller window - bound or cleared from one - runs only landing（1.4.11，V7 L14 F1；B7a S1 S5）", async (t) => {
  const current = await fixture(t);
  const UNCONFIGURED_WINDOW_ID = "window_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const product = (extra: readonly string[] = []): Record<string, unknown> =>
    launchIntent("Product A", "../ProductA", extra);
  // 意图自带的参数有六个（三对）：多出的从下标 6 开始。
  for (const [extra, detail] of [
    [["--allowedTools", "Bash(ls)"], { field: "arguments", index: 6, argument: "--allowedTools" }],
    [["--effort", "low"], { field: "arguments", index: 6, argument: "--effort" }],
    [["stray positional"], { field: "arguments", index: 6 }],
    [["--model"], { field: "arguments", index: 7 }],
    [["--model", "--bg"], { field: "arguments", index: 7 }],
  ] as const) {
    resetLog(current);
    const run = launch(current, product(extra));
    equal(run.status, 1, JSON.stringify(run.json));
    deepEqual(run.json, { ok: false, command: "launch", reason: "intent-invalid", ...detail });
    deepEqual(callLog(current), [], "a refused intent never reaches ps or claude");
  }
  resetLog(current);
  const unconfigured = launch(current, product(), [], { windowId: UNCONFIGURED_WINDOW_ID });
  equal(unconfigured.json.reason, "window-not-configured");
  equal(typeof unconfigured.json.hint, "string");
  const wrongRole = launch(current, product(), [], { windowId: CONTROLLER_WINDOW_ID });
  deepEqual(wrongRole.json, {
    ok: false,
    command: "launch",
    reason: "intent-invalid",
    field: "role",
  });
  deepEqual(callLog(current), [], "an unconfigured window or a wrong role never reaches the host");

  // 已知属于产品窗口的会话只能等落地记录（B7a 评审 S1、S5）：开、改标识、催、记信任、只读的子命令一律拒绝，
  // 不碰宿主。
  const PEER_SUBCOMMAND = "landing";
  writeBinding(current, PRODUCT_WINDOW_ID, SESSION_ID);
  const onlyLanding = (sessionId: string, label: string): void => {
    resetLog(current);
    for (const args of [
      ["launch", "--window", PRODUCT_WINDOW_ID],
      ["rebind", "--window", PRODUCT_WINDOW_ID],
      ["nudge", "--window", PRODUCT_WINDOW_ID],
      ["trust", "--window", PRODUCT_WINDOW_ID],
      ["sessions"],
    ]) {
      const refused = runHelper(current, args, {
        input: JSON.stringify(product()),
        env: { CLAUDE_CODE_SESSION_ID: sessionId },
      });
      equal(refused.status, 1, `${label}: ${args.join(" ")}`);
      equal(refused.json.reason, "caller-not-controller", `${label}: ${args.join(" ")}`);
      ok(String(refused.json.hint).includes(`\`${PEER_SUBCOMMAND}\``), label);
    }
    deepEqual(callLog(current), [], `${label}: a refused caller never reaches the host`);
    // 等落地记录的子命令仍对它开着。
    const landing = runHelper(
      current,
      [PEER_SUBCOMMAND, "--window", CONTROLLER_WINDOW_ID, "--wait-landing", "0"],
      { env: { CLAUDE_CODE_SESSION_ID: sessionId } },
    );
    notEqual(landing.json.reason, "caller-not-controller", label);
  };
  onlyLanding(SESSION_ID, "bound product window");
  // 不绑定也不接着谁的会话照旧（Controller 刚开始、还没登记自己）。
  const unbound = runHelper(current, ["sessions"], {
    env: { CLAUDE_CODE_SESSION_ID: "0f0f0f0f-1111-4222-8333-777777777777" },
  });
  notEqual(unbound.json.reason, "caller-not-controller");
  // Controller 自己的会话照旧开窗口。
  writeBinding(current, CONTROLLER_WINDOW_ID, CONTROLLER_SESSION_ID);
  const opened = launch(current, product(), [], {
    env: { CLAUDE_CODE_SESSION_ID: CONTROLLER_SESSION_ID },
  });
  equal(opened.status, 0, JSON.stringify(opened.json));
  // 产品窗口里 /clear：清空之后接着它的会话仍只能等落地记录（记录经真实的观察器写下，RC-26）。
  const productSuccessor = "0f0f0f0f-1111-4222-8333-888888888888";
  await clearClaudeSessionThroughObserver({
    cwd: current.root,
    sessionId: SESSION_ID,
    successorId: productSuccessor,
    hostProcessId: 5101,
    hour: "09",
  });
  onlyLanding(productSuccessor, "cleared product window");
  // Controller 清空之后接着它的会话照旧管窗口。
  const controllerSuccessor = "0f0f0f0f-1111-4222-8333-999999999999";
  await clearClaudeSessionThroughObserver({
    cwd: current.root,
    sessionId: CONTROLLER_SESSION_ID,
    successorId: controllerSuccessor,
    hostProcessId: 5102,
    hour: "10",
  });
  const cleared = runHelper(current, ["sessions"], {
    env: { CLAUDE_CODE_SESSION_ID: controllerSuccessor },
  });
  notEqual(cleared.json.reason, "caller-not-controller", JSON.stringify(cleared.json));
  // 产品窗口再清空一次：沿清空链走回绑定的会话，第二个接班的会话仍只能等落地记录（B7a 第二轮评审 N-c）。
  const productSecondSuccessor = "0f0f0f0f-1111-4222-8333-aaaaaaaaaaaa";
  await clearClaudeSessionThroughObserver({
    cwd: current.root,
    sessionId: productSuccessor,
    successorId: productSecondSuccessor,
    hostProcessId: 5101,
    hour: "11",
    startedByClear: true,
  });
  onlyLanding(productSecondSuccessor, "product window cleared twice");
});

test("launch refuses while a process of the window's desktop session is still running, unless forced（locator-live）", async (t) => {
  const current = await fixture(t);
  writeLocator(current, PRODUCT_WINDOW_ID, SESSION_ID);
  setAgents(current, [backgroundRow("done"), interactiveRow(SESSION_ID, "idle", "Product A", 777)]);
  const live = launch(current, launchIntent("Product A", "../ProductA"));
  equal(live.status, 1);
  equal(live.json.reason, "locator-live");
  deepEqual(live.json.desktop, { sessionId: `local_${SESSION_ID}` });
  equal(live.json.status, "idle");
  deepEqual(
    callLog(current).map((entry) => entry.slice(0, 2)),
    [["claude", "agents"]],
  );
  // 会话没有进程在跑（一轮结束之后进程退出，或归档、删除）：照常开——助手看不见侧栏，侧栏里还在的窗口由判断先问
  // （1.4.12 E3c）。
  resetLog(current);
  setAgents(current, [backgroundRow("done")]);
  const gone = launch(current, launchIntent("Product A", "../ProductA"));
  equal(gone.status, 0, JSON.stringify(gone.json));
  // --force 跳过守卫。
  setAgents(current, [backgroundRow("done"), interactiveRow(SESSION_ID, "busy", "Product A", 777)]);
  const forced = launch(current, launchIntent("Product A", "../ProductA"), ["--force"]);
  equal(forced.status, 0, JSON.stringify(forced.json));
});

test("trust opens the window's folder in the desktop app only with --user-agreed, never starts a session, and refuses with stable codes（Q13，ADR-0025 D11）", async (t) => {
  const current = await fixture(t);
  const intent = launchIntent("Product A", "../ProductA");
  const trust = (args: readonly string[], input = JSON.stringify(intent)): HelperRun =>
    runHelper(current, ["trust", "--window", PRODUCT_WINDOW_ID, "--settle", "0", ...args], {
      input,
    });
  const calls = (): readonly string[] =>
    callLog(current).map((entry) =>
      entry[0] === "claude" ? `claude ${entry.slice(1).join(" ")}` : (entry[0] ?? ""),
    );

  // 没有 --user-agreed：信任是用户的决定，一个宿主命令都不调。
  const unasked = trust([]);
  equal(unasked.status, 1);
  equal(unasked.json.reason, "consent-required");
  equal(unasked.json.windowId, PRODUCT_WINDOW_ID);
  deepEqual(calls(), []);

  // 用户同意之后：先看 app 在不在，再经伪终端在该窗口的执行根里执行裸 claude --desktop；不 --bg、不 --resume、不 rm。
  const opened = trust(["--user-agreed"]);
  equal(opened.status, 0, JSON.stringify(opened.json));
  deepEqual(opened.json, {
    ok: true,
    command: "trust",
    windowId: PRODUCT_WINDOW_ID,
    cwd: "../ProductA",
    trustRoot: "../ProductA",
    opened: true,
  });
  deepEqual(calls(), ["ps", "script", "claude --desktop"]);
  equal(
    readFileSync(path.join(current.state, "opened-folder"), "utf8").trim(),
    path.join(current.parent, "ProductA"),
  );

  // app 没在运行：在打开目录之前拒绝。
  resetLog(current);
  writeFileSync(path.join(current.state, "ps.txt"), `${PS_WITHOUT_APP}\n`);
  const noApp = trust(["--user-agreed"]);
  equal(noApp.json.reason, "desktop-unavailable");
  equal(noApp.json.stage, "preflight");
  deepEqual(calls(), ["ps"]);
  writeFileSync(path.join(current.state, "ps.txt"), `${PS_WITH_APP}\n`);

  // claude --desktop 自己报 app 不可用，或没有报 Opening：各有稳定的拒绝码，都不带绝对路径。
  marker(current, "desktop-not-running");
  const refused = trust(["--user-agreed"]);
  equal(refused.json.reason, "desktop-unavailable");
  equal(refused.json.stage, "trust");
  equal(refused.json.cwd, "../ProductA");
  clearMarker(current, "desktop-not-running");
  marker(current, "desktop-open-fail");
  const failed = trust(["--user-agreed"]);
  equal(failed.status, 1);
  equal(failed.json.reason, "trust-open-failed");
  equal(failed.json.cwd, "../ProductA");
  clearMarker(current, "desktop-open-fail");

  // 意图不合文法、目录不在：与 launch 同一套准入，在任何宿主命令之前拒绝。
  resetLog(current);
  equal(
    trust(["--user-agreed"], JSON.stringify({ ...intent, role: "nobody" })).json.reason,
    "intent-invalid",
  );
  equal(
    trust(["--user-agreed"], JSON.stringify(launchIntent("Product A", "../Missing"))).json.reason,
    "cwd-missing",
  );
  deepEqual(calls(), []);
  equal(
    runHelper(current, ["trust", "--window", PRODUCT_WINDOW_ID, "--settle", "x"]).json.reason,
    "settle-invalid",
  );
});

test("a surface window's trust root is the workspace repository: not-trusted names it and trust opens it, not the surface folder（现场 L23）", async (t) => {
  if (loadSensitive(t, "real git repository to resolve the repository toplevel")) return;
  const current = await fixture(t);
  const gitPath = realGitPath();
  const isolation = {
    HOME: current.parent,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
  // 工作区根是一个真实的 Git 仓库，Design 是它里面的普通子目录：信任记录按仓库顶层认（探针 E9）。
  equal(
    spawnSync(gitPath, ["init", "-q", "-b", "main"], {
      cwd: current.root,
      encoding: "utf8",
      env: { PATH: process.env.PATH ?? "", ...isolation },
    }).status,
    0,
  );
  mkdirSync(path.join(current.root, "Design"), { recursive: true });
  const intent = launchIntent("Design", "Design", [], "design");
  const environment = { WAKEFLOW_REAL_GIT: gitPath, ...isolation };

  marker(current, "bg-not-trusted");
  const untrusted = launch(current, intent, [], { env: environment, windowId: DESIGN_WINDOW_ID });
  equal(untrusted.json.reason, "not-trusted");
  equal(untrusted.json.cwd, "Design");
  equal(untrusted.json.trustRoot, ".");
  clearMarker(current, "bg-not-trusted");

  const opened = runHelper(
    current,
    ["trust", "--window", DESIGN_WINDOW_ID, "--settle", "0", "--user-agreed"],
    { input: JSON.stringify(intent), env: environment },
  );
  equal(opened.status, 0, JSON.stringify(opened.json));
  equal(opened.json.cwd, "Design");
  equal(opened.json.trustRoot, ".");
  equal(readFileSync(path.join(current.state, "opened-folder"), "utf8").trim(), current.root);
});

test("观察按引用（open-items K2）：成功结果里的 observation 另存为私有观察目录里的一个 0600 文件，引用的摘要就是文件字节的摘要、内容就是输出里的观察；失败的结果不落盘，一天前的文件被顺手清掉", async (t) => {
  const current = await fixture(t);
  const directory = path.join(
    current.root,
    ".wakeflow-local/runtime/hosts/claude-code/observations/helper",
  );
  const stale = path.join(directory, "20200101T000000000Z-sessions-stale.json");
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  writeFileSync(stale, "{}\n", { mode: 0o600 });
  const longAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  utimesSync(stale, longAgo, longAgo);

  const run = runHelper(current, ["sessions"]);
  equal(run.status, 0, JSON.stringify(run.json));
  const reference = run.json.observationFile as { file: string; digest: string };
  match(
    reference.file,
    /^\.wakeflow-local\/runtime\/hosts\/claude-code\/observations\/helper\/[0-9]{8}T[0-9]{9}Z-sessions-[0-9a-f-]{36}\.json$/u,
  );
  const absolute = path.join(current.root, reference.file);
  const bytes = readFileSync(absolute);
  equal(reference.digest, computeSha256Digest(bytes));
  deepEqual(JSON.parse(bytes.toString("utf8")), run.json.observation);
  equal(statSync(absolute).mode & 0o777, 0o600);
  equal(statSync(directory).mode & 0o777, 0o700);
  // 一天前的旧文件随这次落盘被清掉；新文件留下。
  equal(existsSync(stale), false);
  deepEqual(readdirSync(directory), [path.basename(absolute)]);

  // 被拒绝的命令没有观察可存：目录里不多出文件。
  const refused = runHelper(current, ["landing"]);
  equal(refused.json.ok, false);
  equal(readdirSync(directory).length, 1);
});

test("sessions maps the interactive rows of claude agents --json to the desktop-sessions observation, capped at 64 rows, and reports unobserved when the listing fails", async (t) => {
  const current = await fixture(t);
  const run = runHelper(current, ["sessions"]);
  equal(run.status, 0, JSON.stringify(run.json));
  // 观察另存了一份文件并附上引用（open-items K2）；引用本身由下面的专门用例核对。
  const { observationFile: sessionsFile, ...sessionsOutput } = run.json;
  equal(typeof sessionsFile, "object");
  deepEqual(sessionsOutput, {
    ok: true,
    command: "sessions",
    observation: {
      kind: "desktop-sessions",
      // 1.4.10：这是进程视图——空闲退出的会话不在其中，所以它只说得出"在"。
      source: "process-view",
      sessions: [
        {
          sessionId: CONTROLLER_SESSION_ID,
          status: "busy",
          cwd: "/stub/workspace",
          name: "Controller",
          pid: 4242,
        },
      ],
    },
    truncated: false,
    total: 1,
  });
  deepEqual(callLog(current), [["claude", "agents", "--json"]]);
  // 不是 busy 的都是 idle；缺字段为 null；非法会话 id 的行不算。
  setAgents(current, [
    interactiveRow(SESSION_ID, "idle", "Product A", 777),
    { kind: "interactive", sessionId: CONTROLLER_SESSION_ID, status: "working" },
    { kind: "interactive", sessionId: "not-a-uuid", status: "idle" },
    backgroundRow("running"),
  ]);
  const mapped = runHelper(current, ["sessions"]);
  deepEqual((mapped.json.observation as { sessions: unknown[] }).sessions, [
    { sessionId: SESSION_ID, status: "idle", cwd: "/stub/workspace", name: "Product A", pid: 777 },
    { sessionId: CONTROLLER_SESSION_ID, status: "idle", cwd: null, name: null, pid: null },
  ]);
  equal(mapped.json.total, 2);
  // 超过 64 行：截断并报总数。
  setAgents(
    current,
    Array.from({ length: 70 }, (_, index) =>
      interactiveRow(`a0000000-0000-4000-8000-${String(index).padStart(12, "0")}`, "idle"),
    ),
  );
  const capped = runHelper(current, ["sessions"]);
  equal((capped.json.observation as { sessions: unknown[] }).sessions.length, 64);
  equal(capped.json.truncated, true);
  equal(capped.json.total, 70);
  // 清单读不出来：unobserved，不是空清单。
  marker(current, "agents-fail");
  const unobserved = runHelper(current, ["sessions"]);
  equal(unobserved.status, 0);
  deepEqual(unobserved.json.observation, { kind: "unobserved" });
  clearMarker(current, "agents-fail");
  writeFileSync(path.join(current.state, "agents.json"), "not json");
  const invalid = runHelper(current, ["sessions"]);
  equal(invalid.status, 1);
  equal(invalid.json.reason, "agents-json-invalid");
});

test("landing --prompt-ref reads the permit file: a record with the same digest matches by digest, one that only carries the permit id matches by identity (ADR-0027)", async (t) => {
  const current = await fixture(t);
  writeBinding(current, PRODUCT_WINDOW_ID, SESSION_ID);
  const demandId = "demand_11111111-1111-4111-8111-111111111111";
  const permitId = "target-delivery_22222222-2222-4222-8222-222222222222";
  const promptRef = `.wakeflow-active/current/${demandId}/artifacts/permits/delivery/${permitId}.txt`;
  // 许可文本里有 @：摘要规则与内核同一条，全角 ＠ 折回后再算，文件里写哪一种都得到同一个摘要。
  const prompt = `不升级 @types/node。\n\n派发记录:\n- deliveryId: ${permitId}\n- permitId: ${permitId}`;
  const promptFile = path.join(current.root, ...promptRef.split("/"));
  mkdirSync(path.dirname(promptFile), { recursive: true });
  writeFileSync(promptFile, prompt);
  const digest = computeDeliveryPromptDigest(prompt);
  equal(computeDeliveryPromptDigest(prompt.replace("@", "＠")), digest);
  const landing = (args: readonly string[]): HelperRun =>
    runHelper(current, ["landing", "--window", PRODUCT_WINDOW_ID, "--wait-landing", "0", ...args]);
  // 还没有记录：未落地，报出从文件算出的摘要。
  deepEqual(landing(["--prompt-ref", promptRef]).json, {
    ok: true,
    command: "landing",
    windowId: PRODUCT_WINDOW_ID,
    landed: false,
    promptDigest: digest,
  });
  // 同时给了摘要：必须与文件一致。
  equal(
    landing(["--prompt-ref", promptRef, "--prompt-digest", PROMPT_DIGEST]).json.reason,
    "prompt-digest-mismatch",
  );
  equal(landing(["--prompt-ref", promptRef, "--prompt-digest", digest]).json.landed, false);
  // 宿主改动了文本：摘要不同，记录带着许可标识——按身份落地。只给摘要的旧用法认不出它。
  writeHookRecord(
    path.join(current.hooks, "20261109", "aa"),
    "20261109T000001000Z",
    "user-prompt-submit",
    {
      recordId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      sessionId: SESSION_ID,
      recordedAt: "2026-11-09T00:00:01.000Z",
      promptDigest: `sha256:${"ef".repeat(32)}`,
      promptPermitIds: [permitId],
      promptCharacters: prompt.length,
    },
  );
  const { outcomeFile: _identityOutcome, ...identityLanding } = landing([
    "--prompt-ref",
    promptRef,
  ]).json;
  deepEqual(identityLanding, {
    ok: true,
    command: "landing",
    windowId: PRODUCT_WINDOW_ID,
    landed: true,
    match: "identity",
    recordId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    recordedAt: "2026-11-09T00:00:01.000Z",
  });
  equal(landing(["--prompt-digest", digest]).json.landed, false);
  // 别的会话带着同一个标识的记录不算；别的许可的标识也不算。
  // 原样落地的一条随后出现：摘要相符的优先。
  writeHookRecord(
    path.join(current.hooks, "20261109", "bb"),
    "20261109T000002000Z",
    "user-prompt-submit",
    {
      recordId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      sessionId: SESSION_ID,
      recordedAt: "2026-11-09T00:00:02.000Z",
      promptDigest: digest,
      promptPermitIds: [permitId],
      promptCharacters: prompt.length,
    },
  );
  const intact = landing(["--prompt-ref", promptRef]).json;
  equal(intact.match, "digest");
  equal(intact.recordId, "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  // 路径只认许可目录；文件不在是 prompt-ref-missing。landing 从不调用宿主命令。
  equal(landing(["--prompt-ref", "wakeflow.config.json"]).json.reason, "prompt-ref-invalid");
  equal(
    landing([
      "--prompt-ref",
      promptRef.replace(permitId, "target-delivery_33333333-3333-4333-8333-333333333333"),
    ]).json.reason,
    "prompt-ref-missing",
  );
  deepEqual(callLog(current), []);
});

test("landing reports the bound session's user-prompt-submit record for the given digest and never sends anything", async (t) => {
  const current = await fixture(t);
  const landing = (args: readonly string[]): HelperRun =>
    runHelper(current, ["landing", "--window", PRODUCT_WINDOW_ID, "--wait-landing", "0", ...args]);
  // 没有绑定：拒绝。
  const unbound = landing(["--prompt-digest", PROMPT_DIGEST]);
  equal(unbound.status, 1);
  equal(unbound.json.reason, "binding-missing");
  writeBinding(current, PRODUCT_WINDOW_ID, SESSION_ID);
  // 还没有记录：landed false，带上等待的摘要。
  const pending = landing(["--prompt-digest", PROMPT_DIGEST]);
  equal(pending.status, 0, JSON.stringify(pending.json));
  deepEqual(pending.json, {
    ok: true,
    command: "landing",
    windowId: PRODUCT_WINDOW_ID,
    landed: false,
    promptDigest: PROMPT_DIGEST,
  });
  // 别的会话、别的摘要的记录都不算；本会话本摘要的记录在分片目录里也找得到。
  writeHookRecord(
    path.join(current.hooks, "20260924", "cc"),
    "20260924T000002000Z",
    "user-prompt-submit",
    {
      recordId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      sessionId: CONTROLLER_SESSION_ID,
      recordedAt: "2026-09-24T00:00:02.000Z",
      promptDigest: PROMPT_DIGEST,
    },
  );
  writeHookRecord(
    path.join(current.hooks, "20260924", "dd"),
    "20260924T000003000Z",
    "user-prompt-submit",
    {
      recordId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      sessionId: SESSION_ID,
      recordedAt: "2026-09-24T00:00:03.000Z",
      promptDigest: `sha256:${"ef".repeat(32)}`,
    },
  );
  // 本会话有一条别的摘要的 prompt 记录：仍是未落地，但把它报出来（现场 L22）——发送改动了文本与什么都没到是
  // 两回事，Controller 凭它的时间判断是不是这次发送，而不是再发一遍。
  deepEqual(landing(["--prompt-digest", PROMPT_DIGEST]).json, {
    ok: true,
    command: "landing",
    windowId: PRODUCT_WINDOW_ID,
    landed: false,
    promptDigest: PROMPT_DIGEST,
    latestPrompt: {
      recordId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
      recordedAt: "2026-09-24T00:00:03.000Z",
      promptDigest: `sha256:${"ef".repeat(32)}`,
    },
  });
  writeHookRecord(
    path.join(current.hooks, "20260924", "ab"),
    "20260924T000004000Z",
    "user-prompt-submit",
    {
      recordId: "abababab-abab-4aba-8aba-abababababab",
      sessionId: SESSION_ID,
      recordedAt: "2026-09-24T00:00:04.000Z",
      promptDigest: PROMPT_DIGEST,
    },
  );
  const { outcomeFile, ...landed } = landing(["--prompt-digest", PROMPT_DIGEST]).json;
  deepEqual(landed, {
    ok: true,
    command: "landing",
    windowId: PRODUCT_WINDOW_ID,
    landed: true,
    match: "digest",
    recordId: "abababab-abab-4aba-8aba-abababababab",
    recordedAt: "2026-09-24T00:00:04.000Z",
  });
  // 查到落地记录时把结局落盘并给出引用（ADR-0029 决定 4）：发送发生过，记的是 sent；文件原样交给结局工具。
  const reference = outcomeFile as { readonly file: string; readonly digest: string };
  ok(
    /^\.wakeflow-local\/runtime\/hosts\/claude-code\/observations\/helper\//u.test(reference.file),
  );
  const outcomeBytes = readFileSync(path.join(current.root, ...reference.file.split("/")));
  equal(computeSha256Digest(outcomeBytes), reference.digest);
  const outcome = JSON.parse(outcomeBytes.toString("utf8")) as Record<string, unknown>;
  deepEqual(Object.keys(outcome).sort(), ["attempt", "observedAt"]);
  deepEqual(outcome.attempt, { status: "sent" });
  // 没查到落地时不落盘：结局由 Controller 自己内联给出。
  equal("outcomeFile" in pending.json, false);
  // 摘要是必填且要合文法；landing 从不调用任何宿主命令。
  equal(landing([]).json.reason, "prompt-digest-required");
  equal(landing(["--prompt-digest", "sha256:nope"]).json.reason, "prompt-digest-invalid");
  deepEqual(callLog(current), []);
  // 不可读的候选记录不能被当作未落地。
  writeFileSync(
    path.join(
      current.hooks,
      "20260924",
      "ab",
      "20260924T000005000Z-user-prompt-submit-abababab-abab-4aba-8aba-000000000000.json",
    ),
    "not JSON",
  );
  const broken = landing(["--prompt-digest", PROMPT_DIGEST]);
  equal(broken.status, 1);
  equal(broken.json.reason, "hook-observations-unavailable");
});

function realGitPath(): string {
  const found = spawnSync("which", ["git"], { encoding: "utf8" }).stdout.trim();
  ok(found.length > 0, "the worktree preparation test needs a real git on PATH");
  return found;
}

test("launch prepares a worktree pod's checkout from the local HEAD, starts claude --bg inside it without --worktree, and observes the checkout's git facts（§13.130 H4，L17 E6/E8）", async (t) => {
  if (loadSensitive(t, "real git repository and worktree operations")) return;
  const current = await fixture(t);
  const gitPath = realGitPath();
  const repository = path.join(current.parent, "ProductA");
  const isolation = {
    HOME: current.parent,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
  };
  const gitEnvironment = {
    PATH: process.env.PATH ?? "",
    ...isolation,
    GIT_AUTHOR_NAME: "Wakeflow",
    GIT_AUTHOR_EMAIL: "wakeflow@example.invalid",
    GIT_COMMITTER_NAME: "Wakeflow",
    GIT_COMMITTER_EMAIL: "wakeflow@example.invalid",
  };
  const git = (args: readonly string[], cwd = repository, allowFailure = false): string => {
    const result = spawnSync(gitPath, args, { cwd, encoding: "utf8", env: gitEnvironment });
    if (!allowFailure) equal(result.status, 0, `git ${args.join(" ")}: ${result.stderr}`);
    return result.stdout;
  };
  git(["init", "-q", "-b", "main"]);
  writeFileSync(path.join(repository, "README.md"), "product\n");
  git(["add", "README.md"]);
  git(["commit", "-q", "-m", "init"]);
  const head = git(["rev-parse", "HEAD"]).trim();
  const helperEnvironment = { WAKEFLOW_REAL_GIT: gitPath, ...isolation };
  const intentFor = (name: string, placement = "../ProductA"): Record<string, unknown> => {
    const intent = launchIntent("Product A", placement);
    intent.worktree = {
      repositoryId: "repository_12345678-1234-4123-8123-123456789abc",
      suggestedName: name,
      basePolicy: "local-head",
    };
    return intent;
  };
  const launchPod = (
    name: string,
    extraEnvironment: Record<string, string> = {},
    placement?: string,
  ): HelperRun => {
    resetLog(current);
    return launch(current, intentFor(name, placement), [], {
      env: { ...helperEnvironment, ...extraEnvironment },
      allowPaths: true,
    });
  };
  const checkout = path.join(repository, ".claude", "worktrees", "feature-x");
  const excludeLines = (): number =>
    readFileSync(path.join(repository, ".git", "info", "exclude"), "utf8")
      .split("\n")
      .filter((line) => line === ".claude/worktrees/").length;
  // 创建：从本地 HEAD 建 worktree-feature-x 分支与检出；--bg 的 cwd 就是检出；参数里没有 --worktree。
  const created = launchPod("feature-x");
  equal(created.status, 0, JSON.stringify(created.json));
  equal(created.json.worktreePrepared, "created");
  equal(created.json.worktreeBranch, "worktree-feature-x");
  equal(created.json.worktreeExclude, "appended");
  deepEqual(created.json.window, {
    name: "Product A",
    cwd: "../ProductA/.claude/worktrees/feature-x",
  });
  equal(readFileSync(path.join(current.state, "bg-cwd.txt"), "utf8").trim(), checkout);
  const started = callLog(current).find((entry) => entry[1] === "--bg") ?? [];
  equal(started.includes("--worktree"), false);
  equal(git(["rev-parse", "HEAD"], checkout).trim(), head);
  equal(git(["rev-parse", "--abbrev-ref", "HEAD"], checkout).trim(), "worktree-feature-x");
  equal(excludeLines(), 1);
  equal(git(["status", "--porcelain"]).trim(), "");
  const observed = created.json.observation as {
    readonly worktree?: { readonly porcelain: string; readonly commonDir: string };
    readonly desktop: unknown;
  };
  equal(observed.worktree?.porcelain.includes("refs/heads/worktree-feature-x"), true);
  // --git-common-dir 从链接检出里可能给相对路径：按检出解析后就是主仓库的 .git。
  equal(
    realpathSync(path.resolve(checkout, observed.worktree?.commonDir ?? "")),
    path.join(repository, ".git"),
  );
  deepEqual(observed.desktop, { sessionId: `local_${SESSION_ID}` });
  // 复用：检出已在就不再 add；exclude 不重复。
  const reused = launchPod("feature-x");
  equal(reused.status, 0, JSON.stringify(reused.json));
  equal(reused.json.worktreePrepared, "reused");
  equal(reused.json.worktreeExclude, "present");
  equal(excludeLines(), 1);
  // A8：会话的 hook 记录 cwd 不是准备好的检出就拒绝，仍报告留下的检出与分支。
  const elsewhere = launchPod("feature-x", { WAKEFLOW_STUB_SESSION_CWD: repository });
  equal(elsewhere.status, 1, JSON.stringify(elsewhere.json));
  equal(elsewhere.json.reason, "worktree-cwd-mismatch");
  equal(elsewhere.json.observedCwd, ".");
  equal(elsewhere.json.worktreePrepared, "reused");
  equal(elsewhere.json.worktreeBranch, "worktree-feature-x");
  // X33（1.4.3）：桌面 app 归档以检出为目录的会话时会把干净检出的 HEAD 从分支上摘下来。检出就停在自己分支的
  // 提交上：助手把它切回分支，报 reattached。摘下来之后又有了提交、或者检出在别的分支上：拒绝，检出原样。
  git(["checkout", "--quiet", "--detach"], checkout);
  const reattached = launchPod("feature-x");
  equal(reattached.status, 0, JSON.stringify(reattached.json));
  equal(reattached.json.worktreePrepared, "reattached");
  equal(git(["rev-parse", "--abbrev-ref", "HEAD"], checkout).trim(), "worktree-feature-x");
  git(["checkout", "--quiet", "--detach"], checkout);
  git(["commit", "--quiet", "--allow-empty", "-m", "made while detached"], checkout);
  const strayed = launchPod("feature-x");
  equal(strayed.status, 1, JSON.stringify(strayed.json));
  equal(strayed.json.reason, "worktree-head-detached");
  equal(strayed.json.branch, "worktree-feature-x");
  equal(git(["rev-parse", "--abbrev-ref", "HEAD"], checkout).trim(), "HEAD");
  git(["checkout", "--quiet", "-b", "somewhere-else"], checkout);
  const otherBranch = launchPod("feature-x");
  equal(otherBranch.status, 1, JSON.stringify(otherBranch.json));
  equal(otherBranch.json.reason, "worktree-head-mismatch");
  git(["checkout", "--quiet", "worktree-feature-x"], checkout);
  // 分支已在、检出不在：不复用旧分支，拒绝且不起会话。
  git(["worktree", "remove", "--force", checkout]);
  const leftover = launchPod("feature-x");
  equal(leftover.status, 1);
  equal(leftover.json.reason, "worktree-branch-exists");
  equal(leftover.json.branch, "worktree-feature-x");
  equal(
    callLog(current).some((entry) => entry[1] === "--bg"),
    false,
  );
  // 检出建好之后 --bg 失败：失败结果仍带 worktreePrepared 与分支。
  marker(current, "bg-fail");
  const stranded = launchPod("feature-w");
  equal(stranded.status, 1);
  equal(stranded.json.reason, "launch-start-failed");
  equal(stranded.json.worktreePrepared, "created");
  equal(stranded.json.worktreeBranch, "worktree-feature-w");
  clearMarker(current, "bg-fail");
  // 落点是仓库的子目录而不是顶层：任何 git 写入之前拒绝。
  mkdirSync(path.join(repository, "sub"));
  const nested = launchPod("feature-u", {}, "../ProductA/sub");
  equal(nested.status, 1);
  equal(nested.json.reason, "worktree-root-not-toplevel");
  equal(existsSync(path.join(repository, "sub", ".claude")), false);
});

test("a hung host command is refused as host-command-timeout instead of being read as a missing session（复审 T11）", async (t) => {
  if (
    loadSensitive(t, "real stub subprocess timing: the hung command must be the one that times out")
  )
    return;
  const current = await fixture(t);
  const started = Date.now();
  const run = launch(current, launchIntent("Product A", "../ProductA"), [], {
    env: { WAKEFLOW_STUB_HANG: "agents", WAKEFLOW_DESKTOP_COMMAND_TIMEOUT_MS: "3000" },
  });
  equal(run.status, 1);
  equal(run.json.reason, "host-command-timeout");
  equal(run.json.command, "claude");
  equal(run.json.subcommand, "agents");
  equal(run.json.timeoutMs, 3000);
  ok(
    Date.now() - started < 20_000,
    "the refusal arrives at the timeout, not after the stub's 30 s sleep",
  );
  equal(
    callLog(current).some((entry) => entry[1] === "--desktop"),
    false,
  );
  // 后台作业已经起来：拒绝之前尽力停掉它（1.4.12 E3c，L04 G4）。
  deepEqual(run.json.background, { id: SHORT_ID, stopped: true });
});

test("a hung `claude stop` does not replace the refusal it cleans up after: the original reason stays and `background.stopped` is false; after a done first turn it still refuses host-command-timeout and reopens nothing（1.4.12 E3c，复审 N2，第二眼 1）", async (t) => {
  if (loadSensitive(t, "real stub subprocess timing: the hung stop must be the one that times out"))
    return;
  const current = await fixture(t);
  const intent = launchIntent("Product A", "../ProductA");
  const env = { WAKEFLOW_STUB_HANG: "stop", WAKEFLOW_DESKTOP_COMMAND_TIMEOUT_MS: "3000" };
  const started = Date.now();
  writeFileSync(path.join(current.state, "agents.json"), "agents: not json");
  const invalid = launch(current, intent, [], { env });
  equal(invalid.json.reason, "agents-json-invalid");
  deepEqual(invalid.json.background, { id: SHORT_ID, stopped: false });
  // 首回合超时那一支自己停：停不了时照实说，提示不说"停掉了"，也不让再开一个压在它上面。
  setAgents(current, [backgroundRow("running")]);
  const timeout = launch(current, intent, ["--wait", "0"], { env });
  equal(timeout.json.reason, "launch-first-turn-timeout");
  deepEqual(timeout.json.background, { id: SHORT_ID, stopped: false });
  equal(String(timeout.json.hint).includes("was stopped"), false);
  match(String(timeout.json.hint), /do not launch again on top of it/);
  // 首回合做完、stop 挂住：成功路径不吞挂住，照旧拒绝 host-command-timeout，不在还在跑的作业上重开（第二眼 1）。
  setAgents(current, [backgroundRow("done")]);
  const hung = launch(current, intent, [], { env });
  equal(hung.json.reason, "host-command-timeout");
  equal(hung.json.subcommand, "stop");
  equal(
    callLog(current).some((entry) => entry.includes("--desktop") && entry.includes("--resume")),
    false,
  );
  ok(
    Date.now() - started < 30_000,
    "each refusal arrives at the stop's timeout, not after the stub's 30 s sleep",
  );
});

/** 清空之后接替的会话（X37 的桌面一轮：桌面 id 与宿主进程都不变）。 */
const SUCCESSOR_SESSION_ID = "1e1e1e1e-2222-4333-8444-555555555555";
const DESKTOP_HOST_PROCESS = 6060;

/**
 * 绑定会话在桌面会话里启动、被 /clear 清空，同一个宿主进程以清空开始接替的会话：三条记录经真实的观察器写下（T0b）。
 * 记录的 cwd 是工作区根，不再是产品目录（观察器只写进 cwd 所在的工作区，夹具的产品目录在工作区之外）：这个产品会话
 * 于是"跑在"根里；没有断言读 cwd。
 */
function clearDesktopWindow(current: Fixture): Promise<void> {
  return clearClaudeSessionThroughObserver({
    cwd: current.root,
    sessionId: SESSION_ID,
    successorId: SUCCESSOR_SESSION_ID,
    hostProcessId: DESKTOP_HOST_PROCESS,
    hour: "09",
  });
}

test("rebind（1.4.10，X37）按 tmux 助手的同一条规则取清空之后接替的会话，打印 replace 用的 observation：会话是接替的，桌面 id 是定位器里原来的；不发送、不启动任何东西", async (t) => {
  const current = await fixture(t);
  const intent = JSON.stringify(launchIntent("Product A", "../ProductA"));
  const rebind = () =>
    runHelper(current, ["rebind", "--window", PRODUCT_WINDOW_ID], { input: intent });
  equal(rebind().json.reason, "binding-missing");
  writeBinding(current, PRODUCT_WINDOW_ID, SESSION_ID);
  equal(rebind().json.reason, "locator-missing");
  writeLocator(current, PRODUCT_WINDOW_ID, SESSION_ID);
  const notCleared = rebind();
  equal(notCleared.status, 1);
  equal(notCleared.json.reason, "session-not-cleared");
  await clearDesktopWindow(current);
  resetLog(current);
  const rebound = rebind();
  equal(rebound.status, 0, JSON.stringify(rebound.json));
  equal(rebound.json.command, "rebind");
  equal(rebound.json.windowId, PRODUCT_WINDOW_ID);
  const observation = rebound.json.observation as Record<string, unknown>;
  deepEqual(observation.handle, { kind: "claude-session", value: SUCCESSOR_SESSION_ID });
  deepEqual(observation.desktop, { sessionId: `local_${SESSION_ID}` });
  equal(observation.launchIntentDigest, INTENT_DIGEST);
  equal(observation.hostVersion, "9.9.9 (Claude Code)");
  deepEqual(rebound.json.hook, { sessionStart: "observed" });
  ok(typeof (rebound.json.observationFile as { file?: unknown }).file === "string");
  // 只读了 claude 的版本：不列会话、不打开桌面、不停任何东西。
  deepEqual(
    callLog(current).map((entry) => entry.slice(0, 2)),
    [["claude", "--version"]],
  );
  // 接替的会话已经绑在别的窗口上：不是这个窗口的接续。
  writeBinding(current, CONTROLLER_WINDOW_ID, SUCCESSOR_SESSION_ID);
  equal(rebind().json.reason, "session-not-cleared");
});

test("nudge（1.4.10）在桌面上不发送：进程视图里会话在忙就报 busy、什么也不留；否则留下与 tmux 同一种 nudge 记录并印出要发的那一句（工作区语言、说明是 Wakeflow 的 Controller 发的，L38）与桌面会话；随后发出的那一条 prompt 在评审单元的读法里算 Controller 推的，还没重装的助手发的旧句子也一样", async (t) => {
  const current = await fixture(t);
  const nudge = (args: readonly string[] = []) =>
    runHelper(current, ["nudge", "--window", PRODUCT_WINDOW_ID, ...args]);
  equal(runHelper(current, ["nudge"]).json.reason, "window-required");
  equal(nudge().json.reason, "binding-missing");
  writeBinding(current, PRODUCT_WINDOW_ID, SESSION_ID);
  equal(nudge().json.reason, "locator-missing");
  writeLocator(current, PRODUCT_WINDOW_ID, SESSION_ID);
  for (const text of ["", "   ", "a\nb"]) {
    equal(nudge(["--text", text]).json.reason, "text-invalid");
  }
  const rooted = await RootedDirectory.open(current.root);
  t.after(() => rooted.close());
  const phraseDigest = (text: string): string =>
    computeSha256Digest(new TextEncoder().encode(text), "$text");
  const continueDigest = phraseDigest(PINNED_CONTINUE_PHRASES.en);
  // 在忙：什么也不留。
  setAgents(current, [interactiveRow(SESSION_ID, "busy", "Product A")]);
  deepEqual(nudge().json, {
    ok: true,
    command: "nudge",
    windowId: PRODUCT_WINDOW_ID,
    status: "busy",
    observedBusy: "working",
  });
  deepEqual(await listHelperNudgeRecords(rooted, "claude-code"), []);
  // 空闲：印出那一句与桌面会话，留下记录。
  setAgents(current, [interactiveRow(SESSION_ID, "idle", "Product A")]);
  resetLog(current);
  deepEqual(nudge().json, {
    ok: true,
    command: "nudge",
    windowId: PRODUCT_WINDOW_ID,
    status: "ready",
    processView: "observed",
    send: {
      tool: "send_message",
      desktopSessionId: `local_${SESSION_ID}`,
      text: PINNED_CONTINUE_PHRASES.en,
    },
    textDigest: continueDigest,
  });
  deepEqual(callLog(current), [["claude", "agents", "--json"]]);
  deepEqual(
    (await listHelperNudgeRecords(rooted, "claude-code")).map((entry) => [
      entry.windowId,
      entry.textDigest,
    ]),
    [[PRODUCT_WINDOW_ID, continueDigest]],
  );
  // 工作区语言的一句；进程视图读不到时照样给出，并说明没看到。
  marker(current, "agents-fail");
  const chinese = nudge(["--text", "继续"]);
  equal(chinese.json.status, "ready");
  equal(chinese.json.processView, "unavailable");
  deepEqual((chinese.json.send as { text: string }).text, "继续");
  clearMarker(current, "agents-fail");
  // 中文工作区：默认的一句是中文的那一句；`--text` 在这里也照样换掉它。
  setPresentationLanguage(current.root, "zh-Hans");
  const zh = nudge();
  deepEqual((zh.json.send as { text: string }).text, PINNED_CONTINUE_PHRASES["zh-Hans"]);
  equal(zh.json.textDigest, phraseDigest(PINNED_CONTINUE_PHRASES["zh-Hans"]));
  const zhWorded = nudge(["--text", "请接着做"]);
  deepEqual((zhWorded.json.send as { text: string }).text, "请接着做");
  equal(zhWorded.json.textDigest, phraseDigest("请接着做"));
  setPresentationLanguage(current.root, "en");
  equal((await listHelperNudgeRecords(rooted, "claude-code")).length, 4);
  // 还没被维护重装的助手（1.4.11 之前）推的是 "Continue."，留下同一种记录：服务端只按记录里的摘要认，不看文字。
  writeFileSync(
    path.join(
      current.root,
      ...hostHelperObservationsRootRef("claude-code").split("/"),
      "20261130T101500000Z-nudge-cccccccc-cccc-4ccc-8ccc-cccccccccccc.json",
    ),
    `${JSON.stringify({
      kind: "WakeflowWindowNudge",
      windowId: PRODUCT_WINDOW_ID,
      textDigest: phraseDigest(PRE_1_4_11_CONTINUE_PHRASE),
      sentAt: "2026-11-30T10:15:00.000Z",
    })}\n`,
    { mode: 0o600 },
  );

  // 评审单元的读法（result-review 的 targetSessionPrompts）：落地之后、导入之前目标会话的 prompt 记录按许可、推的
  // 那一句与外来的归类；推的那一句按这个窗口的 nudge 记录的摘要认出。
  const permitId = createWakeflowDurableId("target-delivery");
  // 经观察器写下（T0b）：cwd 是工作区根，观察器只写进 cwd 所在的工作区（见 `clearDesktopWindow`）。
  const prompt = (text: string, at: string) =>
    writeObservedHookRecord(rooted, {
      hostId: "claude-code",
      event: "user-prompt-submit",
      sessionId: SESSION_ID,
      cwd: current.root,
      at,
      prompt: text,
    });
  const landing = await prompt(
    `Do the task.\n${renderPromptPermitIdLine(permitId)}`,
    "2026-11-30T10:00:00.000Z",
  );
  // 旧助手推的一句与新助手推的两句（英文、中文）都算 Controller 推的；使用者问的那一句是外来的。
  await prompt(PRE_1_4_11_CONTINUE_PHRASE, "2026-11-30T10:16:00.000Z");
  await prompt(PINNED_CONTINUE_PHRASES.en, "2026-11-30T10:20:00.000Z");
  await prompt(PINNED_CONTINUE_PHRASES["zh-Hans"], "2026-11-30T10:22:00.000Z");
  await prompt("What are you doing?", "2026-11-30T10:25:00.000Z");
  const from = landing.record.recordedAt;
  const inventory = await readHostHookObservations(rooted, "claude-code", {
    sessionId: SESSION_ID,
    event: "user-prompt-submit",
    since: from,
  });
  const nudges = await listHelperNudgeRecords(rooted, "claude-code");
  const classified = classifyTargetSessionPrompts({
    from,
    until: parseUtcInstant("2026-11-30T11:00:00.000Z"),
    records: inventory.records.filter((record) => record.recordId !== landing.record.recordId),
    nudgeDigests: new Set(
      nudges
        .filter((entry) => entry.windowId === PRODUCT_WINDOW_ID)
        .map((entry) => entry.textDigest),
    ),
  });
  deepEqual(
    [classified.permitPrompts, classified.nudgePrompts, classified.outsidePrompts],
    [0, 3, 1],
  );
});
