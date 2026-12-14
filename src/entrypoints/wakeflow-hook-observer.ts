import { readFile } from "node:fs/promises";
import nodePath from "node:path";

import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
  WAKEFLOW_HOOK_STDIN_MAXIMUM_BYTES,
  WAKEFLOW_WRITE_GUARD_MARKER,
} from "../contracts/vocabulary/wakeflow-hook-protocol.js";
import { computeSha256Digest, type Sha256Digest } from "../foundation/crypto/sha256.js";
import { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../foundation/text/utf8.js";
import { parseUtcInstant } from "../foundation/time/utc-instant.js";
import {
  createHostHookObservation,
  type HostHookEvent,
  type HostHookObservationInput,
  type HostHookObservationProfile,
  writeHostHookObservation,
} from "../kernel/hook-observations.js";
import { createIncidentId, recordIncident } from "../kernel/incident.js";
import {
  computePromptDigest,
  countPromptCharacters,
  extractPromptPermitIds,
} from "../kernel/prompt-digest.js";
import {
  parseWakeflowArtifactManifestIdentity,
  type WakeflowArtifactManifestIdentity,
} from "../kernel/wakeflow-artifact-identity.js";
import {
  type HookHostId,
  type HookSubject,
  isRecord,
  matchingWorkspaces,
  parseHookStdinObject,
  resolveSubject,
  sessionBoundWindowIds,
} from "./wakeflow-hook-workspaces.js";
import { runWakeflowWriteGuardProcess } from "./wakeflow-hook-write-guard.js";

/**
 * Wakeflow Entrypoint / Hook Observer：两宿主生命周期 hook 的观察脚本（gate-log §13.97 D1–D4）。
 *
 * 宿主在 `SessionStart`、`UserPromptSubmit`、`Stop`、`SessionEnd`（Claude Code 还有 `Notification`，
 * open-items A7，§13.167）时按插件级 hook 配置启动本入口：
 * stdin 是宿主的 hook JSON，argv 只带固定标记与 `--host <宿主>`，`--host` 必须是 launcher 交来的宿主
 * profile 的宿主（不是即 host-unknown），字段映射在两宿主间完全同形。两宿主之间的两处差别——prompt 的宿主外壳与
 * 已绑定会话的窗口状态投影——由 profile 给出（`src/hosts/<host>/<host>-hook-observation.ts`，主题 C 批 K2），本入口
 * 没有按宿主的分支。工作区按声明拓扑定位（D2）：锚点是会话 cwd
 * （cwd 已删除时用 `CLAUDE_PROJECT_DIR`）与 worktree 指针指向的主仓库；候选根是锚点及其至多 8 级
 * 祖先里含 `wakeflow.config.json` 的目录，加上祖先的直接子目录里含它的目录；每个候选只结构化读取
 * `topology.repositories[].path` 与 `topology.supportSurfaces[].path`，realpath(cwd) 等于或位于根、
 * 支持面、仓库之下，或位于主仓库为声明仓库的检出之下即匹配。会话的起止（`session-start` 与 `session-end`）
 * 写进每个匹配的工作区，其余事件只写进绑定目录已持有该 `session_id` 句柄的工作区。结束也照写没有绑定的会话
 * （1.4.11 的整版评审 M1）：被 `/resume` 换进窗口的会话没有绑定，它结束了、它在里面又 `/clear` 过，只有它自己的
 * 结束记录说得出（open-items L37）；记录只有元数据，与开始记录同一种。记录只经内核 `writeHostHookObservation`
 * 写入（D3）：只有 `session_id`、`cwd`、`hook_event_name` 是必填，不合内核合同即 `stdin-invalid`；
 * 可选字段（turn 标识、transcript 路径、消息正文、权限模式与会话标题、结束原因与宿主进程号）不合合同时只把
 * 该字段降级为 null，会话事实照写。宿主进程号是本进程的父进程号（hook 以 exec 形式启动，父进程就是宿主），
 * 只记在 session-start 与 session-end 上：`/clear` 前后的两个会话由它连起来（open-items Y22）。
 * 进程永远退出 0、stdout 为空、stderr 只在异常时打一行固定代码，不含路径、句柄与提示正文（D4）；
 * 进程级守卫经 `registerProcessGuards` 只登记一次，一次故障恰好一行。闭包限于 foundation、contracts 的
 * 词汇与 kernel（启动协议的字面量在 `contracts/vocabulary/wakeflow-hook-protocol.ts`，与两宿主的 hook 片段
 * 共用；加上同目录的两个 hook 模块，它们守同一条闭包规则；launcher 另外只加载本宿主的 profile 模块）：
 * 不加载配置校验器，非 Wakeflow 会话必须静默且便宜。工作区定位与绑定读取在 `wakeflow-hook-workspaces.ts`，
 * 与写守卫共用。
 *
 * 同一个脚本还有第二种调用（ADR-0020 的 2026-11-16 补充）：argv 以写守卫的标记开头时，进程入口把这一次
 * `PreToolUse` 交给 `wakeflow-hook-write-guard.ts`——它不写观察记录，拒绝时由它向 stdout 写一行决定。
 * "stdout 为空"说的是观察这一种调用；本文件自己从不写 stdout。
 *
 * 记录的语义边界：被打断或 API 失败的回合没有 `stop` 记录，消费者把缺席当 pending；Codex 的
 * `session-end` 最迟滞后 30 分钟，不是活性信号；同一处理器被注册两次会得到两条时间不同的记录，
 * 消费者取首条匹配。
 */

/** 纯函数入口的闭集：`internal` 是预期之外的内部故障，与写入失败区分开（D4）。 */
export type HookObserverCode =
  | "argv-invalid"
  | "host-unknown"
  | "stdin-too-large"
  | "stdin-invalid"
  | "event-unknown"
  | "write-failed"
  | "internal";

/**
 * stderr 上的完整代码词汇表（D4、D10）：纯函数入口的闭集，加上只有制品 launcher 会打的
 * `launcher`（动态 import 失败或入口缺 `main`）与 `node-version`（Node 不在 contracts 声明的引擎范围内，
 * 观察器根本没被 import，A6）。进程级守卫（未捕获异常、未处理拒绝）打的是
 * 闭集里的 `internal`，与纯函数入口的内部故障同一个代码——用户与验证门看到的是这一个词汇表。
 */
export type HookObserverStderrCode = HookObserverCode | "launcher" | "node-version";

export interface HookObserverInput {
  /** 本宿主在观察器里的差别；launcher 从 `src/hosts/<host>/<host>-hook-observation.ts` 交来，测试可换投影。 */
  readonly profile: Readonly<HostHookObservationProfile>;
  readonly argv: readonly string[];
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly stdin: Uint8Array | string;
  readonly clock?: () => Date;
  /** 观察脚本所属制品的 manifest 摘要；launcher 在进程入口算一次，测试可注入（§13.127）。 */
  readonly artifactManifestDigest?: Sha256Digest | null;
  /** 观察脚本所属制品的 manifest `version`；与摘要同源同时读出，测试可注入（1.2 计划 §3.6 C6）。 */
  readonly artifactVersion?: string | null;
  /**
   * 观察器进程的父进程号（open-items Y22）：宿主按 exec 形式启动 hook，它就是宿主进程。进程入口取
   * `process.ppid`，测试可注入；只记在 session-start 与 session-end 上。
   */
  readonly hostProcessId?: number | null;
}

export interface HookObserverWrittenRecord {
  readonly workspaceRoot: string;
  readonly recordId: string;
  readonly disposition: "created" | "current";
}

export interface HookObserverOutcome {
  readonly code: HookObserverCode | null;
  readonly written: readonly Readonly<HookObserverWrittenRecord>[];
}

type HostId = HookHostId;
type Parsed<T> = Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; code: HookObserverCode }>;

