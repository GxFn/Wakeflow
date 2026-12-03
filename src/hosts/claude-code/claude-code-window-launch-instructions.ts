import type { JsonObject } from "../../foundation/data/json-value.js";
import type {
  WakeflowWindowLaunchValueSource,
  WakeflowWindowResolvedLaunchValue,
  WakeflowWindowResolvedLaunchValues,
  WakeflowWindowSessionChoices,
} from "../../workspace/wakeflow-window-session-values.js";
import type {
  WakeflowWindowLaunchInstructionInput,
  WakeflowWindowLaunchValues,
  WakeflowWindowLaunchValuesRenderer,
  WakeflowWindowLaunchValuesResolver,
} from "../../workspace/window-runtime/wakeflow-window-launch-instructions.js";
import type { WakeflowWorkspaceHostLaunchTemplate } from "../../workspace/workspace-host-resource-profile.js";

/**
 * Wakeflow Host / Claude Code：launch intent 到 Agent 启动分步的渲染，按窗口传输各一支（ADR-0025 D3）。
 *
 * tmux 传输（`tmux-session`）：pane 里起 `claude --session-id <Agent 生成> …`，登记带 tmux 坐标。
 * 桌面传输（`desktop-session`）：桌面助手以 `claude --bg … --name <标题>` 起会话、`claude stop` 后
 * `claude --desktop --resume <id>` 送进 Code 标签，会话 id 由宿主分配（`sessionIdPolicy: host-assigned`），
 * 登记带 `desktop.sessionId`；启动提示、`--name` 与 `--allowedTools` 由助手在这些参数之后追加，与 tmux 助手同形。
 * 两支共用配置覆盖（effort、model 按角色，permissionMode 整体）、`--add-dir` 规则与 worktree 事实。
 * 1.4.11 起参数里的权限模式与强度是解析出的取值（会话改过的在配置的限度内保留，`resolveClaudeCodeLaunch`）。
 */

type LaunchIntent = WakeflowWindowLaunchInstructionInput["intent"];
type AttachedWorktrees = WakeflowWindowLaunchInstructionInput["attachedWorktrees"];
type SessionLaunchTemplate = Extract<
  WakeflowWorkspaceHostLaunchTemplate,
  { readonly kind: "tmux-session" | "desktop-session" }
>;

function claudeAddDirArguments(
  intent: LaunchIntent,
  attached: AttachedWorktrees,
  ledgerRoot: string,
): readonly string[] {
  const arguments_: string[] = [];
  if (intent.root.configuredPlacement !== ".") arguments_.push("--add-dir", "<workspace root>");
  // 账本在工作区之外（缺省的 `../wakeflow-ledger`）时每个窗口都要读需求包（投递提示词的阅读顺序列出
  // requirement.md 与 landing.md），它不在任何一个允许目录里（§13.133 现场 F11，§13.134）。
  if (ledgerRoot.startsWith("../")) arguments_.push("--add-dir", `<workspace root>/${ledgerRoot}`);
  for (const view of attached) {
    if (view.pathFromWorkspaceRoot !== null) {
      arguments_.push("--add-dir", `<workspace root>/${view.pathFromWorkspaceRoot}`);
    }
  }
  return arguments_;
}

/** tmux 会话名的上限（登记请求 Schema 的 `tmux.sessionName` maxLength）。 */
const TMUX_SESSION_NAME_MAXIMUM = 128;

/**
 * 窗口的 tmux 会话名（§13.186）：primary pod 用配置的会话名；worktree pod 各开一个自己的会话
 * `<配置名>-<pod 名>`，窗口不再挤在一个会话里。pod 名形如 `^[a-z][a-z0-9-]{0,31}$`，配置名最长 128，
 * 拼接超长时截断配置名那一段，保证整体不超过登记合同的上限。
 */
export function claudeCodeTmuxSessionNameFor(
  configured: string,
  intent: Readonly<{ readonly podPlacement: string; readonly podName: string }>,
): string {
  if (intent.podPlacement !== "worktree") return configured;
  const suffix = `-${intent.podName}`;
  const base = configured.slice(0, Math.max(1, TMUX_SESSION_NAME_MAXIMUM - suffix.length));
  return `${base}${suffix}`;
}

