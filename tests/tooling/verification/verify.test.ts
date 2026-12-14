import { deepEqual, equal, ok, rejects, throws } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runToolingCli } from "../../../tooling/cli.js";
import { applyTestDurations } from "../../../tooling/scaffold/scaffold.js";
import { ModelOptionsError } from "../../../tooling/testing/model-options.js";
import { proposeTestDurations } from "../../../tooling/testing/test-duration-report.js";
import { exportCiVerification, verifyCiBundle } from "../../../tooling/verification/export-ci.js";
import { sha256 } from "../../../tooling/verification/files.js";
import { captureVerificationInput } from "../../../tooling/verification/input-identity.js";
import { NodePinError } from "../../../tooling/verification/node-pin.js";
import { runLoggedCommand } from "../../../tooling/verification/process.js";
import { verifyRepository } from "../../../tooling/verification/verify.js";
import { killChildProcess, waitForChildPid } from "../../support/child-process.js";

/**
 * `wf verify` and `wf ci export|verify` (level 4, maintainer tooling): real child runs in a disposable
 * Git fixture leave private receipts, and the public CI export re-checks completeness from the facts
 * the receipt records (open-items W35: a quick `--changed` run that selects no tests is complete).
 * A red run's export names its failing cases, bounded and without error text (open-items D30).
 * The gate profile starts only on the Node that `.nvmrc` pins (open-items D14); the refusal is
 * shown on the function and once through the real CLI process. It also starts only with the
 * standard model options (1.4.12 T0a: the default seed and runs, scale 1, no named property, no
 * replay path).
 */

const RUNNER = fileURLToPath(
  new URL("../../../tooling/testing/run-typescript-tests.js", import.meta.url),
);
const CLI = fileURLToPath(new URL("../../../tooling/cli.js", import.meta.url));

function fixture(t: TestContext, body = "test('ok',()=>{});", testScript = "node driver.mjs") {
  const root = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-verification-")));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "tests"));
  mkdirSync(path.join(root, ".build/tests"), { recursive: true });
  writeFileSync(path.join(root, ".gitignore"), ".build/\n");
  writeFileSync(
    path.join(root, "package.json"),
    JSON.stringify({
      name: "verification-fixture",
      version: "0.0.0",
      private: true,
      type: "module",
      scripts: {
        test: testScript,
        typecheck: "node noop.mjs",
        "check:architecture": "node noop.mjs",
        lint: "node noop.mjs",
        "format:check": "node noop.mjs",
        "check:unused": "node noop.mjs",
        "check:unused:production": "node noop.mjs",
        "build:check": "node noop.mjs",
        "smoke:artifacts": "node noop.mjs",
      },
    }),
  );
  writeFileSync(
    path.join(root, "driver.mjs"),
    `import {spawnSync} from 'node:child_process';const r=spawnSync(process.execPath,[${JSON.stringify(RUNNER)}],{stdio:'inherit',env:process.env});process.exitCode=r.status??1;\n`,
  );
  writeFileSync(path.join(root, "noop.mjs"), "// no effect\n");
  writeFileSync(path.join(root, "tracked.txt"), "initial\n");
  writeFileSync(path.join(root, "tests/case.test.ts"), "// declared fixture source\n");
  writeFileSync(
    path.join(root, ".build/tests/case.test.js"),
    `import {test} from 'node:test';import fs from 'node:fs';${body}\n`,
  );
  const git = (args: string[]) => {
    const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    equal(result.status, 0, "Disposable Git fixture setup failed.");
  };
  git(["init", "--quiet"]);
  git(["add", "."]);
  git([
    "-c",
    "user.name=Wakeflow fixture",
    "-c",
    "user.email=fixture@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "-c",
    `core.hooksPath=${path.join(root, ".git/empty-hooks")}`,
    "commit",
    "-qm",
    "fixture",
  ]);
  return root;
}

