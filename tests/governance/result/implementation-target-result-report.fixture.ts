import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { createImplementationTargetResultReport } from "../../../src/governance/result/implementation-target-result-report.js";
import type { TaskPackage } from "../../../src/governance/tasking/task-package.js";
import { createTaskPackageFixture } from "../tasking/task-package.fixture.js";
import { admitImplementationReportContent } from "./target-result-report-content.fixture.js";

export const TARGET_RESULT_REPORTED_AT = parseUtcInstant("2026-08-29T09:55:00.000Z");
const TARGET_RESULT_EVIDENCE_DIGEST = parseSha256Digest(`sha256:${"b".repeat(64)}`);

/** 纯记录测试用的定位符只查形状；导入切片解析真实受管证据时由调用方传入真实定位符。 */
export const TARGET_RESULT_EVIDENCE_REF = {
  ref: "artifacts/managed-evidence/evidence_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/payload/content",
  digest: TARGET_RESULT_EVIDENCE_DIGEST,
} as const;

export function createImplementationTargetResultReportContentFixture(
  taskPackage: Readonly<TaskPackage> = createTaskPackageFixture(),
  evidence: Readonly<{
    readonly ref: string;
    readonly digest: string;
  }> = TARGET_RESULT_EVIDENCE_REF,
) {
  if (taskPackage.workType !== "implementation") {
    throw new Error("Expected implementation TaskPackage fixture.");
  }
  const evidenceRef = { ref: evidence.ref, digest: evidence.digest };
  // 内容经导入请求的解析器取得类型（L22）：得到的是递归冻结的生成类型值。
  return admitImplementationReportContent({
    outcome: "completed",
    summary: "实现已完成，聚焦验证通过。",
    repositoryChange: {
      repositoryId: taskPackage.assignment.repositoryId,
      disposition: "left-uncommitted",
      branch: null,
      commits: [],
    },
    evidenceLocators: [{ kind: "test-output", ...evidenceRef }],
    verification: ["node --test：通过"],
    risks: [],
    anchorEvidence: taskPackage.acceptanceAnchors.map((anchor) => ({
      anchorId: anchor.anchorId,
      evidenceRefs: [evidenceRef],
    })),
    // 记录版本 2（ADR-0030）：每条验收锚点恰好一项结论；没有收到任务包之外的指示也要写空数组。
    anchorResults: taskPackage.acceptanceAnchors.map((anchor) => ({
      anchorId: anchor.anchorId,
      status: "passed",
      observed: "聚焦验证输出与该锚点的要求一致。",
    })),
    outsideInstructions: [],
  });
}

export function createImplementationTargetResultReportFixture() {
  return createImplementationTargetResultReport(
    createImplementationTargetResultReportContentFixture(),
    { clock: () => TARGET_RESULT_REPORTED_AT },
  );
}
