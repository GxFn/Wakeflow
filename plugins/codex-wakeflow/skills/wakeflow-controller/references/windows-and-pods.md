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

Before the first launch: reuse the current chat as Controller only when its outer workspace project membership and workspace-root SessionStart are established. A source-maintenance chat in another project is not that Controller. With the user's existing authorization, create the Controller in the workspace project first, verify and register it, then handle the other roles in that same project. Do not ask again for authorization already given. If this chat is not that Controller, tell the user which chat is and continue there instead of running the Controller flow from here.

Permissions are explicit: Wakeflow pre-approves only its own tools, per role, and its helper -
at the roots it writes and on every window it launches - never a shell-wide rule or a
parent-directory grant. Do not launch into a root that `legacyResidue` lists with `broad-permission`
or `additional-directories` until the user has deleted those entries or chosen to keep them.

Launching and registering:

1. Take the window id from the maintenance or pod result, then call
   `wakeflow_register_window_binding` with `inspect` for its current launch
   intent and execution instructions. Its role root is the assigned work
   location; the host instructions separately determine the chat's startup root.
2. Launch it by host means: use list_projects to resolve the existing outer workspace project by canonical path and host, then create_thread with target.type project, that projectId, and environment.type local for every role. Never register role directories as projects or substitute projectless chats or codex exec sessions. The chat starts in the workspace root; the role's execution root is separate and must be stated in its startup prompt with windowId, role skill, scope and return pointer. Read the execution root's instructions explicitly and use it as command workdir. Retain the creation result and wait for a ready threadId; clientThreadId is not a binding handle. Read back project membership and actual startup before registration. If the list omits a newly created chat, use direct UI confirmation and disclose that limitation; cwd and title alone do not prove project membership. A missing project or unavailable creation tool is a blocker, not permission for an external fallback. Do not retry creation after an ambiguous result until you establish whether the first chat exists. Keep requested role chats visible; archive only when the user authorizes retiring them. A thread is never moved into a new process, so relocate does not apply on this host; replace a gone thread only with an authorized new chat in the same outer project.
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
Restart the stale windows with the host's procedure: when this serving MCP is outdated, ask the user to restart the Codex app and resume this existing chat before maintenance: only an app restart reloads Wakeflow's MCP server; resuming or continuing a chat does not. Once status in the resumed chat shows the runtime artifact current, load the skill again and read the references you use again from disk, then call `wakeflow_verify`. A peer window that verify reports as `stale` (its session started under an older artifact) is refreshed the same way - the user restarts the app once and resumes that existing chat through the host; `unverified` peers carry no such evidence and are left alone. Replace its binding only when the old chat is gone and the user authorizes a replacement chat. A missing hook alone does not justify creating or rebinding a chat. Afterwards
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
3. Create each worktree by host means: create a linked checkout from the configured product repository's local HEAD using git worktree add with the suggested branch name and an available checkout path inside the Wakeflow workspace root, beside it in the same outer directory, or inside that product repository - registration refuses a checkout anywhere else. Keep the role chat in the same outer project using a local environment: create_thread's worktree environment targets the project's primary repository. Pass the assigned checkout in the startup prompt and record worktree.executionRoot from pwd there along with git worktree list --porcelain and git rev-parse --git-common-dir. Wakeflow verifies the checkout's repository and pointer files independently of the chat's SessionStart. Then launch that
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