/**
 * pod 窗口显示名里 pod 名与模板标题之间的分隔（`<pod 名> · <标题>`，能力卡 9 Q6；生产者是 pod 切片的
 * `derivePodWindows`）。去前缀规则只认这一个常量：launch 指令的渲染（下面的 `claudeCodeTmuxWindowNameFor`）
 * 与 tmux 助手的 `mark`（`claude-code-tmux-asset.ts` 在构建脚本时填入同一常量）据此得到同一个窗口名，
 * mark 才不会把 launch 去掉的前缀加回去（open-items W28）。profile 测试钉住它能还原派生的显示名。
 */
export const CLAUDE_CODE_POD_WINDOW_TITLE_SEPARATOR = " · " as const;

/**
 * 窗口在 tmux 里的名字（§13.186）：worktree pod 的窗口已经在 pod 自己的会话里，显示名里的
 * `<pod 名> · ` 前缀（能力卡 9 Q6 的逻辑显示名，保持不变）在会话内是冗余的，tmux 窗口名去掉它；
 * primary pod 与没有前缀的显示名原样使用。助手里的 `tmuxWindowNameFor` 是同一规则的脚本副本。
 * 桌面传输的会话标题（`--name`，侧栏分组按 pod）用同一个名字。
 */
export function claudeCodeTmuxWindowNameFor(
  intent: Readonly<{
    readonly podPlacement: string;
    readonly podName: string;
    readonly displayTitle: string;
  }>,
): string {
  const prefix = `${intent.podName}${CLAUDE_CODE_POD_WINDOW_TITLE_SEPARATOR}`;
  return intent.podPlacement === "worktree" && intent.displayTitle.startsWith(prefix)
    ? intent.displayTitle.slice(prefix.length)
    : intent.displayTitle;
}

const WORKTREE_REGISTRATION =
  "after the session starts inside the worktree, report the handle plus the verbatim output of `git worktree list --porcelain` and `git rev-parse --git-common-dir` run in the session cwd";
const TMUX_WORKTREE_NOTE =
  "claude --worktree reuses an existing checkout at .claude/worktrees/<name> (create it from the local HEAD first for basePolicy local-head); without one it creates the checkout from the remote default branch when a remote exists; the session cwd is that checkout";
// 桌面会话绝不用 --worktree：桌面 app 与 agent view 会把检出当成自己的 worktree，归档会话就删掉检出（ADR-0025 D4）。
const DESKTOP_WORKTREE_NOTE =
  "the desktop helper prepares the checkout at .claude/worktrees/<name> from the local HEAD (basePolicy local-head) and starts claude --bg with that checkout as the session cwd; never pass --worktree: the desktop app would claim the checkout as its own worktree and archiving the session would delete it";

/** worktree pod 产品窗口的 worktree 事实：两种传输同一组字段，只有 note 说明检出怎样成为会话的 cwd。 */
function worktreeFacts(
  intent: LaunchIntent,
  profile: WakeflowWindowLaunchInstructionInput["profile"],
  note: string,
): JsonObject | null {
  if (intent.worktree === null) return null;
  return {
    repositoryId: intent.worktree.repositoryId,
    suggestedName: intent.worktree.suggestedName,
    basePolicy: intent.worktree.basePolicy,
    launch: profile.surfaces.worktree.launch,
    hostBranch: `worktree-${intent.worktree.suggestedName}`,
    registration: WORKTREE_REGISTRATION,
    note,
  };
}

/** 配置覆盖模板：effort 与 model 按角色，permissionMode 整体（用户裁决 Q4，§13.134）。 */
function launchPreferences(
  model: WakeflowWindowLaunchInstructionInput["model"],
  role: LaunchIntent["role"],
  template: SessionLaunchTemplate,
) {
  const host = model.hosts?.["claude-code"];
  const launch = host?.launch;
  return {
    host,
    effort:
      launch?.reasoningEffortByRole?.[role] ??
      launch?.reasoningEffortByRole?.default ??
      (role === "controller" ? template.controllerEffort : template.defaultEffort),
    modelName: launch?.modelByRole?.[role] ?? launch?.modelByRole?.default ?? null,
    permissionMode: launch?.permissionMode ?? template.permissionMode,
  };
}

