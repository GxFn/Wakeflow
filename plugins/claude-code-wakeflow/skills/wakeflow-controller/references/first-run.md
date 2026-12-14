# First run: initializing a workspace and handing it over

Read this only when there is no workspace here yet (step 0 is a
fresh-initialize) and during the first step 1 that follows it. From the next
session on, the daily path is `SKILL.md` plus `wakeflow_status`; nothing in
this file is repeated in daily use.

## What a first run is

A first run has three parts, and you own all of them: a conversation that
turns the user's answers into the `selection`, one maintenance transaction
that writes the workspace, and a bootstrap that opens the window set and
hands it over. The session you are running in is the setup session. It
exists to do those three things and is closed at the end. It never becomes
the Controller window: that window is launched by you, inside the host's
container, so that every window starts after the workspace's hooks exist and
can prove itself. A setup session cannot prove itself, whether or not it runs
inside the container already.

## Before the first tool call

Check by name what the workspace will need: `node` inside the supported
range, `git`, and on Claude Code `claude` and the window transport's own
prerequisite (`tmux` for tmux panes; the desktop app running and signed in for
desktop sessions). A missing or unsupported tool is the first thing to tell
the user, with the one thing to install or open; do not start the workspace
conversation until they are all there. Where the windows reference names a
host preflight, it runs a helper that only the fresh-initialize apply writes,
so it runs after apply, at the start of the bootstrap. The directory must be a
Git repository of its own and must not be a product repository root; if it is
not a repository yet, run `git init` there yourself once the user agrees.

## The conversation

Ask in plain words, one topic at a time, and say what each answer changes. The
user decides; you do not pick silently.

1. Program identity: a display name and one sentence of description. They
   appear in the workspace's instruction block and in status; each window has
   its own title.
2. Repositories: the product repositories this workspace schedules, each as a
   path relative to the workspace root, beside it (`../Name`) or inside it
   (`Name`). Recommend `owner-managed`: Wakeflow then writes nothing into the
   repository. `managed-block` adds a Wakeflow block to the repository's
   `CLAUDE.md` that every clone sees once committed; offer it only
   when the user asks for it.
3. Surfaces: Design and Test are directories Wakeflow owns, inside the
   workspace by default, which needs no reason; a directory the user already
   keeps can be `external-owned`. For either owner, allow at most one leading
   `../` and include `instructionManagement` (`owner-managed` or
   `managed-block`) exactly when ownership is `external-owned`. Write `Design`
   or `../Design`, without a leading `./` or a trailing slash.
4. Storage: the ledger root, inside the workspace (`ledger`) unless the user
   wants it beside the workspace.
5. Presentation: the language of generated text, `en` or `zh-Hans`.
6. Hosts: launch preferences under `hosts`, keyed `claude-code` and `codex`:
   `hosts.<host>.launch.modelByRole` and `reasoningEffortByRole` (by role or
   `default`), Claude Code's `launch.permissionMode`, and the Claude Code tmux
   session name `hosts.claude-code.tmux.sessionName` (worktree pods open
   `<name>-<pod name>`). On Claude Code `hosts.claude-code.windowTransport` is
   the window transport: propose the one this session's surroundings support -
   `desktop` when it has the desktop app's session tools, `tmux` otherwise -
   say what each means (tmux panes, or sessions in the desktop app's Code
   tab, where you set each new session's reasoning effort once the app has
   taken it over), and let the user pick; one transport per workspace. The empty object
   inherits the tested profile; mention it once and move on unless the user
   has a preference.

Build the `selection` from the tool's input schema - it spells out every part,
`hosts` included - never from another workspace's config or from plugin files.
Give every repository, support surface and window its own `selectionKey`: the
keys share one namespace, so a window named like a surface is refused.
Preview, show the plan and every blocker in the user's terms, and apply only
after they say to. A refusal names the failing field and rule: fix that field
and preview again instead of asking the user to interpret it.

## The bootstrap

