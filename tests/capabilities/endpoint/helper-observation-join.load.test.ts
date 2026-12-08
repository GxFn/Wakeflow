import { deepEqual, equal } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { CLAUDE_CODE_DESKTOP_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_TMUX_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeFakeCli } from "../../support/fake-cli.js";
import { CLAUDE_CODE_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { loadSensitive } from "../../support/load-sensitive.js";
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
 * 级别 2（能力）：助手印出的观察原样交给消费它的公共工具（1.4.12 T0b，接替评审清单 RC-26 的第三部分）。助手测试只拿
 * 公共 Schema 校验它的输出、inspect 测试用手写的观察，两边各自绿，合起来不一定（1.3.0 终验的 `windowName` 就是这样
 * 漏过去的）。这里在 fresh-initialize 出的工作区里跑它发布的助手（tmux 与桌面两种传输；tmux、claude、ps 是桩），把
 * stdout 那一行里的 `observation`（内联）与 `observationFile`（引用）不改一个字节交给登记工具：tmux 的 `panes` 进
 * inspect 的 liveness，两种传输的 `rebind` 进 replace；`rebind` 的 stdin 是 inspect 的结果原样。hook 记录经真实观察器
 * 写下，助手 `rebind` 读的就是它们。还没接上的：两种传输的 `launch` 进 register、关闭文件进 decommission；桌面的存活
 * 观察走应用自己的会话工具（发布的文字不把助手的 `sessions` 交给 inspect），不经助手。
 */

const CLAUDE = CLAUDE_CODE_TEST_HOST_RUNTIME;
const SESSION = "e7e7e7e7-7777-4777-8777-777777777777";
const SUCCESSOR = "e8e8e8e8-8888-4888-8888-888888888888";
const PROCESS = 7070;
const TMUX = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@4",
  paneId: "%4",
});
const FOOTER = ["──────────", "  ⏵⏵ auto mode on (shift+tab to cycle)"];
const IDLE_SCREEN = ["● Done.", "──────────", "❯ ", ...FOOTER].join("\n");
const DIALOG_SCREEN = [
  "  Do you trust the files in this folder?",
  "  Enter to confirm",
  ...FOOTER,
].join("\n");
const STUBS = Object.freeze({
  tmux: `if [ "\${1:-}" = "-L" ]; then shift 2; fi
case "\${1:-}" in
  list-panes) cat "$WAKEFLOW_STUB_STATE/panes.txt" ;;
  capture-pane) cat "$WAKEFLOW_STUB_STATE/capture.txt" ;;
esac`,
  claude: `case "\${1:-}" in
  --version) echo "9.9.9 (Claude Code)" ;;
  agents) cat "$WAKEFLOW_STUB_STATE/agents.json" ;;
esac`,
  ps: `cat "$WAKEFLOW_STUB_STATE/ps.txt"`,
});

type Printed = Readonly<Record<string, unknown>>;

/** 工作区里发布的助手（`ref`），命令桩在 PATH 最前；`state` 是桩读的文件。每次运行必须恰好印一行成功的 JSON。 */
function publishedHelper(workspace: JudgmentWorkspace, ref: string) {
  const bin = path.join(workspace.base, "bin");
  const state = path.join(workspace.base, "state");
  mkdirSync(state, { recursive: true });
  for (const [name, body] of Object.entries(STUBS)) writeFakeCli(bin, name, body);
  writeFileSync(
    path.join(state, "ps.txt"),
    `  600     1 /bin/zsh\n  ${PROCESS}   600 /opt/claude/bin/claude\n`,
  );
  const write = (name: string, content: string) => writeFileSync(path.join(state, name), content);
  const run = (args: readonly string[], input = ""): Printed => {
    // 环境从零构造：测试本身可能跑在 Claude Code 里，宿主的会话变量不能漏给助手。
    const result = spawnSync(process.execPath, [path.join(workspace.root, ref), ...args], {
      cwd: workspace.base,
      encoding: "utf8",
      input,
      env: {
        PATH: `${bin}${path.delimiter}${process.env.PATH ?? ""}`,
        HOME: process.env.HOME ?? workspace.base,
        WAKEFLOW_STUB_STATE: state,
      },
    });
    const lines = result.stdout.split("\n").filter((line) => line.length > 0);
    equal(lines.length, 1, `${result.stdout}${result.stderr}`);
    const printed = JSON.parse(lines[0] ?? "null") as Printed;
    equal(printed.ok, true, lines[0]);
    return printed;
  };
  return { write, run };
}

/** 本宿主身份目录里窗口的一份记录（绑定或定位）。 */
function identity(workspace: JudgmentWorkspace, directory: string, windowId: string) {
  const relative = `.wakeflow-local/runtime/hosts/claude-code/identity/${directory}/${windowId}.json`;
  return JSON.parse(readFileSync(path.join(workspace.root, relative), "utf8")) as Record<
    string,
    unknown
  >;
}

/** inspect 一个窗口；`liveness` 为 undefined 时不带存活观察。 */
async function inspect(workspace: JudgmentWorkspace, windowId: string, liveness: unknown) {
  const request = { root: workspace.root, operation: "inspect", windowId };
  const result = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    liveness === undefined ? request : { ...request, liveness },
    JUDGMENT_CLOCK,
  );
  if (result.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  return result;
}

/** 助手一次输出的两种交法原样进 inspect，两种判断相同，返回它。 */
async function judge(workspace: JudgmentWorkspace, windowId: string, printed: Printed) {
  const verdict = async (liveness: unknown) => {
    const { condition, action, reason } = (await inspect(workspace, windowId, liveness)).judgment;
    return [condition, action, reason];
  };
  const byReference = await verdict(printed.observationFile);
  deepEqual(await verdict(printed.observation), byReference, "inline as by reference");
  return byReference;
}

