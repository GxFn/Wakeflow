# Reading notes for the 1.4.12 plan (my own, written while reading the studies; survive a context compaction)

## s2 out-of-process readers (read 2026-12-05) - my conclusions
- Inventory is solid: 28 reader/rule pairs, 22 differ, 8 on VALID data: L1/L2 stale locator (helper uses a locator
  whose bindingId is not the current binding's), H3 landing, H5 session-start presence (cwd check twice), H7 "process
  moved on" (two predicates for one concept), P2 nudge digest with fullwidth at-sign, P3 desktop prompt file read
  without digest check, O1 nudge listing past 4096 entries.
- New fact: L32 cases 2 and 3 cannot come from a target rearm (rearm reuses the envelope, bound stays the first
  preparedAt). So the time bound almost never decides. => dropping the bound is right; it removes the one input the
  helper cannot have.
- Take option (a)+(e): one dependency-free module per kind under a portable root, imported by server/observer/guard,
  inlined into helpers and status line by helpers:build; landing = one function, earliest digest match else earliest
  record carrying exactly the permit id, no time bound; caller lookup onto validator + binding store. No new data kind,
  no format change, no daemon. Matches the standing rulings (one reader per kind; no background program).
- Batches M (census extension + a spike that an .mjs module can be imported by kernel TS through typecheck,
  architecture check, knip, build), P1 (portable layer, move prompt rules + cleared-session rule + path table; no
  behaviour change), P2 (hook-record admission, unreadable policy, selectLanding, conversed, presence, moved-on;
  delete the census copy), P3 (config essentials, binding facts, locator facts; guard imports deny table; status line
  imports fragments), P4 optional. ~1,200 runtime + ~300 tooling.
- Verification = differential: 1.4.11 published helper bytes and server functions as oracle; fast-check generators;
  9 approved differences listed. fast-check already installed.
- Owner points I agree with as recommended: (1) one module run in several processes; (2) keep the helper pre-paste
  guard running the server's own function; (3) drop the time bound; (5) helper refuses on unreadable (absence is not
  evidence); (6) outside readers act on configs the validator refuses, ledger-root rule aligned; (7) fold L39 into P2
  if it stays small. (4) needs a CLAUDE.md change (second fragment root) -> show the user the exact lines.
- Interaction with 1.4.11 B7a: the helper hardening (flag whitelist, role check, caller check) lands in the helper
  fragments now; P3 will move config/binding reading under it - keep the new checks in the shared fragment so P3
  moves them once.
- Finding 1c-4 (observer reads every sibling workspace's config on every hook event) + o6 (78-80 ms per prompt hook,
  273 KB manifest read first): a cost item, measure in M, decide after.

## s3 one archive reader - my conclusions
- Correction worth keeping: there is no single strict reader. The manifest side is in capabilities (archive.ts), the
  commit chain is already checked in governance (readArchivedDemandHistory); the lenient side is the archive locator;
  two more parsers hide in tooling. 21 behavioural differences + 4 shared gaps (verify-report.json never read; manifest
  not checked against its directory).
- Design: one module `governance/demand/demand-archive-reader.ts`, two entry points: locate (absent / unreadable /
  sealed) and read record (complete or verified prefix + damage with position). Three tiers. Nothing after the first
  damaged commit is shown. Healthy archives: zero visible change (page marker v3 unchanged, pages not re-rendered).
- Damaged archive page = verified prefix + one notice line (Q1a). Continue refuses an incomplete record before
  restoring (Q2) - this also closes L10 DE1 (continue writes its journal before checking the payload). Status gets an
  optional `damage` member (Q3). Unreadable archives stay out of history.md for now (Q4).
- Verification: frozen 1.4.11 artifact as oracle; harness `wf archive diff` comparing four boundaries (lifecycle,
  status, pages byte for byte, scan/residue/guard); mutation operators M1-M5; approved differences A1-A9; property
  tests P1-P4. The owner runs it on a copy of the formal ledger before the record-reader batch (Q5).
- Batches B1 seal reader (~650, mostly moves), B2 record reader + page + status (~660, net -100), B3 tooling (~600
  tooling; F10 goes), B4 continue refusal (~40). ~1,350 changed runtime lines, net about -110.
- Links: L10 DE1/DE2 (verified) belong here; s8's differential harness shape is shared with s2.

## s4 next names planning (K29) - my conclusions
- U1 is worse than "a missing hint": on a real-environment Demand, following `next` to test planning with an
  implementation gap can strand a repository with no target until cancel (no implementation package can be planned
  once a test target exists). So this is a correctness item, not polish.
