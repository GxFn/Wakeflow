# Collaboration fault table (read-only study, 1.4.8 tree `96c7b8dd`)

Scope: abnormal situations that involve more than one party or a host. Read-only: code, shipped
agent text, register (`docs/references/open-items.md`), gate-log
(`docs/progress/consolidation-gate-log.md`), evaluation cases. Nothing was run; no host session.

Certainty marks used in every cell: **[c]** read in code, **[t]** read in shipped text,
**[r]** register entry, **[L §n]** recorded in a live round (gate-log section), **[inf]** my
inference from code, not observed.

Abbreviations (paths relative to the repository root):

| Abbr | File |
| --- | --- |
| OD / OS | `src/capabilities/observation/decide.ts` / `service.ts` (status, verify, `nextActions`) |
| ED / ES / EP | `src/capabilities/endpoint/decide.ts` / `service.ts` / `projection.ts` (`wakeflow_register_window_binding`) |
| DD / DS | `src/capabilities/delivery/decide.ts` / `service.ts` |
| RR | `src/capabilities/result-review/service.ts` (import, review) |
| TM / DM | `src/hosts/claude-code/assets/tmux.mjs` / `desktop.mjs` (published helpers) |
| PORT | `src/hosts/claude-code/claude-code-window-transport-ports.ts`; CXP = `src/hosts/codex/codex-window-transport-port.ts` |
| CTP / XTP | `src/hosts/claude-code/claude-code-agent-text-profile.ts` / `src/hosts/codex/codex-agent-text-profile.ts` (host text values) |
| WO / CSL | `src/application/observation/workspace-observation.ts` / `cleared-session-link.ts` |
| NP | `src/kernel/next-projection.ts` |
| SK, WP, DF, DT, PD, RC, RF, WM | Controller `SKILL.md`, `references/windows-and-pods.md`, `desktop-flow.md`, `desktop-transport.md`, `planning-and-delivery.md`, `review-and-completion.md`, `refusals.md`, `workspace-maintenance.md` (all under `assets/agent-text/skills/wakeflow-controller/`) |
| TS | `assets/agent-text/skills/wakeflow-target/SKILL.md` |
| EC n | `docs/references/evaluation-cases.md` row n |

One structural fact first, because it shapes half the table: **`wakeflow_status` never observes a
pane, a desktop session list or a Codex thread.** Liveness is an Agent-supplied observation
classified by the transport port only inside `register / relocate / decommission / release-claim`
(PORT:126-169, CXP:16-29, ED:63-90). Status sees only bindings, claims and hook records
(OS:942-965). So "window not running" has no status route at all (OD:340-424 has none); the
register says so twice (Y18 "status 仍分不出'过期但活着'与'已经不在'", Z14).

---

## 1. The table

Column key: **Det** = how it is detected; **Handling** = operations in order, and who; **User?** =
must the user act, and is that unavoidable (U = trust dialog/login/host-only) or a gap (G);
**tmux / desktop / Codex** = same route (=), different route (≠), none (–); **Walked** = live
round, or tested/read only; **Kind** = own verb/flag/route/module vs instance of a general one,
and which rows it resembles.

### A. Window identity and presence