/**
 * Claude Code 的权限模式从紧到松（1.4.11，计划第 3 节的表）：`default` 是界面上的手动。会话的模式只按这个次序与
 * 配置的比较，取较紧的那个；`plan`、`dontAsk` 与认不出的词不在表里，不带。配置只写得出后三个。
 */
const PERMISSION_MODE_ORDER: readonly string[] = Object.freeze([
  "default",
  "acceptEdits",
  "auto",
  "bypassPermissions",
]);

/** Claude Code 认得的推理强度（宿主的集合，比配置的 medium–max 宽）：会话的取值只在这里面才带。 */
const EFFORT_LEVELS: readonly string[] = Object.freeze(["low", "medium", "high", "xhigh", "max"]);

/** 桌面上 Controller 从不把别的会话设成这个模式：表的结果是它时设 `auto`（计划第 3 节）。 */
const DESKTOP_WITHHELD_PERMISSION_MODE = "bypassPermissions";
const DESKTOP_PERMISSION_MODE_SUBSTITUTE = "auto";

function resolvedValue(
  configured: string | null,
  observed: string | null,
  used: string | null,
  source: WakeflowWindowLaunchValueSource,
): Readonly<WakeflowWindowResolvedLaunchValue> {
  return Object.freeze({ configured, observed, used, source });
}

/** 按表：会话的模式比配置紧就用它，比配置松就用配置的；不在表里的不带；桌面上结果是 bypassPermissions 时设 auto。 */
function resolvePermissionMode(
  configured: string,
  observed: string | null,
  desktop: boolean,
): Readonly<WakeflowWindowResolvedLaunchValue> {
  const configuredRank = PERMISSION_MODE_ORDER.indexOf(configured);
  const observedRank = observed === null ? -1 : PERMISSION_MODE_ORDER.indexOf(observed);
  let used = configured;
  let source: WakeflowWindowLaunchValueSource = "configured";
  if (observed !== null && observed !== configured) {
    if (observedRank < 0 || configuredRank < 0) source = "not-kept";
    else if (observedRank < configuredRank) {
      used = observed;
      source = "session";
    } else source = "tightened";
  }
  if (desktop && used === DESKTOP_WITHHELD_PERMISSION_MODE) {
    return resolvedValue(configured, observed, DESKTOP_PERMISSION_MODE_SUBSTITUTE, "transport");
  }
  return resolvedValue(configured, observed, used, source);
}

/**
 * 使用者改的推理强度在宿主的集合里才带。桌面这一版不带（1.4.11 的决定）：接管之后 `--effort` 还在不在没有量过，
 * 设强度的 app 工具对不是 Controller 起的会话每次都要问使用者，所以桌面照配置启动，会话的取值报 `transport`。
 */
function resolveEffort(
  configured: string,
  observed: string | null,
  desktop: boolean,
): Readonly<WakeflowWindowResolvedLaunchValue> {
  if (observed === null || observed === configured) {
    return resolvedValue(configured, observed, configured, "configured");
  }
  if (!EFFORT_LEVELS.includes(observed)) {
    return resolvedValue(configured, observed, configured, "not-kept");
  }
  if (desktop) return resolvedValue(configured, observed, configured, "transport");
  return resolvedValue(configured, observed, observed, "session");
}

interface ClaudeCodeLaunch {
  /** 配置的启动取值（登记进绑定、算执行摘要、status 逐项比较的那一份）。 */
  readonly values: WakeflowWindowLaunchValues;
  /** 这一次用什么：模型恒为配置的（1.4.12 起按宿主的模型切换记录带）。 */
  readonly resolved: Readonly<WakeflowWindowResolvedLaunchValues>;
}

