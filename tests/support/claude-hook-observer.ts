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
