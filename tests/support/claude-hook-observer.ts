import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import {
  type HookObserverOutcome,
  runWakeflowHookObserver,
} from "../../src/entrypoints/wakeflow-hook-observer.js";
import type { Sha256Digest } from "../../src/foundation/crypto/sha256.js";
import { CLAUDE_CODE_HOOK_OBSERVATION } from "../../src/hosts/claude-code/claude-code-hook-observation.js";

/**
 * 经真实的 hook 观察器写 Claude Code 的记录（1.4.11 整版评审 M1）：测试喂宿主的 hook 输入，写不写、写进哪个工作区、
 * 带哪些键都由观察器自己决定——读记录的规则因此不会靠一条真实宿主上永远不写的手写记录通过。窗口状态投影换成什么也
 * 不做的桩（不起 tmux）。
 */

export interface ClaudeHookInput {
  readonly event: "SessionStart" | "SessionEnd" | "UserPromptSubmit" | "Stop";
  readonly sessionId: string;
  readonly cwd: string;
  /** 记录时刻（ISO 毫秒形）。 */
  readonly at: string;
  /** 宿主进程号：观察器只把它记在会话的起止上。 */
  readonly hostProcessId: number;
  /** SessionStart 的 `source`（startup、resume、clear、compact）。 */
  readonly source?: string;
  /** SessionEnd 的 `reason`（clear、prompt_input_exit……）。 */
  readonly reason?: string;
  readonly prompt?: string;
  readonly artifactManifestDigest?: Sha256Digest;
  readonly artifactVersion?: string;
}

/**
 * 一个会话启动、被 `/clear` 清空、同一个宿主进程以清空开始接着它的会话：三条记录都经观察器写下，时刻在 `hour`
 * 点（两位）那一小时里。每一条都必须恰好写下一条记录。`startedByClear`：这个会话本身是上一次清空接着开始的，
 * 它的开始记录已经写过，不再写启动记录（连着清空两次）。
 */
export async function clearClaudeSessionThroughObserver(input: {
  readonly cwd: string;
  readonly sessionId: string;
  readonly successorId: string;
  readonly hostProcessId: number;
  readonly hour: string;
  readonly startedByClear?: boolean;
}): Promise<void> {
  const day = "2026-12-05";
  const startup: Readonly<ClaudeHookInput> = {
    ...input,
    event: "SessionStart",
    at: `${day}T${input.hour}:00:00.000Z`,
    source: "startup",
  };
  const steps: readonly Readonly<ClaudeHookInput>[] = [
    ...(input.startedByClear === true ? [] : [startup]),
    { ...input, event: "SessionEnd", at: `${day}T${input.hour}:30:00.000Z`, reason: "clear" },
    {
      ...input,
      event: "SessionStart",
      sessionId: input.successorId,
      at: `${day}T${input.hour}:30:00.150Z`,
      source: "clear",
    },
  ];
  for (const step of steps) {
    const outcome = await observeClaudeHook(step);
    if (outcome.written.length !== 1) {
      throw new Error(`Expected the observer to write one ${step.event} record.`);
    }
  }
}

export function observeClaudeHook(input: Readonly<ClaudeHookInput>): Promise<HookObserverOutcome> {
  return runWakeflowHookObserver({
    profile: { ...CLAUDE_CODE_HOOK_OBSERVATION, projectWindowState: () => {} },
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, "claude-code"],
    env: {},
    stdin: JSON.stringify({
      session_id: input.sessionId,
      cwd: input.cwd,
      transcript_path: null,
      hook_event_name: input.event,
      ...(input.source === undefined ? {} : { source: input.source }),
      ...(input.reason === undefined ? {} : { reason: input.reason }),
      ...(input.prompt === undefined ? {} : { prompt: input.prompt }),
    }),
    clock: () => new Date(input.at),
    hostProcessId: input.hostProcessId,
    ...(input.artifactManifestDigest === undefined
      ? {}
      : { artifactManifestDigest: input.artifactManifestDigest }),
    ...(input.artifactVersion === undefined ? {} : { artifactVersion: input.artifactVersion }),
  });
}
