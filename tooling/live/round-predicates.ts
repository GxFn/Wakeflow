import type { TimedEvent } from "../metrics/archive-reading.js";
import type { RuntimeHookRecord, RuntimeTestStepRecord } from "../metrics/archive-runtime.js";
import type { UsageCall } from "../metrics/usage-metrics.js";
import {
  deliveriesOf,
  helperPick,
  landingDisagreement,
  serverLanding,
  sessionsOf,
} from "../metrics/workspace-census.js";
import {
  type DemandView,
  hookRecordsIncomplete,
  inSegment,
  isNotObserved,
  type NotObserved,
  nudgeRecordsIncomplete,
  type RowScope,
  type SlotScope,
  slotRecords,
} from "./round-facts.js";
import { configuredUsageSlots } from "./round-mark.js";
import type {
  LiveAssertion,
  LiveCount,
  LiveDemandNumberMeasure,
  LiveValueExpectation,
} from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：每个谓词怎么判（设计说明第 2 节的表，范围按决定第 2 条收窄到这一版三轮用得到的）。
 *
 * 每个断言给出判决（通过 / 不过 / 未观察）与一句依据：记录的种类、个数、相对段首的 `+mm:ss`，从不带会话、窗口、
 * 认领、投递或 Demand 的标识，也不带路径。依据只用这里自己写的词与运行时的封闭词汇（事件名、来源、取值）。
 *
 * 每一处比较都经 `verdictOnRead`："判决只能建立在读到的东西上"（T2 评审的决定）。它拿读到的个数、要比的个数与
 * 来源读全了没有：读全了照比；没读全时，没读到的记录改变不了的判决照判（已满足的"至少 n"通过，已超出的"恰好 n"/
 * "至多 n"不过），别的为未观察并写明原因。取值的挑选（某次开始之后第一条、之前最后一条、段末的会话事实）总能被一条
 * 没读到的记录改变，没读全即未观察；`untouched` 找到一次触碰、`startOrder` 两条都读到的记录次序反了，照样不过。
 */

export type AssertionVerdict = "passed" | "failed" | "not-observed";

export interface AssertionOutcome {
  readonly kind: LiveAssertion["kind"];
  readonly verdict: AssertionVerdict;
  readonly detail: string;
}

/** `saved` 的固定原因（决定第 1 条）。 */
export const SAVED_NOT_SUPPORTED = "needs a saved tool result, not supported in this version";

/** 失败的依据里点名"这次判定所用的制品"是什么（T2 评审的 NIT）。 */
const CANDIDATE_IS_THE_ROUND =
  "this artifact is the --candidate given to check, which must be the artifact the round ran";

/** 一处比较：读到的个数与要比的个数，或一个已经算出的真假（取值、次序、绑定）。 */
type ReadComparison = Readonly<{ found: number; count: LiveCount }> | Readonly<{ holds: boolean }>;

function countHolds(count: LiveCount, value: number): boolean {
  if (typeof count === "number") return value === count;
  return "atLeast" in count ? value >= count.atLeast : value <= count.atMost;
}

/**
 * 判决只能建立在读到的东西上：`complete` 是来源读全了没有。读全了照比。没读全时：已满足的"至少 n"通过（多读到的只会
 * 更多），已超出的"恰好 n"/"至多 n"不过（同理），别的个数比较与一切真假比较为未观察。
 */
export function verdictOnRead(comparison: ReadComparison, complete: boolean): AssertionVerdict {
  if ("holds" in comparison) {
    if (!complete) return "not-observed";
    return comparison.holds ? "passed" : "failed";
  }
  const { found, count } = comparison;
  const holds = countHolds(count, found);
  if (complete) return holds ? "passed" : "failed";
  if (typeof count !== "number" && "atLeast" in count) return holds ? "passed" : "not-observed";
  const ceiling = typeof count === "number" ? count : count.atMost;
  return found > ceiling ? "failed" : "not-observed";
}

function outcome(
  assertion: LiveAssertion,
  verdict: AssertionVerdict,
  detail: string,
): AssertionOutcome {
  return { kind: assertion.kind, verdict, detail };
}

function notObserved(assertion: LiveAssertion, reason: NotObserved): AssertionOutcome {
  return outcome(assertion, "not-observed", reason.notObserved);
}

/** 依据，判决为未观察时前面写上来源没读全的原因。 */
function judged(
  assertion: LiveAssertion,
  verdict: AssertionVerdict,
  detail: string,
  incomplete: string | null,
): AssertionOutcome {
  return outcome(
    assertion,
    verdict,
    verdict === "not-observed" && incomplete !== null ? `${incomplete}; read: ${detail}` : detail,
  );
}

