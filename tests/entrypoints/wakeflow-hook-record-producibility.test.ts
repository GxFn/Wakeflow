import { deepEqual, equal, ok } from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { deriveTargetCompletion } from "../../src/capabilities/result-review/decide.js";
import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { renderWakeflowConfig } from "../../src/configuration/wakeflow-config-document.js";
import { WAKEFLOW_HOOK_OBSERVER_MARKER } from "../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { parseSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../src/foundation/time/utc-instant.js";
import { CLAUDE_CODE_HOOK_FRAGMENT } from "../../src/hosts/claude-code/claude-code-hook-fragment.js";
import { claudeCodeWorkspaceHostResourceProfile } from "../../src/hosts/claude-code/wakeflow-workspace-host-resource-profile.js";
import { CODEX_HOOK_FRAGMENT } from "../../src/hosts/codex/codex-hook-fragment.js";
import { codexWorkspaceHostResourceProfile } from "../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import {
  HOST_HOOK_EVENTS,
  type HostHookEvent,
  type HostHookObservation,
  readHostHookObservationRecord,
} from "../../src/kernel/hook-observations.js";
import { wakeflowWindowHostBindingRootRef } from "../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowConfig } from "../configuration/wakeflow-config.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { HOST_PAYLOADS, runObserver } from "../support/observed-hook-record.js";
import { disposableRoot } from "../support/temp-root.js";

useDisposableDurability();

/**
 * 级别 1（组件：进程内驱动真实的观察器写一次性根，另加对 `src/` 与 `tests/` 文本的静态扫描）。hook 记录的产生性合同
 * （1.4.12 第 T0b 批，收窄评审清单 RC-26；出处：门日志 §13.342 与登记簿 L37——两条规则读的记录观察器在那个状态下从不
 * 写，测试是手写记录通过的）。
 *
 * 写的一侧从运行得来：按宿主、按绑定状态（绑定的、没有绑定的、绑定之后在同一个进程里换成另一段对话的），把宿主 hook
 * 片段里交给观察器的每一种事件以宿主的输入形状（`HOST_PAYLOADS`，与经观察器的夹具共用）喂给它，收集它写下的
 * （事件，字段）组合。读的一侧是 `READS`：每条写明哪条规则、在哪几个模块、哪个宿主、哪种状态、哪种事件（`any`：取
 * 会话最近一条记录，不论事件）、靠哪几个字段；静态扫描保证它不漏——读记录的模块（调了记录的读取入口、导入内核的记录
 * 模块、写了带记录的类型名、碰了只有 hook 记录才有的字段、或在代码里写了 hook 事件名）都必须在表里，表里每个模块在
 * 代码里碰到的字段与事件名都必须有一条读来认领。故意的例外点名写在 `EXCEPTIONS`，它不再需要时测试失败。经观察器的
 * 夹具和用它们的测试文件不直接调内核的写函数；不用它们的测试文件里直接调内核写函数的处数（还没转的）钉成恰好一个数，
 * 只许减；经 `writeUnproducibleHookRecord` 故意手写的不计数，每处必须带一句不空的原因字面量，由评审者读。
 *
 * 合同看不出的（仍由评审者手查）：一个已经在表里的模块新加一处读，读的是表里已有的事件与字段，却是另一个绑定状态下
 * 的会话（§13.342 第一种情形就是这个形状）——扫描只证明"模块 M 写了事件 E、碰了字段 F"，（事件，字段，状态）的配对
 * 是表里手写的。这样的读要查它读的会话在哪个绑定状态、它的测试是不是经观察器的夹具产生记录。一种新的、按结构带着
 * 记录却不在 `RECORD_TYPES` 里的类型，经参数收记录而不导入内核的模块，也看不出。
 */

type Host = "claude-code" | "codex";
/** `ledger`：绑定的会话，工作目录在并列的账本里（F14）。 */
type State = "bound" | "unbound" | "switched" | "ledger";
const HOSTS: readonly Host[] = ["claude-code", "codex"];
const BOTH = HOSTS;
const CLAUDE: readonly Host[] = ["claude-code"];
const ANY_STATE: readonly State[] = ["bound", "unbound", "switched"];

