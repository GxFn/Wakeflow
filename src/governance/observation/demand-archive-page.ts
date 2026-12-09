import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import { ModuleError } from "../../foundation/error/module-error.js";
import { truncateToCodePoints } from "../../foundation/text/bounded-text.js";
import { isControlCodePoint } from "../../foundation/text/canonical-text.js";
import {
  implementationReportAnchorResults,
  implementationReportOutsideInstructions,
} from "../result/implementation-target-result-report.js";
import type { TargetResult } from "../result/target-result.js";
import {
  parseTargetResultOutsideInstructions,
  type TargetResultOutsideInstruction,
} from "../result/target-result-outside-instructions.js";
import type { ControllerReviewDecision } from "../review/controller-review-decision.js";
import {
  buildDemandResultReviewSnapshotFromHistory,
  type DemandResultReviewTarget,
} from "../demand/demand-result-review-snapshot.js";
import type {
  AuditedDemandTargetResultHistory,
  AuditedManagedEvidenceSource,
  AuditedTargetResultSource,
} from "../demand/event-sourcing/demand-event-sourcing-repository.js";
import {
  parseTargetSessionPromptObservation,
  type TargetSessionPromptObservation,
} from "../result/target-session-prompts.js";
import type { TaskPackage } from "../tasking/task-package.js";
import type {
  DemandArchiveIdentityReadback,
  LocatedDemandArchiveSummary,
} from "../demand/demand-archive-locator.js";
import type { DemandArchiveMeasures } from "../demand/demand-archive-measures.js";
import type {
  DemandArchiveTargetTimeline,
  DemandArchiveTimelineStep,
} from "./demand-archive-timeline.js";
import { renderDemandAttention } from "./demand-attention-text.js";
import {
  type CriterionJudgment,
  type DemandJudgment,
  type JudgmentBasis,
  type JudgmentConclusion,
  type JudgmentEstablishedBy,
  type JudgmentGround,
  judgeDemand,
  type TargetJudgment,
  type UnitJudgment,
} from "./demand-judgment.js";
import { demandJudgmentRecordsOf } from "./demand-judgment-records.js";
import {
  type DemandUserQuestion,
  type DemandUserQuestions,
  demandUserQuestionsOf,
} from "./demand-user-questions.js";

/**
 * Wakeflow Governance / Observation：一个已归档 Demand 的人读页面（open-items I22，1.4 第 3 段；1.4.8 第 3 版）。
 *
 * 页面是归档包的投影：先是"需要你看的"（判断函数列出的记录里的矛盾，与完成的返回是同一份），再是要求了什么、
 * 按验收条目的结论与依据、问过使用者的事、改了什么、验证了什么、"任务包之外的指示"一栏（ADR-0030 决定 7）、
 * 每个目标的时间线、还剩什么与三个度量，全部从封存的归档确定地渲染，可以随时重算；它不是记录，归档包才是。
 * 结论、依据、凭什么接受与矛盾都取判断函数（`demand-judgment.ts`）算出的值，页面不另判。本模块只有事实的整理
 * 与纯渲染，不读盘，不读使用记录（ADR-0034），也不参与任何决定。页面进账本（tracked），所以不含任何会话标识、
 * 窗口句柄或本机路径；来自 Agent 的文字先去掉控制字符、转义 Markdown 与 HTML 的结构字符再进页面，页面里的
 * 标记因此伪造不出来。
 */

export type DemandArchivePageLanguage = "en" | "zh-Hans";

/**
 * 页面渲染器的版本：改渲染就加一，现存页面的标记随之失配，下一次刷新重写。标记说的是页面按哪一条规则渲染，所以
 * 判断的规则变了也加一（1.4.12 E1：3 → 4，一步的三种状态让归档的判断可能不同；现存页面在刷新上限之内各重写一次）。
 * 同一版本里 E1a 去掉了"导入登记提交之前的归档不报提交没有观察到"的那条静默（L08 G1），标记仍是 4：走过 L09 C1
 * 那条路的归档之外，2026-11-17（导入开始登记提交）之前导入、报告里有提交的归档，重写后也多一项
 * `commits-unobserved`——它们的提交确实没有观察到，背后没有失败。
 */
const DEMAND_ARCHIVE_PAGE_VERSION = 4 as const;

export interface DemandArchivePageAnchor {
  readonly anchorId: string;
  readonly claim: string;
  /** 目标自己对这条锚点的结论；报告是记录版本 1（未记录）或还没有报告时为 null。 */
  readonly result: Readonly<{ readonly status: string; readonly observed: string }> | null;
}

export interface DemandArchivePageDecision {
  readonly decision: string;
  readonly decidedAt: string;
  readonly rationale: string;
  /** 这次决定依的需求里交出去的事项（`cd-N`，1.4.8）；没写为空。 */
  readonly delegatedItems: readonly string[];
  readonly checks: readonly Readonly<{
    readonly method: string;
    readonly outcome: string;
    readonly observation: string;
    /** 检查点名的锚点或步骤（1.4.8）；没点名为空。 */
    readonly unitIds: readonly string[];
    /** 检查是怎么得出的（1.4.8）；没写为 null。 */
    readonly establishedBy: JudgmentEstablishedBy | null;
  }>[];
  readonly blockingReasons: readonly string[];
  readonly residualRisks: readonly string[];
}

/** 一份结果报告里的验证行：目标的原话，页面原样印，不解析。 */
export interface DemandArchivePageVerification {
  /** 这个目标导入的第几份结果，从 1 起。 */
  readonly resultNumber: number;
  readonly current: boolean;
  readonly lines: readonly string[];
}

/** 改了什么（实现目标的当前结果）：报告点名的提交，与 Wakeflow 从每个提交的提交记录里读到的。只有事实。 */
export interface DemandArchivePageChange {
  /** `committed`、`left-uncommitted`、`no-changes`。 */
  readonly disposition: string;
  readonly reported: number;
  /** 报告的提交里有带观察的提交记录的个数。 */
  readonly observed: number;
  /** 这个仓库的提交记录里，不在这条 Demand 任何一份结果报告的提交里的个数。 */
  readonly unreportedRecords: number;
  /** 观察到的提交的改动路径数之和（同一路径在两个提交里算两次）。 */
  readonly changedPaths: number;
  /** 保留下来的路径列表里不同的路径数。 */
  readonly distinctPaths: number;
  /** 不同的路径按顶层目录计数，多的在前；根目录下的文件记在空串下。 */
  readonly directories: readonly Readonly<{ readonly directory: string; readonly count: number }>[];
  /** 观察到的提交的补丁字节数之和。 */
  readonly patchBytes: number;
  /** 之前几份结果报告、当前结果没有报告的提交数。 */
  readonly earlierCommits: number;
}

export interface DemandArchivePageReport {
  readonly outcome: string;
  readonly summary: string;
  readonly branch: string | null;
  readonly commits: readonly string[];
  readonly risks: readonly string[];
  /** 任务包之外收到的指示；记录版本 1 的报告没有记录，为 null。 */
  readonly outsideInstructions: readonly Readonly<TargetResultOutsideInstruction>[] | null;
  /** 测试目标的逐步记录；实现目标为 null。 */
  readonly test: Readonly<{
    readonly verdict: string;
    readonly steps: readonly Readonly<{
      readonly stepId: string;
      readonly verdict: string;
      readonly observed: string;
    }>[];
  }> | null;
}

export interface DemandArchivePageTarget {
  readonly targetTaskId: string;
  readonly workType: "implementation" | "test";
  /** 归档时目标所处的阶段（`accepted`、`test-accepted`、`rework-requested`……）。 */
  readonly phase: string;
  readonly accepted: boolean;
  readonly objective: string;
  readonly repositoryId: string | null;
  readonly anchors: readonly Readonly<DemandArchivePageAnchor>[];
  readonly report: Readonly<DemandArchivePageReport> | null;
  /** 按时间排列的全部评审决定：之前几轮的在前，最后一次的在后。 */
  readonly decisions: readonly Readonly<DemandArchivePageDecision>[];
  /** 导入那一刻 Wakeflow 对目标会话的越级观察（open-items H13）；1.4 之前的结果没有，为 null。 */
  readonly sessionPrompts: Readonly<TargetSessionPromptObservation> | null;
  /**
   * 这个目标在当前结果之前导入过的结果（返工之前的那几次、被取代的那几份）各自的越级记录，按导入先后。
   * 1.4 第 6 段的桌面现场：使用者在第一次尝试途中直接对目标说话，那一次被判返工，页面上就看不到这句话了。
   */
  readonly earlierResults: readonly Readonly<DemandArchivePageEarlierResult>[];
  /** 判断函数对这个目标的结论（按单元，1.4.8）；没有判断时为 null。 */
  readonly judgment: Readonly<TargetJudgment> | null;
  /** 每份结果报告里的验证行，按导入先后。 */
  readonly verification: readonly Readonly<DemandArchivePageVerification>[];
  /** 改了什么；测试目标、或没有判断时为 null。 */
  readonly change: Readonly<DemandArchivePageChange> | null;
}

/** 一份较早的结果留下的越级记录：目标的申报（记录版本 1 没有，为 null）与 Wakeflow 自己的观察。 */
export interface DemandArchivePageEarlierResult {
  readonly outsideInstructions: readonly Readonly<TargetResultOutsideInstruction>[] | null;
  readonly sessionPrompts: Readonly<TargetSessionPromptObservation> | null;
}

/** 归档事件里一份结果的申报，按事件先后；`demandArchiveResultAccountsOf` 的产出。 */
export interface DemandArchiveResultAccount {
  readonly targetTaskId: string;
  readonly targetResultId: string;
  readonly outsideInstructions: readonly Readonly<TargetResultOutsideInstruction>[] | null;
}

export interface DemandArchivePageFacts {
  readonly demandId: string;
  /** 归档修订目录的名字（十位数字）。 */
  readonly revision: string;
  readonly outcome: "completed" | "cancelled";
  readonly archivedAt: string;
  readonly manifestDigest: Sha256Digest;
  readonly identity: Readonly<DemandArchiveIdentityReadback>;
  readonly verify: Readonly<{ readonly gateCount: number; readonly failedCount: number }> | null;
  readonly evidenceCount: number;
  /** 归档里的评审历史读不出时为 null：页面仍然渲染，只是说明这一部分读不出。 */
  readonly targets: readonly Readonly<DemandArchivePageTarget>[] | null;
  /** 归档时还没有结果的目标：只有标识与阶段（任务包的正文不在评审历史里）。 */
  readonly pending: readonly Readonly<DemandArchivePagePendingTarget>[];
  readonly measures: Readonly<DemandArchiveMeasures> | null;
  /** 判断函数的结果（1.4.8）：评审历史读不出时为 null。 */
  readonly judgment: Readonly<DemandJudgment> | null;
  /** 验收条目的原文，按条目标签；需求原文读不出时为 null。 */
  readonly criterionTexts: ReadonlyMap<string, string> | null;
  /** 交给 Controller 直接决定的事项的原文，按 `cd-N`；需求原文读不出时为 null。 */
  readonly delegatedItemTexts: ReadonlyMap<string, string> | null;
  /** 问过使用者的事；评审历史读不出时为 null。 */
  readonly questions: Readonly<DemandUserQuestions> | null;
  /** 每个目标的时间线（从归档事件宽松读出，评审历史读不出时照样有）。 */
  readonly timeline: readonly Readonly<DemandArchiveTargetTimeline>[];
  /** 归档里提交记录的条数；评审历史读不出时为 null。 */
  readonly commitRecords: number | null;
}

