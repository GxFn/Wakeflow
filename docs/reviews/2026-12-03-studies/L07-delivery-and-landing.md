# L07 - A delivery: permit, send, landing, outcome, rearm, target, callback, wake-up, nudge

Basis: worktree `dev/1.4.11` at HEAD `857a9c9c`, read only. Files listed by `git status` (tmux.mjs, shared/workspace.mjs,
shared/cleared-session.mjs, window-session-facts.ts, wakeflow-hook-observer.ts) were read from `git show HEAD:`. Builds on
`s2-out-of-process-readers.md` (S2): the helper/server landing divergence (L32, S2 sec. 3) is not repeated here.
Aliases: DS = `src/capabilities/delivery/service.ts`, DD = `.../delivery/decide.ts`, RS = `src/capabilities/result-review/service.ts`,
PD = `assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md`, DF = `.../references/desktop-flow.md`,
RC = `.../references/review-and-completion.md`, WP = `.../references/windows-and-pods.md`, TS = `assets/agent-text/skills/wakeflow-target/SKILL.md`,
PR = `src/hosts/claude-code/claude-code-agent-text-profile.ts`, T = tmux.mjs (HEAD), D = `src/hosts/claude-code/assets/desktop.mjs`.

## 1. Step table

| # | Actor, call | Checks (refusal reasons) | Writes | `next` afterwards | Text that tells the actor |
| --- | --- | --- | --- | --- | --- |
| 1 | Controller, `wakeflow_prepare_delivery` | `awaiting-decision`, `dependency-pending:<id>`, `target-phase:<p>`, `rearm-available:<g>` (DD:191-212); route `binding-missing`/`binding-host`/`window-unknown`/`worktree-receipt-missing`/`-stale`; `host-asset-<status>[:file]` (DS:951-969); `window-session-switched` (DS:981-1009); `window-claimed:<x>`, `binding-changed` (DS:388-460); `prompt-capacity` | work claim (before append), event `delivery-prepared` with envelope + prompt digest, then permit prompt file `artifacts/permits/delivery/<id>.txt` (DS:188-211) | `*-host-effect-execution`, Controller, record outcome | PD:204-221, 257-266; SKILL.md:94-98 |
| 2a | Controller, tmux helper `deliver` | `prompt-digest-required`/`-mismatch`, `prompt-ref-*`, `locator-missing`, `handle-mismatch`, `pane-missing`, `duplicate-pane`, `pane-dead`, `metadata-mismatch`, `locator-stale`, `wrong-process` (T:1834-1881); `already-landed` (T:1997-2003); `target-not-at-prompt` (T:2010-2016); `load-buffer`/`paste`/`enter-failed` | outcome observation file (observation-files.mjs:84-111) | unchanged | PR:379-393 (rendered SKILL.md:102); PD:285-303 |
| 2b | Controller, desktop `send_message` then helper `landing` | `landing`: `prompt-digest-required`/`-mismatch`, `prompt-ref-*`, `binding-missing` (D:1028-1084) | outcome file only on `landed: true` (`{attempt:{status:"sent"}}`) | unchanged | DF:66-104; PR:393-400 |
| 3 | Target session's hook (`UserPromptSubmit`) | written only for a bound session (observer HEAD:503-523); digest = trim + fold `＠` (prompt-digest.ts:23-32) | `user-prompt-submit` record with digest, permit ids, character count | - | - |
| 4 | Controller, `wakeflow_record_delivery_outcome` | `outcome-observation-required`, `outcome-file-and-inline`, `observation-file-content`, `fence-mismatch`, `target-phase:<p>`, `binding-changed` (DS:1620-1742); `observation-query-incomplete`/`-unavailable` unless a send return or resolution decides (DS:1679-1712); `resolution-missing`/`-phase`/`-evidence-missing`, `attempt-status`, `landing-evidence-missing` + `landing-silence-exceeded` (DD:102-158, DS:1750-1763); `send-return-*`, `privacy:attempt-failure:*` | event `delivery-outcome-recorded`; claim released after commit when rejected (DS:1783-1789) | accepted/indeterminate: `*-target-result-import`, owner target (blocker `landing-evidence-missing` when indeterminate); rejected: `*-host-effect-rearm` | PD:268-330; SKILL.md:102-109 |
| 5 | Controller, `wakeflow_rearm_delivery` (target) | `awaiting-decision`, `target-phase`, `rearm-limit:<g>` (DD:226-234), `outcome-missing`, host assets, `binding-changed`, switched, `window-claimed` (DS:2025-2095) | new claim, event `delivery-rearmed`, same prompt file | host-effect execution again | PD:332-340 |
| 6 | Target, reads prompt file and task package, works | - | - | - | TS:18-28, 105-123; craft.md |
| 7 | Target, `wakeflow_import_target_result` | `target-phase:<p>` (importable: accepted/indeterminate, RS:409-414), `supersede-*`, `delivery-host`, `fence-mismatch` (earlier generation accepted, RS:445-458), `privacy:*`, `work-type`, `evidence-*`, `anchor-result-*`, `commit-unknown:*`, `outcome-missing`/`-rejected`; replay `binding-changed` (RS:939-953) | event `target-result-recorded` with callback record and `sessionPrompts`; fence released (no signal, RS:740-752); commit evidence; callback prompt file | `*-result-review`, Controller | TS:124-152; test SKILL.md:126-138 |
| 8 | Target, sends callback (tmux `deliver` / desktop `SendMessage` + `landing` / Codex host tool) | as 2a/2b on the Controller window | outcome observation file (unused) | unchanged | TS:153-162 via PR:379-400; DF:166-181 |
| 9 | Controller session's hook | bound only | callback `user-prompt-submit` record | - | SKILL.md:113-118 |
| 10 | Controller, inspect review unit | callback status pending/landed/silent/acknowledged (target-result-callback.ts:255-283) | - | - | RC:56-62 |
| 11 | Controller, `wakeflow_rearm_delivery` with `callbackId` | `callback-limit:<g>`, host assets, `callback-pending`/`callback-landed` (DS:1970-2023); no switched check (deliberate, test switched-window-other-paths:102) | event `callback-reissued` (new generation, issuedAt, binding), prompt file | review | RC:62; PD:334-336 |
| 12 | Controller, one-shot wake-up (`CronCreate`, ~20 min) | - | host-side only | - | PD:373-385; SKILL.md:109 |
| 13 | Controller, inspect window with observation -> `stalled`/`continue` (10 min quiet, landing recorded with hook id, nothing imported, no outside prompt; window-judgment.ts:230-255, window-delivery-facts.ts) then helper `nudge` (tmux pastes; desktop prints text for `send_message`) | `pane-missing`/`busy` | nudge record (30 d) | - | PD:357-371; WP:116-122; DF:151-156; desktop-transport.md:183-191 |

