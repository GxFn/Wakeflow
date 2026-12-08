BLOCKING 4 / SERIOUS 8 / MINOR 5

# Critique of the E3 design note (e3-design.md), 2026-12-07, read-only, Opus at xhigh

Base: `dev/1.4.12` working tree, committed head 1dbb633b's code (src/ unchanged since). Host sources: the CLI changelog (to 2.1.339,
dated 2026-12-07), the desktop page, and the session-tool descriptions as offered here (read, never called). Nothing was built or run.

## BLOCKING

**B1 - R2 "drop other pods' frontiers" leaves a Demand that nobody's `next` names (desktop).**
- Sequence: pod P1's Controller C1 claims D1 in P1 (E3a default). The user archives or deletes C1's desktop session. The primary
  Controller C0 calls status. Status passes `observation: null` (observation/service.ts:973-974) and desktop has no record that says a
  session is gone (claude-code-host.ts:95-108, `sessionEndMeansGone` false), so C1's window judges `nominal`: no window route. R2 drops
  D1's frontier and recoveries for C0. `pods[]` shows `activeDemandId` (service.ts:1276-1300), but no action names an owner or a tool.
- Second case: the primary pod is busy, P1 is free and C1 is gone: "listed only when the caller's pod is free" hides the pending package
  from C0, and P1's windows are not routed either (`podActive` = primary or an active Demand, service.ts:1443-1445).
- The design's argument against ranking-after is wrong. N1's owner-aware choice is `movableFrontier` in kernel/next-projection.ts, inside
  one Demand's route. n1.patch does not touch observation/decide.ts, where status takes `actions[0]` (decide.ts:421-432).
- Say instead: keep other pods' Demand frontiers in `nextActions`, ranked after the caller's own, and skip them when choosing the head
  (`nextFromActions` takes the first item of the caller's own pod, else NO_NEXT). L12 E2 is closed (no other pod's step in `next`), and
  nothing disappears. Same rule for pending packages: list them, and head only when the caller's pod can take them.

**B2 - L11 E1's predicate hides every ordinary supplement attach.**
- "The parent's archive is not in the archived observation" is true for every primary-pod parent. The observation keeps only archives of
  configured *worktree* pods and reads nothing when there are none (governance/observation/archived-demand-observation.ts:18-26, :166,
  :176), and is capped (64 snapshots, 1024 manifests). Every one-pod workspace would get owner `user` + `pod-unknown` on `supplement-attach`
  (observation/decide.ts:238-248), so an admitted step is withdrawn from the Controller. Status `nextActions` items have no `blockers`
  member (`additionalProperties: false`, wakeflow-status-result.schema.json:386-398), so "blocker pod-unknown" is an unbudgeted schema change.
- Say instead: read the parent archive's manifest `podId`, as continue already does (`archivedPodId`, demand/lifecycle.ts:1753 ->
  demand/decide.ts:363-364). Mark the action only when that `podId` is a string that is not in the config. Owner `user`, tool null, the
  code in `reason` or in a status field that already exists. Plus the `pod-unknown` guidance. The test walks out: Design withdraws,
  publishes standalone, and the claim is admitted.

**B3 - L03 E3: status still names the refused path, and the answer path is refused until E1a's DE1.**
- The fix keys on "a present window holding a claim". Status never knows presence (observation null, service.ts:973-974), so status keeps
  `release-claim-and-launch`, and `windowRoutesOf` turns every `checkout-missing` into `window-launch` (service.ts:1039-1041). That is
  T0c's disagreement, unchanged. Even after E2a item 4 (route follows the action), the action is still the refused one.
- Row 5 is reached only when presence is not absent (rows 3-4 catch absent, window-judgment.ts:298-307). The predicate must be `claimHeld`
  inside the `checkout-missing` row, with presence present or unknown, not "present".
- After R5's ask, the design names no admitted path. (1) `cancel_demand` is admitted unless a review result is pending, and releases the
  claim and withdraws the package. (2) Close the window (tmux `close`; desktop archive, with consent). Row 4 then gives
  `release-claim-and-launch` (or `checkout-branch-exists`). Step 2 of `releasingClaim` (record outcome) is refused
  `target-phase:host-effect-accepted` for a landed delivery until E1a item 2 (L07 DE1) lands, and E1a may stop and report.
