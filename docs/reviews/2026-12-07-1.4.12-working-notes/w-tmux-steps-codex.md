# 1.4.12 tmux 一轮里 Controller 每一步的耗时（Codex 的统计）

K30、K32、K33 的读数（门日志 §13.381）。数据是主会话从这一轮两个 Controller 会话的记录里导出的一张表（906 行，只有步骤的种类与秒数，没有文字与标识；只在本地，没有提交），S2 是主 Controller，S1 是工作树 pod 的 Controller，窗口都开在 `high` 上。`brief/tmux-steps.tsv` 指那张表，`brief/w-steps-brief.md` 指任务书。主会话抽查过：615 次调用、之前的模型时间中位数 3.3 秒、几种调用的中位数、关窗紧接开窗 5 次共 13.7 秒、打标识紧接催促 1 次，全部一致。表里一处三行共用 186.8 秒，是主 Controller 发给模型的一次请求没有回音、重发之后继续，与 Wakeflow 无关。第 6 节的对照以登记簿 K30 的补记为准：那里用的是驱动者的秒表，与上一版同一种量法。

## 1. Time by kind · 1.4.12 tmux
Kind|Rows|Before median / p90 (s)|Run median / p90 (s)|Kind|Rows|Before median / p90 (s)|Run median / p90 (s)
---|---:|---:|---:|---|---:|---:|---:
bash:other|86|3 / 6.1|1.6 / 6|w:replace|10|4.4 / 5.22|5.5 / 8.38
h:--help|1|2.2 / 2.2|1.6 / 1.6|wf:cancel_demand:apply|3|4.6 / 4.76|3.1 / 4.22
h:close|17|3.3 / 7.4|2.4 / 4.22|wf:cancel_demand:preview|3|2.9 / 2.98|1.4 / 2.84
h:deliver|17|3.7 / 4.38|2.7 / 3.44|wf:complete_demand:apply|1|2.9 / 2.9|4.9 / 4.9
h:launch|16|2.25 / 2.65|3.45 / 6.15|wf:continue_demand:apply|2|4.25 / 4.53|2.3 / 2.78
h:mark|22|1.95 / 2.3|1.9 / 2.86|wf:continue_demand:preview|2|5.6 / 7.04|1.4 / 1.56
h:nudge|5|2.3 / 2.56|1.9 / 2.16|wf:create_demand:apply|4|8.5 / 13.67|2.85 / 3.3
h:panes|58|3.2 / 4.86|1.8 / 6.34|wf:create_demand:preview|2|4.15 / 4.27|0.65 / 0.69
h:rebind|3|2.5 / 2.66|2.2 / 3|wf:inspect_board|8|2.9 / 4.48|1 / 1.91
h:resume|9|2.6 / 3.42|2.9 / 4.44|wf:inspect_target_result_review|21|2.8 / 4.8|2.1 / 4
host:CronCreate|18|3.35 / 4.72|1.25 / 1.97|wf:plan_target_task|7|20 / 28.24|2 / 3.44
host:CronDelete|15|2.3 / 3.16|1.3 / 2.66|wf:pod:apply|3|3.4 / 5|2.5 / 2.58
host:Read|1|2.1 / 2.1|1.4 / 1.4|wf:pod:preview|3|3.4 / 5.64|1.3 / 2.1
host:Skill|3|2.2 / 2.52|2.2 / 6.52|wf:prepare_delivery|10|9.6 / 10.78|4.5 / 5.3
host:ToolSearch|48|2.6 / 4.49|1.3 / 1.93|wf:quick_demand:apply|7|5.4 / 6.92|6.8 / 8.08
host:Write|20|10.05 / 13.78|1.35 / 2.01|wf:quick_demand:preview|11|4.6 / 6.5|1.4 / 2.2
say|183|4.2 / 11.72|—|wf:rearm_delivery|1|3.7 / 3.7|1.5 / 1.5
turn-start|108|—|—|wf:record_delivery_outcome|18|4.4 / 5.51|1.8 / 4.66
w:decommission|8|4.15 / 5.06|2.35 / 3.8|wf:record_implementation_review_decision:accept|11|13 / 24.6|4.8 / 5.8
w:inspect|70|3.4 / 6.23|5.5 / 8.65|wf:record_implementation_review_decision:escalate|3|28.8 / 28.8|2.7 / 4.62
w:register|8|3.15 / 4.29|4.05 / 6.46|wf:record_test_review_decision:accept|1|13.4 / 13.4|2.9 / 2.9
w:release-claim|1|6.2 / 6.2|5.6 / 5.6|wf:status|47|2.8 / 5.4|3.8 / 8.04
w:relocate|4|4.6 / 5.88|3.25 / 3.44|wf:verify|7|2.5 / 4.7|6 / 9.7
> From `brief/tmux-steps.tsv:1–907`, h = helper, w = wf:register_window_binding. Percentiles interpolate sorted values at (n−1)p. Dashes here mean unrecorded. Across 615 tool calls, median before was 3.3 s. Text generation appears in say. Runs can overlap and helper runs include window waits.
## 2. Turns · seconds from prompt to last row
Statistic or rank|Wall|Calls|Σ before|Wall − Σ before|Composition (unmarked counts are one)
---|---:|---:|---:|---:|---
Median|36|5|29.8|7.35|100 turns
p90|89|9.2|70.56|21.93|Independent column percentiles
Longest|425|41|723.1|−298.1|8 each panes, inspect, close, decommission · 5 bash · 2 status · --help · ToolSearch · 11 say
2nd|223|28|152.9|70.1|6 inspect · 3 each close, launch, replace, mark · 2 each bash, verify, status · ToolSearch, panes, Write, resume · 4 say
3rd|201|25|122.5|78.5|5 each Write, launch, register, mark · 4 inspect · status · 5 say
4th|135|15|103.6|31.4|2 each inspect, launch, record_delivery_outcome · status, panes, close, Write, replace, mark, prepare_delivery, deliver, CronCreate · 6 say
5th|109|18|78.3|30.7|7 each panes, inspect · 3 bash · ToolSearch · 2 say
> Same-session starts in the same second count once. Includes 2 start-only turns at 0 s. Wall stops at issue for a final call. Σ before includes say, call counts exclude it.
> Shared inputs inflate sums. At `brief/tmux-steps.tsv:802–804` three rows each charge 186.8 s. The residual is negative in 9 turns and cannot measure tool runtime.
## 3. Window operations · median seconds
Sequence|Occurrences|Calls per occurrence (× frequency)|Wall|Σ before|Σ run
---|---:|---:|---:|---:|---:
Open · launch/register/mark|8|3|17.2|7.45|10.05
Reopen · close/launch/replace/mark|5|4 × 4, 5 × 1|34|13.8|14
Recover · resume/relocate/mark|3|3 × 2, 4 × 1|18.8|10.4|7.9
Recover + nudge|1|4|22.1|10.9|10.3
Adopt · rebind/replace/mark|3|3|16.9|8.6|9.4
Resume alone|4|1|6.4|2.55|4.05
Nudge alone|4|1|3.95|2.4|1.4
Close/decommission|8|2|12.85|7.75|4.85
Repeated launch|1|7|62.6|45.3|26.3
Release through mark|1|7|57.1|39|20.3
> By reading `docs/decisions/0035-layers-and-responsibilities.md:78–90`, spans start at first issue minus its before time and end at the last result. Includes intervening calls and say time. Overlap, whole-second timestamps and separate medians prevent addition.
> Counted 1 double resume as one recovery and 1 Write inside a reopen. Resume alone pools return and restart (`src/hosts/claude-code/claude-code-window-steps.ts:101–152`). Close/decommission is shown separately from §16.
> Excluded 2 earlier closes before panes. Kept 2 irregular spans separate from reopens (close through mark with 2 launches, release-claim through next prompt’s mark). Neither proves a full release/outcome/prepare sequence.
## 4. K32 · second helper’s before time in seconds
Pair|Consecutive calls · n / median / total|Consecutive rows · n / median / total|Pair|Consecutive calls · n / median / total|Consecutive rows · n / median / total
---|---:|---:|---|---:|---:
close → launch|5 / 2.2 / 13.7|4 / 2.15 / 8.8|mark → close|2 / 2.9 / 5.8|2 / 2.9 / 5.8
mark → nudge|1 / 1.8 / 1.8|1 / 1.8 / 1.8|mark → resume|1 / 3.3 / 3.3|1 / 3.3 / 3.3
panes → panes|7 / 1.6 / 15.7|7 / 1.6 / 15.7|nudge → panes|5 / 2.1 / 12|3 / 2.1 / 6.3
close → panes|2 / 2.7 / 5.4|1 / 2.9 / 2.9|resume → panes|2 / 3 / 6|1 / 3.8 / 3.8
mark → panes|3 / 2.6 / 7.3|1 / 2.6 / 2.6|resume → resume|1 / 3.5 / 3.5|1 / 3.5 / 3.5
> Within a turn, the consecutive-call counts skip say (`brief/tmux-steps.tsv:95–97`). Both break at any other tool. Pairs can cross windows or share inputs, so totals measure nominal savings only (`docs/references/open-items.md:1629–1630`).
## 5. K33 · mean calls / seconds per occurrence
Operation|Panes|Inspect before|Inspect after|Status
---|---:|---:|---:|---:
Open|—|1 / 8.18|—|0.25 / 2.17
Reopen|0.4 / 2|0.4 / 3.82|0.2 / 1.64|—
Recover|1.67 / 9.13|1 / 8.5|1 / 8.97|0.33 / 6.07
Recover + nudge|2 / 8.3|1 / 9.1|—|—
Adopt|1.33 / 6.8|1 / 7.97|0.67 / 4.67|—
Resume alone|1 / 4.88|0.75 / 7.25|0.5 / 4.8|0.25 / 2.65
Nudge alone|2 / 7.83|1 / 6.88|0.25 / 2.25|0.75 / 4.25
Close/decommission|1 / 4.89|1 / 7.16|—|0.25 / 24.65
Repeated launch|1 / 10.6|1 / 9.6|—|1 / 8.4
Release through mark|1 / 4.5|1 / 12.4|—|1 / 3.7
> Each cell divides surrounding calls and their Σ(before + run) by §3 occurrences, including zeros (—). Panes includes follow-ups. Assigned intervening checks to the next opening or closure, internal checks to §3, and batch totals once across like operations.
> Excluded 1 mixed batch’s shared context from attribution to 3 reopens and 1 resume. It had 1 panes / 8.2 s, 6 prior inspects / 88.4 s, 0 after and 2 status / 12.1 s (`brief/tmux-steps.tsv:240–272`).
> Status includes the shared 186.8 s interval during decommissioning. No window keys establish ownership or independent elapsed cost (`docs/references/open-items.md:1632–1633`).
## 6. K30 · closest whole turns
Activity|1.4.11 max|1.4.12 high (s)|Observed calls or gap
---|---:|---:|---
Status only|>2 min|6, 8, 17|0 exact. Status was the only Wakeflow call with ToolSearch and either Skill or CronDelete
One reopen|1–2 min|58, 89|One close/launch/replace/mark sequence each, the latter with an earlier close
One resume|1–2 min for reopen|38, 54, 59|One resume without relocation or another opening
Configuration and in-place restart|4–5 min|223|Write, resume, 28.4 s before bash, then 3 reopens (`brief/tmux-steps.tsv:240–272`)
Longest gap|No separate figure|425|186.8 s before calls resume during 8 decommissions, no resume helper (`brief/tmux-steps.tsv:782–834`)
> Not sure which turn restarted the Controller or changed configuration. Command arguments and target logs would settle it. These workloads cannot isolate effort.
> By reading `docs/references/open-items.md:1613–1620`, K30 reports max and plans xhigh. `brief/w-steps-brief.md:3–5` specifies high for this trace. The TSV does not record effort.
