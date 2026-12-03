# S8 - Property-based and differential tests: where they pay (study for 1.4.12)

Read-only study, 2026-12-03, `dev/1.4.11` at `6c2de1ae` (uncommitted changes ignored). Marks: **(r `path:line`)** read in the code; **(inferred)**
reasoned, not run; **(ran)** an expression evaluated in plain Node 26 outside the repository. Outside facts carry URLs.

## 0. Three facts that change the brief

1. **fast-check is already installed.** `fast-check` 4.11.0 is a pinned devDependency (r `package.json:47`), raised in 1.4.6 batch 3 (§13.321). The 1.4.11 plan
   says it will be installed in 1.4.12's first batch (r `docs/reviews/2026-12-02-1.4.11-plan.md:268`). Nothing needs installing; the first batch is harness work (§2.0).
2. **A precedent with its infrastructure exists.** `tests/kernel/privacy-model.test.ts` is a fast-check command model (200 sequences of up to 24 steps,
   31 ms in the timings table). `tooling/testing/model-options.ts:2-28` sets seed 20261003 and 1-1000 runs, and reads `path`/`replayPath` from the
   environment. Counterexamples are regex-parsed from the error text into `.build/model/` (r `tests/support/model-counterexample.ts:17-19`). The verify
   receipt records `modelTests` (r `tooling/verification/verify.ts:228`), and CI rotates `WAKEFLOW_MODEL_SEED=${{ github.run_number }}` on every gate leg (r `.github/workflows/verify.yml:66`).
3. **Differential testing is already done, by hand and off the gate.** The `canonicalize` 4→5 upgrade compared 407,871 values and ran 3.92 M property
   cases, but its harness was not kept (gate-log line 7392). `wf metrics` F10 compares the strict and lenient archive readers (r `tooling/metrics/archive-metrics.ts:504-540`),
   and F7 compares the helper's and the server's landing rules on real records (r `tooling/metrics/workspace-census.ts:363-385`).

**Gate time** (r `tooling/testing/test-durations.json`, 2026-12-02, `eb6a2e4e`): 461 files, 2,764 s summed. The chain takes 153 s; 151 files take
under 100 ms. All candidates but one are pure or use one disposable directory. A property costs its predicate's CPU, not the library's.

## 1. Inventory (22 candidates)

