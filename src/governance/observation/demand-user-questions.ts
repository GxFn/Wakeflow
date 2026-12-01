import type { ControllerReviewWaitingOn } from "../review/controller-review-decision-contract.js";
import type { JudgmentDecisionRecord } from "./demand-judgment.js";

/**
 * Wakeflow Governance / Observation：问过使用者的事（1.4.8 设计第 1 节第 4 条、第 5 节）。
 *
 * 问使用者有两条路：上报（`lifecycle.demand-escalated`，回答是 `lifecycle.decision-recorded`）与搁置等回答（`blocked`
 * 决定的 `waitingOn.party: "user"`，回答由恢复它的那份决定的 `resumption.basis.userAnswer` 带回）。两条路的问题、
 * 回答与时刻在这里排成一份：上报的等待是"记下问题到记下回答"，两个时刻都是 Wakeflow 的时钟；搁置的等待是"搁置到
 * 恢复"，只是上界——问得可能更晚、答得可能更早。归档页列全部（`demandUserQuestionsOf`），进度索引只列此刻还搁置着
 * 等使用者回答的问题（`openUserQuestionsOf`，读的是评审快照里已有的最后一个决定，不读盘）。纯函数。
 */

export interface DemandUserQuestionAnswer {
  readonly answeredAt: string;
  readonly text: string;
  /** 上报的回答选的那个选项；没有选或是搁置的回答为 null。 */
  readonly chosenOption: string | null;
}

export interface DemandUserQuestion {
  readonly path: "escalation" | "park";
  /** 问题属于哪个目标；认不出时为 null。 */
  readonly targetTaskId: string | null;
  /** 上报：记下上报的时刻；搁置：搁置决定的时刻。 */
  readonly askedAt: string;
  /** 上报的 issue 或搁置的问题原文；带回了回答而搁置时没有记下问题为 null。 */
  readonly question: string | null;
  /** 上报给出的选项与影响；搁置为空。 */
  readonly options: readonly Readonly<{ readonly option: string; readonly impact: string }>[];
  /** 上报的建议；搁置为 null。 */
  readonly recommendation: string | null;
  readonly answer: Readonly<DemandUserQuestionAnswer> | null;
  /** 搁置之后被另一份决定接着，却没有带回回答：那份决定是什么、什么时刻。 */
  readonly followedWithoutAnswer: Readonly<{
    readonly decision: string;
    readonly at: string;
  }> | null;
}

export interface DemandUserQuestions {
  /** 按问的时刻，同一时刻上报在前。 */
  readonly questions: readonly Readonly<DemandUserQuestion>[];
  /** 写于 1.4.8 之前的搁置决定：没有记录在等谁。 */
  readonly blockedBeforeJudgmentFacts: number;
}

/**
 * 读的输入只写出用到的成员：审计出的历史（`AuditedDemandTargetResultHistory`）、判断的记录与评审快照都按结构满足它们。
 */
interface QuestionHistory {
  readonly escalations: readonly Readonly<{
    readonly sourceEvent: Readonly<{ readonly eventId: string }>;
    readonly escalation: Readonly<{
      readonly issue: string;
      readonly options: readonly Readonly<{ readonly option: string; readonly impact: string }>[];
      readonly recommendation: string;
      readonly source: Readonly<{ readonly targetTaskId: string }>;
    }>;
    readonly recordedAt: string;
  }>[];
  readonly decisionRecords: readonly Readonly<{
    readonly decision: Readonly<{
      readonly escalationEventId: string;
      readonly text: string;
      readonly chosenOption: string | null;
    }>;
    readonly recordedAt: string;
  }>[];
}

interface QuestionRecords {
  readonly targets: readonly Readonly<{
    readonly targetTaskId: string;
    readonly decisions: readonly Readonly<JudgmentDecisionRecord>[];
  }>[];
}

interface QuestionSnapshot {
  readonly targets: readonly Readonly<{
    readonly status: string;
    readonly phase?: string;
    readonly reviewDecision?: Readonly<{ readonly waitingOn?: ControllerReviewWaitingOn }>;
  }>[];
}

function escalationQuestions(
  history: Readonly<QuestionHistory>,
): readonly Readonly<DemandUserQuestion>[] {
  return history.escalations.map((source) => {
    const answer = history.decisionRecords.find(
      (record) => record.decision.escalationEventId === source.sourceEvent.eventId,
    );
    const escalation = source.escalation;
    return Object.freeze({
      path: "escalation" as const,
      targetTaskId: escalation.source.targetTaskId,
      askedAt: source.recordedAt,
      question: escalation.issue,
      options: Object.freeze(
        escalation.options.map((entry) =>
          Object.freeze({ option: entry.option, impact: entry.impact }),
        ),
      ),
      recommendation: escalation.recommendation,
      answer:
        answer === undefined
          ? null
          : Object.freeze({
              answeredAt: answer.recordedAt,
              text: answer.decision.text,
              chosenOption: answer.decision.chosenOption,
            }),
      followedWithoutAnswer: null,
    });
  });
}