/** 记录里随事件与状态而有无的字段；其余（标识、会话、cwd、时刻）写下记录就有，用 `record` 代表。 */
const FIELDS = [
  "turnId",
  "promptDigest",
  "lastAssistantMessageDigest",
  "transcriptRef",
  "artifactManifestDigest",
  "artifactVersion",
  "notificationType",
  "permissionMode",
  "model",
  "startSource",
  "promptPermitIds",
  "promptCharacters",
  "endReason",
  "hostProcessId",
  "effort",
] as const satisfies readonly (keyof HostHookObservation)[];
type Field = (typeof FIELDS)[number];

// ---- 写的一侧：真实的观察器 ------------------------------------------------------------

const FRAGMENTS: Readonly<Record<Host, Readonly<Record<string, unknown>>>> = {
  "claude-code": CLAUDE_CODE_HOOK_FRAGMENT.hooks,
  codex: CODEX_HOOK_FRAGMENT.hooks,
};

/** 宿主 hook 片段里交给观察器的事件（写守卫那一种不算）：输入形状表必须恰好覆盖它们。 */
function observerEvents(host: Host): readonly string[] {
  return Object.entries(FRAGMENTS[host])
    .filter(([, groups]) => JSON.stringify(groups).includes(WAKEFLOW_HOOK_OBSERVER_MARKER))
    .map(([name]) => name)
    .sort();
}

function bind(workspace: string, host: Host, windowId: string, sessionId: string): void {
  const profile =
    host === "codex" ? codexWorkspaceHostResourceProfile : claudeCodeWorkspaceHostResourceProfile;
  const directory = path.join(workspace, ...wakeflowWindowHostBindingRootRef(profile).split("/"));
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const handle = { kind: host === "codex" ? "codex-thread" : "claude-session", value: sessionId };
  writeFileSync(path.join(directory, `${windowId}.json`), JSON.stringify({ windowId, handle }));
}

/** 一种绑定状态下的一段会话：按片段的事件逐个喂观察器（表里的例子，数组取第一个），返回它写下的记录。 */
async function drive(
  workspace: RootedDirectory,
  host: Host,
  sessionId: string,
  overrides: Readonly<Record<string, Record<string, unknown>>> = {},
  cwd = workspace.absolutePath,
): Promise<readonly Readonly<HostHookObservation>[]> {
  const records: Readonly<HostHookObservation>[] = [];
  const order = ["SessionStart", "UserPromptSubmit", "Notification", "Stop", "SessionEnd"];
  const names = [...observerEvents(host)].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const [index, name] of names.entries()) {
    const example = Object.entries(HOST_PAYLOADS[host][name] ?? {}).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]);
    const outcome = await runObserver({
      host,
      payload: {
        session_id: sessionId,
        cwd,
        transcript_path: "/stub/transcript.jsonl",
        hook_event_name: name,
        ...Object.fromEntries(example),
        ...overrides[name],
      },
      at: `2026-12-05T10:0${index}:00.000Z`,
      hostProcessId: 4242,
      artifactManifestDigest: parseSha256Digest(`sha256:${"a".repeat(64)}`),
      artifactVersion: "1.4.12",
    });
    for (const entry of outcome.written) {
      const read = await readHostHookObservationRecord(workspace, host, entry.recordId);
      if (read !== null) records.push(read.record);
    }
  }
  return records;
}

