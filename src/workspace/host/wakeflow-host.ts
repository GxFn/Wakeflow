import {
  WAKEFLOW_HOST_IDS,
  type WakeflowHostId,
} from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { fail } from "../../kernel/error.js";
import type { WakeflowHostAssets } from "../host-runtime/wakeflow-host-assets.js";
import type { WakeflowWindowTransportPort } from "../host-runtime/wakeflow-window-transport-port.js";
import type { WakeflowHostMaintenanceCapability } from "../maintenance/wakeflow-host-maintenance-capability.js";
import type { WakeflowWindowHostIdentityProfile } from "../window-runtime/wakeflow-window-host-identity-profile.js";
import type {
  WakeflowWindowLaunchInstructionsRenderer,
  WakeflowWindowLaunchValuesRenderer,
  WakeflowWindowLaunchValuesResolver,
} from "../window-runtime/wakeflow-window-launch-instructions.js";
import type { WakeflowWindowLaunchIntent } from "../window-runtime/wakeflow-window-launch-intent.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";

/**
 * Wakeflow Workspace / Host：一个宿主是一个值（ADR-0013 决定 C；ADR-0025 D1）。
 *
 * 宿主在 `src/hosts/<host>/` 里给出自己的值：对端制品只携带它的数据部分（`WakeflowHostData`：身份画像与每种
 * 窗口传输的资源 profile），本宿主的制品携带数据加执行（`WakeflowHost`：每种传输的端口、资产期望与三条行为
 * 事实，启动渲染器，执行位置，维护能力）。组合根把本宿主与对端的值连同本进程的制品身份交给切片
 * （`WakeflowHostRuntime`）。
 *
 * 一个工作区看一个宿主只有一种看法：配置 `hosts.<host>.windowTransport` 选出的那种传输，没有声明时是宿主的
 * 缺省键。每个切片在打开上下文时用 `resolveWakeflowHostView` 解析一次，之后只读视图。传输键的名字与含义归
 * 宿主，这里只按键索引；`grep windowTransport` 在宿主、配置、本模块与 Schema 之外不得命中。
 */

/** 一种窗口传输的数据部分：资源 profile 摘进启动意图，字节不随这个值的形状变。 */
export interface WakeflowHostTransportData {
  readonly resourceProfile: Readonly<WakeflowWorkspaceHostResourceProfile>;
}

/** 宿主的数据部分：对端制品也携带它（构建器把两个宿主的数据模块列为准入的对端模块）。 */
export interface WakeflowHostData<T extends WakeflowHostTransportData = WakeflowHostTransportData> {
  readonly hostId: WakeflowHostId;
  readonly identityProfile: Readonly<WakeflowWindowHostIdentityProfile>;
  /** 配置未声明 `windowTransport` 时选用的键；只有一种传输的宿主就是它唯一的键。 */
  readonly defaultTransport: string;
  readonly transports: Readonly<Record<string, Readonly<T>>>;
}

/**
 * 本宿主的一种传输：数据加执行。行为事实（前三条此前藏在 `launch.kind === "project-thread"` 的比较里）由宿主
 * 按传输写明，共享代码只读事实、不认传输名。
 */
