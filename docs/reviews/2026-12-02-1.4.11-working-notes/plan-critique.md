# Critique of the 1.4.11 plan draft (adversarial, read-only)

Tree `dev/1.4.10` at `5f3e3481` plus the uncommitted doc edits. [R] = read at `path:line` (under `src/` unless
prefixed); [I] = inferred; [R-host] = the desktop app's tool schemas loaded in this session (`set_session_*`).

## BLOCKING

**K1. The "last value" is mostly the echo of Wakeflow's own launch flags, so config changes stop reaching windows.**
- [R] The flags are config (`hosts/claude-code/claude-code-window-launch-instructions.ts:116-132`). The binding
  records config values at the handshake (`capabilities/endpoint/service.ts:934-959`). The model is recorded only
  on session-start (`entrypoints/wakeflow-hook-observer.ts:387-388`), and the host may leave it out after `/clear`
  or resume (`kernel/hook-observations.ts:146-150`). The effort on a Stop record shows the launch value unless the
  user changed it (I).
- Consequence (I): after B2, a resume or relaunch carries the observed value, which is the previous launch value.
  After a config change of `effort` or `modelByRole`, or a looser `permissionMode`, the change never reaches that
  window again while records exist. Today the config effort applies at the next resume (`hosts/claude-code/assets/
  tmux.mjs:964-998` keeps the intent's `--effort`), and resume is the common path after an update (§13.335 F: five
  windows `restart-in-place`). This is a regression no §6 row would catch.
- Model (I): config takes aliases (`wakeflow-config.schema.json:1022-1043`, free strings, e.g. `claude-opus`); the
  record holds a resolved id, and carrying it pins the alias to that id. Mid-session `/model` is not recorded, so
  the session-start model only ever shows the launch resolution (or the user's default when config names no
  model): it carries no user choice at all.
- Fix: a value counts as the user's choice only when it differs from what this window was launched with
  (`binding.launch.values` for `permissionMode` and `effort`; this needs the binding to keep config values, K3);
  otherwise use the current config. Do not carry the model unless M1 shows Stop reports the current model and it
  differs from the same session's start model. Put this rule in §3 and in ruling item 2.

**K2. Desktop permission mode is not set by the launch flag, so "both transports through one renderer" leaves desktop unchanged.**
- [R] After takeover the app reapplies the folder's remembered mode, and the shipped text then sets the literal
  `"auto"` after every registration and relaunch (`hosts/claude-code/claude-code-agent-text-profile.ts:162-164`,
  `:313-314`; `assets/agent-text/skills/wakeflow-controller/references/desktop-flow.md:39-41`, `:137-138`). The
  step carries no value (`hosts/claude-code/claude-code-window-steps.ts:141-147`), so desktop already ignores a
  configured `acceptEdits` or `bypassPermissions`.
- [R] Effort passed to `claude --bg` goes through `claude --desktop --resume` without flags
  (`hosts/claude-code/assets/desktop.mjs:640-650`); whether it survives is unmeasured (study M5).
- Fix: desktop B2 is a step change, not a renderer change. `launch-and-bind` and `release-claim-and-launch` carry
  the rendered values, and the Controller sets them after takeover with the app's per-session tools ([R-host]
  `set_session_permission_mode`: default/acceptEdits/plan/auto/bypassPermissions; `set_session_effort`: low-max;
  `set_session_model`: picker ids). Change both desktop references in the same batch, or register the gap in X
  with the restoring batch (`CLAUDE.md` transport rule). Older Controller text keeps setting `"auto"`: add to §8.

**K3. "Record the rendered values beside the binding" is a closed-schema change on an all-or-nothing reader.**
- [R] `launch` has `additionalProperties: false` (`contracts/schemas/workspace/window-host-binding.schema.json:75-80`).
  The store parses every binding strictly and one failure fails the whole inventory
  (`workspace/window-runtime/wakeflow-window-host-binding-store.ts:197-201`). A 1.4.10 server (a window not yet
  restarted, or after a rollback of `main`) would then fail every binding read. §8 does not list this.