export interface DemandArchivePagePendingTarget {
  readonly targetTaskId: string;
  readonly workType: "implementation" | "test";
  readonly phase: string;
}

// ---- 事实的整理 ----------------------------------------------------------------

function checksOf(
  decision: Readonly<ControllerReviewDecision>,
): DemandArchivePageDecision["checks"] {
  const checks =
    decision.kind === "WakeflowControllerImplementationReviewDecision"
      ? decision.independentChecks.map((check) => ({ check, unitIds: check.anchorIds ?? [] }))
      : decision.independentChecks.map((check) => ({ check, unitIds: check.stepIds ?? [] }));
  return Object.freeze(
    checks.map(({ check, unitIds }) =>
      Object.freeze({
        method: check.method,
        outcome: check.outcome,
        observation: check.observation,
        unitIds: Object.freeze([...unitIds]),
        establishedBy: check.establishedBy ?? null,
      }),
    ),
  );
}

function decisionOf(decision: Readonly<ControllerReviewDecision>): DemandArchivePageDecision {
  return Object.freeze({
    decision: decision.decision,
    decidedAt: decision.decidedAt,
    rationale: decision.rationale,
    delegatedItems: Object.freeze(
      decision.kind === "WakeflowControllerImplementationReviewDecision"
        ? [...(decision.delegatedItems ?? [])]
        : [],
    ),
    checks: checksOf(decision),
    blockingReasons: Object.freeze([...decision.blockingReasons]),
    residualRisks: Object.freeze([...decision.residualRisks]),
  });
}

function reportOf(result: Readonly<TargetResult>): DemandArchivePageReport {
  const report = result.report;
  if (report.kind === "WakeflowImplementationTargetResultReport") {
    return Object.freeze({
      outcome: report.outcome,
      summary: report.summary,
      branch: report.repositoryChange.branch,
      commits: Object.freeze(report.repositoryChange.commits.map((commit) => commit.value)),
      risks: Object.freeze([...report.risks]),
      outsideInstructions: implementationReportOutsideInstructions(report),
      test: null,
    });
  }
  return Object.freeze({
    outcome: report.outcome,
    summary: report.summary,
    branch: null,
    commits: Object.freeze([]),
    risks: Object.freeze([...report.risks]),
    outsideInstructions: report.outsideInstructions ?? null,
    test: Object.freeze({
      verdict: report.verdict,
      steps: Object.freeze(
        report.steps.map((step) =>
          Object.freeze({ stepId: step.stepId, verdict: step.verdict, observed: step.observed }),
        ),
      ),
    }),
  });
}

function anchorsOf(
  taskPackage: Readonly<TaskPackage>,
  result: Readonly<TargetResult> | null,
): readonly Readonly<DemandArchivePageAnchor>[] {
  const reported =
    result !== null && result.report.kind === "WakeflowImplementationTargetResultReport"
      ? implementationReportAnchorResults(result.report)
      : null;
  return Object.freeze(
    taskPackage.acceptanceAnchors.map((anchor) => {
      const own = reported?.find((entry) => entry.anchorId === anchor.anchorId);
      return Object.freeze({
        anchorId: anchor.anchorId,
        claim: anchor.claim,
        result:
          own === undefined ? null : Object.freeze({ status: own.status, observed: own.observed }),
      });
    }),
  );
}

function repositoryIdOf(taskPackage: Readonly<TaskPackage>): string | null {
  return taskPackage.workType === "implementation" ? taskPackage.assignment.repositoryId : null;
}

/** 一条提交记录：仓库、提交号，与 Wakeflow 登记时对它的观察（没有观察为 null）。 */
interface CommitRecordFacts {
  readonly repositoryId: string;
  readonly commitOid: string;
  readonly observation: Readonly<{
    readonly changedPathCount: number;
    readonly paths: readonly string[];
    readonly patchBytes: number;
  }> | null;
}

function commitRecordsOf(
  evidence: readonly Readonly<AuditedManagedEvidenceSource>[],
): readonly CommitRecordFacts[] {
  return evidence.flatMap(({ manifest }) => {
    const source = manifest.source;
    if (source.kind !== "commit") return [];
    const observation = source.observation;
    return [
      {
        repositoryId: source.repositoryId,
        commitOid: source.commitOid,
        observation:
          observation === undefined
            ? null
            : {
                changedPathCount: observation.changedPathCount,
                paths: observation.changedPaths.map((entry) => entry.path),
                patchBytes: observation.patch.bytes,
              },
      },
    ];
  });
}

function commitKey(repositoryId: string, commitOid: string): string {
  return `${repositoryId}\u0000${commitOid}`;
}

/** 不同的路径按顶层目录计数：多的在前，同数按目录名；根目录下的文件记在空串下。 */
function directoriesOf(paths: readonly string[]): DemandArchivePageChange["directories"] {
  const counts = new Map<string, number>();
  for (const entry of new Set(paths)) {
    const slash = entry.indexOf("/");
    const directory = slash === -1 ? "" : entry.slice(0, slash);
    counts.set(directory, (counts.get(directory) ?? 0) + 1);
  }
  return Object.freeze(
    [...counts.entries()]
      .sort(([leftName, left], [rightName, right]) =>
        right !== left ? right - left : leftName < rightName ? -1 : leftName > rightName ? 1 : 0,
      )
      .map(([directory, count]) => Object.freeze({ directory, count })),
  );
}

/** 页面整理一个目标时要用的、整条 Demand 共用的东西。 */
interface TargetShapingContext {
  readonly observations: ReadonlyMap<string, Readonly<TargetSessionPromptObservation>>;
  readonly accounts: readonly Readonly<DemandArchiveResultAccount>[];
  readonly results: readonly Readonly<AuditedTargetResultSource>[];
  readonly judgment: Readonly<DemandJudgment>;
  readonly commitRecords: readonly CommitRecordFacts[];
  /** 这条 Demand 任何一份结果报告过的提交（仓库与提交号）。 */
  readonly reportedInDemand: ReadonlySet<string>;
}

function changeOf(
  context: TargetShapingContext,
  current: Readonly<AuditedTargetResultSource> | undefined,
  results: readonly Readonly<AuditedTargetResultSource>[],
): DemandArchivePageChange | null {
  const result = current?.result;
  if (result?.workType !== "implementation") return null;
  const change = result.report.repositoryChange;
  const commits = change.commits.map((commit) => commit.value);
  const observed = commits.flatMap((commitOid) => {
    const record = context.commitRecords.find(
      (entry) =>
        entry.repositoryId === change.repositoryId &&
        entry.commitOid === commitOid &&
        entry.observation !== null,
    );
    return record === undefined || record.observation === null ? [] : [record.observation];
  });
  const earlier = new Set(
    results.flatMap((source) =>
      source === current || source.result.workType !== "implementation"
        ? []
        : source.result.report.repositoryChange.commits.map((commit) => commit.value),
    ),
  );
  const unreported = new Set(
    context.commitRecords
      .filter(
        (entry) =>
          entry.repositoryId === change.repositoryId &&
          !context.reportedInDemand.has(commitKey(entry.repositoryId, entry.commitOid)),
      )
      .map((entry) => entry.commitOid),
  );
  const paths = observed.flatMap((entry) => entry.paths);
  return Object.freeze({
    disposition: change.disposition,
    reported: commits.length,
    observed: observed.length,
    unreportedRecords: unreported.size,
    changedPaths: observed.reduce((sum, entry) => sum + entry.changedPathCount, 0),
    distinctPaths: new Set(paths).size,
    directories: directoriesOf(paths),
    patchBytes: observed.reduce((sum, entry) => sum + entry.patchBytes, 0),
    earlierCommits: [...earlier].filter((commitOid) => !commits.includes(commitOid)).length,
  });
}

function verificationOf(
  results: readonly Readonly<AuditedTargetResultSource>[],
  currentResultId: string,
): readonly Readonly<DemandArchivePageVerification>[] {
  return Object.freeze(
    results.map((source, index) =>
      Object.freeze({
        resultNumber: index + 1,
        current: source.result.targetResultId === currentResultId,
        lines: Object.freeze([...source.result.report.verification]),
      }),
    ),
  );
}

function targetOf(
  target: Readonly<DemandResultReviewTarget>,
  context: TargetShapingContext,
): DemandArchivePageTarget | null {
  // 还在等结果的目标只带任务包的标识与摘要，没有正文：页面在"还剩什么"里按它的编号列出它。
  if (target.status === "awaiting-result") return null;
  const { observations, accounts } = context;
  const decisions = target.priorReviewHistory.map((entry) => decisionOf(entry.decision));
  if (target.status === "review-decided") decisions.push(decisionOf(target.reviewDecision));
  const phase = target.status === "review-decided" ? target.phase : "result-reported";
  const currentResultId = target.targetResult.targetResultId;
  const results = context.results.filter(
    (source) => source.result.targetTaskId === target.targetTaskId,
  );
  return Object.freeze({
    targetTaskId: target.targetTaskId,
    workType: target.taskPackage.workType,
    phase,
    accepted: phase === "accepted" || phase === "test-accepted",
    objective: target.taskPackage.objective,
    repositoryId: repositoryIdOf(target.taskPackage),
    anchors: anchorsOf(target.taskPackage, target.targetResult),
    report: reportOf(target.targetResult),
    decisions: Object.freeze(decisions),
    sessionPrompts: observations.get(currentResultId) ?? null,
    earlierResults: Object.freeze(
      accounts
        .filter(
          (account) =>
            account.targetTaskId === target.targetTaskId &&
            account.targetResultId !== currentResultId,
        )
        .map((account) =>
          Object.freeze({
            outsideInstructions: account.outsideInstructions,
            sessionPrompts: observations.get(account.targetResultId) ?? null,
          }),
        ),
    ),
    judgment:
      context.judgment.targets.find((entry) => entry.targetTaskId === target.targetTaskId) ?? null,
    verification: verificationOf(results, currentResultId),
    change: changeOf(
      context,
      results.find((source) => source.result.targetResultId === currentResultId),
      results,
    ),
  });
}

