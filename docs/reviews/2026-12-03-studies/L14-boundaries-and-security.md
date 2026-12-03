# L14 — Boundaries between roles, and what a window could do that it should not

Reviewed: committed `dev/1.4.11` (HEAD `857a9c9c`). Files with uncommitted changes (hook observer, `tmux.mjs`,
`shared/workspace.mjs`, `shared/cleared-session.mjs`, the cleared-session link) were read with `git show HEAD:`.
Threat model used as the yardstick: ADR-0020 (A class: honest but mistaken agent; B class: product/Test agent led by
repository content, "reduce misuse, stay visible, never authorize for the user"; C class: other same-user processes,
detect only). Probe run: Node's `fs/promises.realpath` on APFS returns the on-disk case (`.WAKEFLOW-LOCAL` →
`.wakeflow-local`), so the write guard's case handling holds.

## 1. Step table

| # | Actor, tool or command | What is checked (refusals) | What is written | Text that tells the actor |
|---|---|---|---|---|
| 1 | Controller, `wakeflow_maintain_workspace` preview/apply (user confirms, except private-asset-only reconcile, ADR-0020 2026-11-15) | plan digest; managed bodies admitted by exact body (`program-instruction-unknown-managed-body`, `detach-unknown-managed-body:*`) | helper + status-line scripts under `.wakeflow-local/runtime/hosts/claude-code/assets/`; root `.claude/settings.json` (helper + MCP rules); surface settings (role MCP rules); managed blocks; support memories | `references/workspace-maintenance.md:16,93,113` |
| 2 | Controller pipes inspect result into helper `launch` / `resume` (tmux or desktop) | helper: `intentDigest` well-formed, `role` known, `execution.kind/command`; desktop also a flag deny-list (`intent-invalid`) | tmux pane `claude <intent args> --allowedTools <role MCP rules> Bash(node <helper> *) [--disallowedTools Edit(//managed)/…]`; helper observation file | profile `claude-code-agent-text-profile.ts:93-107`; `desktop-flow.md:28-46`; `desktop-transport.md:110-125` |
| 3 | Host `SessionStart` hook → observer | stdin bounded; workspace located by declared topology | `session-start` record (digests and labels only, 0600) into every matching workspace | — (host) |
| 4 | Controller, `wakeflow_register_window_binding` (observation by ref + digest) | `observation-file-host/-digest`, `launch-intent-drift`, `hook-evidence-missing` (session-start whose cwd matches the window root), `handle-conflict` | binding via binding store | profile `:89-93` |
| 5 | desktop only: Controller `set_session_permission_mode` with inspect's `value` | none in Wakeflow (app may show a card) | host state | `desktop-flow.md:39-46` |
| 6 | Any window, any MCP call | role gate: server cwd == a window's execution root → `precondition-failed/tool-not-for-role`; catalogue narrowed at start by the same rule | nothing on refusal; usage line (closed vocabulary) | Design/target/test skills (`tool-not-for-role` lines) |
| 7 | Host `PreToolUse` on `Edit|Write|MultiEdit|NotebookEdit` → write guard | session bound in a matching workspace, every bound window non-Controller, target under managed table | deny JSON or nothing (fail-open, `onFailure: continue`) | profile `:103-107` ("never tell the user a window cannot write there") |
| 8 | Controller `wakeflow_prepare_delivery` | helper bytes current (`host-asset-<status>`) | permit + prompt file | `planning-and-delivery.md` |
| 9 | Controller (or product, for the callback) runs helper `deliver --prompt-ref --prompt-digest` | `prompt-digest-mismatch`, `target-not-at-prompt` (never answers a dialog) | pane input; `UserPromptSubmit` record only for bound sessions | profile `DELIVERY_ACTION` (`:~470`), target `SKILL.md:153-158` |
| 10 | Product/Test `wakeflow_import_target_result` | request boundary (workspace root, home → `privacy-violation/private-value`), credential scan, evidence digests | result event; prompt classification incl. nudge records | target `SKILL.md:86-95,124-132` |
| 11 | Test `wakeflow_record_evidence` | sources only under configured roots/pod checkouts, symlinks refused, credential scan, hook records projected without cwd/session/transcript path | Demand `artifacts/managed-evidence/` | test `SKILL.md:74-84` |
| 12 | Design `wakeflow_publish_requirement` | credential scan on title and documents; result boundary on the preview | ledger `requirements/` (git-tracked) | design `SKILL.md:48-50`, `requirement-package.md:340-345` |
| 13 | Controller complete/cancel | archive payload credential gate, `archive-payload-drift` | ledger archive | `review-and-completion.md` |
| 14 | Relaunch / resume | relaunch: tighter of session mode and configured (`default<acceptEdits<auto<bypassPermissions`, `plan`/`dontAsk`/unknown not kept, desktop bypass→auto); resume drops `--model`/`--permission-mode` | binding `sessionPermissionMode` | `windows-and-pods.md` |

