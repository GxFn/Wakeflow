# Review of batch B1 (1.4.11): uncommitted change set on dev/1.4.11, base HEAD 17e9ae42

Reviewer: independent agent, did not write the batch. Read only: no file in the repository was edited.
Result: 0 MUST-FIX, 1 SHOULD-FIX, 5 NIT. All checks green.

## MUST-FIX
None.

## SHOULD-FIX
S1. The Controller is never told about the returned pairs. Target skill line 82 now says "Cite the pairs the recording
returned in `publication.evidenceRefs`". An implementation target never records evidence: the Controller records it and
`assets/agent-text/skills/wakeflow-controller/references/evidence.md:136` only says "When you hand a target evidence to
cite, give it in that form". So the target is told to cite a result it never sees, and nothing anywhere says what to do
when `evidenceRefsTruncated` is true. Nothing breaks, because the target text still spells out the form, but I23 (2)
is only half reached for implementation targets. Smallest fix, one sentence at evidence.md:136: "give it in that form:
copy the pairs `wakeflow_record_evidence` returned in `publication.evidenceRefs`; when `evidenceRefsTruncated` is true,
a file past the first 32 is cited the same way, with the `sha256:` of its bytes". Rebuild, then run the artifact tests.
(RC-16-like: the text does not match the new capability. Not a known kind of miss.)

## NIT
N1. `src/hosts/claude-code/claude-code-window-transport-retirement.ts:399`: `const authority = bindingStoreAuthority(...)`
now runs before the `try`. Before the batch it ran inside it, so a `WakeflowWindowHostBindingStoreAuthorityError` was
wrapped by `mapExecutionError` as `effect`/`$projection`; now it escapes raw. In practice this path is unreachable: the
same config and profile already compiled at plan time (line 214), and `admitOperation` compiles the same topology first.
Still, it is the one line where the refactor is not strictly neutral. Fix: move that line inside the `try`.
N2. `src/workspace/window-runtime/wakeflow-window-host-binding-store.ts:435-447`: the store's replace renders the value
without admitting it again. Create admits it through `createWakeflowWindowHostBinding`. Today's only caller builds
the value through that codec, so this batch is safe. The batch that adds names to `launch.values` should either admit
the value in the store (`parseWakeflowWindowHostBinding(binding, authority.identityProfile)`, plus programId/hostId
against the authority) or keep building it through the codec. One bad binding makes the whole inventory unreadable
(RC-01 note).
N3. `tests/capabilities/delivery/prompt.test.ts:23` declares level 0, but line 20 still calls `useDisposableDurability()`.
The standard (section 4) reserves that for levels 1-3. It is harmless. Drop the call, or say level 1.
N4. `docs/references/open-items.md:945` (K29): the figures match what was given (one archived Demand, 6 targets,
47 commits classified, 26 named, 5 that no open frontier called for, 4 of them task planning). Two clauses go further:
"`next` named completion or a parked review" and "1.4.12 的方向：…继续点名规划". Both come from the committed plan
(section 12 lines 257-258, section 1 line 37), but the plan only says the reading supports that direction on one
sample. Suggest "方向支持 1.4.12 改路线（只有一条样本）" so the note does not read as a ruling. "已规划的需求包" should
probably be the task packages; the plan has the same word.
N5. `assets/agent-text/skills/wakeflow-target/SKILL.md:88`: the rewrap leaves one 95-column line among about 78-column
lines. Cosmetic only.

## What I verified and found sound
- (a) The refactor is behaviour-neutral (apart from N1). Replace: same order (read source, clock, monotonic check, new
  bindingId, build through the codec, write), same primitive (`replaceFileAtomically`, mode 0600, same expected
  resourcePath/node/bytes/digest, same signal through `store.signal`), and the same target path:
  `context.authority.resourceProfile` is `host.resourceProfile` (service.ts:374-381) and `binding.windowId` equals
  `window.windowId`. Decommission and retirement: same `unlinkRegularFileExactly` with the same `expectedNode` and the
  same ref (`compileWakeflowWindowHostBindingStoreAuthority` passes the profile through). The primitives' errors pass
  through unwrapped, so `binding-replace`/`binding-retire` (failIo) and the retirement's `effect`/`$binding` are
  unchanged, and so is `causeReason`. Every call still runs inside `withWakeflowWindowHostBindingStore`. A crash leaves
  the same stage, which is settled on the next lock. `launch.values` is open (schema: propertyNames pattern,
  maxProperties 16), and the store test writes extra names and reads them back. Locator writes stay in two places, as
  the data map says.
