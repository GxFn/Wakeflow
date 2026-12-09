MUST-FIX 0 / SHOULD-FIX 2 / NIT 8

# Review of 1.4.12 batch E3b (window judgment and the endpoint's `next`)

Reviewer: Opus, effort xhigh; did not write the batch. Tree: `git archive 4d82e737` plus `lanes/e3b-v1.patch`
(sha256 `58db2c4e...`, 36 files, applied clean) in a fresh scratch directory; Node 26.13.1. Line numbers are on that
tree.

## Findings

**S1 - SHOULD-FIX: the withdraw records `rejected-before-send` for a delivery that was sent, and on desktop leaves the
old session holding the task** (`src/application/observation/window-judgment.ts:244-250`,
`src/application/observation/window-delivery-facts.ts:51-75`, `windows-and-pods.md` checkout-missing cell).
In `relaunchMissingCheckout`, "not landed" means "no accepted outcome recorded". That includes a delivery that was sent
and came back `indeterminate`. The shipped text then says "`sent` comes back `indeterminate`: inspect again and resolve
it `rejected-before-send`". `resolutionDecision` (`src/capabilities/delivery/decide.ts:102-121`) admits that without
reading landing records, so it is admitted even when the prompt reached the session, or when a landing record arrived
after the first record (a queued prompt). Shown by run: `checkout-missing-withdraw.test.ts` test 2 records it with the
rationale "no landing record arrived" and goes on. The same steps file says the opposite for the same epistemic state
on an absent window: E1a records no old outcome because "落没落地无从断定" (`claude-code-window-steps.ts:23-25`).
On tmux the steps close the old pane, so only the record is false. On desktop the steps do not stop the old session
(`withdrawingDelivery(desktopLaunch)`, no archive step; decision 4), so it keeps the task. Its import is refused later
(`result-review/service.ts:460` `delivery-unknown` after the new prepare, `:709` `outcome-rejected` before), but its turn
runs in the checkout path the relaunch re-creates. I read the double from the code; it is not run. How often: status
routes the withdraw ahead of the send, so this needs a send just before or after the checkout was removed.
Smallest change (needs the maintainer's word, because it narrows decision 5's "not landed" to "never sent"):
`readDeliveryFacts` reads "cannot say" when this generation's latest outcome is `indeterminate` (about 3 lines). The row
then asks `checkout-missing-holding-work`. The user closes or archives the old session, and the absent row's
`release-claim-and-launch` plus E1a's after-binding-replaced prepare take over with no false record. No other reader
moves (`deliveredWorkInFlight` and `stalled` already treat null like a null landing). Then drop "resolve it
`rejected-before-send`" from the cell and its pin in `agent-text-claims-and-choices.test.ts`. If this is not taken,
register the desktop double beside E3c's L04 C1, which must ask before a withdraw on a present desktop window.

**S2 - SHOULD-FIX: the shipped text states as fact a host behaviour that Wakeflow's own observer is built to avoid**
(`windows-and-pods.md` checkout-missing cell, "(its session writes no records once its folder is gone)", pinned in
`tests/artifacts/agent-text-claims-and-choices.test.ts`; handback "Fact found by the walk"; RC-11). With the cwd gone,
the observer falls back to `CLAUDE_PROJECT_DIR` (`src/entrypoints/wakeflow-hook-workspaces.ts:255-266`), and
`tests/entrypoints/wakeflow-hook-observer.test.ts:487` shows a `session-end` still landing that way. The walk's fixture
runs the observer with `env: {}` (`tests/support/observed-hook-record.ts:106`). So "writes nothing" holds only when the
host gives no usable `CLAUDE_PROJECT_DIR`, and what Claude Code sets in a `--worktree` session (tmux or desktop) has
not been measured. The handback's proposed register line rests on the same claim, as does
`checkout-missing-holding-work.test.ts` asserting status unchanged after the close. Smallest change: drop the
parenthetical, or say "it may write no records", and keep "inspect it with a fresh observation", which is right either
way. Replace the register line with a live-round row: remove a pod checkout, send, close, and see whether landing and
session-end records arrive. That also bounds S1: if the fallback works, a late landing is recorded `accepted` and the
row asks.

