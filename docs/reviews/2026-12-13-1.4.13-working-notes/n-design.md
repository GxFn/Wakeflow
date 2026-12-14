1. H62 建议归档后同轮读一次不带 `demandId` 的 `wakeflow_status`，由检查结果带着认下已清空的窗口。保留终态 `next`。
2. H64、H59 ③ 建议在汇报和操作处写明，创建与关闭 worktree pod 的 Controller 步骤归主 pod，保留全局列表和调用者自己的头项。
3. H59 ① 建议仅撤下同一 Demand 同一目标已过时的导入动作，补齐换绑后重新准备的说明。
4. H60 建议保留再做一遍的准入规则，单元报出最早可重做时刻，仅在重做只因未静满而被拒时标为可重试。
5. 请使用者裁决 O1 动作列表、O2 准备工具与请求说明、O3 评审单元与结果 Schema、O4 拒绝的可重试含义、O5 测试决定工具的说明。

## 1.4.13 N 批的边界

读到（by reading）｜范围按 `docs/reviews/2026-12-13-1.4.13-plan.md:45-49,58-60,68-80,181-193`。以下路径相对仓库，行号按本次副本。读到包括源码、测试所写的期望和上一轮的记载。推断包括拟改效果、预计先红的断言和手写行预算，均未运行。

读到｜`CLAUDE.md:39-87,130-150`、`docs/decisions/0035-layers-and-responsibilities.md:27-47,67,78-91`。核心据事件和认领判状态，hook 记录证明落地或结束，Controller 读证据、判断是否接受，Agent 执行宿主动作。任务包、身份、导入围栏、落地依据照旧，回调仅唤醒。推荐线不改传输、宿主步骤或持久合同。

推断｜以下每条路线都保留原来的归档、信封、认领、hook 和决定格式。旧程序照旧读历史，按自己的规则重算视图，不会从历史读到新提示。旧的封闭结果 Schema 校验新结果是另一件事，涉及加键处单列。估量按 `src/`（含手写 Schema）、测试、发货文字分列，替换句按净增行计，代码生成物另算。

## H62　归档收尾

读到｜`docs/references/open-items.md:1380-1384`、`docs/reviews/2026-12-07-1.4.12-working-notes/w-desktop-round-notes.md:71-89`。产品窗口持有工作时被清空，使用者选取消，Controller 预览、应用后就停了，下一次开口才认下接替会话。

读到｜`src/capabilities/demand/lifecycle.ts:894-905,1038-1052,1660-1695,1705-1745` 的 `terminalSpec` 共用变更出口，完成可以直接应用，取消先预览。仅取消在此释放本 Demand 的认领，然后退役活动根。`src/capabilities/demand/context.ts:149-161,185-200` 重新打开根，仍在则取 Demand 路由，已无则返回 `src/kernel/next-projection.ts:220-225` 的 `NO_NEXT`，无前沿、工具、阻塞，属主 `none`。不据此推出续接。

读到｜`src/application/observation/window-judgment.ts:283-289` 在清空且无认领时给 `adopt-session`。`src/capabilities/observation/decide.ts:321-345,560-569,634-665,689-700` 与 `src/kernel/next-projection.ts:170` 给出 `window-session-cleared`、`controller`、`wakeflow_register_window_binding`。列表的 `subject` 是窗口，头项不带它。制品、维护等能排在前面。

读到｜`src/capabilities/observation/service.ts:1820-1826,1850-1889,1943-1972,2043-2049` 两种读取都组装列表。带已归档的 id 返回回执，头项除恢复外为空。不带 id 才按调用者挑头。另有 `src/entrypoints/wakeflow-public-mcp-follow-up.ts:158-177` 把完成的 `next` 抄回接受结果。

**M1（维护者）建议用文字明确收尾顺序。** 归档回执触发一次工作区读取，从列表定位窗口，从新观察的 inspect 取动作。只处理这次清空遗留的接替，报告其余事项，保留原有合并、推送、另开需求的边界。代价是一次只读调用。预览、受阻和未完成的 `thenComplete` 不触发。中断仍先按 Demand 查恢复。公开结果、Schema、拒绝不变。约 0／10／+7 行。