/** 绑定 design 窗口（会话 SESSION 跑在进程 PROCESS 里，对话过一次）；`locator` 是传输的那一段。 */
async function bindDesign(
  workspace: JudgmentWorkspace,
  locator: Readonly<Record<string, unknown>>,
) {
  const design = judgmentWindow(workspace, "main", "design");
  const event = { hostId: "claude-code", sessionId: SESSION, cwd: design.root } as const;
  await writeJudgmentRecord(workspace, {
    ...event,
    event: "session-start",
    at: "2026-12-01T09:00:00.000Z",
    startSource: "startup",
    hostProcessId: PROCESS,
  });
  const handle = { kind: "claude-session", value: SESSION };
  const binding = await registerJudgmentWindow(workspace, CLAUDE, design.windowId, handle, locator);
  await writeJudgmentRecord(workspace, {
    ...event,
    event: "user-prompt-submit",
    at: "2026-12-01T09:05:00.000Z",
  });
  /** 用户在窗口里 `/clear`：同一个进程结束 SESSION、以清空开始 SUCCESSOR。 */
  const clear = async () => {
    const common = { ...event, hostProcessId: PROCESS } as const;
    await writeJudgmentRecord(workspace, {
      ...common,
      event: "session-end",
      at: "2026-12-01T09:30:00.000Z",
      endReason: "clear",
    });
    await writeJudgmentRecord(workspace, {
      ...common,
      event: "session-start",
      sessionId: SUCCESSOR,
      at: "2026-12-01T09:30:00.150Z",
      startSource: "clear",
    });
  };
  return { design, binding, event, clear };
}

/**
 * 清空之后：inspect 的结果（`liveness` 是交给它的存活观察）原样喂给助手 `rebind`，它印的 observation（`form` 那一种
 * 交法）原样进 replace。replace 的时钟晚于登记：绑定的登记时刻必须递增。
 */
async function rebindAndReplace(
  workspace: JudgmentWorkspace,
  bound: Awaited<ReturnType<typeof bindDesign>>,
  helper: ReturnType<typeof publishedHelper>,
  liveness: unknown,
  form: "observation" | "observationFile",
) {
  const windowId = bound.design.windowId;
  const inspected = await inspect(workspace, windowId, liveness);
  equal(inspected.judgment.action, "adopt-session");
  const printed = helper.run(["rebind", "--window", windowId], JSON.stringify(inspected));
  const replaced = await WINDOW_BINDING_TOOL.run(
    CLAUDE,
    {
      root: workspace.root,
      operation: "replace",
      windowId,
      observation: printed[form],
      expectedBindingId: bound.binding.bindingId,
      expectedBindingDigest: bound.binding.bindingDigest,
    },
    { clock: () => parseUtcInstant("2026-12-01T10:30:00.000Z") },
  );
  if (replaced.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected replace.");
  deepEqual(identity(workspace, "window-bindings", windowId).handle, {
    kind: "claude-session",
    value: SUCCESSOR,
  });
}

test("tmux：助手 panes 印出的观察原样进 inspect——空闲的窗格不用动、对话框请使用者、窗格没了找回来、清空之后认下接替的会话；rebind 读观察器写下的记录，它落盘的观察按引用进 replace", {
  timeout: 90_000,
}, async (t) => {
  if (loadSensitive(t, "real helper subprocesses with stub tmux, claude and ps")) return;
  const workspace = await createJudgmentWorkspace(t, CLAUDE);
  const bound = await bindDesign(workspace, { tmux: TMUX });
  const windowId = bound.design.windowId;
  const locator = identity(workspace, "window-locators", windowId);
  // 12 列，与助手的 list-panes 格式同序：窗格跑着进程 600，它的子进程 PROCESS 是 claude。
  const marks = [locator.programId, "claude-code", windowId, locator.bindingId, locator.locatorId];
  const row = [
    TMUX.sessionName,
    TMUX.windowId,
    TMUX.paneId,
    "0",
    "2.1.283",
    ...marks,
    "600",
    "Design",
  ].join("~|~");
  const helper = publishedHelper(workspace, CLAUDE_CODE_TMUX_ASSET_REF);
  const panes = (screen: string, rows = `${row}\n`) => {
    helper.write("panes.txt", rows);
    helper.write("capture.txt", screen);
    return helper.run(["panes", "--window", windowId]);
  };

  deepEqual(await judge(workspace, windowId, panes(IDLE_SCREEN)), ["nominal", "none", null]);
  deepEqual(await judge(workspace, windowId, panes(DIALOG_SCREEN)), [
    "awaiting-user",
    "ask-user",
    "dialog",
  ]);
  deepEqual(await judge(workspace, windowId, panes(IDLE_SCREEN, "")), [
    "absent-resumable",
    "recover-session",
    null,
  ]);
  await bound.clear();
  const cleared = panes(IDLE_SCREEN);
  deepEqual(await judge(workspace, windowId, cleared), ["cleared", "adopt-session", null]);
  await rebindAndReplace(workspace, bound, helper, cleared.observationFile, "observationFile");
});

test("桌面：清空之后助手 rebind 读观察器写下的记录，它印的 observation 内联进 replace", {
  timeout: 90_000,
}, async (t) => {
  if (loadSensitive(t, "real helper subprocesses with a stub claude")) return;
  const workspace = await createJudgmentWorkspace(t, CLAUDE, {
    "claude-code": { windowTransport: "desktop" },
  });
  const bound = await bindDesign(workspace, { desktop: { sessionId: `local_${SESSION}` } });
  const helper = publishedHelper(workspace, CLAUDE_CODE_DESKTOP_ASSET_REF);
  await bound.clear();
  await rebindAndReplace(workspace, bound, helper, undefined, "observation");
});