Nits (one line each):
- N1 `window-judgment.ts:271-277`: a cleared tmux window holding work on a `working` screen gets `return-to-session(-quietly)`, which the helper refuses `window-busy` (`restartByHelper` waits); the handback's H34 line "returns only when it is idle" overclaims.
- N2 `tmux.mjs:252-253,1198-1201`: `--no-continue` is accepted without `--undo-clear`, and `--text` beside it is dropped, both silently.
- N3 `windows-and-pods.md:112-113`: "a recorded outcome that keeps the claim ends the steps there" names no next move; the record result's own `next` is `implementation-target-result-import` (owner `target`, `landing-evidence-missing`) while status names the window (probe run). Add "inspect it again".
- N4 `window-judgment.ts:35-37`: "投递事实读不出时…第 8 行会让它继续" is false while the facts stay unreadable (landing record past 30 days, damaged, inventory over 16,384), since row 8 reads the same facts; fix the comment.
- N5 `window-session-facts.ts:274-275`: the `latestStart.has` term never decides at register or replace (both require the start record); mutation M10 survives.
- N6 `tests/capabilities/endpoint/checkout-missing-delivery.fixture.ts`: new level-2 fixture on `createJudgmentWorkspace` (fresh-initialize per test), not the prepared baseline testing-standard §4 asks of new level-2 fixtures.
- N7 `observation/service.ts:1053-1067`: status reads delivery facts for checkout-missing claim windows on the peer host too, where the row cannot hold.
- N8 handback register lines: add an X38 note (tmux now returns without the phrase; desktop still asks); an idempotent `replace` replay names `launchValuesNotConfigured` again, so "once" is approximate.

## The ten questions

**1.** Three readers. Inspect's judgment (`endpoint/service.ts:1235-1244`): `deliveredWorkInFlight` and `stalled` need a
non-null landing, so null facts behave like a null landing in every row except `checkout-missing`, the one row that
moves (unreadable or expired leads to the ask). Status (new) reads only for checkout-missing claim windows. Nothing
else imports `observeWindowDelivery`: E1a's prepare admission (own landing read), E1c's quiet time
(`result-review/service.ts:1008,1081`) and the nudge count (needs a landing) do not move. The claim holds. My break M1
(an expired landing reads as not landed) is caught only by `window-delivery-facts.test.ts`, by no walk.

**2.** The phrase goes only with `deliveredWorkInFlight` (claim, readable landing, result not in). Nothing prepared:
no claim, so recover, adopt or restart. Prepared, not sent, or sent with no record: recover or return quietly. Landed
with the result not in: the phrase (tmux nudge; desktop unarchive, nudge, `send_message`; `--undo-clear` with phrase;
stale `return-to-session`). Result in: the claim is gone. Both transports agree by `claude-code-window-steps.ts`
(desktop `recover-session` = `[unarchive]`; a cleared desktop window asks, X38). Helper source and generated form
match. `--no-continue` leaves `continueText` null, so nothing follows `--resume <id>`, no `continued`/`textDigest`,
and `recordNudge` (`shared/observation-files.mjs:123-133`) writes nothing; the three-nudge count is untouched. At an
update, host-asset drift puts maintenance before window routes in status (`observation/decide.ts:441-445`) and verify
(`:1603-1605`), so the helper is republished first. A direct inspect before that gets `--no-continue` steps; the old
helper refuses `argument-unknown`, sends nothing, and the next status names maintenance.

**3.** tmux unchanged (`staleActs` holds while `restartInPlace` is `helper`). Desktop and Codex change only inspect's
condition (`stale`/`none` becomes `nominal`, or `awaiting-user` asks). The stale artifact is still visible: status keeps
the window with `runtime.status: stale` (`windowNeedsHandling`), verify says `windows-refresh-pending:N`
(`decide.ts:1089-1093`), and the restart set reads runtime status, not the judgment. No surface goes calm.

