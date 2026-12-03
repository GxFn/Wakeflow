# O5 - A record of work that someone who was not there can verify

Study of the committed state of `dev/1.4.11` (HEAD `857a9c9c`; files with uncommitted edits were not used). Read-only; nothing run. Labels: **READ** = taken from the code or docs at `path:line`; **INFER** = my inference; outside facts carry a URL. The claim under study: "this result was accepted on these grounds, by this decision, against this requirement, and nothing was changed afterwards".

## 1. What exists

### 1.1 Primitives
- Every structured digest is `sha256:` over RFC 8785 canonical JSON (`src/foundation/crypto/canonical-json-sha256.ts:13-15`, via `canonicalize@5.1.0`, `src/foundation/data/canonical-json.ts:1,14`). No domain-separation prefix is added (`canonical-json-sha256.ts:8-9`); most hashed objects carry their own `artifactKind`/`kind` field, a few do not (payload tree array `src/capabilities/demand/decide.ts:74-89`, verify `{gates}` `src/governance/demand/demand-verify-gates.ts:75-77`). INFER: no practical risk at SHA-256, but a format spec must state each preimage shape.
- Byte digests: plain SHA-256 of file bytes (`src/foundation/crypto/sha256.ts`), documented as "not a signature, authorization or authenticity proof" (`sha256.ts:9-11`).
- Nothing is keyed or signed anywhere; Wakeflow's git runner is read-only by construction (`src/foundation/git/git-read-only-process.ts:14-21`).

### 1.2 Every digest, chain and manifest

