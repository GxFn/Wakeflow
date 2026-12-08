MUST-FIX 0 / SHOULD-FIX 4 / NIT 9

# Review of 1.4.12 batch E1a, part A (items 1, 2, 3 and their text)

Reviewer: Opus, effort xhigh. Read against base `49c68291` + `lanes/e1a.patch` (the lane tree) and the dev tree at
`a00ccc7e` for T0c and R. `file:line` is base + patch unless it says dev. Breaks B1-B14 are listed under "What I ran".

## Findings

**S1 (SHOULD-FIX; item 2, attack 1; RC-16). The admission reads "binding differs" as "holder gone", but the release
gate admits two cases where the old session can come back, and the new `binding-changed` text says prepare in all.**
- `src/capabilities/endpoint/decide.ts:277-281`: `orphan || absent || holderGone || (expired && !alive)`. `absent`
  covers a desktop session that is only archived (`src/hosts/claude-code/claude-code-window-transport-ports.ts:194`)
  and an archived Codex thread (`src/hosts/codex/codex-window-transport-port.ts:27`); both can be resumed.
  `expired && !alive` holds with presence `unknown` (desktop `not-listed`, a list taken for another window).
- Before E1a the old session's import still went through after such a release and a replace: the import checks fence
  and phase, not the target window's binding (`src/capabilities/result-review/service.ts:1099-1117`). After E1a the
  new prepare replaces the current delivery and that import is refused `not-found/delivery-unknown` (`:424-432`),
  while a second session runs the same task in the same checkout. The patch's Codex walk is this case
  (`tests/capabilities/endpoint/relaunch-holding-delivery.test.ts:302`, landed test delivery, thread archived).
- On the judgment's path it cannot happen: `release-claim-and-launch` comes from rows 0, 3, 4; row 3 is absent and
  not resumable (desktop: no row in a list for this window; tmux: pane gone, and `helper close` runs first when bound).
- `assets/agent-text/skills/wakeflow-controller/references/refusals.md:102` (source
  `tooling/codegen/refusal-reference.ts:165-166`): "Unless its result was imported, prepare the target again ...
  whether that delivery has no outcome yet, was rejected before send, landed or stayed indeterminate".
- Smallest change: for a delivery that landed or stayed indeterminate, prepare only after the window's own steps
  released and replaced it; otherwise ask the user first (a conversation that comes back can no longer import).
  Register the residual on the release gate (archived counts as absent; `expired && !alive` with unknown presence).

**S2 (SHOULD-FIX; item 2, attack 2). Between `replace` and `prepare` nothing names the prepare.**
- `src/contracts/vocabulary/wakeflow-target-phases.ts:172-180, 221-230`: `host-effect-accepted` and
  `host-effect-indeterminate` (and the test pair) keep the frontier `RESULT_IMPORT` / `test-result-planning`. After
  the replace, status `next` names the target's import and inspect of the new window reads `nominal`/`none` (no claim
  any more). If the four steps stop after `replace` (context limit, `launch` error, interrupt), a fresh Controller
  waits for a target that no longer exists. `delivery-prepared` has an exit: its permit replay and record are refused
  `binding-changed`, whose text says prepare. T0c's `ownerHasStep` cannot see it (the owner has a step, in a gone
  session).
