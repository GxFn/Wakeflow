/**
 * Wakeflow Governance / Observation：一条 Demand 的判断（1.4.8 设计第 4 节）。
 *
 * 输入是从记录里取出的小数据（`DemandJudgmentRecords`，由 `demand-judgment-records.ts` 从审计出的历史构造），
 * 输出按验收单元（实现任务包的验收锚点、测试合同的步骤）给出三列——结论、依据、凭什么接受——再按验收条目取
 * 最弱的那个单元，最后列出"需要你看的"那几处矛盾。函数是全的：每个查找都有退路，什么都不抛；它不参与任何
 * 决定，只给评审决定的返回、完成的返回与归档页读。这里没有 I/O。
 *
 * 规则表：
 * - U1 单元自己的记录：锚点取目标报的状态（没跑算"没有"依据），步骤取本次尝试的判定或沿用的 approved 基线；
 * - U2 Controller 的检查：只算审的是当前结果的决定，取最近一份有检查点名这个单元的决定；其中有 failed 即不成立，
 *   否则有 inconclusive 即不知道，否则成立；依据取得出这个结论的那几条检查里最强的 `establishedBy`；
 * - U3 合并：有检查时结论取检查的，与单元自己的结论相同时依据取两者里强的；没有检查时取单元自己的，只是当前
 *   结果上最近的决定写于 1.4.8 之前时，锚点的依据是"未记录"；
 * - U4 更早一轮结果上的检查只作注记（`earlierCheck`），从不给结论或依据；
 * - U5 凭什么接受：接受决定点名的交出去的条目、搁置后带回的使用者回答、已回答的升级（旧记录里也有）；
 * - C1 哪些单元替一条验收说话：有被计入的测试目标的步骤指向它时是这些步骤，否则是被计入的实现目标的锚点；
 * - C2 一条验收取最弱的单元：结论、依据强弱、有没有写凭什么接受、目标序号、单元在任务包里的位置，依次比。
 *
 * "需要你看的"有七种，两份清单：评审决定的返回对被接受结果的每个单元都提第一、二种（`TargetJudgment.attention`，
 * 是给 Controller 的、关于它自己这次接受的反馈）；完成的返回与页面只对替自己那条验收说话的单元提
 * （`DemandJudgment.attention`）。一份接受点名了任何一项依据，整个目标的第一、二种都不提。第六种只在任务包要求
 * 提交时提。清单只带标识与计数，从不带 Agent 写的文字。
 */

export type JudgmentConclusion = "met" | "not-met" | "unknown";

/** 依据的八个取值，由弱到强见 `BASIS_STRENGTH`。 */
export type JudgmentBasis =
  | "test-step"
  | "controller-own-run"
  | "controller-reported-runs"
  | "controller-reading"
  | "controller-unstated"
  | "target-word"
  | "none"
  | "not-recorded";

export type JudgmentGround =
  | Readonly<{ readonly kind: "delegated-item"; readonly itemId: string }>
  | Readonly<{ readonly kind: "user-answer"; readonly path: "park" | "escalation" }>;

export type JudgmentCheckOutcome = "passed" | "failed" | "inconclusive";

export type JudgmentEstablishedBy = "own-run" | "reported-runs" | "reading";

// ---- 记录 ----------------------------------------------------------------------

export interface JudgmentUnitRecord {
  readonly kind: "anchor" | "step";
  /** 锚点标识，或 `ts-N`。 */
  readonly unitId: string;
  /** `ac-N`，并入的需求包的条目写作 `<requirementId>/ac-N`。 */
  readonly criterion: string;
  /** 锚点：目标在当前结果里报的状态；报告是记录版本 1，或没有当前结果时为 null。 */
  readonly anchorStatus: "passed" | "failed" | "blocked" | "not-run" | null;
  /** 步骤：本次尝试记下的判定；没记下（或没有当前结果）为 null。 */
  readonly stepVerdict: "pass" | "fail" | "blocked" | "cannot-conclude" | null;
  /** 步骤：本次没记下而由 approved 基线顶上时，基线来自哪次尝试、哪个目标。 */
  readonly carried: Readonly<{
    readonly attemptOrdinal: number;
    readonly targetTaskId: string;
  }> | null;
  /** 绑到这个单元的受管证据：当前结果上的决定绑的，加报告自己绑的。 */
  readonly boundEvidenceIds: readonly string[];
}

export interface JudgmentCheckRecord {
  readonly outcome: JudgmentCheckOutcome;
  /** 检查点名的锚点或步骤；不点名任何一个时为空。 */
  readonly unitIds: readonly string[];
  readonly establishedBy: JudgmentEstablishedBy | null;
}

