/**
 * 级别 1（组件：一次性根目录上的真实读写，不起子进程；放在 tests/tooling 下是因为被测的是维护者工具
 * `wf release bump`）：版本准备的预览与 `--apply`，以及它按新版本核对登记簿、列出同一笔要改的条目
 * （open-items D31；生成器从本仓库原样复制进夹具，按路径加载）。
 */
import { deepEqual, equal, ok, rejects } from "node:assert/strict";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { planVersionBump } from "../../../tooling/release/bump-version.js";
import { disposableRoot } from "../../support/temp-root.js";

function write(root: string, relative: string, value: unknown): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function read(root: string, relative: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(root, relative), "utf8")) as Record<string, unknown>;
}

function fixture(t: TestContext, version = "1.1.0-rc.5"): string {
  const root = disposableRoot(t, "wakeflow-bump-version-");
  write(root, "assets/release/version.json", {
    kind: "WakeflowReleaseVersion",
    schemaVersion: 1,
    version,
  });
  write(root, ".claude-plugin/marketplace.json", {
    name: "fixture",
    metadata: { version: "1.0.0" },
    plugins: [
      {
        name: "wakeflow",
        source: "./plugins/claude-code-wakeflow",
        version,
        keywords: ["mcp"],
      },
    ],
  });
  write(root, "plugins/codex-wakeflow/package.json", {
    name: "@fixture/codex",
    version,
  });
  write(root, "plugins/claude-code-wakeflow/package.json", {
    name: "@fixture/claude",
    version,
  });
  return root;
}

test("版本准备：预览只列出两处版本源与待重建的生成文件，--apply 才写入，并保持其余字段不变", async (t) => {
  const root = fixture(t);
  const preview = await planVersionBump(root, "1.1.0-rc.6");
  equal(preview.changesApplied, false);
  deepEqual(preview.edits, [
    { path: "assets/release/version.json", from: "1.1.0-rc.5", to: "1.1.0-rc.6" },
    { path: ".claude-plugin/marketplace.json", from: "1.1.0-rc.5", to: "1.1.0-rc.6" },
  ]);
  deepEqual(
    preview.generated.map((entry) => [entry.path, entry.version]),
    [
      ["plugins/codex-wakeflow/package.json", "1.1.0-rc.5"],
      ["plugins/codex-wakeflow/.codex-plugin/plugin.json", null],
      ["plugins/claude-code-wakeflow/package.json", "1.1.0-rc.5"],
      ["plugins/claude-code-wakeflow/.claude-plugin/plugin.json", null],
    ],
  );
  // 夹具没有登记簿的生成器：后续步骤里不说登记簿。
  equal(preview.nextSteps.length, 3);
  equal(read(root, "assets/release/version.json").version, "1.1.0-rc.5");
  const applied = await planVersionBump(root, "1.1.0-rc.6", { apply: true });
  equal(applied.changesApplied, true);
  deepEqual(read(root, "assets/release/version.json"), {
    kind: "WakeflowReleaseVersion",
    schemaVersion: 1,
    version: "1.1.0-rc.6",
  });
  const marketplace = read(root, ".claude-plugin/marketplace.json");
  deepEqual(marketplace.metadata, { version: "1.0.0" });
  deepEqual((marketplace.plugins as Record<string, unknown>[])[0], {
    name: "wakeflow",
    source: "./plugins/claude-code-wakeflow",
    version: "1.1.0-rc.6",
    keywords: ["mcp"],
  });
  equal(applied.nextSteps[0]?.includes("build:artifacts:committed"), true);
  // 生成文件不由本命令改写。
  equal(read(root, "plugins/codex-wakeflow/package.json").version, "1.1.0-rc.5");
});

test("版本准备拒绝相同版本、非发布序列和非法版本文本", async (t) => {
  const root = fixture(t);
  await rejects(planVersionBump(root, "1.1.0-rc.5"), /already carries/u);
  await rejects(planVersionBump(root, "0.9.0"), /release series/u);
  await rejects(planVersionBump(root, "not-a-version"), /requested version/u);
  equal(read(root, "assets/release/version.json").version, "1.1.0-rc.5");
});

test("开一版（open-items D31）：预览与 --apply 都按新版本核对登记簿，列出条目与问题并说明与版本输入同一笔改；只列出，不拒绝", async (t) => {
  const root = fixture(t, "1.4.13");
  mkdirSync(path.join(root, "tooling/codegen"), { recursive: true });
  copyFileSync(
    path.join(process.cwd(), "tooling/codegen/open-items-register.mjs"),
    path.join(root, "tooling/codegen/open-items-register.mjs"),
  );
  mkdirSync(path.join(root, "docs/references"), { recursive: true });
  writeFileSync(
    path.join(root, "docs/references/open-items.md"),
    [
      "## A. 节",
      "- **A1** [低] 〔开放｜1.4.13 工具｜核心〕 排在当前版本的一个批次",
      "- **A2** [低] 〔开放｜1.4.14｜核心〕 排在下一版，还没有批次词",
      "- **A3** [低] 〔开放｜搁置｜核心〕 与版本无关",
      "",
    ].join("\n"),
  );
  for (const apply of [false, true]) {
    const plan = await planVersionBump(root, "1.4.14", { apply });
    equal(plan.status, "passed");
    equal(plan.changesApplied, apply);
    const steps = plan.nextSteps;
    const header = steps.findIndex((step) => step.includes("has 2 problem(s) under 1.4.14"));
    ok(header === 1, steps.join("\n"));
    ok(steps[header]?.includes("fix these in the same commit as the version input"));
    ok(steps[header + 1]?.startsWith("A1 (line 2): slot 1.4.13 工具"), steps.join("\n"));
    ok(steps[header + 2]?.startsWith("A2 (line 3): slot 1.4.14"), steps.join("\n"));
    equal(
      steps.some((step) => step.startsWith("A3")),
      false,
    );
    // 第一步、登记簿的一行加两条问题、整门与 smoke、提交与发布。
    equal(steps.length, 6);
  }
  equal(read(root, "assets/release/version.json").version, "1.4.14");
  // 登记簿本身不被改写。
  ok(
    readFileSync(path.join(root, "docs/references/open-items.md"), "utf8").includes("1.4.13 工具"),
  );
});