- [R] The invariant at `claude-code-window-launch-instructions.ts:209-211` ("the binding holds what the command
  carried") breaks either way; decide it in the design note.
- Fix: do not record beside. Keep `launch.values` as config values (`drifted` keeps its meaning, and K1's
  comparison needs exactly that); report what was rendered in the inspect/registration result (a result schema,
  not `tools/list`). If a record is needed, use new keys in the open `values` map (`:82-99`, max 16) kept out of
  the digest, or ship the reader tolerance a version earlier (H18 precedent, register `:732-734`).

## SHOULD-FIX

**S1. The rule may not fix the row it targets.** [R] SessionStart does not carry `permission_mode`
(`kernel/hook-observations.ts:139-141`). The L36 window was adopted after `/clear` and never conversed (register
`:1136-1137`); §13.335 does not say whether manual was set before the clear and followed by a turn. If it was set
after the clear, or after the last turn, no record holds `default` and the rule changes nothing [I]. In general the
"last value" is the last value on a record, not the current setting: a switch after the last turn is invisible and
may be looser than the old record. Fix: extend M1 to capture SessionStart (`clear`, `resume`) and Notification
inputs for `permission_mode`; write the exact sequence into the §6 row; document the limit.

**S2. "Only tighten" is false as written.** [R-host] The host's own order is
`plan < default < acceptEdits < auto < bypassPermissions`. That confirms the table, but `plan` (the tightest) falls
to the configured value, which loosens it; `dontAsk` is not in the desktop enum. What holds is "never looser than
configured": restate it so, and keep `plan` and `dontAsk` in the one-sentence list.

**S3. Forged records reach model and effort.** [R] The write guard intercepts only edit tools in non-Controller
windows; Bash is not covered (`entrypoints/wakeflow-hook-write-guard.ts:25-32`, `:57-63`). Records sit under
`.wakeflow-local` [I from `capabilities/endpoint/service.ts:1608`]. Tightening bounds only the mode; a forged
effort or model label is carried as written (label pattern only, `hook-observations.ts:430-435`). Fix: bound the
carried effort to the configured enum; the model per K1.

**S4. M1 cannot measure the half H18 needs, and §6 rows lack setups.** Launch flags show the key name, not whether
Stop follows a mid-session change; `/effort` and `/model` are banned. [I] The desktop per-session tools could make
that change without touching the user's defaults, with the user present; otherwise mark the mid-session half
unverified. The tmux rows "model/effort kept" and "looser mode tightened" need a stated setup (launch arguments
edited by hand before `register`/`replace`; config `acceptEdits` against session `auto`): a real user change cannot
be produced in a test session.

**S5. B2's desktop facts come after B2 ships** (study O6/M5: "before B2 if possible"). Fix: a short desktop
measurement with the user present before the B2 note (does effort survive takeover; does the folder mode win).

**S6. Re-slotting is wider than §1 says (search for "1.4.11").** §1 names L32, K29 and X38, but also moves:
B22 (`:286`, user 2026-12-01; the reproduction is by hand in a disposable workspace, not an outside wait), L34
(`:1131`), H17's per-result model and permission mode (`:726`), the study's "1.4.11 tool's own observations"
(`:730`), and K29 (`:941`), whose decision is due "at 1.4.11 scheduling" and whose cheap option a (text) was
dropped. Fix: list every move for ruling item 1; keep the B22 reproduction (M6) in 1.4.11; put K29 option a in B5
or say why not.

**S7. The L32 resend rows (cases ②③, register `:1122-1125`; §13.335 "没有走的") are missing from §6's tmux round**,
yet the 1.4.12 design waits on them. Add them and "send after a tmux server restart".

**S8. B4's way out is bigger than stated and changes the ruled design.** Design §5 says "the user's answer is the
authorization"; the plan instead adds a three-way closed choice, whose "cancel" duplicates
`wakeflow_cancel_demand`. [R] Existing carriers: the escalation's `options`
(`demand-escalated-event-data-v1.schema.json`) and the decision's `chosenOption`
(`decision-recorded-event-data-v1.schema.json`; continuation request `:83-106`). [R] Closed surfaces touched:
- the `testEscalation.classification` enum, `product-defect`/`needs-decision`
  (`wakeflow-test-review-decision-request.schema.json:416-460`, public; catalog headroom 904 B,
  `tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:188-195`), and the persisted test review decision;
- the strict decision-recorded data (v1), and the `product-defect-retest` literal
  (`governance/demand/model/demand-aggregate-state-model.ts:451-466`);
- `planTestTargetTask`, which requires every test target in `test-product-defect` plus a remediation lineage
  (`demand-aggregate-state-lifecycle.ts:240-293`); the immutable test task package `lineage`; completion coverage.

Fix: two outcomes, carried first by a server-fixed `options`/`chosenOption` pair; name every surface above in the
design note and §8; re-estimate (S12).

**S9. Leaving switched windows out of `windows-stale` hides an old runtime.** [R] The runtime gate fails a window
whose session started under an older artifact (`capabilities/observation/decide.ts:940-967`, ADR-0017 wording).
Fix: route `next` to the user but keep the window counted, or give it its own failing code. Records-only `switched`
needs `hostProcessId` on the bound start (`application/observation/window-session-facts.ts:223-228`), so sessions
started before 1.4.10 stay on the old route; say so.

**S10. L35, row 1, has no "check first" case, and the fallback reader is false.** [R] Release writes the receipt
and deletes the claim; no delivery outcome is recorded (`capabilities/endpoint/service.ts:1636-1646`). Nothing reads
`claim-releases`; only `tests/capabilities/endpoint/service.test.ts:776-784` asserts the file exists. Fix: stop
writing it and update that test. Rows 2 and 4 must name real readers: no code compares `verify-report.json`
(register L35), so say a maintainer by hand; the projection's reader is the byte comparison.

**S11. R33 has no design.** [R] By design status reads refs without the object graph
(`application/observation/active-projection-facts.ts:80-110`); `is-ancestor` spawns git
(`foundation/git/git-read-only-process.ts:222-253`). Fix: say where the check runs (status, verify or completion),
its spawn cost, and its route and owner; otherwise cut it.

**S12. Sizes, off by about 2x [I].** B4: about 700-1,100 lines with tests (the S8 surfaces, a codec version for
decision-recorded, the scenario row, refusals), against 300-450. B2: about 600-900 with K1-K3 (desktop steps and
text, a result member, Stop queries in the endpoint). Runtime total about 2,000-2,500, against 1,500-1,700. B1
(340-580 with an R33 git check), B3 and the tooling estimates look right.

## MINOR

- M1. Budgets are shared constants (`MAXIMUM_REFERENCE_LINES`, `MAXIMUM_COMMAND_LINES`,
  `tests/artifacts/agent-text-honesty.test.ts:73-81`); the Controller `SKILL.md` is at 210/210 lines [R].
- M2. The summary limit needs a total cap in code, not 24 x a per-section cap (publication result schema
  `:171-191`; `capabilities/requirement/decide.ts:75,128-131`) [R].
- M3. The `already-recorded` replay has no per-file content digest (`capabilities/evidence/service.ts:428-455`;
  model `:444-449`); the citable pair needs a manifest read there [R].
- M4. DT §7's read of the 15 "commit not observed" reports, and the after-walk readings (review time against diff
  size, D5, D6), are in neither T1 nor §6 [R doc].