export interface JudgmentDecisionRecord {
  readonly targetReviewDecisionId: string;
  readonly reviewedResultId: string;
  /** accept、rework、blocked、escalate、request-another-attempt。 */
  readonly decision: string;
  readonly decidedAt: string;
  /** 这份决定知道 1.4.8 的判断事实：带了任何一个新成员，或写者戳在 1.4.8 及以后（正在落账的那份恒为真）。 */
  readonly knowsJudgmentFacts: boolean;
  readonly checks: readonly JudgmentCheckRecord[];
  readonly delegatedItems: readonly string[];
  readonly waitingOn:
    | Readonly<{ readonly party: "user"; readonly question: string }>
    | Readonly<{ readonly party: "condition" }>
    | null;
  readonly resumption:
    | Readonly<{
        readonly previousDecisionId: string;
        readonly kind: "condition-cleared";
        readonly userAnswer: string | null;
      }>
    | Readonly<{
        readonly previousDecisionId: string;
        readonly kind: "decision-recorded";
        readonly escalationEventId: string;
      }>
    | null;
  readonly residualRisks: readonly string[];
}

export interface JudgmentResultRecord {
  readonly targetResultId: string;
  /** 这个目标导入的全部结果里的第几份，从 1 起。 */
  readonly number: number;
  /** 评审前被目标自己的下一份取代（R5）。 */
  readonly superseded: boolean;
  /** 导入的时刻（Wakeflow 的时钟写下的 `reportedAt`）。 */
  readonly importedAt: string;
  /** 实现结果报告的提交号；测试结果为空。 */
  readonly commits: readonly string[];
  readonly repositoryId: string | null;
  readonly disposition: "committed" | "left-uncommitted" | "no-changes" | null;
  /** 报告申报的任务包之外的指示条数；记录版本 1 为 null。 */
  readonly declaredOutside: number | null;
  /** Wakeflow 在目标会话里数到的投递之外的 prompt；没有观察或未观察为 null。 */
  readonly outsidePrompts: number | null;
}

export interface JudgmentTargetRecord {
  readonly targetTaskId: string;
  /** "目标 N"：按规划的先后编号，规划之后不变（记录构造器给出）；没有规划事件可对时为 null。 */
  readonly ordinal: number | null;
  readonly workType: "implementation" | "test";
  readonly phase: string;
  readonly accepted: boolean;
  /** 参与验收条目的计算（C1）：实现目标没被替代；测试目标属于当前测试代际，且没有被同代的复测取代。 */
  readonly counted: boolean;
  /** 实现任务包要求提交。 */
  readonly commitExpected: boolean;
  /** 单元按任务包里的次序。 */
  readonly units: readonly JudgmentUnitRecord[];
  /** 这个目标导入过的全部结果，按流序。 */
  readonly results: readonly JudgmentResultRecord[];
  readonly currentResultId: string | null;
  /** 这个目标的全部评审决定，按流序。 */
  readonly decisions: readonly JudgmentDecisionRecord[];
}

export interface JudgmentEvidenceRecord {
  readonly evidenceId: string;
  readonly kind: string;
  readonly commit: Readonly<{
    readonly repositoryId: string;
    readonly commitOid: string;
    readonly observed: boolean;
    readonly changedPathCount: number | null;
    readonly keptPaths: number | null;
    readonly truncated: boolean;
  }> | null;
}

export interface DemandJudgmentRecords {
  readonly targets: readonly JudgmentTargetRecord[];
  readonly evidence: readonly JudgmentEvidenceRecord[];
  /** 已被使用者回答的升级（`lifecycle.decision-recorded` 回答的那些）。 */
  readonly answeredEscalationEventIds: readonly string[];
  /** 需求与并入的需求包的全部条目，按文档次序；没有读需求原文时为 null。 */
  readonly criteria: readonly string[] | null;
  /** 上一次收尾已经列出的回答数（`answersShownThrough`）；不是续接过的收尾时不给。 */
  readonly answersShownEarlier?: number;
}

// ---- 输出 ----------------------------------------------------------------------

export interface UnitJudgment {
  readonly kind: "anchor" | "step";
  readonly unitId: string;
  readonly criterion: string;
  readonly conclusion: JudgmentConclusion;
  readonly basis: JudgmentBasis;
  /** 接受这个目标的决定写的依据；没写或目标没被接受时为空。 */
  readonly grounds: readonly JudgmentGround[];
  /** 接受决定写于 1.4.8 之前时为 false：页面把依据印成"未记录"。没被接受的目标为 true（没有该记的）。 */
  readonly groundsRecorded: boolean;
  /** 单元自己的记录，供页面并排印。 */
  readonly own: Readonly<{
    readonly conclusion: JudgmentConclusion;
    readonly basis: JudgmentBasis;
  }>;
  /** Controller 在这个目标更早一份结果上对它的最后一次检查：只是注记，从不给依据。 */
  readonly earlierCheck: Readonly<{
    readonly resultNumber: number;
    readonly outcome: JudgmentCheckOutcome;
    readonly establishedBy: JudgmentEstablishedBy | null;
  }> | null;
  readonly carried: JudgmentUnitRecord["carried"];
  readonly boundKinds: readonly Readonly<{ readonly kind: string; readonly count: number }>[];
  /** 替自己那条验收说话（C1）：完成的返回与页面只对这样的单元提第一、二种。 */
  readonly speaks: boolean;
}

