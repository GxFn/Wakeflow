# S3 - One archive reader for 1.4.12 (design study)

Read-only study on `dev/1.4.11` at `6c2de1ae`, 2026-12-03. Marks: **[R file:line]** read in the code, **[I]** inferred.
Abbreviations: A `src/capabilities/demand/archive.ts`; L `src/governance/demand/demand-archive-locator.ts`;
FR `src/governance/demand/event-sourcing/demand-file-event-store-reader.ts`; SC `…/demand-event-stream-commit.ts`;
RP `…/demand-event-sourcing-repository.ts`; CO `…/demand-event-sourcing-event-version-codec.ts`;
RS `src/governance/demand/demand-result-review-snapshot.ts`; AO `src/governance/observation/archived-demand-observation.ts`;
LP `…/observation/ledger-reading-pages.ts`; PG `…/observation/demand-archive-page.ts`; LC `src/capabilities/demand/lifecycle.ts`;
SV `src/capabilities/observation/service.ts`; TR/TG/TM `tooling/metrics/archive-{runtime,reading,metrics}.ts`.

## 0. What "strict" means today (a correction to the brief)

There is no single strict reader. A checks the manifest (closed schema + digest [R A:242-251]) and reads payload bytes [R A:515-553], but reads
no commit. The commit chain is checked by a reader that already lives in governance: `readArchivedDemandHistory` [R AO:111-122] ->
`readArchivedDemandTargetResultHistory` [R RS:522-530] -> `readAllDemandFileEventCommits(…, "archived")` + `auditTargetResultHistoryOfCommits`
[R FR:284-311; RP:538-542]. The lenient side is L. Two more parsers sit in tooling: `metrics archive --dir` parses commits by hand
[R tooling/metrics/demand-metrics.ts:105-121], and TR re-implements the identity/authority closure [R TR:771-802]. The page reads the same
commits twice, once each way [R LP:331, LP:358]. Consequence: the merged reader fits in `governance/demand` with no layer exception;
`observation` sits above `demand` [R tooling/architecture/layer-map.cjs:58-68].

## 1. Every difference, from the code

| # | Aspect or damage | Strict (A + governance history) | Lenient (L) |
| --- | --- | --- | --- |
| 1 | Revision enumeration | `^[0-9]{10}$` dirs, at most 4096, highest wins [R A:78-79,499-503] | same rule written again [R L:82,94,539-543]; only L lists Demand ids [R L:419-444] (shared, duplicated) |
| 2 | Manifest size limit | 256 KiB [R A:80] | 16 MiB [R L:95] |
| 3 | Manifest missing in latest revision | `precondition-failed/archive-manifest-missing` [R A:507] | `io-failure/archive-manifest` [R L:513-514] |
| 4 | Manifest not deterministic JSON or truncated | `io-failure/archive-manifest` via `mapFoundationError` [R A:305,109-121] | `precondition-failed/archive-manifest` [R L:515-517] |
| 5 | Manifest schema | closed, `additionalProperties:false`, `schemaVersion` 1 [R A:243-245; demand-archive-manifest.schema.json] | 5 members checked [R L:115-142]; unknown members accepted; bad podId/requirementId/verify become null [R L:155-160] |
| 6 | Manifest digest mismatch | refused `archive-manifest-digest` [R A:246-249] | not checked; only the format is parsed [R L:136] |
| 7 | Manifest vs directory (demandId, archiveRef) | not checked [R A:505-508] | not checked; both values come from the path [R L:145-146] (shared gap) |
| 8 | No revision directory | null [R A:504] | null [R L:544] (same) |
| 9 | Commit inventory | every entry must be commit N named 1..N: a gap, a foreign file or a directory gives `stream-invalid` [R FR:257-282] | names filtered by pattern, the rest ignored, gaps tolerated [R L:327-336] |
| 10 | Node policy | regular file with one link [R FR:78-89] | any readable file; a symlink is skipped [R L:191-197] |
| 11 | Commit that does not parse (syntax, formatting, schema, representation) | whole archive refused, `stream-invalid` at `$commits/i` [R FR:180-182,193; SC:152-155,239-248] | commit skipped [R L:191-197] but still counted in `eventCommits` [R L:370] |
| 12 | Broken chain (sequence, previous digest, revisions, duplicate ids) | refused [R FR:198-224; SC:176-195] | not checked |
| 13 | Replay (state digest, commit boundary) | refused, `stream` at `$commits/i` [R SC:343-356; RP:341-357] | not checked |
| 14 | Unknown event kind | refused at decode [R CO:435-437] | kept (any string) [R L:339-348]; timeline and measures ignore it [R demand-archive-timeline.ts:190-201] |
| 15 | Unknown version of a known kind | refused by the version registry [R CO:311-312] | raw data handed to the projections |
| 16 | Event member shape | refused by the envelope schema [R SC:177] | event skipped if `data` is not an object; non-string `recordedAt` becomes "" [R L:339-348] |
| 17 | Capacity | 10,000 commits, 16 MiB each, 64 MiB total [R demand-file-event-store-contract.ts:22-30; FR:274-281] | over 8,192 entries the listing fails and zero commits are read [R L:84,219] |
| 18 | Concurrent change | directory read before and after, `stream-changed` [R FR:299-307] | one listing |
| 19 | Values handed out | upcast typed events inside the audit [R RP:579-588] | stored envelope `data`, not upcast [R L:343-347]; equal today, the only upcast is identity [R CO:271-273] |
| 20 | Where a refusal points | read and replay refusals carry `$commits/i` [R FR:213,272; RP:351]; audit-rule refusals only `$events` [R RP:586,595] | n/a |
| 21 | identity.json | no strict runtime reader; tooling parses it and checks revision 1's digests [R TR:771-802] | structural, bounded text, falls back to ""/null [R L:388-413,452-457] |
| 22 | authority.json (testing mode) | no runtime reader | structural [R L:455-458] |
| 23 | Evidence count | none | `evidence_*` entries [R L:305-318] |
| 24 | Payload tree digest | checked only by continue, against the plan [R LC:1944-1953] | never |
| 25 | `verify-report.json` | never read (register L35) | never (shared gap) |
| 26 | Abort and I/O mapping | changed source -> `read-changed`, retryable; else `io-failure/<label>` [R A:109-121] | `failIo`, same for listings [R L:441,535]; manifest as in rows 3-4 |

