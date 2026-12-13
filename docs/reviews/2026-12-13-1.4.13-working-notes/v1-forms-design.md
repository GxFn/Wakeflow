# 1.4.13 第 V1、V2 批设计：两种验证形式（差分、度量）、它们的核心文字与只让 Test 看见的发布

基线：`dev/1.4.13` 工作树（`298a28c2`）。只读：没有改代码、没有构建、没有跑测试。路径相对仓库根。**读到** = 在今天的树里读过；**推断** = 由读到的拼出来、没有跑；**没有量过** = 宿主行为在本仓库里没有测量记录。调研 s6（`docs/reviews/2026-12-03-studies/s6-design-test-stage2.md`）读的是 1.4.11 的树，本文用到它的每一处都在今天的树里重读过，行号以今天为准。登记簿写这份说明时正被另一个会话改着，行号会动，所以只按条目号引。

## 0. 结论

1. 两份技能 `wakeflow-differential-check`、`wakeflow-measured-check`，正文见第 2 节（按 78 字符折行约 110 行与 65 行，约 5.2 KB 与 2.8 KB，描述约 500 与 425 字符，都在单份技能 220 行、13,568 字节、描述 1,024 字符的上限内）。技能只管怎么观察：不带阈值、缺省容差或可接受差异的清单；通过的规则在步骤里，步骤的来源是使用者确认的那一页。
2. 核心文字约 45 行（第 4 节），全部放进有余量的文件：Test 技能、测试参考、规划参考、Design 参考、维护参考。顶着上限的 Controller 技能（220/220 行）、评审参考（490/490 行）与 `status`、`next` 两条命令（45/45）一句不加，**这两批不放宽任何上限**。
3. V2 的先例不是助手资产（私有目录、0600、有差别就换、自动应用），而是“每个 wakeflow-managed 支撑面一条”的宿主维护操作（状态行条目、可移植设置）。外部所有的 Test 面跳过并登记。运行时约 260 行，在调研估计的上沿，不明显超出，所以照裁决发布，不退到插件（第 7 节，退路也写在那里）。
4. 计划列给 V1 的测量（worktree pod 的 Test 看不看得见产品工作树的技能）可以挪到收尾的走查：文字按两种结果都成立来写（第 8 节）。
5. 请使用者裁决三项（第 11 节 O1 至 O3），其余维护者可定。

## 1. 今天的代码与文字（都是读到）

- 合同已有 `allowedSkills`：形状 `skills/<name>/SKILL.md`、至多 8 条、不重复（`src/contracts/schemas/governance/tasking/task-package.schema.json:412-417,471-478`）；解析只查重复、不查存在（`src/governance/tasking/task-package.ts:422-426`）。`setupPolicy` 三种（`task-package.ts:100,109`），`fresh-per-attempt` 每次尝试都给 `prepare-fresh-environment`（`src/governance/testing/test-execution-attempt.ts:101-108`）。
- prompt 里允许的技能只在非空时印一行 `- allowed skills: …`（`src/governance/delivery/delivery-prompt-capacity.ts:86-88`）；“Required skills”一节只列两份角色技能，并要求从磁盘上的插件现读（`src/capabilities/delivery/decide.ts:32-37`，`src/capabilities/delivery/prompt.ts:230-232,480-483`）。prompt 只印 `confirmedContext` 的第一条（`delivery-prompt-capacity.ts:60`）。
- 规划测试目标时按 prepare 的同一组行量 prompt，超过 65,536 字符就以阻塞项 `delivery-prompt-capacity:<量出的>:<上限>` 拒（`delivery-prompt-capacity.ts:116-144`，`src/kernel/prompt-digest.ts:20`，`src/capabilities/tasking/service.ts:549-553`），拒绝码 `precondition-failed`（`src/kernel/error.ts:257-269`）。拒绝参考里没有这一行，Controller 的文字也没有（登记簿 G22 的 2026-12-08 补记）。
- Test 的文字只在阅读次序与“合同冻结了什么”里提到允许的技能（`assets/agent-text/skills/wakeflow-test/SKILL.md:25-28`，`references/test-execution.md:8-11`；Controller 一侧 `planning-and-delivery.md:89-91`）。没有一句说条目指的是什么、什么时候加载、没列的能不能用、列了却没有算什么。这就是 U40（出处 `docs/reviews/2026-12-03-studies/V6-L09-L10.md:23,78`：文字里“除了阅读次序，没有任何对允许技能的使用”）。
- Test 只能在 Test 面的 `harnesses/` 与 `fixtures/` 里建或改文件（`SKILL.md:86-92`）；Test 的支撑记忆写着产品源码始终只读（`src/workspace/support/wakeflow-support-memory-authority.ts:136`）。环境事实开在每一步输出文件的开头（`test-execution.md:44-48`）。度量的步骤按检查定的次数与规则跑，不许为了通过再跑（`SKILL.md:105-110`，`test-execution.md:82-88`）。改动之前的代码只在“合同写了怎样起起来、并有一步点名它”时由 Test 自己跑（`test-execution.md:94-101`）。
- 停止条件：接连两步同因就停（`SKILL.md:166-177`）；合同冻结的条件满足就停（`test-execution.md:182-183`）；两者说法相左时哪个算数没有写（H59 ④）。H30 关闭时定了合同的停止条件不加默认值。
- 评审：可以再跑的分类是 `harness-defect`、`flaky`、`missing-evidence`（`src/contracts/vocabulary/test-step-vocabulary.ts:43-44`），`environment` 只在恢复之后（`src/capabilities/result-review/decide.ts:718-724`）；同一步连续第二次 `flaky` 不能再跑（`decide.ts:726-727`），能点名进换合同（`decide.ts:761-766`）。
- 测试规划要求所有实现目标都已接受（`src/capabilities/tasking/decide.ts:358-369`）；有了测试目标就不再接纳实现包（`decide.ts:443-452`）。所以 Test 克隆与比较的时候，产品那边没有新的投递。
- 导入的步骤记录只有 `stepId`、`observed`、`evidence`、`verdict`、`failure`（`src/contracts/schemas/entrypoints/wakeflow-target-result-import-request.schema.json:451-471`）。实现结果的落地带 `disposition`、至多 64 个提交与分支，`left-uncommitted` 的提交列表为空（同文件 `:204-262`）。目标的基线运行要写下 revision（`assets/agent-text/skills/wakeflow-target/references/craft.md:61-68`）；需要提交时由 Controller 在提示里说（`planning-and-delivery.md:231-233`）。
- Test 的 cwd 是 Test 面，放置不是 `.` 时带 `--add-dir <workspace root>`；worktree pod 的 Test 另带每个产品工作树（`src/hosts/claude-code/claude-code-window-launch-instructions.ts:34-49`，`src/workspace/window-runtime/wakeflow-window-launch-intent.ts:127-133,150-160`）。pod 的 Test 窗口沿用主 pod Test 窗口的根，也就是同一个 Test 面（`src/capabilities/pod/decide.ts:61,64-81`）。
- 技能的发现：tmux 下起的会话里，放在角色目录 `.claude/skills` 的技能在那个窗口启动时就列出，别的角色窗口读了那个目录里的文件也不列（`docs/reviews/2026-12-02-1.4.11-working-notes/skill-discovery-notes.md:8-12,43-46`，量到）；“`--add-dir` 加载被加目录的 `.claude/skills`”只是文档的说法，没有对照（同文件 `:24,38-41`）。desktop 会话、Codex：**没有量过**。