- Say instead: the ask's guidance names cancel (and close-then-relaunch only for a not-landed delivery). A not-landed claim can skip the
  ask: record `rejected-before-send` first, then launch. E3b runs after E1a and E2a. The test walks out to an admitted `prepare_delivery`.
  If DE1 stops, register the landed half as a dead end, with the batch that closes it.

**B4 - R7 (ii) puts launch values into the delivery slice, on a premise that is half false.**
- The delivery slice is core. ADR-0035 item 3 names 启动取值 (launch values) in the same violation sentence as transport names
  (docs/decisions/0035-layers-and-responsibilities.md:33). Item 9 (:47) lets core reach such facts only as route facts.
- "Both live misses happened at dispatch, not at relaunch" is false for §13.351 row 3: the relaunch turn missed it too
  (open-items.md:1060). (i) would have carried it there.
- §13.354 item 1 (open-items.md:1061) was an unarchive: no relaunch, so no `launchValues` at all. (ii) catches it only by reading the
  session's observed mode at every dispatch, which points at the user's own choice each time. H17 says not to (open-items.md:1039).
- Say instead: (i). The register/replace result (execution group) carries the non-`configured` entries once, at relaunch. The register
  lists the launch result first (open-items.md:1060, 1984). A dispatch-time mention goes to the user (H17) and, if allowed, arrives as an
  opaque executor note, not as a delivery read.

## SERIOUS

**S1 - L03 C1: the cited pin is the holder-ended case, and the proposed predicate keeps it.**
- tests/capabilities/endpoint/inspect-judgment.test.ts:293-315: tmux window, `session-end` recorded, judgment `absent-resumable` /
  `recover-session-and-continue`, next `work-claim-recovery`. That is the holder-ended half, which the design calls fixed. The fix
  "names recovery only for a claim release-claim would admit" includes `state.holderGone` (endpoint/decide.ts:277-281), so the pin is
  unchanged and "invert the pin" contradicts the fix. Following that `next` releases the claim of a resumable window, which leads into
  the L07 DE1 dead end. The row is open, not narrower.
- Say instead: endpoint `next` names `work-claim-recovery` only when the judgment's action starts with a release
  (`release-claim-and-launch`) or the claim is a releasable orphan (`releasableOrphanWorkClaims`, workspace-observation.ts:1269).
  Otherwise it follows the judgment. Test: the pinned case gives no recovery next. Then recover, and the delivery lands.

**S2 - L03 D2: the adoption check accepts the resumed session's old SessionStart.**
- `adoptionCandidate` proves a pane with `sessionStartRecord(sessionId)` = the latest record for that session id
  (tmux.mjs:1372-1374; shared/hook-records.mjs:137-138). A resumed session already has its original record, so a second `resume`
  "adopts" before the resume's own SessionStart. It prints an observation with the dead process's `hostProcessId`, and `relocate`/`mark`
  bind that. hook-records.mjs:156-157 says the evidence of a resume is a *new* record.
- Say instead: adopt only when a session-start record names that pane's claude pid (`hostProcessId`), else print `pending`. This is also
  what makes L03 E1's "rerun prints the complete observation" true. Test with the observed fixture: an old record plus a live pane gives `pending`.

**S3 - R8 (effort step) decides what the register says to measure first.**
- X40's remainder: "先量这一条，再定步骤" - measure whether the app asks for a session this one did not start, then decide
  (open-items.md:1978). The tool description says the app asks the user for a higher effort or for any session it did not start, so it
  may well mean one card per relaunch. The strongest case for the step: since the takeover drops effort (open-items.md:1976), no configured
  effort reaches a desktop window. That case is still not a ruling.
- Say instead: live row 4 before implementation. No step in E3 unless the probe shows no card. If a card appears, the user decides.