/** 需求原文里页面要印的两类条目：验收条目按标签（并入的需求包写作 `<requirementId>/ac-N`），交出去的事项按 `cd-N`。 */
export interface DemandArchivePageRequirement {
  /** 按文档次序：源需求在前，并入的需求包按并入的先后。 */
  readonly criteria: readonly Readonly<{ readonly label: string; readonly text: string }>[];
  readonly delegatedItems: readonly Readonly<{ readonly itemId: string; readonly text: string }>[];
}

export interface DemandArchivePageReviewHistory {
  readonly targets: readonly Readonly<DemandArchivePageTarget>[];
  readonly pending: readonly Readonly<DemandArchivePagePendingTarget>[];
  readonly judgment: Readonly<DemandJudgment>;
  readonly questions: Readonly<DemandUserQuestions>;
  readonly commitRecords: number;
}

/**
 * 把归档里完整审计出的历史整理成页面用的目标清单、判断与问过使用者的事。判断由判断函数算（读了需求原文时按
 * 文档次序给出条目），页面只印它的结果。
 */
export function demandArchivePageHistoryOf(
  history: Readonly<AuditedDemandTargetResultHistory>,
  input: Readonly<{
    readonly observations?: ReadonlyMap<string, Readonly<TargetSessionPromptObservation>>;
    readonly accounts?: readonly Readonly<DemandArchiveResultAccount>[];
    readonly requirement?: Readonly<DemandArchivePageRequirement> | null;
  }> = {},
): Readonly<DemandArchivePageReviewHistory> {
  const requirement = input.requirement ?? null;
  const records = demandJudgmentRecordsOf(
    history,
    requirement === null ? {} : { criteria: requirement.criteria.map((entry) => entry.label) },
  );
  const judgment = judgeDemand(records);
  const commitRecords = commitRecordsOf(history.managedEvidence);
  const context: TargetShapingContext = {
    observations: input.observations ?? new Map(),
    accounts: input.accounts ?? [],
    results: history.targetResults,
    judgment,
    commitRecords,
    reportedInDemand: new Set(
      history.targetResults.flatMap(({ result }) =>
        result.workType === "implementation"
          ? result.report.repositoryChange.commits.map((commit) =>
              commitKey(result.report.repositoryChange.repositoryId, commit.value),
            )
          : [],
      ),
    ),
  };
  const targets: Readonly<DemandArchivePageTarget>[] = [];
  const pending: Readonly<DemandArchivePagePendingTarget>[] = [];
  // 页面按判断给出的编号（规划的先后）排目标，也只用那一份编号：快照按目标标识排序，不拿来编号。
  const order = new Map(judgment.targets.map((entry, index) => [entry.targetTaskId, index]));
  const position = (targetTaskId: string) => order.get(targetTaskId) ?? Number.MAX_SAFE_INTEGER;
  const snapshotTargets = [...buildDemandResultReviewSnapshotFromHistory(history).targets].sort(
    (left, right) => position(left.targetTaskId) - position(right.targetTaskId),
  );
  for (const target of snapshotTargets) {
    const shaped = targetOf(target, context);
    if (shaped !== null) {
      targets.push(shaped);
      continue;
    }
    if (target.status !== "awaiting-result") continue;
    pending.push(
      Object.freeze({
        targetTaskId: target.targetTaskId,
        workType: target.workType,
        phase: target.phase,
      }),
    );
  }
  return Object.freeze({
    targets: Object.freeze(targets),
    pending: Object.freeze(pending),
    judgment,
    questions: demandUserQuestionsOf(history, records),
    commitRecords: commitRecords.length,
  });
}

/** 页面事实：归档回执、身份、评审历史、需求原文与度量各自读不出时用 null 或空值顶上，页面照样渲染。 */
export function buildDemandArchivePageFacts(
  input: Readonly<{
    readonly summary: Readonly<LocatedDemandArchiveSummary>;
    readonly identity: Readonly<DemandArchiveIdentityReadback>;
    readonly evidenceCount: number;
    readonly history: Readonly<DemandArchivePageReviewHistory> | null;
    readonly requirement: Readonly<DemandArchivePageRequirement> | null;
    readonly timeline: readonly Readonly<DemandArchiveTargetTimeline>[];
    readonly measures: Readonly<DemandArchiveMeasures> | null;
  }>,
): Readonly<DemandArchivePageFacts> {
  const { summary, requirement } = input;
  return Object.freeze({
    demandId: summary.demandId,
    revision: summary.archiveRef.slice(summary.archiveRef.lastIndexOf("/") + 1),
    outcome: summary.outcome,
    archivedAt: summary.archivedAt,
    manifestDigest: summary.manifestDigest,
    identity: input.identity,
    verify: summary.verify,
    evidenceCount: input.evidenceCount,
    targets: input.history?.targets ?? null,
    pending: input.history?.pending ?? Object.freeze([]),
    measures: input.measures,
    judgment: input.history?.judgment ?? null,
    criterionTexts:
      requirement === null
        ? null
        : new Map(requirement.criteria.map((entry) => [entry.label, entry.text])),
    delegatedItemTexts:
      requirement === null
        ? null
        : new Map(requirement.delegatedItems.map((entry) => [entry.itemId, entry.text])),
    questions: input.history?.questions ?? null,
    timeline: input.timeline,
    commitRecords: input.history?.commitRecords ?? null,
  });
}

type DemandArchivePageInput = Readonly<DemandArchivePageFacts>;

// ---- 文字 ----------------------------------------------------------------------

