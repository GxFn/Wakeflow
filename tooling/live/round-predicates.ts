import type { TimedEvent } from "../metrics/archive-reading.js";
import type { RuntimeHookRecord } from "../metrics/archive-runtime.js";
import {
  deliveriesOf,
  helperPick,
  landingDisagreement,
  serverLanding,
  sessionsOf,
} from "../metrics/workspace-census.js";
import {
  beyondRetention,
  type DemandView,
  inSegment,
  isNotObserved,
  type NotObserved,
  type RowScope,
  type SlotScope,
  slotRecords,
} from "./round-facts.js";
import type {
  LiveAssertion,
  LiveCount,
  LiveDemandNumberMeasure,
  LiveValueExpectation,
} from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：每个谓词怎么判（设计说明第 2 节的表，范围按决定第 2 条收窄到这一版两轮用得到的）。
 *
 * 每个断言给出判决（通过 / 不过 / 未观察）与一句依据：记录的种类、个数、相对段首的 `+mm:ss`，从不带会话、窗口、
 * 认领、投递或 Demand 的标识，也不带路径。依据只用这里自己写的词与运行时的封闭词汇（事件名、来源、取值）。
 */

export type AssertionVerdict = "passed" | "failed" | "not-observed";

export interface AssertionOutcome {
  readonly kind: LiveAssertion["kind"];
  readonly verdict: AssertionVerdict;
  readonly detail: string;
}

/** `saved` 的固定原因（决定第 1 条）。 */
export const SAVED_NOT_SUPPORTED = "needs a saved tool result, not supported in this version";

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

function countText(count: LiveCount): string {
  if (typeof count === "number") return `exactly ${count}`;
  return "atLeast" in count ? `at least ${count.atLeast}` : `at most ${count.atMost}`;
}

function countHolds(count: LiveCount, value: number): boolean {
  if (typeof count === "number") return value === count;
  return "atLeast" in count ? value >= count.atLeast : value <= count.atMost;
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

function counted(
  assertion: LiveAssertion,
  count: LiveCount,
  value: number,
  what: string,
  suffix = "",
): AssertionOutcome {
  return outcome(
    assertion,
    countHolds(count, value) ? "passed" : "failed",
    `${value} ${what}${suffix} (expected ${countText(count)})`,
  );
}

function recordTime(record: RuntimeHookRecord): number {
  return Date.parse(record.recordedAt);
}

/** 槽的会话在段里的记录，连带保留期的检查。 */
function recordsOf(scope: RowScope, slot: string): readonly RuntimeHookRecord[] | NotObserved {
  return beyondRetention(scope) ?? slotRecords(scope, slot);
}

// ---- hook 记录上的谓词 ---------------------------------------------------------------

function sessionStarts(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "sessionStarts" }>,
): AssertionOutcome {
  const records = recordsOf(scope, assertion.slot);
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
  return counted(
    assertion,
    assertion.count,
    starts.length,
    what,
    times(scope, starts.map(recordTime)),
  );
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
  const records = recordsOf(scope, assertion.slot);
  if (isNotObserved(records)) return notObserved(assertion, records);
  const lastStart = records.findLast((record) => record.event === "session-start");
  if (lastStart === undefined) {
    return notObserved(assertion, { notObserved: "no session-start in the segment" });
  }
  const startAt = recordTime(lastStart);
  const carrying = records.filter((record) => fieldOf(record, assertion.field) !== null);
  const picked =
    assertion.pick === "after-last-start"
      ? carrying.find((record) => recordTime(record) > startAt)
      : carrying.findLast((record) => recordTime(record) < startAt);
  if (picked === undefined) {
    return notObserved(assertion, {
      notObserved: `no record carries ${assertion.field} ${assertion.pick === "after-last-start" ? "after" : "before"} the last session-start (${relativeTime(scope, startAt)})`,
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
  return outcome(
    assertion,
    holds[0] ? "passed" : "failed",
    `${assertion.field} ${value} on ${picked.event} at ${relativeTime(scope, recordTime(picked))}; ${holds[1]}`,
  );
}

function prompts(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "prompts" }>,
): AssertionOutcome {
  const records = recordsOf(scope, assertion.slot);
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
  return outcome(assertion, holds ? "passed" : "failed", parts.join("; "));
}

function windowFact(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "windowFact" }>,
): AssertionOutcome {
  const retention = beyondRetention(scope);
  if (retention !== null) return notObserved(assertion, retention);
  const slot = scope.slot(assertion.slot);
  const handle = slot.endBinding?.handle;
  if (handle === undefined || slot.boundAtEnd === undefined) {
    return notObserved(assertion, { notObserved: "no binding at the row's end to judge" });
  }
  const facts = scope.facts.runtime.sessionFacts(
    scope.facts.records.filter((record) => recordTime(record) < scope.segment.until),
  );
  const value =
    assertion.fact === "switched"
      ? facts.movedOnFrom(handle, slot.boundAtEnd) !== null
      : facts.endedBy(handle) !== null;
  return outcome(
    assertion,
    value === assertion.is ? "passed" : "failed",
    `at the row's end the window is ${value ? "" : "not "}${assertion.fact === "switched" ? "switched to another conversation" : "on an ended session"}`,
  );
}

function untouched(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "untouched" }>,
): AssertionOutcome {
  const parts: string[] = [];
  let holds = true;
  for (const name of assertion.slots) {
    const records = recordsOf(scope, name);
    if (isNotObserved(records)) return notObserved(assertion, records);
    const change = bindingChange(scope.slot(name));
    if (change === null) {
      return notObserved(assertion, { notObserved: `no snapshot of ${name}'s binding` });
    }
    const submitted = records.filter((record) => record.event === "user-prompt-submit").length;
    const started = records.filter((record) => record.event === "session-start").length;
    if (submitted > 0 || started > 0 || change !== "unchanged") holds = false;
    parts.push(
      `${name}: ${submitted} user-prompt-submit, ${started} session-start, binding ${change}`,
    );
  }
  return outcome(assertion, holds ? "passed" : "failed", parts.join("; "));
}

