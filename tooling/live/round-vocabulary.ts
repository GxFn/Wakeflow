/**
 * Wakeflow Tooling / Live：现场一轮的定义（`wf live check`，1.4.11 批 T2；设计说明 `t2-design-note.md` 第 2 节与维护者的
 * 决定 `t2-maintainer-decisions.md`）。
 *
 * 一轮是一个提交的 TS 模块（`tooling/live/rounds/<id>.ts`），像故障矩阵那样是带类型的常量：断言是下面这个封闭的
 * 联合，写错由类型检查拦下，不为它写解析器。只收这一版三轮（1.4.11 的 tmux 一轮、桌面一轮与真实环境走查）用得到的
 * 谓词与 Demand 量；每个谓词与每个量在提交的一轮里至少有一行用它，测试里有它通过与不过的例子
 * （`tests/tooling/live/round-check.test.ts`，Demand 的量在 lab 的归档上）。
 *
 * - **断言只说发生了什么**，从不说一个会话说了什么。一行的通过要靠一句话（告诉了使用者、点名了取值）时，那句话是
 *   `attest`：问法让"是"恰是 1.4.11 该有的行为，驱动者答"否"这一行不过；回执里列出驱动者的回答，这一行最多是
 *   "驱动者陈述"，从不算通过。两种结果都可以接受的宿主事实是 `notes`（驱动者记下），从不是断言或陈述。
 * - **判决只能建立在读到的东西上**（T2 评审的决定）：读的来源已知不全时（hook 记录超出读取上限或有读不出的、用量
 *   有丢的或读不出的行、助手的记录或强制释放的回执没读全、有读不出的 Demand、段没有两端、槽的会话归属不明），一条
 *   没读到的记录能改变的判决是"未观察"并写明原因；改变不了的照判（已满足的"至少 n"通过，已超出的"恰好 n"/"至多
 *   n"不过，找到一次触碰的 `untouched` 不过）。`startOrder` 比的是第一次启动，槽自己更早的一次没读到就可能反过来，
 *   所以次序反了也只在读全时不过。每一处对记录的比较都经 `round-predicates.ts` 的 `verdictOnRead`。
 * - **"使用者的选择留住了"一并断言它与配置的取值不同**（RC-05）：`sessionValue` 的 `kept` 没有别的写法，取值等于
 *   配置时那只是启动参数的回声，判为不过。
 * - **要驱动者存下 Wakeflow 工具结果的断言**（`saved`）这一版不判：回执写"未观察：要存下的工具结果，本版不支持"，
 *   同一行里对记录的断言照判（决定第 1 条；`saved` 登记给 1.4.12，open-items D18）。有 `saved` 的一行这一版到不了
 *   "驱动者陈述"：陈述都答"是"也是"未观察"（另有断言不过或陈述答"否"时是"不过"），陈述的回答照样列在回执里
 *   （`round-check.ts` 的 `rowVerdict`）。
 */

/** 槽的角色：controller、design、test 在主 pod 里各一个；产品槽在开始标记里对到配置里的仓库。 */
export type LiveSlotRole = "controller" | "design" | "test" | "product";

/** 个数：恰好、至少或至多。 */
export type LiveCount = number | Readonly<{ atLeast: number }> | Readonly<{ atMost: number }>;

/**
 * 一个 Demand 量什么：数的经 `wf metrics demands` 的读法（`measureArchivedDemands`）或归档的事件得出，判定拿
 * `LiveCount` 比；字的拿 `equals`/`notEquals` 比。
 */
export type LiveDemandNumberMeasure =
  /** 需求包记录的验收条目数。 */
  | "criteria"
  /** 验收条目里在测试决策一节没有一条以它的 `ac-N` 开头的检查的个数。 */
  | "criteria-without-check"
  /** 实现目标里有过 `accept` 决定的个数。 */
  | "implementation-accepted"
  /** 准备过的测试投递数。 */
  | "test-deliveries"
  /** 测试结果的份数（Test 半边的尝试）。 */
  | "test-attempts"
  /** 测试结果里逐步判定的条数。 */
  | "test-step-verdicts"
  /** 第一份决定是 `escalate` 的测试结果数。 */
  | "test-escalations"
  /** 回答过的升级数。 */
  | "escalations-answered"
  /** 谱系是 `contract-replacement` 的测试目标数（使用者选了换合同）。 */
  | "contract-replacements"
  /** 替换合同的测试目标里有过 `accept` 决定的个数。 */
  | "replacement-accepted"
  /** 测试步骤里引用的证据恰是一次证据记录返回的引用对的步数。 */
  | "steps-citing-returned-evidence"
  /** 测试步骤里引用的证据不是任何一次证据记录返回的引用对的步数。 */
  | "steps-citing-other-evidence"
  /** 导入时归为 Controller 推的续跑短句的 prompt 数。 */
  | "nudge-prompts-at-import"
  /** 导入时归为任务包之外来的 prompt 数。 */
  | "outside-prompts-at-import"
  /**
   * 测试决定 `escalate{harness-defect}` 点名的步骤里，被审的那份结果判为没通过、失败分类是 `harness-defect` 或
   * `needs-decision` 的不同步骤数（出路连到那一步上，T2 评审 S10；从事件得出，还开着的 Demand 也量得出）。
   */
  | "harness-escalated-failed-steps";