test("verification records a real child test run with source identity and durable private logs", async (t) => {
  const root = fixture(t);
  const result = await verifyRepository(root, { profile: "gate", files: [], concurrency: "1" });
  equal(result.status, "passed");
  equal(result.exitCode, 0);
  equal(result.counts?.tests, 1);
  const receipt = JSON.parse(readFileSync(path.join(root, result.receipt), "utf8"));
  equal(receipt.status, "passed");
  equal(receipt.inputsUnchanged, true);
  equal(receipt.privacy, "private-local-evidence");
  deepEqual(receipt.tests.selectedFiles, ["tests/case.test.ts"]);
  equal(receipt.stages.length, 1);
  equal(existsSync(path.join(root, receipt.stages[0].stdout.path)), true);
  equal(receipt.stages[0].exitCode, 0);
  const summaryFile = path.join(root, ".build/summary.json");
  writeFileSync(summaryFile, JSON.stringify(result));
  receipt.privateToken = "synthetic-private-token-must-not-export";
  receipt.environment.HOME = root;
  const recordedEventsFile = path.join(root, path.dirname(result.receipt), "test-events.jsonl");
  const rows = readFileSync(recordedEventsFile, "utf8")
    .trimEnd()
    .split("\n")
    .map((line) => JSON.parse(line));
  for (const row of rows) if (row.counts !== undefined) row.counts[receipt.privateToken] = 1;
  writeFileSync(recordedEventsFile, `${rows.map((row) => JSON.stringify(row)).join("\n")}\n`);
  receipt.testEvidence.events.digest = sha256(readFileSync(recordedEventsFile));
  receipt.tests.counts[receipt.privateToken] = 1;
  writeFileSync(path.join(root, result.receipt), JSON.stringify(receipt));
  const exported = exportCiVerification(root, summaryFile);
  const publicBytes = readFileSync(path.join(root, exported.directory, "report.json"), "utf8");
  equal(publicBytes.includes(root), false);
  equal(publicBytes.includes(receipt.privateToken), false);
  equal(JSON.parse(publicBytes).tests.counts.tests, 1);
  equal(JSON.parse(publicBytes).tests.files[0].file, "tests/case.test.ts");
  deepEqual(JSON.parse(publicBytes).tests.failedCases, { total: 0, cases: [] });
  equal(
    JSON.parse(publicBytes).modelTests.seed,
    Number(process.env.WAKEFLOW_MODEL_SEED ?? "20261003"),
  );
  equal(verifyCiBundle(path.join(root, exported.directory)).integrity, "matched");
  writeFileSync(path.join(root, exported.directory, "report.json"), `${publicBytes}\n`);
  throws(() => verifyCiBundle(path.join(root, exported.directory)), /digest mismatch/u);
  writeFileSync(path.join(root, exported.directory, "report.json"), publicBytes);
  equal(JSON.parse(publicBytes).source, "unsigned-local-verification-receipt");
  receipt.stages[0].exitCode = 1;
  writeFileSync(path.join(root, result.receipt), JSON.stringify(receipt));
  throws(() => exportCiVerification(root, summaryFile), /Incomplete verification/u);
  receipt.status = "failed";
  writeFileSync(path.join(root, result.receipt), JSON.stringify(receipt));
  writeFileSync(summaryFile, JSON.stringify({ ...result, status: "failed" }));
  equal(exportCiVerification(root, summaryFile).verificationStatus, "failed");
  receipt.status = "passed";
  receipt.stages[0].exitCode = 0;
  writeFileSync(path.join(root, result.receipt), JSON.stringify(receipt));
  writeFileSync(summaryFile, JSON.stringify(result));
  const proposal = proposeTestDurations(root, path.join(root, result.receipt));
  deepEqual(Object.keys(proposal.durationsMs), ["tests/case.test.ts"]);
  // timings apply 写回跟踪的耗时表；写回后它是新的仓库输入。
  const applied = applyTestDurations(root, path.join(root, result.receipt));
  equal(applied.target, "tooling/testing/test-durations.json");
  equal(applied.changesApplied, true);
  deepEqual(
    JSON.parse(readFileSync(path.join(root, "tooling/testing/test-durations.json"), "utf8")),
    proposal,
  );
  // 写回的耗时表是新的仓库输入；删掉它，后面的回执篡改检查才按原输入判断。
  rmSync(path.join(root, "tooling"), { recursive: true, force: true });
  equal(proposal.measurement.files, 1);
  const events = path.join(root, path.dirname(result.receipt), "test-events.jsonl");
  writeFileSync(events, `${readFileSync(events, "utf8")}\n`);
  throws(() => proposeTestDurations(root, path.join(root, result.receipt)), /digest changed/u);
  throws(() => exportCiVerification(root, summaryFile), /differs from its receipt/u);

  // A red run names its failing cases (open-items D30): 21 fail, 20 are listed in file-then-name
  // order and the total says 21; a long name is cut to 200 characters; a name carrying a machine
  // path or a token shape is withheld; the error text, which carries the fixture root, never exports.
  // One case is declared in an imported module that is not a `*.test.ts` file (as the scenario
  // chain's are): it names that module, and the export still succeeds.
  const user = os.userInfo().username;
  const token = ["gh", "p_", "A".repeat(24)].join("");
  const names = [
    ...Array.from({ length: 17 }, (_, index) => `fails ${String(index).padStart(2, "0")}`),
    `a long name ${"x".repeat(250)}`,
    `reads /Users/${user}/notes.txt`,
    `sends ${token}`,
  ];
  const throwing = "()=>{throw new Error('synthetic error at '+process.cwd())}";
  const failing = fixture(
    t,
    `import {declare} from './acceptance.chain.js';declare();${names
      .map((name) => `test(${JSON.stringify(name)},${throwing});`)
      .join("")}test('passes',()=>{});`,
  );
  writeFileSync(path.join(failing, "tests/acceptance.chain.ts"), "// declared fixture module\n");
  writeFileSync(
    path.join(failing, ".build/tests/acceptance.chain.js"),
    `import {test} from 'node:test';export function declare(){test('declared in a chain module',${throwing});}\n`,
  );
  const red = await verifyRepository(failing, { profile: "gate", files: [], concurrency: "1" });
  equal(red.status, "failed");
  const redSummary = path.join(failing, ".build/summary.json");
  writeFileSync(redSummary, JSON.stringify(red));
  const redExport = exportCiVerification(failing, redSummary);
  equal(redExport.verificationStatus, "failed");
  const redBytes = readFileSync(path.join(failing, redExport.directory, "report.json"), "utf8");
  const failed = JSON.parse(redBytes).tests.failedCases;
  equal(failed.total, 21);
  equal(failed.cases.length, 20);
  deepEqual(failed.cases.slice(0, 5), [
    { file: "tests/acceptance.chain.ts", name: "declared in a chain module" },
    { file: "tests/case.test.ts", name: "(name withheld)" },
    { file: "tests/case.test.ts", name: "(name withheld)" },
    { file: "tests/case.test.ts", name: `a long name ${"x".repeat(188)}` },
    { file: "tests/case.test.ts", name: "fails 00" },
  ]);
  equal(failed.cases.at(-1).name, "fails 15");
  for (const [label, leak] of [
    ["fixture root", failing],
    ["home directory", `/Users/${user}`],
    ["token", token],
    ["error text", "synthetic error"],
  ] as const)
    equal(redBytes.includes(leak), false, label);
  equal(verifyCiBundle(path.join(failing, redExport.directory)).verificationStatus, "failed");
});