const TEXT = Object.freeze({
  en: Object.freeze({
    title: "Demand",
    notice: (revision: string) =>
      `Generated from the sealed archive beside this page (\`${revision}/\`). The archive is the record; this page is re-rendered from it and is never read back. Do not edit by hand.`,
    outcome: "Outcome",
    archived: "archived",
    requirement: "Requirement package",
    history: "Demand history",
    asked: "What was asked",
    doneWhen: "Done when",
    changed: "What changed",
    verified: "What was verified",
    remains: "What remains",
    measures: "Measures",
    target: "Target",
    untitled: "(no title recorded)",
    notRecorded: "(not recorded)",
    unreadable:
      "The review history in this archive could not be read, so targets, results and decisions are not shown here; the archive itself is unchanged.",
    noTargets: "No target was planned.",
    noChange: "No implementation result was recorded.",
    branch: "branch",
    commit: "commit",
    noCommit: "no commit recorded",
    reported: "The target reported",
    anchorHeader:
      "| Anchor | Claim | Target's result | Observed | Conclusion | Basis | Bound evidence |",
    anchorsNotRecorded:
      "The target's result per anchor was not recorded (report record version 1).",
    testVerdict: "Test verdict",
    stepHeader: "| Step | Verdict | Observed | Basis |",
    decisions: "The Controller decided",
    check: "check",
    blocking: "blocking",
    evidence: "Managed evidence records",
    gates: (gates: number, failed: number) =>
      `Verification when archived: ${gates} gates, ${failed} failed`,
    gatesUnknown: "Verification when archived: not recorded",
    nothingLeft: "Nothing was recorded as left open.",
    residual: "Residual risk",
    risk: "Risk the target reported",
    interventions: "Instructions outside the task package",
    interventionsNote:
      "Two accounts side by side: what each target declared it was told to do outside its task package, and what Wakeflow itself counted in the target's session. Neither replaces the other.",
    interventionsNone: "None was declared.",
    declared: "declared by the target",
    observed: (outside: number, permit: number, nudge: number) =>
      `observed by Wakeflow between landing and result import: ${outside} prompt${outside === 1 ? "" : "s"} from outside the delivery, ${permit} carrying a Wakeflow permit, ${nudge} matching a continue phrase the Controller pushed`,
    observedAt: "at",
    unobserved: (reason: string) =>
      `Wakeflow could not observe the target session (${reason}); this is not a count of zero`,
    outsideNotRecorded: "not recorded (report record version 1)",
    resultNumber: (position: number) => `result ${position}`,
    notAccepted: "Not accepted when archived",
    noResult: "No result when archived",
    branchLeft: (branch: string) =>
      `Branch \`${branch}\` was recorded by the accepted result; this page cannot tell whether it has been merged`,
    steps: (commits: number, imports: number) =>
      `Recorded steps: ${commits} event commits, ${imports} of them result imports by target windows. Reads such as status and inspect leave no record, so this is not the number of tool calls.`,
    authored: (total: number, targets: number, perTarget: number) =>
      `Text the Controller wrote (task packages and review decisions): ${total} bytes over ${targets} target${targets === 1 ? "" : "s"}, ${perTarget} per target.`,
    review: (median: number, values: string) =>
      `Review phase (result imported to decision): median ${median} s (${values}).`,
    reviewNone: "Review phase: no decision followed a result in this archive.",
    measuresUnreadable: "The measures could not be computed from this archive.",
    more: (count: number) => `… ${count} more not shown`,
    separator: "; ",
    idSeparator: ", ",
    // 1.4.8：需要你看的
    attention: "What you need to look at",
    attentionNote:
      "Only contradictions in the record are listed: an accept the record does not explain, and places where what changed was not observed. A weak basis alone is not listed; the table below shows it.",
    attentionNone: "Nothing in the record needs your attention.",
    acceptsBefore: (count: number) =>
      count === 1
        ? "1 accept decision in this archive was written before 1.4.8 and does not record what it rested on; the first two kinds of finding cannot be raised for it."
        : `${count} accept decisions in this archive were written before 1.4.8 and do not record what they rested on; the first two kinds of finding cannot be raised for them.`,
    // 1.4.8：验收条目
    criteria: "Acceptance criteria",
    criteriaNote:
      "One row per criterion. When several anchors or steps refer to one criterion the weakest is shown; the last column says which one and how the others split.",
    criteriaHeader: "| Criterion | Text | Conclusion | Basis | Accepted on | Taken from |",
    conclusion: Object.freeze<Record<JudgmentConclusion, string>>({
      met: "met",
      "not-met": "not met",
      unknown: "unknown",
    }),
    basis: Object.freeze<Record<JudgmentBasis, string>>({
      "test-step": "a test step, with evidence",
      "controller-own-run": "the Controller ran it",
      "controller-reported-runs": "the Controller relied on the report's baseline and after runs",
      "controller-reading": "the Controller read it",
      "controller-unstated": "the Controller checked it (how: not stated)",
      "target-word": "the target's word only",
      none: "nothing",
      "not-recorded": "not recorded (before 1.4.8)",
    }),
    yourAnswer: "your answer",
    noneNamed: "none named",
    groundsNotRecorded: "not recorded (before 1.4.8)",
    weakestOf: (total: number, met: number, notMet: number, unknown: number) =>
      ` (weakest of ${total}: ${met} met, ${notMet} not met, ${unknown} unknown)`,
    carriedFrom: (attempt: number) => ` (carried from attempt ${attempt})`,
    notAcceptedMark: " (not accepted)",
    noReference: "no target refers to it",
    textNotRead: "(requirement text not read)",
    noCriteria: "This Demand has no acceptance criteria.",
    // 1.4.8：问过你的事
    questions: "Questions put to you",
    questionsNone: "No question to you is recorded.",
    parksBefore: (count: number) =>
      count === 1
        ? "1 blocked decision written before 1.4.8 does not record whom it waited for."
        : `${count} blocked decisions written before 1.4.8 do not record whom they waited for.`,
    escalated: "escalated",
    parked: "parked",
    options: "options",
    recommended: "recommended",
    answeredAt: (time: string, answer: string) => `answered ${time}: ${answer}`,
    chosen: (option: string) => ` (chosen: ${option})`,
    waited: (duration: string) => `waited ${duration} (question recorded to answer recorded)`,
    answered: (answer: string) => `answered: ${answer}`,
    atMost: (duration: string) =>
      `at most ${duration} (parked to resumed; an upper bound: the question may have been put later and answered earlier)`,
    parkedAgain: (time: string) => `parked again ${time} without a recorded answer`,
    followedWithoutAnswer: (decision: string, time: string) =>
      `followed by ${decision} ${time} without a recorded answer`,
    unanswered: "not answered when archived",
    questionNotRecorded: "(the question was not recorded)",
    duration: (seconds: number) =>
      seconds < 120
        ? `${seconds} s`
        : seconds < 7200
          ? `${Math.floor(seconds / 60)} min`
          : `${Math.floor(seconds / 3600)} h ${Math.floor((seconds % 3600) / 60)} min`,
    // 1.4.8：改了什么
    changedNote:
      "Facts only: the commits the report names and what Wakeflow read from each. Uncommitted changes, and commits the report leaves out, are not observed.",
    noCommitRecords: "This archive holds no commit record.",
    reportedCommits: (reported: number, observed: number) =>
      `${reported} commit${reported === 1 ? "" : "s"} reported; ${observed} with a commit record that carries Wakeflow's observation`,
    unreportedRecords: (count: number) =>
      `${count} more commit record${count === 1 ? " of this repository is" : "s of this repository are"} not among the commits the results of this Demand reported`,
    changedPaths: (total: number, distinct: number, directories: string) =>
      `changed paths: ${total} over the observed commits (a path changed in two commits counts twice); in the kept lists ${distinct} distinct, by top-level directory: ${directories}`,
    patchBytes: (bytes: number) => `patch size, added up per commit: ${bytes} bytes`,
    leftUncommittedNoCommit: "left uncommitted: no commit was reported",
    noChangesReported: "no changes reported",
    earlierCommits: (count: number) =>
      `earlier results reported ${count} other commit${count === 1 ? "" : "s"}`,
    rootDirectory: "(root)",
    // 1.4.8：验证了什么
    verificationLabel:
      "Verification lines in the report (the target's words, not observed by Wakeflow):",
    verificationNone: "The report has no verification line.",
    earlierCheck: (resultNumber: number, outcome: string, basis: string) =>
      `the Controller's last check of it was on result ${resultNumber} (${outcome}, ${basis}); not checked again on the current result`,
    under: (items: string) => ` · under ${items}`,
    establishedBy: Object.freeze<Record<JudgmentEstablishedBy, string>>({
      "own-run": "ran it",
      "reported-runs": "relied on the report's baseline and after runs",
      reading: "read it",
    }),
    unstated: "how: not stated",
    // 1.4.8：时间线
    timeline: "Timeline",
    timelineNote: "Times are when Wakeflow recorded each step.",
    timelineNone: "No step was recorded.",
    planned: "planned",
    deliveryPrepared: "delivery prepared",
    landed: (evidence: string) => `landing recorded (${evidence})`,
    deliveryOutcome: (disposition: string, evidence: string) =>
      `delivery outcome recorded (${disposition}, ${evidence})`,
    rearmed: "delivery rearmed",
    imported: (resultNumber: number, outcome: string) =>
      `result ${resultNumber} imported (${outcome})`,
    decided: (decision: string) => `decided: ${decision}`,
    answerRecorded: "answer recorded",
    deliveryToResult: (duration: string) => `delivery to result: ${duration}`,
    resultToDecision: (duration: string) => `result to decision: ${duration}`,
    // 1.4.8：还剩什么
    earlierResidual: (position: number, total: number) =>
      `residual risk recorded by decision ${position} of ${total} (an earlier round; it may be resolved since)`,
    leftUncommittedAsAsked:
      "the change was left uncommitted, as the task package asked; it exists only in the working tree and nothing of it was observed.",
  }),
  "zh-Hans": Object.freeze({
    title: "Demand",
    notice: (revision: string) =>
      `本页由旁边封存的归档包（\`${revision}/\`）生成。归档包才是记录；本页随时可以从它重新渲染，不会被读回。请勿手改。`,
    outcome: "结局",
    archived: "归档于",
    requirement: "需求包",
    history: "Demand 历史",
    asked: "要求了什么",
    doneWhen: "怎样算完成",
    changed: "改了什么",
    verified: "验证了什么",
    remains: "还剩什么",
    measures: "度量",
    target: "目标",
    untitled: "（没有记录标题）",
    notRecorded: "（未记录）",
    unreadable: "这份归档里的评审历史读不出，目标、结果与决定因此没有显示；归档包本身没有变。",
    noTargets: "没有规划过目标。",
    noChange: "没有记录到实现结果。",
    branch: "分支",
    commit: "提交",
    noCommit: "没有记录提交",
    reported: "目标报告",
    anchorHeader: "| 锚点 | 主张 | 目标的结论 | 实际看到的 | 结论 | 依据 | 绑定的证据 |",
    anchorsNotRecorded: "目标逐条锚点的结论未记录（报告的记录版本为 1）。",
    testVerdict: "测试判定",
    stepHeader: "| 步骤 | 判定 | 实际看到的 | 依据 |",
    decisions: "Controller 的决定",
    check: "检查",
    blocking: "阻塞",
    evidence: "受管证据记录",
    gates: (gates: number, failed: number) => `归档时的校验：${gates} 道门，${failed} 道未通过`,
    gatesUnknown: "归档时的校验：未记录",
    nothingLeft: "没有记录到遗留事项。",
    residual: "剩余风险",
    risk: "目标报告的风险",
    interventions: "任务包之外的指示",
    interventionsNote:
      "两份说法并排：每个目标申报的、在任务包之外被要求做的事，以及 Wakeflow 自己在目标会话里数到的。谁也不替代谁。",
    interventionsNone: "没有申报。",
    declared: "目标申报",
    observed: (outside: number, permit: number, nudge: number) =>
      `Wakeflow 在落地到结果导入之间观察到：${outside} 条投递之外的 prompt，${permit} 条带 Wakeflow 的许可，${nudge} 条与 Controller 推过的续跑短句相符`,
    observedAt: "时刻",
    unobserved: (reason: string) => `Wakeflow 没能观察目标会话（${reason}）；这不是零条`,
    outsideNotRecorded: "未记录（报告的记录版本为 1）",
    resultNumber: (position: number) => `第 ${position} 份结果`,
    notAccepted: "归档时未被接受",
    noResult: "归档时没有结果",
    branchLeft: (branch: string) =>
      `被接受的结果记录了分支 \`${branch}\`；本页无法得知它是否已经合并`,
    steps: (commits: number, imports: number) =>
      `留下记录的步数：${commits} 次事件提交，其中 ${imports} 次是目标窗口导入结果。读取（status、inspect）不留记录，所以这不是工具调用数。`,
    authored: (total: number, targets: number, perTarget: number) =>
      `Controller 手写的文字（任务包与评审决定）：${total} 字节，${targets} 个目标，每个目标 ${perTarget} 字节。`,
    review: (median: number, values: string) =>
      `评审阶段（结果导入到决定）：中位数 ${median} 秒（${values}）。`,
    reviewNone: "评审阶段：这份归档里没有跟在结果之后的决定。",
    measuresUnreadable: "这份归档算不出度量。",
    more: (count: number) => `…… 另有 ${count} 项未显示`,
    separator: "；",
    idSeparator: "、",
    attention: "需要你看的",
    attentionNote:
      "这里只列记录里的矛盾：记录解释不了的接受，以及没有观察到改了什么的地方。依据偏弱本身不列，下面的表里看得到。",
    attentionNone: "记录里没有需要你看的。",
    acceptsBefore: (count: number) =>
      `这份归档里有 ${count} 个接受决定写于 1.4.8 之前，没有记录凭什么接受；对它们提不出前两类问题。`,
    criteria: "验收条目",
    criteriaNote:
      "每条验收一行。几个锚点或步骤指向同一条时显示最弱的那个；最后一列说明是哪一个，其余的怎么分布。",
    criteriaHeader: "| 条目 | 原文 | 结论 | 依据 | 凭什么接受 | 取自 |",
    conclusion: Object.freeze<Record<JudgmentConclusion, string>>({
      met: "成立",
      "not-met": "不成立",
      unknown: "不知道",
    }),
    basis: Object.freeze<Record<JudgmentBasis, string>>({
      "test-step": "测试窗口的步骤并留有证据",
      "controller-own-run": "Controller 自己跑的",
      "controller-reported-runs": "Controller 依据报告的前后两次运行",
      "controller-reading": "Controller 读的",
      "controller-unstated": "Controller 核过（怎么核的没有写）",
      "target-word": "只有目标自己说的",
      none: "没有",
      "not-recorded": "未记录（早于 1.4.8）",
    }),
    yourAnswer: "你的回答",
    noneNamed: "没有写",
    groundsNotRecorded: "未记录（早于 1.4.8）",
    weakestOf: (total: number, met: number, notMet: number, unknown: number) =>
      `（${total} 个里最弱的：${met} 成立，${notMet} 不成立，${unknown} 不知道）`,
    carriedFrom: (attempt: number) => `（沿用第 ${attempt} 次尝试的通过）`,
    notAcceptedMark: "（未被接受）",
    noReference: "没有目标引用它",
    textNotRead: "（没有读到需求原文）",
    noCriteria: "这条 Demand 没有验收条目。",
    questions: "问过你的事",
    questionsNone: "没有记录到问过你的事。",
    parksBefore: (count: number) => `有 ${count} 个搁置决定写于 1.4.8 之前，没有记录在等谁。`,
    escalated: "上报",
    parked: "搁置",
    options: "选项",
    recommended: "建议",
    answeredAt: (time: string, answer: string) => `${time} 的回答：${answer}`,
    chosen: (option: string) => `（选的是：${option}）`,
    waited: (duration: string) => `等了 ${duration}（从记下问题到记下回答）`,
    answered: (answer: string) => `回答：${answer}`,
    atMost: (duration: string) =>
      `至多 ${duration}（从搁置到恢复；这是上界：问得可能更晚，答得可能更早）`,
    parkedAgain: (time: string) => `${time} 再次搁置，没有记下回答`,
    followedWithoutAnswer: (decision: string, time: string) =>
      `${time} 接着是 ${decision}，没有记下回答`,
    unanswered: "归档时还没有回答",
    questionNotRecorded: "（问题没有记录）",
    duration: (seconds: number) =>
      seconds < 120
        ? `${seconds} 秒`
        : seconds < 7200
          ? `${Math.floor(seconds / 60)} 分钟`
          : `${Math.floor(seconds / 3600)} 小时 ${Math.floor((seconds % 3600) / 60)} 分钟`,
    changedNote:
      "只有事实：报告点名的提交，以及 Wakeflow 从每个提交里读到的。没提交的改动与报告没提的提交都没有观察。",
    noCommitRecords: "这份归档里没有提交记录。",
    reportedCommits: (reported: number, observed: number) =>
      `报告了 ${reported} 个提交；其中 ${observed} 个有带 Wakeflow 观察的提交记录`,
    unreportedRecords: (count: number) =>
      `这个仓库另有 ${count} 条提交记录不在这条 Demand 任何一份结果报告的提交里`,
    changedPaths: (total: number, distinct: number, directories: string) =>
      `改动路径：观察到的提交合计 ${total} 条（同一路径在两个提交里算两次）；保留下来的列表里有 ${distinct} 条不同的路径，按顶层目录：${directories}`,
    patchBytes: (bytes: number) => `补丁大小（逐个提交相加）：${bytes} 字节`,
    leftUncommittedNoCommit: "留着没提交：没有报告提交",
    noChangesReported: "报告没有改动",
    earlierCommits: (count: number) => `之前几份结果另报告了 ${count} 个提交`,
    rootDirectory: "（根目录）",
    verificationLabel: "报告里的验证行（目标的原话，不是 Wakeflow 观察到的）：",
    verificationNone: "报告里没有验证行。",
    earlierCheck: (resultNumber: number, outcome: string, basis: string) =>
      `Controller 上一次核它是在第 ${resultNumber} 份结果上（${outcome}，${basis}）；当前这份结果上没有再核`,
    under: (items: string) => ` · 依 ${items}`,
    establishedBy: Object.freeze<Record<JudgmentEstablishedBy, string>>({
      "own-run": "自己跑的",
      "reported-runs": "依据报告的前后两次运行",
      reading: "读的",
    }),
    unstated: "怎么核的没有写",
    timeline: "时间线",
    timelineNote: "时刻是 Wakeflow 记下每一步的时刻。",
    timelineNone: "没有记录到步骤。",
    planned: "规划",
    deliveryPrepared: "投递已准备",
    landed: (evidence: string) => `落地已记录（${evidence}）`,
    deliveryOutcome: (disposition: string, evidence: string) =>
      `投递结局已记录（${disposition}，${evidence}）`,
    rearmed: "投递重新武装",
    imported: (resultNumber: number, outcome: string) =>
      `第 ${resultNumber} 份结果导入（${outcome}）`,
    decided: (decision: string) => `决定：${decision}`,
    answerRecorded: "回答已记录",
    deliveryToResult: (duration: string) => `投递到结果：${duration}`,
    resultToDecision: (duration: string) => `结果到决定：${duration}`,
    earlierResidual: (position: number, total: number) =>
      `第 ${position} 个决定（共 ${total} 个）记下的剩余风险（之前的一轮，可能已经解决）`,
    leftUncommittedAsAsked: "改动按任务包的要求留着没提交；它只在工作树里，改了什么没有任何观察。",
  }),
});

