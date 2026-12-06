// 工作区布局、配置与标识（两个助手共用）：助手从自身位置推导工作区根，状态只读 Wakeflow 的私有运行时目录。

import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  lstatSync,
  opendirSync,
  openSync,
  readSync,
  realpathSync,
  statSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { HelperFailure, refuse } from "./failure.mjs";
import { isControl } from "./text.mjs";

export const HOST_ID = "claude-code";
export const HANDLE_KIND = "claude-session";
export const WORKSPACE_ROOT_PLACEHOLDER = "<workspace root>";
const RUNTIME = ".wakeflow-local/runtime/hosts/claude-code";
export const LOCATORS = `${RUNTIME}/identity/window-locators`;
export const BINDINGS = `${RUNTIME}/identity/window-bindings`;
export const HOOKS = `${RUNTIME}/observations/hooks`;
// 助手落盘的宿主观察（open-items K2）；与内核布局的 hostHelperObservationsRootRef 同一个目录。
export const HELPER_OBSERVATIONS = `${RUNTIME}/observations/helper`;
const MAX_CONFIG_BYTES = 1048576;
export const MAX_RECORD_BYTES = 65536;
export const WINDOW_ID_PATTERN =
  /^window_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
// 每个启动或续上的会话都带的两条 allow 规则（--allowedTools）：该角色的 Wakeflow MCP 规则与按本助手绝对路径调用的
// 助手本身。产品与测试窗口的根没有工作区根的 settings，助手又按绝对路径调用，相对规则对不上。
// 按角色的 MCP 允许规则（ADR-0020 决定 3，F2，§13.168）：Controller 整服务器，其他角色只放行归属表里的工具；
// 表在装配发布字节时由服务端的 claudeCodeMcpPermissionRulesFor 按 contracts 的归属表填入，两边是同一张。
const ROLE_MCP_PERMISSION_RULES = __WAKEFLOW_ROLE_MCP_PERMISSION_RULES__;
// 受管路径的写拒绝（ADR-0020 决定 6，open-items F1）：Controller 之外的窗口都把工作区根挂成附加目录，自动接受
// 编辑的会话因此改得动 Controller 免提示运行的助手、放行它的 settings、配置、活动 Demand 文件与账本。这些角色的
// 会话在启动与续上时带 deny 规则（--disallowedTools；deny 先于 allow 与权限模式）。角色与路径表在装配发布字节时
// 填入，账本根读配置。它只拦宿主的编辑工具与宿主认得的 Bash 文件命令，拦不住任意子进程：降低误用，不是隔离。
const MANAGED_WRITE_DENY = __WAKEFLOW_MANAGED_WRITE_DENY__;
// 规则语法里有含义的字符：路径带着它们时这条规则写不准，宁可不写并报数，也不留一条匹配不到的规则。
const RULE_SYNTAX_CHARACTERS = /[()[\]{}*?!\\,"']/u;

/** @param {string} spelling */
function ruleUnsafePath(spelling) {
  return (
    RULE_SYNTAX_CHARACTERS.test(spelling) ||
    [...spelling].some((character) => isControl(character.codePointAt(0) ?? 0))
  );
}

// 片段被内联进助手，所以这里是发布出去的助手文件自己的路径；工作区根由它向上六层推出，从不看 cwd。
const ASSET_PATH = fileURLToPath(import.meta.url);
export const ROOT = path.resolve(path.dirname(ASSET_PATH), "..", "..", "..", "..", "..", "..");

/**
 * 有界、不跟随符号链接地读一个 JSON 文件；读不到、超限、读的过程中文件被换掉或不是合法 JSON 时为 null。
 * @param {string} file
 * @param {number} maximumBytes
 * @returns {any}
 */
export function readBoundedJson(file, maximumBytes) {
  let descriptor = null;
  try {
    descriptor = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const opened = fstatSync(descriptor);
    if (!opened.isFile() || opened.size > maximumBytes) return null;
    const bytes = Buffer.alloc(opened.size);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(descriptor, bytes, offset, bytes.length - offset, null);
      if (count === 0) break;
      offset += count;
    }
    const after = lstatSync(file);
    if (offset !== opened.size || after.ino !== opened.ino || after.size !== opened.size)
      return null;
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, offset)));
  } catch {
    return null;
  } finally {
    if (descriptor !== null) {
      try {
        closeSync(descriptor);
      } catch {
        // diagnostic read is already closed
      }
    }
  }
}

/**
 * 一个目录里的 JSON 文件名，排好序；读不了目录为空（定位器与绑定目录的列举）。
 * @param {string} directory
 */