**21 behavioural differences** (rows 2-6, 9-24, 26) and 4 shared rules or gaps (1, 7, 8, 25).

What each caller does with a failure:
- **Lifecycle (strict)** [R LC:460,509,1070,1143,1422,1478,1524,1719,2005,2179; context.ts:232]: every error propagates and the tool refuses.
  Continue checks the payload tree digest [R LC:1944-1953] but audits no commit before restoring; the first chain check is the restored root's
  first load [R LC:2024-2031]. Completion attention: any reasoned history error gives "unavailable" [R LC:1570-1590].
- **Status and verify.** Status `{demandId}`: a lenient locate error propagates and the call fails; `describe` never fails, it returns empty
  values [R SV:1498-1505; L:176-200]. Verify `{demandId}` propagates [R SV:2084]. Orphan journals: any error means "not an orphan" [R SV:589-598].
- **Governance.** Interruption residue propagates [R demand-interruption.ts:455]; the active guard propagates [R demand-active-guard.ts:209];
  journal residue: an error means "not ownerless" [R demand-lifecycle-journal-residue.ts:208-214]; the archived scan counts a reasoned error as
  unreadable [R AO:150-152,175-195].
- **Pages.** In the index, a WakeflowError drops the archive from `history.md` [R LP:402-416]. On the page, a history error sets history to
  null and six sections print "could not be read" [R LP:330-345; PG:641-642,1100,1256,1353]; timeline and measures always come from the
  lenient events [R LP:358-382].
- **Tooling.** Each reading's failure becomes an `unreadable` reason [R TG:95-178]. F10 compares counts, type order, times and data JSON [R TM:504-543].
- **A disagreement today.** On a digest-bad manifest, the residue classifier (lenient) sees an archive and the lifecycle step (strict) then
  refuses with `archive-manifest-digest` [I, from rows 5-6 and both call sites].

## 2. Design of one reader

**Place.** `src/governance/demand/demand-archive-reader.ts`. It takes over from A the manifest validator, parser and reader
[R A:97-101,242-251,290-307], `findLatest` [R A:484-509] and `readArchivePayload` [R A:515-553]; from L, `listArchivedDemandIds` [R L:419-444]
and the evidence count [R L:305-318]; from `capabilities/demand/decide.ts:42-84`, the pure `computePayloadTreeDigest`, `isArchivePayloadPath` and
`ARCHIVE_EXCLUDED_PREFIXES`; from TR, the identity/authority closure [R TR:771-802]. A keeps only writing (seal, restore, retire) and imports the
parser for `existingArchive` [R A:369-383].