type PageText = (typeof TEXT)[DemandArchivePageLanguage];

/** 详略两档：整页超过上限时用短的那一档再渲染一次。 */
export interface DemandArchivePageLimits {
  readonly paragraph: number;
  readonly cell: number;
  readonly list: number;
  readonly targets: number;
  /** "需要你看的"至多列几行。 */
  readonly attention: number;
  /** 验收条目表至多几行。 */
  readonly criteria: number;
  /** 问过你的事至多几条。 */
  readonly questions: number;
  /** 每个目标的时间线至多几行。 */
  readonly timeline: number;
  /** 改了什么里每个目标至多列几个顶层目录。 */
  readonly directories: number;
  /** 当前结果之外，至多印几份更早结果的验证行。 */
  readonly earlierVerification: number;
}

const DEMAND_ARCHIVE_PAGE_FULL_LIMITS: Readonly<DemandArchivePageLimits> = Object.freeze({
  paragraph: 2000,
  cell: 400,
  list: 24,
  targets: 64,
  attention: 48,
  criteria: 200,
  questions: 24,
  timeline: 40,
  directories: 12,
  earlierVerification: 24,
});

export const DEMAND_ARCHIVE_PAGE_COMPACT_LIMITS: Readonly<DemandArchivePageLimits> = Object.freeze({
  paragraph: 240,
  cell: 120,
  list: 6,
  targets: 24,
  attention: 24,
  criteria: 48,
  questions: 8,
  timeline: 12,
  directories: 6,
  earlierVerification: 0,
});

/**
 * 一行安全的文字：控制字符换成空格、空白压成一个、按码点截断，再转义 Markdown 与 HTML 的结构字符——
 * 来自 Agent 的文字因此开不出标签、注释、链接、标题、代码段或表格列。
 */
export function demandArchivePageLine(value: string, maximumCodePoints: number): string {
  let stripped = "";
  for (const character of value) {
    stripped += isControlCodePoint(character.codePointAt(0) ?? 0) ? " " : character;
  }
  const bounded = truncateToCodePoints(stripped.replace(/\s+/gu, " ").trim(), maximumCodePoints);
  return bounded
    .replace(/\\/gu, "\\\\")
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/[`#[\]|]/gu, (character) => `\\${character}`);
}

/** 标识一类的值：只留可见 ASCII，放进行内代码。 */
function code(value: string): string {
  return `\`${value.replace(/[^\x21-\x7e]/gu, "?").replace(/`/gu, "'")}\``;
}

/** 列表超过上限时截断并说明还有多少没显示。 */
function capped<Item>(
  items: readonly Item[],
  maximum: number,
  text: PageText,
  render: (item: Item, index: number) => readonly string[],
): readonly string[] {
  const lines = items.slice(0, maximum).flatMap(render);
  return items.length > maximum ? [...lines, `- ${text.more(items.length - maximum)}`] : lines;
}

/** 两个时刻之间的时长，用页面的语言写；任一读不出或倒序时为 null。 */
function durationBetween(text: PageText, earlier: string, later: string): string | null {
  const from = Date.parse(earlier);
  const to = Date.parse(later);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  return text.duration(Math.round((to - from) / 1000));
}

// ---- 段落 ----------------------------------------------------------------------

interface RenderContext {
  readonly text: PageText;
  readonly limits: Readonly<DemandArchivePageLimits>;
  readonly language: DemandArchivePageLanguage;
  /** 页面上的"目标 N"：判断给出的编号（规划的先后），页面不另编。 */
  readonly ordinals: ReadonlyMap<string, number>;
}

/** 一个目标在页面上的叫法：有编号的写"目标 N"，没有（评审历史读不出）的写它的标识。 */
function targetLabel(context: RenderContext, targetTaskId: string): string {
  const ordinal = context.ordinals.get(targetTaskId);
  return ordinal === undefined ? code(targetTaskId) : `${context.text.target} ${ordinal}`;
}

function targetHeading(context: RenderContext, target: Readonly<DemandArchivePageTarget>): string {
  const repository = target.repositoryId === null ? "" : ` · ${code(target.repositoryId)}`;
  return `### ${targetLabel(context, target.targetTaskId)} · ${target.workType}${repository} · ${target.phase}`;
}

/**
 * "需要你看的"（1.4.8）：判断函数列出的矛盾，与完成的返回是同一份、同样的措辞；没有时只有一句。写于 1.4.8 之前的
 * 接受提不出前两类，单独说一句，否则"没有"会说得太满。
 */
function attentionSection(
  context: RenderContext,
  facts: DemandArchivePageInput,
): readonly string[] {
  const { text, limits } = context;
  const heading = [`## ${text.attention}`, ""];
  const judgment = facts.judgment;
  if (judgment === null) return [...heading, text.unreadable, ""];
  const before = judgment.acceptsBeforeJudgmentFacts;
  const tail = before > 0 ? [text.acceptsBefore(before), ""] : [];
  if (judgment.attention.length === 0) return [...heading, text.attentionNone, "", ...tail];
  const rendered = renderDemandAttention({
    items: judgment.attention,
    language: context.language,
    scope: "demand",
    acceptsBeforeJudgmentFacts: 0,
    maximumLines: limits.attention,
  });
  return [
    ...heading,
    `> ${text.attentionNote}`,
    "",
    ...rendered.lines.map((line) => `- ${line}`),
    ...(rendered.omitted > 0 ? [`- ${text.more(rendered.omitted)}`] : []),
    "",
    ...tail,
  ];
}

function askedSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  const targets =
    facts.targets === null
      ? [text.unreadable, ""]
      : facts.targets.length === 0
        ? [text.noTargets, ""]
        : capped(facts.targets, limits.targets, text, (target) => [
            targetHeading(context, target),
            "",
            demandArchivePageLine(target.objective, limits.paragraph),
            "",
            ...capped(target.anchors, limits.list, text, (anchor) => [
              `- ${code(anchor.anchorId)} ${demandArchivePageLine(anchor.claim, limits.cell)}`,
            ]),
            ...(target.anchors.length === 0 ? [] : [""]),
          ]);
  return [
    `## ${text.asked}`,
    "",
    facts.identity.goal === ""
      ? text.notRecorded
      : demandArchivePageLine(facts.identity.goal, limits.paragraph),
    "",
    `**${text.doneWhen}:** ${
      facts.identity.completionDefinition === ""
        ? text.notRecorded
        : demandArchivePageLine(facts.identity.completionDefinition, limits.paragraph)
    }`,
    "",
    ...targets,
  ];
}

// ---- 验收条目 ------------------------------------------------------------------

/** 凭什么接受这一格要不要印依据：结论成立、或取自的目标没被接受时不印。 */
function groundsApply(criterion: Readonly<CriterionJudgment>): boolean {
  return (
    criterion.conclusion !== "met" && criterion.decidedBy !== null && criterion.decidedBy.accepted
  );
}