interface HookPayload {
  readonly sessionId: string;
  readonly cwd: string;
  /** 宿主事件名映射到内核事件；未知事件为 null。 */
  readonly event: HostHookEvent | null;
  readonly transcriptPath: string | null;
  readonly prompt: string | null;
  readonly lastAssistantMessage: string | null;
  readonly turnId: string | null;
  /** Claude Code `Notification` 的 `notification_type`；只记类型，消息文本从不进入记录（A7）。 */
  readonly notificationType: string | null;
  /** 通用输入字段 `permission_mode`（open-items X8）；不是每个事件都带。 */
  readonly permissionMode: string | null;
  /** `model`：SessionStart（X28）与 Stop（1.4.13，H19）带的当前模型标识，可缺省。 */
  readonly model: string | null;
  /** `source`：SessionStart 的来源（startup、resume、clear、compact、fork），可缺省（B14）。 */
  readonly startSource: string | null;
  /** `reason`：SessionEnd 的原因（clear、logout、prompt_input_exit、other），可缺省（Y22）。 */
  readonly endReason: string | null;
  /** `effort.level`：Stop（与工具时刻）输入带的推理强度，可缺省（1.4.11，H18）。 */
  readonly effort: string | null;
}

const HOST_EVENTS: ReadonlyMap<string, HostHookEvent> = new Map<string, HostHookEvent>([
  ["SessionStart", "session-start"],
  ["UserPromptSubmit", "user-prompt-submit"],
  ["Stop", "stop"],
  ["SessionEnd", "session-end"],
  ["Notification", "notification"],
]);

