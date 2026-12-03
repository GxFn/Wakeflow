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