function groundWords(text: PageText, grounds: readonly JudgmentGround[]): string {
  const words: string[] = [];
  for (const ground of grounds) {
    const word = ground.kind === "delegated-item" ? code(ground.itemId) : text.yourAnswer;
    if (!words.includes(word)) words.push(word);
  }
  return words.join(text.separator);
}

/** R2：一行不成立时总印出凭什么接受——点名的依据、"没有写"或"未记录（早于 1.4.8）"。 */
function groundsCell(text: PageText, criterion: Readonly<CriterionJudgment>): string {
  if (!groundsApply(criterion)) return "—";
  if (criterion.grounds.length > 0) return groundWords(text, criterion.grounds);
  return criterion.groundsRecorded ? text.noneNamed : text.groundsNotRecorded;
}

function unitOf(
  facts: DemandArchivePageInput,
  targetTaskId: string,
  unitId: string,
): Readonly<UnitJudgment> | undefined {
  return facts.judgment?.targets
    .find((entry) => entry.targetTaskId === targetTaskId)
    ?.units.find((entry) => entry.unitId === unitId);
}

function takenFromCell(
  context: RenderContext,
  facts: DemandArchivePageInput,
  criterion: Readonly<CriterionJudgment>,
): string {
  const { text } = context;
  const decidedBy = criterion.decidedBy;
  if (decidedBy === null) return text.noReference;
  const references = criterion.references;
  const carried = unitOf(facts, decidedBy.targetTaskId, decidedBy.unitId)?.carried ?? null;
  return [
    `${targetLabel(context, decidedBy.targetTaskId)} · ${code(decidedBy.unitId)}`,
    references.total > 1
      ? text.weakestOf(references.total, references.met, references.notMet, references.unknown)
      : "",
    carried === null ? "" : text.carriedFrom(carried.attemptOrdinal),
    decidedBy.accepted ? "" : text.notAcceptedMark,
  ].join("");
}

function criterionRow(
  context: RenderContext,
  facts: DemandArchivePageInput,
  criterion: Readonly<CriterionJudgment>,
): string {
  const { text, limits } = context;
  const original = facts.criterionTexts?.get(criterion.criterion);
  return `| ${code(criterion.criterion)} | ${
    original === undefined ? text.textNotRead : demandArchivePageLine(original, limits.cell)
  } | ${text.conclusion[criterion.conclusion]} | ${text.basis[criterion.basis]} | ${groundsCell(
    text,
    criterion,
  )} | ${takenFromCell(context, facts, criterion)} |`;
}

/** 表下：凭什么接受那一列点名的 `cd-N`，读到了需求原文时各印一行原文。 */
function delegatedItemLines(
  context: RenderContext,
  facts: DemandArchivePageInput,
  criteria: readonly Readonly<CriterionJudgment>[],
): readonly string[] {
  const texts = facts.delegatedItemTexts;
  if (texts === null) return [];
  const named: string[] = [];
  for (const criterion of criteria) {
    if (!groundsApply(criterion)) continue;
    for (const ground of criterion.grounds) {
      if (ground.kind === "delegated-item" && !named.includes(ground.itemId)) {
        named.push(ground.itemId);
      }
    }
  }
  const lines = named.flatMap((itemId) => {
    const original = texts.get(itemId);
    return original === undefined
      ? []
      : [`- ${code(itemId)}: ${demandArchivePageLine(original, context.limits.cell)}`];
  });
  return lines.length === 0 ? [] : [...lines, ""];
}

function criteriaSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  const heading = [`## ${text.criteria}`, ""];
  const judgment = facts.judgment;
  if (judgment === null) return [...heading, text.unreadable, ""];
  if (judgment.criteria.length === 0) return [...heading, text.noCriteria, ""];
  const shown = judgment.criteria.slice(0, limits.criteria);
  const hidden = judgment.criteria.length - shown.length;
  return [
    ...heading,
    `> ${text.criteriaNote}`,
    "",
    text.criteriaHeader,
    "| --- | --- | --- | --- | --- | --- |",
    ...shown.map((criterion) => criterionRow(context, facts, criterion)),
    "",
    ...(hidden > 0 ? [`- ${text.more(hidden)}`, ""] : []),
    ...delegatedItemLines(context, facts, shown),
  ];
}

// ---- 问过你的事 ----------------------------------------------------------------

function escalationDetail(
  context: RenderContext,
  question: Readonly<DemandUserQuestion>,
): readonly string[] {
  const { text, limits } = context;
  const options = question.options.map(
    (entry) =>
      `${demandArchivePageLine(entry.option, limits.cell)} (${demandArchivePageLine(entry.impact, limits.cell)})`,
  );
  return [
    ...(options.length === 0 ? [] : [`   - ${text.options}: ${options.join(text.separator)}`]),
    ...(question.recommendation === null
      ? []
      : [
          `   - ${text.recommended}: ${demandArchivePageLine(question.recommendation, limits.paragraph)}`,
        ]),
  ];
}

function answerLines(
  context: RenderContext,
  question: Readonly<DemandUserQuestion>,
): readonly string[] {
  const { text, limits } = context;
  const answer = question.answer;
  if (answer === null) {
    const following = question.followedWithoutAnswer;
    if (following === null) return [`   - ${text.unanswered}`];
    return [
      `   - ${
        following.decision === "blocked"
          ? text.parkedAgain(following.at)
          : text.followedWithoutAnswer(following.decision, following.at)
      }`,
    ];
  }
  const said = demandArchivePageLine(answer.text, limits.paragraph);
  const wait = durationBetween(text, question.askedAt, answer.answeredAt);
  if (question.path === "escalation") {
    const chosen =
      answer.chosenOption === null
        ? ""
        : text.chosen(demandArchivePageLine(answer.chosenOption, limits.cell));
    return [
      `   - ${text.answeredAt(answer.answeredAt, said)}${chosen}`,
      ...(wait === null ? [] : [`   - ${text.waited(wait)}`]),
    ];
  }
  return [`   - ${text.answered(said)}`, ...(wait === null ? [] : [`   - ${text.atMost(wait)}`])];
}

function questionLines(
  context: RenderContext,
  question: Readonly<DemandUserQuestion>,
  index: number,
): readonly string[] {
  const { text, limits } = context;
  const who =
    question.targetTaskId === null ? "" : ` · ${targetLabel(context, question.targetTaskId)}`;
  const asked =
    question.question === null
      ? text.questionNotRecorded
      : demandArchivePageLine(question.question, limits.paragraph);
  const path = question.path === "escalation" ? text.escalated : text.parked;
  return [
    `${index + 1}. **${path}**${who} · ${question.askedAt} — ${asked}`,
    ...(question.path === "escalation" ? escalationDetail(context, question) : []),
    ...answerLines(context, question),
  ];
}

function questionsSection(
  context: RenderContext,
  facts: DemandArchivePageInput,
): readonly string[] {
  const { text, limits } = context;
  const heading = [`## ${text.questions}`, ""];
  const recorded = facts.questions;
  if (recorded === null) return [...heading, text.unreadable, ""];
  const before = recorded.blockedBeforeJudgmentFacts;
  const tail = before > 0 ? [text.parksBefore(before), ""] : [];
  if (recorded.questions.length === 0) return [...heading, text.questionsNone, "", ...tail];
  return [
    ...heading,
    ...capped(recorded.questions, limits.questions, text, (question, index) =>
      questionLines(context, question, index),
    ),
    "",
    ...tail,
  ];
}

// ---- 改了什么 ------------------------------------------------------------------

function directoryList(context: RenderContext, change: Readonly<DemandArchivePageChange>): string {
  const { text, limits } = context;
  const shown = change.directories
    .slice(0, limits.directories)
    .map(
      (entry) =>
        `${entry.directory === "" ? text.rootDirectory : demandArchivePageLine(entry.directory, limits.cell)} ${entry.count}`,
    );
  const hidden = change.directories.length - shown.length;
  return [...shown, ...(hidden > 0 ? [text.more(hidden)] : [])].join(text.idSeparator);
}

/** 改了什么的事实行：报告点名的提交、提交记录读到的路径与补丁大小；不猜一条路径是什么。 */
function changeDetail(
  context: RenderContext,
  change: Readonly<DemandArchivePageChange> | null,
): readonly string[] {
  const { text } = context;
  if (change === null) return [];
  const lines = [
    change.disposition === "left-uncommitted" && change.reported === 0
      ? text.leftUncommittedNoCommit
      : null,
    change.disposition === "no-changes" ? text.noChangesReported : null,
    change.reported > 0 ? text.reportedCommits(change.reported, change.observed) : null,
    change.unreportedRecords > 0 ? text.unreportedRecords(change.unreportedRecords) : null,
    change.observed > 0
      ? text.changedPaths(change.changedPaths, change.distinctPaths, directoryList(context, change))
      : null,
    change.observed > 0 ? text.patchBytes(change.patchBytes) : null,
    change.earlierCommits > 0 ? text.earlierCommits(change.earlierCommits) : null,
  ];
  return lines.flatMap((line) => (line === null ? [] : [`  - ${line}`]));
}

function changeLine(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  const report = target.report;
  if (report === null || target.workType !== "implementation") return [];
  const commit = report.commits.at(-1);
  const where = [
    report.branch === null ? null : `${text.branch} ${code(report.branch)}`,
    commit === undefined ? text.noCommit : `${text.commit} ${code(commit)}`,
  ].filter((part): part is string => part !== null);
  return [
    `- **${targetLabel(context, target.targetTaskId)}** · ${target.phase} · ${report.outcome} · ${where.join(" · ")}`,
    `  ${demandArchivePageLine(report.summary, limits.paragraph)}`,
    ...changeDetail(context, target.change),
  ];
}

function changedSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  const lines =
    facts.targets === null
      ? []
      : capped(facts.targets, limits.targets, text, (target) => changeLine(context, target));
  if (lines.length === 0) return [`## ${text.changed}`, "", text.noChange, ""];
  return [
    `## ${text.changed}`,
    "",
    `> ${text.changedNote}`,
    "",
    ...(facts.commitRecords === 0 ? [text.noCommitRecords, ""] : []),
    ...lines,
    "",
  ];
}

// ---- 验证了什么 ----------------------------------------------------------------

function boundEvidenceCell(text: PageText, unit: Readonly<UnitJudgment> | undefined): string {
  if (unit === undefined || unit.boundKinds.length === 0) return "—";
  return unit.boundKinds.map((entry) => `${entry.kind} ${entry.count}`).join(text.idSeparator);
}

function unitOfTarget(
  target: Readonly<DemandArchivePageTarget>,
  kind: UnitJudgment["kind"],
  unitId: string,
): Readonly<UnitJudgment> | undefined {
  return target.judgment?.units.find((entry) => entry.kind === kind && entry.unitId === unitId);
}

