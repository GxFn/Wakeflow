import type { WakeflowDurableId } from "../../contracts/identity/wakeflow-durable-id.js";
import type { TestFailureClassification } from "../../contracts/vocabulary/test-step-vocabulary.js";
import {
  TEST_CONTRACT_KEEP_OPTION,
  TEST_CONTRACT_REPLACEMENT_OPTION,
} from "../../contracts/vocabulary/wakeflow-target-phases.js";
import type { Sha256Digest } from "../../foundation/crypto/sha256.js";
import type { Fail } from "../../foundation/error/module-error.js";
import { isCanonicalHumanText } from "../../foundation/text/canonical-text.js";
import { parseUtcInstant, type UtcInstant } from "../../foundation/time/utc-instant.js";
import type { DemandEventStreamRevision } from "../../contracts/identity/demand-event-stream-position.js";
import type { TargetResultOutcome } from "../result/target-result-report-contract.js";

/**
 * 两类Controller Review Decision共享的最小、无I/O审查词汇（ADR-0012 D4、D5）。
 *
 * escalate 携带给用户的问题、需求引用、证据、备选方案与建议；blocked 或 escalated 之后
 * 的新决定携带 resumption；callbackLanding 与 targetCompletion 由 Wakeflow 从 hook
 * 记录派生后写进决定，Controller 不撰写。
 *
 * 1.4.8 的判断事实（检查核的是哪几条、怎么得出的，搁置在等谁，使用者答了什么）都是可选成员，规则只有
 * 一条：没写就是缺席，解析出的值里没有这个键，从不归一成 `null`。存量决定的摘要、评审单元摘要与快照摘要
 * 因此一个字节都不变（§13.121 D7 把 `anchorEvidence` 归一成 `null`，挪动过评审单元摘要，这里不重复）。
 */

export type ControllerIndependentCheckOutcome = "passed" | "failed" | "inconclusive";

/**
 * 一条独立检查是怎么得出的：`own-run` 是 Controller 自己跑了命令，`reported-runs` 是依据报告里点名的
 * 前后两次运行，`reading` 是读了改动或证据。测试结果的报告没有前后两次运行，所以测试检查只有两个取值。
 */
export type ControllerImplementationCheckEstablishedBy = "own-run" | "reported-runs" | "reading";
export type ControllerTestCheckEstablishedBy = Exclude<
  ControllerImplementationCheckEstablishedBy,
  "reported-runs"
>;

export interface ControllerIndependentReviewCheck {
  readonly checkId: string;
  readonly method: string;
  readonly outcome: ControllerIndependentCheckOutcome;
  readonly observation: string;
}

/** 实现评审的检查：可以点名它核的是任务包里的哪几个验收锚点；不写表示它不属于任何一条。 */
export interface ControllerImplementationReviewCheck extends ControllerIndependentReviewCheck {
  readonly anchorIds?: readonly [string, ...string[]];
  readonly establishedBy?: ControllerImplementationCheckEstablishedBy;
}

/** 测试评审的检查：测试任务包没有验收锚点，它的单位是合同步骤 `ts-N`。 */
export interface ControllerTestReviewCheck extends ControllerIndependentReviewCheck {
  readonly stepIds?: readonly [string, ...string[]];
  readonly establishedBy?: ControllerTestCheckEstablishedBy;
}

/**
 * blocked 决定在等谁：等使用者时带问题的原文，等别的条件（环境、兄弟目标的产出）时只有 `party`。
 * 不写表示没有记录——读的一方因此分得清"明确不是等使用者"与"没说"。
 */
export type ControllerReviewWaitingOn =
  | Readonly<{ readonly party: "user"; readonly question: string }>
  | Readonly<{ readonly party: "condition" }>;

/** Decision绑定的精确Review Snapshot与TargetResult并发基线。 */
export interface ControllerReviewedTargetResult {
  readonly snapshotDigest: Sha256Digest;
  readonly reviewUnitDigest: Sha256Digest;
  readonly stateDigest: Sha256Digest;
  readonly streamRevision: DemandEventStreamRevision;
  readonly taskPackageId: WakeflowDurableId<"task-package">;
  readonly taskPackageDigest: Sha256Digest;
  readonly targetResultId: WakeflowDurableId<"target-result">;
  readonly targetResultDigest: Sha256Digest;
  readonly targetResultOutcome: TargetResultOutcome;
  readonly targetResultReportedAt: UtcInstant;
}

export type ControllerReviewEscalationEvidenceKind =
  | "target-result"
  | "review-decision"
  | "managed-evidence"
  | "host-effect";

export interface ControllerReviewEscalationOption {
  readonly option: string;
  readonly impact: string;
}