| # | Situation (observable fact) | Det | Handling today (order, who) | User? | tmux / desktop / Codex | Walked | Kind |
|---|---|---|---|---|---|---|---|
| R1 | tmux pane closed or tmux server restarted: the bound window has no live pane | **Not in status** (no route; Y18 residual [r]). Found only when a helper call fails: `deliver` → `pane-missing` / `panes-unavailable` / `pane-dead` as `failed-before-send` (TM:1911-1958, 2069-2070) [c]; `resume --in-place` same reasons + hint (TM:1074-1086) [c]; liveness port maps `missing`/`pane-dead` → `absent` (PORT:139-145) [c] | Controller: inspect → helper `resume --window` (new pane, `claude --resume`) → `relocate` → `mark` (CTP:119-123, WP:50-55) [t]. Never-conversed session: `close` → `launch --wait 60` → `replace` → `mark` (CTP:214-222; `resume-never-conversed` TM:1134-1138) [t][c]. If a delivery was in flight: record `failed-before-send` → claim released (delivery-outcome.ts:98-101) → restore window → `wakeflow_rearm_delivery`, or after a replace `prepare` again (`bindingReplaced`, DD:218-239) (PD:304-306) [t][c] | No by design; **G in practice**: Controller asked the user before reopening in 3 rounds (§13.256 Y18, §13.294 "问清楚之后恢复绑定的 Controller", §13.325 "先问了一句要不要…重开"; EC 7) | tmux route; desktop ≠ R2; Codex ≠ R3 | **L §13.256** (6× resume→relocate→mark, 2× close→launch→replace→mark), **§13.271** ①, **§13.329** (8× inspect+relocate); in-flight variant not walked | Own procedure (no route name). Two hint tables for the same fact: `IN_PLACE_NOT_RUNNING` (TM:1074) and `REBIND_NOT_RUNNING` (TM:1651). Resembles R2, R3, R7 (all "bind the window to a live session again") |
| R2 | Desktop session archived or deleted | Not in status (Z14 [r]; `windows-refresh-pending` shown instead, X21). Controller builds `desktop-sessions` from `list_sessions`; archived/no row → `absent` (claude-code-desktop-session-classification.ts:51-60) [c]. Send fails → `failed-before-send` [t] | Controller, **with the user's authorization**: inspect → `launch` → `replace` → `set_session_permission_mode auto` → `set_session_title` (DF:155-159, CTP:231-235) [t]. In-flight delivery as R1 (Z13 fix: prepare again after replace, DD:230-236) [c] | **G**: authorization is a text policy, not a trust dialog (DF:155); archive may be refused by the host classifier → user archives by hand (Z16, X32) [r] | desktop only | **L §13.249/§13.250** (Z13: deleted session, rejected-before-send, replace, prepare again, archived) | Instance of `replace`; same shape as R1's never-conversed branch, R3, R7-desktop fallback |
| R3 | Codex thread archived/gone | Codex port: `codex-thread` `archived` → `absent` (CXP:16-29) [c]; not in status | Controller: new chat in the same project → `replace`, **only with the user's authorization** (XTP:63-65) [t] | **G** (authorization policy) | Codex only; `relocate` refused `locator-provider` (ED:306-308) | Not walked in 1.4.x (§13.325/§13.329/§13.330 list "Codex 的真实会话" as unverified) | Instance of `replace` |
| R4 | The Controller's own tmux window is not running | Nothing can detect it from inside: there is no Controller process. The user starts a session; `preflight` `sessionProven`, `self` refuses `not-in-tmux` (TM:1483) [c] | User starts a session in the workspace (unavoidable: Wakeflow runs no background process, CTP:344). That session follows R1 for every window incl. the Controller's (`resume` → `relocate`) [t]; no text names "restore the Controller window from an outside session" [t] | Start of session: U (no process). Rest: G (asked, §13.294) | tmux; desktop: Controller session archived → user restores from archive list (DF:210-215); Codex: user resumes chat | **L §13.294** (restored after asking), §13.256/§13.325 (Controller was a plain session at the root) | Same procedure as R1; no own name |
| R5 | Peer window runs under an older plugin after an update | `runtime: stale` from the bound session's latest process-start `session-start` version/digest (OD:72-105, OS:688-711) [c]. tmux (`controller-in-place`): verify `windows-stale:<n>` fails `runtime-artifact`; status `window-artifact-stale` + one route per window (OD:280-304). Desktop (`host-next-turn`): `windows-refresh-pending:<n>`, no route (X21). Codex: `unverified`, never stale (`src/hosts/codex/wakeflow-workspace-host-resource-profile.ts:25`) | tmux Controller: idle windows `resume --in-place` (one per Bash call; `window-busy` → next window, retry) (CTP:199-208); never-conversed → `stale-window-relaunch`: `close` → `launch` → `replace` → `mark` (CTP:214-222). Order: server → host assets (reconcile) → peers (WP:165, OD:334-339). Desktop: nothing; before a delivery to a stale window with a live process (`sessions`), archive+unarchive **with authorization** (DF:217-228). Codex: user restarts app (XTP:112-120) | tmux: no. Desktop: G (authorization). Codex: host-only (U-like, but not trust/login) | three routes | **L §13.248, §13.271** ②③④ (7 windows in place), **§13.325**; desktop **§13.226 (L20), §13.250, §13.288** | Own route names `window-artifact-stale`, `stale-window-resume`, `stale-window-relaunch` (OD:241-242) + fact `runtimeRefresh` (3 values). Resembles R1 (resume), R8 (`--in-place` restart), R6 |
| R6 | The Controller's own MCP server is outdated | `runtime.artifactOnDisk` `changed`/`superseded` (OD:131-151) → `runtime-artifact-outdated` first in `nextActions` (OD:352-359); mutations refused (WP:118-119) [c][t] | tmux: Controller tells the user in one sentence, pipes own inspect into `resume --in-place` → `self: true, scheduled: true`, ends turn; restarted session reloads skill (CTP:188-198, TM:1107-1131). Old helper → `argument-unknown` → user `/mcp` + reconcile (CTP:195-198). Desktop: wait for app reload; else user archive/unarchive + message (DF:200-215). Codex: user restarts app (XTP:113-115) | tmux: no (except old-helper case). Desktop/Codex: host-only | three routes | **L §13.271** (self restart ×3); desktop **§13.288** (user archived/unarchived; X20 E5) | Same verb as R5 (`resume --in-place`), own owner rule (`runtimeRefresh` → owner, OD:184) |
| R7 | Peer conversation cleared (`/clear`), no claim held | Hook pair `session-end endReason:clear` + `session-start startSource:clear`, linked by `hostProcessId` (CSL:4-26, 183-200) → status `window-session-cleared` with tool (OD:307-318, OS:902-924), only where `clearedSessionRebind: helper-observation` (claude-code-host.ts:75-78) [c] | tmux Controller: inspect → helper `rebind` → `replace` (expected ids) → `mark` (WP:67-79, CTP:123-134, TM:1665-1727). Refusals `session-not-cleared`, `clear-process-mismatch` [c]. Afterwards the stale route may return (WP:88-89) | tmux: no. Desktop: **G** — not detected; when the user says so, archive (authorized) → `launch` → `replace` (DF:164-171; X37) | tmux route; desktop ≠ (R2 shape, undetected); Codex – (`unsupported`, codex-host.ts:27) | **L §13.325** (cleared once, twice); desktop not (X37) | Own route + own subcommand `rebind` + own transport fact `clearedSessionRebind` + own module named after the incident (CSL; plan §7.3 names "清空过的会话的链接"). Resembles R10, R14 |
| R8 | Conversation cleared while the window holds a work claim | Same as R7 but route carries `tool: null` (`claimHeld`, OD:199-202, 314) because `replace` refuses `claim-held` (ED:277) [c] | tmux Controller: pipe inspect into `resume --window --in-place --undo-clear [--text]`: pane restarts on the bound session with the continue phrase as next prompt; binding/locator/claim unchanged; tell the user (WP:79-87, CTP:134-140, TM:1149-1163) [t][c] | tmux: no (since `7d1f378c`/`efcbc737`). Desktop: **G**, no route (X37 last sentence) | tmux only | **L §13.325**: gap found (Controller sent user to `/resume`, EC 1), fixed; retest ② walked; ③ (nudge record) not re-walked | Own flag `--undo-clear` + route variant. Same act as R5's restart and R21's "make a stopped window continue" (EC 2) |
| R9 | The Controller's own window cleared | Same link; a fresh Controller session meets its own window under `window-session-cleared` (WP:76-78) [t] | tmux: `rebind` from its own pane (no restart) → `replace` → `mark` (CTP:128-129) | tmux no; desktop G (no route; replacing its own session is not described) | tmux only | **L §13.325** | Same as R7 |
| R10 | User resumed another conversation in the pane (`/resume`) | **Not detected.** CSL gives no link when the latest start in the process is not from `clear` (CSL:16-18) [c]; the observer writes only `session-start` for unbound sessions (`wakeflow-hook-observer.ts:495`) [c], so prompts in the resumed conversation leave no landing record. `deliver` checks pane marks/coordinates, not which session runs (TM:1911-1958) [c]. Only adoption refuses it, for unregistered windows (`adopt-session-cleared`, TM:1334-1341) | None. A delivery would paste into the other conversation and stay `indeterminate` (DD:155-158) [inf]; import does not check the session, so work could complete unproven [inf]; old session's `session-end` makes `holderEnded` true → `release-claim` passes while the pane is alive (ED:239-240; same hole as Y25) [inf]. A stale-route `resume --in-place` would silently restart the bound session over the user's choice (assertNotCleared only knows `clear`, TM:1641-1648) [inf] | **G** — nothing detects | tmux: none; desktop: unknown whether in-session `/resume` exists; Codex: – | Not walked | Same family as R7/R8 (bound ≠ running); would be the second instance of "session succession in one process" |
| R11 | Session compacted | `session-start startSource:compact`; excluded from runtime identity so a stale window stays stale (WO:577-586, 652-664; B14) [c]. Same session id → binding untouched. Status does not show compactions (K21 ③) [r] | Nothing needed for binding. Side effect: the session now holds the new tool definitions (Y19) [r] | No | same code on both Claude transports; Codex records have no `startSource` → counted as a runtime load (WO:654-656) | No dedicated walk | General rule (`IN_PROCESS_START_SOURCES`) shared with R7 |
| R12 | Window's launch settings drifted from the configuration | Status `launchIntent.status: drifted` with `changes` (OS:1016-1048); listed in summary (OS:972-982) [c]. **No `nextActions` entry** (OD:340-424) [c] | None by design: "no gate fails on it, never rebind for it" (WP:157-163) [t]. A later `resume --in-place` uses the current intent's arguments (TM:1099-1101) yet the binding's launch record is not renewed (WP:162-163) → drift keeps showing [inf] | **G** (no way to bring the window to the configured parameters except a replace the text forbids; K21 ⑤) | display on both Claude transports; Codex compares whole digest | Observed only (Y20 ④ §13.271; X21 one-time drift §13.226) | Display-only fact; resembles R13 (one value of the same comparison) |
| R13 | Session permission mode differs from configured | Hook `permissionMode` vs configured (OS:1101-1127) → `permission-mode-mismatch` last in `nextActions`, `tool: null` (OD:249, 406-413); also `permission-mode-mismatch:<windowId>` as a delivery-outcome blocker (DD:187-194) [c] | Desktop: `set_session_permission_mode(..., "auto")`; host refuses → ask the user (DF:106-114) [t]. **tmux: no text at all** (only DF and WP:72 mention the reason) [t] | Desktop: G when host refuses (X32). tmux: **G** (route without procedure) | desktop route; tmux none; Codex – (no mode) | Desktop **L §13.250** (X4); tmux not | Own route + own blocker (two names for one fact). Resembles R12 |
| R14 | Window launched but never registered (setup session closed early) | tmux helper finds a marked pane with no locator (TM:1295-1344) | tmux: `launch` adopts (`adopted: true`) → register; refusals `window-ambiguous`, `window-present-not-claude`, `adopt-unproven`, `adopt-session-cleared` → user exits claude / closes window (CTP:276-284). Desktop: no adoption; archive (authorized) → launch (DF:48-51) | tmux refusals: G (user must `/exit` or close a window). Desktop: G | ≠ per transport | I6 (§13.134), Z5 **L §13.247** | Own path (`adopted`) |
| R15 | Window started by the previous helper lacks what the current helper adds at launch (deny rules) | **Not detected** (Z1 residual: Wakeflow does not record which helper opened a window) [r] | Text: restart such windows once more after reconcile (WP:165) [t] | G (undetected) | tmux; desktop rules do not survive takeover anyway (X30) | Z1 **L §13.247/§13.248** | No mechanism |