- M5. D17's strict-history half (register `:486`) does not need L34: move `measureArchivedDemandOutcome` off its own
  `readEvents` (`tooling/metrics/demand-metrics.ts:264-266`) onto the archive runtime [R].
- M6. One-sentence conditions: add "nothing observed" (30-day retention) [I]. M7. Batch 0: name `dev/1.4.11`
  (ADR-0026 addendum), commit the open docs on `dev/1.4.10` first [R]. M8. Status's per-session `session`
  (`workspace-observation.ts:617-671`) changes meaning if it follows the clear chain [I]. M9. H18's resume half is
  tmux only (register `:734`), not a parity gap [R]. M10. Say how the walk's wrong step is introduced [I].

## Where the plan is right (checked, nothing found)

- Moving L32: inspect knows a landing only after an accepted outcome (`window-delivery-facts.ts:46-60`) [R].
- B3: the judgment gives `switched -> ask-user` before `stale` (`window-judgment.ts:284-290`); only status's
  default branch makes it `stale-window-resume` (`capabilities/observation/service.ts:1031-1036`); frontier names
  are a kernel table, no schema enum; both transports use `helper-observation` (`claude-code-host.ts:80,84`) [R].
- The table's order matches the host's [R-host]; tmux passes `--permission-mode default` through (type-only check
  `tmux.mjs:950-962`, shell-quoted `:192,878`; resume drops model and mode `:966`) [R].
- The effort key is safe for 1.4.10 readers (`hook-observations.ts:584-596`); stopping `sessionTitle` is safe (no
  reader, absence reads as null `:316-327,579-582`; writer tests change); pod placement close is right (D16);
  I23 ② costs no catalog bytes (result schemas not in `tools/list`) [R].