## 2. 两份技能（拟出厂正文）

两份都只有 `name` 与 `description` 两个键，`name` 等于目录名（`tests/artifacts/agent-text-honesty.test.ts:457-470` 的规矩）。正文不点名任何 Wakeflow 工具：记证据、导入仍归 Test 技能；这样角色工具表那条测试（同文件 `:518-533`）在退路下也不受影响。正文不写 `.claude/`：退路里它们会随 Codex 制品发出，E4 那条测试（`:266-293`）会抓。下面按约 100 字符折行以省篇幅，实现时按 78 字符折。

```markdown
---
name: wakeflow-differential-check
description: Use in a Wakeflow Test window when a step of the frozen test contract names the differential check - run the same inputs through the code before the change and through the landing, each in Test's own clone of the product repository; first prove the harness quiet by running the old revision against itself; then report every difference left after the step's normalisation, mapped to the differences the step allows or requires. The step owns the pass rule; this skill only produces the observations.
---

# Differential check

Compare what the code before the change does with what the landing does, on the same inputs. This
skill is procedure only. Which differences are allowed, which are required and what counts as noise
is in the step, as the user confirmed it. There is no threshold, no default tolerance and no list
of acceptable differences here: what the step does not say, you do not decide.

## What the step must give

1. For each repository, the base commit, the landing commit and how many commits lie between them.
2. The inputs: a list, a text attachment of the requirement package, or a generator with its seed
   and count.
3. How one input is run - command, working directory, environment variables, time zone, locale -
   the same on both sides.
4. The normalisation: each rule, and what it erases.
5. The allowed differences, each tied to an `ac-N`, and which of them are required.
6. The rule: pass when every difference left after normalisation matches an allowed one and every
   required one appears.

A step that lacks one of these is not run: record it `blocked`, class `harness-defect`, and name
in the recommended action what the step must add.

## Your own clones

Never run either side in a product checkout, and never add a worktree to a product repository: that
writes into its `.git`.

1. Under the Test surface write `fixtures/<demandId>/checkouts/.gitignore` with the single line `*`
   before anything else goes into that directory.
2. For each repository, `git clone --no-checkout <repository path>
   fixtures/<demandId>/checkouts/<repositoryId>-base`, then `git checkout --detach <base>` in it;
   the same into `<repositoryId>-landing` at `<landing>`. Cloning reads the product repository and
   writes nothing there.
3. In the landing clone check that `git merge-base --is-ancestor <base> <landing>` succeeds and that
   `git rev-list --count <base>..<landing>` is the number the step gives. If not, the landing is not
   the one the contract names: stop the run as the Test skill says.
4. Prepare each clone as the step's environment says. Install dependencies only in these clones,
   only when the step allows installing, each side from its own lockfile; use the network only when
   the step allows it.
5. When the setup line reads `prepare-fresh-environment`, remove and rebuild the clones at the start
   of the attempt. Keep them until your import has landed. At a later delivery, remove the clones
   of Demands that are no longer active.

## Old against old, first

Run the base clone twice on every input, normalise both runs and compare them. A difference left
over is noise the normalisation does not cover: record the step `cannot-conclude`, class
`harness-defect`, name the noise and the rule that would erase it in the recommended action, and do
not run the comparison with the landing.

## The comparison

1. Record the digest of every input before the first run.
2. For each input run base and landing one after the other in this session, with the same command
   and environment, and keep both raw outputs.
3. Normalise both by the step's rules and nothing else, and diff them.
4. Map every difference to an allowed one by its `ac-N`, or to "unexplained"; check that every
   required difference appears.
5. Apply the step's rule once. An unexplained difference or a missing required one is `fail`,
   class `product-defect`: the old-against-old run has already ruled out noise.

With several repositories, compare all bases together against all landings; never pair the base of
one with the landing of another.

## A repository's own verification entry

When the step points to one, read it in the base clone - the whole directory at the base commit,
scripts included - never in the landing or in a product checkout your window can see, even when your
window lists a skill of that name. Run it from the base clone against the landing clone; when it only
runs in place, copy the base's directory over the landing clone's copy and say so in the evidence.
A landing that changes the entry goes into the risks.

## Evidence

The step's output file opens with the environment facts the Test skill names, then:

    skill: wakeflow-differential-check sha256:<digest of the SKILL.md you loaded> from <where>
    commits: <repositoryId> <base>..<landing> (<count>)
    inputs: <count>, digests in <file>

Then the old-against-old result, the normalised diff, the mapping of every difference, and the
counts: inputs, differences, allowed, required present, unexplained. Keep both sides' raw outputs
beside it under `fixtures/` and record them as well when they fit. Your observation of the step
starts with the skill's name.
```

