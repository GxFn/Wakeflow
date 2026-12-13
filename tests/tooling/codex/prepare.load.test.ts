/** Level 4 (tooling). Collaboration §6 task copies from a disposable two-commit source. */
import { deepEqual, equal, match, rejects } from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { runToolingCli } from "../../../tooling/cli.js";
import { prepareTask } from "../../../tooling/codex/prepare.js";
import { runGit } from "../../support/git-fixture.js";
import { loadSensitive } from "../../support/load-sensitive.js";
import { disposableRoot } from "../../support/temp-root.js";

function fixture(t: TestContext) {
  const root = disposableRoot(t, "wf-prepare-");
  const write = (file: string, text: string) => writeFileSync(path.join(root, file), text);
  runGit(root, "init", "-q");
  write(".gitignore", "node_modules/\n");
  write("file", "first\n");
  write("removed", "old\n");
  runGit(root, "add", ".");
  runGit(root, "commit", "-qm", "first");
  runGit(root, "rm", "removed");
  write("file", "second\n");
  runGit(root, "commit", "-qam", "second");
  write("file", "uncommitted\n");
  mkdirSync(path.join(root, "node_modules"));
  write("node_modules/tiny", "dependency");
  cpSync("tooling/codex/assets", path.join(root, "tooling/codex/assets"), { recursive: true });
  write("prompt", `Read ${root} for agent-a0000000000`);
  write("brief.md", `worktree-agent-a1111111111 at ${root}`);
  write("change.patch", "--- a/file\n+++ b/file\n@@ -1 +1 @@\n-second\n+patched\n");
  const task = (name: string) => path.join(root, ".build/codex", name);
  const read = (file: string) => readFileSync(path.join(root, ".build/codex", file), "utf8");
  const listed = (name: string) => readdirSync(path.join(task(name), "work")).sort();
  const inputs = {
    base: "HEAD",
    prompt: "prompt",
    brief: ["brief.md", "change.patch"],
    dependencies: ["node_modules", "absent"],
    prebuild: [["/bin/sh", "-c", "cat node_modules/tiny > built"]] as const,
  };
  return { root, task, read, listed, inputs };
}

test("tree patches only the named side, clones and builds only tree, and refuses reuse", async (t) => {
  if (loadSensitive(t, "git archive, patch, cp and prebuild")) return;
  const { root, task, read, listed, inputs } = fixture(t);
  const request = { ...inputs, kind: "tree" as const, treePatch: "change.patch" };
  await prepareTask(root, task("pair"), request);
  deepEqual(listed("pair"), ["AGENTS.md", "base", "brief", "tree"]);
  equal(read("pair/work/tree/file"), "patched\n");
  equal(read("pair/work/base/file"), "second\n");
  equal(read("pair/work/tree/built"), "dependency");
  equal(existsSync(path.join(task("pair"), "work/base/node_modules")), false);
  match(read("pair/work/AGENTS.md"), /diff -ru base\/src tree\/src[\s\S]*## Calibration/u);
  const retry = prepareTask(root, task("pair"), { ...inputs, kind: "tree" });
  await rejects(retry, { code: "task-exists" });
  equal(read("pair/work/tree/file"), "patched\n");
});

test("repo contains only the selected history, clean on task with no remote or scratch changes", async (t) => {
  if (loadSensitive(t, "git init, archive, commit and status")) return;
  const { root, task, read, listed, inputs } = fixture(t);
  for (const [name, older] of [
    ["single", undefined],
    ["pair", "HEAD~1"],
  ] as const) {
    await prepareTask(root, task(name), { ...inputs, kind: "repo", older });
    deepEqual(listed(name), ["AGENTS.md", "brief", "repo"]);
    const repo = path.join(task(name), "work/repo");
    equal(runGit(repo, "rev-list", "--count", "HEAD"), older ? "2" : "1");
    equal(runGit(repo, "branch", "--show-current"), "task");
    equal(runGit(repo, "remote"), "");
    equal(runGit(repo, "log", "-1", "--format=%an <%ae>"), "base <base@example.invalid>");
    equal(runGit(repo, "status", "--short"), "");
    equal(read(`${name}/work/repo/node_modules/tiny`), "dependency");
    match(read(`${name}/work/repo/.git/info/exclude`), /^\.review\/$/mu);
    match(read(`${name}/work/AGENTS.md`), /repo\/\.review\//u);
    equal(read(`${name}/work/repo/file`), "second\n");
    equal(existsSync(path.join(repo, "removed")), false);
    if (older) equal(runGit(repo, "show", "HEAD~1:file"), "first");
  }
});

test("read copies only committed files, scrubs prompt and brief and keeps patch bytes", async (t) => {
  if (loadSensitive(t, "git archive through wf codex prepare")) return;
  const { root, task, read, listed } = fixture(t);
  const bytes = Buffer.from([0xff, 0, 10, 13]);
  writeFileSync(path.join(root, "extra.patch"), bytes);
  const command =
    "codex prepare --task draft --kind read --base HEAD --prompt prompt --brief brief.md extra.patch";
  await runToolingCli(command.split(" "), root);
  const work = path.join(task("draft"), "work");
  deepEqual(listed("draft"), ["AGENTS.md", "brief", "tree"]);
  equal(read("draft/work/tree/file"), "second\n");
  equal(existsSync(path.join(work, "tree/node_modules")), false);
  equal(read("draft/prompt.txt"), "Read <dev> for agent-<id>");
  equal(read("draft/work/brief/brief.md"), "agent-<id> at <dev>");
  deepEqual(readFileSync(path.join(work, "brief/extra.patch")), bytes);
  match(read("draft/work/AGENTS.md"), /read-only writing task[\s\S]*## Output/u);
});
