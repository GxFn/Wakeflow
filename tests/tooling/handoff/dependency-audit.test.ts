/**
 * 第 4 级（tooling）：`wf handoff` 读 `npm audit --json` 的那一端（`tooling/handoff/dependency-audit.ts`）。
 * 只测对输出的判读，向量是 npm 11 的三种真实形状：零通告、有通告（npm 以非零退出，报告完整）、
 * 注册表够不着（没有计数）。不起 npm、不碰网络；没有锁文件的目录缺省读取直接返回"没有检查"。
 * 整棵树与去掉开发依赖之后的两次读取怎样分成失败与 review，在 `handoff.test.ts`。
 */
import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";
import {
  parseDependencyAudit,
  readDependencyAudit,
} from "../../../tooling/handoff/dependency-audit.js";
import { disposableRoot } from "../../support/temp-root.js";

function report(vulnerabilities: Record<string, unknown>): string {
  return JSON.stringify({
    auditReportVersion: 2,
    vulnerabilities: {},
    metadata: { vulnerabilities, dependencies: { prod: 13, dev: 181, total: 193 } },
  });
}

test("带计数的报告按严重程度读出；注册表的错误输出、残缺或读不懂的输出都是没有检查", () => {
  deepEqual(
    parseDependencyAudit(report({ info: 0, low: 0, moderate: 0, high: 0, critical: 0, total: 0 })),
    { critical: 0, high: 0, moderate: 0, low: 0, info: 0 },
  );
  deepEqual(
    parseDependencyAudit(report({ info: 0, low: 0, moderate: 2, high: 4, critical: 0, total: 6 })),
    { critical: 0, high: 4, moderate: 2, low: 0, info: 0 },
  );
  for (const output of [
    // 注册表够不着时 npm 11 打到 stdout 的形状。
    JSON.stringify({ message: "request to registry failed", error: { summary: "", detail: "" } }),
    report({ info: 0, low: 0, moderate: 0, high: 0 }),
    report({ info: 0, low: 0, moderate: "2", high: 4, critical: 0 }),
    report({ info: 0, low: 0, moderate: -1, high: 4, critical: 0 }),
    JSON.stringify({ auditReportVersion: 2, metadata: {} }),
    "[]",
    "",
    "npm error audit endpoint returned an error",
  ])
    equal(parseDependencyAudit(output), null, output);
});

test("没有 package-lock.json 的目录：缺省读取不起 npm，直接是没有检查", (t) => {
  equal(readDependencyAudit(disposableRoot(t, "wakeflow-dependency-audit-")), null);
});
