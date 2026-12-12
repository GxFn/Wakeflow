# Verification of the second-round text audits F and G (Opus, effort high, read-only)

Every verdict below comes from reading the code myself; no test was run (none of the sixteen depends on what a
test shows that the code does not show directly). Paths are repository-relative.

## Table

| id | auditor | verdict | mine | why (`file:line`) |
|---|---|---|---|---|
| F01 | SHOULD-FIX | HOLDS | SHOULD-FIX | One memory file per surface carries the primary pod's window: `src/workspace/support/wakeflow-support-memory-authority.ts:256,263` (`indexes.testWindow` = primary, `src/configuration/wakeflow-config.ts:596`). A pod's Test window has a different ID (`src/capabilities/pod/decide.ts:51-57,79`) but the same root (`:61`); support surfaces get no worktree (`:95`), so it starts in the same folder and loads the same file. The Test package is assigned to the Demand pod's Test window (`src/capabilities/tasking/service.ts:454-458,519`) and the prompt shows that route's ID (`src/capabilities/delivery/service.ts:745`, `prompt.ts:390`). Nothing tells the agent to compare the two IDs, but the memory says to stop when identity is "inconsistent" (`...support-memory-authority.ts:145`). The Test skill names the window from the delivery and offers `wakeflow_status` (`assets/agent-text/skills/wakeflow-test/SKILL.md:10,31-32`), which Test may call (`src/contracts/vocabulary/wakeflow-role-tool-access.ts:28-31`). So the agent recovers, at the cost of a stop or an extra turn, on an ordinary second-pod path. |
| F02 | NIT | HOLDS | NIT | The workspace block prints only the primary Controller (`src/workspace/managed-integration/wakeflow-program-instruction-body-authority.ts:105,226`). The callback goes to the Demand pod's Controller (`src/capabilities/result-review/service.ts:807-809,837`). The send uses the permit's window, and this block has no stop-on-mismatch line. |
| F04 | NIT | HOLDS | NIT | The reading-order paths come from the window root, which equals the execution root (`src/capabilities/delivery/service.ts:306-310` vs `:750-755`). Only the skill paths "below" are plugin-relative (`src/capabilities/delivery/decide.ts:35-36`), and the next line says to load them from the installed plugin (`prompt.ts:232`). |
| F05 | NIT | HOLDS | NIT | The task package has no evidence refs, only `requiredEvidenceKinds` and ledger member refs (`src/contracts/schemas/governance/tasking/task-package.schema.json:74,118`). The target skill gives the real locator form (`assets/agent-text/skills/wakeflow-target/SKILL.md:88-94`). |
| F07 | NIT | HOLDS | NIT | A binding has no repository or task field (`src/contracts/schemas/workspace/window-host-binding.schema.json:12-14`). The delivery identity and the package give the agent both to compare (`prompt.ts:388-394`). |
| F08 | NIT | HOLDS | NIT | The ledger opens at its configured placement, which may lie outside the workspace (`src/configuration/wakeflow-workspace-authority.ts:82-91`). The operative rule (never in this repository, do not touch the runtime roots) still holds, and the delivery gives the real ledger path (`prompt.ts:342-353`). |
| F10 | NIT | HOLDS | NIT | Planning admits only implementation and test packages (`src/contracts/schemas/entrypoints/wakeflow-target-task-planning-request.schema.json:10-17`). The same sentence admits a direct user request (`...support-memory-authority.ts:120`). |
| G01 | MUST-FIX | HOLDS | SHOULD-FIX | Any session at the root records `session-start` once hooks exist, bound or not (`src/entrypoints/wakeflow-hook-observer.ts:511-529`). So a second setup session opened after initialization is proven (`src/hosts/claude-code/assets/tmux.mjs:823-827`). If it runs outside tmux, `self` refuses `not-in-tmux` with no hint (`tmux.mjs:1648`); a different socket gets `socket-mismatch` (`:1653`). The text itself foresees a setup session closed too early (`src/hosts/claude-code/claude-code-agent-text-profile.ts:306-309`), so the path is real. It is not the normal one-session setup, though, and the agent already holds `insideTmux: false` plus the `launch` step from the same paragraph. Cost: one refused call. |
| G02 | MUST-FIX | NARROWER | NIT | Wrong only when `trust` itself hits the preflight: `assertDesktopReady` (`src/hosts/claude-code/assets/desktop.mjs:907`) then gives the hint "launch again" (`:497`). `launch`'s own preflight hint is right, and the folder-open refusal says "run trust again" (`:862-866`). Reaching `trust` needs the app running at `launch` (`:780` before `:788`), so the app has to quit between the question and the answer. That is not an ordinary path. The repeated `not-trusted` then leads back to `trust` (`desktop-transport.md:209`). |
| G03 | SHOULD-FIX | HOLDS | NIT | Relaunching starts a new background job (`desktop.mjs:788`). The locator guard sees nothing for an unregistered window (`:469-470`), and the refused launch leaves no `observationFile` to register. "Launch again" therefore leaves the first session unregistered in the sidebar, and the row omits archiving it, which the `worktree-cwd-mismatch` row does include (`desktop-transport.md:222`). The trigger is no `session-start` within 30 s after the app reported `Opening session` (`desktop.mjs:73,794-801`), which is not ordinary. The cost is one stray session for the user to archive. |
| G05 | NIT | HOLDS | NIT | The handover command is printed only when a new tmux session is created (`tmux.mjs:1631`, adoption `:1547-1574` prints none). On the normal first launch the Controller's launch creates the session and prints it. Otherwise `preflight` carries `session.attach` (`:815`). |
| G09 | NIT | HOLDS | NIT | When a pending `resume` omits the worktree facts (`tmux.mjs:1291-1294,1319`), `relocate` refuses `worktree-receipt-required` (`src/capabilities/endpoint/decide.ts:196-197,362`). The helper's own pending hint says to run the same `resume` again for the complete observation (`tmux.mjs:1331`). It takes a 20 s timeout in a pod, so the path is not ordinary. |
| G13 | NIT | NARROWER | NIT | Only the helper hint is inexact: `window-busy` also covers a menu, a draft and an unknown screen (`tmux.mjs:1189-1193,2296-2302`). The cited W/P sentence is right ("holds typed input ... waits for the user", `claude-code-agent-text-profile.ts:224-228`). |
| G18 | NIT | HOLDS | NIT | Adoption of a local-head worktree reports `worktreePrepared: "adopted"` (`tmux.mjs:1573`). The ordinary `--wait 0` pod path reaches it (`windows-and-pods.md:315`). The agent registers the observation all the same, and the value only informs. |
| G24 | NIT | HOLDS | NIT | `launch-first-turn-failed` carries `background: {id}` without `stopped` (`desktop.mjs:622-627`), and `firstTurnOrStop` rethrows it unchanged (`:662`). The row for that reason (`desktop-transport.md:218`) gives the right action. |
| G31 | NIT | HOLDS | NIT | `agents-json-invalid` comes from `listAgents` (`desktop.mjs:416,423`), which `sessions`, the locator guard before launch, and `nudge` also call, all with no background job. The action in that row (relay it, do not launch) stays right. |