/** 观察器写得出的组合：`<宿主> <状态> <事件|any> <字段|record>`。 */
async function writerSet(t: TestContext): Promise<ReadonlySet<string>> {
  const written = new Set<string>();
  const note = (host: Host, state: State, records: readonly Readonly<HostHookObservation>[]) => {
    for (const record of records) {
      for (const event of [record.event, "any"]) {
        written.add(`${host} ${state} ${event} record`);
        for (const field of FIELDS) {
          if (record[field] !== null) written.add(`${host} ${state} ${event} ${field}`);
        }
      }
    }
  };
  for (const host of HOSTS) {
    deepEqual(Object.keys(HOST_PAYLOADS[host]).sort(), observerEvents(host), host);
    const root = path.join(disposableRoot(t, "wakeflow-producibility-"), "Workspace");
    mkdirSync(root);
    writeFileSync(
      path.join(root, "wakeflow.config.json"),
      renderWakeflowConfig(parseWakeflowConfig(createMinimalWakeflowConfig())),
    );
    bind(root, host, "window_bound", "bound-session");
    bind(root, host, "window_switched", "left-session");
    bind(root, host, "window_ledger", "ledger-session");
    const workspace = await RootedDirectory.open(root);
    t.after(() => workspace.close());
    note(host, "bound", await drive(workspace, host, "bound-session"));
    // 最小配置的账本根是 `../wakeflow-ledger`。
    const ledger = path.join(path.dirname(root), "wakeflow-ledger", "requirements");
    mkdirSync(ledger, { recursive: true });
    note(host, "ledger", await drive(workspace, host, "ledger-session", {}, ledger));
    note(host, "unbound", await drive(workspace, host, "unbound-session"));
    // 换了对话：绑定的会话在同一个进程里被 `/resume` 换走（Claude Code 写它的结束，原因 resume，§13.354 前的 tmux
    // 一轮），换进来的那段对话以 `source: resume` 开始，不带模型（宿主在清空与恢复开始时不送模型，内核字段注释）。
    // Codex 不报来源，结束原因总是 other。只收换进来的那段对话的记录。
    const claude = host === "claude-code";
    await drive(
      workspace,
      host,
      "left-session",
      claude ? { SessionEnd: { reason: "resume" } } : {},
    );
    const resumed = claude ? { SessionStart: { source: "resume", model: undefined } } : {};
    note(host, "switched", await drive(workspace, host, "switched-in-session", resumed));
  }
  return written;
}

// ---- 读的一侧：读记录的规则 -------------------------------------------------------------

const OBS = "src/application/observation/";
const CAP = "src/capabilities/";
const GOV = "src/governance/";
const ASSETS = "src/hosts/claude-code/assets/";
const ROUTE = "src/workspace/host/wakeflow-window-route.ts";
const PROMPT_RULE = "src/kernel/prompt-digest.ts";

interface Read {
  readonly rule: string;
  readonly modules: readonly string[];
  readonly hosts: readonly Host[];
  readonly states: readonly State[];
  readonly event: HostHookEvent | "any";
  readonly fields: readonly Field[];
  readonly tolerates: readonly Field[];
}

const R = (
  rule: string,
  modules: readonly string[],
  hosts: readonly Host[],
  states: readonly State[],
  event: HostHookEvent | "any",
  fields: readonly Field[] = [],
  tolerates: readonly Field[] = [],
): Read => ({ rule, modules, hosts, states, event, fields, tolerates });

const LANDING = [`${CAP}delivery/service.ts`, `${CAP}delivery/decide.ts`, ROUTE, PROMPT_RULE];
const REVIEW = [`${CAP}result-review/service.ts`, `${CAP}result-review/decide.ts`];
const COMPLETION = [...REVIEW, `${GOV}review/controller-review-decision-contract.ts`];
const PROMPTS = [
  `${CAP}result-review/service.ts`,
  `${GOV}result/target-session-prompts.ts`,
  `${OBS}window-delivery-facts.ts`,
];
const EVIDENCE = [
  `${GOV}evidence-publication/managed-evidence-capture-planning-service.ts`,
  `${GOV}evidence/managed-evidence-source-selection.ts`,
];
const FACTS = [`${OBS}window-session-facts.ts`, `${CAP}endpoint/service.ts`];
const LINK = [
  ...FACTS,
  `${OBS}cleared-session-link.ts`,
  `${OBS}window-switched-records.ts`,
  `${OBS}window-facts.ts`,
];
const CHOICE_RULE = `${OBS}window-session-choices.ts`;
const CHAIN = [
  ...REVIEW,
  `${OBS}cleared-session-chain-read.ts`,
  `${OBS}cleared-session-link.ts`,
  CHOICE_RULE,
];
const CHOICES = [CHOICE_RULE, `${CAP}endpoint/service.ts`];
const STATUS = `${OBS}workspace-observation.ts`;
const HELPER = [`${ASSETS}shared/hook-records.mjs`, `${ASSETS}desktop.mjs`, `${ASSETS}tmux.mjs`];
const REBIND = [
  `${ASSETS}shared/cleared-session-records.mjs`,
  `${ASSETS}shared/cleared-session.mjs`,
];

/**
 * 每条规则要的记录。状态说的是被读的那个会话：绑定的；没有绑定的（还没登记、清空之后还没认下的接替与它之前的
 * 前任）；换进窗口的。只在 Claude 上成立的规则（清空与换对话的链接按 `clearedSessionRebind` 只在 Claude 的传输上用、
 * 通知、会话取值、调用方窗口、助手）只列 Claude。字段为 null 也照样走、只是报"没观察到"的读把字段写在第七项
 * （`tolerates`）：扫描认它，写的一侧不要求。
 */
