import { spawn } from "node:child_process";
import { once } from "node:events";
import { closeSync, existsSync, openSync, statSync, writeFileSync } from "node:fs";
import { constants } from "node:os";
import path from "node:path";
import { CodexError } from "./error.js";
import {
  CODEX_BIN,
  cleanEnvironment,
  execArgs,
  manifestsAbove,
  NODE_HOME,
  PROFILE,
  permissionProfile,
} from "./profile.js";

const PROBES = [
  'ls "$HOME" >/dev/null 2>&1 && echo home-readable || echo home-blocked',
  "ls .. >/dev/null 2>&1 && echo parent-readable || echo parent-blocked",
  "node --version >/dev/null 2>&1 && echo node-ok || echo node-missing",
  "touch .preflight 2>/dev/null && rm -f .preflight && echo write-ok || echo write-blocked",
].join("; ");

function context(directory: string, binary = CODEX_BIN) {
  const work = path.join(directory, "work");
  return {
    binary,
    work,
    env: cleanEnvironment(directory),
    profile: permissionProfile(NODE_HOME, manifestsAbove(work)),
  };
}

async function exitOf(child: ReturnType<typeof spawn>): Promise<number> {
  const [code, signal] = await once(child, "close").catch((error: Error) => {
    throw new CodexError("command-failed", error.message);
  });
  return signal === null ? code : 128 + constants.signals[signal as NodeJS.Signals];
}

async function sandbox(ctx: ReturnType<typeof context>, script: string[], signal?: AbortSignal) {
  const args = [
    "sandbox",
    "--permission-profile",
    PROFILE,
    "-c",
    "project_root_markers=[]",
    "-c",
    ctx.profile,
    "--cd",
    ctx.work,
    "--",
    "/bin/sh",
    "-c",
    ...script,
  ];
  // Keep both pipes here. Node inside the sandbox cannot stat a redirected log outside it.
  const child = spawn(ctx.binary, args, {
    env: ctx.env,
    signal,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  for (const pipe of [child.stdout, child.stderr]) {
    pipe.setEncoding("utf8").on("data", (chunk: string) => {
      output += chunk;
    });
  }
  const exitCode = await exitOf(child);
  return {
    kind: "WakeflowCodexSandbox",
    schemaVersion: 1,
    status: exitCode === 0 ? "passed" : "failed",
    exitCode,
    output,
  };
}

export function sandboxTask(
  directory: string,
  binary: string | undefined,
  command: string,
  dir: string,
  signal?: AbortSignal,
) {
  const ctx = context(directory, binary);
  const cwd = path.resolve(ctx.work, dir);
  if (cwd !== ctx.work && !cwd.startsWith(`${ctx.work}/`))
    throw new CodexError("directory-outside-work", "Expected --dir under work/.");
  return sandbox(ctx, ['cd "$1" && exec /bin/sh -c "$2"', "sh", cwd, command], signal);
}

export async function runTask(
  directory: string,
  binary: string | undefined,
  model: string,
  effort: string,
  signal?: AbortSignal,
) {
  const prompt = path.join(directory, "prompt.txt");
  const record = path.join(directory, "run.json");
  const ctx = context(directory, binary);
  if (
    !statSync(prompt, { throwIfNoEntry: false })?.isFile() ||
    !statSync(ctx.work, { throwIfNoEntry: false })?.isDirectory()
  )
    throw new CodexError("task-not-prepared", "Task is not prepared.");
  if (existsSync(record)) throw new CodexError("task-already-run", "Task has already run.");

  const probe = await sandbox(ctx, [PROBES], signal);
  const preflight = probe.output.trim().split(/\s+/u);
  const details = {
    kind: "WakeflowCodexRun",
    schemaVersion: 1,
    task: path.basename(directory),
    model,
    effort,
    profile: PROFILE,
    preflight,
  };
  if (
    probe.exitCode !== 0 ||
    preflight.join(" ") !== "home-blocked parent-blocked node-ok write-ok"
  )
    return { ...details, status: "failed", exitCode: 1 };

  const stdio = [openSync(prompt, "r")];
  const start = new Date();
  let exitCode: number;
  try {
    stdio.push(openSync(path.join(directory, "events.jsonl"), "w"));
    stdio.push(openSync(path.join(directory, "stderr.log"), "w"));
    const args = execArgs(directory, model, effort, ctx.profile);
    exitCode = await exitOf(spawn(ctx.binary, args, { env: ctx.env, signal, stdio }));
  } finally {
    for (const fd of stdio) closeSync(fd);
  }
  const end = new Date();
  const result = {
    ...details,
    status: exitCode === 0 ? "passed" : "failed",
    exitCode,
    startedAt: start.toISOString(),
    endedAt: end.toISOString(),
    minutes: (end.getTime() - start.getTime()) / 60_000,
  };
  writeFileSync(record, `${JSON.stringify(result, null, 2)}\n`);
  return result;
}
