/** Level 4 (tooling). Collaboration §6 preflight, file descriptors and CLI exits with a fake Codex. */
import { deepEqual, equal, match, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  cleanEnvironment,
  execArgs,
  manifestsAbove,
  permissionProfile,
} from "../../../tooling/codex/profile.js";
import { writeFakeCli } from "../../support/fake-cli.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { disposableRoot } from "../../support/temp-root.js";

const cli = fileURLToPath(new URL("../../../tooling/cli.js", import.meta.url));
const runArgs = ["--model", "sample", "--effort", "high"];
const answers = ["home-blocked", "parent-blocked", "node-ok", "write-ok"];

function fixture(t: TestContext, home = "home-blocked") {
  const root = disposableRoot(t, "wf-run-");
  const task = path.join(root, ".build/codex/demo");
  const work = path.join(task, "work");
  mkdirSync(path.join(work, "sub dir"), { recursive: true });
  writeFileSync(path.join(task, "prompt.txt"), "fixture prompt\n");
  writeFileSync(path.join(root, "package.json"), "{}");
  const binary = writeFakeCli(
    root,
    "stub.mjs",
    `#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { appendFileSync, fstatSync, readFileSync, writeFileSync } from "node:fs";
const args = process.argv.slice(2);
const record = { args, keys: Object.keys(process.env).sort(), file: fstatSync(1).isFile() };
appendFileSync("calls", JSON.stringify(record) + "\\n");
if (args[0] === "sandbox") {
  if (args.at(-1).includes(".preflight")) {
    console.log("${home}\\nparent-blocked\\nnode-ok\\nwrite-ok");
  } else {
    const [shell, ...rest] = args.slice(args.indexOf("--") + 1);
    process.exitCode = spawnSync(shell, rest, {cwd: args[args.indexOf("--cd")+1], stdio:"inherit"}).status;
  }
} else {
  writeFileSync(args[args.indexOf("-o")+1], readFileSync(0));
  console.log('{"type":"turn.started"}');
  console.log('{"type":"turn.completed","usage":{"input_tokens":4}}');
  console.error("fixture diagnostic");
  process.exitCode = 7;
}
`,
  );
  function invoke(action: string, ...flags: string[]) {
    const args = ["codex", action, "--task", "demo", ...flags];
    if (action !== "scan") args.push("--codex-bin", binary);
    const result = spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      encoding: "utf8",
      env: { HOME: root, USER: "sample", LOGNAME: "login", TMPDIR: root, EXTRA: "drop" },
    });
    return { code: result.status, json: JSON.parse(result.stdout) };
  }
  const read = (name: string) => readFileSync(path.join(task, name), "utf8");
  const calls = () =>
    readFileSync(path.join(root, "calls"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
  return { task, work, invoke, calls, read };
}

test("run checks the same profile, records the exit and streams, then refuses a second run", (t) => {
  if (loadSensitive(t, "wf CLI and preflight/exec stubs")) return;
  const { task, work, invoke, calls, read } = fixture(t);
  const { code, json } = invoke("run", ...runArgs);
  equal(code, 7);
  const [probe, exec] = calls();
  const nodeHome = path.dirname(path.dirname(process.execPath));
  const profile = permissionProfile(nodeHome, manifestsAbove(work));
  deepEqual(probe.args.slice(0, -1), [
    "sandbox",
    "--permission-profile",
    "wfcopy",
    "-c",
    "project_root_markers=[]",
    "-c",
    profile,
    "--cd",
    work,
    "--",
    "/bin/sh",
    "-c",
  ]);
  match(probe.args.at(-1), /ls "\$HOME".*ls \.\..*node --version.*touch \.preflight/u);
  deepEqual(exec.args, execArgs(task, "sample", "high", profile));
  // macOS Node adds this key at startup even when launched with an empty environment.
  const supplied = exec.keys.filter((key: string) => key !== "__CF_USER_TEXT_ENCODING");
  deepEqual(supplied, Object.keys(cleanEnvironment(task)).sort());
  deepEqual(probe.keys, exec.keys);
  equal(read("last-message.md"), "fixture prompt\n");
  equal(read("stderr.log"), "fixture diagnostic\n");
  deepEqual(JSON.parse(read("run.json")), json);
  deepEqual(json.preflight, answers);
  equal(json.exitCode, 7);
  equal(json.profile, "wfcopy");
  equal(json.minutes, (Date.parse(json.endedAt) - Date.parse(json.startedAt)) / 60000);
  const scan = invoke("scan", "--commands").json;
  equal(scan.usage.input_tokens, 4);
  equal(scan.minutes, json.minutes);
  deepEqual(scan.commands, []);
  equal(invoke("run", ...runArgs).code, 2);
  equal(calls().length, 2);
});

test("help lists all four actions and run requires both model and effort", (t) => {
  if (loadSensitive(t, "wf CLI help and argument parsing")) return;
  const help = spawnSync(process.execPath, [cli, "--help"], { encoding: "utf8" });
  for (const action of ["prepare", "run", "sandbox", "scan"])
    ok(help.stdout.includes(`wf -- codex ${action} --task`));
  const { invoke } = fixture(t);
  equal(invoke("run", "--model", "sample").json.code, "invalid-arguments");
  equal(invoke("run", "--effort", "high").json.code, "invalid-arguments");
});

test("a readable home returns the four answers and never starts exec", (t) => {
  if (loadSensitive(t, "wf CLI and failed preflight stub")) return;
  const { task, invoke, calls } = fixture(t, "home-readable");
  const result = invoke("run", ...runArgs);
  equal(result.code, 1);
  deepEqual(result.json.preflight, ["home-readable", ...answers.slice(1)]);
  equal(calls().length, 1);
  for (const file of ["run.json", "events.jsonl"]) ok(!existsSync(path.join(task, file)));
});

test("sandbox pipes a shell command from a work subdirectory and preserves its exit", (t) => {
  if (loadSensitive(t, "wf CLI, sandbox stub and shell")) return;
  const { work, invoke, calls } = fixture(t);
  writeFileSync(path.join(work, "sub dir", "marker"), "sub dir");
  const result = invoke("sandbox", "--dir", "sub dir", "--command", "cat marker; exit 9");
  equal(result.code, 9);
  equal(result.json.output, "sub dir");
  equal(calls().length, 1);
  equal(calls()[0].file, false);
});