| # | Functions | Property (one sentence) | Generator, difficulty | Defect caught / reason | Level, est. time |
| --- | --- | --- | --- | --- | --- |
| 1 | Helper `clearedSessionSuccessor` (r `assets/shared/cleared-session.mjs:80`) vs `createClearedSessionLinkBuilder` (r `application/observation/cleared-session-link.ts:252`) | Equivalence: both name the same successor or none, for any records, bound set and input order; the helper sees only records since A's last end. | Small universe: 4 sessions; pids 2 + null/0/1.5; seconds 0-20; ids 1-6 to force key ties. Easy, but needs an injected "clear hand-off" template, or successors are rare. | One rule written twice, as a full scan and as an incremental aggregate (Y22). Y17 is the precedent for a one-sided edit (r vector test header). | 0, <0.2 s |
| 2 | `promptDigestOf`, `promptPermitIdsOf` (r `prompt-rules.mjs:63,77`) vs `computePromptDigest`, `extractPromptPermitIds` (r `kernel/prompt-digest.ts:29,64`) | Equal digests on the permit domain (well-formed, 1-65,536 chars after trim); equal ids everywhere; only approved differences outside the domain. | Custom unit: graphemes + `＠`, edge whitespace, CR, lone surrogates and permit lines. Medium: the default `fc.string()` is printable ASCII and never yields `＠`. | **Y17** (open-items:1400): the `＠` fold landed only in the kernel. A default-generator property would *not* have caught it. | 0, ~0.1 s |
| 3 | Observer `promptFacts` (r `entrypoints/wakeflow-hook-observer.ts:254-268`) | A prompt with a valid permit line records that id whether or not its digest can be computed. | Same as 2. | Likely a live gap (inferred, not run): one try/catch covers all three facts, and `encodeUtf8` throws on lone surrogates (r `foundation/text/utf8.ts:66`). The ids are lost, contrary to :250. | 1, one example |
| 4 | Census `helperLanding` (r `workspace-census.ts:363`) vs `findPromptLanding` (r `prompt-digest.ts:92`) with the caller's since-prepared filter | Differential: every disagreement is exactly one of L32 ①②③, and each approval is hit at least once. | One session; records −3…+5 min around issuance; digest D, D′ or null; ids ⊆ {P, P′}. Easy. | **L32** (open-items:1154): ②③ are inferred and never run; a fourth difference would surface. | 0, ~0.1 s |
| 5 | Hook records: `parseHostHookObservation` :615 (private), `scanEntry` :1141, `writeHostHookObservation` :967 (r `kernel/hook-observations.ts`) | Old reader vs new record: extra keys leave the record and its id unchanged; an unknown-event file name is neither read, returned nor counted; a retry stays `current`. | Valid-record arbitrary + `fc.dictionary` of future keys + unknown event names with no known event as a hyphen run. Medium. | **H18 / §13.334**: 1.4.9 refused records with unknown keys, degrading old windows' `status`. Every release adds a key (1.4.11: `effort`). | 1, ~0.6 s |
| 6 | `compactInstant`/`expandCompactInstant` (r `hook-observations.ts:525,703`); `clearedSessionRecordKey` (r `cleared-session-link.ts:105`); helper basename order (r `hook-records.mjs:94-98`) | File-name order equals (recordedAt, event, recordId) key order, and expand∘compact is the identity for years 0000-9999. | `fc.date` over the full range, with same-ms collisions. Easy. | The helper's "latest by basename" must match the server's key order (L32 ①); the retention cutoff (:716) relies on it too. | 0/1, <0.05 s |
| 7 | Snapshot create/restore/render/parse (r `snapshot.ts:155-238`); `applyDemandEventStreamCommit` (r `demand-event-stream-commit.ts:323`); repository `load` :396 vs `audit` :480 | For every k, snapshot(k) plus tail equals full replay (state, commit and event digests); commit documents re-render byte for byte. | **None**: enumerate every k over the 5 golden streams (69 commits). Enumeration is enough. | `load` falls back silently to full replay on any snapshot problem (r :406-460), so a snapshot-codec defect is invisible to every functional test. Assert `snapshotStatus: "used"`. | 1, ~1.5 s |
| 8 | `decide`/`evolve` (r `demand-event-sourcing-decider.ts:677,951`), commit plan/apply, event codec (r `event-version-codec.ts:432,448`), route (r `demand-controller-route.ts:635`) | Model-based; see §3. | Choice-driven commands over parameterised fixtures. Hard: 300-500 lines. | **L1** (open-items:979) asks for "every reachable state's `next` passes decide and the aggregate"; H15, B22 and the §13.131 dead ends are this class. | 0 ~3 s; 1 ~5 s |
| 9 | `parseMarkdownSections` :76, `parseMarkdownListItems` :117 (r `kernel/markdown-sections.ts`) | Round trip from a document model: same counts, headings, ordinals and bodies; a fenced heading never splits a section. | Bodies with fences and deeper headings; items indented 0-3 spaces, with nested children. Medium. | **§13.161** (gate-log:4451): an indented top-level marker merged three criteria into one. | 0, ~0.1 s |
| 10 | `normalizeMarkdownAnchor` (r `markdown-sections.ts:27`) | Idempotence. | Unicode letters, including compatibility characters. Easy. | **Fails today** (ran, same expression): "ℌeading" → "Heading" → "heading", because NFKC runs after lower-casing. The rule is frozen legacy, so the fix is a decision or an approval. | 0 |
| 11 | `judgeWindow` (r `application/observation/window-judgment.ts:300`) | Over all facts: a reason only with ask-user; never act on a switched window; never touch a claim not held, never drop one held; `continue` only on a landed, unimported, quiet, uninterrupted delivery. | Enumerate a reduced product (≈200 k cells, delivery collapsed to 5 shapes). Easy. | Rows depend on their order; the examples cover rows and pairs (r `tests/application/observation/window-judgment.test.ts:103-420`), not the product. | 0, ~0.3 s |
| 12 | `windowSessionChoicesOf` :101, `clearedSessionChainOf` :48 (r `window-session-choices.ts`) | Independent of input order; the chain is ≤ 8 long and acyclic; the mode is the last non-null on the chain, else the carried one. | Records over 3 sessions with clear links. Easy. | New in 1.4.11 (H18, L36). | 0 |
| 13 | Status scan (r `workspace-observation.ts`) vs inspect `windowSessionChoicesOf` | Differential with one approval: an adopted session that has not conversed gives null in status and the predecessor's value in inspect. | Same as 12. | **L39**, to be merged in 1.4.12. | 0/1 |
| 14 | `truncateToCodePoints` (r `foundation/text/bounded-text.ts:16`) | At most max code points; well-formed; a prefix; idempotent. | Strings with astral characters. Easy. | **W20** (open-items:1295): UTF-16 truncation broke a recovery. | 0 |
| 15 | `renderMarkdownJsonStringLiteral` (r `markdown-json-string-literal.ts:36`) | Parses back to the input; no Markdown, HTML or bidi structural character survives unescaped. | NFC well-formed strings with the dangerous set injected. Easy. | Injection boundary; no recorded defect. | 0 |
| 16 | `parseUtcInstant` (r `foundation/time/utc-instant.ts:82`) | Accepts exactly the `toISOString` of valid ms instants; rejects dates that roll over. | Dates plus digit mutations. Easy. | Years 0-99 are handled by hand (r :58). | 0 |
| 17 | `canonicalizeJson` (r `foundation/data/canonical-json.ts:91`) | Idempotent and independent of key order. | `fc.jsonValue`. Easy. | Already proven differentially (§13.321); keep one cheap check. | 0 |
| 18 | Strict `readArchivedDemandHistory` (r `archived-demand-observation.ts:111`) vs lenient `readDemandArchiveEvents` (r `demand-archive-locator.ts:351`) | Differential (§4): today "broken chain: only strict refuses" is approved; in 1.4.12, both old readers against the merged one. | Archives from #8 plus mutations. Medium. | **L34** (open-items:1162); F10 agreed on 54 archives. | 1, ~2 s |
| 19 | Out-of-process readers (helper `readHookRecord` r `hook-records.mjs:63`, status line, caller window) vs the kernel parsers | Differential per data kind (§4). | Corpus + mutations; in-process only for token-free fragments. Hard today. | **L31-L33** | 0 or 2 |
| 20 | Managed-text renderers and history (r `wakeflow-managed-text-history.ts`) | Seeded golden corpus: digests pinned over N generated configs, not only the one language × profile fixture (r test :116-160). | Config arbitrary. Medium. | **C5**: an edit visible only off the fixture locks workspaces behind `unknown-managed-body`. | 1 |
| 21 | Command-handler idempotency (r `demand-event-sourcing-command-handler.ts:198-240`) | Same command and key twice: one commit, `idempotent`, same result. Different request digest: conflict. | Commands from #8. Medium. | **K19, B20** | 1 |
| 22 | `propagate` in `selectImpactedTests` (r `tooling/testing/impacted-tests.ts:272`) | Monotone in the change set; equals reverse reachability. | Random DAG. Easy. | Tier 0 silently skipping a test that a change reaches. | 0 if exported |

