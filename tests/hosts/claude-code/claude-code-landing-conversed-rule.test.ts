import { deepEqual, equal, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { createWindowSessionFactsBuilder } from "../../../src/application/observation/window-session-facts.js";
import { deriveCallbackLanding } from "../../../src/capabilities/result-review/decide.js";
import { createWakeflowDurableId } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import type { Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { deriveTargetResultCallbackStatus } from "../../../src/governance/result/target-result-callback.js";
import {
  CLAUDE_CODE_HOST_ASSETS,
  executeClaudeCodeHostAssetOperation,
  planClaudeCodeHostAssetOperation,
} from "../../../src/hosts/claude-code/claude-code-host-asset-operation.js";
import { CLAUDE_CODE_TMUX_ASSET_REF } from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";
import {
  readHostHookObservations,
  writeHostHookObservation,
} from "../../../src/kernel/hook-observations.js";
import {
  computePromptDigest,
  extractPromptPermitIds,
  findPromptLanding,
  renderPromptPermitIdLine,
} from "../../../src/kernel/prompt-digest.js";
import { readWakeflowSessionRecords } from "../../../src/workspace/host/wakeflow-window-route.js";
import { helperLanding as censusHelperLanding } from "../../../tooling/metrics/workspace-census.js";
import { createMinimalWakeflowConfig } from "../../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { writeFakeCli } from "../../support/fake-cli.js";

useDisposableDurability();

/**
 * 级别 2（能力；与 `claude-code-tmux-rebind.test.ts` 同一种桩）：两条各写了两份的规则用同一组记录向量核对（1.4.10）。
 *
 * - **哪条记录证明这次投递落地了**：tmux 助手 `deliver` 送前的已落地检查（`assets/shared/hook-records.mjs` 的
 *   `landingRecord`），与服务端的 `findPromptLanding` 加上它三个调用方各自的筛选——记录投递结局（目标会话、许可签发
 *   之后的 `user-prompt-submit`，按文件名先后）、评审单元的回调落地与回调状态（Controller 会话、签发之后）。
 * - **这个会话对话过没有**：助手 `resume --in-place` 的守卫（`tmux.mjs` 的 `sessionConversed`），与服务端的
 *   `window-session-facts` 聚合。
 *
 * 助手是自包含脚本、片段里有构建期记号，不能 import，所以按发布的字节跑：记录由内核写进工作区，两边读的是同一批
 * 文件。向量里写明两边各自的答案；两边答案不同的向量单独列出——这是现状的记录，不在这里改任何一边的规则。
 *
 * 落地规则还有第三份：维护者普查（`tooling/metrics/workspace-census.ts` 的 `helperLanding`）照写了助手的取法，
 * 每条向量上它的答案也要等于助手的答案（1.4.11）。片段一改，第 0 档经资源边选中这个文件。
 */

const PROGRAM_ID = "program_11111111-1111-4111-8111-111111111111";
const WINDOW_ID = "window_88888888-8888-4888-8888-888888888888";
const INTENT_DIGEST = `sha256:${"ab".repeat(32)}`;
const BINDING_ID = "binding_77777777-7777-4777-8777-777777777777";
const LOCATOR_ID = "locator_99999999-9999-4999-8999-999999999999";
const SESSION = "0f0f0f0f-1111-4222-8333-444444444444";
const OTHER_SESSION = "1e1e1e1e-2222-4333-8444-555555555555";
const CLAUDE_PID = 601;
const RUNTIME = ".wakeflow-local/runtime/hosts/claude-code";
const FIELDS = "~|~";

const TMUX_STUB = `#!/bin/bash
set -u
if [ "\${1:-}" = "-L" ]; then shift 2; fi
cmd="\${1:-}"
shift || true
case "$cmd" in
  -V) echo "tmux 3.6b" ;;
  list-panes) cat "$WAKEFLOW_STUB_STATE/panes.txt" ;;
  has-session) exit 1 ;;
  *) : ;;
esac
`;

const CLAUDE_STUB = `#!/bin/bash
echo "9.9.9 (Claude Code)"
`;

const PS_STUB = `#!/bin/bash
if [ "\${1:-}" = "-o" ]; then exit 1; fi
cat "$WAKEFLOW_STUB_STATE/ps.txt"
`;

interface Fixture {
  readonly parent: string;
  readonly root: string;
  readonly product: string;
  readonly assetPath: string;
  readonly state: string;
  readonly bin: string;
  readonly hooks: string;
  readonly rooted: RootedDirectory;
}

/** 一个登记过的产品窗口：绑定会话 SESSION，窗格 %9 里跑着 claude（进程 CLAUDE_PID）。 */
async function fixture(t: TestContext): Promise<Fixture> {
  const parent = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-landing-rule-")));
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
  const identity = (directory: string) =>
    path.join(root, ...RUNTIME.split("/"), "identity", directory, `${WINDOW_ID}.json`);
  writeFileSync(
    identity("window-bindings"),
    JSON.stringify({
      kind: "WakeflowWindowHostBinding",
      schemaVersion: 1,
      programId: PROGRAM_ID,
      hostId: "claude-code",
      windowId: WINDOW_ID,
      bindingId: BINDING_ID,
      handle: { kind: "claude-session", value: SESSION },
    }),
  );
  writeFileSync(
    identity("window-locators"),
    JSON.stringify({
      kind: "WakeflowWindowLocator",
      schemaVersion: 1,
      locatorId: LOCATOR_ID,
      programId: PROGRAM_ID,
      hostId: "claude-code",
      windowId: WINDOW_ID,
      bindingId: BINDING_ID,
      provider: "tmux",
      tmux: { socketName: null, sessionName: "wakeflow", windowId: "@5", paneId: "%9" },
      registeredAt: "2026-11-30T09:00:00.000Z",
    }),
  );
  const bin = path.join(parent, "bin");
  mkdirSync(bin);
  writeFakeCli(bin, "tmux", TMUX_STUB);
  writeFakeCli(bin, "claude", CLAUDE_STUB);
  writeFakeCli(bin, "ps", PS_STUB);
  const state = path.join(parent, "state");
  mkdirSync(state);
  writeFileSync(
    path.join(state, "panes.txt"),
    `${[
      "wakeflow",
      "@5",
      "%9",
      "0",
      "2.1.283",
      PROGRAM_ID,
      "claude-code",
      WINDOW_ID,
      BINDING_ID,
      LOCATOR_ID,
      "600",
      "Product A",
    ].join(FIELDS)}\n`,
  );
  writeFileSync(
    path.join(state, "ps.txt"),
    ["  600     1 /bin/zsh", `  ${CLAUDE_PID}   600 /opt/claude/bin/claude`, ""].join("\n"),
  );
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const planned = await planClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux);
  ok(planned !== null, "missing asset must plan one operation");
  await executeClaudeCodeHostAssetOperation(rooted, CLAUDE_CODE_HOST_ASSETS.tmux, {
    operation: planned.payload,
    recoveringAffectedOperation: false,
  });
  return Object.freeze({
    parent,
    root,
    product,
    assetPath: path.join(root, ...CLAUDE_CODE_TMUX_ASSET_REF.split("/")),
    state,
    bin,
    hooks: path.join(root, ...RUNTIME.split("/"), "observations", "hooks"),
    rooted,
  });
}

function runHelper(current: Fixture, args: readonly string[], input: string) {
  const result = spawnSync(process.execPath, [current.assetPath, ...args], {
    cwd: os.tmpdir(),
    encoding: "utf8",
    input,
    env: {
      PATH: `${current.bin}${path.delimiter}${process.env.PATH ?? ""}`,
      HOME: process.env.HOME ?? current.parent,
      WAKEFLOW_STUB_STATE: current.state,
    },
  });
  const lines = result.stdout.split("\n").filter((line) => line.length > 0);
  equal(lines.length, 1, `helper must print exactly one line: ${result.stdout} ${result.stderr}`);
  return JSON.parse(lines[0] ?? "null") as Record<string, unknown>;
}

/** resume 的 stdin：这个窗口的启动意图。 */
const INTENT = JSON.stringify({
  windowId: WINDOW_ID,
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
      arguments: ["--session-id", "<uuid-v4 generated by the Agent>"],
      sessionIdPolicy: "agent-generates-uuid-v4",
      registration: "report handle kind claude-session",
      worktree: null,
      attachedWorktrees: [],
    },
  },
});