export function listJsonNames(directory) {
  let handle = null;
  /** @type {string[]} */
  const names = [];
  try {
    handle = opendirSync(directory);
    for (;;) {
      const entry = handle.readSync();
      if (entry === null) break;
      if (entry.isFile() && entry.name.endsWith(".json")) names.push(entry.name);
    }
  } catch {
    return [];
  } finally {
    if (handle !== null) {
      try {
        handle.closeSync();
      } catch {
        // diagnostic enumeration is already closed
      }
    }
  }
  names.sort();
  return names;
}

/** @returns {HelperConfig} */
export function readConfig() {
  if (!existsSync(path.join(ROOT, "wakeflow.config.json"))) refuse("root-unresolved");
  const parsed = readBoundedJson(path.join(ROOT, "wakeflow.config.json"), MAX_CONFIG_BYTES);
  if (
    parsed === null ||
    typeof parsed !== "object" ||
    parsed.kind !== "WakeflowConfig" ||
    parsed.schemaVersion !== __WAKEFLOW_CONFIG_SCHEMA_VERSION__
  ) {
    refuse("config-invalid");
  }
  if (
    typeof parsed.program?.programId !== "string" ||
    !Array.isArray(parsed.topology?.windows) ||
    !Array.isArray(parsed.pods)
  ) {
    refuse("config-invalid");
  }
  return parsed;
}

/**
 * @param {unknown} value
 * @param {string} name
 * @returns {string}
 */
export function parseWindowId(value, name) {
  if (typeof value !== "string" || !WINDOW_ID_PATTERN.test(value))
    refuse("window-id-invalid", { argument: name });
  return value;
}

/**
 * @param {unknown} role
 * @returns {role is string}
 */
export function knownRole(role) {
  return typeof role === "string" && Object.hasOwn(ROLE_MCP_PERMISSION_RULES, role);
}

/** @param {unknown} placement */
export function resolvePlacement(placement) {
  if (typeof placement !== "string" || placement.length === 0)
    refuse("intent-invalid", { field: "cwd" });
  // 仓库可以放在工作区根旁边（配置里的 "../X"），所以只要求目录存在，不要求在根之内。
  const absolute = path.resolve(ROOT, placement);
  const relative = path.relative(ROOT, absolute);
  try {
    if (!statSync(absolute).isDirectory()) refuse("cwd-missing");
  } catch (error) {
    if (error instanceof HelperFailure) throw error;
    refuse("cwd-missing");
  }
  return Object.freeze({ absolute, relative: relative.length === 0 ? "." : relative });
}

/** @param {string} target */
export function realpathOrNull(target) {
  try {
    return realpathSync(target);
  } catch {
    return null;
  }
}

// 绝对路径只在助手进程里算出、只进 claude 的启动命令，不进任何输出。
// 预先批准的助手子命令按角色收窄（1.4.11，V7 L14 F1）：Controller 用整个助手；产品与测试窗口只用发回调的那一个
// （tmux 的 `deliver`，桌面的 `landing`，由各助手交来）；Design 窗口从不调助手，不预先批准。此前每个角色都批准了
// `*`，一个产品窗口里的会话因此不经使用者就能用它开窗口、重启别的窗口、换角色启动。
/**
 * @param {unknown} role
 * @param {string} peerSubcommand
 */
function sessionPermissionRules(role, peerSubcommand) {
  if (!knownRole(role)) refuse("intent-invalid", { field: "role" });
  const helper =
    role === "controller"
      ? [`Bash(node ${ASSET_PATH} *)`]
      : role === "design"
        ? []
        : [`Bash(node ${ASSET_PATH} ${peerSubcommand} *)`];
  return [...ROLE_MCP_PERMISSION_RULES[role], ...helper];
}

/**
 * launch 与 resume 的意图要开的窗口在配置里，角色就是配置给它的那个（1.4.11，V7 L14 F1）：模式与 digest 之外，
 * 助手此前不看意图里的窗口与角色是不是配置的那一个，Controller 之外的会话就能借它开配置之外的窗口或换个角色开。
 * @param {HelperConfig} config
 * @param {string} windowId
 * @param {unknown} role
 */
export function assertConfiguredWindow(config, windowId, role) {
  const window = config.topology.windows.find((entry) => entry.windowId === windowId);
  if (window === undefined)
    refuse("window-not-configured", {
      hint: "the window is not in this workspace's configuration; take the launch intent from a fresh inspect of a configured window",
    });
  if (window.role !== role) refuse("intent-invalid", { field: "role" });
}