export type LiveDemandTextMeasure =
  /** `completed`、`cancelled`，还开着为 `open`。 */
  | "outcome"
  /** 第一份投递的第一个结局（`accepted`、`rejected-before-send`……，没有记为 `none`）。 */
  | "first-delivery-disposition";

/** 一个权限模式或推理强度要等于什么。 */
export type LiveValueExpectation =
  /** 恰是这个取值。 */
  | Readonly<{ equals: string }>
  /** 使用者的选择留住了：恰是这个取值，而且与段末配置的取值不同（RC-05）。 */
  | Readonly<{ kept: string }>
  /** 等于段末配置的取值。 */
  | Readonly<{ configured: true }>
  /** 等于段末配置的取值，而且配置在段里变过（段首与段末的配置取值不同）：跟上了一次改动，不是回声。 */
  | Readonly<{ configuredAfterChange: true }>;

export type LiveAssertion =
  /** 槽的会话在段里的 `session-start` 记录。 */
  | Readonly<{
      kind: "sessionStarts";
      slot: string;
      /** SessionStart 的来源（`startup`、`resume`、`clear`、`compact`）；不给即任何来源。 */
      source?: string;
      /** 只数段首绑定的那段对话（恢复的是同一段对话）。 */
      sameConversation?: boolean;
      /** 只数写记录的观察器属于这次判定所用制品的（manifest 摘要相同）。 */
      currentArtifact?: boolean;
      count: LiveCount;
    }>
  /**
   * 槽的会话记录上的权限模式或推理强度。`after-last-start`：段里最后一次 `session-start` 之后第一条带着它的记录；
   * `before-last-start`：那之前、段内最后一条带着它的记录（会话原来的取值）。
   */
  | Readonly<{
      kind: "sessionValue";
      slot: string;
      field: "permissionMode" | "effort";
      pick: "after-last-start" | "before-last-start";
      expect: LiveValueExpectation;
    }>
  /**
   * 段首与段末的绑定（两条标记的快照；段末没有绑定为 `absent`，没有快照为未观察），与段末绑定带过去的会话取值
   * （null 是没带）。
   */
  | Readonly<{
      kind: "binding";
      slot: string;
      change: "unchanged" | "replaced" | "created";
      carried?: Readonly<{ permissionMode?: string | null; effort?: string | null }>;
    }>
  /** 段末那一刻、经运行时的会话事实：窗口是不是换成了别的对话、绑定的会话结束了没有。 */
  | Readonly<{ kind: "windowFact"; slot: string; fact: "switched" | "ended"; is: boolean }>
  /**
   * 段里没碰过：没有提示、没有 `session-start`、没有助手为这个窗口留下的推送记录（推过续跑短句，或桌面上告诉
   * Controller 可以推），绑定没变（会话结束的记录不算碰过）。观察器不记没有绑定的对话里的提示，推进一个换过对话的
   * 窗口只有助手的记录看得见。
   */
  | Readonly<{ kind: "untouched"; slots: readonly string[] }>
  /** 段里的 `user-prompt-submit`：段首绑定的会话、段末绑定的会话，或槽的任何会话。 */
  | Readonly<{
      kind: "prompts";
      slot: string;
      session: "start" | "end" | "any";
      count: LiveCount;
    }>
  /** 段里助手为这个窗口留下的续跑短句记录。 */
  | Readonly<{ kind: "nudges"; slot: string; count: LiveCount }>
  /**
   * 段里的公共工具调用（用量记录）：工具不带 `wakeflow_` 前缀，`op` 是记录里的一对（`operation=replace`）。用量
   * 不带调用的窗口，所以这一条不分调用方。1.4.12 起行里抄着结果的几样（ADR-0034 的 2026-12-07 补记）：`slot` 是窗口
   * inspect 查看的那个槽（行里的配置槽对上这个槽在配置里的窗口），`judgment` 是 inspect 给的判断
   * （`condition/action[/reason]`，整串相等），`next`、`nextOwner` 是结果显示的前沿与责任方。
   */
  | Readonly<{
      kind: "calls";
      tool: string;
      op?: string;
      ok?: boolean;
      reason?: string;
      slot?: string;
      judgment?: string;
      next?: string;
      nextOwner?: string;
      count: LiveCount;
    }>
  /** 窗口的工作认领：段首、段末在不在，段里强制释放的回执数。 */
  | Readonly<{
      kind: "claims";
      slot: string;
      atStart?: "present" | "absent";
      atEnd?: "present" | "absent";
      forcedReleases?: LiveCount;
    }>
  /**
   * 槽在段里第一次以这次判定所用制品启动（`session-start`，观察器的 manifest 摘要相同）的时刻：早于 `before` 里每个
   * 槽的同一时刻（那个槽没有就不算在前；它有没有起来由同一行的 `sessionStarts` 断言）。
   */
  | Readonly<{ kind: "startOrder"; slot: string; before: readonly string[] }>
  /** 这一行的 Demand（`LiveRow.demand`）量出的数或字。 */
  | Readonly<{ kind: "demand"; measure: LiveDemandNumberMeasure; count: LiveCount }>
  | Readonly<{
      kind: "demand";
      measure: LiveDemandTextMeasure;
      equals?: string;
      notEquals?: string;
    }>
  /**
   * 这一行的 Demand 里第 `delivery` 份投递：服务端的落地规则给什么、助手的规则与它的分歧（null 是一致；种类同
   * `wf metrics census` 的 F7）。
   */
  | Readonly<{
      kind: "landing";
      delivery: number;
      server?: "landed" | "not-landed";
      disagreement?: string | null;
    }>
  /** 要驱动者存下的 Wakeflow 工具结果：这一版不判（决定第 1 条）。 */
  | Readonly<{ kind: "saved"; what: string }>;