- Take (b): a gap frontier projected from existing facts (criteria of source + attached supplements that no anchor of a
  non-superseded implementation package references), no new record, no persisted digest moves (the Controller route
  is not persisted; the post-acceptance route is untouched). Plus the owner-aware choice of `next` (first movable
  frontier owned by the Controller) - fixes U2.
- Rank: after the Controller's ready target work, before waiting, completion and test planning. Real-environment
  counts too. No "planning complete" fact (c): it records intent, not a fact.
- Batch P1 gap + owner-aware (~300 src, schema `uncovered` on the demand frontier), P2 dependency blocker naming the
  target (closes verified L06 D2: dependsOn on a superseded target refused forever), targets in planning order (U3),
  and U5 (during an escalation, list the admitted work and let `next` name a ready review for the Controller while the
  user's question stays listed).
- U6-U8 registered only. U8 (status head ranks window routes before the Demand's Controller step) links to L12's
  findings and to o6 (49% of calls are window checks) - belongs to a later "status and windows" design, not 1.4.12.
- Scenario chain: 4 rows change, count stays 32. Confirm with `wf metrics next` (`--since`, a count that must be 0).
- B7b text for L06 D1 must say what the code does today (prepare and rearm are refused during an escalation, planning
  is not) - consistent with U5.

## s7 the tool's own observations - my conclusions
- 11 questions kept, 5 dropped (conversation content, host tool calls, old binding handle, page-refresh failures,
  session titles). Good discipline: every record has a named reader.
- First three, all 1.4.12, no reader of a shipped version needs a change:
  R1+R2+R3 on the usage line: the window an inspect was about + its judgment (condition/action/reason), the `next`
  each ok result showed (+owner), the import's commit-recording counts. +<=210 B on inspect lines. Usage is never
  input to the runtime, so forging it bends maintainer metrics only. Needs ONE owner decision: window ids on usage
  lines (an ADR keeps them out today; recommendation: admit the typed id for grouping, never printed).
  R4 `launchFlags` on SessionStart (startup/resume): model, effort, permission mode parsed from the host process argv
  via ps; never the argv string. This is the root fix for the B2 inference ("echo vs change" told by a record).
  R5 `model-switch` event (PostModelSwitch): `requestedModel` alias carried at relaunch; must stay out of two closed
  enums (status lastObservation.event, evidence hookEvent).
- What they delete: the effort segment inference in window-session-choices (except flagless starts), the "hand-set
  model is not kept" text, two blind spots of next-adherence, and T2's planned `saved` predicate for judgment/next rows.
- 1.5.0 boundary (already ruled there): R6 checkout state at import and decision, R7 producedUnder (model, mode,
  effort of a result), R8 commit caller. Readers in 1.4.12 (accept v3, write v2), writers in 1.5.0 - closed shapes.
  Accepting new versions changes the snapshot compatibility digest: each Demand replays fully once.
- Not recorded: check runs (decide with stage 2 after capturing what PostToolUse(Bash) carries), server disconnection
  (no source event; a heartbeat would be a background program), R9/R10 only if a round still lists them as attested.
- Open points: (1) window ids on usage lines - yes; (2) hand-off scope: assigned checkout only; (3) check runs: not
  now; (4) R4 on both transports, thin on desktop, register; (5) R5: confirm an unknown event key does not invalidate
  hooks.json on older hosts before shipping; (6) R9/R10 later.
- Order inside 1.4.12: R1-R3 first (they make the live-round checker's judgment rows decidable), then R4, then R5.

## s8 property and differential tests - my conclusions
- fast-check 4.11.0 is already installed, with a precedent (a command model for privacy), seed handling, a
  counterexample store and a rotating seed in CI. First batch = a shared wrapper `tests/support/property.ts`
  (per-property replay path, run scale), not an install.
- Ranking I accept: #1 helper vs server cleared-session successor (one rule written twice - B6 just changed BOTH
  sides, so this is the first to write); #2/#3 prompt digest and permit ids (needs a custom generator: the default
  string generator never yields the fullwidth at-sign; plus a likely LIVE defect, unverified: a lone surrogate in a
  prompt makes the observer lose the permit ids because one try/catch covers three facts); #4 landing differential
  (L32 as an executable spec, every approved difference must be hit); #5/#6 hook-record forward compatibility (every
  release adds a key); #7 snapshot + tail == full replay (ENUMERATED over the golden streams, no library; today a
  snapshot defect is invisible because load falls back silently); #9/#10 markdown (the anchor rule is NOT idempotent:
  confirmed by running it - decide: fix or approve as frozen legacy); #11 window judgment over the product of facts.