**Result.** Two entry points, so cheap callers stay cheap. Each has one parser:
```ts
locateDemandArchive(ledger, demandId, signal): Promise<ArchiveSeal>
  | { status: "absent" }
  | { status: "unreadable"; archiveRef: Ref | null; damage: ArchiveDamage }  // listing or manifest refused
  | { status: "sealed"; archiveRef: Ref; manifest: DemandArchiveManifest }
readDemandArchiveRecord(ledger, sealed, signal): Promise<ArchiveRecord>
  { complete: boolean; damage: ArchiveDamage | null; commitFiles: number;
    commits: Commit[]; events: StoredEnvelope[];        // the verified prefix only
    history: AuditedHistory | null;                     // null if the prefix is empty or its audit is refused
    identity: DemandIdentity | null; authority: DemandAuthority | null; evidenceCount: number }
ArchiveDamage = { part: "listing"|"manifest"|"commits"|"identity"|"authority"; code; reason; at /* $commits/7 */ }
```
- **The three tiers.** Not readable = `unreadable`: no trusted manifest. Readable up to a point = `complete:false` with `damage`: the manifest is
  trusted and commits 1..k-1 of N are verified. Fully readable = `complete:true`.
- **Prefix rule.** k is the first commit that any layer refuses: inventory, node, parse, chain, replay or audit. Read and replay refusals already
  carry the index (row 20); the audit loop knows its commit, so its refusals get `$commits/<i>` (RP, ~15 lines). If the final audit refusal cannot
  be located, history is null and the replayed prefix's events are kept [I]. Nothing after k is shown.
- **Identity.** identity.json is parsed strictly, representation checked [R demand-identity.ts:197-211]. The closure to revision 1's digests is
  checked only when commit 1 is verified; if it fails, identity is damaged and the title is "".
- **Projections** receive the stored envelopes of verified commits: on every archive F10 calls "same", these are the values the lenient reader
  returns today (F10 compares count, type order, `recordedAt` and `data` [R TM:513-541]).
- **No second parser left.** Removed: L's `readPayloadJson`, `listPayloadDirectory`, `commitNamesOf`, `readDemandArchiveEvents`, `summarize` and
  `readManifest`; A's manifest reader and `findLatest`; the archived wrappers in AO and RS; TR's closure; `readEvents` in `demand-metrics.ts`. L keeps
  at most the accepted-target fold [R L:267-302], which projects events and parses nothing. Tooling loads the module by path, as today [R TR:422-488].

**Caller mapping** (absent / unreadable / partial / complete):
- Lifecycle (11 sites + context): null / throw today's strict codes unchanged (`archive-manifest-schema|digest|missing`, I/O) / manifest as today /
  as today. Continue restore: partial -> refuse `archive-record-incomplete` (Q2); complete -> payload + digest as today.
- Completion attention: "unavailable" unless complete, as today.
- Status `{demandId}`: `demand-unknown` / throw the manifest code / receipt from the prefix plus an optional `damage` member (Q3) / identical
  receipt. Verify `{demandId}`: unknown / throw / archived / archived.
- Orphan journals, journal residue: orphan or ownerless / not / located / located (same results as today). Interruption residue, active guard:
  null / throw / located / located. Archived scan: skip / unreadable+1 / unreadable+1 / snapshot (same as today).
- Page index: skip / skip the row / row / row. Page: none / no page / prefix + notice / page as today.

**Page for a damaged archive.** The header comes from the manifest and identity. Every event-derived section (attention, criteria, questions,
changed, verified, timeline, remains, measures) comes from the verified prefix, so the page is one reading again. One new line in both languages:
"The record in this archive can be verified up to commit k−1 of N (reason); nothing after it is shown; the archive itself is unchanged." With
k = 1 the sections keep today's "could not be read" texts [R PG:641-642,688]. The page version stays 3 [R PG:72].

## 3. What changes for a user

**Healthy (= strict-complete) archives: nothing.** Why:
1. Existing pages are not re-read. The marker carries renderer version 3, the language and the manifest digest, and `ensurePage` skips a page whose
   marker matches [R LP:437-439; PG:1894-1899]. The version is not bumped, so the update rewrites no tracked page.
2. A page that 1.4.12 renders gets the same facts, and the renderer is pure [R PG:57-67], so the bytes are the same:
   - summary: on a schema-valid manifest the closed schema implies every check `summarize` makes (eventId pattern, `streamRevision` >= 2, outcome
     enum, instant, digest; podId, requirementId and verify required and valid) [R schema; L:115-160];
   - title, goal, type: the representation check means the parsed strings are the stored ones [R demand-identity.ts:208-210], and they pass the
     same bounded-text functions [I];
   - evidence count: the same listing; events: F10-equal; history: today's strict read;
   - `eventCommits`: lenient counts pattern names and strict refuses any other entry, so on a complete archive both are N [R L:370; FR:257-282].
