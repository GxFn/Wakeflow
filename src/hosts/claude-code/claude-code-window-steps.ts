import type {
  WakeflowWindowAction,
  WakeflowWindowAskReason,
} from "../../contracts/vocabulary/wakeflow-window-judgment.js";
import type {
  WakeflowWindowStep,
  WakeflowWindowStepInput,
  WakeflowWindowStepNeed,
} from "../../workspace/host-runtime/wakeflow-window-transport-port.js";

/**
 * Wakeflow Host / Claude Code：窗口判断的动作在两种传输上的步骤（1.4.10 设计 4.3"把步骤给出来"）。
 *
 * Controller 不再从技能文字里回忆"哪种情形用哪个子命令"：登记工具的 inspect 给出动作，这里把它写成这种传输上
 * 要做的事，按次序。助手的子命令与参数照它今天接受的写法（这一版不改任何一个助手动词的名字）；要 inspect 结果的
 * 子命令（`launch`、`resume`、`rebind`）从 stdin 读它。
 *
 * - tmux：助手调用与记下它们结果的登记操作（`relocate`、`replace`、`release-claim`）交错，开窗口或换窗格之后
 *   `mark`。重开一个已登记的窗口先 `close`（窗格已经不在时它不动任何东西，报 unknown）。
 * - 桌面：助手有 `launch`、清空之后的 `rebind` 与让它继续的 `nudge`（1.4.10，X37）；恢复归档、发一句话、设权限模式
 *   与标题是 app 自己的工具，设权限模式的那一步带要设的取值（1.4.11）。桌面没有原地重启，也没有量过回到被清空的
 *   对话的办法，判断在这种传输上不给这两个动作，这里也就没有步骤。
 * - 手里有认领又要重开：先凭交给 inspect 的存活观察释放认领、记下投递的结局，重开之后重新准备投递。
 * - "请使用者"只有原因，没有可运行的；等这一轮结束与不用动都没有步骤。
 */

type StepRenderer = (input: Readonly<WakeflowWindowStepInput>) => readonly WakeflowWindowStep[];

function windowArguments(input: Readonly<WakeflowWindowStepInput>): readonly string[] {
  return Object.freeze(["--window", input.windowId]);
}

function helper(
  command: string,
  args: readonly string[],
  input: "inspect-result" | null,
): WakeflowWindowStep {
  return Object.freeze({ kind: "helper", command, arguments: Object.freeze([...args]), input });
}

function registration(
  operation: "register" | "replace" | "relocate" | "release-claim",
  observation: "helper-output" | "inspect-liveness",
): WakeflowWindowStep {
  return Object.freeze({ kind: "registration", operation, observation });
}

function hostTool(
  tool: string,
  needs: readonly WakeflowWindowStepNeed[],
  value: string | null = null,
): WakeflowWindowStep {
  return Object.freeze({
    kind: "host-tool",
    tool,
    needs: Object.freeze([...needs]),
    ...(value === null ? {} : { value }),
  });
}

function askUser(reason: WakeflowWindowAskReason | null): readonly WakeflowWindowStep[] {
  return Object.freeze([
    Object.freeze({ kind: "ask-user" as const, reason: reason ?? "observation-unavailable" }),
  ]);
}

const NOTHING: readonly WakeflowWindowStep[] = Object.freeze([]);
const RECORD_OUTCOME: WakeflowWindowStep = Object.freeze({
  kind: "tool",
  tool: "wakeflow_record_delivery_outcome",
});
const PREPARE_AGAIN: WakeflowWindowStep = Object.freeze({
  kind: "tool",
  tool: "wakeflow_prepare_delivery",
});

/** 先释放认领、记下结局，再重开，最后重新准备投递。 */
function releasingClaim(launch: StepRenderer): StepRenderer {
  return (input) =>
    Object.freeze([
      registration("release-claim", "inspect-liveness"),
      RECORD_OUTCOME,
      ...launch(input),
      PREPARE_AGAIN,
    ]);
}

// ---- tmux ----------------------------------------------------------------------

/** 在新窗格里恢复绑定的会话，记下新位置并打标识。 */
const tmuxRecover: StepRenderer = (input) =>
  Object.freeze([
    helper("resume", windowArguments(input), "inspect-result"),
    registration("relocate", "helper-output"),
    helper("mark", windowArguments(input), null),
  ]);

/** 关掉旧的（已登记时）、开一个新的、登记或换绑、打标识。 */
const tmuxLaunch: StepRenderer = (input) =>
  Object.freeze([
    ...(input.bound ? [helper("close", windowArguments(input), null)] : []),
    helper("launch", [...windowArguments(input), "--wait", "60"], "inspect-result"),
    registration(input.bound ? "replace" : "register", "helper-output"),
    helper("mark", windowArguments(input), null),
  ]);