## 2. Findings, most severe first

### F1 — DEFECT (NEW): the pre-approved helper is an unrestricted launcher for every role
- READ: every role's session is launched with `Bash(node <helper> *)` in `--allowedTools`
  (`assets/shared/workspace.mjs:194-197`, used by `sessionRuleArguments` `:249`). The helper never asks who calls it.
  `launch` and `resume` take `role` and `execution.arguments` from stdin and check only that `intentDigest` *looks*
  like a digest and `role` is a known word (`tmux.mjs:307-327`, `assertExecution :952-964`). They never recompute the
  digest, never compare `role` with the config's role for that window, and accept any flag or positional argument.
  The whole list is single-quoted into the pane command (`claudePaneCommand :877-881`). `resolvePlacement` accepts any
  existing directory, absolute ones included (`workspace.mjs:168-181`). `resume` drops only `--model` and
  `--permission-mode` (`:967`). `resume --in-place` respawns *another* window's pane (`resumeInPlace :1094`).
- Sequence (INFER, not run): a product agent led by repository content writes `{windowId:<Controller window>,
  launchIntent:{intentDigest:"sha256:<any 64 hex>", role:"controller", execution:{kind:"claude-code",
  command:"claude", arguments:["--session-id","<uuid-v4 generated by the Agent>","--append-system-prompt","…"]}}}` and
  runs `node <helper> resume --window <controller> --in-place < file`. Its own allow rule approves the command, so no
  prompt appears, and in auto mode an allow rule is not sent to the classifier (INFER). The Controller pane restarts
  on the Controller's own session with an injected system prompt. The same call can restart the Test window with
  `--dangerously-skip-permissions`. `launch` with a positional argument starts a fresh session with an arbitrary first
  prompt in any directory. Result: instructions planted in the reviewing windows, and permissions loosened with no
  user decision. Both lead to a wrong acceptance.
- Detection: none for `resume --in-place`. The binding and the locator do not change. Status shows the permission mode
  next to the configured one and does not compare them (user ruling 2026-12-01). A launched window that nobody
  registered shows up only as an unregistered marked pane.
- Register: F1, F3 and ADR-0020 decision 5 cover rewriting the helper, pasting text, and "driving tmux directly". That
  last path needs a command nobody pre-approved. Laundering through the approved helper is not registered. The same
  root cause covers an A-class Controller that edits the intent it pipes.
- Smallest correction: (a) give non-Controller roles `Bash(node <helper> deliver *)` instead of `*`, or have the
  helper refuse every command except `deliver`/`preflight`/`panes` when `CLAUDE_CODE_SESSION_ID` is bound to a
  non-Controller window (the helper already reads bindings and config). (b) In `launch`/`resume`, require `role` to
  equal the config's role, allow only the flags the renderer emits (`--session-id`, `--permission-mode` no looser than
  configured, `--effort`, `--model`, `--add-dir`, `--worktree`), and refuse positional arguments. Pin both with helper
  tests.
- Desktop counterpart (LOW): `FORBIDDEN_ARGUMENTS` (`desktop.mjs:103-122`, checked at `:304`) is a deny-list matched on
  exact tokens. It lets `--dangerously-skip-permissions`, `--settings`, `--mcp-config`, `--append-system-prompt` and
  the `--allowedTools=…` form through. The takeover drops launch flags (X30), so only the fixed `--bg` first turn is
  affected.

### F2 — GAP (NEW, nobody decided): files other windows load as instructions are outside the write guard
- READ: the guard table (`src/entrypoints/wakeflow-hook-write-guard.ts:56-64`, equal to `CLAUDE_CODE_MANAGED_WRITE_DENY`
  `claude-code-helper-asset-template.ts:66-74`) covers `.wakeflow-local`, `.wakeflow-active`, the config, the root's
  two settings files and the ledger. gate-log §13.240 and the ADR-0020 2026-11-10 addendum scoped it to "Wakeflow's own
  files". They left `.claude/` out only because of pod checkouts when the root is itself a repository.