```markdown
---
name: wakeflow-measured-check
description: Use in a Wakeflow Test window when a step of the frozen test contract names the measured check - time, size or count a command over the runs the step fixes, alternating the code before the change and the landing when the rule is relative, record every run with the machine facts, and read the verdict once by the step's own statistic, spread limit and rule. The step owns the rule; this skill only produces the observations.
---

# Measured check

Measure a number the way the step fixed it before anyone saw a result. This skill is procedure only:
no threshold, no default number of runs, no default spread limit. What the step does not say, you
do not decide.

## What the step must give

1. The metric and its unit, and the command for one run.
2. Warm-up runs W and measured runs N per side.
3. The statistic (the median, say) and the spread limit beyond which the runs do not decide (the
   largest run over the smallest, say).
4. The rule: absolute (the statistic against a value), or relative to the code before the change
   (the landing's statistic against k times the base's).
5. For a relative rule, what the differential check's step 1 asks for: base, landing, count.

A step that lacks one of these is not run: record it `blocked`, class `harness-defect`, and name in
the recommended action what the step must add.

## Procedure

1. For a relative rule, build the base and landing clones exactly as `wakeflow-differential-check`
   says under "Your own clones"; the contract lists both skills then. For an absolute rule, run
   where the step says.
2. Write down the machine facts: CPU count, the load average before the first and after the last
   run, and anything else you can see running.
3. Run W warm-ups per side; they do not enter the statistic.
4. Run N measured runs per side, alternating base and landing when there are two sides. Record
   every run.
5. Compute the statistic and the spread of each side. A side's own spread is this form's
   old-against-old check: when it exceeds the limit, record the step `cannot-conclude`, class
   `flaky`, and do not apply the rule.
6. Otherwise apply the rule once.

Never run again to turn a miss into a pass, never drop a run, never report the best run alone. A
benchmarking tool may drive the loop when it is present; install one only where the step allows
installing.

## Evidence

    skill: wakeflow-measured-check sha256:<digest of the SKILL.md you loaded> from <where>
    commits: <repositoryId> <base>..<landing> (<count>)      (relative rule only)
    runs: W=<w> N=<n> statistic=<name> spread limit=<limit>

Then one line per run (side, ordinal, value), the statistic and spread of each side, the rule as
the step states it with its result, and the machine facts. Your observation of the step starts with
the skill's name.
```

几处取舍：

- **旧对旧失败记 `cannot-conclude` 加 `harness-defect`**（推断）。比较没有跑，观察定不了这一步（`test-execution.md:105-108` 对 `cannot-conclude` 的说法）；规则写在步骤里，再跑一次改不了它，走的是“步骤的文字要改”的那条路——换合同（`test-execution.md:125-133`，评审 `decide.ts:761-766`）。
- **形式要已提交的落地**（推断，比 s6 收窄）。s6 让 `left-uncommitted` 时 Test 只读地在产品检出里跑；那样构建产物会写进产品检出，而 Test 的克隆拿不到没提交的改动。所以 Design 用了形式时 Controller 要求实现提交（第 4 节 P2）。
- **基线提交取目标基线运行的 revision**，落地取已接受结果列出的最后一个提交，再给出两者之间的提交数；Test 用 git 核对祖先关系与个数。不用 s6 的“最旧提交的父提交”：结果里提交的先后次序没有写明（推断，读到的只是 `uniqueItems` 的数组），而基线运行的 revision 就是目标量“改动之前”时所站的那一个。
- **度量的相对规则借用差分的克隆步骤**，不抄一遍；代价是合同要两份都列（第 4 节 P1）。
- 两份的 A/A：差分是“基线跑两遍”，度量是“每一边自己的离散度”；度量的离散度超限记 `flaky`，第二次就进换合同（评审 `decide.ts:726-727`），不会一直重跑到通过。

## 3. 源放在哪里，构建与测试要什么