/**
 * 一个函数定下这个窗口的启动取值（1.4.11，挑错 M3）：没有会话取值时 `resolved` 的每一项都是配置的（桌面上配置的
 * bypassPermissions 除外），`values` 是登记与比较用的配置取值。两个渲染器与解析器都从这里取。
 */
function resolveClaudeCodeLaunch(
  input: Pick<WakeflowWindowLaunchInstructionInput, "model" | "intent" | "profile">,
  session: Readonly<WakeflowWindowSessionChoices> | null,
): ClaudeCodeLaunch {
  const template = input.profile.launch;
  if (template.kind !== "tmux-session" && template.kind !== "desktop-session") {
    throw new Error("Expected a session launch template.");
  }
  const { host, effort, modelName, permissionMode } = launchPreferences(
    input.model,
    input.intent.role,
    template,
  );
  const desktop = template.kind === "desktop-session";
  const configured = {
    transport: desktop ? "desktop" : "tmux",
    model: modelName,
    effort,
    permissionMode,
  };
  const values = desktop
    ? configured
    : {
        ...configured,
        tmuxSocket: host?.tmux?.socketName ?? null,
        tmuxSession: claudeCodeTmuxSessionNameFor(
          host?.tmux?.sessionName ?? template.sessionName,
          input.intent,
        ),
      };
  return {
    values,
    resolved: Object.freeze({
      model: resolvedValue(modelName, null, modelName, "configured"),
      effort: resolveEffort(effort, session?.effort ?? null, desktop),
      permissionMode: resolvePermissionMode(
        permissionMode,
        session?.permissionMode ?? null,
        desktop,
      ),
    }),
  };
}

/** 渲染器用的两项：给了解析结果用它的 `used`，没给就按没有会话取值解析一次（结果同上面的规则）。 */
function usedLaunchValues(input: WakeflowWindowLaunchInstructionInput): {
  readonly effort: string;
  readonly permissionMode: string;
} {
  const resolved = input.resolved ?? resolveClaudeCodeLaunch(input, null).resolved;
  const effort = resolved.effort?.used;
  const permissionMode = resolved.permissionMode?.used;
  if (typeof effort !== "string" || typeof permissionMode !== "string") {
    throw new Error("Expected resolved effort and permission mode.");
  }
  return { effort, permissionMode };
}

function renderTmuxSessionLaunch(
  input: WakeflowWindowLaunchInstructionInput,
  template: Extract<SessionLaunchTemplate, { readonly kind: "tmux-session" }>,
): JsonObject {
  const { model, intent, profile, attachedWorktrees: attached } = input;
  const { host, modelName } = launchPreferences(model, intent.role, template);
  // 重开带解析出的权限模式与强度；恢复、原地重启与 `--undo-clear` 由助手丢掉模型与权限模式，强度照这里的带。
  const { effort, permissionMode } = usedLaunchValues(input);
  return {
    kind: profile.hostId,
    tmux: {
      socketName: host?.tmux?.socketName ?? null,
      sessionName: claudeCodeTmuxSessionNameFor(
        host?.tmux?.sessionName ?? template.sessionName,
        intent,
      ),
      windowName: claudeCodeTmuxWindowNameFor(intent),
      cwd: intent.root.configuredPlacement,
    },
    command: "claude",
    arguments: [
      ...(intent.worktree === null ? [] : ["--worktree", intent.worktree.suggestedName]),
      "--session-id",
      "<uuid-v4 generated by the Agent>",
      "--permission-mode",
      permissionMode,
      "--effort",
      effort,
      ...(modelName === null ? [] : ["--model", modelName]),
      ...claudeAddDirArguments(intent, attached, model.storage.ledgerRoot),
    ],
    sessionIdPolicy: "agent-generates-uuid-v4",
    registration:
      "report handle kind claude-session with the generated session id plus the tmux socket, session, window, and pane",
    worktree: worktreeFacts(intent, profile, TMUX_WORKTREE_NOTE),
    attachedWorktrees: attached,
  };
}