/** 几个部分合成一个判决：有不过即不过，否则有未观察即未观察。 */
function combined(verdicts: readonly AssertionVerdict[]): AssertionVerdict {
  if (verdicts.includes("failed")) return "failed";
  return verdicts.includes("not-observed") ? "not-observed" : "passed";
}

function countText(count: LiveCount): string {
  if (typeof count === "number") return `exactly ${count}`;
  return "atLeast" in count ? `at least ${count.atLeast}` : `at most ${count.atMost}`;
}

/** 相对段首的时刻：`+mm:ss`，一小时以上 `+h:mm:ss`。 */
function relativeTime(scope: RowScope, at: number): string {
  const delta = Math.round((at - scope.segment.from) / 1000);
  const sign = delta < 0 ? "-" : "+";
  const total = Math.abs(delta);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, "0");
  return hours > 0
    ? `${sign}${hours}:${String(minutes).padStart(2, "0")}:${seconds}`
    : `${sign}${String(minutes).padStart(2, "0")}:${seconds}`;
}

function times(scope: RowScope, ats: readonly number[]): string {
  if (ats.length === 0) return "";
  const shown = ats.slice(0, 4).map((at) => relativeTime(scope, at));
  return ` at ${shown.join(", ")}${ats.length > 4 ? ", ..." : ""}`;
}

/** 一处个数的比较：读到的个数、这一种来源没读全的原因（读全了为 null）。 */
function counted(
  assertion: LiveAssertion,
  count: LiveCount,
  value: number,
  what: string,
  incomplete: string | null,
  suffix = "",
): AssertionOutcome {
  return judged(
    assertion,
    verdictOnRead({ found: value, count }, incomplete === null),
    `${value} ${what}${suffix} (expected ${countText(count)})`,
    incomplete,
  );
}

function recordTime(record: RuntimeHookRecord): number {
  return Date.parse(record.recordedAt);
}

// ---- hook 记录上的谓词 ---------------------------------------------------------------

function sessionStarts(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "sessionStarts" }>,
): AssertionOutcome {
  const records = slotRecords(scope, assertion.slot);
  if (isNotObserved(records)) return notObserved(assertion, records);
  const slot = scope.slot(assertion.slot);
  if (assertion.sameConversation === true && (slot.startBinding ?? null) === null) {
    return notObserved(assertion, { notObserved: "no binding at the row's start to compare with" });
  }
  const digest = scope.facts.runtime.archive.candidate.manifestDigest;
  const starts = records.filter(
    (record) =>
      record.event === "session-start" &&
      (assertion.source === undefined || record.startSource === assertion.source) &&
      (assertion.sameConversation !== true || record.sessionId === slot.startBinding?.handle) &&
      (assertion.currentArtifact !== true || record.artifactManifestDigest === digest),
  );
  const what = [
    "session-start",
    assertion.source === undefined ? null : `(${assertion.source})`,
    assertion.sameConversation === true ? "of the bound conversation" : null,
    assertion.currentArtifact === true ? "under this artifact" : null,
  ]
    .filter((part) => part !== null)
    .join(" ");
  const result = counted(
    assertion,
    assertion.count,
    starts.length,
    what,
    hookRecordsIncomplete(scope),
    times(scope, starts.map(recordTime)),
  );
  return assertion.currentArtifact === true && result.verdict !== "passed"
    ? { ...result, detail: `${result.detail}; ${CANDIDATE_IS_THE_ROUND}` }
    : result;
}

function fieldOf(record: RuntimeHookRecord, field: "permissionMode" | "effort"): string | null {
  return (field === "permissionMode" ? record.permissionMode : record.effort) ?? null;
}

function expectationHolds(
  expect: LiveValueExpectation,
  value: string,
  slot: SlotScope,
  field: "permissionMode" | "effort",
): [boolean, string] | NotObserved {
  if ("equals" in expect) return [value === expect.equals, `expected ${expect.equals}`];
  const end = slot.endConfigured;
  if (end === undefined || end === null || end[field] === null) {
    return { notObserved: "the configured value at the row's end is not known" };
  }
  const configured = end[field];
  if ("kept" in expect) {
    return [
      value === expect.kept && value !== configured,
      `expected ${expect.kept}, kept against the configured ${configured}`,
    ];
  }
  if ("configured" in expect)
    return [value === configured, `expected the configured ${configured}`];
  const start = slot.startConfigured;
  if (start === undefined || start === null || start[field] === null) {
    return { notObserved: "the configured value at the row's start is not known" };
  }
  return [
    value === configured && configured !== start[field],
    `expected the configured ${configured}, changed from ${start[field]}`,
  ];
}