function optionalString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

/** 宿主输入的 `effort` 是一个对象，强度在它的 `level` 里（`{"level":"high"}`）；别的形状读成 null。 */
function effortLevel(value: unknown): string | null {
  return isRecord(value) ? optionalString(value.level) : null;
}

function failure(code: HookObserverCode): Parsed<never> {
  return Object.freeze({ ok: false as const, code });
}

function success<T>(value: T): Parsed<T> {
  return Object.freeze({ ok: true as const, value });
}

// ---- argv 与 stdin ------------------------------------------------------------

/**
 * argv 固定为 `<标记> --host <宿主>`；缺标记或形状不对是 argv-invalid。宿主必须是 profile 的宿主：不识别的取值与
 * 别的宿主都是 host-unknown（hook 片段的字节按宿主固定，Codex 按定义哈希信任它，所以 argv 不变）。
 */
function parseHost(argv: unknown, profile: Readonly<HostHookObservationProfile>): Parsed<HostId> {
  if (!Array.isArray(argv) || argv.length !== 3) return failure("argv-invalid");
  const [marker, argument, host] = argv as readonly unknown[];
  if (marker !== WAKEFLOW_HOOK_OBSERVER_MARKER || argument !== WAKEFLOW_HOOK_HOST_ARGUMENT) {
    return failure("argv-invalid");
  }
  return host === profile.hostId ? success(profile.hostId) : failure("host-unknown");
}

/** stdin 是一个宿主 hook JSON 对象；超限先于解析判定，缺公共字段即 stdin-invalid。 */
function parsePayload(stdin: unknown): Parsed<HookPayload> {
  const parsed = parseHookStdinObject(stdin, WAKEFLOW_HOOK_STDIN_MAXIMUM_BYTES);
  if (!parsed.ok) return failure(parsed.code);
  const object = parsed.value;
  const sessionId = object.session_id;
  const cwd = object.cwd;
  const eventName = object.hook_event_name;
  if (
    typeof sessionId !== "string" ||
    sessionId.length === 0 ||
    typeof cwd !== "string" ||
    !nodePath.isAbsolute(cwd) ||
    typeof eventName !== "string"
  ) {
    return failure("stdin-invalid");
  }
  // 宿主带的 `session_title` 不读（1.4.11，open-items L35）：标题是使用者的选择，记下它没有读者。
  return success(
    Object.freeze({
      sessionId,
      cwd,
      event: HOST_EVENTS.get(eventName) ?? null,
      transcriptPath: optionalString(object.transcript_path),
      prompt: optionalString(object.prompt),
      lastAssistantMessage: optionalString(object.last_assistant_message),
      turnId: optionalString(object.turn_id) ?? optionalString(object.prompt_id),
      notificationType: optionalString(object.notification_type),
      permissionMode: optionalString(object.permission_mode),
      model: optionalString(object.model),
      startSource: optionalString(object.source),
      endReason: optionalString(object.reason),
      effort: effortLevel(object.effort),
    }),
  );
}

// ---- 记录映射（D3）--------------------------------------------------------------

function textDigest(text: string | null): Sha256Digest | null {
  if (text === null) return null;
  try {
    return computeSha256Digest(encodeUtf8(text, "$text"), "$text");
  } catch {
    return null;
  }
}

