LAND AFTER 1 FIX - MUST-FIX 0 / SHOULD-FIX 1 / NIT 7; 108 ruled items checked (A 31, B 35, C 33, walk 9): 108 applied, 0 missing, 0 applied against a ruling

Reviewer: Opus, effort high, read-only. Tree: `dev/1.4.12` at `ddd09af2` plus the uncommitted 28-file diff (nothing under `plugins/`).

## Findings, most severe first

### 1 - SHOULD-FIX - README: the new pod bullet makes the detach sentence (and two older pod sentences) false
Walk item 8's bullet now says "each window set is a pod: the main one (`primary`) in your checkouts"
(`assets/agent-text/README.md:24-25`, ZH `README.zh-CN.md:20`). R7's new sentence next to it says
"Stopping Wakeflow refuses while any pod is open ... taking one repository out refuses only while a pod holds
its checkout" (`README.md:219-221`, ZH `README.zh-CN.md:164-165`, "任何 pod 打开 ... 某个 pod 含它的检出").
Detach never counts the primary pod: `occupancyPodBlockers` filters `pod.placement !== "primary"`
(`src/capabilities/workspace/maintain-workspace.ts:1109-1121`). The primary pod is always open and holds every
checkout, so with the bullet's definition the sentence says detach can never succeed. Each wording matches its
spec; they contradict only when read together. Two untouched README lines now read the same way:
`README.md:58` "or in a pod on the pod's own branch" and `:115` "While a pod is open, the Controller's host
actions also touch each product repository: a linked checkout for the pod" (ZH `:44`, `:87`).
Fix: "worktree pod" in R7's sentence (EN "while any worktree pod is open ... only while a worktree pod holds its
checkout"; ZH "任何 worktree pod 打开 ... 某个 worktree pod 含它的检出"), and the same word at `README.md:58`/`:115`
and their ZH lines. The Controller twin `workspace-maintenance.md:120-121` ("a repository detach only for a pod
with a checkout of it") carries "worktree" over from its first clause. Leaving it is acceptable (NIT).

### 2 - NIT - `windows-and-pods.md:373-375` (R3 twin) dropped "not a failure to repair"
The old sentence ended "reported: not a failure to repair, the edit respected". The new one keeps only
"reported, not rewritten". It is true (`src/workspace/active-projection/active-projection.ts:904-912`
handwritten → unsafe; marker kept → `stale`, replaced at `:1027-1032`). The verify gate still passes such a
file as `handwritten`, by design (`src/capabilities/observation/decide.ts:1396-1411`). The dropped clause was only
half right anyway: an unsafe page stops every page from refreshing (`src/capabilities/observation/service.ts:1608`).
No fix needed. If you want the hint back: "reported, not rewritten (verify passes it as `handwritten`)".

### 3 - NIT - Controller `SKILL.md:165-167` (C2 twin): plural subject, singular pronoun
"A window's `launchIntent` drift (...) and its `session` model or permission mode are information, not faults:
never set it back, and do not mention it unless they ask." The sentence is true (verifier's
`src/capabilities/observation/service.ts:1382-1411`) and the pinned test matches it. "it" → "them" would cost
2 bytes; the rendered Claude SKILL has 3 to spare.

### 4 - NIT - `desktop-flow.md:191-199` (D6) says the same thing twice in one paragraph
New "...the Controller session's hook record decides landing" sits four lines above the existing "The hook
record still decides landing: ...", which now reads as a repeat. Both are true.

### 5 - NIT - Test `SKILL.md:18,155`: *steps* and *landing* in italics, where the target skill uses backticks
This is forced. The vocabulary test treats every lowercase token in backticks in the Test skill as a schema enum
value (`tests/entrypoints/wakeflow-public-tool-descriptions.test.ts:247-277`), so `steps`/`landing` would fail
it. The words are the same as the spec. Acceptable as is.

### 6 - NIT - ZH README pod bullet changes the list style
`README.zh-CN.md:20` "- **Pod** - 每套窗口..." uses " - "; the sibling bullets use " —— " (`:14`). Spec text.

### 7 - NIT - `review-and-completion.md:488` (R11): "they do not combine" has lost its antecedent
The inserted test-accept clause separates "they" (thenPlan/thenComplete) from its subject. Spec wording.

### 8 - NIT (outside the diff) - "confirmation point 1" lives on in the publish tool description
The heading moved to "The summary and its confirmation" (walk 2 / D3). The tool description still says
"(confirmation point 1)" (`src/capabilities/requirement/contract.ts:30`), pinned at
`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:102`. The handback's "no links or test quotes" is right
for the heading. This term is runtime text, not agent text: register it or leave it.

## Truth checks the brief named (all hold)
- **D3 (Design `SKILL.md:97-100`).** `package.taskPlanReview` with enum `controller|user` is a member of
  `packageInput`, under `publishRequest` with `action: const "publish"`
  (`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json:23-42,182-216`).
  It defaults to `controller` (`src/capabilities/requirement/service.ts:457`) and is part of the requirement
  identity (`decide.ts:631`). The publish tool already previews again after the user's yes
  (`contract.ts:30`), so setting it then is on the ordinary path.