**4.** See S1 and N3. By probe: a `sent` record that keeps the claim returns the result's `next` = target import, while
status names the window, so the result does not say what comes next. Checkout removed, then the prompt sent: the
judgment withdraws; the first record is `indeterminate`; the text's resolution `rejected-before-send` is admitted and
false. tmux closes the old pane. Desktop leaves the old session running, its import refused, the task run twice.

**5.** Every row holding an expired claim has a way on. `unregistered` and `absent-not-resumable` release (named);
`absent-resumable` recovers; `checkout-missing` asks or withdraws; `cleared`, `switched`, `stale`, `stalled` and
`awaiting-user` give their step or ask; `nominal` goes by the Demand frontier (send, landing-silence resolution,
import wait). The expiry release was refused on a live window anyway (`claim-active`), and the judgment already
releases when liveness shows the window gone. Left over: H42 ③ (a superseded target's claim on a live window), which
expiry did not open either. Keep the departure: status names only releasable orphans already.

**6.** Against status's inputs (presence unknown or absent by records, no screen, `self` false): `absent-resumable`
(recover vs recover-and-continue), cleared-by-helper (return vs quietly) and tmux `stale` (restart vs return) keep one
route each; `checkout-missing` is now read in status, so it agrees; desktop/Codex `stale` holding landed work asks or
waits in inspect with no status route (older, not a regression); `stalled`/`nudges-exhausted` need presence, which
status never has. By screen: tmux `cleared` on a dialog now asks in inspect while status routes the return (new here,
inherent). Closing the stale gap costs one `observeWindowDelivery` per claim window (a Demand-root open, two event
lookups, at most one hook record and one bounded inventory read, one nudge list): about 2 lines in `statusDeliveryOf`
plus a stale route in `windowRoutesOf` (stale is not in `ROUTED_CONDITIONS`), 6-8 lines with tests.

**7.** Register and replace only. Null when `continuesInProcess`: every start record of the new session is
`clear`/`compact`. tmux relaunch and desktop `--bg`/takeover give `startup`/`resume`, so values are listed; an
adoption after `/clear` gives `clear`, so null; Codex has no resolver, so always null. The producibility row (unbound
session-start, `startSource`) fits. The model is never listed: the resolver takes it from configuration
(`claude-code-window-launch-instructions.ts:364-370`), so a hand-set `/model` is dropped at relaunch silently in the
member. The text covers it ("and that a hand-set model is not kept"), but the trigger now reads as tied to a non-null
member. The reset itself is H18, older.

**8.** The H40 sentence is true on both transports: the target stays in its phase after a replace, the frontier names
the old delivery, and the after-binding-replaced prepare is transport-blind. It helps only the Controller that ran the
steps; a fresh inspect reads `nominal`. Fix size: one fact (target delivery issued to another binding, shared with
`rejectedTargetRoute`, read by inspect and status), one action plus schema, two step lists, one route, the product
dimension and cut test - about 80-100 `src` lines, 200 test lines. H44 by probe (tmux window closed without a
conversation before prepare): prepare commits; status heads `work-claim-recovery`; judgment
`absent-not-resumable`/`release-claim-and-launch`; release, relaunch, replace (`launchValuesNotConfigured` null),
prepare again (new delivery id), landed `accepted`. One wasted permit, no wrong landing: confirmed.

**9.** No store holds the new values: bindings, events and outcomes keep their shape, the result member is not
persisted, the flag is argv only. Usage lines carry them as strings from closed sets; past 512 bytes the line is
rendered again without the copied members, and dropped (counted) if still too long. The widest line the test builds
(worktree-pod slot, `absent-not-resumable`, a 28-character action, `checkout-missing-holding-work`, the longest
frontier) is 503 bytes and cannot occur; the widest that can is
`checkout-missing/ask-user/checkout-missing-holding-work`, shorter.

**10.** No transport or host name checked outside `src/hosts/` (only `hostId` lookups between variables). Every changed
action is rendered for both transports. `return-to-session-quietly` is empty on desktop and never judged there
(`clearedSessionReturn: none`): gap X38, registered (N8). The desktop helper is untouched; the asset changes are
`tmux.mjs`, `helper-types.d.ts` and the generated tmux helper.

## Review checklist

Triggered, and what I checked. RC-04: steps carry the calls; `--no-continue` needs the new helper (question 2).
RC-05: `startSource` is the host's, not our echo. RC-08: relaunch reuses the launch renderers, the quiet return the
same `resumeArguments`; desktop has no counterpart (X38). RC-09: status and verify order at an update (question 2).
RC-11: S2. RC-13: the model reset is older and said (question 7). RC-14: pins keep their rules
(`agent-text-cleared-window` keeps "Before anything is delivered"); usage pin 497 to 503 with a note; the S2 sentence is
pinned. RC-15: the clause sits in Claude's `windowLaunch`, and the shared cells read through for Codex; built artifacts
not read. RC-16: two rules for one epistemic state (S1). RC-18: complexity allowlist, host-knowledge inventory and
registries green. RC-26: new reads go through the observer fixture; its empty env is the S2 gap.
Not triggered: RC-01 (schema change is to a result, not persisted), RC-02, RC-03 (no request schema or `tool.ts`),
RC-06 (window group order unchanged), RC-07, RC-10, RC-12, RC-17, RC-19 (no rebuild), RC-20, RC-23, RC-24, RC-25 (no
personal text), RC-27 (first review); RC-21 not applicable (a patch); RC-22 holds (the handback restored the import
order; `biome check` reports only `organizeImports`, which the gate does not enforce).

## Breaks of my own (each restored; compiled output checked)

M1 expired landing reads as not landed: delivery-facts unit only. M2 branch-exists ask skipped when holding a claim:
table (2). M3 cleared + claim ignores a blocking screen: product, E3b table. M4 stale row holds without acting: table
(4). M5 endpoint `next` names recovery for withdraw: withdraw walk. M6 launch values list only `session`: desktop
launch-values walk. M7 quiet return drops `--no-continue`: tmux step pin only (rerun after a stale build). M8 quiet
return gets no status route: route table. M9 recover-and-continue ignores an imported result: product, E3b table. M10
no start record counts as continuing: none (N5). M14 outcome record after the relaunch: steps product, both withdraw
walks, both step pins. Every rule has a catching test except M10's unreachable term.

## What I ran (scratch tree, Node 26.13.1)

Patch applied clean. `schema:check`, `helpers:check`, `refusals:check` (212 reasons), `check:architecture` (1,278
modules), `typecheck`: exit 0. `biome lint` and `biome format` on the 33 changed code files: clean. The 18 changed test
files through the focused runner (`wf verify quick` refuses outside git): 106/106. Clean rerun adding the architecture
guards, registries, `window-session-facts`, observation `service`, the tmux asset test and the hook observer: 227/227.
Two scratch probes (H44 not resumable; the record result's `next`), green.

## Not checked

No live host, tmux or desktop: whether `CLAUDE_PROJECT_DIR` lets records through after a checkout is removed (S2) and
the desktop double (S1) are read from code. No artifact rebuild or smoke, so the built text was not read for both
hosts. No public-tool walk of the desktop withdraw or recover (the batch has none either).

Where E3a meets this batch: `observation/service.ts` `assembleStatus` (E3b makes the `windowJudgmentsOf` line
`await`; E3a's hunk at :1728 has that line as context) and the phrase list in `agent-text-claims-and-choices.test.ts`
(E3b :171-184, E3a :176-183) are textual conflicts. `decide.ts` (E3b :261-299, E3a elsewhere in :95-540) and
`windows-and-pods.md` (E3b :109-128 and :184-195, E3a :311) do not meet.
