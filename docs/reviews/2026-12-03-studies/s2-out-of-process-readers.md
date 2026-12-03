# S2 - Out-of-process readers: one reading per kind (design study for 1.4.12)

Basis: worktree `dev/1.4.11` at `6c2de1ae`; none of the studied files has uncommitted changes. Read only; nothing built, run or changed.
Tags: `(r X:n)` read at file X line n; `[i]` inferred. Aliases: OB/HW/WG/CW = `src/entrypoints/wakeflow-hook-{observer,workspaces,write-guard}.ts`,
`wakeflow-caller-window.ts`; A = `src/hosts/claude-code/assets/` (A/t tmux.mjs, A/d desktop.mjs, A/sl statusline.mjs, A/s/hr, ws, cs, csr, pr, of =
shared/hook-records, workspace, cleared-session, cleared-session-records, prompt-rules, observation-files .mjs); K/ho, K/hd, K/pd, K/hf =
`src/kernel/hook-observations.ts`, `hook-observation-directory.ts`, `prompt-digest.ts`, `helper-observation-file.ts`; BS/BD = binding store /
binding codec (`src/workspace/window-runtime/wakeflow-window-host-binding{-store,}.ts`); LS = `src/workspace/host-runtime/wakeflow-window-locator-store.ts`;
TP = `src/hosts/claude-code/claude-code-window-transport-ports.ts`; RP = `src/configuration/wakeflow-config-root-placement.ts`; DS =
`src/capabilities/delivery/service.ts`; WR = `src/workspace/host/wakeflow-window-route.ts`; WSF/WO = `src/application/observation/window-session-facts.ts`,
`workspace-observation.ts`; EP = `src/capabilities/endpoint/service.ts`; HT = `src/hosts/claude-code/claude-code-helper-asset-template.ts`; HA =
`tooling/codegen/helper-assets.ts`; CEN = `tooling/metrics/workspace-census.ts`; LT = `tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts`.

## 1. Inventory

### 1a. The readers

| Reader | Process, how built | Reads |
| --- | --- | --- |
| Hook observer | one process per hook event; compiled TS in the artifact, closure foundation + contracts + kernel, no validator (r OB:61-65) | config and bindings through HW (r OB:494-524); writes records only through the kernel (r OB:415-441) |
| Write guard | same script, `PreToolUse` on edit tools (r WG:22-28, OB:643-647) | config twice, bindings (r WG:246-257) |
| HW hook-side lookup | module shared by observer, guard and caller lookup (r HW:19-33) | config (r HW:332-361), bindings (r HW:420-439) |
| Caller-window lookup | inside the MCP server, best effort (r CW:14-28) | session-starts via the kernel (r CW:108-111); bindings and config via HW (r CW:117-121) |
| tmux helper, desktop helper | Agent-run published scripts, assembled from A by `helpers:build`, tokens filled at load (r HA:6-28, HT:95-134) | config, bindings, locators, hook records, permit prompt files; write helper observation files |
| Status line | host-run on every refresh; root from argv (r A/sl:82-96); imports no shared fragment, own copies of the bounded reader and label cleaner (r A/sl:25-80) | config, bindings |

### 1b. Reader/rule pairs (S same; Dv differs on valid data; Di differs only on data the server itself refuses)