/** 升级给用户的内容；渲染与回答由 demand 切片承担（`lifecycle.demand-escalated`）。 */
export interface ControllerReviewEscalation {
  readonly issue: string;
  readonly requirementRefs: readonly Readonly<{
    readonly recordDigest: Sha256Digest;
    readonly sectionAnchor: string;
  }>[];
  readonly evidence: readonly Readonly<{
    readonly kind: ControllerReviewEscalationEvidenceKind;
    readonly id: string;
    readonly digest: Sha256Digest;
  }>[];
  readonly options: readonly [
    Readonly<ControllerReviewEscalationOption>,
    ...Readonly<ControllerReviewEscalationOption>[],
  ];
  readonly recommendation: string;
}

export type ControllerReviewResumptionBasis =
  | Readonly<{
      readonly kind: "condition-cleared";
      /** 使用者就被搁置的那个问题给出的回答，只摘决定本身的一两句（ADR-0020 决定 4 的补记）。 */
      readonly userAnswer?: string;
    }>
  | Readonly<{
      readonly kind: "decision-recorded";
      readonly escalationEventId: WakeflowDurableId<"demand-event">;
    }>;

/** blocked 或 escalated 之后在同一结果上再次决定的依据。 */
export interface ControllerReviewResumption {
  readonly previousDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly basis: ControllerReviewResumptionBasis;
  readonly summary: string;
}

export interface ControllerReviewCallbackLanding {
  readonly recordId: string;
  readonly landedAt: UtcInstant;
}

/** 目标会话在结果之后的一轮结束，或会话自己的结束（`session-end`，1.4.12 E1c）。 */
export type ControllerReviewTargetCompletionEvent = "stop" | "turn-complete" | "session-end";

export interface ControllerReviewTargetCompletion {
  readonly recordId: string;
  readonly event: ControllerReviewTargetCompletionEvent;
  readonly observedAt: UtcInstant;
}

export interface ControllerTestReviewRemediationTarget {
  readonly targetTaskId: WakeflowDurableId<"target-task">;
  readonly failedStepIds: readonly [string, ...string[]];
  readonly correctionObjective: string;
}

export interface ControllerTestReviewRemediation {
  readonly affectedTargets: readonly [
    Readonly<ControllerTestReviewRemediationTarget>,
    ...Readonly<ControllerTestReviewRemediationTarget>[],
  ];
  readonly authorizationRationale: string;
}

/**
 * 测试 escalate 的三条路：产品缺陷走授权返工，需要决策的走用户；合同里点名的步骤本身错了（1.4.11 B4）也走用户，
 * 选项是 Wakeflow 填的两个记号（换合同、照旧），`stepIds` 是点名的步骤。
 */
export type ControllerTestReviewEscalation =
  | Readonly<{
      readonly classification: Extract<TestFailureClassification, "product-defect">;
      readonly remediation: Readonly<ControllerTestReviewRemediation>;
    }>
  | Readonly<{
      readonly classification: Extract<TestFailureClassification, "needs-decision">;
      readonly userDecision: Readonly<ControllerReviewEscalation>;
    }>
  | Readonly<{
      readonly classification: Extract<TestFailureClassification, "harness-defect">;
      readonly stepIds: readonly [string, ...string[]];
      readonly userDecision: Readonly<ControllerReviewEscalation>;
    }>;

/**
 * 共享词汇里的文本规则由调用它的决定记录用自己的 `fail` 抛出，所以坏了的升级或续接是那份记录自己的错误；
 * 时刻的解析错误带着传下去的位置原样上抛。
 */
type ReviewTextFail = Fail<"text">;

/**
 * 升级、续接与修复的输入形状。标识与摘要带品牌：值来自决定请求或决定记录的 Schema 运行（两边的生成
 * 类型都带品牌），这里不再解析。
 */
export interface ControllerReviewEscalationWire {
  readonly issue: string;
  readonly requirementRefs: readonly {
    readonly recordDigest: Sha256Digest;
    readonly sectionAnchor: string;
  }[];
  readonly evidence: readonly {
    readonly kind: ControllerReviewEscalationEvidenceKind;
    readonly id: string;
    readonly digest: Sha256Digest;
  }[];
  /**
   * 测试决定请求里可以不带（1.4.11 B4：`harness-defect` 的两个选项由 Wakeflow 填）；记录与实现决定请求里
   * 必带，缺了由归一拒绝。
   */
  readonly options?: readonly { readonly option: string; readonly impact: string }[];
  readonly recommendation: string;
}

export interface ControllerReviewResumptionWire {
  readonly previousDecisionId: WakeflowDurableId<"target-review-decision">;
  readonly basis:
    | { readonly kind: "condition-cleared"; readonly userAnswer?: string }
    | {
        readonly kind: "decision-recorded";
        readonly escalationEventId: WakeflowDurableId<"demand-event">;
      };
  readonly summary: string;
}