- Smallest change: one sentence under `release-claim-and-launch` in `windows-and-pods.md` ("if the steps stop after
  the window was replaced, prepare the target first: status still names the old delivery"), plus a register entry for
  a structural fix (the route or the judgment noticing that the current delivery names another binding).

**S3 (SHOULD-FIX; item 1; "a rule no test catches"). The guard that stops a live claim being taken over is untested.**
- `src/capabilities/delivery/service.ts:456` (`claimHandling === "release-authorized"`). Break B5 (cover any committed
  outcome) passes all ten delivery, endpoint and aggregate files I ran; no test in `tests/` expects `window-claimed`
  from the service. With the break, a prepare of target B of the same Demand takes over the window of target A whose
  delivery is accepted and being worked on (`deriveClaimBlocker` reclaims, `service.ts:423`).
- Smallest change: one level-2 case in `claim-after-committed-outcome.test.ts`: A accepted on the window, B's prepare
  on it refused `window-claimed:<A's target>`.

**S4 (SHOULD-FIX; item 2, attack 4). The new envelope's prompt never says an earlier session received the task.**
- Otherwise it is the right prompt: the implementation basis is carried from the replaced envelope
  (`service.ts:1166-1200`); a test target resends the same attempt with no new ordinal
  (`src/governance/demand/model/demand-aggregate-state-delivery.ts:126-160`), so its work set and carried passes are
  the attempt's own (E1b holds) and `maxAttempts` is untouched.
- For DE1 and a sent H36 the checkout may hold the lost session's changes; no shipped text tells the Controller to
  say so, and the target skill has no rule for unexplained changes.
- Smallest change: one sentence in `planning-and-delivery.md`: when a prepare replaces a delivery that was sent or
  landed, say in `authored.focus` that an earlier session received this task and may have left changes.

**N1.** Handback: entries `L07 DE1` and `H36` "reach no state". Their `when` still matches states, which now pass, so
the test fails "the expected failure L07 DE1 has a state that now passes" (run below). Deleting both is right.
**N2.** Handback, item 1: "the next rearm, and a prepare, succeed"; both tests rearm only
(`tests/capabilities/delivery/claim-after-committed-outcome.test.ts:65,107`).
**N3.** Handback, H36: a record after the replace is `binding-changed` only until the new prepare
(`service.ts:1780-1783`); after it, `delivery-unknown` (`:282-290`), as the walk asserts.
**N4.** `relaunch-holding-delivery.test.ts:53` says the old outcome and import are both `delivery-unknown`; only the
outcome is called. The import is what S1 turns on; one call would pin it.
**N5 (item 3; RC-05).** A push is any prompt in the landing session since the landing whose digest matches any nudge
record of this window: the phrase a restart carries (`return-to-session`, `recover-session-and-continue`) counts, and
so would a prompt equal to a legacy "Continue." record. The handback's "never counted as a nudge" for the desktop
automatic continue holds only while its text differs from every nudge text recorded for the window.
**N6.** `rejectedTargetRoute` (`service.ts:830-848`) now loads the route in the six in-flight phases before the
blockers, so a route refusal preempts `awaiting-decision` and `target-phase:<phase>` there. Harmless, unstated.
**N7 (crosses into R).** On integration, dev `docs/decisions/0034-*.md:144` must say 9 ask reasons, not 8. R takes
the vocabulary from `WAKEFLOW_WINDOW_ASK_REASONS` (dev `src/entrypoints/wakeflow-tool-usage-record.ts:234`) and
`stalled/ask-user/nudges-exhausted` is not the longest token, so the 497-byte pin holds.
**N8 (attack 7).** The E3 note lists three release terms; `holderGone` (`endpoint/decide.ts:280`) is the fourth.
**N9 (item 3).** "Never invented" rests on three lines that predate E1a and no test breaks
(`src/application/observation/window-delivery-facts.ts`): the completeness check (B13), the session filter (B11), the
window filter on nudge records (B9). They now also gate the limit; one row each in `window-delivery-facts.test.ts`.

## Verdict on item 2's way

Keep it, with conditions. A rearm would keep a delivery id and envelope naming the old binding and give one delivery a
second landing after an accepted outcome proved the first; a plan replacement would move target identity and the test
lineage for a lost window. The new envelope reuses the shape the rejected-before-send replacement already had:
`currentEnvelopeReplaceable` is a superset of the old guard and identical for the rejected phases, nothing persisted
moves, and the steps end in admitted calls on both transports (T0c's model agrees, below). Its one new exposure is a
replaced delivery that reached a session which can come back and then cannot import; on the judgment's path the release
proves that session gone, off it the text must not promise more (S1). Conditions: S1-S4 and the point 6 rebase items.

## Points 1 to 7

1. Ways the binding differs while the Demand is active, by reading: (a) release on `absent`, then replace/register -
   tmux pane gone or closed: gone; desktop no row for this window: gone; desktop or Codex archived: resumable (S1);
   (b) `expired && !alive` with `unknown` presence: may be alive and busy (S1); (c) `holderGone`: process ended;
   (d) orphan release: the claim names an unknown delivery, so it cannot strip an in-flight current delivery;
   (e) decommission then register: decommission refuses `claim-held` (`endpoint/decide.ts:239`), so (a)-(c) first;
   (f) pod close: refused `demand-active` (`src/capabilities/pod/decide.ts:146`); (g) transport switch: replace or
   decommission, same claim rule; (h) relocate keeps the binding id (`src/capabilities/endpoint/service.ts:1618-1621`);
   (i) register on an unregistered window with a claim (row 0; register does not read the claim): the prepare still
   meets `window-claimed:<delivery>` until a release; (j) a claim file lost outside Wakeflow: no release needed, out
   of contract. A returning old session: its outcome record and import are `delivery-unknown`, its records belong to a
   session the binding no longer names, its commits stay unobserved (L08 G1 reports that); nothing is counted twice,
   but its work is lost to Wakeflow and the checkout may have two writers. The rejected-before-send path never had
   this: that prompt never reached a session.
2. Readers of the abandoned delivery: route and `next` (S2 until the prepare, then the new delivery's frontier);
   demand judgment reads results and evidence, not deliveries; `work-claims-released`
   (`src/governance/demand/demand-verify-gates.ts:158-171`) reads claim files, the old one is gone; archive timeline
   (`src/governance/observation/demand-archive-timeline.ts`) follows the last delivery; the new envelope starts at
   generation 1, `after-rearm-exhausted` untouched; `tooling/metrics/demand-metrics.ts` counts two prepares (true);
   `next-adherence` calls the prepare `not-called-for` (true, S2's gap); archive-walk, census and round predicates read
   nothing that needs an outcome. Nothing newly false; no gate that can no longer pass.
3. Stored histories: before E1a the six phases had `prepare: "no"` and the aggregate refused them at
   `demand-aggregate-state-delivery.ts:387-392`, so no stored stream holds such a prepare; for the rejected phases
   `:98-101` equals the old `generation > LIMIT || binding differs`. No event, state member, snapshot, digest or
   version file is in the patch (the one Schema is the registration result, a tool result); the event-sourcing pins
   pass (25 of 25). The aggregate decides from `envelope.route.bindingId` (`:347`; test side `:137`) against
   `currentDelivery.bindingId`; the route is read from the binding store (`service.ts:830-848`) and re-checked after
   the claim (`:464-478`). A caller makes it true only by re-registering (replace needs no claim, register needs no
   binding) or by losing the claim file (1j).
4. S4. Implementation basis and test attempt as stated there; `testAttemptFor` (`service.ts:608-630`) returns the
   current attempt and the aggregate refuses a different one by digest (`:136-143`).
5. `releasingClaim` (`src/hosts/claude-code/claude-code-window-steps.ts:76-83`, tmux `:110`, desktop `:170`) renders
   for rows 0 (unregistered with claim), 3 (absent, not resumable, with claim) and 4 (checkout missing, with claim;
   refused `claim-active` on a present window, E3's entry). Phases: `delivery-prepared` (H36, not sent or sent),
   `host-effect-accepted` (DE1), `host-effect-indeterminate`, and `host-effect-rejected` only when its release was cut
   short (item 1). Before E1a the record step was what admitted the prepare for a not-sent `delivery-prepared`
   (rejected, then rejected + replaced); now the prepare is admitted there directly. No state needs it (T0c run).
   Codex gives no steps and is unchanged; the admission applies there through the Controller's own calls.
6. Run on a scratch merge (E1a + T0c's `wakeflowOutcomeRecording` + nudges in the dev fixture's `DELIVERIES`): the dev
   test fails on the first `L07 DE1` state ("has a state that now passes"). With both entries deleted, the helper
   `landed` (dev `:335-336`) becomes unused and fails `noUnusedLocals`; delete it too. Then the count is 742,272
   (from 656,256) and the test passes; `L03 E3 = L11 D3` keeps its pinned refusal. The dev product test counts 354,432
   (from 245,376); E1a's nudge laws and row test must move into dev's product test; ADR-0034 says 9 (N7).
7. True as far as it goes. Add `holderGone` (N8); E3's "closed with the user's agreement" must end in an `absent`
   observation that is not archived (S1); S2's gap applies to E3's order as well.

## Checklist (`docs/standards/review-checklist.md`, committed copy, in order)

RC-01 no: the changed Schema is a tool result; part A writes no new persisted key. RC-02 no. RC-03 no: no tool
description or request Schema. RC-04 yes: steps arrive in the inspect result, so an old session gets the new list; an
old session following the old `window-claimed` replay still succeeds (the replay releases, `service.ts:1650`). RC-05 yes:
N5. RC-06 no. RC-07 no. RC-08 yes: only a tool step removed, both transports in one batch, launch values untouched.
RC-09 no. RC-10 no. RC-11 yes: the Y34 sentence states only that a refused command sent nothing; inside the "Under the
tmux transport" paragraph. RC-12 yes: the `stalled` row reads the inspect judgment, not status. RC-13 no. RC-14 no:
references 405/126/390 lines, limit 490. RC-15 yes: identical lines in both lane artifacts. RC-16 yes: S1; no tool
description names the two reasons; no stale `prepareDependsOnRearm` / `rejectedEnvelopeReplaceable`. RC-17 no.
RC-18 yes: the removed and renamed functions appear in no registry or allowlist. RC-19 one comment inside the phase
table object, same form as its neighbours; covered by the handback's `wf handoff`, not rebuilt by me. RC-20 no. RC-21
not for a patch (the fix pass's commits need a `build:` commit). RC-22 no. RC-26 yes: walks write hook records through
the real observer; `nudge-limit.test.ts` writes the helper's nudge file raw with a comment, its shape pinned by
`tests/hosts/claude-code/claude-code-desktop-asset.test.ts`. RC-27 no (first review). RC-23, RC-24, RC-25 no.

## What I ran

Copies of the lane tree without `.git` in my scratch directory, Node 26.13.1, `tsc -b tooling tests`, focused runs one
at a time. Baseline: 16 files, 88 of 88. Event-sourcing pins and replays: 8 files, 25 of 25. T0c merge: above.
Breaks (restored after each): B1 decide admits in-flight on the same binding - caught (decide, service, Codex walk,
two race tests, phase table). B2 aggregate admits on the same binding - caught by the aggregate test only. B3 slice
always "binding replaced" - caught (6). B4 cover always false - caught (claim test 2). B5 cover ignores
`claimHandling` - NOT caught (S3). B6 record step back - caught (3 walks, 2 step tests). B7 limit `>` - caught
(product, nudge-limit, row). B8 nudges include outside prompts - not caught, equivalent (`stalled` needs zero outside,
`window-judgment.ts:272`). B9, B11, B13 - not caught, lines predate E1a (N9). B10 rework basis dropped - caught only
by `tests/capabilities/result-review/service-import-and-callback.test.ts:421` (shared line). B12 release takes the
signal - caught (claim test 1). B14 cover without digest - not caught, redundant with the unique claim id.
Note for the other reviewer: until 21:30 my B1-B6 ran in a scratch `lane` directory another agent also used; they
touched `delivery/decide.ts`, `delivery/service.ts`, the aggregate delivery file and the steps file. B7 onward ran in
a private copy.

## What I could not check

The full gate, `tests/artifacts`, the smoke and the scenario chain (no rebuild, focused runs only). Any live host:
a deleted versus archived desktop session, a resumed archived session importing after the new prepare (S1 is by
reading), the desktop automatic continue. The dev product test with E1a's laws merged in. Items 4 to 11.
