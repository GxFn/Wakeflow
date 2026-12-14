import type { HostHookEvent } from "../../kernel/hook-observations.js";
import type { WakeflowWindowSessionChoices } from "../../workspace/wakeflow-window-session-values.js";
import {
  CLEARED_SESSION_CHAIN_MAXIMUM,
  type ClearedSessionLinks,
  clearedSessionRecordKey,
} from "./cleared-session-link.js";
import { sessionStartIsNewProcess, sessionStartLoadsRuntime } from "./window-session-facts.js";

/**
 * Wakeflow Application / Observation：窗口的会话最后有什么、是不是使用者的（1.4.11，open-items H18、L36；B2 设计
 * 第 2 节与维护者的两组决定）。
 *
 * 一个窗口的会话是绑定会话沿清空接替链往回的那几个（`/clear` 之前的会话，至多 8 个，`cleared-session-link`）：
 * 同一个宿主进程里继续的对话。重开（新会话）不在链上，所以 Wakeflow 重开时带过去的取值写进绑定的取值表
 * （`sessionPermissionMode`、`sessionEffort`），链上没有观察时取它。每个值各一条规则：
 *
 * - **权限模式**：链上最后一条带权限模式的记录的取值；链上没有时取绑定里带过去的；都没有为 null。不判断是谁改的：
 *   宿主恢复会话时自己留着模式，Wakeflow 只在重开时传它，而宿主的解析器取它与配置里较紧的那个，这条规则错不到
 *   比使用者最后设的更松以外的方向（那一种见下面的限度）。
 * - **推理强度**：Wakeflow 在每个进程段开始时都传它（启动、恢复、原地重启），所以"使用者改的"就是"值的最近一次
 *   变化发生在一个进程段之内"。链上带强度的记录（只有 Stop 带）按记录次序排好，用装载运行时的 SessionStart
 *   （来源 `startup`、`resume` 或缺省）切段：(1) 最近一次变化在段内，使用者的取值是最后的那个；(2) 否则绑定里
 *   带过去的那个（上一次登记或换绑时带上的）；(3) 否则不是使用者的，照现在的配置（null）。配置改了，没人改过的
 *   窗口在下一次段开始时就跟上。绑定会话自己新启动（来源 `startup`）的那一段另有起点（1.4.13 第 S 批，H22、
 *   H20 ③）：这次启动传的强度，Wakeflow 登记或换绑时已写进绑定（带过去的，没有时是配置的）。那一段第一条带强度的
 *   Stop 与它不同，就是段内的变化；起点只用一次，不存任何新字节。
 *
 * 限度（写进文字与登记簿）：最后一轮之后（空闲时）改的看不见，下一轮的记录才有；清空之后、认下之前在新会话里
 * 做的不留记录，那段时间里改紧的模式会漏掉（结果不比配置松，但可能比使用者最后设的松）；恢复或原地重启开出的段
 * （来源 `resume`）、认下的清空链（绑定会话以 `clear` 开始）与不知道传了什么的绑定，段开始之后、第一轮之前改的
 * 强度看不出变化，当成 Wakeflow 带的——desktop 上绑定会话的 `startup` 是后台那一段，绑定之后的第一条 Stop 在接管的
 * `resume` 之后，所以 desktop 也是这样；宿主若把传的强度换成另一档，第一条报告会被当成使用者改的（只量过 Opus）；
 * 记录过了 30 天保留期、绑定里又没有带过去的，照配置；被 Escape 打断的一轮不写 Stop。
 *
 * 纯数据，没有 I/O。
 */

/** 规则读一条 hook 记录里的这几项；内核的 `HostHookObservation` 按结构就是它。 */
export interface WindowSessionChoiceRecord {
  readonly sessionId: string;
  readonly event: HostHookEvent;
  readonly recordedAt: string;
  readonly recordId: string;
  readonly startSource: string | null;
  readonly permissionMode: string | null;
  /** Stop 带的推理强度（1.4.11）；早于它的记录与别的事件为 null，测试的记录可以不给。 */
  readonly effort?: string | null;
}

/** 绑定会话与它沿清空往回的前任（至多 `CLEARED_SESSION_CHAIN_MAXIMUM` 个），绑定会话在首位。 */
export function clearedSessionChainOf(
  links: Readonly<ClearedSessionLinks>,
  sessionId: string,
): readonly string[] {
  const chain = [sessionId];
  let current = sessionId;
  for (let step = 0; step < CLEARED_SESSION_CHAIN_MAXIMUM; step += 1) {
    const predecessor = links.predecessorOf(current);
    if (predecessor === null || chain.includes(predecessor)) break;
    chain.push(predecessor);
    current = predecessor;
  }
  return Object.freeze(chain);
}

