import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import { createClearedSessionLinkBuilder } from "../../../src/application/observation/cleared-session-link.js";
import {
  clearedSessionChainOf,
  type WindowSessionChoiceRecord,
  windowSessionChoicesOf,
} from "../../../src/application/observation/window-session-choices.js";
import type { HostHookEvent } from "../../../src/kernel/hook-observations.js";
import type { WakeflowWindowSessionChoices } from "../../../src/workspace/wakeflow-window-session-values.js";

/**
 * 级别 0（纯逻辑）：窗口的会话最后有什么、是不是使用者的（1.4.11，open-items H18、L36；B2 设计第 2 节与维护者的
 * 两组决定）。权限模式取接替链上最后一条带它的记录、链上没有时取绑定里带过去的，不判断是谁改的；推理强度三步——
 * 最近一次变化在一个进程段之内才是使用者的，否则取绑定里带过去的，再否则照配置。每一条向量是一串 hook 记录，
 * 写成时间线：1.4.10 现场没过的那一行（L36）、重开之后没对话又被重开（挑错 B1）、从 1.4.10 更新上来的第一次
 * 原地重启（B2）、配置改一次与两次、清空之后认下之前改紧的模式（S1，钉成写明的限度）。记录的读入次序不影响结果。
 * 1.4.13 第 S 批（H22、H20 ③）：绑定会话自己 `startup` 开始的那一段以这次启动传的强度为起点，第一条带强度的 Stop
 * 与它不同就是段内的变化；恢复开始的段、认下的清空链、别的会话、desktop 形状的记录与不知道传了什么时照旧。
 */

const PROCESS = 4242;
const RELAUNCHED = 5151;
const S1 = "aaaaaaaa-1111-4111-8111-111111111111";
const S2 = "bbbbbbbb-2222-4222-8222-222222222222";
const S3 = "cccccccc-3333-4333-8333-333333333333";

let sequence = 0;

function at(second: number): string {
  return new Date(Date.UTC(2026, 11, 2, 9, 0, second)).toISOString();
}

interface Extra {
  readonly startSource?: string;
  readonly permissionMode?: string;
  readonly effort?: string | null;
  readonly endReason?: string;
  readonly hostProcessId?: number;
}

type ChoiceRecord = WindowSessionChoiceRecord & {
  readonly endReason: string | null;
  readonly hostProcessId: number | null;
};

function record(
  sessionId: string,
  event: HostHookEvent,
  second: number,
  extra: Extra = {},
): ChoiceRecord {
  sequence += 1;
  return Object.freeze({
    sessionId,
    event,
    recordedAt: at(second),
    recordId: `00000000-0000-4000-8000-${String(sequence).padStart(12, "0")}`,
    startSource: extra.startSource ?? null,
    permissionMode: extra.permissionMode ?? null,
    effort: extra.effort ?? null,
    endReason: extra.endReason ?? null,
    hostProcessId: extra.hostProcessId ?? null,
  });
}

const start = (sessionId: string, second: number, source: string, pid = PROCESS) =>
  record(sessionId, "session-start", second, { startSource: source, hostProcessId: pid });
/** 一轮：提交（带模式）与停止（带模式与强度）。 */
const turn = (sessionId: string, second: number, mode: string, effort: string | null) => [
  record(sessionId, "user-prompt-submit", second, { permissionMode: mode }),
  record(sessionId, "stop", second + 1, { permissionMode: mode, effort }),
];
const clearEnd = (sessionId: string, second: number, pid = PROCESS) =>
  record(sessionId, "session-end", second, { endReason: "clear", hostProcessId: pid });

const NOTHING_CARRIED: WakeflowWindowSessionChoices = Object.freeze({
  permissionMode: null,
  effort: null,
});

/** 绑定会话与这次启动传的推理强度（1.4.13 第 S 批）；null 是不知道传了什么（没有起点）。 */
type Launched = Readonly<{ sessionId: string; effort: string }> | null;