Already enumerated in full, so no library is needed: `resolvePermissionMode` (r `claude-code-window-launch-instructions.ts:170`; every cell is tested at
`tests/hosts/claude-code/claude-code-window-launch-instructions.test.ts:686`). Enumerate, rather than sample, `deriveNextProjection`'s frontier table
(r `kernel/next-projection.ts:302`) and the hook event names (r `hook-observations.ts:96-99`).

## 2. Ranking: the ten to write first (defects prevented per line and per gate second)

1. **#1 Cleared-session successor** (~70 lines, <0.2 s). 2. **#2 and #3 Prompt rules** (the Y17 shape; ~60 lines, 0.1 s).
3. **#4 Landing differential** (~110 lines, 0.1 s; L32 becomes an executable spec). 4. **#5 and #6 Hook-record compatibility** (~120 lines, 0.6 s).
5. **#7 Snapshot equals replay** (~60 lines, 1.5 s, no library). 6. **#9 and #10 Markdown model** (~90 lines, 0.1 s). 7. **#11 Window judgment** (~60 lines, 0.3 s).
8. **#8 Demand model** (~600 lines, 3-8 s: the largest defect class, the worst cost per line). 9. **#14-#16 Foundation batch** (~60 lines, 0.1 s).
10. **#18 Archive differential** (~150 lines with the shared harness; a precondition for L34).