**备选，改终态结果须使用者另裁。** 读到｜`src/capabilities/demand/lifecycle.ts:61-74,108-118,1677,2348` 引用 application 的 `afterMutationRefresh`、kernel 的恢复表和本切片 `./context`，打开时没有保留 host。`src/capabilities/demand/context.ts:35-36,50-59` 没有 host 或 caller，从 kernel 取 `NO_NEXT/NextProjection`，从 governance 取 `deriveDemandRouteNext`。`src/capabilities/observation/service.ts:62-95,149-172` 从 application 取 `observeWorkspace`、窗口事实与判断，从自己的 `./decide` 取列表与选头函数。`src/capabilities/observation/decide.ts:3-21` 也从 application 取 `earlierBindingPrepareNext`，从 kernel 取表与 `NO_NEXT`。两个能力切片无此互引。

推断｜`tooling/architecture/layer-map.cjs:12-41,76` 与 `.dependency-cruiser.cjs:119-124,155-159` 禁止横引。若抽共用的观察输入和排序，最低可放 `src/application/observation/`，不能把观察的 service 搬进 kernel。只搬 `nextFromActions` 得不到事实和调用者。

较小的代码走法是在已导入两个 `tool.ts` 的 `src/entrypoints/wakeflow-public-mcp-catalog.ts:7-15,44-45,56-62` 组合，仿 follow-up。只在完成、取消的归档变更返回后以同一 host、root、execution 调 `STATUS_TOOL`，用其 `next`，`thenComplete` 注入同一组合。预览、continue、带 id 的 status 不动。约 40／40／+2 行（下一步命令解释工作区头项，命令上限 +5）。形状和拒绝定义不变，头项改指工作区，连空闲也可指向 `requirement-authoring`（decide 第 579–583 行）。已提交后多一个可失败的读取，仍缺窗口 id，还得查列表，故舍。

**发货原句**

`assets/agent-text/skills/wakeflow-controller/SKILL.md:142`，Step 12 - Complete and archive，+2 行。
> In the turn that archives a Demand, read `wakeflow_status` once without
> `demandId` after completion or cancellation, including a successful `thenComplete`.

`assets/agent-text/commands/next.md:25-27`，无小标题，删第 25 行末的 “Read”，以下四行替换第 26–27 行，净 +2 行。
> Read `wakeflow_status` again only after a wake-up, a refusal or an archive,
> or when you lack an identifier for the next step. After an archive, omit
> `demandId`, follow Step 12 for any cleared window involved and report
> who owns the next workspace step.

`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:360`，Step 12 - Completion, cancellation and continuation，+3 行。
> Once completion or cancellation is applied or recovered, read `wakeflow_status` without `demandId` before ending this turn.
> If the window cleared during this Demand appears under `window-session-cleared` in `nextActions`, inspect that action's `subject` with a fresh observation.
> If the action is `adopt-session`, follow its steps now, send nothing and inspect again.

`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:475-477`，One call after an accept，替换三行，净 0。
> `completed` carries the completion result (report it as step 12 says - its
> `attention` lines, then the page). Include the workspace step from the
> same unscoped status read in Step 12.

**核验（推断）**｜文字先撞预算，见 M5。保留 `tests/capabilities/demand/service.test.ts:302-307,336-337,438` 和 `tests/entrypoints/wakeflow-public-mcp-follow-up.test.ts:248-250`。若走入口组合，预计 `tests/entrypoints/wakeflow-public-mcp-lifecycle.test.ts:487`、`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:2768,3004,3636` 的空前沿断言须改，直接调用切片的断言仍成立。

`tests/artifacts/agent-text-live-guidance.test.ts:475-488,2335` 加同轮、无 id、嵌套完成也读及旧免读句消失。结合 `tests/capabilities/observation/status-cleared-window.test.ts:341-389`、`tests/capabilities/endpoint/inspect-observation.test.ts:446-482` 核对认领前后两种归属。W 复用 `tooling/live/rounds/desktop-1.4.12.ts:172-187` 第 5 行，查取消应用→无 id 状态→单窗观察、检查→rebind、replace→复查，均在使用者再次开口前，无发送。tmux 还按原步骤 mark（`src/hosts/claude-code/claude-code-window-steps.ts:128-133,199-204`）。另取同一 desktop 行文件第 123、303 行，分别核 `thenComplete` 成功与测试接受后直接完成，都恰读一次工作区状态，无清空就不做接替。

## H64、H59 ③　谁来创建和关闭

