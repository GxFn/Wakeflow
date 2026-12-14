# Windows and pods

Read this when you are launching or retiring a window (step 1), refreshing windows after a
plugin update, or creating or closing a pod (step 13). It is Controller depth;
the immediate goal, the reading order and the boundaries are in `SKILL.md`.
On Claude Code the window transport decides the host steps: the steps below
name both, and `references/desktop-transport.md` details desktop sessions;
their steps are in `references/desktop-flow.md`.

## Step 1 - Windows and bindings

A logical window is a role plus a root: `controller`, `design`, `test`, and one
`product` window per repository. Its identity is the typed id in the config; the
display name is decoration and never says which window something belongs to. A
binding maps that logical window to the host handle you observed after launching
it; bindings live in the private local runtime, never in a public result.

Before the first launch: run the published helper's `preflight` - `node .wakeflow-local/runtime/hosts/claude-code/operations/assets/tmux.mjs preflight` under the tmux transport, `node .wakeflow-local/runtime/hosts/claude-code/operations/assets/desktop.mjs preflight` under desktop sessions - and read its result. Under the tmux transport read `sessionProven` and `insideTmux`. `sessionProven: true` means this session's own session-start record exists. Pipe your Controller window's inspect result to `self` only with `sessionProven: true`, `insideTmux: true` and matching `currentSocketName` and `session.socketName` (treat null as `default`). Otherwise, including `sessionProven: false` or `null`, this session only bootstraps and must never register itself or mark its pane. In that case `launch` the Controller window's own intent so a fresh Controller starts inside the configured tmux session, launch every other window with `--wait 0` (its result says `hook.sessionStart: pending` only because it did not wait; the record usually lands within seconds), give the user the exact command the helper printed - the helper's `switch` where it printed one and the user is inside tmux on the configured socket, otherwise preflight's `session.attach`, run in a terminal outside tmux - and register each window from the observation you kept, in launch order, without waiting for the user. A registration refused `hook-evidence-missing` means that window has not started: it is still showing its trust dialog (a directory the user has not trusted yet, or a repository with its own settings) or is still starting. A trusted directory shows no dialog, so never send the user to look for one: name the windows that are waiting, ask them to accept the dialog where one is shown (`Ctrl-b n` moves to the next window) and to keep this session open until you have registered the windows, and register those windows again when they say so; then run `mark --all` once every window is registered, show the handover card from `references/first-run.md`, and tell the user to continue in the tmux Controller and close this session with `/exit`. A window that a setup session started but never registered (it was closed too early) is still running: `launch` it as below and the helper adopts it instead of opening a second one (`adopted: true`); register that observation as usual. If adoption is refused (`adopt-unproven`, `window-ambiguous`, `window-present-not-claude`), never open a second window and never `teardown` from inside tmux: tell the user which window it is and what the refusal's `hint` asks of them - exit `claude` there with `/exit` (in all but one of the windows, for `window-ambiguous`), or close a window that runs something else with `Ctrl-b &` and then `y` - and `launch` again once they have. An unproven window that still shows its trust dialog only needs that dialog accepted. The user never sets tmux up by hand: you do it and tell them the one thing to run or press. If a bootstrap has to be redone before any window was registered, `teardown` kills that tmux session; with registered windows it refuses unless `--force`. Under desktop sessions `preflight` reports `desktop.appRunning` (when false, ask the user to start the Claude desktop app, sign in with their subscription and say when it is up, then run it again; `launch` refuses `desktop-unavailable` until then), `script.available` (the pseudo-terminal wrapper; `script-unavailable` otherwise) and the same `sessionProven`: a setup session running in the app is unproven and likewise never the Controller. Right after the fresh-initialize apply its permission classifier may refuse the helper, because the allow rules were written after it started: never try to work around a classifier refusal - start a new session in the workspace root (with `start_session` when the host offers it, otherwise ask the user to open one) that initializes Wakeflow there and continues the window launches. `launch` the Controller window's intent first, then every other window, one helper call each: `launch` waits for the session-start record itself and each session appears in the app's sidebar when it returns, so register each window from the observation you kept as soon as its call returns, then set its permission mode with the desktop `set_session_permission_mode` tool to the `value` its inspect step carries (`auto` unless the config says otherwise, and `auto` where it says `bypassPermissions` - tell the user so; the user approves the card once per folder), its reasoning effort with the desktop `set_session_effort` tool to the `value` its effort step carries, and its title with the desktop `set_session_title` tool. `not-trusted` means Claude Code has no trust record for that window's `trustRoot` - the workspace root, whose record covers the surfaces inside it, or a product repository; opening a folder in the desktop app does not always write it, so the root can be among them. Do not stop there: launch the remaining windows, then name every distinct `trustRoot` to the user in one question and say that Claude Code will load that folder's own settings and hooks once it is trusted. After their yes run `trust --window <windowId> --user-agreed` once per `trustRoot` - it opens that folder in the desktop app, which records the trust - and `launch` the refused windows again; a user who would rather do it themselves opens each folder in the desktop app (a new session there) or runs `claude` in a terminal there and accepts the trust dialog. Never pass `--user-agreed` without their word. There is no adoption on this transport: a window that was launched but never registered is archived with the user's authorization and launched again. When every window is registered, file the sessions into one sidebar group named after the program with the desktop `create_group` and `move_sessions` tools, show the handover card from `references/first-run.md` and tell the user to continue in the Controller session in the sidebar and to archive this one. The three-step launch, the other subcommands and the refusal codes are in `references/desktop-transport.md`.

