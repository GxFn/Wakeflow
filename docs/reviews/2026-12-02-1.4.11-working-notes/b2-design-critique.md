# B2 design critique (adversarial, read-only)
Tree `dev/1.4.11` at `464d750e`, the maintainer's decisions taken as amending the note. [R] = read at `path:line` (`src/`
omitted); [R-host] = the desktop app's tool schemas loaded in this session; [M1] = the capture notes; [I] = inferred.

## BLOCKING

**B1. The chain follows only `/clear`, so the L36 failure returns at the second relaunch.**
- [R] The chain is the bound session plus clear predecessors (note §2.1); `predecessorOf` exists only for a session started
  by `clear` (`application/observation/cleared-session-link.ts:226-235`). A relaunch starts a new `startup` session and
  `replace` overwrites the binding without keeping the old handle (`capabilities/endpoint/service.ts:1398-1427`). Records
  other than session-start are written only for bound sessions (`entrypoints/wakeflow-hook-observer.ts:505-506`), and
  SessionStart carries neither mode nor effort [M1 rows 1, 10, 14].
- Sequence [I]: the L36 row works once (manual + turn, clear, adopt S2, relaunch: S3 starts `default`, `replace`). S3 sits
  idle like S2 did (register L36: "not rare"). Next update: `resume --in-place` refuses a never-conversed session
  (`hosts/claude-code/assets/tmux.mjs:1127-1131`), the judgment relaunches, S3's chain is {S3} with no mode record ->
  "nothing observed" -> configured `auto`. Manual is lost again; a carried effort likewise. No §10 case catches it.
- Smallest correction (also attack 7): at `register`/`replace` write the values the server resolved into the binding's open
  `launch.values` map under two new names (e.g. `sessionPermissionMode`, `sessionEffort`), keep `executionDigest` over the
  configured values only, and when the chain has no observation of a value use the binding's recorded one (still through
  the table). [R] `values` is open, at most 16 names (`contracts/schemas/workspace/window-host-binding.schema.json:84-99`,
  six used); nothing recomputes the digest from stored values (only `capabilities/observation/service.ts:1134` compares);
  helpers and the hook side read only `handle` (`assets/shared/cleared-session-records.mjs:36-37`,
  `entrypoints/wakeflow-hook-workspaces.ts:434`); a 1.4.10 server shows the extra names only in an already-drifted
  `changes`. Add the vector and a live row (two rebuilds, no turn between).

**B2. The effort table (§2.2) is not total, and the reading the note itself uses brings K1 back at the first relaunch
after the 1.4.10 update.**
- [R] Rows 2 and 5 compare with the binding; row 2 needs "the bound session's own first segment". The note counts the
  desktop takeover segment as that (§2.2 end), though the session began with `claude --bg` (`assets/desktop.mjs:703-735`,
  then `:640-650`), whose turn is unrecorded. So "first" means "first segment carrying a value".
- Sequence [I]: registered under 1.4.10 at `high`; config -> `xhigh`; the 1.4.10 update restarts in place with
  `--effort xhigh` (`tmux.mjs:974-998`), records carry no `effort`. After the 1.4.11 rebuild that session's hooks already run
  the new observer (plugin loaded from the checkout); one turn -> Stop `xhigh`. Next restart: the only valued segment has
  F=`xhigh` != binding `high` -> row 2 -> "the user's" -> a later `max` never reaches the window: the failure §0.3 builds
  the rule to avoid. Same via row 5 for any window whose first segment aged out (the long-lived Controller), and on desktop
  if takeover resets effort (S2). Under the other reading ("first by start record") that segment matches no row.
- Smallest correction: replace rows 2 and 5 by one anchor - compare with the binding only for the segment whose
  loads-runtime start is the bound session's own latest such start at or before `registeredAt` (tmux launch, desktop
  takeover; an adopted session has none, which is row 4). Every other chain without L!=F - including one whose valued
  predecessor is missing or aged - is "not the user's". Vectors: valueless earlier segment, aged anchor, `--bg` + takeover.

**B3. The amended mode rule makes every mode that was not the user's sticky, and silent.**
- [R] Decisions: `session` = observed tighter and used; note §4: the Controller names only sources other than
  `configured` and `session`. A window relaunched tighter than configured is never explained.
