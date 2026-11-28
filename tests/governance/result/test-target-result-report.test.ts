import { equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  createTestTargetResultReport,
  deriveTestVerdict,
  parseTestTargetResultReport,
  TestTargetResultReportError,
} from "../../../src/governance/result/test-target-result-report.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { fixtureMember } from "../../support/fixture-member.js";
import { admitTestReportContent } from "./target-result-report-content.fixture.js";

useDisposableDurability();

const REPORTED_AT = parseUtcInstant("2026-08-30T10:00:00.000Z");
const FIRST_DIGEST = `sha256:${"1".repeat(64)}`;
const SECOND_DIGEST = `sha256:${"2".repeat(64)}`;
const EVIDENCE_REF =
  "artifacts/managed-evidence/evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/payload/content";

function completedContent() {
  return {
    outcome: "completed" as const,
    summary: "已执行Controller批准的真实环境步骤并返回逐步记录。",
    evidenceLocators: [{ kind: "test-output", ref: EVIDENCE_REF, digest: FIRST_DIGEST }],
    verification: ["已复验Evidence文档可读取且摘要一致。"],
    risks: ["该结果不替代Controller的独立判断。"],
    steps: [
      {
        stepId: "ts-1",
        observed: "入口按需求响应。",
        evidence: { ref: EVIDENCE_REF, digest: FIRST_DIGEST },
        verdict: "pass" as const,
      },
    ],
    // 记录版本 2（ADR-0030）：没有收到任务包之外的指示也要写空数组。
    outsideInstructions: [],
  };
}

function failedStep(stepId: string) {
  return {
    stepId,
    observed: "入口返回了错误状态。",
    evidence: { ref: EVIDENCE_REF, digest: FIRST_DIGEST },
    verdict: "fail" as const,
    failure: {
      classification: "product-defect" as const,
      likelyOwner: "implementation" as const,
      recommendedAction: "升级为产品缺陷修复。",
    },
  };
}

/** 内容经导入请求的解析器取得类型（L22），再交给报告记录。 */
function createReport(content: unknown) {
  return createTestTargetResultReport(admitTestReportContent(content), {
    clock: () => REPORTED_AT,
  });
}

/** Schema 说得出的毛病在导入请求的解析器那里就被拒：报告记录收到的内容都已过它。 */
function refusedByRequestSchema(error: unknown): boolean {
  return isWakeflowError(error) && error.code === "invalid-request" && error.reason === "schema";
}

test("TestTargetResultReport保存逐步记录并由Wakeflow派生整体判定", () => {
  const content = completedContent();
  const report = createReport(content);
  equal(report.kind, "WakeflowTestTargetResultReport");
  equal(report.outcome, "completed");
  equal(report.verdict, "pass");
  equal(report.steps[0]?.stepId, "ts-1");
  equal(report.steps[0]?.evidence.digest, FIRST_DIGEST);
  equal(Object.hasOwn(report.steps[0] ?? {}, "failure"), false);
  equal(Object.hasOwn(report, "repositoryChange"), false);
  equal(Object.hasOwn(report, "stepEvidence"), false);
  equal(Object.isFrozen(report.steps), true);
  const failed = createReport({
    ...content,
    steps: [fixtureMember(content.steps, 0), failedStep("ts-2")],
  });
  equal(failed.verdict, "fail");
  equal(failed.steps[1]?.failure?.classification, "product-defect");
  equal(deriveTestVerdict([]), "cannot-conclude");
  equal(
    deriveTestVerdict([
      { ...fixtureMember(content.steps, 0), verdict: "blocked" },
      fixtureMember(content.steps, 0),
    ]),
    "blocked",
  );
});

test("TestTargetResultReport拒绝悬空Evidence与重复stepId；缺失或多余的failure由请求Schema拒绝；篡改的verdict读回被拒", () => {
  const content = completedContent();
  const firstStep = fixtureMember(content.steps, 0);
  throws(
    () =>
      createReport({
        ...content,
        steps: [{ ...firstStep, evidence: { ...firstStep.evidence, digest: SECOND_DIGEST } }],
      }),
    (error: unknown) =>
      error instanceof TestTargetResultReportError &&
      error.reason === "relation" &&
      error.path === "$/steps/0/evidence",
  );
  throws(
    () => createReport({ ...content, steps: [firstStep, firstStep] }),
    (error: unknown) =>
      error instanceof TestTargetResultReportError &&
      error.reason === "relation" &&
      error.path === "$/steps",
  );
  // pass 与失败分类互斥是请求与记录 Schema 里的 if/then/else，报告记录不再另查。
  throws(
    () => admitTestReportContent({ ...content, steps: [{ ...firstStep, verdict: "fail" }] }),
    refusedByRequestSchema,
  );
  throws(
    () =>
      admitTestReportContent({ ...content, steps: [{ ...failedStep("ts-1"), verdict: "pass" }] }),
    refusedByRequestSchema,
  );
  const report = createReport(content);
  throws(
    () => parseTestTargetResultReport({ ...report, verdict: "fail" }),
    (error: unknown) =>
      error instanceof TestTargetResultReportError &&
      (error.reason === "relation" || error.reason === "digest"),
  );
});

test("TestTargetResultReport允许blocked部分结果但拒绝空completed结果与含fail的blocked", () => {
  const blocked = createReport({
    outcome: "blocked",
    summary: "环境与冻结测试合同不一致，未执行合同步骤。",
    evidenceLocators: [],
    verification: [],
    risks: ["需要Controller确认环境事实。"],
    steps: [],
    outsideInstructions: [],
  });
  equal(blocked.steps.length, 0);
  equal(blocked.verdict, "cannot-conclude");
  throws(
    () =>
      parseTestTargetResultReport({
        ...blocked,
        outcome: "completed",
        reportDigest: blocked.reportDigest,
      }),
    (error: unknown) =>
      error instanceof TestTargetResultReportError &&
      (error.reason === "schema" || error.reason === "digest"),
  );
  // completed 至少一步：请求 Schema 就拒。
  throws(
    () => admitTestReportContent({ ...completedContent(), steps: [] }),
    refusedByRequestSchema,
  );
  // blocked 不含 fail：导入请求的 Schema 不查这一条（记录版本的查），报告记录拒绝。
  throws(
    () => createReport({ ...completedContent(), outcome: "blocked", steps: [failedStep("ts-1")] }),
    (error: unknown) =>
      error instanceof TestTargetResultReportError &&
      error.reason === "relation" &&
      error.path === "$/steps",
  );
});
