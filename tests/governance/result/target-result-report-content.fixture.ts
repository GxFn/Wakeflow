import { IMPORT_TARGET_RESULT_CONTRACT } from "../../../src/capabilities/result-review/contract.js";
import type { ImplementationTargetResultReportContentInput } from "../../../src/governance/result/implementation-target-result-report.js";
import type { TestTargetResultReportContentInput } from "../../../src/governance/result/test-target-result-report.js";
import { fixtureRequest } from "../../support/typed-fixture-values.js";

/**
 * 报告内容经结果导入请求自己的解析器取得类型（open-items L22）：与生产同一次 Schema 运行，Schema 说得出的
 * 毛病在这里就以 `invalid-request/schema` 被拒，说不出的（NFC、成员之间的关系）留给报告记录去查。外层的
 * 根、Demand、投递与围栏只是让请求成形的占位值，不指向任何工作区。
 */
function admitReport(report: unknown) {
  return fixtureRequest(IMPORT_TARGET_RESULT_CONTRACT.parseRequest, {
    root: "/wakeflow-report-content-fixture",
    demandId: "demand_11111111-1111-4111-8111-111111111111",
    idempotencyKey: "fixture-report-content",
    deliveryId: "target-delivery_22222222-2222-4222-8222-222222222222",
    claimDigest: `sha256:${"0".repeat(64)}`,
    report,
  }).report;
}

export function admitImplementationReportContent(
  content: unknown,
): ImplementationTargetResultReportContentInput {
  const report = admitReport({ workType: "implementation", content });
  if (report.workType !== "implementation") throw new Error("Expected an implementation report.");
  return report.content;
}

export function admitTestReportContent(content: unknown): TestTargetResultReportContentInput {
  const report = admitReport({ workType: "test", content });
  if (report.workType !== "test") throw new Error("Expected a test report.");
  return report.content;
}
