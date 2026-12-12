import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { pipeline } from "node:stream/promises";
import { CodexError } from "./error.js";
import { cleanEnvironment } from "./profile.js";

interface Preparation {
  kind: "tree" | "repo" | "read";
  base: string;
  older?: string | undefined;
  treePatch?: string | undefined;
  basePatch?: string | undefined;
  prompt: string;
  brief: readonly string[];
  dependencies: readonly string[];
  prebuild: readonly (readonly [string, ...string[]])[];
}

export function scrub(text: string, root: string, home: string): string {
  return text
    .replaceAll(root, "<dev>")
    .replace(/\/private\/tmp\/claude-\d+\/[^\s'"`\])}]*/gu, "<scratch>")
    .replaceAll(home, "<home>")
    .replace(/(?:worktree-)?agent-a[0-9a-f]{10,}/gu, "agent-<id>")
    .replace(/\ba[0-9a-f]{16}\b/gu, "<agent>");
}

async function extract(root: string, commit: string, target: string, env: NodeJS.ProcessEnv) {
  mkdirSync(target, { recursive: true });
  const archive = spawn("git", ["archive", commit], { cwd: root, env });
  const tar = spawn("tar", ["-xf", "-"], { cwd: target, env });
  const [[archived], [extracted], gitError, tarError] = await Promise.all([
    once(archive, "close"),
    once(tar, "close"),
    text(archive.stderr),
    text(tar.stderr),
    pipeline(archive.stdout, tar.stdin),
  ]);
  if (archived !== 0)
    throw new CodexError("command-failed", `git archive ${commit}: ${gitError.slice(-1000)}`);
  if (extracted !== 0)
    throw new CodexError("command-failed", `tar -xf -: ${tarError.slice(-1000)}`);
}

function applyPatch(target: string, file: string, env: NodeJS.ProcessEnv) {
  const input = readFileSync(file);
  if (input.includes("rename from")) throw new CodexError("patch-refused", "Rename in patch.");
  execFileSync("/usr/bin/patch", ["-p1", "-s", "--no-backup-if-mismatch"], {
    cwd: target,
    env,
    input,
    stdio: "pipe",
  });
  const files = readdirSync(target, { recursive: true, encoding: "utf8" });
  if (files.some((name) => /\.(rej|orig)$/u.test(name)))
    throw new CodexError("patch-refused", "Patch left rejects or backups.");
}

async function initRepo(root: string, repo: string, request: Preparation, env: NodeJS.ProcessEnv) {
  mkdirSync(repo);
  const git = (...args: string[]) => execFileSync("git", args, { cwd: repo, env, stdio: "pipe" });
  git("init", "--quiet", "--initial-branch", "task");
  async function commit(ref: string, message: string) {
    await extract(root, ref, repo, env);
    git("add", "-A");
    git("-c", "user.name=base", "-c", "user.email=base@example.invalid", "commit", "-qm", message);
  }
  if (request.older !== undefined) {
    await commit(request.older, "older base");
    git("rm", "-r", "--quiet", ".");
  }
  await commit(request.base, "base");
  appendFileSync(path.join(repo, ".git/info/exclude"), ".review/\n");
}

export async function prepareTask(root: string, directory: string, request: Preparation) {
  try {
    return await prepareCopy(root, directory, request);
  } catch (error) {
    const { message, stdout, stderr } = error as Error & { stdout?: Buffer; stderr?: Buffer };
    const tail = `${stdout ?? ""}\n${stderr ?? ""}`.trim().slice(-1000);
    const code = error instanceof CodexError ? error.code : "command-failed";
    const detail = tail ? `${message.split("\n")[0]}\n${tail}` : message;
    const retry = "The task directory was left in place. Remove it before preparing again.";
    throw new CodexError(code, `${detail.trim()}\n${retry}`);
  }
}

async function prepareCopy(root: string, directory: string, request: Preparation) {
  const { kind, base, treePatch, basePatch } = request;
  const work = path.join(directory, "work");
  const env = cleanEnvironment(directory);
  if (!mkdirSync(work, { recursive: true }))
    throw new CodexError("task-exists", "Task already exists.");
  const target = path.join(work, kind === "repo" ? "repo" : "tree");
  if (kind === "repo") {
    await initRepo(root, target, request, env);
  } else {
    await extract(root, base, target, env);
    if (kind === "tree") {
      const before = path.join(work, "base");
      await extract(root, base, before, env);
      if (treePatch !== undefined) applyPatch(target, path.resolve(root, treePatch), env);
      if (basePatch !== undefined) applyPatch(before, path.resolve(root, basePatch), env);
    }
  }

  const options = { cwd: target, env, stdio: "pipe" } as const;
  if (kind !== "read") {
    for (const relative of request.dependencies) {
      const source = path.join(root, relative);
      if (existsSync(source)) execFileSync("cp", ["-c", "-R", source, relative], options);
    }
  }
  if (kind === "tree") {
    for (const [command, ...args] of request.prebuild) execFileSync(command, args, options);
  }
  if (kind === "repo" && execFileSync("git", ["status", "--short"], options).length)
    throw new CodexError("command-failed", "git status --short: Repository is not clean.");

  const rules = (part: string) =>
    readFileSync(path.join(root, "tooling/codex/assets", `${part}.md`), "utf8");
  writeFileSync(path.join(work, "AGENTS.md"), `${rules(kind)}\n${rules("common")}`);
  const text = (file: string) =>
    scrub(readFileSync(path.resolve(root, file), "utf8"), root, homedir());
  const brief = path.join(work, "brief");
  mkdirSync(brief);
  for (const file of request.brief) {
    const destination = path.join(brief, path.basename(file));
    if (file.endsWith(".patch")) copyFileSync(path.resolve(root, file), destination);
    else writeFileSync(destination, text(file));
  }
  writeFileSync(path.join(directory, "prompt.txt"), text(request.prompt));
  return {
    kind: "WakeflowCodexPrepare",
    schemaVersion: 1,
    status: "passed" as const,
    task: path.basename(directory),
    copy: kind,
    briefs: request.brief.length,
  };
}
