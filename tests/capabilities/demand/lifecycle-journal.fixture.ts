import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { renderDeterministicJsonDocument } from "../../../src/foundation/data/deterministic-json-document.js";
import { parseJsonValue } from "../../../src/foundation/data/json-value.js";

/**
 * 生命周期步骤日志的夹具（open-items B19）：按 1.4.4 的写者写下的样子造日志，不经今天的写者。
 *
 * 形状照 `git show v1.4.4:src/capabilities/demand/lifecycle.ts`：`planTerminal` 与 `planContinue` 里计划的
 * 键序与可省的项，`applyTerminalLocked` / `applyContinueLocked` 写下的外层（`kind`、`schemaVersion`、`plan`、
 * `planDigest`、`verify`，完成与取消带 verify 报告、续接是 null），`planDigest` 是计划的规范 JSON 摘要
 * （那一版的 `planDigest`），verify 报告照 `demand-verify-gates.ts` 的 `evaluateVerifyGates`。字段的值由调用方
 * 给：取自今天写下的日志时，拼出来的文本与今天的字节相同就证明格式没有变。
 */

export interface PlannedPackageFields {
  readonly requirementId: string;
  readonly expectedClaimStateDigest: string;
  /** 只有完成与取消计划里的包带它。 */
  readonly claimStateRevision?: number;
  readonly recordRef: string;
  readonly recordDigest: string;
}

export interface TerminalPlanFields {
  readonly action: "complete" | "cancel";
  readonly demandId: string;
  readonly expectedStreamRevision: number;
  readonly expectedStateDigest: string;
  readonly eventId: string;
  readonly commitId: string;
  readonly reason: string | null;
  readonly completion: Readonly<{
    readonly routeDigest: string;
    readonly reviewSnapshotDigest: string;
    readonly testingMode: string;
  }> | null;
  readonly package: PlannedPackageFields;
  readonly supplements?: readonly PlannedPackageFields[];
  readonly verify: Readonly<{ readonly observationDigest: string }>;
  readonly archive: Readonly<{
    readonly archiveRef: string;
    readonly sourcePayloadTreeDigest: string;
  }>;
  readonly windowIds: readonly string[];
  readonly configDigest: string;
}

export interface ContinuePlanFields {
  readonly action: "continue";
  readonly demandId: string;
  readonly archiveRef: string;
  readonly archiveManifestDigest: string;
  readonly payloadTreeDigest: string;
  readonly expectedStreamRevision: number;
  readonly eventId: string;
  readonly commitId: string;
  readonly continuation: Readonly<{ readonly kind: string; readonly summary: string }>;
  readonly package: PlannedPackageFields;
  readonly supplement?: PlannedPackageFields;
  readonly attached?: readonly PlannedPackageFields[];
  readonly configDigest: string;
}

export interface VerifyReportFields {
  readonly demandId: string;
  readonly gates: readonly Readonly<{
    readonly gate: string;
    readonly status: string;
    readonly detail: string | null;
  }>[];
  readonly observationDigest: string;
}

export interface JournalFields {
  readonly plan: TerminalPlanFields | ContinuePlanFields;
  readonly verify: VerifyReportFields | null;
}

function plannedPackage144(fields: PlannedPackageFields) {
  return {
    requirementId: fields.requirementId,
    expectedClaimStateDigest: fields.expectedClaimStateDigest,
    ...(fields.claimStateRevision === undefined
      ? {}
      : { claimStateRevision: fields.claimStateRevision }),
    recordRef: fields.recordRef,
    recordDigest: fields.recordDigest,
  };
}

function terminalPlan144(fields: TerminalPlanFields) {
  return {
    action: fields.action,
    demandId: fields.demandId,
    expectedStreamRevision: fields.expectedStreamRevision,
    expectedStateDigest: fields.expectedStateDigest,
    eventId: fields.eventId,
    commitId: fields.commitId,
    reason: fields.reason,
    completion:
      fields.completion === null
        ? null
        : {
            routeDigest: fields.completion.routeDigest,
            reviewSnapshotDigest: fields.completion.reviewSnapshotDigest,
            testingMode: fields.completion.testingMode,
          },
    package: plannedPackage144(fields.package),
    ...(fields.supplements === undefined
      ? {}
      : { supplements: fields.supplements.map(plannedPackage144) }),
    verify: { observationDigest: fields.verify.observationDigest },
    archive: {
      archiveRef: fields.archive.archiveRef,
      sourcePayloadTreeDigest: fields.archive.sourcePayloadTreeDigest,
    },
    windowIds: [...fields.windowIds],
    configDigest: fields.configDigest,
  };
}

function continuePlan144(fields: ContinuePlanFields) {
  return {
    action: "continue",
    demandId: fields.demandId,
    archiveRef: fields.archiveRef,
    archiveManifestDigest: fields.archiveManifestDigest,
    payloadTreeDigest: fields.payloadTreeDigest,
    expectedStreamRevision: fields.expectedStreamRevision,
    eventId: fields.eventId,
    commitId: fields.commitId,
    continuation: { kind: fields.continuation.kind, summary: fields.continuation.summary },
    package: plannedPackage144(fields.package),
    ...(fields.supplement === undefined
      ? {}
      : { supplement: plannedPackage144(fields.supplement) }),
    ...(fields.attached === undefined ? {} : { attached: fields.attached.map(plannedPackage144) }),
    configDigest: fields.configDigest,
  };
}

function verifyReport144(fields: VerifyReportFields) {
  return {
    kind: "WakeflowDemandVerifyReport",
    schemaVersion: 1,
    demandId: fields.demandId,
    gates: fields.gates.map((gate) => ({
      gate: gate.gate,
      status: gate.status,
      detail: gate.detail,
    })),
    observationDigest: fields.observationDigest,
  };
}

