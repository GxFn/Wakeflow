/**
 * 第 4 级（tooling）：`.github/workflows/verify.yml` 的静态形状——平台与档位矩阵、钉死的 action、只上传
 * 脱敏报告、tag 只跑发布检查，以及 Node 版本只写在 `.nvmrc`（三个作业都读它，工作流里没有 Node 的
 * 版本号，没有哪条腿自己选版本，也不设整门的显式开关）、npm 的版本只写在 `packageManager`、开发分支的
 * 推送也跑（open-items D14）、钉住的版本落在运行时范围的某一段里。只解析文件，不代表远端跑过。同文件
 * 还有模型测试选项的边界。
 */
import { deepEqual, equal, match, ok, throws } from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseDocument } from "yaml";
import {
  nodeVersionInEngineBounds,
  PLUGIN_ENGINES_NODE,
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

  // Node 版本只写在 .nvmrc（open-items D14）：三个作业都读它，工作流里没有 Node 的版本号。main 与开发
  // 分支的推送都跑，tag 照旧只触发发布检查。
  deepEqual(object(object(workflow.on).push).branches, ["main", "dev/**"]);
  for (const jobSteps of [steps, handoffSteps, releaseSteps]) {
    const setup = jobSteps.find((step) => String(step.uses).startsWith("actions/setup-node@"));
    equal(object(setup?.with)["node-version-file"], ".nvmrc");
    equal(object(setup?.with)["node-version"], undefined);
  }
  equal(/node-version:/u.test(yaml), false);
  // 1.4.7 起运行时只接受 26（ADR-0021 的补记）：矩阵只有平台与档位两格，没有哪条腿自己选 Node，所以
  // 工作流不设整门的显式开关（开关本身留给有意在别的版本上跑的整门），作业名与报告名里也不带 Node。
  const matrix = object(strategy.matrix);
  deepEqual(Object.keys(matrix).sort(), ["os", "profile"]);
  equal(yaml.includes("matrix.node"), false);
  equal(yaml.includes("WAKEFLOW_ALLOW_UNPINNED_NODE"), false);
  match(String(job.name), /^\$\{\{ matrix\.profile \}\} \/ \$\{\{ matrix\.os \}\}$/u);
  match(
    String(object(upload?.with).name),
    /^verification-\$\{\{ matrix\.os \}\}-\$\{\{ matrix\.profile \}\}$/u,
  );
  const rootPackage = JSON.parse(readFileSync("package.json", "utf8")) as {
    engines?: { node?: string };
    packageManager?: string;
  };
  // 根 package.json 的 engines.node 与插件的引擎常量是同一个范围。
  equal(rootPackage.engines?.node, PLUGIN_ENGINES_NODE);
  // 钉住的是一个确切的版本，并且落在运行时范围的某一段里。
  const pinned = /^(\d+\.\d+\.\d+)\n$/u.exec(readFileSync(".nvmrc", "utf8"))?.[1];
  ok(pinned !== undefined);
  ok(nodeVersionInEngineBounds(pinned));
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
