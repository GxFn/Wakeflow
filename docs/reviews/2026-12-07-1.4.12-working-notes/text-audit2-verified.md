# Verification of text audits D and E (second round)

Read-only, by reading the code on `dev/1.4.12`; no test was run. Verdicts and grades follow the brief's scale.
"Ordinary" excludes two Controllers, two hosts on one workspace and a crash at an exact instant.

| id | auditor | verdict | mine | why (`file:line`) |
|---|---|---|---|---|
| D01 | MUST-FIX | HOLDS | MUST-FIX | Both owners use `siblingRelativePlacement`, which allows at most one leading `../` (`src/contracts/schemas/configuration/wakeflow-config.schema.json:87-96,524,575`; `src/configuration/wakeflow-config.ts:294,365-371`; `tests/configuration/wakeflow-config.test.ts:193-203`). "Anywhere" for external-owned invites `../../X` or deeper on an ordinary setup (first-run step 3 offers external-owned for a directory the user already keeps). The refusal is `invalid-request/selection`, `details.selection=config`, `details.at` = the entry, with no rule text (`src/capabilities/workspace/maintain-workspace.ts:466-475`; config detail dropped at `wakeflow-config.ts:544`), so the agent cannot work out the rule. The "inside it for wakeflow-managed" half is only stricter than the truth and is never refused. |
| D02 | MUST-FIX | HOLDS | MUST-FIX | The public schema leaves `instructionManagement` optional (`wakeflow-maintenance-public-request.schema.json:340,367-370`; compiler optional at `src/configuration/wakeflow-fresh-config-selection.ts:258,339`), but the config requires it for external-owned (`wakeflow-config.schema.json:555-564`). Leaving it out on an ordinary external-owned setup is refused with only the entry named (`maintain-workspace.ts:469-475`). The agent gets out by adding the field, but the call is refused on an ordinary path. |
| D04 | SHOULD-FIX | HOLDS | NIT | The gate takes the union over current targets only (`src/governance/demand/demand-verify-gates.ts:266-283`; `tests/capabilities/demand/required-evidence-gate.test.ts:88-111`). The sentence only over-asks. The worst case is one unneeded evidence record, and only after a replacement that drops a kind, which is not the ordinary path. Completion and verify name exactly what is missing (`missing:<kinds>`, `demand-verify-gates.ts:282`). |
| E01 | MUST-FIX | HOLDS | NIT | Recover does raise `capability` when the stored host contribution does not match the running host (`src/workspace/maintenance/wakeflow-maintenance-execution-transaction.ts:262-275,795`; mapped at `maintain-workspace.ts:549`), and in that case "preview again" does not help. But reaching it needs a maintenance started on one host, interrupted, then recovered from the other host: two hosts plus a crash, so not ordinary. |
| E02 | MUST-FIX | HOLDS | NIT | Recovering an operation whose intent is already retired gives `recovery-required/intent` with the same `details.operationId` (`wakeflow-maintenance-execution-transaction.ts:776-777`; `maintain-workspace.ts:553,566-575`), so the note points back into recover. Getting there needs two Controllers racing, or a recover whose response was lost. Neither is ordinary, and the code guidance's "then read status again" ends the loop. |
| D03 | NIT | HOLDS | NIT | Only accept, rework and request-another-attempt need `userAnswer` (`src/capabilities/result-review/decide.ts:381-385,409-416`). The skill states it exactly (`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:210-218`). |
| D07 | NIT | HOLDS | NIT | `permissionMode` is one value for all roles; model and effort are per role (`src/hosts/claude-code/claude-code-window-launch-instructions.ts:123-138`). The schema shape shows the single enum next to the sentence. |
| D12 | NIT | HOLDS | NIT | Recover retires a creation that can no longer claim its package and refuses with `creation-abandoned` (`src/capabilities/demand/service.ts:517-552`). This needs a crash plus a withdrawal; the refusal note explains it. |
| D18 | NIT | HOLDS | NIT | The record must be a `user-prompt-submit` record, and the window opens at the envelope's `preparedAt`, not `issuedAt` (`src/capabilities/delivery/service.ts:1698,1721-1723,1742`; `decide.ts:109-112`). The skill names the right record (`planning-and-delivery.md:352-354`). |
| D23 | NIT | HOLDS | NIT | A same-key, same-body request replays before the revision check (`src/governance/demand/demand-append.ts:313-330`). The tool description says "same key and body replays" first, so an unchanged retry lands right. |
| D31 | NIT | HOLDS | NIT | Inspect returns relative paths: `pathFromWorkspaceRoot` and `configuredPlacement` (`src/capabilities/endpoint/service.ts:933-936,1312-1316`). It is a disclosure claim; no agent step depends on it. |
| E03 | NIT | HOLDS | NIT | On `maintenance-recovery-artifact-mismatch` the refusal also carries `writerVersion` (`maintain-workspace.ts:557-575`). Reaching it needs an upgrade over an interrupted apply. The linked `workspace-maintenance.md:173` gives the version switch. |
| E06 | NIT | HOLDS | NIT | `invalid-request/worktree-receipt-required` carries neither `details.schema` nor `causeReason` (`src/capabilities/endpoint/decide.ts:196-197`). The reason and path still name the fix. |
| E09 | NIT | HOLDS | NIT | `wakeflow_record_delivery_outcome` compares against the current generation only (`src/capabilities/delivery/service.ts:1681-1682`); import also accepts earlier recorded fences (`src/capabilities/result-review/service.ts:543-551`). The note covers only the import case. To hit the other case, an agent has to reuse a stale digest after a rearm, and the rearm result holds the new digest. |
| E12 | NIT | HOLDS | NIT | A pending lifecycle journal also reserves the pod as `pod-busy` (`src/governance/demand/publication/demand-active-guard.ts:350-363`). This is a crash path; "complete, cancel or recover that one" still applies. |
| E15 | NIT | HOLDS | NIT | A quick-Demand replay refuses `package-claim` when another pod's Demand has claimed the package (`src/entrypoints/wakeflow-public-mcp-quick-demand.ts:629-631`, reason from the first blocker at `:269`). That needs an interruption plus a second Controller, so the path is not ordinary. |
| E19 | NIT | NARROWER | NIT | A dangling link reads as missing, so the checkout counts `absent`, not unknown (`src/foundation/filesystem/absolute-node-observation.ts:96-101`; `src/governance/pod/pod-worktree-receipts.ts:848-855`). Only a link loop (ELOOP) or an access error gives `unknown`. Status shows the state either way. |

## Wordings (replace, do not add)

- D01, `wakeflow-maintenance-public-request.schema.json:352`:
  "Surface root relative to the workspace root, inside it or at most one `../` up (`Design`, `../Design`)."
- D02, same file `:369`:
  "Required for external-owned surfaces; left out for wakeflow-managed."

## Notes

- The D01 refusal is not self-explaining. `details.at` names the entry, but the schema pattern's detail is dropped where
  `parseWakeflowConfig` fails with `schema` and only a path (`wakeflow-config.ts:544`). A one-line wording fix is still
  the smallest change. Making the refusal carry the rule would be a code change for the next version's plan.
- E01 and E02 are real gaps in the refusal reference, but only on two-host or racing or crash paths. They are worth a
  line each once their wording budget allows. They are not blockers.
- E19's wording could read "(an access error or a link loop)", but at NIT this is optional.

## Numbers

- Of the 17 checked, hold or hold narrower: **17** (16 HOLDS, 1 NARROWER, 0 REFUTED).
- Auditor's five above-NIT grades I keep: **2** (D01, D02). D04, E01 and E02 go down to NIT.
- Of the twelve sampled NITs, graded higher by me: **0**.
