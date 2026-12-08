Ruler: 24 rows. Seen / seen with an extension / not seen: layer A 0/0/24, layer B 3/3/18, layer C 0/5/19. This uses the property as briefed. A progress clause would add L12 D1 at C, which the chain reaches without help.

# T0c: can one test find "there is no next step" by itself?

**Setup.** Base commit 1dbb633b, worktree `.claude/worktrees/<lane worktree>`, Node 26.13.1. No tracked file was changed; scratch files are under `.build/t0c/` and are listed at the end.

**The property.** It is the same everywhere and knows no row: "in every state the generator reaches, the step `next` names is admitted, or `next` names waiting on a named party". A named step is read from three places:
- the Demand route's `next`;
- the whole status `nextActions` list, not only its head;
- the `judgment.steps` of a window inspection, run in order. Each step's phase change is applied before the next step is checked.

**Probes.**
- B: six rows were probed (B1–B6 in `b-probes.test.mjs`), plus an exhaustive enumeration of window states (`b-enumerate.test.mjs`).
- C: three rows were probed through the public tools in the scenario fixture's disposable root: L07 DE1, L03 E3 = L11 D3, and L09 D2. L12 D1 was also probed, under the progress clause.
- A: there is nothing to prove, so A was classed by reading.

**Runs.**
- One full instrumented run of the chain: 32 of 32 pass, 231 s, 731 calls logged.
- One prefix run (18 scenarios, 47 s). It was needed because two of my first C probes were wrong, not the chain:
  - Test steps allow one step per acceptance item, and my first probe broke that rule.
  - My first checkout probe kept the branch, and the judgment then rightly asks the user.

Every probe ran inside a `cp -Rp` snapshot of the workspace. The snapshot was put back afterwards, so the chain continued on unchanged bytes.

## 2. The ruler

**Inclusion rule.** A row is in the ruler when all of these hold:
- it is a V1–V7 row whose verdict is CONFIRMED or PARTLY;
- its V-table consequence or its disposition says it is stuck, cancel-only, or has a way out nobody is told;
- it is still open on 1dbb633b, meaning its disposition is not "fixed in 1.4.11".

**Left out:** misleading text with no stuck state (for example L03 C1 and L12 D2–D5), rows that only lack a test (L06 G4 first half), consequences that end by themselves, and UNCLEAR rows.

| # | Row | Stuck state, in a few words | Slot |
| --- | --- | --- | --- |
| 1 | L01 F3 | fresh-init crashed after the intent, no operation id to recover with | register (waits for a real occurrence) |
| 2 | L02 D2 | a session start supersedes the running server; next, maintenance and delivery stuck up to 30 days | register 1.4.14 |
| 3 | L02 G1 | manifest gone under a running server: `runtime-artifact-unavailable`, owner user, no way given | E3 |
| 4 | L03 E1 | tmux pod resume: SessionStart later than 20 s, relocate refused | E3 |
| 5 | L03 E3 = L11 D3 | pod checkout gone, window alive and holding the claim | E3 |
| 6 | L04 A1 | desktop row drops `needs_input`: the window waits, the judgment says nominal | E3 |
| 7 | L05 D1 | supplement whose parent can never archive: a dead pending row | E2 |
| 8 | L06 D2 | dependency superseded: the dependent target can never be prepared | N1 |
| 9 | L06 D3 | crash between plan commit and projection: the prompt points at a missing file | E1 |
| 10 | L07 DE1 | landed delivery, window relaunched: no way out | E1 |
| 11 | L07 DE2 | claim release lost after the outcome commit: every later delivery to the window blocked | E1 |
| 12 | L07 DF2 | import replay after a Controller rebind refused before the fence release | E1 |
| 13 | L08 DE1 | completion read by the current binding: accept impossible after clear/rebind/relaunch | E1 |
| 14 | L09 D2 | oversized test contract: plannable, never deliverable, cancel only | E1 |
| 15 | L10 DE1 | archived payload drift: continuation and the pod refused | register 1.4.14 |
| 16 | L10 DE2 | earlier manifest corrupt: complete and cancel refused, root holds the pod | E2 |
| 17 | L10 D2 | renderer defect inside a lifecycle transaction (needs a second defect) | E2 |
| 18 | L11 E1 | supplement to a Demand of a closed pod | E3 |
| 19 | L11 G1 | pod mid-create or mid-close: status names no pod step | E3 |
| 20 | L11 G7 | crash between config write and receipt retirement: orphan receipt | E3 |
| 21 | L12 D1 | hand-edited projection page: `workspace-maintenance` stays in status for ever | E2 |
| 22 | L13 DE1 | Codex: any fault is stuck, no way out told | register 1.4.14 |
| 23 | L13 G4 | Codex 16 KiB send-return refusal has no way out written | register 1.4.14 |
| 24 | L14 F8 | `privacy-violation` and `output-boundary` refusals carry no guidance | E2 |