- Model-based test of the Demand aggregate: yes, two files - level 0 pure core (decide/evolve/codec/replay/audit) and
  level 1 route ("every reachable non-terminal state has a frontier whose act is accepted" = register L1; this is the
  property that would have caught most dead ends the line reviews found). Cost 300-500 lines of fixtures. Worth it
  given ~20 dead ends found by reading.
- One differential harness shape for both 1.4.12 merges (oracles, candidate, normalise, approved list with register
  ids; a dead approval fails).
- Gate cost: seconds. Rule to add to the testing standard: enumerate when the domain is small; fixed seed in the
  gate, rotating in CI, larger runs outside; a failure prints the replay command.

## s5 pruning the agent text - my conclusions
- 4,310 lines / 278 KB of shipped text + ~45 KB of Claude host values. Seven budget raises, no cut ever recorded.
- The largest item is invisible to the line budgets: four Claude window placeholders render as four single lines
  (9.1, 5.9, 5.3, 2.5 KB) = 48% of the rendered windows reference. Every Claude workspace reads both transports.
  => split by transport: a `tmux-flow.md` twin of `desktop-flow.md`; the windows reference keeps what is common.
  Saves 8-21 KB on every Controller read; also makes the both-transports rule checkable.
- "One more field, one paragraph less": judgment.meaning (one line in the workspace language), status
  maintenance.action, a demand-recovery next action carrying the request, the helper's `hint` treated as the
  instruction, review unit `decisionsWithheld`. Same direction as s7 (results carry it) and o6 (49% of calls are
  window checks).
- High confidence -57 lines; medium -246. The three files at budget come down to 207/445/40 then 194/424/34.
- Rules to keep it pruned: every pin names its reason in a parseable comment (incident id / mirror of a code constant
  / ruling date) and a test enforces it; a sentence for a behaviour miss is added at the second occurrence, and first
  ask whether a result can carry it; one home per rule (a check for a 15+ word sentence in two shipped files);
  budgets on RENDERED bytes per host and file plus a placeholder cap; a version-close check of incident pins whose
  register item is closed. This would replace the 1.4.8 ruling "no periodic trial deletion" (K25) -> owner decision.
- Seven sentences false or half true at HEAD: #1 (status idle prompt) fixed in B6; others go to the text batch.

## o2 test suite health - my conclusions
- The B6 defect was not an accident: hook records are written straight through the kernel writer in 26 test files,
  121 call sites, against 2 files / 5 sites that go through the real observer. Every rule that reads hook records
  (landing, completion evidence at accept, callback landing, registration precondition, clear link, switched window,
  status judgment) rests on them. Riskiest three: Claude-only fields (startSource/endReason/hostProcessId) hand-paired;
  Codex records given Claude "resume" semantics; helper observation files joined to the tool only by schema.
- The systemic answer (better than rewriting 121 sites one by one): a "hook producibility contract" per host - drive
  the observer with every host event shape, collect the (event, field) combinations it can emit, and assert every
  combination the consumer rules read is in that set. It fails today on `turn-complete` (a record kind no producer
  emits) and flags Codex resume. Then migrate fixtures to `runWakeflowHookObserver` starting with the window tests.
- Also add: tier-0 selection completeness (every test reading a repository path at run time has a resource edge);
  helper -> tool join (run the published helper against the fake CLI and feed its output unchanged into the tool);
  the test-delivery indeterminate path; a table of user-path refusals at the public-tool level (74 of 253 refusal
  reasons appear in no test; the user-path ones matter).
- Delete: the `wf capture` tool and its tests (863 lines, 93 s) if the owner agrees it is unused; duplicate
  crash-recovery rows; the `turn-complete` branch at the next event-schema version. Move maintainer-tool tests and
  the three SIGKILL sweeps out of the gate: 519 -> 376 s. The crash-sweep category was deleted in 1.4.2 and two
  members came back and found real dead ends: make such re-entries a counted decision.
- "Only decreases" inventories: kernel-writer hook writes in tests (121), refusal reasons with no test (74),
  frontiers with no capability test (9). Measure each gate: wall per lane, files over budget.

