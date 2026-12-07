# Inventory of everything placed at or after 1.4.12 (read-only study, 2026-12-07)

Scope: every item that the roadmap (all dated addenda, working-tree file), the register (working-tree file), the
1.4.11 gate-log sections (13.339 onward) and the earlier plans place, defer or promise at or after 1.4.12. Read-only;
no build, test, `npm`, `wf` or changing Git command was run. Parts A-E follow the brief; Part F was added by the
coordinator. The owner's corrected premise (real use on the product repositories starts after 1.5.0) is applied in
Part F and Part E; it is not yet written in any document (see C.5).

Nothing here is a recommendation, an order or a cut list.

## Source abbreviations (all paths relative to the repository root)

| Abbr. | File |
| --- | --- |
| RM | `docs/reviews/2026-12-05-roadmap-after-1.4.11.md` (working tree, uncommitted lines 98-109 and 140-157 included) |
| OI | `docs/references/open-items.md` (working tree) |
| GL | `docs/progress/consolidation-gate-log.md` (working tree, sections 13.339-13.350) |
| NV | `docs/reviews/2026-11-30-next-versions-plan.md` |
| HT | `docs/reviews/2026-11-29-highlight-tracks-plan.md` |
| P11 | `docs/reviews/2026-12-02-1.4.11-plan.md` |
| BS | `docs/reviews/2026-12-02-1.4.11-batch-study.md` |
| CS | `docs/reviews/2026-12-01-collaboration-study.md` |
| MI | `docs/reviews/2026-12-01-measurement-inventory.md` |
| BM | `docs/references/backbone-and-measurements.md` |
| D8 | `docs/reviews/2026-11-30-1.4.8-design.md` |
| D10 | `docs/reviews/2026-12-01-1.4.10-design.md` |
| DT | `docs/reviews/2026-12-02-design-test-roles-design.md` |
| WR | `docs/reviews/2026-11-29-window-rotation-plan.md` |
| LDM | `docs/references/local-data-map.md` |
| RC | `docs/references/retirement-conditions.md` |
| ST/x | `docs/reviews/2026-12-03-studies/x` (s2..s8, o1..o6, L01..L14, V1..V7) |
| RN/x | `docs/reviews/2026-12-05-roadmap-notes/x` (first-draft, critique, reading-notes) |
| WN/x | `docs/reviews/2026-12-02-1.4.11-working-notes/x` |
| ADR21 | `docs/decisions/0021-release-model-and-platform-scope.md` |

Batch names used below are the roadmap's (RM:121-134): D0, T0a, T0b, N1, N2, R, T0c, E1, E2, E3, W. V-row ids such as
`L07 DE1` are the line-review rows verified in ST/V1..V7 (they are not register ids).

## Part A - the item table

Column notes. `slot as written` starts with one normalised token (1.4.12, real-Demand phase, 1.4.13, 1.4.14,
1.4.15, 1.5.0, after 1.5.0, waits for a real occurrence, none) and then the batch or wording. `layer` starts with the
dominant layer; a second layer, when given, is the minor one. `kind` follows NV:38-45 (patch = compensates for today's
models or hosts, including "how a flow goes step by step"; judgment = what counts as done, evidence strength, who
decides, scope drift); n/a for tooling, docs hygiene and measurement. **The last column is entirely my own judgment**
(an ordinary desktop Demand on five product repositories), never a statement from the documents.

### A.1 1.4.12 - start of the version and D0

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| (unnamed) LAYERS-DOC | Layers-and-responsibilities ADR: core / executor abstraction / host session layer; what the core asks of an executor; named routes; how to follow the host each version | 1.4.12 start, same batch as D0 | RM:75-82; GL:7880 | docs-text (executor) | n/a | owner-ruling | every later brief reads it (RM:81); F12, Y33, K30-2 wait for it | unlikely - document |
| D0 | Register made true (umbrella; items D0-a..D0-n below) | 1.4.12 D0 | RM:123, 134 | docs-text | n/a | study (ST/o3) | first batch; owes the merge move table and the V-row table | unlikely - docs |
| D0-a | Mark the 24 entries closed in fact | 1.4.12 D0 | RM:123; ST/o3:41-64 | docs-text | n/a | study | - | unlikely |
| D0-b | Merge the 9 duplicates | 1.4.12 D0 | RM:123; ST/o3:65-69 | docs-text | n/a | study | - | unlikely |
| D0-c | Fix 25 entries that describe code wrongly and 12 false closing notes | 1.4.12 D0 | RM:123; ST/o3:79-101 | docs-text | n/a | study | - | unlikely |
| D0-d | Re-slot the 27 dead slots "by section 2" | 1.4.12 D0 | RM:123; ST/o3:70-78 | docs-text | n/a | study | section 2 now changed by the merge (RM:98-102) | unlikely |
| D0-e | Open list generated from entries; register consistency test (one status and slot per entry, ids unique and ordered); ~120 tooling lines | 1.4.12 D0 | RM:123; ST/o3:239-243 | dev-tooling | n/a | study | - | unlikely |
| D0-f | One register line per V-row moved past 1.4.12 (file + id + slot) and a per-row disposition table for review | 1.4.12 D0 | RM:123 | docs-text | n/a | review | completeness of every later slot depends on it | unlikely |
| D0-g | 34 false statements in the reference docs | 1.4.12 D0 | RM:123; ST/o3:113-156 | docs-text | n/a | study | - | unlikely |
| D0-h | 3 false statements in CLAUDE.md/AGENTS.md, exact lines shown to the owner first | 1.4.12 D0 | RM:123, 246; ST/o3:157-175 | docs-text | n/a | study | with RULING-6 | unlikely |
| D0-i | Impact report recommends the sandbox gate instead of the old gate command | 1.4.12 D0 | RM:123 | dev-tooling | n/a | study | - | unlikely |
| D0-j | Mark every remaining open item with its layer (core / executor / host session) | 1.4.12 D0 | RM:92-93 | docs-text | n/a | owner-ruling | feeds the after-1.5.0 cut (RM:93-94) | unlikely |
| D0-k | Item-by-item move table for the 1.4.14+1.4.15 merge, owner rules | 1.4.12 D0 | RM:100-102 | docs-text | n/a | owner-ruling | this inventory's Part B | unlikely |
| D0-l | Give K31 a slot | 1.4.12 D0 | RM:150-151; OI:1072 | docs-text | n/a | owner-ruling | K31 | unlikely |
| D0-m | Decide G21 (page label vs one reference sentence) | 1.4.12 D0 | OI:707 | docs-text | n/a | live-round | G21 | unlikely |
| RULING-6 | Delete the `wf capture` tool and its tests (863 lines) with its CLAUDE.md/AGENTS.md mentions, shown with D0's corrections | 1.4.12 (with D0) | RM:245-246, 253 | dev-tooling | n/a | study (ST/o2:201) | D0-h | unlikely |
| RULING-7 | Remove the README promise "task plan confirmed again when the package asks"; the switch goes on the retirement list | 1.4.12 (no batch named) | RM:247-248, 253 | docs-text | n/a | owner-ruling | RULING-7-ENTRANCE | unlikely - unreachable today |
| RULING-5 | Two text rules from 1.4.12 on (add a sentence at the second miss unless the first is grave; first ask if a result can carry it) | 1.4.12 (standing) | RM:242-244 | docs-text | n/a | owner-ruling | every text batch | unlikely |
| K30 | Controller default effort `max` -> `xhigh` (template, two places, ~10 lines, artifact rebuild) | 1.4.12 start (with D0 or right after) | RM:145-148; OI:1064-1066 | session-transport | patch | live-round | W measures turn time (RM:147) | likely - every Controller turn |
| K30-2 | Steps per window operation (merge fixed sequences into one call) | 1.4.12 layers doc | OI:1065; RM:148 | session-transport | patch | live-round | LAYERS-DOC | likely - every window step |

### A.2 1.4.12 - tests, `next`, records

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| T0a | Shared property/differential harness and first properties (cleared-session successor helper vs server, prompt digest and permit ids, landing differential, hook forward keys, snapshot+tail = replay, Markdown, window judgment over fact products); fixed seed in gate, rotating seeds locally at close | 1.4.12 T0a | RM:124, 195-197; ST/s8 | dev-tooling | n/a | study | precondition of the 1.4.14 merges (RM:24-25) | unlikely - dev only |
| T0b | Record producibility contract per host and binding state; window fixtures through the real observer; helper output fed unchanged into tools | 1.4.12 T0b | RM:125; ST/o2:219-221 | dev-tooling | n/a | review (B6 cause) | retires review-checklist item 26 (RM:194) | unlikely - dev only |
| N1 | `next` names planning while criteria are uncovered (K29); Controller-owned step first; named blocker for a dependency on a superseded target (L06 D2) | 1.4.12 N1 | RM:126, 165; OI:1057-1060; RN/critique:166 | core-demand-flow (core-acceptance) | judgment - coverage of criteria | study (ST/s4) + real ledger read (P11:259-260) | status schema gains a member and a blocker | likely - any multi-target Demand |
| N2 | Targets in planning order; work continues during an escalation (ruling 3d) with refusal for replacing or depending on the escalated target | 1.4.12 N2 | RM:126, 230-238 | core-demand-flow | judgment - who decides | owner-ruling | covers L06 D1 (ruling 3d) | possible - escalations |
| NEXT-RULES | Ruling 3 a-e (planning after ready work; uncovered criterion is a gap in real-environment Demands; Controller-owned step first; escalation stops only its line; planning order) | 1.4.12 N1/N2 | RM:230-238, 253 | core-demand-flow | judgment | owner-ruling | N1, N2 | likely |
| N-METRIC | `wf metrics next`: steps where `next` points at completion/test planning with a gap must be 0; before/after on 54 test archives and the 1 real archive | 1.4.12 (N verification) | RM:198-199 | measurement | n/a | design | N1 | unlikely - maintainer |
| R (G19) | Usage line records which window an inspect was about and its judgment, the `next` and owner each result showed, import commit counts (s7 R1-R3) | 1.4.12 R | RM:127, 168; OI:697-699; ST/s7:134-135; WN/t2-maintainer-decisions.md:26 | measurement | n/a | design (T2) | RULING-4; makes D18 mostly unnecessary (RM:169) | unlikely - invisible to user |
| RULING-4 | Usage lines carry the config slot (role + repository key), not window ids; ADR-0034 addendum | 1.4.12 R | RM:239-241, 253 | measurement | n/a | owner-ruling | R | unlikely |
| R-PIN | Re-measure the usage-line length cap before changing the pin | 1.4.12 R | RM:200; RN/critique:108 | dev-tooling | n/a | review | R | unlikely |
| T0c | Measure whether one test layer can find "no next step" (~20 verified dead ends as the ruler); build only above half with an expected-failure table; first to cut | 1.4.12 T0c | RM:128, 159 | dev-tooling | n/a | study (ST/s8) | relates to L1's missing property (OI:1078); E batches empty its table | unlikely - dev only |
| S7-R6-R8-READERS | Readers for the 1.5.0 records (result checkout state R6, producedUnder R7, commit caller R8): accept v3, write v2, one version before the writers | 1.4.12 per study; absent from RM | ST/s7:25-26, 94, 96, 141; RN/reading-notes:84-86 | core-evidence | judgment | study | blocks 1.5.0 writers (old servers refuse the stream, ST/s7:88-90) | unlikely - invisible |

