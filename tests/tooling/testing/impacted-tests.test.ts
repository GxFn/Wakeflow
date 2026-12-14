/**
 * 级别 4（维护者工具：一次性 git 仓库里的真实 `git` 子进程，加上本仓库的静态导入图）：影响选择
 * （`tooling/testing/impacted-tests.ts`）——静态导入边、完整门的触发项与各条资源边。
 */
import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import {
  selectImpactedTests,
  testSourcesDependingOn,
} from "../../../tooling/testing/impacted-tests.js";

function git(root: string, args: readonly string[]): void {
  const result = spawnSync(
    "git",
    [
      "-c",
      "user.name=Wakeflow fixture",
      "-c",
      "user.email=fixture@example.invalid",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  );
  equal(result.status, 0, result.stderr);
}

function write(root: string, relative: string, text: string): void {
  const file = path.join(root, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function fixture(t: TestContext): string {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-impacted-tests-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  write(root, ".gitignore", ".build/\n");
  write(root, "src/kernel/a.ts", "export const a = 1;\n");
  write(
    root,
    "src/capabilities/x/service.ts",
    'import { a } from "../../kernel/a.js";\nexport const s = a;\n',
  );
  write(root, "src/capabilities/y/service.ts", "export const y = 2;\n");
  write(root, "tests/kernel/a.test.ts", 'import { a } from "../../src/kernel/a.js";\n');
  write(
    root,
    "tests/capabilities/x/service.fixture.ts",
    'import { s } from "../../../src/capabilities/x/service.js";\nexport const f = s;\n',
  );
  write(
    root,
    "tests/capabilities/x/service.test.ts",
    'import { f } from "./service.fixture.js";\n',
  );
  write(
    root,
    "tests/capabilities/y/service.test.ts",
    'import { y } from "../../../src/capabilities/y/service.js";\n',
  );
  git(root, ["init", "--quiet"]);
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "fixture"]);
  return root;
}

test("受影响测试沿静态导入反向传播：直接与经由夹具的间接依赖都选中，无关测试不选", (t) => {
  const root = fixture(t);
  deepEqual(selectImpactedTests(root).tests, []);
  write(root, "src/kernel/a.ts", "export const a = 2;\n");
  const selection = selectImpactedTests(root);
  deepEqual(selection.changed, ["src/kernel/a.ts"]);
  deepEqual(selection.tests, ["tests/capabilities/x/service.test.ts", "tests/kernel/a.test.ts"]);
  deepEqual(selection.reasons, {
    "tests/capabilities/x/service.test.ts": "src/kernel/a.ts",
    "tests/kernel/a.test.ts": "src/kernel/a.ts",
  });
  equal(selection.fullGateRecommended, false);
  equal(selection.since, "HEAD");
});

test("多行 named import、import type、export … from 与默认加命名导入都是静态边（W27）", (t) => {
  const root = fixture(t);
  write(
    root,
    "tests/kernel/multiline.test.ts",
    'import {\n  a,\n  // 注释行也在子句里\n} from "../../src/kernel/a.js";\nexport const m = a;\n',
  );
  write(
    root,
    "tests/kernel/type-only.test.ts",
    'import type {\n  X,\n} from "../../src/kernel/a.js";\nexport const n: X | null = null;\n',
  );
  write(
    root,
    "tests/kernel/reexport.fixture.ts",
    'export {\n  a,\n} from "../../src/kernel/a.js";\n',
  );
  write(
    root,
    "tests/kernel/reexport.test.ts",
    'import { a } from "./reexport.fixture.js";\nexport const r = a;\n',
  );
  write(
    root,
    "tests/kernel/default-and-named.test.ts",
    'import x, {\n  a,\n} from "../../src/kernel/a.js";\nexport const d = [x, a];\n',
  );
  write(
    root,
    "tests/kernel/unrelated-string.test.ts",
    'const text = "from";\nexport const u = text;\n',
  );
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "multiline"]);
  write(root, "src/kernel/a.ts", "export const a = 3;\n");
  const selection = selectImpactedTests(root);
  deepEqual(selection.tests, [
    "tests/capabilities/x/service.test.ts",
    "tests/kernel/a.test.ts",
    "tests/kernel/default-and-named.test.ts",
    "tests/kernel/multiline.test.ts",
    "tests/kernel/reexport.test.ts",
    "tests/kernel/type-only.test.ts",
  ]);
  deepEqual([...testSourcesDependingOn(root, "src/kernel/a.ts")].sort(), [
    "tests/capabilities/x/service.test.ts",
    "tests/kernel/a.test.ts",
    "tests/kernel/default-and-named.test.ts",
    "tests/kernel/multiline.test.ts",
    "tests/kernel/reexport.test.ts",
    "tests/kernel/type-only.test.ts",
  ]);
});