const READS: readonly Read[] = [
  R("delivery landing", LANDING, BOTH, ["bound"], "user-prompt-submit", [
    "promptDigest",
    "promptPermitIds",
    "promptCharacters",
  ]),
  // 投递的阅读次序把窗口指进账本（F14，1.4.12 E1a）：会话 cd 进去之后，落地仍由这个工作区里的记录证明。
  R("delivery landing: session in the ledger", LANDING, BOTH, ["ledger"], "user-prompt-submit", [
    "promptDigest",
    "promptPermitIds",
    "promptCharacters",
  ]),
  R("callback landing", [...LANDING, ...REVIEW], BOTH, ["bound"], "user-prompt-submit", [
    "promptDigest",
    "promptPermitIds",
  ]),
  // 完成证据读投递落地的会话与沿清空接在它后面、后来认下的会话（L08 DE1，1.4.12 E1a）：观察器只为绑定的会话写停止
  // 记录，所以读到的停止都是那个会话绑定着时写的——换绑之后旧会话不再绑定，它之前写下的记录照样读。
  R("completion evidence at accept", [...COMPLETION, ROUTE], BOTH, ["bound"], "stop"),
  // 那条接续链从全部的开始与结束记录建（B6 的规则），链上的会话哪种状态都有。
  R("completion: clear chain start", CHAIN, CLAUDE, ANY_STATE, "session-start", [
    "startSource",
    "hostProcessId",
  ]),
  R("completion: clear chain end", CHAIN, CLAUDE, ANY_STATE, "session-end", [
    "endReason",
    "hostProcessId",
  ]),
  R("completion evidence: turn-complete", COMPLETION, BOTH, ["bound"], "turn-complete"),
  // 会话自己的结束也算完成证据（1.4.12 E1c）：观察器为每个会话写结束，绑定着的（清空、关窗）与换绑之后不再绑定的
  // 旧会话、清空链上还没认下的会话都有；读的会话照旧是上面那几个。
  R("completion evidence: session end", COMPLETION, BOTH, ["bound", "unbound"], "session-end"),
  // 再做一遍的钟不算接回同一段对话写下的开始记录（1.4.13 N，H60）：接回的是绑定着的会话；Codex 不报来源，没有来源的
  // 开始照旧挪钟，所以来源只是容忍。
  R(
    "completion quiet: resumed start",
    REVIEW,
    BOTH,
    ["bound"],
    "session-start",
    [],
    ["startSource"],
  ),
  R("prompts after landing", PROMPTS, BOTH, ["bound"], "user-prompt-submit", [
    "promptDigest",
    "promptPermitIds",
  ]),
  // 推过几次（L07 GP3，1.4.12 E1a）：落地的会话里对得上推过那一句的提交。落地由绑定会话的记录证明，第 8 行只在窗口里
  // 跑的仍是它时成立（清空与换会话在前面的行），所以读的是绑定的会话。
  R(
    "nudges after landing",
    [`${GOV}result/target-session-prompts.ts`, `${OBS}window-delivery-facts.ts`],
    BOTH,
    ["bound"],
    "user-prompt-submit",
    ["promptDigest", "promptPermitIds"],
  ),
  R("managed evidence: stop", EVIDENCE, BOTH, ["bound"], "stop", [
    "lastAssistantMessageDigest",
    "turnId",
    "transcriptRef",
  ]),
  R("managed evidence: prompt", EVIDENCE, BOTH, ["bound"], "user-prompt-submit", [
    "promptDigest",
    "turnId",
    "transcriptRef",
  ]),
  // 每一条开始记录都按窗口根匹配，换进来的会话也是（`self` 加 `replace`，登记簿 H20 ⑪）。
  R("registration evidence", [`${CAP}endpoint/service.ts`], BOTH, ANY_STATE, "session-start"),
  R(
    "session ended",
    [...FACTS, `${OBS}window-switched-records.ts`, STATUS],
    BOTH,
    ANY_STATE,
    "session-end",
  ),
  R("clear and switch links: start", [...LINK, CHOICE_RULE], CLAUDE, ANY_STATE, "session-start", [
    "startSource",
    "hostProcessId",
  ]),
  R("clear and switch links: end", LINK, CLAUDE, ANY_STATE, "session-end", [
    "endReason",
    "hostProcessId",
  ]),
  // 绑定会话最近的一条记录是不是清空的结束。
  R(
    "clear and switch links: latest record",
    [`${OBS}cleared-session-link.ts`],
    CLAUDE,
    ["bound"],
    "any",
  ),
  R("runtime identity", [...FACTS, STATUS], BOTH, ANY_STATE, "session-start", [
    "artifactManifestDigest",
    "artifactVersion",
  ]),
  R("conversed", FACTS, BOTH, ["bound"], "user-prompt-submit"),
  // 登记与换绑的结果只在新会话是新起的进程时列出启动取值（1.4.12 E3b）：读要登记的那个会话（这时还没绑定）的开始
  // 记录有没有一条起进程的；Codex 不报来源，没有来源算起进程。
  R("launch values at relaunch", FACTS, BOTH, ["unbound"], "session-start", [], ["startSource"]),
  R("host awaits the user", FACTS, CLAUDE, ["bound"], "notification", ["notificationType"]),
  // 沿清空接替链取记录：链上有绑定的会话，也有没被认下的前任与认下之前的接替（没有绑定的时段）。
  R("session choices: mode", CHOICES, CLAUDE, ["bound", "unbound"], "any", ["permissionMode"]),
  R("session choices: effort", CHOICES, CLAUDE, ["bound", "unbound"], "stop", ["effort"]),
  // status 报会话的模型与权限模式：最近一条带了它的记录（模型看开始与停止记录），没有就报 null。
  R("status session facts", [STATUS], BOTH, ["bound"], "any", [], ["model", "permissionMode"]),
  // 一轮结束时报告的模型（1.4.13 第 S 批，H19）：Claude Code 的 Stop 带它，观察器只为绑定的会话写停止记录。Codex 的
  // Stop 不带模型，那一侧由上面 `any` 那条容忍。
  R("status session facts: model at a turn's end", [STATUS], CLAUDE, ["bound"], "stop", ["model"]),
  // 父进程起过的每一个会话的开始记录，先取再按绑定筛。
  R(
    "caller window",
    ["src/entrypoints/wakeflow-caller-window.ts"],
    CLAUDE,
    ANY_STATE,
    "session-start",
    ["hostProcessId"],
  ),
  R("helper landing", HELPER, CLAUDE, ["bound"], "user-prompt-submit", [
    "promptDigest",
    "promptPermitIds",
  ]),
  R("helper session-start evidence", HELPER, CLAUDE, ANY_STATE, "session-start"),
  // 第二次 resume 只收养开始记录点名其进程的窗格（1.4.12 E3c，L03 D2）：续的是绑定的会话。
  R("helper resume adoption", [`${ASSETS}tmux.mjs`], CLAUDE, ["bound"], "session-start", [
    "hostProcessId",
  ]),
  R("helper rebind: start", [...REBIND, `${ASSETS}tmux.mjs`], CLAUDE, ANY_STATE, "session-start", [
    "startSource",
    "hostProcessId",
  ]),
  R("helper rebind: end", REBIND, CLAUDE, ANY_STATE, "session-end", ["endReason", "hostProcessId"]),
  R(
    "helper rebind: latest record",
    [`${ASSETS}shared/cleared-session.mjs`],
    CLAUDE,
    ["bound"],
    "any",
  ),
];