## o3 register and docs hygiene - my conclusions
- Register: 383 entries, 124 open; of those 25 describe the code wrongly, 24 are closed in fact, 9 duplicates, 27
  point at a slot that is gone; 12 closed entries have a closing note the code contradicts. The open list at the top
  stopped at 1.4.5. 34 false statements in the references; 3 in CLAUDE.md/AGENTS.md (the impact report recommends the
  old gate command instead of the sandbox gate - a TOOL fact, fix in tooling); docs/README has 17 stale status rows.
- ~34,000 lines can go to docs/archive now (file-review ledger 19k, gate-log sections up to 1.3.1, 30 executed
  reviews, legacy ledgers, the closed register bodies). Register 1,446 -> ~550 lines.
- Facts a test should own: register consistency (one status line per entry in a fixed vocabulary + slot; ids unique
  and ordered; the open list generated); counts written in prose (21 tools, 12 placeholders, 32 scenarios) held to
  code constants; the two tables that copy code lists (scenario acceptance, catalogue) generated or checked.
- This is a docs batch for 1.4.12 ("D"), mostly mechanical, Opus-doable with a verification pass; the archive move is
  large but harmless; CLAUDE.md/AGENTS.md corrections must be shown to the owner first.

## o6 what a Demand costs - my conclusions
- Controller context per Demand: ~45k tokens (quick), ~93k (two targets), ~117k (real environment). Codex: +36k per
  window for the whole tool catalogue. Wakeflow's own tool time in the 32-minute walk: 25.7 s (1.3%). Model thinking
  dominates; window ceremony 10%; host API retries 15%.
- Window registration is 49% of all calls in the test workspace (191 of 386). => biggest saving: status (summary)
  carries the judgment and steps for each window it routes; inspect with an observation only the window the next step
  acts on. This is the same direction as s5 (judgment.meaning) and s4-U8 (status head), and it should be ONE design:
  "windows in one read". Candidate for 1.4.13 or late 1.4.12 - needs its own design note; it touches the 1.4.10 rule
  "judge with a fresh observation".
- Hooks: 78-80 ms per event in EVERY Claude session with the plugin enabled (vs 37 ms bare Node), because the
  observer loads 64 modules and reads the 273 KB manifest before knowing the session is Wakeflow's. Cheap fix: read
  the manifest only after a workspace matched (~40 ms). Affects the user's non-Wakeflow sessions too -> worth doing
  early (small, measurable).
- Other savings: catalogue per role and on a diet (-25 KB), review inspection `ifUnitDigest -> unchanged`, evidence
  in one call (`selections[]`; Test made 7 calls), blocked previews without the package echo, prompts by ref.
  These are 1.5.0-boundary candidates (public tool shapes) except the ones that only trim results.

