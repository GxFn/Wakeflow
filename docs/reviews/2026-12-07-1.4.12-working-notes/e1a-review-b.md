MUST-FIX 0 / SHOULD-FIX 4 / NIT 5
# 1.4.12 E1a part B - independent review (items 4-11, 14)
Reviewed against the lane tree (copied without `.git` into a scratch copy), the patch and the dev tree at `a00ccc7e`.
Line numbers are lane-tree lines unless marked "dev". Reviewer: Opus, effort xhigh; I did not write this batch.

## Findings

**S1 (should-fix) - the clear-chain branch of item 4 is reached by no test.**
`src/capabilities/result-review/service.ts:1004-1031`. Break: `clearChainBackTo` always returns `[to]`; the
completion, import, review-and-inspection and producibility files (23 tests) still pass. Reachable: a `/clear`
between import and decision, then the judgment's `cleared` -> `adopt-session` step, binds a session that starts with
source `clear` in the same host process. Smallest change, level 1: export a pure selector (or `clearChainBackTo`),
write through `writeObservedHookRecord` for `claude-code` L's end (reason `clear`, process P), S's start (source
`clear`, P) and a third session started without `clear`; assert S and L are read and the third is not (~60 lines).
Level 2 needs a Claude-host review fixture (150+ lines): today's writes Codex records
(`tests/governance/review/controller-implementation-review-decision-service.fixture.ts:255-274`), and the observed
fixture refuses the start-source and host-process keys on Codex.