/**
 * 桌面会话：没有 `--session-id`（`--bg` 自己管理会话 id，助手从输出读回）、没有 `--worktree`（pod 窗口以
 * 准备好的检出为 cwd）；`desktop.title` 是 `--name` 的值，与 tmux 窗口名同一规则；`desktop.cwd` 是会话的
 * 启动目录（相对工作区根）。
 */
function renderDesktopSessionLaunch(
  input: WakeflowWindowLaunchInstructionInput,
  template: Extract<SessionLaunchTemplate, { readonly kind: "desktop-session" }>,
): JsonObject {
  const { model, intent, profile, attachedWorktrees: attached } = input;
  const { modelName } = launchPreferences(model, intent.role, template);
  // `--bg` 那一轮用解析出的权限模式（不会是 bypassPermissions）与配置的强度；接管之后由 Controller 照步骤设模式。
  const { effort, permissionMode } = usedLaunchValues(input);
  return {
    kind: "claude-code-desktop",
    desktop: {
      title: claudeCodeTmuxWindowNameFor(intent),
      cwd: intent.root.configuredPlacement,
    },
    command: "claude",
    arguments: [
      "--permission-mode",
      permissionMode,
      "--effort",
      effort,
      ...(modelName === null ? [] : ["--model", modelName]),
      ...claudeAddDirArguments(intent, attached, model.storage.ledgerRoot),
    ],
    sessionIdPolicy: "host-assigned",
    registration:
      "report handle kind claude-session with the host-assigned session id read back from claude --bg, plus desktop.sessionId local_<that id>",
    worktree: worktreeFacts(intent, profile, DESKTOP_WORKTREE_NOTE),
    attachedWorktrees: attached,
  };
}

/**
 * 这个窗口配置的启动取值（open-items G14、X28）：登记进绑定、算执行摘要、status 逐项比较的那一份，与解析器同一个
 * 函数。绑定记配置的取值；这一次实际用的（会话改过而带上的）在 inspect 的 `launchValues`，带上的会话取值另写进
 * 绑定取值表的两个名字（1.4.11）。tmux 传输另带 socket 与会话名（改了它们，窗口就不在配置说的地方）。
 */
export const renderClaudeCodeWindowLaunchValues: WakeflowWindowLaunchValuesRenderer = (
  input,
): WakeflowWindowLaunchValues => resolveClaudeCodeLaunch(input, null).values;

/**
 * 启动取值的解析（1.4.11，open-items H18、L36）：权限模式取会话的与配置的里较紧的（计划第 3 节的表；`plan`、
 * `dontAsk`、认不出的不带），桌面上不设 bypassPermissions；推理强度带使用者改的、宿主集合里的取值（桌面这一版
 * 照配置）；模型照配置。
 */
export const resolveClaudeCodeWindowLaunchValues: WakeflowWindowLaunchValuesResolver = (input) =>
  resolveClaudeCodeLaunch(input, input.session).resolved;

/**
 * 这个窗口的会话实际在哪个目录里启动（相对工作区根）：pod 的产品窗口在助手准备的检出里
 * （`<仓库>/.claude/worktrees/<名字>`，tmux 由 `claude --worktree` 进入，桌面以它为 cwd），其余窗口就在配置的
 * 落点。按窗口角色的运行时工具校验用它从服务进程的工作目录认出调用方（ADR-0020 决定 3）。
 */
export function claudeCodeWindowExecutionPlacement(
  intent: Pick<LaunchIntent, "root" | "worktree">,
): string {
  const placement = intent.root.configuredPlacement;
  return intent.worktree === null
    ? placement
    : `${placement}/.claude/worktrees/${intent.worktree.suggestedName}`;
}

/** Claude owns its CLI, window-transport and attached-directory arguments. */
export function renderClaudeCodeWindowLaunchInstructions(
  input: WakeflowWindowLaunchInstructionInput,
): JsonObject {
  const template = input.profile.launch;
  switch (template.kind) {
    case "tmux-session":
      return renderTmuxSessionLaunch(input, template);
    case "desktop-session":
      return renderDesktopSessionLaunch(input, template);
    default:
      throw new Error("Expected a session launch template.");
  }
}