## 2. Findings

### DEAD END

**DE1 (NEW, medium). A landed delivery in a window that is then re-launched has no exit.** READ the pieces, INFER the sequence.
`release-claim-and-launch` is the judgment's action for `absent-not-resumable`, `checkout-missing` and `unregistered` while the window
holds a claim (window-judgment.ts:197-203, 258-283); its steps are release-claim, `wakeflow_record_delivery_outcome`, launch, replace,
`wakeflow_prepare_delivery` (claude-code-window-steps.ts:73-89; both transports). Sequence: delivery accepted (`host-effect-accepted`,
target working) -> the desktop session is deleted from the sidebar (DESKTOP_PRESENCE `absent`, restorable `no`, transport-ports.ts:284-285),
or a pod checkout is removed with its branch (either transport) -> inspect: `release-claim-and-launch` -> release-claim succeeds (window
observed absent) -> RECORD_OUTCOME refused `target-phase:host-effect-accepted` (DS:1630-1636) -> launch, replace -> PREPARE_AGAIN refused
`target-phase:host-effect-accepted` (phase rule `prepare: "no"`, wakeflow-target-phases.ts) -> rearm refused (not rearmable) -> plan
replacement refused (`REPLACEABLE_PHASES` excludes it, demand-aggregate-state-lifecycle.ts:233-240). `next` keeps naming the target to
import; the new session never had the prompt. Only cancelling the Demand ends it. For `host-effect-indeterminate` with a real landing the
only exit is a `rejected-before-send` resolution, which PD:324-326 allows only "when the prompt provably never reached the bound session".
WP:116 promises "`release-claim-and-launch`, which prepares the delivery again". Tests: only step lists and the judgment table
(claude-code-window-presence-steps.test.ts:304, 351, 425; window-judgment.test.ts:114, 138, 144); no test walks the steps through the
delivery tools. Smallest correction: extend the `bindingReplaced` exception (DD:191-212, the rule already used for rejected targets) to
`host-effect-accepted`/`-indeterminate` (and the test equivalents) when the delivery's binding is no longer the window's and its claim is
gone, carrying the same rework basis / test attempt as the rejected case (DS:1130-1165, 605-611).