/** 规则的答案；同一组记录倒序读入给出同一个答案。 */
function choices(
  records: readonly ChoiceRecord[],
  carried: WakeflowWindowSessionChoices = NOTHING_CARRIED,
  launched: Launched = null,
): WakeflowWindowSessionChoices {
  const forward = windowSessionChoicesOf({ records, carried, launched });
  deepEqual(
    windowSessionChoicesOf({ records: [...records].reverse(), carried, launched }),
    forward,
  );
  return { permissionMode: forward.permissionMode, effort: forward.effort };
}

/** 绑定会话沿清空接替链的会话（与端点一样只用开始与结束记录建链）。 */
function chainOf(records: readonly ChoiceRecord[], sessionId: string): readonly string[] {
  const links = createClearedSessionLinkBuilder(64);
  for (const entry of records) {
    if (entry.event === "session-start" || entry.event === "session-end") links.add(entry);
  }
  return clearedSessionChainOf(links.build(), sessionId);
}

function onChain(records: readonly ChoiceRecord[], sessionId: string): readonly ChoiceRecord[] {
  const chain = new Set(chainOf(records, sessionId));
  return records.filter((entry) => chain.has(entry.sessionId));
}

test("没有观察：两项都为 null（照配置）；链上没有时取绑定里带过去的", () => {
  deepEqual(choices([]), { permissionMode: null, effort: null });
  deepEqual(choices([start(S1, 0, "startup")]), { permissionMode: null, effort: null });
  deepEqual(choices([start(S1, 0, "startup")], { permissionMode: "default", effort: "low" }), {
    permissionMode: "default",
    effort: "low",
  });
});

test("权限模式：链上最后一条带它的记录，不论是谁改的；链上有就不看绑定里带过去的", () => {
  const records = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "xhigh")];
  deepEqual(choices(records).permissionMode, "auto");
  deepEqual(
    choices([...records, ...turn(S1, 20, "plan", "xhigh")], {
      permissionMode: "default",
      effort: null,
    }).permissionMode,
    "plan",
  );
});

test("L36 那一行：S1 切到手动并走一轮、清空、认下 S2、重开——链是 S2 与 S1，模式是手动；重开之后没对话又被重开（B1），链上没有观察，取上一次换绑带过去的", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "xhigh"),
    ...turn(S1, 20, "default", "xhigh"),
    clearEnd(S1, 30),
    start(S2, 31, "clear"),
  ];
  deepEqual(chainOf(records, S2), [S2, S1]);
  deepEqual(choices(onChain(records, S2)), { permissionMode: "default", effort: null });
  // 重开：S3 是新进程的新会话，不在 S2 的链上；换绑时带过去的手动写进了绑定（B1）。
  const relaunched = [...records, start(S3, 60, "startup", RELAUNCHED)];
  deepEqual(chainOf(relaunched, S3), [S3]);
  deepEqual(choices(onChain(relaunched, S3), { permissionMode: "default", effort: null }), {
    permissionMode: "default",
    effort: null,
  });
  // 之后的恢复：S3 自己的记录说手动，同一个答案。
  const resumed = [
    ...relaunched,
    start(S3, 90, "resume", RELAUNCHED),
    ...turn(S3, 95, "default", "xhigh"),
  ];
  deepEqual(choices(onChain(resumed, S3)).permissionMode, "default");
});

test("推理强度：最近一次变化在段内是使用者改的，带过恢复与原地重启仍是它；回到配置的取值时就是配置的", () => {
  const changed = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "xhigh"),
    ...turn(S1, 20, "auto", "low"),
  ];
  deepEqual(choices(changed).effort, "low");
  // 原地重启带着 low：新段以 low 开始，最近的变化仍是第一段里那一次。
  const restarted = [...changed, start(S1, 40, "resume"), ...turn(S1, 45, "auto", "low")];
  deepEqual(choices(restarted).effort, "low");
  const twice = [...restarted, start(S1, 60, "resume"), ...turn(S1, 65, "auto", "low")];
  deepEqual(choices(twice).effort, "low");
  // 使用者又改回 xhigh（也是配置的取值）：最近的变化在段内，取值是 xhigh，解析器把它算作配置的。
  deepEqual(choices([...twice, ...turn(S1, 80, "auto", "xhigh")]).effort, "xhigh");
});

