import type { WakeflowHost, WakeflowHostTransport } from "../../workspace/host/wakeflow-host.js";
import type { WakeflowHostAssets } from "../../workspace/host-runtime/wakeflow-host-assets.js";
import {
  CLAUDE_CODE_HOST_ASSETS,
  type ClaudeCodeHostAssetDescriptor,
} from "./claude-code-host-asset-operation.js";
import { CLAUDE_CODE_HOST_DATA } from "./claude-code-host-data.js";
import { claudeCodeMaintenanceCapability } from "./claude-code-maintenance-capability.js";
import {
  CLAUDE_CODE_LOCAL_SETTINGS_REF,
  CLAUDE_CODE_STATUSLINE_SETTINGS_KEY,
  claudeCodeStatuslineEntryIsWakeflows,
  claudeCodeStatuslineSettingsEntry,
} from "./claude-code-statusline-settings-operation.js";
import {
  claudeCodeWindowExecutionPlacement,
  renderClaudeCodeWindowLaunchInstructions,
  renderClaudeCodeWindowLaunchValues,
  resolveClaudeCodeWindowLaunchValues,
} from "./claude-code-window-launch-instructions.js";
import {
  claudeCodeDesktopWindowTransportPort,
  claudeCodeTmuxWindowTransportPort,
} from "./claude-code-window-transport-ports.js";

/**
 * Wakeflow Host / Claude Code：本宿主的值——数据加执行（ADR-0013 决定 C；ADR-0025）。
 *
 * tmux 与桌面会话两种传输并列一等，在这一个值里一起写：每种传输带自己的端口、已发布资产的期望与行为
 * 事实，共享代码经 `resolveWakeflowHostView` 按工作区配置取到其中一种，不认传输名。两种传输都从各自的窗口
 * 根启动会话、worktree 产品窗口的执行根是会话的 cwd、落地只由目标会话的 hook 记录证明。
 */

/** 一份已发布资产的期望只取宿主资产表里的文件名与字节摘要：维护发布的与核对的是同一份。 */
function publishedAsset(asset: Readonly<ClaudeCodeHostAssetDescriptor>) {
  return Object.freeze({ fileName: asset.fileName, digest: asset.digest });
}

/** 状态栏资产与它在本地设置里的条目（§13.94 D6）：只有 tmux 传输发布它。 */
const CLAUDE_CODE_STATUSLINE_EXPECTATION = Object.freeze({
  ...publishedAsset(CLAUDE_CODE_HOST_ASSETS.statusline),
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
  companions: Object.freeze([publishedAsset(CLAUDE_CODE_HOST_ASSETS.tmux)]),
});

/** 桌面传输已发布资产的期望：只有桌面助手，没有状态栏（桌面不渲染状态行）。 */
const CLAUDE_CODE_DESKTOP_ASSETS: Readonly<WakeflowHostAssets> = Object.freeze({
  statusline: null,
  companions: Object.freeze([publishedAsset(CLAUDE_CODE_HOST_ASSETS.desktop)]),
});

/** 两种传输共同的行为事实：会话从窗口根启动，worktree 执行根取会话 cwd，落地只认 hook 记录。 */
const CLAUDE_CODE_SESSION_FACTS = Object.freeze({
  sessionRoot: "window-root" as const,
  worktreeExecutionRoot: "session-cwd" as const,
  landingEvidence: "session-hook" as const,
});

/**
 * 被清空的窗口能不能重新接上（open-items Y22）与持有认领时能不能回到原来的对话：tmux 助手的 `rebind` 按窗格里的
 * claude 进程从 hook 记录取清空之后的新会话，`resume --in-place --undo-clear` 在同一个窗格里把绑定的会话换回来。
 * 桌面（X37，1.4.9 的桌面一轮量过）：清空之后桌面标识与宿主进程都不变，结束（clear）与开始（clear，新会话）两条
 * 记录带同一个进程号，所以同一条接续规则成立，桌面助手的 `rebind` 读它；回到原来的对话没有量过的办法。
 */
const TMUX_CLEARED_SESSION_FACT: Pick<
  WakeflowHostTransport,
  "clearedSessionRebind" | "clearedSessionReturn"
