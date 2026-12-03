# L10 - The end of a Demand and what follows (line review)

Read-only, `dev/1.4.11` at HEAD `857a9c9c`, 2026-12-03. None of the files I cite has uncommitted changes.
Marks: **R** = read in code or text, **I** = inferred from what I read. Builds on `studies/s3-one-archive-reader.md`
(the two archive readers). Its table is not repeated here. Abbreviations: LC `src/capabilities/demand/lifecycle.ts`,
AR `…/demand/archive.ts`, CX `…/demand/context.ts`, DI `src/governance/demand/demand-interruption.ts`,
LRP `src/governance/observation/ledger-reading-pages.ts`, RC `assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md`,
PD `…/references/planning-and-delivery.md`, RF `…/references/refusals.md`.

## 1. Step table

| # | Actor and call | Checked (refusals / blockers) | Written | `next` afterwards | Shipped text |
| --- | --- | --- | --- | --- | --- |
| 1 | Controller, last accept (`record_implementation_review_decision` with `thenComplete`, or a plain test accept) | as in the review line. `thenComplete` exists on the implementation tool only | decision event. With `thenComplete`, a completion preview and then an apply (follow-up.ts:150-188) | `demand-completion-preflight` (controller, complete) | RC:442-467, SKILL.md:131-139 |
| 2 | Controller, `wakeflow_complete_demand` apply with no digest (directApply) or preview | handle opens or names the exit (`lifecycle-journal-pending/unusable`, `demand-publication`, `evidence-…`, `append-candidates-…`). Blockers: `lifecycle:*`, `awaiting-decision`, `route:*`, `package-claim:*`, `supplement-package-*`, `verify:<gate>:<status>` (config, ledger, audit, board, work claims, evidence rehash, payload privacy, research/required evidence, coverage), `archive-conflict`, `already-archived:<o>`, `demand-root-absent`. Under the lock: `stream-advanced` (LC:924-939) | journal → completion event → archive (manifest, `verify-report.json`, `payload/`) → packages archived (and supplements) → root renamed and deleted → board index, `history.md` and pages, projection → journal deleted (LC:941-1014) | `demand-continuation` (owner **controller**, CX:194-215), or none for research | RC:332-343, 377-389 |
| 3 | same result: `attention` | computed from the sealed archive's strict history, `unavailable` on any reasoned read error (LC:1559-1590) | nothing | - | RC:357-364 |
| 4 | Controller reports, then asks the closing question if `answersRecorded > 0`. The user names answers and the Controller appends them to the workspace instruction file outside the managed block | inspection admits unmanaged outside text (program-instruction-inspection.ts:45, 2 MiB cap) | instruction file (agent edit) | - | RC:366-375 |
| 5 | Controller, `wakeflow_cancel_demand` preview, read to the user, apply with `planDigest` | as in 2, without the four success gates (decide.ts:220-236); `pending-review:*`; reason privacy and `withdrawal-reason:*` | same chain; packages withdrawn; work claims of the plan's windows released (LC:852-863) | none | RC:391-396, 438-440 |
| 6 | Controller escalates (decision tool) | review line | escalation event, `awaitingDecision` | `decision-required` (owner user, tool continue) | RC:311-320, PD:157-170 |
| 7 | Controller parks (`blocked` + `waitingOn{party:user,question}`) | question required for party user | decision | owner user, no tool, once nothing else can move (next-projection.ts:326-336) | PD:171-202 |
| 8 | Controller, `continue_demand{action:record-decision}` preview then apply | `demand-root-absent`, `lifecycle:*`, `no-escalation-pending`, `decision-option-missing/unknown` (test-contract choice only), privacy (decide.ts:393-407) | one event, CAS on the stream revision, no pod lock (LC:2089-2121) | the route's resumption | RC:216-222, 311-318 |
| 9 | Controller re-decides a parked result with `condition-cleared` + `userAnswer` | `resumption-user-answer-missing` | decision | route | PD:190-202 |
| 10 | Controller, `continue_demand{action:continue}` preview, read to the user, apply | `demand-root-present`, `archive-absent`, `archive-outcome:cancelled`, `package-claim:*`, `demand-type:research`, `pod-unknown/closing/busy`, supplement rules incl. `real-environment-criteria-exceeded` (decide.ts:307-374). Under the lock: plan current (LC:1999-2013) | journal → payload read and tree-digest check → root restored → continue event → packages reclaimed, supplement claimed → pages → journal deleted (LC:2015-2087) | `implementation-planning-required` | RC:408-436 |
| 11 | Controller, `mode: recover` with the tool the status route or a refusal's `details.tool` names | classifier in the pod lock (DI:795-802): replay, finish-terminal, settle-absent, undo-continue, finish-continue. Refusals: `journal-absent`, `archive-outcome`, `lifecycle-state-undecided`, `pod-lifecycle-residue` | the remaining steps | route or archive | SKILL.md:162-168, RF:109-112 |
| 12 | Controller, `wakeflow_pod` close after the archive. Status `unmergedAccepted` lists accepted branches of archived Demands in worktree pods | `merged` only when tip == HEAD of another branch (active-projection-facts.ts:80-103) | config | pod steps | SKILL.md:141-144 |

