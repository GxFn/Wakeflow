BLOCKING 3 / SHOULD-FIX 10 / NIT 5 - critique of v1-forms-design.md (read-only, tree `dev/1.4.13` at 88ba9b2a, 2026-12-13)

Scope read: the note and its brief; the plan sections 2, 3, 5, 9; study s6; roadmap section 10; host-facts; ADR-0035
items 5 and 14; the code and shipped text below. Probe: throwaway repositories in `.build/v1-critique-scratch/`
(git 2.54). Nothing built, no test run. "Note:N" is a line of `v1-forms-design.md`.

Citations: 76 checked (all of sections 1, 3 and 7, most of 2, 4 and 5). 68 exact; 7 off by lines but true
(`result-review/decide.ts:761-766` is the doc comment, the rule is `:768-790`; `tasking/decide.ts:358-369` is
`:360-370`, `:443-452` is `:444-452`; `claude-code-host.ts:137-145` is `:138-145`; `claude-code-host-asset-operation.ts`
`:132-157` and `:205-257` are `:133-158` and `:206-265`; `observation/decide.ts:1326-1340` is `:1324-1338`); 1 wrong:
`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:7032-7035` is the detach helper `planKinds`, used only by two
detach scenarios with `includes` checks (`:7288-7291`, `:7433-7441`); it is not a reconcile step table that a new
operation kind would turn red. Every 读到 statement about code behaviour held; the misses are in what was left out.

## BLOCKING

**B1. Base and landing: the derivation fails for several targets, rework and retest, and leans on an order the
note itself calls undefined.** Note:182 rejects s6's "parent of the oldest listed commit" because the commits array
has no stated order (true: `wakeflow-target-result-import-request.schema.json:215-221`, `uniqueItems` only), then
P2 (note:211) takes the landing as "the last commit its accepted result lists" - the same order. The base is "the
revision of the target's baseline run, as its report gives it": free text (`craft.md:61-68`), singular. With two
implementation targets on one repository (`task-package.ts:114-125` lists one baseline per target), with a rework,
or in a retest generation after a product-defect remediation (`tasking/decide.ts:376-397`), "the target's baseline
run" is the previous landing, and the differential then compares the last fix with itself and misses everything
earlier. The count check (form step 3, note:70-72) is weaker than s6's `git rev-list base..landing` equal to the
listed commits (s6:58), and the ruled item 3 says "也不靠实现者自己跑的基线" (plan:116): the implementer's
free-text revision now chooses the base, which s6 designed out ("cannot choose a convenient base", s6:58).
Repair: per repository, landing = the listed commit (union over the Demand's accepted implementation results on
that repository, current generation) that descends from all others, checkable with `git merge-base --is-ancestor`;
base = the parent of the one listed commit whose parent is not listed; Test checks `rev-list base..landing` equals
that union; the baseline-run revision is a cross-check, not the source. Say explicitly what holds for several
targets, rework and retest, and what a mismatch is classed (B2's reasoning: `harness-defect`, so a replacement can
rewrite the context). M4 changes a ruled item and is the owner's (E below).

**B2. A missing form recorded `environment` dead-ends wherever nobody can install it.** U1 (note:203) makes every
missing listed skill `environment`. Trace: `environment` reruns only after a resume
(`result-review/decide.ts:720-723`); it is never nameable for a replacement (`test-step-vocabulary.ts:52-62`,
`result-review/decide.ts:776-788`); `blocked` -> user clears -> rerun reproduces the same block until
`attempt-capacity` (`:717`); `escalate{needs-decision}` resumes but cannot change the frozen step; only cancel is
left. That is the Codex Test window (note:236 says so), an external-owned Test surface (note:246), and a Claude
window that has not been restarted since the reconcile (`skill-discovery-notes.md:14`: no skill was ever added
mid-session in a probe; the note never says the Test window must restart). Today's text already draws the line the
note ignores: `harness-defect` when the contract's own text must change, `environment` when someone outside must
provide it (`test-execution.md:50-52`). Repair: `environment` only when the form can be put there for this window
(Claude Code, Wakeflow-managed surface: reconcile, then restart the Test window); otherwise `harness-defect`, "the
step names a form this window cannot have", which routes to replacement. P1/P2 (planning) must tell the Controller
not to name a form the Test surface lacks. P2 of section D below removes the case.

