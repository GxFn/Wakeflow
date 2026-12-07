# Wakeflow Source Repository Instructions For Claude Code

This checkout is the development repository for the Wakeflow Codex and Claude
Code plugin artifacts. Work here maintains Wakeflow itself; it is not an
installed controller workspace and it does not own the product repositories
used to test Wakeflow.

The generated plugin artifacts under `plugins/` carry the skills, commands and
READMEs shipped to installed controller workspaces. They describe an installed
workspace's rules, not this repository's. Do not mistake their controller-role
restrictions for a prohibition on authorized Wakeflow source maintenance here.

## Scope And Safety

- Follow the user's requested scope. Do not expand a Wakeflow change into an
  Alembic product change or another external repository.
- Preserve pre-existing and unrelated working-tree changes. Inspect
  `git status --short --branch` and the relevant diff before editing.
- Do not use destructive Git operations such as `git reset --hard`, discard
  another contributor's changes, or rewrite history unless the user explicitly
  authorizes that exact operation.
- Do not commit, push, tag, publish, or refresh an installed plugin cache unless
  the user explicitly requests that action. Authorization for one of these
  actions does not imply authorization for the others.
- Use only explicitly designated disposable workspaces for destructive runtime
  tests. Never treat a real product repository as a Wakeflow fixture.
- Keep secrets, tokens, private session or thread identifiers, local absolute
  paths, and machine-specific cache paths out of committed source, fixtures,
  and docs.
- The user's formal workspace loads this checkout's `plugins/claude-code-wakeflow`
  directly, so every artifact rebuild is a deployment (ADR-0026). Rebuild only at
  the end of a stage, after checking that workspace has no active Demand, and
  say so in the handoff; run experiments in disposable test workspaces only.
  A consolidation release is developed in one worktree under
  `.claude/worktrees/` on `dev/<version>` (ADR-0026 addendum): rebuilds there
  are not deployments, `main` stays where it was until the release is
  fast-forwarded once, and the gate-log and register move with the branch.

## Source Ownership

- `src/`, `tooling/` and `tests/` are the only hand-written code. `src/` is
  the runtime in nine layers — `foundation` → `contracts` → `kernel` →
  `configuration` → `governance` → `workspace` → `application` →
  `capabilities` / `hosts` → `entrypoints` — with slice levels inside
  `contracts`, `foundation`, `governance`, `workspace` and `application`
  (tables in `tooling/architecture/layer-map.cjs`); shared code goes to the
  lowest layer its dependencies allow, `kernel` holds only mechanism and the
  data tables every layer reads, and `npm run check:architecture` enforces the
  direction.
- `plugins/codex-wakeflow/` and `plugins/claude-code-wakeflow/` are generated
  by `tooling/artifacts/build-plugin-artifacts.ts`. Never edit them by hand:
  change the source, run `npm run build:artifacts:committed`, and let
  `npm run build:check` prove the committed bytes match a fresh build.
- `assets/agent-text/` is the single source of the skills, commands and READMEs
  in both artifacts. Host differences are the twelve placeholders filled by
  `src/hosts/<host>/<host>-agent-text-profile.ts`; the build fails on an
  unregistered placeholder or an unused value.
- Host-specific behavior lives only in `src/hosts/<host>/`. A host is one
  value (`<host>-host.ts` and `<host>-host-data.ts`, typed by
  `src/workspace/host/wakeflow-host.ts`) that carries its profiles, the hook
  fragment and hook observation profile, the agent-text value table, the
  maintenance capability, and Claude's settings and status-line assets. Shared
  code consumes the host runtime the composition root passes; it must not
  infer Codex-versus-Claude behavior through ad hoc host checks.
- The Claude Code host has two window transports, tmux and desktop sessions,
  and both are first-class and maintained together; neither replaces the
  other. A change to the window transport layer (launch instructions, the
  helper asset, binding observations, liveness observations, the maintenance
  asset set, handover text) lands on both transports in the same batch, or
  registers the gap in `docs/references/open-items.md` (section Y for tmux,
  section X for desktop) with the batch that restores parity. Shared code
  consumes transport values from the host profile and never checks the
  transport name ad hoc. The execution endpoint slice reaches a transport only
  through the window transport port
  (`src/workspace/host-runtime/wakeflow-window-transport-port.ts`), implemented
  once per transport under `src/hosts/<host>/`; a new transport is a new port,
  not a new branch in the slice. The plan is
  `docs/reviews/2026-10-30-claude-host-dual-transport-plan.md`.
