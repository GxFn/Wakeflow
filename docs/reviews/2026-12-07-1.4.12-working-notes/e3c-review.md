MUST-FIX 0 / SHOULD-FIX 4 / NIT 12

# E3c review (independent; base `e80b92d5` + `lanes/e3c-v1.patch`, sha256 `a0fea1fc...` checked, applied clean, 48 files)

## Findings

**S1 - H40 stays open for `wakeflow_status` with `demandId`** (`src/capabilities/observation/service.ts:1682-1688`, `:1876`).
With a `demandId`, status returns the Demand route's `active.next`; the `replaced` window route only enters `nextActions`.
Probe through the public tools, desktop landed walk cut after `replace`: inspect `nominal / prepare-delivery`; status
without `demandId` `window-launch / controller / wakeflow_prepare_delivery`; status with `demandId`
`implementation-target-result-import / target / wakeflow_import_target_result` - H40's own dead end. Delivery-prepared
walk, same cut: `implementation-host-effect-execution / wakeflow_record_delivery_outcome`, and the record is refused
`binding-changed`. `commands/next.md:14` has a worktree pod's Controller pass its pod's Demand id, and only pod windows
meet `checkout-missing`, so the Controller that ran the steps reads the stale `next` and stops ("belongs to a target
window"). E3a does not change this (its `callerNextFromActions` serves only the no-`demandId` read). Smallest change:
with `demandId`, a `replaced` window route whose target is in that Demand becomes `next` (inspect's prepare subject);
or keep H40 partial and register the remainder - not "closed".

**S2 - the H40 finder misses a rejected delivery** (`src/governance/demand/model/demand-aggregate-state-delivery.ts:111-123`).
`targetAwaitingNewEnvelope` matches only `after-binding-replaced` phases; `currentEnvelopeReplaceable` (`:132-136`) also
admits a new envelope for `after-rearm-exhausted` (host-effect-rejected) once the binding changed. So
`withdraw-delivery-and-launch` cut after `replace` (tmux), and desktop's "record `failed-before-send`, ask, archive,
`launch-and-bind`" cut after `replace`, are judged `nominal / none` while status with `demandId` names
`wakeflow_rearm_delivery`, refused `binding-changed`; the prepare is admitted. Probe on the tmux withdraw walk showed
exactly this; with the finder also taking `after-rearm-exhausted` (my break, restored) status named
`wakeflow_prepare_delivery`. Smallest change: one predicate shared with `currentEnvelopeReplaceable`, plus a withdraw cut
in `release-claim-cut.test.ts`. The `binding-changed` guidance recovers after one refused call, hence not must-fix.

**S3 - the archive exception names one ask reason, the references use two**
(`assets/agent-text/skills/wakeflow-controller/references/desktop-flow.md:215-222`). "Never archive a pod's window while
the pod is open ... The one exception is ... `checkout-missing-window-open`". `windows-and-pods.md:124` tells the
Controller, for `checkout-missing-holding-work`, that the user "lets you close the window", and the landed walk of
`tests/capabilities/endpoint/checkout-missing-desktop.test.ts` archives such a window (holding-work is decided before
window-open, `src/application/observation/window-judgment.ts:258-261`). For every sent or landed delivery on desktop the
two references contradict each other. Smallest change: "a window inspect judges `checkout-missing` with `ask-user`
(`checkout-missing-window-open` or `checkout-missing-holding-work`)", re-pin in `agent-text-live-guidance.test.ts`.

**S4 - nothing the Controller may set after takeover with the old published helper** (`desktop-flow.md:41-52`,
`src/hosts/claude-code/claude-code-agent-text-profile.ts:168`). Until the reconcile republishes the helper, `launch` prints
no `afterTakeover`; the text names only that value and forbids the configured mode or one worked out, and the
fresh-session-in-a-fine-window case runs `launch` without a status read that would point at maintenance first. One
clause: "when `launch` printed no `afterTakeover` (a helper from before the update), the inspect's
`launchValues.permissionMode.used`" - the rule this text carried before, which keeps a tighter mode (H21). Not "the
configured mode" as the handback proposes: that drops the tighter mode.

**Nits** (one line each)
- N1 `src/hosts/claude-code/assets/tmux.mjs:1388` resume adoption lacks launch adoption's Y22 check (`:1503`, `adopt-session-cleared`); a cleared pane is adopted, the next inspect's cleared row catches it.
- N2 `desktop.mjs:644-658`: `stopBackgroundSession` (`:584`) goes through `run`; when `claude stop` hangs, the refusal becomes `host-command-timeout` (`command: "claude"`, `subcommand: "stop"`, no `background`) instead of the original - reproduced with the built helper and the test's stub (`WAKEFLOW_STUB_HANG=stop`); catch it and report `stopped: false`.
- N3 `references/desktop-transport.md:143-147` says what `background.stopped` is, not what to do when `false`; `agents-unavailable`, `agents-json-invalid`, `launch-session-unlisted` have no table row; the first-turn-timeout hint says "was stopped" even when `stopped` is false (`desktop.mjs:630`, older).
- N4 request Schema `:304` "The row's `state`." says nothing; e.g. "The row's `state` from `get_session` (`needs_input`, `working`, ...), verbatim; only `needs_input` is read." (~55 B).
- N5 `src/capabilities/endpoint/service.ts:1222-1231` every inspect of a registered no-claim window opens every active Demand whatever the verdict; compute it only when the verdict would be `nominal / none` (not measured).
- N6 `src/capabilities/observation/decide.ts` `deriveNextActions` ordering comment lacks the `replaced` group (fold into E3a's rewritten comment at landing).
- N7 `windows-and-pods.md:130` names `prepare-delivery` however the window was replaced; `binding-changed` guidance (`tooling/codegen/refusal-reference.ts:176`) asks first when replaced other than by inspect's steps and landed - one clause; its parenthetical should also name `withdraw-delivery-and-launch`.
- N8 no test reaches `launch-session-unlisted` with `field: "sessionId"` (`desktop.mjs:610`; I ran it: refused with `background {stopped: true}`, correct) or a hanging `claude stop`.
- N9 RC-11: "`needs_input` also covers a question waiting in that session's side chat" (`desktop-transport.md:36-37`) is decision 16's reading, not an observation; the host's `get_session` description lists `state` marks and a separate `sideChat` field and says nothing of side chats - write "may also" until desktop round row 2.
- N10 tmux side of item 5: after `new-window`, a `host-command-timeout` from a later tmux command leaves a live pane the refusal does not mention (`worktree-cwd-mismatch` is covered by the profile text); register in Y per the parity rule.
- N11 desktop withdraw records no outcome for the never-sent delivery: the ask, archive, `release-claim-and-launch` path supersedes it, and the new prompt says the earlier session "may have received" it. Not false, less exact than tmux; walk 1 shows the exact path (record `failed-before-send` first) - one clause in the window-open cell once S2 is fixed.
- N12 the launch result carries both `writeDeny.afterTakeover: "not-carried"` and top-level `afterTakeover.permissionMode`; the text names the full path, but a distinct name (`takeover`) would read better.

## Rulings requested

(a) **Keep `checkout-missing-window-open`.** Folding it into `checkout-missing-holding-work` gives a no-claim window the
holding-work guidance ("the work may live in that session ... cancel the Demand"), which is false there; one reason,
one guidance. Nothing stored holds it (result Schema and usage lines only; usage lines are read by maintainer tooling).
The product test pins it to `checkout-missing` where the helper cannot close (my break: removing the line fails
`window-judgment.test.ts`, the product test (both tests) and two walks of `checkout-missing-desktop.test.ts`).
(b) **Accept `recover-session` after a desktop cut between `launch` and `replace`, register it (X45).** Reproduced as
pinned (`release-claim-cut.test.ts`, `["helper:launch", "absent-resumable", "recover-session", null, 1]`). The outcome
is coherent - the old session comes back in the rebuilt checkout, holds the same binding, and the Demand route resumes
on it - at the cost of one unregistered session in the sidebar; the fix needs a fact linking the launched session to
the window, larger than this batch. The register line should say the Controller tells the user about the extra session.
(c) **Add the one clause of S4** (`launchValues.permissionMode.used`), rather than relying on the reconcile running
first.
(d) **No `loadSensitive` tag** on `checkout-missing-desktop`, `desktop-needs-input`, `release-claim-cut`. The standard
(`docs/standards/testing-standard.md` sec. 5) tags real subprocesses, wall-clock waits, external CLIs and tests that
timed out under eight workers; level 2 lists "isolated git" as an ordinary means beside the tag, and 23 of the 24 test
files that import `tests/support/git-fixture` directly carry none. Watch `release-claim-cut`: alone under the other
lane's load it took 14-64 s (budget 90 s, two walks); over budget in the gate, split it per transport (D9) before tagging.

## Questions

**1 (tmux resume adoption).** `resumedPane` takes `unregisteredWindowPanes` (live, not this pane, the three window marks,
no binding or locator mark), keeps panes whose claude pid's argv names the bound session, refuses `window-ambiguous`
for more than one, and adopts with the start record of that pid only (`sessionStartOfProcess`), else `pending`.
`assertLocatorNotLive` runs first and still passes on the second run (the locator is the dead pane). Breaks: dropping
the pid check, the argv filter, or the `> 1` refusal each fail `claude-code-tmux-resume-adoption.test.ts`. The
ambiguity hint asks the user for `/exit` in a window, not a shell command. Gap: N1. pid equality of the record's
`hostProcessId` and the pane's claude pid is unverified live (tmux round row 6).
**2 (`--wait 60`).** 60 s plus a few 10 s-bounded tmux calls stays under the host's 120 s default Bash limit; `launch`
already uses 60; the base helper parses `--wait` globally (max 120), so old helpers accept the new step. The hint is
true for the pending fresh open and the pending adoption (test: pending, pending, observed); `resumeInPlace` rightly gets
no hint. Residual: if claude has not yet appeared under the pane when the rerun comes, a second pane opens - "once it
is up" carries that.
**3 (`windowClose`).** Fact on tmux `helper`, desktop, Codex and the no-window default `user-agreement`; the
judgment reads it only in `relaunchMissingCheckout`. Stops, probed on desktop: ask - inspect (records only, and with
the present row) `checkout-missing / ask-user / checkout-missing-window-open`, status `window-launch / user / -`;
archived and inspected without observation - still the ask (records cannot see the archive); with the archived row
`absent-not-resumable / release-claim-and-launch`, admitted (release-claim took the archived row as evidence); after
release, `launch-and-bind`; after replace, S1/S2. Withdraw truthfulness: N11. The exception sentence: S3. Keep the
reason: ruling (a). The user's agreement before the archive is in the sentence and in the ask route.
**4 (text items 4 and 8).** Item 4 is true: an empty scoped `session-list` classifies `absent`
(`withoutLiveRow`), so `sessions: []` on a tool error would relaunch; pinned in `agent-text-live-guidance.test.ts`;
needed. Item 8 rests on the observation in gate-log 13.354, is pinned, and narrows the retry to the one resend.
**5 (stopping the background session).** It stops the `--bg` job of this launch by its short id. Stops on
`agents-unavailable`, `agents-json-invalid`, both `launch-session-unlisted` forms, a hung `agents`; does not on
`launch-first-turn-failed` (not running, pinned) and the timeout (stops itself). Built helper with the test's stub:
`field: "sessionId"` refusal carries `background {stopped: true}`; hung stop: N2. `stopped: false` guidance: N3. Breaking
the rethrow guard fails the desktop asset test (test 9). tmux side: N10.
**6 (`state`).** `needs_input` is read before busy; other values ignored. Base vs patched classifier on 4,610 generated
listings: all 3,430 without `needs_input` classify the same; with it only present-busy/idle move to
`present-needs-input`, archived and absent stay. Breaking the line fails the classification test and
`desktop-needs-input.test.ts` (records written through the observer fixture). Schema description: N4. RC-11: N9.
**7 (`afterTakeover`).** Order `launchValues.permissionMode.used`, then the intent's `--permission-mode`, then null;
both come from the same resolved values, so a tighter kept mode (H21) survives; swapping the order fails the desktop
asset test (test 11). Old helper: S4.
**8 (H40).** Fact, `prepare-delivery`, inspect `next` and the `replaced` route hold when status is read without
`demandId` (breaks of the route fallback, the projection branch and the launch-window exclusion each fail tests:
`release-claim-cut`, `projection`, `decide-window-routes`). False negative: S2; Demand root unreadable → false
silently (inspect) or `demand-unavailable` (status). False positive: N7. Divergence: inspect names the first active
Demand's target, status only a boolean; each prepare converges. Cost: N5 (status adds no I/O). With `demandId`: S1.
Desktop cut between launch and replace: ruling (b).
**9 (values and sizes).** Nothing stored: `state` is only in the request Schema (no stored Schema references the row),
`afterTakeover` only in helper output; the new action and reason reach the result Schema and usage lines (widest-line
test passes, 16/16). Removable with no rule lost: little - `resumeAdoption` repeats `commandResume`'s result assembly
(~20 lines); the claim guard on `earlierBindingDelivery` sits in both `window-facts.ts` and the nominal row, and the
product only produces the fact without a claim, so one of the two is dead there.
**10 (transport and parity).** No transport or host name in added `src/` lines outside `src/hosts/`; shared code reads
`windowClose`. Steps: `prepare-delivery` on both transports; tmux recover `--wait 60`; desktop launch renders no
archive step (decision 4 holds). Helpers import only `node:` modules and `./`/`./shared/` fragments; generated
templates only `node:`. Parity: N10, S4; register the handback's new X items.

## Review checklist (`docs/standards/review-checklist.md`, base copy)

RC-01 no (entrypoint Schemas only; hook records unchanged). RC-02 yes: `observeEarlierBindingDelivery` lists active
Demands and swallows read errors to null - inspect never fails on it. RC-03 yes: 109,502 B on this tree (66 B left);
on my scratch merge onto `38ee0ab0` the catalog test fails the 107 KiB budget (E3a left 88 B; +118 B) - the step is
needed. RC-04 yes: optional `state` only; old helper vs new text is S4. RC-05 yes: `state` and `hostProcessId` are host
facts; `afterTakeover` is Wakeflow's resolved value used as such, not read as the user's choice. RC-06 yes: new route
group, no new layout. RC-07 no. RC-08 yes: S4; tmux resume still drops model and mode (unchanged). RC-09 yes: old
helper accepts `--wait`; S4. RC-10 no. RC-11 yes: N9; X32 resend has an observation. RC-12 yes: text keeps "this
window's desktop id, the observation just taken". RC-13 yes: the takeover value is the session's kept mode, never
reverted. RC-14 yes: pins changed with their rules (E3b fallback pin removed with the sentence it guarded). RC-15 yes:
the new `windows-and-pods.md` sentence is transport-neutral and inert on Codex; the two artifacts not compared (no
rebuild). RC-16 yes: S3, N7. RC-17 no new path-reading test. RC-18 yes: `listActiveDemandIds` newly exported, tier 0
of the implementer clean; not re-checked. RC-19 not checked (no compiled output inspected). RC-20 no. RC-21 n/a (patch).
RC-22 no. RC-26 yes: `desktop-needs-input` writes through the observer fixture; the producibility table gained the
resume-adoption read. RC-27 no. RC-23, RC-24, RC-25: not triggered by a patch review.

## Landing watch (E3a landed; E3d follows)

On `38ee0ab0` the patch applies with offsets except `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts` (conflict);
on that merge, typecheck, `helpers:check`, `decide-window-routes`, E3a's `decide-caller-pod` and
`status-caller-pod-supplement`, `release-claim-cut` and the three agent-text artifact tests pass; the catalog test fails
on budget and digest. Meeting points: `decide.ts` `WindowRouteInput`, `WINDOW_CONDITION_FRONTIERS`,
`windowActionRoute`, `controllerLaunchWindows`, `WINDOW_ROUTE_GROUPS`, the `deriveNextActions` comment (E3a rewrote it);
`service.ts` `observationHostsOf`, `earlierBindingDeliveryOf`, `routedConditionOf`, `windowRoutesOf`, the window facts at
`:1142`. Recompute: catalog digest (3 places) and bytes comment; S1's fix sits where E3a's `callerNextFromActions` does.
Judgment cells 366,912, steps states 632,448 and action count 14 are untouched by E3a.

## What I ran (scratch copy, Node 26.13.1)

`schema:check`, `helpers:check`, `refusals:check` (212 reasons, none new), `check:architecture`, typecheck: all 0.
Probes through the public tools (four desktop and tmux walks, cut at each stop); 11 breaks with the tests named above;
the built desktop helper against the test's stub for two uncovered refusals; the base/patched classifier comparison;
the merge onto `38ee0ab0`. Every break and probe was restored or confined to scratch.

## Not checked

The full tier 0, artifact rebuild and smoke; RC-19 compiled whitespace; the inspect cost; live `state` values, desktop
archive of a missing checkout, tmux pid equality (round rows); E3d (not available).