### A.3 1.4.12 E1 - delivery and review

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L07 DE1 | Landed delivery has no way out after the window is relaunched | 1.4.12 E1 | RM:129; ST/V5 | session-transport (core-demand-flow) | patch | review | - | possible - desktop session deleted or relaunched mid-delivery |
| L07 DE2 | Claim not released after the outcome commit: recovery | 1.4.12 E1 | RM:129 | session-transport | patch | review | - | unlikely - needs a crash |
| L07 GP3 | Unbounded nudge | 1.4.12 E1 | RM:129 | session-transport | patch | review | - | possible |
| L07 DF2 | Wrong message when the target is switched away after import (cut first) | 1.4.12 E1 | RM:129, 159 | session-transport | patch | review | - | unlikely |
| L08 D1 | Import's commit-evidence recording inside the evidence lock (check ADR-0033 lock order first) | 1.4.12 E1 | RM:129; RN/critique:112-113 | core-evidence | judgment - evidence integrity | review | - | possible - two targets, one imports while evidence is recorded |
| L08 D2 | Dangling evidence ids in an accept | 1.4.12 E1 | RM:129 | core-acceptance | judgment | review | - | possible |
| L08 DE1 | Accept blocked after the window is cleared, adopted or relaunched | 1.4.12 E1 | RM:129; RN/critique:121 | core-acceptance (session-transport) | patch | review | critique: fix depends on 1.4.14 readers | possible |
| L08 G1 | User never told that nothing was observed | 1.4.12 E1 | RM:129 | core-acceptance | judgment | review | - | possible |
| L09 D2 | Test prompt over the cap leaves only cancel; refuse at planning | 1.4.12 E1 | RM:129; RN/critique:62-64 | core-acceptance | patch | review | 1.4.13 forms lengthen prompts | possible - large real-environment contracts |
| L06 D3 | Prompt names a package file that does not exist (crash; cut first) | 1.4.12 E1 | RM:129, 159 | core-demand-flow | patch | review | - | unlikely |
| L06 D5 | Blocker does not name the target | 1.4.12 E1 | RM:129 | core-demand-flow | patch | review | - | possible |
| H29 | Earlier pass counts only while step and product are unchanged, otherwise undecided; design and critique first (+~100 runtime, ~150 test lines) | 1.4.12 E1 | RM:136-138; OI:829-833; GL:7869, 7873 | core-acceptance | judgment | live-round (B7b) + owner-ruling | with H24-3 and H30 | possible - retests |
| H30 | Stop rule when one cause blocks consecutive test steps; align with H29's "undecided" | 1.4.12 E1 | RM:140-143; OI:834-839; GL:7917 | core-acceptance | judgment | live-round | with H29 | possible |
| H23-WALK | Way-out conversation: escalation refused without guidance; answer recorded on the Controller's own option; the two fixed options never offered | 1.4.12 E1 (register and gate log only) | OI:804; GL:7947, 7953 | core-acceptance | judgment | walk | with H29/H30; not in the RM:129 row | possible |
| H24-3/4 | Contract-swap residue: rule 3 follows H29; item 4 revisited then | 1.4.12 E1 | OI:807-808 | core-acceptance | judgment | review | H29 | possible |

### A.4 1.4.12 E2 - status, lifecycle, requirements, init

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L12 D1-D3 | Hand-edited page blocks refresh, `next` stuck on maintenance; unloadable active Demand told "write a requirement"; verify points unfixable gates to maintenance | 1.4.12 E2 | RM:130 | workspace-maintenance (core-demand-flow) | patch | review | - | unlikely |
| L12 D5 | Status names the wrong pending package | 1.4.12 E2 | RM:130 | core-requirement | patch | review | - | possible |
| L12 E1 | Verify never ok after an update | 1.4.12 E2 | RM:130 | workspace-maintenance | patch | review | - | possible - after plugin updates |
| L10 D1 | Guidance when a tool is called on an archived or cancelled Demand (guidance only) | 1.4.12 E2 | RM:130 | core-demand-flow | patch | review | critique: overlaps s3 (RN/critique:69) | possible |
| L10 G1 | Closing question skipped or repeated | 1.4.12 E2 | RM:130 | core-demand-flow | patch | review | - | likely - "ordinary" (RN/critique:155) |
| L10 C1 | Continue-preview sentence after completion | 1.4.12 E2 | RM:130 | core-demand-flow | patch | review | - | possible |
| L05 D1 | Supplement whose parent was withdrawn or superseded | 1.4.12 E2 | RM:130 | core-requirement | judgment | review | - | unlikely |
| L05 C5 | Preview entries and blockers disagree | 1.4.12 E2 | RM:130 | core-requirement | patch | review | - | possible |
| L05 X1 | Unclosed code fence breaks the quick preview | 1.4.12 E2 | RM:130 | core-requirement | patch | review | - | possible - quick requests with code |
| L14 F8 | Preview refused without guidance (= L05 C3) | 1.4.12 E2 | RM:130 | core-requirement | patch | review | - | possible |
| L01 F8 | `next` incomplete after init recovery | 1.4.12 E2 | RM:130 | workspace-maintenance | patch | review | - | unlikely |
| L01 F2 | One misleading sentence (crash race; cut first) | 1.4.12 E2 | RM:130, 159 | workspace-maintenance | patch | review | - | unlikely |

### A.5 1.4.12 E3 - windows, pods, desktop

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| L03 D2 | Resumed pane invisible before registration; a second inspect opens a second | 1.4.12 E3 | RM:131; RN/critique:69, 121 | session-transport | patch | review | critique: overlaps s2 P3 | unlikely - tmux |
| L03 E3 | Checkout moved while a window holds a claim (= L11 D3) | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | unlikely |
| L03 E1 | Pod resume over 20 s, way out untold | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | unlikely - tmux |
| L03 C1 | Possible early claim release | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | unlikely - tmux |
| L03 G1 | Stray continue phrase | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | unlikely - tmux |
| L02 G1 | Manifest vanishes, way out untold (cut first) | 1.4.12 E3 | RM:131, 159 | workspace-maintenance | patch | review | - | unlikely |
| L11 D2, E1 | Pod id reuse; supplement on a closed pod | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | unlikely |
| L11 G1 | Closing pod's status names the way out | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | possible - with pods |
| POD-DEFAULT | Second pod's Controller creates or claims in its own pod when the caller is recognised (L06 G1, L11 G2, L12 E2, register H14); 1.4.11 added text only | 1.4.12 E3 | RM:131, 220-221; OI:762, 926 | core-demand-flow (session-transport) | judgment - where work belongs | review + live-round | needs caller recognition; W walks a second pod | possible - only with pods |
| L04 C1 | Desktop opens a second session, old one left unbound | 1.4.12 E3 | RM:131 | session-transport | patch | review | - | possible - desktop |
| L14 F5 | Outside prompt counted as a nudge | 1.4.12 E3 | RM:131 | session-transport | patch | review | critique: depends on 1.4.14 readers | possible |
| X38 | Desktop window cleared while holding work: a way back, or "left to the user" written as conclusion | 1.4.12 E3 | RM:131, 166; OI:1472-1475; P11:40 | session-transport | patch | live-round (parity) | measured in the 1.4.11 desktop round (not yet driven) | possible - user `/clear` on desktop |
| X40 | Effort (and model) after desktop takeover: measure, then decide a step | 1.4.12 E3 | RM:131, 167; OI:1481-1483; WN/b2-maintainer-decisions.md:28 | session-transport | patch | design (parity) | 1.4.11 desktop round measurement | likely - every desktop relaunch |

### A.6 1.4.12 - W and items whose 1.4.12 batch does not exist in the roadmap

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| W | Close: tmux round and walk (rows scoped to what the version touched + core rows, second-pod row), rotating-seed runs, one gate, owner fast-forward, desktop round | 1.4.12 W | RM:132, 89-91, 202-203 | dev-tooling | n/a | design | all batches | unlikely - dev |
| W-ROWS | New round rows: multi-target `next`, two dependent repositories, second pod's Controller claims its own package, reproducible dead ends | 1.4.12 W | RM:202-203 | dev-tooling | n/a | design | N, E | unlikely |
| W-K30 | Measure the change in Controller turn time | 1.4.12 W | RM:147; OI:1064 | measurement | n/a | live-round | K30 | unlikely |
| D19-REST | "Is a row's precondition true in its mode" into the review checklist | 1.4.12 "T batch" (no such batch) | OI:502 | dev-tooling | n/a | live-round | - | unlikely |
| D20 | Two places where the walk row file disagreed with the field | 1.4.12 "T batch" (no such batch) | OI:506 | dev-tooling | n/a | walk | with D19 | unlikely |
| K26 | Host project memory may hold Wakeflow flow notes; move the "do not write Wakeflow flow into memory" sentence into the skill main file (budget step) | 1.4.12 "text batch" (no such batch) | OI:1044; GL:7923, 7926 | docs-text | patch | live-round | Controller skill at 220/220 (GL:7862) | possible |
| L38 | General "use the user's language" rule in each skill (budget step) | 1.4.12 "text batch" (no such batch) | OI:1291; GL:7948 | docs-text | patch | live-round | same budget; same version as K30 | likely - non-English user |
| Y34 | When the host's own check fails, never hand the helper command to the user | 1.4.12 "text batch" (no such batch) | OI:1551; GL:7948 | docs-text | patch | walk | same budget | unlikely - tmux only |
| K31-TOOL | `wf metrics` time-allocation table from sub-agent records | 1.4.12 "tool batch" (no such batch) | OI:1071; RM:152 | dev-tooling | n/a | owner-ruling | - | unlikely |
| H26-1 | Desktop stale Design window has no route in `status`/`next` | 1.4.12 "window batch" (no such batch) | OI:817; GL:7844; WN/b7a-review-decisions.md:47 | session-transport | patch | review | - | possible - desktop after update |
| J6-REST | Status route for the detached window's leftover locator | 1.4.12 "window batch" (no such batch) | OI:956; GL:7840; WN/b7a-review-2.md:60 | workspace-maintenance | patch | review | - | unlikely |
| G20 | Status and window judgment name different owners (L12 D4) | 1.4.12 "when routes derive from the judgment's action" (no such batch) | OI:701-704; GL:7839 | core-demand-flow | patch | review | - | possible |
| F12 | Whether product windows get the helper pre-approval restriction and read-only git rules | 1.4.12, after the layers doc | OI:607-611 | protection | patch | review | LAYERS-DOC | unlikely |
| Y33 | Whether the Controller may read a tmux pane's screen to tell the user what a dialog asks | 1.4.12, after the layers doc | OI:1546-1548; GL:7923 | session-transport | patch | live-round | LAYERS-DOC | unlikely - tmux only |