**S4 - R6 / L14 F5 is a rule-3 row; removing `--text` is a rule the row does not ask for.**
- The verification puts its reach at "an out-of-bounds Controller or agent", rule 3, register only (D0-row-dispositions.md:265, :306). The
  roadmap kept it, and D0 did not move it (:323). Removing the option breaks the documented usage (claude-code-agent-text-profile.ts:141,
  desktop-transport.md:186), and because a rebuild is a deployment, long-lived Controllers holding that text get `argument-unknown`
  mid-Demand.
- Say instead: register only, or keep the row and change nothing in the helpers until a real occurrence.

**S5 - Host facts missed or misdated (the design says it read 2.1.334-2.1.339 and cites nothing from 2.1.339).**
- 2.1.339: the desktop app sends an automatic "continue" after a restart, sleep or usage limit. ADR-0035's step table names the host gap
  "a cut-off turn is not retried" for "recover and continue" and "let it continue" (0035:85, :88). On desktop the host is building here.
  Consequences: H31's kept nudge (landed case) may double the app's continue. The app's prompt is an outside prompt for `stalled`
  (window-judgment.ts:265) and for the nudge matching L14 F5 and GP3 count. Add a live row before E1a's GP3 and E3b settle.
- 2.1.339: worktrees are no longer removed while work was just saved, a workflow runs, or the session was launched in them. This bears on R4
  and X33, so read it before ruling R4.
- `/desktop` naming the launch flags Desktop won't use is 2.1.337, as the register says (open-items.md:1979), not 2.1.336.
- X32: the host's own session-tool parameter text already says to resend with the label a denial quotes. The fix narrows "do not retry"
  at desktop-flow.md:211 to refusals (net 0 lines), rather than adding a sentence beside it.

**S6 - Order: E3b depends on E2a and E1a, and "E3a and E3b touch disjoint files" fails if E3b fixes status.**
- L03 E3's status half needs E2a item 4 (routes follow the action). Without it E3b must edit `windowRoutesOf` (observation/service.ts),
  the file E3a and E3d edit. Its walk-out needs E1a's DE1 (B3). E3a ∥ E3b holds only if E2a item 4 lands first.
- E2a item 6 should compute "which pods can take it" per pod. E3a then only picks the caller's pod. Do not move the narrowing into E2a:
  it needs the caller plumbing.
- Do not merge E3b into E1a (different lanes, different tests). E3b follows E1a and reuses DE1's path in its test.

**S7 - Tests enter the dead ends but do not leave them.**
- The roadmap asks each E dead end for a public-tool test that walks in and out (roadmap-after-1.4.11.md:336). L03 E3 (table + one
  inspect), L03 C1 (invert a pin), L03 G1 (one inspect) and L11 E1 (ends at a refused continue) stop at the words.
- Say instead: each test ends at the admitted step (prepare, landing, claim). The records come from the observer fixture and the public tools.

**S8 - L04 C1 / R4 (a): the archive's consent lives only in text, and the branch case is unguarded.**
- tmux `close` (claude-code-window-steps.ts:101) kills a present pane with no consent and no screen check. Desktop archiving needs the
  user's agreement (desktop-flow.md:210). In auto mode it passes without a card (desktop page; tool description), and it is forbidden in an open
  pod (:213-218). "Same shape" holds for the shape only.
- The exception sentence to :213-218 is not counted. Ruling 5 prefers the result: the archive step can carry its need ("user agreement")
  in the inspect result.
- The step renders when the branch is `unknown` too (relaunch asks only on `present`, window-judgment.ts:206-209). The app's default
  worktree cleanup on a branch it believes it owns is unmeasured (live row 3).
- Say instead: render the archive only for a present desktop window with `checkoutBranch: "absent"`. The step carries the agreement
  marker. Count the exception line.

## MINOR

- **M1 E3a cached caller.** The cache is per root and lives forever (wakeflow-caller-window.ts). Re-check the cached window against
  the current config on each call: a window no longer in config is unrecognised, which is today's behaviour. That avoids the
  design's `pod-unknown` refusal "while the server cached its caller". `pod-closing` caused by the caller's default bends
  1.4.10's "no refusal by caller" (docs/reviews/2026-12-01-1.4.10-design.md:30), so it goes to the user list. The rare wrong
  cases: pid reuse inside the 5-minute tolerance with the newest-unbound -> older-bound fallback, and L11 D2's reborn pod
  (deterministic window ids from `derivePodWindows`).