interface PromptFacts {
  readonly promptDigest: Sha256Digest | null;
  readonly promptPermitIds: readonly string[] | null;
  readonly promptCharacters: number | null;
}

const NO_PROMPT_FACTS: Readonly<PromptFacts> = Object.freeze({
  promptDigest: null,
  promptPermitIds: null,
  promptCharacters: null,
});

/**
 * 一条提交的 prompt 留下的三件事实（ADR-0027 决定 2）：解包后的摘要、摘要所覆盖文本的字符数，与
 * 许可身份行里的标识。身份与摘要各算各的：摘要算不出（文本过长）时身份照样记，宿主改了文本、摘要
 * 对不上时，身份就是认出这条许可的依据。宿主送进来时加的外壳先由宿主 profile 剥掉。
 */
function promptFacts(
  profile: Readonly<HostHookObservationProfile>,
  prompt: string | null,
): Readonly<PromptFacts> {
  if (prompt === null) return NO_PROMPT_FACTS;
  let text: string;
  try {
    text = profile.unwrapPrompt(prompt);
  } catch {
    return NO_PROMPT_FACTS;
  }
  // 三样各自取（H35）：文本里有落单的代理项时只有摘要算不出，身份行与字符数照样有（计数不抛）。
  const promptPermitIds = extractPromptPermitIds(text);
  const promptCharacters = countPromptCharacters(text);
  let promptDigest: PromptFacts["promptDigest"];
  try {
    promptDigest = computePromptDigest(text);
  } catch {
    promptDigest = null;
  }
  return Object.freeze({ promptDigest, promptPermitIds, promptCharacters });
}

/** 必填字段（宿主、事件、会话、cwd）与时间按内核合同核对：任何一个不合合同即 stdin-invalid。 */
function requiredInput(
  hostId: HostId,
  payload: HookPayload,
  event: HostHookEvent,
  clock: () => Date,
): Readonly<HostHookObservationInput> | null {
  try {
    const input: Readonly<HostHookObservationInput> = Object.freeze({
      hostId,
      event,
      sessionId: payload.sessionId,
      cwd: payload.cwd,
      recordedAt: parseUtcInstant(clock().toISOString(), "$recordedAt"),
      turnId: null,
      promptDigest: null,
      lastAssistantMessageDigest: null,
      transcriptRef: null,
    });
    createHostHookObservation(input);
    return input;
  } catch {
    return null;
  }
}

/**
 * 可选字段逐个问内核：合同文法（标识符模式、文本长度与控制字符）只住在内核，这里不复制它。
 * 内核拒绝的字段降级为 null 而不丢整条记录——宿主给出的 turn 标识或 transcript 路径不合文法时，
 * 会话事实本身仍是证据。
 */
type OptionalField =
  | "turnId"
  | "transcriptRef"
  | "notificationType"
  | "permissionMode"
  | "model"
  | "startSource"
  | "endReason"
  | "effort";

/** 父进程号同样问内核：不是正整数（取不到时 Node 给 0 之类）只把它降级为 null。 */
function degradeHostProcessId(
  required: Readonly<HostHookObservationInput>,
  value: number | null | undefined,
): number | null {
  if (value === null || value === undefined) return null;
  try {
    createHostHookObservation({ ...required, hostProcessId: value });
    return value;
  } catch {
    return null;
  }
}

function degradeToKernel(
  required: Readonly<HostHookObservationInput>,
  field: OptionalField,
  value: string | null,
): string | null {
  if (value === null) return null;
  try {
    createHostHookObservation(withOptionalField(required, field, value));
    return value;
  } catch {
    return null;
  }
}

function withOptionalField(
  required: Readonly<HostHookObservationInput>,
  field: OptionalField,
  value: string,
): Readonly<HostHookObservationInput> {
  switch (field) {
    case "turnId":
      return { ...required, turnId: value };
    case "transcriptRef":
      return { ...required, transcriptRef: value };
    case "permissionMode":
      return { ...required, permissionMode: value };
    case "model":
      return { ...required, model: value };
    case "startSource":
      return { ...required, startSource: value };
    case "endReason":
      return { ...required, endReason: value };
    case "effort":
      return { ...required, effort: value };
    default:
      return { ...required, notificationType: value };
  }
}