### A.7 Real-Demand phase (as written: after 1.4.12; see Part F for the corrected premise)

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D9 | One all-role real Demand in the formal workspace; owner picks topic and time | real-Demand phase (after 1.4.12 deploy) | RM:18-20, 46, 177; BM:128; OI:770; NV:163 | core-demand-flow | judgment | owner-ruling | reorder after it (RM:21); 1.4.13 contents and merge (RM:47, 102); stage-2 ruling (RM:250) | n/a - it is real use |
| NEXT-LARGER | Next all-role real requirement chosen large, with done-definition first; answers whether ceremony scales | real-Demand phase | NV:201 | core-demand-flow | judgment | owner-ruling | D9 | n/a - real use |
| C7 | Quality guardrail "defects that come back after completion", read first on real Demands | real-Demand phase (2 weeks and >= 5 real Demands) | RM:46; BM:110; NV:202, 215; DT:142 | measurement | n/a | owner-ruling | gates task enlargement (NV:202) | n/a - measurement |
| MEAS-5RD | Measurements concluded at 5 real Demands: A1, A2, A3, B1, B2, B5, C1, C2, C5, D1, D3, D7 (D2 at 2; D8 at one cross-repo Demand) | real-Demand phase | BM:83-127, 174 | measurement | n/a | design | real Demands | n/a - measurement |
| MEAS-4W | A5 never-called tools and operations; F3 recovery counts: 4 weeks of real use | real-Demand phase | BM:87, 150 | measurement | n/a | design | CUTS-BY-USAGE reads A5 | n/a |
| MEAS-USED | E5 compactions per window, F7 helper/server agreement, F9 helper dir size, F11 drafts and fixtures: once on a used workspace | real-Demand phase ("used workspace once") | BM:138, 154, 156, 158 | measurement | n/a | design | K21 thresholds read E5 | n/a |
| K22-6 | First real usage-record numbers wait for the formal workspace's first Demand | real-Demand phase | OI:1031 | measurement | n/a | design | - | n/a |
| D16-REST | Real ledger and formal workspace not read yet: C/D "5 real Demands", F "used workspace once" | real-Demand phase | OI:485-489 | measurement | n/a | design | MEAS-* | n/a |
| D8-READ | Read the closing report and archive page on the next two real Demands | real-Demand phase | D8:108 | core-acceptance | judgment | design | - | n/a |