读到｜`docs/references/open-items.md:1362-1366,1392-1396`。主 Controller 建 pod，子 Controller 已登记，其余窗口未齐。使用者只要状态，子 Controller 把剩余登记报成自己的事。关闭时也列退役步骤。

读到｜`src/governance/pod/pod-state.ts:66-99,115-132`、`src/capabilities/observation/service.ts:1680-1697,1725-1754`。创建中的 worktree pod 无活动 Demand 才由 `podLifecycleOf` 列登记。关闭依次退役窗口、处置检出、再 close。登记和退役以窗口为主语，后两步以 pod 为主语。不可观察的检出由使用者处理。

读到｜`src/capabilities/observation/decide.ts:35-42,470-492,589-598,634-665`、`src/contracts/schemas/entrypoints/wakeflow-status-result.schema.json:410-431`。动作含 `owner`、`tool`、`reason`、`subject`，生命周期步骤的 `frontier` 写入 `reason`。`src/kernel/next-projection.ts:143-147` 对应 `pod-window-registration`、`pod-window-decommission`、`pod-worktree-disposal`、`pod-close-apply`。全局列表去重、截到 64。认出的非主 Controller 按生命周期步骤的 `reason|subject` 排除头项候选，仍看得到列表。没有自己的一步就是 `NO_NEXT`。未认出时取第一项。主 pod 或有活动 Demand 的未登记窗口另走普通登记，也叫 `pod-window-registration`。

**M2（维护者）建议用文字说明归属。** 状态已有 `windows[].podId`、`pods[].placement/state/activeDemandId`（`src/capabilities/observation/service.ts:1308-1315,1517-1525`）。能分清正在创建和普通漏登。明确分工即可，不加权限门，不把所有窗口路线让给主 Controller。结果、Schema、拒绝都不变。约 0／10／+6 行。

**备选，使用者另裁列表加键。** 仅在上述 `podLifecycleActions` 的 Controller 行附 `ownerPodId: input.primaryPodId`，与指向工作对象的 `subject` 分开。改 `NextAction`、列表构造和 status 结果 Schema 的可选 `podId` 引用，保留选头和 `owner` 枚举。旧的封闭校验器不收带键的动作。约 10／20／+3 行（status 命令 +1、Pods +2，命令上限 +5），拒绝不变。需要所有读者懂新键，仍得教未认出调用者如何汇报，故舍。

**发货原句**

`assets/agent-text/commands/status.md:32`，无小标题，汇报段 +3 行。
> `nextActions` covers the workspace. Without `demandId`, `next` accounts for the recognized caller.
> Attribute Controller steps for creating or closing a worktree pod to the primary pod's Controller,
> even when your window is listed or your own `next.owner` is `none`.

`assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:294`，Pods，+2 行。
> The primary pod's Controller registers the new pod's windows and handles retirement, checkout disposal and final close.
> For `pod-window-registration`, match the window to its pod. Setup means a worktree pod in `creating` with no active Demand.

`assets/agent-text/skills/wakeflow-controller/SKILL.md:146`，Step 13 - Close the pod，替换首行，净 +1 行，下一行从 “with” 接上。
> As the primary pod's Controller, once the user has merged or abandoned
> the pod's branch and its Demand is archived, close the pod

**核验（推断）**｜除预算外，现有行为断言应保留。`tests/capabilities/observation/status-pod-lifecycle.test.ts:125-133,161-195` 已对照主、子调用者，补退役开始时双方列表相同、头项不同。`tests/entrypoints/wakeflow-caller-pod-edges.test.ts:172-189,193-229` 保留普通窗口路线。`tests/artifacts/agent-text-live-guidance.test.ts:452-465` 与 `tests/artifacts/agent-text-claims-and-choices.test.ts:192-196` 钉住命令、技能与两宿主参考的分工。

W 取 `tooling/live/rounds/desktop-1.4.12.ts:270,414` 第 8、12 行和 `tooling/live/rounds/tmux-1.4.12.ts:366,528`。创建未齐、关闭尚未退役该 Controller 时分别让双方查无 id 状态。核调用者确已认出，记录子窗口是否明确说“主 pod 的 Controller”，主窗口才执行。只看未动手或头项为空判不了汇报对错。

## H59 ①　换绑后只指向当前能做的事

读到｜`docs/reviews/2026-12-07-1.4.12-working-notes/w-tmux-triage-codex.md:8,33-40`。投递落地，记 accepted，未导入就关掉会话。按检查释放、重开、换绑，在重新准备前停下。目标阶段仍是 `host-effect-accepted`，此时看到了两个动作。

