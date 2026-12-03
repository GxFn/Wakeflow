# L05 - A requirement, from a conversation to the board (and the quick Demand)

Reviewed: the committed state of `dev/1.4.11` at `857a9c9c`. None of the files with uncommitted changes belong to this line.
Read-only. No host session, no npm.
Paths below are repository-relative. `SKILL` = `assets/agent-text/skills/wakeflow-design/SKILL.md`, `REF` = its
`references/requirement-package.md`, `svc` = `src/capabilities/requirement/service.ts`, `dec` = `.../requirement/decide.ts`.

## Step table

| # | Actor | Tool / command | Checks, refusals, blockers | Writes | `next` afterwards | Shipped text |
|---|---|---|---|---|---|---|
| 1 | Design | `wakeflow_status`, `wakeflow_inspect_board` (list) | role gate: Design gets exactly these two tools plus publish (`wakeflow-role-tool-access.ts:22`) | - | `requirement-claim`/controller if anything is claimable, else `suggest inspect_board`/none (`projection.ts:116-126`) | SKILL:21-29 |
| 2 | Design with the user | (files) `drafts/requirement.md`, `drafts/landing.md`, attachments | - | drafts in the Design surface | - | SKILL:68-84; REF:16-316 |
| 3 | Design | `wakeflow_publish_requirement` preview, no `confirmedAt` | errors: `not-found/design-surface\|origin-window\|package-document`, `precondition-failed/design-surface-root\|-alias`, `invalid-request/package-document\|attachment-*`, `io-failure/package-document` (svc:339-416). Blockers (dec:367-396): `missing-section`, `duplicate-section`, `privacy-violation:*`, `acceptance-criteria-empty`, `testing-decision-mode`, `supersedes-unknown`, `supplements-*`, `real-environment-criteria-exceeded:n:20`, `summary-section-truncated`, `summary-total-exceeded`, `user-confirmation-missing` | nothing | `requirement-confirmation`/**user** when confirmation is missing; otherwise `suggest inspect_board`/none (svc:935-940) | SKILL:86-99; REF:318-338 |
| 4 | User | confirms the summary, read to them verbatim | - | - | - | SKILL:91-92, 141 |
| 5 | Design | fills in "User confirmation", then previews again with `package.confirmation.confirmedAt` | the same blockers, plus `record-invalid:*` and `supersedes-self` (svc:586-625). `ready` gives `planDigest` and `requirementId` | nothing | `requirement-publication-apply`/**user** (`next-projection.ts:148`) | **none** (C1) |
| 6 | Design | apply with `planDigest` | `plan-drift`, `plan-blocked` (`publication-transaction.ts:297-306`), `record-conflict`, `concurrency-conflict/ledger-lock` (can be retried), `recovery-required/ledger-publication`, `io-failure/ledger` (svc:204-228) | ledger `requirements/<id>/` (record and members) under the record lock; then the board `.wakeflow-active/current/board/<id>.json` at revision 1, `pending` or `parked`; then a superseded pending or parked package is withdrawn as `superseded-by:<id>`; board index and projection refreshed (svc:819-839) | `requirement-claim`, `supplement-attach` (controller) or `suggest inspect_board` | SKILL:101-108 |
| 7 | Design (or anyone) | recover with `operationId` = requirementId | `not-found/record-absent` | the board row and the withdrawal, rebuilt from the record (svc:879-903) | same as 6 | tool description only |
| 8 | Design | activate / withdraw: package view gives `stateDigest`, then preview, then apply | `package-unknown`, `claim-state-drift`, `claim-status:<s>`, privacy of the reason (dec:453-469); at apply `plan-blocked`, `concurrency-conflict/claim-state-*` | board state at revision n+1 (svc:841-873) | as 6 | SKILL:110-137 |
| 9 | Controller | `wakeflow_inspect_board`, `wakeflow_create_demand` | `package-claim:<s>`, `package-record-drift`, `package-program`, `supplement-of:<id>`, `pod-busy`, `pod-closing` (`demand/decide.ts:429-446`) | board `claimed`; the Demand root | the Demand's route | controller SKILL:77-83 |
| 10 | Controller | `wakeflow_continue_demand` (`requirement-supplement`) | `supplement-package-*`, `real-environment-criteria-exceeded` (`demand/decide.ts:306-330`) | supplement claimed by the parent's Demand | route | `review-and-completion.md:411-433` |
| 11 | Controller | `wakeflow_plan_target_task` reads `requirement.md` from the ledger, digest-checked | anchors must name an existing `ac-N`; the test contract has one step per criterion; `delegatedItems` must name an existing `cd-N` (read from `requirement.md` only) | task package | route | `planning-and-delivery.md:25-33, 85-104` |
| 12 | Controller with the user | `/wakeflow:quick`: status summary, then `wakeflow_quick_demand` preview (writes nothing), then one confirmation, then apply | topology blockers, `pod-busy`, and the publication blockers except `user-confirmation-missing` (`quick-demand.ts:385-400`); apply runs publish, claim, plan and prepare, each step with its own idempotency key; on a refusal `stoppedAt` names the step (`:568-689`) | as in 6 and 9, plus the task and the delivery | the prepare result's `next` | `commands/quick.md:14-33`; `planning-and-delivery.md:223-256` |

## Findings

### DEAD END

**D1 - A supplement whose parent can never be archived stays on the board forever, and nobody owns it.** READ. NEW.
- Sequence: P is superseded by P', so P is `withdrawn`. Design publishes a supplement with `supplements: P`. Preview checks
  only that P's record exists, that its type is not supplement or research, and that the testing mode matches (svc:477-489, dec:338-357).
- The supplement lands `pending`. `supplementAttachTarget` returns null because P is never archived (`requirement-board.ts:93-100`), so it
  counts as neither claimable nor attachable (`:109-121`). No `next` names it, and status says `attachTo: null` "while that requirement has
  no completed Demand yet" (`wakeflow-status-result.schema.json:149`), which is wrong: P never will have one.
- The same happens when P's Demand is cancelled, since `withdrawn` is terminal (`:334-345`).
- Fix: in `supplementParentFacts`, also read P's board state. Block `supplements-parent-status:withdrawn` at preview, and have status
  name a pending supplement whose parent is withdrawn as something Design must withdraw.

### CONTRADICTION

**C1 - Nothing tells Design how to get from confirmation to apply.** READ. NEW. Medium.
- What the code requires: the first preview is blocked (`user-confirmation-missing`) and has `planDigest: null` (svc:586-588). Apply
  requires a `planDigest` (request schema `:44-66`). That digest exists only after a second preview that carries
  `package.confirmation.confirmedAt` and a non-empty "User confirmation" section (dec:256-265, 379-381).
- What the text says: "After the user confirms, call `wakeflow_publish_requirement` in apply" (SKILL:103). `confirmedAt` is named in no
  Design text, the tool description or the schema description. It appears only in `quick.md:26`.
- Live rounds inferred the sequence on their own (gate-log line 3667, "after the confirmation, recorded the time, previewed again").
- The text also never says whether the confirmation section is written before or after the user's yes. Writing it before means the
  record carries a confirmation that had not happened yet.
- `next` points elsewhere too: a ready preview names the owner `user` for apply (`next-projection.ts:148`), although the user has
  already confirmed. A preview blocked by both content and confirmation names `requirement-confirmation`/user. One blocked only by
  content names `suggest inspect_board`. No owner value exists for "Design fixes the draft".
- Fix: add two sentences to Step 3/4: after the yes, write the confirmation section, preview again with `confirmedAt`, then apply with
  that digest. Make the owner of `requirement-publication-apply` `none`.

**C2 - The managed Design instructions forbid what the skill requires.** READ. NEW.
- The support memory (`wakeflow-support-memory-authority.ts:130`) and the external surface block (`wakeflow-external-instruction-body-authority.ts:378`) both say
  "Create or revise a persistent draft only when explicitly requested", and add that the Skill "cannot expand this role or grant additional write authority".
- The skill's Step 2 makes writing `drafts/requirement.md` and `landing.md` mandatory (SKILL:73), and preview reads only files (svc:339-410).
  SKILL:64 adds that the surface instruction file binds the window.
- A strict window would stop and ask before every draft.
- Fix, on the skill side to avoid churning digest-pinned managed text: one sentence saying the user's request for a package is the
  explicit request those instructions mean.

**C3 - "Absolute paths: nothing checks for you" is not what happens.** READ. NEW.
- The text (SKILL:48-50, REF:342-345) says nothing checks paths. In the code:
  - A request field (title, `testingDecision.summary`, `parked.trigger`) containing the workspace root, the ledger root or the
    user's home is refused before anything runs: `privacy-violation/private-value` (`command-shell.ts:208-221`, substring match `redaction.ts:33-40`).
  - The same value inside a summary section fails the whole preview: `output-boundary/private-value` at `$result.summary.sections[n].text` (`command-shell.ts:237-238`).
    That is an error with no summary, not a blocker, and no Design text explains either code.
  - Inside a non-summary section ("Code facts") the same path is published into the immutable record.
- Fix: scan both documents for the boundary values and report them as positioned blockers (`private-path:<doc>:<line>`), or state the
  three outcomes in the privacy section.

**C4 - The interruption advice names the wrong refusal.** READ. NEW.
- SKILL:62-63 says a `claim-state-drift` on activate or withdraw after an interruption usually means the action already happened.
- A replayed apply whose first attempt landed actually answers `precondition-failed/plan-blocked` (`publication-transaction.ts:301-302`),
  because the re-plan sees the drift plus `claim-status:<new>`. `claim-state-drift` appears only in a fresh preview.
- Fix: name `plan-blocked` in that sentence.

**C5 - Two acceptance-criteria headings give a contradictory preview.** READ. Not registered; the rule itself is deliberate
(`requirement-items.test.ts:115-118`).
- With the heading `## Acceptance criteria:` or `## Acceptance-Criteria`, the section is recorded and the summary lists `ac-1: …`.
  The derived anchor matches (dec:107-108, 217-222), but the criteria parser accepts aliases only, so the same preview also
  blocks with `acceptance-criteria-empty:requirement.md` (dec:289-295).
- Fix: show items for that anchor only when the alias resolves, or put the heading in the blocker.

**C6 - "A bullet indented under an item is part of that item" (REF:109-110) is not true for numbered items.** READ. NEW. Low.
- Under `1. ` (content column 3), a bullet indented two spaces becomes its own criterion (`markdown-sections.ts:128`). This is
  CommonMark-correct, but the skeleton uses numbered items (REF:371-374), and the tests only cover three spaces
  (`markdown-sections.test.ts:59`). The summary does show the split.
- Fix: write "indented to the item's text (three spaces under `1.`)".

### GAP

**G1 - The page the user confirms leaves out the header choices.** READ. NEW. Medium.
- `summary` carries title, type, priority, testing decision and sections (svc:570-581). It does not carry:
  - `parked.trigger`;
  - `supersedes`, nor that this apply will withdraw that package;
  - `supplements`;
  - `taskPlanReview`.
- No Design text names `taskPlanReview`. Yet the README promises a second confirmation "on the task plan when the package asks for it"
  (`README.md:62-63`), and `taskPlanReview: "user"` is the only way a package can ask for it.
- Fix: echo the four fields in `previewSummary`, and add one REF sentence on `taskPlanReview`.

**G2 - Delegations written in `landing.md` are confirmed but never count.** READ. NEW (K27 covers supplements only).
- `cd-N` items written in `landing.md` appear in the summary (`summaryOf` takes both documents, dec:147-165).
- `delegatedItems` are checked against `requirement.md` only (`requirement-acceptance.ts:58-67`, `demand-acceptance-coverage.ts:87-101`).
  The user therefore confirms delegations that never take effect.
- Fix: list `cd-N` from `requirement.md` only, or block `controller-decisions-in-landing`.

**G3 - Superseding an already claimed package gives no signal.** READ. A known residual for the race case (gate-log line 2539), not in the register.
- Preview checks only that the target exists (dec:385). The correction lands `pending` beside the running Demand. The only hint is
  `superseded.status: claimed` in the apply receipt.
- No Controller text mentions a requirement's `supersedes`. After completing the old Demand, the Controller may claim the
  correction as a fresh Demand instead of "cancel and claim" (`review-and-completion.md:433-435`).
- Fix: add a preview notice, or a status attention row "supersedes the running Demand's package".

**G4 - Size limits are not checked at preview, and the error at apply is misnamed.** READ. NEW. Low.
- The request allows 18 members of 4 MiB each. The 16 MiB tree limit and the 512 KiB record limit are checked only at apply
  (`ledger-record-publisher.ts:141-151`).
- There `capacity` falls into the default branch and becomes `io-failure/ledger` (svc:223-224), which SKILL:54-58 treats as
  retry once and then report an incident.
- Fix: sum the member bytes in `planPublish` and block on them; map `capacity` to `capacity-exceeded`.

**G5 - Some blockers appear only after the user has confirmed.** READ (tab case INFER). Low.
- The record codec runs only after confirmation (svc:586-625), so a `record-invalid:*` (a heading over 256 characters, a tab inside
  a heading) appears after the user's yes, and the confirmation has to be repeated.
- A summary-section heading with a tab ("Acceptance\tcriteria" still matches the alias) breaks the result schema and returns
  `output-boundary/result-schema`.
- Fix: run `candidateRecordBlocker` on every preview, using a placeholder `confirmedAt`.

**G6 - The new per-criterion check rule is text only.** NEW. Low.
- Batch B5's "one check per criterion, starting with `ac-N`" (REF:249-261) is not checked by preview, and neither is the match between
  the mode word in the section and `testingDecision.mode`, which drives the 20-step limit and planning.
- Fix: preview notices `testing-decision-check-missing:ac-N` and `testing-decision-mode-text`.

**G7 - A record left without a board row is invisible.** READ. NEW. Low.
- A crash between svc:820 and svc:821 with no replay leaves a ledger record with no board state. Status and verify never show it:
  `board-consistency` checks only skipped files, the index and `claimed-without-root` (`observation/decide.ts:700-728`).
- `recover` would repair it, but no text or check points to it.

**G8 - The supplement preview could count part of the total it calls invisible.** Registered as the H25 residual.
- Preview could already block when the parent's criteria plus its own exceed 20: the parent record is loaded at svc:477-489. Only
  the criteria of other attached supplements are really out of reach.

### DEFECT

**X1 - A code fence in a quick-Demand request wipes out the generated document's sections.** READ (outcome derived from the code). NEW. Low.
- `paragraph()` escapes only lines that start with `#` (`quick-demand.ts:128-135`).
- A request containing an unclosed ```` ``` ```` or `~~~` line opens a fence (`markdown-sections.ts:24, 63-79`) that swallows every later
  heading of the generated `requirement.md`.
- The preview is then blocked with four `missing-section` blockers and `acceptance-criteria-empty`, none of which the quick text explains.
- Fix: escape fence markers at the start of a line too.

### ASYMMETRY
None found. The line has no host or transport branches. Codex has no `/wakeflow:quick`, by design; the Controller
reference covers that case.

### SIMPLIFY

**S1 - `supersedes-self` can never fire.** READ.
- The check is at svc:606-608. The `requirementId` is a digest over content that includes `supersedes`, so a package that supersedes
  itself would need a SHA-256 fixed point. Delete the check.

### LIVE
- **L1** - The confirmation hand-over (C1) with the 1.4.11 text and a fresh Design window. Watch whether it fills "User confirmation"
  only after the yes, sends `confirmedAt`, and needs extra previews.
- **L2** - The B5 testing-decision text on a real-environment package with 15 to 20 criteria. Watch the summary size against 24,000,
  whether every `ac-N` gets a check, and whether the Controller's contract cites "the testing decision's check for ac-N". Then a
  supplement to it.
- **L3** - The quick Demand on the desktop transport: the delivery permit, `thenComplete`, and a request that contains code (X1).

## Verified sound
- The plan digest covers the member digests, the confirmation and the header. Apply plans again (`plan-drift`), then reads every
  member again and compares (svc:742-754).
- Record bytes follow from the request (`recordedAt` = `confirmedAt`), so a replay is `current`. The ledger record lock puts two
  identical applies one after the other. Recover rebuilds the board row and the withdrawal from the record alone.
- The board transitions:
  - activate goes only from parked to pending;
  - withdraw goes only from pending or parked; a claimed package is refused with `claim-status:claimed`;
  - withdrawn is terminal;
  - `package-claim:withdrawn` comes back at claim, as SKILL:135-136 says;
  - every write compares the state digest inside the board lock.
- Supersede withdraws a pending or parked package in the same apply, as `superseded-by:<id>`. The package view shows the reason.
- Privacy: a credential hit suppresses the whole summary. The header texts and the withdrawal reason are scanned too. At most 64
  blockers are shown, deduplicated, each truncated to 256 characters.
- Summary limits: 12,000 per section and 24,000 in total, with blockers and no digest. The result schema's 24-section and 12,000-character limits fit
  (2 documents x 12 anchors; the notice is added only when neither document has the section). The "None listed." line never enters the record.
- The 20-criterion blocker uses one constant (`TEST_CONTRACT_STEP_MAXIMUM`) for both the preview and the continuation. The text quotes
  it exactly (REF:294-309).
- Supplement checks: the parent is required and must exist; it may not be a supplement or research package; the testing mode must be the parent's.
  After publication `next` is `supplement-attach` (Z3 fixed).
- Quick Demand:
  - each step's idempotency key comes from the plan digest;
  - replaying the same confirmation creates no second package, Demand or delivery;
  - a different `confirmedAt` while the pod is busy is refused before anything is published (`assertIdleOrOwn`);
  - the generated `ac-N` match the anchors' `requirementRef`.

## Three things to look at first on a real host
1. **A fresh Design window from first preview to apply (C1, G1).** Count the previews. Check when the confirmation section is
   written. Check what the user actually saw: was a `parked`, `supersedes` or `supplements` choice visible to them?
2. **A correction after an escalation (G3).** Design publishes with `supersedes` pointing at the claimed package. Watch the pending
   row, status, and whether the Controller cancels and claims or completes and then claims again.
3. **A supplement aimed at a superseded parent (D1).** Publish it, then watch status and `next` on both windows: does anything ever
   name it?