/** 必填字段不合合同即 null（stdin-invalid）；可选字段各自降级；写入阶段只剩 I/O 失败。 */
function recordInput(
  profile: Readonly<HostHookObservationProfile>,
  payload: HookPayload,
  event: HostHookEvent,
  clock: () => Date,
  artifactManifestDigest: Sha256Digest | null | undefined,
  artifactVersion: string | null | undefined,
  hostProcessId: number | null | undefined,
): Readonly<HostHookObservationInput> | null {
  const required = requiredInput(profile.hostId, payload, event, clock);
  if (required === null) return null;
  const sessionBoundary = event === "session-start" || event === "session-end";
  return Object.freeze({
    ...required,
    artifactManifestDigest: artifactManifestDigest ?? null,
    artifactVersion: artifactVersion ?? null,
    turnId: degradeToKernel(required, "turnId", payload.turnId),
    ...(event === "user-prompt-submit" ? promptFacts(profile, payload.prompt) : NO_PROMPT_FACTS),
    lastAssistantMessageDigest: event === "stop" ? textDigest(payload.lastAssistantMessage) : null,
    transcriptRef: degradeToKernel(required, "transcriptRef", payload.transcriptPath),
    notificationType:
      event === "notification"
        ? degradeToKernel(required, "notificationType", payload.notificationType)
        : null,
    // 模式是会话事实，按宿主交回的原样降级；不带它的宿主（Codex）与事件自然是 null。
    permissionMode: degradeToKernel(required, "permissionMode", payload.permissionMode),
    // 模型记在会话启动（X28）与一轮结束时（1.4.13 第 S 批，H19：Stop 只为已绑定的会话写），同一套内核标签文法；
    // 别的事件即使带了同名字段也不记。
    model:
      event === "session-start" || event === "stop"
        ? degradeToKernel(required, "model", payload.model)
        : null,
    // 启动来源只属于 SessionStart：它决定这条记录算不算一次运行时的重新装载（B14）。
    startSource:
      event === "session-start"
        ? degradeToKernel(required, "startSource", payload.startSource)
        : null,
    // 结束原因只属于 SessionEnd：`clear` 说明会话在同一个进程里换成了新的标识（Y22）。
    endReason:
      event === "session-end" ? degradeToKernel(required, "endReason", payload.endReason) : null,
    // 宿主进程号把同一个进程里前后的会话连起来（Y22）：只在会话的起止上记。
    hostProcessId: sessionBoundary ? degradeHostProcessId(required, hostProcessId) : null,
    // 推理强度只在一轮结束时记（H18）：重启与重开时判断会话最后的强度是不是使用者改的。
    effort: event === "stop" ? degradeToKernel(required, "effort", payload.effort) : null,
  });
}

// ---- 写入 ---------------------------------------------------------------------

type WriteOutcome =
  | Readonly<{ written: Readonly<HookObserverWrittenRecord> }>
  | Readonly<{ failure: unknown }>;

async function writeObservation(
  root: string,
  input: Readonly<HostHookObservationInput>,
): Promise<WriteOutcome> {
  let directory: RootedDirectory | null = null;
  try {
    directory = await RootedDirectory.open(root, "$workspaceRoot");
    const receipt = await writeHostHookObservation(directory, input);
    return Object.freeze({
      written: Object.freeze({
        workspaceRoot: root,
        recordId: receipt.record.recordId,
        disposition: receipt.disposition,
      }),
    });
  } catch (error: unknown) {
    return Object.freeze({ failure: error });
  } finally {
    if (directory !== null) {
      try {
        await directory.close();
      } catch {
        // 记录已写成或已失败；根句柄关闭失败不改变结果。
      }
    }
  }
}

function outcome(
  code: HookObserverCode | null,
  written: readonly Readonly<HookObserverWrittenRecord>[],
): HookObserverOutcome {
  return Object.freeze({ code, written: Object.freeze([...written]) });
}

// ---- 窗口状态投影（ADR-0023） -------------------------------------------------------