## 3. Row × layer

**Codes:**
- S: seen. The generator reaches the state and the property fails there.
- X: seen with an extension. The cell names the missing generator step and its cost.
- N: not seen, with the reason.
- [P]: proved by a probe. All other cells were classed by reading.

**Why A sees no row.** The aggregate's guards read only these facts (`src/governance/demand/model/*`, decider `demand-event-sourcing-decider.ts`):
- lifecycle;
- `awaitingDecision`;
- target and package identity;
- the phase table;
- claim reuse.

The aggregate has no dependency, prompt-size, claim-holder, window, board, archive or pod fact. Its own escape is always open: `evidence.record-managed-evidence` is admitted in any active state, and no production code issues `lifecycle.escalate-demand`. So the only meaningful A property is "the frontier's template is admitted" (s8 P6), and no ruler row breaks it.

| # | Row | A | B | C |
| --- | --- | --- | --- | --- |
| 1 | L01 F3 | N: no fact | N: crash | N: crash |
| 2 | L02 D2 | N: no fact | N: host event (session start of an update) | N: host event |
| 3 | L02 G1 | N: no fact | N: host event; owner user is a named party | N: the chain sits on the same frontier in every status call (no artifact in the test root), and O1 passes it because the owner is the user |
| 4 | L03 E1 | N: no fact | N: host timing (20 s) | N: host timing |
| 5 | L03 E3 = L11 D3 | N: no fact | S [P]: B2, and the enumeration finds it without being told | X [P]: remove the worktree, prune it and delete its branch inside a snapshot (~25 lines). The oracle must follow the inspect steps |
| 6 | L04 A1 | N: no fact | N: host value mapping (`needs_input`) | N: host event |
| 7 | L05 D1 | N: no fact | N: next falls back to `requirement-authoring`, owner user. Only an object-liveness clause (O2) would see it | N: same reason. O2 plus a supplement after cancel would see it |
| 8 | L06 D2 | N: aggregate admits the prepare | X [P]: B3. Needs a target-graph generator with dependsOn and supersede (~60–80 lines) and a "blocker names an object without a frontier" clause | X: a second repository (or two implementation targets), dependsOn and a replacement; not probed, the fixture has one product repository |
| 9 | L06 D3 | N: no fact | N: crash | N: crash |
| 10 | L07 DE1 | N: no fact | S [P]: B1, and the enumeration finds it | X [P]: inspect with the session list empty for this window, then follow the steps (~40 lines) |
| 11 | L07 DE2 | N: no fact | X [P]: B6. Needs an interruption fact, "claim still held after the outcome commit" (~20 lines); a reachable-only generator excludes it | N: the interruption falls in a gap of milliseconds |
| 12 | L07 DF2 | N: no fact | N: crash, on the service path | N: crash |
| 13 | L08 DE1 | N: no fact | N: escalate and blocked are admitted, and the stop record may still come; not stuck for ever under O1 | N: same; the chain shows 7 `target-completion-pending` refusals that are waits by design |
| 14 | L09 D2 | N: no fact | X [P]: B4. Needs a size dimension on the test contract (~30 lines) | X [P]: two steps × 3 fields × 11,000 characters. Plan committed, next = prepare, prepare refused `prompt-capacity`, second test target refused `test-target-open` |
| 15 | L10 DE1 | N: hand edit | N: hand edit | N: hand edit |
| 16 | L10 DE2 | N: hand edit | N: hand edit | N: hand edit |
| 17 | L10 D2 | N: second defect needed | N: second defect | N: second defect |
| 18 | L11 E1 | N: no fact | S [P]: B5, a joint generator over the status actions and the continue facts. Both decisions already read those facts | X: complete a Demand in a pod, close the pod, publish a supplement; the chain cancels its pod Demand instead (~60 lines); not probed |
| 19 | L11 G1 | N: no fact | N: no next for the pod object. O2 would see it | N: same |
| 20 | L11 G7 | N: no fact | N: crash | N: crash |
| 21 | L12 D1 | N: hand edit | N under O1: reconcile is admitted. O3 would see it with a hand-edit fact | N under O1 [P]: reconcile preview is ready with zero steps, apply is `no-op`, and afterwards status still lists `workspace-maintenance` and the projection is still `unsafe`. Seen under O3 in the chain itself |
| 22 | L13 DE1 | N: no fact | N: Codex host, which the layer does not model | N: Codex is not in the chain |
| 23 | L13 G4 | N: no fact | N: a missing sentence, not a state | N: same |
| 24 | L14 F8 | N: no fact | N: a missing sentence, not a state | N: same |