function sessionValue(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "sessionValue" }>,
): AssertionOutcome {
  const records = slotRecords(scope, assertion.slot);
  if (isNotObserved(records)) return notObserved(assertion, records);
  const incomplete = hookRecordsIncomplete(scope);
  const lastStart = records.findLast((record) => record.event === "session-start");
  if (lastStart === undefined) {
    return notObserved(assertion, {
      notObserved:
        incomplete === null
          ? "no session-start in the segment"
          : `${incomplete}; no session-start read in the segment`,
    });
  }
  const startAt = recordTime(lastStart);
  const carrying = records.filter((record) => fieldOf(record, assertion.field) !== null);
  // 之后：最后一次开始的那个会话里，那之后第一条带着它的记录；之前：段里、那之前最后一条带着它的记录。
  const picked =
    assertion.pick === "after-last-start"
      ? carrying.find(
          (record) => record.sessionId === lastStart.sessionId && recordTime(record) > startAt,
        )
      : carrying.findLast((record) => recordTime(record) < startAt);
  if (picked === undefined) {
    const which = assertion.pick === "after-last-start" ? "after" : "before";
    return notObserved(assertion, {
      notObserved: `${incomplete === null ? "" : `${incomplete}; `}no record carries ${assertion.field} ${which} the last session-start (${relativeTime(scope, startAt)})`,
    });
  }
  const value = fieldOf(picked, assertion.field) ?? "";
  const holds = expectationHolds(
    assertion.expect,
    value,
    scope.slot(assertion.slot),
    assertion.field,
  );
  if (isNotObserved(holds)) return notObserved(assertion, holds);
  return judged(
    assertion,
    verdictOnRead({ holds: holds[0] }, incomplete === null),
    `${assertion.field} ${value} on ${picked.event} at ${relativeTime(scope, recordTime(picked))}; ${holds[1]}`,
    incomplete,
  );
}

function prompts(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "prompts" }>,
): AssertionOutcome {
  const records = slotRecords(scope, assertion.slot);
  if (isNotObserved(records)) return notObserved(assertion, records);
  const slot = scope.slot(assertion.slot);
  const binding = assertion.session === "start" ? slot.startBinding : slot.endBinding;
  if (assertion.session !== "any" && (binding ?? null) === null) {
    return notObserved(assertion, {
      notObserved: `no binding at the row's ${assertion.session} to name the session`,
    });
  }
  const submitted = records.filter(
    (record) =>
      record.event === "user-prompt-submit" &&
      (assertion.session === "any" || record.sessionId === binding?.handle),
  );
  const which =
    assertion.session === "any" ? "" : ` in the session bound at the ${assertion.session}`;
  return counted(
    assertion,
    assertion.count,
    submitted.length,
    `user-prompt-submit${which}`,
    hookRecordsIncomplete(scope),
    times(scope, submitted.map(recordTime)),
  );
}

function bindingChange(slot: SlotScope): "unchanged" | "replaced" | "created" | "absent" | null {
  const start = slot.startBinding;
  const end = slot.endBinding;
  if (start === undefined || end === undefined) return null;
  if (end === null) return "absent";
  if (start === null) return "created";
  return start.bindingId === end.bindingId && start.handle === end.handle
    ? "unchanged"
    : "replaced";
}

function binding(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "binding" }>,
): AssertionOutcome {
  const slot = scope.slot(assertion.slot);
  const change = bindingChange(slot);
  if (change === null) {
    return notObserved(assertion, {
      notObserved: "no snapshot of the binding at the row's start or end",
    });
  }
  const parts = [`binding ${change}`];
  let holds = change === assertion.change;
  if (slot.endBinding !== null && slot.endBinding !== undefined && change !== "unchanged") {
    parts.push(`registered at ${relativeTime(scope, Date.parse(slot.endBinding.registeredAt))}`);
  }
  for (const [field, name] of [
    ["permissionMode", "sessionPermissionMode"],
    ["effort", "sessionEffort"],
  ] as const) {
    const expected = assertion.carried?.[field];
    if (expected === undefined) continue;
    const actual = slot.endBinding?.carried[field] ?? null;
    parts.push(actual === null ? `carries no ${name}` : `carries ${name}=${actual}`);
    if (actual !== expected) holds = false;
  }
  // 两条标记的快照都读到了：这一处比较的来源是全的。
  return outcome(assertion, verdictOnRead({ holds }, true), parts.join("; "));
}