test("an already cancelled verification never runs its command and still leaves an interrupted receipt", async (t) => {
  const root = fixture(
    t,
    "test('must not run',()=>{fs.writeFileSync('tracked.txt','unexpected')});",
  );
  const controller = new AbortController();
  controller.abort();
  const result = await verifyRepository(root, {
    profile: "gate",
    files: [],
    signal: controller.signal,
  });
  equal(result.status, "interrupted");
  equal(result.exitCode, 130);
  equal(readFileSync(path.join(root, "tracked.txt"), "utf8"), "initial\n");
  const receipt = JSON.parse(readFileSync(path.join(root, result.receipt), "utf8"));
  equal(receipt.status, "interrupted");
  equal(typeof receipt.finishedAt, "string");
  throws(() => proposeTestDurations(root, path.join(root, result.receipt)), /full-gate/u);
});

test("the gate refuses a Node other than the pinned one before doing any work; the explicit switch allows it; quick only reports", async (t) => {
  const root = fixture(t);
  const running = process.versions.node;
  writeFileSync(path.join(root, ".nvmrc"), "0.0.1\n");
  // An already cancelled request settles without running its command: enough to see who starts.
  const cancelled = new AbortController();
  cancelled.abort();
  const start = (profile: "gate" | "quick") =>
    verifyRepository(root, {
      profile,
      files: profile === "quick" ? ["tests/case.test.ts"] : [],
      signal: cancelled.signal,
    });
  const allow = process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;
  delete process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;
  try {
    await rejects(start("gate"), (error: unknown) => {
      ok(error instanceof NodePinError);
      ok(error.message.includes("(0.0.1)") && error.message.includes(`this is ${running}`));
      return true;
    });
    equal(existsSync(path.join(root, ".build/verification")), false);
    // The CLI names both versions and the switch on stderr, a stable code on stdout, exit code 2.
    const environment = { ...process.env };
    delete environment.NODE_TEST_CONTEXT;
    const cli = spawnSync(process.execPath, [CLI, "verify", "gate"], {
      cwd: root,
      env: environment,
      encoding: "utf8",
    });
    equal(cli.status, 2);
    deepEqual(JSON.parse(cli.stdout), {
      kind: "WakeflowToolingError",
      schemaVersion: 1,
      status: "unavailable",
      code: "node-not-pinned-version",
    });
    equal(
      cli.stderr,
      `wakeflow tooling: the full gate runs on the Node that .nvmrc pins (0.0.1); this is ${running}. ` +
        "Switch to 0.0.1, or set WAKEFLOW_ALLOW_UNPINNED_NODE=1 for a deliberate run on another version.\n",
    );
    equal(existsSync(path.join(root, ".build/verification")), false);

    // Quick does not refuse: it starts, and its summary says which Node it ran on.
    const quick = await start("quick");
    equal(quick.status, "interrupted");
    deepEqual(quick.node, { running, pinned: "0.0.1", matches: false });

    process.env.WAKEFLOW_ALLOW_UNPINNED_NODE = "1";
    const allowed = await start("gate");
    equal(allowed.status, "interrupted");
    deepEqual(allowed.node, { running, pinned: "0.0.1", matches: false });
    equal(
      JSON.parse(readFileSync(path.join(root, allowed.receipt), "utf8")).environment.node,
      running,
    );
    delete process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;

    writeFileSync(path.join(root, ".nvmrc"), `v${running}\n`);
    deepEqual((await start("gate")).node, { running, pinned: running, matches: true });
  } finally {
    if (allow === undefined) delete process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;
    else process.env.WAKEFLOW_ALLOW_UNPINNED_NODE = allow;
  }
});

