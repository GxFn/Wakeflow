<!-- wakeflow-hosts: claude-code -->
# Desktop sessions: the steps on this transport

Read this on Claude Code when the workspace's `hosts.claude-code.windowTransport`
is `desktop` and you are at step 1, at the host effect of step 8, handling the
callback, closing a window, working with a pod or refreshing after a plugin
update. What the transport is, its prerequisites, the helper's subcommands and
its refusals are in `references/desktop-transport.md`; everything that does
not depend on the transport stays in `references/windows-and-pods.md` and
`references/planning-and-delivery.md`, and the boundaries are in `SKILL.md`.

## Step 1 on this transport

1. Run `preflight` and read it back. A first-run setup session - whether it
   runs in the desktop app or in a terminal - is never proven and never
   becomes the Controller; it launches the Controller window first and every
   other window after it. Right after the fresh-initialize apply, the setup
   session's permission classifier may refuse the helper: the allow rules
   were written after that session started, so it never loaded them. Never
   work around a classifier refusal - no other command form, no run on the
   user's behalf. Start a new session in the workspace root (with
   `start_session` when the host offers it, otherwise ask the user to open
   one there) whose first prompt asks it to initialize Wakeflow here - on the
   existing workspace that previews reconcile and continues with step 1 - and
   continue the window launches from that session. Its `preflight` may
   report it proven, but on this transport only a session `launch` started
   is a window, so it still launches the Controller window first.
2. For each window: inspect, pipe the result into `launch --window
   <windowId>`, one call per Bash command. `launch` returns only after the
   session-start record exists, so register that window from the printed
   `observationFile` as soon as the call returns, before launching the next one
   or in launch order afterwards - never wait for the user between windows
   unless a refusal names them. `not-trusted` does not stop the round: launch
   the remaining windows first, then name every distinct `trustRoot` to the
   user in one question - say that Claude Code will load that folder's own
   settings and hooks once it is trusted - and after their yes run
   `trust --window <windowId> --user-agreed` once per `trustRoot` and
   `launch` the refused windows again.
3. Right after each registration call the desktop
   `set_session_permission_mode` tool with the window's `desktop.sessionId`
   and the `value` its inspect step carries: the app applied the folder's
   remembered mode when it took the session over. Where the launch was not a
   step of the judgment - the user asked for a fresh session in a window that
   was fine, so inspect carries no step - the value is the
   `afterTakeover.permissionMode` that `launch` printed from the inspect
   result you piped into it; when `launch` printed no `afterTakeover` (a
   helper from before the update), the inspect result's
   `launchValues.permissionMode.used`. That value is the
   configured mode (`auto` unless the config says otherwise) or the tighter
   mode a relaunched session kept: set it as it stands, never the
   configured mode in its place and never a mode you work out yourself;
   a configured `bypassPermissions` is set
   as `auto` here, which you tell the user in plain words - the value
   already carries that. The app may show
   one approval card; the user approves it once per folder and the folder
   remembers it. When the tool refuses or the user declines the card, do not
   retry: name the window and the mode it should have, ask the user to set it
   in that session, and go on - it works in the folder's mode until then.
   Next call the desktop `set_session_effort` tool with the same id and the
   `value` of the effort step - where no step launched it, the
   `afterTakeover.effort` that `launch` printed, else that inspect result's
   `launchValues.effort.used`: the app drops the effort the launch passed when
   it takes the session over. Do it once, here, before the window is the
   user's: never after a restore, an adoption, the app's own restart or a
   `replayed` registration, and never later - a launch cut off before this
   call is not made up for. When the app does not perform it, say so and go
   on; it holds up no delivery. Say the effort a session runs at only from
   what `get_session` returns; naming the launch values that are not the
   configured ones is a separate sentence (`references/windows-and-pods.md`). Then the title: after `launch` and
   either `register` or `replace`, the last step sets it once to the launch
   result's `window.name` (no pod prefix) with `set_session_title` - do it also
   when the sidebar already looks right. The title is decoration that
   keeps the sidebar readable, never evidence. When the app asks to confirm a
   rename, that is a one-time question for the user.
4. There is no adoption on this transport. A window that a setup session
   launched but never registered keeps its observation only in that session:
   when that session is gone, ask the user to authorize archiving the stray
   session, then `launch` and register again.
5. When every window is registered, file the sessions into the program's
   sidebar group ("Pods"), show the handover card from
   `references/first-run.md` and tell the user to continue in the Controller
   session in the sidebar and to archive this setup session.

