MUST-FIX 1 / SHOULD-FIX 3 / NIT 4 - LAND AFTER 4 FIXES

Independent review of `w-rounds.patch` (sha256 `bb393e3d4243…`) on `80a61262`. Reviewer: Opus, effort high. Nothing in the development tree was changed.

## Findings

### MUST-FIX

**M1. `walk.wrong-step-way-out`, `tooling/live/rounds/walk-1.4.12.ts:180`: `{ kind: "landing", delivery: 5 }`.**
This checks the H41 redo by a fixed ordinal, but the redo happens only under some conditions.
- When Stop or session-end wins at the kill, the decisions say the redo is scored unseen, and the setup says the same at line 153. The Demand then has no delivery 5. `landing` returns not-observed ("the Demand has no delivery 5", `round-predicates.ts:876`). `rowVerdict` (`round-check.ts:124`) turns any not-observed assertion into a not-observed row. So the whole row loses its verdict: escalation, replacement, carry and the stop after completion all go with it. That is the walk's main H23/D20 row.
- When `walk.implementation-to-test-delivery` used its rework branch (setup line 99), the ordinals shift: implementation, rework, Test, retry, replacement, redo. Delivery 5 is then the replacement, so the assertion passes on the wrong delivery and the redo (6) is never checked.
- The file already treats the redo as conditional: it left out the compilation's `TR decision=request-another-attempt` for this fold. L(5) needs the same treatment.
- Smallest fix: delete the line. The `redo` attest already asks for "both landing rules agreeing at its actual ordinal", and the header asks for actual ordinals to be captured.

### SHOULD-FIX

**S1. `desktop.quick-demand`, `desktop-1.4.12.ts:128`: "If PB is still stale with a live old process, the owner authorizes its archive and restore before sending."**
- This step is not in the decided list or in the compilation's K3.
- The code does not call for it. On the desktop transport (`restartInPlace: host-next-message`), `staleActs` (`window-judgment.ts:293`) fires only while the window holds delivered work in flight. An idle, unclaimed stale PB is judged as if it were current, and `windows-and-pods.md:127` says the same. C never asks for this.
- The owner would be acting on a judgment that is the driver's, not C's. That conflicts with the header line "C and F use app tools only as directed by the workflow", and it would hide what the row exists to show: a quick delivery to a window the host refreshes on its next message.
- Fix: delete the sentence.

**S2. `desktop.user-choices-on-relaunch` (`desktop-1.4.12.ts:198`) contradicts the header's first D19 sentence (`desktop-1.4.12.ts:23`): "A row that needs a dispatch to finish runs with its product window in auto mode."**
- K6 has to finish a delivery to PA while PA is in manual mode, because the decided permission-card pause needs manual mode.
- A driver who follows the header literally would switch PA to auto first, and the card fold would never happen.
- The row can still be walked, because on desktop the owner answers the cards. The two texts just disagree.
- Fix: add one sentence to K6's setup: "This delivery runs in manual on purpose; it finishes because the owner answers its cards." Alternatively, qualify the header sentence for owner-answered cards.

**S3. `planning.dependency-gap-and-independent-escalation`, `tmux-1.4.12.ts:282`, and attest `effects` at line 335: "Have C preview the same drafts to relay effects too" / "Did D and C relay effects verbatim …".**
- Untraced on C's side. `effects` appear only in the Design skill (step 4) and in `src/capabilities/requirement/`.
- The Controller skill and its references have no step that previews a Design draft and no rule about relaying effects. The only Controller-side mention is the "not verified" line of gate-log §13.365.
- As written, the setup has the Controller call `publish_requirement` on Design's drafts, which is a step no shipped text gives it. A "no" on C's half would then fail T7, a row of more than an hour, for a promise no text makes.
- Fix: drop "Have C preview the same drafts to relay effects too" and make the attest about Design only. If the maintainer wants C's half, keep it as a note.

### NIT