// 只有形如旗标的那一个词会出现在拒绝里（不是路径，也不是取值）。
const FLAG_WORD = /^--[a-zA-Z][a-zA-Z-]{0,40}$/u;

/**
 * launch 与 resume 只接受启动说明的渲染器给出的旗标，每个带一个取值，没有位置参数；`--add-dir` 可以出现几次，
 * 别的只出现一次（1.4.11，V7 L14 F1，取代桌面的禁用表）。每个助手交出它那种传输的那几个旗标。拒绝报位置，
 * 形如旗标的那个词也报，不回显取值。
 * @param {readonly string[]} executionArguments
 * @param {readonly string[]} allowedFlags
 */
export function assertLaunchArguments(executionArguments, allowedFlags) {
  const seen = new Set();
  for (let index = 0; index < executionArguments.length; index += 2) {
    const flag = executionArguments[index] ?? "";
    const value = executionArguments[index + 1];
    if (!allowedFlags.includes(flag) || (flag !== "--add-dir" && seen.has(flag)))
      refuse("intent-invalid", {
        field: "arguments",
        index,
        ...(FLAG_WORD.test(flag) ? { argument: flag } : {}),
      });
    if (value === undefined || value.startsWith("-"))
      refuse("intent-invalid", { field: "arguments", index: index + 1 });
    seen.add(flag);
  }
}

/**
 * 配置里的账本根（绝对路径）；配置读不出或没有这一项时为 null。这里不拒绝：配置的对错由各命令自己报。
 * @returns {string | null}
 */
function configuredLedgerRoot() {
  const parsed = readBoundedJson(path.join(ROOT, "wakeflow.config.json"), MAX_CONFIG_BYTES);
  const ledgerRoot = parsed?.storage?.ledgerRoot;
  return typeof ledgerRoot === "string" && ledgerRoot.length > 0
    ? path.resolve(ROOT, ledgerRoot)
    : null;
}

/**
 * 这个角色的会话要带的写拒绝规则。`unexpressed` 是写不成规则的受管路径数（路径里有规则语法的字符，或账本根
 * 读不出）：那几处对这个窗口没有这层拒绝，调用方把数目报给 Controller。
 * @param {unknown} role
 * @returns {{ rules: string[], unexpressed: number }}
 */
function sessionWriteDenyRules(role) {
  if (!MANAGED_WRITE_DENY.roles.includes(String(role))) return { rules: [], unexpressed: 0 };
  const ledgerRoot = configuredLedgerRoot();
  /** @type {{ target: string, suffix: string }[]} */
  const targets = [
    ...MANAGED_WRITE_DENY.directories.map((entry) => ({
      target: path.join(ROOT, entry),
      suffix: "/**",
    })),
    ...MANAGED_WRITE_DENY.files.map((entry) => ({ target: path.join(ROOT, entry), suffix: "" })),
    ...(ledgerRoot === null ? [] : [{ target: ledgerRoot, suffix: "/**" }]),
  ];
  const rules = new Set();
  let unexpressed = ledgerRoot === null ? 1 : 0;
  for (const { target, suffix } of targets) {
    // 宿主按真实路径也按字面路径比对：目标是符号链接（或还不存在）时两种写法都给。
    const spellings = new Set([target, realpathOrNull(target) ?? target]);
    if ([...spellings].some(ruleUnsafePath)) {
      unexpressed += 1;
      continue;
    }
    // 规则里的绝对路径以 `//` 开头（单个 `/` 是相对设置文件所在目录）。
    for (const spelling of spellings) rules.add(`Edit(/${spelling}${suffix})`);
  }
  return { rules: [...rules], unexpressed };
}

/**
 * 每条 claude 启动命令末尾的规则参数：两个都是变长参数，必须排在意图自己的参数与位置参数之后，各只出现一次。
 * @param {unknown} role
 * @param {string} peerSubcommand 产品与测试窗口唯一预先批准的助手子命令
 * @returns {string[]}
 */
export function sessionRuleArguments(role, peerSubcommand) {
  const deny = sessionWriteDenyRules(role).rules;
  return [
    "--allowedTools",
    ...sessionPermissionRules(role, peerSubcommand),
    ...(deny.length === 0 ? [] : ["--disallowedTools", ...deny]),
  ];
}

/**
 * 助手结果里的写拒绝摘要：只有数目，规则本身带绝对路径，从不输出。
 * @param {unknown} role
 */
export function sessionWriteDenyReport(role) {
  const deny = sessionWriteDenyRules(role);
  return { rules: deny.rules.length, unexpressed: deny.unexpressed };
}