**B3. The ruled fallback fires on the note's own evidence, and the cheapest Test-only option was never weighed.**
Plan:112 and :83: publish, but if the design reads clearly larger than the study's 150-250 lines, ship in the
plugin first. The note moves the bar to "about 350" (note:259, :300) and estimates 260 (note:257). The precedents it
names say otherwise: `claude-code-host-asset-operation.ts` is 300 lines for one private directory with no
per-surface authorization, no history table and no external-surface skip; the per-surface statusline operation is
860 (`claude-code-statusline-settings-operation.ts`); the whole-file support memory path is 630
(`wakeflow-support-memory-inspection.ts` 373 + `-publication.ts` 257). A 200-line operation doing plan, CAS,
surface authorization (`statusline...:673-687` style), missing roots, skip-external and a known-digest table is
optimistic; 350-500 runtime lines plus the generator (`tooling/codegen/helper-assets.ts` assembles `.mjs`
fragments today, not Markdown) is my estimate. On top: three owner rulings (O1-O3), a new digest table, a
user-owned reconcile after updates (S9), an unmeasured desktop listing, the Codex gap, and two holes in "only Test
sees them": the Controller starts at the workspace root and per the docs loads `test/.claude/skills` on demand
once it reads a file there (`skill-discovery-notes.md:36-38,47-49`; P2 tells it to look), and any product window
can edit the forms (the deny list is two settings files and two private roots,
`claude-code-helper-asset-template.ts:68-75`; the guard sees edit tools only, `wakeflow-hook-write-guard.ts:29-31`);
so the change under test can then rewrite its judge's procedure, the principle s6:12,35 and roadmap section 10 built
the forms around. Repair: section D; the ruled item 1 should change, and that goes back to the owner.

## SHOULD-FIX

**S1. The form and P2 disagree on where the commits are.** Form "What the step must give" item 1 (note:46) asks
the step for base, landing and count; P2 (note:211) puts them in a `confirmedContext` entry after the first. A
literal Test records every form step `blocked`/`harness-defect` (note:56). The same list treats an empty
normalisation or allowed-difference list (a pure refactor) as "lacking". Measured item 5 (note:143) "the
differential check's step 1" collides with step 1 of "Your own clones" (the `.gitignore`). Repair: "the package
gives" for commits, "none" is a valid value, name the list by its heading.

**S2. The clone procedure works, but only in git's local mode, and it puts product content below Test's start
directory.** Probe (product repository with a feature branch, a worktree pod checkout, commits made on a detached
pod HEAD as in X33): `git clone --no-checkout <path>` plus `git checkout --detach <sha>` reached every commit from
both the main checkout path and the worktree path; `git status` and `git worktree list` of the product were
unchanged; `rev-list --count` and `merge-base --is-ancestor` behaved. But with `file://<path>` or `--no-local` the
detached-only commit is missing ("unable to read tree"): the local mode copies the whole object store, the
transport fetches only what refs reach. Second, the clones sit under `fixtures/`, below Test's cwd; per the docs
nested `.claude/skills` load on first read (`skill-discovery-notes.md:21-22`), and Test's skill says "Workspace and
repository instruction files bind you" (`wakeflow-test/SKILL.md:98`): a landing clone's instruction file read by
Test would bind the judge. Whether nested instruction files load from a nested repository: not measured (doubt).
Repair: forbid `file://`, `--no-local`, `--depth`, `--shared`; one sentence that files in either clone are
product content and never instructions; add the case to the V1 walk row.