### 2.0 Shared wrapper: `tests/support/property.ts`
```ts
export function assertProperty<T>(t: TestContext, name: string, property: fc.IProperty<T>, gateRuns: number): void {
  const o = modelTestOptions(process.env, name);         // path/replayPath apply only when WAKEFLOW_MODEL_ONLY === name
  const numRuns = Math.min(gateRuns * o.scale, 100_000); // WAKEFLOW_MODEL_SCALE, 1 in the gate
  const d = fc.check(property, { seed: o.seed, numRuns, ...(o.path === undefined ? {} : { path: o.path, endOnFailure: true }) });
  t.diagnostic(JSON.stringify({ property: name, seed: d.seed, numRuns }));
  if (!d.failed) return;
  persistModelCounterexample(process.cwd(), name, { seed: d.seed, numRuns, path: d.counterexamplePath, numShrinks: d.numShrinks,
    counterexample: fc.stringify(d.counterexample).slice(0, 4096) });
  throw new AssertionError({ message: `${name}: replay with WAKEFLOW_MODEL_ONLY=${name} WAKEFLOW_MODEL_SEED=${d.seed} ` +
    `WAKEFLOW_MODEL_PATH=${d.counterexamplePath} npm run test:typescript:focused -- <file>\n${fc.defaultReportMessage(d)}` });
}
```
Changes needed (inferred): `modelTestOptions` takes the property name, since today one global `WAKEFLOW_MODEL_PATH` reaches every model test in a
run (r `model-options.ts:5`); a run scale replaces the global 200 runs; the persister takes the run details rather than parsing the message. All four
APIs exist in 4.11.0 (r `node_modules/fast-check/lib/fast-check.d.ts:627,715,1396,4573`).

### 2.1 #1: add to `tests/hosts/claude-code/claude-code-cleared-session-rule.test.ts` (level 0, beside the vectors)
```ts
const fact = fc.record({ s: fc.constantFrom(SESSION_A, SESSION_B, SESSION_C, SESSION_X), e: fc.constantFrom("session-start", "session-end", "stop",
  "user-prompt-submit", "notification"), sec: fc.integer({ min: 0, max: 20 }), id: fc.integer({ min: 1, max: 6 }),
  start: fc.constantFrom(null, "clear", "resume", "startup", "compact"), end: fc.constantFrom(null, "clear", "other", "logout"),
  pid: fc.constantFrom(null, PROCESS, OTHER_PROCESS, 0, 1.5) }).map(toFact);
const handoff = fc.record({ sec: fc.integer({ min: 0, max: 18 }), to: fc.constantFrom(SESSION_B, SESSION_X), pid: fc.constantFrom(PROCESS, OTHER_PROCESS) })
  .map(({ sec, to, pid }) => [toFact({ s: SESSION_A, e: "session-end", sec, end: "clear", pid }), toFact({ s: to, e: "session-start", sec: sec + 1, start: "clear", pid })]);
const input = fc.record({ noise: fc.array(fact, { maxLength: 14 }), handoffs: fc.array(handoff, { maxLength: 2 }),
  bound: fc.subarray([SESSION_B, SESSION_C, SESSION_X]), order: fc.array(fc.nat(), { maxLength: 18 }) });
// body: records = permute([...noise, ...handoffs.flat()], order); server = statusSuccessor(records, bound)  // builder(64), as in the file
//   equal(clearedSessionSuccessor(sinceLatestEnd(records), SESSION_A, bound)?.sessionId ?? null, server);
//   equal(clearedSessionSuccessor(records, SESSION_A, bound)?.sessionId ?? null, server); if (server !== null) linked += 1;
// after the assert: ok(linked >= 100) of 1,000 runs (expected ~30 %, inferred; deterministic under the fixed seed)
```
`toFact` derives `recordId` from `id`. It must not use the fixture's `fact()`, which increments a shared `sequence`
(r `tests/application/observation/cleared-session.fixture.ts:32`) and so breaks reproducible shrinking. 1,000 runs, no time bound.