export interface WakeflowHostTransport extends WakeflowHostTransportData {
  /** 窗口传输端口（open-items L6）：执行端点切片与窗口路由只经它到达传输。 */
  readonly port: Readonly<WakeflowWindowTransportPort>;
  /** 这种传输已发布资产的期望（F1）；没有资产面的传输为 null。 */
  readonly assets: Readonly<WakeflowHostAssets> | null;
  /** 端点按哪个根认 `session-start`：项目聊天从程序根启动，会话型窗口从窗口根启动。 */
  readonly sessionRoot: "program-root" | "window-root";
  /** worktree 产品窗口的执行根从哪来：观察里明确给出，或会话 `session-start` 的 cwd。 */
  readonly worktreeExecutionRoot: "observed" | "session-cwd";
  /** 投递落地由什么证明：宿主工具同步投递时发送返回即证据；否则只认目标会话的 hook 记录。 */
  readonly landingEvidence: "send-return" | "session-hook";
  /**
   * 会话在原地被清空（`/clear`）的窗口能不能重新接上（open-items Y22）：`helper-observation` 是传输的助手能从
   * hook 记录与窗口的宿主进程取得新会话的观察，status 为这样的窗口给出重新登记的路线；`unsupported` 是还不能
   * （宿主没有这回事，或这种传输上还没有观察过），status 不给路线。它不进资源 profile：profile 摘进每个窗口的
   * 启动意图，加一个面会让每个已有绑定都显得漂移。
   */
  readonly clearedSessionRebind: "helper-observation" | "unsupported";
  /**
   * 持有工作认领的窗口被清空之后，能不能回到原来的对话接着做（1.4.10，X37）：`helper` 是传输的助手在窗口里把绑定的
   * 会话换回来（在途的投递属于它）；`none` 是这种传输上没有量过的办法，窗口判断请使用者。
   */
  readonly clearedSessionReturn: "helper" | "none";
  /**
   * 记录里绑定会话以清空以外的方式结束了、同一个宿主进程此后也没有接着跑别的会话，能不能说明窗口已经不在
   * （1.4.10 设计 4.2；挑错 F2）：能，是一个窗口就是一个会话进程、关掉窗口会话才结束的传输；不能，是空闲的会话
   * 进程会自己退出（会话还在）、或结束记录会迟到的传输。不能时窗口在不在只由观察说。
   */
  readonly sessionEndMeansGone: boolean;
  /**
   * 原地重启一个窗口（过期之后换代、回到被清空的会话、服务断开）怎么做：`helper` 是传输的助手在窗口里重启会话；
   * `host-next-message` 是宿主自己在窗口的下一条消息时用当前制品重启，Wakeflow 不用动；`none` 是这种传输上
   * Wakeflow 没有这个动作。
   */
  readonly restartInPlace: "helper" | "host-next-message" | "none";
  /**
   * 新开一个窗口并登记（或换绑）由谁做：`helper` 是传输的助手（启动时为 pod 的产品窗口准备 worktree 检出）；
   * `host-tool` 是 Controller 用宿主自己的工具开，检出由它按启动说明建。窗口判断只在 `helper` 上为"检出没了"
   * 给出重开（open-items Y26）。
   */
  readonly windowLaunch: "helper" | "host-tool";
  /**
   * 还在的窗口由谁关（1.4.12 E3c，决定 4）：`helper` 是重开的步骤里传输的助手自己关（tmux 关掉窗格）；
   * `user-agreement` 是只有使用者同意之后 Controller 才关（桌面归档会话要使用者同意），或者 Wakeflow 在这种传输上
   * 不关窗口。窗口判断在后者上为"检出没了而窗口还在或说不出"先请使用者，关掉之后按不在场的窗口重开。
   */
  readonly windowClose: "helper" | "user-agreement";
}

/** 本宿主的值：数据、每种传输的执行，加与传输无关的渲染器、执行位置与维护能力。 */
export interface WakeflowHost extends WakeflowHostData<WakeflowHostTransport> {
  readonly renderLaunchInstructions: WakeflowWindowLaunchInstructionsRenderer;
  /**
   * 这个窗口解析后的启动取值（open-items G14）。给了它，登记与换代把握手时的取值记进绑定、status 逐项比较；
   * 不给（测试宿主）则绑定不带 `launch`，status 退回整份意图摘要的比较。
   */
  readonly renderLaunchValues?: WakeflowWindowLaunchValuesRenderer | undefined;
  /**
   * 启动取值的解析（1.4.11，open-items H18、L36）：会话最后的取值（沿清空接替链的 hook 记录与绑定里带过去的）与
   * 配置一起，按宿主的规则定下这一次启动用什么。给了它，inspect 的启动参数、这种传输的步骤与结果的
   * `launchValues` 都用同一份结果，登记与换绑把带上的会话取值写进绑定取值表；不给（Codex）则一律照配置、
   * `launchValues` 为 null。它与 `renderLaunchValues` 是同一个规则：没有会话取值时，`configured` 就是后者的取值。
   */
  readonly resolveLaunchValues?: WakeflowWindowLaunchValuesResolver | undefined;
  /**
   * 服务进程怎样认出自己属于哪个窗口（1.4.10 设计 4.5）：`server-parent-process` 是服务进程的父进程就是窗口的
   * 宿主进程、hook 记录带着同一个进程号（两种窗口传输都量过；清空与会话内的 `/resume` 不重启服务进程，所以一个
   * 服务进程一生只属于一个窗口）；`none` 是认不出（服务与观察器都经 shell 启动，记录里的进程号不是窗口的进程）。
   */
  readonly callerResolution: "server-parent-process" | "none";
  /** 窗口的执行根（相对工作区根）：调用者角色门与启动时的工具子集按它认窗口。 */
  readonly executionPlacement: (
    intent: Pick<WakeflowWindowLaunchIntent, "root" | "worktree">,
  ) => string;
  readonly maintenance: Readonly<{
    readonly capability: Readonly<WakeflowHostMaintenanceCapability>;
    /**
     * 只重装 Wakeflow 自己发布在私有运行时目录里的文件的宿主操作种类：一份 reconcile 计划的每一步都是这样的
     * 操作时，应用它归 Controller（用户裁决 2026-11-15）。没有这类操作的宿主为空。
     */
    readonly privateAssetOperationKinds: readonly string[];
  }>;
}