function windowFact(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "windowFact" }>,
): AssertionOutcome {
  const slot = scope.slot(assertion.slot);
  const handle = slot.endBinding?.handle;
  if (handle === undefined || slot.boundAtEnd === undefined) {
    return notObserved(assertion, { notObserved: "no binding at the row's end to judge" });
  }
  const before = scope.facts.records.filter((record) => recordTime(record) < scope.segment.until);
  if (!before.some((record) => record.event === "session-start" && record.sessionId === handle)) {
    return notObserved(assertion, {
      notObserved: "the start of the session bound at the row's end is not among the records read",
    });
  }
  const facts = scope.facts.runtime.sessionFacts(before);
  const value =
    assertion.fact === "switched"
      ? facts.movedOnFrom(handle, slot.boundAtEnd) !== null
      : facts.endedBy(handle) !== null;
  const incomplete = hookRecordsIncomplete(scope);
  return judged(
    assertion,
    verdictOnRead({ holds: value === assertion.is }, incomplete === null),
    `at the row's end the window is ${value ? "" : "not "}${assertion.fact === "switched" ? "switched to another conversation" : "on an ended session"}`,
    incomplete,
  );
}

/**
 * 段里碰过一个槽的次数：提示、`session-start`、助手为这个窗口留下的推送记录（M2：推进换过对话的窗口只有它看得见；
 * 助手只在推了或告诉 Controller 可以推时写这种记录，拒绝时不写，所以每一条都算碰过）、绑定变了。
 */
function untouched(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "untouched" }>,
): AssertionOutcome {
  const parts: string[] = [];
  const unknown: string[] = [];
  let touches = 0;
  const hooksIncomplete = hookRecordsIncomplete(scope);
  const nudgesIncomplete = nudgeRecordsIncomplete(scope);
  for (const name of assertion.slots) {
    const slot = scope.slot(name);
    const records = slotRecords(scope, name);
    const change = bindingChange(slot);
    const window = slot.window;
    const seen: string[] = [];
    if (isNotObserved(records)) unknown.push(`${name}: ${records.notObserved}`);
    else {
      const submitted = records.filter((record) => record.event === "user-prompt-submit").length;
      const started = records.filter((record) => record.event === "session-start").length;
      touches += submitted + started;
      seen.push(`${submitted} user-prompt-submit`, `${started} session-start`);
    }
    if (window === null) unknown.push(`${name}: the slot's window is not known`);
    else {
      const pushed = scope.facts.nudges.filter(
        (nudge) =>
          nudge.windowId === window.windowId && inSegment(scope.segment, Date.parse(nudge.sentAt)),
      ).length;
      touches += pushed;
      seen.push(`${pushed} helper push record(s)`);
    }
    if (change === null) unknown.push(`${name}: no snapshot of the binding`);
    else {
      if (change !== "unchanged") touches += 1;
      seen.push(`binding ${change}`);
    }
    parts.push(`${name}: ${seen.join(", ")}`);
  }
  const detail = parts.join("; ");
  const incomplete = hooksIncomplete ?? nudgesIncomplete;
  // 找到一次触碰是已超出的"恰好 0"：没读到的记录改变不了，`verdictOnRead` 照判不过。
  if (touches > 0) {
    return outcome(
      assertion,
      verdictOnRead({ found: touches, count: 0 }, incomplete === null),
      detail,
    );
  }
  if (unknown.length > 0) {
    return outcome(assertion, "not-observed", `${unknown.join("; ")}; read: ${detail}`);
  }
  return judged(
    assertion,
    verdictOnRead({ found: 0, count: 0 }, incomplete === null),
    detail,
    incomplete,
  );
}

function nudges(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "nudges" }>,
): AssertionOutcome {
  const window = scope.slot(assertion.slot).window;
  if (window === null) {
    return notObserved(assertion, { notObserved: "the slot's window is not known" });
  }
  const sent = scope.facts.nudges
    .filter((nudge) => nudge.windowId === window.windowId)
    .map((nudge) => Date.parse(nudge.sentAt))
    .filter((at) => inSegment(scope.segment, at))
    .sort((left, right) => left - right);
  return counted(
    assertion,
    assertion.count,
    sent.length,
    "nudge record(s)",
    nudgeRecordsIncomplete(scope),
    times(scope, sent),
  );
}

/** 槽在段里第一次以这次判定所用制品启动的时刻；没有为 null。 */
function startOf(scope: RowScope, slot: string): number | null | NotObserved {
  const records = slotRecords(scope, slot);
  if (isNotObserved(records)) return records;
  const digest = scope.facts.runtime.archive.candidate.manifestDigest;
  const found = records.find(
    (record) => record.event === "session-start" && record.artifactManifestDigest === digest,
  );
  return found === undefined ? null : recordTime(found);
}

