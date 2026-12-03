# B2 设计说明：会话里改过的取值在恢复与重开时保留

- 状态：待挑错。依据：计划第 3 节（已裁决）与第 4 节 B2 行、挑错 K1–K3、S1–S5、M6、M8、M9、M1 的抓取、登记簿 H17、H18、L36、
  门日志 §13.335；树 `dev/1.4.11` 于 `464d750e`。`path:line` 是读到的（`src/` 下省略前缀），"推断"另标。两种传输同批，不留 X/Y 缺口。

## 0. 结论

1. **记录**：Stop 记录加可选键 `effort`。PostModelSwitch 这一版**不能记**：新事件种类在 1.4.10 的读者那里是"外来文件"，计入
   `skipped`，status 降级、verify 的 hook 通道门失败，1.4.10 的修剪还永远删不掉它（回退之后一直失败）。这一版只放读者的
   容忍（认不出的事件名不计 `skipped`、不返回、照龄修剪），记录与带模型留到 1.4.12；其间两种传输重开都照配置的模型并说明。
2. **一个函数** `windowSessionChoicesOf`，在 `application/observation`（新模块 `window-session-choices.ts`），沿清空接替链给出
   每个值的"最后取值"与"是不是使用者的选择"。status 自己那份扫描改读会话事实索引的 `valuesOf`（同一个"最后取值"）。
3. **代码证明裁决第 2 条要细化**：绑定的启动取值只在登记与替换时按此刻配置写；恢复与原地重启带着现在配置的强度却不更新它，
   认下清空的会话时它记替换那一刻的配置而进程仍是旧值。一律"与绑定比"会把 Wakeflow 自己带的值当成使用者的，配置改两次之后
   再也传不到那个窗口（K1 从侧门回来）。改为按"进程段"比，绑定只在它说得准的地方作数（第 2.2 节）。
4. **进入启动**：规则在宿主里算一次（新的可选宿主成员 `resolveLaunchValues`），同一份结果进三处：inspect 的
   `launchIntent.execution.arguments`（两个助手照用）、desktop 的宿主工具步骤（带 `value`，新增 `set_session_effort`）、结果里
   新的 `launchValues`。绑定、请求、意图摘要、`drifted` 不变。

## 1. 记录的改动

- **`effort`**：`HostHookObservation`、输入、`OPTIONAL_RECORD_KEYS`（`kernel/hook-observations.ts:300-327`）各加一项，文法
  `^[a-z][a-z0-9-]{0,31}$`（同 `startSource`，`:393`），内核不维护取值表（同 `permissionMode`，`:137-143`）。观察器只在 Stop 上取
  `effort.level`（M1 第 4、7 行；提示事件不带，第 3 行），逐字段降级（`entrypoints/wakeflow-hook-observer.ts:296-332,371-399`）。
  记录标识只由认得的键派生（`hook-observations.ts:517-532`），不变。1.4.10 的解析略过不认识的键（`:584-596`）：容得下；1.4.9
  拒绝，只影响从 1.4.9 起没重启过的窗口（计划 §8）。
- 权限模式照旧取"任何带它的记录"（每种事件都记，`wakeflow-hook-observer.ts:385`）。"工具时刻的记录"今天不存在：PreToolUse 只给
  写守卫、不写记录（`:67-69`；`hosts/claude-code/claude-code-hook-fragment.ts:145-154`），不为此给每次工具调用加 hook。状态栏不加
  写入方（M1：它没有权限模式）。
- **PostModelSwitch 为什么不能记**：文件名模式写死六个事件（`kernel/hook-observation-directory.ts:21-24`）；名字不合的文件归外来
  （`hook-observations.ts:1093-1100`），计入 `skipped`（`:1209-1222`）；status 见 `skipped > 0` 即降级
  （`application/observation/workspace-observation.ts:1317-1322`），verify 门失败（`capabilities/observation/decide.ts:794-818`）；修剪
  只认合模式的名字（`hook-observations.ts:700-703`）。status 结果 `lastObservation.event`（`wakeflow-status-result.schema.json:962-970`）
  与托管证据清单（`managed-evidence-manifest.schema.json:116-117`）也是封闭枚举。"新键"的读者容忍 1.4.10 先放过（H18），"新事件"
  没有；通知（A7）当年直接加、让旧服务降级到重启（`hook-observations.ts:89-93` 的旧口径）。这是第二次，合成一条通用规则。
