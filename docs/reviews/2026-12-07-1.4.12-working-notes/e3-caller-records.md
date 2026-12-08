# E3a fact check: has a worktree pod's Controller ever been recognised by the server?

Read-only check, 2026-12-07 (Opus, effort high). Nothing was changed anywhere except this file.

## 1. What the code writes (dev tree, head 11bab825 plus working tree)

- Path: `<workspace>/.wakeflow-local/runtime/hosts/claude-code/observations/usage/calls-<YYYY-MM>.jsonl`
  (`hostUsageRecordsRootRef`, `src/kernel/layout.ts:224`; month is the UTC month of `at`). Written only
  once `observations/` exists; best effort; six month files kept.
- One JSON line per call (`renderToolUsageLine`): `v`, `at`, `ms`, `tool`, `op`, `ok`, `status`,
  `code`/`reason`, `demand`, then `callerFields` (`wakeflow-tool-usage-record.ts:223-230`), `version`,
  `dropped`.
- `callerFields`: caller resolved -> `role` = caller's window role AND `pod` = `primary`|`worktree`;
  caller not resolved -> only `role` = the process-start role (`resolveWakeflowListedRole`, cwd against
  execution roots), which is null for a Controller or an unknown process, so the line has NEITHER field.
  ADR-0034 table rows `role`/`pod` say the same (report counts a missing role as Controller).
- So "recognised" in a record = the `pod` field is present. "Unrecognised" = no `pod`; `role` absent or
  equal to the cwd-derived role. There is no window id, pod id or session id in a line: a record can
  never say WHICH worktree pod, only `pod: "worktree"`.
- Resolver (`wakeflow-caller-window.ts`): parent pid -> session-start hook records with that
  `hostProcessId`, not older than 5 min before server start -> exactly one bound window -> config window ->
  its pod's `placement`. Enabled only where the host's `callerResolution` is `server-parent-process`
  (Claude Code, both transports; Codex `none`). Memoised per root once found; window or pod no longer in
  config -> null. Field introduced in 1.4.10; rows from 1.4.6-1.4.9 carry no `pod` by construction.
- Note for E3a: a pod's Controller window inherits the primary Controller's `root` (`derivedWindow`,
  `src/capabilities/pod/decide.ts:50-69`), so its cwd is the workspace root, the same as the primary
  Controller's. Only the parent-pid -> binding path can tell the two apart; cwd cannot.

## 2. WakeflowTestWorkspace9 (tmux; config has no `windowTransport`, helper records are `tmux-panes`)

- Records: 829 lines in `calls-2026-11.jsonl` + `calls-2026-12.jsonl`, 0 malformed;
  2026-11-30T04:29Z .. 2026-12-07T09:28Z. Versions: 1.4.6 50, 1.4.7 105, 1.4.8 32, 1.4.9 32, 1.4.10 167,
  1.4.11 443. Days with calls: 11-30, 12-01, 12-02, 12-07.
- Config now: one pod, `main`, placement `primary`; 8 windows (controller `window_afa4699e…`, design
  `window_c8e06eef…`, 5 product, test `window_016a1774…`). `pods/` receipt dir empty.

| role | pod | recognised | calls | tools |
|---|---|---|---|---|
| (none) | (none) | no | 314 | register_window_binding 176, status 53, maintain_workspace 25, verify 15, quick_demand 14, inspect_target_result_review 9, record_implementation_review_decision 8, record_delivery_outcome 7, pod 4, record_evidence 3 |
| controller | primary | yes | 460 | register_window_binding 185, status 115, quick_demand 37, cancel_demand 29, record_delivery_outcome 24, inspect_target_result_review 16, verify 10, prepare_delivery 9, record_implementation_review_decision 7, maintain_workspace 6, record_test_review_decision 5, continue_demand 4, plan_target_task 3, create_demand 2, complete_demand 2, inspect_board 2, pod 2, record_evidence 1, rearm_delivery 1 |
| design | (none) | no (cwd role only) | 6 | publish_requirement 4, status 2 |
| design | primary | yes | 12 | publish_requirement 7, inspect_board 3, status 2 |
| product | (none) | no (cwd role only) | 8 | import_target_result 7, status 1 |
| product | primary | yes | 8 | import_target_result 8 |
| test | primary | yes | 21 | record_evidence 15, status 3, import_target_result 3 |
| any | worktree | yes | **0** | - |