test("被删掉的测试文件不入选：它在变更集里，但已经没有可跑的了；同一次改动里别的受影响测试照常入选", (t) => {
  const root = fixture(t);
  rmSync(path.join(root, "tests/capabilities/y/service.test.ts"));
  write(root, "src/kernel/a.ts", "export const a = 2;\n");
  const selection = selectImpactedTests(root);
  equal(selection.changed.includes("tests/capabilities/y/service.test.ts"), true);
  deepEqual(selection.tests, ["tests/capabilities/x/service.test.ts", "tests/kernel/a.test.ts"]);
  equal("tests/capabilities/y/service.test.ts" in selection.reasons, false);
});

test("改动的夹具只影响它的消费者；新增的未跟踪测试本身入选；提交后按 --since 仍能回看", (t) => {
  const root = fixture(t);
  write(
    root,
    "tests/capabilities/x/service.fixture.ts",
    'import { s } from "../../../src/capabilities/x/service.js";\nexport const f = s + 1;\n',
  );
  deepEqual(selectImpactedTests(root).tests, ["tests/capabilities/x/service.test.ts"]);
  write(root, "tests/new/c.test.ts", "// new\n");
  deepEqual(selectImpactedTests(root).tests, [
    "tests/capabilities/x/service.test.ts",
    "tests/new/c.test.ts",
  ]);
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "change"]);
  deepEqual(selectImpactedTests(root).tests, []);
  const since = selectImpactedTests(root, { since: "HEAD~1" });
  deepEqual(since.tests, ["tests/capabilities/x/service.test.ts", "tests/new/c.test.ts"]);
  equal(since.since, "HEAD~1");
  throws(() => selectImpactedTests(root, { since: "--output=x" }), /one Git revision/u);
});

test("Schema、工具链输入与运行器改动建议完整门；agent 文本不再是整门理由；选择集过大也建议完整门", (t) => {
  const root = fixture(t);
  write(root, "src/contracts/schemas/x.schema.json", "{}\n");
  write(root, "assets/agent-text/README.md", "# x\n");
  write(root, "knip.ts", "export default {};\n");
  write(root, "tooling/testing/impacted-tests.ts", "export const x = 1;\n");
  const selection = selectImpactedTests(root);
  equal(selection.fullGateRecommended, true);
  deepEqual(selection.fullGateReasons, [
    "schema-or-generated-contract",
    "test-runner",
    "toolchain-input",
  ]);
  for (let index = 0; index < 90; index += 1) {
    write(
      root,
      `tests/many/t${String(index).padStart(3, "0")}.test.ts`,
      'import { a } from "../../src/kernel/a.js";\n',
    );
  }
  write(root, "src/kernel/a.ts", "export const a = 3;\n");
  const large = selectImpactedTests(root);
  equal(large.tests.length, 92);
  equal(large.fullGateReasons.includes("selection-too-large"), true);
});

