# L04 - The life of a window on the desktop-session transport

Reviewed: committed state `857a9c9c` (`dev/1.4.11`), read from an exported snapshot; the uncommitted B6 work in the
tree (observer, cleared-session rule, register notes dated 2026-12-03) is not counted. Host facts marked "tool
description" come from the session-tool schemas the current desktop app offers (read, never called).

## 1. Step table

| # | Actor, tool | Checked / refusals | Written | `next` after | Shipped text |
| --- | --- | --- | --- | --- | --- |
| 1 | Setup session or Controller: helper `preflight` | node range, `claude`, `script`, app process (`ps`), own session-start record | nothing | - | desktop-flow.md:14-27; profile WINDOW_BOOTSTRAP :309-319 |
| 2 | Controller: `wakeflow_register_window_binding` inspect | `window-unknown`; judgment row 0 `unregistered` -> `launch-and-bind`; steps `launch`, `register`, `set_session_permission_mode` (value = resolved mode, never `bypassPermissions`), `set_session_title` | nothing | `window-registration` (Controller) | windows-and-pods.md:27-30, 98-110; window-steps.ts:154-164 |
| 3 | Helper `launch --window` (inspect piped) | `intent-invalid` (kind, forbidden args), `placeholder-unresolved`, `prompt-position`, `locator-live` (process view only), `script-unavailable`, `desktop-unavailable`, `worktree-*`; `claude --bg`: `not-trusted`, `launch-start-failed`, `launch-id-unparsed`; poll `claude agents --all`: `agents-unavailable`, `launch-session-unlisted`, `launch-first-turn-failed/-timeout`; `claude stop`; `script ... --desktop --resume`: `desktop-resume-refused`, `desktop-unavailable`; `desktop-session-start-missing`; `worktree-cwd-mismatch` | checkout + exclude line; observation file (24 h); hooks: two session-start records (startup in the `--bg` process, resume in the app's process) - the startup prompt, its Stop and the `--bg` session-end are not recorded (session unbound; observer writes only session-start for unbound sessions, wakeflow-hook-observer.ts:502-514) | - | desktop-transport.md:110-140, 195-210; desktop-flow.md:28-38 |
| 4 | Helper `trust --window --user-agreed` (after the user's yes) | `consent-required`, `checkout-missing`, `trust-open-failed`, `desktop-unavailable` | Claude Code trust record (by the app) | - | desktop-flow.md:33-38; desktop-transport.md:142-151 |
| 5 | Controller: register with `observationFile` | `desktop-session-required`, `locator-kind-mismatch`, hook evidence, `handle-conflict`, replay -> `replayed` | binding (configured values + carried session values), locator `{desktop:{sessionId}}`, runtime projection | other unregistered windows; `work-claim-recovery` if a claim's holder "ended" | desktop-flow.md:30-32; desktop-transport.md:212-216 |
| 6 | Controller: `set_session_permission_mode(local_id, value)` | app may show an approval card; classifier may refuse | nothing in Wakeflow | - | desktop-flow.md:39-47; desktop-transport.md:79-88; README (profile :489-490) |
| 7 | Controller: `set_session_title` when the sidebar title differs; group sessions | app may ask to confirm; grouping refusals left alone | nothing | - | desktop-flow.md:47-59, 230-238 |
| 8 | Controller: prepare, read `promptRef`, `send_message(hostAction.desktopSessionId)` | `window-session-switched`, `host-asset-*` at prepare | claim taken at prepare | - | desktop-flow.md:66-77; profile DELIVERY_ACTION :393-400 |
| 9 | Controller: helper `landing --prompt-ref [--wait-landing]`, then `wakeflow_record_delivery_outcome` | `prompt-ref-*`, `binding-missing`; `landed`, `match` digest/identity, `latestPrompt` | outcome file; outcome event (sendReturn digest only) | result / indeterminate resolution | desktop-flow.md:78-108 |
| 10 | Product/Test window: `SendMessage` to callback permit's `desktopSessionId` | landing = Controller session's UPS record | callback outcome | Controller | desktop-flow.md:166-181 |
| 11 | Controller: `get_session(local_id)` -> `desktop-sessions` `{source:"session-list", windowId, sessions:[row]|[]}` -> inspect `liveness` | port: own kind only; `list-for-other-window`; empty list without windowId or from process view -> `not-listed` | nothing | judgment + steps | desktop-flow.md:121-140; classification.ts:81-102 |
| 12 | Archived (row 2): `unarchive_session`; holding work: + helper `nudge` + `send_message` | `nudge`: `binding-missing`, `locator-missing`, `busy` | nudge record when `ready` (before the send) | - | desktop-flow.md:142-143, 201-206 |
| 13 | Deleted (row 3): `launch`, `replace`, mode, title; holding work: `release-claim`(inspect liveness), record outcome, ..., prepare again | `claim-active`, `claim-drift`, `binding-drift`, `claim-held` | new binding generation, locator | - | desktop-flow.md:144-146, 206-207 |
| 14 | Cleared, no claim (row 5): helper `rebind` -> `replace` | `binding-missing`, `locator-missing`, `session-not-cleared`; no process-id check (desktop.mjs:931-937) | binding handle = successor, same desktop id | status route `window-session-cleared` (Controller) disappears | desktop-flow.md:147-150, 214-219 |
| 15 | Cleared, claim held: `ask-user` `cleared-holding-work`; exits: cancel the Demand (or the 2 h claim expiry) | - | - | status still `window-session-cleared`, owner Controller, tool null | desktop-flow.md:158-164 |
| 16 | Stalled (row 8, idle >= 10 min after landing): `nudge` -> `send_message` | `busy` from process view | nudge record | - | desktop-flow.md:151-156 |
| 17 | Stale after an update: judgment `none` (`restartInPlace: host-next-message`); verify `windows-refresh-pending`; Controller's own server: user archives/restores/messages | - | - | `runtime-artifact-outdated` (user) | desktop-flow.md:248-278 |
| 18 | Close: `archive_session` (user-authorized) -> decommission with pre/post `get_session` observations | `closure-blocked`, `claim-held`; machine-verified needs absent post-close + session-end | binding retired | - | desktop-flow.md:192-213 |

## 2. Findings

### DEFECT

**D1. On desktop a session whose process the app ended for idleness counts as "holder ended": `release-claim`
passes against a live window and every endpoint result names `work-claim-recovery`.** READ (code) + INFER (host).
`holderEndedOtherThanClear` (src/capabilities/endpoint/decide.ts:256-266) is true when the bound session's latest
`session-end` is newer than its latest start and not a clear; `decideReleaseClaim` ORs it in regardless of liveness
(:285-289); `claimNextFacts` (src/capabilities/endpoint/service.ts:1010-1018) feeds it to `deriveEndpointNext`
(src/capabilities/endpoint/projection.ts:63-65). The desktop host value says the opposite fact: "空闲的会话进程会自己
退出并写结束记录、会话还在侧栏里 ... 所以结束不说明不在" (src/hosts/claude-code/claude-code-host.ts:87-91,
`sessionEndMeansGone: false` :105), and `recordedPresence` honours it (window-facts.ts:164-175) - the endpoint does
not. Sequence: delivery lands, the target stops to wait on the user or simply goes idle without importing; the app
ends its process (X17: idle timeout 1800 s, session-end recorded for a bound session); inspect with a fresh
`get_session` row returns `judgment: stalled/continue` (or `nominal`) and `next: work-claim-recovery` in the same
result; `release-claim` with that `alive` observation is accepted; the claim that fences the in-flight delivery is
gone while the conversation still holds the task (a later prepare can send a second task into it). Text promises the
opposite (windows-and-pods.md:66-68 "a window that still runs keeps it"). No test reaches it: the desktop liveness
test covers the idle-exit case for decommission only (tests/capabilities/endpoint/desktop-liveness.test.ts:79-155).
NEW (Y25 closed the clear case only). Smallest correction: pass `sessionEndMeansGone` into the endpoint state and
count `holderEnded` only where it is true; desktop then releases on absent, orphan or expired-and-not-alive.

### ASYMMETRY

**A1. Desktop cannot see "waiting for an approval": the row drops the host's `needs_input` state, and when the app
reports the session running the hook record that says so is discounted.** READ + LIVE. The desktop row carries only
`status: busy|idle` and `archived` (claude-code-desktop-session-classification.ts:37-49); presence maps `busy` to
screen `working` (claude-code-window-transport-ports.ts:272-283); `recordsSayAwaitingUser` ignores the Notification
record whenever the screen is `working` (window-judgment.ts:187-189). The current tool description of
`list_sessions`/`get_session` reports `state` "needs_input (an approval or a question waits for the user ... even
while `isRunning`)". Sequence: a window in manual mode stops at a permission prompt; the Controller maps
`isRunning: true` to `busy` per "busy while it is running" (desktop-transport.md:34) -> judgment `nominal`/`none`
instead of `awaiting-user/ask-user(dialog)`, while desktop-flow.md:105-108 tells it to name the asking window. The
text does not name the host field, so the same session can be judged either way depending on which field the model
maps. The 1.4.10 premise "桌面的会话清单说不出这一点" (window-judgment.ts:92-94) no longer holds. NEW. Smallest
correction: a row field for `state` (or `status: "waiting"`), mapped by `observeDesktopPresence` to screen `dialog`;
text names the mapping (`isRunning` -> busy, `state: needs_input` -> waiting, `isArchived`/archived flag).

