# Codex host and product worktrees - what the host can do today (read-only study, 2026-12-07)

Model Opus, effort high. Nothing in the repository was changed; no session was started.
`codex --version`: the command is not on PATH here, so the installed host version is unknown.
Most official pages carry no date; "read 2026-12-07" is the only date they have. Several
`developers.openai.com/codex/...` URLs now return 308 to `learn.chatgpt.com/docs/...`; the URLs
below are the targets. The official changelog was read only for 0.171.0 (2026-11-20) to 0.174.0
(2026-12-04); older months were not read.

## Sources

- S1 Worktrees: https://learn.chatgpt.com/docs/environments/git-worktrees (undated)
- S2 Projects and chats: https://learn.chatgpt.com/docs/projects (undated; the page repeats some sections with conflicting wording)
- S3 Modes: https://learn.chatgpt.com/codex/environments/modes (undated)
- S4 CLI reference: https://learn.chatgpt.com/docs/cli/reference (undated)
- S5 CLI slash commands: https://learn.chatgpt.com/docs/developer-commands.md?surface=cli (undated)
- S6 App server: https://learn.chatgpt.com/docs/app-server.md (undated)
- S7 Hooks: https://learn.chatgpt.com/docs/hooks (undated)
- S8 Skills: https://learn.chatgpt.com/docs/build-skills (undated); plugin packaging https://developers.openai.com/codex/plugins/build (search snippet only, not fetched)
- S9 Release rust-v0.154.0, "09 Sep" (year not printed): https://github.com/openai/codex/releases/tag/rust-v0.154.0
- S10 Release rust-v0.162.0, "08 Oct": https://github.com/openai/codex/releases/tag/rust-v0.162.0 ; PR #50148 merged 2026-10-02: https://github.com/openai/codex/pull/50148
- S11 Changelog: https://learn.chatgpt.com/docs/changelog (0.171.0-0.174.0 read)
- S12 Issue #25818, opened 2026-06-02, still open, no maintainer reply (user report, not official): https://github.com/openai/codex/issues/25818
- S13 Community thread, 2026-09-16 to 2026-11-02 (user reports plus one support reply): https://community.openai.com/t/removal-of-create-thread-control-imparting-project-delivery-workflow/1398194

## Assumptions the Codex design rests on

Taken from ADR-0019 decisions 1-4, ADR-0010 (research row and D4), `src/hosts/codex/codex-window-launch-instructions.ts`,
`codex-agent-text-profile.ts` (`WINDOW_LAUNCH`, `WORKTREE_LAUNCH`), `codex-host.ts`
(`sessionRoot: "program-root"`, `worktreeExecutionRoot: "observed"`, `assets: null`) and
`wakeflow-workspace-host-resource-profile.ts` (`helperAsset: null`, `worktree.launch: "git-worktree"`).