/**
 * 请求与记录带来的 `waitingOn`。请求 Schema 是平的（问题可选），记录 Schema 按 `party` 分两支；"等使用者
 * 必带问题、等条件不带问题"由 `normalizeControllerReviewWaitingOn` 统一把关，所以两边交进来的是同一种形状。
 */
export interface ControllerReviewWaitingOnWire {
  readonly party: "user" | "condition";
  readonly question?: string;
}

export interface ControllerTestReviewRemediationWire {
  readonly affectedTargets: readonly {
    readonly targetTaskId: WakeflowDurableId<"target-task">;
    readonly failedStepIds: readonly string[];
    readonly correctionObjective: string;
  }[];
  readonly authorizationRationale: string;
}

/** 生成类型不是判别联合：分类之外的三段都可选，由本模块按分类要求其中该有的。 */
export interface ControllerTestReviewEscalationWire {
  readonly classification: "product-defect" | "needs-decision" | "harness-defect";
  readonly remediation?: ControllerTestReviewRemediationWire;
  readonly userDecision?: ControllerReviewEscalationWire;
  readonly stepIds?: readonly string[];
}

/** 使用者回答的上限：与升级备选、`chosenOption` 同一个数；整段贴进来的消息放不下。 */
const USER_ANSWER_MAXIMUM = 1024;

/** 上限按 UTF-16 码元计（`value.length`），不是码点；照原样保留。 */
function reviewText(value: string, path: string, fail: ReviewTextFail, maximum = 8192): string {
  if (value.length > maximum || !isCanonicalHumanText(value)) fail("text", path);
  return value;
}

/** 把 Schema 已校验的升级内容冻结为领域值；备选方案至少一个（Schema 上限 4）。 */
export function normalizeControllerReviewEscalation(
  wire: Readonly<ControllerReviewEscalationWire>,
  path: string,
  fail: ReviewTextFail,
): Readonly<ControllerReviewEscalation> {
  if (wire.options === undefined) fail("text", `${path}/options`);
  const options = wire.options.map((option, index) =>
    Object.freeze({
      option: reviewText(option.option, `${path}/options/${index}/option`, fail, 1024),
      impact: reviewText(option.impact, `${path}/options/${index}/impact`, fail, 2048),
    }),
  );
  const [first, ...rest] = options;
  if (first === undefined) fail("text", `${path}/options`);
  const admittedOptions: readonly [
    Readonly<ControllerReviewEscalationOption>,
    ...Readonly<ControllerReviewEscalationOption>[],
  ] = Object.freeze([first, ...rest]);
  return Object.freeze({
    issue: reviewText(wire.issue, `${path}/issue`, fail),
    requirementRefs: Object.freeze(
      wire.requirementRefs.map((reference) =>
        Object.freeze({
          recordDigest: reference.recordDigest,
          sectionAnchor: reference.sectionAnchor,
        }),
      ),
    ),
    evidence: Object.freeze(
      wire.evidence.map((entry) =>
        Object.freeze({ kind: entry.kind, id: entry.id, digest: entry.digest }),
      ),
    ),
    options: admittedOptions,
    recommendation: reviewText(wire.recommendation, `${path}/recommendation`, fail, 4096),
  });
}

export function normalizeControllerReviewResumption(
  wire: Readonly<ControllerReviewResumptionWire>,
  path: string,
  fail: ReviewTextFail,
): Readonly<ControllerReviewResumption> {
  return Object.freeze({
    previousDecisionId: wire.previousDecisionId,
    basis:
      wire.basis.kind === "condition-cleared"
        ? Object.freeze({
            kind: "condition-cleared" as const,
            // 没写就是缺席：不带回答的续接与 1.4.8 之前的记录是同一个值。
            ...(wire.basis.userAnswer === undefined
              ? {}
              : {
                  userAnswer: reviewText(
                    wire.basis.userAnswer,
                    `${path}/basis/userAnswer`,
                    fail,
                    USER_ANSWER_MAXIMUM,
                  ),
                }),
          })
        : Object.freeze({
            kind: "decision-recorded" as const,
            escalationEventId: wire.basis.escalationEventId,
          }),
    summary: reviewText(wire.summary, `${path}/summary`, fail),
  });
}

/**
 * 把 `waitingOn` 冻结为领域值：等使用者必须带问题，等条件不能带问题。位置指到 `question`，因为要改的
 * 就是它。
 */
export function normalizeControllerReviewWaitingOn(
  wire: Readonly<ControllerReviewWaitingOnWire>,
  path: string,
  fail: ReviewTextFail,
): Readonly<ControllerReviewWaitingOn> {
  if (wire.party === "user") {
    if (wire.question === undefined) fail("text", `${path}/question`);
    return Object.freeze({
      party: "user" as const,
      question: reviewText(wire.question, `${path}/question`, fail),
    });
  }
  if (wire.question !== undefined) fail("text", `${path}/question`);
  return Object.freeze({ party: "condition" as const });
}