- Not covered: the workspace root `CLAUDE.md` and `AGENTS.md` (the Controller's instructions); each wakeflow-managed
  surface's memory file and its `.claude/settings*.json` (the Design and Test windows' instructions and allow rules);
  root `.claude/skills|agents|commands` when the root is not a repository. Product windows get the root as `--add-dir`.
- Sequence (INFER): a product agent uses `Edit` on `Test/CLAUDE.md` or on the root `CLAUDE.md` outside the managed
  block. The independent Test window or the Controller then follows the planted text.
- Detection: the managed block and the memory exact body show up only in strict `wakeflow_verify` (local-layout gate,
  `capabilities/observation/service.ts:1744-1764`). Text outside the block is never checked. Status does not check
  either.
- Smallest correction: add the root `CLAUDE.md`/`AGENTS.md` and each managed surface's memory and settings files to
  the one table (the guard and the tmux deny rules share it; the equality test follows). Register the root `.claude/`
  subtrees as a residual.

### F3 — DEFECT (NEW, LIVE to confirm): a session whose cwd is in a sibling ledger is "not Wakeflow"
- READ: the observer and the guard locate the workspace by the hook's `cwd`. `workspaceMatches`
  (`wakeflow-hook-workspaces.ts:380-392`) matches only the root, the surfaces and the repositories. The schema's example
  ledger root `../wakeflow-ledger` is outside all three. Every non-root window gets it as `--add-dir`
  (`claude-code-window-launch-instructions.ts:43`), so a `cd` there persists. gate-log D2 (§13.97) records that hook
  `cwd` follows `cd`, but it only considered subdirectories.
- Sequence: a product window runs `cd ../wakeflow-ledger` to read `requirement.md`, which the reading order lists. The
  next delivery or nudge prompt matches no workspace, so no `user-prompt-submit` and no `stop` record is written
  (observer HEAD `:503-513`). Landing stays unproven and acceptance waits on target completion. The write guard
  (`write-guard.ts:267-270`) meanwhile allows edits to `.wakeflow-active` and to the ledger itself.
- No test: `tests/entrypoints/wakeflow-hook-write-guard.test.ts` never puts the session cwd in the ledger.
- Smallest correction: `workspaceMatches` also matches the realpath of `storage.ledgerRoot` (both readers already read
  the config). Add one test per reader.

### F4 — ASYMMETRY (NEW): after `/clear`, the desktop transport has no edit protection
- READ: the guard knows a window only through `binding.handle.value === session_id` (`write-guard.ts:246-257`,
  `wakeflow-hook-workspaces.ts:420-439`). It ignores the cleared-session successor rule that status and both helpers use.
- tmux keeps the `--disallowedTools` rules across `/clear` (same process). On desktop the takeover dropped them (X30). A
  cleared product window is therefore unguarded until `rebind` + `replace`. With work held (`cleared-holding-work`, X38)
  it has no route back and stays unguarded indefinitely.
- Correction: the guard treats the successor that `cleared-session` picks (the same records and the same rule as
  `assets/shared/cleared-session.mjs`) as bound. At minimum, note the gap under X38.

### F5 — GAP (NEW, low-moderate): nudge records launder out-of-package prompts
- READ: the result review counts as "Controller nudge" any target-session prompt whose digest matches *any* nudge
  record for that window (`capabilities/result-review/service.ts:921-930`, `kernel/helper-observation-file.ts:174-190`).
  `nudge --text <any ≤256 chars>` (`assets/shared/prompt-rules.mjs:37-49`) writes such a record and is open to every
  role (F1).