> = Object.freeze({ clearedSessionRebind: "helper-observation", clearedSessionReturn: "helper" });
const DESKTOP_CLEARED_SESSION_FACT: Pick<
  WakeflowHostTransport,
  "clearedSessionRebind" | "clearedSessionReturn"
> = Object.freeze({ clearedSessionRebind: "helper-observation", clearedSessionReturn: "none" });

/**
 * 窗口判断读的四条事实（1.4.10 设计 4.2）。tmux：一个窗格就是一个会话进程，窗格被关掉时会话写下结束记录，所以
 * 记录里的结束说明窗口不在；助手在窗格里原地重启会话，重开之前自己关掉旧窗格。桌面：空闲的会话进程会自己退出并写
 * 结束记录、会话还在侧栏里（§13.333），所以结束不说明不在；没有原地重启，app 在窗口的下一条消息时用当前制品重启
 * 会话；归档一个会话要使用者同意（1.4.12 E3c，决定 4）。两种传输都由助手开窗口（启动时准备 worktree 检出）。
 */
type TransportWindowFacts = Pick<
  WakeflowHostTransport,
  "sessionEndMeansGone" | "restartInPlace" | "windowLaunch" | "windowClose"
>;
const TMUX_WINDOW_FACTS: TransportWindowFacts = Object.freeze({
  sessionEndMeansGone: true,
  restartInPlace: "helper",
  windowLaunch: "helper",
  windowClose: "helper",
});
const DESKTOP_WINDOW_FACTS: TransportWindowFacts = Object.freeze({
  sessionEndMeansGone: false,
  restartInPlace: "host-next-message",
  windowLaunch: "helper",
  windowClose: "user-agreement",
});

export const CLAUDE_CODE_HOST = Object.freeze({
  ...CLAUDE_CODE_HOST_DATA,
  transports: Object.freeze({
    tmux: Object.freeze({
      ...CLAUDE_CODE_HOST_DATA.transports.tmux,
      ...CLAUDE_CODE_SESSION_FACTS,
      port: claudeCodeTmuxWindowTransportPort,
      assets: CLAUDE_CODE_TMUX_ASSETS,
      ...TMUX_CLEARED_SESSION_FACT,
      ...TMUX_WINDOW_FACTS,
    }),
    desktop: Object.freeze({
      ...CLAUDE_CODE_HOST_DATA.transports.desktop,
      ...CLAUDE_CODE_SESSION_FACTS,
      port: claudeCodeDesktopWindowTransportPort,
      assets: CLAUDE_CODE_DESKTOP_ASSETS,
      ...DESKTOP_CLEARED_SESSION_FACT,
      ...DESKTOP_WINDOW_FACTS,
    }),
  }),
  renderLaunchInstructions: renderClaudeCodeWindowLaunchInstructions,
  // G14：握手时把这个窗口解析后的启动取值记进绑定；status 按字段比较本宿主窗口的启动取值。
  renderLaunchValues: renderClaudeCodeWindowLaunchValues,
  // 1.4.11（H18、L36）：会话改过的权限模式与推理强度在配置的限度内带进恢复与重开，同一个函数。
  resolveLaunchValues: resolveClaudeCodeWindowLaunchValues,
  // 1.4.10：服务进程是窗口宿主进程的直接子进程，hook 记录的 hostProcessId 就是那个进程（tmux 与桌面都量过）。
  callerResolution: "server-parent-process" as const,
  executionPlacement: claudeCodeWindowExecutionPlacement,
  maintenance: Object.freeze({
    capability: claudeCodeMaintenanceCapability,
    // 只重装 Wakeflow 自己发布在私有运行时目录里的文件的操作种类：状态栏脚本与两种传输的助手。它们写的都是
    // `.wakeflow-local` 下的资产文件，内容是制品里的字节；本地设置条目（`settings.local.json`）不在其中——
    // 那是用户的文件。公共协调器据此把只含这些操作的 reconcile 计划交给 Controller 自己应用。
    privateAssetOperationKinds: Object.freeze(
      Object.values(CLAUDE_CODE_HOST_ASSETS).map((asset) => asset.operationKind),
    ),
  }),
}) satisfies Readonly<WakeflowHost>;