## Wordings (above NIT only; each replaces the quoted text)

F01, `src/workspace/support/wakeflow-support-memory-authority.ts:114` and `:169`. Changing either line changes a
managed body, so register the old render in `wakeflow-managed-text-history.ts` and update the pinned digests:
- en: `- Window ID: <id>` becomes `- Primary pod window ID: <id> (a window of another pod here is named by its delivery)`
- zh-Hans: `- 窗口 ID：<id>` becomes `- primary pod 窗口 ID：<id>（这里其他 pod 的窗口以其投递为准）`

G01, `src/hosts/claude-code/claude-code-agent-text-profile.ts:288-291`. Replace the text from "`sessionProven: true` means"
through "inside tmux or not:" with:
"`sessionProven: true` with `insideTmux: true` means this session is the tmux Controller window: register it with
`self` (pipe your own window's inspect result in). Any other result - every first run, and a session opened outside
tmux after initialization - means this session:" (the sentence then continues "it only bootstraps and must never
register itself ...").

## Side observation (not one of the sixteen)
The workspace block's "Controller window ID" (F02) is also what a pod's own Controller reads at the workspace root.
`self` takes the window from the piped inspect result (`tmux.mjs:1661-1663`), so registration is unaffected. A
wording fix for F01 should cover F02 in the same pass.

## Numbers
- Of the 16, the number that hold or hold narrower: **16** (14 HOLDS, 2 NARROWER: G02, G13).
- Of the auditor's four above-NIT grades, the number I keep: **1** (F01 SHOULD-FIX). I lower G01 to SHOULD-FIX and G02 and G03 to NIT.
- Of the twelve sampled NITs, the number I would grade higher: **0**.
