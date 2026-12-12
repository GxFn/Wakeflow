---
description: Initialize a Wakeflow workspace here, or bring an existing one back to what its configuration implies
argument-hint: "[program name]"
---

Set up or repair the Wakeflow workspace for this directory. On an existing
workspace speak the workspace's language - the one its instruction file is
written in - until the user writes in another.

On a directory without a workspace, read that skill's `references/first-run.md`
before asking anything: the session you are in only bootstraps and never
becomes the Controller; it ends with the handover card.

Load the `wakeflow-controller` skill and follow its "Step 0 - Initialize or
maintain the workspace" section; the depth is in its
`references/workspace-maintenance.md`.

First tool call - before `wakeflow_status`, which needs a configured workspace: `wakeflow_maintain_workspace` in preview, after you have asked
the user for the choices the intent needs (program identity, repositories,
surfaces, storage root) - on an existing workspace, preview the reconcile
intent instead and report what it found. When every window is gone, bring the
Controller and Design windows back on their own conversations without asking
and send the user to the Controller; a product or Test window comes back when
work reaches it. The fresh-initialize `selection` has
six parts - `program`, `presentation`, `topology` (repositories, support
surfaces, windows), `storage`, `governance`, `hosts` - and its exact shape is
the tool's input schema in your tool list: build the request from that schema,
never from plugin files on disk (every `selectionKey` in it is unique across repositories, surfaces and windows). `hosts.claude-code.windowTransport` is the window transport - `tmux` panes or `desktop` sessions in the desktop app's Code tab: propose the one this session's surroundings support (desktop when it has the desktop app's session tools, tmux otherwise), say what each means, and let the user pick the other one if they prefer; one transport per workspace. A later `reconfigure` can switch the transport when no Demand is active and no worktree pod is open; afterwards you relaunch and register every window with the new transport's helper. A refusal names the failing path and rule
(`details.schema`, for example `required:storage`); fix that field and preview
again. Recommend `owner-managed` for every repository unless the user asks for
Wakeflow's managed block, and say that a committed block is seen by every
clone. `fresh-legacy-residue-present` lists what it found as
`fresh-legacy-residue-<kind>` codes; the user removes residue themselves - a
sibling `../wakeflow-ledger` directory that is another workspace's live ledger is not residue. Residue listed under a repository root is removed by the user before a window is launched there. When the user wants to add a product
repository to an existing workspace, preview the reconfigure intent the
reference describes for that. When they want a repository taken out of Wakeflow, or Wakeflow stopped here, preview the `detach-repository` or `detach-workspace` intent the reference describes - never delete Wakeflow's files by hand. The directory must already be a Git repository
of its own; if the preview reports `gitignore-git-repository`, tell the user,
run `git init` there yourself once they agree, and preview again.

Preview changes no workspace state; show the user the plan and every blocker it returned,
apply only with exactly what that preview returned, and only after they say to.

Then continue with "Step 1 - Open windows and register their bindings": launch
each window the result asks for and register what you observed with
`wakeflow_register_window_binding`.