- **这一版的容忍**：文件名模式的事件段放宽为 `[a-z][a-z0-9-]{0,31}`；`namePrefilter`/`scanEntry`（`:973-984,1111-1126`）对不在
  `HOST_HOOK_EVENTS` 的事件返回 null（与"被事件过滤掉"同一种：不读、不计、不返回）；修剪随模式照龄删。写入方仍拒绝未知事件
  （`:542`）；助手按事件名列文件（`assets/shared/cleared-session-records.mjs:20-27`），不受影响。代价：名字像记录、事件认不出的
  伪造文件不再让 verify 失败（它本来只算外来）。头注释 `:89-93` 改写。1.4.12：注册 PostModelSwitch、记 `requestedModel` 与
  来源，status 的 `lastObservation` 不取它，带进 `--model` 前核别名文法（第 7 节）。

## 2. "最后取值"与"是不是使用者的选择"

### 2.1 位置、输入、结果

- 层：`application/observation`（`tooling/architecture/layer-map.cjs:24-32,76`）。端点与 status 都在 capabilities；宿主拿不到
  application（`:43`），所以宿主用的类型放 `workspace/window-runtime/wakeflow-window-launch-instructions.ts`。
- `windowSessionChoicesOf({ records, boundSessionId, registered })`：`records` 是接替链上各会话的记录（绑定会话加至多 8 个前任，
  `application/observation/cleared-session-link.ts:46,52`）；`registered` 是绑定的 `launch.values`
  （`workspace/window-runtime/wakeflow-window-host-binding.ts:63-69`，1.3.0 之前的绑定为 null）。结果
  `{ permissionMode, effort }` 各为 `{ last: string | null, chosen: boolean }`。记录字段与启动取值同名即同一设置（约定，写进类型注释）。
- 没有观察到（无记录或过了 30 天保留期，`hook-observations.ts:288`）：`last: null, chosen: false`，照现在的配置。
- status：构建器（`window-session-facts.ts:232-266`）按会话留"最新一条带值的记录"三项（权限模式、Stop 上的强度、自己的启动模型），
  `valuesOf(sessionId)` 沿 `predecessorOf` 往回取最新的；`workspace-observation.ts:617-621,635-638,659-660` 的四张表删掉。
  **报告的变化**：模型不变；权限模式在绑定会话自己有带值记录时不变（前任的记录都早于清空，`cleared-session-link.ts:12-16`），
  只在"认下之后还没对话"的会话上从 null 变成前任的值，那正是进程在跑的模式（M1 第 12 行）。Schema 不动；强度不进 status。
  两种 `last`（流式聚合、按链的列表）用同一组记录向量钉成同一个答案。

### 2.2 进程段规则（细化裁决第 2 条）

读到的：重启参数里的强度是现在的配置（`hosts/claude-code/claude-code-window-launch-instructions.ts:116-132`），恢复保留 `--effort`
（`hosts/claude-code/assets/tmux.mjs:964-998`）；原地重启没有登记步骤（`claude-code-window-steps.ts:115-116`），`relocate` 不碰启动
事实（`capabilities/endpoint/service.ts:1484-1487`），启动事实只在登记与替换时按此刻配置写（`:935-957,1345-1406`）；认下的替换也
如此，进程却保留原参数（`references/windows-and-pods.md:207`）。推断的后果：配置强度 high→xhigh、更新时原地重启，会话跑 xhigh、
绑定仍是 high，"xhigh ≠ high"被当成使用者的；配置再改成 max，窗口停在 xhigh。

规则（每个值各算）：链上带该值的记录按记录次序排好，用"装载运行时的开始"（来源 `startup`、`resume` 或缺省，
`window-session-facts.ts:96-106`）切成进程段，每段有首值 F、末值 L。从最新一段往回走，只要这一段的 F 等于上一段的 L（重启时带过去
的或宿主留下的）就继续，得到一串连续的段：

| 情形 | 是不是使用者的选择 |
| --- | --- |
| 这一串里有一段 L ≠ F（段内有人改过） | 是，取最新的 L |
| 否则最早一段是绑定会话自己的第一段（会话不是由清空开始的） | F ≠ 绑定记的配置取值才是（重开时带过去的） |
| 否则最早一段以不同于上一段的值开始（那次启动应用了配置） | 不是 |
| 否则它是前任会话的启动段（基准是已被替换的绑定） | 不是 |
| 否则它的开始记录已过保留期 | L ≠ 绑定记的配置取值才是（裁决第 2 条原样） |