- Of the 610 rows written by 1.4.10/1.4.11 (where the field exists): 501 recognised, 109 unrecognised
  (12-02: 24, 12-07: 85), all `ok: true`. Unrecognised by tool: register_window_binding 69,
  maintain_workspace 14, status 15 (2 with role design), verify 3, pod 4, publish_requirement 4 (role design).
  They come in runs right after a fresh `startup` of the workspace-root session (e.g. 06:01:35 -> 20
  calls 06:02-06:07; 06:45:08 -> 26 calls 06:45-06:51, during which the session was being rebound with
  relocate/replace/inspect) and end once the window is bound - consistent with the comment "session not
  bound -> unrecognised, retry next call".
- A worktree pod WAS opened here once, on 2026-12-07: `wakeflow_pod` create preview 05:39:52 and apply
  05:41:07 (both from controller/primary), closed by two close preview/apply pairs 06:49:43-06:50:55
  (those four calls unrecognised). It is gone from the config now. Traces of it: the helper launched ONE
  window at 05:41:35 into a product-repository git worktree (cwd ending `wakeflow-r1411`), tmux session
  `wakeflow-r1411`; panes records name it `window_9f8066f3…`, the only window id in any record that the
  config no longer has; one `register` at 05:41:43 and one `decommission` at 06:50:39 match it. Its role
  is product (a worktree cwd; `derivePodWorktrees` gives worktrees to product windows only). No helper,
  hook or binding record names any other pod window: the pod's Controller (and Design, Test) were never
  launched or bound. The pod's product window made no recorded tool call either.
- Answer: no call with role controller and pod worktree. Cannot be shown from the records whether a
  second pod's Controller would be told apart on tmux, because no such Controller window ever ran.

## 3. WakeflowTestWorkspace13 (desktop; config `hosts.claude-code.windowTransport = desktop`)

- Records: 89 lines in `calls-2026-12.jsonl`, 0 malformed; 2026-12-02T01:12Z .. 2026-12-07T11:31Z.
  Versions: 1.4.9 27 (12-02), 1.4.10 5 + 1.4.11 57 (all 12-07, from 09:53Z).
- Config now: one pod, `main`, `primary`; 5 windows (controller `window_cbba9873…`, design
  `window_35f33971…`, product `window_499c06f1…` and `window_2f82fa6c…`, test `window_3cf6dfd0…`).
  `pods/` receipt dir empty. No helper/hook record names a window outside the config.

| role | pod | recognised | calls | tools |
|---|---|---|---|---|
| (none) | (none) | no (all 1.4.9, field did not exist) | 25 | status 10, register_window_binding 3, maintain_workspace 2, quick_demand 2, record_delivery_outcome 2, inspect_target_result_review 2, verify 1, prepare_delivery 1, record_implementation_review_decision 1, complete_demand 1 |
| product | (none) | no (1.4.9, cwd role) | 2 | import_target_result 1, status 1 |
| controller | primary | yes | 59 | status 15, register_window_binding 14, quick_demand 8, verify 4, maintain_workspace 4, inspect_target_result_review 5, record_delivery_outcome 4, record_implementation_review_decision 3, cancel_demand 2 |
| product | primary | yes | 3 | import_target_result 3 |
| any | worktree | yes | **0** | - |

- 1.4.10+: 62 of 62 calls recognised, 0 unrecognised. Design and Test made no call in that period.
- No `wakeflow_pod` call appears at all in the records. Hook records show worktree sessions in ProductA
  and ProductB worktrees named `wakeflow-d131` (2026-11-17) and `wakeflow-d143` (2026-11-26) - pod
  product windows by the `wakeflow-` prefix - plus `x33a/b/c` (2026-11-25/26); all of them predate the
  first usage record (12-02) and the caller field (1.4.10).
- Answer: no call with role controller and pod worktree. Cannot be shown from the records for desktop:
  no worktree pod was open during any recorded call, let alone with the caller field.

## 4. Consistency with the code comments

Nothing contradicts them: every `pod` row also has `role`; `controller` never appears without `pod`
(process-start role is null for a Controller); cwd-only roles appear only for design/product; every
unrecognised 1.4.10+ call succeeded (the caller never refuses a call); no `pod` before 1.4.10. Two limits
for E3a: (a) the line carries no pod id, so even a recognised worktree caller would not show which pod;
(b) a pod Controller shares the primary Controller's cwd, so recognition rests entirely on the binding of
the session whose host process is the server's parent - the path the records show working only for
primary-pod windows (both transports) and failing for a while after every fresh Controller startup on tmux.