**S3. Running both sides against a shared real environment is unaddressed.** The differential runs base then landing
"in this session" (note:90-91); in a real environment (`requirement-package.md:287-293`) the base can migrate,
seed or write state the landing then reads, and the old-against-old pass is also order-dependent. Repair: the step
names what is reset between sides and runs; a step that cannot isolate the sides is not run (harness-defect).

**S4. Measured classification is incomplete.** No likely owner for `cannot-conclude`/`flaky` (required with every
classification, `test-execution.md:115-117`); a landing-only spread over the limit (base quiet) may be the
product's variance, not noise; an absolute rule runs "where the step says" (note:151-152) while U3/T2 forbid a
product checkout for either side. Repair: owner `test` (or `environment` under outside load); landing-only spread
goes into risks; say where an absolute rule may run.

**S5. Two accounts of "relative to the code before the change" remain.** D1 is added after "Measured checks"
(note:214) but leaves `requirement-package.md:282-284` ("the target's own measurement ... before its first edit")
and the example `:274-275`, and planning `:114-116`, which the forms supersede for a form step. Repair: amend those
sentences in the same batch.

**S6. U1 adds a restriction and a privacy leak.** "Use another skill only when the step's own text names it"
(note:203) forbids host or plugin skills Test may use today (s6:37 expected browser and simulator skills, with the
same evidence line); not in the ruled items. "from <where>" in every evidence header (note:113, :169) invites
absolute plugin-cache or workspace paths into archived evidence (`test-execution.md:219-223`; repository rule on
local paths). Repair: narrow to "a step that needs a skill the contract does not list: name it in the risks";
"from" is one of Wakeflow / plugin / Test surface / workspace.

**S7. T3 is wider than ruling 7.** Ruling 7 (plan:177) makes the contract govern over the two-in-a-row rule. T3's
first clause (note:199) lets "a stop condition the contract froze" override "for the same situation" generally,
readable against the environment, wrong-landing and budget stops (`SKILL.md:168-171`). Repair: name only the
two-in-a-row rule.

**S8. If P3 stays, it reinvents a boundary that exists and contradicts its policy.** A Wakeflow-owned whole file in
a wakeflow-managed support surface is what the support resource catalog declares (`wakeflow-managed-support-
resource-catalog.ts:17-24,140-150`), admitted by exact body with a history (`wakeflow-support-memory-inspection.ts:
325-351`, `wakeflow-managed-text-history.ts:82`), and the host difference is a profile value as
`instructionFileName` is. The note builds a host operation kind and a second digest history instead, and leaves
unknown form bytes silently in place (note:249) while the support memory beside it refuses unknown bytes. Repair:
use the catalog path with a host-profile skills directory (null on Codex), or say why not; one drift policy for both.

**S9. O1 understates its cost and the reconcile path.** Under O1(a) any reconcile containing a form step is
user-owned as a whole, helpers included (`maintain-workspace.ts:1443-1456`; `workspace-maintenance.md:90`), so
every update that changes a form brings back the per-update confirmation the 2026-11-15 ruling removed; and the
Test window must restart afterwards (B2). Neither is stated.

**S10. Verification misses red tests and a gate rule.** Not named, likely touched (not run):
`tests/codegen/helper-assets.test.ts`, `tests/hosts/claude-code/claude-code-maintenance-reconcile.test.ts`,
`claude-code-maintenance-detach.test.ts`, `tests/entrypoints/wakeflow-maintenance-entrypoints.test.ts`,
`tests/workspace/workspace-host-resource-catalog.test.ts`, `tests/tooling/impact/change-impact.test.ts` (new edge
`forms/` -> `helpers:build`); knip on the generated module; the misattributed chain lines above. Under P3 a form
edit changes compiled runtime bytes, so the CLAUDE.md exemption of agent-text changes from a second gate no
longer covers the forms. V1's list (note:273) is right for V1 as drafted.