**S2 (should-fix) - item 4 makes accept unreachable when the landing session ended without a turn end.**
`service.ts:1004-1008` with `src/capabilities/result-review/decide.ts:276-295`. Case: after the import, L ends with
no Stop (turn interrupted, or window closed), then the window is relaunched or adopted. Only `[L]` is read,
completion stays `pending` forever, and only rework, blocked or escalate remain. Before E1a the new session's first
Stop stood in - wrong, but accept stayed reachable. `review-and-completion.md:56-60` ("read the unit again after the
window goes idle") then sends the Controller to wait for nothing. The stored event is `stop | turn-complete`, so L's
own end cannot be cited without a schema change. Smallest change, pick one: register the gap with a batch and add one
sentence there (rework or escalate when the landing session is over); or read the bound session only when L has a
session-end record at or after `reportedAt` (no new member; L's end proves its turn is over).

**S3 (should-fix) - the fallback without a landing record still lets a replacement session's Stop stand in.**
`service.ts:1002`. The handback says such a Stop "never stands in"; that holds only on the landing branch. `absent`
is reachable on Claude Code: the import is admitted from `host-effect-indeterminate` (`service.ts:434-439`), whose
outcome names no hook record (`agent-declaration`, `src/capabilities/delivery/decide.ts:157`); a replace between
import and decision then reads the new session through `windowRecords`. Smallest change: read the bound session only
when its `bindingId` equals the delivery's (`currentDelivery.bindingId`, set at
`src/governance/demand/model/demand-aggregate-state-delivery.ts:68`), else no records. That widens S2's case to the
fallback, so rule S2 and S3 together; or narrow the claim and register it.

**S4 (should-fix) - item 8's worst-case terms are not pinned.**
`src/governance/delivery/delivery-prompt-capacity.ts:79,103`. Against `test-prompt-capacity.test.ts`: dropping the
UTF-16 doubling of `AUTHORED_MAXIMUM` passes; `runOnlyStepIds: null` (the "run only" line unmeasured) passes; only
`FRAME_ALLOWANCE = 0` fails. The test reads the size back from the measure and prepares a first attempt (no run-only
line); the allowance's unused ~6,100 characters (8,192 minus the 2,047 frame) hide a 4,096-character error. Smallest
change: a level-0 test of `testPackagePromptCapacityBlockers` on a small package against an independently summed
figure (every step in "run only", the longer setup directive, attempt = `maxAttempts`, plus 8,202 plus 8,192).

**N1 (nit) - item 6's unknown-anchor half is untested.** `decide.ts:477-487`: on a `completed` accept an unknown
anchor is a new refusal too. Break: filter out `unknown-anchor` blockers; `record-refusals`, `decide`,
`evidence-citation` and `anchor-results` (23 tests) pass. One assertion in `record-refusals.test.ts`.

**N2 (nit) - item 11's real-path and enclosure re-check is untested.** `src/entrypoints/wakeflow-hook-workspaces.ts:
406-411`. Break: drop both; the observer, write-guard, producibility and caller-role-gate files (46 tests) pass.
Disposable roots are already real paths, so only a symlinked ledger reaches it: one case with a ledger symlink that
resolves to the workspace's parent (~15 lines).

**N3 (nit) - item 7 changes archives older than commit records.** Import-time recording began 2026-11-17 (`git log
-S AUTO_COMMIT_EVIDENCE_MAXIMUM`: `77161ba9`); the old silence was for older archives (old test title: "quiet for an
archive older than commit records"). After deployment each such archive with reported commits gains
`commits-unobserved` on its rewritten page, and `wf metrics` C4 mixes them with real failures. The marker comment at
`src/governance/observation/demand-archive-page.ts:72-75` (only the marker line differs, except L09 C1) is no longer
true: correct it and name the consequence in the gate log.

**N4 (nit) - item 10 leaves the character count null for an unpaired surrogate.**
`src/entrypoints/wakeflow-hook-observer.ts:268-277`. H35's direction computes the three separately;
`countPromptCharacters` does not throw (`src/kernel/prompt-digest.ts:23-26,38-40`), and the count is what
`landingCharacters` reports when landing is shown by identity (`src/capabilities/delivery/service.ts:1556-1564`).
Move it out of the `try` and change the pinned `null` in `wakeflow-hook-observer-prompt-facts.test.ts`.

**N5 (nit) - orphaned doc comment.** `service.ts:961-965` is `observeTargetSessionPrompts`'s comment, left above
`landingRecordOf`; the function at `service.ts:1033` now has none.

## Per item

**4.** Read: L, from the outcome's hook record (`landingRecordOf`, 966-988); when the bound session is another, the
clear chain from it back to L (`clearedSessionChainOf`, at most 8 links, sliced at L); an incomplete or unreadable
start/end read, or L off the chain, gives `[L]`. The first `stop`/`turn-complete` at or after `reportedAt`, by
`recordedAt` over all sessions read, confirms. No wrong Stop gets in on the landing branch: one before the landing
predates `reportedAt`, sessions before L are sliced off, a replace is not linked. A cleared successor's Stop counts,
which is sound (a `/clear` needs the earlier turn over). The observer writes Stop only for bound sessions, so Stops
on L were written while bound; the producibility rows (completion bound; chain start/end on Claude in any state)
match. `completion-after-replace` 2/2 (11.8 s); reading `[bound]` instead fails both. Gaps: S1-S3.

**5.** The settle runs after the append with only the shared operation scope held, then takes `evidence-publication`
per record (900-932); the evidence tool's apply and recover take the same two in the same order; maintenance takes its
gate and exclusive scope first and never holds `evidence-publication` while waiting: no inversion.
`recordManagedCommitEvidence` takes no lock and `withKernelFileLock` is not re-entrant (ADR-0033 decision 3): no
re-entry. Wait: up to 8 x 2,000 ms before the callback prompt is materialized; a timeout is caught, that commit shows
unverified, the loop goes on. The spy pins "recorded under this lock" (exclusion is the kernel's tested property).
Breaks caught: another lock name (`[false,false]`), `break` after a failure (`[true]`).

**6.** Admission only: `acceptGroundingBlockers` (477-487) via `deriveImplementationDecisionBlockers` (509), called
only by `decideImplementation` (`service.ts:2005-2013`). Replay is `replayDecision` (`service.ts:2117-2118`) and the
append protocol replays before `decide` (`src/governance/demand/demand-append.ts:310-323`); the stored parse checks
`anchorEvidence` only against type and outcome (`src/governance/review/controller-implementation-review-decision.ts:
401-409`), so a stored dangling id replays. Only accept carries `anchorEvidence` (same lines); report refs are checked
at import (`decide.ts:142-170`). Break: unknown evidence filtered out fails the D2 test (unknown anchor: N1).

**7.** Readers: `demand-attention-text.ts` (wording true with no records), `wf metrics`
(`tooling/metrics/archive-design-test.ts:184-185,443-474`), the archive page via the judgment; no shipped text or
scenario pins the silence; nothing compares the removed constant (`copied-constants.test.ts` checks the review slice
only). `demand-judgment`, `-records`, `demand-archive-page`, `demand-attention-text`, `archive-design-test` and
`archive-metrics.load` (lab judgment experiment, 86 s alone) pass; silence restored fails Kind 5. Old archives: N3.

**8.** Test prompt parts (`delivery/prompt.ts`, sources `delivery/service.ts:1094-1131`). Same functions, worst case:
context line, first four `forbidden`, the test section (question, object boundary, attempt `max of max`, "run only"
with every step, longer setup directive, unabridged steps, allowed skills, stop conditions). Schema maximum doubled:
goal, focus, boundary. Allowance: header, labels in either language (test lines are English-only), reading lines (at
most 18 requirement documents, no sections for tests), worktrees, identity, return, record, "N more". Null for tests:
rework, remediation; no anchors or escalation answer. Package lines count UTF-16 `.length`, the cap's unit
(`prompt.ts:489-491`). Last check in `buildTestPackage` (`src/capabilities/tasking/service.ts:544-547`), after
`createTaskPackage` and every blocker; replay is `planned`. 3.3 s alone (13.5 s in the handback), budget 90 s. An
upper bound except the stated residual (frame beyond 8,192).

**9.** The public reason is `first.split(":")[0]` (`src/kernel/error.ts:269`); `first` is unchanged in both functions
and lineage keeps its code, so every existing reason stands. `lineage-continuation-*:<targetTaskId>` (~77) and
`acceptance-items:<req>:<n>` (~67) match the detail pattern. At the cap, with eight or more anchor blockers the last
1+S shown before (S = merged supplements) give way to the counts. Pure tests are fine (pure functions, shared
`failWithBlockers`); breaks (count first, one lineage id) fail 4 tests. The chain reads the count by `includes`
(`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:3344-3346`) and passed 32/32 in the lane receipt.

**10.** With an unpaired surrogate: permit ids recorded, digest null, count null (N4). `computePromptDigest` is
unchanged; the T0a property test and producibility pass, so the approved "ill-formed" difference still rests on the
throw. A catch returning no ids fails the H35 test.

**11.** `configuredLedgerRoot` is null for an empty or enclosing root; `workspaceMatches` compares the ledger's real
path and re-checks enclosure; a subject under both workspace and ledger matches by root first. A ledger shared by
siblings (default `../wakeflow-ledger`) matches both: start/end fan out to both, prompt and Stop only to the workspace
binding the session, so neither lands in the wrong workspace (today's class for shared repositories). `roleAt` needs
a window's execution root equal to the cwd; the ledger is none, so the role stays null (full catalogue, as before)
and the call gate uses the request root: no role gained. The write guard is deny-only with the same
`workspaceDenies`, so it denies the same set (before F14 such a session was unguarded). A never-matching ledger fails
3 tests; the untested branch is N2.

**14.** `review-and-completion.md:128-135` ("names evidence this Demand does not hold, is refused") is now true; "the
target session's own completion record" holds except for a cleared successor; `:56-60` misleads in S2's case. No other
shipped reference, command or tool description is made untrue. `refusals:check` passes (209 reasons); per G22
`delivery-prompt-capacity` gets no line, and the blocker carries size and limit.

## Tentative rulings

- **Item 5 vs R - holds.** Repeating failures are bounded at 8 tries: a pending publication journal and filesystem
  errors (fast), a lock held by a long apply or recover (up to 16 s, the one slow repeat). Nothing makes the rule
  wrong; optionally stop only after a lock timeout (its own `skipped` wording).
- **Item 7, marker at 4 - holds.** No reader compares the number; the formal workspace's v3 pages are rewritten once
  under the new judgment anyway. Fix the comment (N3).
- **Item 8 allowance - accept**, with a test of its terms (S4). **Item 9 - accept.** **Items 12, 13 - no objection.**

## Item 5 against batch R - what changes on the dev tree

1. `src/capabilities/result-review/service.ts:394-397` (dev), the `CommitRecording` comment ("stops at an error, at
   most one", "or after the failed one"): `failed` counts every failed record, `skipped` only commits past the cap.
2. dev `:896-901`: the doc comment gains E1a's sentences (the lock; one failure does not stop the rest).
3. dev `:911-927`: wrap each record in `withWorkspaceLock(root, "evidence-publication", ..., signalOptions(signal))`
   and delete `break;` (`:926`). `skipped: reported.commitOids.length - tried` (`:929-930`) stays right (tried = min(n, 8)).
4. `src/contracts/schemas/entrypoints/wakeflow-target-result-import-result.schema.json:41`: reword ("failed ... it
   stops there", "skipped ... or after a failure"); bounds stay (`commitCount` 0..64, `:593-597`); `schema:build`.
5. `docs/decisions/0034-local-usage-records.md:150`: reword its two clauses; `:146` (counts 0..64) stays.
6. No change: `src/entrypoints/wakeflow-tool-usage-record.ts` (0..64 validation), `tooling/metrics/usage-metrics.ts:119`.
7. `tests/capabilities/result-review/reported-commit-evidence.test.ts:346-347`: expect `recording({ recorded: 2,
   failed: 1 })` and `"recorded=2,failed=1"` (if the two ordinary commits record); merge E1a's lock test here.
8. `tests/entrypoints/wakeflow-tool-usage-record.test.ts:580-581`: the synthetic `failed=1,skipped=2` stays possible
   (10 commits, one failure); the width test (`:712-734`) is unaffected.

## Landing on the dev head (my files)

- `service.ts` (E1b, R, E1a): E1a split `boundSessionOf` out of `windowRecords` where R inserted `CommitRecording`
  (dev 391+), and both rewrote the loop. Keep R's counting and settle shape `{aggregate, outcome}`, apply list items
  1-3, re-check `loadReviewEvidence` and `observeTargetSessionPrompts` against R's hunks (dev 1006, 1069).
  `reported-commit-evidence.test.ts`: both batches added tests.
- `refusal-reference.ts` and `refusals.md` (part A notes): rerun `refusals:build` (dev: 211 reasons), `schema:build`,
  the artifact rebuild (RC-21: the patch excludes `plugins/`), tier 1, the smoke.
- Part A crossover: T0c's expected-failure entries owned by E1a must flip; R's usage `judgment` takes
  `nudges-exhausted` from the vocabulary import (`wakeflow-tool-usage-record.ts:9,234`), width unaffected.

## Review checklist (baseline copy, in order)

- RC-01 no (no schema member or hook-record key in part B; item 3's enum is part A). RC-02-04 no (no inventory,
  request schema, description or part-B text change). RC-05 yes: item 10's permit ids are Wakeflow's own line by
  design (ADR-0027); item 4's Stops are no echo. RC-06, RC-07 no (a lock, not a new path). RC-08-10 no for part B.
- RC-11-15 no (no text edited). RC-16 yes: item 14. RC-17 yes: `copied-constants` keeps its edge; no new by-path
  read. RC-18 yes: the new module passes architecture, knip and the complexity allowlist in the lane receipt. RC-19
  yes: no trailing whitespace in the compiled part-B modules. RC-20 no. RC-21 yes: see landing. RC-22 no.
- RC-26 yes, (a): item 4's reads have rows in the right states; its tests write Stops via `writeObservedHookRecord`
  and the landing via the delivery fixture; item 11's row and test go through the observer; the chain branch has
  neither test nor records (S1). (b)-(e) not triggered. RC-27 no (first review). RC-23-25 no.

## What I ran (scratch copy, Node 26.13.1, one runner at a time, concurrency 1-2)

- Baseline: `completion-after-replace` 2/2; `reported-commit-evidence`, `record-refusals`, `tasking/decide`,
  `demand-judgment`, `copied-constants` 42/42; `test-prompt-capacity`, both observer files, `write-guard`,
  `producibility` 44/44; observation, metrics and prompt files 96/97 (the failure was a plugin `node_modules` missing
  from my copy; `archive-metrics.load` passed alone after copying it); `refusals:check`.
- Breaks, each restored from the lane tree: items 4 (2), 5 (2), 6 (2), 7, 8 (3), 9, 10, 11 (2), results above.
  Lane receipt `run-rXrYag` read: passed, `inputsUnchanged`, scenario chain 32/32 in 622 s.

## Not checked

The gate, smoke, rebuild and tier 1 on the dev head (not allowed); any real-host session (S2's case, a `/clear` +
adopt between import and decision); whether the lane tree changed after `run-rXrYag`; the scenario chain (receipt only).
