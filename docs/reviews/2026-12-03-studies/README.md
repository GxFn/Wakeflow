# 2026-12-03 的只读调研与按线路的评审（原始笔记）

28 份由 agent 写下的英文工作笔记，原样归档：8 项为 1.4.12 与 Design/Test 第二阶段准备的调研（s1–s8，其中 s1 是 1.4.11 的整版评审，已转成批 B6），14 条按功能与线路的评审（L01–L14，代码、出厂文字与测试一起从第一步读到最后一步），6 项另选的调研（o1–o6）。它们是证据附录，不是结论：每条发现在采用之前要对照代码核实，按线路的评审所依据的是 B5 之后、B6 之前已提交的状态。`line-review-brief.md` 是 14 条线路共用的评审说明。

| 文件 | 标题 | 行数 |
| --- | --- | --- |
| [s1-integration-review.md](./s1-integration-review.md) | S1 - whole-branch integration review of 1.4.11 (committed `main..6c2de1ae`) | 214 |
| [s2-out-of-process-readers.md](./s2-out-of-process-readers.md) | S2 - Out-of-process readers: one reading per kind (design study for 1.4.12) | 185 |
| [s3-one-archive-reader.md](./s3-one-archive-reader.md) | S3 - One archive reader for 1.4.12 (design study) | 229 |
| [s4-next-names-planning.md](./s4-next-names-planning.md) | S4 - `next` names planning, and other under-projections (1.4.12 design study) | 215 |
| [s5-agent-text-pruning.md](./s5-agent-text-pruning.md) | S5 - Pruning the shipped agent text (read-only study of HEAD 6c2de1ae, `dev/1.4.11`) | 149 |
| [s6-design-test-stage2.md](./s6-design-test-stage2.md) | Study S6: Design/Test stage 2 under the optional-skill frame | 164 |
| [s7-own-observations.md](./s7-own-observations.md) | S7: what Wakeflow should record of its own acts and of what it observes | 163 |
| [s8-property-differential-tests.md](./s8-property-differential-tests.md) | S8 - Property-based and differential tests: where they pay (study for 1.4.12) | 253 |
| [o1-first-time-user.md](./o1-first-time-user.md) | O1 - Wakeflow read by someone who has never used it | 230 |
| [o2-test-suite-health.md](./o2-test-suite-health.md) | O2 — The test suite as a system (committed state `857a9c9c`, `dev/1.4.11`) | 240 |
| [o3-docs-hygiene.md](./o3-docs-hygiene.md) | Documentation system audit (committed state, `dev/1.4.11` at `857a9c9c`, 2026-12-03) | 255 |
| [o4-evals-from-incidents.md](./o4-evals-from-incidents.md) | O4 - Evaluating Wakeflow's agents from Wakeflow's own incidents | 260 |
| [o5-verifiable-ledger.md](./o5-verifiable-ledger.md) | O5 - A record of work that someone who was not there can verify | 138 |
| [o6-cost-of-a-demand.md](./o6-cost-of-a-demand.md) | O6 - What one Demand costs (context, calls, files, time) and where it could cost less | 240 |
| [line-review-brief.md](./line-review-brief.md) | Line review — shared brief | 65 |
| [L01-init-and-maintenance.md](./L01-init-and-maintenance.md) | L01 - Workspace initialization and maintenance (committed state, `dev/1.4.11` HEAD 857a9c9c) | 187 |
| [L02-plugin-update.md](./L02-plugin-update.md) | L02 - The plugin is updated under a workspace in use | 185 |
| [L03-window-lifecycle-tmux.md](./L03-window-lifecycle-tmux.md) | L03 - The life of a window on the tmux transport | 198 |
| [L04-window-lifecycle-desktop.md](./L04-window-lifecycle-desktop.md) | L04 - The life of a window on the desktop-session transport | 198 |
| [L05-requirement-authoring.md](./L05-requirement-authoring.md) | L05 - A requirement, from a conversation to the board (and the quick Demand) | 206 |
| [L06-claim-and-planning.md](./L06-claim-and-planning.md) | L06 - From a published requirement to planned work (claim and planning) | 196 |
| [L07-delivery-and-landing.md](./L07-delivery-and-landing.md) | L07 - A delivery: permit, send, landing, outcome, rearm, target, callback, wake-up, nudge | 173 |
| [L08-result-and-review.md](./L08-result-and-review.md) | L08 - An implementation result and its review | 191 |
| [L09-test-half.md](./L09-test-half.md) | L09 - The test half of a Demand (real-environment) | 185 |
| [L10-completion-archive-continuation.md](./L10-completion-archive-continuation.md) | L10 - The end of a Demand and what follows (line review) | 208 |
| [L11-pods-and-worktrees.md](./L11-pods-and-worktrees.md) | L11 - Pods and parallel work (worktree pods) | 191 |
| [L12-status-next-verify.md](./L12-status-next-verify.md) | L12 - How the workspace reports on itself (status, `next`, verify, inspect_board, /status, /next) | 225 |
| [L13-codex-host.md](./L13-codex-host.md) | L13 - The Codex host, end to end | 234 |
| [L14-boundaries-and-security.md](./L14-boundaries-and-security.md) | L14 — Boundaries between roles, and what a window could do that it should not | 176 |

## 对按线路评审的核实（2026-12-03）

七个 agent 各取两条线路，逐条顺着代码试图推翻其中的缺陷、死路与矛盾，给出确认、部分成立、推翻或说不清，并标上后果、正常使用能否撞到、是否在本版改过的代码里与修法大小。约 150 条里推翻 2 条（都已被批 B6 修掉），约 25 条部分成立。`verify-brief.md` 是七个核实共用的说明。

| 文件 | 标题 | 行数 |
| --- | --- | --- |
| [verify-brief.md](./verify-brief.md) | Verifying the findings of the line reviews — shared brief | 51 |
| [V1-L01-L11.md](./V1-L01-L11.md) | V1 - verification of L01 (init and maintenance) and L11 (pods and worktrees) | 168 |
| [V2-L02-L03.md](./V2-L02-L03.md) | V2 - Verification of L02 (plugin update) and L03 (tmux window lifecycle) | 209 |
| [V3-L04-L13.md](./V3-L04-L13.md) | V3 - Verification of L04 (desktop window life) and L13 (Codex host) | 220 |
| [V4-L05-L06.md](./V4-L05-L06.md) | V4 - Verification of L05 (requirement authoring) and L06 (claim and planning) | 176 |
| [V5-L07-L08.md](./V5-L07-L08.md) | V5 - verification of L07 (delivery and landing) and L08 (result and review) | 196 |
| [V6-L09-L10.md](./V6-L09-L10.md) | V6 - Verification of L09 (test half) and L10 (completion, archive, continuation) | 160 |
| [V7-L12-L14.md](./V7-L12-L14.md) | V7 - verification of L12 (status, next, verify) and L14 (boundaries and security) | 212 |

## 各行的去处（2026-12-07，1.4.12 第 D0 批第 3 部分）

核实过的每一行现在落在哪里——1.4.11 已修、1.4.12 的哪一批、按路线图的规则挪到哪一版，或者不处理。由一个 agent 起草，另一个没有写它的 agent 逐行复核，待定的行由维护者定；登记到以后的行在登记簿的 U 节各有一条。

| 文件 | 标题 | 行数 |
| --- | --- | --- |
| [D0-row-dispositions.md](./D0-row-dispositions.md) | 1.4.11 逐行复核各行的去处（1.4.12 第 D0 批第 3 部分） | 364 |