/** 一条向量里的记录：哪个会话、什么时刻、什么事件，prompt 记录带它的文本（摘要与许可标识由文本算出）。 */
interface RecordSpec {
  readonly label: string;
  readonly sessionId: string;
  readonly at: string;
  readonly event: "session-start" | "user-prompt-submit";
  readonly prompt?: string;
}

/** 换一批记录：清空 hook 目录，按向量的次序经内核写入；返回标签到记录标识的对照。 */
async function writeRecords(
  current: Fixture,
  records: readonly RecordSpec[],
): Promise<ReadonlyMap<string, string>> {
  rmSync(current.hooks, { recursive: true, force: true });
  mkdirSync(current.hooks, { recursive: true, mode: 0o700 });
  const ids = new Map<string, string>();
  for (const record of records) {
    const written = await writeHostHookObservation(current.rooted, {
      hostId: "claude-code",
      event: record.event,
      sessionId: record.sessionId,
      cwd: current.product,
      recordedAt: parseUtcInstant(record.at),
      ...(record.prompt === undefined
        ? {}
        : {
            promptDigest: computePromptDigest(record.prompt),
            promptPermitIds: extractPromptPermitIds(record.prompt),
          }),
      ...(record.event === "session-start"
        ? { startSource: "startup", hostProcessId: CLAUDE_PID }
        : {}),
    });
    ids.set(record.label, written.record.recordId);
  }
  return ids;
}

