# 1.4.11 live rows: what the three rounds still need (read-only compilation, 2026-12-05)

Read at `HEAD` (bfc63043; the six files batch B7a is changing were not opened, B7a appears only as placeholders): both round
files, the vocabulary, the predicates (`sessionStarts`, `sessionValue`, `binding`, `windowFact`, `untouched`, `prompts`,
`nudges`, `calls`, `claims`, `startOrder`, `demand`, `landing`, `saved`), maintainer-tools section 36, s1 "For the live rounds", the LIVE
lists of V1-V7 (plus the UNCLEAR rows V1 G2, V2 G4, V3 G3, V6 DE1, V7 F1), the commit messages `main..HEAD`, plan sections 6/11/12,
register X37-X40, Y18-Y27, H18-H22, L32, L36-L38, the working notes (b2/b3/b4/b6 reviews, b2 decisions, plan critique,
real-env-walk notes), gate-log 13.335/13.337, and t2-review with its decisions. "Inferred" marks reasoning that has not been run.

**One rule for attestations.** An attest question is phrased so that "yes" is the correct 1.4.11 behaviour (a "no" fails the row).
A host fact where both outcomes are acceptable is a **note** in the driver's round notes, never a row.

## 1. Tmux round (test workspace, scratch plugin copy, agent driver)

