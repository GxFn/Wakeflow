# Study S6: Design/Test stage 2 under the optional-skill frame

Read-only, 2026-12-03, worktree `dev/1.4.11` at `6c2de1ae` (committed files only; the uncommitted stage-1 text was not read, stage 1 is taken from the ruled design `docs/reviews/2026-12-02-design-test-roles-design.md` sections 3-5). Nothing was built, run or tested.
Tags: **R** = read in code or Schema (`path:line`), **T** = read in shipped text, **I** = inferred. Outside facts carry a source number `[Sn]` (list at the end).

## 0. Result in five lines

- Of the four earlier candidates, one becomes part of a skill (Test proving its harness works, re-cast as an A/A preflight run *inside* an attempt). The other three become nothing for now and keep the triggers already ruled. Of the six weaknesses from the walk, three are answered by skills (isolation, the timed run, the old revision), one by a skill plus nothing (the risky paths), and two need no code (installs, the unseen contract).
- **No schema, state, event or tool change is needed.** The contract already has `allowedSkills` (≤8 entries, frozen, printed into the prompt) and `setupPolicy` (fresh per attempt or not). R `src/governance/tasking/task-package.ts:100-112`; `src/contracts/schemas/governance/tasking/task-package.schema.json:412-417,471-481`; `src/capabilities/delivery/prompt.ts:467-475`.
- Wakeflow's own work comes down to three things: two form skills (differential, measured), putting them where only Test sees them, and about 40 lines of core text.
- The hard part of the differential check: Test makes its **own local clone** of the product repository at the base commit, under `fixtures/` and ignored by git. The Controller names the base and landing commits from the accepted result, and Test checks them with git. This avoids `git worktree add` (which writes into the product's `.git`), avoids `--shared` (which can corrupt the clone), and needs no change to the write guard, the launch arguments or managed text.
- A repository's own verify skill comes in through a pointer in the testing decision. Test reads it **at the base revision**, never from the landing, so the change under test cannot rewrite its own check [S1].

## 1. Stage 2 re-cast

(a) = optional skill, (b) = small contract/evidence change Wakeflow owns, (c) = nothing (text at most).

| Item | Verdict | Reason |
| --- | --- | --- |
| C1 Contract frozen before work | (c), trigger kept | Stage 1 already freezes the *checks* before work, on the page the user confirms (design 3.1). The contract becomes a transcription of them, and Test lists where it deviates (design 4.2). Moving the freeze earlier would mean changing admission (R `src/capabilities/tasking/decide.ts:351-361,472-480`) and adding `dependsOn` for test packages. The differential also needs the landing commit, which only exists after the implementation is accepted. |
| C2 Per-criterion runner | (c), trigger kept | "Who runs it" is a matter of state and coverage, not of how to observe: under real-environment, completion counts only steps (R `src/governance/demand/demand-acceptance-coverage.ts:194-195`). The forms fit the existing rule of one step per criterion: a differential step can be a criterion's one step (R `tasking/decide.ts:318-339`). |
| C3 Test proves its harness before work | (a) re-cast | There is no tool or record for a delivery to Test before work (study 1b, R `src/workspace/support/wakeflow-support-memory-authority.ts:121`). Instead the differential and measured skills start every attempt with an **A/A preflight**: base against base, or the base timed twice. If that shows noise the normalisation does not cover, the step is a harness-defect *before* any verdict on the landing, and it takes B4's replacement route (R `src/capabilities/result-review/decide.ts:630-656`). |
| C4 Run-record members | (c), trigger kept | Each form writes fixed header lines into the step's evidence file: skill, version and digest, runs, wall times, commits, environment. `wf metrics` can read those. Add `durationMs/runs/skill` to the step record (R import request schema `:451-493`) only when reading the text proves unstable. Practice does stamp *how* a change was verified, `none` included [S1]; the header gives us that now. |
| W1 No dependencies installed, contract forbade installing | (c) code; procedure in (a) | The confirmed testing decision says who installs, where, and whether the network may be used (stage 1 environment text, plus 3 below). Installation happens in Test's own checkout. A `boundaries.forbidden` stricter than the page is a deviation: Test lists it and classes it `needs-decision` instead of improvising. |
| W2 Shared checkout, nothing reset | Reset: (c), already exists. Isolation: (a) | `fresh-per-attempt` already turns into `prepare-fresh-environment` on every attempt (R `src/governance/testing/test-execution-attempt.ts:101-108`; prompt `:467-468`); what "fresh" means is the page's reset text. Isolation comes from the checkout procedure shipped with the forms (2.2b), which any step may use when the page asks for it. |
| W3 One timed run against a threshold | (a) | The measured skill (2.3). |
| W4 Only the implementer ran the baseline; Test cannot run the old revision | (a) | The differential skill with Test's own base checkout (2.2). Text and managed text already allow it: `fixtures/` is Test's (T `wakeflow-test/SKILL.md:72-77`), and the support memory allows changes to "Test-owned harness or fixture assets" (R `support-memory-authority.ts:136`). |
| W5 Riskiest paths outside the contract | (a) + (c) | A differential over a broad, fixed input set covers paths nobody listed: the inputs may be generated or sampled [S1]. Design also names risky paths as criteria (stage 1). The Controller's own fixture runs stay review-time checks: nothing. |
| W6 The Controller writes the contract unseen | (c) | Section 4: every part that carries meaning is on the page after stage 1 plus the forms. Test's deviation list names the members that could contradict it. |

## 2. The verification forms as skills

### 2.1 What every form shares

- **The step owns the pass rule, the skill owns the procedure.** The step's `then` states the comparison and its rule in full. A form contains no threshold, no default tolerance and no list of acceptable differences. It only produces observations in a fixed shape. This is the frame's line in executable form: practice keeps the rules that grade a change where the change cannot alter them [S1].
- **Naming in the contract.** `allowedSkills` lists the forms a contract may use. The member already exists: path shape `skills/<name>/SKILL.md`, unique entries, at most 8, frozen with the package and printed in the prompt (R schema `:412-417,471-478`; `prompt.ts:472-474`). The step's `when` says which form it uses. Wakeflow does not check that a named skill exists; it checks shape and duplicates only (R `task-package.ts:423-432`, gate-log 13.85 D5, where an existence check by an artifact validator was deferred and never built). A named form the Test window does not have makes the step `blocked`, class `environment`. No new member is needed. One known looseness: the shape cannot carry a plugin namespace (`plugin:name`). The inventory records each skill's source, and a name collision is reported (I). Admitting `plugin:name` would touch 3 schemas; it waits for a real collision.
- **The evidence names the skill.** Stage 1 opens each step's output file with environment facts. The forms add `skill: <name> <version> sha256:<SKILL.md digest>`, and the step's `observed` starts with the skill name. Skills from hosts or other plugins (browser, simulator) get the same line, with their listing name and source.
- **Where the forms live, so that only Test sees them.** Measured: a role window sees skills under its own directory and under the workspace root, never another role's (plan section 12). Options:

| Option | Test only? | Cost | Notes |
| --- | --- | --- | --- |
| P1 Plugin `skills/wakeflow-<form>/` | No: every window lists them | 0 runtime code | Matches the existing path shape exactly, the same shape as the required skills in `delivery/decide.ts:32-37` (R). Both hosts for free. Three descriptions in every window's listing (1% budget [S2]). |
| P2 References inside `wakeflow-test` | Only Test loads them | 0 runtime code | Not host skills: they cannot appear in `allowedSkills` (pattern) and cannot be removed or replaced per workspace. |
| **P3 Published into `<Test surface>/.claude/skills/wakeflow-<form>/SKILL.md` by the host's maintenance** | Yes (measured placement) | about 150-250 lines plus tests | Uses the precedent of the helper and status-line scripts, which the Claude host publishes with known digests (R `src/hosts/claude-code/claude-code-host-asset-operation.ts:1-40`). Wakeflow owns the files and replaces them on maintenance; they are not managed text, so no history entry. A drifted digest is evidence that someone edited them. Codex: discovery not measured, so register the gap. |
| P4 A second plugin loaded only into Test via `--plugin-dir` | Yes | Launch change in both transports | Desktop keeps only some launch flags: `--disallowedTools` is lost after takeover (R `src/entrypoints/wakeflow-hook-write-guard.ts:40-41`), so this is risky and unmeasured. |

Recommendation: P3. It is also where users put their own Test skills, so all the sources of "how" look the same to Test.
- **How Design learns they exist.** (1) One static line per shipped form in the Design reference. (2) A "skills" section in Test's inventory under `harnesses/` (stage 1, design 4.3): name, source (Wakeflow form, plugin, Test surface, workspace), what it observes, and the last Demand and step that used it. Test refreshes it from its own listing at each delivery. Design reads it as a file; its window has the workspace root as an added directory (R `src/hosts/claude-code/claude-code-window-launch-instructions.ts:40`).

### 2.2 Differential check (`wakeflow-differential-check`)

**Applies to** criteria of the kind "behaviour unchanged except X" (refactor, migration, performance work, behavioural no-new-failures), and to the unchanged part of a feature change. It does not apply to "new behaviour exists" on its own: the old revision is no oracle there.

**The step must say**: (1) for each repository, the base and landing commits; (2) the inputs: an explicit list, or a package attachment, or generator, seed and count; (3) how one input is run (command line, environment variables, TZ and locale), identical on both sides; (4) the normalisation rules, each naming what it erases; (5) the allowed differences, each tied to an `ac-N`, and which of them are *required* (if a required difference is missing, the change did not happen); (6) the rule: pass if every difference left after normalisation matches an allowed one and every required one appears.

**Getting the old revision (the hard part).**

- *Which commit.* No record stores "the commit before the change" (design fact 6, R `src/governance/demand/model/demand-authority.ts:93-99`). A committed implementation result lists its commits (at most 64) and its branch (R import request schema `:204-262`); the test package points at the accepted results (R `task-package.ts:115-125`). The Controller writes into the contract context, for each repository, `base = <parent of the oldest listed commit>` and `landing = <tip>`. Test checks both independently: `git merge-base --is-ancestor base landing`, and `git rev-list base..landing` must equal the listed commits; Test already confirms the reported landing (T `test-execution.md:19-21`). For a `left-uncommitted` result, base is the checkout's HEAD and the landing is its working tree. An implementer therefore cannot choose a convenient base (I).
- *Where it lives.* `git clone --no-checkout <product repo> <Test surface>/fixtures/<demandId>/checkouts/<repo>-base`, then `git -C … checkout --detach <base>`. Same for `<repo>-landing` when the landing is committed. Test first writes `fixtures/<demandId>/checkouts/.gitignore` containing `*`, so the workspace repository ignores the clones (the support `.gitignore` block ignores only local settings: R `src/workspace/managed-integration/wakeflow-support-gitignore-body-authority.ts:55-62`). A local clone hard-links or copies objects and only reads the source [S3]. Rejected alternatives: `--shared` (git warns the clone can be corrupted when the source prunes [S3]); `git worktree add`, which creates `$GIT_DIR/worktrees/<name>` inside the product repository [S4] and adds an entry to the `git worktree list` that pod registration reports (R `launch-instructions.ts:97-98`); subagent `isolation: worktree`, which branches from the default branch or HEAD and never from a chosen commit [S5][S6].
- *Who creates and removes it.* Test. It keeps the checkouts until its import has landed, rebuilds them on `fresh-per-attempt`, and at its next delivery deletes the checkouts of Demands that are no longer active (it reads `wakeflow_status`). The inventory notes disk use. Wakeflow does nothing.
- *What today allows.* The write guard denies only managed paths, and only for the edit tools; Bash is never seen (R `wakeflow-hook-write-guard.ts:31,56-64`). Test's cwd is the Test surface (R `src/workspace/window-runtime/wakeflow-window-launch-intent.ts:127-133`). It has the workspace root as an added directory (R `launch-instructions.ts:40`), and in worktree pods the product worktrees too (R `:44-47`; `launch-intent.ts:150-160`; `src/capabilities/delivery/service.ts:323-350`). So the source repositories are readable in both kinds of pod. One sentence goes into the core Test skill: cloning a product repository reads it and is not a write under it.
- *The product window is quiet meanwhile.* Once a test target exists, no implementation package is admitted (R `tasking/decide.ts:456-466`). A local clone "can race with concurrent modification" of the source [S3]; this rule keeps that window closed (I).

**"The same inputs"** means the same input bytes (the input file digests are recorded before the first run), the same invocation and environment, both sides run in the same session, interleaved per input, and each side's dependencies from its own lockfile (a changed lockfile is a legitimate difference). For several repositories: all bases against all landings, never mixed.

**Procedure**: check the commits, then build the checkouts, then prepare them per the page's environment, then run A/A (base twice: a difference left after normalisation is a harness-defect naming the uncovered noise, and the step stops there), then run base and landing on every input and keep both raw outputs, then normalise and diff, then map each difference to an allowed one or to "unexplained", then apply the rule. An unexplained difference is a fail, classed product-defect (the A/A has already ruled out noise).
**Evidence**: the skill line, the commits, input digests, the A/A result, raw outputs of both sides, the normalised diff, the mapping, counts.
**The user confirms in advance, on the page**: the input set (or the attachment it lives in, or generator, seed and count), the allowed and required differences, and the classes of noise ignored. Not the commits (facts) and not the commands (facts from the code). Long input sets go into a package attachment, which is frozen with a digest at publication and selectable as authority (study 1a: at most 16 attachments).

### 2.3 Measured check (`wakeflow-measured-check`)

**The step must say**: the metric and its unit; the command for one run; warm-up runs W; measured runs N per side; the statistic (median); a spread limit (for example max/min ≤ 1.5) beyond which the step is `cannot-conclude`, class `flaky`; and the rule, either absolute (median ≤ X) or relative to the base (median of the landing ≤ k × median of the base, which uses 2.2's base checkout).
**Procedure**: record machine facts (CPU count, load average before and after); W warm-ups; then N runs alternating base and landing; record every run; compute; apply the rule once. A failing set is never replaced by a rerun: a second flaky verdict on the same step is already refused (R `result-review/decide.ts:586-590`). The A/A for this form is the base's own spread. hyperfine may be used if present (warm-ups, a fixed number of runs, JSON export, the first command as reference [S7]); it is not installed unless the page allows installing. Performance work is scored against the unchanged code in published benchmarks [S8].
**Evidence**: every run (CSV or JSON), the statistic, the rule applied, machine facts. **The user confirms**: metric, rule, N and spread limit.

### 2.4 Property check (defer)

What it would contain: the property sentence, the input domain, a generator (the repository's own library if it has one, otherwise a Test-owned harness under `harnesses/`), seed, count; evidence of seed, count, generator digest and the smallest counterexample [S1]. Recommendation: ship it when a Demand asks for it. It needs a generator library or a hand-written generator. "The optimised code equals the naive one" is already covered by a differential with generated inputs.

## 3. The environment

| Concern | Who | Where it is written |
| --- | --- | --- |
| Prepare and install | Test, in its own checkouts only, never in the product window's | On the page: install command, network yes or no, untracked inputs (env files) and where they come from. The forms carry the procedure. |
| Reset between attempts | Existing `setupPolicy`; the forms rebuild checkouts on `fresh-per-attempt` | On the page: what "fresh" means (R `test-execution-attempt.ts:101-108`) |
| Isolation from the product window | A committed landing gets Test's own clone at the landing commit; for `left-uncommitted`, Test runs read-only in the product checkout | Form procedure plus the page |
| Exclusive resources | Unchanged: a serial resource across pods, named in the setup | T `planning-and-delivery.md:88-90` |

Wakeflow still does not provision, isolate or reset anything (design 9). Clean state per trial is published practice for evaluations [S9]; here Test implements it as a procedure.

**A repository's own verification entry point.** Docs: skills under a directory passed with `--add-dir` load in that session, nested `.claude/skills` below the start directory load on first read [S2], and worktrees fall back to the main checkout's untracked skills [S6].

| Option | Cost | Verdict |
| --- | --- | --- |
| (i) A pointer in the testing decision (`<repo>: .claude/skills/verify/SKILL.md`). Test reads it as a document **at the base revision** (`git show <base>:<path>`), and records a landing that modifies it under risks | 0 code; 2 sentences of text | **Recommended**. Rules must come from the base, never from the change: "If a change can modify the check that judges it, the check is broken" [S1] |
| (ii) The product checkout as `--add-dir` for Test in the primary pod | Launch change in both transports plus Codex; loads the *landing's* editable copy and every skill, agent and command of the repository | No |
| (iii) A copy made by maintenance into the Test surface | Goes stale against the base, copies product content into the workspace repository, needs a refresh cadence | No |

Discrepancy to measure: in worktree pods Test already gets each product worktree as an `--add-dir` (R `launch-instructions.ts:44-47`), and the docs say that loads the worktree's `.claude/skills` [S2]. So the claim "Test never sees a product checkout's skills" probably held in a primary pod only (I). If so, Test sees the *landing's* verify skill in worktree pods, and the form text must say to use the base copy.

## 4. What the user sees and decides

**On the page the user confirms** (the testing decision, at most 12,000 code points per section, plan 12):
- for each `ac-N`, the check: the form, plus the parameters that carry meaning (inputs, allowed and required differences, noise classes; for measured, metric, rule, N and spread limit);
- the environment: whether installing is allowed and who does it, the network, the reset rule, Test's checkout or the product checkout, exclusive resources;
- a repository's verify pointer, when one is used.

**Operational, not on the page**: `maxAttempts`, `stopConditions`, the wording of the object boundary, the commits (facts that Test verifies).

**Written by the Controller and able to contradict the page**: `allowedSkills`, `setupPolicy`, `boundaries.forbidden`, the wording of each step. The walk's install ban came from this class (gate-log 13.338, item 1). One sentence of stage-1 text makes Test's deviation list name these four explicitly. A deviation that changes meaning is classed `needs-decision` and goes the B4 route (R `result-review/decide.ts:630-656`) instead of being run.

**Still missing**: nothing new for the user to confirm. Two residual risks: (1) forms make the testing decision longer, which is why long input sets go to an attachment that the user confirms only by reference (frozen with a digest); (2) a user who does not know to ask for real-environment gets Design's suggestion (stage 1, design 3.2), and no code helps with that.

## 5. The minimum Wakeflow changes

| # | Change | Kind | Size |
| --- | --- | --- | --- |
| 1 | Two form skills as agent-text sources in both artifacts. The differential includes the checkout procedure; the measured form reuses it | Text plus build input | About 110 and 80 lines (the skill budget is 210 lines / 12.5 KiB, description ≤1,024 characters: R `tests/artifacts/agent-text-honesty.test.ts:68-73`); the artifact build, manifest and honesty test must cover a source directory other than `skills/` (I) |
| 2 | Publish the forms into the Test surface through the Claude host's maintenance contribution, like the helpers (P3); Codex gets a register entry until its discovery is measured | Runtime, host layer | About 150-250 lines plus component tests; no managed-text history (the files are not managed text blocks) |
| 3 | Core text: Test `SKILL.md` and `test-execution.md` (load the allowed skills before step 1; a missing one is `environment`; the skill line in evidence; cloning is a read; a verify skill is read at base), about 15 lines. Controller planning (forms in `allowedSkills`, the rule in `then`, base and landing commits in context, `setupPolicy` from the page's reset rule), about 8. Design reference (the differential check-line shape, inputs as an attachment, reading the inventory's skills section), about 12. Test inventory skills section, about 3 | Text | About 40 lines; the reference cap is 470 lines and the review reference is at 462 (R `agent-text-honesty.test.ts:74-80`), so put the Controller sentences in the planning reference |
| 4 | Optional: `wf metrics demands` counts steps per form from the evidence header | Tooling | About 40 lines |

With P1 instead of P3, item 2 disappears and item 1 lands in `skills/`.

**Deliberately not built**: changing admission for an earlier contract (C1); a per-criterion runner (C2); a delivery to Test before work (C3); step-record members (C4); a Wakeflow-derived base revision; an existence check for `allowedSkills`; provisioning or resetting by Wakeflow; an added directory or maintenance copy for repository skills; a property form; a performance framework; installing generator libraries; extending the write guard to keep product windows out of the Test surface (design 9 waits for a real overreach; the digest drift of P3 already gives evidence of tampering).

**Verification.** Tier 1 for items 1, 3 and 4 (artifact tests, smoke). Component tests for item 2's publisher (create, replace, drift report). Then one walk in a disposable `WakeflowTestWorkspace*`, rows below; V1 runs on both transports, the rest on one.

| Row | What is shown |
| --- | --- |
| V1 | The Test window lists both forms; Design, Controller and product windows do not (tmux and desktop) |
| V2 | Design writes check lines with a form after reading the inventory; no section is cut; the user confirms |
| V3 | The contract names the forms in `allowedSkills` and carries base and landing commits; Test's deviation list covers the four members |
| V4 | Differential on the happy path: base clone, clean A/A, one required difference, one normalised timestamp, pass; the evidence names the skill and its digest; the product's `git status` and `git worktree list` are unchanged |
| V5 | Planted noise the normaliser misses: the A/A catches it, harness-defect, B4 replacement, pass |
| V6 | Planted regression outside every listed step: the differential fails, product-defect |
| V7 | Measured, alternating base and landing, N=7, relative rule; a run on a loaded machine is `cannot-conclude`/flaky and is not rerun until it passes |
| V8 | Install allowed in Test's checkout; `fresh-per-attempt` rebuilds it; the product checkout is untouched |
| V9 | The landing edits the repository's verify skill: Test follows the base copy and records the edit under risks |
| V10 | Measure whether a product worktree's `.claude/skills` is visible to Test in a worktree pod (section 3 discrepancy) |

## 6. Ruling list for the owner

1. **Where the forms live**: published by maintenance into the Test surface (P3, only Test sees them, about 200 lines), or plugin skills visible to every window (P1, no code). *Recommend P3.*
2. **Which forms ship in stage 2**: differential and measured now, property when a Demand needs it. *Recommend so.*
3. **The old revision**: Test's own local clone at the base commit, under an ignored `fixtures/` directory, created and removed by Test, with the base named by the Controller and checked by Test. *Recommend so*, over `git worktree add` or relying on the implementer's baseline.
4. **Installs**: allowed only in Test's own checkouts and only when the confirmed page says so; never in the product checkout. *Recommend so.*
5. **A repository's own verify skill**: a pointer in the testing decision, read at the base revision, rather than an added directory at launch or a copy. *Recommend the pointer.*
6. **The pass rule stays in the contract**: allowed and required differences, measured rules, N and spread limits are on the confirmed page; a form never decides passing. *Recommend yes.*
7. **The four earlier candidates**: C1, C2 and C4 stay deferred with their ruled triggers; C3 is replaced by the A/A preflight inside the forms. *Recommend so.*
8. **Naming the skill in evidence**: a header line now, a step-record member only when metrics need one. *Recommend so.*

## Sources

- [S1] Claude Code team, "How the Claude Code team thinks about verification" (fetched): verify skills in `.claude/skills` near the code, end-to-end first, differential with old as oracle / same inputs / normalisation / approved list, property testing, rules read from the base branch, separate grader, commit stamps incl. "none" — https://claude.dev/blog/how-the-claude-code-team-thinks-about-verification/
- [S2] Claude Code docs, Skills (fetched): locations incl. `--add-dir` and lazy nested discovery, plugin namespacing, listing budget 1% of context — https://code.claude.com/docs/en/skills
- [S3] git-clone (fetched): `--local` hard-links objects, `--shared` warning, race with concurrent source changes — https://git-scm.com/docs/git-clone
- [S4] git-worktree (fetched): admin files in `$GIT_DIR/worktrees/<name>`, `--detach`, prune/remove/lock — https://git-scm.com/docs/git-worktree
- [S5] Claude Code docs, Subagents (fetched): `skills` preloads, `isolation: worktree`, fresh context — https://code.claude.com/docs/en/sub-agents
- [S6] Claude Code docs, Worktrees (fetched): base is default branch or `head` only, no commit; read-through of untracked skills; isolation checks — https://code.claude.com/docs/en/worktrees
- [S7] hyperfine README (fetched): warm-ups, runs, outlier detection, JSON export, first command is reference — https://github.com/sharkdp/hyperfine
- [S8] SWE-Perf / SWE-fficiency (abstracts, via the earlier study S15) — https://arxiv.org/abs/2507.12415 ; https://arxiv.org/abs/2511.06090
- [S9] Anthropic, Demystifying evals for AI agents (fetched in the earlier study, S4): clean environment per trial — https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents
- Also relevant, from the earlier study: Anthropic harness design (separate skeptical evaluator, sprint contract agreed before work) — https://www.anthropic.com/engineering/harness-design-long-running-apps ; Claude blog, verification loops with skills (fetched: `/verify` confirms end-to-end; skills in `.claude/skills`) — https://claude.com/resources/articles/building-verification-loops-in-claude-code-with-skills