- `src/contracts/schemas/` holds the portable JSON Schemas;
  `src/contracts/generated/` is derived by `npm run schema:build` and checked
  for drift by `npm run schema:check`. Do not hand-edit generated files.
- `assets/agent-text/skills/wakeflow-controller/references/refusals.md` is
  generated by `npm run refusals:build`: the refusal reasons are scanned from
  `src/`, the guidance per `code` and the notes on single reasons live in
  `tooling/codegen/refusal-reference.ts`. `npm run refusals:check` is part of
  the gate, so adding, renaming or removing a refusal reason means rebuilding
  it before the artifacts.
- `src/hosts/claude-code/assets/` holds the sources of the three scripts
  Wakeflow publishes into a workspace (the tmux helper, the desktop helper and
  the status-line script) as type-checked `.mjs` files (`checkJs`, Biome);
  `shared/` holds the fragments both helpers use, written once.
  `src/hosts/claude-code/generated/` is derived by `npm run helpers:build`,
  which assembles each entry with its fragments into one self-contained script
  template, and is checked for drift by `npm run helpers:check`. Build-time
  values are `__WAKEFLOW_…__` tokens that the asset modules fill from runtime
  constants at load, so changing such a constant needs no regeneration; a new
  token needs its value in the asset module and its declaration in
  `assets/build-values.d.ts`. The published scripts stay self-contained: a
  helper source imports only `node:` modules and fragments under `assets/`.
- `assets/release/version.json` is the only version input. The two plugin
  `package.json` files, the two plugin manifests and the Claude marketplace
  entry must agree with it.
- The runtime Node range is declared three times and must be identical: root
  `package.json`, `tooling/artifacts/plugin-metadata.ts` and
  `src/contracts/vocabulary/wakeflow-runtime-engines.ts` (the artifact tests
  compare them). Changing it means `helpers:build`,
  `npm install --package-lock-only` for the root entry of both lockfiles, and
  an artifact rebuild; the launcher guard has one term per part and a test
  that runs the built launchers on both sides of each.
- Treat plugin cache directories as installed outputs, never as source. Modify
  this checkout first and refresh a cache only from a validated plugin artifact
  when the user asks for it.
- `tooling/cli.ts` is the maintainer CLI (`npm run wf -- <command>`; `--help`
  lists the commands), documented in
  `docs/references/maintainer-tools.md`. It is development support only: it
  never enters the artifacts, owns no Demand state, and its lab, live and
  doctor records under `.build/` carry local paths and stay uncommitted.
- `.github/workflows/verify.yml` runs the same `wf verify gate|artifact`
  profiles on macOS only - the one supported platform (ADR-0021) - on pull
  requests and on pushes to `main` and `dev/**`, on the Node that `.nvmrc`
  pins, plus one `gate` leg on the floor of the Node 24 part of the runtime
  range for as long as 24 is accepted (a test ties that literal to the
  range), and uploads only the bounded `ci export` report; a `handoff` job
  runs `wf handoff` on the same events. A green local gate is not a remote
  run; say which one ran.
- `wakeflow-architecture-atlas/` is a separate read-only map subproject with
  its own `npm run check` in that directory; `maps/` is its canon. It is not
  part of the root gate and must not be cited as runtime authority.

## Change Discipline

- Diagnose against the current implementation before changing behavior. Keep
  state authority, evidence authority, and agent judgment distinct.
- Every batch brief reads ADR-0035
  (`docs/decisions/0035-layers-and-responsibilities.md`): which layer each
  part of `src/` belongs to, what the core requires of an executor, and how
  Wakeflow follows the host.
- Prefer the smallest coherent fix. Do not add a new state machine, approval
  layer, compatibility branch, or policy field when an existing boundary can
  express the requirement.
- Preserve agent flexibility while keeping identity, state transitions,
  evidence, isolation, and append-only history deterministic.
- Runtime behavior belongs in code, schemas, tests, and the shipped skills that
  own it. Repository-maintenance rules belong in this file. The documentation
  system and its authority order are defined in `docs/README.md`;
  `docs/archive/` holds historical evidence, not current command authority.
- When changing a public MCP tool, state shape, task package, prompt, skill
  text, or installed rule, update every real producer and consumer plus focused
  regression coverage, then rebuild the artifacts. Do not make documentation
  claim an unimplemented capability.
- Managed text is admitted by exact body: the workspace `CLAUDE.md`/`AGENTS.md`
  block, the external instruction blocks, the repository and support
  `.gitignore` blocks and the support memories. When you change one of their
  renderers, register the replaced render in
  `src/workspace/managed-integration/wakeflow-managed-text-history.ts` (its
  retiring version and a function that recomputes the old body from the same
  inputs) and update the pinned digests in
  `tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts`.
  Changing the digests without registering the old render locks every existing
  workspace behind `unknown-managed-body`.