/**
 * 记录之外唯一允许的宿主写效果：已绑定会话的一次事件之后，交给宿主 profile 投影窗口状态（Claude Code 写 tmux
 * 窗口选项，桌面会话与 Codex 什么也不做）。只是 UI 投影，不是状态权威；投影抛错同样静默，记录已经写下。
 */
function projectWindowState(
  input: HookObserverInput,
  event: HostHookEvent,
  notificationType: string | null,
): void {
  const project = input.profile.projectWindowState;
  if (project === null) return;
  try {
    project(Object.freeze({ env: isRecord(input.env) ? input.env : {}, event, notificationType }));
  } catch {
    // UI 投影失败静默：落地与验收永不看它。
  }
}

function defaultClock(): Date {
  return new Date();
}

async function observe(
  input: HookObserverInput,
  written: Readonly<HookObserverWrittenRecord>[],
): Promise<HookObserverOutcome> {
  const host = parseHost(input.argv, input.profile);
  if (!host.ok) return outcome(host.code, written);
  const payload = parsePayload(input.stdin);
  if (!payload.ok) return outcome(payload.code, written);
  if (payload.value.event === null) return outcome("event-unknown", written);
  const clock = typeof input.clock === "function" ? input.clock : defaultClock;
  const record = recordInput(
    input.profile,
    payload.value,
    payload.value.event,
    clock,
    input.artifactManifestDigest,
    input.artifactVersion,
    input.hostProcessId,
  );
  if (record === null) return outcome("stdin-invalid", written);
  const subject = await resolveSubject(payload.value.cwd, isRecord(input.env) ? input.env : {});
  if (subject === null) return outcome(null, written);
  const landing = await writeToMatchingWorkspaces(subject, host.value, record, written);
  // ADR-0023：只对已绑定会话投影窗口状态；记录写入的成败不受它影响。
  if (landing.bound) projectWindowState(input, record.event, payload.value.notificationType);
  return outcome(landing.failed ? "write-failed" : null, written);
}

/** 会话的起止写进每个匹配的工作区，其余事件只写已绑定的会话（L37）。 */
const UNBOUND_SESSION_EVENTS: ReadonlySet<HostHookObservationInput["event"]> = new Set([
  "session-start",
  "session-end",
]);

/** 写进每个匹配的工作区：会话的起止之外只写已绑定的会话；报是否有写失败、是否命中了绑定。 */
async function writeToMatchingWorkspaces(
  subject: HookSubject,
  hostId: HostId,
  record: Readonly<HostHookObservationInput>,
  written: Readonly<HookObserverWrittenRecord>[],
): Promise<{ readonly failed: boolean; readonly bound: boolean }> {
  let failed = false;
  let bound = false;
  for (const workspace of await matchingWorkspaces(subject)) {
    const binds = (await sessionBoundWindowIds(workspace, hostId, record.sessionId)).length > 0;
    if (!UNBOUND_SESSION_EVENTS.has(record.event) && !binds) continue;
    if (binds) bound = true;
    const result = await writeObservation(workspace, record);
    if ("failure" in result) {
      failed = true;
      await recordWriteFailure(workspace, hostId, record.event, result.failure);
    } else {
      written.push(result.written);
    }
  }
  return { failed, bound };
}

/**
 * 写失败留一条事故记录（open-items G8，§13.166）：工作区已初始化时才写，失败静默；verify 的
 * host-hook-channel 门按宿主数这些记录，用户与 Controller 才看得到"投递看起来发了却没有证据"的原因。
 */
async function recordWriteFailure(
  root: string,
  hostId: HostId,
  event: string,
  failure: unknown,
): Promise<void> {
  let directory: RootedDirectory | null = null;
  try {
    directory = await RootedDirectory.open(root, "$workspaceRoot");
    await recordIncident(directory, {
      incidentId: createIncidentId(),
      source: "hook-observer",
      hostId,
      event,
      error: failure,
    });
  } catch {
    // 事故记录是尽力而为。
  } finally {
    if (directory !== null) {
      try {
        await directory.close();
      } catch {
        // 根句柄关闭失败不改变结果。
      }
    }
  }
}