const CHOICES_GAP =
  "the observer writes prompt and stop records only for bound sessions, so what the user sets in a session after a clear and before it is adopted leaves no record; the rule then falls back to an earlier session's or the carried value, never looser than the configuration (register H20 point 2, docs/references/open-items.md)";

/**
 * 点名的例外：读的一方要、观察器写不出，而且是有意留着的。观察器写得出了，或 `stillRead` 跑一次读者说那一支已经不在了，
 * 测试失败，要求删掉这一条。
 */
const EXCEPTIONS: Readonly<Record<string, Readonly<{ why: string; stillRead?: () => boolean }>>> = {
  "completion evidence: turn-complete": {
    why: "no host sends turn-complete and the observer never writes it; the reader's branch and its schema vocabulary are kept on purpose (register J5, gate-log line 2908) and go at the next event-schema version",
    stillRead: () => {
      const at = parseUtcInstant("2026-12-05T10:00:00.000Z");
      const record = { recordId: "r", event: "turn-complete", promptDigest: null, recordedAt: at };
      return (
        deriveTargetCompletion([{ ...record, promptPermitIds: null, startSource: null }], at)
          .status === "confirmed"
      );
    },
  },
  "session choices: mode": { why: CHOICES_GAP },
  "session choices: effort": { why: CHOICES_GAP },
};