## 2. Findings, most severe first

### DEAD END

**DE1 - A continue writes its journal before it checks the archive payload. A drifted or unreadable payload leaves a
journal that holds the pod for good.** READ. NEW.
- Sequence: `applyContinueLocked` writes the journal (LC:2022), then evaluates `restoredPayload` as an argument of
  `restoreDemandRoot` (LC:2024-2028). `readArchivePayload` fails (`io-failure/archive-payload-read`) or
  `archive-payload-drift` is refused (LC:1952-1953), so nothing is restored and the journal stays.
  - Root absent + archive + a usable continue journal bound to the archive = `replay("continue")` (DI:633-635). Status
    names `lifecycle-journal-pending`. The recover replays (LC:2222-2225) and hits the same refusal every time.
  - Any journal makes its pod `pod-busy` for every create, and for continue and close as well
    (demand-active-guard.ts:307-321). Reconcile removes only orphan journals, whose Demand has neither a root nor an
    archive (demand-lifecycle-journal-residue.ts:199-216).
  - RF:40 lists `archive-payload-drift` but gives no guidance for it. RF:109 says "recover with it before anything else".
  - On the primary pod, no new Demand can start in that workspace. The only exit is deleting the journal by hand, which
    RF:110 forbids.
- Triggers: any byte change under a tracked `payload/` (an edit, a merge, a line-ending filter), or a payload
  directory that cannot be read.
- Second trigger, same ordering (INFER). The case is in s3 §6 Q2, where the stream cannot be loaded although the digest
  matches. One example is a previous-version server meeting the new test-contract phases of 1.4.11 B4. The artifact
  guard only refuses an artifact that changed on disk (wakeflow-artifact-identity.ts:76-82).
  - The restore happens, then the load fails `demand-authority` (LC:2030). The root cannot be loaded but every
    rebuildable directory is present, so the classifier says `undecided` (DI:661). Status names nothing; journal and
    root hold the pod.
- Fix (smallest):
  1. Read the payload, check the tree digest, and run s3's "record complete" check before `writeLifecycleJournal`.
  2. In a recover replay where the root is still absent and the check fails, delete the journal (nothing was
     restored), then refuse.
  3. Add guidance for `archive-payload-drift` to `tooling/codegen/refusal-reference.ts`.
- Note for s3: Q2's "refuse before restoring" must also come before the journal write, or it recreates this dead end.

**DE2 - Complete and cancel of a continued Demand refuse when an earlier archive's manifest is damaged.** READ and INFER.
NEW.
- `planTerminal` calls the strict `findLatestDemandArchive` (LC:509-513) only to compare refs for `archive-conflict`.
  `sealedArchiveOfPlan` (LC:1070) does the same at apply. Both read and verify the **previous** revision's manifest
  (AR:242-251, 484-509).
- A manifest edited by hand or merged makes both terminal tools throw `archive-manifest-digest`/`-schema`.
  - Status reads leniently (s3 rows 5-6) and keeps routing to `demand-completion-preflight`.
  - The Demand can neither end nor be cancelled, and its root holds the pod.
  - No refusal guidance exists for `archive-manifest-*` (RF:40).
- Fix: check only the manifest at the planned `archiveRef`; `existingArchive` (AR:369-383) already does that for the
  seal. s3's batch B1 maps these 11 call sites as "throw today's strict codes unchanged", which keeps this dead end:
  remap these two calls in that batch.

### DEFECT

**D1 - Any Demand-scoped tool called on an archived or cancelled Demand answers `root-invalid/demand-root`, and its
guidance calls that damage.** READ for the mapping, INFER for the sequences. NEW.
- An absent root fails in `openDemandOperationRoot` (`inspectExistingResource`,
  demand-operation-authority-context.ts:63-73), which maps to `root-invalid/demand-root` (:214-215). This covers every
  append tool (demand-append-tool.ts:93) and the review inspection (result-review/service.ts:293).
