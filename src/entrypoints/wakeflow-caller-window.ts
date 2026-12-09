import {
  WAKEFLOW_WINDOW_ROLES,
  type WakeflowWindowRole,
} from "../contracts/vocabulary/wakeflow-role-tool-access.js";
import type { WakeflowHostId } from "../contracts/vocabulary/wakeflow-host-id.js";
import { parseWakeflowDurableIdOfKindOrNull } from "../contracts/identity/wakeflow-durable-id.js";
import { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import type { WakeflowCallerWindow } from "../kernel/command-shell.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  readHostHookObservations,
} from "../kernel/hook-observations.js";
import { readWakeflowConfigRecord, sessionBoundWindowIds } from "./wakeflow-hook-workspaces.js";

/**
 * Wakeflow Entrypoint / MCP：这个服务进程属于哪个窗口（1.4.10 设计 4.5）。
 *
 * 服务进程是窗口宿主进程的直接子进程，hook 观察器记下的 `hostProcessId` 就是那个宿主进程；清空与会话内的
 * `/resume` 不重启服务进程。所以服务进程的父进程号 → 这个进程开始过的会话（hook 的 session-start 记录）→ 绑定
 * → 窗口、它的角色与它所在的 pod。一个服务进程一生只属于一个窗口：认出来就按工作区根记住窗口，此后每次调用只
 * 拿当前配置核对它——窗口或它的 pod 已不在配置里（被退役、pod 被关掉）就是这一次认不出，并且忘掉记住的窗口；
 * 认不出（还没有记录、父进程已经不在、会话没有绑定、宿主认不出线程）就留着认不出，下一次调用再试，直到认出为止。
 *
 * 进程号会被复用：只认在本服务进程启动前后不久之内（`CALLER_START_TOLERANCE_MILLISECONDS`）或之后写下的开始记录。
 * 窗口启动时宿主进程的 session-start 与服务进程几乎同时；更早的、带同一个进程号的记录属于一个早已退出的进程。
 * 服务进程是后来重连起来的（`/mcp`）、而那段会话的开始记录更早时，认不出——宁可认不出，也不认错。
 *
 * 认出的窗口用于窗口判断的"看的是自己的窗口"、用量记录的角色，以及 Controller 缺省落在自己的 pod（建 Demand
 * 不带 `podId` 时、快速 Demand 的计划、status 的头）。调用者本身不写进 Demand 的提交，它选出的 `podId` 会写进去；
 * 它不是准入的条件，拒绝只来自它选出的 pod 自己的状态。
 * 读取都是尽力而为：任何失败都只是这一次认不出。
 */

/** 开始记录早于服务进程启动多久仍算这个宿主进程的：窗口启动时 session-start 与服务进程的先后只差几秒。 */
export const CALLER_START_TOLERANCE_MILLISECONDS = 5 * 60 * 1000;

export interface CallerStartRecord {
  readonly sessionId: string;
  readonly recordedAt: string;
  readonly recordId: string;
  readonly hostProcessId: number | null;
}

/**
 * 这个服务进程的父进程开始过的会话，新的在前：带着父进程号、记录时刻不早于服务进程启动前的容差。纯函数。
 */
