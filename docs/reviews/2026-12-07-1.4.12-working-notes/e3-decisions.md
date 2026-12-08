# E3: the maintainer's decisions on the design note and its critique (2026-12-07)

Inputs: `e3-design.md` (21 rows, rulings R1 to R11 and the L04 A1 mapping) and `e3-critique.md` (BLOCKING 4, SERIOUS 8,
MINOR 5). Where a decision below differs from the design note, the decision wins; where it says "as the critique says",
the critique's "Say instead" paragraph is the specification. Two points are the owner's and are marked so; the batches
that depend on them do not start before the answer.

## Decisions

1. **R1, the caller's pod as the default of create (the owner ruled yes on 2026-12-07).** Option (a): when the
   server recognises its caller as a pod's Controller, `create_demand` without `podId` opens in that pod; an explicit
   `podId` wins; an unrecognised caller gets today's behaviour. The caller is still not written into any commit - it
   chooses a value that already is one (`podId`). Conditions, all three in the batch: the cached caller is checked
   against the current configuration on every call, and a window no longer configured is unrecognised (critique M1); the
   head rule of decision 2; the comments that say "only for self judgment and usage" are amended to say what is true.
   The owner was told what this costs and accepted it: it bends the wording of ruling 6 of the 1.4.10 design, and
   `pod-closing` can then refuse a call because of who called.
2. **R2, other pods' frontiers: listed after the caller's own, never the head (critique B1, M2).** For a caller
   recognised as a Controller, `nextActions` keeps every Demand frontier and recovery; the caller's own pod's come
   first; `next` is the first item of the caller's own pod, else the "nothing for you" form. Pending packages are
   listed; one is the head only when the caller's pod can take it. For any other caller (Design, a product window, an
   unrecognised one) nothing changes. Pod-lifecycle routes go to the primary pod's Controller, as the note says.
3. **R3, quick Demand from a pod's Controller: the same default (the owner ruled yes on 2026-12-07).** The caller's pod, the plan carries that pod's checkout and receipts, and the preview names the
   pod and its branch (critique M4: this is more than 6 lines; size it honestly). H14 closes with the batch.
4. **R4, a present desktop window whose checkout is gone: an ask, not a rendered archive.** The judgment asks the user
   on a transport that cannot close a present window by itself. The difference is a transport fact in the judgment's
   transport value (the tmux helper closes a pane; the desktop app archives a session only with the user's agreement),
   never a check of the transport's name. After the user agrees the Controller archives as the "Close" paragraph of the
   desktop flow already says, the window is then absent, and the existing absent rows apply. The sentence "never
   archive a pod's window while the pod is open" gains its one exception in words (the checkout is already gone and
   the user was asked). Wakeflow renders no `archive_session` step in this version: what the app does to the branch
   and the directory when it archives a session whose checkout is missing, and whether such a session gets its
   checkout back on its next turn, are unmeasured (design section 6, rows 3 and 7); both become rows of the version's
   desktop round, and the automatic step is registered as a candidate for after it. tmux keeps close-then-launch.
   L11 A1 follows L04 C1 (same row of the judgment).
5. **R5 and the shape of L03 E3 (critique B3).** In the checkout-missing row, a held claim is looked at before
   anything is released, with presence present or unknown (status never knows presence): a claim whose delivery has
   landed gets an ask with a new reason; a claim whose delivery has not landed needs no ask - the steps record
   `rejected-before-send` and then go on as the row does without a claim. The ask's guidance names the admitted exits:
   cancel the Demand; or, once batch E1a's exit for a landed delivery on a relaunched window exists, that exit. The
   batch runs after E1a and E2a. If E1a stopped short of that exit, the landed half is registered as a dead end with
   the batch that closes it, and the guidance names cancel only. The test walks in and out (decision 12).
6. **R6, L14 F5: out of E3, register only (critique S4).** Its reach is an agent acting out of bounds; the helpers
   keep `--text`.
7. **R7, H21: carrier (i) only (critique B4).** The register and replace results carry the launch values whose source
   is not `configured`, once, at the relaunch. Nothing at dispatch: the delivery slice reads no launch value
   (ADR-0035 item 3), and a reminder at every dispatch is what H17 ruled out.
8. **R8, X40's effort step: no step in this version (critique S3).** Whether the app shows a card for a session it
   did not start is a row of the desktop round; X40 stays registered with that row as its condition.
9. **R9, L11 D2: the schema sentence.** No blocker (ADR-0031).
10. **R10, J6's remainder: out, to 1.4.14.** The failure rule of 1.4.11 already leads through verify to the reconcile
    step.
11. **R11, the cleared half of L03 G1: the helper gains the form of `--undo-clear` that sends no phrase** (tmux; about
    5 lines; desktop has no way back, X38), and the judgment uses it where the delivery has not landed.
12. **Tests walk in and out (critique S7).** Every dead-end row's public-tool test ends at an admitted step (a
    prepare, a landing, a claim), with records from the observed fixture and bindings from the public tools.
13. **L03 C1 (critique S1).** The endpoint's `next` names `work-claim-recovery` only when the judgment's action begins
    with a release, or the claim is a releasable orphan; otherwise it follows the judgment. The pinned holder-ended
    case then names no recovery; the test recovers the session and the delivery lands.
14. **L03 D2 (critique S2).** `resume` adopts a pane only when a session-start record names that pane's own process;
    otherwise it prints `pending`. Test through the observed fixture: an old record plus a live pane gives `pending`.