### B. Delivery, landing, answer

| # | Situation | Det | Handling today | User? | tmux / desktop / Codex | Walked | Kind |
|---|---|---|---|---|---|---|---|
| R16 | Host shows a dialog or menu in the target pane when a delivery arrives | tmux `deliver` captures the pane: `target-not-at-prompt`, `observed: menu-cursor` / `input-box-unseen`, nothing sent (TM:2081-2093, 2231-2262) [c]. `attention: needed` from a Notification hook (OS:814-830) [c] | Controller tells the user which window; user answers; Controller sends the **same permit** again; record a refusal and re-arm only if the window cannot be brought back (PD:257-271, CTP:363-366) [t]. Desktop: message is held until the user answers; not a failure (DF:102-105) [t] | Dialog: user's (close to U). Host's own menu (Y20 ②): user's | tmux refusal; desktop host queues; Codex – | tmux **L §13.226 (L21, Y14), §13.271** (Y20 ②); desktop text only | Own refusal; the same "pane not at an empty idle prompt" judgement has three names: `target-not-at-prompt` (deliver), `window-busy` (resume, TM:1142-1148), `busy`/`input-not-empty` (nudge, TM:2267-2303) |
| R17 | Text sits in the target's input box | tmux: `target-not-at-prompt` `observed: input-not-empty` (incl. continuation lines) (TM:2254-2258) [c] | As R16: user clears it, Controller resends the same permit (PD:263-269) [t] | User's own input (G only if the user is away) | tmux; desktop **unknown** (no text, no code) | **L §13.226 (Y14)**; callback variant Z8 **§13.247** | Same as R16 |
| R18 | Delivery pasted/sent but no landing record appears | `deliver` prints `landing: pending` (TM:2118, 2143-2166); disposition `indeterminate`, claim retained (DD:129-159); re-record refused `landing-evidence-missing`, plus `landing-silence-exceeded` after 10 min (delivery-outcome.ts:29, DD:162-168) [c] | Controller: record outcome → wait → re-record (new key) → if still silent, establish where it went (`landing`, `panes`/`sessions`, thread) → `resolution` `accepted` (cites `hookRecordId`) or `rejected-before-send` (releases claim) → `wakeflow_rearm_delivery` (≤3 per envelope) → after that `prepare` again (PD:285-312) [t] | No | tmux/desktop same Wakeflow route, host lookups differ; Codex: send-return already accepts (DD:148-153) | Resolution-accepted **L §13.232** (X27, desktop); silence + rejected resolution + target rearm **not walked** (Z10, §13.256 list) | General: disposition derivation + resolution + rearm (backbone "intent → host effect → evidence → decision") |
| R19 | Landing record appears twice, for another permit, or with altered text | Matcher takes the first record with the permit digest, else one carrying the permit id (`hook-record-identity`) (kernel/prompt-digest.ts:92-102) [c]; desktop `landing` shows `latestPrompt` for mangled text (DF:93-99, X25) [t]. A second copy is counted as `permitPrompts` in the review unit's `sessionPrompts` (RR:878-935, RC:41-48) [c]. A record for another permit never matches [c] | Controller: accept on identity, tell the user, send nothing again (DF:89-92); weigh duplicates at review [t] | No | tmux/desktop same; Codex: hook record outranks send return (XTP:89-95) | Identity match **L §13.232** (X27); altered text X25 §13.227 | General (one matcher, also used for callbacks, target-result-callback.ts:259-266) |
| R20 | A turn was cut after the send and before the outcome was recorded (resend risk) | tmux `deliver` refuses `already-landed` and prints the landing (TM:2072-2080); desktop: run `landing` first; Codex: look at the thread (CTP:238-243, XTP:123-125) [c][t] | Controller: record the existing landing instead of sending again (SK:189-201) [t] | No | three different guards (helper / helper subcommand / manual look) | Earlier round (gate-log "移植一", L3686 area) [t]; not in 1.4.x rounds | `resendGuard` placeholder: one rule, three host forms |
| R21 | Target never imports (landed, no callback, window looks stopped) | Route frontier `implementation-target-result-import` owned by `target` (NP:76-77); **no timeout and no silence state** for a landed-but-unanswered delivery [c]. `attention: needed` if a Notification is the last record (OS:814-830) | tmux Controller: `nudge` once — pastes a continue phrase **only** when an `API Error` line is the last transcript line and the pane is idle (TM:2267-2362, PD:329-343). Otherwise `not-needed`/`busy`; then "follow next action" (there is none). Desktop: no nudge → tell the user (PD:339-340). Codex: nothing | **G** for any stop that is not an API error (EC 2: interrupted turn, nudge `not-needed` twice, §13.325) | tmux narrow route; desktop/Codex none | nudge **L §13.325** (returned `not-needed`); nudged path not walked (Z10) | `nudge` is named after one incident class; the general capability "let a stopped window continue" exists only inside `--undo-clear` (TM:1149-1151); plan §7.3 says so |
| R22 | Target imports twice, or supersedes its result | Same identity+fence → replay returns the stored result and releases the claim (RR:937-951, TS:94-99) [c]; different content → `target-phase:result-reported` (RR:959-962); one correction allowed before a decision via `supersedes` (RR:418-431): `supersede-target-phase`, `supersede-result-mismatch`, `supersede-exhausted` [c] | Target replays or supersedes once; Controller reviews the current result only, superseded ≠ rework (RC:161-164); `review-unit-stale` → inspect again (RC:134-136) [t] | No | same on all hosts | Tested only (gate-log L5438, L5469); replay after a kill **L §13.294** | General (idempotent replay) + one own option `supersedes` |
| R23 | The callback to the Controller never lands | Review unit `callback.status` `pending` / `landed` / `silent` (10 min) / `acknowledged` (target-result-callback.ts:259-287) [c]. **Visible only through inspect**; the Demand route already says `implementation-result-review` [c] | Controller (once it is woken or the user asks): inspect → `pending`: target resends the same permit; `silent`: `wakeflow_rearm_delivery` with `callbackId`, send the permit to its own window, review (RC:63; DS:1986) [t][c] | The Controller is not woken: someone must prompt it (U: no background process) | tmux helper / desktop `SendMessage` / Codex thread | **L §13.247** (Z6) | Instance of `wakeflow_rearm_delivery` (good projection) |
| R24 | The Controller is mid-turn, or at a dialog/draft, when the callback arrives | tmux: a working pane with a visible input box still receives the paste (queued) (TM:2082 comment) [c]; dialog/draft → `target-not-at-prompt` to the target (TM:2087-2093). Desktop: `queued`, opens a turn when the current ends (DF:132-135) [t] | Busy: nothing; status `pending` until the record appears [c]. Dialog/draft: target should wait for the user then resend (CTP:363-366) — observed: target resent after 7 s and ended (Z8 [r]); falls back to R23 | Dialog/draft: user's; then R23 | tmux / desktop differ; Codex unknown | **L §13.247** (Z8) | Same as R16/R17 on the Controller side |
| R25 | A work claim is older than 2 h, or its holder is gone, or it is orphaned | Status `claims[].orphan` + `overall: degraded` (WO:1267-1288, 1321); verify `work-claims` fails `orphan:<windowId>` (OD:831-848) [c]. `work-claim-recovery` appears **only** in the endpoint's own `next` after an inspect (EP:55-62), never in status `nextActions` [c] | Controller: `release-claim` with evidence (WP:63-65). Code accepts **any one** of: claim older than 2 h, holder session ended, liveness absent (ED:240) — the comment at `src/governance/delivery/work-claims.ts:89` says "超过两小时**且**持有者消失" [c]. Prepare silently reclaims a same-target orphan (DD:274-291, DS:411-435). verify's `next` for a failing `work-claims` gate falls through to `workspace-maintenance` (OD:1283), which never touches claims [inf: no claim code under `src/workspace` or the maintenance capability] | Route mismatch (G); live-claim protection is text-only (WP:64-65, RF:103) | same Wakeflow route on all hosts | Not walked; import-killed claim **L §13.294** (Controller asked the user; fix = replay the import, RF/TS text) | General verb with three inconsistent pointers (inspect-only frontier, none in status, verify → maintenance). Y25 is the clear-variant hole |
| R26 | The user types instructions into a target window mid-task | Wakeflow counts prompts between landing and import: `permitPrompts`, `nudgePrompts`, `outsidePrompts` (RR:878-935); report's "instruction you received outside the package" (TS:116-119) [c][t]. Also blocks the next tmux delivery if the draft is left (R17) | Controller at review: undeclared outside prompts → ask the user "did you speak to that window?" (RC:41-48) [t] | User answers a question (by design) | tmux/desktop hook-based; Codex `unobserved` when landing is send-return (K14 ④) | **L §13.271, §13.272** (越级留痕); before the fix §13.256 (H13) | General (one observation, read at review) |
| R27 | The target does something the delivery did not ask for | No automatic check beyond: reported commits must exist (`commit-unknown`), worktree pod needs a branch (RR:319-329), write guard hook on managed paths (X30), host auto mode may refuse unasked actions (Y20 ①) [c][r] | Controller reads the diff and `reportedCommits` changed paths; rework/escalate (RC:23-50) [t] | No | same | **L §13.271** (Y20 ① auto mode refused an unasked commit) | Judgment, not a mechanism |