### A.8 1.4.13

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| STAGE2-FORMS | Design/Test stage 2: differential and measured verification forms as Test optional skills, published to the Test surface; A/A step; repository verify pointer read at the base revision | 1.4.13 | RM:47, 268-281; ST/s6; P11:268-276; GL:7720 | core-acceptance | judgment | study + owner-ruling | STAGE2-RULING; Codex skill discovery unmeasured (RM:278) | possible - real-environment checks |
| STAGE2-RULING | The eight stage-2 items decided when the 1.4.13 plan is written, "with stage-1 readings from real use" | 1.4.13 plan | RM:250-254; ST/s6 section 10 | core-acceptance | judgment | owner-ruling | needs real-use readings (Part F) | n/a - a ruling |
| STAGE2-OLD-CANDIDATES | Contract frozen before work, per-criterion runner, run-record members: not done, triggers kept; "Test proves its harness" becomes the A/A step | 1.4.13 (as non-items) | RM:280-281; NV:216 | core-acceptance | judgment | design | triggers | unknown |
| H19 | Hand-set model not kept at relaunch; record the model-switch event (PostModelSwitch), carry `--model` | 1.4.13 | RM:170, 207; OI:778-780 (says 1.4.12); P11:248 (says 1.4.12) | session-transport | patch | live-round | after H22 (ST/s7:139); two hook-record readers change | likely - users switch models |
| H22 | Record each segment's start values and what Wakeflow launched with, at the source (s7 R4 `launchFlags`) | 1.4.13 | RM:171, 207; OI:789-791 (says 1.4.12) | session-transport | patch | design | before H19 | possible |
| D18 | Live-round checker reads driver-saved tool results (`saved`; the checker's "second phase", ~200 + 120 lines), built only if rows still rely on statements after R | 1.4.13 (conditional) | RM:169; OI:494-497 (says 1.4.12); GL:7817; WN/t2-design-note.md:16, 95, 143 ("第二期放 1.4.12"); WN/t2-maintainer-decisions.md:8 | dev-tooling | n/a | live-round | R | unlikely |
| 1.4.13-FOUND | "What the real Demand finds" | 1.4.13 | RM:47 | (unknown) | (unknown) | real-use | D9 | n/a |
| CHECK-RUNS | Check results as observed evidence (PostToolUse capture first; decide with the stage-2 candidates) | 1.4.13 by study; no RM line | ST/s7:145-146, 158; NV:54, 66 (1.4.11); OI:1034 (K23: "排在 1.4.9，看数字再定", dead slot) | core-evidence | judgment | design | STAGE2-RULING | possible |
| TEST-ISOLATION | Test and product share a checkout; no reset step; isolation/reset mechanism "not in this version" | none (P11 said not 1.4.11) | P11:223-224 | core-acceptance | judgment | walk | s6 own clone may cover it | possible |

### A.9 1.4.14 (original scope)

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| OOP-READERS | One reader per kind outside the server (config, binding, locator, hook records, landing rule), s2 batches M, P1-P4 | 1.4.14 | RM:48, 172; ST/s2; RN/reading-notes:3-30 | session-transport (workspace-maintenance) | patch | study | T0a harness; re-derived inventory (RM:222-223); a CLAUDE.md change shown to owner (RN/reading-notes:25) | unlikely - invisible (F7 saw 0 divergences) |
| L31-READ | Binding/locator readers (read half) | 1.4.14 via L33 | RM:172; OI:1250-1253 (says 1.4.12); LDM:79 (says 1.4.12) | session-transport | patch | study | OOP-READERS | unlikely |
| L32 | Two hook-record parsers; helper takes the inspect conclusion; drop the time bound | 1.4.14 | RM:172; OI:1254-1257 (says 1.4.11); P11:32 (1.4.12); BS:290 | session-transport | patch | study | OOP-READERS | unlikely |
| L33 | Out-of-process readers read config by their own rules | 1.4.14 | RM:172; OI:1261-1263 (no version) | workspace-maintenance | patch | study | OOP-READERS | unlikely |
| L34 / ARCHIVE-READER | One archive reader (s3 B1-B4), damaged-archive page, continue refuses an incomplete record | 1.4.14 | RM:48, 173; OI:1264-1266 (says 1.4.11); P11:34 (1.4.12); ST/s3 | core-evidence | judgment - what history counts as verified | study | owner runs the diff on a copy of the formal ledger (RN/reading-notes:44-45) | unlikely - healthy archives unchanged |
| L10 DE1, DE2, C2 | Archive/continue rows closed by s3 | 1.4.14 (via s3) | RN/critique:121; RN/reading-notes:40-41, 48 | core-evidence | judgment | review | ARCHIVE-READER | unlikely |
| L39 | Two copies of "a session's last values" -> one | 1.4.14 | RM:174; OI:1292-1294 (says 1.4.12); ST/s8:37, 183 (as one of "both 1.4.12 merges") | session-transport | patch | review | OOP-READERS (P2) | unlikely |
| SESSION-INDEX | Session -> workspace index written at binding; cheap hooks; measure first | 1.4.14 | RM:48, 181-183; ST/o6:229-233; RN/critique:61 | session-transport | patch | study | OOP-READERS | likely - every hook event in every Claude session (78-80 ms) |
| B22 | Evidence and Demand-creation recovery dead ends (needs a damaged marker) | 1.4.14 | RM:175; OI:291 (OI:286 still says 1.4.11); P11:38 (1.4.12 design) | protection | patch | study + reproduction | ARCHIVE-READER (same reading) | unlikely - needs damage |
| O5-VERIFY | Read-only offline ledger check after the archive merge; decide then whether to expose it | 1.4.14 | RM:56-57 | core-evidence | judgment | study | ARCHIVE-READER | unlikely |
| INVENTORY-REDO | Re-derive s2/s3 inventories on the previous version's bytes (28 pairs, 9 approvals, 21 differences) | 1.4.14 | RM:222-223; RN/critique:65-69 | dev-tooling | n/a | review | 1.4.12, 1.4.13 changes | unlikely |
| ON-1.4.14-CODE | Rule: line-review rows whose fix lands on code 1.4.14 rewrites and that do not block the main line go with 1.4.14 | 1.4.14 | RM:119; RN/critique:121 | (mixed) | patch | review | which rows: Part E | unknown |

### A.10 1.4.15 (now merged into 1.4.14 by RM:98-101)

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| TEXT-SPLIT | Windows reference split by transport (a tmux-flow twin), one rule one home | 1.4.15 | RM:49, 208; ST/s5 section 4; RN/reading-notes:117-120 | docs-text | patch | study | O4-EVAL "before" it (RM:55) | likely - every Controller read (8-21 KB) |
| WINDOWS-ONE-READ | Status carries judgment and steps per routed window; inspect only the window acted on | 1.4.15 | RM:49, 208; ST/o6:198-202 | session-transport | patch | study | touches the 1.4.10 "fresh observation" rule; s4 U8 (RN/reading-notes:64-65) | likely - 49% of calls in the test workspace |
| GATE-SLIM | Gate slimming: R1 duplicate rows, `turn-complete` case at the next event-schema version, tooling tests and crash sweeps out of the gate | 1.4.15 | RM:49; ST/o2:200-209 | dev-tooling | n/a | study | - | unlikely |
| DOC-ARCHIVE | Archive ~34,000 lines of non-current docs; test that prose counts match code constants | 1.4.15 | RM:187-188, 208; RN/critique:81; ST/o3:219-243 | docs-text | n/a | study | handoff pointer check does not guard it (RM:187-188) | unlikely |
| CODEX-ROUND | Live Codex round and what it finds (L13 rows 1-12, E1, E3, E6, E7, H26-2, L10 LIVE 3, Codex README project/thread text) | 1.4.15 (also "before 1.5.0") | RM:49; OI:545, 817; NV:170; P11:171; BM:141; MI:83; ST/o3:235; ST/V3:198-220; RN/reading-notes:199 | session-transport | patch | study | before the outward 1.5.0 | unlikely - desktop Claude user |
| L13-ROWS | L13 D2, DE1, C1-C5, G1-G6 (Codex host rows) | 1.4.15 (Codex round) | RN/critique:120; ST/V3:107-120 | session-transport (docs-text) | patch | review | CODEX-ROUND | unlikely |
| HOST-STUDY | Read-only study: every thing Wakeflow asks of the host, what each host and transport provides, what a swap would delete | 1.4.15 | RM:69-71, 94; GL:7880 | executor (session-transport) | n/a | owner-ruling | read by the 1.5.0 retirement list; swaps after 1.5.0 | unlikely |
| TEXT-ONLY-ROWS | Misleading-only line-review rows not on the main line | 1.4.15 | RM:119; RN/critique:120; RN/first-draft:95 | docs-text | patch | review | list owed by D0-f | possible |
| CTRL-SKILL-220 | Controller skill source exactly at its 220-line cap, left to the 1.4.15 text cleanup | 1.4.15 | GL:7862 | docs-text | n/a | review | blocks K26, L38, Y34 without a budget step | unlikely |
| TEXT-RULE-CLEANUP | Delete sentences a judgment already carries; s5 rules to keep text pruned (pin reasons, one-home check, rendered-byte budgets, version-close pin check), replacing the K25 ruling needs an owner decision | 1.4.15 (via s5); P11 put it in "the 1.4.12 plan" | P11:268-270; ST/s5 section 5; RN/reading-notes:121-130; RN/first-draft:43 | docs-text | n/a | study | O4-EVAL | unlikely |
| S5-FALSE-SENTENCES | s5's sentences false or half true at HEAD, #2-#7 (#1 fixed in B6): private-handle scan claim, Codex launch-step text, desktop permit send, another-attempt rule, `stalled` definition, escalate wording | none in RM ("the text batch", RN/reading-notes:131; s5 is a basis of the RM:49 1.4.15 row) | ST/s5:99-108; RN/reading-notes:131 | docs-text | patch | study | the line-review rule RM:119 would send text-only rows to 1.4.15 | possible - #4, #5 sit on the desktop and Test paths |
| O4-EVAL | Real-model evaluation from own incidents (first 10 cases, ~$30 per run, never in the gate) | real-Demand phase ("after real requirements") and before the 1.4.15 text cleanup | RM:54-55, 264; NV:170; CS:399; RN/reading-notes:230-240 | measurement | n/a | study | conflicts after the merge and the premise (Part E) | unlikely |

### A.11 1.5.0

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| MERGE-REVIEW | One review rule parameterised by work kind; the six review-line inconsistencies ruled in the 1.5.0 design | 1.5.0 | RM:50; NV:67, 169; CS:310, 368 | core-acceptance | judgment | study | AGG-MODEL-TESTS before it; "test half already used" (CS:310) | likely |
| MERGE-ASK | One question, one answer (escalate and park merged) | 1.5.0 | RM:50; NV:67; D8:45, 161 | core-demand-flow | judgment - who decides | design | D8 wanted two real Demands first | likely |
| MERGE-REISSUE | One re-delivery basis | 1.5.0 | RM:50; NV:67 | core-demand-flow | judgment | design | AGG-MODEL-TESTS | possible |
| K21 | Window rotation as a projection of the window process: signal, steps, hand-over; forced rotation/context thresholds as one cause; notes into product memory at rotation | 1.5.0 | RM:50; OI:1053-1056; D10:29, 174; CS:279; WR:103 | session-transport | patch | owner-ruling | E5 measurement; window-rotation plan to be rewritten (CS:279) | likely - long Controller sessions compact |
| OUTWARD | English entry, demo and real numbers; talk about trade-offs | 1.5.0 | RM:50; NV:67 | docs-text (release) | n/a | design | "real numbers" (Part F) | unlikely |
| CUTS-BY-USAGE | Cuts by usage records and the retirement list | 1.5.0 | RM:50, 92-94; NV:56, 67 | measurement (release) | n/a | design | MEAS-4W A5; HOST-STUDY | unknown |
| H17B / R7 | Each result records model and permission mode (s7 R7 `producedUnder`) | 1.5.0 | RM:50; P11:41; ST/s7:64, 96, 127; ST/o3:76 | core-evidence | judgment | owner-ruling | S7-R6-R8-READERS | unlikely - invisible |
| R8 | Commit records the caller window (also "review unit shows which window imported") | 1.5.0 | RM:50; D10:17, 30, 101, 171; ST/s7:65, 96; ST/L14:149 | core-evidence | judgment | design | S7-R6-R8-READERS | unlikely |
| R33 / R6 | Branch moved under an accepted target goes unseen; designed with "repository state at hand-offs" (s7 R6, assigned checkout) | 1.5.0 (earlier if met in the real Demand) | RM:176; P11:39; GL:7714; CS:156, 300; ST/s7:63, 156-157; D10:38 | core-evidence | judgment | study | S7-R6-R8-READERS; RM:50 does not list "hand-off state" | possible - user moves or rebases branches |
| AGG-MODEL-TESTS | Demand aggregate pure-core model tests (random command sequences, upgrade, replay, snapshot) before the first persisted-state version | 1.5.0 (before the merges) | RM:189-190; RN/reading-notes:106-109 | dev-tooling | n/a | study | MERGE-* | unlikely |
| TAG-1.5.0 | Next `v*` tag | 1.5.0 | ADR21:78; P11:20 | release | n/a | owner-ruling | release check | n/a |
| O6-PUBLIC-SHAPES | o6 savings that change public tool shapes: catalogue per role and diet (#2), review inspect without repeats (#4), references split by Demand shape (#5), one prompt path (#6), evidence in one call (#7), hook facts by closed day (#8), blocked previews without echo (#10) | none in RM (reading notes: "1.5.0-boundary candidates"; first draft had #2, #4, #7 in 1.4.15) | RN/reading-notes:180-182; RN/first-draft:43, 92; ST/o6:203-237 | session-transport (core-demand-flow) | patch | study | - | likely - context and calls per Demand |

### A.12 After 1.5.0

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| HOST-SWAPS | Use host capabilities behind the transport port, one by one, each with design and critique | after 1.5.0 | RM:70-71; GL:7880 | executor (session-transport) | patch | owner-ruling | HOST-STUDY | unknown |
| SCOPE-CUTS | Cut scope using the host study and the 1.5.0 retirement list; nothing cut before 1.5.0 | after 1.5.0 | RM:92-94; GL:7881 | release | n/a | owner-ruling | D0-j, HOST-STUDY | unknown |
| REAL-USE | Owner: real use on the product repositories starts after 1.5.0 (relayed by the coordinator; in no document) | after 1.5.0 | coordinator message, 2026-12-07 | core-demand-flow | judgment | owner-ruling | contradicts RM:18, 46, 177 | n/a |

### A.13 Waits for a real occurrence (and two design items left with no slot)

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| PROTECTION-SHELVED | Seeded power-loss model (A), independent ledger check/provenance (B), protection-class entries B22-B25 and L28's rest: only when met in the field; existing protections removed when usage records show wear | waits for a real occurrence | HT:49; RM:38-39, 56 | protection | patch | owner-ruling | - | unlikely |
| O5-LINKS | Keep hook records a decision cites as managed evidence; keep patch bodies in commit evidence | waits for a real occurrence (shelved until real use needs it) | RN/reading-notes:249-252 | core-evidence | judgment | study | - | possible - records age out after 30 days |
| B4 | Target ends a turn without importing: decide target-side interception at the first case | waits for a real occurrence | BM:97 | core-acceptance | patch | design | - | unknown - 0 cases so far |
| K27 | `delegatedItems` recognises supplement packages | waits for a real occurrence (first real Demand deciding on a supplement item) | OI:1045-1049 | core-requirement | judgment | review | - | possible |
| RULING-7-ENTRANCE | Re-add the task-plan second confirmation if a real Demand wants it | waits for a real occurrence | RM:248 | core-demand-flow | judgment | owner-ruling | RULING-7 | unlikely |
| L37-3 | Refuse deliveries to a cleared, not yet adopted window: decide at the second occurrence (items 1-2 are limits) | waits for a real occurrence | OI:1282 | session-transport | patch | live-round | - | possible |
| ONE-CLASS-TEXT | "Name a class of problem, not one instance" in review text, when rework ping-pong appears | waits for a real occurrence | NV:138 | docs-text | patch | design | - | possible |
| AGREEMENT-STRUCTURE | Structure for standing agreements only when instruction files prove insufficient in real use | waits for a real occurrence | D8:89 | core-requirement | judgment | design | - | unknown |
| GATE-UNJUSTIFIED-ACCEPT | A gate if real Demands repeatedly show "accepted, not met, no basis" (C5) | waits for a real occurrence | D8:125; BM:108 | core-acceptance | judgment | design | MEAS-5RD C5 | unknown |
| BASELINE-ROUND | Add back the opening baseline round if late baseline stalls show up (D8) | waits for a real occurrence | NV:74; BM:127 | core-acceptance | judgment | design | D8 measurement | unknown |
| S7-R9-R10 | Helper-act file and wake-up line, only if a round still lists them as attested after R1-R5 | waits for a real occurrence (a round receipt that still lists them as attested) | ST/s7:141-142, 163 | dev-tooling | n/a | study | R, H19, H22 | unlikely |
| RISK-GRADED-REVIEW | Risk-graded review with per-repository sensitive paths, designed with the observed change scope | none (last written slot 1.4.11) | NV:138; D8:127, 158 | core-acceptance | judgment | design | R33/R6 | possible |
| SCOPE-DEVIATION | Highlight track E: structured scope in the task package (expected paths, non-goals), deviation signals at import, review, completion, and a generated static view of decisions and evidence (whether the existing ledger reading page covers the view: unknown) | none (draft plan, no slot) | HT:17, 37, 48 | core-acceptance | judgment | design | - | possible |

### A.14 Open register entries with no live slot, and unplaced line-review rows

Status is taken from the last note of each entry as read in this study; entries marked `(not re-read)` were listed as
open in my first pass but their last note was not re-read in full (Part E).

| id | what | slot as written | source | layer | kind | origin | depends on / blocks | met in real use? (mine) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A3 | Claude Code version not detected or pinned; helper and observer rely on unpublished UI/wrapper text (remainder) | none | OI:124 | session-transport | patch | review | - | possible |
| B3 | Hook directory read cap 16,384 / 30-day retention (dead slot "1.3.0") | none (dead) | OI:175; ST/o3:71 | protection | patch | review | - | unlikely |
| B7 | Lock owner liveness residue (stage owner) | none | OI:202; ST/o3:80-81 | protection | patch | review | - | unlikely |
| B8 | Interrupted maintenance transaction after code change (remainder; not re-read) | none | OI:209 | protection | patch | review | - | unlikely |
| B9 | Real-process interruption matrix incomplete (creation, planning, binding) | none | OI:216; ST/o3:81-83 | dev-tooling | n/a | review | - | unlikely |
| B11 | Platform scope declaration remainder (not re-read) | none | OI:226 | release | n/a | review | ADR21 | unlikely |
| B13 | Malformed atomic entry in the hook directory breaks later writes (remainder) | none | OI:234 | protection | patch | review | - | unlikely |
| B14 | Session hook vs run identity remainder (not re-read) | none | OI:240 | session-transport | patch | review | - | unknown |
| B15 | Status/verify read every retained hook record; cost grows (o6 #8 is the fix candidate) | none | OI:247; ST/o6:226-228 | session-transport | patch | live-round | SESSION-INDEX | possible - grows with use |
| B16 | Two post-commit write failures not told apart | none | OI:255 | protection | patch | review | - | unlikely |
| B21-REST | Lifecycle journal: entry closed 2026-11-29; remainder line only (power loss not proven; the same dead end on evidence and creation is B22) | none (entry closed) | OI:280-283 | protection | patch | review | PROTECTION-SHELVED, B22 | unlikely |
| B23 | Crash while sealing an archive leaves an uncleaned candidate dir | none | OI:292 | protection | patch | study | PROTECTION-SHELVED | unlikely |
| B24, B25 | Persistent concurrent rewrite ends a call in conflict; B25's one remainder (window projection check reports a race as `unsafe`; the rest closed with L24) (mergeable, ST/o3:68) | none | OI:295, 298-301 | protection | patch | review | PROTECTION-SHELVED | unlikely |
| B27 | Cancel reason not canonical; wrong refusal class | none | OI:305 | core-demand-flow | patch | review | - | unlikely |
| C2 | No post-1.0 compatibility policy for persisted data (dead slot "batch 4") | none (dead) | OI:324; ST/o3:71 | release | judgment | review | MERGE-* change persisted state | unlikely |
| C12 | CI and pre-push remainder (mostly done, ST/o3:62-63) | none | OI:375 | dev-tooling | n/a | review | - | unlikely |
| D3 | Scenario fixtures put repositories beside the workspace, real layout nests them (remainder) | none | OI:416 | dev-tooling | n/a | review | - | unlikely |
| D5 | Helper typed and contract shared: remainder (helper-to-tool join, ST/o2:225-226) | none | OI:424 | dev-tooling | n/a | review | T0b partly | unlikely |
| D12 / H7 / K18 | Full pod per parallel Demand is costly; relative `file:` deps in worktree layout; ordinary-Demand byte target (dead slot "a version of its own") | none (dead) | OI:458, 743, 1019; ST/o3:73 | session-transport | judgment | design | - | possible - parallel Demands |
| E1, E3, E6 | Codex native worktree entry; shared effort compatibility and outside-root paths; Codex app's own Node | none in the register (dead slots); ST/o3:235 ties them to the Codex round (1.4.15 by RM:49) | OI:512, 524, 537; ST/o3:71-74, 235 | session-transport | patch | review | CODEX-ROUND | unlikely |
| E4-REST | Claude-only text in the Codex artifact (remainder) | none | OI:529; ST/o3:63 | docs-text | patch | review | CODEX-ROUND | unlikely |
| F2 | No caller check for Controller-only actions (first step done) | none | OI:555 | protection | patch | review | ADR-0031 | unlikely |
| G1 | No diagnostics landing point (remainder) | none | OI:619 | dev-tooling | n/a | review | - | unlikely |
| G5 | Refusal reasons absent from agent text (remainder) | none | OI:637 | docs-text | patch | review | o2 refusal table | possible |
| G8 | Observer failures invisible (remainder) | none | OI:649 | session-transport | patch | review | - | possible |
| G9 | No fault injection / "never unexpected" sweep | none | OI:653; ST/o3:84 | dev-tooling | n/a | review | - | unlikely |
| H2 | Continue vs supplement each half a mechanism (dead slot "final round") | none (dead) | OI:720; ST/o3:71 | core-requirement | judgment | review | - | possible |
| H20 | Limits of "a session's last values" from hook records | none (limits written in text) | OI:781-783 | session-transport | patch | review | H22 | possible |
| H21 | A never-chosen permission mode is carried; field cost seen 2026-12-06 | none | OI:785-788; GL:7924 | session-transport | patch | live-round | - | likely - after a config change |
| H25-REST | Supplement preview cannot see the merged total; push past 20 criteria refused only at continue | none | OI:812 | core-requirement | judgment | review | - | unlikely |
| H27-CORNER | Pane older than the 30-day retention switched conversations: still released as gone | none (register only) | OI:823; GL:7969 | session-transport | patch | review | - | unlikely |
| I23-4 | Two paths for what product/Test windows read: who uses each | none | OI:922 | docs-text | patch | design | - | unknown |
| J4 | Settings: Wakeflow rules not tracked (o3 says the code now has the list) | none | OI:944; ST/o3:90 | workspace-maintenance | patch | review | - | unlikely |
| K2-REST | Host observations transcribed by the model; 16-pane cap (remainder) | none | OI:970 | session-transport | patch | review | - | possible - two pods |
| K4 | Full 20-tool catalogue in every window (= K11 6; o6 #2) | none | OI:980; ST/o3:67 | session-transport | patch | review | O6-PUBLIC-SHAPES | likely - every window turn |
| K5-REST | Slim results; review inspection resends the package (o6 #4) | none | OI:987 | core-acceptance | patch | review | O6-PUBLIC-SHAPES | likely |
| K8 | Maintenance preview repeats steps (remainder) | none | OI:1001 | workspace-maintenance | patch | review | - | possible |
| K10-K17 | Remainders of the 1.4 stages 1-5 (dead slots "1.4 stage N"; K10 commit evidence, K13 links/names, K14 observation start, K15 privacy scan, K16/K17 text) | none (dead) | OI:1007-1018; ST/o3:72, 105 | core-evidence (mixed) | judgment | review | - | possible |
| K20 | Repeated replay and parse in one call | none | OI:1025-1028 | dev-tooling | n/a | study | - | unlikely - perf only |
| K22-1..5 | Usage-record gaps (per process, unknown Demand rows, Codex roles, open Demands, read-only lines) | none | OI:1031 | measurement | n/a | design | - | unlikely |
| K25 | Retirement conditions table; every version close reads host release notes (standing practice) | none (standing practice at every version close) | OI:1038-1040; RC | measurement | n/a | owner-ruling | HOST-STUDY | unlikely |
| L1-REST | Phase rules: prepare guard branches; "every reachable state's `next` passes decide" property not written | none (dead) | OI:1078, 1081; ST/o3:72 | core-demand-flow | patch | review | T0c / AGG-MODEL-TESTS | unknown |
| L5 | Monolithic maintenance and aggregate files (dead slot "1.3.1") | none (dead) | OI:1103; ST/o3:72 | dev-tooling | n/a | review | - | unlikely |
| L10 | Process death or power loss leaves states that cannot recover (dead slot "1.4.2/1.4.3") | none (dead) | OI:1130; ST/o3:72, 88 | protection | patch | study | PROTECTION-SHELVED | unlikely |
| L16 | Staging-residue classification written three times | none | OI:1189 | dev-tooling | n/a | review | - | unlikely |
| L24-REST | Label-plus-inner-reason codes: entry closed 2026-11-29; deliberate deferrals listed (evidence segment I/O split, enum templates, two lock acquisitions without refusal mapping) | none (entry closed) | OI:1226 | dev-tooling | n/a | review | - | unlikely |
| L28 | Aggregate revalidates whole state after each transition (rest of the plan) | none | OI:1240-1242 | dev-tooling | n/a | study | PROTECTION-SHELVED (HT:49 names L28) | unlikely |
| L29 | Theme D remainders | none ("does not block this version") | OI:1243-1245 | dev-tooling | n/a | review | - | unlikely |
| L30 | `lifecycle.escalate-demand` has no producer | none | OI:1247-1249 | core-demand-flow | n/a | review | MERGE-ASK | unlikely |
| L37-1/2 | Kept switched-in conversation has no way to bind; switch after issue and before paste unseen | none (limits) | OI:1282 | session-transport | patch | live-round | - | possible |
| M3, M4, M6, M7 | Overview and atlas stale; capability table and alignment ledger behind code; old inventories | none | OI:1309, 1313, 1322, 1325 | docs-text | n/a | review | DOC-ARCHIVE | unlikely |
| W36 | Applying evidence with thousands of files takes minutes | none ("待排") | OI:1416 | core-evidence | patch | review | - | unlikely |
| X13 | `set_session_title` confirmation unverified (dead slot "final round") | none (dead) | OI:1439; ST/o3:71 | session-transport | patch | live-round | - | possible |
| X18 | First-run auto classifier rejects the helper (not re-read) | none | OI:1444 | session-transport | patch | live-round | - | possible |
| X33-REST | Detached pod checkouts: registration accepts detached; import does not check branch | none (dead "1.3.2") | OI:1459; ST/o3:72 | session-transport | patch | live-round | K10-2 | possible - pods on desktop |
| X34 | Clickable session links on the active page (dead slot "stage 4 or 6") | none (dead) | OI:1460; ST/o3:72 | session-transport | patch | design | verify `claude://` links first | possible |
| Y24 | Cancelled call writes an incident record | none | OI:1515-1516 | dev-tooling | n/a | design | - | possible |
| Y30, Y31, Y32 | tmux: status label sometimes missing; user-opened window not adopted; user's choice not kept across server restart | none (register only) | OI:1540-1545 | session-transport | patch | live-round | - | unlikely - tmux only |
| Z2, Z5, Z8, Z9, Z10, Z14 | 1.3.0 final-round leftovers (reconcile confirmation per update, worktree `--wait 0`, resend after refused callback, hook `cwd`, untriggered paths, deleted desktop session reported pending) (not re-read) | none | OI:1558-1570; ST/o3:93 | session-transport (mixed) | patch | live-round | - | possible |
| L11 A1 | One wasted step on desktop (pod) | none (critique: unaccounted) | RN/critique:127 | session-transport | patch | review | - | possible |
| L02 D2 | Stuck up to 30 days after a rollback | none | RN/critique:130 | workspace-maintenance | patch | review | - | unlikely |
| L02 C1 | Misleading; old server keeps writing (after D2) | none | RN/critique:131 | workspace-maintenance | patch | review | L02 D2 | unlikely |
| L02 G4 | Cross-pod restarts | none | RN/critique:133 | session-transport | patch | review | - | unlikely |
| L03 G2 | One extra read | none | RN/critique:137 | session-transport | patch | review | - | unlikely |
| L04 G4 | Background session left running after a refusal | none | RN/critique:141 | session-transport | patch | review | - | possible - desktop |
| L07 AS1 | Resend risk on tmux | none | RN/critique:149 | session-transport | patch | review | - | unlikely - tmux |
| L07 GP2 | Wrong `callbackLanding`, redundant reissue | none stated (critique: depends on 1.4.14 readers) | RN/critique:121, 150 | session-transport | patch | review | OOP-READERS | possible |
| L08 C1 | Cancel only, via the Controller's own text | none | RN/critique:71, 151 | core-acceptance | patch | review | - | possible |
| L10 D2 | Stuck until a plugin fix | none | RN/critique:154 | core-demand-flow | patch | review | - | unlikely |
| L14 F4 | Desktop cleared window unguarded | none (critique: "~15 or X38 note") | RN/critique:156 | protection | patch | review | X38 | unlikely |
| L14 F2, F3 | Write-guard gaps (instruction files and memory; `cd` into the ledger) | none (register only per RM:184-185; not yet registered) | RM:184-185 | protection | patch | review | ADR-0031 | unlikely |
| L01 F3 | No recovery id after a crash mid first init | none (register only per RM:186; not yet registered) | RM:186 | workspace-maintenance | patch | review | - | unlikely |
| LIVE-V2..V7 | Study LIVE checks not in any round file: L02 L1-L2; L03 L2, L4; L04 2, 4, 5, 6; L05 L1, L2; L07 LV1-LV3; L08 1-3; L09 1-3; L10 1-2; L12 1-3; L14 1-3 | none | ST/V2:187-209; ST/V3:167-196; ST/V4:156-176; ST/V5:167-196; ST/V6:137-160; ST/V7:193-212 | dev-tooling | n/a | review | some may be W-ROWS | unknown |
| LIVE-O6 | `/context` per window on both hosts; host usage per Demand; status and hook timings on the formal workspace | none | ST/o6:239-240 | measurement | n/a | study | SESSION-INDEX "measure first" | unknown |
| O2-ADDS | o2 adds 2-5: tier-0 selection completeness, helper-to-tool join, test-delivery indeterminate path, user-path refusal table; per-gate measurement and "only decreases" inventories | none (only add 1 is T0b) | ST/o2:222-238; RN/reading-notes:143-152 | dev-tooling | n/a | study | - | unlikely |
| O1-TOOL-SAYS | Said by the tool at the moment: quick preview names branch and uncommitted changes; idle status lists unpushed commits; Controller marks its window when the user owns the next step; cleared bound window holding a claim prints a line; first turn after a gap names stopped windows | none ("1.4.12 or later" in notes) | RN/reading-notes:193-196; ST/o1 section 4 (from line 211) | core-demand-flow (session-transport) | patch | study | - | likely - every Demand ends on a branch |
| S4-U6-U8 | Rearm after a window replacement; completion named with a failing gate; status head ranks window routes first | none (s4 says "registered"; no register entry) | ST/s4:92-105, 214-215; RN/reading-notes:64-65 | core-demand-flow | patch | study | WINDOWS-ONE-READ (U8) | possible |
| D10-ROTATION-NOTES | Notes into product-repository memory at rotation; review unit shows the importing window | 1.5.0 by D10, not in RM:50 | D10:101, 174 | session-transport | patch | design | K21, R8 | unknown |

## Part B - everything ever placed in "1.4.15"

Every statement found whose slot is or was "1.4.15" (directly, or "the Codex round" that RM:49 puts in 1.4.15). The
merge sentence itself is RM:98-102: "上表与本文里写着"1.4.15"的各项（文字清理、宿主能力的调研、Codex 一轮等）随之移到
合并后的 1.4.14；逐项的迁移表在 1.4.12 开头整理登记簿（D0）时给出". No register entry names 1.4.15.

| # | item | source line(s) | notes |
| --- | --- | --- | --- |
| B1 | The version itself: "1.4.15 更轻" in the order | RM:22; RN/first-draft:15 | order sentence not updated after RM:98 |
| B2 | Shipped-text cleanup ("出厂文字的整理排在 1.4.15") | RM:36-37 | two text rules start in 1.4.12 (RM:242-244) |
| B3 | Windows reference split by transport; one rule one home | RM:49, 208; RN/first-draft:43 | TEXT-SPLIT; s5 section 4 |
| B4 | Windows read once | RM:49, 208; RN/first-draft:43 | WINDOWS-ONE-READ; o6 #1 |
| B5 | Gate slimming | RM:49; RN/first-draft:15, 43 | GATE-SLIM; o2 section 6 delete list |
| B6 | Archive of non-current documents (~34,000 lines) | RM:49, 187-188, 208; RN/critique:81 | DOC-ARCHIVE |
| B7 | Test holding prose counts to code constants | RM:187-188; RN/critique:81 | with DOC-ARCHIVE |
| B8 | Codex round and what it finds | RM:49; RN/first-draft:15, 43 | CODEX-ROUND |
| B9 | Every L13 row (D2, DE1, C1-C5, G1-G6) and the L13 LIVE rows 1-12 | RN/critique:120; ST/V3:198-220; WN/t2-live-rows.md:213 | through the Codex round |
| B10 | E7 Codex result-size limit measurement | OI:545 ("随 Codex 一轮（1.5.0 之前）") | through the Codex round |
| B11 | H26-2 Codex resume text refreshes windows Codex never reports stale | OI:817 ("Codex 那一轮"); WN/b7a-review-decisions.md:48 | through the Codex round |
| B12 | E1, E2, E3, E6 wait on one real Codex session | ST/o3:235 | through the Codex round (E2 is marked fixed, OI:518) |
| B13 | Codex real session before outward 1.5.0 (E8) | NV:170; CS:399; BM:141; MI:83; P11:171 | the Codex round |
| B14 | L10 LIVE 3 (Codex AGENTS.md loading, real-environment accept then complete) | ST/V6:157-160; WN/t2-live-rows.md:213 | Codex round |
| B15 | Codex README project/thread explanation | RN/reading-notes:199 | "with the Codex round before 1.5.0" |
| B16 | o4 real-model eval must come before "1.4.15 的文字清理" | RM:55; RN/first-draft:49 | ordering constraint, not an item of 1.4.15 |
| B17 | Host-capability read-only study | RM:69-71; GL:7880 | HOST-STUDY; read by 1.5.0 retirement list |
| B18 | Scope cut "依据是 1.4.15 的调研与 1.5.0 的退场清单" | RM:94 | the cut itself is after 1.5.0 |
| B19 | Misleading-only line-review rows ("其余留给 1.4.15") | RM:119; RN/critique:120; RN/first-draft:95 | TEXT-ONLY-ROWS; list not enumerated anywhere |
| B20 | Not in 1.4.12: text split and cleanup, windows read once, doc archive "(1.4.15)" | RM:208; RN/first-draft:92 | restates B3, B4, B6 |
| B21 | Controller skill source at 220/220 lines, "留给 1.4.15 的文字整理" | GL:7862 | CTRL-SKILL-220 |
| B22 | First draft only: "钉子写明出处" (pin reasons) | RN/first-draft:43 | dropped from RM:49; survives in s5 section 5 |
| B23 | First draft only: review inspection without repeats; evidence in one call | RN/first-draft:43 | dropped from RM:49 (o6 #4, #7) |
| B24 | First draft only: tool catalogue diet ("工具目录瘦身") | RN/first-draft:92 | dropped from RM (o6 #2, K4) |
| B25 | The 1.4.15 basis column: s5, o6, o2, o3, L13, o1 | RM:49 | o1's Codex README item is B15; o1's other items are O1-TOOL-SAYS (no slot) |
| B26 | Text-rule cleanup (sentences a judgment already carries) | P11:268-269 (said "进 1.4.12 的计划"); s5 | placed with the text cleanup by the RM basis column; TEXT-RULE-CLEANUP |
| B27 | s5 sentences false or half true at HEAD, #2-#7 | ST/s5:99-108; RN/reading-notes:131 ("the text batch") | only through s5 being a basis of RM:49; S5-FALSE-SENTENCES |

## Part C - problems in the record

### C.1 Items placed in two different slots

| item | one place | the other place |
| --- | --- | --- |
| D18 | OI:497 "1.4.12 建 `saved`"; WN/t2-design-note.md:143 "第二期放 1.4.12" | RM:169 1.4.13, only if rows still rely on statements after R |
| H19 | OI:780 "1.4.12 注册 PostModelSwitch"; P11:248 "1.4.12 再记" | RM:170 1.4.13 |
| H22 | OI:789 header "[中 / 方向，1.4.12]" | RM:171 1.4.13 |
| L39 | OI:1294 "排期：1.4.12"; ST/s8:37 | RM:174 1.4.14 |
| L31 (read half) | OI:1253 "1.4.12 与 L33 一起设计"; LDM:79 "1.4.12" | RM:172 1.4.14 (with L33) |
| L32 | OI:1257 "1.4.11"; P11:32 1.4.12 | RM:172 1.4.14 |
| L33 | OI:1263 (design, no version) | RM:172 1.4.14 |
| L34 | OI:1266 "1.4.11"; P11:34 1.4.12; ST/s8:42 "in 1.4.12" | RM:173 1.4.14 |
| B22 | OI:286 "排在 1.4.11"; P11:38 "修法在 1.4.12 设计" | OI:291 and RM:175 1.4.14 |
| K29 | OI:1059 "1.4.11 排期时定；这一版不改路线" | OI:1060, RM:165 1.4.12 N1 |
| R33 | D10:38 "留给 1.4.11"; P11:39, GL:7714 "挪到 1.4.12" | RM:176 with 1.5.0 "交接处的仓库状态", earlier if met in the real Demand |
| D9 (real Demand) | BM:128 "排在 1.4.10 之后"; RM:18, 46, 177 after 1.4.12 | owner's corrected premise: after 1.5.0 (in no document) |
| K26 | ST/o3:52 "closed in fact" | OI:1044 (2026-12-06 note) new sentence in "1.4.12 的文字批次" |
| s7 R6-R8 readers | ST/s7:94, 141 "1.4.12" | RM: absent; RM:50 has only the 1.5.0 writers |
| Differential check | P11:268 "进 1.4.12 的计划" | RM:47 1.4.13 (stage 2) |
| o6 #2, #4, #7 | RN/first-draft:43, 92 1.4.15 | RN/reading-notes:182 "1.5.0-boundary candidates"; RM: absent |
| o4 eval | RM:54-55 "等真实需求跑完之后再排" | RM:55 "排在 1.4.15 的文字清理之前" (only compatible while the real Demand preceded 1.4.15) |
| Codex round | RM:49 1.4.15 | OI:545, NV:170, P11:171, BM:141 "1.5.0 之前" (compatible; after the merge RM:101 says 1.4.14) |
| X38 | OI:1474 "desktop 一轮之后的第一个版本" | RM:131, 166 1.4.12 E3 (same in effect if the desktop round closes 1.4.11) |

### C.2 Open register entries with no slot (or a dead slot)

- Dead slots per ST/o3:70-78 still open: B3, C2, E1, E3 (1.3.0 batches); L1, L5 ("1.3.1"); K10, K11, K12, X34 ("1.4
  stage N"); L9, L10, X33 ("1.4.2 / 1.4.3 / 1.3.2"); H7, D12, K18 ("a version of its own"); D15, E6, K23 (1.4.7/1.4.9);
  X13, X28 (= X40), H2 ("final round"). C6, D1, D4, V6 are on the same list but closed in fact (C.4).
- Never slotted (from this study): A3, B7, B8, B9, B11, B13, B14, B15, B16, B23, B24, B25 (one remainder), B27, C12, D3,
  D5, E4 (rest), F2, G1, G5, G8, G9, H20, H21, H25 (rest), H27 (corner), I23-4, J4, K2, K4, K5, K8,
  K13-K17, K20, K22-1..5, L16, L24 (rest), L28, L29, L30, L37-1/2, M3, M4, M6, M7, W36, X18, Y24, Y30, Y31, Y32,
  Z2, Z5, Z8, Z9, Z10, Z14. B21 and L24 are closed entries whose remainder lines carry no slot. (Host-constraint entries the register itself excludes from "open" - for example X3,
  X9-X12, X14, X26, X32, Y11-Y13, Y19, Y20, Z16, G15, I20 - are not counted here.)
- Slot written as a batch the roadmap does not have: D19 rest and D20 ("1.4.12 的 T 批", OI:502, 506); K26, L38, Y34
  ("1.4.12 的文字批次", OI:1044, 1291, 1551; RN/critique:70-72 already noted there is no text batch); K31 tooling half
  ("1.4.12 的工具批次", OI:1071, RM:152); H26-1 and J6 rest ("1.4.12 的窗口批次", OI:817, 956); G20 ("随 1.4.12 把路线
  统一从判断的动作派生时", OI:704 - no batch derives routes from the judgment's action).

### C.3 Promised items with no register entry and no later mention (possibly dropped)

1. s4 U6, U7, U8 - ST/s4:214-215 says "U6, U7, U8 registered"; no register entry mentions them.
2. s7 R6-R8 readers one version before the 1.5.0 writers (ST/s7:94, 141) - no batch, no register entry; without them
   a server one version old refuses the whole stream of a Demand holding a v3 record (ST/s7:88-90).
3. o6 savings #2, #4, #5, #6, #7, #8, #10 - in the first draft's 1.4.15 (RN/first-draft:43, 92) or "1.5.0-boundary
   candidates" (RN/reading-notes:182); not in the final RM; only #2 (K4), #4 (K5), #8 (B15) map to register entries.
4. o2 adds 2-5 and per-gate measurement / "only decreases" inventories (ST/o2:222-238) - not in RM (T0b takes add 1).
5. o1 "said by the tool at the moment" design items (RN/reading-notes:193-196) - not in RM or register.
6. o5 next links (decision-cited hook records as managed evidence; patch bodies kept) - RN/reading-notes:249-250 only.
7. Risk-graded review and the observed change scope - last slot 1.4.11 (NV:138; D8:127, 158); since then only as
   R33/R6 at 1.5.0 (RM:176), and RM:50's 1.5.0 row does not list "交接处的仓库状态".
8. Highlight track E structured scope and deviation signals (HT:17, 37, 48) - no slot since 2026-11-29.
9. Test isolation and reset (P11:223-224 "隔离与重置的机制不在这一版") - no later slot.
10. The register entry T2's review promised: "a workspace past the cap gives not observed and register it (new register
    id, section D) for 1.4.12" (WN/t2-review-decisions.md:20). The checker side exists (maintainer-tools.md:780); no D
    entry was found. (The checker's "second phase" of WN/t2-design-note.md:143 is D18 and is accounted for.)
11. 1.4.10 design's 1.5.0 items "notes into product memory at rotation" and "review unit shows which window imported"
    (D10:101, 174) - not in RM:50.
12. Line-review rows still unaccounted after E1-E3 and 1.4.11 B7a: L11 A1, L02 D2, L02 C1, L02 G4, L03 G2, L04 G4,
    L07 AS1, L07 GP2, L08 C1, L10 D2, L14 F4 (RN/critique:118-163). L14 F2, F3 and L01 F3 are "register only"
    (RM:184-186) but have no register entry yet (D0's job).
13. Study LIVE checks with no round row (A.14 LIVE-V2..V7, LIVE-O6).
14. Codex README project/thread explanation - only in RN/reading-notes:199.
15. s5 sentences false or half true at HEAD, #2-#7 (ST/s5:99-108) - sent to "the text batch" (RN/reading-notes:131),
    which does not exist; no register entry; only implicit through s5 in the RM:49 basis column.
16. Checked and accounted for, not dropped: Y27 (closed in 1.4.11 B6, OI:1531), K23 (closed in fact, ST/o3:52), T2's
    second phase (= D18).

### C.4 Items still listed that the record says are done

- ST/o3:41-64: B17, B18, C6, D1, D4, V6, C7, F1, D13, G3, G13, K23, K24, K26, K28, M5, L9, L11, L12, L13, L21, X25,
  Y26, Z1 are closed in fact but not marked; K23, K24, K28 (and K26) are still slotted 1.4.7-1.4.9; D15 is still
  "1.4.7 第 1 批去掉 24" though the E6 ruling kept 24 (ST/o3:73-74). RM:123 (D0-a) is the pending fix.
- H23 is headed "[中 / 死路，已关闭]" (OI:792) yet carries an open E1 direction (OI:804).
- BM:128 D9 still reads "未开始（排在 1.4.10 之后）".
- OI:1059 (K29) still says the route is decided "1.4.11 排期时"; the real ledger read it waited for happened
  (P11:259-260).
- OI:1527 (Y26) shows 1.4.10 batch 1 handled it, while the status line at OI:1526 still reads "未开始" (ST/o3:60).
- OI:474 (D14) remainder "the remote runs two Node versions, in batch 5": CLAUDE.md now describes `verify.yml` with a
  Node 24 floor leg, so the remainder looks done but the entry does not say so (not checked against the workflow file).

### C.5 Body text not updated after the 2026-12-06/07 addenda (and the corrected premise)

- RM:21-22 order still "1.4.14 每种数据一个读法 → 1.4.15 更轻 → 1.5.0" (merge at RM:98-102).
- RM:36-37 "出厂文字的整理排在 1.4.15".
- RM:48-49 the table still has separate 1.4.14 and 1.4.15 rows.
- RM:55 "排在 1.4.15 的文字清理之前".
- RM:69-71 (the 12-06 addendum itself) "调研放在 1.4.15"; RM:94 "1.4.15 的调研".
- RM:119 "其余留给 1.4.15"; RM:187 "挪到 1.4.15"; RM:208 "(1.4.15)".
- RM:121-132 batch table has no row for the layers doc or K30 (added RM:75-82, 145-148); E1's row lacks H29, H30
  and the H23 walk findings (RM:136-143; OI:804).
- RM:134 "次序：D0 → T0a → …" omits the layers doc and K30 and predates the parallel-lane rule (RM:86-88); its
  "运行时约 1,400 行" excludes H29 (+~100), H30 (0-30) and K30 (~10).
- RM:216 "十一批" predates the added batches.
- GL:7862 and GL:7880 still say 1.4.15.
- LDM:79 still places the readers in 1.4.12.
- RM:12, 18-20, 46, 100, 177, 227-228 put the real Demand right after 1.4.12; the owner's corrected premise (after
  1.5.0) is in no document, and BM:128 and OI:770 still describe D9 as the next step.

## Part D - counts

Rows of Part A (a row may name several register or V-row ids; counts are of rows).

Total: **233 rows**. Counted by the first token of the slot cell and the dominant (first) layer of the layer cell. Rows
whose slot is "1.4.15" still read 1.4.15 here, as written, although RM:98-101 moves them into the merged 1.4.14.

| slot as written | rows |
| --- | --- |
| 1.4.12 | 85 |
| real-Demand phase | 10 |
| 1.4.13 | 8 |
| 1.4.14 | 12 |
| 1.4.15 | 10 |
| 1.5.0 | 12 |
| after 1.5.0 | 3 |
| waits for a real occurrence | 11 |
| none | 82 |
| **total** | **233** |

Of the 82 `none` rows, 77 are in A.14 (open register entries, unplaced line-review rows, study LIVE checks and
unslotted study items); the other five are TEST-ISOLATION, S5-FALSE-SENTENCES, O6-PUBLIC-SHAPES, RISK-GRADED-REVIEW and
SCOPE-DEVIATION.

| dominant layer | rows |
| --- | --- |
| core-requirement | 9 |
| core-evidence | 12 |
| core-acceptance | 21 |
| core-demand-flow | 22 |
| executor | 2 |
| session-transport | 57 |
| workspace-maintenance | 12 |
| protection | 15 |
| dev-tooling | 32 |
| docs-text | 30 |
| measurement | 15 |
| release | 4 |
| unknown / mixed | 2 |
| **total** | **233** |

By kind (NV:38-45 ruler, my judgment): patch 116, judgment 44, n/a 72, unknown 1. The four core layers together hold
64 rows. Of the 44 judgment rows, 42 are in the core layers (acceptance 16, evidence 11, demand-flow 10, requirement
5); the other two are C2 (release) and D12/H7/K18 (session-transport).

## Part E - what I could not settle

1. Where the owner's corrected premise (real use after 1.5.0) is to be written and which RM lines it voids
   (RM:18-20, 46, 100-102, 177, 250-254) - needs the owner or maintainer; nothing more to read.
2. **O4 eval vs the merged text cleanup**: RM:54-55 wants the eval after real requirements and before the text
   cleanup; with the cleanup now in 1.4.14 and real use after 1.5.0, both cannot hold - needs an owner ruling; read
   RM:54-55, RN/reading-notes:236-240.
3. **Codex round in the merged version**: RM:99 says one close-out round covers the merged 1.4.14; whether that
   includes the Codex round (RM:49, OI:545 "before 1.5.0") is not said - read RM:98-109 with the owner.
4. **Which line-review rows are "text-only → 1.4.15" and "on 1.4.14 code → 1.4.14"**: RM:119 states the rule but no
   document lists the rows; I reconciled only E1-E3 and the critique's 39 rows, not each of the ~150 rows - read
   ST/V1..V7 tables row by row (D0-f owes this).
5. Which 1.4.12 batch carries the "T batch", "text batch", "tool batch", "window batch" items and G20's "route
   derivation" (C.2) - read the D0 or batch briefs when written, or ask the maintainer.
6. Whether s7 R6-R8 readers are meant to land in 1.4.12, 1.4.13 or the merged 1.4.14 - read ST/s7 section 3 and
   ADR-0033/0034 compatibility notes; RM is silent.
7. Whether the o6 public-shape savings (#2, #4-#7, #10) were deliberately dropped between RN/first-draft and RM or are
   still 1.5.0 candidates - read RN/critique (no attack names them) and ask the maintainer.
8. Whether the 1.4.12 W rows (RM:202-203) are meant to absorb the study LIVE checks - read `tooling/live/rounds/` after
   W is designed.
9. Status of 1.3.0-era and older entries marked `(not re-read)` in A.14 (B8, B11, B14, X18, Z2, Z5, Z8-Z10, Z14) - read
   each entry's last note (ST/o3:93 says Z10 is "mostly walked since").
10. Which batch carries RULING-7 (README promise and retirement-list entry) - RM:247-248 names none.
11. Whether "1.5.0 的'交接处的仓库状态'" (RM:176) is ruled 1.5.0 content although RM:50 omits it - read NV:66-67, 169
    and ST/s7:96.
12. Whether "the 1.5.0 retirement list" (RM:70, 94) is RC (`docs/references/retirement-conditions.md`) or a new list -
    read RC and RM:70.
13. CHECK-RUNS: s7 says decide with the stage-2 candidates (ST/s7:158) while RM:280 keeps run-record members out -
    read ST/s6 and ST/s7 section 6 together.
14. NV:98 "第 4 项等这些数字" - which item of NV section 3/4 it means - read NV:47-67.
15. What the D entry T2's review promised for 1.4.12 was to change, now that the checker already answers not observed past
    the cap (maintainer-tools.md:780) - read WN/t2-review-decisions.md:18-22 and the T2 commit.
16. 1.4.13's own merge decision (RM:102 "等真实 Demand 查出什么之后再定") has no trigger before 1.5.0 under the
    corrected premise - owner.

Blocking a move table for the 1.4.14+1.4.15 merge: items 2 (eval before text cleanup), 3 (Codex round), 4 (the
text-only and on-1.4.14-code row lists), 7 (o6 items dropped from the 1.4.15 draft) and 1 (premise; it decides
whether anything in the move table may still wait for real Demands).

## Part F - items that cannot be finished without real use

Premise applied: real use on the product repositories starts after 1.5.0, so none of these can complete before 1.5.0
unless the dependency is removed or replaced.

### F.1 Items whose completion needs data only real Demands produce

| id | wording that creates the dependency | whole or part |
| --- | --- | --- |
| D9 | RM:18 "1.4.12 部署之后，就在正式工作区走那条用到全部角色的真实 Demand"; NV:163 "挑一条真正用到全部角色的 Alembic 需求来跑"; OI:770 "另由使用者选一条用到全部角色的 Alembic 需求来跑" | whole (it is real use) |
| NEXT-LARGER | NV:201 "下一条全角色的真实需求往大里选" | whole |
| C7 | BM:110 "真实使用满两周，且不少于 5 条真实 Demand"; RM:46 "要真实使用满两周且不少于 5 条 Demand 才读得出"; DT:142 | whole |
| MEAS-5RD | BM:83-127 column "5 条真实 Demand" (D2 "2 条真实 Demand", D8 "一条跨仓库的真实 Demand"); BM:174 "到 5 行时，把第 5 节里'5 条真实 Demand'的各项下结论" | the conclusions; methods exist |
| MEAS-4W | BM:87, 150 "真实使用满四周" | whole |
| MEAS-USED | BM:138 "正式工作区量一次"; BM:154 "用过的工作区量一次"; BM:156, 158 "同上" | part: the used-workspace reading (test-workspace values exist) |
| K22-6 | OI:1031 "第一份真实数字等正式工作区的第一条 Demand" | part 6 only |
| D16-REST | OI:487 "以 5 条真实 Demand 为下结论的条件"; OI:489 "C 组、D 组的'5 条真实 Demand'与 F 组'用过的工作区量一次'的条件都还没到" | part: the conclusions |
| D8-READ | D8:108 "下两条真实 Demand：读收尾汇报与归档页" | whole |
| 1.4.13-FOUND | RM:47 "真实 Demand 查出的" | that part of 1.4.13 |
| STAGE2-RULING | RM:250-251 "建议等真实 Demand 走过、写 1.4.13 的计划时再定，那时有第一阶段在真实使用里的读数" | the timing of the ruling (the forms themselves do not need real use) |
| O4-EVAL | RM:54-55 "2026-12-01 已定'等真实需求跑完之后再排'，照旧"; NV:170 "真实模型评测只有用例清单，等第 3 步的真实需求跑完之后再排"; CS:399; RM:264 "评测照旧等真实 Demand 之后" | whole (its scheduling) |
| TEXT-SPLIT / TEXT-RULE-CLEANUP | RM:55 eval "要排在 1.4.15 的文字清理之前"; NV:135 ("'真实模型评测'那条线一直没有起点"); RC:30-31 (the prompt order and the step-by-step skill text retire only when a scene run with and without them shows no difference, "真实模型评测那条线") | part: measuring whether a sentence earns its place (the split itself does not) |
| CUTS-BY-USAGE | RM:50 "按使用记录与退场清单删减"; NV:56 "用使用记录与真实 Demand 的那几个数决定留不留；使用记录里'从没被调用'的清单决定删哪些工具与操作"; BM:87 A5 "真实使用满四周" | part: the usage-record cuts (the retirement-list half reads HOST-STUDY) |
| OUTWARD | RM:50 "对外的英文入口、演示与真实数字"; NV:67 | part: "real numbers" |
| K21 | WR:103 "排期留到观察过一条真实 Demand 之后的计划里"; BM:138 E5 "窗口什么时候该轮换（1.5.0）… 正式工作区量一次" | part: signals and thresholds |
| MERGE-ASK | D8:45 "等两条真实 Demand 的数据说明两条路确实让人分不清再做"; D8:161 "看两条真实 Demand 之后再定" | part: the evidence D8 asked for (NV:67, 169 ruled the merge for 1.5.0 anyway) |
| MERGE-REVIEW | CS:310 "放在 1.5.0；此时测试那一半已经被用过" | part: the premise that the test half has been used |
| R33 / R6 | RM:176 "真实 Demand 里先碰到就提前"; ST/s7:149 "until a real all-role Demand shows edits outside a checkout"; ST/s7:157 "widen after the all-role Demand (D9)" | part: the earlier trigger and the scope widening |
| CHECK-RUNS (tool's own observations beyond R, H19, H22) | P11:41-42 "后者等真实环境走查与真实 Demand 上的读数"; BS:292 "After the real-environment walk and C3 on real Demands" | whole beyond R1-R5 |
| K27 | OI:1047 "触发条件：出现第一条依 supplement 包的条目做决定的真实 Demand" | whole |
| RULING-7-ENTRANCE | RM:248 "真实 Demand 里想要它时再把入口补上" | whole |
| PROTECTION-SHELVED | HT:49 "搁置，直到真实使用里出现需要它们的问题…只在现场遇到时再做"; same line "哪些在日常使用里造成磨损，由使用记录指出之后逐项决定是否去掉" | whole |
| O5-LINKS / O5 ledger | RM:56 "2026-11-29 的搁置不变"; RN/reading-notes:251 "shelved on 2026-11-29 until real use needs it" | the links and anchoring; O5-VERIFY in 1.4.14 does not depend on it |
| GATE-UNJUSTIFIED-ACCEPT | D8:125 "真实 Demand 里反复出现'不成立却没写凭什么接受'再谈"; BM:108 C5 with "5 条真实 Demand" | whole |
| AGREEMENT-STRUCTURE | D8:89 "真实使用里指令文件不够用时再谈结构" | whole |
| BASELINE-ROUND | BM:127 D8 "一条跨仓库的真实 Demand"; NV:74 "使用报告显示有停顿是因为基线量不出来、而且出现得晚时，再把那一轮加回来" | whole |
| SESSION-INDEX (borderline) | RM:183 "先量再做"; ST/o6:239-240 "status and hook timings on the formal workspace" not measured | part: the measurement on a used workspace |
| ARCHIVE-READER (borderline) | RN/reading-notes:44-45 "The owner runs it on a copy of the formal ledger before the record-reader batch" | part: uses the existing formal ledger (one archived real Demand), not new real use |

### F.2 Places where a document makes the real-Demand phase a precondition or a decision point

- RM:12 "1.4.12 之后的几版只给出暂定的次序，等真实 Demand 走过之后再定"
- RM:18-20 the real Demand right after 1.4.12 deploy; "它越早走，后面的排序越有依据"
- RM:21 "走过真实 Demand 之后按它的读数重排"
- RM:29 "挡在真实 Demand 前面的排最先" (the ordering principle)
- RM:46 real-Demand row; "之后按 Demand 读测量清单"
- RM:47 1.4.13 includes "真实 Demand 查出的"
- RM:54-55 eval waits for real requirements
- RM:89-90 "主要的信号来自正式工作区里的真实 Demand" (why transitional rounds are scoped)
- RM:100 order "1.4.12、真实 Demand、1.4.13、合并后的 1.4.14、1.5.0"
- RM:102 "1.4.13 并不并进去，等真实 Demand 查出什么之后再定"
- RM:104-107 merge rationale relies on real-Demand feedback between versions
- RM:176 R33 earlier if met in the real Demand
- RM:177 real Demand "1.4.12 部署之后"
- RM:227-228 ruling 1 "1.4.12 部署之后就走真实的全角色 Demand；之后的次序暂定、走过之后重排"
- RM:248 ruling 7 entrance re-added when a real Demand wants it
- RM:250-254 stage-2 eight items decided with stage-1 real-use readings
- RM:258, 264 (section 9) the same positions restated
- NV:56 retirement and text kept or cut by usage records and real-Demand numbers
- NV:98 "新版本只有一条真实 Demand 的数据…第 4 项等这些数字"
- NV:163 step 3: an all-role Alembic requirement chosen by the owner
- NV:169-170 the real requirement placed between 1.4.10 and 1.4.11; highlight plan and eval after it
- NV:201-202 the next all-role requirement large; C7 read first
- NV:215 first signal per Demand; C7 cycle
- CS:310 1.5.0 merges after the test half has been used
- CS:399 highlight plan after the real requirement
- D8:45, 89, 108, 125, 161 (merge of two asking paths, agreement structure, reading reports, gates, decision 8)
- WR:103 rotation scheduled after one real Demand is observed
- DT:142 C7 cycle "真实使用满两周且不少于 5 条真实 Demand"
- BM:3 "每条真实 Demand 归档后在第 6 节加一行"; BM:83-128 conclusion column; BM:174 "到 5 行时…下结论"
- OI:487, 489 (D16); OI:770 (H16); OI:1031 (K22); OI:1047 (K27)
- HT:49 protections shelved until real use needs them
- P11:41-42 tool's own observations wait for real-Demand readings
- BS:292 (Q11) the same
- ST/s7:149, 157 hand-off scope widened after D9
- RN/reading-notes:251 ledger shelved until real use needs it