核过的路径：L36 那一行（S1 切手动并走一轮、清空、认下 S2、重开）→ 是，之后的恢复与再重开仍是；配置改一次或两次再原地重启、
认下前改过配置 → 不是。desktop 的接管是一次 `--resume`（`assets/desktop.mjs:640-650`），登记前的首轮不写提示与停止记录
（`wakeflow-hook-observer.ts:505-506`），第一段带值的就是接管段，第二行生效。漏判（推断）：Wakeflow 恢复之后、第一轮之前改的当成
Wakeflow 自己的；只偏向配置一侧，不会误带。

## 3. 规则落在宿主里

- 模式次序与强度集合是 Claude Code 的事实：新的可选宿主成员 `resolveLaunchValues({ model, intent, profile, session })`
  （`workspace/host/wakeflow-host.ts:93-99` 旁），Codex 不给（结果 null）。
- 输出每个名字一项 `{ configured, observed, used, source }`，`source`：`configured`（没改过或没观察到）、`session`（带上了）、
  `tightened`（比配置松，收紧）、`not-kept`（`plan`、`dontAsk`、认不出的模式，集合外的强度）、`transport`（desktop 上配置的
  `bypassPermissions` 改成 `auto`）。模式按计划第 3 节的表取较紧的；强度集合 low–max（宿主的，比配置的 medium–max 宽，
  `wakeflow-config.schema.json:1067-1070`）；模型恒为 `configured`。分支同渲染器（`claude-code-window-launch-instructions.ts:257-268`）。

## 4. 取值怎样进入启动

- **端点**：`loadHookSessions`（`service.ts:518-551`）先用开始与结束记录建链，再一遍流式扫描收链上各会话的记录，取代 `ownRecordsOf`
  （`:502-509`）。代价不变：会话过滤在读完文件之后（`hook-observations.ts:1113-1125`），那次查询本来就读每个记录文件；有读不出的
  照旧失败。`inspectionResult`（`service.ts:1112-1170`）算 choices → `resolveLaunchValues` 一次 → 交给 `renderLaunchInstructions`
  （输入加 `resolved`，`:875-886`）与 `renderSteps`（输入加 `values`，`workspace/host-runtime/wakeflow-window-transport-port.ts:130-137`）。
- **tmux**：参数就是结果。重开带 `--permission-mode <used> --effort <used>`，`--model` 照配置；恢复、原地重启、`--undo-clear` 由助手
  照旧丢掉模型与权限模式（`tmux.mjs:966-998`），强度用 `used`。步骤不变（`claude-code-window-steps.ts:81-120`）。助手只照
  `execution.arguments` 起进程（`tmux.mjs:870-880`；desktop 只禁几个旗标，`desktop.mjs:98-112,703-735`），所以不改；`tmux.mjs:964-966`
  的注释（"要到 1.4.11 才记"）随下一次本来就重建助手的批次改，不为一行注释让各工作区重发助手。
- **desktop**：`desktopLaunch`（`claude-code-window-steps.ts:140-147`）改为 launch → register/replace → `set_session_permission_mode`
  （`value`）→ `set_session_effort`（`value`）→ `set_session_title`。恢复归档与认下不设值。不设模型（第 13 节第 3 项）。
- **文字**（逐句）：
  - "set ... `set_session_permission_mode` ... to `"auto"`" 三处（`claude-code-agent-text-profile.ts:162-165,313-315`；
    `references/desktop-flow.md:39-46`）改为"照这次 inspect 的宿主工具步骤设权限模式与强度，用每步的 `value`；配置是
    `bypassPermissions` 时这里设 `auto` 并告诉使用者"；`desktop-flow.md:137-138,199` 与 profile `:246` 的"its permission mode and title"
    改为"the values its steps carry"；README 的"switches a window there to the `auto` permission mode"（`:475-476`，中文 `:524`）改为
    "to its configured permission mode"。
  - `windows-and-pods.md:130-133` 收窄为：重开一个开着的窗口，会话里改过的权限模式与强度在配置的限度内保留（inspect 的
    `launchValues`），手动设的模型不保留；重开之后、投递之前点名它，说出模型这一句与每个 `source` 不是 `configured`、`session` 的项。

## 5. 摘要与 `drifted`

意图摘要只覆盖窗口事实与 `hosts` 段（`workspace/window-runtime/wakeflow-window-launch-intent.ts:186-221`），执行摘要覆盖配置取值
（`:229-248`，登记时服务端算，`service.ts:935-957`）。渲染的参数不进任何摘要，`drifted` 仍只表示"这个窗口的配置自握手之后变了"
（`capabilities/observation/service.ts:1119-1149`）。只有 `claude-code-window-launch-instructions.ts:209-211` 的注释"登记进绑定的就是
启动命令里实际带的值"改为"绑定记配置的启动取值；实际用的在 inspect 的 `launchValues`"。