test("推理强度：配置改一次、两次，各原地重启一次——每次变化都在段的分界上，不是使用者的，没人改过的窗口跟上配置（K1）", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "high"),
    start(S1, 20, "resume"),
    ...turn(S1, 25, "auto", "xhigh"),
  ];
  deepEqual(choices(records).effort, null);
  const again = [...records, start(S1, 40, "resume"), ...turn(S1, 45, "auto", "max")];
  deepEqual(choices(again).effort, null);
  // 绑定里带过去的使用者取值只在段内没有变化时作数：分界上的变化之后仍取它（上一次换绑时带上的）。
  deepEqual(choices(again, { permissionMode: null, effort: "low" }).effort, "low");
});

test("推理强度：从 1.4.10 更新上来的第一次原地重启（B2）——旧记录没有强度、配置改过，只有一条带强度的记录，不是使用者的", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", null),
    start(S1, 20, "resume"),
    ...turn(S1, 25, "auto", null),
    ...turn(S1, 40, "auto", "xhigh"),
  ];
  deepEqual(choices(records), { permissionMode: "auto", effort: null });
  // 没有带强度的记录：同样不是使用者的。
  deepEqual(choices(records.slice(0, 6)).effort, null);
});

test("推理强度：清空与压缩开始的会话在同一个进程里，不切段——清空之后在新会话里改的仍是段内的变化", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "xhigh"),
    clearEnd(S1, 10),
    start(S2, 11, "clear"),
    ...turn(S2, 15, "auto", "low"),
    start(S2, 30, "compact"),
    ...turn(S2, 35, "auto", "low"),
  ];
  deepEqual(choices(onChain(records, S2)).effort, "low");
});

test("限度（写明，不假装）：恢复或原地重启的段开始之后、第一轮之前改的强度看不出变化，当成 Wakeflow 带的；清空之后认下之前在新会话里改紧的模式没有记录，结果是清空前的那个（S1）", () => {
  // 原地重启以 xhigh 开始，使用者在第一轮之前改成 low：记录里只有 low，看不出变化（起点只给 startup 的那一段）。
  const beforeFirstTurn = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "xhigh"),
    start(S1, 20, "resume"),
    ...turn(S1, 25, "auto", "low"),
  ];
  deepEqual(choices(beforeFirstTurn).effort, null);
  deepEqual(
    choices(beforeFirstTurn, NOTHING_CARRIED, { sessionId: S1, effort: "xhigh" }).effort,
    null,
  );
  // S1 在 auto 下有记录；清空之后使用者在 S2 里切到手动做事，那时 S2 还没被认下，观察器不为它写记录。
  const tightenedBeforeAdoption = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "xhigh"),
    clearEnd(S1, 10),
    start(S2, 11, "clear"),
  ];
  deepEqual(choices(onChain(tightenedBeforeAdoption, S2)).permissionMode, "auto");
});

const PASSED_HIGH = Object.freeze({ sessionId: S1, effort: "high" });

test("起点（1.4.13 第 S 批，H22、H20 ③）：新启动传 high，使用者在第一轮之前改成 low——第一条带强度的 Stop 与传的不同，算段内的变化；没有起点时同一组记录照旧看不出", () => {
  const records = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "low")];
  deepEqual(choices(records, NOTHING_CARRIED, PASSED_HIGH).effort, "low");
  deepEqual(choices(records).effort, null);
  // 之后的原地重启带着 low，新段的报告仍是 low：最近的变化还是起点那一段里的。
  const restarted = [...records, start(S1, 40, "resume"), ...turn(S1, 45, "auto", "low")];
  deepEqual(choices(restarted, NOTHING_CARRIED, PASSED_HIGH).effort, "low");
});

test("起点：第一条报告等于传的——不是变化，之后配置改了再原地重启，分界上的变化照旧不是使用者的", () => {
  const records = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "high")];
  deepEqual(choices(records, NOTHING_CARRIED, PASSED_HIGH).effort, null);
  const reconfigured = [...records, start(S1, 20, "resume"), ...turn(S1, 25, "auto", "xhigh")];
  deepEqual(choices(reconfigured, NOTHING_CARRIED, PASSED_HIGH).effort, null);
  // 绑定里带过去的：第一条等于它（传的就是它），没有变化，仍取它。
  const carried = { permissionMode: null, effort: "low" };
  const kept = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "low")];
  deepEqual(choices(kept, carried, { sessionId: S1, effort: "low" }).effort, "low");
});

