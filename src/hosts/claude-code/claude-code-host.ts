import type { WakeflowHost } from "../../workspace/host/wakeflow-host.js";
import type { WakeflowHostAssets } from "../../workspace/host-runtime/wakeflow-host-assets.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
  CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME,
} from "./claude-code-desktop-asset.js";
import { CLAUDE_CODE_HOST_DATA } from "./claude-code-host-data.js";
import {
  CLAUDE_CODE_PRIVATE_ASSET_OPERATION_KINDS,
  claudeCodeMaintenanceCapability,
} from "./claude-code-maintenance-capability.js";
import {
  CLAUDE_CODE_STATUSLINE_ASSET_DIGEST,
  CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
} from "./claude-code-statusline-asset.js";
import {
  CLAUDE_CODE_LOCAL_SETTINGS_REF,
  CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
  claudeCodeStatuslineEntryIsWakeflows,
  claudeCodeStatuslineSettingsEntry,
} from "./claude-code-statusline-settings-operation.js";
import {
  CLAUDE_CODE_TMUX_ASSET_DIGEST,
  CLAUDE_CODE_TMUX_ASSET_FILE_NAME,
} from "./claude-code-tmux-asset.js";
import {
  claudeCodeWindowExecutionPlacement,
  renderClaudeCodeWindowLaunchInstructions,
  renderClaudeCodeWindowLaunchValues,
} from "./claude-code-window-launch-instructions.js";
import {
  claudeCodeDesktopWindowTransportPort,
  claudeCodeTmuxWindowTransportPort,
} from "./claude-code-window-transport-ports.js";

/**
 * Wakeflow Host / Claude Code：本宿主的值——数据加执行（ADR-0013 决定 C；ADR-0025）。
 *
 * tmux 与桌面会话两种传输并列一等，在这一个值里一起写：每种传输带自己的端口、已发布资产的期望与三条行为
 * 事实，共享代码经 `resolveWakeflowHostView` 按工作区配置取到其中一种，不认传输名。两种传输都从各自的窗口
 * 根启动会话、worktree 产品窗口的执行根是会话的 cwd、落地只由目标会话的 hook 记录证明。
 */

/** 状态栏资产与它在本地设置里的条目（§13.94 D6）：只有 tmux 传输发布它。 */
const CLAUDE_CODE_STATUSLINE_EXPECTATION = Object.freeze({
  fileName: CLAUDE_CODE_STATUSLINE_ASSET_FILE_NAME,
  digest: CLAUDE_CODE_STATUSLINE_ASSET_DIGEST,
  settings: Object.freeze({
    path: CLAUDE_CODE_LOCAL_SETTINGS_REF,
    key: CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
    expectedEntry: claudeCodeStatuslineSettingsEntry,
    ownsEntry: claudeCodeStatuslineEntryIsWakeflows,
  }),
});

/**
 * tmux 传输已发布资产的期望（F1；ADR-0025 D6，与维护发布的集合同源）：状态栏资产、它的设置条目与同目录的
 * tmux 助手（§13.117 D4）。
 */
const CLAUDE_CODE_TMUX_ASSETS: Readonly<WakeflowHostAssets> = Object.freeze({
  statusline: CLAUDE_CODE_STATUSLINE_EXPECTATION,
  companions: Object.freeze([
    Object.freeze({
      fileName: CLAUDE_CODE_TMUX_ASSET_FILE_NAME,
      digest: CLAUDE_CODE_TMUX_ASSET_DIGEST,
    }),
  ]),
});

/** 桌面传输已发布资产的期望：只有桌面助手，没有状态栏（桌面不渲染状态行）。 */
const CLAUDE_CODE_DESKTOP_ASSETS: Readonly<WakeflowHostAssets> = Object.freeze({
  statusline: null,
  companions: Object.freeze([
    Object.freeze({
      fileName: CLAUDE_CODE_DESKTOP_ASSET_FILE_NAME,
      digest: CLAUDE_CODE_DESKTOP_ASSET_DIGEST,
    }),
  ]),
});

/** 两种传输共同的行为事实：会话从窗口根启动，worktree 执行根取会话 cwd，落地只认 hook 记录。 */
const CLAUDE_CODE_SESSION_FACTS = Object.freeze({
  sessionRoot: "window-root" as const,
  worktreeExecutionRoot: "session-cwd" as const,
  landingEvidence: "session-hook" as const,
});

export const CLAUDE_CODE_HOST = Object.freeze({
  ...CLAUDE_CODE_HOST_DATA,
  transports: Object.freeze({
    tmux: Object.freeze({
      ...CLAUDE_CODE_HOST_DATA.transports.tmux,
      ...CLAUDE_CODE_SESSION_FACTS,
      port: claudeCodeTmuxWindowTransportPort,
      assets: CLAUDE_CODE_TMUX_ASSETS,
    }),
    desktop: Object.freeze({
      ...CLAUDE_CODE_HOST_DATA.transports.desktop,
      ...CLAUDE_CODE_SESSION_FACTS,
      port: claudeCodeDesktopWindowTransportPort,
      assets: CLAUDE_CODE_DESKTOP_ASSETS,
    }),
  }),
  renderLaunchInstructions: renderClaudeCodeWindowLaunchInstructions,
  // G14：握手时把这个窗口解析后的启动取值记进绑定；status 按字段比较本宿主窗口的启动取值。
  renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  executionPlacement: claudeCodeWindowExecutionPlacement,
  maintenance: Object.freeze({
    capability: claudeCodeMaintenanceCapability,
    privateAssetOperationKinds: CLAUDE_CODE_PRIVATE_ASSET_OPERATION_KINDS,
  }),
}) satisfies Readonly<WakeflowHost>;