**What the probes at C showed beyond the table:**
- **The route alone hides L07 DE1.** At the landed state the route's `next` is `implementation-target-result-import`, owner target. That passes O1's waiting clause although the target window is gone. The dead end shows only in the inspect steps:
  - release-claim is admitted;
  - record-outcome is refused with `target-phase:host-effect-accepted`;
  - prepare is refused with `target-phase:host-effect-accepted`.
- **The status head hides everything at C.** In the chain environment the head of every status `next` is `runtime-artifact-unavailable`, owner user, no tool, because the test root has no built artifact (the same frontier as row 3, from another cause). A property that reads only the head passes at C without looking at anything.
- **Status and inspect disagree for L03 E3.** Status names `window-launch` for the claim-holding window, while inspect names "release the claim first".
- **The chain's own states.** I counted 699 tool calls with 41 distinct `next` tuples. 448 results named a Controller tool. For each, I looked at the chain's next call of that tool in the same scenario:
  - admitted 344 times;
  - refused 36 times, all of them deliberate wrong inputs or waits by design;
  - not called 68 times.

  An oracle that counts a refusal as a dead end therefore raises 36 false alarms here and finds no ruler row. Blocked previews (21 results) carry blockers, not a step, so they must be left out of the oracle.

## 4. Price

No layer sees more than half. B is the cheapest layer that sees any row, so it is priced in full. A is cheaper to build but sees none, and C is priced for contrast.

**Layer B, full (all six B rows).**

*Generator:*
1. Window facts × claim phase × transport, exhaustive. With three reachability rules this is 195,840 states. The rules are:
   - a claim is held only in delivery-prepared, in a host-effect-accepted phase with a landing, or in a host-effect-indeterminate phase without one;
   - a claim on a window that is not registered is orphaned;
   - unknown or unobservable presence means "observe first".
2. A target graph: two or three implementation targets with dependsOn and one supersede (L06 D2).
3. A size dimension on the test contract (L09 D2).
4. One interruption fact: the claim is still held after an outcome or result commit (L07 DE2).
5. A board × pod join (L11 E1).

*Oracle:* run the named steps in order against these checks:
- `decideEndpointCommand` (release-claim);
- the phase table (`wakeflowTargetPhaseAdmission`);
- `derivePrepareBlockers`, `deriveRearmBlockers` and `deriveClaimBlocker`;
- the outcome guard. It is not exported (`assertOutcomeRecordable`, `src/capabilities/delivery/service.ts:1624-1642`). My probes restate it in one line, and that copy can drift. Exporting it is a tracked change;
- `deriveContinueBlockers`;
- `renderDeliveryPortablePrompt`.

