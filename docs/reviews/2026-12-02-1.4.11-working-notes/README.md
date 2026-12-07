# 1.4.11 的工作笔记（原始）

计划的挑错、三件测量、三份设计说明及其挑错与维护者的决定、各批的独立评审、1.4.10 上真实环境走查的笔记。原样归档的工作笔记，以计划 [2026-12-02-1.4.11-plan.md](../2026-12-02-1.4.11-plan.md) 与门日志为准；`*-maintainer-decisions.md` 是各批实际照做的决定。

| 文件 | 标题 | 行数 |
| --- | --- | --- |
| [plan-critique.md](./plan-critique.md) | Critique of the 1.4.11 plan draft (adversarial, read-only) | 160 |
| [m1-capture-notes.md](./m1-capture-notes.md) | M1 capture: which inputs carry the current permission mode, effort and model | 85 |
| [m4-result-limit-notes.md](./m4-result-limit-notes.md) | M4: how large a requirement preview result can be before the host stops giving it inline (2026-12-02) | 69 |
| [skill-discovery-notes.md](./skill-discovery-notes.md) | Skill discovery per role window (capture 2026-12-02, Claude Code v2.1.333) | 59 |
| [b2-design-note.md](./b2-design-note.md) | B2 设计说明：会话里改过的取值在恢复与重开时保留 | 200 |
| [b2-design-critique.md](./b2-design-critique.md) | B2 design critique (adversarial, read-only) | 130 |
| [b2-maintainer-decisions.md](./b2-maintainer-decisions.md) | B2: the maintainer's decisions on the design note (2026-12-02) | 113 |
| [b4-design-note.md](./b4-design-note.md) | B4 设计说明：写错的测试步骤的出路，与摘要上限 | 200 |
| [b4-design-critique.md](./b4-design-critique.md) | B4 design note: adversarial critique | 130 |
| [b4-maintainer-decisions.md](./b4-maintainer-decisions.md) | B4: the maintainer's decisions on the design note (2026-12-02) | 69 |
| [t2-design-note.md](./t2-design-note.md) | T2 设计说明：现场一轮的判定可以重复（`wf live check`） | 180 |
| [t2-maintainer-decisions.md](./t2-maintainer-decisions.md) | T2: the maintainer's decisions on the design note (2026-12-03) | 28 |
| [t1-review.md](./t1-review.md) | Review of batch T1 (measurement tooling), uncommitted tree on dev/1.4.11 | 88 |
| [b1-review.md](./b1-review.md) | Review of batch B1 (1.4.11): uncommitted change set on dev/1.4.11, base HEAD 17e9ae42 | 109 |
| [b2-review.md](./b2-review.md) | B2 review (independent; uncommitted tree on `dev/1.4.11` at `54add73a`) | 120 |
| [b3-review.md](./b3-review.md) | Review of batch B3 (1.4.11, uncommitted on `dev/1.4.11`): L37 switched window, L38 phrases | 110 |
| [b3-review-2.md](./b3-review-2.md) | Review 2 of batch B3 (1.4.11): the ended-conversation fix and the `window-session-switched` refusal (read-only, nothing edited) | 80 |
| [b4-review.md](./b4-review.md) | B4 independent review (uncommitted tree on `dev/1.4.11`, HEAD 56085d22) | 123 |
| [b5-review.md](./b5-review.md) | 1.4.11 B5 - independent review (2026-12-02) | 120 |
| [b6-review.md](./b6-review.md) | B6 review (uncommitted tree on `dev/1.4.11`, 35 modified + 1 untracked) - independent reviewer | 90 |
| [real-env-walk-notes.md](./real-env-walk-notes.md) | 1.4.10 real-environment Demand walk (tmux, WakeflowTestWorkspace9) | 137 |
| [t2-review.md](./t2-review.md) | Independent review of 1.4.11 batch T2, commit c4b226f5 (`wf live mark` / `wf live check`) | 119 |
| [t2-review-decisions.md](./t2-review-decisions.md) | Batch T2: the maintainer's decisions on the independent review (2026-12-05) | 81 |
| [t2-live-rows.md](./t2-live-rows.md) | 1.4.11 live rows: what the three rounds still need (read-only compilation, 2026-12-05) | 230 |
| [t2-live-rows-decisions.md](./t2-live-rows-decisions.md) | Batch T2: the maintainer's decisions on the live rows (2026-12-05) | 50 |
| [t2-fix-handback.md](./t2-fix-handback.md) | T2 fix round: hand-back (2026-12-06) | 66 |
| [t2-fix-review.md](./t2-fix-review.md) | Independent review of the T2 fix round (uncommitted tree on dev/1.4.11, 2026-12-06) | 80 |
| [t2-fix-review-decisions.md](./t2-fix-review-decisions.md) | T2 fix round: the maintainer's decisions on its independent review (2026-12-06) | 42 |
| [t2-fix-review-2.md](./t2-fix-review-2.md) | Second look at the T2 fix round, from commit 63651c88 (read-only, committed bytes only, 2026-12-06) | 40 |
| [t2-fix-review-2-decisions.md](./t2-fix-review-2-decisions.md) | T2 fixes, second look: the maintainer's decisions (2026-12-06) | 24 |
| [b7a-review.md](./b7a-review.md) | B7a independent review (1.4.11, uncommitted, 94 files) - 2026-12-05 | 140 |
| [b7a-review-decisions.md](./b7a-review-decisions.md) | Batch B7a: the maintainer's decisions on the independent review (2026-12-05) | 72 |
| [b7a-review-2.md](./b7a-review-2.md) | B7a fix round - second review (2026-12-05) | 69 |
| [b7a-review-2-decisions.md](./b7a-review-2-decisions.md) | Batch B7a: the maintainer's decisions on the second review (2026-12-05) | 21 |
| [b7b-review.md](./b7b-review.md) | 1.4.11 batch B7b - independent review (HEAD 63651c88 plus the uncommitted batch, read 2026-12-06) | 140 |
| [b7b-review-decisions.md](./b7b-review-decisions.md) | B7b review: the maintainer's decisions (2026-12-06) | 41 |
| [b22-reproduction.md](./b22-reproduction.md) | B22 reproduction (1.4.11) - notes | 130 |
| [old-artifact-check.md](./old-artifact-check.md) | Does the 1.4.10 artifact read what 1.4.11 writes? - check notes (2026-12-06) | 89 |