Permissions are explicit: Wakeflow pre-approves only its own tools, per role, and its helper -
at the roots it writes and on every window it launches - never a shell-wide rule or a
parent-directory grant. Do not launch into a root that `legacyResidue` lists with `broad-permission`
or `additional-directories` until the user has deleted those entries or chosen to keep them.

Launching and registering:

1. Take the window id from the maintenance or pod result, then call
   `wakeflow_register_window_binding` with `inspect` for its current launch
   intent and execution instructions. Its role root is the assigned work
   location; the host instructions separately determine the chat's startup root.
2. Launch it by host means: pipe that window's `wakeflow_register_window_binding` inspect result (or its `launchIntent`) into the published helper's `launch`, run from the workspace root: `node .wakeflow-local/runtime/hosts/claude-code/operations/assets/tmux.mjs launch --window <windowId>` under the tmux transport, `node .wakeflow-local/runtime/hosts/claude-code/operations/assets/desktop.mjs launch --window <windowId>` under desktop sessions. The workspace's transport is `hosts.claude-code.windowTransport` (`tmux` unless the config says `desktop`); maintenance publishes only that transport's helper and `wakeflow_status` reports its state under `hostAssets`. Make every helper call its own Bash command with literal arguments - no shell loop, variable or chain of helper calls: only such a plain call matches the helper's allow rule, and anything else stops at a permission prompt the user has to answer. Either helper starts `claude` with the intent's parameters, waits for the session-start hook record of the session it started and prints the creation observation with `observationFile`, a reference to it: pass that object as the registration's `observation` instead of copying the observation out (a helper result's `closureFile` and a liveness `observationFile` go the same way into `closure` and `evidence.liveness`). The window starts with `--allowedTools` for its role's Wakeflow tools and its part of the helper (all of it for the Controller, only the callback subcommand - `deliver` under tmux, `landing` under desktop sessions - for a Test or product window, none for Design), in the permission mode from step 0. A Design, Test or product window also starts with deny rules (`--disallowedTools`) for edits to the paths Wakeflow manages - `.wakeflow-local`, `.wakeflow-active`, `wakeflow.config.json`, the root's two Claude settings files and the ledger - and the result's `writeDeny` counts them: `unexpressed` above 0 means that many of those paths got no rule (the path has characters a rule cannot spell, or the config names no ledger root), so tell the user. The rules stop the host's edit tools and the file commands it recognizes, not every process, and under desktop sessions they do not outlive the takeover into the app (the desktop helper's result says `afterTakeover: "not-carried"`). On both transports the plugin's own `PreToolUse` hook also refuses the edit tools (`Edit`, `Write`, `NotebookEdit`) on those paths once the session is bound as a Design, Test or product window; it does not read shell commands and lets a call through whenever it cannot tell (an unbound session, an unreadable config): never tell the user a window cannot write there. The workspace root's `.claude/settings.json` carries those two rules, Design and Test carry only their role's tools, and a product repository's `.claude/settings.json` is never written, so a trust dialog for a Wakeflow-written root lists only those rules. Entries it lists beyond them - `Bash(git *)`, `Bash(node *)`, `Bash(tmux *)`, a `..` directory - are 0.9.x residue (`broad-permission`, `additional-directories`) or the repository's own settings: accepting activates them, so the user deletes or confirms them before you launch, never you. Under the tmux transport the helper opens the window in the tmux session the intent names and generates the session id itself. After each registration run `mark --window <windowId>` so the tmux window carries the five Wakeflow options; `close --window <windowId>` prints the closure evidence a decommission needs. `panes --window <windowId>` prints the observation of that one window for inspect's `liveness`: its pane is always listed, with the claude process in it and what its screen shows (`idle`, `working`, `dialog`, `menu`, `input-not-empty`), and the observation names the window. A plain `panes` lists at most 16 panes and says `truncated` when it left some out; such a list proves nothing about a window it does not show. Inspect's `judgment.steps` name the helper calls for a window that is gone, cleared, stale or stopped (`references/windows-and-pods.md`); what those calls do and may answer: `resume --window <windowId>` starts `claude --resume` on the bound session in a new pane and prints the observation for `relocate` - it passes neither model nor permission mode, the host keeps what the session had - and `mark` follows the relocate. `rebind` finds the window's live marked pane, takes from the hook records the session that pane's claude process started with a `/clear` and prints its creation observation for `replace`; nothing restarts, and it works for your own window from this pane. It refuses `session-not-cleared` when no record links a cleared session to that pane and `clear-process-mismatch` when the window was restarted since; `resume` refuses `session-cleared` for a cleared window, because resuming the old session would undo the clear, and `launch` refuses `adopt-session-cleared` for an unregistered window whose claude moved to another session (have the user exit claude there with `/exit`, then launch again). `resume --window <windowId> --in-place --undo-clear` is the one call that does undo a clear, for a cleared window that holds work: the pane restarts on the bound session, where the delivery in flight lives, with the continue phrase as its next prompt (in the workspace's language, saying it comes from you and is not the user's; `--text <phrase>` replaces it, `--no-continue` leaves it out for a delivery that has not landed); binding, coordinates and marks stay, nothing to register. `nudge --window <windowId>` sends the continue phrase into an idle, empty input box (`nudged`) and sends nothing otherwise (`busy` with what it saw; `pane-missing` before a relocate is recorded); inspect decides when a window is to continue, the helper only guards the screen. `launch` and `resume` refuse while the located pane is still alive (`locator-live`; a live window on an older plugin is restarted with `resume --in-place`, as the plugin-update steps say), and report `resume-exited` / `launch-exited` when `claude` quit before its SessionStart hook: a session that never held a conversation cannot be resumed, so launch a fresh window instead. Both wait up to `--wait <seconds>` (default 20, at most 120) for that hook record; `hook.sessionStart: pending` with a live pane leaves startup unproven: inspect hook execution, keep the observation, register or relocate with it once the record exists, and pass a longer `--wait` next time. Under desktop sessions the helper starts the session in the background with `claude --bg` (the host assigns the session id; the intent carries no `--session-id`), lets its first turn finish, stops it and reopens it in the desktop app's Code tab with `claude --desktop --resume`, waits for that session's session-start record and prints the observation with `desktop.sessionId` (`local_` plus the session id) for registration; it waits `--wait <seconds>` (default 120) for the first turn and `--wait-session-start <seconds>` (default 30) for the record, refuses `locator-live` while a process of the window's recorded session still runs and `not-trusted` for a folder without Claude Code's trust record (the refusal's `trustRoot` is the folder that needs it: collect the distinct ones, ask the user once, and with their agreement run `trust --window <windowId> --user-agreed` once per `trustRoot` and `launch` the refused windows again; a user who declines opens that folder in the desktop app or runs `claude` there and accepts the trust dialog). After each registration set the session's permission mode with the desktop `set_session_permission_mode` tool to the `value` that step of the window's inspect carries, or the `afterTakeover.permissionMode` the launch printed where no step launched it, the inspect's `launchValues.permissionMode.used` when a helper from before the update printed none (the app reapplies the folder's remembered mode when it takes the session over; the user approves its card once per folder; a configured `bypassPermissions` is set as `auto` there, which you tell the user in plain words), then its reasoning effort with the desktop `set_session_effort` tool to the `value` of the effort step, or the `afterTakeover.effort` the launch printed where no step launched it, else the same inspect's `launchValues.effort.used` (the app drops the effort the launch passed; this is done once, for a session you just launched and registered, never after a restore or an adoption), and its title with the desktop `set_session_title` tool. The observation of one window for inspect's `liveness` comes from the desktop `get_session` tool, called with the desktop id in that window's inspect `locator.sessionId`: a `desktop-sessions` observation with `source: "session-list"`, that `windowId`, and the one row - or no row when the tool says there is no such session. A default `list_sessions` (twenty rows, archived ones left out) and the helper's `sessions` (the process view) show that a session is present, never that it is gone. The helper's `rebind` prints the creation observation of the session a `/clear` started in that window, and its `nudge` records a continue phrase and prints the `send` to make with `send_message` (`references/desktop-flow.md`). A session is resumed by sending it a message, so relocate does not apply, and it is closed with the desktop `archive_session` tool only on the user's authorization - never with `claude rm`. The steps for that transport are in `references/desktop-flow.md`; the refusal codes and what to tell the user are in `references/desktop-transport.md`. A helper refusal this text does not explain - an unfamiliar `reason`, or `reason: unexpected` with an `errorName` - is relayed to the user verbatim with its `hint`, `detail` and `causeCode`; then stop: do not retry it, do not edit files, do not read the helper's source.
3. Observe the handle the host reports for the window you just started.
4. Call `wakeflow_register_window_binding` to register it. Registration needs
   a real `session-start` hook record for that session at the startup root the
   host instructions require; project membership is a separate host
   observation, a hook record does not prove sidebar placement. A refusal for
   want of that record means the window did not start, started elsewhere, or
   the host's hook channel is not trusted yet - check the README's install
   steps before you retry.
5. Replaying the same registration is idempotent: it keeps the binding and
   returns it with `disposition: replayed` - the safe response to an ambiguous launch.

Other actions on the same tool:

- **inspect** recomputes the launch intent, reports the binding, the work
  claim and the locator state, and judges the window (next section). This is
  how you answer "is this window really bound" without touching anything.
- **replace** binds a new handle against the old binding. A stale digest is
  refused; re-inspect and replace against what is current.
- **relocate** keeps the binding and records where a resumed session now
  lives: same handle, new host coordinates, same CAS on the binding; a held
  work claim does not block it.
- **decommission** retires a window with its pre-close, close-result and
  post-close evidence. Use it when a window is genuinely gone, not to silence
  an inconvenient state. On Claude Code the tmux helper's `close` kills
  nothing when the pane no longer carries its Wakeflow marks (after a tmux
  server restart, say) and reports `closeResult: unknown`; decommission then
  goes to the manual host gate. Under desktop sessions the close is the
  user-authorized `archive_session` (`references/desktop-flow.md`).
- **release-claim** force-releases a work claim that no longer protects
  anything. It goes through in four cases: the claim is orphaned (its Demand
  is no longer active, or the window was bound again since - also on a live
  window; `wakeflow_status` names `work-claim-recovery` for that window); the
  window is observed gone; the holding session ended other than by a `/clear`,
  where a session end closes the window (tmux; under desktop sessions and
  Codex a session end alone never counts), unless the user resumed another
  conversation in that window and it still runs; or the claim is older than
  two hours and the window is not observed alive.
  Anything else is refused `claim-active`, its `details` saying what was
  seen. A live claim is protecting someone's work: a window that still runs
  keeps it until that work ends or the window does. The liveness you pass has
  to cover that window - an observation taken for it, or a complete list: one
  cut short, or taken for another window, proves nothing (`presence:
  unknown`), so take it again for this window.

## What to do about a window

Do not work out from memory which helper command fits a window's state.
Inspect judges it: `judgment.condition` says what is the case,
`judgment.action` is the one thing to do, and `judgment.steps` are the calls
that do it on this host, in order. It reads the same facts as
`wakeflow_status`, whose `nextActions` name the windows that need it
(`pod-window-registration`, `window-launch`, `window-session-cleared`,
`window-session-switched`, the stale-window routes, `work-claim-recovery`); a
delivery that stays silent, or a send the host refused, is the other reason to
inspect.

A window route says what is open, not what is due. A window that is gone is
brought back when something has to reach it - a delivery, a callback - when
the user asks, or when it is your own; the user may have closed the others
on purpose, so leave them and name them in your report. A window that still
runs on an older plugin is different: restart it once it is idle, before a
delivery reaches it. `wakeflow_prepare_delivery` does not check this: look
for the target's `windowId` among the stale windows of the status you read
for that step.

Give inspect a fresh observation of that window as `liveness`; the launch
step says how to take one for a single window. Without it the judgment rests
on hook records, which cannot say whether the window is there now, idle,
working or waiting. An observation that cannot be read, or does not cover
this window, is judged `unobservable`, never guessed around.

Do the steps as given, one call each, then inspect again:

- `helper`: run the published helper with exactly that `command` and those
  `arguments`; pipe this inspect result into it when `input` is
  `inspect-result`.
- `registration`: call this tool's `operation` with the helper's printed
  observation (`helper-output`) or the liveness you gave this inspect
  (`inspect-liveness`, as `evidence.liveness`); `replace` and `relocate` take this inspect's `binding.bindingId` / `binding.bindingDigest` as
  `expectedBindingId` / `expectedBindingDigest`, `release-claim` its `claim.claimDigest` as `expectedClaimDigest`, `register` neither.
- `tool`: that Wakeflow tool, for the delivery this window's claim names, or
  for the target inspect's `next.subject` names when there is no claim; a
  recorded outcome that keeps the claim ends the steps there: inspect the
  window again.
- `host-tool`: the host app's own tool; `needs` lists what it takes.
- `ask-user`: nothing to run - tell the user which window and the `reason`.

| `condition` | It means | `action` |
| --- | --- | --- |
| `unregistered` | no binding | `launch-and-bind` |
| `unobservable` | the observation could not be read or does not cover the window | `ask-user`: say what could not be read |
| `absent-resumable` | the window is gone, its conversation is kept | `recover-session`; `recover-session-and-continue` when it holds a landed delivery whose result is not in |
| `absent-not-resumable`, `checkout-missing` | gone with nothing to resume, or a pod window whose checkout was removed | `launch-and-bind`; holding work, `release-claim-and-launch`, which prepares the delivery again. `ask-user` when the removed checkout's branch still exists. A window whose checkout was removed and that holds work: `withdraw-delivery-and-launch` when no send of its delivery is recorded - record the attempt as it went (`failed-before-send` comes back `rejected-before-send`; `sent` comes back `indeterminate` and keeps the claim), relaunch, prepare again; `ask-user` (`checkout-missing-holding-work`) when it was sent, landed or cannot be read - the work may live in that session, so the user cancels the Demand or lets you close the window; then inspect it with a fresh observation, and it is judged gone. Where only the user can agree to close a window that is still open, its relaunch or withdrawal is `ask-user` (`checkout-missing-window-open`) instead: when you know its prompt was never sent, record `failed-before-send` first; close it once they agree, then inspect it with a fresh observation |
| `cleared` | `/clear` was typed there: the same process runs a session the binding does not name, so no delivery to it can be shown to land | `adopt-session`; holding work, where the host can go back to the bound conversation, `return-to-session` (with the continue phrase) for a landed delivery whose result is not in, `return-to-session-quietly` otherwise, `wait-for-turn` while it works, `ask-user` for a dialog, menu or typed input; `ask-user` where it cannot go back |
| `switched` | another conversation was resumed in that window | `ask-user` |
| `stale` | it started under an older plugin | `restart-in-place` once idle, `return-to-session` when it holds a landed delivery whose result is not in (its outdated server refuses that import, so the continue phrase goes with the restart), `wait-for-turn` while it works, `launch-and-bind` when it never held a conversation (`wait-for-turn` while it holds a claim), `ask-user` for a dialog, menu or typed input. Where the host restarts a session on its next message, only while it holds such a delivery: `wait-for-turn` while it works, `ask-user` for a dialog, menu or typed input, otherwise `ask-user` (`stale-holding-work`); without one it is judged as if it were current |
| `stalled` | its delivery landed, no result came back, nobody else has prompted it since, and it has sat idle for ten minutes | `continue`; `ask-user` (`nudges-exhausted`) once it was pushed three times |
| `awaiting-user` | a dialog, a menu, typed input, or the host waiting for the user there | `ask-user` |
| `nominal` | none of these | `none`; `prepare-delivery` when it holds no claim and its target still waits on a delivery issued to the window's earlier binding - steps that stopped after the window was replaced; when it was replaced other than by the steps an inspection gave and that delivery landed or stayed indeterminate, ask the user first whether the earlier conversation is gone (`binding-changed` in the refusals reference) |

A `switched` window runs a conversation Wakeflow did not bind - for all
Wakeflow knows, the user's own. Status names it `window-session-switched`,
owned by the user, when its hook records can tell, and
`wakeflow_prepare_delivery` and a re-arm for that window are then refused
with the same reason. Deliver nothing to it and do not restart, resume or
relaunch it - not even when it also reads `stale`, and verify does not count
it in `windows-stale:<n>` - until the user has answered. Tell the user which
window it is, that it is running another conversation, and that the choice is
theirs; do not switch it back on your own. It holds up nothing else: go on
with what you own. What their answer leads to:

- Back to the bound conversation: they `/resume` it in that window, or, on
  Claude Code under tmux and when they ask you to, you pipe that window's
  inspect result into the helper's `resume --window <windowId> --in-place`
  once it is idle (add `--undo-clear` when it holds work: the continue phrase
  goes with the restart) - not for your own window, where only the user can
  `/resume`. The other conversation stays in their history. Inspect it
  again: the route clears.
- Keep the other conversation: under tmux your own Controller window can
  bind it - the helper's `self` (your own inspect result piped in) prints
  its observation and `replace` registers it; then `mark --window <yours>`,
  as callbacks into your window are refused until the new binding's marks
  are written. No other window can bind it,
  and under desktop sessions not even yours: such a window takes no
  deliveries until it is registered again. With their agreement close it;
  it is then judged gone like any closed window - brought back on its bound
  conversation when that conversation has had a turn, launched afresh
  otherwise - and their other conversation stays in their history.
- The other conversation is over, or the window was closed: once the host
  records that conversation's end, status stops naming the window as
  switched. The
  records may still say switched when no end was recorded (a pane killed
  outright) or a new process took over the old process id. Either way,
  inspect that window with a fresh observation and follow the judgment - a
  window that is gone is judged absent, and its steps bring it back, after
  which status no longer names it. On Claude Code under tmux a server
  restart, like closing that window, ends the other conversation; when you
  bring such a window back, tell the user it returns to the bound
  conversation and that theirs stays in their history.

What keeps a conversation is yours to do without asking; say in one sentence
what you did. Going back to a bound conversation undoes the user's `/clear`
in that window - tell them; only when they cleared it to stop that work is
it theirs to say so, and then it is a rework or a cancel. The user is asked
only where the action is `ask-user`. It may be this window: a fresh session
here after a clear meets its own window as `cleared` first; adopt it, then
go on from `next`. After an adoption a window whose process started under an
older plugin still reads `stale`. A `launch-and-bind` on a window that is
still open starts a fresh session and passes the configured model, so a
model the user set there by hand is not kept. Where inspect reports
`launchValues`, they say what the session had and what the launch uses. A
relaunch applies them. A resume does not: on Claude Code under tmux a resume
or an in-place restart passes neither model nor permission mode, so the
session keeps its own and only the effort applies; under desktop sessions a
resume passes none of the three. Under desktop sessions the app drops the
launch's effort when it takes the session over, so you set it once after the
permission mode and before the title (`references/desktop-flow.md`); say the
effort a session runs at only from what `get_session` returns. After a
relaunch the `register` or `replace` result lists in
`launchValuesNotConfigured` every value whose `source` is not `configured` -
`session` (the session's value is kept: a tighter permission mode, or an
effort the host supports), `tightened` or `not-kept` (the session's value is
not kept; the configured one is used), `transport` (this transport sets
another value). Before anything is delivered to that window, name it, each of
them and that a hand-set model is not kept, in one sentence; for each, the way
back: change it in that window and finish a turn there; a model is selected
again there. What the session had comes from its hook records, so a change
made after its last turn or in a cleared session before it was adopted is not
seen. An effort changed before a session's first finished turn is seen only on
Claude Code under tmux after a launch or a relaunch; after a resume, an
in-place restart or a desktop takeover it is seen once two turns there report
different levels, so there the way back for an effort is to change it after a
first finished turn. A
choice whose records aged out (30 days) is kept only where an earlier
relaunch carried it. Where `launchValues` is null,
the fresh session starts at the configured values; say so the same way.
Where `steps` is empty for an action other
than `none` and `wait-for-turn`, this host has no helper for it and the
launch step's text applies.

Wakeflow never opens, inspects or closes a window. Every one of those actions
is yours, and the binding tool only records what you observed.

## Hook history

Hook records are private facts. New records use UTC-day and digest-prefix
partitions; older flat records stay readable in place and status aggregates
every observed record. `observation-query-incomplete` means an incomplete
query, never that a delivery did not land; `observation-query-unavailable`,
directory races and unreadable partitions mean unavailable, not an empty
channel. Unknown entries stay visible as skipped; a damaged shard can need
manual diagnosis. Retirement is best effort in bounded batches, never drops
records to fit a count limit, and keeps the 30-day age boundary.

## After a plugin update

`runtime` describes the MCP server serving this call. A changed manifest at
its own path produces `server-outdated` / `runtime-artifact-outdated`; a missing
manifest produces `manifest-unavailable` / `runtime-artifact-unavailable`.
Inspect the installation and reload this server before it performs maintenance.
The owner named in `next` comes from the host profile: `controller` where this
Controller can restart its own window in place through the host procedure
below, `user` where only the user can restart it - the application on Codex,
the session (archived and restored) on Claude Code under desktop sessions.
These checks do not identify the host-selected sibling installation.

The serving MCP rejects mutations while its own manifest has changed or is
unavailable; reads and previews remain available.

A session may keep the tool definitions it loaded before the update, in this
window and in any peer window, and loading a tool again may not replace
them; a fresh or compacted session holds the new ones. The server checks the
current contract, so go by the skill and references you read again: a refusal
naming a member you sent (`additional:<member>`) or a member your definition
lacks is this mismatch, not a fault in the workspace.

A window's `lastObservation.observerManifestDigest` identifies the hook observer
only. SessionStart can occur on resume or compaction; Stop also does not prove
that the window's MCP or instructions reloaded. Each bound window's `runtime`
is therefore `stale` or `unverified`. `stale` means the latest start of its
session that loaded the runtime (a `/clear` or a compaction does not) came
from an older artifact: that session started under the previous plugin and has
not restarted since. Where you
restart windows, strict verification counts those you restart as `windows-stale:<n>`, fails the
`runtime-artifact` gate and names `window-artifact-stale` in `next`. Status `nextActions` routes
each stale window, so do not probe them: `stale-window-resume` (its session holds a prompt record:
restart it in place) or `stale-window-relaunch` (it never conversed: a fresh window replaces it); that window's inspect gives the steps.
A stale window that runs another conversation is routed `window-session-switched` instead: it stays the user's and the count leaves it out.
Where the host restarts a session on its next turn they are `windows-refresh-pending:<n>` on a passing gate.
`unverified` is the state of every bound window that is not stale - a start
record never proves a reload, so a window just restarted on the current
artifact reads `unverified` too; verification
reports `window-runtime-unverified:<n>` as information on a passing gate, never
as a failure. Mention it only when the user asks; do not fabricate records, rebind,
or repeatedly restart windows to clear it (the `window-session-cleared` rebind
answers a different fact), and do not treat `unverified` as a blanket
prerequisite for unrelated actions.

A window's `attention` says whether the host is waiting for the user there:
`needed` when the bound session's latest hook record is a Claude Code
`Notification` other than an idle prompt (`notificationType` names the cause),
`none` once a later record superseded it, `null` without a binding or any
record. Tell the user which window needs them; their action there clears it, no
tool does. On Claude Code the hooks also mark a bound window's name in the
window list where the host has one: green `+` working, red `?` waiting for
you, nothing when idle (`mark` sets that format): a hint, never evidence; a
desktop session shows only the app's own markers.

A registered window's `launchIntent` says whether it still runs with the launch
parameters recorded at its handshake: `current`, or `drifted` with `changes`
naming each value that differs (an empty list: its root, pod, title or the host
profile moved; `comparison: "config"` is an older binding compared by the whole
config digest). `session` shows the model the session last reported (at its
start or at the end of a turn) and the permission mode the host reported.
Only a replacing handshake renews the record; no gate fails on it, no action follows from it: never rebind for it, and do not report it unless the user asks.
A `window-session-cleared` replace renews it too, though the process keeps the parameters it started with.

Order: this server first; once it is current, load the `wakeflow-controller` skill again and read again from disk the references you use, before you verify or write; then the published host assets, then the peer windows. Once this server is current and verify fails `host-settings-assets` (status then lists `workspace-maintenance` ahead of the stale windows), preview and apply reconcile before you restart or launch any peer: where a published helper starts the windows, a window started by the previous artifact's helper lacks what the current one adds at launch, such as the write-deny rules - restart such a window once more after the reconcile.
Restart the stale windows with the host's procedure: under the tmux transport, if this serving MCP is outdated, first tell the user in one sentence that this window will restart in place in a few seconds and carry on by itself, then pipe your own inspect result into `node .wakeflow-local/runtime/hosts/claude-code/operations/assets/tmux.mjs resume --window <this windowId> --in-place` and end your turn. It returns at once (`self: true`, `scheduled: true`); about two seconds later this session restarts with the updated plugin and a fresh Wakeflow server - no `/mcp` reconnect is needed - and resumes by itself with a prompt to load this skill again (the copy in your context predates the update), call `wakeflow_verify` and continue where you left off. A helper installed before in-place restarts existed refuses `--in-place` as `argument-unknown`: then ask the user to run `/mcp` in this window and reconnect `wakeflow`, run a reconcile as in step 0, which installs the current helper, and start this section again. If this server is already current, skip its restart. For peer windows that verify reports as `stale` (`windows-stale:<n>`: each such session started under an older artifact), `wakeflow_status` lists one action per window: take the `stale-window-resume` ones one at a time, each only while it sits idle at an empty prompt, and pipe each one's inspect result into `resume --window <windowId> --in-place` as its steps say - with `--undo-clear` when it holds a landed delivery whose result is not in, which its outdated server refuses to import, so the continue phrase goes with the restart - one helper call per Bash command. The session restarts inside its own pane on the updated plugin; the binding, coordinates and marks stay, so there is nothing to relocate or mark, and `hook.sessionStart: pending` means startup is unproven; inspect hook execution. `window-busy` means that window is working, shows a dialog or menu, or holds typed input, and `--force` does not override it: go on with the next window and retry this one once its turn has ended - a dialog, a menu or typed input waits for the user, so tell them which window it is. A peer window whose Wakeflow server is disconnected (the window says so, or the user tells you) is restarted the same way once it is idle: the restart starts a fresh server, so nobody runs `/mcp` there; when it was in the middle of a delivered task add `--undo-clear`, which restarts the bound session with a continue phrase whether or not it was cleared. `resume-exited` means the process exited before startup evidence; read the refusal's `hint` and that pane before retrying. `session-cleared` means that window's conversation was cleared with `/clear`: inspect it and do the steps it returns (`rebind`, `replace`, `mark`); status then routes it as stale again if its process still runs the older plugin. `panes-unavailable`, `pane-missing` or `pane-dead` means that window is not running at all - tmux was restarted or the pane was closed - so there is nothing to restart in place: bring it back yourself with `resume --window <windowId>` without `--in-place`, register the printed observation with `relocate` and `mark` it, as for any window whose pane is gone; it starts on the updated plugin. A `stale-window-relaunch` window (its session never conversed, so `resume` would refuse with `resume-never-conversed`) is not probed or resumed: close the old one, launch it again, register it with `replace` and `mark` it - four calls, one helper call per Bash command, each printed result kept verbatim: `close --window <windowId>` (the binding stays; this is not a decommission), `launch --window <windowId> --wait 60` with that window's current inspect result piped in, `wakeflow_register_window_binding` with `operation: "replace"`, the printed `observation` and the `expectedBindingId` / `expectedBindingDigest` the inspect returned, then `mark --window <windowId>`; never reconstruct those calls from your own session transcript or from the plugin's source. Under desktop sessions nothing restarts in place: an outdated server refuses writes (`runtime-artifact-outdated`), and a session's process may keep the old server for hours, so tell the user in one sentence that the update is not picked up yet and read `wakeflow_status` again on your next turn; when it still shows the runtime artifact outdated, ask the user in one sentence to archive this Controller session, restore it and message it: the message restarts its process on the current artifact; still outdated after that, tell the user and write nothing until it changes. Once status shows the runtime artifact current, load the skill again and read the references you use again from disk, then call `wakeflow_verify` and preview and apply reconcile. Peer windows reported `stale` are `windows-refresh-pending` on a passing gate there: a session runs on the current artifact once its old process has ended and its next message has started a new one, and that process may live for hours, so restart none and send none a message for it (before a delivery to one, and for one holding a landed delivery, `references/desktop-flow.md` says what to do); a session is resumed by sending it a message, so nothing is relocated. A session that is gone (archived or deleted) is brought back by you, without asking, and the user is told in one sentence: inspect that window with its observation and do the steps - an archived one is restored with `unarchive_session` and keeps its binding; a deleted one is replaced by a fresh `launch`, a `replace` of the binding, the permission mode and the effort its steps carry and its title; relocate does not apply on this transport. After an update read a reference again before you act on it: what this conversation read earlier is the older text. Afterwards
preview and apply reconcile for repairable workspace gates that remain. A peer's `unverified` state remains
separate from those repairs and from Controller acceptance of returned work.

## Pods

A pod is the only execution-environment abstraction: a complete window set
(controller, design, test, one product window per repository) plus one
execution location per repository. The main pod is `primary` and sits in the
main checkout; every other pod works in a worktree.
The primary pod's Controller registers the new pod's windows and handles retirement, checkout disposal and final close.
For `pod-window-registration`, match the window to its pod. Setup means a worktree pod in `creating` with no active Demand.

`wakeflow_pod` create:

1. Preview to derive the plan; it writes nothing. Its `advisories` name each repository whose root `package.json` reaches outside the repository by relative path (`relative-path-dependency`, with the dependency names): tell the user before applying.
2. Apply with exactly what preview returned. One config transaction registers
   the pod, its window set, and one worktree intent per repository.
3. Create each worktree by host means: a worktree pod's windows open as their own set: under the tmux transport in a tmux session named `<configured session>-<pod name>` (the launch intents carry it as `execution.tmux.sessionName`; the first `launch` into that session creates it and prints the `attach` command to give the user, and retiring the pod's last window removes the session), under desktop sessions as further sessions in the app's sidebar, titled with the launch result's `window.name`. The helper's `launch` prepares the worktree from a `local-head` worktree intent before it starts the product window: it creates `<repository>/.claude/worktrees/<name>` from the repository's local HEAD on branch `worktree-<name>`, reuses the checkout only when this repository's worktree list has it, and adds `.claude/worktrees/` to the repository's `.git/info/exclude`; its result says `worktreePrepared: created`, `reused` or `reattached` (the checkout had been taken off its branch and stood at that branch's commit, so the helper checked the branch out again). Under the tmux transport the window then starts with `claude --worktree <name>`, which only locks that existing checkout; under desktop sessions it starts with the checkout as its working directory and never with `--worktree` - the app would claim such a checkout as its own worktree, and archiving the session or `claude rm` would delete it. The helper refuses without writing when the placement is not the repository top level (`worktree-root-not-toplevel`), when `worktree-<name>` exists without its checkout (`worktree-branch-exists`: ask the user whether to delete or rename it) when another directory holds the path (`worktree-path-occupied`), or when the existing checkout is off its branch with commits the branch lacks (`worktree-head-detached`) or on another branch (`worktree-head-mismatch`): tell the user and let them decide where those commits go. A launch that fails after the checkout was prepared still reports `worktreePrepared` and `worktreeBranch`, so tell the user that checkout was left behind. Once the session has started, `launch` compares its hook-recorded working directory with the prepared checkout and refuses `worktree-cwd-mismatch` when the session is not working in it; have the user close that window, then launch again. Do not start such a window with a bare `claude --worktree`: without an existing checkout Claude Code creates it from the remote default branch, not from the local HEAD. Then launch that
   pod's windows using their host launch instructions and register each binding as in
   step 1. A product window in a pod is refused registration until its worktree
   is actually there and observed, and a checkout another live pod already
   holds is refused as `worktree-occupied`. Bring the pod up in this order:
   its Controller and Design windows, then every product window with its
   worktree observation, and only then its Test window - the Test window's
   launch intent lists the worktrees as attached directories, and that list is
   read from the receipts the product registrations wrote. A repository that
   depends on a sibling checkout by relative path (`file:../Name`) cannot
   resolve it inside a worktree, so its own install and tests may not run there; say so in that pod's task packages. The product windows
   need not start one by one: launch them all without waiting (`--wait 0` on
   the Claude Code tmux helper; the desktop helper returns once the session
   has started), keep each printed observation, and register them once their
   session-start records exist. A tmux launch that printed `worktreeObservation: "pending"` did not wait for the worktree record, and registering that observation is refused `worktree-receipt-required`: once the session is up, run the same `launch` again - it starts nothing, adopts the running window (`adopted: true`) and prints the complete observation to register.
4. If receipts and config disagree after an interruption, reconcile with
   recover before doing anything else.

While a pod is open, its Controller claims its own package from the shared
board and passes its own `demandId` to status. A claim whose preview names no
pod opens in the primary pod; passing the pod's `podId` chooses another. One
Demand per Controller still holds. Between archiving a pod's Demand
and closing the pod, `wakeflow_status` lists the branches its accepted results
left unmerged (`source: archived`).

`wakeflow_pod` close, after the user has merged or abandoned the branch:

1. No Demand may be active on the pod: archive its Demand first, if it has one.
2. Record the branch dispositions. This is the phase that says what happened to
   the work - do not record "merged" for a branch you have not seen merged.
   A branch status still lists as unmerged proves nothing either way: Wakeflow
   reads branch tips, not history, so it recognises only a fast-forward or a
   deleted branch, and a merge commit or a squash stays listed. Check it
   yourself (`git merge-base --is-ancestor <commit> <branch>`); a squash
   leaves no ancestor to find, so ask the user.
3. Retire the pod's windows, then remove its checkouts with the
   `git worktree remove` command the status suggests. A host may lock a
   checkout while its session runs; once that window is retired the lock is
   stale, so `git worktree unlock` it first, then remove and
   `git worktree prune`. Wakeflow never removes a checkout itself. What stays
   behind is the user's to tidy: the pod branch (`execution.worktree.hostBranch` in
   that window's inspect result), on Claude Code a `.claude/worktrees/` line
   in each repository's `.git/info/exclude`,
   and an empty `.claude/worktrees/` directory. Suggest `git branch -d <branch>`
   for a merged branch, ask before `git branch -D` for an abandoned one, and,
   on Claude Code, say that the same pod name is refused (`worktree-branch-exists`) while that
   branch still exists.
4. Remove the pod. Closing in this order is what keeps the config and the
   worktrees from disagreeing.

## Reading the workspace

`wakeflow_status` is one observation across every domain: overall state, board
counts, active Demands with route and frontier, windows with identity, claims
and projection freshness, pods with their execution location, repository
pointer facts, hook channels, active projection freshness and the next actions.
Pass a Demand to attach its route, or its archive receipt once finished. Treat
`next actions` as the answer to "what now": it is derived from state; your
memory of the conversation is not. It reads records, not screens. A window
switched to another conversation is named `window-session-switched` only
where its records can tell - a session started under a much older plugin
cannot, and then only an inspect with an observation shows it. A window
whose Wakeflow server is disconnected leaves no record of that, and inspect
does not see it either: it looks like any other until the user says so. Say
that status names no other window, never that the others are fine.

`wakeflow_verify` is the strict read: each gate passes, fails or is unavailable,
and unavailable is counted apart from failure so "we could not check" is never
"it is fine". It repairs nothing. Run it when status looks self-contradictory
and when a delivery looked sent but no evidence came - the hook channel gate
is the usual cause; the README names the host actions. A completion runs only
the Demand's own gates - verify's `demand` section, given a Demand id.

Projections are deterministic rewrites. A file under `.wakeflow-active/` whose
Wakeflow marker line was removed is reported, not rewritten; an edited file
that keeps the marker is replaced at the next refresh. A
window's runtime projection that is missing or stale is different - verify
names the window in its `window-runtime-projection` gate and reconcile rebuilds
it; an unreadable one is only reported, and it holds the whole reconcile back.

`hostAssets` reports, per host, whether the files Wakeflow published (on
Claude Code the window helper of the workspace's transport and, under tmux,
the status line) still have the artifact's bytes: `status`, `settings`, and in
`companion` the helper that does not.
A helper that is `drift`, `missing` or `mode` is not yours to run:
`wakeflow_prepare_delivery` refuses with `host-asset-<status>` until a
reconcile republishes it - never repair it by hand, and tell the user something rewrote the file unless the plugin was just updated (then the drift is the update).
`settings: custom` is the user's own status line.

`legacyResidue` lists what the old JavaScript plugin left behind in the
workspace root, the present repository roots and the support-surface roots:
`scope-block` (an old instruction block the product windows still read),
`broad-permission` and `additional-directories` (settings entries that let a
window run shell commands or edit the parent directory without a prompt),
`root-marker` and `ledger-directory`. They are user-owned files: report each
one with its root, path and line and let the user delete them; Wakeflow never
removes them. `unreadable` counts files it could not check,
which is not an absence. A fresh initialization refuses while the workspace
root itself carries one (`fresh-legacy-residue-present`).