- Keep prompts prioritized and lightweight: prompts state the immediate goal,
  bounded expectations, reading order, required skills, identity, and return
  pointer; task packages hold complete task context; requirement anchors hold
  original background; skills own execution procedure.

## Verification

- Verification is tiered; `npm run wf -- impact report` names the tier the
  current change set needs and the commands to run (gate-log §13.181).
  - Tier 0, after every edit (1–3 min): `npm run wf -- verify quick --changed`
    (or `--files <tests>`): typecheck, Biome on the changed files and the tests
    reached by the change set, with a receipt under `.build/verification/`.
  - Tier 1, before every commit (5–12 min): tier 0 plus what the impact report
    names - `schema:build` and `schema:check` for schema changes;
    `helpers:build` and `helpers:check` for a change under
    `src/hosts/claude-code/assets/`; `refusals:build` when a refusal reason
    changed; the artifact
    rebuild, `tests/artifacts` and `smoke:artifacts` for anything that reaches
    the artifacts (the smoke also runs the lab dual-product and worktree
    experiments on both built artifacts and the judgment experiment on the
    Claude Code artifact; an `assets/agent-text/` change selects
    those tests through a declared resource edge and is tier 1, not a full
    gate); the owning
    slice's tests and the scenario chain for capability or governance
    changes - then `npm run wf -- handoff`.
  - Tier 2, the full gate `npm test`: an event to schedule, not a habit
    (user ruling 2026-11-22, open-items D13). Run it before a push or a
    release, and at most once per stage. Before it starts, the tree is frozen
    and the cheap checks are green: `npm run wf -- handoff`, the artifact
    rebuild, `git diff --check` and the tests the change set reaches. After a
    green gate, a change confined to comments, whitespace, docs, agent text or
    the timings table does not get a second gate: run tier 0 (with the artifact rebuild when
    bytes under `plugins/` change) and `wf handoff`, and say in the gate-log
    which receipt covers which bytes. Only tier 2 receipts feed
    `wf timings apply`. A push runs the same gate remotely (`verify.yml`),
    so the push itself needs no second local run.
  - The runner schedules lanes on its own (gate-log §13.204): the scenario
    chain and the `loadSensitive`-tagged files (two workers) start at once,
    the rest follow at the remaining budget once the tagged files finish.
    Run the gate at the default budget; `WAKEFLOW_TEST_CONCURRENCY=2` is CI's
    single-lane setting, not a local requirement. A test that times out only
    under eight workers gets the tag, not a longer timeout.
- Each gate-log section states which tier ran and why.
- A tier 2 receipt counts as the stage gate whoever launched it, when `wf verify`
  recorded it as `gate`, `passed` and `inputsUnchanged` and its input digest
  equals the digest of the tree it is cited for: the receipt pins the bytes,
  not the author. A later change of the kind tier 2 exempts (comments,
  whitespace, docs, agent text, the timings table) does not void it; the gate-log names that
  change and the checks run after it. Say in the gate-log whose run it was. `wf timings apply` compares
  that digest too, so it may run before or after the gated tree is committed.
- Tests follow `docs/standards/testing-standard.md`: six levels (pure, component,
  capability, public-tool, tooling, artifact) with per-file budgets, placement
  mirroring `src/`, disposable roots with `durability: "none"` outside the
  crash-semantics tests, the `loadSensitive` tag for real-process or wall-clock
  work, and no skip/todo/only or retries inside the gate. A new or changed test
  names its level in the file header and stays inside that level's budget.
- When another session or agent may be compiling or testing in this tree,
  run every `.build/`- or `plugins/`-writing command under the repository
  build lock: `npm run locked -- npm run build:artifacts:committed`.
  `wf verify` and `wf handoff` hold that lock themselves.
- The full gate runs on a commit, in a throwaway checkout beside the
  development tree: `npm run gate:sandbox` (optionally `-- <commit>`), started
  in the background. The development tree stays free for edits and tier 0
  runs meanwhile; hold back other heavy test runs, because the gate's
  load-sensitive tests still share the machine. The receipt belongs to that
  commit and is copied to `.build/sandbox-gate/<commit>/`; a failing run keeps
  its checkout for inspection.
- `.nvmrc` is the one place the development Node version is written, and
  `packageManager` the one place for npm (the npm that Node bundles; move
  them together). `wf verify gate` and `gate:sandbox` refuse to start on
  another Node; `WAKEFLOW_ALLOW_UNPINNED_NODE=1` allows a deliberate run, and
  the gate-log then names the Node the receipt was produced on. Tier 0 only
  reports the difference.