/**
 * 纯函数入口：从不触碰 `process.*`、从不抛出、从不写 stdout。一个工作区写失败只标记
 * `write-failed`，不影响其他工作区；没有匹配的工作区时 code 为 null 且不写。外层 catch 只兜
 * 预期之外的内部故障（例如调用方传进来的输入对象在取值时抛错），它发生在写之前也可能发生在
 * 写之中，所以报 `internal` 而不是冒充 `write-failed`——已经写成的记录仍在 `written` 里。
 */
export async function runWakeflowHookObserver(
  input: HookObserverInput,
): Promise<HookObserverOutcome> {
  const written: Readonly<HookObserverWrittenRecord>[] = [];
  try {
    return await observe(input, written);
  } catch {
    return outcome("internal", written);
  }
}

// ---- 进程入口（D4）--------------------------------------------------------------

/** stderr 上只出现 `HookObserverStderrCode` 里的词：类型让进程侧与导出的词汇表不会各说各话。 */
function writeStderrLine(code: HookObserverStderrCode): void {
  try {
    process.stderr.write(`wakeflow-hook-observer: ${code}\n`);
  } catch {
    // stderr 不可用时也不改变退出码。
  }
}

function internalGuard(): void {
  writeStderrLine("internal");
  process.exitCode = 0;
}

let processGuardsRegistered = false;

/**
 * 进程级守卫只有一条登记路径：未捕获异常与未处理拒绝各打一行固定代码、退出码钉在 0。模块级
 * 标志让 `main()` 与任何再次调用它的 launcher 都不会登记第二个守卫，一次进程级故障恰好一行。
 */
export function registerProcessGuards(): void {
  if (processGuardsRegistered) return;
  processGuardsRegistered = true;
  process.on("uncaughtException", internalGuard);
  process.on("unhandledRejection", internalGuard);
}

/** 读完整个 stdin；超限后继续消费但不再保留，超限本身由纯函数入口按字节数判定。 */
async function readStandardInput(): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of process.stdin as AsyncIterable<unknown>) {
    const bytes = chunk instanceof Uint8Array ? chunk : Buffer.from(String(chunk), "utf8");
    if (total <= WAKEFLOW_HOOK_STDIN_MAXIMUM_BYTES) chunks.push(bytes);
    total += bytes.byteLength;
  }
  return Buffer.concat(chunks);
}

/**
 * 观察脚本所属制品的身份（§13.127；版本轴 §3.6 C6）：制品根是 `lib/entrypoints/<本文件>` 的上两级，
 * 摘要与 `version` 从同一次读出的 manifest 字节解析；测试构建没有 manifest，读成 null。用 URL 相对
 * 解析而不引入 node:url，保持入口闭包不变（D1）。
 */
async function artifactIdentityOf(
  importMetaUrl: string,
): Promise<Readonly<WakeflowArtifactManifestIdentity> | null> {
  try {
    const bytes = await readFile(new URL("../../artifact-manifest.json", importMetaUrl));
    return parseWakeflowArtifactManifestIdentity(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

/**
 * 进程入口：只在 code 非 null 时向 stderr 打恰好一行固定代码，从不写 stdout，退出码保持 0。
 * 制品 launcher 只调用它，并交来本宿主的 profile；守卫在这里登记，launcher 自己不再登记。
 */
export async function main(profile: Readonly<HostHookObservationProfile>): Promise<void> {
  process.exitCode = 0;
  registerProcessGuards();
  try {
    const argv = process.argv.slice(2);
    const stdin = await readStandardInput();
    if (argv[0] === WAKEFLOW_WRITE_GUARD_MARKER) {
      // 同一个脚本的第二种调用：`PreToolUse` 上的写守卫。它不写观察记录，决定由它自己写到 stdout。
      await runWakeflowWriteGuardProcess(argv, process.env, stdin);
      process.exitCode = 0;
      return;
    }
    const artifact = await artifactIdentityOf(import.meta.url);
    const result = await runWakeflowHookObserver({
      profile,
      argv,
      env: process.env,
      stdin,
      artifactManifestDigest: artifact?.manifestDigest ?? null,
      artifactVersion: artifact?.version ?? null,
      hostProcessId: process.ppid,
    });
    if (result.code !== null) writeStderrLine(result.code);
  } catch {
    writeStderrLine("internal");
  }
  process.exitCode = 0;
}