15. **L11 E1 (critique B2).** The predicate reads the parent archive's manifest `podId`, as continue does; the action
    is marked only when that value is a pod no longer configured: owner user, no tool, the code in a member the status
    result already has; plus the `pod-unknown` guidance. No `blockers` member is added to status actions.
16. **L04 A1.** `needs_input` from the app's session row maps to a blocking screen; a row without `state` keeps
    today's behaviour; the clause says the value also covers the side chat. Implemented now, verified by a row of the
    desktop round (design section 6, row 2) - unverified until then, and said so.
17. **The step-input `condition` (critique M3).** The list of window conditions moves beside the judgment's actions
    and reasons in the contracts vocabulary, with its three test imports; the port and the hosts then read it there.
18. **The judgment batch also takes register H33 and H34** (found by batch T0a's product enumeration): the stale row
    holds only when it acts; a cleared window holding a claim on a blocking screen is asked first. Each deletes its
    named exception in `tests/application/observation/window-judgment-product.test.ts`, and the entry `L03 E3` of the
    step-admission test of batch T0c is deleted by the same batch.
19. **Host facts the batches must read before they settle (critique S5).** The CLI changelog at 2.1.339: the desktop
    app sends an automatic "continue" after a restart, a sleep or a usage limit - an outside prompt for the stalled
    rule and for anything that counts nudges, and possibly a second "continue" beside H31's kept one; and worktrees
    are no longer removed while work was just saved or the session was launched in them. Neither is measured here:
    one row each in the desktop round. E1a is told the first before it settles its nudge counting. X32's sentence
    narrows "do not retry" to refusals instead of adding a sentence beside it.
20. **Probes before the caller's pod batch.** Read-only first: the usage records of the 1.4.11 rounds in the two
    disposable round workspaces show, per call, the role and the pod placement the server resolved - whether a second
    pod's Controller was recognised on tmux and on desktop. What that cannot show becomes a row of the tmux round (run
    before the gate) and of the desktop round.

    Result (2026-12-07, `e3-caller-records.md`): the records cannot show it on either transport. tmux workspace:
    829 records, every recognised call in the primary pod (460 controller, 12 design, 8 product, 21 test); the one
    worktree pod of the 1.4.11 round had only its product window launched, and that window made no tool call.
    desktop workspace: 62 calls since the `pod` field exists, all recognised, all primary. A pod's Controller starts
    in the same directory as the primary Controller, so only the parent-process path tells them apart, and it has
    been seen working for primary-pod windows only. So: E3a's test builds the two-pod case from real observer
    records with chosen process ids, and a tmux probe with a real second-pod Controller (launch, bind, one status
    call, read the usage record) runs before E3a is landed - not only in the round.

## Batches and order (replaces section 4 of the note)

| Batch | Rows | After | Notes |
| --- | --- | --- | --- |
| E3b judgment and endpoint | H31 + L03 G1 (with decision 11's use), L03 E3 + L11 D3 (5), L03 C1 (13), `condition` (17), H21 (7), H33, H34 (18) | E1a, E2a | walk-out tests; deletes the T0c entry and two T0a exceptions |
| E3a caller's pod | L06 G1, L11 G2, L12 E2, H14 (1, 2, 3) | N1, E2a, E2b | parallel with E3b only if E2a's "routes follow the action" is on the base |
| E3c helpers and desktop | L03 D2 (14), L03 E1, L04 C1 + L11 A1 (4), L04 G1, L04 G4, L04 A1 (16), X41, X32, the no-phrase `--undo-clear` (11) | E3b | both helpers; `helpers:build`; no X40 step, no L14 F5 |
| E3d pods and status | L11 G1, L11 G7, L11 E1 (15), L11 D2 sentence (9), L11 G6 test, L02 G1 | E3a (or E2a and E2b if E3a waits) | `refusals:build`; J6 to the register |

Cut first, in this order: L04 G4, L02 G1, L11 G6 (the tmux round's pod-close row then records the command). Not cut:
H31, L03 E3, L03 C1, the caller's pod once ruled.

## For the register and the roadmap when E3 is ruled in the tree

- J6: slot to 1.4.14 (decision 10). L14 F5: its U-section line stays as registered (decision 6). X40: note decision 8.
- New candidate entry: the rendered archive step for a present desktop window whose checkout is gone, after the
  desktop round's rows (decision 4).
- Rows for the 1.4.12 rounds: design section 6 rows 1 to 8 as amended here, plus the automatic "continue" and the
  worktree-removal change of 2.1.339.
- H14: closes with E3a (decision 3).

## Asked of the owner

- R1 and R3 together: may a recognised pod Controller's create and quick Demand default to its own pod?
  Answered 2026-12-07: yes for both ("按你建议的，两处都默认自己的执行组").
- Told, not asked (changeable): decision 4 (an ask instead of a rendered archive), decision 7 (nothing at dispatch),
  decision 8 (no effort step), decision 6 (`--text` stays).

## Amendments (2026-12-07, when the batch briefs were written)

- **Decision 11 lands with its use, in E3b.** The batch table put the helper's no-phrase form of `--undo-clear` in E3c
  and its use by the judgment in E3b, which runs first: a judgment step would have named a helper form that does not
  exist yet, and E3b's walk-out test runs the real helper. The form (tmux helper, `helpers:build`) moves to E3b.
- **Decision 17 is dropped for this version.** The step input's `condition` had one reader, the desktop renderer's
  archive step, and decision 4 removed that step. Nothing in 1.4.12 reads the judgment's condition below the
  application layer, so the member is not added and the list of conditions stays where it is. It moves to the
  contracts vocabulary with the batch that gives it a reader (register X44, the candidate archive step).
