# 1.4.12 的工作笔记（原始）

各批的设计说明、对它的挑错、维护者的决定与独立评审。原样归档的工作笔记，以路线 [2026-12-05-roadmap-after-1.4.11.md](../2026-12-05-roadmap-after-1.4.11.md) 第 3 节与门日志为准；`*-decisions.md` 是各批实际照做的决定。评审里的行号是评审当时那一道工作树上的行号。

| 文件 | 标题 | 行数 |
| --- | --- | --- |
| [d0-1-review.md](./d0-1-review.md) | 1.4.12 D0 part 1 - independent review (register made true) | 200 |
| [d0-2-review.md](./d0-2-review.md) | 1.4.12 D0 part 2 - independent review (reference documents against the code) | 169 |
| [d0-3-review.md](./d0-3-review.md) | 1.4.12 D0 part 3 - independent review (row dispositions) | 230 |
| [e1-step-states-design.md](./e1-step-states-design.md) | 1.4.12 第 E1 批设计：测试步骤的三种状态（H29）与同一原因的停止规则（H30） | 252 |
| [e1-step-states-critique.md](./e1-step-states-critique.md) | Critique of the E1 step-states design (adversarial, read-only) | 147 |
| [e1-step-states-decisions.md](./e1-step-states-decisions.md) | E1 (H29 + H30): the maintainer's decisions on the design note (2026-12-07) | 115 |
| [t0a-review.md](./t0a-review.md) | 1.4.12 T0a - independent review (property and differential tests, the gate's seed) | 169 |
| [t0a-second-look.md](./t0a-second-look.md) | 1.4.12 T0a - second look at the fix pass | 110 |
| [t0b-review.md](./t0b-review.md) | 1.4.12 T0b - independent review (hook record producibility contract, observed fixture, helper join) | 169 |
| [t0b-second-look.md](./t0b-second-look.md) | 1.4.12 T0b - second look at the fix pass | 87 |
| [e3-design.md](./e3-design.md) | 1.4.12 batch E3 - design note: windows, pods and the desktop transport | 335 |
| [e3-critique.md](./e3-critique.md) | Critique of the E3 design note (adversarial, read-only) | 220 |
| [e3-decisions.md](./e3-decisions.md) | E3: the maintainer's decisions on the design note and its critique (2026-12-07) | 130 |
| [e3-caller-records.md](./e3-caller-records.md) | E3a fact check: has a worktree pod's Controller ever been recognised by the server? | 99 |
| [codex-host-worktree-study.md](./codex-host-worktree-study.md) | Codex host and product worktrees - what the host can do today (read-only study, 2026-12-07) | 114 |
| [e3a-probe-notes.md](./e3a-probe-notes.md) | E3a probe on tmux: what the server resolves a second pod's Controller as (times in UTC) | 135 |
| [n1-review.md](./n1-review.md) | 1.4.12 N1 - independent review (the planning gap on the route and the choice of next) | 178 |
| [n1-second-look.md](./n1-second-look.md) | 1.4.12 N1 - second look at the fix pass | 130 |
| [e1b-review.md](./e1b-review.md) | 第 E1b 批（测试步骤的三种状态）的独立评审：1 处必须改（取代报告抹掉沿用步骤的失败记录）、3 处应改、4 处小问题 | 200 |
| [e1b-second-look.md](./e1b-second-look.md) | 第 E1b 批改正之后的复看：再改一处才落地（取代规则对 needs-review 的报告没有测试） | 81 |
| [e2b-review.md](./e2b-review.md) | 第 E2b 批（需求发布与初始化的十行）的独立评审：5 处必须改（摘要说撤回而应用不撤回、已落地的 supplement 重放被拦、一句对完成与取消说错的文字、一条不属实的理由、两个测试的分级）、8 处应改、10 处小问题 | 181 |
| [e2b-second-look.md](./e2b-second-look.md) | 第 E2b 批改正之后的复看：可以落地，四条备注（发布的 recover 不核对确认过的处置，两处措辞，给 E2a 的五点） | 141 |
| [t0c-measurement.md](./t0c-measurement.md) | 第 T0c 批的测量：一个不认识任何一行的测试能不能自己发现“没有下一步”（24 行的尺子，三层各看见多少，建议只建窗口步骤对准入的那一个） | 243 |
| [t0c-test-review.md](./t0c-test-review.md) | 第 T0c 批（步骤对准入的测试）的独立评审：2 处必须改（记结局那一步没有路由的绑定前提；状态里没有“发出去了、没落地”一维）、3 处应改、4 处小问题 | 163 |
| [t0c-test-second-look.md](./t0c-test-second-look.md) | 第 T0c 批改正之后的复看：再改三处才落地（第二次记结局的处置；给 E1a 与 E3b 的笔记） | 148 |
| [r-review.md](./r-review.md) | 第 R 批（用量行记下工具说了什么）的独立评审：3 处必须改（槽里的仓库部分与裁决 4 不合、第二个读者把 verify 的 next 当成 Demand 的一步、新测试写了 hook 记录约定拒绝的记录）、3 处应改、5 处小问题 | 180 |
| [r-second-look.md](./r-second-look.md) | 第 R 批改正之后的复看：再改四处才落地（槽的窗口离开配置之后数到别的窗口、补记里一句错的话、建立 Demand 的应用那一行不带 Demand、三个没有测试能发现的筛子） | 145 |
| [tooling-review.md](./tooling-review.md) | 工具线（时间去向表、现场判定的读取范围、分级工具）的独立评审：3 处必须改（被工具结束的一轮不算结束、七条没有测试能发现的规则）、5 处应改、6 处小问题 | 172 |
| [tooling-second-look.md](./tooling-second-look.md) | 工具线改正之后的复看：再改两处才落地（断流的错误条目算作重发的请求；等待的起点没有测试能发现） | 148 |
| [n2-review.md](./n2-review.md) | 第 N2 批的独立评审（补记之前的那一份）：1 处必须改、5 处应改、7 处小问题 | 180 |
| [n2-second-look.md](./n2-second-look.md) | 第 N2 批改正之后的复看（补记第一次被看）：再改一处才落地（答过的目标在别的上报等回答时照常再决定） | 166 |
| [e1a-review-a.md](./e1a-review-a.md) | 第 E1a 批的独立评审 A（第 1 至 3 项：留下的认领、换窗口之后的再准备、催促）：0 处必须改、4 处应改、9 处小问题 | 175 |
| [e1a-review-b.md](./e1a-review-b.md) | 第 E1a 批的独立评审 B（第 4 至 11 项与文字：完成记录、提交证据、接受、判断、提示容量、阻塞项、观察器、账本）：0 处必须改、4 处应改、5 处小问题 | 198 |
| [e1a-second-look-a.md](./e1a-second-look-a.md) | 第 E1a 批改正第一步之后的复看 A：再改两处才落地（`binding-changed` 的说明丢了它原本的情形；“先前的会话”只有一处反面的断言） | 149 |
| [e1a-second-look-b.md](./e1a-second-look-b.md) | 第 E1a 批改正第一步之后的复看 B：再改三处才落地（步骤全部通过的测试结果在 `session-replaced` 里没有出路；清空链超过八步；服务里三条规则没有测试） | 148 |
| [e1c-design.md](./e1c-design.md) | E1c 的设计说明：完成记录到不了时的出口（H41） | 218 |
| [e1c-review.md](./e1c-review.md) | E1c 的独立评审 | 172 |
| [e1c-second-look.md](./e1c-second-look.md) | E1c 的复看 | 68 |
| [e2a-review-a.md](./e2a-review-a.md) | E2a 的独立评审 A：status、next 与 verify | 177 |
| [e2a-review-b.md](./e2a-review-b.md) | E2a 的独立评审 B：续接之后再关闭 | 199 |
| [e2a-second-look-a.md](./e2a-second-look-a.md) | E2a 第三步之后的复看 A：再改两处才落地 | 47 |
| [e2a-second-look-b.md](./e2a-second-look-b.md) | E2a 第三步之后的复看 B：再改两处才落地 | 77 |
| [e3b-review.md](./e3b-review.md) | E3b 的独立评审：窗口判断与端点的 next | 175 |
| [e3b-second-look.md](./e3b-second-look.md) | E3b 修改之后的复看：可以落地 | 59 |
| [e3a-review.md](./e3a-review.md) | E3a 的独立评审：调用者的 pod | 178 |
| [e3a-second-look.md](./e3a-second-look.md) | E3a 修改之后的复看：再改两处才落地 | 59 |
| [e3c-review.md](./e3c-review.md) | E3c 的独立评审：两个助手、desktop 的步骤与 H40 | 170 |
| [e3c-second-look.md](./e3c-second-look.md) | E3c 修改之后的复看：再改两处才落地 | 68 |
| [e3c-review-codex.md](./e3c-review-codex.md) | E3c 的第二份评审（另一家模型，同一份初版补丁）：定级偏高，取了一处行为与四个测试 | 157 |
| [e3c-step3-second-look-codex.md](./e3c-step3-second-look-codex.md) | E3c 最后一轮的复看（另一家模型）：可以落地 | 30 |
| [e3d-review.md](./e3d-review.md) | E3d 的独立评审：pod 的步骤与 status | 179 |
| [e3d-review-codex.md](./e3d-review-codex.md) | E3d 的第二份评审（另一家模型，同一份初版补丁）：定级偏高，取了一处行为与测试分级 | 106 |
| [e3d-step3-second-look.md](./e3d-step3-second-look.md) | E3d 第三步（另一家模型做的移动与修改）的复看：可以落地 | 59 |
| [e2b-codex-differential.md](./e2b-codex-differential.md) | E2b 的同题对照：另一家模型的整批初版对已落地的提交（只读，没有运行） | 72 |
| [wfcodex-port-review.md](./wfcodex-port-review.md) | `wf codex` 移植的独立评审：固定点与原脚本一致，再改两处落地 | 34 |
| [cross-host-study.md](./cross-host-study.md) | 一个工作区跨 Claude Code 与 Codex 客户端：两个宿主各有什么对外入口（只读研究，2026-12-11；登记簿 K34） | 113 |
| [text-sweep-verified-a.md](./text-sweep-verified-a.md) | 发货文字清查的核实（一）：Controller 主流程、规划与投递、评审与完成、证据——31 条里 30 条成立，1 处必须改 | 343 |
| [text-sweep-verified-b.md](./text-sweep-verified-b.md) | 发货文字清查的核实（二）：窗口与 pod、desktop、维护、首次运行——35 条里 34 条成立，2 处必须改 | 190 |
| [text-sweep-verified-c.md](./text-sweep-verified-c.md) | 发货文字清查的核实（三）：Design、Target、Test、命令与 README，附第一次读的人的通读 9 条——33 条都成立 | 241 |
| [text-sweep-second-look.md](./text-sweep-second-look.md) | 发货文字修改之后的复看：108 条全部改到，再改一处落地 | 120 |
| [w-rounds-review.md](./w-rounds-review.md) | W 批三份现场一轮的行文件的独立评审：1 处必须改、3 处应改，改四处落地 | 123 |
| [text-audit2-d.md](./text-audit2-d.md) | 第二轮清查（一）：公开工具与 Schema 的说明对代码——34 条，定在小问题之上的 3 条 | 108 |
| [text-audit2-e.md](./text-audit2-e.md) | 第二轮清查（二）：拒绝参考对代码——20 条，定在小问题之上的 2 条 | 65 |
| [text-audit2-verified.md](./text-audit2-verified.md) | 第二轮清查的核实：查 17 条全部成立，5 条高定级里留下 2 条必须改（登记簿 H56） | 46 |
| [text-audit2-f.md](./text-audit2-f.md) | 第二轮清查（三）：窗口收到的提示与托管文字对代码——10 条，1 条应改 | 43 |
| [text-audit2-g.md](./text-audit2-g.md) | 第二轮清查（四）：两个 helper 的输出对描述它们的参考——34 条，定在小问题之上的 3 条 | 74 |
| [text-audit2-verified-fg.md](./text-audit2-verified-fg.md) | 上两份的核实：查 16 条全部成立，留下 2 条应改（登记簿 H57） | 49 |
| [w-tmux-triage-codex.md](./w-tmux-triage-codex.md) | tmux 一轮的异常追查：14 条，材料不足 4、模型失误 8、宿主 1、判断不了 1；1 条应改（登记簿 H58），3 条并为 H59 | 116 |
| [w-check-links-review.md](./w-check-links-review.md) | 现场检查器清空链修正（`6d9ca1b9`）的独立评审：没有小问题以上的发现，4 条小问题取 3 条 | 62 |
| [w-tmux-steps-codex.md](./w-tmux-steps-codex.md) | tmux 一轮里 Controller 每一步的耗时：按种类、按轮、按窗口操作，K30、K32、K33 的读数 | 94 |
| [w-desktop-round-notes.md](./w-desktop-round-notes.md) | desktop 现场一轮驱动者的逐行笔记（原文，UTC 时刻）：12 行各自的记录读数、现场陈述的回答、暂停与恢复、判定的结果（门日志 §13.382） | 334 |