function startOrder(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "startOrder" }>,
): AssertionOutcome {
  const incomplete = hookRecordsIncomplete(scope);
  const own = startOf(scope, assertion.slot);
  if (isNotObserved(own)) return notObserved(assertion, own);
  if (own === null) {
    return judged(
      assertion,
      verdictOnRead({ found: 0, count: { atLeast: 1 } }, incomplete === null),
      `${assertion.slot} has no session-start under this artifact; ${CANDIDATE_IS_THE_ROUND}`,
      incomplete,
    );
  }
  const parts = [
    `${assertion.slot} first starts under this artifact at ${relativeTime(scope, own)}`,
  ];
  const unknown: string[] = [];
  let earlier = 0;
  for (const other of assertion.before) {
    const theirs = startOf(scope, other);
    if (isNotObserved(theirs)) unknown.push(`${other}: ${theirs.notObserved}`);
    else if (theirs !== null && theirs <= own) {
      earlier += 1;
      parts.push(`${other} earlier at ${relativeTime(scope, theirs)}`);
    }
  }
  // 比的是各自的第一次启动：这个槽自己更早的一次启动没读到时，次序可能正好反过来（T2 修正轮评审 SF1），所以次序
  // 反了也经 `verdictOnRead`：读全了不过，没读全未观察。
  if (earlier > 0) {
    return judged(
      assertion,
      verdictOnRead({ holds: false }, incomplete === null),
      `${parts.join("; ")}; ${CANDIDATE_IS_THE_ROUND}`,
      incomplete,
    );
  }
  if (unknown.length > 0) {
    return outcome(assertion, "not-observed", `${unknown.join("; ")}; read: ${parts.join("; ")}`);
  }
  return judged(
    assertion,
    verdictOnRead({ found: earlier, count: 0 }, incomplete === null),
    parts.join("; "),
    incomplete,
  );
}

// ---- 用量、认领 ------------------------------------------------------------------

/**
 * `calls` 在四个抄来的成员上的过滤：要比的值、行里那一项，与行该带而没带它（成功的 inspect 都带槽与判断，除评审单元的
 * 读取之外每个成功的结果都带 `next`，责任方在而前沿不在是显示了"没有前沿"）。
 */
type CopiedFilter = readonly [
  string | undefined,
  (call: UsageCall) => string | null,
  (call: UsageCall) => boolean,
];

function isInspect(call: UsageCall): boolean {
  return (
    call.ok &&
    call.tool === "register_window_binding" &&
    (call.op ?? "").split(",").includes("operation=inspect")
  );
}

function calls(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "calls" }>,
): AssertionOutcome {
  // 槽只从判定这一刻的配置里找得到的窗口取：窗口不在配置里（例如它的工作树 pod 在这一轮里关掉了），按快照里的
  // 标识推出的槽可能是另一个窗口的（主 pod 的同一个角色），所以不判。
  const configured =
    assertion.slot === undefined || scope.facts.config === null
      ? []
      : configuredUsageSlots(scope.facts.config);
  const windowId =
    assertion.slot === undefined ? null : scope.slot(assertion.slot).window?.windowId;
  const slot =
    assertion.slot === undefined
      ? undefined
      : (configured.find(([entry]) => entry === windowId)?.[1] ?? null);
  if (slot === null) {
    return notObserved(assertion, {
      notObserved: `${assertion.slot ?? "the slot"} has no window with a usage slot in the configuration`,
    });
  }
  // 共用一个槽的窗口（工作树 pod 里同一个角色、同一个仓库的，主 pod 里同一个仓库的几个产品窗口）行分不出：数出来的
  // inspect 可能是另一个窗口的。
  const sharing = configured.filter(([, entry]) => entry === slot).length;
  if (sharing > 1) {
    return notObserved(assertion, {
      notObserved: `${sharing} configured windows share ${assertion.slot}'s usage slot, the lines cannot tell them apart`,
    });
  }
  const noNext = (call: UsageCall) => call.ok && call.nextOwner === null;
  const copied: readonly CopiedFilter[] = [
    [slot, (call) => call.window, (call) => isInspect(call) && call.window === null],
    [
      assertion.judgment,
      (call) => call.judgment,
      (call) => isInspect(call) && call.judgment === null,
    ],
    [assertion.next, (call) => call.next, noNext],
    [assertion.nextOwner, (call) => call.nextOwner, noNext],
  ];
  const filtered = scope.facts.usage.filter(
    (call) =>
      inSegment(scope.segment, call.at) &&
      call.tool === assertion.tool &&
      (assertion.op === undefined || (call.op ?? "").split(",").includes(assertion.op)) &&
      (assertion.ok === undefined || call.ok === assertion.ok) &&
      (assertion.reason === undefined || call.reason === assertion.reason),
  );
  const matching = filtered.filter((call) =>
    copied.every(([expected, of]) => expected === undefined || of(call) === expected),
  );
  // 行里没有那一项（更早的写入方、写入方丢掉的成员）不是对不上：这些行按没读到算，与来源没读全同样判。
  const lacking = filtered.filter((call) =>
    copied.some(([expected, , lacks]) => expected !== undefined && lacks(call)),
  ).length;
  const incomplete =
    [
      scope.facts.usageIncomplete,
      lacking === 0
        ? null
        : `${lacking} call(s) passing the other filters lack a member this row filters on`,
    ]
      .filter((part) => part !== null)
      .join("; ") || null;
  const what = [
    assertion.tool,
    assertion.op ?? null,
    assertion.ok === undefined ? null : assertion.ok ? "ok" : "refused",
    assertion.reason ?? null,
    assertion.slot === undefined ? null : `on ${assertion.slot}`,
    assertion.judgment === undefined ? null : `judging ${assertion.judgment}`,
    assertion.next === undefined ? null : `next ${assertion.next}`,
    assertion.nextOwner === undefined ? null : `owned by ${assertion.nextOwner}`,
  ]
    .filter((part) => part !== null)
    .join(" ");
  return counted(
    assertion,
    assertion.count,
    matching.length,
    `call(s) of ${what}`,
    incomplete,
    times(
      scope,
      matching.map((call) => call.at),
    ),
  );
}

