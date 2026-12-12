/** Level 4 (tooling). Collaboration §6 fixes the sandbox inputs and the post-run log review. */
import { deepEqual, doesNotMatch, equal, match } from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { scrub } from "../../../tooling/codex/prepare.js";
import {
  CODEX_BIN,
  cleanEnvironment,
  execArgs,
  manifestsAbove,
  permissionProfile,
} from "../../../tooling/codex/profile.js";
import { scanTask } from "../../../tooling/codex/scan.js";
import { disposableRoot } from "../../support/temp-root.js";

test("wfcopy allows Node, OpenSSL and ancestor manifests above the workspace", (t) => {
  const root = disposableRoot(t, "wf-manifests-");
  const work = path.join(root, "gap/task/work");
  mkdirSync(work, { recursive: true });
  const parents = [path.join(root, "gap/task/package.json"), path.join(root, "package.json")];
  for (const file of [...parents, path.join(work, "package.json")]) writeFileSync(file, "{}");
  deepEqual(
    manifestsAbove(work).filter((file) => file.startsWith(root)),
    parents,
  );
  equal(
    permissionProfile("/node", ["/outer/a/package.json", "/outer/package.json"]),
    'permissions.wfcopy={extends=":workspace", filesystem={":root"="deny", ":minimal"="read", "/node"="read", "/System/Library/OpenSSL"="read", "/outer/a/package.json"="read", "/outer/package.json"="read"}}',
  );
});

test("exec selects only the restricted profile and the requested model and effort", () => {
  equal(CODEX_BIN, path.join(path.dirname(process.execPath), "codex"));
  const args = execArgs("/task", "example", "high", "profile");
  const expected =
    "exec --ignore-user-config -m example -c model_reasoning_effort=high " +
    '-c project_root_markers=[] -c default_permissions="wfcopy" -c profile ' +
    "--skip-git-repo-check --color never -C /task/work -o /task/last-message.md --json";
  deepEqual(args, expected.split(" "));
  doesNotMatch(
    args.join(" "),
    /--sandbox|--trust|--approve-for-me|--dangerously-|danger-full-access/u,
  );
});

test("the child environment contains exactly the task settings and caller identity", () => {
  const caller = {
    HOME: "/sample",
    USER: "fixture",
    LOGNAME: "login",
    EXTRA: "drop",
    PATH: "/bad",
  };
  deepEqual(cleanEnvironment("/task", "/node", caller), {
    HOME: "/sample",
    USER: "fixture",
    LOGNAME: "login",
    SHELL: "/bin/zsh",
    TERM: "dumb",
    LANG: "en_US.UTF-8",
    TMPDIR: "/tmp",
    PATH: "/node/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin",
    GIT_CEILING_DIRECTORIES: "/task",
    GIT_CONFIG_GLOBAL: "/dev/null",
    npm_config_cache: "/task/work/.npm-cache",
    npm_config_userconfig: "/dev/null",
    npm_config_update_notifier: "false",
  });
  equal(cleanEnvironment("/task", "/node", { TMPDIR: "/scratch" }).TMPDIR, "/scratch");
});

test("scrubbing replaces the development path before its home prefix and both agent forms", () => {
  equal(scrub("[/private/tmp/claude-123/a/b]", "/dev", "/private"), "[<scratch>]");
  equal(
    scrub(
      "/example/dev/a /example/b agent-a0123456789 worktree-agent-aabcdef012345 a0123456789abcdef",
      "/example/dev",
      "/example",
    ),
    "<dev>/a <home>/b agent-<id> agent-<id> <agent>",
  );
});

test("scan counts completed commands once, sums turns and exposes only redacted command context", (t) => {
  const root = disposableRoot(t, "wf-scan-");
  const item = {
    id: "sample-item",
    type: "command_execution",
    command:
      "/bin/sh -lc 'cd ../../demo && env | cat /Users/example/file /etc/hosts /private/tmp/test /Users/example/.nvm/versions/node/x'",
    aggregated_output: "sample-output",
    exit_code: 3,
  };
  const events = [
    { type: "thread.started", thread_id: "sample-thread" },
    { type: "item.started", item },
    { type: "item.completed", item },
    { type: "turn.completed", usage: { input_tokens: 11, output_tokens: 2 } },
    {
      type: "item.completed",
      item: { ...item, command: `cat ../agent-a0123456789 sample-secret ${"x".repeat(200)}` },
    },
    { type: "turn.completed", usage: { input_tokens: 4, output_tokens: 1 } },
  ];
  writeFileSync(path.join(root, "events.jsonl"), events.map((e) => JSON.stringify(e)).join("\n"));
  writeFileSync(path.join(root, "run.json"), '{"minutes":1.5}');
  const env = {
    KEY: "short",
    API_TOKEN: "sample-secret",
    PASSWORD: "another-value",
    OTHER: "sample-output",
  };
  const report = scanTask(root, false, env);
  equal("commands" in report, false);
  deepEqual(report.kinds, {
    "thread.started": 1,
    "item.started": 1,
    "item.completed": 2,
    "turn.completed": 2,
  });
  deepEqual(report.usage, { input_tokens: 15, output_tokens: 3 });
  equal(report.minutes, 1.5);
  equal(report.commandsRun, 2);
  deepEqual(report.outside, { "~/file": 1, "/etc/hosts": 1, "<relative climb>": 1 });
  equal(report.climbs.length, 3);
  match(report.climbs[0] ?? "", /cd \.\.\/\.\.\/demo/u);
  equal(report.environmentPrinters, 1);
  equal(report.sensitiveValues, 2);
  equal(report.valuesFound, 1);
  const listed = scanTask(root, true, env);
  equal(listed.commands?.[0]?.outputSize, item.aggregated_output.length);
  equal(listed.commands?.[0]?.exitCode, 3);
  equal(listed.commands?.[1]?.command.length, 170);
  doesNotMatch(JSON.stringify(listed), /sample-|Users|agent-a/u);
});