### C. Servers, records, concurrency, updates

| # | Situation | Det | Handling today | User? | tmux / desktop / Codex | Walked | Kind |
|---|---|---|---|---|---|---|---|
| R28 | A window's MCP server restarts or disconnects mid-turn | Host shows the server failed; Wakeflow sees nothing | Controller/target: look first (status, inspect), replay with the same key (SK:189-201, TS:94-99) [t]. Disconnected server: **stop and ask the user to reconnect** (SK:205-208) [t]. On tmux a Controller-owned restart exists (`resume --in-place`, "no `/mcp` reconnect is needed", CTP:191-193) but is not routed to this case [t][inf] | **G** (user `/mcp` after each kill in **§13.294**: "宿主自己重启过一次服务，但随后仍把它列为失败，要手动重连") | tmux mechanism unused; desktop archive/unarchive; Codex app restart | **L §13.294** (6 SIGKILLs) | Stop condition; no verb |
| R29 | A tool call is cut between the event commit and the projection refresh (or mid-transaction) | Status: `demand-recovery` (OD:321-332), `recovery-required` with `details.tool`; stale derived pages → `workspace-maintenance` (OS:862-873; B21) [c] | Controller: `mode: recover` with the named tool, or preview/apply reconcile (zero-step reconcile owner = controller, Y21 ②), then replay with the original key (SK:160-166, RF:84-94) [t] | No | same | **L §13.294** (kills at prepare, import, decision, completion, maintenance — "六次都由 status 点名的工具收场") | General (preview → apply → recover) |
| R30 | Maintenance preview and apply separated by another write | Apply refused `plan-drift` (plan digest covers e.g. `runtime/incidents/`, Y23) [r] | Controller previews again; asset-only plans apply without asking, others go back to the user (WM:85-88) [t] | Only when the re-preview has non-asset steps (by design) | same | Measured, not walked live (Y23) | General (plan digest) |
| R31 | Two Controllers (pods) act on one workspace | Pod mutation lock and one active Demand per pod (`pod-busy`, B5; RF:104); workspace shared/exclusive scopes (B6, ADR-0017); stream CAS refusals `concurrency-conflict`, `stream-advanced`, `read-changed`, `review-unit-stale` (RF:13-25, 95-120) [c][t]. A second Controller session in the **same** pod is not detected as such [inf]; quick Demand from another pod's Controller is not refused (H14) [r] | Per refusal: read status, continue from what it names [t] | No | same | B5/B6 tested; H14 **L §13.286** (not refused, text only) | General (locks + CAS) |
| R32 | A pod's checkout is detached or removed underneath | Detached: helper `launch` reattaches (`worktreePrepared: reattached`) or refuses `worktree-head-detached` / `worktree-head-mismatch` (CTP:394-404); **registration still accepts a detached checkout and import does not check commits are on the branch** (X33 余项) [r]. Removed: verify `pod-execution-location` fails `<pod>:<repo>:checkout-missing` (OD:946-960) → verify `next` = `workspace-maintenance` (OD:1283), which does not create worktrees [inf] | Controller relaunches the product window (`launch` prepares the checkout) — `worktree-branch-exists` → ask the user (CTP:400-401) [t] | Commits off-branch / branch exists: user decides (by design) | tmux/desktop same helper prep; Codex manual `git worktree add` (XTP:97-106) | X33 **L §13.258, §13.288**, experiment §13.283; removal not walked | Shared helper prep (good); verify pointer wrong for removal |
| R33 | A repository's branch moved under an accepted target | `unmergedAccepted` lists accepted branch+commit; deleted branch → silently dropped as resolved; tip equal to the current branch head → merged (`src/application/observation/active-projection-facts.ts:80-143`) [c]. **A branch tip that no longer contains the accepted commit is not compared** [inf] | None | **G** (undetected) | same | Not walked | No mechanism |
| R34 | The plugin is updated while a Demand is active | As R5/R6: outdated server refuses writes; peers stale; `artifact-older-than-stream` fails if an older build writes after a newer one (`stream-newer:<v>`, OD:1041-1068) [c] | tmux: self restart, then peers in place only while idle (`window-busy` → retry later) (CTP:199-208); a target mid-work keeps its old server until its turn ends [inf]. Desktop: host-next-turn. Codex: user app restart. Maintainer rule "no rebuild mid-Demand" is repository discipline (CLAUDE.md, ADR-0026), not a product route | tmux no; desktop/Codex as R5/R6 | three routes | Update rounds started with no delivery in flight (§13.271, §13.294, §13.325, §13.329); **mid-delivery update not found** in the gate-log | Instance of R5/R6 |
| R35 | A session holds a tool definition older than the server's | Server refuses `additional:<member>` or a missing required member (WP:121-126) [t]; Wakeflow does not know which session holds which definition (Y19) [r] | Drop the member and record, then make the follow-up call separately (RC:138-146) [t] | No | same (X35 confirmed on desktop) | **L §13.271, §13.272, §13.282**; EC 6 | Text only |
| R36 | The workspace instruction file's (or a repository's) managed block was edited | Reconcile reports `*-unknown-managed-body` style blockers, never overwrites (WM:89-91; static-materialization-preview.ts:1648-1649, 1706-1707; `external-instruction-${reason}` at :879) [c][t]; next `workspace-maintenance-blocked` owner user (NP:154) | User keeps or reverts; Controller reports | User (owner of the file; by design, not trust/login) | same | Not walked; §13.329 Controller appended a rule outside the block and checked the block intact | General blocker mechanism |
| R37 | An unknown or legacy file appears in a managed place | `legacyResidue` (5 kinds) reported only, user deletes (WP:254-263, ADR-0020); `fresh-legacy-residue-present`; unknown hook entries → `skipped`, overall `degraded`; foreign lifecycle journal entries → `pod-lifecycle-residue` → reconcile plan the user confirms (RF:110); handwritten projection → `unsafe`/`handwritten`, respected (WP:240-244) [c][t] | Report → user deletes / confirms plan | User (user-owned files, by design) | same | F4 §13.168; skipped records after update **L §13.288** (B15) | Five separate handlings for "a file Wakeflow did not write is where it writes" |
| R38 | A published helper's bytes drifted (or the update replaced them) | `hostAssets` `drift`/`missing`/`mode`; prepare refuses `host-asset-<status>`; verify `host-settings-assets` (WP:246-252, OD:1094-1123) [c] | Controller: reconcile (asset-only plan, no confirmation), tell the user unless the plugin was just updated (PD:320-323) [t] | No | tmux/desktop; Codex has no assets | Every update round (**§13.248, §13.249, §13.325, §13.329**) | General (reconcile) |