### CONTRADICTION

**C1. `locator-live` is described as "still in the sidebar" but the helper checks only live processes, and a desktop
relaunch of a bound window has no archive step.** READ. Text: desktop-transport.md:115-117 and :206; profile
WINDOW_LAUNCH :157-158. Code: `assertLocatorNotLive` reads `claude agents` interactive rows (desktop.mjs:468-488) -
the process view X17 proved is not presence; the test pins the wrong premise ("会话已不在侧栏（归档或删除）：照常开"
when the agents list is empty, tests/hosts/claude-code/claude-code-desktop-asset.test.ts:1110-1114). tmux prefixes a
bound relaunch with `close` (claude-code-window-steps.ts:101); desktop `desktopLaunch` has nothing (:154-164).
Sequence: row 4 (`checkout-missing`, session still in the sidebar, process ended idle) or a misjudged absence (G1)
-> `launch` passes the guard -> second session with the same title; the old one stays unarchived and unbound (and
can be resumed into the re-created checkout). NEW. Smallest correction: say "while its process runs" in both texts;
for a bound window whose session may still exist, render `archive_session` (user-authorized) before `launch`, as
tmux renders `close`.

**C2. Status gives a desktop window that was cleared while holding work to the Controller; the judgment and the text
give it to the user.** READ. `window-session-cleared` is owner `controller` (src/kernel/next-projection.ts:169);
with a claim the route only drops the tool (src/capabilities/observation/decide.ts:270-278; service.ts:1040-1042).
Inspect says `ask-user`/`cleared-holding-work` (window-judgment.ts:219-224) and desktop-flow.md:161 "There is no step
of yours here". The route sits before the Demand frontier, so status `next` keeps naming the Controller for a state
only the user (or a cancel, or the 2 h expiry) can end - the pattern L37 fixed for switched windows in B3. The only
test pins `controller` on the default transport (tests/capabilities/observation/status-cleared-window.test.ts:327-330).
NEW. Smallest correction: when the verdict is `ask-user`, emit the route with owner `user` (as for
`window-session-switched`); add a desktop case to that test.