- **R2 (`review-and-completion.md:59`).** A rearm on a callback id goes to `decideCallbackReissue`. It refuses
  `callback-<status>` unless `silent` (`src/capabilities/delivery/service.ts:2040`). The permit carries
  `hostAction` with `transport`, `windowId` and `desktopSessionId` (`service.ts:1349-1362`). "Send the returned
  permit as its `hostAction` says" is true and holds on every host.
- **R3 twin**, **C2 twin**: see findings 2 and 3. **Walk 7 (`SKILL.md:82-84`).** `createRequest` takes `mode: preview|apply` with an optional `planDigest`
  (`wakeflow-demand-publication-request.schema.json:17-41`), so "one `apply`, no `planDigest`" holds.
- **Applied with other words, same meaning:** T2/T7 in the Test skill (italics, finding 5); D4's test now quotes
  the new sentence and keeps `deepEqual` against the schema's three modes
  (`agent-text-live-guidance.test.ts:1611-1622`).
- Also checked against code: T2 of B (`desktop.mjs:702-717,796-801` carry `handle`), T1 of B (`:700-713`),
  C5 (`suggestedTool`, `src/kernel/next-projection.ts:28,265`), and that the Design role may read status
  (`wakeflow-role-tool-access.ts:22-26`), which D2 relies on.

## Nothing else changed
Every hunk maps to a ruled item. The removed sentences are the ones the specs remove: "the decision is the stop",
"(`host-send-return`)" ×2, "as described below", "so the history stays in one place", "not a failure to repair"
(finding 2). Items ruled out are untouched: A S5 (`SKILL.md:59`), A R4 (`review-and-completion.md:72`),
A R5 (`:152`) and B D4 (`desktop-flow.md:111`). `tests/` changes only the seven quoted strings:
claims-and-choices `:105,:118,:128`, cleared-window `:84`, live-guidance `:1059,:1127,:1620`. No assertion was
removed or weakened. `refusals.md:111` matches the generator note at `tooling/codegen/refusal-reference.ts:170`.
The Codex profile has no `windows-stale`/`hostAssets`/"maintenance result" text needing a twin.

## EN / ZH
Agree on R1, pod bullet, R2 ×2, R3, R4, R5 ×2, R6, R7, R8, R11, R12, R9/R10 profile values; finding 1 hits both.
R5's ZH "即算落地" vs EN "accepted on its return": same meaning.

## Budgets (measured on sources; rendered from the handback and checked by arithmetic)
- Controller `SKILL.md`: 220/220 lines, 13,418/13,568 source bytes. Rendered Claude is 16,381/16,384:
  16,291 + 90 source bytes, and none of the SKILL's five placeholders changed. Its words are 2,448/2,450
  (handback figure, not recounted). Codex is 14,207.
- `review-and-completion.md` 490/490 (was 488). Commands: init 45/45, next 45/45 (was 44), status 45/45,
  quick 35, pod 34.
- The one place tightened to make room is the C2 twin. It keeps its meaning: drift explained, model and mode
  not faults, never revert, do not mention.

## Table (grouped by file and verdict to fit the line limit; every id listed)
| File | Ids | Verdict |
|---|---|---|
| A | S1 S2 S3 S4 P1 P2 P3 P4 P5 P6 P7 P8 R1 R3 R6 R7 R8 R9 R10 R11(×2 lines) R12(+generator) R13 R14 E1 E2(×2) E3 E4 | applied as written |
| A | R2 | ruled wording, as written; true (see truth checks) |
| A | S5 R4 R5 | ruled out; untouched |
| B | W1 W2 W3 W4 W5 W6 W7 W8 W9 W10(all 5 places) W11 D1 D2(×2) D3 D5 D6 D7 D8 T1 T2 T3 M1 M2 M3 M4 M5 M6 M7 M8 F1 F2 F3 F4 F5 | applied as written (M4: see finding 1, NIT) |
| B | D4 | ruled out; untouched |
| C | R1 R2(×2) R4 R5(×2) R6 R7 R8 R9 R10 R11 R12 (EN+ZH) | as written; R7 is finding 1 |
| C | R3 (README) | as written; Controller twin worded by the fix pass (finding 2) |
| C | D1 D2(×2) D5 T1 T3 T4 T5(×2) T6(×2, parenthesis after pinned fragment) E1 E2(×2) C1 C3 C4 C5 C6 C7(init, pod, quick) | as written |
| C | D3 | worded from the schema; true; heading renamed (finding 8) |
| C | D4 | as written; test rewritten, schema comparison kept |
| C | T2 T7 | as written; Test skill uses italics (finding 5) |
| C | C2 | as written; Controller twin condensed (finding 3) |
| Walk | 1 (=A R1, once) 2 (=D3) 3 (=T2) 4 (=R5) 5 6 7 8 (quick + both README bullets) 9 | applied; 7 fits the budget |

## Ran / read
Ran (read-only): `git --no-pager diff` (stat, word-diff, `-- plugins` empty), `git show HEAD:` line counts, `wc`,
`grep`/`sed`/`awk`. Read: the brief, the three verified files, both rulings, the handback, every changed paragraph
whole, the code cited. No build, test, `wf verify` or host binary run; rendered word count not recounted.