/** 扫描命中、却不读 hook 记录的模块。 */
const NOT_READERS: Readonly<Record<string, string>> = {
  "src/hosts/claude-code/claude-code-agent-text-profile.ts":
    "agent text naming the record kind in prose",
  "src/hosts/codex/codex-agent-text-profile.ts": "agent text naming the record kind in prose",
  "src/application/observation/observation-policy.ts":
    "imports only the store's retention constant",
  "src/capabilities/workspace/maintain-workspace.ts":
    "retires the store's abandoned stage files; the newest start's version comes through workspace-observation",
  "src/entrypoints/wakeflow-hook-workspaces.ts":
    "the observer's workspace lookup: takes the host id type from the record input and reads no record",
};

/** 写的一方：观察器、记录存储与宿主的观察 profile（读宿主输入，不读记录）。 */
const PRODUCERS = new Set([
  "src/kernel/hook-observations.ts",
  "src/entrypoints/wakeflow-hook-observer.ts",
  "src/hosts/claude-code/claude-code-hook-observation.ts",
  "src/hosts/codex/codex-hook-observation.ts",
]);

/** 读者模块里同名、却不是记录字段的访问（`接收者.字段`），与不是记录的事件名。 */
const NOT_RECORD_ACCESSES = new Set([
  "snapshot.model",
  "config.model",
  "options.promptDigest",
  "carried.permissionMode",
  "carried.effort",
  "observed.hostProcessId",
]);
const NOT_RECORD_EVENTS: Readonly<Record<string, readonly string[]>> = {
  // `claude stop <id>`：停后台作业的命令行子命令。
  [`${ASSETS}desktop.mjs`]: ["stop"],
  // 按文件名列记录用的事件词表，列全内核的事件名：接续规则要看绑定会话最近一条结束之后的每一种记录（上面
  // "helper rebind: latest record" 那条 `any` 读）；读的字段由开始与结束两条读认领。
  [`${ASSETS}shared/cleared-session-records.mjs`]: [
    "user-prompt-submit",
    "stop",
    "turn-complete",
    "notification",
  ],
};

// ---- 静态扫描 ---------------------------------------------------------------------------

const ENTRY =
  /\b(?:readHostHookObservations|readHostHookObservationsInterleaved|readHostHookObservationRecord|scanHostHookObservations|readWakeflowSessionRecords|hookNames|readHookRecord|latestHookRecord|landingRecord|sessionStartRecord|sessionStartNames|waitForNewSessionStart)\s*\(/u;
/** 导入内核的记录模块。 */
const KERNEL_RECORDS = /\bfrom\s+["'][^"']*\/hook-observations\.js["']/u;
/** 带着记录走的类型：内核的记录与按结构取它几项的视图（经参数收记录的模块靠它们认出来）。 */
const RECORD_TYPES =
  /\b(?:HostHookObservation|ClearedSessionRecordFacts|WindowSessionRecordFacts|WindowSessionChoiceRecord|CallerStartRecord|HookLandingRecord|SessionLandingRecord|PromptLandingRecord|SessionRecordView|TargetSessionPromptRecord)\b/u;
const HOOK_ONLY: readonly Field[] = [
  "startSource",
  "endReason",
  "hostProcessId",
  "promptPermitIds",
  "promptCharacters",
  "lastAssistantMessageDigest",
  "transcriptRef",
  "notificationType",
];
const DISTINCT_EVENT = /["'`](?:session-start|user-prompt-submit|session-end|turn-complete)["'`]/u;

function sourceFiles(directory: string, out: string[] = []): string[] {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "generated") sourceFiles(absolute, out);
    } else if (/\.(?:ts|mjs)$/u.test(entry.name) && !entry.name.endsWith(".d.ts"))
      out.push(absolute);
  }
  return out;
}