function labelOf(ids: ReadonlyMap<string, string>, recordId: unknown): string | null {
  if (recordId === null || recordId === undefined) return null;
  for (const [label, id] of ids) if (id === recordId) return label;
  throw new Error(`unknown record ${String(recordId)}`);
}

// ---- 落地 ----

const PERMIT = createWakeflowDurableId("target-delivery");
const ISSUED_AT = "2026-11-30T10:00:00.000Z";
const PROMPT = `Read the task package and do the work.\n${renderPromptPermitIdLine(PERMIT)}`;
/** 宿主改动过的文本：外壳与改写，最后一行的许可标识还在，摘要对不上。 */
const ALTERED = `<pasted>\nRead the task package, then do the work.\n${renderPromptPermitIdLine(PERMIT)}`;

type Landing = readonly [label: string, match: "digest" | "identity"] | null;

interface LandingCase {
  readonly name: string;
  readonly records: readonly RecordSpec[];
  /** 服务端（三个调用方一致）指向的记录。 */
  readonly server: Landing;
  /** 助手送前检查指向的记录。 */
  readonly helper: Landing;
}

const prompt = (label: string, at: string, text: string, sessionId = SESSION): RecordSpec => ({
  label,
  sessionId,
  at,
  event: "user-prompt-submit",
  prompt: text,
});

const LANDING_CASES: readonly LandingCase[] = [
  {
    name: "digest match",
    records: [prompt("a", "2026-11-30T10:01:00.000Z", PROMPT)],
    server: ["a", "digest"],
    helper: ["a", "digest"],
  },
  {
    name: "identity match when the host altered the text",
    records: [prompt("a", "2026-11-30T10:01:00.000Z", ALTERED)],
    server: ["a", "identity"],
    helper: ["a", "identity"],
  },
  {
    name: "both present, the altered one first: digest wins",
    records: [
      prompt("altered", "2026-11-30T10:01:00.000Z", ALTERED),
      prompt("intact", "2026-11-30T10:02:00.000Z", PROMPT),
    ],
    server: ["intact", "digest"],
    helper: ["intact", "digest"],
  },
  {
    name: "both present, the intact one first: digest wins",
    records: [
      prompt("intact", "2026-11-30T10:01:00.000Z", PROMPT),
      prompt("altered", "2026-11-30T10:02:00.000Z", ALTERED),
    ],
    server: ["intact", "digest"],
    helper: ["intact", "digest"],
  },
  {
    name: "the same permit's prompt recorded twice",
    records: [
      prompt("first", "2026-11-30T10:01:00.000Z", PROMPT),
      prompt("second", "2026-11-30T10:03:00.000Z", PROMPT),
    ],
    server: ["first", "digest"],
    helper: ["second", "digest"],
  },
  {
    // 1.4.12 T0a 评审 S3：普查的照写一份在标识这一支上的先后也钉在发布的助手上。
    name: "the same permit's altered prompt recorded twice",
    records: [
      prompt("first", "2026-11-30T10:01:00.000Z", ALTERED),
      prompt("second", "2026-11-30T10:03:00.000Z", ALTERED),
    ],
    server: ["first", "identity"],
    helper: ["second", "identity"],
  },
  {
    name: "a record of another session",
    records: [prompt("other", "2026-11-30T10:01:00.000Z", PROMPT, OTHER_SESSION)],
    server: null,
    helper: null,
  },
  {
    name: "a record before the permit was issued",
    records: [prompt("early", "2026-11-30T09:59:00.000Z", PROMPT)],
    server: null,
    helper: ["early", "digest"],
  },
  {
    name: "an intact record before the permit was issued and an altered one after",
    records: [
      prompt("early", "2026-11-30T09:59:00.000Z", PROMPT),
      prompt("altered", "2026-11-30T10:01:00.000Z", ALTERED),
    ],
    server: ["altered", "identity"],
    helper: ["early", "digest"],
  },
  {
    name: "an unrelated prompt",
    records: [prompt("unrelated", "2026-11-30T10:01:00.000Z", "What is the status?")],
    server: null,
    helper: null,
  },
  { name: "no record", records: [], server: null, helper: null },
];

