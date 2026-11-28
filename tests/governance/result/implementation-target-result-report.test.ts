import { deepEqual, equal, notEqual, throws } from "node:assert/strict";
import { test } from "node:test";

import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { parseSha256Digest } from "../../../src/foundation/crypto/sha256.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import {
  createImplementationTargetResultReport,
  ImplementationTargetResultReportError,
  implementationReportAnchorResults,
  implementationReportOutsideInstructions,
  parseImplementationTargetResultReport,
} from "../../../src/governance/result/implementation-target-result-report.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import {
  createImplementationTargetResultReportContentFixture,
  createImplementationTargetResultReportFixture,
} from "./implementation-target-result-report.fixture.js";
import { admitImplementationReportContent } from "./target-result-report-content.fixture.js";

useDisposableDurability();

/** Schema 说得出的毛病在导入请求的解析器那里就被拒（L22）：报告记录收到的内容都已过它。 */
function refusedByRequestSchema(error: unknown): boolean {
  return isWakeflowError(error) && error.code === "invalid-request" && error.reason === "schema";
}

test("ImplementationTargetResultReport只保存Agent业务陈述并使用显式Git object format", () => {
  const content = createImplementationTargetResultReportContentFixture();
  const report = createImplementationTargetResultReportFixture();
  equal(report.outcome, "completed");
  const committed = createImplementationTargetResultReport(
    admitImplementationReportContent({
      ...content,
      repositoryChange: {
        ...content.repositoryChange,
        disposition: "committed",
        commits: [{ algorithm: "sha1", value: "a".repeat(40) }],
      },
    }),
  );
  equal(committed.repositoryChange.commits[0]?.algorithm, "sha1");
  equal(report.anchorEvidence.length > 0, true);
  equal(Object.hasOwn(report, "transport"), false);
  equal(Object.hasOwn(report, "claim"), false);
  equal(Object.isFrozen(report.repositoryChange.commits), true);

  const later = createImplementationTargetResultReport(content, {
    clock: () => parseUtcInstant("2026-08-29T12:11:00.000Z"),
  });
  notEqual(later.reportDigest, report.reportDigest);
});

test("ImplementationTargetResultReport拒绝无Locator的anchor evidence；repository矛盾由请求Schema拒绝", () => {
  const content = createImplementationTargetResultReportContentFixture();
  throws(
    () =>
      createImplementationTargetResultReport(
        admitImplementationReportContent({
          ...content,
          anchorEvidence: [
            {
              ...content.anchorEvidence[0],
              evidenceRefs: [
                {
                  ref: "reports/missing.json",
                  digest: parseSha256Digest(`sha256:${"c".repeat(64)}`),
                },
              ],
            },
          ],
        }),
      ),
    (error: unknown) =>
      error instanceof ImplementationTargetResultReportError &&
      error.reason === "relation" &&
      error.path === "$/anchorEvidence/0/evidenceRefs/0",
  );
  // "已提交"却没有提交：请求与记录的 Schema 都有这条 if/then，报告记录不再另查。
  throws(
    () =>
      admitImplementationReportContent({
        ...content,
        repositoryChange: { ...content.repositoryChange, disposition: "committed" },
      }),
    refusedByRequestSchema,
  );
});

test("ImplementationTargetResultReport拒绝摘要漂移", () => {
  const report = createImplementationTargetResultReportFixture();
  throws(
    () =>
      parseImplementationTargetResultReport({
        ...report,
        reportDigest: parseSha256Digest(`sha256:${"d".repeat(64)}`),
      }),
    (error: unknown) =>
      error instanceof ImplementationTargetResultReportError && error.reason === "digest",
  );
});