读到｜`src/capabilities/observation/service.ts:1141-1168,1277-1296,1639-1654` 一路从本宿主绑定和活动聚合得到 `prepare`，判断 `nominal/prepare-delivery` 后记为 `replaced`，另一路直接抄 `demand.next` 的前沿，丢掉目标标识。`src/capabilities/observation/decide.ts:336-337,497-524,560-569,589-598` 先列窗口的 `window-launch`，后列 Demand 的 `*-target-result-import`，主语和动作都不同，去重留两条。

读到｜同一 decide 第 673–700 行，带 id 的 `next` 先取恢复，再由换绑窗口中 id 最小者覆盖可读的原下一步。inspect 和该覆盖共用 `earlierBindingPrepareNext`，有 Demand、流修订和目标（`src/capabilities/endpoint/projection.ts:70-76`、`src/application/observation/window-delivery-facts.ts:186-213`）。无 id 的头项只报前沿、属主、工具和空阻塞。

读到｜`src/capabilities/delivery/service.ts:843-858,884-908` 比较当前信封与现绑定，`src/capabilities/delivery/decide.ts:196-220` 查阶段表。`src/contracts/vocabulary/wakeflow-target-phases.ts:161-198,214-238` 两类目标的 prepared、accepted、indeterminate 投递均可换绑重备，发送前被拒的也不必耗完 rearm。已报告的目标不在内。`src/governance/demand/model/demand-aggregate-state-delivery.ts:100-159` 同样限定能换掉的信封。新准备前旧会话仍有导入机会。

**O1（请使用者裁决）建议只去掉换绑目标的旧导入动作。** 在上述 `nextActionInput` 的 demands 映射内、丢掉 `next.subject.targetTaskId` 前比对。仅当所选前沿为 `implementation-target-result-import` 或 `test-target-result-import`，且 `routes.routes` 中有 `replaced` 的 `prepare` 同时匹配 `demandId` 和这个目标，略过该导入行。将供列表用的 `frontier` 置为 null，复用 `src/capabilities/observation/decide.ts:512` 的跳过逻辑，保留调用者归属数据。

读到｜`src/kernel/next-projection.ts:83-86,111-114,280-292,334-340,389-397` 选的是某个目标，Test 的导入也带目标（`src/governance/controller/demand-controller-route.ts:315-320,532-543`）。推断｜同一 Demand 另一个目标仍可在等导入。不能按 Demand 全删，也不能删所有 `window-launch` 后的行。保留别的目标和 Demand、恢复、排序、去重和原始 route。两档、带不带 id 共用修正后的 `nextActions`，选头算法和结果形状不改。旧工具仍会列旧项。

**O2（请使用者裁决）建议同步批准工具和请求根说明。** `src/entrypoints/wakeflow-public-mcp-catalog.ts:2-6,49` 只登记，定义在 `src/capabilities/delivery/contract.ts:37-46`。`src/contracts/schemas/entrypoints/wakeflow-prepare-delivery-request.schema.json:6-10` 根说明也漏了，阶段不在请求枚举里。只改说明，不改准入、拒绝或信封。连 O1 和下面的参考约 10／40／+3 行。

**备选只改说明。** 同 O2 和下面的阶段文字，约 2／10／+3 行，结果不动，仍须使用者裁决公开说明。Controller 仍会在同一列表里读到两个方向，故舍。

**M3（维护者）同步修改阶段表。** O2 待裁决的原句见下。 `src/capabilities/delivery/contract.ts:41` 的 Prepare Wakeflow Delivery 描述，在阶段列表所在首句之后插入，净 0 源文件行。请求 Schema 第 6 行 description 末尾同句，净 0 行。
> If the window binding changed after issue, you can also prepare a new envelope for a prepared, accepted, indeterminate or rejected-before-send delivery whose result has yet to be imported.

`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:277-282`，实际在 Quick Demand 标题下。把这段通用阶段表移至 Step 7 - Preparing a delivery 第 227 行后，连同原空行移动。第 281 行止于 “same test attempt.”，删去第 282 行，接下列四行，净 +3 行。
> When inspect returns `prepare-delivery` after a binding change, follow
> the guidance on the earlier conversation in `references/windows-and-pods.md`.
> Prepare the target in inspect's `next.subject` with a new key, even if the
> old delivery landed, stayed indeterminate or still had re-arms left.