/** 链上最后一条带权限模式的记录的取值；没有为 null。 */
function lastPermissionMode(
  ordered: readonly Readonly<WindowSessionChoiceRecord>[],
): string | null {
  let last: string | null = null;
  for (const record of ordered) if (record.permissionMode !== null) last = record.permissionMode;
  return last;
}

/** 绑定会话与这一次启动传给宿主的推理强度（1.4.13 第 S 批）：它自己新启动的那一段的起点。 */
interface WindowSessionLaunch {
  readonly sessionId: string;
  readonly effort: string;
}

/** 绑定会话自己新启动（`startup`）的第一条 SessionStart 与这次启动传的强度；不知道传了什么或没有这一条为 null。 */
function launchStartOf(
  ordered: readonly Readonly<WindowSessionChoiceRecord>[],
  launched: Readonly<WindowSessionLaunch> | null,
): Readonly<{ record: Readonly<WindowSessionChoiceRecord>; effort: string }> | null {
  if (launched === null) return null;
  const record = ordered.find(
    (entry) =>
      entry.event === "session-start" &&
      entry.sessionId === launched.sessionId &&
      sessionStartIsNewProcess(entry.startSource),
  );
  return record === undefined ? null : { record, effort: launched.effort };
}

/** 一条带强度的报告：取值、所在的进程段，与它是那一段第一条、那一段以启动传的强度为起点时的起点。 */
interface EffortReport {
  readonly value: string;
  readonly segment: number;
  readonly baseline: string | null;
}

/**
 * 按次序列出带强度的报告。段由装载运行时的 SessionStart 切开；清空与压缩开始的会话在同一个进程里，不切段。绑定
 * 会话自己来源为 `startup` 的那一条 SessionStart 开出的段以这次启动传的强度为起点（1.4.13 第 S 批），只给那一段
 * 第一条带强度的报告；那一段里没有带强度的 Stop，起点就作废。
 */
function effortReportsOf(
  ordered: readonly Readonly<WindowSessionChoiceRecord>[],
  launched: Readonly<WindowSessionLaunch> | null,
): readonly Readonly<EffortReport>[] {
  const start = launchStartOf(ordered, launched);
  const reports: EffortReport[] = [];
  let segment = 0;
  let baseline: string | null = null;
  for (const record of ordered) {
    const value = record.effort ?? null;
    if (record.event === "session-start") {
      if (!sessionStartLoadsRuntime(record.startSource)) continue;
      segment += 1;
      baseline = record === start?.record ? start.effort : null;
    } else if (value !== null) {
      reports.push({ value, segment, baseline });
      baseline = null;
    }
  }
  return reports;
}

/**
 * 使用者改的推理强度：最近一次变化发生在一个进程段之内时为最后的取值，否则为 null（交给绑定里带过去的或配置）。
 * 一段的第一条报告与那一段的起点不同，就是段内的变化；没有起点或与起点相同，就照两次报告之差的规则。
 */
function effortChangedInSegment(
  ordered: readonly Readonly<WindowSessionChoiceRecord>[],
  launched: Readonly<WindowSessionLaunch> | null,
): string | null {
  let previous: Readonly<EffortReport> | null = null;
  let lastChangeInSegment = false;
  for (const report of effortReportsOf(ordered, launched)) {
    if (report.baseline !== null && report.baseline !== report.value) {
      lastChangeInSegment = true;
    } else if (previous !== null && previous.value !== report.value) {
      lastChangeInSegment = previous.segment === report.segment;
    }
    previous = report;
  }
  return lastChangeInSegment && previous !== null ? previous.value : null;
}

/**
 * 窗口的会话最后有的取值：`records` 是接替链上各会话的记录（次序不限，SessionStart 要在里面：它们切段），
 * `carried` 是绑定里带过去的（`wakeflowWindowCarriedSessionChoices`），`launched` 是绑定会话与这次启动传的强度
 * （`wakeflowWindowPassedEffort`）；不知道传了什么为 null。
 */
export function windowSessionChoicesOf(
  input: Readonly<{
    records: readonly Readonly<WindowSessionChoiceRecord>[];
    carried: Readonly<WakeflowWindowSessionChoices>;
    launched: Readonly<WindowSessionLaunch> | null;
  }>,
): Readonly<WakeflowWindowSessionChoices> {
  const ordered = [...input.records].sort((left, right) => {
    const a = clearedSessionRecordKey(left);
    const b = clearedSessionRecordKey(right);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  return Object.freeze({
    permissionMode: lastPermissionMode(ordered) ?? input.carried.permissionMode,
    effort: effortChangedInSegment(ordered, input.launched) ?? input.carried.effort,
  });
}