3. `history.md`: same rows, same order [R LP:146-170].
4. Status receipt: same members and values; `acceptedTargets` is the same fold over the same envelopes [R L:267-302,473-484].

The one healthy exception is unreachable in practice: an archive with 8,193 to 10,000 commits shows an empty timeline and no measures today
(row 17), and both in full after the change.

**Damaged archives** (approved differences A1-A9, §4): digest-bad or schema-bad manifests drop out of `history.md` and status refuses them; today
both show them. A broken chain, an unknown version or a garbled commit: a newly rendered page shows the prefix plus the notice, where today it shows
"could not be read" sections next to a full lenient timeline; status `acceptedTargets` come from the prefix. Pages already rendered for damaged
archives keep their text, because the marker does not change.

## 4. Verification plan: differential testing, old readers as oracle

**Oracle and candidate.** The oracle is the compiled 1.4.11 modules from the 1.4.11 artifact (the bytes at the release commit, checked against its
`artifact-manifest.json` as TR does [R TR:411-421]); the candidate is the 1.4.12 build. Because the oracle is a frozen artifact, the old readers can
leave `src/` in the same batch as the switch.

**Harness.** `wf archive diff --oracle <artifact> --candidate <artifact> --ledger <dir> [--mutate --seed n]`, tooling only, receipts under
`.build/`. Per archive it compares four boundaries: (a) lifecycle: oracle `findLatestDemandArchive` against candidate `locateDemandArchive`, mapped
as LC maps it; (b) status: oracle locate + describe against the candidate receipt; (c) pages: `refreshLedgerReadingPages` (renderLimit 512, both
languages) on two ledger copies with pages deleted, every page and `history.md` compared byte for byte; (d) scan, residue and guard: the
classification (absent, located or unreadable) at each call site.

**Inputs.** (1) Lab experiment ledgers from the smoke, on both artifacts. (2) The 54 archives in nine disposable workspaces, plus older-version
archives in other disposable workspaces. (3) The scenario chain's 32 ledgers, exported into `.build` by an opt-in environment variable. (4) The real
ledger: the owner runs the harness on a copy of the formal workspace's ledger; I do not. (5) Mutations of 1-3.

**Mutation operators**, each applied at the first, a middle and the last commit:
- M1 manifest: delete; truncate; reformat; flip one digest hex digit; change a member and keep the digest; add an unknown member and recompute the
  digest; pad past 256 KiB; demandId or archiveRef differs from the path.
- M2 revisions: no revision; an empty newer revision; a newer revision with only a manifest; a non-matching name; a file named like a revision.
- M3 inventory: delete commit k; a foreign file; a directory named like a commit; rename k to k+1 (gap); hard link; symlink.
- M4 commit content: truncate; reformat; flip `commandDigest` of k (breaks k+1); change `previousCommitDigest`; duplicate an event id;
  `eventVersion` 99; unknown `eventType`; drop `data`; numeric `recordedAt`; change `resultingStateDigest`.
- M5 side files: delete or break identity.json; edit the title (closure fails); delete authority.json; delete the managed-evidence directory; add a
  stray `evidence_x`; delete the commits directory; delete `payload/`.

**Normalisation.** Errors by code, reason and cause chain, never message or stack. Values as canonical JSON, ignoring freezing, key order and
brands. An oracle throw against a candidate result is compared at the caller boundary. Pages: exact bytes, no normalisation.