- 读到：构建收 `assets/agent-text/` 下全部 Markdown，按同一相对路径写进制品根，至多 64 个文件（`tooling/artifacts/build-plugin-artifacts.ts:71-72,849-887,1243-1252`）；第一行的 `<!-- wakeflow-hosts: claude-code -->` 让一份源只随列出的宿主发出，出厂副本里去掉这一行（`:79-86,814-830`），今天用它的是两份 desktop 参考。制品清单的 `agentText[]` 列出每份文本的摘要（`:1277-1278`）。
- 提议：源放 `assets/agent-text/forms/wakeflow-differential-check/SKILL.md` 与 `…/wakeflow-measured-check/SKILL.md`，第一行带 `claude-code` 标记。Claude 制品里于是有 `forms/<name>/SKILL.md`，清单带摘要；Codex 制品没有。插件的技能目录是 `skills/`，`forms/` 下的文件不会被宿主当成插件技能列出——**没有量过**，收尾走查第 V1 行顺带看。
- V2 要运行时手里有这份字节：扩展 `helpers:build`/`helpers:check`（`tooling/codegen/helper-assets.ts`），从这两份源（用已导出的 `parseAgentTextHostMarker` 去掉标记）生成 `src/hosts/claude-code/generated/claude-code-form-skills.generated.ts`。不在运行时读制品目录：今天的维护代码不碰制品根，组件测试也没有制品根。`CLAUDE.md` 关于 `generated/` 的那一段与影响报告里“改了 `forms/` 要跑 `helpers:build`”的边各补一处（维护者文件，第 11 节 O2 里一起给使用者看）。
- 诚实性测试（`tests/artifacts/agent-text-honesty.test.ts`）要改四处：① 带标记的 `SKILL.md` 第一行不是 `---`，体积那条（`:425-447`）调 `frontmatterDescription` 会失败，收源时先按构建的同一规则去掉标记；② 只有 name、description 两个键且 name 等于目录名（`:457-470`）、源目录的组成（`:495-517`）都扩到 `forms/`；③ 闭合：每份形式被 Test 文字点名、被发布表点名（V2），没有孤儿；④ 形式不点名 Wakeflow 工具。`tests/artifacts/plugin-artifacts.test.ts:86-90` 只随 Claude 发出的文件表加这两份。体积按技能的上限自动套上（`:428-437` 对任何 `/SKILL.md`）。

## 4. 核心文字，逐句

**Test 技能**（`SKILL.md` 177 行、10,838 字节；上限 220 行、13,568 字节；加约 9 行，不放宽）

- T1，阅读次序第 3 条（`:25-28`）末尾加：“Load every skill its allowed skills name before step 1 (`references/test-execution.md`).”（+1）
- T2，“只能写哪里”那一条（`:86-92`）末尾加：“Cloning a product repository into `fixtures/` reads it and changes nothing under it; never add a worktree to a product repository.”（+2）
- T3，H59 ④，“Stop conditions”（`:166-177`）末尾加：“When a stop condition the contract froze says otherwise for the same situation - record and go on, say - the contract governs: the two-in-a-row rule is the default only where the contract is silent, and when you follow the contract instead, say so in the risks.”（+4）合同的停止条件是这条 Demand 冻结的、具体的；走查里 Test 就是这样做的（H59 ④ 的记录）。不加运行时规则，H30 定的“不加默认值”不变。

**测试参考**（`test-execution.md` 266 行；上限 490；加约 20 行）

- U1（U40），“Before the first step”第 1 条之后插一条：“Load the allowed skills. An entry `skills/<name>/SKILL.md` names the skill `<name>` as your window lists it - one Wakeflow publishes for Test on Claude Code, a plugin's (listed as `<plugin>:<name>`), or one of your own. Load each before step 1 from its file on disk now, even when a copy is already in your context. A listed skill your window does not have is an `environment` block for every step that uses it. Use another skill for a step only when the step's own text names it, and list that in the risks as a departure.”（+8）这就是 U40 要的那点：今天 Test 不知道条目指的是什么、何时加载、没列的能不能用、缺了算什么，四件各一句。“从磁盘现读”对着 prompt 里给必需技能的同一句话（`prompt.ts:231-232`），因为对账可能在会话中途换了文件（推断）。缺了算 `environment`：恢复之后能再跑（`decide.ts:718-724`），而出路——对账装上形式——要使用者或 Controller 动手。
- U2，第 5 条环境事实（`:44-48`）末尾加：“A step that uses a skill adds `skill: <name> sha256:<digest of the SKILL.md you loaded> from <where>` to those facts, and its observation starts with the skill's name.”（+3）
- U3，`:94-101` 那一段的最后一句改成：“Run the code before the change yourself only when a step brings it up - through the differential or measured check, or the contract's own words. When the testing decision points to a repository's own verification entry, read it in your clone at the base commit - the whole directory, scripts included - never in the landing or in a product checkout your window can see, even when your window lists a skill of that name; a landing that changes it goes into the risks.”（+4）
- U4，“The harness inventory”（`:225-233`）后加：“Keep a `## Skills` section in the same file: one line per skill you can use here - its name, where it comes from (published by Wakeflow, a plugin, the Test surface, the workspace), what it observes, and the Demand and step that last used it. Refresh it from your listing at each delivery; Design reads it to know which forms a testing decision may name.”（+4）