/** 去掉注释：查的是代码，不是解释它的文字。 */
function codeOf(file: string): string {
  return readFileSync(path.join(process.cwd(), file), "utf8")
    .replace(/\/\*[\s\S]*?\*\//gu, "")
    .replace(/(^|[^:"'`\\])\/\/[^\n]*/gu, "$1");
}

/** 一棵目录下的源文件，相对仓库根。 */
function relativeFiles(directory: string): readonly string[] {
  return sourceFiles(directory).map((file) =>
    path.relative(process.cwd(), file).split(path.sep).join("/"),
  );
}

/** 模块代码里对记录字段的访问（不认同名的非记录访问）。 */
function fieldsRead(code: string): ReadonlySet<Field> {
  const found = new Set<Field>();
  for (const match of code.matchAll(/([\w$]+|\)|\])\??\.([A-Za-z]+)\b/gu)) {
    const field = FIELDS.find((name) => name === match[2]);
    if (field !== undefined && !NOT_RECORD_ACCESSES.has(`${match[1]}.${field}`)) found.add(field);
  }
  return found;
}

function eventsNamed(code: string): ReadonlySet<string> {
  return new Set(
    HOST_HOOK_EVENTS.filter((event) => new RegExp(`["'\`]${event}["'\`]`, "u").test(code)),
  );
}

test("观察器写得出每一条规则读的记录：按宿主与绑定状态，每个（事件，字段）组合都在运行观察器收集到的集合里；例外点名且仍然需要", async (t) => {
  const written = await writerSet(t);
  // 驱动本身的自检：绑定门真的分开了两种状态（没有绑定的会话不写 Stop）。
  ok(
    written.has("claude-code bound stop record") && !written.has("claude-code unbound stop record"),
  );
  const missing = new Map<string, string[]>();
  for (const read of READS) {
    for (const host of read.hosts) {
      for (const state of read.states) {
        for (const field of ["record", ...read.fields]) {
          const key = `${host} ${state} ${read.event} ${field}`;
          if (!written.has(key)) missing.set(read.rule, [...(missing.get(read.rule) ?? []), key]);
        }
      }
    }
  }
  deepEqual(
    [...missing].filter(([rule]) => EXCEPTIONS[rule] === undefined),
    [],
    "a rule reads a record the observer cannot write",
  );
  deepEqual(
    Object.entries(EXCEPTIONS)
      .filter(([rule, exception]) => !missing.has(rule) || exception.stillRead?.() === false)
      .map(([rule]) => rule),
    [],
    "an exception is no longer needed: remove it",
  );
});

test("每个读 hook 记录的模块都在读表里，表认领它在代码里碰到的每个记录字段与事件名，表里的字段在代码里都还读着", () => {
  const discovered = relativeFiles(path.join(process.cwd(), "src")).filter((file) => {
    if (PRODUCERS.has(file)) return false;
    const code = codeOf(file);
    const hookOnly = [...fieldsRead(code)].some((field) => HOOK_ONLY.includes(field));
    return (
      ENTRY.test(code) ||
      KERNEL_RECORDS.test(code) ||
      RECORD_TYPES.test(code) ||
      hookOnly ||
      DISTINCT_EVENT.test(code)
    );
  });
  const declared = new Set([...READS.flatMap((read) => read.modules), ...Object.keys(NOT_READERS)]);
  deepEqual(
    discovered.filter((file) => !declared.has(file)),
    [],
    "a module reads hook records outside the table",
  );
  deepEqual(
    [...declared].filter((file) => !discovered.includes(file)),
    [],
    "the table names a module that reads nothing",
  );
  const unclaimed: string[] = [];
  for (const file of new Set(READS.flatMap((read) => read.modules))) {
    const reads = READS.filter((read) => read.modules.includes(file));
    const code = codeOf(file);
    for (const field of fieldsRead(code)) {
      if (!reads.some((read) => [...read.fields, ...read.tolerates].includes(field)))
        unclaimed.push(`${file} reads ${field}`);
    }
    for (const event of eventsNamed(code)) {
      const noted = NOT_RECORD_EVENTS[file]?.includes(event) === true;
      if (!noted && !reads.some((read) => read.event === event))
        unclaimed.push(`${file} names ${event}`);
    }
  }
  deepEqual(unclaimed, [], "a reader touches a field or event no read declares");
  const stale = READS.flatMap((read) =>
    [...read.fields, ...read.tolerates]
      .filter((field) => !read.modules.some((file) => fieldsRead(codeOf(file)).has(field)))
      .map((field) => `${read.rule}: ${field}`),
  );
  deepEqual(stale, [], "a read declares a field none of its modules reads");
});

/** 转成经观察器的夹具；第一个是经观察器写与故意手写的唯一入口。 */
const OBSERVED_FIXTURES = [
  "tests/support/observed-hook-record.ts",
  "tests/capabilities/observation/window-judgment-workspace.fixture.ts",
  "tests/governance/delivery/delivery-workspace.fixture.ts",
  "tests/governance/review/controller-implementation-review-decision-service.fixture.ts",
];

/**
 * 还没转的：`tests/kernel/`（记录存储自己的测试，写的就是被测的东西）之外、不用上面夹具的测试文件里直接调内核写函数
 * 的处数。只许减：转掉一处就把这个数一起降下来；钉成恰好相等而不是"不超过"，没降的空额会被下一处新的直接写悄悄占掉。
 */
const KERNEL_WRITES_NOT_CONVERTED = 18;

/** 一次调用的顶层实参：从开括号起按括号与字符串配对切开。 */
function callArguments(code: string, open: number): readonly string[] {
  const found: string[] = [];
  let depth = 0;
  let quote = "";
  let start = open + 1;
  for (let index = open; index < code.length; index += 1) {
    const char = code.charAt(index);
    if (quote !== "") {
      if (char === "\\") index += 1;
      else if (char === quote) quote = "";
    } else if (char === '"' || char === "'" || char === "`") quote = char;
    else if ("([{".includes(char)) depth += 1;
    else if (")]}".includes(char)) {
      depth -= 1;
      if (depth === 0) {
        found.push(code.slice(start, index));
        break;
      }
    } else if (char === "," && depth === 1) {
      found.push(code.slice(start, index));
      start = index + 1;
    }
  }
  return found.map((argument) => argument.trim()).filter((argument) => argument.length > 0);
}

test("经观察器的夹具与用它们的测试文件不直接调内核的写函数；不用它们的文件里直接调内核写函数的处数恰好是钉住的那个数；每处故意手写带一句原因", () => {
  const tests = relativeFiles(path.join(process.cwd(), "tests"));
  const importsOf = (file: string) =>
    [...codeOf(file).matchAll(/\bfrom\s+["'](\.{1,2}\/[^"']+)\.js["']/gu)].map((match) =>
      path.posix.join(path.posix.dirname(file), `${match[1]}.ts`),
    );
  const users = new Set(OBSERVED_FIXTURES);
  for (let grew = true; grew; ) {
    grew = false;
    for (const file of tests) {
      if (!users.has(file) && importsOf(file).some((imported) => users.has(imported))) {
        users.add(file);
        grew = true;
      }
    }
  }
  const [funnel] = OBSERVED_FIXTURES;
  const calls = (file: string, name: string) => [
    ...codeOf(file).matchAll(new RegExp(`\\b${name}\\s*\\(`, "gu")),
  ];
  deepEqual(
    [...users].filter(
      (file) => file !== funnel && calls(file, "writeHostHookObservation").length > 0,
    ),
    [],
    "a file that uses the observed fixtures writes a record through the kernel: go through the observer, or writeUnproducibleHookRecord with the reason",
  );
  const notConverted = tests
    .filter((file) => !users.has(file) && !file.startsWith("tests/kernel/"))
    .reduce((sum, file) => sum + calls(file, "writeHostHookObservation").length, 0);
  equal(
    notConverted,
    KERNEL_WRITES_NOT_CONVERTED,
    "direct kernel writes in files that do not use the observed fixtures",
  );
  const unexplained = tests
    .filter((file) => file !== funnel)
    .flatMap((file) =>
      calls(file, "writeUnproducibleHookRecord")
        .filter((match) => {
          const why = callArguments(codeOf(file), (match.index ?? 0) + match[0].length - 1)[2];
          return (
            why === undefined || !/^"(?:[^"\\]|\\.)*"$/u.test(why) || why.slice(1, -1).trim() === ""
          );
        })
        .map((match) => `${file} at offset ${match.index}`),
    );
  deepEqual(
    unexplained,
    [],
    "a writeUnproducibleHookRecord call without a non-blank reason literal",
  );
});