test("agent 文本改动经资源边传播：读取它的模块的导入者与按路径点名它的测试入选，其余不选，不建议完整门", (t) => {
  const root = fixture(t);
  write(root, "src/hosts/codex/codex-agent-text-profile.ts", "export const profile = 1;\n");
  write(root, "tooling/artifacts/build-plugin-artifacts.ts", "export const build = 1;\n");
  write(
    root,
    "tests/artifacts/agent-text-honesty.test.ts",
    'import { profile } from "../../src/hosts/codex/codex-agent-text-profile.js";\n',
  );
  write(
    root,
    "tests/artifacts/plugin-artifacts.test.ts",
    'import { build } from "../../tooling/artifacts/build-plugin-artifacts.js";\n',
  );
  write(
    root,
    "tests/entrypoints/descriptions.test.ts",
    'const SKILL_ROOT = path.join(process.cwd(), "assets", "agent-text", "skills");\n',
  );
  write(root, "assets/agent-text/skills/wakeflow-test/SKILL.md", "# skill\n");
  const assets = path.join("tooling", "codex", "assets");
  const prepare = "tests/tooling/codex/prepare.load.test.ts";
  write(root, prepare, `const rules = "${assets}";\n`);
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "owners"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(root, "assets/agent-text/skills/wakeflow-test/SKILL.md", "# skill v2\n");
  const selection = selectImpactedTests(root);
  deepEqual(selection.changed, ["assets/agent-text/skills/wakeflow-test/SKILL.md"]);
  deepEqual(selection.tests, [
    "tests/artifacts/agent-text-honesty.test.ts",
    "tests/artifacts/plugin-artifacts.test.ts",
    "tests/entrypoints/descriptions.test.ts",
  ]);
  deepEqual(selection.reasons, {
    "tests/artifacts/agent-text-honesty.test.ts": "assets/agent-text/skills/wakeflow-test/SKILL.md",
    "tests/artifacts/plugin-artifacts.test.ts": "assets/agent-text/skills/wakeflow-test/SKILL.md",
    "tests/entrypoints/descriptions.test.ts": "assets/agent-text/skills/wakeflow-test/SKILL.md",
  });
  equal(selection.fullGateRecommended, false);
  deepEqual(selection.fullGateReasons, []);
  write(root, "assets/agent-text/skills/wakeflow-test/SKILL.md", "# skill\n");
  write(root, `${assets}/common.md`, "# rules\n");
  deepEqual(selectImpactedTests(root).tests, [prepare]);
});

