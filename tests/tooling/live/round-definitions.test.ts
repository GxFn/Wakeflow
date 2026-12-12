/**
 * 级别 0（纯逻辑，放在 tests/tooling 下是因为被测的是维护者工具）：提交的现场一轮（`tooling/live/rounds/`）的定义，按
 * 导入读，不按路径读（RC-17）。
 *
 * - 每一轮的行 id 钉住：跨版本不变，退役的不复用；改一行的 id 等于新加一行、退掉一行，这里要一并改。
 * - 行 id 在一轮里唯一、合文法；目录里的一轮 id 唯一。补充一轮（`tmux-1.4.11-supplement`，批 T3）重走的行与 tmux
 *   一轮里同名，做同一件事：断言与改正之后的那一行相同（那一行要存下的工具结果除外），那一行的陈述它都有。
 * - 声明的类与断言推出的一致（有 `saved` 为 2，没有断言为 3，其余为 1）。
 * - 断言用到的槽都声明了；读 Demand 的断言（`demand`、`landing`）所在的行点名了读哪个 Demand。`defineRound` 在导入
 *   时就拒绝违反这几条的定义（这里也逐条摆一份坏定义看它拒绝）。
 * - 封闭的谓词清单里每一个都有一行用它（决定第 2 条：不建没有行用的谓词）；清单是联合 `LiveAssertion["kind"]`，下面
 *   那张表按 `Record` 的键写出它，多一个少一个类型检查都拦下。Demand 的量也一样（T2 评审 S7(b)：没有行用的量去掉；
 *   每个量一例通过、一例不过的判定在 `round-check.test.ts`、`round-demand.load.test.ts` 与
 *   `tests/tooling/metrics/archive-metrics.load.test.ts`）。
 */
import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { test } from "node:test";
import { LIVE_ROUNDS, liveRoundById } from "../../../tooling/live/round-catalog.js";
import {
  defineRound,
  derivedRowClass,
  type LiveAssertion,
  type LiveDemandNumberMeasure,
  type LiveDemandTextMeasure,
  type LiveRow,
  slotsOfAssertion,
} from "../../../tooling/live/round-vocabulary.js";

/** 谓词的封闭清单，逐个写出：键必须恰是联合的成员。 */
const KINDS: Readonly<Record<LiveAssertion["kind"], true>> = {
  sessionStarts: true,
  sessionValue: true,
  binding: true,
  windowFact: true,
  untouched: true,
  prompts: true,
  nudges: true,
  calls: true,
  claims: true,
  startOrder: true,
  demand: true,
  landing: true,
  saved: true,
};

/** Demand 的量的封闭清单，数与字两种，同上逐个写出。 */
const MEASURES: Readonly<Record<LiveDemandNumberMeasure | LiveDemandTextMeasure, true>> = {
  criteria: true,
  "criteria-without-check": true,
  "implementation-accepted": true,
  "test-deliveries": true,
  "test-attempts": true,
  "test-step-verdicts": true,
  "test-escalations": true,
  "escalations-answered": true,
  "contract-replacements": true,
  "replacement-accepted": true,
  "steps-citing-returned-evidence": true,
  "steps-citing-other-evidence": true,
  "nudge-prompts-at-import": true,
  "outside-prompts-at-import": true,
  "harness-escalated-failed-steps": true,
  outcome: true,
  "first-delivery-disposition": true,
};