| Record | Digest / chain | Computed over | Checked where, by whom | On failure |
|---|---|---|---|---|
| Requirement record `requirements/<id>/record.json` | `documents[].digest`; `recordDigest`; `requirementId` derived from content | member bytes; canonical record; title, documents' digests, `confirmedAt`, confirmation-section digest (`src/capabilities/requirement/decide.ts:417-445`) | every load re-hashes members (`src/governance/ledger/ledger-authority-reader.ts:203,218`); references resolved by recordDigest+memberDigest (`:308-328`) | load refused (`conflict`) |
| Confirmation point 1 | `confirmation.sectionDigest`, `confirmedAt` | body of the "User confirmation" section Design writes (`decide.ts:256-265`); `confirmedAt` is a request field (`src/capabilities/requirement/service.ts:548`) | only "present and non-empty" (`decide.ts:379-381`) | preview blocked |
| Publication plan | `planDigest` | the plan incl. record draft; **not** the summary the user saw (`service.ts:427-429, 519-523`) | apply must present it | refused |
| Demand `identity.json`, `authority.json` | identity digest; authority binds `identityDigest`, `authorityRefs[].{recordDigest,memberDigest}` | canonical documents (`src/governance/demand/model/demand-authority.ts:172-191,326-328`) | every root load against the first event (`src/governance/demand/event-sourcing/demand-event-sourcing-root-authority.ts:420-433`) | root unreadable |
| Event envelope | `resultingStateDigest` per event | aggregate state after the event (`demand-event-sourcing-stored-event.ts:68-89`) | replay re-evolves and compares (`demand-event-stream-commit.ts:350-356`) | `transition` |
| Commit file `event-sourcing/commits/<seq>.json` | `previousCommitDigest` chain; `commandDigest`; optional `writer{version, manifestDigest}` | whole canonical commit incl. events and writer (`demand-event-stream-commit.ts:44-48,251-255`) | full read: `demand-file-event-store-reader.ts:198-224,284-311`; normal reads replay only the tail after a snapshot/index cursor (`:313-349`) | `stream-invalid` |
| Snapshot, index | copies of `lastCommitDigest`, state digest | - | "deletable, rebuildable, never authority" (`demand-event-sourcing-snapshot.ts:46-51`, `demand-event-stream-index.ts:35-40`); excluded from archives (`src/capabilities/demand/decide.ts:42-46`) | fall back to full replay |
| Managed evidence `artifacts/managed-evidence/<id>/` | per-file digest in `treeManifest`; `artifactDigest`; `manifestDigest` (self); `demandAuthorityDigest` | payload bytes; tree; manifest basis (`src/governance/evidence/managed-evidence-manifest.ts:260,341`) | full manifest is copied into `evidence.managed-evidence-recorded`; state selector `{manifestDigest,payloadArtifactDigest}` checked on root load (`root-authority.ts:172-207`); payload bytes re-hashed only by the `evidence-integrity` gate (`demand-verify-gates.ts:171-237`), inventory says `payloadVerification: "deferred"` (`src/governance/demand/managed-evidence/managed-evidence-record-set-inventory.ts:71`) | gate fails, completion blocked |
| Target result | `resultDigest`, `reportDigest`, `taskPackage.digest`; `evidenceResolution[{ref,digest,evidenceId,bytes}]` | whole result in the event | evidence refs re-hashed at import (`src/capabilities/result-review/service.ts:575-596`) | import refused |
| Review decision | `decisionDigest`; `reviewed{snapshotDigest, reviewUnitDigest, stateDigest, taskPackageDigest, targetResultDigest}`; `anchorEvidence` = evidence **IDs** | decision basis | at decision time (`src/capabilities/result-review/decide.ts:436-455,484`) | refused |
| Host observations cited | `callbackLanding.recordId`, `targetCompletion.recordId`, outcome `evidence.hookRecordId` - **no digest** | - | resolved while the hook record exists; kept 30 days, never archived (`docs/references/local-data-map.md:37`) | - |
| Completion | `completionDigest`, `reviewSnapshotDigest`, `postAcceptanceRouteDigest`, `observedState.{stateDigest,lastEventDigest}`, `packageSource.recordDigest` | (`src/contracts/schemas/governance/lifecycle/demand-completion.schema.json`) | at completion | refused |
| Verify report | `observationDigest` over gates | gate outcomes | verify/complete (`demand-verify-gates.ts:296-323`); the `demand-root-audit` gate replays from commit 1 (`:136-144`) | completion blocked |
| Archive `archives/<demand>/<rev>/` | `payload.treeDigest`, `verify.reportDigest`, `package.recordDigest`, `manifestDigest` (self); `terminalEvent` = id, revision, commitId - no commit digest | sorted `{path,bytes,digest}` of the Demand root minus checkpoints (`decide.ts:74-89`); canonical manifest (`archive.ts:242-265,389-413`) | re-seal compares tree digest (`archive.ts:369-385`); continuation compares it with its preview (`src/capabilities/demand/lifecycle.ts:1940-1954`); latest-archive lookup checks only the self-digest (`archive.ts:484-512`); the locator checks nothing (`src/governance/demand/demand-archive-locator.ts:110-160`); archived history replays the chain strictly (`src/governance/demand/demand-result-review-snapshot.ts:520-530`) | `archive-manifest-digest`, `archive-payload-drift` |
| Ledger pages `<rev>.md`, `history.md` | marker carrying `manifestDigest` (`src/governance/observation/demand-archive-page.ts:1894-1898`) | rendered projection (`src/kernel/layout.ts:141-150`) | never | - |

Structural fact (READ): every digest sits next to what it covers, in trees any window's shell can write (ADR-0020 decision 5, `docs/decisions/0020-threat-model-and-trust-boundaries.md:31`), and no head (terminal commit digest, `manifestDigest`) has a copy anywhere else. A rewrite that recomputes bottom-up passes every check. ADR-0020 decision 1 class C: "detect and report only, no signatures, HMAC or chained digests" (`0020...md:27`). Archives are never removed by Wakeflow (both removals in `archive.ts:766,906` act on the workspace root).

### 1.3 Chain of custody for one accepted criterion