export interface TargetJudgment {
  readonly targetTaskId: string;
  readonly ordinal: number | null;
  readonly workType: "implementation" | "test";
  readonly accepted: boolean;
  /** 接受决定知道判断事实；没被接受为 null。 */
  readonly acceptedKnowingFacts: boolean | null;
  readonly commitExpected: boolean;
  /** 当前结果把改动留着没提交。 */
  readonly leftUncommitted: boolean;
  readonly units: readonly UnitJudgment[];
  /** 评审决定那一份清单：第一、二种对这个目标被接受的每个单元都提，其余五种同完成的返回。 */
  readonly attention: readonly AttentionItem[];
}

export interface CriterionJudgment {
  readonly criterion: string;
  readonly conclusion: JudgmentConclusion;
  readonly basis: JudgmentBasis;
  readonly grounds: readonly JudgmentGround[];
  readonly groundsRecorded: boolean;
  /** 这一行取自哪个单元；没有被计入的目标指向这条验收时为 null。 */
  readonly decidedBy: Readonly<{
    readonly ordinal: number | null;
    readonly targetTaskId: string;
    readonly unitId: string;
    readonly accepted: boolean;
  }> | null;
  readonly references: Readonly<{
    readonly total: number;
    readonly met: number;
    readonly notMet: number;
    readonly unknown: number;
  }>;
}

export type AttentionItem =
  | Readonly<{
      readonly kind: "accepted-not-met";
      readonly ordinal: number | null;
      readonly criterion: string;
      readonly unit: "anchor" | "step";
      readonly unitId: string;
      readonly conclusion: "not-met" | "unknown";
      readonly by: "target" | "controller" | "test-step";
    }>
  | Readonly<{
      readonly kind: "accepted-unchecked";
      readonly ordinal: number | null;
      readonly criterion: string;
      readonly unit: "anchor" | "step";
      readonly unitId: string;
      readonly own: "not-run" | "no-result";
    }>
  | Readonly<{
      readonly kind: "bound-commit-unreported";
      readonly ordinal: number | null;
      readonly commitOid: string;
      readonly unitIds: readonly string[];
    }>
  | Readonly<{
      readonly kind: "outside-prompts-undeclared";
      readonly ordinal: number | null;
      readonly resultNumber: number;
      readonly results: number;
      readonly prompts: number;
    }>
  | Readonly<{
      readonly kind: "commits-unobserved";
      readonly ordinal: number | null;
      readonly unobserved: number;
      readonly reported: number;
    }>
  | Readonly<{ readonly kind: "left-uncommitted"; readonly ordinal: number | null }>
  | Readonly<{
      readonly kind: "changed-paths-truncated";
      readonly ordinal: number | null;
      readonly commitOid: string;
      readonly total: number;
      readonly kept: number;
    }>;

export interface DemandJudgment {
  readonly targets: readonly TargetJudgment[];
  readonly criteria: readonly CriterionJudgment[];
  /** 完成的返回与页面那一份清单：先按种类，再按目标序号，再按单元的位置。 */
  readonly attention: readonly AttentionItem[];
  /** 接受决定写于 1.4.8 之前的已接受目标：对它们提不出第一、二种。 */
  readonly acceptsBeforeJudgmentFacts: number;
  /** 这条 Demand 记下的使用者回答：已回答的升级，加搁置之后带回的回答。 */
  readonly answersRecorded: number;
}

// ---- 词汇的次序 ----------------------------------------------------------------

const BASIS_STRENGTH: Readonly<Record<JudgmentBasis, number>> = Object.freeze({
  none: 0,
  "not-recorded": 1,
  "target-word": 2,
  "controller-unstated": 3,
  "controller-reading": 4,
  "controller-reported-runs": 5,
  "controller-own-run": 6,
  "test-step": 7,
});

const CONCLUSION_RANK: Readonly<Record<JudgmentConclusion, number>> = Object.freeze({
  "not-met": 0,
  unknown: 1,
  met: 2,
});

const ATTENTION_KIND_RANK: Readonly<Record<AttentionItem["kind"], number>> = Object.freeze({
  "accepted-not-met": 1,
  "accepted-unchecked": 2,
  "bound-commit-unreported": 3,
  "outside-prompts-undeclared": 4,
  "commits-unobserved": 5,
  "left-uncommitted": 6,
  "changed-paths-truncated": 7,
});

interface Verdict {
  readonly conclusion: JudgmentConclusion;
  readonly basis: JudgmentBasis;
}

function stronger(left: JudgmentBasis, right: JudgmentBasis): JudgmentBasis {
  return BASIS_STRENGTH[right] > BASIS_STRENGTH[left] ? right : left;
}

// ---- U1：单元自己的记录 ---------------------------------------------------------

const ANCHOR_OWN: Readonly<Record<NonNullable<JudgmentUnitRecord["anchorStatus"]>, Verdict>> =
  Object.freeze({
    passed: Object.freeze({ conclusion: "met", basis: "target-word" }),
    failed: Object.freeze({ conclusion: "not-met", basis: "target-word" }),
    blocked: Object.freeze({ conclusion: "unknown", basis: "target-word" }),
    // 目标自己说没人看过：那不是"目标说的"依据。
    "not-run": Object.freeze({ conclusion: "unknown", basis: "none" }),
  });

