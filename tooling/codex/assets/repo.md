# Working rules for this directory

This directory is prepared for one task. The task itself is in `brief/` and in the prompt. These rules are the
same for every task and are not repeated there.

## Layout

- `repo/` - a real git repository with the base of your task and, when requested, one older commit.
  `git status` and `git diff` inside it show your change. Its history holds nothing else; there is no remote.
- `brief/` - what to read for this task.
- Your output file goes beside `repo/`, at the path the brief names. Scratch files go under `repo/.review/`
  (ignored by the checks; delete nothing there before you finish).

## Boundaries

- Work only inside this directory. Nothing outside it is readable or writable, there is no network, and no
  request for approval will be granted - do not ask, plan around it.
- No commit, no branch, no stash, no reset, no checkout of files you did not change, no `git config`. Leave
  your change in the working tree; `git add -N <new file>` is allowed so that new files show in `git diff`.
- Never edit files under `plugins/` by hand (generated). Do not change files under `brief/`.
- Restore every deliberate break before you finish and say that you did.
- Never print environment variables or process listings with arguments.

## Building and running (Node is on PATH; `repo/` is the working directory for all of these)

- Your commands run in a login shell whose PATH begins with a directory this sandbox cannot read. A program
  that searches PATH itself (Node starting `git` inside `npm run ...`) then stops with `EPERM`. Start every
  `npm` and `node` command with `PATH="$(dirname "$(command -v node)"):/usr/bin:/bin"` in front of it.
- The repository's own verification works here: `npm run --silent wf -- verify quick --changed` (typecheck,
  architecture rules, lint and format on the changed files, unused-code checks, the tests the change set
  reaches) or `npm run --silent wf -- verify quick --files <tests>`. It writes a receipt under
  `.build/verification/run-*/receipt.json`; read the receipt in its own step and quote its id and counts.
  Redirect its output to a file under `.review/` and read the tail.
- Regeneration and drift checks: `npm run --silent schema:build` and `schema:check` (after a Schema change),
  `helpers:build` and `helpers:check` (after a change under `src/hosts/claude-code/assets/`), `refusals:build`
  and `refusals:check` (after adding, renaming or removing a refusal reason), `check:architecture`.
- One compiled test file directly: `node_modules/.bin/tsc -b tooling/tsconfig.json tests/tsconfig.json --pretty false`
  then `node --test .build/tests/<path>.test.js`. A test that only times out is rerun alone before it is
  called a failure.
- After restoring a file from a backup, `touch` it: the incremental build skips a file whose modification
  time went backwards.
- The artifact rebuild, the artifact tests, the smoke and the handoff checklist are named by the brief when
  they are wanted. If the brief does not name them, do not run them.
- Not available here, by design: the full gate, any live host session, the remote gate.