A state passes on any of these:
- the step is ask-user;
- there are no steps;
- the blocker names an object that has its own frontier;
- the owner is user, target or test, and that party has a step.

The last clause is stricter than the briefed escape clause, which hides L07 DE1.

*Lines:*
- The scratch versions measured 138 lines (enumeration plus oracle) and 200 lines (six row probes).
- A gate-quality window part, built on T0a's enumeration (s8 #11), would be about 150–200 lines.
- Full B, with the target-graph and board × pod generators and a suppression table, would be about 400–550 lines.

*Run time:*
- Measured: four enumerations, 1.34 M states, 1.14 s, on a machine loaded by other agents.
- One reachable enumeration with its step oracle takes about 0.2 s, which fits level 0 (1 s).
- One oversized render costs about 150 ms, so the size cases stay few. Full B fits level 1 (20 s) with room.

*Rows that stay invisible:* 18 of 24.
- Crashes, 4: L01 F3, L06 D3, L07 DF2, L11 G7.
- Host events or the Codex host, 5: L02 D2, L02 G1, L03 E1, L04 A1, L13 DE1.
- Hand edits, 3: L10 DE1, L10 DE2, L12 D1.
- A second defect, 1: L10 D2.
- A missing sentence, not a state, 2: L13 G4, L14 F8.
- Object liveness, which O1 cannot express, 2: L05 D1, L11 G1.
- Not stuck for ever, 1: L08 DE1.

*False alarms, measured on the window part* (the state counts include dimensions the rows ignore):

| Generator | Failing states |
| --- | --- |
| Free (any phase may hold a claim) | 197,632 of 472,320 |
| With the claim rule | 73,216 of 195,840 |
| With all three rules | 40,448 of 195,840, in 3 families |

The three families under all three rules:
- L07 DE1, a ruler row: 3,584 states.
- L03 E3, a ruler row: 12,288 states.
- An unregistered window still holding a claim on a landed delivery: 24,576 states. Release is admitted because the claim is orphaned, then record-outcome or prepare is refused for host-effect-accepted. Its reachability is undecided: decommission refuses while a claim is held (`src/capabilities/endpoint/decide.ts:239`), and I found no other path.

The free generator adds four more phases holding a claim: rejected, result-reported, accepted without a landing, and indeterminate with a landing. Each needs an interruption or is contradictory.

Waits by design on the route side each need a clause:
- a dependency that is still moving (B3 control);
- `window-claimed` by another live delivery;
- an indeterminate delivery inside the landing silence (needs time as a dimension);
- review-blocked with `waitingOn`;
- awaiting the user;
- a missing checkout whose branch is kept (ask-user, C probe);
- a working window with nothing landed (no steps, B control).

**Layer A** (s8): 300–500 lines (about 600 with P1–P7), 3–8 s, level 1. It sees 0 of 24.

**Layer C.**
- *Generator:* the chain (32 scenarios: 231 s in my instrumented run, 207 s in the durations table), plus one hand-written extension per row, each inside a workspace snapshot. My instrumentation is 69 + 347 lines.
- *What it adds:* each extension is the row's own regression test, so C sees no row that a level 2 per-row test would not. It sees 0 rows natively and 5 with extensions.
- *Run time:* level 3. A property run would at least double the chain's time.

## 5. Recommendation

I recommend building no generic dead-end property as a gate test now. No layer sees more than half of the ruler, and 18 of the 24 rows are invisible to all three layers: they come from crashes, host events, hand edits and missing sentences, or need an object-liveness form that this property does not have.

The money is better spent in two places:
- **The E and N1 batches' per-row tests.** They must be written anyway, and each is one or two calls at level 0 or 2.
- **One small level-0 test beside T0a's window-judgment enumeration.** It runs every judgment's step list in order against the admission decisions (endpoint decide, phase table, outcome guard) under the three reachability rules. It takes about 150–200 lines and about 0.2 s.