---

## 2. Analyses

### A. Families: what is actually wrong, and the names that serve each today

Counted below: distinct route reasons, refusal/status reasons, helper subcommands/flags,
endpoint operations, flags/facts and modules that exist **for that family** (shared generic names
like `inspect` are not counted). Counts are of names in code/text, not of call sites.

| Family | Rows | Names serving it today | Count |
|---|---|---|---|
| F1 **The bound session is not the one running** | R7, R8, R9, R10, R11, R14 | route `window-session-cleared` + its `claimHeld → tool:null` variant; helper `rebind`, flag `--undo-clear` (+ `--text`); helper refusals `session-not-cleared`, `clear-process-mismatch`, `session-cleared`, `adopt-session-cleared`, `self-mismatch`; endpoint `replace` with refusals `claim-held`, `handle-unchanged`; transport fact `clearedSessionRebind`; modules `cleared-session-link.ts`, `assets/shared/cleared-session.mjs`; hook keys `endReason`, `hostProcessId`; `IN_PROCESS_START_SOURCES`; desktop text fallback "replace as absent" | **≈17** |
| F2 **The window is not running at all** | R1, R2, R3, R4, (R32 removal) | helper `resume` (new pane), `close`, `launch`; endpoint `relocate`, `replace`, `decommission` (`machine-verified`/`manual-host-gate`); helper reasons `panes-unavailable`, `pane-missing`, `pane-dead`, `locator-missing`, `locator-live`, `duplicate-pane`, `locator-stale`, `metadata-mismatch`, `wrong-process`, `resume-exited`, `launch-exited`, `resume-never-conversed`, `binding-missing`; two hint tables `IN_PLACE_NOT_RUNNING`, `REBIND_NOT_RUNNING`; endpoint `relocate-not-applicable`, `locator-provider`, `handle-changed`, `closure-blocked`; port `relocation` (3 values), presence `alive/absent/unknown`, tmux statuses (10), desktop statuses (3), Codex statuses (3); delivery `bindingReplaced` / `binding-changed`; **status route: none** | **≈33** |
| F3 **The window runs the wrong build or parameters** | R5, R6, R12, R13, R15, R34, R35, R38 | routes `runtime-artifact-outdated`, `runtime-artifact-unavailable`, `window-artifact-stale`, `stale-window-resume`, `stale-window-relaunch`, `permission-mode-mismatch`; blocker `permission-mode-mismatch:<id>`; gate codes `server-outdated[:v]`, `manifest-unavailable`, `stream-newer:<v>`, `windows-stale:n`, `windows-refresh-pending:n`, `window-runtime-unverified:n`; runtime states `stale/unverified/unregistered`; facts `runtimeStaleness`, `runtimeRefresh` (3 values); helper `resume --in-place`, `self`/`scheduled`; refusals `window-busy`, `argument-unknown`, `restart-schedule-failed`; `launchIntent drifted` (`comparison window/config`); `host-asset-<status>`, gate `host-settings-assets`; `additional:<member>` | **≈30** |
| F4 **A message did not arrive** | R16, R17, R18, R19, R20, R23, R24 | dispositions (3), evidence kinds (5); `target-not-at-prompt` (+3 `observed`); `capture-failed`, `load-buffer-failed`, `paste-failed`, `enter-failed`, `prompt-digest-mismatch`, `handle-mismatch`; `already-landed` + `--force`; desktop `landing` + `--wait-landing`, `latestPrompt`, `queued`; `landing-evidence-missing`, `landing-silence-exceeded`; `resolution` (2) with `resolution-missing`, `resolution-phase`, `resolution-evidence-missing`, `attempt-status`; `wakeflow_rearm_delivery`, `rearm-limit`, `rearm-available`, `binding-changed`; callback statuses (4), `callback-pending`, `callback-landed` | **≈35** |
| F5 **A party did not answer** | R21, R22, R26, R28 | `nudge` (+ `nudged/not-needed/busy/pane-missing`); `attention` (`needed/none`, `notificationType`); import frontiers owned by `target`/`test`; `supersedes` + `supersede-target-phase/-result-mismatch/-exhausted`; `outcome-missing`, `target-phase:delivery-prepared`; `sessionPrompts` (`permitPrompts/nudgePrompts/outsidePrompts`, `unobserved`); stop condition "server disconnected → user" | **≈15** |
| F6 **A record and the world disagree** | R25, R27, R29, R30, R31, R32, R33, R36, R37 | `release-claim`, `claim-active`, `claim-drift`, `claim-absent`, `work-claim-recovery` (inspect only), `orphan:<w>`, gate `work-claims`, prepare's silent reclaim, `window-claimed:*`; `demand-recovery`, `recovery-required` (+ ~8 journal reasons in RF:95-120); `plan-drift`; `concurrency-conflict`, `stream-advanced`, `read-changed`, `review-unit-stale`, `pod-busy`; pod `checkout-missing`, `checkout-unknown`, `pending-registration`, `disposal-pending`, `worktree-head-detached`, `worktree-head-mismatch`, `reattached`, `worktree-branch-exists`, `worktree-cwd-mismatch`, `worktree-receipt-required`, `worktree-occupied`; `unmergedAccepted`; `*-unknown-managed-body`, `workspace-maintenance-blocked`; legacy residue kinds (5), `fresh-legacy-residue-present`, hook `skipped`, `pod-lifecycle-residue`, `unsafe/handwritten` | **≈50** |