- Sequence: the Controller or another window sends an instruction with `nudge --text`. The review's count of prompts
  from outside the package does not include it (H13's purpose).
- Correction: accept only digests of the known continue phrases (`CLAUDE_CODE_CONTINUE_PHRASES`, both languages, plus
  the legacy "Continue."). A custom `--text` counts as "other".

### F6 — CONTRADICTION (NEW, low): what the import scan refuses
- `assets/agent-text/skills/wakeflow-target/references/craft.md:162-164`: "Do not paste an absolute local path or a
  private handle … the import scan refuses it".
- `wakeflow-target/SKILL.md:91-95,128` and `wakeflow-test/references/test-execution.md:189-191`: the scan refuses
  credentials only. A request carrying the home or workspace path is refused whole. Nothing checks handles or other
  paths. The code agrees with SKILL.md (`kernel/privacy-scan.ts`, `kernel/command-shell.ts:208-222`). Fix craft.md.

### F7 — CONTRADICTION (NEW, low): session handles in public results
- `kernel/redaction.ts:7-9` says the boundary holds "all registered host handle values". ADR-0031:60 (5c) says public
  results never carry a registered session handle.
- The code does not do this. No tool adds handles to `privateValues` (only ledger roots, e.g.
  `capabilities/endpoint/service.ts:1968`). The registration/inspect result returns `locator.sessionId`, and on desktop
  that is `local_<session uuid>` (`desktop.mjs:66-67`), by design since 1.4.10. Correct the comment and the ADR
  sentence.

### F8 — GAP (NEW, low): `privacy-violation` and `output-boundary` have no guidance anywhere
- The refusals header names only `invalid-request`, `io-failure` and `unexpected` as omitted. The generator's
  `REFUSAL_CODES` (`tooling/codegen/refusal-reference.ts:110-119`) also leaves out these two, and `assets/agent-text`
  never mentions them.
- Concrete case (INFER): the publication preview returns whole summary sections (`requirement/decide.ts:147-164`;
  anchors include `reproduction`, `scope`, `acceptance-criteria`). A bug package whose reproduction quotes a path under
  the home directory therefore fails with `output-boundary/private-value` (`command-shell.ts:238`). The same path in a
  non-summary section is archived silently. Design `SKILL.md:48-50` says nothing checks paths.
- Correction: one line per code in the refusals header. In design `SKILL.md`, say that a home or workspace path in a
  summary section stops the preview.

## 3. Accepted on purpose (registered), not re-raised
- Same-user processes, Bash included, can rewrite hook records, bindings, claims, event streams, helper files and the
  ledger. Detection only (ADR-0020 decision 5, F5 closed, Q16: the guard ignores Bash).
- The role gate is bypassed by starting another server elsewhere. Codex: no guard, no narrowing, `callerResolution:
  none`, landing self-reported (ADR-0020 2026-11-10 note, F2 residual).
- Paths, UUIDs and session ids in reports and requirement docs are guarded only by text (ADR-0031 5c).
- Model and permission mode are shown, not compared (user ruling 2026-12-01).
- Which window imported a result is recorded in 1.5.0 (1.4.10 design 4.5).
- The ledger-root rule differs between the guard and the helper (L33). Config has five readers (L33, data map §6.3).

## 4. Verified sound
- Write guard: literal and realpath spellings, case-folded by native realpath (probed), symlinks at both ends, new
  files through the nearest existing ancestor, a ledger that encloses the root is not managed, fail-open with
  `onFailure: continue`, stderr fixed codes with no paths.
- Role gate: realpath on both sides, one rule for the call and for catalogue narrowing, runs before any read or write,
  non-absolute or aliased roots refused by `RootedDirectory.open`. The caller-window resolver tolerates PID reuse and
  never refuses anything.
- Registration needs a session-start whose cwd matches the window root (`endpoint/service.ts:583-592`) and an unowned
  handle. A helper observation file is read only from the fixed directory, name-patterned, without following links, and
  only when the digest matches.
- `deliver` reads the prompt by ref + digest and never answers a dialog. Helpers spawn without a shell. The pane
  command is fully single-quoted. Self-respawn passes arguments positionally. Worktree, pod, branch and socket names are
  patterned (no option-like values). The status-line command carries the root as base64url.
- Records: hook records hold digests, labels and types only, with no session title since 1.4.11. Evidence projects hook
  records without cwd, session or transcript path. Evidence sources refuse symlinks. The credential scan covers
  stripped CSI layers. Usage lines use a closed vocabulary. Incidents carry request keys only.
- A relaunch is never looser than the configured mode, and a forged observed mode can only tighten it.

## 5. First three things to look at on a real host (disposable workspace only)
1. tmux, product window: run the helper `launch` with a hand-built intent (`role: controller`, an extra flag, a
   positional prompt). Does it run with no permission prompt? Does a new pane start with those flags?
2. tmux or desktop, product window: `cd ../wakeflow-ledger`, then have the Controller send a nudge. Is a
   `user-prompt-submit` record written? Is `Write` to `.wakeflow-active/x` still refused?
3. desktop, bound product window: `/clear`, then `Write` to `.wakeflow-local/x` before and after `rebind` + `replace`.
   Expected today: allowed before, refused after.