function claims(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "claims" }>,
): AssertionOutcome {
  const slot = scope.slot(assertion.slot);
  const parts: string[] = [];
  const verdicts: AssertionVerdict[] = [];
  for (const [expected, actual, when] of [
    [assertion.atStart, slot.claimAtStart, "start"],
    [assertion.atEnd, slot.claimAtEnd, "end"],
  ] as const) {
    if (expected === undefined) continue;
    if (actual === undefined) {
      return notObserved(assertion, {
        notObserved: `no snapshot of the claim at the row's ${when}`,
      });
    }
    parts.push(`claim ${actual ? "present" : "absent"} at the ${when}`);
    verdicts.push(verdictOnRead({ holds: (expected === "present") === actual }, true));
  }
  let incomplete: string | null = null;
  if (assertion.forcedReleases !== undefined) {
    const window = slot.window;
    if (window === null)
      return notObserved(assertion, { notObserved: "the slot's window is not known" });
    const released = scope.facts.releases.filter(
      (release) =>
        release.windowId === window.windowId && inSegment(scope.segment, release.releasedAt),
    ).length;
    parts.push(
      `${released} forced-release receipt(s) (expected ${countText(assertion.forcedReleases)})`,
    );
    incomplete = scope.facts.releasesIncomplete;
    verdicts.push(
      verdictOnRead({ found: released, count: assertion.forcedReleases }, incomplete === null),
    );
  }
  return judged(assertion, combined(verdicts), parts.join("; "), incomplete);
}

// ---- Demand ----------------------------------------------------------------------

function eventsOf<Type extends TimedEvent["event"]["eventType"]>(
  events: readonly TimedEvent[],
  eventType: Type,
): Extract<TimedEvent["event"], { eventType: Type }>[] {
  return events
    .map((timed) => timed.event)
    .filter(
      (event): event is Extract<TimedEvent["event"], { eventType: Type }> =>
        event.eventType === eventType,
    );
}

/** 测试步骤引用的证据，分成恰是一次证据记录返回的那一对与别的。 */
function stepEvidence(scope: RowScope, events: readonly TimedEvent[]) {
  const pairs = new Set<string>();
  for (const event of eventsOf(events, "evidence.managed-evidence-recorded")) {
    const { evidenceId, payload } = event.data.manifest;
    if (evidenceId === undefined || payload === undefined) continue;
    const root = scope.facts.runtime.evidencePayloadRoot(evidenceId);
    for (const file of payload.treeManifest.files) pairs.add(`${root}/${file.ref}\0${file.digest}`);
  }
  let returned = 0;
  let other = 0;
  for (const event of eventsOf(events, "result.target-result-recorded")) {
    for (const step of event.data.result.report?.steps ?? []) {
      if (step.evidence === undefined) continue;
      if (pairs.has(`${step.evidence.ref}\0${step.evidence.digest}`)) returned += 1;
      else other += 1;
    }
  }
  return { returned, other };
}

function acceptedImplementations(events: readonly TimedEvent[]): number {
  const workTypes = new Map<string, string>();
  for (const event of eventsOf(events, "tasking.target-task-planned")) {
    workTypes.set(event.data.taskPackage.targetTaskId, event.data.taskPackage.workType);
  }
  const accepted = new Set<string>();
  for (const event of eventsOf(events, "review.target-result-decided")) {
    const { targetTaskId, decision } = event.data.decision;
    if (decision === "accept" && workTypes.get(targetTaskId) === "implementation") {
      accepted.add(targetTaskId);
    }
  }
  return accepted.size;
}

/** `escalate{harness-defect}` 能点名的失败分类（批 B4 的规则：本次没通过、判为步骤写错了或需要决定）。 */
const HARNESS_ESCALATION_CLASSIFICATIONS: ReadonlySet<string> = new Set([
  "harness-defect",
  "needs-decision",
]);