| # | Link | Binding | Basis |
|---|---|---|---|
| 1 | User's confirming turn -> record `confirmation` | **UNBOUND**: `confirmedAt` and the section text are Design's assertions; no pointer to the user's turn | `service.ts:548`; `assets/agent-text/skills/wakeflow-design/references/requirement-package.md:221-223` |
| 2 | Summary the user saw -> published record | **REFERENCE** (re-derivable, not recorded): planDigest binds the documents, not the summary; the summary depends on code version and workspace language; the record has no writer stamp | `service.ts:519-531` |
| 3 | Criterion sentence `ac-N` -> `requirement.md` | DIGEST + parse rule: `ac-N` is the position of a top-level list item; INFER: a parser change renumbers | `src/governance/ledger/requirement-acceptance.ts:44-51` |
| 4 | `requirement.md` -> `record.json` | DIGEST, re-hashed on every load | `ledger-authority-reader.ts:203` |
| 5 | record -> Demand identity/authority | DIGEST | `demand-authority.ts:172-191` |
| 6 | identity/authority -> first event | DIGEST | `root-authority.ts:420-433` |
| 7 | criterion -> task-package anchor `requirementRef{recordDigest,sectionAnchor,itemId}` | DIGEST for the record, position for the item; the anchor's `claim/probe/expected` are Controller paraphrase never compared with the sentence | `src/capabilities/tasking/decide.ts:83-91` |
| 8 | task package -> planned event -> `reviewed.taskPackageDigest` | DIGEST | decision schema `reviewed` |
| 9 | decision -> target result (`targetResultDigest`) | DIGEST | same |
| 10 | report `anchorEvidence[].evidenceRefs[{ref,digest}]` -> evidence file | DIGEST, checked at import; on `needs-review` the decision's own `anchorEvidence` names IDs resolved through state | `result-review/service.ts:575-596`; `result-review/decide.ts:436-455` |
| 11 | evidence file -> tree -> `manifestDigest` -> event | DIGEST | `managed-evidence-manifest.ts:260,341`; `root-authority.ts:172-207` |
| 12 | evidence file -> what produced it (command, environment) | **UNBOUND**: `recordedBy.windowId`, `capturedAt` are the recording call's claims | `managed-evidence-manifest.ts:135` |
| 13 | decision -> host observation it relied on | **REFERENCE** only, no digest; referent deleted after 30 days, not archived | decision schema `:121-160`; `delivery-outcome.schema.json:112-130` |
| 14 | events -> commit chain -> terminal commit | DIGEST (internal); `controllerWindowId`, `decidedAt`, `writer` are claims | `demand-event-stream-commit.ts:323-372` |
| 15 | Demand root -> archive `treeDigest` -> `manifestDigest` | DIGEST (self) | `archive.ts:242-265,389-413` |
| 16 | `manifestDigest` -> anything outside the writable ledger | **UNBOUND** | - |

16 links: 11 bound by digest, 2 by reference only, 3 unbound. Side links off the criterion's line: `verify-report.json` (digest in manifest, no reader re-checks it, `local-data-map.md:57`); archive revision N vs N+1 (a continued Demand re-seals a longer stream; nothing checks the older revision is a prefix); pages (marker only); product commit (git OID plus patch SHA-256, patch body not kept: open-items K10 (1), `docs/references/open-items.md:921`); writer stamp -> the Wakeflow repository's committed `artifact-manifest.json` (`src/kernel/wakeflow-artifact-identity.ts:62-65,81`; INFER: a live-checkout build may be uncommitted).

## 2. The threat and the honest scope

| Doubter | Wants to check | Needs |
|---|---|---|
| The user, months later | this is the requirement I confirmed; each criterion was accepted on evidence; nothing was altered or appended after completion | one offline command with a plain per-claim answer |
| A teammate with the product repo and a shared ledger | which Demand and criteria commit X closes; that it was reviewed; that the ledger I pulled is what was sealed | a link from the product repo to the archive, and an anchor outside the author's machine |
| An auditor | append-only over time, when, who approved, reviewer independence | external anchor, trusted time, identity - mostly beyond a local tool |

Plausible mistakes and rewrites, all from the register and gate-log (READ):
1. An agent writes a hook record to clear `landing-evidence-missing` or `target-completion-pending` (F5, `open-items.md:553-556`, closed as detect-only).
2. A non-Controller window records an accept and completes: reproduced from a product working directory (F2, `:537-541`, gate-log §13.140); the role gate is working-directory only and Claude Code only (`0020...md:46-48`).
3. A product window wrote into `.wakeflow-local` on the desktop transport when the user asked in that window (gate-log §13.249); the write guard ignores Bash (`0020...md:76`).
4. Honest old streams fail replay after a decider change (C3, `open-items.md:323`; C4 found one, fixed in §13.132) - a verifier on today's decider would raise false alarms.
5. A legitimate rewrite: a credential past the scan lands in an archive of a git-tracked ledger (F6, `:557`) and must be removed.
6. Product history rewritten (rebase, force-push): the archived OID dangles and the patch body is gone (K10 (1)).
7. Hand cleanup: deleting ledger roots was once the only documented exit (C7, `:343-344`); index files edited by hand (`:938`).