- (b) Evidence pairs. `{ref, digest}` matches `evidenceRef` in both v2 report schemas (portable path plus sha256), and
  the digest is the tree-manifest digest per file, which is exactly what `readManagedEvidencePayloadMember` compares at
  import (result-review/service.ts:556,586). The replay claim holds: evidenceId = derive(demand, source key,
  artifactDigest), artifactDigest is the canonical digest of the whole tree manifest, and the file order is enforced
  (`manifest-order`). So a changed source or a different path gives a new id, not a replay. The bound is right: the
  count is the full `files.length` (schema max 4096 = tree max), the list is the first 32, and truncation is flagged. A
  33rd file is still citable because import resolves any payload member. The result schema is closed, `schema:check`
  is green, no `outputSchema` exists in `src/`, and the catalogue test passed with its digest unchanged.
- (c) The three changed passages render identically for both hosts; only the existing CLAUDE.md/AGENTS.md and transport
  lines differ. The old pin "returns the locator" guarded a rule that is now obsolete. The form, the locator parse and
  the "not payloadArtifactDigest/manifestDigest" rule are still pinned (I8 test). Budgets are unchanged and the
  artifact tests pass.
- (d) The prompt is stored in the envelope. Prepare replay, rearm of the same envelope, callback and landing all read
  the stored `portablePrompt`/`promptDigest`; only `decidePrepare` renders. In-flight deliveries are unaffected. Both
  languages carry the label (the Labels type enforces it). The indented line follows the existing `   sections:`
  pattern, `promptPermitIdsOf` ignores it, and the path parser in service.test.ts treats it as a section line.
- (e) `sessionTitle` no longer appears in src, the helper fragments, the status line or tooling (the census included).
  The key was optional in every version that knew it (checked at 04fff7b8 and HEAD), so a 1.4.10 reader reads a record
  without it as null, and the recordId never included it. An old record that carries it is skipped like any unknown
  key, and a retry is still `current` (forward test).
- (f) L31, I23, L35 and the data map match the code. F10 says 1/1, as given. No local path, id or personal detail;
  the handoff private-content item passed. "Alembic" in the tests was already there.
- (g) Every new or changed header names its level. Disposable roots and useDisposableDurability are used. No
  skip/only/retry. Durations: store test 0.9 s (L1), evidence service 44 s (L2, 90 s budget), hook observer 9.6 s.
  Gaps (NIT level, none from this batch): no end-to-end import of a returned pair; no test reaches the
  `binding-replace`/`binding-retire` failIo branches.

## Checklist (committed version at HEAD)
- RC-01 yes: removing an optional key is safe for 1.4.10 and every earlier reader (key optional since 04fff7b8); no binding format change.
- RC-02 yes (loosely triggered, hook record parse): an unknown key is skipped, not failed (forward test, inventory unreadable 0, skipped 0).
- RC-03 not triggered (no request schema or tool description changed); catalogue digest test passed anyway.
- RC-04 yes: no request member removed. Old skill text still works. New text against a not-restarted server falls back to the spelled-out form.
- RC-13 yes: stopping the title record reverts nothing and adds no mismatch wording.
- RC-14 yes: no budget constant changed; the replaced pin guarded an obsolete rule; the citation rules are still pinned.
- RC-15 yes: the changed passages are identical in plugins/claude-code-wakeflow and plugins/codex-wakeflow.
- RC-16 yes, with S1: the old "do not cite these digests" passages are updated; evidence.md does not yet mention the pairs.
- RC-17 yes: the live-guidance test reads artifacts by path through existing edges and imports the generated schema; tier 0 selected it.
- RC-18 yes: no registry names the moved calls (durability/sync registries, complexity allowlist, biome overrides searched); tier 0 green.
- RC-19 yes: no comment sits between arguments; `git diff --check` and the handoff whitespace item are clean on compiled bytes.
- RC-21 yes: `plugins/` is rebuilt in the same change set; handoff `artifacts` (build:check) passed.
- RC-22 yes: every import change follows from the content; no reorder-only file.
- RC-25 yes: no personal content in the new docs sentences (read through).

## Checks run (Node 26.13.1, the .nvmrc pin)
- `npm run wf -- impact report`: tier 2 (schema change, selection too large), 231 tests.
- `wf verify quick --changed`: passed. Typecheck, architecture, lint, format, knip (both modes), 231 files, 1210/1210
  tests (scenario chain, endpoint, transport switch and catalogue among them). Receipt `.build/verification/run-tS1I6X`,
  inputsUnchanged true.
- `npm run schema:check`: ok (100 schemas).
- `npm run locked -- npm run smoke:artifacts`: exit 0. Both artifacts' five acts ok; lab matrix 5/5 (codex and claude
  dual-product and worktree, claude judgment). The lab fixture change is seen green.
- `wf handoff`: passed, all 12 items. Remote gate green at a3f73faa. The new store test has no measured duration yet
  (it fills in after the gate).
- `git diff --check`: clean; the untracked test is clean too. `git status --short` at the end equals the start.
- Not run: full gate (tier 2). The impact report recommends it for the stage, as CLAUDE.md schedules.