| # | Out-of-process reader and its rule | Server's rule | Differences shown by the code | |
| --- | --- | --- | --- | --- |
| C1 | HW config: `JSON.parse`, kind, schemaVersion, `topology` object (r HW:332-351) | validator: deterministic bytes, closed Schema, placements (r RP:173-229) | accepts non-canonical or invalid configs; one repository entry without a string path drops the whole workspace (r HW:314-326) | Di |
| C2 | HW placement match: realpath of declared paths, equal-or-under (r HW:369-392) | refuses symlinked, aliased, overlapping roots (r RP:108-139, 142-209) | matches through a symlinked repository path | Di |
| C3 | guard role gate: `windows[].role` in design/product/test (r WG:177-192) | config model | ignores pods and validity | Di |
| C4 | guard ledger root: dropped when equal to or containing the root (r WG:198-204) | ledger may not overlap any root (r RP:85-139) | disagrees with C7 | Di |
| C5 | caller lookup: role, podId, pod placement (r CW:68-85) | config model | structural; resolves under a config the validator refuses | Di |
| C6 | helper `readConfig`: kind, version token, `program.programId`, `windows[]`, `pods[]` (r A/s/ws:127-146) | validator | required set differs from C1, so one config can pass the observer and fail the helper, or the reverse | Di |
| C7 | helper ledger root: any non-empty string (r A/s/ws:203-209) | as C4 | ledger `..` makes the helper deny edits under the whole parent tree (r A/s/ws:227-239) while the guard drops it | Di |
| C8 | tmux socket/session defaults (r A/t:66, 164-173) | profile `sessionName: "wakeflow"` (r wakeflow-workspace-host-resource-profile.ts:55) | two literals, same value | S |
| C9 | `presentation.language`, English fallback (r A/s/pr:21-30) | Schema enum | same on valid configs | S |
| C10 | window name, primary Controller (r A/t:291-300, 1767-1772) | launch intents (separator is a token, r HT:107-108) | same by design; no shared vector [i] | S |
| C11 | status line config and label (r A/sl:102-113, 173-185) | validator | a third admission set (programId checked only at the binding) | Di |
| B1 | HW `sessionBoundWindowIds`: any `*.json` up to 4096 names, `handle.value` only (r HW:420-439) | store: only configured window files, 0600, deterministic bytes, closed Schema, program/host/path match, unique window/binding/handle, whole inventory fails on one bad file (r BS:178-260, BD:124-151, 190-200) | no kind/version/program/host/handle-kind/name check; bad files skipped silently; duplicates returned | Di |
| B2 | status line: six checks, first match by name, over 4096 entries none (r A/sl:122-167) | store | first match instead of unique | Di |
| B3 | helper bound-session set: `handle.kind` only (r A/s/csr:31-41) | store | as B1 | Di |
| B4 | helper binding by window, six sites (r A/t:1200-1208, 1590-1598, 1843-1849, 2067-2072; A/d:908-917, 1041-1046) | store | no kind/version/window/program/host check; the UUID test exists in some commands only | Di |
| L1 | tmux `readLocator`, `locatorWindowIds` (r A/t:563-590) | kind, v1, host, provider codec, derived locatorId (r LS:150-184, TP:63-89); the route takes only the current binding's locator (r LS:258-268, WR:180-197) | uses a locator whose bindingId is not the current binding's; `mark` copies that bindingId onto the pane (r A/t:1691-1697) and `deliver` then matches it (r A/t:1817-1825, 1840) | Dv |
| L2 | desktop `readLocator`, `locatorSessionId` (r A/d:441-466) | desktop codec: any non-empty text (r TP:91-99) | requires `local_<uuid>`; same stale-binding gap | Dv |
| H1 | record admission: `.json` names containing `-<event>-`; day/shard dirs by name only; JSON with a string `sessionId` (r A/s/hr:21-74) | name pattern (r K/hd:27-30); day dirs need a valid date and 0700 (r K/hd:152-174); full contract, deterministic bytes, recordId, host and location (r K/ho:615-659, 1084) | foreign names matching the substring become records; non-canonical, misplaced or wrong-host files are accepted; a 0755 day dir is walked where the kernel reports an unreadable entry | Di |
| H2 | unreadable file: refuse the whole command, scope all days (r A/s/hr:27-28, 41-47, 73) | status skips and counts (r WO:626-659); endpoint, route and outcome fail `observation-query-unavailable`, scope days from the bound (r EP:511-512, 540; WR:240-242) | three outcomes for one bad file | Di |
| H3 | landing: latest digest match, else latest record carrying any id line of the prompt; no time bound (r A/s/hr:111-129) | first digest match, else first carrying the permit id (r K/pd:92-102) over records bounded by the caller: delivery from the envelope's `preparedAt` (r DS:1692, WR:227-244), callback from `issuedAt` (r DS:1982; target-result-callback.ts:258-262; result-review/decide.ts:295-310) | section 3 | Dv |
| H4 | conversed (r A/t:2054-2056) | any prompt record of the session (r WSF:208) | same (r LT:540-548); differs only through H1/H2 | S |
| H5 | session-start presence: any record of the session (r A/s/hr:137-174) | registration evidence needs a start whose cwd matches the window's roots (r EP:585-592) | helper `observed` is not admission; worktree cwd check written twice (r A/t:397-412) | Dv |
| H6 | cleared successor (r A/s/cs:80-114) | `cleared-session-link.ts:196-226` | shared vectors (`claude-code-cleared-session-rule.test.ts`) | S |
| H7 | process moved on: any later start in the process by another session (r A/s/cs:123-135) | also requires: not bound, startSource not startup/null, not ended (r WSF:219-234) | two predicates for one concept | Dv |
| P1 | prompt digest and permit lines (r A/s/pr:63-87) | r K/pd:23-74 | shared vectors; the helper has no null for empty or oversize text (no effect: envelopes refuse null) | S |
| P2 | nudge digest: trim only (r A/s/pr:56-58) | hook digest folds `＠` (r K/pd:17-25) | a `--text` with `＠` is never recognised; the phrases avoid it by rule (r HT:80-81) | Dv |
| P3 | permit prompt file: tmux requires the digest (r A/t:1958-1977), desktop does not (r A/d:145-162, 1030-1039) | the digest is the permit's identity (r DS:1199-1200) | desktop `landing --prompt-ref` alone reads an unverified file | Dv |
| O1 | helper files: 24 h, nudges 30 d, at most 512 entries pruned per write (r A/s/of:10-53) | nudges: strict name, listing up to 4096 entries, newest 256 (r K/hf:112-149) | past 4096 entries the kernel listing throws and no nudge is recognised [i] | Dv |