test("the gate refuses non-standard model options before doing any work; quick runs with them and its receipt records the scale and the named property", async (t) => {
  const root = fixture(t);
  const cancelled = new AbortController();
  cancelled.abort();
  const start = (profile: "gate" | "quick") =>
    verifyRepository(root, {
      profile,
      files: profile === "quick" ? ["tests/case.test.ts"] : [],
      signal: cancelled.signal,
    });
  const values = {
    WAKEFLOW_MODEL_SEED: "7",
    WAKEFLOW_MODEL_RUNS: "1000",
    WAKEFLOW_MODEL_SCALE: "25",
    WAKEFLOW_MODEL_ONLY: "some-property",
    WAKEFLOW_MODEL_PATH: "3:1",
    WAKEFLOW_MODEL_REPLAY_PATH: "A:B",
  } as const;
  const names = Object.keys(values) as (keyof typeof values)[];
  const saved = names.map((name) => process.env[name]);
  try {
    for (const name of names) {
      for (const other of names) delete process.env[other];
      process.env[name] = values[name];
      await rejects(
        start("gate"),
        (error: unknown) => error instanceof ModelOptionsError && error.message.includes(name),
      );
      equal(existsSync(path.join(root, ".build/verification")), false);
    }
    for (const other of names) delete process.env[other];
    process.env.WAKEFLOW_MODEL_SCALE = "25";
    process.env.WAKEFLOW_MODEL_ONLY = "some-property";
    const quick = await start("quick");
    const { modelTests } = JSON.parse(readFileSync(path.join(root, quick.receipt), "utf8"));
    deepEqual([modelTests.scale, modelTests.only], [25, "some-property"]);
  } finally {
    for (const [index, name] of names.entries()) {
      const value = saved[index];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

test("a quick --changed run that selects no tests records the static stages without a test record and exports as complete", async (t) => {
  const root = fixture(t);
  const result = await verifyRepository(root, {
    profile: "quick",
    files: [],
    changed: true,
    concurrency: "1",
  });
  equal(result.status, "passed");
  equal(result.exitCode, 0);
  equal(result.counts, null);
  equal(result.selection?.tests, 0);
  const receipt = JSON.parse(readFileSync(path.join(root, result.receipt), "utf8"));
  equal(receipt.tests, null);
  deepEqual(receipt.selection.tests, []);
  deepEqual(
    receipt.stages.map((stage: { name: string }) => stage.name),
    [
      "typecheck",
      "check:architecture",
      "lint",
      "format:check",
      "check:unused",
      "check:unused:production",
    ],
  );
  const summaryFile = path.join(root, ".build/summary.json");
  writeFileSync(summaryFile, JSON.stringify(result));
  const exported = exportCiVerification(root, summaryFile);
  equal(exported.verificationStatus, "passed");
  const report = JSON.parse(
    readFileSync(path.join(root, exported.directory, "report.json"), "utf8"),
  );
  equal(report.tests, null);
  equal(report.stages.length, 6);
  equal(verifyCiBundle(path.join(root, exported.directory)).integrity, "matched");
  // The same static stages under a selection that named a test are still an incomplete run.
  receipt.selection.tests = ["tests/case.test.ts"];
  writeFileSync(path.join(root, result.receipt), JSON.stringify(receipt));
  throws(() => exportCiVerification(root, summaryFile), /Incomplete verification/u);
});

test("child failure, absent test evidence and changed source all prevent green receipts", async (t) => {
  for (const [name, body, script, status, reason] of [
    ["failed", "test('fail',()=>{throw Error('synthetic')});", "node driver.mjs", "failed", "exit"],
    ["missing-events", "", "node noop.mjs", "unavailable", "test-record-unavailable"],
    [
      "changed-input",
      "test('edit',()=>{fs.writeFileSync('tracked.txt','changed')});",
      "node driver.mjs",
      "unavailable",
      "verification-input-changed",
    ],
  ] as const) {
    await t.test(name, async (t) => {
      const root = fixture(t, body, script);
      const result = await verifyRepository(root, { profile: "gate", files: [], concurrency: "1" });
      equal(result.status, status);
      equal(result.reason, reason);
      equal(result.exitCode !== 0, true);
      const receipt = JSON.parse(readFileSync(path.join(root, result.receipt), "utf8"));
      equal(receipt.status, status);
      equal(typeof receipt.finishedAt, "string");
    });
  }
});

test("source identity includes untracked and deleted inputs, excludes build outputs and refuses symlink parents", (t) => {
  const root = fixture(t);
  const beforeWorkflow = captureVerificationInput(root);
  mkdirSync(path.join(root, ".github/workflows"), { recursive: true });
  writeFileSync(path.join(root, ".github/workflows/check.yml"), "name: fixture\n");
  ok(captureVerificationInput(root).digest !== beforeWorkflow.digest);
  const first = captureVerificationInput(root);
  writeFileSync(path.join(root, ".build/log.txt"), "not a source input");
  equal(captureVerificationInput(root).digest, first.digest);
  writeFileSync(path.join(root, "tests/new.test.ts"), "new input");
  equal(captureVerificationInput(root).digest === first.digest, false);
  rmSync(path.join(root, "tests/new.test.ts"));
  rmSync(path.join(root, "tracked.txt"));
  equal(captureVerificationInput(root).digest === first.digest, false);
  rmSync(path.join(root, "tests"), { recursive: true });
  symlinkSync(path.join(root, ".build/tests"), path.join(root, "tests"));
  throws(() => captureVerificationInput(root), /Unsafe input parent|Symlink/u);
});

test("CLI rejects scope-changing and ambiguous arguments before executing a command", async () => {
  for (const args of [
    ["verify", "gate", "--files", "tests/a.test.ts"],
    ["verify", "quick"],
    ["verify", "artifact", "--concurrency", "2"],
    ["doctor", "env", "--installed", "anywhere"],
    ["doctor", "artifact"],
    ["doctor", "artifact", "--candidate", "a", "--candidate", "b"],
    ["verify", "gate", "--unknown", "value"],
  ])
    await rejects(runToolingCli(args, process.cwd()), /Invalid command/u);
});

test("abort terminates the owned descendant even if it ignores SIGTERM", {
  timeout: 15_000,
}, async (t) => {
  if (process.platform === "win32") {
    t.skip("POSIX process-group scenario.");
    return;
  }
  const root = fixture(t);
  const pidFile = path.join(root, ".build/child.pid");
  const heartbeat = path.join(root, ".build/heartbeat");
  const childCode = `const fs=require('node:fs');process.on('SIGTERM',()=>{});fs.writeFileSync(${JSON.stringify(pidFile)},String(process.pid));setInterval(()=>fs.writeFileSync(${JSON.stringify(heartbeat)},String(Date.now())),10);`;
  const parentCode = `require('node:child_process').spawn(process.execPath,['-e',${JSON.stringify(childCode)}],{stdio:'ignore'});setInterval(()=>{},1000);`;
  const controller = new AbortController();
  const pending = runLoggedCommand(
    root,
    { executable: process.execPath, args: ["-e", parentCode] },
    { stdout: path.join(root, ".build/out.log"), stderr: path.join(root, ".build/err.log") },
    { env: process.env, signal: controller.signal, timeoutMs: 10_000 },
  );
  const deadline = performance.now() + 8000;
  while (!existsSync(heartbeat)) {
    if (performance.now() > deadline) {
      controller.abort();
      await pending;
      throw new Error("Child did not reach checkpoint.");
    }
    await delay(20);
  }
  const pid = await waitForChildPid(pidFile);
  t.after(() => killChildProcess(pid));
  controller.abort();
  const result = await pending;
  equal(result.status, "interrupted");
  equal(result.reason, "cancelled");
  await delay(100);
  const stoppedAt = readFileSync(heartbeat, "utf8");
  await delay(100);
  equal(readFileSync(heartbeat, "utf8"), stoppedAt);
});
