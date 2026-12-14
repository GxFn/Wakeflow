# Wakeflow

Wakeflow turns "I want this built" into a traceable line of work: a requirement
package, a Demand, task packages, deliveries, results, reviews, and an archive
that still makes sense months later.

It is local and closed-world. Wakeflow holds state, evidence and history; your
agent holds judgment and performs every effect on your machine. Wakeflow never
opens a window, never sends a prompt, and never edits your product code: in
a product repository it writes only the instruction block you opt into.

## What you get

- **A workspace** - a controller directory, separate from your product
  repositories, holding the configuration, the active state and the durable
  ledger.
- **Four window roles** - controller, design, test, and one product window per
  repository. Each is an agent window the Controller launches for you; Wakeflow
  records which is which. On Claude Code the windows live in tmux panes or as
  sessions in the desktop app's Code tab - one window transport per workspace,
  chosen on the first run.
- **Four skills** - `wakeflow-controller`, `wakeflow-design`,
  `wakeflow-target`, `wakeflow-test`. Each window loads the one for its role.
- **Pods** - each window set is a pod: the main one (`primary`) in your
  checkouts, and any further one in its own worktree (on
  Claude Code in its own tmux session under the tmux transport, or as its own
  sidebar group of sessions under desktop sessions), for running two pieces of work at
  once without them colliding.

## First run

1. Install the plugin, start your agent host in the directory that will be
   the workspace, and ask it to initialize a Wakeflow workspace here. That
   session is the setup session: it asks you a few questions (program name,
   repositories, where the ledger goes), previews the plan, and applies it
   when you say so.
2. It then opens every window itself - Controller, Design, one per product
   repository, Test - and tells you the one thing only you do at each point:
   on Claude Code under tmux the command that brings you to those windows and
   the trust dialog to accept in each; under desktop sessions the folders to
   open once so Claude Code trusts them and the one card per folder that
   confirms a window's permission mode (`auto` by default), while the windows
   appear in the app's sidebar.
3. It ends with a handover card: what each window is for, how to move between
   them, how to come back later, and what to do first - go to the Design
   window and describe your first requirement. Then you close the setup
   session; the Controller window is the Controller from now on.

## Daily use

1. In the Design window, work out a requirement with the agent. It reads your
   code read-only, drafts the package, and shows you a one-page summary. You
   confirm it, and it is published to the board.
2. Nothing wakes the Controller when Design publishes: say "keep going" in
   the Controller window, and the agent claims the package, plans the task,
   prepares the delivery and sends it to a product window.
3. The product window does the work in its repository's checkout - on the
   branch checked out there, or in a worktree pod on the pod's own branch
   (`wakeflow-<pod>`; on Claude Code `worktree-wakeflow-<pod>`) -
   commits there when its task asks for commits, imports its report,
   and wakes the Controller. Wakeflow never pushes or merges: those steps are
   yours.
4. The Controller reads the result and the evidence, decides, and either sends
   rework or moves on.
5. When everything is accepted, the Demand is completed and archived in one
   transaction.

You are asked to confirm the requirement summary. Nothing is built off a
requirement you did not confirm. Ask the Controller what is next whenever you
are unsure; an idle workspace answers with the Design window and a new
requirement.

You can also read the state without asking anyone. `.wakeflow-active/index.md`
lists the Demands in progress and opens with what is waiting on you. Every
finished Demand leaves one page beside its archive in the ledger - what was
asked, what changed, what was verified, what remains - and `history.md` at the
ledger root lists them all, newest first. These pages are generated from the
records, which stay the authority: read them, do not edit them.

## Entry points

`/wakeflow:init` sets up or repairs the workspace, `/wakeflow:status` reports where it stands, `/wakeflow:next` takes the next step on the active Demand, `/wakeflow:quick` turns one sentence into a small Demand for one repository, and `/wakeflow:pod` creates or closes a pod. Claude Code always namespaces plugin commands, so the `wakeflow:` prefix is part of the name.

Plain language works everywhere: "initialize a workspace here", "what is the
status", "keep going", "open a pod for this".

## Install

1. Install the plugin for your agent host.
2. Make sure your agent host can start `node`: on the `PATH` it launches
   with, or the runtime the host itself supplies (Codex desktop). The plugin's
   tool server and its hooks are started as `node`, and a host
   that cannot find it fails silently. Wakeflow needs Node 26.13.1 or later
   below 27, the line it is developed and gated on; Node 24.22.3 or later below
   25 is also accepted, because the Codex desktop app starts the plugin on the
   Node it bundles (other versions, 25 included, are refused with one line on
   stderr before anything runs), `git`, and on Claude Code either `tmux` or the
   Claude desktop app signed in with a subscription, whichever window transport
   the workspace uses; it supports macOS only
   (a local file system): Linux and Windows are not supported. Claude Code may
   be the native binary or the npm-installed `claude` script: both are recognized.