function checkBasisWords(text: PageText, establishedBy: JudgmentEstablishedBy | null): string {
  return establishedBy === null ? text.unstated : text.establishedBy[establishedBy];
}

/**
 * 表下的注记：一个锚点在当前结果上没有 Controller 的检查（依据不是 Controller 的哪一种），而更早一轮的结果上
 * 有过——判断函数把那次检查记作 `earlierCheck`，从不当作依据。
 */
function earlierCheckLines(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  const notes = (target.judgment?.units ?? []).filter(
    (unit) =>
      unit.kind === "anchor" && unit.earlierCheck !== null && !unit.basis.startsWith("controller-"),
  );
  const lines = notes.slice(0, limits.list).flatMap((unit) => {
    const earlier = unit.earlierCheck;
    if (earlier === null) return [];
    return [
      `- ${code(unit.unitId)}: ${text.earlierCheck(
        earlier.resultNumber,
        earlier.outcome,
        checkBasisWords(text, earlier.establishedBy),
      )}`,
    ];
  });
  return lines.length === 0 ? [] : [...lines, ""];
}

function anchorTable(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  if (target.anchors.length === 0) return [];
  if (target.anchors.every((anchor) => anchor.result === null)) {
    return [text.anchorsNotRecorded, ""];
  }
  return [
    text.anchorHeader,
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...target.anchors.slice(0, limits.list).map((anchor) => {
      const unit = unitOfTarget(target, "anchor", anchor.anchorId);
      return `| ${code(anchor.anchorId)} | ${demandArchivePageLine(anchor.claim, limits.cell)} | ${anchor.result?.status ?? "—"} | ${
        anchor.result === null ? "—" : demandArchivePageLine(anchor.result.observed, limits.cell)
      } | ${unit === undefined ? "—" : text.conclusion[unit.conclusion]} | ${
        unit === undefined ? "—" : text.basis[unit.basis]
      } | ${boundEvidenceCell(text, unit)} |`;
    }),
    "",
    ...earlierCheckLines(context, target),
  ];
}

/** 步骤一行：本次尝试记下的判定与观察，判断函数给的依据；沿用 approved 基线的步骤观察一格是"—"。 */
function stepRow(
  context: RenderContext,
  stepId: string,
  recorded: Readonly<{ readonly verdict: string; readonly observed: string }> | undefined,
  unit: Readonly<UnitJudgment> | undefined,
): string {
  const { text, limits } = context;
  const basis =
    unit === undefined
      ? "—"
      : `${text.basis[unit.basis]}${unit.carried === null ? "" : text.carriedFrom(unit.carried.attemptOrdinal)}`;
  return `| ${code(stepId)} | ${recorded?.verdict ?? "—"} | ${
    recorded === undefined ? "—" : demandArchivePageLine(recorded.observed, limits.cell)
  } | ${basis} |`;
}

function stepTable(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
  report: Readonly<DemandArchivePageReport>,
): readonly string[] {
  const { text, limits } = context;
  if (report.test === null) return [];
  const steps = report.test.steps;
  // 有判断时按合同的全部步骤列（沿用基线的步骤也在），没有时只列这份报告里的步骤。
  const units = (target.judgment?.units ?? []).filter((unit) => unit.kind === "step");
  const rows =
    units.length > 0
      ? units.map((unit) =>
          stepRow(
            context,
            unit.unitId,
            steps.find((step) => step.stepId === unit.unitId),
            unit,
          ),
        )
      : steps.map((step) => stepRow(context, step.stepId, step, undefined));
  return [
    `${text.testVerdict}: ${report.test.verdict}`,
    "",
    ...(rows.length === 0
      ? []
      : [text.stepHeader, "| --- | --- | --- | --- |", ...rows.slice(0, limits.list), ""]),
  ];
}

/** 报告里的验证行：当前结果的原样印，更早的几份标明第几份；不按"基线""之后"之类的字眼分组。 */
function verificationLines(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  if (target.verification.length === 0) return [];
  const current = target.verification.filter((entry) => entry.current);
  // 更早的几份从第一份起：返工通常只留着第一轮的基线运行。
  const earlier = target.verification
    .filter((entry) => !entry.current)
    .slice(0, limits.earlierVerification);
  const lines = [
    ...current.flatMap((entry) =>
      entry.lines
        .slice(0, limits.list)
        .map((line) => `- ${demandArchivePageLine(line, limits.paragraph)}`),
    ),
    ...earlier.flatMap((entry) =>
      entry.lines
        .slice(0, limits.list)
        .map(
          (line) =>
            `- ${text.resultNumber(entry.resultNumber)}: ${demandArchivePageLine(line, limits.paragraph)}`,
        ),
    ),
  ];
  if (lines.length === 0) return [text.verificationNone, ""];
  return [text.verificationLabel, "", ...lines, ""];
}

function checkLine(
  context: RenderContext,
  check: DemandArchivePageDecision["checks"][number],
): string {
  const { text, limits } = context;
  const parts = [
    check.outcome,
    ...(check.establishedBy === null ? [] : [text.establishedBy[check.establishedBy]]),
    ...(check.unitIds.length === 0 ? [] : [check.unitIds.map(code).join(text.idSeparator)]),
  ];
  return `   - ${text.check} (${parts.join(" · ")}): ${demandArchivePageLine(check.method, limits.cell)} → ${demandArchivePageLine(check.observation, limits.cell)}`;
}

function decisionLines(
  context: RenderContext,
  decision: Readonly<DemandArchivePageDecision>,
  index: number,
): readonly string[] {
  const { text, limits } = context;
  const under =
    decision.delegatedItems.length === 0
      ? ""
      : text.under(decision.delegatedItems.map(code).join(text.idSeparator));
  return [
    `${index + 1}. **${decision.decision}** · ${decision.decidedAt} — ${demandArchivePageLine(decision.rationale, limits.paragraph)}${under}`,
    ...decision.checks.slice(0, limits.list).map((check) => checkLine(context, check)),
    ...decision.blockingReasons
      .slice(0, limits.list)
      .map((reason) => `   - ${text.blocking}: ${demandArchivePageLine(reason, limits.cell)}`),
  ];
}

function verifiedTarget(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  const report = target.report;
  return [
    targetHeading(context, target),
    "",
    ...(report === null
      ? []
      : [
          `${text.reported}: ${report.outcome}`,
          "",
          ...anchorTable(context, target),
          ...stepTable(context, target, report),
          ...verificationLines(context, target),
        ]),
    ...(target.decisions.length === 0
      ? []
      : [
          `${text.decisions}:`,
          "",
          ...target.decisions
            .slice(-limits.list)
            .flatMap((decision, position) => decisionLines(context, decision, position)),
          "",
        ]),
  ];
}

function verifiedSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  return [
    `## ${text.verified}`,
    "",
    ...(facts.targets === null
      ? []
      : capped(facts.targets, limits.targets, text, (target) => verifiedTarget(context, target))),
    `- ${text.evidence}: ${facts.evidenceCount}`,
    `- ${facts.verify === null ? text.gatesUnknown : text.gates(facts.verify.gateCount, facts.verify.failedCount)}`,
    "",
  ];
}

/** 一份结果申报的任务包之外的指示：记录版本 1 的报告没有记录，明说未记录。 */
function outsideLines(
  context: RenderContext,
  label: string,
  outsideInstructions: DemandArchivePageReport["outsideInstructions"],
): readonly string[] {
  const { text, limits } = context;
  if (outsideInstructions === null) return [`- ${label}: ${text.outsideNotRecorded}`];
  return outsideInstructions
    .slice(0, limits.list)
    .map(
      (entry) =>
        `- ${label}: ${text.declared} (${entry.source}, ${entry.handling}) — ${demandArchivePageLine(entry.summary, limits.cell)}`,
    );
}

/**
 * "任务包之外的指示"（ADR-0030 决定 7 的"直接干预"一栏）：现在只有目标自己的申报；Wakeflow 自己的越级
 * 观察在 1.4 第 4 段加进这一栏。
 */
/** Wakeflow 自己的观察：只有条数与时刻。1.4 之前的结果没有观察，不出这一行。 */
function observedLines(
  context: RenderContext,
  label: string,
  observation: Readonly<TargetSessionPromptObservation> | null,
): readonly string[] {
  const { text } = context;
  if (observation === null) return [];
  if (observation.status === "unobserved") {
    return [`- ${label}: ${text.unobserved(observation.reason ?? "unobserved")}`];
  }
  const times =
    observation.outsideAt.length === 0
      ? ""
      : ` (${text.observedAt} ${observation.outsideAt.join(", ")})`;
  return [
    `- ${label}: ${text.observed(observation.outsidePrompts, observation.permitPrompts, observation.nudgePrompts)}${times}`,
  ];
}

function interventionsSection(
  context: RenderContext,
  facts: DemandArchivePageInput,
): readonly string[] {
  const { text, limits } = context;
  const lines =
    facts.targets === null
      ? [text.notRecorded]
      : capped(facts.targets, limits.targets, text, (target) => {
          const label = targetLabel(context, target.targetTaskId);
          // 返工之前的结果先列，各自带上是第几份；只有一份结果的目标照旧只写目标的序号。
          const earlier = target.earlierResults.slice(-limits.list);
          const first = target.earlierResults.length - earlier.length;
          const numbered = (position: number) => `${label} · ${text.resultNumber(position)}`;
          const current =
            target.earlierResults.length === 0 ? label : numbered(target.earlierResults.length + 1);
          return [
            ...earlier.flatMap((entry, position) => [
              ...outsideLines(context, numbered(first + position + 1), entry.outsideInstructions),
              ...observedLines(context, numbered(first + position + 1), entry.sessionPrompts),
            ]),
            ...(target.report === null
              ? []
              : outsideLines(context, current, target.report.outsideInstructions)),
            ...observedLines(context, current, target.sessionPrompts),
          ];
        });
  return [
    `## ${text.interventions}`,
    "",
    `> ${text.interventionsNote}`,
    "",
    ...(lines.length === 0 ? [text.interventionsNone] : lines),
    "",
  ];
}

// ---- 时间线 --------------------------------------------------------------------

/** 时间线里来自事件的词（处置、证据种类、结局、决定）：事件是宽松读出的，同样转义、有界。 */
const TIMELINE_WORD_MAXIMUM = 64;

function timelineWord(value: string): string {
  return demandArchivePageLine(value, TIMELINE_WORD_MAXIMUM);
}