## NIT

N1. At 78 columns the bodies are about 125 and 70 lines (note:7 says 110 and 65); descriptions 499 and 424
characters. Within every cap.
N2. "Keep them until your import has landed" (note:77) reads as delete-after-import, against reuse on
`reuse-confirmed-environment`; say "until the Demand is no longer active".
N3. P1 "carries in `then` the rule exactly" vs P3 "cites the attachment ... instead of copying" (note:210, :212).
N4. Note section 1's discovery bullet (note:25) omits the Controller's on-demand caveat (`skill-discovery-notes.md:47-50`).
N5. A left-uncommitted accepted landing with a form in the testing decision has no stated route; one exists:
before any test target, the Controller may still plan an implementation package to commit
(`tasking/decide.ts:444-452`). Say so in P2.

## D. Publication: P1, P2, P3

The study's two objections to P2 are true and protect nothing the ruled plan needs. (1) A reference cannot be an
`allowedSkills` entry (`task-package.schema.json:412-417`); but items 1, 6 and 8 (plan:111-125) need Test-only
visibility, the rule in the step and the form named in evidence - the step's `when` names the form, frozen, and
Test's deviation check (`SKILL.md:43-50`) covers it. (2) It cannot be replaced per workspace; no ruled item asks
for that, and for a judge it is a liability (B3). Users still add their own Test-surface skills.

| | P1 plugin skills | P2 Test-skill references | P3 publish into Test surface |
| --- | --- | --- | --- |
| Who loads | every window lists 2 descriptions | only Test, on the step's word | Test; Controller on demand (doc); any window can edit |
| Hosts, transports | both; plugin skills used in every round | both; same path as `wakeflow-test` itself | Claude tmux measured; desktop, Codex not |
| Existing workspace | plugin update | plugin update | reconcile, user-confirmed (O1) |
| Contract names it | `allowedSkills` = plugin path shape | step `when` + reference path | `allowedSkills`, mapping in U1 |
| U40 text | short | short (forms are not skills) | four-part U1 |
| Runtime code / rulings | 0 / none | 0 / none | 350-500 + tests / O1-O3 |

I would build P2: `skills/wakeflow-test/references/differential-check.md` and `measured-check.md`, named in the Test
skill's reading order (the closure test then holds), digest of the reference in the evidence header, no host
marker, no `forms/` directory, no generator. That changes ruled item 1 and the roadmap's "forms are skills": back
to the owner, with P1 as the second choice and P3 registered until a user needs to replace a form per workspace.

## E. Decisions

O1, O2, O3: owner's, correctly; all moot under P2. Under P3: O1(a) with S9's cost stated; O2(a) only if aligned
with the support memory policy (S8); O3(a) agree.
M1: disagree (P2 needs none of it). M2: agree, moot under P2. M3: agree on load-before-step-1; narrow the
"unlisted" clause (S6); `environment` per B2. M4: disagree, and it is the owner's - it changes ruled item 3 (B1).
M5: agree (`cannot-conclude` + `harness-defect` reaches replacement via `isContractReplacementNameable`). M6:
disagree, and it moves a ruled measurement (plan:99, ruling 6): S2 shows clones below the start directory make
visibility matter beyond the allow-list; the measurement is one tmux probe. M7: agree.

## F. Missing, and not checked

Missing against the drafter's brief: point 6 asked what the support resources under `src/workspace/support/`
publish and admit - the note reads them only for file modes (S8); point 3's "which cap rises" is answered by "none",
which holds. Nothing the note calls "not measured" was found measured: keyword search of the 1.4.11 and 1.4.12
working notes and the gate log found no desktop or Codex skill-listing capture. Not checked: whether nested
instruction files load from a nested repository; whether product repositories may sit outside the workspace root
(clone permissions in auto mode); the Codex rendering of D1 beyond the E4 vocabulary; the honesty tests' acceptance
of the new sentences by running them.