- **M2 R2's filter scope.** Apply it only when `role` is `controller`. Otherwise Design and product callers lose the frontiers in a
  one-pod workspace, and "exactly today's behaviour" fails.
- **M3 the `condition` field.** `WINDOW_CONDITIONS` lives in application (window-judgment.ts:115). The port (workspace layer) and hosts
  cannot import application (ADR-0035 item 7), and actions and reasons are already in contracts/vocabulary/wakeflow-window-judgment.ts:21-52.
  Move the conditions there, with the three test imports (tests/artifacts/agent-text-cleared-window.test.ts:6,
  tests/application/observation/window-judgment{,-product}.test.ts). It is a judgment fact, so allowed, but not ~3 lines.
- **M4 quick Demand size.** `topologyOf` (wakeflow-public-mcp-quick-demand.ts:209-235) picks the primary pod's checkout and repositories. A
  worktree pod needs its checkout and receipts in the plan, and the preview must name the pod and branch, so "~6 lines" is low.
- **M5 E3a size.** ~45 lines omits the re-check (M1), the rank-after head (B1) and the role scope (M2): about +15.

## Attacked, holds

- L02 G1: unavailable takes the table owner (observation/decide.ts:339) and outdated takes the refresh owner (:341-346); verify at
  :1237 vs :1247. windows-and-pods.md:223-227 already claims the profile owner.
- L03 E1: recover has no `--wait` and launch passes 60 (claude-code-window-steps.ts:91-96 vs :99-105). Holds once S2 is fixed.
- L03 G1 / H31: `absent-resumable` -> `byClaim(recover-session, recover-session-and-continue)` regardless of landing
  (window-judgment.ts:298-302). The fix and the step counts (tmux 4->3, desktop 3->1) hold.
- L04 A1, host first: `get_session` reports `state` (needs_input, working, idle, ...). Building on it duplicates nothing.
- L04 G1: the host error never reaches Wakeflow (`withoutLiveRow`, claude-code-desktop-session-classification.ts:81-88), so one sentence is right.
- L04 G4: `refuse` throws `HelperFailure` (shared/failure.mjs:21), so the catch-and-stop is possible (~8 lines).
- L11 G1: `podMutationNext` is used only by pod/service.ts:699,741, so it can move to governance/pod.
- L11 G7: guidance only; config replaced (pod/service.ts:574) before receipts retired (:584). It is a crash row within the rule.
- L11 D2: no data loss (pod/decide.ts derivePodId = idempotency key). The sentence is enough.
- L11 G6: undetermined by reading; the test is needed.
- E3a under ADR-0035: item 9 allows reading `callerResolution` as a route fact; Codex reports `none` (codex-host.ts:40) and keeps today.
- Recognition errors: two desktop host processes, a `/clear` successor, a switched-in session and two terminals on one binding each
  resolve to the same window or to unrecognised (wakeflow-caller-window.ts:20-24). None picks another pod (except M1's rare cases).
- H14's premise is out of date (wakeflow-public-mcp-server.ts:111-112).
- X41: the helper reads the piped inspect (desktop.mjs:705), which carries `launchValues` (endpoint/service.ts:1253,1284).
- Parity: D2 and E1 are tmux-only by nature (no desktop resume or relocate, desktop-flow.md:207-209). L04 A1, C1, G1 and G4 are desktop
  with no tmux counterpart. Shared judgment changes reach both. No core file learns a transport except B4.

## Recommendations

- **R1:** (a). The reason for ruling 6 is the closed commit schema (1.4.10-design.md:17). `podId` is already a commit member, so only the
  wording is bent, and 1.5.0's "record the caller in commits" (roadmap:51) undoes nothing. (b) cannot close L12 E2 or H14, and it relies
  on a preview that Step 5 skips (create without `planDigest` plans and applies, demand/contract.ts:47). Conditions: M1's re-check, B1's
  rank-after head, and live row 1 first. Cheap start: read the role and `podPlacement` in the usage records of the 1.4.11 desktop round
  (disposable workspace).
- **R2:** rank after, never head (B1). Dropping makes desktop Demands invisible. Ranking without the head rule repeats L12 E2.
- **R3:** caller's pod, with the preview naming the pod and branch (M4). A blocker adds a caller-based refusal (1.4.10-design.md:30). The user rules.
- **R4:** (a), narrowed per S8, after live rows 3 and 7. If row 7 shows the session gets its checkout back, use a desktop-only ask instead,
  through a transport fact in `WindowJudgmentTransport`, not a name check. This is not (b): (b) also takes tmux's close away. The user rules.
- **R5:** a new reason, scoped to the checkout-missing row with a landed claim. A not-landed claim records `rejected-before-send`, then
  launches (B3).
- **R6:** register only (S4).
- **R7:** (i) only (B4). Any dispatch-time mention is the user's call under H17.
- **R8:** measure first (S3). There is no step until live row 4.
- **R9:** the sentence. A blocker is protection ahead of need (ADR-0031), and there is no data loss.
- **R10:** out, to 1.4.14. B7a's failure rule already leads through verify to `step:retire-stray-window-bindings` (J6's remainder).
- **R11:** add the no-phrase `--undo-clear` in E3c (~5 lines, the helpers are rebuilt anyway). A clear, then a quick Demand, is ordinary:
  prepare refuses only switched windows (delivery/service.ts:991-1010).