- **N1.** `walk-1.4.12.ts:106`: `landing delivery 2` is meant as Test's landing. After a rework it is the re-implementation's landing. It still passes, and the `contract-cites-checks` attest covers Test's actual ordinal. A comment would help: "2 = Test unless rework moved it".
- **N2.** `docs/references/maintainer-tools.md:735-739`: the three-item list is in English inside a Chinese section. The paragraph after it (line 741) is now stale: "四个文件的文件头带同一张清单" (seven files now; the new headers carry the decision-6 exception), and "走查里驱动者只在两处以使用者的身份回答" (the new walk scripts four answers). Reword both in Chinese.
- **N3.** `tmux-1.4.12.ts:254` (T6) and `walk-1.4.12.ts:96` (A2): "close its pane" while the window is busy. The header forbids typing into a pane whose prompt is not empty, so `/exit` cannot be used there. Say "close the pane from tmux, not with /exit".
- **N4.** `tmux-1.4.12.ts:48-50` and `walk-1.4.12.ts:40-42`: the shared exception mentions "the owner-authorized archive", which has no meaning on tmux. It is harmless, and keeping the block identical across the three files has value.

### Untraced (host behaviour no code or text decides; not counted above)

- **T3 (`tmux-1.4.12.ts:155`), F14 cd into the sibling ledger.** Under auto mode the host may refuse or prompt on a `cd` outside the working directories. If the driver's Esc then lands on a Notification, `recordsSayAwaitingUser` (`window-judgment.ts:220`) makes P1 `awaiting-user/ask-user/dialog`, not `stalled/continue`. Watch for it and score it as a note.
- **T9 (`tmux-1.4.12.ts:370`), pre-locked pod checkout.** Under tmux the helper starts `claude --worktree <name>`, which "only locks that existing checkout" (`claude-code-agent-text-profile.ts:434`). Nobody has seen that start on a checkout the driver already locked. On tmux the host's own lock may already give "locked at registration" (`worktree-disposal.ts:109`). If the start is refused, T9 to T15 are blocked. On desktop the pre-lock is needed.
- **T5 repeated out-of-place resume adopting the live pane**, and **T16/T17 resumed-session mode carry under tmux.** The rows follow shipped text (`windows-and-pods.md`, launch values paragraph). I did not run the helper.

## Answers per question

1. **Premises (D19).** I walked all three rounds in order, carrying modes, bindings, claims, Demands and the scratch build forward.
   - Tmux: every row's setup can be produced from the state before it, and every dispatch that must finish runs on an auto window. T16 and T17 run in manual but do not need their dispatch to finish: the work is held, then cancelled.
   - Specific checks that hold:
     - In T2, T's draft makes stale T judge `ask-user/input-not-empty`, which matches the `draft-kept` attest. The never-conversed successor is then relaunched, so `binding T replaced` and `prompts T start 0` hold.
     - In T7 the import releases the claim (`result-review/service.ts:850`), so the cleared P1 is adopted.
     - In T12, T14 and K14, W1's judgments follow `relaunchMissingCheckout`.
   - Walk: sound except M1.
   - Desktop: sound except S1 (an added step) and S2 (a header conflict). K1/K2 follow decision 7. The refusal and the busy inspect are attests, so they do not need to land in a particular segment.
2. **Expectations against code.** Every judgment string traces to `window-judgment.ts`, including:
   - `stale/wait-for-turn` and `stale/return-to-session` (tmux helper)
   - `stale/ask-user/stale-holding-work` and `cleared/ask-user/cleared-holding-work` (desktop)
   - `checkout-missing/withdraw-delivery-and-launch`, `checkout-missing/ask-user/checkout-missing-window-open`, `absent-not-resumable/release-claim-and-launch` and `nominal/prepare-delivery`
   - `stalled/ask-user/nudges-exhausted` (`WINDOW_NUDGE_LIMIT` 3)

   Every `next` traces to the code:
   - `deriveNextActions` and `windowActionRoute` give `window-session-switched/user`, `stale-window-resume/user`, `window-session-cleared/user` and the late absent P4.
   - `callerNextFromActions` gives F `none` while a pod is being created or closed.
   - `deriveEndpointNext` gives `work-claim-recovery`.
   - `demandRouteNext` gives the delivery-planning step after replacement.
   - `podMutationNext` gives the pod frontiers.
   - The owner of `runtime-artifact-unavailable` is controller on tmux (`status-artifact-unavailable-owner.test.ts`).
   - Verify gives `nextOwner user` for an edited managed block (`verify-blocked-plan.test.ts:344`).
   - The refusal reason `runtime-artifact-outdated` comes from `wakeflow-artifact-identity.ts:82`.
   - A quick preview during pod close is a blocked preview (`pod-closing`, `wakeflow-public-mcp-quick-demand.ts:252`), so it is `ok:true`.
   - The implicit claim goes to the caller's pod (`demand/service.ts:182`).
   - `launchValuesNotConfigured` is null on adoption (`endpoint/service.ts:1109`).

   No contradiction was found. Untraced items are listed above.