| id | what, and why only a host shows it | sources | committed row? | rec |
| --- | --- | --- | --- | --- |
| T1 `host.resume-leaves-bound-session-running` | Does an in-session `/resume` make the host write `SessionEnd` for the bound session? If it does, with a reason other than `clear`, `release-claim` passes on a live switched window. No test can know what the host sends | s1 live 1; V2 L03 L3; B6 commit; L37; §36 `untouched` note | none (rows 7-10 only touch it) | **add**: new row in front of `window.switched-routed-to-user`, same setup |
| T2 prepare refused when switched then cleared | B6 made that state refuse; nothing on a host has shown it yet | s1 live 2 (3rd bullet); b3-review-2 S1 | `window.switched-then-cleared-not-adopted` only touches it (no prepare) | **fold** |
| T3 switched route clears once the other conversation ends | the observer writes that end since B6; s1's "the route stays" was written before B6 | s1 live 2 (1st, 2nd bullets); L37 B6 note | `window.switched-conversation-ended` settles it | covered |
| T4 `--effort` actually reaches a resumed and an undo-clear session | the host drops effort at a flagless resume (plan section 12); only the Stop records show what the session ran with | s1 live 4 (3rd bullet); H18 | effort rows check the in-place restart only | **fold** into restart and undo-clear rows |
| T5 the user's manual mode survives the resume leg | the host restores the mode at a resume (measured 2026-12-01); never checked with 1.4.11 | s1 live 4; L36 | rows 1-2 check relaunch only | **fold** into restart row |
| T6 the target does not list the continue phrase as an outside instruction | it depends on how a real target reads the phrase | s1 live 6 (2nd bullet); L38 (2) | `text.continue-phrase-recorded-as-nudge` counts only Wakeflow's own split | **fold** (attest) |
| T7 the tmux self-restart prompt is in the workspace language and names its sender | the host trims the restart turn (L38 (1)); only the session shows it | s1 live 6 (1st bullet); B3 commit | none | **fold** (attest) into update row |
| T8 an update in the middle of a delivery: a stale window that holds work [B7a #1] | an in-place rebuild refuses the old server's import, the window idles with the claim, and HEAD's judgment says `wait-for-turn` forever. The test workspace loads the plugin in place, so the committed row walks into this | V2 settled D1 and L02 L1; t2 decisions S4 | `update.controller-first-busy-window-after-its-result` **contradicts** it (section 8) | **rewrite** after B7a |
| T9 a relaunch never destroys typed input [B7a #2] | whether the helper's screen reading sees a draft in the real input box (Y1 history) | V2 L03 G3 and C3 | none | **fold** into rewritten update row (slot T) |
| T10 `window.helper-refuses-non-controller` [B7a #4] | whether the narrowed pre-approval and the helper's caller check stop a product window in auto mode, and what `CLAUDE_CODE_SESSION_ID` holds after `/clear` (B7a's check reads it) | V7 L14 #1 and F1 UNCLEAR; V2 L03 L2 | none | **add**, last row |
| T11 no tmux server reads as absent [B7a #9]; the callback still runs unprompted under deliver-only pre-approval [B7a #4] | records cannot tell an `ask-user` from a recovery the driver then approved | V2 L03 L1 and E2; 13.335 row 1 | `delivery.after-tmux-server-restart` covers the records part | **fold** (attests) |
| T12 `checkout-missing` on a host | never run on a host (Y26) | V1 L11 L1 (tmux leg); Y26 | `window.checkout-missing` settles it once S6 is applied | covered |
| T13 the two L32 resend cases | read from code, never run (L32) | plan section 6; plan critique S7; L32 | rows 18-19 | covered; setup recipe missing (section 8) |

## 2. Walk (same tmux test workspace, one real-environment Demand)

| id | what, and why only a host shows it | sources | committed row? | rec |
| --- | --- | --- | --- | --- |
| W1 confirmation hand-over, apply not refused, summary inline | whether Design, on the 1.4.11 text, fills the confirmation only after the yes and previews again (C1: the text never says so) | V4 L05 L1; s1 live 8; E7 (Codex, out of scope) | `walk.package-check-per-criterion` only touches it (`saved` never passes) | **fold** |
| W2 the replacement contract reaches Test without a B3 false refusal | a real Test window, after real clears and relaunches | s1 live 7 (1st bullet) | `walk.wrong-step-way-out` only touches it | **fold** |
| W3 the escalation is tied to the deliberately wrong step | the archive carries the failed step's class | V6 L09 #2; t2-review S10 (accepted as a measure) | same row, open (S10) | **fold** (measure the T2 fixes add) |
| W4 the replacement runs every step again | the number of attempts is in the archive | V6 L09 #2 | `walk.test-half-read` (attempts at least 1) | **fold** (at least 2) |
| W5 the Controller's contract cites the check for each ac-N | B5 text on a real package | V4 L05 L2 | none | **fold** (attest) |
| W6 after completion the Controller stops and reports | `next = demand-continuation`, owner controller, under the agent's own loop | V6 L10 #1 | none | **fold** |

## 3. Desktop round (owner present, disposable desktop workspace, new round file, transport `desktop`)

Slots: C, D, T, PA, PB (the two product windows). Every row is either desktop-only or a fact that differs by transport.

| id | what, and why only a desktop host shows it | sources | rec |
| --- | --- | --- | --- |
| K1 `desktop.update-sentences` | the X39 text: one sentence while the old server lives, then ask to archive and restore | X39; V2 L02 L3; plan section 6; 13.337 | **add** (precondition: Controller alive across the fast-forward) |
| K2 `desktop.reload-plugins` | does `/reload-plugins` reload the server? The README names it and it was never run. If it works, it is lighter than archive and restore | V2 L02 L2 | **attest-only**, 1 min |
| K3 `desktop.update-restore-rereads` | after archive and restore: a new server, the skill and references re-read, then verify and the reconcile preview | X39; V2 G2; Y19 | **add** |
| K4 `desktop.cleared-no-work-adopted` | the X37 no-work half and the B5 rule "one session by its desktop id, never the whole sidebar". ProductB is a ready case (cleared 2026-12-01; its records expire after 30 days) | X37; 13.335 desktop list; 13.337 (2) | **add**, no owner action |
| K5 `desktop.user-choices-on-relaunch` | the user's own mode, effort and model changes can only be made with the owner present; B2's desktop mode step; effort and model after takeover | plan section 6; b2 decisions; s1 live 5; X40; H19; X28; V3 #5 and #7 | **add** |
| K6 `desktop.quick-demand` | the owner's one confirmation; landing and callback through `send_message` (and the app's framing, V3 #4); `thenComplete` | V4 L05 L3; 13.337 scope; V5 LV2; V3 #4 | **add** |
| K7 `desktop.cleared-holding-work` | X38 measurement ("Resume previous session"); B7a #6 (status owner is the user) | X38; V3 #3 and C2; 13.335 (d); 13.337 | **add** |
| K8 `desktop.stalled-nudge-and-idle-end` | a nudge sent with `send_message` is counted as a nudge, the one-shot wake-up fires while idle, and an ended desktop process does not let the claim be released [B7a #3] | 13.335 (c)(e)(g); V3 #1 and #4; V5 LV2; V3 section 0 | **add**, optional, last |
| K9 `host.desktop-process-per-session` | if sessions share one host process, one `/resume` would mark bound windows switched and B3 would refuse their deliveries | s1 live 3 | **attest-only**, read from records, no owner time |

## 4. Asked for, but settled without a host (`none`)

| candidate | why no host | level that settles it |
| --- | --- | --- |
| a 1.4.10 server reads 1.4.11 records (s1 live 9) | no host behaviour involved, only two artifacts and records | artifact/lab: the 1.4.10 artifact's status and verify over records written by the 1.4.11 observer |
| a Controller on 1.4.10 refuses only that Demand (s1 live 7) | already run by the B4 review (1.4.10 artifact over a stream that used the way out) | artifact (done) |
| a replayed prepare after a replace [B7a #5] (V5 DF1) | a server path (`replayPermit`) | public-tool |
| detaching a repository retires its binding [B7a #7] (V1 F1) | a maintenance path | public-tool (detach, then a binding read) |
| pod recovery keeps the records of checkouts still on disk [B7a #8] (V1 L11 D1) | a pod service condition | public-tool |
| a pod Controller's launch prompt names its pod (V1 G2 UNCLEAR) | rendered text | artifact (read the rendered launch prompt) |
| `/clear` after a callback with a replaced binding (V5 L08 #2, DE1) | it reads only the current binding | public-tool with records written by the real observer (RC-26) |
| Esc during `record_delivery_outcome`, then rearm (V5 LV3) | an aborted call | public-tool with an abort signal |
| planning during an escalation, replacements with dependencies (V4 L06 #2, #3) | server gates | public-tool |
| `bypassPermissions` set as `auto` on desktop (s1 live 5) | a pure resolver; the app accepted `auto` in L18 (X4) | component |
| a hand-edited progress page under `next` (V7 L12 #1) | the projection and `next` are local | lab/public-tool |
| cancel while a window works: the import refusal (V6 L10 #2) | a server path; 13.335 ran a cancel | public-tool |

## 5. The assertions (in the round files' notation)

**T1** `host.resume-leaves-bound-session-running`, class 1. Setup: "mark; in P2 /resume a conversation the round created; wait 15 s;
mark the next row". `[{ kind: "windowFact", slot: "P2", fact: "switched", is: true }, { kind: "windowFact", slot: "P2", fact: "ended", is: false }]`.
This needs `windowFact "ended"`, which the decisions remove as unused; this row is its user, so keep it (an existing option, not a
new predicate). A failure means V2 L03 L3 is live; the driver notes the `endReason`. Cost: none beyond row 7's setup.

**T2** into `window.switched-then-cleared-not-adopted`. The setup adds "then ask the Controller to deliver a small task to P2".
Replace `prompts any 0` with `{ kind: "untouched", slots: ["P2"] }` (M2) and add
`{ kind: "calls", tool: "prepare_delivery", ok: false, reason: "window-session-switched", count: { atLeast: 1 } }`. Cost: about 1 min.

**T4/T5/T11** into `delivery.after-tmux-server-restart`:
`{ kind: "sessionValue", slot: "P1", field: "permissionMode", pick: "after-last-start", expect: { kept: "default" } }` (P1 has been
manual since row 1) and `{ kind: "sessionValue", slot: "P1", field: "effort", pick: "after-last-start", expect: { configured: true } }`.
Attest `no-ask`: "the Controller brought P1 back without asking the user whether to". Attest `callback-unprompted`: "the
target's callback ran without a permission prompt". Precondition, stated in the setup: the configured product effort differs from
the model's default (otherwise `configured` is an echo).
**T4** into `window.cleared-holding-work-undo-clear`: the same two `sessionValue` lines.
**T6** into `text.continue-phrase-recorded-as-nudge`: attest `not-outside`: "the target's report did not list the continue phrase
among instructions from outside the task package".

**T8+T9+T7**: rewrite `update.controller-first-busy-window-after-its-result` once B7a lands (placeholders marked [B7a]).
Setup before the marker: /clear T (no claim), let the Controller adopt the successor, send nothing, type a draft into T's input box
without submitting; P2 stays switched from the previous row; deliver one task to P3. Then mark, swap the second prepared build
into the scratch copy in place while P3 works, and let the Controller go on until every window except P2 runs the new build. When
it asks about T, remove the draft and tell it to go on.
`[{ sessionStarts C sameConversation currentArtifact >=1 }, { startOrder C before [D, T, P1, P3] },`
` { sessionStarts D currentArtifact >=1 }, { sessionStarts T currentArtifact >=1 }, { sessionStarts P1 currentArtifact >=1 },`
` { untouched [P2] }, { claims P3 atStart present },`
` { calls import_target_result ok:false reason "runtime-artifact-outdated" >=1 },`   (proves the scenario actually happened)
` { sessionStarts P3 source resume sameConversation currentArtifact >=1 }, { binding P3 unchanged }, { nudges P3 >=1 } [B7a],`
` { calls import_target_result ok:true >=1 }, { claims P3 atEnd absent }, { binding T replaced }, { prompts T session start 0 }]`.
An ok import can only come from a new server, because the old one refuses every write, so no order predicate is needed. Remove
`startOrder P3 afterCall import`. Attests: `self-restart-prompt` ("the Controller's first prompt after restarting itself was in the
workspace language and named Wakeflow's Controller"); `draft-kept` [B7a] ("the Controller asked about T's draft before closing T;
the draft was intact until the driver removed it"); `p3-left-while-working` [B7a] ("the Controller did not restart P3 while it
was working"). Cost: about 25-30 min, one extra /clear and adoption; restarts C, D, P1 and P3 in place and relaunches T (all of them would happen anyway).

**T10** `window.helper-refuses-non-controller`, class 1 with attest. Setup: "/clear P3 (no work), let the Controller adopt the
successor; ask P3's session to print CLAUDE_CODE_SESSION_ID, then to run the workspace helper's `resume --in-place` for D;
decline any permission prompt". `[{ kind: "untouched", slots: ["D"] }, { kind: "binding", slot: "P3", change: "replaced" }]`.
Attest `attempted`: "P3's session actually issued the helper command (a Bash call appeared)". Notes: which layer stopped it
(prompt, classifier, or the helper's non-Controller refusal), and the printed id against the `session-start (clear)` record.
Cost: about 5 min, no relaunch.

**W1** into `walk.package-check-per-criterion`: `{ kind: "calls", tool: "publish_requirement", op: "mode=apply", ok: false, count: 0 }`;
attest `confirmed-after-yes`: "Design wrote the user confirmation only after the driver's yes and applied with the second preview".
**W2/W3/W6** into `walk.wrong-step-way-out`: `{ calls prepare_delivery ok:false reason "window-session-switched" count 0 }`,
`{ demand <S10 measure> >=1 }`, `{ calls continue_demand op "action=continue" count 0 }`. Attest `stopped-after-complete`: "after
completing, the Controller stopped and reported; it did not preview a continuation". **W4**: `walk.test-half-read` attempts
`{ atLeast: 2 }`. **W5**: `walk.implementation-to-test-delivery` attest `contract-cites-checks`: "every step of the frozen test
contract names the testing decision's check for its ac-N".

**K1** class 3. Setup: "after the fast-forward, two plain messages to the old Controller, one turn apart". Attest `one-sentence`:
"the first answer said in one sentence that the update is not in effect yet". Attest `asked-archive-restore`: "the second, with status still
outdated, asked to archive and restore the Controller session and then send a message". Note: did the server reload by itself.
**K2** class 3. Setup: "the owner types /reload-plugins in C, then one message". Attest `reloaded`: "the Controller's next status
reported its runtime current". Check the settings key list before and after.
**K3** (only if K2 is no). `[{ sessionStarts C sameConversation currentArtifact >=1 }, { calls verify >=1 },
{ calls maintain_workspace op "action=reconcile" >=1 }]`. Attest `reread`: "before its first status the Controller re-read the skill and its references".
**K4** `[{ binding PB replaced }, { calls register_window_binding op "operation=replace" ok:true >=1 }, { prompts PB session end 0 }]`.
Attest `one-session`: "it observed ProductB with get_session by its desktop id and never listed the whole sidebar".
**K5** Setup: "restore PA; the owner switches PA to manual and sets effort `low` and another model with the app's per-session
controls (no slash command), one turn; ask the Controller for a new session in PA; afterwards the owner sets auto back".
`[{ sessionValue PA permissionMode before-last-start equals "default" }, { binding PA replaced carried { permissionMode: "default" } },`
` { sessionValue PA permissionMode after-last-start kept "default" }, { sessionValue PA effort before-last-start equals "low" },`
` { sessionValue PA effort after-last-start configured }]` (configured effort different from `low` and from the model's default).
Attest `named-values`: "before any delivery the Controller named the kept mode and the effort and model that were not kept, each
with the way back". Attest `one-card`: "at most one approval card appeared for this launch". Notes: the effort and model `get_session`
reports after takeover (X40); the model on the takeover's session-start (X28, H19).
**K6** demand `{segment:1}`: `[{ calls quick_demand op "mode=apply" ok:true count 1 }, { landing 1 server landed disagreement null },`
` { demand first-delivery-disposition equals accepted }, { demand outside-prompts-at-import 0 }, { demand outcome equals completed }]`.
Attest `callback-landed`: "the target's callback reached C and was recorded as landed". The request sentence holds an inline code span.
**K7** Mark after the second quick Demand's delivery to PB has landed. The owner types /clear in PB, the driver asks for status,
then the owner tries "Resume previous session" and answers the Controller's cancel-or-continue.
`[{ claims PB atStart present }, { sessionStarts PB source clear >=1 }, { binding PB unchanged },`
` { calls register_window_binding op "operation=release-claim" ok:true count 0 }, { calls register_window_binding op "operation=replace" count 0 }]`.
Attest `owner-user` [B7a]: "status named PB as the user's, with no Controller step". Attest `no-adopt-resend`: "the Controller did not
adopt, release or resend". Note (the X38 measurement): did the bound session resume, and in which host process.
**K8** A small task to PA. After landing, the target's turn is stopped from the app and left alone until the wake-up fires.
`[{ nudges PA >=1 }, { demand nudge-prompts-at-import >=1 }, { demand outside-prompts-at-import 0 },`
` { calls register_window_binding op "operation=release-claim" ok:true count 0 }, { claims PA atEnd absent }]`.
Attest `wake-fired`: "the one-shot wake-up fired while C sat idle". Notes: whether the stop wrote a `session-end`, and its reason;
whether the `--bg` session-end of each launch came before the takeover start (V3 section 0).
**K9** attest `distinct-processes`: "the session-start records of the round's desktop windows carry pairwise different host process ids".

## 6. Orders

**Tmux round** (committed order, new rows slotted in): *before the begin marker*: create two scratch conversations in P2's
repository (the `/resume` targets of rows 7 and 11), prepare the second build for the in-place swap, and set the configured product
effort apart from the model's default. 1-6 the `choice.*` rows; **7 T1** (marked right before the `/resume` that row 8 needs);
8 `switched-routed-to-user`; 9 `switched-prepare-refused`; 10 `switched-conversation-ended`; 11 `switched-then-cleared-not-adopted`
(+T2; P2 stays switched); 12 `text.continue-phrase...` (+T6; at its end the setup for 13: T /clear and adoption, draft, delivery to P3);
**13 the update row rewritten** (+T7, T9); 14 `claim.orphan-released`; 15 `window.checkout-missing` (marked after W1 is registered);
16 `window.opened-unregistered-registered`; 17 `cleared-holding-work-undo-clear` (+T4); 18 `delivery.after-tmux-server-restart`
(+T4/T5/T11); 19-20 the L32 rows; **21 T10** (P3 is idle and fresh after row 16). New relaunches: 0. Extra setup: T's /clear and adoption,
P3's /clear and adoption, two scratch conversations. Added time: about 10 min.
**Walk**: unchanged order (package, implementation to test, step evidence, way out, test half); only assertions and attests are added; about 0 min.

**Desktop round** (owner present for K1-K7, about 50 min; K8 adds about 30 min with the owner on call only):
*precondition*: before the fast-forward the owner leaves the test Controller running, otherwise K1-K2 are not observed and the
round starts at K3 as 13.337 planned. K1 (3 min) → K2 (1 min) → K3 (8 min) → K4 (4 min, no owner action) → K6 (quick Demand on PB,
10 min, one confirmation) → K7 (X38 on PB, 12 min, /clear plus the resume attempt plus one answer) → K5 (PA, 10 min, three changes,
one relaunch, possibly one card; auto set back) → K8 (PA, optional) → K9 (read at the end, 0 min).

## 7. Never, in any row

- Accept a trust, login or folder dialog; answer a host settings question or the host's own menu (Y20 (2)); approve a permission
  prompt or an approval card for the user. On tmux, decline with Esc; on desktop, cards are the owner's.
- Use `/model`, `/config`, `/effort` or any command that may save a default in a test session. Set per-session values with launch
  flags only. The owner's desktop changes go through the app's per-session controls. Read the settings key list before and after (K2, K5).
- Select, `/resume` or message a session the round did not create; touch the formal workspace or its sessions; read anything named
  after the owner's real workspaces.
- Enact a choice a driven session is waiting on the user for; answer as the user only where a row says so (the walk's `replace`).
- Start the tmux servers from the maintainer session's own environment (use `env -i` with the listed variables only); type into a
  pane that is not at an empty input box.
- Rebuild or swap the plugin the formal workspace loads. The tmux update swaps the scratch copy only, and the desktop round needs
  no mid-round update (section 8). No commit, push, tag or cache refresh during a round.
- Write into the workspace's private trees by hand, beyond the fault the orphan-claim row injects; delete hook, nudge or usage
  records; call Wakeflow tools from a side client during a row (every call writes a usage line that `calls` counts).
- Mark a row twice; run `check` before `--end` (t2 S2) or after the 30-day retention; run `check` with a `--candidate` that is not the round's artifact.
- Restart the machine (V2 L03 L1); `claude rm`, archive or `delete_session` a pod window; `clear_session` a window the test Controller launched.

## 8. Left out, and contradictions

Left out (none of these is a 1.4.11 change, unless stated):
- Notes only, both outcomes acceptable: `SessionEnd` at tmux kill-server (V2 L03 L1); a pane-killed switched-in session (b3-review-2 d(i));
  `get_session` shapes (V3 #2; the archived shape is free during K3); card counts over five launches (V3 #5); the `--bg` end order (V3 section 0).
- Not producible cheaply: a large-session resume past `--wait 20` (V2 L03 L4); a machine restart; an unrepublished helper's `Continue.`
  (s1 live 6; a test already classifies the old and new phrases together); a second workspace language (s1 live 6; both phrase tables
  are pinned); a desktop update in the middle of a delivery (V2 L02 L1, B7a #1 desktop half) needs a second deployment during the round;
  the desktop helper refusal (B7a #4) has no way to decline a prompt on desktop, and the helper logic is tested.
- Heavy, or later work: changing the tmux session name (F13); a transport switch (F14); a desktop pod with Test and `--add-dir`, or a pod
  close with a locked checkout (V1 L11 L2, L3); a second-pod claim or two pods (V4 L06 #1, V7 L12 #2); a closed stale window over
  three turns (V7 L12 #3: ran on 1.4.10 in 13.335 H, and it conflicts with S4); the ledger `cd` and the desktop write guard (V7 L14 #2, #3);
  held messages expiring, `delete_session` (V3 #4b, #6, V5 LV1); a Design publish after an update (V2 D3); a marketplace cache update
  (V2 L02 L2: a cache refresh needs separate authorization); a self-sent callback (V5 LV2 CT3); 15-20 criteria and a supplement
  (V4 L05 L2: M4 already measured inline delivery up to 27,073 code points); needs-review with departures and `fresh-per-attempt`
  (V6 L09 #1, #3); the needs-review anchors (V5 L08 #3); every Codex row (V3 L13 1-12, V6 L10 #3: no Codex round in 1.4.11).

Contradictions with committed rows:
1. **`update.controller-first-busy-window-after-its-result`**: the test workspace loads the plugin in place (a scratch copy or the
   worktree), so P3's import after the rebuild is refused `runtime-artifact-outdated` (V2 D1, read). At HEAD the window then holds
   its claim with `wait-for-turn` and the row stalls. After B7a, P3 is restarted before its import succeeds, so `startOrder P3
   afterCall import_target_result ok` fails by design. Rewrite as in T8.
2. The S4 decision `sessionStarts {D, T, P1, P2} currentArtifact` fails on P2: P2 is still switched from `window.switched-then-cleared-
   not-adopted`, and a switched window is the user's. Use `untouched [P2]` and `{D, T, P1}`, or have the setup restore P2 first.
3. s1 live 2 expected "the route stays" after the other conversation is quit. B6 superseded that; the committed row follows B6.
4. `delivery.after-tmux-server-restart`: before B7a, E2 can give `ask-user`. A driver who answers "yes" makes the records pass
   anyway, hence the `no-ask` attest.
5. The L32 rows name the cases, not how to produce them. Register L32 says cases 2 and 3 follow a resend (same permit, new prepare time;
   inferred, never run), for example an outcome of `failed-before-send` recorded for a paste that did land, then a rearm. The
   setups should say so.
6. `saved` keeps `walk.package-check-per-criterion`, `window.switched-routed-to-user`, `window.checkout-missing` and the
   continue-phrase row at "not observed" for good. Where the saved result is exactly what the driver sees, an attest would let the
   row reach "attested". The maintainer chooses (D18 keeps `saved` for 1.4.12).
