import { realpathSync } from "node:fs";

import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import {
  type HookObserverOutcome,
  runWakeflowHookObserver,
} from "../../src/entrypoints/wakeflow-hook-observer.js";
import type { Sha256Digest } from "../../src/foundation/crypto/sha256.js";
import type { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { CLAUDE_CODE_HOOK_OBSERVATION } from "../../src/hosts/claude-code/claude-code-hook-observation.js";
import { CODEX_HOOK_OBSERVATION } from "../../src/hosts/codex/codex-hook-observation.js";
import {
  type HostHookEvent,
  type HostHookObservation,
  type HostHookObservationInput,
  readHostHookObservationRecord,
  type WriteHostHookObservationReceipt,
  writeHostHookObservation,
} from "../../src/kernel/hook-observations.js";
import { renderPromptPermitIdLine } from "../../src/kernel/prompt-digest.js";

/**
 * hook 记录经真实的观察器写下（1.4.12 第 T0b 批，接替评审清单 RC-26）：夹具说"这个会话发生了这件事"，用宿主的 hook
 * 输入喂给 `runWakeflowHookObserver`，写不写、写进哪个工作区、带哪些键都由观察器决定。两道关：宿主在那个事件上不送的
 * 键或值（`HOST_PAYLOADS`，与产生性合同共用的一张表）先抛错；观察器在那个绑定状态、那个事件上不写的项，或写进了
 * 别处，再抛错。只有观察器算得出的项（提示的摘要、许可标识、字符数，最后一条回复的摘要）不收：给 `prompt` 或
 * `lastAssistantMessage` 的原文，由观察器去算。故意要一条观察器写不出的记录（伪造的、旧版本写的、宿主不发的）时经
 * `writeUnproducibleHookRecord`，带着原因。窗口状态投影换成什么也不做的桩（不起 tmux）。
 */

export type ObservedHookHost = "claude-code" | "codex";

const PERMIT = renderPromptPermitIdLine("target-delivery_11111111-1111-4111-8111-111111111111");

/**
 * 每个宿主每种 hook 事件交来的输入（`COMMON_KEYS` 之外）。这是宿主的事实，不是对输出的期望：照仓库记下的说法——内核
 * 字段注释、观察器测试与调研 L13（Codex 的 SessionEnd 原因总是 `other`、SessionStart 带 `model`；Codex 不报
 * `source`、权限模式与推理强度，o2 调研把 Codex 的 `resume` 标为没现场核实过；Claude Code 的 SessionStart 示例不带
 * 权限模式；Claude Code 2.1.346 做完的一轮的 Stop 带 `model`，1.4.13 host-facts 第 7 行）。值是一个例子；数组是宿主只会送的那几个值，第一个是产生性合同驱动用的。宿主的输入量出来不同时改这里，
 * 合同随之说出哪条读失去了写的一方，夹具随之拒绝那条记录。
 */
export const HOST_PAYLOADS: Readonly<
  Record<ObservedHookHost, Readonly<Record<string, Readonly<Record<string, unknown>>>>>
> = Object.freeze({
  "claude-code": {
    SessionStart: { source: ["startup", "resume", "clear", "compact"], model: "claude-opus-5" },
    UserPromptSubmit: { prompt: `Go on.\n${PERMIT}`, prompt_id: "p-1", permission_mode: "default" },
    Stop: {
      last_assistant_message: "Done.",
      prompt_id: "p-1",
      permission_mode: "default",
      effort: { level: "high" },
      model: "claude-opus-5",
      stop_hook_active: false,
    },
    Notification: { notification_type: "permission_prompt", message: "Allow?" },
    SessionEnd: { reason: "clear" },
  },
  codex: {
    SessionStart: { model: "gpt-5-codex" },
    UserPromptSubmit: { prompt: `Go on.\n${PERMIT}`, turn_id: "t-1" },
    Stop: { last_assistant_message: "Done.", turn_id: "t-1", stop_hook_active: false },
    SessionEnd: { reason: ["other"] },
  },
});

/** 每个宿主每种事件都带的键。 */
const COMMON_KEYS: readonly string[] = ["session_id", "cwd", "hook_event_name", "transcript_path"];

const PROFILES = Object.freeze({
  "claude-code": { ...CLAUDE_CODE_HOOK_OBSERVATION, projectWindowState: () => {} },
  codex: CODEX_HOOK_OBSERVATION,
});

export interface ObserverRun {
  readonly host: ObservedHookHost;
  /** 宿主交给 hook 的 stdin 对象，原样序列化；宿主在这个事件上不送的键或值抛错。 */
  readonly payload: Readonly<Record<string, unknown>>;
  /** 记录时刻（ISO 毫秒形）。 */
  readonly at: string;
  readonly hostProcessId?: number | null;
  readonly artifactManifestDigest?: Sha256Digest | null;
  readonly artifactVersion?: string | null;
}

/** 测试运行观察器的唯一入口（`claude-hook-observer.ts` 也经它）。 */
export function runObserver(run: Readonly<ObserverRun>): Promise<HookObserverOutcome> {
  const name = String(run.payload.hook_event_name);
  const sends = HOST_PAYLOADS[run.host][name];
  if (sends === undefined) throw new Error(`${run.host} sends no ${name} hook.`);
  for (const [key, value] of Object.entries(run.payload)) {
    if (COMMON_KEYS.includes(key) || value === undefined) continue;
    const allowed = sends[key];
    if (allowed === undefined || (Array.isArray(allowed) && !allowed.includes(value))) {
      throw new Error(
        `${run.host} does not send ${key} ${JSON.stringify(value)} on ${name}: a record no host produces. ` +
          "If a test needs it on purpose, write it with writeUnproducibleHookRecord and say why.",
      );
    }
  }
  return runWakeflowHookObserver({
    profile: PROFILES[run.host],
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, run.host],
    env: {},
    stdin: JSON.stringify(run.payload),
    clock: () => new Date(run.at),
    hostProcessId: run.hostProcessId ?? null,
    artifactManifestDigest: run.artifactManifestDigest ?? null,
    artifactVersion: run.artifactVersion ?? null,
  });
}