**Approved differences.** Each must match exactly; any other difference fails the run.
- A1: a digest-bad manifest is unreadable for the candidate everywhere (the lifecycle already refuses it; residue and the guard now agree with it).
  A2: a schema-bad manifest that `summarize` accepts: same as A1. A3: a manifest between 256 KiB and 16 MiB: unreadable (one limit, the writer's).
  A4: a missing or reformatted manifest: strict's code everywhere, including status and verify.
- A5: commit damage (M3, M4): page and status from the prefix plus the notice; the scan is unchanged. A6: identity or authority that fails the
  schema or the closure: title "", testing mode null, with damage. A7: on damaged archives, `eventCommits` is the verified prefix, shown as
  "k−1 of N". A8: more than 8,192 commits (synthetic only): full timeline and measures. A9: `history.md` loses its rows for A1-A4 archives.

**Retirement.** The old readers leave `src/` in B2; F10 is removed in B3 (only one reader is left) and its catalogue row points to the harness; the
harness stays through 1.4.12 (Q6).

**Property tests.** fast-check 4.11.0 is already a dev dependency [R package.json:47]; counterexamples are kept with `persistModelCounterexample`
[R tests/support/model-counterexample.ts:9-25].
- P1, round trip (component level): payload trees (portable path segments, depth up to 4, up to 40 files, `fc.uint8Array`) and fc manifest bases.
  Property: locate returns the sealed manifest, `readArchivePayload` returns the same files, and the tree digest equals the manifest's.
- P2, prefix monotonicity: corpus archive × operator × position. Property: the record's commits and events equal the clean archive's first k−1,
  `damage.at` names k, and nothing escapes as `unexpected`, which `ensurePageQuietly` rethrows [R LP:463].
- P3, idempotent re-render: archive subsets × language × page state (absent, current, stale marker). Property: a second refresh writes nothing,
  and each page equals a fresh render. P4, determinism: render(facts) equals render(structuredClone(facts)) and does not depend on listing order.

The gate runs small numbers of cases inside the component budgets; the full corpus × mutations run is the maintainer command.

## 5. Batches for 1.4.12

Sizes count added + removed runtime (`src/`) lines.
- **B1, seal reader: ~650, of which ~400 are moves; net about −10.** The new module (enumeration, manifest, payload, tree digest); A and L lose
  their reading halves; the 11 lifecycle sites, context and 7 locate sites are remapped. Checks: tier 1, the scenario chain, `refusals:check` (the
  reason set is unchanged). Risk: status, verify, residue and the guard change codes for damaged manifests (A1-A4).
- **B2, record reader, page and status switch: ~660, net about −100.** The prefix read, the audit index in RP, the identity closure, the page
  notice (2 languages, ~25 lines), status and the scan; L's lenient readers and the AO and RS archived wrappers are deleted. Option: the status
  `damage` member (`schema:build`; catalogue bytes, 645 left; Q3). Risk: new page bytes, so harness (c) runs on every corpus before the commit.
- **B3, tooling: 0 runtime lines, ~600 tooling lines.** TR loads the new members; TG reads one record; F10 goes; `metrics archive --dir` reads
  through the runtime; the harness, the mutation operators and P1-P4 are added.
- **B4, continue refuses an incomplete record (only if Q2 is yes): ~40 lines**, plus the reason and `refusals:build`.

**Total:** about 1,350 changed runtime lines, net about −110. One gate at the end of the stage, and the rebuild only then (ADR-0026).

**Compatibility with a 1.4.11 server on the same ledger.** Neither server meets anything new: no layout, manifest, event-version or page-version
change [I]. Pages do not flip between servers, because the marker v3 is the same [R PG:1898], and a damaged page rendered by one server is kept by
the other [I]. `history.md` flips only while A1-A4 archives exist.

**Risks.** (1) Tracked ledger: by §3, zero page diffs on healthy ledgers; confirm with harness (c) on a copy of the formal ledger before deploying.
(2) Status of an archived Demand gets slower, because it replays the commits instead of reading them plainly [I]. (3) Tooling built at 1.4.12 cannot
load an older artifact's runtime, because the member names are new; the maintainer passes `--candidate` [I].

**Not doing.** No change to the layout, the manifest schema, event versions or the page version. No payload digest check on status or page reads
(it would read every byte). No reader for `verify-report.json`. No repair of damaged archives and no fallback to an earlier revision. The writer,
restore and retire stay untouched. No new state, approval or policy field. The atlas maps are not refreshed (separate subproject).

## 6. Open points for the owner

- **Q1, damaged page.** (a) The verified prefix (recommended: one reading, every line verified). (b) Manifest only: about 80 fewer lines, but it
  loses today's timeline on a damaged archive.
- **Q2, continue on an incomplete record.** Recommended: refuse before restoring. Today the restore happens and then the root fails to load.
- **Q3, status shows the damage.** Recommended: an optional `damage` member, absent on healthy archives. Otherwise status shows the prefix silently.
- **Q4, unreadable archives in `history.md`.** Recommended: keep leaving them out in 1.4.12, and register an "(archive unreadable: reason)" row
  for later.
- **Q5, real ledger.** The owner runs the harness on a copy of the formal ledger before B2 lands.
- **Q6, harness lifetime.** Recommended: retire it at 1.5.0.