Out of scope for a local tool with no server: stopping the machine's owner, or any process running as that user, from rewriting everything - including any key or anchor that has not left the machine; proving evidence true or complete; proving which human typed the confirmation (no identity provider, and message bodies stay out of the ledger by ADR-0020 decision 4, `0020...md:30,86-90`); per-role separation by keys ("no location a class-B agent cannot read", `0020...md:46`). Still worth having: (i) one offline check that re-derives everything and says exactly which claim holds; (ii) an anchor that left the machine, so a later consistent rewrite disagrees with it; (iii) no reference that silently expires; (iv) a sanctioned redaction that leaves a visible trace.

## 3. Published practice

| Practice | Guarantees | Cost | What it means here |
|---|---|---|---|
| Hash chain with forward integrity - Schneier and Kelsey, ACM TISSEC 1999, https://www.schneier.com/academic/archives/1999/05/secure_audit_logs_to.html | entries written before a compromise cannot be read or undetectably altered afterwards; detection, not prevention | an evolving secret held by a trusted verifier | Wakeflow has the chain (`demand-event-stream-commit.ts:64`) but no secret or external commitment; a local secret is readable by agents (INFER) |
| Merkle history tree - Crosby and Wallach, USENIX Security 2009, https://www.usenix.org/conference/usenixsecurity09/technical-sessions/presentation/efficient-data-structures-tamper-evident | logarithmic membership and append-only proofs where a chain needs a linear audit; commitments must reach auditors | tree code, distributing commitments | a Demand stream is small and the verifier reads it whole - linear is fine; a ledger-wide tree pays only with many archives and remote auditors (INFER) |
| Certificate Transparency, RFC 9162 §2.1.1-2.1.4, §4.10, https://www.rfc-editor.org/rfc/rfc9162 | signed tree head (size, root, timestamp); inclusion and consistency proofs; leaf/node prefixes 0x00/0x01 "required to give second preimage resistance"; a log showing split views must be caught by monitors | a server, a key, monitors | the model for a checkpoint `(count, root)`; the domain-separation note in 1.1 |
| Checkpoints and cosigners, https://c2sp.org/tlog-checkpoint | origin, size, root as a signed note; cosigners sign only checkpoints consistent with earlier ones | witnesses | the witness can be a git remote or a teammate's clone |
| Go checksum database, https://go.googlesource.com/proposal/+/master/design/25530-sumdb.md | the client caches the latest tree head, refuses inconsistency and fails loudly; a fork must be served to the victim forever | public log | a cached checkpoint is a witness only on another person's machine |
| Git object model, https://git-scm.com/book/en/v2/Git-Internals-Git-Objects ; https://git-scm.com/docs/hash-function-transition | a commit id commits to tree and all parents; SHA-1 is hardened but "still weak"; SHA-256 repositories cannot be read by older git | none if the ledger is already tracked | committing the ledger gives a Merkle anchor for free; product OIDs are mostly SHA-1, so keep Wakeflow's own SHA-256 patch digest |
| Signed tags and commits, https://git-scm.com/book/en/v2/Git-Tools-Signing-Your-Work ; SSH signing via `gpg.format`, https://git-scm.com/docs/git-config (entry not re-read here) | binds an object to a key holder; works only if everyone signs | key setup | the user's key, used by the user - the one signature with meaning on one account |
| git notes, https://git-scm.com/docs/git-notes | data attached "without touching the objects themselves" under `refs/notes/*`; copied across rewrites only if `notes.rewriteRef` is set; INFER from general git use: not pushed or fetched without an explicit refspec | one ref | an archive digest on the accepted commit without changing product history |
| in-toto Statement v1, https://github.com/in-toto/attestation/blob/main/spec/v1/statement.md ; layers, https://github.com/in-toto/attestation/blob/main/spec/README.md | subjects "matched purely by digest", a typed predicate; authentication in the envelope layer | a signer and a policy | Wakeflow's events already are such statements, unsigned |
| SLSA provenance v1, https://slsa.dev/spec/v1.0/provenance ; levels, https://slsa.dev/spec/v1.0/levels | L1 provenance exists, forgeable; L2 signed by a hosted platform; L3 signing secret "not accessible to the user-defined build steps"; consumers accept only specific signer-builder pairs | a trusted builder | today's record is L1-like; L2/L3 need a signer agents cannot reach, which one user account does not offer |
| Reproducible verification, https://reproducible-builds.org/docs/definition/ ; RFC 8785, https://www.rfc-editor.org/rfc/rfc8785 | any party recreates identical bytes, "verified by bit-by-bit comparison" | determinism | every digest and page here is deterministic, so a separate tool can recompute and compare; a second RFC 8785 implementation also cross-checks the dependency |
| Timestamping, RFC 3161 §1, §2.1, https://www.rfc-editor.org/rfc/rfc3161 ; https://opentimestamps.org/ | proof that a hash existed before a time; the TSA sees only the hash; OpenTimestamps is pending until anchored | network, third-party trust | only for an auditor who needs "when"; git dates are self-asserted |