**C3. Two text rules collide for a stale product window of an open worktree pod.** READ. desktop-flow.md:195 "Never
archive a pod's window while the pod is open" vs :275-278 "with their authorization, archive and unarchive that
session so the delivery starts a fresh process". X33's facts make the second safe only because the next turn
re-acquires the branch. NEW (low). Correction: state the exception in the second rule (pod checkout: archive, restore,
deliver at once; check `worktreePrepared`/HEAD if anything else runs there first).

### GAP

**G1. "Deleted" rests entirely on the Controller's reading of one tool call.** READ + INFER. An empty
`session-list` observation with a `windowId` is `absent`/not restorable (classification.ts:81-88), which is `absent`
for the release gate (ports.ts:189-197) and `launch-and-bind`/`release-claim-and-launch` in the judgment. (a) The
text covers only "the tool says there is no such session" (desktop-flow.md:129-130; profile :171-172); a refused or
failed `get_session` (classifier, app not running) has no instruction, and `sessions: []` is the natural misreading.
(b) `source` and `windowId` are self-declared: a whole `list_sessions` (20 rows, no archived) labelled that way
proves "deleted" - and §13.337 shows a Controller did take the whole listing. Consequence: claim released, second
session (see C1). Partly registered (X37 live check of the lookup); the missing code guard is NEW. Smallest
correction: an empty observation must name the desktop id it looked up and equal the locator's, else `not-listed`;
text: any tool error other than not-found -> pass nothing (unobservable), never `sessions: []`.