**28 pairs; 22 differ: 8 on valid data (L1, L2, H3, H5, H7, P2, P3, O1), 14 only on data the server refuses.** L31's reader half is B1-B4 and L1-L2,
L32 is H1-H7, L33 is C1-C11.

### 1c. Findings not in the register

1. **L32 cases ② and ③ cannot come from a target rearm.** A rearm reuses the envelope (r DS:2045, 355-363), so the server's bound stays the first
   `preparedAt` (r DS:1692), and the prompt carries a permit line that did not exist before it. A callback reissue does move `issuedAt` (r DS:2005)
   but only when the current Controller session is silent (r DS:1982-1991); ② then needs a record stamped before that check whose file appears
   after it (the observer stamps time first, r OB:284, and writes later) or a clock step [i]. The register's "may appear after a resend" holds only
   for that narrow callback race.
2. Stale-locator gap (L1, L2): only the server compares the locator's bindingId with the binding.
3. Identity match: the helper accepts any id line of the prompt (r A/s/hr:121), the server exactly the permit's (r K/pd:98); differs only for a
   prompt with two whole-line ids [i].
4. Per hook event the observer reads the config of every workspace found among the anchor, its 8 ancestors and their direct children (r HW:271-312,
   354-361): in a folder of sibling workspaces every sibling's config is read and parsed on every event in any of them [i on the counts].
5. The census compares target deliveries only and reads records through the kernel, so it cannot see callbacks or H1/H2 (r CEN:310-347, 411-434, 474-484).
6. LT's server "conversed" reads the default page, the oldest 256 records (r LT:525-530; K/ho:308, 1338-1371); status scans all (r WO:626). Test gap only.
7. The guard's managed-path table is a literal held equal to `CLAUDE_CODE_MANAGED_WRITE_DENY` by a parity test (r WG:52-64, HT:66-74); helper paths are
   literals too (r A/s/ws:23-28, A/sl:20).