- `npm run wf -- handoff` runs the read-only handoff checklist (whitespace,
  private content, `build:check`, version-bytes, docs pointers, test
  durations, instructions parity, Git state, the remote gate's latest result
  for the current branch, the running Node against `.nvmrc`, and
  `npm audit`); run it before reporting completion and fix what it names. A
  red remote gate fails it: read that run before pushing anything else. So
  does a Node other than the pinned one, and an advisory in a dependency that
  ships in the artifacts; advisories only in development dependencies are
  listed for review. When `gh` or the registry cannot be read the item says
  "not checked" and does not block.
- `npm test` is the gate: typecheck, architecture rules, lint and format
  checks (Biome), unused-code checks (knip, default and production modes), the
  TypeScript tests including the end-to-end scenario chain (32 scenarios on
  the Claude Code desktop combination; the Codex and tmux combinations left
  the gate in 1.4.2 and are covered by their host tests and the artifact
  smoke), the Schema, helper-script and refusal-reference drift checks, and
  `build:check` against the committed artifacts.
- After a change that reaches the artifacts (runtime, skills, commands,
  READMEs, hooks, metadata), run `npm run build:artifacts:committed` before
  the tests of tier 1 or 2, and `npm run smoke:artifacts` before handoff. Any
  `src/` edit changes compiled bytes under `plugins/*/lib`, so it reaches the
  artifacts. The smoke is not part of `npm test` on purpose;
  `npm run smoke:candidate` runs it against a fresh candidate build without
  touching `plugins/`.
- Run `git diff --check` before handoff and report any test that could not be
  run. Do not present an unavailable real-host session as a passing test.
- Host account or login availability may limit a real session test, but it
  does not justify skipping static validation, unit tests, artifact checks, or
  the smoke.

## Version And Release Integrity

- The repository root package remains private at version `0.0.0`; it is not a
  release-version source.
- A release version must agree in `assets/release/version.json` and the five
  release sources: both plugin `package.json` files, both plugin manifests, and
  the Claude marketplace plugin entry. The Codex marketplace entry carries no
  version. The Claude marketplace's own `metadata.version` is the catalog
  version, not a release source; `release:check` only requires it to be a
  valid semver.
- A version bump, artifact rebuild, commit, push to `main`, tag, publication,
  and local cache refresh are separate operations. Perform only the operations
  the user asked for and preserve their order explicitly. `npm run wf --
  release bump --version X --apply` performs only the first of them.
- `npm run release:check` is a strict post-commit release consistency gate. It
  expects `main`, a clean tree, the matching tag at `HEAD`, local
  `origin/main` at the same commit, a green remote gate for that commit (read
  through `gh`; unreadable is a failure), release-eligible artifact manifests
  and a Node inside the supported runtime range; do not weaken it to make an
  incomplete release appear valid. A `v*` tag push runs the same check remotely (`verify.yml`, job
  `release`).
- Only a version that others install, or that serves as a baseline to compare
  against, gets a `v<version>` tag (ADR-0021, addendum of 2026-11-30). A
  transitional version is not tagged: its version is still bumped and the
  remote gate is read on its commit once `main` is pushed, and
  `release:check` and the remote `release` job do not run for it.
- `tooling/git-hooks/pre-push` is an optional guard: it runs the handoff
  checklist before a push to `main` or of a `v*` tag and refuses on a failure.
  Installing it (`git config core.hooksPath tooling/git-hooks`) is the user's
  decision; never install or bypass it on their behalf.
- Never claim a release or cache refresh succeeded without verifying the exact
  artifact version and commit that the host will load.

## Claude Code Host Boundary

- Claude Code's two window transports, tmux and desktop sessions, are host
  adapters, not a second Wakeflow state authority. Keep session creation,
  delivery, readback, and activity observations separate from controller
  acceptance.
- Do not infer that a delivery landed merely because text was pasted into
  tmux or a message was sent to a desktop session. Landing is proven by the
  target session's hook observation record.
- Do not make repository correctness depend on a logged-in Claude Code account.
  Keep dependency-free and non-login checks runnable; label any omitted live
  host test as unverified.

## Handoff

- Summarize what changed, why the implementation matches current code, which
  validations ran, and any residual risk.
- Mention uncommitted changes and repository ahead/behind state when relevant.
- Do not claim acceptance merely because scripts, sessions, or child agents
  reported success; inspect the resulting diff and evidence directly.