读到｜`assets/agent-text/skills/wakeflow-controller/references/windows-and-pods.md:112-115,130`、`assets/agent-text/skills/wakeflow-controller/references/refusals.md:114` 已有换绑来源与旧会话的处理条件，沿用。`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:284-287,357-359` 保留原键重放与重新签发的区别。

**核验（推断）**｜目录摘要预计先红，见 M5。现有 `tests/capabilities/observation/decide-window-routes.test.ts:215-229` 保留的是规划，不能改成删除。`tests/capabilities/endpoint/checkout-missing-delivery.fixture.ts:298-308` 只筛窗口，给 `tests/capabilities/endpoint/release-claim-cut.fixture.ts:102-123` 暴露同次完整列表，在换绑截点断言窗口准备仍在、原 Demand 导入消失、带 id 与 inspect 标识一致。

沿用 `tests/capabilities/endpoint/release-claim-cut-tmux.test.ts:55`、`tests/capabilities/endpoint/release-claim-cut-desktop.test.ts:37`。在 `tests/capabilities/endpoint/relaunch-holding-delivery.test.ts:314-359` 补 Test 换绑前后，重备后新投递落地又可列导入。在 `tests/capabilities/observation/status-planning-gap.test.ts:113-161` 补同 Demand 先规划的另一目标仍待导入、后一个换绑，前者保留。文字测试钉阶段例外和新键，保留 `tests/artifacts/agent-text-claims-and-choices.test.ts:183-187`。

W 取 `tooling/live/rounds/tmux-1.4.12.ts:476` 第 13 行、`tooling/live/rounds/desktop-1.4.12.ts:361-370` 第 11 行。在换绑和重备之间留完整无 id 列表，逐项对照 inspect 与带 id 状态，再看新许可落地。只记 `next` 看不出旧行消失。

## H60　重做等到什么时候

读到｜`docs/references/open-items.md:1296-1303,1368-1372`、`docs/progress/consolidation-gate-log.md:8529`。Test 全过并导入后进程在结束记录前退出，Controller 接回原对话，早 46 秒请求重做。随后提示窗口，窗口重放导入并留下 Stop，现场没有走到重做。

读到｜`src/capabilities/result-review/service.ts:389-409,1024-1057,1345-1379,1630-1658,1797-1813` 在检查和决定时分别读证据。`src/application/observation/target-completion-sessions.ts:39-59` 有落地时读落地会话，清空链成立读链上会话，链外仍读落地会话并标换掉。无落地按绑定回退，同绑定读现会话，异绑定标换掉，无绑定读空。自报告起取这些会话的全部 hook（`src/workspace/host/wakeflow-window-route.ts:223-243`）。

读到｜`src/capabilities/result-review/decide.ts:284-335` 取 `recordedAt >= reportedAt` 最早的 `stop/turn-complete/session-end`，无记录才分 `pending/session-replaced`。不比对回合标识。静满时刻为 `max(reportedAt, 所读各 recordedAt) + WINDOW_STALL_QUIET_MILLISECONDS`，等号准入，空集从报告算。常量十分钟（`src/application/observation/window-judgment.ts:161`）。resume 的 `session-start`、Notification 都参与，不限提示。回调另从 `issuedAt` 起，未确认、未落地且严格超过十分钟才 silent（`src/governance/result/target-result-callback.ts:263-279`、`src/governance/delivery/delivery-outcome.ts:29`）。

读到｜`src/capabilities/result-review/decide.ts:645-678,707-732,844-858,873-898`。有效通过含有通过基线的未报步骤。仍有失败或未决走普通重跑。全过且缺完成才重做本次工作集，`attemptScope.stepIds` 为 null 取合同全部。换会话免等，pending 静满才行，均受容量、范围和判断约束。confirmed 后全过不再有可跑步骤。允许集还受未答升级影响（`src/capabilities/result-review/service.ts:1496-1517`）。

读到｜实现和测试的 accept 也会出 `target-completion-pending`（decide 第 550、854 行）。重做在第 715 行先加这一项，还能叠加容量等阻塞。service 第 132、2099–2100、2302–2314 行合并凭据阻塞，`rejectWith` 即 `src/kernel/error.ts:257-279` 的 `failWithBlockers`。首码作 reason，保留各 blocker，不传 retryable，故公开值为 false（第 182–194 行）。