export function normalizeControllerReviewCallbackLanding(
  wire: Readonly<{ readonly recordId: string; readonly landedAt: string }> | null,
  path: string,
): Readonly<ControllerReviewCallbackLanding> | null {
  if (wire === null) return null;
  return Object.freeze({
    recordId: wire.recordId,
    landedAt: parseUtcInstant(wire.landedAt, `${path}/landedAt`),
  });
}

export function normalizeControllerReviewTargetCompletion(
  wire: Readonly<{
    readonly recordId: string;
    readonly event: ControllerReviewTargetCompletionEvent;
    readonly observedAt: string;
  }> | null,
  path: string,
): Readonly<ControllerReviewTargetCompletion> | null {
  if (wire === null) return null;
  return Object.freeze({
    recordId: wire.recordId,
    event: wire.event,
    observedAt: parseUtcInstant(wire.observedAt, `${path}/observedAt`),
  });
}

/** 合同替换的两个选项必须恰是 Wakeflow 的两个记号，按"换、照旧"的次序；影响说明是自由文本。 */
function assertTestContractOptions(
  userDecision: Readonly<ControllerReviewEscalation>,
  path: string,
  fail: ReviewTextFail,
): void {
  const [replace, keep, ...rest] = userDecision.options;
  if (
    replace?.option !== TEST_CONTRACT_REPLACEMENT_OPTION ||
    keep?.option !== TEST_CONTRACT_KEEP_OPTION ||
    rest.length !== 0
  ) {
    fail("text", `${path}/userDecision/options`);
  }
}

/** `harness-defect` 点名的步骤：非空、不重复（是不是这份结果里能点名的步骤由切片核对）。 */
function namedStepIds(
  values: readonly string[] | undefined,
  path: string,
  fail: ReviewTextFail,
): readonly [string, ...string[]] {
  const [first, ...rest] = values ?? [];
  if (first === undefined || new Set(values).size !== rest.length + 1) {
    fail("text", `${path}/stepIds`);
  }
  return Object.freeze([first, ...rest]);
}

export function normalizeControllerTestReviewEscalation(
  wire: Readonly<ControllerTestReviewEscalationWire>,
  path: string,
  fail: ReviewTextFail,
): Readonly<ControllerTestReviewEscalation> {
  if (wire.classification === "needs-decision" || wire.classification === "harness-defect") {
    if (wire.userDecision === undefined || wire.remediation !== undefined) {
      fail("text", `${path}/userDecision`);
    }
    const userDecision = normalizeControllerReviewEscalation(
      wire.userDecision,
      `${path}/userDecision`,
      fail,
    );
    if (wire.classification === "needs-decision") {
      if (wire.stepIds !== undefined) fail("text", `${path}/stepIds`);
      return Object.freeze({ classification: "needs-decision" as const, userDecision });
    }
    const stepIds = namedStepIds(wire.stepIds, path, fail);
    assertTestContractOptions(userDecision, path, fail);
    return Object.freeze({ classification: "harness-defect" as const, stepIds, userDecision });
  }
  const remediation = wire.remediation;
  if (remediation === undefined || wire.userDecision !== undefined || wire.stepIds !== undefined) {
    fail("text", `${path}/remediation`);
  }
  const targets = remediation.affectedTargets.map((target, index) => {
    const targetPath = `${path}/remediation/affectedTargets/${index}`;
    const [firstStep, ...otherSteps] = target.failedStepIds;
    if (firstStep === undefined) fail("text", `${targetPath}/failedStepIds`);
    const failedStepIds: readonly [string, ...string[]] = Object.freeze([firstStep, ...otherSteps]);
    return Object.freeze({
      targetTaskId: target.targetTaskId,
      failedStepIds,
      correctionObjective: reviewText(
        target.correctionObjective,
        `${targetPath}/correctionObjective`,
        fail,
      ),
    });
  });
  const [firstTarget, ...otherTargets] = targets;
  if (firstTarget === undefined) fail("text", `${path}/remediation/affectedTargets`);
  const affectedTargets: readonly [
    Readonly<ControllerTestReviewRemediationTarget>,
    ...Readonly<ControllerTestReviewRemediationTarget>[],
  ] = Object.freeze([firstTarget, ...otherTargets]);
  return Object.freeze({
    classification: "product-defect" as const,
    remediation: Object.freeze({
      affectedTargets,
      authorizationRationale: reviewText(
        remediation.authorizationRationale,
        `${path}/remediation/authorizationRationale`,
        fail,
      ),
    }),
  });
}