function waitsOnUser(decision: Readonly<JudgmentDecisionRecord>): boolean {
  return decision.decision === "blocked" && decision.waitingOn?.party === "user";
}

function userAnswerOf(decision: Readonly<JudgmentDecisionRecord>): string | null {
  const resumption = decision.resumption;
  return resumption?.kind === "condition-cleared" ? resumption.userAnswer : null;
}

/** 一份搁置等使用者的决定，与恢复它的那份决定（没有为 null）。 */
function parkQuestion(
  targetTaskId: string,
  parked: Readonly<JudgmentDecisionRecord>,
  following: Readonly<JudgmentDecisionRecord> | null,
): Readonly<DemandUserQuestion> {
  const answer = following === null ? null : userAnswerOf(following);
  return Object.freeze({
    path: "park" as const,
    targetTaskId,
    askedAt: parked.decidedAt,
    question: parked.waitingOn?.party === "user" ? parked.waitingOn.question : null,
    options: Object.freeze([]),
    recommendation: null,
    answer:
      following === null || answer === null
        ? null
        : Object.freeze({ answeredAt: following.decidedAt, text: answer, chosenOption: null }),
    followedWithoutAnswer:
      following === null || answer !== null
        ? null
        : Object.freeze({ decision: following.decision, at: following.decidedAt }),
  });
}

/**
 * 一个目标的搁置问题：每份等使用者的搁置决定一条；一份带回了回答、而它恢复的决定没有记下在等使用者的决定，
 * 也是一条（问题没有记录）。
 */
function parkQuestionsOf(
  targetTaskId: string,
  decisions: readonly Readonly<JudgmentDecisionRecord>[],
): readonly Readonly<DemandUserQuestion>[] {
  const byId = new Map(decisions.map((entry) => [entry.targetReviewDecisionId, entry]));
  const followingOf = (decisionId: string) =>
    decisions.find((entry) => entry.resumption?.previousDecisionId === decisionId) ?? null;
  return decisions.flatMap((decision) => {
    if (waitsOnUser(decision)) {
      return [parkQuestion(targetTaskId, decision, followingOf(decision.targetReviewDecisionId))];
    }
    const resumption = decision.resumption;
    if (resumption === null || userAnswerOf(decision) === null) return [];
    const previous = byId.get(resumption.previousDecisionId);
    if (previous !== undefined && waitsOnUser(previous)) return [];
    // 回答带回来了，问题却没有记下（被恢复的决定写于 1.4.8 之前，或没写在等使用者）。
    return [parkQuestion(targetTaskId, previous ?? decision, decision)];
  });
}

function byAskedAt(
  left: Readonly<DemandUserQuestion>,
  right: Readonly<DemandUserQuestion>,
): number {
  return left.askedAt < right.askedAt ? -1 : left.askedAt > right.askedAt ? 1 : 0;
}

/** 一条 Demand 问过使用者的全部问题，两条路排在一起，连同回答与时刻。 */
export function demandUserQuestionsOf(
  history: Readonly<QuestionHistory>,
  records: Readonly<QuestionRecords>,
): Readonly<DemandUserQuestions> {
  const parks = records.targets.flatMap((target) =>
    parkQuestionsOf(target.targetTaskId, target.decisions),
  );
  return Object.freeze({
    // 稳定排序：上报在前，同一时刻保持各自的先后。
    questions: Object.freeze([...escalationQuestions(history), ...parks].sort(byAskedAt)),
    blockedBeforeJudgmentFacts: records.targets
      .flatMap((target) => target.decisions)
      .filter((decision) => decision.decision === "blocked" && !decision.knowsJudgmentFacts).length,
  });
}

const PARKED_PHASES: ReadonlySet<string> = new Set(["review-blocked", "test-review-blocked"]);

/** 此刻还搁置着等使用者回答的问题，按评审快照里目标的次序。 */
export function openUserQuestionsOf(snapshot: Readonly<QuestionSnapshot>): readonly string[] {
  return Object.freeze(
    snapshot.targets.flatMap((target) => {
      if (target.status !== "review-decided" || !PARKED_PHASES.has(target.phase ?? "")) return [];
      const waitingOn = target.reviewDecision?.waitingOn;
      return waitingOn?.party === "user" ? [waitingOn.question] : [];
    }),
  );
}
