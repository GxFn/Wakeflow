/**
 * 第 4 级（tooling）：`.github/workflows/verify.yml` 的静态形状——平台与档位矩阵、钉死的 action、只上传
 * 脱敏报告、tag 只跑发布检查，以及开发用的 Node 版本只写在 `.nvmrc`、npm 的版本只写在
 * `packageManager`、开发分支的推送也跑（open-items D14）、门在运行时下限上另跑一条腿而那条腿的版本号
 * 与运行时范围的下界是同一个值。只解析文件，不代表远端跑过。同文件还有模型测试选项的边界。
 */
import { deepEqual, equal, match, ok, throws } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument } from "yaml";
import {
  PLUGIN_ENGINES_NODE,
  parsePluginNodeEngineBounds,
} from "../../../tooling/artifacts/plugin-metadata.js";
import { modelTestOptions } from "../../../tooling/testing/model-options.js";

function object(value: unknown): Record<string, unknown> {
  ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
}

test("CI retains separate platform/profile results, pins actions and uploads only sanitized report files", () => {
  const yaml = readFileSync(".github/workflows/verify.yml", "utf8");
  const document = parseDocument(yaml, { uniqueKeys: true });
  deepEqual(document.errors, []);
  const workflow = object(document.toJSON());
  deepEqual(workflow.permissions, { contents: "read" });
  deepEqual(Object.keys(object(workflow.on)).sort(), ["pull_request", "push", "workflow_dispatch"]);
  const job = object(object(workflow.jobs).verify);
  const strategy = object(job.strategy);
  equal(strategy["fail-fast"], false);
  deepEqual(object(strategy.matrix).profile, ["gate", "artifact"]);
  // 只在受支持的平台上跑（ADR-0021：macOS）；交接与发布检查两个作业也在同一个平台。
  deepEqual(object(strategy.matrix).os, ["macos-15"]);
  ok(Array.isArray(job.steps));
  const steps = job.steps.map(object);
  for (const step of steps.filter((step) => step.uses !== undefined))
    ok(/^actions\/[a-z-]+@[a-f0-9]{40}$/u.test(String(step.uses)));
  const checkout = steps.find((step) => String(step.uses).startsWith("actions/checkout@"));
  equal(object(checkout?.with)["persist-credentials"], false);
  const upload = steps.find((step) => String(step.uses).startsWith("actions/upload-artifact@"));
  // 上传的只有脱敏报告与模型反例（§13.169：模型名、seed、numRuns、fast-check path 与缩减反例，无环境或路径）。
  deepEqual(String(object(upload?.with).path).trim().split("\n"), [
    ".build/ci/report-*/report.json",
    ".build/ci/report-*/manifest.json",
    ".build/model/*.json",
  ]);
  equal(object(upload?.with)["if-no-files-found"], "error");
  const run = steps.map((step) => step.run ?? "").join("\n");
  ok(run.includes('wf -- verify "$WAKEFLOW_PROFILE"'));
  ok(run.includes("wf -- ci export --summary .build/ci-private/summary.json"));
  equal(/(?:live attempt|create_thread|release:check|npm publish|install:check)/u.test(run), false);
  // 模型种子按运行号轮换，反例因此可回放；本地默认种子不受影响。
  const verifyStep = steps.find((step) =>
    String(step.run ?? "").includes('wf -- verify "$WAKEFLOW_PROFILE"'),
  );
  equal(object(verifyStep?.env).WAKEFLOW_MODEL_SEED, "${{ github.run_number }}");
  equal(object(verifyStep?.env).WAKEFLOW_TEST_CONCURRENCY, "2");

  // handoff 作业：完整历史检出、同样钉死的 action、只跑只读交接检查。
  const handoff = object(object(workflow.jobs).handoff);
  equal(handoff["runs-on"], "macos-15");
  ok(Array.isArray(handoff.steps));
  const handoffSteps = handoff.steps.map(object);
  for (const step of handoffSteps.filter((step) => step.uses !== undefined))
    ok(/^actions\/[a-z-]+@[a-f0-9]{40}$/u.test(String(step.uses)));
  const handoffCheckout = handoffSteps.find((step) =>
    String(step.uses).startsWith("actions/checkout@"),
  );
  equal(object(handoffCheckout?.with)["persist-credentials"], false);
  equal(object(handoffCheckout?.with)["fetch-depth"], 0);
  const handoffRun = handoffSteps.map((step) => step.run ?? "").join("\n");
  ok(handoffRun.includes("wf -- handoff"));
  equal(
    /(?:live attempt|create_thread|release:check|npm publish|install:check)/u.test(handoffRun),
    false,
  );

  // v* tag 只跑发布检查（open-items C12）：门与交接作业在 tag 上不重跑，发布作业只在 tag 上跑，
  // 只多一项读运行状态的权限，核对 tag 所在提交在 main 上、发布一致性成立、该提交的远端门是绿的。
  deepEqual(object(object(workflow.on).push).tags, ["v*"]);
  equal(job.if, "github.ref_type != 'tag'");
  equal(handoff.if, "github.ref_type != 'tag'");
  const release = object(object(workflow.jobs).release);
  equal(release["runs-on"], "macos-15");
  equal(release.if, "github.ref_type == 'tag'");
  deepEqual(release.permissions, { contents: "read", actions: "read" });
  ok(Array.isArray(release.steps));
  const releaseSteps = release.steps.map(object);
  for (const step of releaseSteps.filter((step) => step.uses !== undefined))
    ok(/^actions\/[a-z-]+@[a-f0-9]{40}$/u.test(String(step.uses)));
  const releaseCheckout = releaseSteps.find((step) =>
    String(step.uses).startsWith("actions/checkout@"),
  );
  equal(object(releaseCheckout?.with)["persist-credentials"], false);
  equal(object(releaseCheckout?.with)["fetch-depth"], 0);
  const releaseRun = releaseSteps.map((step) => step.run ?? "").join("\n");
  ok(releaseRun.includes('git merge-base --is-ancestor "$GITHUB_SHA" origin/main'));
  ok(
    releaseRun.includes(
      "check-release-consistency.js --require-clean --require-tag --require-remote-gate",
    ),
  );
  equal(/(?:npm publish|git push|git tag|gh release)/u.test(releaseRun), false);

  // 开发用的 Node 版本只写在 .nvmrc（open-items D14）：交接与发布两个作业读它，门的矩阵里钉住的那一格
  // 也读它。main 与开发分支的推送都跑，tag 照旧只触发发布检查。
  deepEqual(object(object(workflow.on).push).branches, ["main", "dev/**"]);
  const setupNode = (jobSteps: readonly Record<string, unknown>[]) =>
    object(jobSteps.find((step) => String(step.uses).startsWith("actions/setup-node@"))?.with);
  for (const jobSteps of [handoffSteps, releaseSteps]) {
    equal(setupNode(jobSteps)["node-version-file"], ".nvmrc");
    equal(setupNode(jobSteps)["node-version"], undefined);
  }
  // 门的矩阵：钉住的版本上跑 gate 与 artifact；另有一条只跑 gate 的腿在运行时的下限上，带整门的显式
  // 开关。那条腿的版本号就是运行时范围的下界——根 package.json 的 engines.node 与插件的引擎常量是同一个
  // 范围，所以范围的下界一动，这里就不相等。
  const matrix = object(strategy.matrix);
  deepEqual(matrix.node, ["pinned"]);
  const rootPackage = JSON.parse(readFileSync("package.json", "utf8")) as {
    engines?: { node?: string };
    packageManager?: string;
  };
  equal(rootPackage.engines?.node, PLUGIN_ENGINES_NODE);
  const bounds = parsePluginNodeEngineBounds();
  deepEqual(matrix.include, [{ os: "macos-15", profile: "gate", node: bounds.minimum.join(".") }]);
  match(
    String(setupNode(steps)["node-version"]),
    /^\$\{\{ matrix\.node != 'pinned' && matrix\.node \|\| '' \}\}$/u,
  );
  match(
    String(setupNode(steps)["node-version-file"]),
    /^\$\{\{ matrix\.node == 'pinned' && '\.nvmrc' \|\| '' \}\}$/u,
  );
  match(
    String(object(verifyStep?.env).WAKEFLOW_ALLOW_UNPINNED_NODE),
    /^\$\{\{ matrix\.node != 'pinned' && '1' \|\| '' \}\}$/u,
  );
  // 两条 gate 腿各传各的报告：名字里带着 Node 那一格。
  match(
    String(object(upload?.with).name),
    /-\$\{\{ matrix\.profile \}\}-node-\$\{\{ matrix\.node \}\}$/u,
  );
  // 除了矩阵里的腿，工作流里没有别处写 Node 的版本号。
  equal(/node-version(?:-file)?:\s*["']?v?\d/u.test(yaml), false);
  // 钉住的是一个确切的版本，并且落在运行时的范围里。
  const pinned = /^(\d+)\.(\d+)\.(\d+)\n$/u.exec(readFileSync(".nvmrc", "utf8"));
  ok(pinned !== null);
  const [major, minor, patch] = pinned.slice(1).map(Number);
  const [floorMajor, floorMinor, floorPatch] = bounds.minimum;
  ok(major !== undefined && minor !== undefined && patch !== undefined);
  ok(major < bounds.exclusiveMajor);
  ok(
    major > floorMajor ||
      (major === floorMajor &&
        (minor > floorMinor || (minor === floorMinor && patch >= floorPatch))),
  );
  // npm 的版本只写在 package.json 的 packageManager：三个作业都按它安装，工作流里没有 npm 的版本号。
  match(String(rootPackage.packageManager), /^npm@\d+\.\d+\.\d+$/u);
  for (const text of [run, handoffRun, releaseRun])
    ok(
      text.includes(`npm install --global "$(node -p "require('./package.json').packageManager")"`),
    );
  equal(/npm@\d/u.test(yaml), false);
});

test("model options are bounded, reproducible and reject malformed replay requests", () => {
  deepEqual(modelTestOptions({}), { seed: 20261003, numRuns: 200 });
  equal(modelTestOptions({ WAKEFLOW_MODEL_REPLAY_PATH: "A+/:/" }).replayPath, "A+/:/");
  deepEqual(
    modelTestOptions({
      WAKEFLOW_MODEL_SEED: "-123",
      WAKEFLOW_MODEL_RUNS: "10",
      WAKEFLOW_MODEL_PATH: "12:0:3",
      WAKEFLOW_MODEL_REPLAY_PATH: "AAAAABAAE:VF",
    }),
    { seed: -123, numRuns: 10, path: "12:0:3", replayPath: "AAAAABAAE:VF" },
  );
  for (const input of [
    { WAKEFLOW_MODEL_SEED: "NaN" },
    { WAKEFLOW_MODEL_SEED: "2147483648" },
    { WAKEFLOW_MODEL_RUNS: "0" },
    { WAKEFLOW_MODEL_RUNS: "1001" },
    { WAKEFLOW_MODEL_PATH: "../private" },
    { WAKEFLOW_MODEL_REPLAY_PATH: "\nextra" },
  ])
    throws(() => modelTestOptions(input));
});