Observations on the families (each backed above):

- **F1–F3 are one subject seen three ways — "is this window running the session and build it is
  bound to?"** — yet they are answered by three different detectors in three places: F1 by hook
  succession in status (CSL), F2 by Agent-supplied liveness only at endpoint calls (PORT) or by a
  helper failing, F3 by hook versions in status (OD:72-105). Status can therefore route F1 and F3
  but not F2; a window that is both stale and gone gets the F3 route and fails at the helper
  (Y18; three live rounds where the Controller then asked the user, R1).
- **The same act has several names.** "Restart the pane on the bound session" is `resume
  --in-place` (F3), `resume --in-place --undo-clear` (F1), and the self variant `scheduled`
  (F3). "Pane is not at an empty idle prompt" is `target-not-at-prompt`, `window-busy` and
  `busy/input-not-empty` (R16). "Let a stopped window continue" is `nudge` (API errors only) and
  the continue phrase inside `--undo-clear` (R8, R21; EC 2). "Bind the window to a live session
  again" is `relocate` (same session, new pane), `replace` (new session), `rebind`+`replace`
  (cleared), `launch`+`replace` (desktop/Codex/never-conversed).
- **F4 is the one family already shaped like the backbone** (intent → host effect → evidence →
  decision → `next`): one disposition function (DD:129-159), one matcher reused for callbacks,
  one rearm verb reused for callbacks (R23). Its gaps are in the host part (R17 desktop unknown,
  R24 dialog at the Controller).