function nudges(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "nudges" }>,
): AssertionOutcome {
  const window = scope.slot(assertion.slot).window;
  if (window === null) {
    return notObserved(assertion, { notObserved: "the slot's window is not known" });
  }
  if (scope.segment.from < scope.facts.now - scope.facts.runtime.hookRetentionMilliseconds) {
    return notObserved(assertion, {
      notObserved: "the segment is older than the 30-day retention of helper records",
    });
  }
  const sent = scope.facts.nudges
    .filter((nudge) => nudge.windowId === window.windowId)
    .map((nudge) => Date.parse(nudge.sentAt))
    .filter((at) => inSegment(scope.segment, at))
    .sort((left, right) => left - right);
  return counted(assertion, assertion.count, sent.length, "nudge record(s)", times(scope, sent));
}

function startOf(scope: RowScope, slot: string): number | null | NotObserved {
  const records = recordsOf(scope, slot);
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
  const own = startOf(scope, assertion.slot);
  if (isNotObserved(own)) return notObserved(assertion, own);
  if (own === null) {
    return outcome(
      assertion,
      "failed",
      `${assertion.slot} has no session-start under this artifact`,
    );
  }
  const parts = [
    `${assertion.slot} first starts under this artifact at ${relativeTime(scope, own)}`,
  ];
  let holds = true;
  for (const other of assertion.before ?? []) {
    const theirs = startOf(scope, other);
    if (isNotObserved(theirs)) return notObserved(assertion, theirs);
    if (theirs !== null && theirs <= own) {
      holds = false;
      parts.push(`${other} earlier at ${relativeTime(scope, theirs)}`);
    }
  }
  if (assertion.afterCall !== undefined) {
    const { tool, ok } = assertion.afterCall;
    const call = scope.facts.usage.find(
      (entry) => entry.tool === tool && entry.ok === ok && inSegment(scope.segment, entry.at),
    );
    if (call === undefined) {
      if (holds) {
        return notObserved(assertion, { notObserved: `no ${tool} call in the segment` });
      }
    } else {
      parts.push(`first ${tool} at ${relativeTime(scope, call.at)}`);
      if (call.at > own) holds = false;
    }
  }
  return outcome(assertion, holds ? "passed" : "failed", parts.join("; "));
}

// ---- 用量、认领 ------------------------------------------------------------------

function calls(
  scope: RowScope,
  assertion: Extract<LiveAssertion, { kind: "calls" }>,
): AssertionOutcome {
  const matching = scope.facts.usage.filter(
    (call) =>
      inSegment(scope.segment, call.at) &&
      call.tool === assertion.tool &&
      (assertion.op === undefined || (call.op ?? "").split(",").includes(assertion.op)) &&
      (assertion.ok === undefined || call.ok === assertion.ok) &&
      (assertion.reason === undefined || call.reason === assertion.reason) &&
      (assertion.role === undefined || call.role === assertion.role),
  );
  const what = [
    assertion.tool,
    assertion.op ?? null,
    assertion.ok === undefined ? null : assertion.ok ? "ok" : "refused",
    assertion.reason ?? null,
    assertion.role === undefined ? null : `by ${assertion.role}`,
  ]
    .filter((part) => part !== null)
    .join(" ");
  return counted(
    assertion,
    assertion.count,
    matching.length,
    `call(s) of ${what}`,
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
  let holds = true;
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
    if ((expected === "present") !== actual) holds = false;
  }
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
    if (!countHolds(assertion.forcedReleases, released)) holds = false;
  }
  return outcome(assertion, holds ? "passed" : "failed", parts.join("; "));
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
    return counted(assertion, assertion.count, value, assertion.measure, ` in ${started}`);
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
    holds ? "passed" : "failed",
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
  let holds = true;
  if (assertion.server !== undefined && server !== assertion.server) holds = false;
  if (assertion.disagreement !== undefined && disagreement !== assertion.disagreement)
    holds = false;
  return outcome(
    assertion,
    holds ? "passed" : "failed",
    `delivery ${assertion.delivery}: server ${server}; ${
      sessionId === undefined
        ? "no kept prompt record matches it"
        : disagreement === null
          ? "the helper's rule agrees"
          : `the rules disagree (${disagreement})`
    }`,
  );
}

/** 一个断言的判决与依据。 */
export async function evaluateAssertion(
  scope: RowScope,
  assertion: LiveAssertion,
): Promise<AssertionOutcome> {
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