## 6. 结果里报告什么

`inspectionResult`（封闭，`wakeflow-window-host-binding-registration-result.schema.json:151-167`）加必有成员 `launchValues`：null，或
名字到 `{ configured, observed, used, source }` 的映射（与绑定 `values` 一样开放、至多 16 项）；host-tool 步骤（`:693-715`）的 `tool` 加
`set_session_effort`、`needs` 加 `effort`、可选 `value`（1–64 字符）。结果 Schema 不在 `tools/list` 里，目录字节不变；`schema:build`、
`schema:check`。没有请求成员、绑定成员；登记结果不加（第 13 节）。

## 7. 伪造或错误的记录

记录从窗口的 shell 写得到（写守卫拦不住 Bash，`entrypoints/wakeflow-hook-write-guard.ts:30-32`），标识可算。最坏：权限模式只会
更紧（表的输出不比配置松，取值来自固定的五个词，`plan`/`dontAsk`/乱写照配置），重开后的窗口停在每个权限提示上，status 的
`attention` 会点名；强度在宿主集合里任选一个，费用或质量变了，权限不变；模型这一版不带。参数逐个传（tmux 逐个加引号，
`tmux.mjs:870-880`；desktop 是 argv 数组），取值又来自固定集合，注入不了旗标。1.4.12 带模型时必须先核别名文法
（`MODEL_LABEL_PATTERN` 允许以 `-` 开头，`hook-observations.ts:390`）。伪造的未知事件文件不读。

## 8. 限度（写进文字与登记簿）

① 最后一轮之后（空闲时）改的看不见，下一轮的记录才有（M1：空闲时没有输入报告模式，状态栏没有模式）。② Wakeflow 恢复之后、
第一轮之前改的当成 Wakeflow 自己的。③ 历史过了 30 天按表的最后一行退回裁决的比较，全无记录照配置。④ desktop：`get_session` 只对
本会话启动的会话报告权限模式，Controller 设完读不回，下一轮的记录才看得见。⑤ 恢复保留会话自己的模式，即使比配置松；"不比配置
松"只管重开。⑥ 模型：两种传输重开都照配置，1.4.12 起按 PostModelSwitch 带。

## 9. 兼容

- 1.4.10 的服务（没重启的窗口或回退 `main`）只多读到 `effort` 键，容得下；不写新事件、没有持久化的新形状，回退干净。1.4.10 的
  助手照新参数起进程、恢复照旧丢两样，行为正确。拿着旧文字的 Controller：tmux 上参数自带取值，只是提醒说宽了；desktop 上可能照旧
  设 `auto`，下一次重开时按第 2.2 节不算使用者的、照配置收回。desktop 一轮核对"更新之后重读参考"（profile `:247`）。

## 10. 测试

- 0 级：`tests/application/observation/window-session-choices.test.ts`（新）——表的五行各一条；L36 那一行逐条记录写成向量（手动、
  一轮、清空、认下、重开、再恢复）；配置改一次与两次、认下前改配置、带过去的值跨恢复、恢复后第一轮前改（钉住漏判）、无记录、
  过期。`window-session-facts.test.ts` 加 `valuesOf` 与两种 `last` 同答。`tests/hosts/claude-code/` 的启动取值：模式 5×3 表、`plan`/
  `dontAsk`/认不出、强度集合、`transport`、渲染的参数；`claude-code-window-presence-steps.test.ts:337` 改成带值并加
  `set_session_effort`；结果 Schema 形状。
- 1 级：`tests/kernel/hook-observations.test.ts`——`effort` 往返、标识不变、文法拒绝；`hook-observations-forward.test.ts`——认不出
  事件名的文件不计 skipped、不返回、过期被删。
- 2 级（现场没过的那一行）：端点 inspect（`tests/capabilities/endpoint/inspect-judgment.test.ts` 或新文件），一次性工作区写入上述
  记录、认下后的绑定、旧制品 → `launch-and-bind`，`execution.arguments` 含 `--permission-mode default`、`source: session`；desktop
  测试宿主上步骤带 `value: "default"`；配置 `acceptEdits` 对会话 `auto` → `tightened`；原地重启带 `--effort low`。
  `tests/capabilities/observation/service.test.ts:589` 一带：认下未对话的会话报告前任的模式。