const STEP_OWN: Readonly<Record<NonNullable<JudgmentUnitRecord["stepVerdict"]>, Verdict>> =
  Object.freeze({
    pass: Object.freeze({ conclusion: "met", basis: "test-step" }),
    fail: Object.freeze({ conclusion: "not-met", basis: "test-step" }),
    blocked: Object.freeze({ conclusion: "unknown", basis: "test-step" }),
    "cannot-conclude": Object.freeze({ conclusion: "unknown", basis: "test-step" }),
  });

const NOTHING: Verdict = Object.freeze({ conclusion: "unknown", basis: "none" });
const CARRIED: Verdict = Object.freeze({ conclusion: "met", basis: "test-step" });

function ownVerdict(unit: Readonly<JudgmentUnitRecord>): Verdict {
  if (unit.kind === "anchor") {
    return unit.anchorStatus === null ? NOTHING : ANCHOR_OWN[unit.anchorStatus];
  }
  if (unit.stepVerdict !== null) return STEP_OWN[unit.stepVerdict];
  return unit.carried === null ? NOTHING : CARRIED;
}

// ---- U2：Controller 的检查 -------------------------------------------------------

const ESTABLISHED_BY_BASIS: Readonly<Record<JudgmentEstablishedBy, JudgmentBasis>> = Object.freeze({
  "own-run": "controller-own-run",
  "reported-runs": "controller-reported-runs",
  reading: "controller-reading",
});

const OUTCOME_CONCLUSION: Readonly<Record<JudgmentCheckOutcome, JudgmentConclusion>> =
  Object.freeze({ passed: "met", failed: "not-met", inconclusive: "unknown" });

interface ReducedChecks {
  readonly outcome: JudgmentCheckOutcome;
  readonly establishedBy: JudgmentEstablishedBy | null;
  readonly basis: JudgmentBasis;
}

/** 同一份决定里点名一个单元的几条检查：最坏的结论，得出它的那几条里最强的依据。 */
function reduceChecks(checks: readonly Readonly<JudgmentCheckRecord>[]): ReducedChecks {
  const outcome: JudgmentCheckOutcome = checks.some((check) => check.outcome === "failed")
    ? "failed"
    : checks.some((check) => check.outcome === "inconclusive")
      ? "inconclusive"
      : "passed";
  let establishedBy: JudgmentEstablishedBy | null = null;
  let basis: JudgmentBasis = "controller-unstated";
  for (const check of checks) {
    if (check.outcome !== outcome || check.establishedBy === null) continue;
    const candidate = ESTABLISHED_BY_BASIS[check.establishedBy];
    if (BASIS_STRENGTH[candidate] > BASIS_STRENGTH[basis]) {
      basis = candidate;
      establishedBy = check.establishedBy;
    }
  }
  return { outcome, establishedBy, basis };
}

/** 一串决定里最近一份有检查点名这个单元的：它点名这个单元的那几条检查。 */
function latestChecksNaming(
  decisions: readonly Readonly<JudgmentDecisionRecord>[],
  unitId: string,
): Readonly<{
  decision: Readonly<JudgmentDecisionRecord>;
  checks: readonly JudgmentCheckRecord[];
}> | null {
  for (let index = decisions.length - 1; index >= 0; index -= 1) {
    const decision = decisions[index];
    if (decision === undefined) continue;
    const checks = decision.checks.filter((check) => check.unitIds.includes(unitId));
    if (checks.length > 0) return { decision, checks };
  }
  return null;
}

// ---- U3 与 U4：合并，与更早一轮的注记 -----------------------------------------------

interface UnitContext {
  /** 审的是当前结果的决定，按流序。 */
  readonly onCurrent: readonly Readonly<JudgmentDecisionRecord>[];
  /** 审的是更早结果的决定，按流序。 */
  readonly onEarlier: readonly Readonly<JudgmentDecisionRecord>[];
  readonly resultNumberById: ReadonlyMap<string, number>;
  readonly grounds: readonly JudgmentGround[];
  readonly groundsRecorded: boolean;
  readonly evidenceById: ReadonlyMap<string, Readonly<JudgmentEvidenceRecord>>;
}

function combinedVerdict(
  context: UnitContext,
  unit: Readonly<JudgmentUnitRecord>,
  own: Verdict,
): Verdict {
  const named = latestChecksNaming(context.onCurrent, unit.unitId);
  if (named !== null) {
    const reduced = reduceChecks(named.checks);
    const conclusion = OUTCOME_CONCLUSION[reduced.outcome];
    // 两个来源说的一样时互为佐证，取强的那个依据（步骤因此仍是"测试步骤"）。
    const basis =
      own.conclusion === conclusion ? stronger(own.basis, reduced.basis) : reduced.basis;
    return { conclusion, basis };
  }
  const latest = context.onCurrent.at(-1);
  // 1.4.8 之前写的决定没有检查点名锚点的成员：锚点的依据印"未记录"，不印"只有目标自己说的"——那会让旧归档
  // 说假话。步骤的证据无论决定知道什么都记下了，照旧是"测试步骤"。
  if (unit.kind === "anchor" && latest !== undefined && !latest.knowsJudgmentFacts) {
    return { conclusion: own.conclusion, basis: "not-recorded" };
  }
  return own;
}