/** 服务端：三个调用方各按自己的筛选调 `findPromptLanding`，必须指向同一条记录。 */
async function serverLanding(current: Fixture, ids: ReadonlyMap<string, string>): Promise<Landing> {
  const issuedAt = parseUtcInstant(ISSUED_AT);
  const records = await readWakeflowSessionRecords(
    current.rooted,
    "claude-code",
    SESSION,
    issuedAt,
  );
  const digest = computePromptDigest(PROMPT) as Sha256Digest;
  // 记录投递结局（delivery 切片的 decideOutcome）：签发之后、目标会话的 user-prompt-submit。
  const outcome = findPromptLanding(
    records.filter((record) => record.event === "user-prompt-submit"),
    { promptDigest: digest, permitId: PERMIT },
  );
  // 评审单元的回调落地（按时刻排序后取第一条）与回调状态（读出的次序）。
  const review = deriveCallbackLanding(
    records,
    { promptDigest: digest, permitId: PERMIT },
    issuedAt,
  );
  const status = deriveTargetResultCallbackStatus({
    issuedAt,
    promptDigest: digest,
    callbackId: PERMIT,
    landingRecords: records,
    acknowledged: false,
    now: parseUtcInstant("2026-11-30T10:05:00.000Z"),
    silenceMilliseconds: 60_000,
  });
  const outcomeLabel = labelOf(ids, outcome?.record.recordId);
  equal(labelOf(ids, review?.recordId), outcomeLabel, "review callback landing");
  equal(labelOf(ids, status.landedRecordId), outcomeLabel, "callback status");
  return outcome === null || outcomeLabel === null ? null : [outcomeLabel, outcome.match];
}

/** 助手：deliver 送前的已落地检查；没落地时它走到截屏（桩没有屏幕）就停下，什么也不粘贴。 */
function helperLanding(current: Fixture, ids: ReadonlyMap<string, string>): Landing {
  const result = runHelper(current, ["deliver", "--window", WINDOW_ID], PROMPT);
  if (result.reason !== "already-landed") {
    equal(result.reason, "target-not-at-prompt", JSON.stringify(result));
    return null;
  }
  const landing = result.landing as { recordId: string; match: "digest" | "identity" };
  const label = labelOf(ids, landing.recordId);
  return label === null ? null : [label, landing.match];
}

/**
 * 维护者普查（`wf metrics census` 的 F7）里照写的助手规则：读同一批记录（服务端解析出的、这个会话的
 * `user-prompt-submit`，按文件名升序），答案必须与发布的助手字节相同。助手改了而照写的一份没跟上，这里先红。
 */