const PINNED: Readonly<Record<string, readonly string[]>> = {
  "tmux-1.4.11": [
    "choice.manual-kept-through-clear-adopt-relaunch",
    "choice.manual-kept-through-second-relaunch-without-turn",
    "choice.looser-session-mode-tightened",
    "choice.plan-mode-not-kept",
    "choice.unchanged-window-follows-first-effort-change",
    "choice.unchanged-window-follows-second-effort-change",
    "host.resume-leaves-bound-session-running",
    "window.switched-routed-to-user",
    "window.switched-prepare-refused",
    "window.switched-conversation-ended",
    "window.switched-then-cleared-not-adopted",
    "text.continue-phrase-recorded-as-nudge",
    "update.controller-first-busy-window-after-its-result",
    "claim.orphan-released",
    "window.checkout-missing",
    "window.opened-unregistered-registered",
    "window.cleared-holding-work-undo-clear",
    "delivery.after-tmux-server-restart",
    "delivery.l32-already-landed-before-prepare",
    "delivery.l32-same-prompt-twice",
    "window.helper-refuses-non-controller",
  ],
  "walk-1.4.11": [
    "walk.package-check-per-criterion",
    "walk.implementation-to-test-delivery",
    "walk.step-evidence-cites-returned-pairs",
    "walk.wrong-step-way-out",
    "walk.test-half-read",
  ],
  "desktop-1.4.11": [
    "desktop.update-sentences",
    "desktop.reload-plugins",
    "desktop.update-restore-rereads",
    "desktop.cleared-no-work-adopted",
    "desktop.user-choices-on-relaunch",
    "desktop.quick-demand",
    "desktop.cleared-holding-work",
    "desktop.stalled-nudge-and-idle-end",
    "host.desktop-process-per-session",
  ],
  "tmux-1.4.11-supplement": [
    "text.continue-phrase-recorded-as-nudge",
    "update.controller-first-busy-window-after-its-result",
    "window.cleared-holding-work-undo-clear",
    "delivery.after-tmux-server-restart",
    "window.callback-form-preapproved",
  ],
  "tmux-1.4.12": [
    "window.switched-routed-to-user",
    "update.controller-first-busy-window-after-its-result",
    "text.continue-phrase-recorded-as-nudge",
    "window.cleared-before-send-quiet-return",
    "window.absent-before-send-resume-adopted",
    "window.absent-after-landing-resumed-once",
    "planning.dependency-gap-and-independent-escalation",
    "verify.edited-managed-block-left-to-user",
    "pod.primary-registers-in-order",
    "pod.controller-claims-and-tests-in-own-pod",
    "window.checkout-missing",
    "pod.unsent-withdrawn-before-relaunch",
    "pod.landed-reprepared-after-replacement",
    "pod.primary-retires-and-disposes",
    "choice.manual-kept-through-clear-adopt-relaunch",
    "window.cleared-holding-work-undo-clear",
  ],
  "walk-1.4.12": [
    "walk.package-check-per-criterion",
    "walk.implementation-to-test-delivery",
    "walk.step-evidence-cites-returned-pairs",
    "walk.wrong-step-way-out",
    "walk.test-half-read",
  ],
  "desktop-1.4.12": [
    "desktop.update-restore-rereads",
    "desktop.stale-work-restored-with-continue",
    "desktop.quick-demand",
    "desktop.cleared-holding-work",
    "desktop.cleared-no-work-adopted",
    "desktop.user-choices-on-relaunch",
    "desktop.stalled-nudge-and-idle-end",
    "desktop.pod-primary-registers-in-order",
    "desktop.pod-controller-claims-and-tests-in-own-pod",
    "desktop.pod-open-window-missing-checkout",
    "desktop.pod-landed-reprepared-after-replacement",
    "desktop.pod-primary-retires-and-disposes",
  ],
};

test("each committed round keeps its pinned, unique row ids and the catalogue names each round once", () => {
  deepEqual(
    LIVE_ROUNDS.map((round) => round.id),
    Object.keys(PINNED),
  );
  for (const round of LIVE_ROUNDS) {
    const ids = round.rows.map((row) => row.id);
    deepEqual(ids, PINNED[round.id], round.id);
    equal(new Set(ids).size, ids.length, round.id);
    for (const id of ids) ok(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/u.test(id), id);
    equal(liveRoundById(round.id), round);
  }
  equal(liveRoundById("tmux-1.4.10"), null);
});

test("every row's declared class matches its assertions, its slots are declared, and rows reading a Demand name one", () => {
  for (const round of LIVE_ROUNDS) {
    for (const row of round.rows) {
      equal(row.class, derivedRowClass(row), row.id);
      for (const assertion of row.assert) {
        for (const slot of slotsOfAssertion(assertion)) {
          ok(round.slots[slot] !== undefined, `${row.id}: slot ${slot}`);
        }
        if (assertion.kind === "demand" || assertion.kind === "landing") {
          ok(row.demand !== undefined, `${row.id}: ${assertion.kind} without a Demand`);
        }
      }
      for (const key of Object.keys(row.attest ?? {})) ok(/^[a-z]+(?:-[a-z]+)*$/u.test(key), key);
      ok(row.setup.length > 0 && row.title.length > 0, row.id);
    }
    const roles = Object.values(round.slots);
    for (const role of ["controller", "design", "test"] as const) {
      ok(roles.filter((entry) => entry === role).length <= 1, `${round.id}: one ${role} slot`);
    }
  }
});