**G2. What to do when `set_session_permission_mode` is refused or its card declined is no longer in the text.**
READ. X32 records the 1.3.1 fix (no retry, ask the user to switch the session) as done (§13.259); today only
desktop-flow.md:40 and :144 mention the tool, with no refusal path. No judgment ever re-issues the step, and
desktop-flow.md:109-113 then calls the resulting mode the user's; H21 registers that it is carried at relaunch, not
the lost instruction. Same for a crash between `register` and the mode step. NEW relative to X32. Correction: one
sentence in Step 1 item 3 (refused or declined: do not retry another way; tell the user which window will stop for
prompts and that they can switch it there).

**G3. `send_message` can return `unconfirmed`; the text maps only delivered / queued / not sent.** READ (tool
description) + INFER. Tool: "\"unconfirmed\" means that session has not started on the message but still may, so
don't send it again". Text: desktop-flow.md:81-85; profile DELIVERY_ACTION :396-397 (`failed-before-send` "when
nothing was sent"). A model reading it as not sent records `failed-before-send` and re-arms -> possible second
delivery. NEW. Correction: `unconfirmed` is `status: "sent"`; run `landing` with `--wait-landing`.

**G4. Some `launch` failures after `claude --bg` leave the background session running.** READ. In `awaitFirstTurn`
only the timeout stops it (desktop.mjs:627-637); `agents-unavailable`, `agents-json-invalid` and
`launch-session-unlisted` refuse without `claude stop` (:605-615, 629), and the text has no row for them (catch-all:
relay and stop). NEW (low). Correction: best-effort `claude stop <id from --bg>` before those refusals, reported as
`background.stopped`.

### SIMPLIFY

**S1. The desktop Step 1 is written three times and the copies have drifted.** READ. desktop-flow.md:14-59, profile
WINDOW_BOOTSTRAP :309-342 and WINDOW_LAUNCH :151-179. Bootstrap: a launched-but-unregistered window "is archived with
the user's authorization and launched again" (:335-337); desktop-flow.md:52-55: only when the setup session that
holds its observation is gone. Both profile copies repeat C1's wrong `locator-live` scope. The reference is already
Controller depth; the two profile values could keep one pointer sentence for the desktop half.

### LIVE

1. Idle process end (D1): leave a bound desktop window idle past the app's timeout; read its `session-end` record
   (`endReason`), then inspect with a fresh `get_session` row - expect today `next: work-claim-recovery` beside a
   `nominal`/`stalled` judgment. X39 saw a 9-hour process, so first confirm the app still ends idle processes.
2. `get_session` shapes (A1, G1): an archived session (is it returned, with which archived field?), a deleted one
   (exact not-found text), one at a permission prompt (`isRunning`, `state`), and a refused call; feed each as
   `liveness` and read the judgment.