- **F6 is broad but mostly general** (preview→apply→recover, locks, CAS); its defects are pointer
  mismatches (R25, R32: verify `next` → maintenance that cannot fix them) and two undetected
  facts (R33, R10's claim side).

### B. Rows without a Controller-owned route

Excluded per the stopping line: trust dialogs and logins (hook trust, desktop `not-trusted`,
`desktop-unavailable`, login expiry — SK:199-201, DT:52-81).

| Row | Why there is no Controller-owned route | Kind of gap |
|---|---|---|
| R10 user `/resume`d another conversation | Nothing detects it; deliveries silently indeterminate; `release-claim` would pass while the pane is alive | **Undetected** |
| R33 branch moved under accepted target | Only deletion/merge heuristics exist | **Undetected** |
| R15 window opened by an older helper | Not recorded which helper opened a window (Z1) | **Undetected** |
| R1/R2 window gone (status) | Status has no liveness; found only when a send/restart fails; three rounds show the Controller then asks the user | **Undetected in status**; route exists only in text |
| R7/R8/R9 on desktop (X37) | Not recognised; text asks the user to report it and to authorise archive + relaunch; the claim-held variant has no route at all | Undetected + user authorisation |
| R2, R3, R5-desktop, R14-desktop | Text requires the user's authorisation to archive/replace a session or chat; the host classifier may refuse `archive_session` (Z16, X32) so the user does it | Policy/host, not trust/login |
| R5-Codex, R6-desktop fallback, R6-Codex | Only an app restart or a user archive/unarchive reloads the server | Host limitation (closest to U, but not trust/login) |
| R12 launch drift | Text forbids the only operation that renews it (`replace`) | **By-design gap** (K21 ⑤) |
| R13 on tmux | Route reason exists with `tool: null` and no text names a procedure | **Route without procedure** |
| R21 target stopped not at an API error; desktop/Codex | `nudge` covers API errors on tmux only; no silence state for "landed, no import" | **Undetected + no verb** |
| R28 MCP server disconnected | Text sends the user to `/mcp`; the tmux in-place restart that avoids `/mcp` is not routed here | **Route exists in mechanism, not in text** |
| R25 orphan/expired claim | Status gives no action; verify points at maintenance, which cannot release claims; only an inspect shows `work-claim-recovery`; code allows release on age alone | **Wrong pointer** |
| R32 checkout removed | verify points at maintenance; `worktree-branch-exists` → user | Wrong pointer; user decision afterwards is legitimate |
| R23 callback silent / R24 | The Controller is not woken; someone must prompt it | Inherent (no background process) |
| R16/R17/R24 dialog, menu, draft | The user answers/clears; the Controller resends | User-owned UI (near the exception); acceptable |
| R36, R37 | User-owned files | By design |

### C. What one process per family would need to observe and decide

Description of inputs and outputs only; for each input, where today's code already computes it.

**F1+F2+F3 — "bring the window to its intended state"** (these three share every input).
Given the window's binding, its locator, the window's live process and the session that process
now runs, the hook records of that session, the held claim, the current launch intent and the
server's own runtime, return **one** action from a closed set (none / wait until idle / restart in
place on the bound session [optionally with the continue phrase] / adopt the successor session
(rebind) / open a new pane on the bound session (relocate) / launch fresh and replace / ask the
user, naming why: dialog, trust, login, authorisation) plus whether a delivery in flight must be
preserved.

