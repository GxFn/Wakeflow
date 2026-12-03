# Skill discovery per role window (capture 2026-12-02, Claude Code v2.1.333)

WakeflowTestWorkspace9: root is a git repo, `design/` and `test/` are plain directories in it, each
product checkout is its own nested repo. Skills `wfprobe-root|design|test|product` (product = AlembicCore).
Probes: tmux server `wfm2`, cleaned env, `claude --model opus --effort low --session-id <uuid> --add-dir
<workspace root>` in the role's cwd. Evidence: transcript `skill_listing` attachment, model answers, tool calls.

| cwd (window) | wfprobe-root | wfprobe-design | wfprobe-test | wfprobe-product |
|---|---|---|---|---|
| design (Design) | at start | at start | never (Read of ../test/CLAUDE.md) | never (Bash grep, then Read of ../AlembicCore/package.json) |
| test (Test) | at start | never (not touched) | at start | never (Bash grep, then Read; root CLAUDE.md read too) |
| AlembicCore (product) | at start | never (Read of ../design/CLAUDE.md) | never (not touched) | at start |

No skill was added mid-session in any probe. Untested (blocked, below): sessions without `--add-dir`,
and a session started at the workspace root (the Controller's cwd) reading files in role directories.

## What the documentation says (https://code.claude.com/docs/en/skills, "Choose where skills load")
- Project skills load from `.claude/skills/` in the start directory and every parent up to the
  repository root; in a linked worktree only up to the worktree root (v2.1.277+: if the worktree has no
  `.claude/skills`, the main checkout's project skills load instead).
- Nested `<subdir>/.claude/skills/` below the start directory load on demand, the first time Claude
  reads or edits a file in that subdirectory; `/add-dir <subdir>` loads them sooner; `/cd` adds the new
  directory's skills.
- `--add-dir` / `/add-dir` loads the added directory's own `.claude/skills/` (plus commands, agents);
  `permissions.additionalDirectories` in settings loads none.
- User-filed GitHub issues (#23404, #40640, #44224, #30064) report failures in older versions (snippets only).
Capture vs docs: consistent. Files touched outside the start directory (siblings under the added root,
or a separate product repo) never brought their skills in; the docs only promise on-demand loading for
directories below the start directory. `wfprobe-root` in Design/Test is reachable two ways (parent walk
inside the root repo, and `--add-dir`); in the product window the walk stops at AlembicCore's own repo,
so per the docs the root skill came from `--add-dir` (not confirmed by a control).

## Relation to the real launch (claude-code-window-launch-instructions.ts, tmux and desktop alike)
cwd = the window's configured placement; `--add-dir <workspace root>` whenever the placement is not
`.`; `--add-dir` for an outside ledger and for attached worktrees. So every role window gets the root's
skills and its own directory's skills. The Controller (placement `.`, no `--add-dir`) starts at the root:
per the docs it sees root skills at start and would load `design/`, `test/` or a product checkout's
skills on demand once it reads a file there (not captured). A worktree-pod product window starts in
`<repo>/.claude/worktrees/<name>`: per the docs it gets the checkout's own skills or, if it has none,
the main checkout's, plus root via `--add-dir`; attached worktrees bring theirs via `--add-dir`.
Note: under auto mode the model read files with Bash unless told to use the Read tool.

## Meaning
A skill placed in a role's directory (`design/.claude/skills`, `test/.claude/skills`, a product
checkout's `.claude/skills`) is seen at start by the window launched there and by no other role window,
even after that window reads files in the other directory. A skill at the workspace root reaches every
window. So "optional skills per role" needs no mechanism beyond placement, with two caveats: the
Controller window may pick up a role's skills on demand when it reads files in that role's directory
(doc claim, untested here), and a worktree-pod window sees the main checkout's skills only when its
checkout has no `.claude/skills` of its own (doc claim, untested).

## Side observations
- Blocked: after the three probes Claude Code auto-updated to v2.1.334; the next three control sessions
  (AlembicCore and design without `--add-dir`, workspace root) each opened a settings question at start
  ("Autocompact now defaults to 400k tokens": Apply all models / Opus only / Keep 1M), independent of
  directory. Left unanswered; server killed; controls not run.
- The Wakeflow plugin loaded in every probe anyway (MCP server, hooks) from the user-level plugin config,
  not a plugin directory variable; it wrote six session-start hook observation files under the test
  workspace's `.wakeflow-local/runtime/hosts/claude-code/observations/hooks/20261202/` (left in place).