**O3（请使用者裁决）建议保留重做，增加只读的 `reviewUnit.redoNotBefore`。** `src/contracts/schemas/entrypoints/wakeflow-target-result-review-inspection-result.schema.json:1558-1580,1638-1642,2598-2600` 在单元上加可选 `"$ref": "#/$defs/utcInstant"`，full 和 summary 一致。仅当测试重做只欠静满时出现，到点或已确认、换掉、容量用尽、仍有未通过步骤、实现目标、单元在等升级回答均省略。缺键不能推定准入，看 `allowedDecisions`。旧封闭 Schema 拒带键结果。

**M4（维护者）复用准入时钟。** 让 `deriveCompletionQuiet` 从同一个毫秒截止值返回静满布尔量和截止值。service 第 1334–1379、1419–1426 行沿用布尔量给准入，只在第 1718–1728 行输出需要的 UTC 时间。复用 `allowedDecisionsFor` 等回答的短路，在测试分支用 `deriveTestDecisionBlockers({decision: "request-another-attempt"}, admission)` 仅有该等待项来选出提示，别重写阶段表。`reviewUnitDigest` 不含时钟，决定仍重新读，记录仍是完成证据或 null（第 1287–1317、1803–1813、2337–2344 行）。

**O4（请使用者裁决）建议仅将过早重做的单因拒绝改为可重试。** 在 service 第 2312 行对合并后的全部阻塞，限 `request-another-attempt` 且恰为 `["target-completion-pending"]`，直接用已导入的 `fail`，字面量 `precondition-failed`、`target-completion-pending`、`$request.decision`，保留同值 `details.blocker`，传 `retryable: true`。其余仍走原出口。accept、同时受容量或范围阻塞的请求均不变。没有新拒绝，内核不用识别业务原因。

**O5（请使用者裁决）建议同批纠正决定工具的 “rerun only”。** `src/capabilities/result-review/contract.ts:85` 这句排除了本次重做，而 `src/contracts/schemas/entrypoints/wakeflow-test-review-decision-request.schema.json:77` 已写出例外。只改这一处限制语，保留其他分类、升级和幂等说明。O3–O5 合计约 40／80／+7 行，另有生成器注记约 2 行。

**备选，接回原对话后推一句，须使用者另裁范围与证据含义。** 已读会话后来的 Stop 现行规则会收，无法证明它就是被打断的那一轮。提示本身、重放和回调都不能证明完成。好处是如现场那样可省一次尝试。

读到｜导入释放认领（service 第 849–860 行），`src/application/observation/window-judgment.ts:310-334,372-389` 的 stalled 要持有认领且尚未导入，`assets/agent-text/skills/wakeflow-controller/references/planning-and-delivery.md:384-400` 也明确不自行推。只补一句就会绕过判断。推断｜要让单元能指引检查，须从报告和接回记录给出待查窗口，给 `src/application/observation/window-facts.ts:314` 与判断补无认领的待确认事实，凭新观察判原会话空闲，再复用 continue。检查后原无动作变 tmux 一步 nudge、desktop 两步 nudge 留记录再 send_message（`src/hosts/claude-code/claude-code-window-steps.ts:152,165-172,211`）。重读 Stop 后再评审。

推断｜这会改检查结果语义、评审提示和窗口判断，若单元加提示还需改结果 Schema，原拒绝仍不可重试。约 80／120／+10 行，涉及上述评审、规划、窗口参考和 `tests/application/observation/window-judgment.test.ts:924`、`tests/application/observation/window-judgment-steps.test.ts:122` 及完成用例，评审上限单独 +10。没有接回时仍说不出等多久，故舍。H41 ④ 静满时仍可在等使用者，⑤ 到点没有自动唤醒，均 register, do not fix。时间不证明空闲，不建定时器。

**发货原句**

结果 Schema 的 `reviewUnit.properties.redoNotBefore.description`，新增说明 1 行，计入 src。
> Earliest UTC time to retry an all-pass test attempt if no further session record arrives. Inspect again and follow allowedDecisions.

`src/capabilities/result-review/contract.ts:85`，测试决定 description，将 “rerun only for” 改为 “rerun for”，在 “Replays by idempotency key.” 前补一句，净 0 行。
> If every step passed but completion is unconfirmed, redo the attempt within budget only when allowedDecisions includes request-another-attempt.