function earlierCheckOf(context: UnitContext, unitId: string): UnitJudgment["earlierCheck"] {
  const named = latestChecksNaming(context.onEarlier, unitId);
  if (named === null) return null;
  const reduced = reduceChecks(named.checks);
  return Object.freeze({
    resultNumber: context.resultNumberById.get(named.decision.reviewedResultId) ?? 0,
    outcome: reduced.outcome,
    establishedBy: reduced.establishedBy,
  });
}

function boundKindsOf(
  context: UnitContext,
  unit: Readonly<JudgmentUnitRecord>,
): UnitJudgment["boundKinds"] {
  const counts = new Map<string, number>();
  for (const evidenceId of unit.boundEvidenceIds) {
    const evidence = context.evidenceById.get(evidenceId);
    if (evidence === undefined) continue;
    counts.set(evidence.kind, (counts.get(evidence.kind) ?? 0) + 1);
  }
  return Object.freeze(
    [...counts.entries()]
      .sort(([left], [right]) => compareText(left, right))
      .map(([kind, count]) => Object.freeze({ kind, count })),
  );
}

type UnitDraft = Omit<UnitJudgment, "speaks">;

function judgeUnit(context: UnitContext, unit: Readonly<JudgmentUnitRecord>): UnitDraft {
  const own = ownVerdict(unit);
  const verdict = combinedVerdict(context, unit, own);
  return {
    kind: unit.kind,
    unitId: unit.unitId,
    criterion: unit.criterion,
    conclusion: verdict.conclusion,
    basis: verdict.basis,
    grounds: context.grounds,
    groundsRecorded: context.groundsRecorded,
    own: Object.freeze({ conclusion: own.conclusion, basis: own.basis }),
    earlierCheck: earlierCheckOf(context, unit.unitId),
    carried: unit.carried,
    boundKinds: boundKindsOf(context, unit),
  };
}

// ---- U5：凭什么接受 -----------------------------------------------------------

function groundsOf(
  decision: Readonly<JudgmentDecisionRecord>,
  answeredEscalations: ReadonlySet<string>,
): readonly JudgmentGround[] {
  const grounds: JudgmentGround[] = decision.delegatedItems.map((itemId) =>
    Object.freeze({ kind: "delegated-item" as const, itemId }),
  );
  const resumption = decision.resumption;
  if (resumption?.kind === "condition-cleared" && resumption.userAnswer !== null) {
    grounds.push(Object.freeze({ kind: "user-answer", path: "park" }));
  }
  if (
    resumption?.kind === "decision-recorded" &&
    answeredEscalations.has(resumption.escalationEventId)
  ) {
    grounds.push(Object.freeze({ kind: "user-answer", path: "escalation" }));
  }
  return Object.freeze(grounds);
}

// ---- 一个目标 -----------------------------------------------------------------

interface TargetDraft {
  readonly record: Readonly<JudgmentTargetRecord>;
  /** 接受这个目标的决定：当前结果上最近的决定，且它是 accept；没被接受为 null。 */
  readonly accepting: Readonly<JudgmentDecisionRecord> | null;
  readonly units: readonly UnitDraft[];
}

function acceptingDecisionOf(
  target: Readonly<JudgmentTargetRecord>,
  onCurrent: readonly Readonly<JudgmentDecisionRecord>[],
): Readonly<JudgmentDecisionRecord> | null {
  const latest = onCurrent.at(-1);
  return target.accepted && latest !== undefined && latest.decision === "accept" ? latest : null;
}

function draftTarget(
  target: Readonly<JudgmentTargetRecord>,
  answeredEscalations: ReadonlySet<string>,
  evidenceById: ReadonlyMap<string, Readonly<JudgmentEvidenceRecord>>,
): TargetDraft {
  const current = target.currentResultId;
  const onCurrent = target.decisions.filter((entry) => entry.reviewedResultId === current);
  const onEarlier = target.decisions.filter((entry) => entry.reviewedResultId !== current);
  const accepting = acceptingDecisionOf(target, onCurrent);
  const context: UnitContext = {
    onCurrent,
    onEarlier,
    resultNumberById: new Map(target.results.map((entry) => [entry.targetResultId, entry.number])),
    grounds: accepting === null ? Object.freeze([]) : groundsOf(accepting, answeredEscalations),
    groundsRecorded: accepting === null ? true : accepting.knowsJudgmentFacts,
    evidenceById,
  };
  return { record: target, accepting, units: target.units.map((unit) => judgeUnit(context, unit)) };
}

// ---- 第一、二种：一个被接受、没说凭什么的单元 ---------------------------------------

function attentionByOf(basis: JudgmentBasis): "target" | "controller" | "test-step" {
  if (basis === "target-word") return "target";
  return basis === "test-step" ? "test-step" : "controller";
}