Permissions are the same as under tmux: the helper starts every session with
`--allowedTools` for its role's Wakeflow tools and its part of the helper (all of it for the Controller, only `landing` for a Test or product window, none for Design), and outside the Controller
with the managed-path deny rules (those do not outlive step 3's takeover - the app restarts the session with its own arguments; from then on the plugin's `PreToolUse` hook refuses the edit tools on those paths once the window is bound, and shell commands are not checked); the
settings rules maintenance writes are unchanged, and a product repository's `.claude/settings.json` is never written.

## Step 8 - delivering on this transport

1. Read the prompt from the permit's `promptRef` file and send it, once, with
   the desktop `send_message` tool to the target window's desktop id: the
   permit's `hostAction.desktopSessionId`, the same `local_` id that window's
   inspect returns as `locator.sessionId`. Never look a session up by its
   title. A send to the wrong
   session cannot land: landing is the bound session's record. Pass the text
   exactly as the file holds it: Wakeflow wrote it when it issued the permit,
   and landing is matched on that `promptDigest` (on the permit id only
   where the host altered the text).
   Never reconstruct the prompt from the conversation. Every backslash in
   the file is a literal character and must arrive as one.
2. Keep what the tool returned and record it as
   `attempt: { status: "sent", sendReturn: <the return, unchanged> }` when
   you call `wakeflow_record_delivery_outcome`; Wakeflow stores only the
   digest of its canonical form. `delivered` means the session took the
   message at once; `queued` means the session was busy and takes it when its
   turn ends; `unconfirmed` means the session has not started on it yet but
   still may - a slow turn start, after its process exited while idle, say -
   so record it as sent, run `landing` with `--wait-landing`, and never send
   it again for that; a return that says the message was not sent is
   `status: "failed-before-send"` with that return - record it so, then
   re-arm with `wakeflow_rearm_delivery`. Your send return is your own report,
   never host evidence: without a landing record the outcome stays
   indeterminate (`agent-declaration`).
3. Right after the send returns, before any other step, run `landing --window
   <windowId> --prompt-ref <the permit's promptRef>` - with
   `--wait-landing <seconds>` after a `queued` send - and then record the
   outcome: the window may finish and try to import within a minute, and its
   import is refused until the outcome is recorded. It reads the record
   Wakeflow reads: `landed: true` means the outcome will be accepted;
   `match: "identity"` (evidence kind `hook-record-identity`) adds that the
   host altered the text on the way - tell the user which delivery, send
   nothing again: the window works from the task package. `landed: false`
   means indeterminate, resolved exactly as `references/planning-and-delivery.md`
   says - wait, run `landing` again later, and resolve only on evidence (a
   `recordId` is the `hookRecordId` a resolution cites). A `latestPrompt`
   beside it is that session's newest prompt, under another digest and
   without the permit id: when its `recordedAt` is your send, the text
   arrived cut short or mangled - never send it again, resolve on that
   record. No screen readback here: the outcome carries no `readback`.
   With `landed: true` the helper also prints `outcomeFile`: pass it as
   `outcome` when you record, in place of `attempt` and `observedAt`.
4. A session that shows a permission prompt or a dialog holds the message
   until the user answers there (a mode other than `auto` is the usual
   cause). That is not a failed send: the message lands when they answer.
   Tell the user which window is asking.
5. A window may run in another permission mode or effort, or on another
   model, than its launch set: after step 3 of Step 1 those are the user's to
   change in that session. Nothing follows from it - the delivery landed and the window
   works. Do not set it back and do not report it on its own;
   `wakeflow_status` keeps the configured and the reported model and
   permission mode side by side under the window's `session`; it holds no
   effort. If the window then stops at a permission
   prompt, the host says so (`attention: needed`) and item 4 applies.

The tmux helper's `deliver` and `panes` do not exist here. When a delivery
stays silent, or a send was refused, inspect that window with its
observation (below) and do the steps the judgment returns.

## Observing one window

Call the desktop `get_session` tool with the window's desktop id (its
inspect `locator.sessionId`) and pass what it says as inspect's `liveness`:

- the session exists: `{ kind: "desktop-sessions", source: "session-list",
  windowId: <the window>, sessions: [<one row>] }`, the row as
  `references/desktop-transport.md` spells it, with its `archived` flag;
- the tool says there is no such session: the same object with
  `sessions: []`;
- the tool errors or the host refuses it: no `liveness` at all, never
  `sessions: []` - without a session list nothing can call the session gone.

Only such an observation - a session list taken for that window - says a
session is gone: archived (it can be restored) or not there at all (it
cannot). A default `list_sessions` returns twenty rows and leaves archived
sessions out, and the helper's `sessions` sees only running processes; a
session missing from either may still be in the sidebar, so neither proves
anything but presence. A listing of the whole sidebar also shows sessions
that are not this workspace's: to look at one window, read that one session
by its desktop id and never take the whole listing. The judgment's steps on
this transport:

- `unarchive_session` restores an archived session; its binding stays, and a
  delivery it refused is re-armed and sent again.
- `launch`, then `replace`, then `set_session_permission_mode` and
  `set_session_effort` with their steps' `value` and `set_session_title`,
  replaces a session that no longer exists. A fresh session the user asks
  for in a window that is fine and holds no claim (inspect's `claim`) takes
  the same five after they agree and you have archived the old one
  (`archive_session`); no step carries the mode or the effort then (Step 1,
  item 3), and the values are named as after any relaunch
  (`references/windows-and-pods.md`). While the window holds a claim,
  `replace` is refused `claim-held`: tell the user it has work in progress
  and archive nothing.
- `rebind --window <windowId>` (the inspect result piped in), then `replace`,
  adopts the session a `/clear` started: the desktop id stays, the helper
  prints the creation observation of the new session. It refuses
  `session-not-cleared` when no record links a cleared session to the window.
- `nudge --window <windowId>`, then `send_message`: the helper sends nothing.
  It writes the record that marks the continue phrase as yours and prints
  `send` - the `text` and the `desktopSessionId` to pass to `send_message`,
  unchanged - with `status: "ready"`; `busy` means the process view shows the
  session working: send nothing. Without that record the phrase would count
  as a prompt someone else typed into the target's session.

A cleared window that holds work is judged `ask-user`
(`cleared-holding-work`): no way back to the bound conversation is known on
this transport. Tell the user which window it is and that its delivery
belongs to the conversation the clear left behind. There is no step of yours
here: do not adopt the new session, release the claim or send the delivery
again on your own. Cancelling the Demand releases the claim; anything short
of that is the user's to decide with you.

## The callback

A product or Test window returns its wake-controller callback by
sending the callback permit's prompt to the Controller's desktop session id
with the `SendMessage` tool, once, and records no outcome for it: the
Controller session's hook record decides landing. That id is the callback permit's
`hostAction.desktopSessionId`, read from your current binding when the result
is imported. The delivery prompt carries no desktop id - it is archived with
the Demand - so your three paragraphs carry none either, and nobody derives
one from a hook session id. A callback sent elsewhere never lands in the
Controller session.

A callback to a busy Controller is queued and opens a new turn when the
current one ends; to an idle Controller it starts the turn at once. That is
why the Controller needs no polling on this transport. Landing is still the
callback's `user-prompt-submit` record in the Controller session.

## Marking, closing and replacing a window

- **Mark** is `set_session_title` with the launch result's `window.name`, once,
  after a registration or a replace; a title the user changed later is theirs. Nothing else is marked. The
  hooks' `attention` on `wakeflow_status` still says when a window waits for
  the user; the sidebar shows the app's own marker for it.
- **Resume** needs no step: sending a message to a desktop session resumes
  it. `relocate` does not apply on this transport - a session is never moved
  into another process - and `wakeflow_register_window_binding` refuses it.
- **Close** is `archive_session`, only when the user authorizes retiring
  that window. Under the `auto` permission mode that call (and `unarchive_session`) may come back after the user agreed in the conversation: when it asks to be sent again with a label it quotes, send it once more that way. When the host refuses either call, do not retry it or look for another way. For a refused archive, ask the user to archive the session in the sidebar. For a restart, have them restore the archived session from Your library → Code → Archived (see "After a plugin update" below), then continue from the observation. Archiving stops the process and removes the session from the
  sidebar; `get_session` then reports it archived, which Wakeflow
  classifies as absent and restorable. Never archive a pod's window while the pod is open:
  the app can take a clean checkout off its pod branch when it archives the
  session working there, and only that session's next turn puts it back
  (a new `launch` there puts it back too, or refuses when commits were made
  off the branch). The one exception is a window inspect judges
  `checkout-missing` with `ask-user` (`checkout-missing-window-open` or
  `checkout-missing-holding-work`): its checkout is already gone, so once
  the user agreed you archive it, inspect it with its observation and do the
  steps, which relaunch it. Never run `claude rm` on any Wakeflow session - it
  deletes checkouts the app believes it owns.
- **Bring back** a session that is gone yourself, without asking - nothing
  is destroyed either way - and say in one sentence what you did: inspect
  the window with its observation ("Observing one window") and do the steps.
  An archived one is restored with `unarchive_session` and its desktop id;
  when the host refuses that call, ask the user to restore it from
  Your library → Code → Archived (see "After a plugin update" below). One that no longer exists is **replaced** by a fresh launch,
  with the permission mode and the effort its steps carry and its title set as in Step 1. A **decommission**
  records, as `preClose` and `postClose`, the observation of that window
  taken before and after the archive: before, its live row; after, the row
  with `archived: true`, or no row when the session was deleted. A list not
  taken for the window proves the close only through the window's archived
  row; without that row the close stays at the manual host gate.
  `closeResult.status` is `closed` when the archive tool reported success,
  `failed` when it refused, and `unknown` when you cannot tell.
- **A cleared session** (`/clear` typed in it) keeps its desktop id while the
  conversation inside it gets a new session id the binding does not name;
  such a window lands no delivery, and `wakeflow_status` names
  `window-session-cleared` for it. Inspect it and do the steps: without
  work, `rebind` and `replace` adopt the new session; holding work, the
  action is to ask the user ("Observing one window").

## Pods

- A worktree pod's checkout is prepared by the helper's `launch` from the
  `local-head` worktree intent, exactly as under tmux
  (`<repository>/.claude/worktrees/<name>`, branch `worktree-<name>`, the
  exclude line), and the product session starts with that checkout as its
  working directory. It never starts with `--worktree`: the app would claim
  such a checkout as its own worktree, and archiving the session or
  `claude rm` would delete it.
- The pod's sessions are titled without the pod prefix (`window.name` in the
  launch result); the sidebar group carries the pod name.
  Once a pod's windows are registered, file their sessions
  into one sidebar group with the desktop `create_group` and `move_sessions`
  tools: `<program>` for the primary pod, `<program> · <pod>` for a worktree
  pod (the program's display name and the pod name). A group is a projection
  for the user's eye: losing or renaming it changes no Wakeflow state, and
  after a reconcile you recreate a missing group the same way. When the app
  or this session's permission classifier refuses a grouping call, do not
  retry it another way: leave the sessions ungrouped and tell the user.
- Bring the pod up in the order `references/windows-and-pods.md` gives
  (Controller and Design, then every product window with its worktree
  observation, then Test). Product windows may be launched one after another
  without waiting for the user; each `launch` waits for its own record.
- Closing the pod retires its windows by `archive_session` - only after the
  Demand is archived and the branch dispositions are recorded - and then
  removes the checkouts with the `git worktree remove` command the status
  suggests, as the pods section of `references/windows-and-pods.md` says.

## After a plugin update

`runtime-artifact-outdated` means this session's Wakeflow server predates
the installed plugin, and an outdated server refuses writes. On this
transport a session's process may keep the old server for hours, so do not
wait for it to change: tell the user in one sentence that the update is not
picked up yet, and read `wakeflow_status` again on your next turn. When it
still shows the runtime artifact outdated, ask the user, in one sentence, to
archive this Controller session, restore it and then send it a message: that
message restarts its process on the current artifact (a session whose process
already ended restarts the same way on its next message, with no archive).
If status still shows it outdated after that message, tell the user and write
nothing until it changes. Once status shows the runtime artifact current, load
the `wakeflow-controller` skill again and read again from disk the references
you are about to use - the copies in your context predate the update - then
call `wakeflow_verify`, and preview and apply reconcile for the gates it names
(`host-settings-assets`, the helper's own bytes). To restore a session, hover over a heading in the session list, click the group and sort icon and choose View all.
On Your library, open Code, select Archived from the drop-down and restore the session.
If the user cannot find it there, another session of theirs outside this workspace can bring it back with `unarchive_session`.
Nothing is relocated.

Peer windows that started under the older plugin show `runtime: stale`, and
`wakeflow_verify` reports them as `windows-refresh-pending:<n>` on a passing
gate: a session runs on the current artifact once its old process has ended
and its next message has started a new one, and that process may live for
hours. You restart none of them and send none a message to clear the state; status
lists no action for them, and one whose outdated server refuses a write reports that and stops. One that holds a landed delivery whose result is not
in is the exception. When the judgment is `stale`, status names it `stale-window-resume` for the user, and
its outdated server refuses that import, so the inspect
you run when its delivery stays silent judges it `ask-user`
(`stale-holding-work`) unless it is working. Tell the user which
window it is: it gets the installed plugin once its session is archived and restored - by the user (archive in the sidebar, restore from Your library → Code → Archived), or archived by you on their word and inspected
again - and an archived window holding work is restored with its continue phrase,
which starts its process on the current artifact. While the user keeps talking
to it instead, each message reaches the old process, whose server goes on
refusing writes until that process ends, which may take hours. Before a delivery, look for the delivery's own `windowId` among the
`stale` windows of the status you read for this step - by `windowId`, never by
role or from an earlier read: two product windows share a role, and a window
leaves that list once its session has taken a message. Only when it is there,
run `sessions`: when its process is still listed, tell the user and, with
their authorization, archive and unarchive that session so the delivery
starts a fresh process.