3. X38 candidate: the tool description of `clear_session` says the user "can still bring the old conversation back
   with \"Resume previous session\"". In a cleared window holding work, try it; read the hook records (start source
   and process id for the old id) and the judgment - if the bound session resumes in place, the window is nominal
   again and X38 has a user-side way back to put in the `cleared-holding-work` text.
4. Messaging: whether the hook prompt carries the app's framing ("marked with this session's title and a link back")
   or the `<cross-session-message>` wrapper - every delivery, callback and nudge would then land by `identity` (and a
   nudge would count as an outside prompt); whether a message held for approval in another permission mode can
   expire (SendMessage description: "may let them expire"), against desktop-flow.md:105-108 "the message lands when
   they answer".
5. Permission card: the tool says an upward switch "shows the user an approval card in every permission mode and
   waits for it" and that other sessions are asked first; the text and README say once per folder ("the folder
   remembers it"). Count cards over five launches in one folder; note how long the Controller's turn blocks; check
   the step in a woken (possibly "unattended") turn, where the tool is "unavailable".
6. `delete_session` on a pod window's session: the tool deletes "each session's worktree (with its branch)"; the text
   warns about `claude rm` and archiving only (desktop-flow.md:195-200, 221-229). Check in a disposable repository
   whether the Wakeflow checkout and `worktree-<name>` survive.
7. X40: `get_session` reports `model` and `effort` (tool description), so the takeover measurement is possible;
   `permissionMode` is reported only for sessions the caller started, so the Controller cannot read back step 6.

### DEAD END

None strict. Closest: C2 (status names the Controller indefinitely; exits are cancel, the 2 h expiry, or LIVE 3).

## 3. Verified sound

- Admission per transport: desktop requires `desktop.sessionId`, refuses tmux coordinates and `relocate`
  (claude-code-window-transport-ports.ts:361-393), matching desktop-transport.md:212-216 and the scenario chain.
- "A missing row proves nothing" except a per-window session-list lookup; archived rows are archived from any source
  (classification.ts:81-102); release gate and judgment read the same classification; pinned by
  claude-code-window-presence-steps.test.ts:175 and inspect-observation.test.ts:386.
- Callback target is the Controller's current locator at import (`hostAction.desktopSessionId`); prompts carry no id
  (X15 fix), and adoption keeps the desktop id, so callbacks keep landing after a cleared Controller is adopted.
- `rebind` uses the shared cleared-session fragment with the locator's original desktop id and `replace` accepts the
  changed handle; the rule depends only on the clear end's process id, so the two-process launch shape is harmless.
- `nudge` writes the same nudge record as tmux before the app sends; the review classifies it by digest, the older
  "Continue." included; `@` folding keeps the nudge digest equal to the prompt digest.
- The startup prompt of `launch` is never recorded (unbound at that moment), so it cannot count as "conversed", an
  outside prompt or a landing.
- Permission step value: the resolver never sets `bypassPermissions` on desktop and leaves effort at the configured
  value with source `transport`; code (launch-instructions.ts:170-209), steps, desktop texts and README agree (X40).
- Desktop never receives `return-to-session` or `restart-in-place` (judgment reads `clearedSessionReturn: none`,
  `restartInPlace: host-next-message`), and their desktop step lists are empty.
- X39 text is consistent in desktop-flow.md:248-265, profile WINDOW_RESUME :237-257 and PLUGIN_UPDATE_STEPS.
- Decommission on desktop: machine-verified only with an archived/absent per-window post-close row plus a
  session-end; an idle-exited session in the sidebar blocks it (desktop-liveness.test.ts:79-155).

## 4. First three things to look at on a real host

1. D1: an idle bound window after the app's idle timeout - its `session-end` record and the inspect `next` beside the
   judgment (LIVE 1).
2. `get_session` for archived / deleted / waiting-for-approval / refused, fed as liveness (LIVE 2; A1, G1).
3. In a cleared window holding work, the app's "Resume previous session" and the records it leaves (LIVE 3; X38).