| Input | Already computed by |
|---|---|
| binding (handle, bindingId, digest, recorded launch values) | endpoint `loadState` (ES:510-555); `windowBindingOf` in status (OS:942-965) |
| locator (pane coordinates / desktop id) | `readWindowLocator` (ES:536-545); tmux `readLocator` (TM:602) |
| is the window process alive (presence) | port `classifyLiveness` (PORT:126-169, CXP:16-29) — needs an Agent observation; tmux `locateDeliveryPane` reasons + claude pid (TM:1911-1958); desktop classifier (claude-code-desktop-session-classification.ts:51-60) |
| which session that process runs now | clear succession `successorOf` (CSL:183-200; helper TM:1628-1630); argv session `sessionIdOfProcess` (TM:1268); `processMovedOn` (TM:1336). **Missing:** succession by `/resume` (R10) |
| bound session ended / ended-by-clear | `endedSessions` (ED:45-49); `clearedEnd` (CSL:172-177) |
| build the session started under | `deriveWindowRuntime` (OD:72-105) over process-start records only (WO:652-664) |
| how this transport refreshes / relocates / rebinds | `runtimeRefresh` (`src/hosts/claude-code/wakeflow-workspace-host-resource-profile.ts:46, 76`; `src/hosts/codex/wakeflow-workspace-host-resource-profile.ts:27`), port `relocation` (PORT:186, 228), `clearedSessionRebind` (claude-code-host.ts:75-78, codex-host.ts:27) |
| has the session conversed (resume possible) | `sessionConversed` (OS:793-803; TM:2131) |
| pane idle / dialog / draft / API-error stop | `promptAssessment`, `idleAssessment`, `nudgeAssessment` (TM:2231-2262, 1024-1036, 2267-2303) — tmux only |
| waiting for the user | `attentionOf` (OS:814-830) |
| launch parameters current vs registered; permission mode | `launchIntentOf` (OS:1016-1048), `sessionFactsOf` (OS:1101-1127) |
| claim held / expired / orphan | `claimViewOf` (OS:832-844), `claimExpiredAt` (ES:506-508), `orphanWorkClaims` (WO:1267-1288) |
| server's own runtime | `deriveServerRuntime` (OD:131-151) |
| published helper current | `hostAssetsNeedRepair` (OD:1094-1096) |

**F4 — "get this permit's prompt into the bound session exactly once"**. Given the permit
(digest, permit id, generation, binding at issue), the attempt (status, failure, send return), the
landing records since issue, the silence clock, the target's screen state, the window's state from
the F1–F3 process, the binding now and the rearm count, return one of: record accepted / wait /
user clears the pane, resend the same permit / restore the window first / resolve rejected and
rearm / prepare a new envelope.

| Input | Already computed by |
|---|---|
| landing match (digest or identity) | `findPromptLanding` (kernel/prompt-digest.ts:92-102); helper `observeLanding` (TM:2143-2166) |
| disposition | `deriveDeliveryDisposition` (DD:129-159) |
| silence | `landingSilenceExceeded` (DD:162-168), 10 min (delivery-outcome.ts:29) |
| pane at prompt | `promptAssessment` (TM:2231-2262) |
| rearm allowed / binding replaced | `deriveRearmBlockers`, `derivePrepareBlockers` (DD:218-261) |
| callback status | `deriveTargetResultCallbackStatus` (target-result-callback.ts:259-287) |

**F5 — "is the other party still working, stopped, or waiting for someone"**. Given the route
frontier and its owner, the delivery's landing time, the target session's latest hook event
(prompt / stop / notification / session-end), its screen state, the prompts since landing and the
callback status, return one of: wait / continue it (one phrase) / tell the user which window waits
and for what / rearm the callback / review.

| Input | Already computed by |
|---|---|
| frontier owner (`target`, `test`, `controller`) | NP:76-77, 104-105; `deriveNextProjection` |
| latest hook event of the target session | `latestBySession` (WO:604-680) |
| waiting for user | `attentionOf` (OS:814-830) |
| stopped at API error / idle | `nudgeAssessment` (TM:2267-2303) |
| prompts since landing | `observeTargetSessionPrompts` (RR:878-935) |
| callback status | target-result-callback.ts:259-287 |
| **Missing:** a time-since-landing threshold for "landed, no import" (only send-side silence exists) | — |

**F6 — "make the record agree with the world, or say who must decide"**. Given claims with
holder/age/liveness, interrupted transactions, derived pages, pod receipts and checkout HEADs,
repository branch tips against accepted commits, managed-block inspections and residue scans,
return one of: the named recover call / reconcile / release-claim / relaunch the window / ask the
user (with the fact).

| Input | Already computed by |
|---|---|
| orphan / expired claims | `orphanWorkClaims` (WO:1267-1288), `claimExpiredAt` (ES:506-508) |
| interrupted transactions | `demandRecoveries` → `demandRecoveryActions` (OD:321-332) |
| stale derived pages | `derivedPagesNeedRepair` (OS:867-873) |
| pod receipts | `worktreePodCodes` (OD:946-960) |
| checkout HEAD/branch | `repository-pointer-observation.ts` (`detached`, worktree facts) |
| accepted branches | `unmergedAcceptedFacts` (`active-projection-facts.ts:172-191`). **Missing:** tip-contains-accepted-commit (R33) |
| managed blocks, residue | `inspectWakeflowExternalInstruction` (`wakeflow-external-instruction-inspection.ts`), legacy residue scan (OS:1462-1478) |

---

## 3. What I could not determine without a host session

- Desktop `/clear`: whether the sidebar session keeps its desktop id, what `list_sessions` reports,
  whether the hook's parent pid is stable across the clear (X37's three unknowns).
- Desktop: what `send_message` does with a draft in the input box (R17) or to an archived session
  (R2), and whether an in-session `/resume` exists there (R10).
- tmux: whether a prompt pasted into a busy Controller pane writes its `user-prompt-submit` record
  at paste or when dequeued (R24).
- Whether a running session's hooks run the old or the new observer after an update — the
  gate-log (§13.288) says new on desktop; PLUGIN_UPDATE_STEPS (CTP:535-537) says sessions keep old
  hooks. It decides whether R5 detection is right on every install shape; WO:577-581 already
  flags the in-place-loaded case after an in-session `/resume`.
- Whether `resume --in-place` (which uses the current intent's arguments) actually fixes R12 drift
  or R13 mode on tmux (R12/R13 inferences).
- Whether the tmux in-place restart reliably replaces `/mcp` after a server kill (R28).
- Codex: every Codex cell is read from code/text; no Codex session in the 1.4.x line.
- R10, R25-age-only release, R32 removal, R33, R34 mid-delivery: inferred from code, never run.