function unitAttention(
  draft: TargetDraft,
  unit: UnitDraft,
  record: Readonly<JudgmentUnitRecord> | undefined,
): AttentionItem | null {
  const accepting = draft.accepting;
  if (accepting === null || !accepting.knowsJudgmentFacts || unit.grounds.length > 0) return null;
  if (unit.conclusion === "met") return null;
  const shared = {
    ordinal: draft.record.ordinal,
    criterion: unit.criterion,
    unit: unit.kind,
    unitId: unit.unitId,
  };
  if (unit.basis === "none") {
    return Object.freeze({
      kind: "accepted-unchecked",
      ...shared,
      own: record?.anchorStatus === "not-run" ? "not-run" : "no-result",
    });
  }
  if (unit.basis === "not-recorded") return null;
  return Object.freeze({
    kind: "accepted-not-met",
    ...shared,
    conclusion: unit.conclusion,
    by: attentionByOf(unit.basis),
  });
}

// ---- 第三到第七种：一个目标的结果与提交 ------------------------------------------

type CommitFacts = NonNullable<JudgmentEvidenceRecord["commit"]>;

interface EvidenceIndex {
  readonly byId: ReadonlyMap<string, Readonly<JudgmentEvidenceRecord>>;
  /** 本 Demand 的提交记录。 */
  readonly commits: readonly Readonly<CommitFacts>[];
}

function commitKey(repositoryId: string | null, commitOid: string): string {
  return `${repositoryId ?? ""}\u0000${commitOid}`;
}

function currentResultOf(
  target: Readonly<JudgmentTargetRecord>,
): Readonly<JudgmentResultRecord> | null {
  return target.results.find((entry) => entry.targetResultId === target.currentResultId) ?? null;
}

/** 一个锚点绑着的提交记录里，没有被这个目标的任何一份结果报告过的提交（或在别的仓库）。 */
function unreportedBoundCommits(
  unit: Readonly<JudgmentUnitRecord>,
  evidence: EvidenceIndex,
  reported: ReadonlySet<string>,
): readonly string[] {
  return unit.boundEvidenceIds.flatMap((evidenceId) => {
    const commit = evidence.byId.get(evidenceId)?.commit ?? null;
    return commit === null || reported.has(commitKey(commit.repositoryId, commit.commitOid))
      ? []
      : [commit.commitOid];
  });
}

/** 第三种：绑着的提交记录指向的提交，这个目标没有任何一份结果报告过（或在别的仓库）；每个提交一行。 */
function boundCommitAttention(
  target: Readonly<JudgmentTargetRecord>,
  evidence: EvidenceIndex,
): readonly AttentionItem[] {
  const reported = new Set(
    target.results.flatMap((result) =>
      result.commits.map((commit) => commitKey(result.repositoryId, commit)),
    ),
  );
  const unitsByCommit = new Map<string, string[]>();
  for (const unit of target.units) {
    if (unit.kind !== "anchor") continue;
    for (const commitOid of unreportedBoundCommits(unit, evidence, reported)) {
      const units = unitsByCommit.get(commitOid) ?? [];
      if (!units.includes(unit.unitId)) units.push(unit.unitId);
      unitsByCommit.set(commitOid, units);
    }
  }
  return [...unitsByCommit.entries()].map(([commitOid, unitIds]) =>
    Object.freeze({
      kind: "bound-commit-unreported" as const,
      ordinal: target.ordinal,
      commitOid,
      unitIds: Object.freeze(unitIds),
    }),
  );
}

/** 第四种：Wakeflow 数到了投递之外的 prompt，报告一条也没申报（每一份导入的结果）。 */
function outsidePromptAttention(target: Readonly<JudgmentTargetRecord>): readonly AttentionItem[] {
  return target.results.flatMap((result) =>
    result.outsidePrompts !== null &&
    result.outsidePrompts > 0 &&
    (result.declaredOutside === null || result.declaredOutside === 0)
      ? [
          Object.freeze({
            kind: "outside-prompts-undeclared" as const,
            ordinal: target.ordinal,
            resultNumber: result.number,
            results: target.results.length,
            prompts: result.outsidePrompts,
          }),
        ]
      : [],
  );
}

/**
 * 第五种：报告的提交里有的没有带观察的提交记录。这条 Demand 一条提交记录也没有时照样提（L08 G1，1.4.12 E1a）：
 * 导入时自动记的全都没记下（仓库观察不了、记录写不成），使用者也得知道什么都没观察到。
 */
function unobservedCommitAttention(
  target: Readonly<JudgmentTargetRecord>,
  result: Readonly<JudgmentResultRecord>,
  evidence: EvidenceIndex,
): readonly AttentionItem[] {
  const reported = result.commits.length;
  if (reported === 0) return [];
  const observed = new Set(
    evidence.commits
      .filter((commit) => commit.observed)
      .map((commit) => commitKey(commit.repositoryId, commit.commitOid)),
  );
  const unobserved = result.commits.filter(
    (commit) => !observed.has(commitKey(result.repositoryId, commit)),
  ).length;
  if (unobserved === 0) return [];
  return [
    Object.freeze({
      kind: "commits-unobserved" as const,
      ordinal: target.ordinal,
      unobserved,
      reported,
    }),
  ];
}