After apply there are windows but nothing running. Follow "Step 1 - Windows
and bindings" in `references/windows-and-pods.md`; its bootstrap paragraph
is the host procedure and names the host's own steps and prompts. In a first
run the setup session is never proven, so you start the Controller window
first and every other window after it, then register each window from the
observation you kept as soon as the host has started it: a window the host
starts without asking needs no word from the user. The user does at most two
things: open the host's container the way that paragraph says, and answer a
host prompt where one is shown. Only a window whose registration is refused
for a missing record is waiting on such a prompt (or still starting): name
it, wait for their word, and register it again. When every window is
registered, finish the host procedure's last step before the card.

On Claude Code under desktop sessions, right after apply this session's
permission classifier may refuse the helper: the allow rules were written
after this session started, so it never loaded them. Never try to work
around a classifier refusal. Start a new session in the workspace root -
with `start_session` when the host offers it, otherwise ask the user to open
one there - whose first prompt asks it to initialize Wakeflow here: on the
existing workspace it previews reconcile and continues the window launches
from that session.

Explain while you wait, do not only report: a host prompt that asks the user
to trust or allow something lists only what that root's own settings
pre-approve - at most Wakeflow's own tools and helper, when Wakeflow wrote
the root; a product window only
ever waits for a delivery; registration proves a window by the host's own
record, which is why a window that started before the hooks existed is not
registered but started again.

## The handover card

When every window is registered and `wakeflow_status` names
`requirement-authoring` as the next action: show one card and nothing else, for the transport this workspace uses. Under the tmux transport: the tmux session name and the one command to get there (the helper's `switch` where it printed one and the user is inside tmux on the configured socket, otherwise preflight's `session.attach`, run in a terminal outside tmux); the windows in that session, one line each - `Controller` (where they give instructions and ask what is next), `Design` (where a requirement is written with the agent), one window per product repository (where that repository's work happens; it waits for a delivery from the Controller and is never given tasks by hand), `Test` (where the test contract runs); how to move - `Ctrl-b n` next window, `Ctrl-b p` previous, `Ctrl-b s` to pick a session, `Ctrl-b d` to detach while everything keeps running; how to read the window list - a green `+` after a window name means it is working, a red `?` means it stopped at a permission prompt (a question asked in the conversation shows no mark), nothing means idle; the hooks write them, a hint and never evidence; how to come back later - the same `attach` command, the sessions outlive the terminal. Under desktop sessions: the sessions in the desktop app's sidebar, filed in one group named after the program (a worktree pod gets its own group, `<program> · <pod>`), one line each with the same four roles in the same words, and which of them is the Controller (this setup session is not it and is archived after the card); how to move - click a session in the sidebar; how to read the sidebar - the app's own markers say when a session is working, has unread output or waits for you, no Wakeflow mark is added; how to come back later - open the desktop app's Code tab, the sessions are kept there. On either transport: long runs - keep the machine awake yourself, Wakeflow runs no background process; what to do first - switch to the Design window and describe the first requirement in plain words, come back to the Controller when Design says the package is published; `/wakeflow:status` in the Controller answers "what is next" from then on.

After the card, tell the user to close this setup session. Do not continue the
main flow from here: from now on the Controller window is the Controller.

## What each window is for (said once, on the card)

- Controller: coordinates the work - claims packages, delivers, reviews
  results and completes Demands. The user gives
  instructions here and asks what is next.
- Design: the user and the agent write one requirement package at a time;
  publishing puts it on the board for the Controller to claim.
- Product windows: one per repository. Each receives a delivery, does the
  assigned work inside its checkout, imports a report and wakes the
  Controller. The user never hands them tasks directly.
- Test: runs the frozen test contract against what the product windows
  produced and records what each step observed.

## Daily use starts here

From the second session on the Controller reads `SKILL.md` and `wakeflow_status`
and acts on the step `status` names. An idle workspace names
`requirement-authoring` with the user as owner: point them to the Design
window in one sentence. An outdated server or stale windows name the update
steps. Everything else is a step `status` names with its owner and tool - a
package to claim, a window, a pod or a Demand. This file is not read again.