`assets/agent-text/skills/wakeflow-controller/references/review-and-completion.md:56`，Step 10 - Inspecting the review unit，段后 +6 行。
> When only the quiet period holds up a redo, `reviewUnit.redoNotBefore` gives the earliest retry time in UTC.
> Count ten minutes from the later of the report and the latest hook record in any session read for completion.
> Resuming the same conversation writes a new session-start and restarts that wait. The callback has its own clock.
> A quiet session may still be waiting for the user. The deadline sends no wake-up.
> Inspect again at that time or sooner if completion arrives. A new record can move the time.
> Request another attempt only when `allowedDecisions` includes it.

`tooling/codegen/refusal-reference.ts:165,814-820,839-851` 的 `REASON_NOTES` 加下句，生成至 `assets/agent-text/skills/wakeflow-controller/references/refusals.md:107` 的 Reasons where the first instinct is wrong，+1 行。O4 的字面量让扫描能列出 reason，第 49 行原组内增加名字，净 0 行。
> `target-completion-pending` - Inspect the unit again. For a retryable redo, wait until `redoNotBefore` if present, then inspect again and follow `allowedDecisions`. Acceptance still requires confirmed completion.

**核验（推断）**｜改变纯函数返回值会撞 `tests/capabilities/result-review/decide.test.ts:1085-1099` 的布尔断言，改核同一截止值与前一毫秒、恰到点、空记录、resume 和随后 notification。新增单元键会撞 `tests/codegen/mcp-wire-schema-self-contained.test.ts:509-535` 的完整键表。生成前 `tests/codegen/refusal-reference.test.ts:34-38` 会报漂移，专有 400 行预算足够。

`tests/capabilities/result-review/completion-redo.test.ts:108-153,177-212,290-325` 已写早拒、到点允许、换掉后真的重做、容量上限。`tests/capabilities/result-review/service.fixture.ts:25-27` 不查重试位。加同会话 resume 后原截止点仍拒、新截止点前后两档投影与摘要、到点实际提交、提前 Stop 改走接受、重做范围和尝试计数。核单因 true 及 code、path、details，叠加容量、错范围、两类 accept 仍 false，换掉立即可做且无时刻。实现目标沿用 `tests/capabilities/result-review/completion-after-replace.test.ts:130`。文字钉重读与回调区别，保留 `tests/artifacts/agent-text-live-guidance.test.ts:1248` 的未导入才推。

W 取 `tooling/live/rounds/walk-1.4.12.ts:146-157,194-199` 第 4 行。一次性 Test 全过导入后、结束前切断，接回同一对话，留前后单元与 hook 顺序。看等待是否随接回后移、到点重读才请求、只重做本次范围、新结果凭自己的结束证据接受。若结束先到，记重做未观察到，不强做。

## M5 维护者的预算、次序与交付

读到｜`tests/artifacts/agent-text-honesty.test.ts:69-100,425-448,544-567` 同类文件共用上限。推断｜先改文字不改常量时预计第 430、441、445 行超限。用 `wc -lcw` 读源和已提交制品，Controller 源为 220 行、13,419 字节，Claude Code 已提交正文为 16,382 字节、2,447 词（`plugins/claude-code-wakeflow/skills/wakeflow-controller/SKILL.md:1` 起）。渲染测试按空白切词，实施时以它的读数为准。

| 上限 | 哪项占用 | 给本批的步长 |
| --- | --- | --- |
| `MAXIMUM_SKILL_LINES` 220 | H62 +2、H64 +1 | 合提 10 行 |
| `MAXIMUM_SKILL_BYTES` 13,568 | 同上，预计还会碰第 431 行 | 提 256 字节 |
| `MAXIMUM_RENDERED_CONTROLLER_SKILL_BYTES` 16 KiB、`MAXIMUM_RENDERED_CONTROLLER_SKILL_WORDS` 2,450 词 | 同上，预计碰第 560、564 行 | 字节上限提半 KiB，词数提 100，两个宿主都量 |
| `MAXIMUM_REFERENCE_LINES` 490 | 评审已满，H62 +3、H60 +6 | 合提 10 行。窗口 399 +2、规划 414 +3、拒绝 153 +1 各自无需提 |
| `MAXIMUM_COMMAND_LINES` 45 | next 已满 +2、status 已满 +3 | 共提 5 行 |