## o1 the first-time user - my conclusions
- 24 knowledge gaps. The top ones are one sentence each and every Demand hits them:
  G1 publishing does not move the Controller and nobody tells the user what to do next (Design ends with "the
  Controller claims it next"; the card points to /wakeflow:status which only reports);
  G2 where the work lands: commits on whatever branch is checked out, never pushed - said nowhere before confirming
  or at archive; G3 the root README still describes the old tmux-only fleet; G4 a wrong Node is a silent dead end
  (the stop text says "reconnect"); G5 the tmux "?" marks only a permission prompt, the card says "waiting for you".
- Into 1.4.11 B7b (text, cheap, true): sentences 1, 2 (say "continue" in the Controller), 3 and 4 (branch, not
  pushed; archive report names commits and branch), 5 (the "?" sentence), 8 (the Node stop text + move the preflight).
- For 1.4.12 or later, "said by the tool at the moment": quick preview and Design summary name the checked-out branch
  and uncommitted changes; idle status lists unpushed commits of archived Demands; a Controller turn that ends with
  the user as owner marks its own window; SessionStart(clear) of a bound window holding a claim prints one line in
  that window; after a gap the first Controller turn names stopped windows. These are design items, not text.
- G9 "confirm twice" unreachable: no text names taskPlanReview - either delete the README promise or make Design
  offer it. Decide (I lean: Design offers it once; it is the user's control point).
- Codex README lacks the project/thread explanation (with the Codex round before 1.5.0).

## s6 Design/Test stage 2 with optional skills - my conclusions
- Under the owner's frame stage 2 needs NO schema, state, event or tool change: the test contract already has
  `allowedSkills` (<=8, frozen, printed into the prompt) and `setupPolicy`. Wakeflow's own work = two form skills
  (differential ~110 lines, measured ~80), publishing them into the Test surface (~150-250 lines, like the helper
  scripts - only Test sees them), ~40 lines of core text.
- The four earlier candidates: contract frozen before work, per-criterion runner, run-record members -> nothing for
  now (triggers kept); "Test proves its harness before work" -> an A/A preflight INSIDE each attempt (base against
  base; noise the normaliser misses is a harness-defect before any verdict on the landing, and takes the 1.4.11 way out).
- The pass rule stays in the contract/page; a form holds no threshold and no default tolerance - it produces
  observations in a fixed shape. This is the owner's line ("how, never what passes") in executable form.
- Differential, the hard part: Test makes its OWN local clone of the product repository at the base commit under
  an ignored `fixtures/<demand>/checkouts/` (not `git worktree add` - it writes into the product's .git; not
  `--shared` - git warns of corruption). The Controller names base = parent of the oldest listed commit and landing =
  tip from the accepted result; Test verifies with git. The write guard, launch arguments and managed text allow it
  today. Product window is quiet meanwhile (no implementation package admitted once a test target exists).
- Measured: N runs alternating base and landing, median, a spread limit beyond which the verdict is cannot-conclude
  (flaky), never replaced by a rerun. A/A = the base's own spread.
- A repository's own verify skill: a pointer in the testing decision, READ AT THE BASE REVISION (git show base:path),
  so a change cannot rewrite its own check. To measure: in worktree pods Test already gets product worktrees as added
  directories, so it probably DOES see the landing's skills there - the form text must say use the base copy.
- Design learns what Test can do from a "skills" section of Test's inventory under harnesses/ + one static line per
  shipped form.
- Installs: only in Test's own checkouts and only when the confirmed page says so.
- Ruling list (8 items) is ready to put to the owner; I agree with all eight recommendations. One thing to add from
  1.4.11 B7b: the way out's nameable set now includes flaky-twice steps, which the measured form relies on
  (cannot-conclude twice must not dead-end).
- Verification: a walk V1-V10 in a disposable workspace. Size: small enough to be ONE batch of 1.4.12 (or its own
  short version) - it is the user's stated priority (Design/Test ambition and real verification).

## o4 evals from our own incidents - my conclusions
- 55 incidents where a MODEL did the wrong thing (44 the Controller's); 29 recreatable offline, 25 with a stubbed host
  fact. Three text fixes recurred after shipping: nobody measures whether a sentence works.
- First version: ten examples (three are controls), "validity before trust" (the example must fail at least once in
  three with the old sentence restored, or the fixture has not recreated the moment), scoring by a recorded field or
  tool call where possible, a grader only where needed. ~$30 per run of three trials on Opus; never in the gate.
- What the first numbers decide: whether offline fixtures can stand in for live rounds; which sentences can retire;
  whether "decide yourself" sentences overshot; a model question with data.
- Owner points: spend and which pool or key; models; whether the sealed set is committed; thresholds; a standing rule
  that a sentence which fails to lift its example gives way to a tool-result change. Ties to s5 (pruning) directly:
  the eval is how a sentence earns its place.

## o5 a verifiable ledger - my conclusions
- Chain of custody for one accepted criterion: 16 links; 11 bound by digest, 2 by reference only (the summary the
  user saw; hook records cited by id and deleted after 30 days), 3 unbound (the user's confirmation; what produced an
  evidence file; any anchor outside the writable ledger). A rewrite that recomputes every digest passes all checks.
- Recommended first: an offline verifier `wf ledger verify` (level S structure, independent code; level R replay
  through the runtime) + a format note; no format change, no writes; reports per criterion confirmed / contradicted /
  not checkable. It overlaps with the one-archive-reader work (s3) - do them in the same version.
- Next: close two links that serve evidence-backed development more than protection: hook records cited by a decision
  recorded as managed evidence (survive the 30 days); patch bodies kept in commit evidence.
- Was shelved on 2026-11-29 until real use needs it; anchoring into git needs a ruling on git writes (an ADR keeps
  git read-only). Owner decides whether "research first" reopens it.

## Synthesis (before writing the plan)
- Too much for one version. Order by what a real all-roles Demand needs: (1) the main line holds - `next` complete,
  dead ends closed, tests that would have found them; (2) Design/Test stage 2 + the tool's own observations;
  then the real Demand in the formal workspace; (3) one reading per kind (out-of-process readers + archive reader),
  proved by differential tests; (4) lighter: text restructure, windows in one read, gate slimming; Codex round; 1.5.0.
- The differential/property infrastructure is a precondition for (3), so it is built in (1).
- Docs/register must be made true first: the register drives planning and ~50 of its 124 open entries are wrong.