## 2. Options

**Cost baseline (read by code).** Observer per event: config reads = configs found by the walk above, each up to 1 MiB, parsed (r HW:337-340);
binding reads = files in each matching workspace's binding dir (r HW:425-437); then one existence read and the create (r K/ho:975-1000). Guard per edit
call: the same plus one more config read (r WG:254). Status line per refresh: 1 config + up to N bindings (r A/sl:102-167). Helper `deliver`: one pass
over every `user-prompt-submit` file in retention before pasting, a second pass when no digest matches (r A/s/hr:83-127), then the same per 500 ms
poll for `--wait-landing`, default 3 s, at most 7 polls (r A/s/hr:8-9, A/t:2075-2088). A month of use is about 618 records of all events (r K/hd:33-35).

| | (a) one portable module per kind | (b) published summary per workspace | (c) session-to-window index | (d) helpers ask the server |
| --- | --- | --- | --- | --- |
| What moves | each rule into one dependency-free module; server and observer/guard import it, helpers and status line get it inlined | parsing moves to the server; outside readers read a derived file | binding lookups read one file | the verdict moves to the server |
| Older helper meanwhile | keeps 1.4.11 rules until reconcile; prepare, replay and rearm refuse while helper bytes drift (r DS:780, 868, 1943, 1980, 2048), so no new permit meets it; callback permits issued at import are not gated (r result-review/service.ts:860, no asset check) [i], so the CLI must stay backward compatible | ignores the file | ignores it | n/a |
| Crash, concurrency | no new state; files stay atomically written per kind | new kind written by maintenance, pod (`pod/service.ts:431`, per the 2026-12-01 study) and the binding store; a crash between source and summary leaves it stale; 1.4.11 servers in unrestarted windows never write it | written under the binding lock (r BS:290-350), but old servers skip it; readers outside the lock can see the two out of step | none; but no endpoint: the MCP server is a stdio child of each window's host (r CW:17-19) |
| Staleness | none (sources) | needs a source digest check, i.e. reading the source anyway | same | none |
| Cost per hook | unchanged I/O; helper `deliver` drops the second pass | one summary read instead of one config read per candidate; saves only the parse | about N-1 reads of ~1 KB saved, small next to a Node start [i] | a runtime start per poll [i] |
| Self-contained | yes; the repository rule "fragments under `assets/`" (CLAUDE.md; enforced r HA:28) must admit a second root | yes | yes | no: the helper would need the versioned artifact path |

(e) **Better: (a) plus two removals.** Drop the time bound from landing selection (section 3), so the helper needs no input it cannot have; and move the
one in-process reader, the caller lookup, onto the validator and the binding store (L33 option c), which the MCP process already loads. (b) and (c)
add a data kind with a staleness class to save reads that are not the cost; (d) has nothing to call.

## 3. Landing (L32)

**Where they disagree, and why.** ① same prompt recorded twice: both say landed; server earliest, helper latest, so the helper prints another record
id; outcome files carry no record id (r A/s/of:86-110), state is unaffected. ② only records before the bound: server no, helper yes. ③ intact before the
bound, altered after: server identity on the later, helper digest on the earlier (all three pinned, r LT:317-385, 469-473). ④ two id lines (1c-3). ⑤ desktop
`landing` without `--prompt-ref` matches the digest only (r A/d:1040). ⑥ H1/H2: a file the helper reads and the kernel cannot makes the server fail the outcome
(`observation-query-unavailable`) instead of disagreeing. ⑦ snapshot timing: the helper looks at T1, the server at T2. ②③ need a matching record before
the bound, which section 1c-1 shows is impossible for target deliveries and a narrow race for callbacks: the bound is almost never what decides.