- [R-host] `set_session_permission_mode`: a switch to a mode that does more "shows the user an approval card", for other
  sessions "the app asks first"; [R] `references/desktop-transport.md:79-85`. Card declined or unanswered, one turn runs ->
  records hold the folder's remembered mode -> every relaunch sets it again (a lower mode, no card): never back to `auto`.
  [I] A host that cannot honour `auto` records its fallback, and the shipped remedy "set `acceptEdits`"
  (`hosts/claude-code/claude-code-agent-text-profile.ts:494-500`) no longer reaches existing windows. A forged `default`
  pins a window the same way.
- [R] Shipped text promises the opposite: "one value ... covers every window", "the next launch intents carry it"
  (`references/workspace-maintenance.md:129-137`); README Q4, pinned by `tests/artifacts/agent-text-live-guidance.test.ts:538-561`
  (RC-14: the pin keeps passing while its rule stops being true).
- Smallest correction: keep the rule; at relaunch name every value whose `used != configured`, whatever the source, with
  one sentence on the way back (change it in that window; one turn makes it count); rewrite those passages and the pin;
  register the stickiness beside the owner's loosened-config cost.

## SHOULD-FIX

- **S1.** "The tighter of the two cannot end looser than the user had" (decision 1(b); plan §8 "偏向紧的一侧") is false: the
  observation can predate a tightening. Turns in a cleared successor before adoption are never recorded ([R] observer
  `:505-506`, `entrypoints/wakeflow-hook-workspaces.ts:420-439`); idle changes are invisible [M1]. Sequence: S1 `auto` on
  record, `/clear`, Shift+Tab to manual, work in S2, adoption, relaunch -> `auto`. Add it to §8 and the register.
- **S2.** Desktop effort rests on unmeasured facts (plan critique S5 not done). [R] takeover is `claude --desktop --resume`
  with no flags (`assets/desktop.mjs:640-650`); a flagless resume resets effort to the model default [M1 rows 14-16]. If
  takeover does too, a Controller with 1.4.10 text (sets only the mode; §9 covers only the mode) gives F = host default !=
  binding -> "the user's". [R-host] `set_session_effort` on a session the Controller did not start: "the app asks the
  user ... make those changes only when the user asked" - one more gate per window per relaunch, and on first launch it
  repeats `--effort`. Measure takeover first (user present, minutes); emit the step only when `used` differs from the launch
  flag; until measured, desktop effort stays `configured` with an X entry.
- **S3.** The unknown-event tolerance is not general for the helpers: they pick files by the substring `-${event}-` and never
  check `record.event` [R `assets/shared/hook-records.mjs:39,63-67`], so a future `subagent-stop` (a real host event) reads
  as `stop` in every published helper. Note §1's "助手不受影响" holds for `post-model-switch` only. Write the naming rule
  (no new name contains a known event as a hyphen-delimited run) or check `event` at the next helper rebuild.