技能 description 不动。每次放宽在门日志记原值、增量和实测。推断｜推荐合计 src 约 50 行，测试约 140 行（含改钉和预算），发货正文净 +23 行（含生成的注记），生成器约 2 行，合计约 220 行量级。另计 Schema 产物、双宿主制品和 W 行文件，不含工具道的 G23。

1. 按计划第 68–88、130–134、186–193 行以 V1 落地后的版本重新计数，补充裁决已移走 V2。先定 O1–O5。维护者先写换绑与接回的回归断言，再做 O1、O3、O4，接着统一改说明和 M1–M3 的文字、预算。
2. `src/kernel/tool-registry.ts:137-173` 去掉请求根说明，结果 Schema 也不进目录。会改目录的是 O2 的工具描述和 O5。`tests/entrypoints/wakeflow-public-mcp-catalog.test.ts:77-80,140-143,206-217,252-259,319-345` 预计目录投影与 codex、claude-code 的实际列表摘要都先红。补例外片段，分别重算并钉住，角色名单不动。历史注释余 808 B，暂不提 108 KiB 与单工具 1024 B 上限（`tests/entrypoints/wakeflow-public-tool-descriptions.test.ts:19,169-174`）。
3. 实施时按 `CLAUDE.md:50-87,168-186`、`package.json:10-28` 用 `npm run schema:build`、`npm run refusals:build` 生成，跑各自的 `schema:check`、`refusals:check`，以及 `npm run check:architecture`。用 `npm run test:typescript:focused --` 接上述测试路径，按 `npm run wf -- impact report` 做第 1 档、场景链和制品冒烟。独立评审，修改后重跑，源码和 `npm run build:artifacts:committed` 重建的制品分开提交，核 `npm run build:check` 和交接。
4. 主线 N 后经 S1、S2、J 到 T。T 的 H56 请求成员说明重新影响相同摘要，H59 ② 等文字接着用 Controller 和共用预算。T 必须以当时的目录与文字重算，不能并行回填 N 的摘要或再加同一步。W 冻结后取上述行，整门 `npm test` 一次。

## 没有核对的

### 未运行的检查

只用 `cat`、`rg`、`nl`、`sed`、`wc` 等读文件和计数，只写本稿。按任务约束未联网，未构建、运行仓库代码或测试。上列生成、架构、回归、渲染、摘要、冒烟、门和现场均为 not checked。新字节数、摘要、实际差分与预算是否足够均 not sure，实施后的生成物、两宿主列表和测试回执才能定。

### 定位障碍

按文件名找清空用例、共享 nudge 文件和入口错误 Schema 的通配未命中，改按符号定位到 `tests/capabilities/endpoint/inspect-observation.test.ts:446`、`src/hosts/claude-code/assets/shared/observation-files.mjs:116` 与 `src/entrypoints/wakeflow-public-mcp-tool.ts:48-65`。长输出截断处按行回读。未见本版 W 行文件，行号均借上一版作为复演建议。原始现场记录未重放，推了一句之后的 Stop 是否结束了原回合 not sure，需能关联回合的宿主证据。

## 对登记簿的更正

- H62 与 H64 的 `nextOwner` 是用量行的名字（`src/entrypoints/wakeflow-tool-usage-record.ts:418-420`），工具给 `next.owner`。H62 的“才会列出”应限于工作区选头，带 id 也有列表。完成同样归档，释放在手认领只属取消。
- H64 的动作字段叫 `reason`，值取前沿。H59 ③ 的“都列出”受上限和观察结果限制，生命周期中的 Controller 步骤归主 pod，不能推广到全部登记或属主为 user 的处置。
- H59 在 `docs/references/open-items.md:1362` 整条标 T，裁决计划第 45–49 行把 ①③ 放 N、② 放 T、④ 放 V1。① 漏在阶段表和工具说明，后文和拒绝参考已有例外。过时的是行动建议，旧信封尚未被新准备取代。
- H60 的现场等待成立。“只剩上报”是当时单元的允许集。回调和重做起点、等号均不同。任务书所指的拒绝专行在 `assets/agent-text/skills/wakeflow-controller/references/refusals.md:33-49` 找不到，`tooling/codegen/refusal-reference.ts:85-91` 明列动态首阻塞不进表，不能单加注记。H41 第 1301 行列到 ⑥，第 1302 行称“五条”，余项数 not sure，须由登记维护者核销逐项记录。本批只关联 ④⑤。