test("助手源文件改动经资源边传播：两个资产模块与生成器的导入者、直接导入片段的测试入选，不建议完整门", (t) => {
  const root = fixture(t);
  write(root, "src/hosts/claude-code/claude-code-tmux-asset.ts", "export const tmux = 1;\n");
  write(root, "src/hosts/claude-code/claude-code-desktop-asset.ts", "export const desktop = 1;\n");
  write(root, "tooling/codegen/helper-assets.ts", "export const assemble = 1;\n");
  write(
    root,
    "tests/hosts/claude-code/claude-code-tmux-asset.test.ts",
    'import { tmux } from "../../../src/hosts/claude-code/claude-code-tmux-asset.js";\n',
  );
  write(
    root,
    "tests/codegen/helper-assets.test.ts",
    'import { assemble } from "../../tooling/codegen/helper-assets.js";\n',
  );
  write(
    root,
    "tests/hosts/claude-code/claude-code-helper-prompt-rules.test.ts",
    'import { promptDigestOf } from "../../../src/hosts/claude-code/assets/shared/prompt-rules.mjs";\n',
  );
  write(root, "tests/kernel/unrelated.test.ts", 'import { a } from "../../src/kernel/a.js";\n');
  write(root, "src/hosts/claude-code/assets/shared/prompt-rules.mjs", "export const rule = 1;\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "helper sources"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(root, "src/hosts/claude-code/assets/shared/prompt-rules.mjs", "export const rule = 2;\n");
  const selection = selectImpactedTests(root);
  deepEqual(selection.changed, ["src/hosts/claude-code/assets/shared/prompt-rules.mjs"]);
  deepEqual(selection.tests, [
    "tests/codegen/helper-assets.test.ts",
    "tests/hosts/claude-code/claude-code-helper-prompt-rules.test.ts",
    "tests/hosts/claude-code/claude-code-tmux-asset.test.ts",
  ]);
  equal(selection.fullGateRecommended, false);
});

test("在本仓库里，助手片段的资源边与普查照写的落地规则都选中把两者对齐的那个测试", () => {
  // 普查（`wf metrics census`）照写了助手 `hook-records.mjs` 的落地规则；把它钉在原文上的是这个宿主测试。片段一改，
  // 资源边的种子是两个资产模块（上一条用例钉住），沿静态图到达它；照写的一份一改，也直接到达它。
  const pin = "tests/hosts/claude-code/claude-code-landing-conversed-rule.test.ts";
  ok(
    testSourcesDependingOn(process.cwd(), "src/hosts/claude-code/claude-code-tmux-asset.ts").has(
      pin,
    ),
  );
  ok(testSourcesDependingOn(process.cwd(), "tooling/metrics/workspace-census.ts").has(pin));
});

/**
 * 按路径加载提交的 Claude Code 制品的那一句（资源边的提及词）。拆开写：这个文件自己的源文本不能含它，否则它也入选。
 */
const LOADS_COMMITTED_ARTIFACT = ["process.cwd(), ", '"plugins/claude-code-wakeflow")'].join("");

test("制品 `lib/` 的改动只选中按路径加载提交的制品的测试，不经加载器的导入者，不建议完整门（T2 评审 S8，修正轮 SF3）", (t) => {
  const root = fixture(t);
  write(root, "tooling/live/round-runtime.ts", "export const load = 1;\n");
  write(
    root,
    "tooling/cli.ts",
    'import { load } from "./live/round-runtime.js";\nexport const cli = load;\n',
  );
  write(
    root,
    "tests/tooling/live/round-check.test.ts",
    `import { load } from "../../../tooling/live/round-runtime.js";\nconst ARTIFACT = path.join(${LOADS_COMMITTED_ARTIFACT};\n`,
  );
  // 经 CLI 间接导入加载器、却不加载制品的测试不选。
  write(root, "tests/tooling/lab/lab.test.ts", 'import { cli } from "../../../tooling/cli.js";\n');
  write(root, "plugins/claude-code-wakeflow/lib/kernel/hook-observations.js", "export {};\n");
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "artifact loaders"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(
    root,
    "plugins/claude-code-wakeflow/lib/kernel/hook-observations.js",
    "export const renamed = 1;\n",
  );
  const selection = selectImpactedTests(root);
  deepEqual(selection.changed, ["plugins/claude-code-wakeflow/lib/kernel/hook-observations.js"]);
  deepEqual(selection.tests, ["tests/tooling/live/round-check.test.ts"]);
  equal(selection.fullGateRecommended, false);

  // 本仓库里资源边选中的就是这六个（点名提交的制品、按路径加载它的测试；1.4.12 工具道加了落地读取范围的那一个）：
  // 第七个要有意加进这张表。
  const mentioners = (
    readdirSync(path.join(process.cwd(), "tests"), { recursive: true }) as string[]
  )
    .filter((name) => name.endsWith(".ts"))
    .filter((name) =>
      readFileSync(path.join(process.cwd(), "tests", name), "utf8").includes(
        LOADS_COMMITTED_ARTIFACT,
      ),
    )
    .map((name) => `tests/${name.split(path.sep).join("/")}`)
    .sort();
  deepEqual(mentioners, [
    "tests/tooling/live/round-check.test.ts",
    "tests/tooling/live/round-demand.load.test.ts",
    "tests/tooling/live/round-landing-range.load.test.ts",
    "tests/tooling/metrics/archive-metrics.load.test.ts",
    "tests/tooling/metrics/usage-metrics.test.ts",
    "tests/tooling/metrics/workspace-census.test.ts",
  ]);
});

test("只改版本输入也选中核对登记簿的测试：资源边把版本输入、登记簿与生成器接到它（open-items D31）", (t) => {
  const root = fixture(t);
  // 本仓库里那个测试的源文本原样放进夹具：钉住的是它真的点名了这条边的提及词，而不是夹具自己写的一句。
  const registerTest = "tests/tooling/codegen/open-items-register.test.ts";
  write(root, registerTest, readFileSync(path.join(process.cwd(), registerTest), "utf8"));
  write(root, "assets/release/version.json", '{"version":"1.4.13"}\n');
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "register test"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(root, "assets/release/version.json", '{"version":"1.4.14"}\n');
  const selection = selectImpactedTests(root);
  deepEqual(selection.changed, ["assets/release/version.json"]);
  deepEqual(selection.tests, [registerTest]);
  deepEqual(selection.reasons, { [registerTest]: "assets/release/version.json" });
  equal(selection.fullGateRecommended, false);
});

test("按路径清点 `src/` 的测试与复杂度允许清单的测试不经任何导入：`src/` 里任何改动都带上它们", (t) => {
  const root = fixture(t);
  write(
    root,
    "tests/kernel/inventory.test.ts",
    'const SOURCE_ROOT = path.join(process.cwd(), "src");\n',
  );
  write(
    root,
    "tests/tooling/architecture/complexity-allowlist.test.ts",
    'const config = JSON.parse(readFileSync("biome.json", "utf8"));\n',
  );
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "inventory tests"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(root, "src/capabilities/y/service.ts", "export const y = 3;\n");
  deepEqual(selectImpactedTests(root).tests, [
    "tests/capabilities/y/service.test.ts",
    "tests/kernel/inventory.test.ts",
    "tests/tooling/architecture/complexity-allowlist.test.ts",
  ]);
});

test("按路径直接读 Schema 源文件的测试不经任何导入：Schema 源一动就带上它们（gate-log §13.330）", (t) => {
  const root = fixture(t);
  write(
    root,
    "tests/codegen/wire-schema.test.ts",
    'const request = readSchema("src/contracts/schemas/entrypoints/example-request.schema.json");\n',
  );
  // 走整棵目录的测试点名的是目录本身，没有结尾的斜杠（gate-log §13.371）。
  write(
    root,
    "tests/contracts/schema-walk.test.ts",
    'const SCHEMA_ROOT = path.join(process.cwd(), "src/contracts/schemas");\n',
  );
  write(
    root,
    "src/contracts/schemas/entrypoints/example-request.schema.json",
    '{"type":"object"}\n',
  );
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "schema reader"]);
  deepEqual(selectImpactedTests(root).tests, []);

  write(
    root,
    "src/contracts/schemas/entrypoints/example-request.schema.json",
    '{"type":"object","properties":{"added":{}}}\n',
  );
  const selection = selectImpactedTests(root);
  ok(selection.tests.includes("tests/codegen/wire-schema.test.ts"));
  ok(selection.tests.includes("tests/contracts/schema-walk.test.ts"));
  // Schema 的改动照旧建议整门：这条边只是不让第 0 档漏掉最直接的那几个测试。
  equal(selection.fullGateRecommended, true);
});