test("记录版本 2（ADR-0030）：逐条锚点的结论与任务包之外收到的指示进报告并进摘要；重复的锚点被报告拒，未知的状态与指示里的未知词被请求 Schema 拒", () => {
  const content = createImplementationTargetResultReportContentFixture();
  const report = createImplementationTargetResultReport(
    admitImplementationReportContent({
      ...content,
      outsideInstructions: [
        { source: "user", summary: "顺手把 README 的标题也改了。", handling: "declined" },
      ],
    }),
  );
  equal(report.schemaVersion, 2);
  deepEqual(
    implementationReportAnchorResults(report)?.map((entry) => entry.status),
    content.anchorResults.map(() => "passed"),
  );
  deepEqual(implementationReportOutsideInstructions(report), [
    { source: "user", summary: "顺手把 README 的标题也改了。", handling: "declined" },
  ]);
  // 两项都在摘要的基里：改一条结论就是另一份报告。
  const [first, ...rest] = content.anchorResults;
  if (first === undefined) throw new Error("fixture has no anchors");
  const clock = () => parseUtcInstant("2026-08-29T12:10:00.000Z");
  const changed = createImplementationTargetResultReport(
    admitImplementationReportContent({
      ...content,
      anchorResults: [{ ...first, status: "not-run", observed: "没有核对这一条。" }, ...rest],
    }),
    { clock },
  );
  notEqual(
    createImplementationTargetResultReport(content, { clock }).reportDigest,
    changed.reportDigest,
  );
  // 锚点标识不重复是成员之间的关系，Schema 说不出：报告记录拒绝，路径是重复的那一项。
  throws(
    () =>
      createImplementationTargetResultReport(
        admitImplementationReportContent({ ...content, anchorResults: [first, first] }),
      ),
    (error: unknown) =>
      error instanceof ImplementationTargetResultReportError &&
      error.reason === "relation" &&
      error.path === "$/anchorResults/1/anchorId",
  );
  const { anchorResults: _anchorResults, ...withoutAnchorResults } = content;
  for (const [label, broken] of [
    ["unknown status", { ...content, anchorResults: [{ ...first, status: "ok" }, ...rest] }],
    ["empty observation", { ...content, anchorResults: [{ ...first, observed: "" }, ...rest] }],
    [
      "unknown handling",
      {
        ...content,
        outsideInstructions: [{ source: "user", summary: "x", handling: "ignored" }],
      },
    ],
    [
      "unknown source",
      {
        ...content,
        outsideInstructions: [{ source: "controller", summary: "x", handling: "followed" }],
      },
    ],
    ["missing member", withoutAnchorResults],
  ] as const) {
    throws(() => admitImplementationReportContent(broken), refusedByRequestSchema, label);
  }
});

test("记录版本 1 原样读入（ADR-0030 决定 4）：1.4 之前写下的报告没有这两项，读作未记录；它的摘要仍是在原来的字节上算的", () => {
  const content = createImplementationTargetResultReportContentFixture();
  const {
    anchorResults: _anchorResults,
    outsideInstructions: _outside,
    ...legacyContent
  } = content;
  const basis = {
    kind: "WakeflowImplementationTargetResultReport",
    schemaVersion: 1,
    ...legacyContent,
    reportedAt: "2026-08-29T12:10:00.000Z",
  };
  const stored = { ...basis, reportDigest: computeCanonicalJsonSha256Digest(basis) };
  const legacy = parseImplementationTargetResultReport(stored);
  equal(legacy.schemaVersion, 1);
  equal(legacy.reportDigest, stored.reportDigest);
  equal(implementationReportAnchorResults(legacy), null);
  equal(implementationReportOutsideInstructions(legacy), null);
  equal(Object.hasOwn(legacy, "anchorResults"), false);
  // 升级不替旧报告补任何成员。
  deepEqual(Object.keys(legacy).sort(), Object.keys(stored).sort());
  // 自称版本 1 却带着新成员、或自称版本 2 却缺了它们，都不是合法的记录。
  for (const broken of [
    { ...stored, anchorResults: [] },
    { ...stored, schemaVersion: 2 },
  ]) {
    throws(
      () => parseImplementationTargetResultReport(broken),
      (error: unknown) =>
        error instanceof ImplementationTargetResultReportError && error.reason === "schema",
    );
  }
});