**DE2 (NEW, medium-low). A claim release cut after the outcome commit blocks every later delivery to that window.** READ the pieces, INFER
the cut. `committedOutcome` releases the claim after the commit with the call's abort signal (DS:1787-1788, 1808-1813); the import does the
same release deliberately without a signal so a cancel cannot leave it (RS:740-752). After a cancel (Esc) or a server exit in that gap the
event says `rejected-before-send`, the claim file stays. The Controller's interruption rule says: if the effect landed, report it, else
replay (SKILL.md:196-198) - it does not replay. Rearm then takes a claim: the existing holder names the same delivery, which is in the
aggregate, so `deriveClaimBlocker` refuses `window-claimed:<deliveryId>` (DD:247-264); the claim is no orphan (same Demand, same binding,
work-claims.ts:133-147), release-claim refuses `claim-active` while the window is alive, and the guidance says "wait for that result... do
not release its claim" (refusals.md:101). Only a same-key replay of that outcome call releases it (DS:1608-1611), which no text names. The
same holds for a fresh envelope after rearm exhaustion and, after an import whose release was lost to a process exit, for every later
prepare to that window (only the target's same-key replay repairs it; TS:96-101 covers that side). Smallest correction: drop the signal in
`releaseClaimFor` as the import does, and let `deriveClaimBlocker` reclaim a holder of the same `deliveryId` whose fence the aggregate
already released (outcome `release-authorized`, or a result recorded for that fence).

### DEFECT

**DF1 (NEW, low). Replay of a prepare or rearm hands out a permit aimed at a window the envelope does not name.** READ. `replayPermit`
loads the current route and builds `hostAction` (bindingId, handleDigest, desktopSessionId) from it (DS:768-792, 1241-1276) without the
`binding-changed` check that outcome (DS:1740-1742) and rearm (DS:2049-2051) make. After a replace, a replay passes the helper's handle
check, the old prompt lands in the new session, and the outcome is then refused `binding-changed` for good (or `target-phase` if it was
already recorded). PD:264-266 says a replay "returns the first permit". Correction: in `replayPermit`, fail `binding-changed` when
`route.binding.bindingId !== envelope.route.bindingId`.

**DF2 (NEW, low). Import replay after a Controller rebind refuses before releasing the fence and returns no callback permit.** READ.
`replayImport` checks the Controller window's binding against the callback's and fails `binding-changed` at `$request.idempotencyKey`
before `releaseFence` (RS:939-953). Sequence: import commits -> the target's turn is cut before the callback send -> the Controller
window is cleared and re-adopted (new binding) -> the target replays as TS:96-101 tells it -> refused; nothing in the target's text covers
this reason, and the callback waits for the Controller's silent-reissue (needs the wake-up). Correction: release the fence first and return
the stored result; give the callback `hostAction` from the current binding (or none, with the reissue named as the Controller's).

### CONTRADICTION

**CT1 (NEW, low).** PD:327-329: resolve `accepted` "when a matching `user-prompt-submit` record exists and was merely missed". Code accepts
any prompt record of the bound session since `preparedAt` (DS:1671-1673); a matching record is accepted automatically before any resolution
is needed (DD:128-139). DF:98-102 states the real use (text cut or mangled, cite that record). Correction: PD says what DF says.

**CT2 (NEW, low).** The send text is one placeholder for the Controller's delivery and the target's callback (PR:379-400, rendered at TS:156
and test SKILL.md:142). It tells the target to keep the send return "as `attempt.sendReturn`", to run `landing` "before recording the
outcome", and that `deliver` prints "`outcomeFile` (your `outcome`)" - a product/test window has no outcome to record and no
`wakeflow_record_delivery_outcome` (wakeflow-role-tool-access.ts:27-32). Correction: one clause in TS/test step 6: "a callback has no outcome
to record; run `landing` only to see that it arrived".

**CT3 (NEW, low).** RC:62 (silent callback): "send the returned permit to your own window through the helper". The desktop helper has no
`deliver` (DF:117-119); the desktop route is `send_message` to the Controller's own desktop id, then `landing`. Correction: "by the permit's
transport".

**CT4 (NEW, low).** The delivery prompt's language defaults to `en` (DS:930, `request.language ?? "en"`) while the quick Demand's prepare
(wakeflow-public-mcp-quick-demand.ts:250-283), the callback prompt (RS:704) and the nudge phrases (L38) use `presentation.language`; no
shipped text mentions the `language` field, so a `zh-Hans` workspace gets English delivery prompts from ordinary prepares. Correction:
default to `context.authority.config.model.presentation.language`.

**CT5 (NEW, very low).** PD:304-306 and DF:85-86 call the desktop send return "your own report (`host-send-return`)"; on Claude Code that
evidence kind is never recorded (`landingEvidence: "session-hook"`, claude-code-host.ts:66-70; DD:147-153): the outcome reads
`hook-record` or `indeterminate`/`agent-declaration`. Correction: drop the kind name from the desktop sentences.

### ASYMMETRY

**AS1 (NEW, low-medium; not in register Y).** tmux has no read-only landing lookup. The tmux helper's commands are preflight, resume, launch,
self, rebind, panes, mark, deliver, nudge, close, teardown (T:2323-2359); `deliver` looks before pasting but pastes when nothing landed
(T:1997-2017). Desktop has `landing`, which never sends and reports `latestPrompt` for a mangled arrival (D:1028-1084). PD:320-323 tells the
Controller resolving a silent delivery to use "on Claude Code the helper's landing lookup"; on tmux the only lookup sends a second copy when
nothing is found, and there is no way to find the record id of a mangled arrival to cite in a resolution (CT1's case). Correction: a tmux
`landing` subcommand (the shared fragment already has `landingRecord` and `latestHookRecord`), or register the gap in section Y.

### GAP

**GP1 (NEW; S2 options table noted it as [i]).** The import issues the callback permit with no host-asset gate (RS:686-738), while DS:948-950
says every permit issue path is gated (W16). Refusing an import would be worse; correction: name the exception in that comment and in
PD:348-351, or mark the callback permit when the helper bytes drift.

**GP2 (NEW, low).** Callback landing and the reissue's silence check read only the window's current binding (RS:348-378, DS:1979-1992). A
Controller cleared and re-adopted between the callback and the review shows `unlanded`/`silent`, writes `unlanded` into the decision's
`callbackLanding`, and allows a redundant reissue. Correction: read the session the callback's recorded `bindingId` named, or follow the
cleared-session chain (`cleared-session-link`).

**GP3 (NEW, low).** Nudges are unbounded: nudge prompts are excluded from the outside count (window-delivery-facts.ts:89-98), so a target that
stops each time (usage limit, repeated API error) is judged `stalled`/`continue` after every 10-minute quiet, and PD:381-382 re-arms the
wake-up "once more if you are still waiting" with no limit. Correction: count nudge records since the landing and answer `ask-user` after a
small number.

### SIMPLIFY

**SM1.** `OUTCOME_MEMBERS` (DS:236) and `OUTCOME_FILE_MEMBERS` (DS:1400-1404) are the same three names: one constant.
**SM2.** The outcome reads every event of the target session since `preparedAt` and filters `user-prompt-submit` in memory (DS:1485-1507,
1648); the kernel query takes `event` (used at RS:907-917). Passing it keeps stop/notification records out of the 16,384-record
completeness bound (hook-observations.ts:292).

### LIVE

**LV1.** Desktop, DE1: delete a session that holds an accepted delivery, inspect with an observation, follow the steps; expect
RECORD_OUTCOME and PREPARE_AGAIN refused `target-phase:host-effect-accepted` and `next` stuck on import.
**LV2.** Desktop callback: a target's `SendMessage` to the Controller's desktop id lands with the permit digest (fold of `＠` included);
a Controller's `send_message` to its own desktop id (silent-callback reissue, CT3) is accepted by the app and lands; `CronCreate` exists in
a desktop Controller session and fires while idle (measured on tmux only: gate-log rows at 7613/7617; desktop planned at 7637).
**LV3.** tmux, DE2: press Esc during a `wakeflow_record_delivery_outcome` that records `failed-before-send`, then rearm; expect
`window-claimed:<same deliveryId>` with the claim file still present.

## 3. Verified sound

- Landing is never inferred from the paste: tmux `deliver` reports `sent` plus a readback that the server stores but never uses; without a
  matching record the outcome is `indeterminate` (DD:128-158); only Codex's send return accepts (`send-return` fact, codex-host.ts:26).
- One digest rule: server `computePromptDigest` and helper `promptDigestOf` both trim and fold `＠` (prompt-digest.ts:23-32;
  prompt-rules.mjs:63-65); the envelope uses it (delivery-envelope.ts:716-720); permit id line rule identical on both sides.
- Permit gate order: blockers -> route -> host assets -> switched -> claim on prepare (DS:850-886), rearm adds `binding-changed`
  (DS:2045-2064), replays rerun assets and switched (DS:778-781); orphan reclaim only after the CAS commit (DS:388-476, W13).
- Rearm reuses the envelope byte for byte; import accepts an earlier generation's fence of the same delivery (RS:445-458, 972-974);
  stated at PD:336-340 and tested (service-import-and-callback.test.ts:317).
- Limits agree: re-arm limit 3 = claim generation limit 4 - 1 (delivery-rearm.ts:28), callback reissue to generation 4, silence 10 min
  for both (delivery-outcome.ts:29); PD:332-334 "at most three times".
- A replaced window after a rejected send prepares at once (DD:191-212), as PD:334 and refusals.md:102 say; tested (delivery
  service.test.ts:65).
- The outcome file admits only `attempt`, `readback`, `observedAt` and is re-parsed with the request schema (DS:1447-1482);
  `landing-silence-exceeded` counts from the first indeterminate of this generation (DS:1816-1832).
- The observer writes prompt records only for bound sessions (observer HEAD:503-523), so a prompt pasted into a cleared or switched
  window cannot be accepted by mistake; prepare/rearm refuse a switched window, callback reissue deliberately does not (tested).
- `continue` exists on both transports: desktop `present-idle` maps to screen `idle` (transport-ports.ts:278-283); steps symmetric
  (claude-code-window-steps.ts); the 10-minute quiet is shorter than the ~20-minute wake-up, as the text implies.
- Permit prompt files are idempotent per id and helpers accept only that path (delivery-permit-prompt-file.ts:70-113; prompt-rules.mjs:91-92).

## 4. First on a real host

1. Desktop: delete a session holding an accepted delivery and walk the inspect steps (DE1 / LV1).
2. tmux: cancel a rejecting `record_delivery_outcome` mid-call, then rearm (DE2 / LV3).
3. Desktop callback path end to end: target `SendMessage` landing, Controller self-send on reissue, `CronCreate` firing (LV2).