function stepWords(text: PageText, step: DemandArchiveTimelineStep): string {
  switch (step.kind) {
    case "planned":
      return text.planned;
    case "delivery-prepared":
      return text.deliveryPrepared;
    case "delivery-outcome":
      return step.disposition === "accepted"
        ? text.landed(timelineWord(step.evidence))
        : text.deliveryOutcome(timelineWord(step.disposition), timelineWord(step.evidence));
    case "delivery-rearmed":
      return text.rearmed;
    case "result-imported":
      return text.imported(step.resultNumber, timelineWord(step.outcome));
    case "decided":
      return text.decided(timelineWord(step.decision));
    case "escalated":
      return text.escalated;
    case "answer-recorded":
      return text.answerRecorded;
  }
}

function timelineLines(
  context: RenderContext,
  timeline: Readonly<DemandArchiveTargetTimeline>,
): readonly string[] {
  const { text, limits } = context;
  const durations = [
    timeline.deliveryToResultSeconds === null
      ? null
      : text.deliveryToResult(text.duration(timeline.deliveryToResultSeconds)),
    timeline.resultToDecisionSeconds === null
      ? null
      : text.resultToDecision(text.duration(timeline.resultToDecisionSeconds)),
  ].filter((part): part is string => part !== null);
  return [
    `### ${targetLabel(context, timeline.targetTaskId)}`,
    "",
    ...capped(timeline.rows, limits.timeline, text, (row) => [
      `- ${timelineWord(row.at)} · ${stepWords(text, row.step)}`,
    ]),
    "",
    ...(durations.length === 0 ? [] : [durations.join(" · "), ""]),
  ];
}

function timelineSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  const lines = capped(facts.timeline, limits.targets, text, (timeline) =>
    timelineLines(context, timeline),
  );
  return [
    `## ${text.timeline}`,
    "",
    `> ${text.timelineNote}`,
    "",
    ...(lines.length === 0 ? [text.timelineNone, ""] : lines),
  ];
}

// ---- 还剩什么 ------------------------------------------------------------------

/** 最后一个决定之前的几轮记下的剩余风险：标明是第几个决定，可能已经解决。 */
function earlierResidualLines(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
  label: string,
): readonly string[] {
  const { text, limits } = context;
  const total = target.decisions.length;
  return target.decisions
    .slice(0, -1)
    .flatMap((decision, index) =>
      decision.residualRisks.map(
        (risk) =>
          `- ${label}: ${text.earlierResidual(index + 1, total)} — ${demandArchivePageLine(risk, limits.cell)}`,
      ),
    )
    .slice(0, limits.list);
}

function remainsOfTarget(
  context: RenderContext,
  target: Readonly<DemandArchivePageTarget>,
): readonly string[] {
  const { text, limits } = context;
  const label = targetLabel(context, target.targetTaskId);
  const last = target.decisions.at(-1);
  const report = target.report;
  // R3：任务包要求留着不提交的改动不是矛盾，在这里说一句它只在工作树里。
  const leftAsAsked =
    target.accepted && target.judgment?.leftUncommitted === true && !target.judgment.commitExpected;
  return [
    ...(target.accepted ? [] : [`- ${label}: ${text.notAccepted} (${target.phase})`]),
    ...(last?.residualRisks ?? [])
      .slice(0, limits.list)
      .map((risk) => `- ${label}: ${text.residual} — ${demandArchivePageLine(risk, limits.cell)}`),
    ...earlierResidualLines(context, target, label),
    ...(report?.risks ?? [])
      .slice(0, limits.list)
      .map((risk) => `- ${label}: ${text.risk} — ${demandArchivePageLine(risk, limits.cell)}`),
    ...(leftAsAsked ? [`- ${label}: ${text.leftUncommittedAsAsked}`] : []),
    ...(target.accepted && report !== null && report.branch !== null
      ? [`- ${label}: ${text.branchLeft(report.branch.replace(/`/gu, "'"))}`]
      : []),
  ];
}

function remainsSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text, limits } = context;
  const lines = [
    ...(facts.targets === null
      ? [`- ${text.unreadable}`]
      : capped(facts.targets, limits.targets, text, (target) => remainsOfTarget(context, target))),
    ...facts.pending
      .slice(0, limits.list)
      .map(
        (target) =>
          `- ${targetLabel(context, target.targetTaskId)} (${target.workType}): ${text.noResult} (${target.phase})`,
      ),
  ];
  return [`## ${text.remains}`, "", ...(lines.length === 0 ? [text.nothingLeft] : lines), ""];
}

function measuresSection(context: RenderContext, facts: DemandArchivePageInput): readonly string[] {
  const { text } = context;
  const measures = facts.measures;
  if (measures === null) return [`## ${text.measures}`, "", text.measuresUnreadable, ""];
  const review = measures.reviewSeconds;
  return [
    `## ${text.measures}`,
    "",
    `- ${text.steps(measures.eventCommits, measures.resultImports)}`,
    `- ${text.authored(measures.authoredBytes.total, measures.targets, measures.authoredBytes.perTarget)}`,
    `- ${review.median === null ? text.reviewNone : text.review(review.median, review.values.slice(0, 16).join(", "))}`,
    "",
  ];
}

/** 页面的标记：渲染器版本、语言与归档清单的摘要；三者都没变就不必重新渲染。 */
export function demandArchivePageMarker(
  language: DemandArchivePageLanguage,
  manifestDigest: Sha256Digest,
): string {
  return `<!-- wakeflow:demand-archive-page:v${DEMAND_ARCHIVE_PAGE_VERSION}:${language}:${manifestDigest} -->`;
}

/** 渲染一个已归档 Demand 的页面；页面与它的归档修订目录同处 `archives/<demandId>/`。 */
export function renderDemandArchivePage(
  facts: DemandArchivePageInput,
  language: DemandArchivePageLanguage,
  limits: Readonly<DemandArchivePageLimits> = DEMAND_ARCHIVE_PAGE_FULL_LIMITS,
): string {
  const text = TEXT[language];
  const context: RenderContext = {
    text,
    limits,
    language,
    // 只有一份编号：判断给出的（规划的先后，`demandJudgmentRecordsOf`）。评审历史读不出时没有判断，目标写标识。
    ordinals: new Map(
      (facts.judgment?.targets ?? []).flatMap((target) =>
        target.ordinal === null ? [] : [[target.targetTaskId, target.ordinal] as const],
      ),
    ),
  };
  const title =
    facts.identity.title === ""
      ? text.untitled
      : demandArchivePageLine(facts.identity.title, limits.cell);
  const type = facts.identity.demandType === null ? "" : ` (${facts.identity.demandType})`;
  return `${[
    `# ${text.title}: ${title}`,
    "",
    // 评审历史读不出的一页不带当前页的标记（1.4.12 E2a，L10 C2）：下一次刷新照样重渲染，读得出时就补全。
    ...(facts.targets === null
      ? []
      : [demandArchivePageMarker(language, facts.manifestDigest), ""]),
    `> ${text.notice(facts.revision)}`,
    "",
    `- Demand: ${code(facts.demandId)}${type}`,
    `- ${text.outcome}: ${facts.outcome} · ${text.archived} ${facts.archivedAt}`,
    ...(facts.identity.requirementId === null
      ? []
      : [
          `- ${text.requirement}: [${code(facts.identity.requirementId)}](../../requirements/${facts.identity.requirementId}/)`,
        ]),
    `- [${text.history}](../../history.md)`,
    "",
    ...attentionSection(context, facts),
    ...askedSection(context, facts),
    ...criteriaSection(context, facts),
    ...questionsSection(context, facts),
    ...changedSection(context, facts),
    ...verifiedSection(context, facts),
    ...interventionsSection(context, facts),
    ...timelineSection(context, facts),
    ...remainsSection(context, facts),
    ...measuresSection(context, facts),
  ]
    .join("\n")
    .trimEnd()}\n`;
}

class OutsideInstructionShapeError extends Error {}

/** 一份结果里申报的任务包之外的指示；没有这一项（记录版本 1）或形状不对都当作没有记录。 */
function outsideInstructionsOrNull(
  value: unknown,
): readonly Readonly<TargetResultOutsideInstruction>[] | null {
  if (value === undefined) return null;
  try {
    return parseTargetResultOutsideInstructions(value, "$", {
      record: (entry) => {
        if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
          throw new OutsideInstructionShapeError();
        }
        return entry as Readonly<Record<string, unknown>>;
      },
      text: (entry) => {
        if (typeof entry !== "string") throw new OutsideInstructionShapeError();
        return entry;
      },
      fail: () => {
        throw new OutsideInstructionShapeError();
      },
    });
  } catch (error: unknown) {
    if (error instanceof OutsideInstructionShapeError) return null;
    throw error;
  }
}

/**
 * 归档事件里每一份导入过的结果各自申报了什么，按事件先后。页面用它把返工之前那几次的申报也列出来；
 * 读的是事件原文，认不出的那一条跳过——页面是投影，不为一条旁证失败。
 */
export function demandArchiveResultAccountsOf(
  events: readonly Readonly<{
    readonly eventType: string;
    readonly data: Readonly<Record<string, unknown>>;
  }>[],
): readonly Readonly<DemandArchiveResultAccount>[] {
  const accounts: Readonly<DemandArchiveResultAccount>[] = [];
  for (const event of events) {
    if (event.eventType !== "result.target-result-recorded") continue;
    const result = event.data.result;
    if (typeof result !== "object" || result === null) continue;
    const { targetTaskId, targetResultId, report } = result as {
      readonly targetTaskId?: unknown;
      readonly targetResultId?: unknown;
      readonly report?: unknown;
    };
    if (typeof targetTaskId !== "string" || typeof targetResultId !== "string") continue;
    accounts.push(
      Object.freeze({
        targetTaskId,
        targetResultId,
        outsideInstructions:
          typeof report === "object" && report !== null
            ? outsideInstructionsOrNull(
                (report as { readonly outsideInstructions?: unknown }).outsideInstructions,
              )
            : null,
      }),
    );
  }
  return Object.freeze(accounts);
}

/**
 * 归档事件里各份结果的越级观察，按结果标识取。形状不对的那一条当作没有——页面是投影，不为一条旁证失败。
 */
export function demandArchiveSessionPromptsOf(
  events: readonly Readonly<{
    readonly eventType: string;
    readonly data: Readonly<Record<string, unknown>>;
  }>[],
): ReadonlyMap<string, Readonly<TargetSessionPromptObservation>> {
  const observations = new Map<string, Readonly<TargetSessionPromptObservation>>();
  for (const event of events) {
    if (event.eventType !== "result.target-result-recorded") continue;
    const result = event.data.result;
    const resultId =
      typeof result === "object" && result !== null
        ? (result as { readonly targetResultId?: unknown }).targetResultId
        : undefined;
    if (typeof resultId !== "string" || event.data.sessionPrompts === undefined) continue;
    try {
      observations.set(resultId, parseTargetSessionPromptObservation(event.data.sessionPrompts));
    } catch (error: unknown) {
      if (!(error instanceof ModuleError)) throw error;
    }
  }
  return observations;
}