/**
 * 测试决定 `escalate{harness-defect}` 点名的步骤里，被审的那份结果判为没通过、失败分类是步骤写错了或需要决定的
 * 不同步骤（目标与步骤）数。
 */
function harnessEscalatedFailedSteps(events: readonly TimedEvent[]): number {
  const steps = new Map<string, readonly RuntimeTestStepRecord[]>();
  for (const event of eventsOf(events, "result.target-result-recorded")) {
    steps.set(event.data.result.targetResultId, event.data.result.report?.steps ?? []);
  }
  const named = new Set<string>();
  for (const event of eventsOf(events, "review.target-result-decided")) {
    const { decision, escalation, reviewed, targetTaskId } = event.data.decision;
    if (decision !== "escalate" || escalation?.classification !== "harness-defect") continue;
    const reported = steps.get(reviewed.targetResultId) ?? [];
    for (const stepId of escalation.stepIds ?? []) {
      const step = reported.find((entry) => entry.stepId === stepId);
      if (
        step !== undefined &&
        step.verdict !== "pass" &&
        HARNESS_ESCALATION_CLASSIFICATIONS.has(step.failure?.classification ?? "")
      ) {
        named.add(`${targetTaskId}\0${stepId}`);
      }
    }
  }
  return named.size;
}

function promptsAtImport(events: readonly TimedEvent[], key: "nudgePrompts" | "outsidePrompts") {
  return eventsOf(events, "result.target-result-recorded").reduce(
    (sum, event) => sum + (event.data.sessionPrompts?.[key] ?? 0),
    0,
  );
}

function numberMeasure(
  scope: RowScope,
  view: DemandView,
  measure: LiveDemandNumberMeasure,
): number | NotObserved {
  const events = view.demand.events;
  switch (measure) {
    case "implementation-accepted":
      return acceptedImplementations(events);
    case "steps-citing-returned-evidence":
      return stepEvidence(scope, events).returned;
    case "steps-citing-other-evidence":
      return stepEvidence(scope, events).other;
    case "nudge-prompts-at-import":
      return promptsAtImport(events, "nudgePrompts");
    case "outside-prompts-at-import":
      return promptsAtImport(events, "outsidePrompts");
    case "harness-escalated-failed-steps":
      return harnessEscalatedFailedSteps(events);
    default:
      break;
  }
  const measures = view.measures;
  if (measures === null) {
    return {
      notObserved: view.demand.open
        ? "the Demand is still open (wf metrics demands reads archives)"
        : "the archive could not be measured",
    };
  }
  const tests = measures.designTest.testTargets;
  const attempts = tests.flatMap((target) => target.attempts);
  switch (measure) {
    case "criteria":
    case "criteria-without-check": {
      const { criteria, keyedChecks } = measures.testing;
      if (criteria === null || keyedChecks === null) {
        return { notObserved: "the requirement package's criteria could not be read" };
      }
      return measure === "criteria" ? criteria : criteria - keyedChecks;
    }
    case "test-deliveries":
      return measures.B1.filter((delivery) => delivery.workType === "test").length;
    case "test-attempts":
      return attempts.length;
    case "test-step-verdicts":
      return tests.reduce(
        (sum, target) => sum + Object.values(target.stepVerdicts).reduce((a, b) => a + b, 0),
        0,
      );
    case "test-escalations":
      return attempts.filter((attempt) => attempt.decision === "escalate").length;
    case "escalations-answered":
      return measures.D2.escalations.answered;
    case "contract-replacements":
      return tests.filter((target) => target.contractReplacement).length;
    default:
      return tests.filter(
        (target) =>
          target.contractReplacement &&
          target.attempts.some((attempt) => attempt.decision === "accept"),
      ).length;
  }
}

async function demand(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "demand" }>,
): Promise<AssertionOutcome> {
  const view = await scope.demand();
  if (isNotObserved(view)) return notObserved(assertion, view);
  const started = `the Demand that started at ${relativeTime(scope, view.startedAt)}`;
  if ("count" in assertion) {
    const value = numberMeasure(scope, view, assertion.measure);
    if (isNotObserved(value)) return notObserved(assertion, value);
    // 有一个 Demand 读不出时 `scope.demand()` 已经交回未观察（`readDemandViews`，T2 修正轮评审 MF2）；读出的这一个
    // 的事件整份读出，量读不出时上面交回原因：这里的来源是全的。
    return counted(assertion, assertion.count, value, assertion.measure, null, ` in ${started}`);
  }
  const value =
    assertion.measure === "outcome"
      ? view.demand.open
        ? "open"
        : (view.measures?.outcome ?? null)
      : (view.measures?.B1[0]?.firstDisposition ?? (view.measures === null ? null : "none"));
  if (value === null) {
    return notObserved(assertion, { notObserved: "the Demand is not archived or not measurable" });
  }
  const holds =
    (assertion.equals === undefined || value === assertion.equals) &&
    (assertion.notEquals === undefined || value !== assertion.notEquals);
  const expected =
    assertion.equals !== undefined
      ? `expected ${assertion.equals}`
      : `expected not ${assertion.notEquals}`;
  return outcome(
    assertion,
    verdictOnRead({ holds }, true),
    `${assertion.measure} ${value} in ${started}; ${expected}`,
  );
}