/**
 * 一行。`class`：1 全由记录判，2 有要存下的工具结果的断言（`saved`），3 没有断言、只有驱动者陈述；测试核对它与
 * 断言推出的一致。`demand`：这一行读哪个 Demand——段里第 n 个开始的（`segment`），或开始标记之后第 n 个开始的
 * （`run`，走查的几行都读同一个 Demand）。
 */
export interface LiveRow {
  /** 跨版本不变；退役的不复用（测试钉住清单）。 */
  readonly id: string;
  readonly title: string;
  readonly class: 1 | 2 | 3;
  /** 驱动者做什么，一句。 */
  readonly setup: string;
  readonly demand?: Readonly<{ segment: number }> | Readonly<{ run: number }>;
  readonly assert: readonly LiveAssertion[];
  /**
   * 驱动者陈述的附项：键是稳定的短名，值是要回答"是 / 否 / 没看到"的那句话，问法让"是"恰是该有的行为（"否"让这一行
   * 不过）。
   */
  readonly attest?: Readonly<Record<string, string>>;
  /** 驱动者要记下的宿主事实（两种结果都可以接受）：回执里照列，不进判决。 */
  readonly notes?: readonly string[];
}

export interface LiveRound {
  readonly id: string;
  readonly title: string;
  readonly transport: "tmux" | "desktop" | "any";
  /** 槽名 → 角色。 */
  readonly slots: Readonly<Record<string, LiveSlotRole>>;
  readonly rows: readonly LiveRow[];
}

/** 一行断言用到的槽。 */
export function slotsOfAssertion(assertion: LiveAssertion): readonly string[] {
  switch (assertion.kind) {
    case "untouched":
      return assertion.slots;
    case "startOrder":
      return [assertion.slot, ...assertion.before];
    case "calls":
      return assertion.slot === undefined ? [] : [assertion.slot];
    case "demand":
    case "landing":
    case "saved":
      return [];
    default:
      return [assertion.slot];
  }
}

/** 断言推出的类：有 `saved` 为 2，没有断言为 3，其余为 1。 */
export function derivedRowClass(row: LiveRow): 1 | 2 | 3 {
  if (row.assert.length === 0) return 3;
  return row.assert.some((assertion) => assertion.kind === "saved") ? 2 : 1;
}

const ROW_ID = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/u;

/** 一行定义里类型检查拦不下的错：返回第一处，没有为 null。 */
function rowProblem(round: LiveRound, row: LiveRow): string | null {
  if (!ROW_ID.test(row.id)) return "id";
  if (row.class !== derivedRowClass(row)) return "class";
  for (const assertion of row.assert) {
    if (slotsOfAssertion(assertion).some((slot) => round.slots[slot] === undefined)) return "slot";
    if ((assertion.kind === "demand" || assertion.kind === "landing") && row.demand === undefined) {
      return "demand";
    }
  }
  return null;
}

/**
 * 一轮的定义：行 id 唯一、合文法，声明的类与断言推出的一致，断言用到的槽都声明了，读 Demand 的断言所在的行点名了
 * 读哪个。一处不对，导入这一轮时就抛出（判定从不拿一份坏定义去判）。
 */
export function defineRound(round: LiveRound): LiveRound {
  const ids = new Set<string>();
  for (const row of round.rows) {
    const problem = ids.has(row.id) ? "duplicate" : rowProblem(round, row);
    if (problem !== null) throw new Error(`live round ${round.id} row ${row.id}: ${problem}`);
    ids.add(row.id);
  }
  return Object.freeze(round);
}