**What the helper needs.** Before pasting: the window's session (binding), the permit's digest and id (prompt file, digest-checked), and one answer -
has this prompt already landed in that session - to refuse a second paste (r A/t:1997-2003; the resend guard, r claude-code-agent-text-profile.ts:260-265).
At a resend of the same permit (after `target-not-at-prompt`, or after a cut turn) and after a rearm (same prompt, byte for byte) it is the same question.
It needs no issue time, outcome or claim once the bound is gone.

**One rule.** `selectLanding(records, {promptDigest, permitId})`: earliest digest match, else earliest record carrying exactly `permitId`, over the session's
admitted `user-prompt-submit` records, no time bound. Delivery outcome, callback status, review callback landing, helper `deliver` and desktop `landing`
all call it. The server keeps `recordedAt >= preparedAt` only to validate a Controller `resolution.hookRecordId` (r DS:1671-1673), filtered in memory from
the same read. Records are admitted by the shared admission, and an unreadable candidate refuses on both sides (the endpoint policy). The helper's answer
names the record the server will cite, never enters state, and outcome files stay attempt reports. Cost: the outcome reads the whole retention, about
one status scan (status already scans all, r WO:626) [i]. ①②③④⑤ vanish by construction, ⑥ with the shared admission; ⑦ stays, approved.
The census copy of the helper rule (r CEN:363-375) is deleted with the switch. Alternative (open point 2): delete the helper lookup and make
"record the outcome first" the resend guard.

## 4. Recommendation

**Recommendation.** One portable reading module per kind - config essentials, binding facts, locator facts, hook-record admission and rules,
prompt rules - under `src/kernel/portable/`, imports `node:` only. The server, observer and guard import it; `helpers:build` inlines it into
both helpers and the status line. Landing becomes one function without a time bound, and the caller lookup moves onto the validator and the store.
No new data kind, no format change, no daemon; the server stays the only authority, and outside readers run its code.

**Measure first (batch M, tooling only, ~200 lines).** Extend `wf metrics census`: F7 for callbacks (Controller session, `issuedAt`); an admission
census that walks raw directories with the 1.4.11 helper rules and the kernel classification (foreign names, non-canonical, misplaced, wrong-mode dirs);
binding, locator and config files the outside predicates accept but the server refuses; locators whose bindingId is not the binding's; configs reached
by the hook walk. Run it on every disposable test workspace; the formal workspace only by the owner or with explicit read-only permission. Also a
spike: one `.mjs` module imported by kernel TS through `typecheck`, `check:architecture`, knip and `build:artifacts`. The repo pins TypeScript 7.0.2
(r package.json:50); a TS-source-plus-strip route depends on a stripping API I did not verify [i].

| Batch | Content | Runtime lines (changed, ~40 % moves) [i] | Touches |
| --- | --- | --- | --- |
| P1 | portable layer and assembler second root; move prompt rules and the cleared-session rule (identical today) and the runtime path table; kernel and application delegate | ~300 + ~80 tooling | kernel, application, both helpers (both transports), codegen; no behaviour change, helper bytes change |
| P2 | hook-record admission, unreadable policy, `selectLanding` (unbounded, earliest), conversed, session-start presence, moved-on (two named predicates); delivery outcome reads unbounded; census copy deleted | ~400 | kernel, delivery, review, both helpers; Codex shares the server rule |
| P3 | config essentials (one ledger-root rule: drop the deny on overlap and report it in `unexpressed`), binding facts (unique match, handle kind passed in by the host profile [i]), locator facts (bound to the current binding; desktop `local_<uuid>` shared with the codec); HW and guard use them, guard imports the deny table; caller lookup onto validator and store; status line imports fragments | ~450 | entrypoints, hosts (both helpers, status line, codec), configuration |
| P4 (optional) | the locator's second writer (transport retirement) through the locator store; L39 if folded into P2 | ~60 | hosts, workspace |