async function landing(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "landing" }>,
): Promise<AssertionOutcome> {
  const view = await scope.demand();
  if (isNotObserved(view)) return notObserved(assertion, view);
  const delivery = deliveriesOf(scope.facts.runtime.archive, view.demand)[assertion.delivery - 1];
  if (delivery === undefined) {
    return notObserved(assertion, {
      notObserved: `the Demand has no delivery ${assertion.delivery}`,
    });
  }
  const hooks = await scope.facts.hostHooks(delivery.hostId);
  if (hooks === null)
    return notObserved(assertion, { notObserved: "the hook records could not be read" });
  // 两条落地规则读的是从开始标记之前一天起的全部记录与全部提示记录（D22）：这一行的 Demand 在开始标记之后开始，
  // 摘要或许可标识配得上它的投递的记录不会更早，更早的记录改变不了落地与否。这个范围里超过读取上限、或有读不出的
  // 文件时，落地与否都可能被没读到的记录改变（读不出的那一条可能就是准备之后的落地记录，T2 修正轮评审 MF1）。
  const unreadable = hooks.unreadable + hooks.promptUnreadable;
  if (!hooks.complete || !hooks.promptComplete || unreadable > 0) {
    return notObserved(assertion, {
      notObserved: `the hook records were not read completely (${unreadable} unreadable${
        hooks.complete && hooks.promptComplete
          ? ""
          : ", more than the reader takes from a day before the run began"
      })`,
    });
  }
  // 与别的 hook 谓词同一道保留期的检验（T2 修正轮第二次复看 SA）：段早于保留期时，落地记录可能已被修剪，
  // 找不到会话就成了"没落地"。
  const retention = hookRecordsIncomplete(scope);
  if (retention !== null) return notObserved(assertion, { notObserved: retention });
  const [sessionId] = sessionsOf(delivery, hooks);
  let server: "landed" | "not-landed" | "cannot-read" = "not-landed";
  let disagreement: string | null = null;
  if (sessionId !== undefined) {
    const helper = helperPick(hooks, delivery, sessionId);
    const serverPick = await serverLanding(
      scope.facts.runtime.archive,
      scope.facts.root,
      delivery,
      sessionId,
    );
    server = serverPick.verdict;
    disagreement = landingDisagreement(helper, serverPick);
  }
  // 服务端的读法读不出这个会话的记录：落地与否没有读到，不拿"读不出"去比。
  if (server === "cannot-read") {
    return notObserved(assertion, {
      notObserved: `delivery ${assertion.delivery}: the server-side reading could not read the session's records`,
    });
  }
  let holds = true;
  if (assertion.server !== undefined && server !== assertion.server) holds = false;
  if (assertion.disagreement !== undefined && disagreement !== assertion.disagreement)
    holds = false;
  return outcome(
    assertion,
    verdictOnRead({ holds }, true),
    `delivery ${assertion.delivery}: server ${server}; ${
      sessionId === undefined
        ? "no kept prompt record matches it"
        : disagreement === null
          ? "the helper's rule agrees"
          : `the rules disagree (${disagreement})`
    }`,
  );
}

/** 一个断言的判决与依据；段不能判时（没有结束标记、段是空的）为未观察。 */
export async function evaluateAssertion(
  scope: RowScope,
  assertion: LiveAssertion,
): Promise<AssertionOutcome> {
  if (scope.segment.problem !== null) {
    return notObserved(assertion, { notObserved: scope.segment.problem });
  }
  switch (assertion.kind) {
    case "sessionStarts":
      return sessionStarts(scope, assertion);
    case "sessionValue":
      return sessionValue(scope, assertion);
    case "binding":
      return binding(scope, assertion);
    case "windowFact":
      return windowFact(scope, assertion);
    case "untouched":
      return untouched(scope, assertion);
    case "prompts":
      return prompts(scope, assertion);
    case "nudges":
      return nudges(scope, assertion);
    case "calls":
      return calls(scope, assertion);
    case "claims":
      return claims(scope, assertion);
    case "startOrder":
      return startOrder(scope, assertion);
    case "demand":
      return demand(scope, assertion);
    case "landing":
      return landing(scope, assertion);
    case "saved":
      return outcome(assertion, "not-observed", `${SAVED_NOT_SUPPORTED} (${assertion.what})`);
  }
}