- RF:55 says the case is "not fixed by retrying or by hand: run `wakeflow_verify` and tell the user".
- Sequences:
  - A cancel while a product or Test window works; its import is refused with that reason. Neither the target nor the
    test skill has a line for it. Cancel releases the claims (LC:852-863), and no text tells the Controller to tell the
    window or the user.
  - An inspect or evidence call made after a `thenComplete` gets the same answer.
- Fix: when the root is absent and an archive exists, refuse `precondition-failed/demand-archived` with
  `details.outcome` in `openDemandToolAuthority`. Add one line each to the target and test skills, and one to RC step 12
  for cancel.

**D2 - A derived-page error in a lifecycle transaction can wedge it.** INFER: it needs a renderer bug. NEW.
- `refreshDerivedPagesQuietly` runs **before** the journal is deleted: LC:997-998 (terminal), LC:2077-2078 (continue),
  LC:1542-1543 (settle).
- It re-throws non-Wakeflow and `unexpected` errors (LRP:463, 537-546; active-projection-refresh.ts:120). It renders up
  to 8 stale pages per call, of any archive (LRP:106, 487).
- A `TypeError` for one old archive therefore fails every complete, cancel and continue after the root is gone. The
  recover replays to the same point; `archivedOutcome` refreshes first (LC:1481). The journals stay and hold their pods.
- The code's own comment (LC:953-959) says these pages "do not report failure".
- Fix: swallow everything except abort here, since the transaction is already committed. Leave the reporting of
  renderer bugs to status or maintenance.

### CONTRADICTION

**C1 - After a completion, `next` names a Controller step that is not open.** READ. NEW.
- `archivedNext` gives `demand-continuation` with owner controller and tool `wakeflow_continue_demand` (CX:194-215;
  next-projection.ts:137-140). It does so even when the pod has been closed: no pod check, so the continue is then
  blocked `pod-unknown`.
- next.md:28-37 says "keep going while the owner of `next` is the Controller", and lists "the completion" as a step
  boundary.
- No shipped text names this frontier (grep `assets/agent-text`: none). Only the generic "ask before a continue"
  (RC:439-440) stops the Controller.