Total about 1,200 runtime lines plus ~300 tooling; order M, P1, P2, P3, P4; tier 1 per batch, one gate for the stage. Then a tmux round
(resend after `target-not-at-prompt`, cut turn, rearm, callback reissue) and a desktop round (`landing` after a queued send).

**Verification: differential.** For every batch, old reading against new reading: the 1.4.11 published helper bytes and server functions (git
`6c2de1ae`, run as processes as LT does) against the new bytes and functions. Inputs: (1) generated sets with `fast-check` (r package.json:47 at HEAD):
sessions, events, timestamps, prompts with and without id lines, altered texts, duplicates, records before and after issue, foreign names, non-canonical
JSON, wrong-mode and invalid-date dirs, unknown events, oversize files, bindings and locators with each field broken; (2) real records copied read-only
from every disposable workspace. Assert new-helper == new-server on every input, and old-vs-new differences only in this list:
1. landing picks the earliest record (①); 2. the server counts a matching record before the bound (②③, clock steps, callback race);
3. files the kernel calls unreadable now refuse in the helper; foreign names are now ignored; 4. ④ and ⑤ follow the server;
5. binding files failing the shared predicate are ignored by the outside readers; duplicate handles are ambiguous everywhere (status line shows no label);
6. helpers ignore a locator of another binding generation; 7. a ledger root overlapping a root drops its deny in both guard and helper;
8. the caller lookup resolves nothing under a config the validator refuses; 9. snapshot timing (⑦).
Process tests keep running the published bytes; the cleared-session and prompt vector tests become one module checked against the inlined copy.

**Compatibility with 1.4.11.** No record, binding, locator or config format changes, so 1.4.11 servers and helpers read everything as before.
Observer and guard switch with the artifact. Helper and status line bytes change, so status and verify name the asset drift and the gates above
refuse new permits until reconcile. A permit issued before the update and resent after it gets the unbounded rule, which only widens landing. No new
CLI argument, so callback permits from an unrestarted 1.4.11 target server still work with the new helper. Old Controller servers keep the bounded rule
until their in-place restart.

**Not doing.** No summary or index file, (b) and (c); no daemon or one-shot server calls, (d); no Schema, record, binding or locator format change;
no change of writers beyond optional P4; no change to the hook walk (finding 1c-4), only measured; status keeps skipping unreadable records (it is a
summary; verify gates it); archive readers (L34) stay separate; no Codex helper; no new public tool field or permit field.

## 5. Open points for the owner

1. **What "one reader per kind" means.** Recommended: one rule in one module, run in several processes. The alternative, one process, needs (b)
   or (c) and their staleness class.
2. **The helper's landing lookup.** Recommended: keep it as a pre-paste guard running the server's own `selectLanding`, never recorded. The
   alternative deletes it and makes "record the outcome first" the resend guard: no helper inference at all, more ceremony after a cut turn, and
   tmux `--force` goes away.
3. **Drop the issue-time bound from landing selection.** Recommended, since it is redundant for target deliveries (1c-1). The alternative keeps it
   and hands it to the helper as a new permit field or a sidecar next to the prompt file.
4. **Amend the CLAUDE.md asset rule** to admit `src/kernel/portable/` as a second fragment root. Form: `.mjs` with JSDoc and `checkJs`
   (recommended, the toolchain already checks the assets this way) or TS stripped at build, pending the spike.
5. **Unreadable policy in the helper.** Recommended: refuse, like the endpoint (absence is not evidence). The alternative skips, like status.
6. **Config essentials strictness.** Recommended: outside readers act on configs the validator refuses (approved difference) with the ledger-root
   rule aligned. The alternative refuses anything not fully valid, which needs the validator out of process.
7. **Fold L39** (one session-facts index with the chain's last values) into P2, since both edit `window-session-facts`. Recommended: yes, if P2
   stays under ~500 lines.
