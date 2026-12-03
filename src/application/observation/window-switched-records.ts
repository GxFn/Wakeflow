import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { OperationAbortedError, signalOptions } from "../../foundation/node/abort-signal.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  readHostHookObservations,
} from "../../kernel/hook-observations.js";
import type { WakeflowHostTransport } from "../../workspace/host/wakeflow-host.js";
import { switchedByRecords } from "./window-facts.js";
import { createWindowSessionFactsBuilder } from "./window-session-facts.js";

/**
 * Wakeflow Application / Observation：只凭 hook 记录问一个绑定的窗口是不是换成了别的对话（open-items L37，1.4.11）。
 *
 * status 从它那一次观察的全部记录汇总会话事实；准备投递与重新武装只要这一个事实。宿主进程号只记在会话的起止上，
 * 所以这里只读本宿主全部的开始与结束记录，按 `window-session-facts` 的同一条规则汇总，再问 `switchedByRecords`——
 * 与 status 的 `window-session-switched` 是同一条规则，读的记录不同：status 读它那一次观察的全部记录（读不出的
 * 跳过，汇总不了时整个丢掉），这里只读起止记录、任何一条读不出就不拒绝；检出没了的 pod 窗口在 status 里先走
 * `window-launch`。两边可以一时不一致。多数时候偏向不拒绝（一条读不出的起止记录让这里不拒绝，status 照样点名），
 * 但有两处偏向另一侧：status 汇总事故失败、或全部事件的会话数超过上限时丢掉所有 hook 事实，那时这里仍可能拒绝而
 * status 没有路线（1.4.11 的整版评审 S6）。拒绝的 `details.nextOwner` 是使用者，`next` 命令遇到它停下来问使用者，
 * 不是死路。
 *
 * 说不出时为 false，拒绝只在记录说得出的时候发生：传输凭进程认不出会话（Codex）、记录读不全或有读不出的、会话数
 * 超过上限，或任何别的读取问题；绑定会话的开始记录没有进程号（1.4.7 之前的观察器写的）由规则本身答 false。只有
 * 取消上抛。
 */

export interface WindowSwitchedRecordsInput {
  readonly root: RootedDirectory;
  readonly hostId: WakeflowHostId;
  readonly transport: Pick<WakeflowHostTransport, "clearedSessionRebind">;
  /** 窗口当前绑定的会话。 */
  readonly sessionId: string;
  /** 同一个宿主上所有绑定的会话：换进来的会话是别的窗口绑定的，就不算换了对话。 */
  readonly boundSessionIds: ReadonlySet<string>;
  readonly signal: AbortSignal | undefined;
}

export async function windowSwitchedByRecords(
  input: Readonly<WindowSwitchedRecordsInput>,
): Promise<boolean> {
  if (input.transport.clearedSessionRebind !== "helper-observation") return false;
  try {
    const facts = createWindowSessionFactsBuilder(HOST_HOOK_RECORDS_MAXIMUM);
    for (const event of ["session-start", "session-end"] as const) {
      const read = await readHostHookObservations(
        input.root,
        input.hostId,
        { event, limit: HOST_HOOK_RECORDS_MAXIMUM },
        signalOptions(input.signal),
      );
      if (!read.complete || read.unreadable > 0) return false;
      for (const record of read.records) facts.add(record);
    }
    return switchedByRecords(facts.build(), input.sessionId, input.boundSessionIds);
  } catch (error: unknown) {
    if (error instanceof OperationAbortedError || input.signal?.aborted === true) throw error;
    return false;
  }
}