Two of the six visible rows sit exactly on the seam that ADR-0035 names. The judgment is in the execution group (`application/observation/window-judgment.ts`) and the steps are in the host layer (`claude-code-window-steps.ts`), while the admissions are in the core (phase table, delivery decide) and in the endpoint decide. No single side's tests can see that seam; the enumeration found both rows without being told.

**The strongest argument against.** A joint B generator over targets, claims, windows, board and pods would guard the next dead end of this kind, which per-row tests cannot. The enumeration itself turned up a family nobody had listed, and the window-only test sees just 2 of 24. My answer is that the joint generator's reachability rules restate the services' claim and phase rules inside the test, and the measured false alarms show that this restatement is most of the work. Until those rules are derived from the same tables, the generator drifts with every service change.

**Expected-failure table for the recommended window test.** Every entry fails today, and the named batch empties it.

| Key | Slot | Generated state | Refusal today | Evidence |
| --- | --- | --- | --- | --- |
| L07 DE1 | E1 | claim held on a landed delivery (delivery-prepared with a landing, or host-effect-accepted); window absent and not resumable; tmux and desktop, implementation and test | record-outcome `target-phase:host-effect-accepted`, then prepare the same | B1; enumeration 3,584 states; C probe |
| L03 E3 = L11 D3 | E3 | claim held; window present; pod checkout gone; branch gone or unknown | release-claim `claim-active` (presence alive); then record-outcome and prepare as above | B2; enumeration 12,288 states; C prefix probe |
| (undecided) | none | unregistered window holding a claim on a landed delivery | record-outcome or prepare `target-phase:host-effect-accepted` | enumeration 24,576 states. Leave it out until its reachability is decided |

If full B is chosen instead, add these rows:

| Key | Slot | Generated state | Refusal today | Evidence |
| --- | --- | --- | --- | --- |
| L11 E1 | E3 | pending supplement attached to D; D archived in pod P; P closed (no pod record) | continue `pod-unknown:P` | B5 |
| L06 D2 | N1 | T2 dependsOn T1; T1 superseded; T2 planned | prepare `dependency-pending:T1`, and T1 has no frontier | B3 |
| L09 D2 | E1 | planned test target whose rendered prompt exceeds 65,536 characters | prepare `prompt-capacity`; a second test target `test-target-open` | B4; C prefix probe |
| L07 DE2 | E1 | host-effect-rejected while the same delivery still holds the claim | rearm `window-claimed:<own delivery>`; release-claim `claim-active` on a live window | B6 |

N1 has a handback in this lanes directory, but on 1dbb633b L06 D2 still fails.

## 6. What could not be determined

- **The unregistered-window family.** I did not settle whether an unregistered window can still hold a claim on a landed delivery.
- **Importing after L07 DE1's first step.** The C probe's release-claim was admitted, and I did not follow whether the target could still import with its old fence after that.
- **tmux at C.** The chain runs only the desktop combination, so the tmux side of rows 5 and 10 rests on B1, B2 and the enumeration.
- **L06 D2 and L11 E1 at C.** These were not probed: the fixture has a single product repository, and the chain cancels its pod Demand rather than completing it.
- **O2 and O3.** Neither was priced. By reading, O3 would see L12 D1 (probed at C) and probably L12 D3, and O2 would see L05 D1 and L11 G1.
- **Frequency.** There is no usage data on how often real use reaches the rows that stay invisible here.
- **Line counts.** The gate-quality line counts are estimates from the scratch files; nothing gate-quality was built.
- **The outcome guard.** It is restated in the B probes. The C probes agree with it for host-effect-accepted only; other phases were not exercised through the service.

**Scratch files** (all in `.build/t0c/` of the worktree, untracked): `b-probes.test.mjs`; `b-enumerate.test.mjs` and `b-enumerate-report.json`; `make-instrumented.mjs` and `probes-appendix.js`; the generated `scenarios/`; `chain-log.jsonl` and `chain-run.txt` (full run); `chain-log-prefix.jsonl` and `chain-prefix-run.txt` (prefix run).
