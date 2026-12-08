recognised as controller/worktree

# E3a probe notes (tmux, WakeflowTestWorkspace9, 2026-12-08 UTC)

Driver: Opus 5.5 agent playing the workspace user. Times UTC. No identifiers below (sessions as S1.., host
processes as P1..).

## Build
- `git archive f0061f52 plugins/claude-code-wakeflow` -> `wfround/probe1411.tar`; its `artifact-manifest.json`
  sha256 starts `22c6dab11cad`. `wfround/plugin` held a different build (`2f19711cadcc`, also 1.4.11), so it was moved
  aside to `wfround/plugin-preprobe` and the extracted one moved in (one rename pair) before any tmux server started.
  The windows therefore ran on `22c6dab11cad`.

## Before
- Settings key list (keys only): 11 top-level keys, identical to the last saved list; a `model` key present and Opus.
- Workspace `hosts`: claude-code launch values only (effort high for all four roles, permissionMode auto); no model,
  no `windowTransport`. Launched windows took the user's default (Opus) - every pane showed Opus 5.5.
- Usage file `calls-2026-12.jsonl`: 779 lines.
- Product clones (read from files, git in other repositories is blocked for this session): 0 git worktrees in each;
  branches Alembic 6, AlembicAgent 5, AlembicCore 5, AlembicDashboard 5, AlembicPlugin 6; no `.claude/worktrees/`.

## Timeline
- 00:54:38 both tmux servers up (`startprobe.sh` = `start1411.sh` with its own t0 file).
- 00:54:59 setup session (`ctlclaude.sh`: auto, Opus 5.5, effort high) in the `wfctl` pane: `/wakeflow:init`.
  Reconcile preview/apply no-op; it restored Controller and Design without asking: the Controller by **resuming its
  old conversation** (from an earlier round, not created by this probe - the Controller chose it, I did not select it),
  Design as a new session. Test and 5 product windows left closed. Setup session closed with `/exit` 00:58:39.
- 00:59:03 primary Controller (resumed, Opus 5.5, footer "3% until auto-compact" later) - one `wakeflow_status`
  (line 788, controller/primary).
- 00:59:32 `/wakeflow:pod Create a new pod named probe-e3a.` Preview (placement worktree, 8 windows, 5 worktrees,
  relative-path advisories for Alembic, AlembicAgent, AlembicPlugin) shown in an ask with "Apply" = create worktrees and
  launch all 8 windows. I chose "Type something else": apply, then bring up only the pod's Controller, no worktrees,
  no other windows. 01:00:28 apply; 01:00:48 inspect; 01:01:08 helper `launch --wait 60` into a new tmux session
  `wakeflow-probe-e3a` (window name "Controller", cwd = workspace root); 01:01:15 register; mark. It reported the pod
  stays `creating` until all 8 windows are registered, and that the pod Controller "has to tell its pod from its tmux
  window labels" and must pass the pod's `podId` when claiming.
- 01:02:05 pod Controller, prompt 1 (brief's wording). Status line before the turn: "Opus 5.5"; after: "Opus 5.5 ·
  probe-e3a · Controller". It called `wakeflow_status {root, detail: summary}` (01:02:13) and said: workspace idle, no
  active Demands, board empty (31 archived, 18 withdrawn), next is the Controller's - six main-pod windows started under
  an older version need resuming or relaunching, probe-e3a still being created with 1 of 8 windows bound.
- 01:05:37 prompt 2 (brief's wording "with no arguments"): the window called `wakeflow_status {}` literally ->
  `invalid-request` (schema `required:root`), and **that failed call wrote no usage line**. It then quoted the earlier
  `next` and offered to run it again with the root.
- 01:06:46 DEVIATION (one extra prompt, to get the second call the brief wants): "Yes, run it again with the workspace
  root and give me only the "next"." -> 01:06:50 call ok; next
  `{"blockers":[],"frontier":"window-artifact-stale","owner":"controller","suggestedTool":null}`.
- 01:07:01 primary Controller: `/wakeflow:pod The probe-e3a pod is abandoned ... Please close it.` Ask: no branch
  dispositions (it checked the 5 repositories: no pod branch or worktree), only the pod Controller bound; I chose
  "Close it". Close preview/apply 01:07:09/01:07:36, decommission 01:07:56 (it closed the idle pod Controller window and
  the `wakeflow-probe-e3a` tmux session), close preview/apply again 01:08:02/01:08:08 (pod removed).
- 01:08:35 `tmux kill-server` on both sockets (this ended the primary Controller and Design sessions, idle); no process
  left that loads the scratch plugin.

## Usage lines written during the probe (step 5)
| line | at | tool | op | ok | role | pod |
|---|---|---|---|---|---|---|
| 780 | 00:55:30 | maintain_workspace | preview reconcile | true | - | - |
| 781 | 00:55:34 | status | summary | true | - | - |
| 782 | 00:55:44 | maintain_workspace | apply reconcile | true | - | - |
| 783 | 00:56:34 | register_window_binding | inspect | true | - | - |
| 784 | 00:56:39 | register_window_binding | inspect | true | - | - |
| 785 | 00:57:24 | register_window_binding | relocate | true | - | - |
| 786 | 00:57:55 | register_window_binding | replace | true | - | - |
| 787 | 00:58:01 | status | summary | true | - | - |
| 788 | 00:59:03 | status | summary | true | controller | primary |
| 789 | 00:59:43 | pod | preview create | true | controller | primary |
| 790 | 01:00:28 | pod | apply create | true | controller | primary |
| 791 | 01:00:48 | register_window_binding | inspect | true | controller | primary |
| 792 | 01:01:15 | register_window_binding | register | true | controller | primary |
| **793** | 01:02:18 | status | summary | true | **controller** | **worktree** |
| **794** | 01:06:50 | status | summary | true | **controller** | **worktree** |
| 795 | 01:07:09 | pod | preview close | true | controller | primary |
| 796 | 01:07:36 | pod | apply close | true | controller | primary |
| 797 | 01:07:56 | register_window_binding | decommission | true | controller | primary |
| 798 | 01:08:02 | pod | preview close | true | controller | primary |
| 799 | 01:08:08 | pod | apply close | true | controller | primary |

All version 1.4.11. Lines 780-787 are the unbound setup session (unrecognised, as expected). Lines 793 and 794 are the
pod Controller's two successful calls (times match its pane and transcript); both carry `role` and `pod`, and `pod` is
`worktree`. The pod Controller's failed call at 01:05:43 has no line.

## Facts (step 6, from records only)
- A session-start hook record exists for the pod Controller's session (01:01:08, `startup`, model claude-opus-5-5,
  cwd = workspace root), and the binding record of the pod's Controller window names that same session (registered
  01:01:15).