## 4. Designs at three sizes

### (a) No new mechanism: close links, ship an offline verifier
- **Verifier, level S (structure), independent of Wakeflow code** (RFC 8785 + SHA-256 only): manifest self-digest; each payload file and `treeDigest`; commit files 1..n named and sequenced, each `previousCommitDigest`, terminal commit id and revision equal to `terminalEvent`; identity and authority against the first event; each evidence manifest (self-digest, `artifactDigest`, file digests, equal to its copy in the recorded event); decisions' `taskPackageDigest`/`targetResultDigest` against the events; report evidence refs against files; the requirement record's members and `recordDigest` against identity, authority and manifest; `verify-report.json` against `reportDigest`; each older revision a byte prefix of the next; page markers and `history.md` against the archives.
- **Level R (replay)**: load an artifact runtime and re-evolve state, checking every `resultingStateDigest`; use the build named by each commit's writer stamp where one exists, else today's and say so (C3). The maintainer metrics already load a compiled runtime and read archives strictly (`tooling/metrics/archive-reading.ts:12-20`, `archive-runtime.ts`).
- **Report**: per criterion, one line per claim - confirmed, contradicted (which file), or not checkable (link 1, 2, 12, 13 or 16, named).
- **Link closings** (separate batches): (i) when a decision or outcome cites a hook record, record it as managed evidence (source `observation` exists), the way imports already auto-record commits (`src/governance/evidence-publication/managed-evidence-commit-recording.ts:13-23`) - link 13 becomes a digest and survives the 30 days (also open-items B3's open "activity evidence across the retention period", `:175`); (ii) keep the patch body in commit evidence (K10 (1); the reader already returns bodies up to 1 MiB, ADR-0028 addendum `docs/decisions/0028-read-only-git-commit-observation.md:54`); (iii) optional for new records only: a `summaryDigest` and a writer stamp in the requirement record (changes the `requirementId` inputs, so old records read as "not recorded").
- **Compatibility**: the verifier is read-only and runs on every existing archive; streams without writer stamps are replayed with today's runtime and flagged. (i) adds ordinary evidence records; (ii) adds a payload member (INFER: a source-projection change, which K10 says waits for an event upgrade).
- **Cost**: zero per Demand for the verifier (about 250-350 lines for S, 2-4 days per `docs/reviews/2026-11-29-highlight-tracks-plan.md:16`); (i) a few KB per cited record; (ii) up to 1 MiB per commit, capped at 8 per import (K10 (5)).
- **A doubter** copies `ledger/`, runs one command, and reads e.g. "ac-3: record R unchanged since publication; anchor A of package P; accepted by decision D at revision k on evidence E/f (digest matches); no commit after the terminal event".
- **Not proved**: a consistent rewrite; who; when; that the user confirmed.

### (b) Anchoring into git
- **b1, no writes**: the ledger is designed to be version-controlled (`src/governance/ledger/ledger-authority-storage-policy.ts:6`), but Wakeflow neither commits it nor checks it. Add a read-only query kind (`git status` / `git log` of `archives/<demand>`) to the closed runner and report in the verifier and at completion whether each archive is committed and unchanged against `HEAD`. The user's own push is then the anchor.
- **b2, one write per Demand, with the user's consent**: after sealing, attach `Wakeflow-Archive: <manifestDigest>`, the Demand id and the requirement `recordDigest` to each accepted product commit as a note under `refs/notes/wakeflow`, or as an annotated tag (signed with the user's SSH key if they want). No cycle: the archive names the commit by OID; the note names the archive by digest. Writing is new: ADR-0028 keeps git read-only, so the Controller proposes it at completion (confirmation point 2) and the user confirms; pushing stays the user's.
- **Compatibility**: no format change; old readers ignore notes and tags; existing archives can be anchored later (proves "unchanged since anchoring", not since sealing).
- **Cost**: one ~300-byte git object and one process per Demand.
- **A doubter** fetches the notes or tags, runs the verifier with `--anchor-repo`, which recomputes `manifestDigest` and compares; `git verify-tag` for a signed tag. Once the ref is on a remote others cloned, a consistent ledger rewrite disagrees with what they hold.
- **Not proved**: anything before the anchor left the machine; truth; reviewer independence; time (an RFC 3161 token over `manifestDigest` could add it).