3. Complete the one-time host actions below.
4. Open your agent in the directory you want as the workspace and say
   "initialize a Wakeflow workspace". The directory must be a Git repository
   of its own (when it is not, the agent offers to run `git init` there for
   you; Wakeflow verifies its `.gitignore` block through Git and reports
   `gitignore-git-repository` otherwise) and must not be a product repository
   root.

Wakeflow keeps a managed block inside the workspace's `CLAUDE.md`.
That block belongs to Wakeflow; everything outside it is yours. A product
repository or an externally owned Design/Test surface gets the same kind of
block in its own `CLAUDE.md` only when its config entry opts in with
`instructionManagement: managed-block`; otherwise Wakeflow never writes there.
While a worktree pod is open, the Controller's host actions also touch each product
repository: a linked checkout for the pod (on Claude Code under the
repository's `.claude/worktrees/`, with a matching line in `.git/info/exclude`)
on the pod's own branch (`wakeflow-<pod>`; on Claude Code `worktree-wakeflow-<pod>`).
Closing the pod removes the checkout;
the branch and the exclude line stay until you delete them.

## Workspace baseline

This version supports the current workspace format as its first baseline.
Start in a fresh workspace; local files and layouts from earlier development
builds are not upgraded. Keep those folders separately if you need their history.
Normal configuration changes, reconciliation, and recovery of interrupted work
remain available within the current format.

## One-time host actions after install

The first time you start Claude Code in the workspace directory, accept the
workspace trust dialog. Without it neither the plugin's hooks nor the status line
run, so no session is observed and no delivery can be shown to have landed.
Under the tmux transport `wakeflow_maintain_workspace` writes the status line command
into `settings.local.json` at the workspace root and at the Design and Test surfaces; that
entry belongs to Wakeflow and is kept current. A `statusLine` you configured yourself (one
without Wakeflow's marker) is left alone and shows as `custom` in `wakeflow_status`; that
window then has no Wakeflow label. Under desktop sessions no status line is written: the
app's sidebar carries its own markers.

You never set the window transport up by hand. Start `claude` in the workspace directory -
in a terminal or in the desktop app's Code tab - and run `/wakeflow:init`: the setup session
proposes the transport its surroundings support (desktop sessions when it runs in the
desktop app and has the app's session tools, tmux otherwise), you may choose the other one,
and the choice is written as `hosts.claude-code.windowTransport` - one transport per
workspace. Under the tmux transport the Controller creates the tmux session and every
window itself through the helper maintenance installs at
`.wakeflow-local/runtime/hosts/claude-code/operations/assets/tmux.mjs`, tells you the exact
`tmux attach` command once the windows are up (a worktree pod gets its own session,
`<session>-<pod name>`, with its own attach command), and which trust dialogs to accept; it
delivers prompts through the same helper. Under desktop sessions the Controller opens every
window as a session in the app's sidebar through the helper installed as `desktop.mjs` in
the same place and delivers prompts with the app's own session messaging; what only you do:
sign in to the desktop app with your Claude subscription, keep the app open while Wakeflow
works, decide once about the folders Claude Code does not trust yet - the workspace root,
whose trust also covers the Design and Test surfaces inside it, and each product repository:
the setup session lists them, says
what trusting them means and, with your agreement, opens each in the desktop app, which
records the trust without a further dialog on the current app version; if you would rather
do it yourself, open each folder in the app or run `claude` in a terminal there and accept
the dialog; nothing is trusted without your word - and approve the one card per folder the app may show when the Controller switches a
window there to its permission mode (`auto` by default; the folder remembers it). Closing or
restarting a window means archiving its session; under `auto` the app may refuse the
Controller's request even after you agreed. If so, archive the session the Controller names in the sidebar.
To restart it, hover over a session list heading, click the group and sort icon, choose View all, then select Archived from the drop-down on the Code tab of Your library and restore the session. Maintenance also
writes precise allow rules for the published helper and the Wakeflow MCP tools into the
workspace root's `.claude/settings.json`, and every window the helper launches is started
with its role's Wakeflow tools allowed and its part of the helper - all of it for the Controller,
only the callback subcommand (`deliver` under tmux, `landing` under desktop sessions) for
product and test windows, none for Design - so product and test windows do not stop at a
permission prompt for them either; nothing broader such as `Bash(tmux *)` is written. Windows other than the Controller
also start with deny rules for edits to Wakeflow's own files (`.wakeflow-local`,
`.wakeflow-active`, `wakeflow.config.json`, the root's Claude settings and the ledger): that
lowers the chance of a stray edit and is not isolation - a process running as you can still
write there. Under desktop sessions these launch rules do not survive the app taking a
session over; on both transports the plugin's hook also refuses the edit tools on those
paths for a bound window other than the Controller, and shell commands are not checked. A trust dialog for a root Wakeflow
wrote therefore lists only those rules; `Bash(git *)`, `Bash(node *)`, `Bash(tmux *)` or a
`..` directory in that list is 0.9.x residue or the repository's own settings: delete or
review it before accepting, because accepting activates it.

By default every window the helper launches runs in Claude Code's `auto` permission mode:
Claude Code reviews routine actions itself instead of asking you. A window may still ask
you a one-time question the first time, for example whether to allow reads outside its
working directories; the Controller tells you which window is asking. If your account has
no auto mode, ask the Controller to set `hosts.claude-code.launch.permissionMode` to
`acceptEdits` through maintenance; the windows then stop for a permission prompt on
commands. A window you changed keeps your choice: when it is relaunched, its permission mode
is kept within what the config allows, so a
window that already runs in a tighter mode keeps it until you change it there; under the tmux
transport its mode and reasoning effort also come back when it is resumed, and the effort is
kept at a relaunch too. Under desktop sessions the app drops the effort a launch passes, so after
it takes a new session over the Controller asks the app once to set the effort chosen for that
launch; an effort you change there before the session's first finished turn is not seen.
When it relaunches a window, the Controller tells you each value it kept from that window,
tightened to the config or could not keep.

Under the tmux transport the windows exist only while the tmux server runs. When it is gone -
after a restart of the machine, say - start `claude` in the workspace directory and run
`/wakeflow:init`: that session checks the workspace and brings the windows back on their own
conversations, the Controller window among them, where you continue; the `tmux attach` command
that brings you to them is the same as before. A product or Test window that no work needs yet
comes back when work reaches it.

Both hosts, and the usual reason something is silently missing:

- `node` must be reachable by your agent host - on the `PATH` it launches
  with, or as the runtime it supplies - the same assumption the tool server
  configuration makes.
- When `wakeflow_verify` reports its `host-hook-channel` gate as `absent` or
  `records-0`, check the actions above first. That gate is how Wakeflow
  observes the windows; on Claude Code it is also how it knows a window really
  received what was sent to it - without the observation records a delivery
  can look sent and produce no evidence, and Wakeflow will correctly refuse to
  call it accepted. On Codex a send that returned successfully is accepted on
  its return.

## Updating

Updating is two host actions and one Wakeflow read. Refresh the marketplace catalog
with `/plugin marketplace update gxfn` (from a shell: `claude plugin marketplace update
gxfn`), then update the plugin: in a session open `/plugin`, pick Wakeflow under
Installed and choose Update now; from a shell, `claude plugin update wakeflow@gxfn`.
Claude Code replaces the installed copy only when the plugin's manifest version
changed, and every Wakeflow release changes it. Running sessions keep the old hooks and
MCP server until `/reload-plugins` or a new session, so the Controller's
`wakeflow_status` then reports `runtime-artifact-outdated` for its own server and
`window-artifact-stale` for peer windows started under the previous artifact (verify counts
them as `windows-stale:<n>`). Under the tmux transport the Controller restarts its own
window in place first, then reconciles, which reinstalls the tmux helper this version ships,
and refreshes the peers through that helper (its skill section "After a plugin update");
under desktop sessions a session's process may keep the old Wakeflow
server for hours - when the Controller says its own is still outdated, archive the
Controller session, restore it and send it a message, which restarts its process on the
current artifact - and the Controller then verifies and reconciles. Expect `wakeflow_verify` to pass
`runtime-artifact` again once no window is stale; `unverified` is not a failure.

Within the supported workspace baseline an update needs no workspace migration;
`wakeflow_status` after the update names what is left to do (an outdated server,
stale windows, host assets that `reconcile` repairs). A workspace initialized by
Wakeflow 0.9.x is different: this version refuses to initialize there
(`fresh-legacy-residue-present`), and its preview names each kind it found as
`fresh-legacy-residue-<kind>` - `<!-- wakeflow:scope:start -->` blocks in the instruction
files, broad `Bash(node *)`, `Bash(tmux *)` or `Bash(git *)` rules and the `..`
additional directory in Claude Code's `.claude/settings*.json`, the `workspace.config.json`,
`.workspace-active` and `.wakeflow-publish` root markers, `.wakeflow-stage*`,
`.wakeflow-maintenance-*` and `.wakeflow-create-stage-*` directories, and a
`wakeflow-ledger` directory. Archive or remove them by hand, then initialize
again; 0.9.x Demand history is not migrated. A product repository that an 0.9.x
workspace used carries the same `.claude/settings.json` rules and scope block;
`wakeflow_status` lists them per repository root, and they are deleted before a
window is launched there.

## Checking that it works

Ask for the status. `wakeflow_status` reads every domain at once and names the
next action; `wakeflow_verify` is the strict read, where each gate passes,
fails, or is reported as unavailable. Unavailable is counted separately from
failure on purpose: "we could not check" is never reported as "it is fine".

## What it touches on your machine

- It runs entirely on your machine: a tool server over stdio and the
  plugin's hooks, both started as `node` by your agent host. It makes no
  network call, sends no telemetry and needs no account. A local log of its
  tool calls (one line per call once the workspace has hook records: tool,
  operation, outcome, duration and Demand
  id, never the request's text) is kept under `.wakeflow-local/` and never
  leaves the machine.
- Inside the workspace it writes `wakeflow.config.json`, `.wakeflow-active/`,
  `.wakeflow-local/` (runtime state, hook records and the host assets it
  publishes), the ledger directory you chose, the Design and Test surfaces it
  manages, and the managed blocks in `CLAUDE.md` and `.gitignore`.
- Host settings, where the host has them (Claude Code): precise allow rules
  for its own tools and the published helper (`tmux.mjs` under the tmux
  transport, `desktop.mjs` under desktop sessions) in `.claude/settings.json`
  at the workspace root and the managed Design and Test surfaces, and under
  tmux the status line entry in `.claude/settings.local.json` in the same
  three places. Nothing broader, and nothing in a product repository.
- Product repositories are read by Design and changed only by a product
  window doing a delivered task; the managed block appears only where the
  repository opted in; a pod adds the linked checkout described under Install.
- Windows, sessions and prompts are host effects your Controller agent
  performs through the host, visible as its own commands; Wakeflow's process
  never performs one.

## Deactivating Wakeflow

Leaving is a maintenance intent, not a manual clean-up: tell the Controller,
and it previews the plan, shows you every blocker, and applies only when you
confirm. Do not delete Wakeflow's files by hand - the managed blocks are
admitted by exact body, so a hand edit is reported as drift instead.

- **"Take repository X out of Wakeflow"** removes Wakeflow's managed block
  from that repository's `CLAUDE.md` (only a block whose body
  Wakeflow wrote), retires the repository's window projections and publishes
  the configuration without the repository and its product window.
- **"Stop using Wakeflow here"** does that for every repository and window,
  removes the Wakeflow blocks from the workspace `.gitignore` and `CLAUDE.md`, removes - where
  the host has settings (Claude Code) - Wakeflow's allow rules from
  `.claude/settings.json` and its own `statusLine` entry from
  `.claude/settings.local.json` at the workspace root and the managed Design
  and Test surfaces, leaving your own rules and status line in place, and
  finally renames `wakeflow.config.json` to `wakeflow.detached.json`.

Stopping Wakeflow refuses while any worktree pod is open or a Demand is active; taking
one repository out refuses only while a worktree pod holds its checkout or an active
Demand has a target in it. Close the pod or finish the Demand first.
A block whose body Wakeflow cannot prove it wrote, or a
settings file it cannot read, is left alone and reported.

Not touched, and listed in the result under `leftBehind`: `.wakeflow-active/`,
`.wakeflow-local/`, the ledger, the managed Design and Test surface directories,
worktree checkouts, branches, and the plugin's own hooks. They are yours to
keep, archive or delete.

Afterwards the directory is a detached workspace: asking for the status answers
`detached` with nothing to do, verification does not fail, and maintenance
refuses to run there. `wakeflow.detached.json` is deliberate evidence that
Wakeflow was here; to use Wakeflow there again, rename it back to
`wakeflow.config.json` and ask the Controller to reconcile. A fresh
initialization instead needs that file and the listed leftovers removed first.

## What Wakeflow will not do

- Accept work on your behalf. Acceptance is a decision your Controller agent
  records, in its own words, against evidence you can re-read.
- Report a send as delivered without evidence that it landed: the observation
  record, or on Codex the host send's successful return.
- Overwrite a file under `.wakeflow-active/` whose Wakeflow marker line you
  removed: it is reported, not rewritten.
- Change a published requirement record. Corrections are new packages.
- Import a report that carries a credential or a path under your home,
  workspace or ledger. Keeping session handles and other local paths out is
  the product window's rule, not a check.