- Fix: owner `user` (it is the user's choice), or one sentence in RC step 12 and next.md: "after a completion,
  `demand-continuation` is available, not open: stop and report".

**C2 - The `unavailable` attention text promises what the page cannot do.** READ. NEW.
- The text says "the page lists it once it is rendered" (demand-attention-text.ts:136-137, 186).
- The page was rendered earlier in the same call (LC:997 runs before the result builder at LC:1647), from the same
  strict read. On failure it prints "could not be read" (demand-archive-page.ts:641, 1100; LRP:341-345).
- Its marker is renderer version + language + manifest digest (LRP:438-439), so even a transient failure is frozen into
  the tracked page until the renderer version changes.
- Fix: word it "the page shows the same", and give a page rendered without history a marker the next refresh does not
  accept as current.

**C3 - "One call after an accept" (RC:442-470) does not say that only the implementation decision tool has
`thenPlan` and `thenComplete`.** READ. NEW.
- `withFollowUp` wraps only `wakeflow_record_implementation_review_decision` (wakeflow-public-mcp-catalog.ts:56). The
  test-review request schema has neither member.
- A real-environment Demand ends on a test accept, so it never completes in one call. A test accept carrying
  `thenComplete` is refused whole as `invalid-request`.
- Fix: one clause in RC, or wrap the test decision too.

**C4 - "Replay the same call … Wakeflow returns the existing record" (SKILL.md:197-199) does not hold for the
lifecycle tools.** READ. Low.
- A replay after success re-plans and is blocked instead: `already-archived:<outcome>` (LC:455-465),
  `demand-root-present`, or `no-escalation-pending`. The `current` dispositions (LC:1007, 2080, 2115) occur only in
  races.
- K14⑥ registers this only for `thenComplete`.
- Fix: a clause saying that for complete, cancel and continue the evidence that it landed is the archive or status.

### GAP

**G1 - Closing question (the 1.4.8 design, K24): three holes.** READ. NEW.
- (a) It is never asked after a cancel: the cancel result has no `attention` (LC:1645-1648), although answers are
  recorded and the page lists them.
- (b) `answersRecorded` counts the whole stream (demand-judgment-records.ts:587-590; demand-judgment.ts:892-901).
  After continue and a second completion, the user is asked again about answers already settled. Nothing records that
  the question was asked, so "once per Demand" (RC:367) cannot be kept across sessions.
- (c) The member is absent when the attention is `unavailable`.
- Fix: count only answers recorded after the latest archive's terminal revision, and decide explicitly whether cancel
  asks too.

**G2 - No test reaches `archive-payload-drift` (LC:1953), a damaged earlier manifest at complete or cancel (DE2), or a
Demand-scoped call on an archived Demand (D1).** A grep of `tests/` finds none. The refusal reference lists
`archive-payload-drift` and `archive-manifest-digest|schema|missing` without guidance (RF:40).

### ASYMMETRY

**A1 - Codex: are standing agreements read by every window?** INFER; confirm on a real host.
- The 1.4.8 design (§82) assumes every window reads the workspace instruction file.
- Claude Code loads parent `CLAUDE.md` files. Codex discovers `AGENTS.md` from the git root downward, so a product window
  started inside a repository checkout may not see the workspace file.
- The repository managed block does not point at the workspace file (wakeflow-external-instruction-body-authority.ts:248-282).

### SIMPLIFY

- **S1:** `thenComplete` runs a full completion preview and then an apply with `planDigest`
  (wakeflow-public-mcp-follow-up.ts:157-173). The gates run twice (evidence rehash, audit, coverage), with a window for
  a plan-drift refusal in between. Complete is directApply (LC:1608): one apply without a digest returns the blockers
  in preview shape.
- **S2:** record-decision needs preview plus apply (`CONTINUE_DEMAND_SPEC` has no directApply; the flag is a boolean,
  publication-transaction.ts:140). The user has already answered, and a direct apply returns the same blockers. A
  per-action predicate saves one call per answered escalation.

### Already registered (not counted)
- Supplement claimed between plan and apply of a continue: §13.275 list (open-items B, "深度评审查出").
- Shared-scope writers' bytes deleted with the retired root: same list.
- Continued Demands in `history.md`, older revision pages never re-rendered, refresh cost: K13③④.
- The merged test is a pointer comparison, not ancestry: K10②.
- `thenComplete` replay refused after success: K14⑥.
- Wakeflow procedures in host memory: K26.
- The lazily created journal directory losing the journal after a power loss: §13.275 list.

## 3. Verified sound
- Completion: a blocked direct apply writes nothing (`planTerminal` only reads; LC:538-545). The apply re-checks the
  plan under the pod lock before the journal (LC:924-951). The step order matches the file header and RC:332-336.
- Recover: dispatch follows a pure classifier read inside the lock (LC:1167-1263; DI:795-838). A wrong tool names the
  right one, and an archived Demand without residue answers `archive-outcome` or `journal-absent`.
- Supplements: settled with the source on complete, cancel and continue (LC:984-987, 1539-1541, 2069-2076) = RC:431-432.
- Cancel skips exactly the four success gates (decide.ts:225-232) = RC:394-396. The pending-review blocker = RC:393.
- Continue blockers, including research, cancelled outcome, pod state and the 20-criteria limit (decide.ts:307-374) =
  RC:408-425.
- Test-contract answer: both tokens are required and null is refused (decide.ts:393-407) = RC:216-218.
- Coverage: implementation anchors for controller-only, current test generation for real-environment
  (demand-acceptance-coverage.ts:177-203) = RC:377-382.
- Attention: the lines carry identifiers and counts only, never agent text (demand-attention-text.ts:1-11); the result
  members match RC:357-366. The 1.4.8 tmux round saw the closing question and the append outside the managed block
  (gate-log §13.329).
- `next` after a cancel or a research completion is none (CX:207-214).
- The archive seal is idempotent on the same payload and refused on a different one (AR:369-383).

## 4. First three things to look at on a real host
1. Under `/wakeflow:next`, complete a Demand and watch what the Controller does with `next = demand-continuation`
   (owner controller): it should stop and report. Watch whether it previews a continue, and whether it invents a
   `kind` and `summary`. (C1)
2. Cancel a Demand while a product window is mid-task (both transports). Read what that window gets on import
   (`root-invalid/demand-root`?), what it then does, and whether the Controller tells the user or the window. (D1)
3. On Codex: run a Demand with an answered escalation through completion, take the closing question, then start a
   product window in a repository checkout. Check whether it loads the workspace `AGENTS.md` that holds the appended
   agreement. Also confirm that a real-environment Demand ends with a test accept followed by a separate complete call.
   (A1, C3)