- **S4.** Text (RC-15/16). Missing from §4: `references/desktop-transport.md:79-85` ("you set `auto` again right after
  registration"), README `:41` (pinned at `agent-text-live-guidance.test.ts:943`), `workspace-maintenance.md:129-137`, README
  Q4. `windows-and-pods.md:130-133` is shared text without a placeholder, rendered for Codex where `launchValues` is null:
  word it host-neutrally or move it into a profile value.
- **S5.** Forged records (attack 6). [R] The guard skips Bash (`entrypoints/wakeflow-hook-write-guard.ts:30-32`), bound
  session ids sit in the bindings, record ids are derivable (`kernel/hook-observations.ts:517-532`). Worst case: one window
  writes in-segment Stop records at `max` for every bound session; every silent in-place restart and every relaunch then
  runs at `max` for 30 days, re-confirmed by each real Stop. B3's sentence exposes relaunches; register the in-place case.
- **S6.** Tests and live rows (attack 8). Missing: B1, B2 and S1 vectors; declined card / host fallback with the sentence;
  a helper name collision (S3). tmux row ④ (hand-edited `--effort low` before register) exercises row 2 only; row 1, the
  user's in-session change, cannot be produced on tmux under the no-`/effort` rule: desktop-only, tmux unverified.

## MINOR

- M1. Every record of every event now renders `"effort": null` (`kernel/hook-observations.ts:89-93,636-638`); say so in §1.
- M2. `valuesOf`: "model unchanged" only if the model is not taken along the chain (SessionStart `clear` omits it [M1 row 10]); the status switch is not needed by the launch path: a cut candidate.
- M3. `renderLaunchValues` and `resolveLaunchValues` overlap: one renderer with an optional observed input. M4. Desktop
  configured `bypassPermissions` with observed `auto` fits both `session` and `transport`: fix precedence.
- M5. A turn cut by Escape writes no Stop [I]; `compact` is rightly no boundary (`application/observation/window-session-facts.ts:96-106`).
- M6. On tmux the status line is the closest effort carrier [M1 rows 2, 5, 15]; rejecting it now is right (new writer =
  new event); register it for 1.4.12. M7. `tmux.mjs:964-966` stays wrong until a helper rebuild: register.

## Attack 7, compared

Without a shape a 1.4.10 reader chokes on: (a) the binding's open `values` map at register/replace (B1); (b) new optional
SessionStart keys from the parent's argv (`ps -o args= -p <ppid>`, as `tmux.mjs:1264-1279` already does) - the exact start
value of every segment, incl. hand resumes and desktop app restarts, for one spawn per SessionStart [I]. The helper
observation directory (nudge precedent, `assets/shared/observation-files.mjs:123-135`, read by name filter
`kernel/helper-observation-file.ts:112,140`) is tolerated too but needs a helper rebuild and a 30-day mark (RC-09). (a) is
smaller and certain for relaunch, the only path where the mode matters; it misses in-place restarts, so effort keeps the
anchored segment rule. (a)+(b) could replace the segment walk in 1.4.12; pull only (a) into 1.4.11.

## Checklist

- RC-01 yes for 1.4.10: unknown keys skipped, id unaffected (`kernel/hook-observations.ts:584-596,517-532`); 1.4.9 refuses
  (plan §8); nothing persisted changes shape; B1's fix stays in an open map. RC-02 yes server-side (unknown events
  uncounted, pruned by age; today `:1093-1100,1209-1222,700-703`); helpers: S3.
- RC-04 partly: requests unchanged, tmux arguments self-contained; desktop old text sets `auto` and skips effort (S2); the
  "read a reference again" rule (`claude-code-agent-text-profile.ts:247`) misses a skill body already in context [I].
- RC-05 no for the mode by design (echo and fallback are carried: B3); effort: B2, S2. RC-08 tmux yes
  (`tmux.mjs:1354-1359,974-998`; `--effort` at resume beats the default [M1]); desktop not checked (S2).
- RC-09 yes: helpers take `execution.arguments`, ignore unknown inspect members (`tmux.mjs:306-326`, `desktop.mjs:267-286`).
  RC-13 no until B1, B3. RC-14 five pins change; the Q4 pin guards a broken rule (B3). RC-15, RC-16: S4, B3.

## What is right

- A new event kind degrades a 1.4.10 status, fails verify and is never pruned by 1.4.10 (`kernel/hook-observation-directory.ts:21-24`,
  `application/observation/workspace-observation.ts:1320`, `capabilities/observation/decide.ts:797-799`,
  `kernel/hook-observations.ts:700-703`): tolerance now, record in 1.4.12 is right; the `effort` key is safe for 1.4.10.
- The K1 reading of the binding is correct (`capabilities/endpoint/service.ts:935-957,1381-1411,1484-1487`;
  `references/windows-and-pods.md:207`). No helper change is needed: launch, resume, in-place and undo-clear all use
  `execution.arguments` (`tmux.mjs:1093,1145-1157,1213,1354-1359`), flags go as argv entries (`:876-879`).
- A forged mode cannot loosen past the configuration; the model is not carried; `launchValues` only in inspect (result
  schemas are outside `tools/list`); limit ④ matches [R-host] `get_session`; status's `session` change triggers no action
  (`references/desktop-flow.md:105-111`, `windows-and-pods.md:201-207`) and `attention` is untouched (`window-session-facts.ts:147-162`).
- Size: 1,000-1,150 is about right; B1 adds ~90 with tests, cutting M2's status switch and S2's step saves ~150: ~900-1,000.