3. **Checker visibility.**
   - Every `calls` filter is one the usage line carries (`resultFields`).
   - Inspections are slot-filtered only on primary windows. The pod rows omit the slot, as they must: after close, W1 is not in the configuration (`round-predicates.ts:551`).
   - The rounds contain no `saved`, so D18 is satisfied.
   - Conditional observations that the vocabulary cannot express became attests: K2 busy and refusal, and K9/K15 F `none`.
   - Every attest is phrased so that "yes" is the correct behaviour.
   - M1 is the one assertion that turns the whole row unseen on an accepted path.
4. **Decided list.** Tmux has 16 rows (T13 dropped), walk 5, desktop 12 (K8, K12 and K13 dropped). They appear in the order of compilation section 8. Kept rows keep their 1.4.11 ids; no new id reuses a retired one. The dropped folds (T7's last two, H51, K3's two) are absent. Additions are S1 and S3's C preview. The pre-lock mechanism and the moved attests are faithful renderings.
5. **Driver clarity.** Who acts is stated throughout: the desktop header gives every window action to the owner, and scripted answers are named in each row. The places a careful driver could misread are S2, S1 and N3.
6. **Headers.** All three files carry the same block (identical by diff):
   - the nine-item "no row lets the driver" list, carried from 1.4.11 and updated for the single deployment
   - the decision-6 exception
   - both D19 sentences

   The settings and memory comparison and the effort rules (K30) are in each header.
7. **Tests and catalogue.** `round-definitions.test.ts` pins:
   - per round: the ids and their order, the catalogue order, and that ids are unique and well-formed
   - per row: the class matches its assertions, every slot is declared, a Demand is named when a row reads one, and attest keys are well-formed
   - per round: one controller, one design and one test slot
   - coverage: every predicate and measure is used, and the list of kept-choice rows

   It does not pin transports, headers or setups. Results of the deliberate breaks, each restored:
   - Duplicate id (T2 takes T1's id): `defineRound` throws "row window.switched-routed-to-user: duplicate" at import, so `round-definitions.test` and `round-check.test` both fail to load.
   - A K2 assertion on undeclared slot `P1`: throws "…stale-work-restored-with-continue: slot", and the same two files fail.
   - `walk-1.4.12` removed from `LIVE_ROUNDS`: "each committed round keeps its pinned, unique row ids and the catalogue names each round once" fails, 13 pass and 1 fails. The orphaned file still compiles; knip, which I did not run, would be the other guard.

## What I ran and what I only read

**Ran**, in a scratch tree made from `git archive 80a61262`, with the patch applied (`git apply --index`, clean) and the root `node_modules` cloned:
- `tsc -b tooling/tsconfig.json tests/tsconfig.json` on Node 26.13.1: passed.
- `node --test` on all six compiled files under `tests/tooling/live/`: 20 of 20 passed, including both load-tagged files.
- `biome check` on the five changed TypeScript files: clean.
- `git diff --cached --check`: clean.
- The three breaks above, then restore and recompile: clean.

**Not run:** knip, the full gate, artifact tests, and any session, tmux server, `claude` or `codex` binary.

**Read only:**
- the decisions, compilation and hand-back
- register D18 to D21 and X40
- `round-vocabulary.ts`, `round-predicates.ts` (calls, binding, landing), `round-facts.ts` (slot scope) and `round-check.ts` (`rowVerdict`)
- the four 1.4.11 round files
- `window-judgment.ts`, `next-projection.ts`, the parts of observation `decide.ts` and `service.ts` that build next actions, endpoint `projection.ts` and `service.ts`, `pod-state.ts`, the quick-demand topology, the usage-record producer, and the host transport values
- the Controller and Design skills, `windows-and-pods.md`, `desktop-flow.md` and `planning-and-delivery.md`
- the tests cited above