- A1 The thread-creation tool (`create_thread`) takes a saved project id and has no working-directory argument.
- A2 A chat's working directory and SessionStart `cwd` are the project root, which is the outer workspace root.
- A3 A project's worktree environment checks out the project's own repository, never a sub-repository.
- A4 App-managed worktrees live under `$CODEX_HOME/worktrees` in detached HEAD. A branch comes only from "Create branch here", and there is also "Hand off". The app keeps 15 of them and deletes one when its chat is archived.
- A5 The host has no flag or convention for a worktree inside the repository like Claude's `--worktree <name>`.
- A6 No helper script published by the plugin can run on Codex.
- A7 A local chat can work in a linked worktree it did not create (the prompt gives the directory, commands use that workdir), and the host does not claim, lock or clean up that checkout.
- A8 Plugin hooks load from `hooks/hooks.json` with `PLUGIN_ROOT` and are trusted per definition hash.
- A9 The tools `list_projects`, `create_thread` and `set_thread_title` exist and are stable.
- (Not a host fact: all roles share one outer project and get no per-repository projects. That is the user's ruling in ADR-0019.)

## Verdict table

| # | Today | Source and what it says | Grade |
| --- | --- | --- | --- |
| A1 | Still true, but only a user report says so | No official page documents `create_thread`. S12: `projectId` must be an already saved project ("Unknown projectId" otherwise), and the thread keeps that project's cwd. Contrast: the app-server `thread/start` example has `cwd` (S6), `turn/start` overrides `cwd` (S6), and the CLI has `-C`/`--cd` and `/cd` (S4, S5). S12: threads made with `codex exec -C` do not show in the app sidebar and cannot be archived from the app. | UNKNOWN (official); INFERRED from S12 |
| A2 | Still true | S2: "New chats start in the primary folder." S7: a hook's `cwd` is the "Working directory for the session". For chats created by `create_thread` this is inferred. | DOCUMENTED / INFERRED |
| A3 | Still true. New: multi-folder projects | S2: "Pull request and worktree actions target the primary repository"; a project may attach several folders (Edit project > Add folder), and AGENTS.md, skills and config are discovered only from the primary folder. S1: "Worktrees only work in projects that are part of a Git repository." Nothing lets a worktree target a secondary folder or a sub-repository. | DOCUMENTED |
| A4 | Partly changed | S1: the root defaults to `$CODEX_HOME/worktrees` and **can be changed globally** in Settings > Worktrees > Worktree root. HEAD is still detached; "Create branch here" and "Hand off" (Local and Worktree) still exist. The app keeps 15 by default, the limit can be changed, and auto-deletion can be turned off. A worktree is still deleted on archive, but **a snapshot is saved first and reopening the chat restores it**. Pinned and in-progress chats are exempt. Permanent worktrees can no longer be created. No per-chat location or name is documented. The branch prefix is unclear: two reads of S1 disagreed on a `codex/` prefix. | DOCUMENTED; per-chat path and prefix UNKNOWN |
| A5 | Changed for the CLI only; still true for an in-repository path | S4: the CLI has a boolean `--worktree`, "Start in a new managed Git worktree" (interactive, `fork`, `exec`; local only). S5: `/worktree` and "Browse worktrees". S9: experimental since 0.154.0. S10: 0.162.0 lets the model itself call `create_worktree`, `get_worktree_creation_status` and `list_worktrees` (TUI, trusted local projects, feature enabled). Those tools default to the remote default branch unless given a `ref`, and they leave the task's cwd unchanged. The flag takes no name and no path. Where a CLI-managed worktree lives and which repository it resolves are not documented. | DOCUMENTED; location UNKNOWN |
| A6 | Changed. It is a plugin choice, not a host limit | S8: a skill may contain `scripts/` ("Optional: executable code"), and plugins carry skills. S7: plugin hook commands run with `PLUGIN_ROOT` and `PLUGIN_DATA`, and "Plugin updates that change a bundled script also require a new review". Neither page says how the agent finds a bundled script's path. | DOCUMENTED (skills, hooks); plugin skill scripts INFERRED |
| A7 | Still true as far as the sources go | S1: cleanup, snapshots and `.worktreeinclude` apply to "desktop app managed worktrees, not ... Git worktrees you create yourself from the command line". The sentence's scope is narrow, so "not cleaned up" is an inference. S7: in a linked worktree a project layer can read hooks from the main checkout. S11 0.174.0: "Fix linked worktree hook loading when the root `.codex` is a file". Locking is not documented. | INFERRED; locking UNKNOWN |
| A8 | Still true | S7: plugin `hooks/hooks.json` (the manifest can override the path), `PLUGIN_ROOT`, trust recorded per hash, and a changed hook is skipped until trusted again. S8 snippet: lifecycle hooks only in manually installed desktop plugins. | DOCUMENTED |
| A9 | Fragile | No official documentation (UNKNOWN). S13: in Sep 2026 a user reports that visible project chats could no longer be created from a chat. On 2026-10-31 support asked them to update and retest. On 2026-11-02 the user says the feature is back. No version is named. | UNKNOWN / INFERRED |

Also found (S2, S3): the app's modes are Local ("work directly in your current project directory"),
Worktree and Cloud. Sandboxing, not projects, decides what local commands may write. S6:
`thread/list` filters by exact session `cwd`; `hooks/list` and `skills/list` take several `cwd` values.

## (a) What the host now offers toward a host-native worktree for a sub-repository

Nothing that works from a chat in the outer project. App worktrees always follow the project's
primary repository (S2). They are detached, kept under one global root (configurable now, but not
per repository and not inside it), and deleted on archive, though a snapshot can now restore them
(S1). The CLI's `--worktree`, `/worktree` and the model-callable `create_worktree` tools are CLI/TUI
features. They take no name or path, start from the remote default branch unless given a `ref`, and
leave the session's cwd unchanged (S4, S5, S10). That is the same mismatch with
`basePolicy: local-head` that ADR-0010's §13.128 addendum handled on Claude. The only native route
is a separate project whose primary folder is the product repository. That is exactly what
ADR-0019's user ruling excludes, and its archive deletion still conflicts with ADR-0010 D4. Multi-folder
projects (new since ADR-0019) let product repositories be attached as secondary folders, but
secondary folders get no worktree actions and no automatic config discovery. ADR-0019's host
reasons still hold. What changed is optional: the worktree root setting, snapshot-on-archive, and
helper scripts possible through skills.

## (b) Fixing the checkout path on Codex the way Claude does

Nothing in the host prevents it. On Codex the chat's cwd is the workspace root whatever the checkout
path is (`worktreeExecutionRoot: "observed"`), and the Controller already runs `git worktree add`
itself. The path is therefore Wakeflow's choice, and it can be one derived path
`<repository>/<dir>/worktrees/<suggestedName>` with a derived branch, like Claude's
`<repository>/.claude/worktrees/<name>`. A path inside the repository is also inside the project
folder, which probably matters. The current option "beside it in the same outer directory" sits
outside the project folder, and under a workspace-write sandbox that may need an extra writable
root (S2 says the sandbox governs writes; INFERRED, needs a live check).

Choice of `<dir>`: reusing `.claude/worktrees` is cheap (the same exclude line, the same name as the
Claude side) but puts a Claude name on Codex. `.codex/worktrees` is risky because Codex scans
`.codex` directories "from the project root to the working directory" for config and hooks (S7). A
neutral directory needs its own `.git/info/exclude` line. The owner rules on this.

What would change (nothing changed here):
- `src/hosts/codex/codex-agent-text-profile.ts` `WORKTREE_LAUNCH`: one derived path instead of three places, the exclude line, and the branch name.
- `src/hosts/codex/codex-window-launch-instructions.ts`: the worktree `note`. `executionRoot` becomes a concrete path instead of `"<registered product worktree>"`. `hostBranch` is the bare `suggestedName` today, while Claude uses `worktree-<name>`, so it is decided together with the path.
- `codexWindowExecutionPlacement` stays `"."`, because the session cwd is still the root (ADR-0020 decision 3).
- Enforcement is optional. Today `checkoutWithinBounds` in `src/capabilities/endpoint/service.ts` (lines 954-963, used around line 1434) already admits an in-repository path, so the change can be text only. A strict equality check would need the derived path from the host value as a renderer member (ADR-0035 rule 4, no `hostId` branch), a new refusal reason (`refusals:build`, `tooling/codegen/refusal-reference.ts`), and a rule that old receipts stay valid.
- Tests: the Codex host tests, the artifact tests that pin agent text, and `smoke:artifacts`. An artifact rebuild is a deployment (ADR-0026).
- Register: E3 (the `../` paths outside the root) shrinks for new pods; U46 (shared pod-close text naming Claude's branch) aligns more easily.
- It breaks nothing in the host. Pods already open under the old text keep working unless strict equality is added. `WORKTREE_LAUNCH` is skill text, not managed text (INFERRED from where the placeholder is used).
- Running a Codex helper script through a skill's `scripts/` would be a new mechanism (ADR-0035 rule 14). Fixing the path does not need one.

## (c) What only a real Codex session can settle (rows for the live round)

1. Record the app version and read the current `create_thread` schema in a desktop chat: does it take `cwd`, environment types, worktree options (branch, starting ref)?
2. `create_thread` with a worktree environment in the outer multi-repository project: does it fail, or check out the outer repository? Does it make any difference whether the workspace root is itself a Git repository?
3. SessionStart `cwd` and `source` for a chat made by `create_thread`: confirm it is the workspace root.
4. Under the default sandbox, can a local chat write and commit in `<repository>/<dir>/worktrees/<name>`? Can it in a checkout beside the workspace root (outside the project folder)?
5. Does the app show, claim, lock or list a self-made linked worktree inside the project? Does it survive archiving the chat that worked in it? Does the Worktree root setting touch it?
6. Hooks and instructions when commands run in the derived checkout: are the product repository's `AGENTS.md` and `.codex` hooks loaded or ignored (0.174.0 fixed linked-worktree hook loading)?
7. Does attaching product repositories as secondary project folders change writable roots, or let the review pane show the pod's changes across repositories?
8. Is `create_thread` available after an app restart (the S13 regression), and does a newly created chat appear in `list_threads`?
9. The CLI `--worktree` / `create_worktree`: where the checkout lands, branch or detached, which repository it resolves from the workspace root. Only needed if a CLI route is ever considered.
