import type { WakeflowHostData } from "../../workspace/host/wakeflow-host.js";
import { claudeCodeWindowHostIdentityProfile } from "./claude-code-window-host-identity-profile.js";
import {
  CLAUDE_CODE_DEFAULT_WINDOW_TRANSPORT,
  type ClaudeCodeWindowTransport,
  claudeCodeDesktopWorkspaceHostResourceProfile,
  claudeCodeWorkspaceHostResourceProfile,
} from "./wakeflow-workspace-host-resource-profile.js";

/**
 * Wakeflow Host / Claude Code：本宿主值的数据部分（ADR-0025 D1）。
 *
 * 身份画像加两种窗口传输（tmux 与桌面会话，并列一等）的资源 profile，按传输键索引；配置
 * `hosts.claude-code.windowTransport` 选其一，缺省 tmux。只有纯数据：Codex 制品把它当作对端宿主携带
 * （构建器的准入对端模块），本宿主的执行部分在 `claude-code-host.ts`。
 */
export const CLAUDE_CODE_HOST_DATA = Object.freeze({
  hostId: "claude-code" as const,
  identityProfile: claudeCodeWindowHostIdentityProfile,
  defaultTransport: CLAUDE_CODE_DEFAULT_WINDOW_TRANSPORT,
  transports: Object.freeze({
    tmux: Object.freeze({ resourceProfile: claudeCodeWorkspaceHostResourceProfile }),
    desktop: Object.freeze({ resourceProfile: claudeCodeDesktopWorkspaceHostResourceProfile }),
  } satisfies Readonly<Record<ClaudeCodeWindowTransport, unknown>>),
}) satisfies Readonly<WakeflowHostData>;