export function callerSessionCandidates(
  records: readonly Readonly<CallerStartRecord>[],
  parentPid: number,
  startedAt: number,
): readonly string[] {
  const floor = startedAt - CALLER_START_TOLERANCE_MILLISECONDS;
  const ordered = records
    .filter(
      (record) => record.hostProcessId === parentPid && Date.parse(record.recordedAt) >= floor,
    )
    .sort((left, right) =>
      `${right.recordedAt}-${right.recordId}`.localeCompare(`${left.recordedAt}-${left.recordId}`),
    );
  return Object.freeze([...new Set(ordered.map((record) => record.sessionId))]);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function roleOf(value: unknown): WakeflowWindowRole | null {
  return WAKEFLOW_WINDOW_ROLES.find((role) => role === value) ?? null;
}

/** 配置里这个窗口的角色、它所在的 pod 与 pod 的位置；窗口或 pod 不在配置里为 null。纯函数。 */
function callerWindowOf(
  config: Readonly<
    Record<string, unknown> & { readonly topology: Readonly<Record<string, unknown>> }
  >,
  windowId: string,
): Readonly<WakeflowCallerWindow> | null {
  const windows = Array.isArray(config.topology.windows) ? config.topology.windows : [];
  const window = (windows as readonly unknown[]).find(
    (entry) => isRecord(entry) && entry.windowId === windowId,
  );
  if (!isRecord(window)) return null;
  const role = roleOf(window.role);
  const pods = Array.isArray(config.pods) ? (config.pods as readonly unknown[]) : [];
  const pod = pods.find((entry) => isRecord(entry) && entry.podId === window.podId);
  if (role === null || !isRecord(pod)) return null;
  const podId = parseWakeflowDurableIdOfKindOrNull(pod.podId, "pod");
  if (podId === null || (pod.placement !== "primary" && pod.placement !== "worktree")) return null;
  return Object.freeze({ windowId, role, podId, podPlacement: pod.placement });
}

/** 当前配置里的这个窗口；配置读不出也是 null。 */
async function configuredCallerWindow(
  root: string,
  windowId: string,
): Promise<Readonly<WakeflowCallerWindow> | null> {
  const config = await readWakeflowConfigRecord(root);
  return config === null ? null : callerWindowOf(config, windowId);
}

/** 认出的窗口按工作区根记住的部分：配置的绝对路径与窗口；角色与 pod 每次从当前配置读。 */
interface RememberedCaller {
  readonly root: string;
  readonly windowId: string;
}

export interface WakeflowCallerWindowResolver {
  /** 这次调用的工作区根里，这个服务进程属于哪个窗口；认不出为 null。从不抛出。 */
  resolve(root: string | null): Promise<Readonly<WakeflowCallerWindow> | null>;
}

export interface WakeflowCallerWindowResolverInput {
  readonly hostId: WakeflowHostId;
  /** 宿主认得出服务进程所属的窗口（宿主值的 `callerResolution`）；认不出时什么都不读。 */
  readonly enabled: boolean;
  /** 服务进程的父进程号（窗口的宿主进程）。 */
  readonly parentPid: number;
  /** 服务进程启动的时刻（毫秒）。 */
  readonly startedAt: number;
}

async function resolveIn(
  root: string,
  input: Readonly<WakeflowCallerWindowResolverInput>,
): Promise<Readonly<{ remembered: RememberedCaller; caller: WakeflowCallerWindow }> | null> {
  const rooted = await RootedDirectory.open(root, "$caller.root");
  try {
    const starts = await readHostHookObservations(rooted, input.hostId, {
      event: "session-start",
      limit: HOST_HOOK_RECORDS_MAXIMUM,
    });
    for (const sessionId of callerSessionCandidates(
      starts.records,
      input.parentPid,
      input.startedAt,
    )) {
      const windowIds = await sessionBoundWindowIds(rooted.absolutePath, input.hostId, sessionId);
      const [windowId, ...others] = windowIds;
      if (windowId === undefined || windowId === null || others.length > 0) continue;
      const caller = await configuredCallerWindow(rooted.absolutePath, windowId);
      return caller === null
        ? null
        : Object.freeze({ remembered: { root: rooted.absolutePath, windowId }, caller });
    }
    return null;
  } finally {
    await rooted.close();
  }
}

export function createWakeflowCallerWindowResolver(
  input: Readonly<WakeflowCallerWindowResolverInput>,
): WakeflowCallerWindowResolver {
  const remembered = new Map<string, Readonly<RememberedCaller>>();
  return Object.freeze({
    async resolve(root: string | null): Promise<Readonly<WakeflowCallerWindow> | null> {
      if (!input.enabled || root === null) return null;
      try {
        const known = remembered.get(root);
        if (known !== undefined) {
          const caller = await configuredCallerWindow(known.root, known.windowId);
          if (caller !== null) return caller;
          remembered.delete(root);
        }
        const found = await resolveIn(root, input);
        if (found === null) return null;
        remembered.set(root, found.remembered);
        return found.caller;
      } catch {
        return null;
      }
    },
  });
}
