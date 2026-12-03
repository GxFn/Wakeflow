/**
 * 级别 0（纯逻辑：只读仓库里的源文本）：度量工具从运行时抄来的常数与原文相同。
 *
 * 工具不能导入 `src/`，所以各抄了一份：导入时自动登记的提交条数上限（`archive-design-test.ts` 的
 * `COMMITS_RECORDED_AT_IMPORT`，原文在结果评审切片与判断里各一份）、支持面上给角色的脚手架目录（`workspace-census.ts`
 * 的 `SCAFFOLD_DIRECTORIES`，原文在受管支持资源目录里），与 D7 说明里点名的、结束之后照折时间的阶段
 * （`archive-report-text.ts` 的 `PHASES_COUNTED_AFTER_END`，收尾的测试目标阶段的原文在 `wakeflow-target-phases.ts`）。这里按源文本核对；
 * 文件读的是整个 `src` 下的路径，`src/` 的改动经资源边选中它，工具一侧的改动经静态导入选中它。
 */
import { deepEqual, equal, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { COMMITS_RECORDED_AT_IMPORT } from "../../../tooling/metrics/archive-design-test.js";
import { PHASES_COUNTED_AFTER_END } from "../../../tooling/metrics/archive-report-text.js";
import { SCAFFOLD_DIRECTORIES } from "../../../tooling/metrics/workspace-census.js";

const SOURCE = path.join(process.cwd(), "src");

function sourceText(relative: string): string {
  return readFileSync(path.join(SOURCE, ...relative.split("/")), "utf8");
}

function captured(text: string, pattern: RegExp): string {
  const match = pattern.exec(text);
  ok(match?.[1] !== undefined, String(pattern));
  return match[1];
}

test("the import-time commit cap the tools label is the runtime's, in both places it is written", () => {
  const review = sourceText("capabilities/result-review/service.ts");
  const judgment = sourceText("governance/observation/demand-judgment.ts");
  equal(
    Number(captured(review, /const AUTO_COMMIT_EVIDENCE_MAXIMUM = (\d+);/u)),
    COMMITS_RECORDED_AT_IMPORT,
  );
  equal(
    Number(captured(judgment, /const COMMITS_RECORDED_AT_IMPORT = (\d+);/u)),
    COMMITS_RECORDED_AT_IMPORT,
  );
});

test("the scaffold directories the census counts are the managed support catalog's", () => {
  const catalog = sourceText("workspace/support/wakeflow-managed-support-resource-catalog.ts");
  const block = captured(
    catalog,
    /WAKEFLOW_MANAGED_SUPPORT_SCAFFOLD_DIRECTORIES = Object\.freeze\(\{([^}]*)\}\)/u,
  );
  const directories = (role: string) =>
    [
      ...captured(block, new RegExp(`${role}: Object\\.freeze\\(\\[([^\\]]*)\\]`, "u")).matchAll(
        /"([^"]+)"/gu,
      ),
    ].map((match) => match[1]);
  deepEqual(
    { design: directories("design"), test: directories("test") },
    {
      design: [...(SCAFFOLD_DIRECTORIES.design ?? [])],
      test: [...(SCAFFOLD_DIRECTORIES.test ?? [])],
    },
  );
});

test("D7 的说明点名每一种收尾的测试目标阶段：它们的时间与已接受的一样是结束之后的（1.4.11 的整版评审 S5）", () => {
  const phases = sourceText("contracts/vocabulary/wakeflow-target-phases.ts");
  const closed = [
    ...captured(
      phases,
      /WAKEFLOW_CLOSED_TEST_GENERATION_PHASES = Object\.freeze\(\[([^\]]*)\]/u,
    ).matchAll(/"([^"]+)"/gu),
  ].map((match) => match[1]);
  ok(closed.length > 0);
  for (const phase of closed) {
    ok(PHASES_COUNTED_AFTER_END.includes(phase ?? ""), `${phase} is not named in the D7 note`);
  }
  for (const phase of ["accepted", "superseded", "test-accepted"]) {
    ok(PHASES_COUNTED_AFTER_END.includes(phase), phase);
  }
});