### 2.2 #2 and #3: add to `tests/hosts/claude-code/claude-code-helper-prompt-rules.test.ts` (level 0)
```ts
const unit = fc.oneof({ arbitrary: fc.string({ unit: "grapheme", minLength: 1, maxLength: 1 }), weight: 6 },
  { arbitrary: fc.constantFrom("＠", "@", " ", "\t", "\n", "\r\n", "\u3000", "\ufeff"), weight: 3 },
  { arbitrary: fc.integer({ min: 0xd800, max: 0xdfff }).map((c) => String.fromCharCode(c)), weight: 1 });
const permitLine = fc.record({ id: fc.constantFrom(ID_A, ID_B, ID_E, NEAR_MISS_VERSION, NEAR_MISS_CASE), pad: fc.constantFrom("", " ", "\t") })
  .map(({ id, pad }) => `${pad}- permitId: ${id}${pad}`);
const prompt = fc.array(fc.oneof(fc.string({ unit, maxLength: 80 }), permitLine), { maxLength: 8 }).map((p) => p.join("\n"));
// body: deepEqual(promptPermitIdsOf(p), [...extractPromptPermitIds(p)]); k = outcomeOf(() => computePromptDigest(p)); h = promptDigestOf(p);
//   inPermitDomain(p) ? equal(h, k.value) : equal(APPROVED.filter((a) => a.matches(p, h, k)).length, 1);
// examples: "", "  \n", 65,536 and 65,537 chars after trim, a prompt with "＠" (Y17)
```
The default unit cannot produce `＠`, and `"binary"` excludes half surrogates (https://fast-check.dev/docs/core-blocks/arbitraries/primitives/string/).
Two differences are approved: empty or >65,536 characters (the kernel returns null, the helper still digests), and ill-formed text (the kernel throws,
the helper hashes U+FFFD; ran: `createHash().update(s, "utf8")`). Both are allowed only because the helper digests nothing but bounded, well-formed
permit text that Wakeflow rendered (r `tmux.mjs:1975,2073`). #3 is one level-1 example through `runWakeflowHookObserver` with `"prompt":"x\ud800\n- permitId: …"`; if it fails as read, compute each fact in its own try. 500 runs.

### 2.3 #4: new `tests/tooling/metrics/landing-rule-differential.test.ts` (level 0, stated in the header)
```ts
const rec = fc.record({ min: fc.integer({ min: -3, max: 5 }), ms: fc.integer({ min: 0, max: 2 }), digest: fc.constantFrom(D, D2, null),
  ids: fc.option(fc.subarray([P, P2]), { nil: null }), n: fc.integer({ min: 1, max: 4 }) }).map(toHookRecord);
const input = fc.record({ records: fc.array(rec, { maxLength: 8 }), helperIds: fc.constantFrom([P], [P, P2]) });
// body: s = byFileName(records); server = findPromptLanding(s.filter((r) => r.recordedAt >= ISSUED), { promptDigest: D, permitId: P });
//   helper = helperLanding(s, D, helperIds); d = landingDisagreement(pick(helper), pick(server));
//   if (d !== null) { hit = L32_APPROVED.filter((a) => a.matches(s, helper, server)); equal(hit.length, 1, d); tally(hit[0].id); }
// after the assert: every approval id tallied ≥ 1 (a dead approval fails)
```
`L32_APPROVED`: ① several matches after issuance, the helper takes the latest and the server the first; ② only records from before issuance;
③ an intact record before issuance and an altered one after it. Generating `P2` probes a fourth difference the register does not list (the helper
intersects a list of ids, the server checks one). 500 runs. When 1.4.12 retires the helper's own rule (plan line 18), the list empties and the test
asserts equality.

### 2.4 #5 and #6: add to `tests/kernel/hook-observations-forward.test.ts` (level 1; its examples are r :47 and :153)
```ts
const input = fc.record({ hostId: fc.constantFrom("claude-code", "codex"), event: fc.constantFrom(...HOST_HOOK_EVENTS), sessionId: fc.constantFrom(...UUIDS),
  at: fc.date({ min: new Date("2000-01-01T00:00:00Z"), max: new Date("2099-12-31T00:00:00Z"), noInvalidDate: true }),
  permissionMode: fc.option(fc.constantFrom(...MODES), { nil: null }), /* effort, model, endReason, startSource alike */
  promptPermitIds: fc.option(fc.subarray(IDS, { maxLength: 4 }), { nil: null }), hostProcessId: fc.option(fc.integer({ min: 1, max: 2 ** 31 - 1 }), { nil: null }) });
const futureKeys = fc.dictionary(fc.stringMatching(/^[a-z][A-Za-z]{2,24}$/).filter((k) => !KNOWN_KEYS.has(k)), fc.jsonValue({ maxDepth: 2 }), { maxKeys: 3 });
const unknownEvent = fc.stringMatching(/^[a-z]{3,10}(-[a-z]{3,10}){0,2}$/).filter((e) => !containsKnownEventRun(e));
// A: write(create(input)); rewrite the file as render({ ...record, ...futureKeys }); read → deepEqual(record); write again → "current"
// B: add `<compact>-<unknownEvent>-<uuid>.json` with arbitrary bytes → same records, same skipped and unreadable counts
// C: for two receipts, file-name order === clearedSessionRecordKey order, and the instant in the name === recordedAt
```
40 runs per part, each on a fresh `disposableRoot`, because each run writes for real. About 0.6 s (inferred from 237 ms for the file's five tests).

### 2.5 #7: add to `tests/governance/demand/event-sourcing/demand-event-sourcing-golden-replay.test.ts` (level 1, enumerated)
No library. For each corpus stream, apply the commits and keep every aggregate; for each k in 1..n−1 restore
`parseSnapshotDocument(render(create(agg[k])))` on `commit[k]`, apply k+1..n and compare `stateDigest`, `lastCommitDigest`, `lastEventDigest` and
`streamRevision` with agg[n]. Check `renderDemandEventStreamCommit(parseDocument(bytes)) === bytes` per commit file. For one root per stream with a
mid-stream checkpoint, `load()` must report `snapshotStatus: "used"` and agree with `audit()`. About 600 commit applications, ≤1.5 s (inferred);
§3 later feeds its generated streams through the same function.

## 3. Model-based test of the Demand aggregate: yes, at governance level, in two files

**Fit.** The core is pure: decide and evolve (r `demand-event-sourcing-decider.ts:677,951`), commit plan/render/parse/apply
(r `demand-event-stream-commit.ts:235-465`), the snapshot codec (r `demand-event-sourcing-snapshot.ts:155-238`) and the history audit
(r `demand-event-sourcing-repository.ts:538`). The route is not: it needs `LoadedDemandEventSourcingRootAuthority` with a filesystem inventory
(r `demand-event-sourcing-root-authority.ts:58`), so the `next` checks go in a level-1 file on the route test's fixtures (r `tests/governance/controller/demand-controller-route.test.ts:64-78`).

**Generator: choices, not pre-built `fc.commands`.** Commands carry state-bound ids and digests, so pre-built ones would mostly fail `check`; the docs
advise picking by position and resolving in `run` (https://fast-check.dev/docs/advanced/model-based-testing/). Input:
`fc.array(fc.record({ pick: fc.nat(), variant: fc.nat(), probe: fc.boolean() }), { maxLength: 12 })`. Each step lists the templates the state
enables (plan implementation or test target; prepare; outcome accepted, rejected or indeterminate; rearm; record result; reissue callback; review
accept, rework, blocked, escalate or harness-defect; record evidence; escalate; record decision incl. replace-test-contract; continue; complete;
cancel), takes `pick % n` and derives ids from seed and step, so shrinking shortens the list and lowers the picks. With `probe` set it takes a template
that is *not* enabled: `decide` must throw a decision or aggregate-state ModuleError (e.g. `transition`, `identity`, `relation`) and leave the aggregate unchanged.

**Level 0, `tests/governance/demand/demand-aggregate-model.test.ts`.** After every step: **P1** the planned commit renders, parses and re-renders
byte-identical, and its applied digest equals the live one; **P2** every stored event upcasts back to the decided event (r `event-version-codec.ts:432,448`);
**P3** a wire round trip of the state keeps its digest (r `demand-aggregate-state-wire.ts:1179`). At the end: **P4** a full replay of the parsed
commits, and a snapshot plus tail at two cut points, both equal the live aggregate; **P5** the audit's counts equal the model's counters.

**Level 1, `tests/governance/controller/demand-route-model.test.ts`.** Write the final stream into a disposable workspace and build the route.
**P6** a non-terminal route has a frontier whose template `decide` accepts: L1's property, covering the H15/B22 class where `next` names a step that
refuses. **P7** terminal → no owner; awaiting a decision → owner user. Both run at the end and at one sampled prefix (per-prefix audits are quadratic).

**Model state.** Per target: kind, abstract phase, generation, attempt and rearms; plus lifecycle and counters. It never copies the reducer.

**Cost.** The fixtures are single-target constants (`createTaskPackageFixture()` takes no options, r `tests/governance/tasking/task-package.fixture.ts:99`);
parameterising eight of them is the bulk, 300-500 lines (inferred). Gate: 20 sequences of up to 12 steps at level 0 (~2-4 s) and 10 at level 1
(~5 s), inferred from the golden replay (2.3 s for 69 commits with I/O) and the decider test (735 ms). That exceeds the 1 s level-0 budget, so the
header declares its budget or the file is classed level 1. Off the gate, scale 25.

**Why not lower:** five corpus streams and no version-2 history (K12 ①, open-items:927); the chain has 32 fixed scenarios; interleaved targets are
where K29 and H15 lived. **Why not higher:** capability services take 60-90 s per file, and random sequences there multiply the slowest part of the gate.

## 4. One differential harness for both 1.4.12 merges

Sources: GitHub Scientist's use/try/compare/clean/ignore (https://github.com/github/scientist); JSONTestSuite's must-accept / must-reject / either
classes (https://github.com/nst/JSONTestSuite); McKeeman, Digital Technical Journal 10(1), 1998 (https://en.wikipedia.org/wiki/Differential_testing);
Csmith (Yang et al., PLDI 2011, https://doi.org/10.1145/1993498.1993532): inputs must stay out of undefined territory, or every difference is noise.
```ts
type Outcome<V> = { kind: "value"; value: V } | { kind: "refused"; code: string; reason: string };
interface Differential<I, V, N> {
  name: string; register: string;                                        // e.g. "L34"
  oracles: Readonly<Record<string, (input: I) => Promise<Outcome<V>>>>;  // old implementations
  candidate: (input: I) => Promise<Outcome<V>>;
  normalise: (outcome: Outcome<V>) => N;                                 // representation only, never semantics
  approved: readonly { id: string; register: string; oracle: string; matches(input: I, old: N, cand: N): boolean }[];
  inputs: { corpus: readonly I[]; generated?: fc.Arbitrary<I>; mutate?: (input: I) => fc.Arbitrary<I> };
}
```
**Rules.** Run every corpus input and a seeded generated batch; each input gets a verdict per oracle: equal, approved(id) or divergent. Fail on the
first divergence (shrunk) and on an approval that never matched, because a dead approval hides removed behaviour. Print a tally per approval.
Compare refusals by code and reason, never by message.

**Oracle source, cheapest first.** (a) A copy frozen into `tests/support/legacy/` at the commit before the merge. (b) The previous artifact's
compiled modules, loaded as `wf metrics` already does (r `tooling/metrics/archive-runtime.ts:411-423`); this is study S3's proposal and lets the old
code leave `src/` in the same batch. (c) Published helper bytes as a subprocess, on the corpus only (level 2, like `claude-code-landing-conversed-rule.test.ts`, 4.3 s).
The gate holds a small committed corpus with oracle (a); real ledgers and full mutation runs stay in tooling (S3's `wf archive diff`).

**Archive reader.** Oracles: strict (`readArchivedDemandHistory` plus the commit reader) and lenient (`readDemandArchiveEvents`). Normalise to the
commit count plus each event's `eventType`, `recordedAt` and canonical data, as F10 does. Inputs: the golden corpus, model-generated archives, and
mutations (truncated commit, removed commit, unknown key, unknown event type, event version 99, non-JSON file, foreign file). Approved: "broken
chain: strict refuses, lenient reads the rest" (L34). The merged reader's verdict for each mutation is the merge's spec.

**Out-of-process readers** (hook records, bindings, config, locators; L31-L33). Oracles: the kernel parsers, helper fragments, status line and
caller window. Helpers that import `workspace.mjs` cannot be loaded in a test because it holds build tokens (r `assets/shared/workspace.mjs:39,44,134`):
put each new reading in a token-free fragment, as `prompt-rules.mjs` is. Study S2 lists the approved differences.

## 5. Costs and rules

**Gate time.** The top ten add about 8-10 s summed, mostly #8: +0.3 % of 2,764 s. Wall clock barely moves, because these files run beside the 153 s chain
on eight workers (inferred). Loading fast-check fits inside the privacy model's 31 ms.

**Capping.** Each property declares `gateRuns`; the seed is fixed in the gate and `WAKEFLOW_MODEL_SCALE` is for exploration. Bound sizes
(`maxLength`, step counts), not time. No `interruptAfterTimeLimit` or `timeout` in the gate: they read `Date.now()`, so the number of runs, and with
`failOnInterrupt` the verdict, follow machine load (r `fast-check.d.ts:934-975`; 4.11 deprecates both for plugins). Node's per-test timeout stays the hang guard.

**Determinism.** A failure replays from seed and path (https://fast-check.dev/docs/tutorials/quick-start/read-test-reports/), provided predicates never
read clocks, randomness, `readdir` order or shared counters. The standard's ban on retries then holds unchanged. Set coverage thresholds far below the
expected share, so rotated seeds do not trip them.

**CI.** The gate legs rotate the seed today (r `verify.yml:66`). With one 31 ms model that is harmless. With ten properties, a counterexample found on
an unrelated push would turn the remote gate red, and `wf handoff` with it. Proposal: fix the seed in the gate legs; add a scheduled or manual job
that rotates seeds at scale 25 and uploads `.build/model/`; turn each counterexample into an `examples` entry and a register item.

**What a failure prints.** Name, seed, `counterexamplePath` and number of shrinks; the shrunk counterexample (`fc.stringify`, at most 4 KiB, no local
paths); the replay line. A differential also prints the oracle and candidate outcomes side by side, with the approvals it considered.

**New section in the test standard: "§5a Property, model and differential tests".**
When: two implementations of one rule, codecs, replay, version compatibility, invariants over a product space; closed tables are enumerated instead.
The library never changes a file's level; the header states the gate runs and measured time; fixed seed, no time limits. Generators: small universes
with deliberate collisions, injected templates for rare inputs, a coverage assertion, no shared mutable fixture state, under 10 % `fc.pre` discards.
A counterexample becomes an `examples` entry; approvals cite a register id and must stay live; replay is `WAKEFLOW_MODEL_ONLY`/`_SEED`/`_PATH`.
§8 gains a row: "a rule written twice → a differential property beside its vectors".

## 6. What not to do

- **Sampling closed tables.** `resolvePermissionMode` is already enumerated; enumerate the next-projection table and the event names the same way.
- **Properties through public tools, capability services or the chain** (60-150 s per file). The governance model covers the same states cheaply.
- **Random kill points for crash semantics.** The fault suites and crash-process tests own fsync and rename, and randomness there would track load.
- **A helper subprocess per case** (~100 ms each). Use corpus vectors, or make the fragment importable.
- **Properties over agent text, prompt rendering or artifact bytes.** Exact bytes and budgets are the contract; a property would restate the renderer.
- **An oracle that copies the function under test.** The census copy is held to the helper bytes by vectors; comparing it with itself proves nothing.
- **More canonical-JSON or privacy work** beyond one idempotence check and the existing model.
- **Replacing defect-naming examples.** Keep them: the example documents the case; the property searches around it.