test("起点：第一条 Stop 不带强度时不用它，留给第一条带强度的；用过一次就不再用", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", null),
    ...turn(S1, 10, "auto", "low"),
  ];
  deepEqual(choices(records, NOTHING_CARRIED, PASSED_HIGH).effort, "low");
  // 同一段里改了又改回传的：最近的变化在段内，取值是传的那个（解析器按它与配置比）。
  const back = [...records, ...turn(S1, 20, "auto", "high")];
  deepEqual(choices(back, NOTHING_CARRIED, PASSED_HIGH).effort, "high");
  // 带过去的 low 被使用者在第一轮之前改回配置的 high：是变化，不再落回带过去的 low。
  const carried = { permissionMode: null, effort: "low" };
  const returned = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "high")];
  deepEqual(choices(returned, carried, { sessionId: S1, effort: "low" }).effort, "high");
  deepEqual(choices(returned, carried).effort, "low");
});

test("起点：跨段的同一个值不是变化；恢复（resume）开始的段、别的会话的 startup 都不用起点", () => {
  const same = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "high"),
    start(S1, 20, "resume"),
    ...turn(S1, 25, "auto", "high"),
  ];
  deepEqual(choices(same, NOTHING_CARRIED, PASSED_HIGH).effort, null);
  // 绑定会话这一次是 resume 开始的（原地重启或恢复），第一条报告与传的不同：照旧，只有一个读数，看不出。
  const resumed = [start(S1, 20, "resume"), ...turn(S1, 25, "auto", "low")];
  deepEqual(choices(resumed, NOTHING_CARRIED, PASSED_HIGH).effort, null);
  // 起点属于绑定会话：S2 绑定，S1 的 startup 不给它起点。
  const other = [start(S1, 0, "startup"), ...turn(S1, 5, "auto", "low")];
  deepEqual(choices(other, NOTHING_CARRIED, { sessionId: S2, effort: "high" }).effort, null);
});

test("起点：认下的清空链（绑定会话以 clear 开始）不用起点——前任的 startup 不是绑定会话自己的", () => {
  const records = [
    start(S1, 0, "startup"),
    ...turn(S1, 5, "auto", "low"),
    clearEnd(S1, 10),
    start(S2, 11, "clear"),
  ];
  deepEqual(chainOf(records, S2), [S2, S1]);
  deepEqual(choices(onChain(records, S2), NOTHING_CARRIED, { sessionId: S2, effort: "high" }), {
    permissionMode: "auto",
    effort: null,
  });
});

test("起点：desktop 形状的记录——后台的 startup 那一段没有绑定之后的 Stop，第一条 Stop 在接管的 resume 之后，跨段不用起点", () => {
  // `claude --bg` 起会话（startup，首轮的 Stop 没有绑定、不写），停掉之后 `--desktop --resume` 接管（resume），
  // 登记之后的第一轮报 app 自己的强度。
  const records = [
    start(S1, 0, "startup", PROCESS),
    start(S1, 10, "resume", RELAUNCHED),
    ...turn(S1, 30, "auto", "medium"),
  ];
  deepEqual(choices(records, NOTHING_CARRIED, PASSED_HIGH).effort, null);
});

test("接替链：绑定会话在首位，沿清空往回至多 8 个前任；新进程（重开）不在链上", () => {
  const sessions = Array.from(
    { length: 11 },
    (_, index) => `${String(index).padStart(8, "0")}-0000-4000-8000-000000000000`,
  );
  const records: ChoiceRecord[] = [start(sessions[0] as string, 0, "startup")];
  for (let index = 1; index < sessions.length; index += 1) {
    records.push(clearEnd(sessions[index - 1] as string, index * 10));
    records.push(start(sessions[index] as string, index * 10 + 1, "clear"));
  }
  const last = sessions[sessions.length - 1] as string;
  deepEqual(chainOf(records, last), sessions.slice(1).reverse().slice(0, 9));
  deepEqual(chainOf(records, sessions[0] as string), [sessions[0]]);
});
