# Working rules for this directory

This directory is a prepared copy for one task. The task itself is in `brief/` and in the prompt. These rules are
the same for every task and are not repeated there.

## Layout

- `tree/` - the repository as it is to be reviewed or changed. It is a plain copy, not a git repository.
- `base/` - the same repository before the change under review, for comparison (`diff -ru base/src tree/src`).
- `brief/` - what to read for this task.
- Your output file goes beside `tree/`, at the path the brief names. Scratch files go under `tree/.review/`.

## Boundaries

- Work only inside this directory. Nothing outside it is readable or writable, there is no network, and no
  request for approval will be granted - do not ask, plan around it.
- Do not create a git repository, commit, or change files under `base/` or `brief/`.
- In a review, restore every deliberate break before you finish and say that you did.
- Never print environment variables or process listings with arguments.

## Building and running in the copy (Node is on PATH; `tree/` is the working directory for all of these)

- Your commands run in a login shell whose PATH begins with a directory this sandbox cannot read. A program
  that searches PATH itself (Node starting `git` inside `npm run ...`) then stops with `EPERM`. Start every
  `npm` and `node` command with `PATH="$(dirname "$(command -v node)"):/usr/bin:/bin"` in front of it.
- Build: `node_modules/.bin/tsc -b tooling/tsconfig.json tests/tsconfig.json --pretty false`. The compiled
  output is under `.build/`; a prepared copy is already built once, so the first build is incremental.
- One test file: `node --test .build/tests/<path>.test.js` (the compiled twin of `tests/<path>.test.ts`). Run
  files one at a time. A test that only times out is rerun alone before it is called a failure.
- Helper scripts: `npm run --silent helpers:build` before any test under `tests/hosts/claude-code/`, and again
  after changing or restoring a file under `src/hosts/claude-code/assets/`.
- Drift checks: `npm run --silent schema:check`, `helpers:check`, `refusals:check`, `check:architecture`.
- Lint and format on files you changed: `node_modules/.bin/biome check <files>`.
- `npm run wf -- verify ...` refuses a plain copy (it needs the git repository): do not use it; say in the
  output which checks you ran instead.
- After restoring a file from a backup, `touch` it or rebuild clean: the incremental build skips a file whose
  modification time went backwards.
- Not available here, by design: the full gate, the artifact rebuild under `plugins/`, the smoke, any live
  host session. Say so under "not checked" rather than approximating them.