### (c) Attestations
- Each step (publish, plan, import, evidence, decision, completion) writes an in-toto Statement: subjects = output digests (record, task package, result, evidence manifest, decision, archive manifest); predicate = input digests, role, window id, writer stamp, host-observed facts as digests; DSSE envelope signed by (c1) nothing, (c2) a workspace key, or (c3) the user's key with user presence, at the two confirmation points only.
- **Compatibility**: additive files in the Demand root; old archives have none ("no attestations").
- **Cost**: ~1-2 KB per step, 10-30 steps, so 20-60 KB per Demand; key setup and rotation; a verification policy.
- **A doubter** verifies signatures against allowed keys and walks subject-to-input digests across steps.
- **Not proved**: (c1) and (c2) add nothing over (a): the key sits where every window's shell can use it, the SLSA L3 condition cannot hold on one account (INFER, from `0020...md:46`). (c3) proves that the key holder approved a digest - the user's confirmation, links 1 and 2, which nothing else can show. INFER: (c3) is the only part worth its cost; the rest duplicates the event stream.

## 5. Recommendation

**First batch (3-4 days, no format change, no writes)**: a format note listing every digest and its preimage shape (section 1.2 is the draft), plus `wf ledger verify` in `tooling/` (development support, never in the artifacts): level S as an independent implementation, level R through the compiled runtime the metrics already load. It doubles as the single strict archive reader register L34 asks for (`open-items.md:1163-1166`), so it serves measurement even if protection stays shelved.

**Next, in order**: link closing (i) hook records as evidence and (ii) patch bodies - both serve "evidence-backed development", the owner's second priority, more than protection; then b1; b2 only after the owner rules on git writes.

**Measure**: on the 54 test archives (L34) and, only if the owner allows a read-only pass, the formal workspace's archives - per claim class, how many are confirmed, contradicted, not checkable; how many decisions cite hook records that are already gone; level-R mismatches per writer version (C3); share of streams with writer stamps; wall time and bytes read; a mutation run (flip one byte per file class in a copy; the verifier must name the right claim).

**Do not build**: a transparency log, Merkle trees or a server; per-role keys or a workspace HMAC key (`0020...md:46`); a hook-record chain (F5 stays detect-only); RFC 3161 or OpenTimestamps before an auditor asks; an in-toto export; re-verification on every runtime read (status cost already matters, B15 `open-items.md:247`).

**Open points for the owner**
1. On 2026-11-29 "independent ledger verification and provenance" was shelved until real use needs it (`highlight-tracks-plan.md:49`). Does "research first" reopen it, or does the verifier enter only as L34's reader and a measurement tool?
2. ADR-0020 class C (no signatures, HMAC or chains): an external anchor (b) is detection and fits it; user-presence signatures (c3) would amend it.
3. Is the ledger meant to be committed and pushed, and by whom?
4. May Wakeflow write notes or tags into product repositories (ADR-0028 is read-only)?
5. Verifier independence (no shared code, highlight plan) against one reader (L34): I suggest S independent, R through the runtime.
6. Maintainer-only tool, or shipped so a teammate without this repository can run it?
7. Redaction: how a credential is removed from a sealed archive while leaving a trace (new revision plus a tombstone holding the removed bytes' digest)?
8. Confirmation point 1: accept that "the user confirmed" stays agent-reported, cite the Design session's host-observed prompt record (forgeable, F5), or sign it (c3)?