**Controller 规划参考**（`planning-and-delivery.md` 414 行；上限 490；加约 16 行。Controller 技能 220/220、评审参考 490/490 不动）。放在 `:103-121` 那一段之后：

- P1：“A check that names a verification form (`wakeflow-differential-check`, `wakeflow-measured-check`) puts the form into `allowedSkills` as `skills/<form>/SKILL.md` - a measured check with a relative rule lists both. Its step says in `when` which form it uses and carries in `then` the rule exactly as the check states it: the differences allowed and required, or the metric, runs, statistic, spread limit and threshold. The form holds no rule of its own.”（+5）
- P2：“For such a step, name in a `confirmedContext` entry after the first, for each repository, the base commit (the revision of the target's baseline run, as its report gives it), the landing commit (the last commit its accepted result lists) and how many commits lie between; Test checks them with git. A form needs committed work: when the testing decision uses one, say in the implementation prompt that the work is committed. On Claude Code the forms reach a Wakeflow-managed Test surface through reconcile; when one is missing there, reconcile before you plan the test target.”（+6）`setupPolicy` 已有一句（`:112-113`），形式在 `fresh` 时重建克隆，写在形式里，不在这里重复。
- P3（提示上限）：“Planning refuses a test package whose prompt could pass the delivery limit, as `delivery-prompt-capacity:<measured>:<limit>`. Shorten the wording, not the meaning: a step cites its check and the attachment that holds a long input or difference list instead of copying them, and long context goes into `confirmedContext` entries after the first - the prompt prints only the first, Test reads the rest in the package. When it is still too long, tell the user; splitting the criteria is Design's work.”（+5）这一句依据 `delivery-prompt-capacity.ts:60,116-133`：被量的是第一条 context、禁止边界前几条与合同各行。拒绝参考里补不补这一行属 G22（1.4.14），不在这里做。

**Design 参考**（`requirement-package.md` 428 行；上限 490；加约 18 行），放在“Measured checks”（`:279-285`）之后：

- D1：“*Verification forms.* On Claude Code, Wakeflow publishes two forms into a Wakeflow-managed Test surface; Codex does not have them yet, and an external-owned Test surface has them only when its owner put them there - the skills section of Test's inventory says what Test can use. Name the form in the check and write what it needs: for `differential` (`wakeflow-differential-check`), the inputs (a list, a text attachment of this package, or a generator with seed and count), how one input runs, each normalisation rule with the noise it erases, and the allowed differences, each with its `ac-N`, marking those that are required; for `measured` (`wakeflow-measured-check`), the metric and unit, the command, warm-up and measured runs per side, the statistic, the spread limit beyond which the runs do not decide, and the rule - absolute, or relative to the code before the change. Say whether Test may install dependencies in its own clones and use the network. The summary the user confirms shows this section but not attachments, so a check that relies on an attachment says what it holds and how many entries. A repository's own verification entry is a pointer in the check - `<repository>: <directory>` - which Test reads at the code before the change.”（+14，含一行示例）
- D2，`:295-299` 那一句改成“…read it first, its skills section too, and name a harness or skill it lists that fits a check.”（+1）

**维护参考**（`workspace-maintenance.md` 223 行，有余量；V2 加）：reconcile 修复的清单（`:78-86`）加“on Claude Code, the verification forms in a Wakeflow-managed Test surface”（+1）；O1 若取 (b)，`:90` 的步骤种类表加 `test-form-skill`。

## 5. 使用者确认的那一页

一张测试决策里，用了形式的检查要带（第 4 节 D1 的展开）：

| 形式 | 页上写 | 不写在页上 |
| --- | --- | --- |
| 差分 | 输入（列表、附件名与条数、或生成器加种子与个数）；一个输入怎么跑（命令、目录、环境变量、时区、语言）；每条归一化规则与它抹掉的噪声类别；允许的差异各带 `ac-N`，哪些是必须出现的 | 两个提交（事实，Controller 从已接受的结果里取，Test 核对）；具体的 git 命令 |
| 度量 | 指标与单位、命令、预热与正式的次数、统计量、离散度上限、规则（绝对，或相对改动之前的 k 倍） | 机器事实（Test 记） |
| 两者 | 能不能在 Test 的克隆里装依赖、能不能用网络、两次尝试之间重置什么（对应 `setupPolicy`）、独占的资源 | `maxAttempts`、停止条件（运行上的，Controller 写） |
| 仓库自带的入口 | 指针 `<repository>: <directory>` | 它的内容（Test 在基线克隆里读） |

读到：摘要显示测试决策这一节（`src/contracts/vocabulary/requirement-sections.ts:150`），每节截在 12,000 码点（`src/capabilities/requirement/decide.ts:85,200`），附件不进摘要（`decide.ts:153`），一个包至多 16 份附件（`src/contracts/schemas/entrypoints/wakeflow-requirement-publication-request.schema.json:241-243`）。所以长的输入表放附件，使用者确认的是检查行里对附件的描述，附件本身随发布冻结（推断：确认的是引用，不是逐条）。

## 6. 路线批评对 s6 提的三点（critique S9）

1. **发布的位置 Codex 不读。** Codex 的技能发现**没有量过**。这一版 Codex 不发布，登记一行（登记簿 E 节）。Design 的文字要分宿主：不新开第 13 个占位符，用一句点名两个宿主的话（D1 开头）。这样写在共用文字里已有先例（`planning-and-delivery.md:347-348,382,403`）；E4 那条测试只要求带 Claude 专属词汇的段落点名 Claude Code（`agent-text-honesty.test.ts:266-293`），D1 不带 `.claude/` 之类的词，也点名了。留着的：Codex 窗口的 Test 遇到列了形式的合同，按 U1 记 `environment`。
2. **验证入口带的脚本。** 不用 `git show <base>:<path>` 读一个文件，改成在基线克隆的工作树里读整个目录，从基线克隆对着落地克隆跑；只能就地跑的，把基线的目录拷进落地克隆（Test 自己的克隆，不是产品检出），并在证据里写明（第 2 节差分正文、U3）。
3. **新一类已发布的内容，已有工作区要对账才拿到。** 是这样，路线如下：Claude Code 的更新步骤本来就让 Controller 在更新之后对账（`src/hosts/claude-code/claude-code-agent-text-profile.ts:595-612`，两种传输都是）；那次计划里多两步形式的安装。谁应用它是 O1。

## 7. V2：发布进 Test 面

**用哪种已有机制。** 读到：助手与状态栏脚本进的是 Wakeflow 的私有运行时目录 `operations/assets`，目录 0700、文件 0600（`src/hosts/claude-code/claude-code-helper-asset-template.ts:33-37`，`claude-code-host-asset-operation.ts:50-58,104-106`），字节一有差别就换（`:132-157,205-257`），它们的种类正是“只含这些步的对账由 Controller 自己应用”的那张表（`src/hosts/claude-code/claude-code-host.ts:137-145`，`src/capabilities/workspace/maintain-workspace.ts:1433-1458`）。这三点放到使用者的 Test 面里都不对。更近的先例是每个 wakeflow-managed 支撑面各一条的宿主操作：状态行条目写进每个受管支撑面的本地设置（`claude-code-statusline-settings-operation.ts:71-75,473-477`），执行时核对这个面在配置里仍是 wakeflow-managed、放置没变（`:673-687`）；可移植设置同样只写程序根与 wakeflow-managed 的支撑面（`claude-code-portable-settings-composition.ts:42-44,144`）。

**提议**（推断，没有写代码）：宿主维护贡献里，对每个 `capability: test`、`ownership: wakeflow-managed` 的支撑面、每份形式各一条操作，种类 `test-form-skill`，目标 `<surface>/.claude/skills/<form>/SKILL.md`，文件 0644、目录 0755（与支撑记忆、支撑面目录同，`src/workspace/support/wakeflow-managed-support-resource-catalog.ts:82,114`）。计划零写：字节相同无操作；缺失建；是 Wakeflow 以前发过的某一版（摘要在表里）就按源摘要 CAS 替换；读不出报带 surfaceId 的阻塞项；其余字节一律不动（见“漂移”）。面根不在时照状态行的做法：fresh-initialize 与 reconcile 当缺文件（共享步先建根），reconfigure 跳过。

- **外部所有的 Test 面**：owner-managed 时 Wakeflow 什么都不写，managed-block 时只维护指令文件里的一个块（`wakeflow-managed-support-resource-catalog.ts:18-23,146`）。形式跳过这两种面，登记一行；Test 在那里遇到列了形式的合同记 `environment`，D1 已告诉 Design。
- **工作区仓库跟不跟踪**：支撑面根与记忆都声明为 tracked、shareable（catalog `:79,111`），支撑面的 `.gitignore` 托管块只忽略各宿主的本机设置路径（`src/workspace/managed-integration/wakeflow-support-gitignore-body-authority.ts:16-24,59`）。形式随之被跟踪，不改任何托管 `.gitignore` 块，所以不动托管正文历史、不改钉住的摘要。代价：更新换了形式之后工作区仓库里多一处改动，与支撑记忆换版时一样（推断）。
- **算不算托管文字**：不算 `CLAUDE.md` 列的那五种（没有块，正文不随配置变，不进 `wakeflow-managed-text-history.ts`）。但准入方式相同——只认精确的正文：宿主层一张表，每份形式列出以前发过的摘要（带退役版本），黄金测试钉住当前摘要，改了正文不登记旧摘要就红。形式的字节不依赖配置，所以只记摘要，不要重算函数。`CLAUDE.md`/`AGENTS.md` 的 Change Discipline 补半句，见 O2。
- **漂移与替换**：s6 写的是“有差别就换，差别本身是有人改过的证据”。改：Test 面在使用者的仓库里，被改过的形式可能是有意的（“使用者有意改的不改回去”）。所以未知的字节不动、不报阻塞——同 `status` 对使用者自己的状态行报 `custom` 而不覆盖（`src/capabilities/observation/decide.ts:1326-1340`）。证据开头那一行带摘要，改过的形式在每一份证据里都看得见。被删掉的，下一次对账重建。
- **两种传输**：计划不看传输，tmux 与 desktop 同一批、同一份字节，维护资产集在两种传输上同时落地。宿主列不列 Test 面的 `.claude/skills`：tmux 下量过（第 1 节最后一条），desktop **没有量过**，收尾 V1 行在两种传输上看。
- **已有工作区**：见第 6 节第 3 点。今天这次对账只在每一步都是私有资产种类或本地协议目录时才归 Controller（`maintain-workspace.ts:1442-1458`），加了 `test-form-skill` 的计划归使用者确认一次——O1。
- **status 与 verify**：`host-settings-assets` 门只读状态栏与同目录的伴随资产（`src/workspace/host-runtime/wakeflow-host-assets.ts:33-38`，`decide.ts:1326-1371`），看不到形式；缺了的形式要等 Test 报 `environment` 才发现。补上要动共享的资产类型、观察服务与门，约 80 行——O3。
- **退出路径与换传输**：工作区分离不碰 Wakeflow 管理的支撑面（`workspace-maintenance.md:123-126` 的 `leftBehind`），形式随面留下；换传输与形式无关。不加步骤。
- **写守卫**：受管路径的拒绝只有两份设置文件与私有目录（`claude-code-helper-asset-template.ts:66-74`），守卫也只拦编辑工具（`src/entrypoints/wakeflow-hook-write-guard.ts:25-32`）。产品窗口改得了形式；那就是“未知字节”，见上（推断）。
- **X33**：Test 的克隆是普通克隆，不是工作树；形式按提交认落地，所以 desktop 把 pod 检出摘下分支（登记簿 X33）不改变 Test 克隆的内容（推断，没有量过）。
- **ADR-0035**：文字是核心；发布是宿主会话层的 (b) 类“宿主安装”，只在 `src/hosts/claude-code/`，共享代码不出现传输名。第 14 条：用的宿主能力是“启动目录下的项目技能”（tmux 量过）。退场条件表加一行：宿主能为单个会话加载一个技能目录、并且过得了 desktop 的接管时，这一机制退场。
- **大小**（推断）：操作模块约 200 行（计划、执行、CAS、核对支撑面），形式表与摘要历史约 35 行，维护能力里接线约 25 行，合计约 260 行运行时；生成模块是派生的，生成器扩展约 60 行（工具，不进制品）。测试：一份组件测试约 250 行（建、相同、换已知旧版、不动未知、跳过外部面、reconfigure 缺根、配置变了拒绝执行），并改维护执行测试、两份传输的维护测试与场景链里的计划步骤表（`tests/hosts/claude-code/claude-code-maintenance-execution.test.ts`，`tests/capabilities/workspace/maintain-workspace-window-transport.test.ts`、`…-transport-switch.test.ts`，`tests/scenarios/wakeflow-scenario-acceptance.chain.ts:7032-7035`）。在“约 250 行”的上沿，不明显超出：照裁决做 P3。

**退路（形式作普通插件技能，每个窗口都列出）。** V1 的变化：源移到 `assets/agent-text/skills/<form>/SKILL.md`、去掉标记，两个制品都带；诚实性测试的“恰好四份技能”变六份，闭合测试接受“由 Test 文字点名”的技能（今天它只认代码、支撑记忆与命令点名的，`agent-text-honesty.test.ts:323-346`）；D1 改成“both hosts”；U1 里的来源说法改成“a plugin's”；P2 的对账那半句删掉。V2 整批不做。失去的：只有 Test 看得见（Design、Controller、产品窗口都会列出两条描述，可能被误用）；与使用者自己的 Test 技能同处一地；按工作区换掉或删掉。得到的：零运行时代码；Codex 也有（发现与否仍没有量过）；更新随插件到，不要对账。触发：V2 的实现超过约 350 行，或者 O1、O2 的裁决让它明显变大。

## 8. 计划第 4 节第 4 件的测量可以挪到收尾

按第 2、4 节的文字，Test 对一步只用两样东西：允许列表里按名字认出的技能，与在基线克隆里读到的仓库自带入口。worktree pod 里 Test 即使因为 `--add-dir` 列出了产品工作树自己的技能，那也是落地的一份，按 U1 不进任何一步（除非步骤自己点名，且要写进风险），按 U3 明确不用。所以看得见与否，Test 的做法相同：文字两种结果都成立（推断）。剩下的一种情形是同名冲突——产品仓库恰好也有一个叫 `wakeflow-differential-check` 的技能，证据开头那一行的“from <where>”会露出来。测量挪进收尾走查第 V10 行，只记读数。

## 9. 不建的（核对 s6 第 5 节）

s6 的清单在今天的代码里仍然成立，逐项读到：改准入以便更早冻结合同（测试规划仍要求实现全部接受，`tasking/decide.ts:358-369`）；逐条的运行者（完成仍按步骤计，导入的步骤记录见第 1 节）；开工之前给 Test 的投递（没有这种投递）；步骤记录的成员（`skill`、`runs`、时长都没有，`…import-request.schema.json:451-471`）；由 Wakeflow 推出改动之前的提交（`implementationBaselines` 只有结果与决定的身份与摘要，`task-package.ts:114-125`）；`allowedSkills` 的存在检查（`task-package.ts:422-426` 只查重复）；由 Wakeflow 准备或重置环境（只有 `setupDirective`，`test-execution-attempt.ts:101-108`）；为仓库技能加启动目录或由维护复制（`--add-dir` 的规则不变，`claude-code-window-launch-instructions.ts:34-49`）；性质检查的形式；性能框架；安装生成器库；扩写守卫把产品窗口挡在 Test 面之外。另加计划第 7 节的“按形式数步骤的报告”。

更正三处：① s6 的 P3 以助手发布为先例、“有差别就换”，改成按支撑面的操作、只换已知旧版（第 7 节）；② s6 让 `left-uncommitted` 时在产品检出里只读地跑，改成形式要已提交的落地（第 2 节）；③ s6 的基线提交取“最旧提交的父提交”，改成目标基线运行的 revision 加提交数（第 2 节）。

## 10. 验证

- **V1，第 1 档。** `npm run wf -- verify quick --changed`；在锁下 `npm run locked -- npm run build:artifacts:committed`；`tests/artifacts`（诚实性、制品、`agent-text-live-guidance`）；`npm run smoke:artifacts`；`git diff --check`；`npm run wf -- handoff`。没有拒绝原因变化，不跑 `refusals:build`；没有 Schema 变化。要改的测试见第 3 节。
- **V2，第 1 档。** 同上，加 `npm run helpers:build` 与 `helpers:check`（生成模块）、宿主切片的测试（`tests/hosts/claude-code/`）、维护能力的测试（`tests/capabilities/workspace/`）与场景链（能力改动，`CLAUDE.md` 第 1 档的要求）。新测试是组件级，文件头写明级别。
- **钉住的摘要。** 托管正文历史的那几个（`tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts`）都不变：两批不改任何渲染器。新钉的是两份形式的摘要（V2 的黄金测试）。公共工具目录的摘要不变：工具说明一字不改。prompt 的夹具不变：不动 prompt 代码。
- **收尾走查的行**（s6 的 V1 至 V10 加四行，W 批行文件定稿）：
  - V1（两种传输）：Test 窗口启动就列出两份形式；Design、Controller、产品窗口不列；制品的 `forms/` 不被当成插件技能。
  - V2 至 V9（一种传输）：照 s6——Design 读清单的技能一节写出带形式的检查、页面没有被截；合同列形式并带两个提交与提交数；差分的正常一路（旧对旧干净、一处必须的差异、一处归一化的时间戳、产品仓库的 `git status` 与 `git worktree list` 不变）；埋下归一化漏掉的噪声被旧对旧抓到并走换合同；埋下合同没列的回归被差分抓到；度量 N=7 交替、负载下记 `flaky` 不重跑到通过；允许安装时只装在克隆里、`fresh` 时重建；落地改了仓库的验证入口时按基线的做并写进风险。
  - V10：worktree pod 的 Test 列不列产品工作树的技能，只记读数（第 8 节）。
  - 加：从 1.4.12 更新上来的工作区，更新之后的对账带两步形式安装，按 O1 的裁决应用，再对账为空；手改过的形式不被覆盖，证据里的摘要与出厂的不同；合同写“记录、不重试、继续”时接连两步同因，Test 照合同跑完并在风险里写明（H59 ④）；合同列了 Test 面没有的形式，那一步记 `environment`（U40）。

## 11. 裁决

**使用者的**（存储的东西、使用者的目录、范围）：

- **O1 更新之后装或换形式的那次对账谁应用。** (a) 使用者确认：`test-form-skill` 不进自动应用的种类表，与支撑记忆换版时一样，每当形式的字节变了确认一次；(b) 进表：这类步骤只建缺的、只换 Wakeflow 自己发过的字节，2026-11-15“插件更新不必每次确认”的理由同样适用，但那张表今天只收私有目录里的文件（`claude-code-host.ts:137-145` 的说明）。**建议 (a)**：形式在使用者跟踪的目录里，很少变；确认一次的代价小于改那条裁决的边界。
- **O2 被改过的形式文件。** (a) 只换已知旧版、未知的不动（第 7 节），`CLAUDE.md`/`AGENTS.md` 的 Change Discipline 补半句“改了形式要登记旧摘要”，生成目录那一段补一句，指令文件的这两处先逐行给使用者看；(b) 有差别就换（助手的做法），不要摘要表；(c) 只建不换。**建议 (a)**：(b) 会改回使用者有意的改动，(c) 让更新永远到不了已有工作区。
- **O3 status 与 verify 这一版要不要点名形式。** (a) 不做，登记（缺了的形式由 Test 的 `environment` 暴露，出路是对账）；(b) 做，约 80 行，动共享的资产类型与 `host-settings-assets` 门。**建议 (a)**：守住 V2 的大小；真实使用里出现了缺形式的那一轮再做。

**维护者可定的：**

- M1 源放 `assets/agent-text/forms/`，带 `claude-code` 标记，字节经 `helpers:build` 生成进运行时（第 3 节）。建议同意。
- M2 Design 的宿主差别用一句点名两个宿主的话，不加第 13 个占位符（第 6 节第 1 点）。建议同意。
- M3 允许列表的含义：列了的在第一步之前加载，缺了是 `environment`，没列的只在步骤自己点名时用并写进风险（U1）。建议同意。
- M4 形式只用于已提交的落地；基线取目标基线运行的 revision，加提交数核对（第 2 节）。建议同意。
- M5 旧对旧不干净记 `cannot-conclude` 加 `harness-defect`。建议同意。
- M6 计划第 4 节第 4 件挪进收尾走查（第 8 节）。建议同意。
- M7 V1 不放宽任何上限：所有句子放在有余量的文件里（第 4 节）。建议同意。

**没定下的**：desktop 会话列不列 Test 面的项目技能、Codex 的技能发现、宿主会不会把制品里 `forms/` 当成插件技能——都没有量过，交给收尾的两轮；V2 的行数是估计，实现超过约 350 行时按第 7 节的退路另议。