test("every predicate of the closed vocabulary is used by a committed row, and a kept choice is only ever asserted as kept", () => {
  const used = new Set(
    LIVE_ROUNDS.flatMap((round) => round.rows.flatMap((row) => row.assert.map((a) => a.kind))),
  );
  deepEqual(Object.keys(KINDS).sort(), [...used].sort());
  // "使用者的选择留住了"的那一行用 `kept`（判定同时要求它与配置不同，RC-05），不用 `equals`。
  const kept = LIVE_ROUNDS.flatMap((round) =>
    round.rows.filter((row) =>
      row.assert.some(
        (assertion) =>
          assertion.kind === "sessionValue" &&
          assertion.pick === "after-last-start" &&
          "kept" in assertion.expect,
      ),
    ),
  ).map((row) => row.id);
  deepEqual(kept, [
    "choice.manual-kept-through-second-relaunch-without-turn",
    "window.cleared-holding-work-undo-clear",
    "delivery.after-tmux-server-restart",
    "desktop.user-choices-on-relaunch",
    "window.cleared-holding-work-undo-clear",
    "delivery.after-tmux-server-restart",
    "choice.manual-kept-through-clear-adopt-relaunch",
    "window.cleared-holding-work-undo-clear",
    "desktop.user-choices-on-relaunch",
  ]);
});

test("a row the supplement drives again asserts what the same row of the tmux round asserts and keeps its statements", () => {
  const tmux = liveRoundById("tmux-1.4.11");
  const supplement = liveRoundById("tmux-1.4.11-supplement");
  ok(tmux !== null && supplement !== null);
  const again = supplement.rows.filter((row) => tmux.rows.some((entry) => entry.id === row.id));
  deepEqual(
    again.map((row) => row.id),
    PINNED["tmux-1.4.11-supplement"]?.slice(0, 4),
  );
  for (const row of again) {
    const original: LiveRow | undefined = tmux.rows.find((entry) => entry.id === row.id);
    ok(original !== undefined, row.id);
    deepEqual(
      row.assert,
      original.assert.filter((assertion: LiveAssertion) => assertion.kind !== "saved"),
      row.id,
    );
    for (const key of Object.keys(original.attest ?? {})) {
      ok(row.attest?.[key] !== undefined, `${row.id}: ${key}`);
    }
  }
});

test("every Demand measure of the closed vocabulary is used by a committed row", () => {
  const used = new Set(
    LIVE_ROUNDS.flatMap((round) =>
      round.rows.flatMap((row) =>
        row.assert.flatMap((assertion) => (assertion.kind === "demand" ? [assertion.measure] : [])),
      ),
    ),
  );
  deepEqual(Object.keys(MEASURES).sort(), [...used].sort());
});

test("a round definition that breaks a rule the type checker cannot see is refused when it is defined", () => {
  const row = (overrides: Partial<LiveRow>): LiveRow => ({
    id: "row.one",
    title: "one",
    class: 1,
    setup: "do it",
    assert: [{ kind: "nudges", slot: "P1", count: 1 }],
    ...overrides,
  });
  const round = (rows: readonly LiveRow[]) =>
    defineRound({ id: "bad", title: "bad", transport: "tmux", slots: { P1: "product" }, rows });
  equal(round([row({})]).rows.length, 1);
  for (const [rows, problem] of [
    [[row({}), row({})], "duplicate"],
    [[row({ id: "Row One" })], "id"],
    [[row({ class: 2 })], "class"],
    [[row({ assert: [{ kind: "nudges", slot: "P9", count: 1 }] })], "slot"],
    [[row({ assert: [{ kind: "calls", tool: "status", slot: "P9", count: 1 }] })], "slot"],
    [[row({ assert: [{ kind: "demand", measure: "criteria", count: 1 }] })], "demand"],
  ] as const) {
    throws(() => round(rows), new RegExp(`: ${problem}$`, "u"), problem);
  }
});