async function censusCopyLanding(
  current: Fixture,
  ids: ReadonlyMap<string, string>,
): Promise<Landing> {
  const read = await readHostHookObservations(current.rooted, "claude-code", {
    event: "user-prompt-submit",
    sessionId: SESSION,
    limit: 16_384,
  });
  const landed = censusHelperLanding(
    read.records,
    computePromptDigest(PROMPT) as Sha256Digest,
    extractPromptPermitIds(PROMPT),
  );
  const label = labelOf(ids, landed?.record.recordId);
  return landed === null || label === null ? null : [label, landed.match];
}

test("落地记录：同一组记录经助手与服务端的三个调用方，答案如向量所写；两边可能指向不同记录的情形单独列出", async (t) => {
  const current = await fixture(t);
  const differing: string[] = [];
  for (const entry of LANDING_CASES) {
    const ids = await writeRecords(current, entry.records);
    deepEqual(await serverLanding(current, ids), entry.server, `server: ${entry.name}`);
    deepEqual(helperLanding(current, ids), entry.helper, `helper: ${entry.name}`);
    deepEqual(await censusCopyLanding(current, ids), entry.helper, `census copy: ${entry.name}`);
    if (JSON.stringify(entry.server) !== JSON.stringify(entry.helper)) differing.push(entry.name);
  }
  // 现状：服务端只认签发之后的记录、取最早的一条；助手不看签发时刻、取保留期里最新的一条。两边是否落地的答案只在
  // "签发之前的记录"上不同；同一份 prompt 记了两次时都说落地了，只是指向不同的记录。这里钉住它，不改规则。
  deepEqual(differing, [
    "the same permit's prompt recorded twice",
    "the same permit's altered prompt recorded twice",
    "a record before the permit was issued",
    "an intact record before the permit was issued and an altered one after",
  ]);
});

// ---- 对话过 ----

interface ConversedCase {
  readonly name: string;
  readonly records: readonly RecordSpec[];
  readonly conversed: boolean;
}

const start = (label: string, at: string, sessionId = SESSION): RecordSpec => ({
  label,
  sessionId,
  at,
  event: "session-start",
});

const CONVERSED_CASES: readonly ConversedCase[] = [
  {
    name: "a prompt record",
    records: [
      start("start", "2026-11-30T09:00:00.000Z"),
      prompt("prompt", "2026-11-30T09:05:00.000Z", "hello"),
    ],
    conversed: true,
  },
  {
    name: "only a session-start",
    records: [start("start", "2026-11-30T09:00:00.000Z")],
    conversed: false,
  },
  {
    name: "records of another session",
    records: [
      start("start", "2026-11-30T09:00:00.000Z"),
      start("other-start", "2026-11-30T09:01:00.000Z", OTHER_SESSION),
      prompt("other-prompt", "2026-11-30T09:05:00.000Z", "hello", OTHER_SESSION),
    ],
    conversed: false,
  },
  {
    // 两边读时都不按保留期截：修剪只在写入时发生，基准取较早的一方，所以最后写入的旧记录留在盘上，两边都算它。
    name: "a prompt record older than the retention, still on disk",
    records: [
      start("start", "2026-11-30T09:00:00.000Z"),
      prompt("old-prompt", "2026-10-20T09:05:00.000Z", "hello"),
    ],
    conversed: true,
  },
];

async function serverConversed(current: Fixture): Promise<boolean> {
  const inventory = await readHostHookObservations(current.rooted, "claude-code");
  const facts = createWindowSessionFactsBuilder(64);
  for (const record of inventory.records) facts.add(record);
  return facts.build().conversed(SESSION);
}

/** 助手：resume --in-place 的守卫。没对话过拒绝为 resume-never-conversed；对话过就走到截屏（桩没有屏幕）。 */
function helperConversed(current: Fixture): boolean {
  const result = runHelper(current, ["resume", "--window", WINDOW_ID, "--in-place"], INTENT);
  if (result.reason === "resume-never-conversed") return false;
  equal(result.reason, "window-busy", JSON.stringify(result));
  return true;
}

test("对话过：同一组记录经助手与服务端，答案相同", async (t) => {
  const current = await fixture(t);
  for (const entry of CONVERSED_CASES) {
    const ids = await writeRecords(current, entry.records);
    equal(ids.size, entry.records.length);
    equal(await serverConversed(current), entry.conversed, `server: ${entry.name}`);
    equal(helperConversed(current), entry.conversed, `helper: ${entry.name}`);
  }
});
