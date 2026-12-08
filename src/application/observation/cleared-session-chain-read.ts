import type { WakeflowHostId } from "../../contracts/vocabulary/wakeflow-host-id.js";
import type { RootedDirectory } from "../../foundation/filesystem/rooted-directory.js";
import { signalOptions } from "../../foundation/node/abort-signal.js";
import {
  HOST_HOOK_RECORDS_MAXIMUM,
  readHostHookObservations,
} from "../../kernel/hook-observations.js";
import { clearChainBackTo, createClearedSessionLinkBuilder } from "./cleared-session-link.js";

/**
 * Wakeflow Application / Observation：从一个会话沿清空接替链往回读到另一个会话（1.4.12 E1a，L08 DE1 与它的改正轮）。
 * 读本宿主全部的开始与结束记录，按 B6 的同一条规则建清空链接，用链接模块的接续走法（`clearChainBackTo`，不设步数
 * 上限，走过的会话不再走）从 `from` 往回走（改正轮第三步，评审 B 的 B2：八步的上限让九次清空读成不在链上）。三种
 * 答案：`to` 在链上时是 `from` 到 `to` 的会话（含两端，`from` 在首位）；两种记录都读全了而 `to` 不在链上为
 * `off-chain`；任何一次读不全或有读不出的记录为 `unknown`——说不出的不当成不在链上。
 */
export type ClearedChainBack =
  | Readonly<{ kind: "chain"; sessions: readonly string[] }>
  | Readonly<{ kind: "off-chain" }>
  | Readonly<{ kind: "unknown" }>;

export async function readClearedChainBack(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  from: string,
  to: string,
  signal: AbortSignal | undefined,
): Promise<ClearedChainBack> {
  const links = createClearedSessionLinkBuilder(HOST_HOOK_RECORDS_MAXIMUM);
  for (const event of ["session-start", "session-end"] as const) {
    const read = await readHostHookObservations(
      root,
      hostId,
      { event, limit: HOST_HOOK_RECORDS_MAXIMUM },
      signalOptions(signal),
    );
    if (!read.complete || read.unreadable > 0) return Object.freeze({ kind: "unknown" });
    for (const record of read.records) links.add(record);
  }
  const sessions = from === to ? [from] : clearChainBackTo(links.build().predecessorOf, from, to);
  return sessions === null
    ? Object.freeze({ kind: "off-chain" })
    : Object.freeze({ kind: "chain", sessions: Object.freeze([...sessions]) });
}