- **L04 A1 mapping:** `needs_input` -> blocking screen `dialog`, and a missing `state` keeps today's behaviour. Map after live row 2.
  `needs_input` also covers the side chat (list_sessions description), so note that in the clause.

## Batch split and order

| Batch | Rows | After | Notes |
| --- | --- | --- | --- |
| P0 probes, no code | live rows 1, 2, 5, 6, 8; 7 if a disposable pod allows; 2.1.339 auto-continue | before E3a', E3c' | disposable, no human |
| E3b' judgment, endpoint | H31 + L03 G1; L03 E3 + L11 D3 (B3); L03 C1 (S1); conditions to contracts (M3) | E1a, E2a | walk-out tests (S7) |
| E3a' caller's pod | L06 G1, L11 G2, L12 E2, H14 (R1 a, R2 rank-after head, R3) | N1, E2a, E2b, row 1 | ∥ E3b' only after E2a item 4 |
| E3c' helpers, desktop | L03 D2 (S2), L03 E1, L04 C1 + L11 A1 (S8), L04 G1/G4/A1, X41, H21 (i), X32, R11 | E3b', rows 2, 3, 7 | no X40, L14 F5 |
| E3d' pods, status | L11 G1, L11 G7, L11 E1 (B2), L11 D2 sentence, L11 G6 test, L02 G1 | E3a', E2b | J6 to the register |

If E1a stops DE1, E3b' registers the landed half of L03 E3 with the batch that closes it.

Cut first: L04 G4, L02 G1, L11 G6 (W's pod-close row records the command). Never cut: B1-B3's rows, H31, L04 C1, the caller's pod.

## What the maintainer should decide before implementation

- R2's head rule (B1), and the role scope of the filter (M2).
- L11 E1's predicate on the archive manifest's `podId` (B2).
- L03 E3's shape: the `claimHeld` ask in row 5, the not-landed path, and the order after E1a and E2a; what E3b' does if DE1 stops (B3, S6).
- L03 C1 keyed on the judgment's action (S1), and D2's pid-matched adoption (S2).
- Moving `WINDOW_CONDITIONS` to contracts (M3). The re-check of the cached caller (M1).
- Running P0 before E3a' and E3c', and taking J6, L14 F5 and the X40 step out of E3.

## What only the user can decide

- R1: a recognised caller chooses the persisted pod. This bends 1.4.10 ruling 6's wording, and `pod-closing` would then refuse because of the caller.
- R4: Wakeflow renders `archive_session` for a window of an open pod. Auto mode archives with no card, so the agreement is conversational only.
- R7: whether a dispatch may mention a non-configured mode the user may have chosen (H17: "非必要不提醒").
- R8: an effort step that may add one approval card per desktop relaunch.
- R3: quick Demands opening in a worktree pod.
- R6: removing the documented `--text` option, if the maintainer keeps L14 F5 in E3.