/** 第七种：报告的提交的提交记录把改动路径截断了。 */
function truncatedPathAttention(
  target: Readonly<JudgmentTargetRecord>,
  result: Readonly<JudgmentResultRecord>,
  evidence: EvidenceIndex,
): readonly AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const commitOid of result.commits) {
    const record = evidence.commits.find(
      (commit) =>
        commit.commitOid === commitOid &&
        commit.repositoryId === result.repositoryId &&
        commit.truncated,
    );
    if (record === undefined) continue;
    items.push(
      Object.freeze({
        kind: "changed-paths-truncated" as const,
        ordinal: target.ordinal,
        commitOid,
        total: record.changedPathCount ?? 0,
        kept: record.keptPaths ?? 0,
      }),
    );
  }
  return items;
}

/** 第三、五、六、七种只对被接受的实现目标提，看的是当前结果。 */
function acceptedImplementationAttention(
  draft: TargetDraft,
  evidence: EvidenceIndex,
): readonly AttentionItem[] {
  const target = draft.record;
  const result = currentResultOf(target);
  if (!target.accepted || target.workType !== "implementation" || result === null) return [];
  const leftUncommitted: readonly AttentionItem[] =
    target.commitExpected && result.disposition === "left-uncommitted"
      ? [Object.freeze({ kind: "left-uncommitted" as const, ordinal: target.ordinal })]
      : [];
  return [
    ...boundCommitAttention(target, evidence),
    ...unobservedCommitAttention(target, result, evidence),
    ...leftUncommitted,
    ...truncatedPathAttention(target, result, evidence),
  ];
}

function byKind(left: AttentionItem, right: AttentionItem): number {
  return ATTENTION_KIND_RANK[left.kind] - ATTENTION_KIND_RANK[right.kind];
}

/** 一个目标的清单：`onlySpeaking` 为假时每个单元都提第一、二种（评审决定那一份），为真时只提替自己那条验收说话的。 */
function targetAttention(
  draft: TargetDraft,
  units: readonly UnitJudgment[],
  evidence: EvidenceIndex,
  onlySpeaking: boolean,
): readonly AttentionItem[] {
  const unitItems = units.flatMap((unit, index) => {
    if (onlySpeaking && !unit.speaks) return [];
    const item = unitAttention(draft, unit, draft.record.units[index]);
    return item === null ? [] : [item];
  });
  // 稳定排序：同一种里保持单元与结果的次序。
  return [
    ...unitItems,
    ...outsidePromptAttention(draft.record),
    ...acceptedImplementationAttention(draft, evidence),
  ].sort(byKind);
}

// ---- C1 与 C2：验收条目 ---------------------------------------------------------

interface Candidate {
  readonly draft: TargetDraft;
  readonly unit: UnitDraft;
  readonly position: number;
}

function unitKey(targetTaskId: string, unitId: string): string {
  return `${targetTaskId}\u0000${unitId}`;
}

/** C1：被计入的测试目标的步骤指向这条验收时由这些步骤说话，否则由被计入的实现目标的锚点。 */
function speakersOf(drafts: readonly TargetDraft[], criterion: string): readonly Candidate[] {
  const candidates = (workType: "implementation" | "test") =>
    drafts.flatMap((draft) =>
      draft.record.counted && draft.record.workType === workType
        ? draft.units.flatMap((unit, position) =>
            unit.criterion === criterion ? [{ draft, unit, position }] : [],
          )
        : [],
    );
  const steps = candidates("test");
  return steps.length > 0 ? steps : candidates("implementation");
}

function ordinalKey(ordinal: number | null): number {
  return ordinal === null ? -1 : ordinal;
}

/** C2 的全序，由弱到强：结论、依据强弱、有没有写依据、目标序号（没有的在前）、单元的位置。 */
function weakestFirst(left: Candidate, right: Candidate): number {
  return (
    CONCLUSION_RANK[left.unit.conclusion] - CONCLUSION_RANK[right.unit.conclusion] ||
    BASIS_STRENGTH[left.unit.basis] - BASIS_STRENGTH[right.unit.basis] ||
    Math.sign(left.unit.grounds.length) - Math.sign(right.unit.grounds.length) ||
    ordinalKey(left.draft.record.ordinal) - ordinalKey(right.draft.record.ordinal) ||
    left.position - right.position ||
    compareText(left.draft.record.targetTaskId, right.draft.record.targetTaskId)
  );
}

function referencesOf(candidates: readonly Candidate[]): CriterionJudgment["references"] {
  const count = (conclusion: JudgmentConclusion) =>
    candidates.filter((entry) => entry.unit.conclusion === conclusion).length;
  return Object.freeze({
    total: candidates.length,
    met: count("met"),
    notMet: count("not-met"),
    unknown: count("unknown"),
  });
}

function judgeCriterion(criterion: string, candidates: readonly Candidate[]): CriterionJudgment {
  const weakest = [...candidates].sort(weakestFirst)[0];
  if (weakest === undefined) {
    return Object.freeze({
      criterion,
      conclusion: "unknown",
      basis: "none",
      grounds: Object.freeze([]),
      groundsRecorded: true,
      decidedBy: null,
      references: referencesOf(candidates),
    });
  }
  return Object.freeze({
    criterion,
    conclusion: weakest.unit.conclusion,
    basis: weakest.unit.basis,
    grounds: weakest.unit.grounds,
    groundsRecorded: weakest.unit.groundsRecorded,
    decidedBy: Object.freeze({
      ordinal: weakest.draft.record.ordinal,
      targetTaskId: weakest.draft.record.targetTaskId,
      unitId: weakest.unit.unitId,
      accepted: weakest.draft.record.accepted,
    }),
    references: referencesOf(candidates),
  });
}

