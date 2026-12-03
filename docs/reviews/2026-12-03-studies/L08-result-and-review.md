# L08 - An implementation result and its review

Committed state of `dev/1.4.11` at HEAD (no file of this line is in the working-tree diff). Read: target skill and
`craft.md`; controller `SKILL.md` steps 10-12, `review-and-completion.md`, `evidence.md`; `src/capabilities/result-review/`
(service, decide), `src/capabilities/evidence/service.ts`, `src/governance/result/`, `src/governance/review/`,
`src/governance/observation/demand-judgment*.ts` and `demand-attention-text.ts`,
`src/governance/evidence-publication/managed-evidence-commit-recording.ts`, `src/entrypoints/wakeflow-public-mcp-follow-up.ts`,
the append shell (`src/application/command/demand-append-tool.ts`, `src/governance/demand/demand-append.ts`), the
relevant tests, the register (K10, K27, H11, H13, Y22/Y25) and gate-log 13.293/13.294.

## 1. Step table

| # | Actor, tool | Checked (refusal reasons) | Written | `next` afterwards | Shipped text |
|---|---|---|---|---|---|
| 1 | Product window works; baseline run before the first edit, the same run after the last commit | nothing (judgment only) | commits in the assigned checkout | unchanged: `implementation-target-result-import` (target) | target `SKILL.md:107-123`, `craft.md:55-110` |
| 2 | Product window: `wakeflow_import_target_result` (deliveryId, claimDigest, key, report v2) | in this order (`service.ts:955-1012`): `target-phase:<p>` or `supersede-target-phase/-result-mismatch/-exhausted`; `delivery-host`; `fence-mismatch` (earlier generation of the same delivery accepted); `privacy:<rule>`; `envelope-unknown`; `work-type`; `task-package-missing`; six `evidence-*` reasons; `invalid-request/report` (duplicate anchor, anchorEvidence not in locators, completed without every anchor bound, completed against `commitExpectation`); `anchor-result-missing/-unknown:<id>`; `worktree-branch-required`; `commit-unknown:<oid>`; request privacy (root, workspace, home) | `result.target-result-recorded` with callback record, evidence-resolution receipts and `sessionPrompts` (counted from the landing record to import time); after commit: work claim released; settle: up to 8 commit evidence records, callback prompt file | `implementation-result-review` (controller); body carries the callback permit | target `SKILL.md:124-152` |
| 3 | Product window sends the callback through the permit's transport | - | Controller session's `user-prompt-submit` hook record (landing) | - | target `SKILL.md:153-162` |
| 4 | Controller: `wakeflow_inspect_target_result_review` (detail full/summary) | `lifecycle-<x>`, `target-unknown`, `target-phase:<p>` | nothing; returns unit status, `reviewUnitDigest`, `reportedCommits` (<= 50 paths each), `sessionPrompts`, callback status, `targetCompletion` (first stop/turn-complete at or after import, in the window's current binding), `allowedDecisions` | unchanged | controller `SKILL.md:111-118`; `review-and-completion.md:6-66` |
| 5 | Controller's own checks; `wakeflow_record_evidence` (managed-path, observation, link, commit) | `kind-source-mismatch`, `commit-unknown`, `source-*`, `capacity`, `demand-capacity:<n>`, `evidence-lock` (retryable), `evidence-publication-pending`; credential finding always blocks | one evidence record + event, under the `evidence-publication` lock | unchanged (review) | `evidence.md:60-91`; `review-and-completion.md:76-123` |
| 6 | Controller: `wakeflow_record_implementation_review_decision` | `result-unknown`, `target-phase`, `work-type`, `review-unit-stale`, `resumption-*` (missing, unexpected, previous-decision, basis, escalation-event, `awaiting-decision`, user-answer-missing), `controller-authority`; accept: `outcome:<o>`, `anchor-evidence:*` (needs-review only), `target-completion-pending`; rework: `rework-checks:no-failed`, `rework-brake:<n>`; `check-anchors:*`, `delegated-items:*`, `privacy:*`; record schema (accept: checks all passed, aligned, satisfactory; rework: aligned; escalate: mismatch/unresolved; blocked: blockingReasons) | `review.target-result-decided` (+ `lifecycle.demand-escalated` on escalate); accept returns `acceptance` (per anchor conclusion, basis, grounds; attention lines); optional `thenPlan`/`thenComplete` run as separate commits | accept: next planning / `test-task-planning` / completion; rework: `implementation-delivery-planning`; blocked: `implementation-review-blocked` (controller, external condition); escalate: `decision-required` (user) | controller `SKILL.md:120-129`; `review-and-completion.md:125-328`, `442-470` |
| 7 | Rework: `wakeflow_prepare_delivery` builds the rework context | `rework-decision`, `rework-history`, `rework-phase` | envelope with `requiredCorrections` = every check whose outcome is not `passed` | back to step 2 (target) | `craft.md:144-153`; `review-and-completion.md:154-173`, `233-240` |
| 8 | User answers an escalation: `wakeflow_continue_demand` record-decision | option token, awaiting state | `lifecycle.decision-recorded` | review again with `decision-recorded` resumption | `review-and-completion.md:311-328` |
| 9 | Controller: `wakeflow_complete_demand` | route stage, gates (`requirement-coverage`, `work-claims-released`, evidence integrity) | archive, page with one row per criterion (weakest unit), `history.md` | terminal | `review-and-completion.md:330-389` |

## 2. Findings (most severe first)

### DEFECT

**D1 - The import records commit evidence outside the evidence-publication lock (NEW).** READ for the code path, INFER
for the run. `recordReportedCommitEvidence` (`src/capabilities/result-review/service.ts:819-846`) calls
`recordManagedCommitEvidence`, which applies the publication transaction directly
(`src/governance/evidence-publication/managed-evidence-commit-recording.ts:72-80`). The tool wraps both apply and recover in
`withEvidencePublicationLock` (`src/capabilities/evidence/service.ts:546-566`, `625-628`). That lock was added in 13.293
because "a product window records evidence, the Controller reads status, sees `evidence-publication-pending` and runs
recover". The import is now that product window. Sequence in a two-target Demand: window B imports three commits; settle
writes the journal for commit 1. The Controller, busy with target A, reads `wakeflow_status`. Status names
`demand-recovery` → `wakeflow_record_evidence` recover (`src/governance/demand/demand-interruption.ts:208`). Recover gets
the lock, because nobody holds it, and takes over the in-flight record. B's apply then fails, and the failure is swallowed
at `service.ts:840-843` (`return appended`), so commits 2 and 3 show `verified: false` with no reason. That breaks
`evidence.md:77-80` ("A record and a recover never run at the same time"). K10 item 5 registers only the cap and the privacy
reason. Smallest fix: take the `evidence-publication` lock inside `recordManagedCommitEvidence`. Treat a timeout as
"unobserved this time"; settle runs again on replay.

**D2 - An accept of a `completed` result does not check its `anchorEvidence` (NEW).** READ. `decide.ts:478-483` runs
`deriveAnchorEvidenceBlockers` only for `needs-review`. The record (`controller-implementation-review-decision.ts:402-409`)
checks only whether the member is present. Sequence: a completed result is accepted with
`anchorEvidence: [{anchorId: "a1", evidenceIds: ["evidence_<not in this Demand>"]}]`. The accept is recorded, and the
judgment silently drops the unknown id (`demand-judgment.ts:463-466`). `review-and-completion.md:134-135` says such an accept
"is refused". Fix: run the anchor and id checks whenever `anchorEvidence` is given.

### DEAD END

**DE1 - Target completion is read only from the window's current binding (NEW).** READ for the code, INFER for the
sequence; no test reaches a rebind between import and decision. `windowRecords` (`service.ts:348-378`, used at `1174-1179`)
reads the records of `binding.handle.value` since import time. Sequence: the target imports, sends the callback, and its
Stop is recorded in session A. Before the Controller decides, the user types `/clear` in that window (Y22 relinks it to
session S), or the window is relaunched and bound again. `targetCompletion` stays `pending`, and accept is refused
`target-completion-pending` until some turn ends in S. Then a Stop from another session stands in for the target's
completion record. `review-and-completion.md:56-60` only says "read the unit again after the window goes idle". Fix: read
the session that held the binding at import. `observeTargetSessionPrompts` already takes it from the landing record
(`service.ts:897-916`). Alternatively, follow the cleared-session chain. LIVE: see section 4.

### CONTRADICTION

**C1 - A retest cannot leave passed steps unrun (test review; overlaps the test line; NEW).** READ.
`review-and-completion.md:196-198` says the steps that already passed "may stay unrun and are accepted on the previous
generation's baseline". In the code, a retest target's first attempt is `initial` with scope null
(`src/governance/testing/test-execution-attempt.ts:186-203`; `mixed-failure-remediation.test.ts:141-145` "the new retest
starts with its whole contract"). A report that omits a step must therefore be `needs-review`
(`test-target-result.ts:75`). Test accept requires `completed` (`decide.ts:713`), and another attempt is refused
`no-pending-step`, because a step with a baseline is not pending (`decide.ts:566-579`). The only ways out are escalate or
cancel, or a supersede before the decision, which no text names. Test `SKILL.md:132-134` calls an omitted step "pending";
that is false for a carried step. The scenario `card-07/product-defect-remediation` runs both steps, so nothing reaches
this path. Fix: either let test accept take `needs-review` when the union verdict is `pass` and every omitted step has a
baseline, or drop the sentence and say a retest runs its whole contract.

**C2 - Rework corrections include inconclusive checks (NEW).** READ. `review-and-completion.md:156-160` says "The failed
checks are exactly the corrections the target receives ... mark only their checks `failed`". But
`target-delivery-rework-context.ts:53-55` takes every check with `outcome !== "passed"`, and the prompt renders it as
`[inconclusive]` (`src/capabilities/delivery/prompt.ts:413-424`). A check the Controller marks inconclusive in a rework
therefore reaches the target as a required correction. Fix the text: failed and inconclusive checks are sent; mark what
holds `passed`.

**C3 - Replaying an import needs the same key and the same body, not just the same delivery (NEW).** READ.
Target `SKILL.md:96-101` says replaying "with the same delivery identity and fence returns the existing result and releases
your work claim". `review-and-completion.md:386-389` relies on that to clear `work-claims-released`. In the code, replay
happens only by idempotency key with an identical body (`demand-append.ts:312-323`):
- With a new key, the call reaches `decideImport` and is refused `target-phase:result-reported` (`service.ts:961-964`).
  Nothing is released.
- A reworded report under the old key gets `idempotency-mismatch`.
- A supersede, conversely, needs a new key, which `SKILL.md:135-137` does not say.

Fix the text ("the same call: same idempotency key, same report"). A small code alternative: release the claim when
`target-phase:result-reported` is hit with the current fence and a result of this claim.

**C4 - "The reason is in the unit" lists two causes; there are more.** READ. `review-and-completion.md:64-66` names
pending completion and a pending decision. The code also drops accept in three more cases:
- outcome `blocked`;
- `needs-review` while the Demand holds no managed evidence at all (`decide.ts:439`). This happens when every reported
  commit went unrecorded, or when the disposition is `no-changes`.
- under the brake, rework disappears.

The unit carries neither reasons nor `reworkCount` (inspection result schema). Fix: name these causes in the text, or add
the blocker codes per excluded decision to the unit. `deriveImplementationDecisionBlockers` already computes them.

### GAP

**G1 - `commits-unobserved` is quiet whenever the Demand has no commit record (NEW).** READ.
`demand-judgment.ts:690` stays silent when there are <= 8 reported commits and no commit records. That rule is meant for
pre-1.4 archives (`demand-judgment.test.ts:794-797`). It also hides a current Demand whose auto-recording failed for every
commit (checkout moved, git unavailable) and whose accept was bound to a `test-output` record. The user is never told that
nothing of the change was observed. Fix: base the exemption on the result's writer version, not on the absence of records.

**G2 - One delegated item silences the first two kinds for every anchor of the target (NEW).** READ.
`demand-judgment.ts:567` checks `unit.grounds.length > 0`, but grounds are decision-wide (`groundsOf`, `497-515`).
Sequence: an accept names `cd-1` (about red baseline checks). Anchor a3, which the target reported `not-run` and nobody
checked, gets no `accepted-unchecked` line. The page then prints "Accepted on cd-1" for every criterion of that target. The
code header (line 22) says so; `review-and-completion.md:288-302` does not. Fix: per-anchor grounds, or one sentence in the
text.

**G3 - The text relies on changed paths that are cut at 50.** READ. `reportedCommits` lists at most 50 paths per commit
(`service.ts:1323`). `changed-paths-truncated` fires only past 500 (`managed-evidence-source-selection.ts:121`). Yet
`review-and-completion.md:93-94` lets the Controller rely on the reported runs when "the commit record's changed paths ...
touch no test, check configuration or lockfile". Fix: add "compare `changedPathCount` with the list; read the rest in git".

**G4 - The causes of `verified: false` are incomplete (partly K10 item 5).** READ. `evidence.md:51-55` lists four causes.
The code adds three:
- the first thrown failure abandons the remaining commits (`service.ts:840-843`);
- a Demand-capacity block;
- a concurrent journal (D1).

**G5 - Import and decisions can hit `concurrency-conflict` at a member they were told to omit (residue of H11).** INFER. The
import binds the revision read at open (`demand-append.ts:307`) and holds it across `git` subprocesses, evidence reads and
hook-record scans. A Controller append, or a second import, inside that window gives `concurrency-conflict/stream-revision`
at `$request.expectedStreamRevision`. The target skill has no line for it. `refusals.md` says "Do not resend the same call",
yet resending it unchanged is what works. Decisions behave the same. Fix: one text line. Or, in `appendDemandCommand`,
reload and decide once more when the request carried no revision.

**G6 - Record rules the Controller learns only by refusal.** READ. An accept may carry only `passed` checks. An escalate
needs `requirementAlignment` `mismatch` or `unresolved`, so the rework-brake escalation must say `unresolved`
(`src/contracts/schemas/governance/review/controller-implementation-review-decision.schema.json:232-372`). Neither rule
appears in `review-and-completion.md`. The target skill never mentions `commitExpectation` or `disposition`
(`implementation-target-result.ts:83-92`). Low.

### ASYMMETRY
None found in this line. Import, inspection and decision are host-neutral. Codex registers `Stop` and `UserPromptSubmit`
hooks (`src/hosts/codex/codex-hook-fragment.ts:29`, `83`), so completion evidence and `sessionPrompts` exist on both hosts.
DE1 reads the same on both transports.

### SIMPLIFY
**S1 - The import cap of 8 is written in four places.** `service.ts:758` and `demand-judgment.ts:316` are tied by
`tests/tooling/metrics/copied-constants.test.ts`. Two places are not tied: the literals in `demand-attention-text.ts:120`
and `174`, and the word "eight" in `evidence.md:54`. Export one constant, use it in the attention text, and pin the text
token with a test.

## 3. Verified sound
- `reviewUnitDigest` is built from package, result, prior decisions and superseded results only. Evidence recorded after
  inspection does not stale it (`service.ts:1123-1134`, `1595`), matching `review-and-completion.md:137-142`.
- `anchorResults` must match the package one for one, with named blockers (`decide.ts:208-220`), and completed results must
  bind every anchor (`implementation-target-result.ts:74-82`). Tested in `anchor-results.test.ts`.
- Rework needs a failed check, both at record time (`decide.ts:486-492`) and at delivery time
  (`target-delivery-rework-context.ts:60-61`).
- The rework brake refuses the third rework. An answered escalation releases exactly one, in both the slice and the decider
  (`decide.ts:493`, `demand-event-sourcing-decider.ts:770-781`). Tested in `rework-brake.test.ts`.
- Supersede is allowed once, before a decision, and does not count toward the brake.
- Settle runs on replay too, so commit records and the prompt file are recovered by the same call
  (`demand-append-tool.ts:146-149`).
- The accept judgment is computed before the commit, so a failure writes nothing (`service.ts:1711-1724`). Replay rebuilds
  the same `acceptance` from history cut at the decision.
- `delegatedItems` are checked against the source requirement, and check `anchorIds` against the package. Decision text is
  scanned for credentials.
- The completion gate counts accepted anchors for controller-only Demands and the current test generation for
  real-environment ones. This matches the table at `review-and-completion.md:68-74`.
- `thenPlan` derives its key from the decision key and plans at the decision's revision. A refusal leaves the accept
  standing.

## 4. First three things to look at on a real host
1. **D1.** Use a two-target Demand on a disposable workspace. Have product window B import a result with 3 commits while
   the Controller records evidence for target A and reads status.
   - Does status name `demand-recovery` during B's import?
   - Does the Controller's recover take over the record?
   - Do B's later commits come back `verified: false`?
2. **DE1.** After a target imports and sends its callback, `/clear` that product window (desktop and tmux), then let the
   Controller inspect. Look at `targetCompletion` and whether accept is refused `target-completion-pending`. Then check
   which session's Stop finally confirms it.
3. **A needs-review accept done the way the text asks.** Bind the commit records, name `anchorIds` and `establishedBy`
   (one anchor `reported-runs`, one `reading`), and leave one `not-run` anchor unnamed. Compare four outputs:
   - the accept's `acceptance` block and attention lines;
   - the completion's `attention` repeated word for word;
   - the archive page's criteria rows;
   - the effect of adding a `cd-N` (G2).