/** 一个工作区对一个宿主的看法：配置选出的那种传输，每次调用解析一次。 */
export interface WakeflowHostView<T extends WakeflowHostTransportData = WakeflowHostTransport> {
  readonly hostId: WakeflowHostId;
  readonly identityProfile: Readonly<WakeflowWindowHostIdentityProfile>;
  readonly transportKey: string;
  readonly transport: Readonly<T>;
  /** 即 `transport.resourceProfile`。 */
  readonly resourceProfile: Readonly<WakeflowWorkspaceHostResourceProfile>;
}

/**
 * 本进程的制品身份（§13.127；版本轴 §3.6 C6）：启动时的 manifest `version` 与摘要，"现在磁盘上是多少"的
 * 读法，以及变更前的过期守卫。
 */
export interface WakeflowArtifactView {
  readonly version: string | null;
  readonly manifestDigest: Sha256Digest | null;
  readonly readCurrentManifestDigest: () => Sha256Digest | null;
  readonly assertUnchanged: () => void;
}

/** 组合根在装载时固定的宿主运行时：本宿主、对端宿主的数据与本进程的制品。 */
export interface WakeflowHostRuntime {
  readonly current: Readonly<WakeflowHost>;
  readonly peers: readonly Readonly<WakeflowHostData>[];
  /** 没有 manifest 的构建（测试）为 null：服务进程的制品状态一律 unknown。 */
  readonly artifact: Readonly<WakeflowArtifactView> | null;
  /** 已装载制品的根（realpath）；无法解析时为 null（维护的重叠护栏，§13.124）。 */
  readonly artifactRoot: string | null;
}

/**
 * 解析只读配置里 `hosts.<host>.windowTransport` 这一个键；其余配置形状与本模块无关。配置已由 Schema 准入，
 * 这里把 `hosts` 当被动数据读：不是对象或没有该键就视为未声明。
 */
export interface WakeflowHostTransportModel {
  readonly hosts?: unknown;
}

function configuredTransportValue(hosts: unknown, hostId: string): string | undefined {
  if (typeof hosts !== "object" || hosts === null) return undefined;
  const entry = (hosts as Readonly<Record<string, unknown>>)[hostId];
  if (typeof entry !== "object" || entry === null) return undefined;
  const value = (entry as Readonly<Record<string, unknown>>).windowTransport;
  return typeof value === "string" ? value : undefined;
}

/**
 * 这个工作区对这个宿主的看法：配置选的传输键，未声明时是宿主的缺省键。键不在宿主的传输表里是合同违背
 * （配置 Schema 已限定枚举，宿主的表与它一致）。
 */
export function resolveWakeflowHostView<T extends WakeflowHostTransportData>(
  host: Readonly<WakeflowHostData<T>>,
  model: Readonly<WakeflowHostTransportModel>,
): Readonly<WakeflowHostView<T>> {
  const transportKey = configuredTransportValue(model.hosts, host.hostId) ?? host.defaultTransport;
  const transport = Object.hasOwn(host.transports, transportKey)
    ? host.transports[transportKey]
    : undefined;
  if (transport === undefined) {
    fail("unexpected", "host-transport", `$config.hosts.${host.hostId}.windowTransport`);
  }
  return Object.freeze({
    hostId: host.hostId,
    identityProfile: host.identityProfile,
    transportKey,
    transport,
    resourceProfile: transport.resourceProfile,
  });
}

/** 本宿主与每个对端宿主的看法；`all` 里本宿主在首位，其后按组合根给出的对端顺序。 */
export function resolveWakeflowHostViews(
  runtime: Readonly<Pick<WakeflowHostRuntime, "current" | "peers">>,
  model: Readonly<WakeflowHostTransportModel>,
): Readonly<{
  readonly current: Readonly<WakeflowHostView>;
  readonly all: readonly Readonly<WakeflowHostView<WakeflowHostTransportData>>[];
}> {
  const current = resolveWakeflowHostView(runtime.current, model);
  return Object.freeze({
    current,
    all: Object.freeze([
      current,
      ...runtime.peers.map((peer) => resolveWakeflowHostView(peer, model)),
    ]),
  });
}

/** 按 `WAKEFLOW_HOST_IDS` 的固定次序排列（维护的宿主 profile 集合与它的阻塞清单按这个次序）。 */
export function byHostIdOrder<T extends { readonly hostId: WakeflowHostId }>(
  views: readonly T[],
): readonly T[] {
  return Object.freeze(
    [...views].sort(
      (left, right) =>
        WAKEFLOW_HOST_IDS.indexOf(left.hostId) - WAKEFLOW_HOST_IDS.indexOf(right.hostId),
    ),
  );
}