/** 1.4.4 写下的日志文本：确定性 JSON，两格缩进，末尾一个换行。 */
export function journalTextAsWrittenBy144(fields: JournalFields): string {
  const plan =
    fields.plan.action === "continue" ? continuePlan144(fields.plan) : terminalPlan144(fields.plan);
  return renderDeterministicJsonDocument({
    kind: "WakeflowDemandLifecycleJournal",
    schemaVersion: 1,
    plan,
    planDigest: computeCanonicalJsonSha256Digest(parseJsonValue(plan, "$plan")),
    verify: fields.verify === null ? null : verifyReport144(fields.verify),
  });
}

const digest = (character: string): string => `sha256:${character.repeat(64)}`;
const id = (prefix: string, digit: string): string =>
  `${prefix}_${digit.repeat(8)}-${digit.repeat(4)}-4${digit.repeat(3)}-8${digit.repeat(3)}-${digit.repeat(12)}`;

const SOURCE_PACKAGE: PlannedPackageFields = {
  requirementId: id("requirement", "1"),
  expectedClaimStateDigest: digest("1"),
  recordRef: "records/requirement_11111111-1111-4111-8111-111111111111",
  recordDigest: digest("2"),
};

const SUPPLEMENT_PACKAGE: PlannedPackageFields = {
  requirementId: id("requirement", "2"),
  expectedClaimStateDigest: digest("3"),
  recordRef: "records/requirement_22222222-2222-4222-8222-222222222222",
  recordDigest: digest("4"),
};

/** 一份完成计划：没有并入的包，完成依据在。 */
export function sampleCompletion(demandId: string): JournalFields {
  return {
    plan: {
      action: "complete",
      demandId,
      expectedStreamRevision: 9,
      expectedStateDigest: digest("5"),
      eventId: id("demand-event", "3"),
      commitId: id("demand-event-commit", "3"),
      reason: null,
      completion: {
        routeDigest: digest("6"),
        reviewSnapshotDigest: digest("7"),
        testingMode: "real-environment",
      },
      package: { ...SOURCE_PACKAGE, claimStateRevision: 2 },
      verify: { observationDigest: digest("8") },
      archive: {
        archiveRef: `archives/${demandId}/0000000010`,
        sourcePayloadTreeDigest: digest("9"),
      },
      windowIds: [id("window", "4")],
      configDigest: digest("a"),
    },
    verify: {
      demandId,
      gates: [
        { gate: "config-authority", status: "pass", detail: null },
        { gate: "requirement-coverage", status: "pass", detail: null },
      ],
      observationDigest: digest("8"),
    },
  };
}

/** 一份取消计划：带理由，并入过一个 supplement 包，有两道门没过（取消不看它们）。 */
export function sampleCancellation(demandId: string): JournalFields {
  return {
    plan: {
      action: "cancel",
      demandId,
      expectedStreamRevision: 12,
      expectedStateDigest: digest("b"),
      eventId: id("demand-event", "5"),
      commitId: id("demand-event-commit", "5"),
      reason: "No longer wanted.",
      completion: null,
      package: { ...SOURCE_PACKAGE, claimStateRevision: 4 },
      supplements: [{ ...SUPPLEMENT_PACKAGE, claimStateRevision: 1 }],
      verify: { observationDigest: digest("c") },
      archive: {
        archiveRef: `archives/${demandId}/0000000013`,
        sourcePayloadTreeDigest: digest("d"),
      },
      windowIds: [id("window", "4"), id("window", "6")],
      configDigest: digest("a"),
    },
    verify: {
      demandId,
      gates: [
        { gate: "config-authority", status: "pass", detail: null },
        {
          gate: "work-claims-released",
          status: "fail",
          detail: `${id("window", "4")},${id("window", "6")}`,
        },
        { gate: "requirement-coverage", status: "unavailable", detail: "error" },
      ],
      observationDigest: digest("c"),
    },
  };
}

/** 一份续接计划：没有 supplement，也没有此前并入的包。 */
export function sampleContinuation(demandId: string): JournalFields {
  return {
    plan: {
      action: "continue",
      demandId,
      archiveRef: `archives/${demandId}/0000000010`,
      archiveManifestDigest: digest("e"),
      payloadTreeDigest: digest("9"),
      expectedStreamRevision: 10,
      eventId: id("demand-event", "7"),
      commitId: id("demand-event-commit", "7"),
      continuation: { kind: "optimization", summary: "Tighten the focused checks." },
      package: SOURCE_PACKAGE,
      configDigest: digest("a"),
    },
    verify: null,
  };
}

/** requirement-supplement 续接：这一次并入一个包，归档里还有此前并入的一个。 */
export function sampleSupplementContinuation(demandId: string): JournalFields {
  return {
    plan: {
      action: "continue",
      demandId,
      archiveRef: `archives/${demandId}/0000000013`,
      archiveManifestDigest: digest("f"),
      payloadTreeDigest: digest("d"),
      expectedStreamRevision: 13,
      eventId: id("demand-event", "8"),
      commitId: id("demand-event-commit", "8"),
      continuation: { kind: "requirement-supplement", summary: "Add the export criteria." },
      package: SOURCE_PACKAGE,
      supplement: {
        requirementId: id("requirement", "9"),
        expectedClaimStateDigest: digest("0"),
        recordRef: "records/requirement_99999999-9999-4999-8999-999999999999",
        recordDigest: digest("1"),
      },
      attached: [SUPPLEMENT_PACKAGE],
      configDigest: digest("a"),
    },
    verify: null,
  };
}