const TMUX_STEPS: Readonly<Record<WakeflowWindowAction, StepRenderer>> = Object.freeze({
  "ask-user": (input) => askUser(input.reason),
  "recover-session": tmuxRecover,
  "recover-session-and-continue": (input) =>
    Object.freeze([...tmuxRecover(input), helper("nudge", windowArguments(input), null)]),
  "launch-and-bind": tmuxLaunch,
  "release-claim-and-launch": releasingClaim(tmuxLaunch),
  "adopt-session": (input) =>
    Object.freeze([
      helper("rebind", windowArguments(input), "inspect-result"),
      registration("replace", "helper-output"),
      helper("mark", windowArguments(input), null),
    ]),
  // 在原地重启绑定的会话并带上继续的那一句（助手记为 Controller 推的）：被清空而持有工作的窗口回到原来的对话，
  // 过期而持有在做的活的窗口换到当前插件上接着做（1.4.11）。
  "return-to-session": (input) =>
    Object.freeze([
      helper("resume", [...windowArguments(input), "--in-place", "--undo-clear"], "inspect-result"),
    ]),
  "restart-in-place": (input) =>
    Object.freeze([helper("resume", [...windowArguments(input), "--in-place"], "inspect-result")]),
  "wait-for-turn": () => NOTHING,
  continue: (input) => Object.freeze([helper("nudge", windowArguments(input), null)]),
  none: () => NOTHING,
});

export function renderClaudeCodeTmuxWindowSteps(
  input: Readonly<WakeflowWindowStepInput>,
): readonly WakeflowWindowStep[] {
  return TMUX_STEPS[input.action](input);
}

// ---- 桌面 ----------------------------------------------------------------------

const UNARCHIVE = hostTool("unarchive_session", ["session"]);
const SEND_CONTINUE = hostTool("send_message", ["session", "continue-text"]);

/**
 * 让它继续（1.4.10）：助手的 `nudge` 不发送，只守它看得见的（进程视图里会话在忙就拒绝）、留下与 tmux 同一种记录并
 * 印出那一句；发送是 app 的 `send_message`。
 */
const desktopContinue: StepRenderer = (input) =>
  Object.freeze([helper("nudge", windowArguments(input), null), SEND_CONTINUE]);

/**
 * 开一个新会话、登记或换绑，再设权限模式与标题（app 接管时会套用文件夹记住的模式）。要设的模式是这一次解析出的
 * （1.4.11）：会话改过的在配置的限度内保留，配置的 bypassPermissions 在这里是 auto。推理强度这一版不设（接管之后
 * `--effort` 还在不在没有量过，登记簿 X 节）。
 */
const desktopLaunch: StepRenderer = (input) =>
  Object.freeze([
    helper("launch", windowArguments(input), "inspect-result"),
    registration(input.bound ? "replace" : "register", "helper-output"),
    hostTool(
      "set_session_permission_mode",
      ["session", "permission-mode"],
      input.launchValues?.permissionMode?.used ?? null,
    ),
    hostTool("set_session_title", ["session", "title"]),
  ]);

const DESKTOP_STEPS: Readonly<Record<WakeflowWindowAction, StepRenderer>> = Object.freeze({
  "ask-user": (input) => askUser(input.reason),
  "recover-session": () => Object.freeze([UNARCHIVE]),
  "recover-session-and-continue": (input) => Object.freeze([UNARCHIVE, ...desktopContinue(input)]),
  "launch-and-bind": desktopLaunch,
  "release-claim-and-launch": releasingClaim(desktopLaunch),
  // 清空之后认下接替的会话（X37）：桌面 id 不变，助手的 `rebind` 按 hook 记录取新会话，`replace` 登记。
  "adopt-session": (input) =>
    Object.freeze([
      helper("rebind", windowArguments(input), "inspect-result"),
      registration("replace", "helper-output"),
    ]),
  // 判断在桌面上不给这两个动作：回到被清空的对话没有量过的办法（请使用者，cleared-holding-work），原地重启由 app
  // 在下一条消息时自己做（持有在做的活的过期窗口请使用者同意归档，stale-holding-work；归档之后它按不在场、能恢复的窗口恢复并继续）。
  "return-to-session": () => NOTHING,
  "restart-in-place": () => NOTHING,
  "wait-for-turn": () => NOTHING,
  continue: desktopContinue,
  none: () => NOTHING,
});

export function renderClaudeCodeDesktopWindowSteps(
  input: Readonly<WakeflowWindowStepInput>,
): readonly WakeflowWindowStep[] {
  return DESKTOP_STEPS[input.action](input);
}