- 3 级：观察器只在 Stop 上记 `effort`；场景链照跑。5 级：`agent-text-live-guidance.test.ts:777,810,903,943,1024` 五处钉子随文字改。
- **tmux 一轮**（一次性工作区，agent 驱动，不用 `/model`、`/effort`）：① L36 行照计划次序（Shift+Tab 到手动 → 一轮 → 清空 → 认下
  → 换构建使它变旧 → 重开），新会话首条提示记录是 `default`，投递前说了模型那句；再恢复一次仍是手动。② 配置 `acceptEdits`，
  登记前把启动参数手改成 `--permission-mode auto` → 重开得 `acceptEdits` 并说明。③ Shift+Tab 到 `plan` → 重开照配置并说明。
  ④ 登记前手改 `--effort low` → 原地重启与重开之后 Stop 仍是 low。⑤ 没改过的窗口：配置强度改两次、各原地重启一次，两次都跟上
  （K1 回归行）。⑥ 更新途中旧服务的 status 不因新记录降级。
- **desktop 一轮**（使用者在场）：配置 `acceptEdits` 的新窗口接管后设的是 `acceptEdits` 与配置强度；接管之后、设值之前读一次
  `get_session`，量 `--effort`、`--model` 活没活过接管；使用者自己在应用里改模式、强度、模型并各走一轮 → 重开，前两样按表保留、
  模型不保留并说明；配置 `bypassPermissions` 设成 `auto` 并说明。这一轮之前 desktop 的一半记为没有验证。

## 11. 实现清单（依赖次序）、文件、大小

1. 内核：`effort` 键；文件名模式放宽与未知事件；头注释。2. 观察器：Stop 的 `effort.level`。3. 会话事实 `valuesOf`；status 的扫描
改读它（`workspace-observation.ts:604-660`）。4. `window-session-choices.ts`。5. workspace 类型：choices、resolved、resolver；
`WakeflowHost.resolveLaunchValues?`；步骤输入 `values`；host-tool 步骤 `value`；`WakeflowWindowStepNeed` 加 `effort`。6. 宿主：resolver，
两个渲染器用 `resolved`，`:209-211` 注释，`claude-code-host.ts:129` 旁接上，desktop 步骤。7. 端点：链上记录一遍扫描；inspect 接
choices → resolved → execution、steps、`launchValues`；结果 Schema 与 `schema:build`。8. 文字与钉子。9. 登记簿：H18、L36 关闭写余项；
新条目——模型（1.4.12）、desktop 接管后的强度与模型（X）、第 8 节的限度；门日志一节。10. `build:artifacts:committed`、第 1 档、
`smoke:artifacts`、`wf handoff`。每步带上它那一级的测试。

文件：`kernel/hook-observations.ts`、`kernel/hook-observation-directory.ts`、`entrypoints/wakeflow-hook-observer.ts`、`application/observation/`
三个（`window-session-choices.ts` 新）、`workspace/` 三个类型文件、`hosts/claude-code/` 四个、`capabilities/endpoint/service.ts`、登记结果
Schema 与生成物、两份参考、约十个测试文件；不碰 `assets/`，不跑 `helpers:build`。大小（推断）：运行时约 450–500 行，测试约 550–650
行，文字约 25 行，合计约 1,000–1,150 行；比计划的 600–900 多出的是进程段规则与通用的事件容忍。

## 12. 不做

- 不注册 PostModelSwitch、不写新事件、不带模型；不加状态栏写入方、PreToolUse 观察；不往绑定、请求加成员；登记结果不加（待定）；
  status 不加强度；助手不改；Codex 不变（`launchValues: null`）；恢复照旧不传模型与权限模式；不给配置加"手动"；不带 `plan`、
  `dontAsk`；desktop 不设 `bypassPermissions`、不设模型。

## 13. 要维护者定的

1. **比较的基准**：第 2.2 节的进程段规则（绑定只在窗口自己的第一段与历史过期时作数）取代"一律与绑定比"。理由是恢复与认下让
   绑定说不准进程的启动取值（证据在该节）。不同意的话，要接受配置改两次之后传不到窗口。
2. **登记结果要不要也报 `launchValues`**：请求里没有助手实际用了什么（打印的观察不带参数，替换只按配置算，`service.ts:1381-1406`），
   登记结果只能重算，inspect 到关窗之间写下一条记录时会与实际不符。建议只在 inspect 里报。
3. **desktop 的模型**：若 desktop 一轮量到接管之后 `--model` 丢了，1.4.12 是否加 `set_session_model` 步骤。配置写的是别名，工具收
   选择器标识，两者的对应今天给不出，应用还可能为改模型问使用者。