const CRITERION_LABEL = /^(?:(.+)\/)?ac-(\d+)$/u;

/** 一个条目标签的排序键：源需求的条目（没有前缀）在前，并入的按需求标识，各自按条目号；认不出的在最后。 */
function criterionKey(label: string): readonly [string, number] {
  const match = CRITERION_LABEL.exec(label);
  if (match === null) return ["\uffff", Number.MAX_SAFE_INTEGER];
  return [match[1] ?? "", Number(match[2])];
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function criterionOrder(left: string, right: string): number {
  const [leftPrefix, leftNumber] = criterionKey(left);
  const [rightPrefix, rightNumber] = criterionKey(right);
  return (
    compareText(leftPrefix, rightPrefix) || leftNumber - rightNumber || compareText(left, right)
  );
}

/**
 * 验收条目的行：读了需求原文时按文档次序；没读时由单元指向的条目按标签排。单元指向而清单里没有的条目接在
 * 后面，所以每个单元都有它的行（C1 才问得出它替不替那一条说话）。
 */
function criteriaOf(
  records: Readonly<DemandJudgmentRecords>,
  drafts: readonly TargetDraft[],
): readonly string[] {
  const listed = records.criteria ?? [];
  const known = new Set(listed);
  const referenced = new Set(drafts.flatMap((draft) => draft.units.map((unit) => unit.criterion)));
  return [...listed, ...[...referenced].filter((label) => !known.has(label)).sort(criterionOrder)];
}

// ---- 入口 --------------------------------------------------------------------

function answersRecordedOf(records: Readonly<DemandJudgmentRecords>): number {
  const parkAnswers = records.targets
    .flatMap((target) => target.decisions)
    .filter(
      (decision) =>
        decision.resumption?.kind === "condition-cleared" &&
        decision.resumption.userAnswer !== null,
    ).length;
  return records.answeredEscalationEventIds.length + parkAnswers;
}

function finishTarget(
  draft: TargetDraft,
  speaking: ReadonlySet<string>,
  evidence: EvidenceIndex,
): Readonly<{ judgment: TargetJudgment; demandAttention: readonly AttentionItem[] }> {
  const target = draft.record;
  const units = Object.freeze(
    draft.units.map((unit) =>
      Object.freeze({ ...unit, speaks: speaking.has(unitKey(target.targetTaskId, unit.unitId)) }),
    ),
  );
  const judgment: TargetJudgment = Object.freeze({
    targetTaskId: target.targetTaskId,
    ordinal: target.ordinal,
    workType: target.workType,
    accepted: target.accepted,
    acceptedKnowingFacts: draft.accepting === null ? null : draft.accepting.knowsJudgmentFacts,
    commitExpected: target.commitExpected,
    leftUncommitted: currentResultOf(target)?.disposition === "left-uncommitted",
    units,
    attention: Object.freeze(targetAttention(draft, units, evidence, false)),
  });
  return { judgment, demandAttention: targetAttention(draft, units, evidence, true) };
}

/** 一条 Demand 的判断：按单元、按验收条目，与"需要你看的"两份清单。全函数，不抛。 */
export function judgeDemand(records: Readonly<DemandJudgmentRecords>): Readonly<DemandJudgment> {
  const evidenceById = new Map(records.evidence.map((entry) => [entry.evidenceId, entry]));
  const evidence: EvidenceIndex = {
    byId: evidenceById,
    commits: records.evidence.flatMap((entry) => (entry.commit === null ? [] : [entry.commit])),
  };
  const answered = new Set(records.answeredEscalationEventIds);
  const drafts = records.targets.map((target) => draftTarget(target, answered, evidenceById));
  const criteria = criteriaOf(records, drafts).map((criterion) => {
    const speakers = speakersOf(drafts, criterion);
    return { judgment: judgeCriterion(criterion, speakers), speakers };
  });
  const speaking = new Set(
    criteria.flatMap((entry) =>
      entry.speakers.map((speaker) =>
        unitKey(speaker.draft.record.targetTaskId, speaker.unit.unitId),
      ),
    ),
  );
  const finished = drafts.map((draft) => finishTarget(draft, speaking, evidence));
  const attention = finished
    .flatMap((entry) => entry.demandAttention)
    .sort(
      (left, right) => byKind(left, right) || ordinalKey(left.ordinal) - ordinalKey(right.ordinal),
    );
  return Object.freeze({
    targets: Object.freeze(finished.map((entry) => entry.judgment)),
    criteria: Object.freeze(criteria.map((entry) => entry.judgment)),
    attention: Object.freeze(attention),
    acceptsBeforeJudgmentFacts: drafts.filter(
      (draft) => draft.accepting !== null && !draft.accepting.knowsJudgmentFacts,
    ).length,
    answersRecorded: Math.max(0, answersRecordedOf(records) - (records.answersShownEarlier ?? 0)),
  });
}