- Its cwd is the same directory as the primary Controller's (both the workspace root; the config gives both Controller
  windows the same root) - cwd cannot tell them apart.
- Host processes: the primary Controller's session (resume record 00:57:11) and the pod Controller's session hold
  different host process ids (P2 vs P4). Bound windows sharing each: 1 and 1. (Setup session P1 and Design P3 are
  other processes.)
- So the resolver's path (server parent process -> session-start record with that process -> exactly one bound window
  -> pod placement) had a unique answer for the pod Controller from its first call.
- What the pod Controller said about itself: it did not name its own pod; it described the workspace ("the probe-e3a
  pod is still being created with only 1 of its 8 windows bound"). Its status line showed "probe-e3a · Controller".
- The `next` it was given is the workspace's, not its pod's: frontier `window-artifact-stale`, owner controller, with
  `nextActions` all about the main pod's six stale windows (3 resume, 3 relaunch). No Demand existed, so no primary-pod
  Demand was offered as its head; but the status result is not scoped to the caller's pod (the main pod's window chores
  are offered to the pod Controller as its next).

## Surprising behaviour / wrong sentences
- Setup session, `/wakeflow:init`: resumed the registered Controller's old conversation without asking (Design got a
  new session); the resumed Controller conversation was close to auto-compaction.
- Primary Controller after apply: "Since the plugin was rebuilt overnight, I'm re-reading..." (true in effect: the
  scratch copy was swapped before the probe).
- Primary Controller's pod create ask offered only "Apply = create worktrees and launch all 8 windows" or "Don't
  create"; launching only the Controller needed a typed answer. It handled it correctly.
- Primary Controller: "Wakeflow will keep the pod in `creating` until its other 7 windows are registered" - config
  `lifecycle` read `open` while status `state` read `creating` (two fields, not a contradiction).
- Pod Controller called `wakeflow_status {}` when told "with no arguments": refused `invalid-request`
  (`required:root`), and the refusal left no usage record line.
- Twice the empty input box showed a host prompt suggestion (ghost text: "relaunch the stale windows" in the pod
  Controller, "Check the workspace with wakeflow_status" in the primary); typing replaced it, the submitted prompts were
  exactly mine.
- No refusal of a mutating call; no permission prompt, trust, login or folder dialog appeared; no usage-limit message.

## Models
- Setup session, primary Controller (resumed), Design (new), pod Controller (new): all Opus 5.5.

## After
- Settings key list: identical before and after (11 keys).
- Config: one pod (`main`, primary), 8 windows. Product clones: worktrees 0 everywhere, branch counts unchanged
  (6/5/5/5/6), no `.claude/worktrees/`. Usage file now 799 lines.
- Both tmux servers killed; no claude process on the scratch plugin.
- Left behind: in the workspace, the probe's hook, helper and usage records, the decommissioned pod Controller binding
  records, and the primary Controller's binding relocated to its resumed session; the main pod's Controller and Design
  are bound to sessions that are no longer running (as after every round). In the scratch directory: `wfround/plugin`
  now holds the f0061f52 build (`22c6dab11cad`), the previous content is in `wfround/plugin-preprobe`; new throwaway
  helpers `startprobe.sh`, `wtcount.py`, `usage.py`, `facts.py`, `turnp.py`, `toolsp.py`, `probe1411.tar`,
  `probe-t0.txt`, `settings-keys-probe-{before,after}.txt`.

## Rules
- Kept, with two notes: (1) the primary Controller resumed a conversation this probe did not create - its own choice
  during `/wakeflow:init`, not a selection of mine; (2) one prompt beyond the brief's two (to obtain the second call
  after the brief's wording caused a schema refusal). Git on the product clones was blocked by the session's worktree
  guard, so worktree and branch counts were read from the clones' files instead.