/** 内核事件名到宿主 hook 事件名；`turn-complete` 没有宿主事件，观察器从不写它。 */
const HOST_HOOK_EVENT_NAMES: Readonly<Record<HostHookEvent, string | null>> = Object.freeze({
  "session-start": "SessionStart",
  "user-prompt-submit": "UserPromptSubmit",
  stop: "Stop",
  "session-end": "SessionEnd",
  notification: "Notification",
  "turn-complete": null,
});

/** 一件宿主事件：内核记录里观察器照抄的项，加上它要自己去算的原文。 */
export interface ObservedHookInput {
  readonly hostId: ObservedHookHost;
  readonly event: HostHookEvent;
  readonly sessionId: string;
  readonly cwd: string;
  readonly at: string;
  readonly turnId?: string | null;
  readonly transcriptRef?: string | null;
  readonly notificationType?: string | null;
  readonly permissionMode?: string | null;
  readonly model?: string | null;
  readonly startSource?: string | null;
  readonly endReason?: string | null;
  readonly effort?: string | null;
  readonly hostProcessId?: number | null;
  readonly artifactManifestDigest?: Sha256Digest | null;
  readonly artifactVersion?: string | null;
  readonly prompt?: string;
  readonly lastAssistantMessage?: string;
}

/** 观察器照抄进记录的项：夹具给了的，记录里必须是同一个值。 */
const COPIED = Object.freeze([
  "turnId",
  "transcriptRef",
  "notificationType",
  "permissionMode",
  "model",
  "startSource",
  "endReason",
  "effort",
  "hostProcessId",
  "artifactManifestDigest",
  "artifactVersion",
] as const);

function payloadOf(input: Readonly<ObservedHookInput>): Readonly<Record<string, unknown>> {
  const name = HOST_HOOK_EVENT_NAMES[input.event];
  if (name === null) throw new Error(`No host sends ${input.event}; the observer never writes it.`);
  // 回合标识：Claude Code 送 `prompt_id`，Codex 送 `turn_id`；观察器两个都认。
  const turnKey =
    HOST_PAYLOADS[input.hostId][name]?.prompt_id === undefined ? "turn_id" : "prompt_id";
  const optional: Record<string, unknown> = {
    [turnKey]: input.turnId,
    transcript_path: input.transcriptRef,
    notification_type: input.notificationType,
    permission_mode: input.permissionMode,
    model: input.model,
    source: input.startSource,
    reason: input.endReason,
    effort: input.effort === undefined || input.effort === null ? null : { level: input.effort },
    prompt: input.prompt,
    last_assistant_message: input.lastAssistantMessage,
  };
  const present = Object.entries(optional).filter(
    ([, value]) => value !== undefined && value !== null,
  );
  return {
    session_id: input.sessionId,
    cwd: input.cwd,
    hook_event_name: name,
    ...Object.fromEntries(present),
  };
}

export interface ObservedHookRecord {
  readonly record: Readonly<HostHookObservation>;
  readonly disposition: "created" | "current";
}

/** 经观察器写一条记录进 `root`；宿主不送、观察器没写、写进了别处或丢了夹具要的项时抛错。 */
export async function writeObservedHookRecord(
  root: RootedDirectory,
  input: Readonly<ObservedHookInput>,
): Promise<ObservedHookRecord> {
  const outcome = await runObserver({
    host: input.hostId,
    payload: payloadOf(input),
    at: input.at,
    hostProcessId: input.hostProcessId ?? null,
    artifactManifestDigest: input.artifactManifestDigest ?? null,
    artifactVersion: input.artifactVersion ?? null,
  });
  const here = realpathSync(root.absolutePath);
  const written = outcome.written.filter((entry) => realpathSync(entry.workspaceRoot) === here);
  const entry = written[0];
  if (outcome.code !== null || written.length !== 1 || entry === undefined) {
    throw new Error(
      `The observer wrote no ${input.event} record for session ${input.sessionId} here ` +
        `(code ${outcome.code}): no host writes it in this state - is the session bound, is cwd inside the workspace?`,
    );
  }
  const read = await readHostHookObservationRecord(root, input.hostId, entry.recordId);
  if (read === null) throw new Error(`The observer's record ${entry.recordId} does not read back.`);
  for (const field of COPIED) {
    const wanted = input[field];
    if (wanted !== undefined && wanted !== null && read.record[field] !== wanted) {
      throw new Error(
        `The observer does not write ${field} on a ${input.event} record (it wrote ${String(read.record[field])}): ` +
          "a hand-written record no host produces. If a test needs it on purpose, write it with writeUnproducibleHookRecord and say why.",
      );
    }
  }
  return Object.freeze({ record: read.record, disposition: entry.disposition });
}

/**
 * 故意手写一条观察器写不出的记录（伪造的、旧版本写的、宿主不发的事件或键）：直接调内核的写函数，`why` 说出测试为什么
 * 要它。用了这些夹具的测试文件里不直接调内核的写函数，手写只经这里；产生性合同的第三个测试不数它，只要求每处的 `why` 是一句不空的字面量。
 */
export function writeUnproducibleHookRecord(
  root: RootedDirectory,
  input: Readonly<HostHookObservationInput>,
  why: string,
): Promise<Readonly<WriteHostHookObservationReceipt>> {
  if (why.trim().length === 0) throw new Error("Say why the test needs a record no host produces.");
  return writeHostHookObservation(root, input);
}