test("tooling 源也在静态图里：改动的 tooling 模块选中导入它的测试，经另一个 tooling 模块的间接导入也选中", (t) => {
  const root = fixture(t);
  write(root, "tooling/verification/files.ts", "export const files = 1;\n");
  write(
    root,
    "tooling/testing/test-recording.ts",
    'import { files } from "../verification/files.js";\nexport const recording = files;\n',
  );
  write(
    root,
    "tests/tooling/testing/test-recording.test.ts",
    'import { recording } from "../../../tooling/testing/test-recording.js";\n',
  );
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "tooling"]);
  write(root, "tooling/verification/files.ts", "export const files = 2;\n");
  const selection = selectImpactedTests(root);
  deepEqual(selection.tests, ["tests/tooling/testing/test-recording.test.ts"]);
  deepEqual(selection.reasons, {
    "tests/tooling/testing/test-recording.test.ts": "tooling/verification/files.ts",
  });
  equal(selection.fullGateRecommended, false);
});

test("testSourcesDependingOn：静态导入链到达目标的测试文件，含经夹具的间接依赖；目标不存在或无人导入时为空集", (t) => {
  const root = fixture(t);
  write(root, "tests/support/load-sensitive.ts", "export const loadSensitive = 1;\n");
  write(
    root,
    "tests/foundation/lock.test.ts",
    'import { loadSensitive } from "../support/load-sensitive.js";\n',
  );
  write(
    root,
    "tests/tooling/lab/workflow-matrix.fixture.ts",
    'import { loadSensitive } from "../../support/load-sensitive.js";\nexport const matrix = 1;\n',
  );
  write(
    root,
    "tests/tooling/lab/workflow-codex.load.test.ts",
    'import { matrix } from "./workflow-matrix.fixture.js";\n',
  );
  deepEqual([...testSourcesDependingOn(root, "tests/support/load-sensitive.ts")].sort(), [
    "tests/foundation/lock.test.ts",
    "tests/tooling/lab/workflow-codex.load.test.ts",
  ]);
  // 夹具本身不是测试文件，不在集合里；无关测试也不在。
  equal(
    testSourcesDependingOn(root, "tests/support/load-sensitive.ts").has("tests/kernel/a.test.ts"),
    false,
  );
  deepEqual([...testSourcesDependingOn(root, "tests/support/missing.ts")], []);
  deepEqual([...testSourcesDependingOn(root, "src/kernel/a.ts")].sort(), [
    "tests/capabilities/x/service.test.ts",
    "tests/kernel/a.test.ts",
  ]);
});
