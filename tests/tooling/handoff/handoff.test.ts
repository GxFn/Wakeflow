import { deepEqual, equal, match, ok } from "node:assert/strict";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { pathToFileURL } from "node:url";
import { checkHandoff } from "../../../tooling/handoff/handoff.js";
import { runGit } from "../../support/git-fixture.js";
import { disposableRoot } from "../../support/temp-root.js";
import { writeTextFile } from "../../support/write-tree.js";

/**
 * `wf handoff`（第 4 级，维护者工具）：只读交接检查单的十二项判定与整体状态，夹具是一次性 Git
 * 检出，`build:check` 由夹具脚本充当。整体状态的规则——显式 `--no-artifacts` 跳过的 build:check
 * 不计入，必需检查没能执行即 unavailable（退出码 2）——见 open-items W26。远端门与依赖审计两项由注入的
 * 读取替身给结果，不起 `gh`、不起 `npm audit`、不碰网络。登记簿一项用本仓库的生成器（open-items D31）。
 */

function git(root: string, args: readonly string[]): void {
  runGit(root, ...args);
}

const write = writeTextFile;

function fixture(t: TestContext): string {
  const root = disposableRoot(t, "wakeflow-handoff-");
  write(root, ".gitignore", ".build/\nnode_modules/\n");
  write(
    root,
    "package.json",
    `${JSON.stringify({ name: "handoff-fixture", version: "0.0.0", private: true, type: "module", scripts: { "build:check": "node check.mjs" } })}\n`,
  );
  write(root, "check.mjs", "process.exit(process.env.HANDOFF_FIXTURE_FAIL === '1' ? 1 : 0);\n");
  write(
    root,
    "docs/README.md",
    "| gate-log | active，最新节点 §13.1 | reviews/first.md | references/tools.md |\n",
  );
  write(root, "docs/progress/consolidation-gate-log.md", "### 13.1 first\n\nbody\n");
  write(root, "docs/reviews/first.md", "# first\n");
  write(root, "docs/references/tools.md", "# tools\n");
  write(root, "src/a.ts", "export const a = 1;\n");
  write(root, "tests/a.test.ts", "// synthetic\n");
  git(root, ["init", "--quiet"]);
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "fixture"]);
  return root;
}

function check(report: Awaited<ReturnType<typeof checkHandoff>>, name: string) {
  const found = report.checks.find((entry) => entry.name === name);
  if (found === undefined) throw new Error(`missing check ${name}`);
  return found;
}

test("干净的检出：各项检查通过，不运行 build:check 时该项为 unavailable、远端门读不到时标为未核对，整体仍通过", async (t) => {
  const root = fixture(t);
  const report = await checkHandoff(root, { artifacts: false });
  equal(report.status, "passed");
  equal(report.exitCode, 0);
  deepEqual(
    report.checks.map((entry) => [entry.name, entry.status]),
    [
      ["whitespace", "passed"],
      ["private-content", "passed"],
      ["artifacts", "unavailable"],
      ["version-bytes", "passed"],
      ["docs-pointers", "passed"],
      // 夹具没有登记簿的生成器：没有可核对的。
      ["register", "passed"],
      ["test-durations", "passed"],
      ["instructions-parity", "passed"],
      ["git", "passed"],
      // 夹具仓库没有 GitHub 远端：不起 gh，标为未核对，不计入整体。
      ["remote-gate", "unavailable"],
      // 夹具没有 .nvmrc：不比对。
      ["node-pin", "passed"],
      // 夹具没有锁文件：不起 npm audit，标为未核对，不计入整体。
      ["dependency-audit", "unavailable"],
    ],
  );
  deepEqual(check(report, "node-pin").details, ["no .nvmrc; nothing to compare"]);
  deepEqual(check(report, "dependency-audit").details, [
    "not checked: npm audit gave no report (no lockfile, registry unreachable or timeout)",
  ]);
  deepEqual(check(report, "remote-gate").details, [
    "not checked: gh is unavailable, not signed in, or offline",
  ]);
  deepEqual(check(report, "version-bytes").details, [
    "no assets/release/version.json; nothing to compare",
  ]);
  deepEqual(check(report, "test-durations").details, ["no tooling/testing/test-durations.json"]);
  deepEqual(check(report, "instructions-parity").details, ["no instruction files"]);
  match(
    check(report, "register").details.join("\n"),
    /^no tooling\/codegen\/.*; nothing to check$/u,
  );
  match(check(report, "git").details.join("\n"), /modified, 0 untracked/u);
});

test("register（open-items D31）：当前版本下的标记与生成块在进程内核对；版本号改了而条目没跟上即失败，问题只列前五条；生成器在而登记簿读不到是 unavailable", async (t) => {
  const root = fixture(t);
  // 生成器从本仓库原样复制。路径分段写：源文本里不出现资源边的提及词，改登记簿时就不会带上这个十几秒的
  // 文件；生成器的接口由它自己的测试钉住。
  const generator = path.join("tooling", "codegen", "open-items-register.mjs");
  write(root, generator, readFileSync(path.join(process.cwd(), generator), "utf8"));
  const versionInput = (version: string) =>
    `${JSON.stringify({ kind: "WakeflowReleaseVersion", schemaVersion: 1, version })}\n`;
  write(root, "assets/release/version.json", versionInput("1.4.13"));
  write(
    root,
    "docs/README.md",
    "| gate-log | active，最新节点 §13.1 | reviews/first.md | references/tools.md | references/open-items.md |\n",
  );
  const missing = await checkHandoff(root, { artifacts: false });
  equal(missing.status, "unavailable");
  equal(missing.exitCode, 2);
  deepEqual(check(missing, "register"), {
    name: "register",
    status: "unavailable",
    details: ["docs/references/open-items.md is unreadable"],
  });

  const tool = (await import(pathToFileURL(path.join(root, generator)).href)) as {
    readonly renderRegister: (text: string) => string;
  };
  const register = (entries: readonly string[]) =>
    tool.renderRegister(
      [
        "<!-- open-items:generated:start -->",
        "<!-- open-items:generated:end -->",
        "## A. 节",
        ...entries,
        "",
      ].join("\n"),
    );
  write(
    root,
    "docs/references/open-items.md",
    register(["- **A1** [低] 〔开放｜1.4.13 工具｜核心〕 排在当前版本的一个批次"]),
  );
  const sound = await checkHandoff(root, { artifacts: false });
  equal(sound.status, "passed");
  deepEqual(check(sound, "register"), {
    name: "register",
    status: "passed",
    details: ["docs/references/open-items.md is consistent under 1.4.13"],
  });

  // 开一版只改了版本输入：排在旧版本的条目让这一项失败（1.4.13 的开头就是这样红的）。
  write(root, "assets/release/version.json", versionInput("1.4.14"));
  const opened = check(await checkHandoff(root, { artifacts: false }), "register");
  equal(opened.status, "failed");
  match(
    opened.details[0] ?? "",
    /has 1 problem\(s\) under 1\.4\.14; node .* check --repo-root \./u,
  );
  match(opened.details[1] ?? "", /^A1 \(line \d+\): slot 1\.4\.13 工具 is earlier than/u);

  // 六条排到当前版本却没有批次词、生成块也没重建：七个问题，列前五条，其余数成一行。
  write(root, "assets/release/version.json", versionInput("1.4.13"));
  const sound13 = register(["- **A1** [低] 〔开放｜1.4.13 工具｜核心〕 排在当前版本的一个批次"]);
  const unworded = ["A2", "A3", "A4", "A5", "A6", "A7"].map(
    (id) => `- **${id}** [低] 〔开放｜1.4.13｜核心〕 没有批次词\n`,
  );
  write(root, "docs/references/open-items.md", `${sound13}${unworded.join("")}`);
  const broken = await checkHandoff(root, { artifacts: false });
  equal(broken.status, "failed");
  const details = check(broken, "register").details;
  match(details[0] ?? "", /has 7 problem\(s\) under 1\.4\.13/u);
  equal(details.length, 7);
  ok(details.slice(1, 6).every((line) => /^A[2-6] \(line \d+\): slot 1\.4\.13: /u.test(line)));
  equal(details[6], "… 2 more");
});

test("过期标记点名：脚手架占位、README 的（待填）按失败；最后一节写未提交而树里只有 docs 改动按 review", async (t) => {
  const root = fixture(t);
  write(
    root,
    "docs/progress/consolidation-gate-log.md",
    "### 13.1 first\n\nbody\n\n### 13.2 second（2026-10-09）\n\n<!-- §13.2 验证待填 -->\n\n本批未提交。\n",
  );
  write(
    root,
    "docs/README.md",
    "| gate-log | active，最新节点 §13.2（2026-10-09）；second（待填） | reviews/first.md | references/tools.md |\n",
  );
  const report = await checkHandoff(root, { artifacts: false });
  const docs = check(report, "docs-pointers");
  equal(docs.status, "failed");
  deepEqual(docs.details, [
    "gate log §13.2 still carries the scaffold placeholder 验证待填",
    "docs/README.md still says （待填）",
    "review §13.2 says 未提交 but only docs/ differ from HEAD; update it if the batch is committed",
  ]);
  // 树里有 docs 之外的改动时，"未提交"是当下的事实，不点名。
  write(root, "src/a.ts", "export const a = 2;\n");
  write(
    root,
    "docs/README.md",
    "| gate-log | active，最新节点 §13.2（2026-10-09）；second | reviews/first.md | references/tools.md |\n",
  );
  write(
    root,
    "docs/progress/consolidation-gate-log.md",
    "### 13.1 first\n\nbody\n\n### 13.2 second（2026-10-09）\n\n本批未提交。\n",
  );
  const current = await checkHandoff(root, { artifacts: false });
  equal(check(current, "docs-pointers").status, "passed");
  deepEqual(check(current, "docs-pointers").details, []);
});

test("退场条件表（open-items K25）：表里指向仓库内文件的链接逐个核对，机制的入口被删或改名时这一行被点名；外部链接与锚点不核对", async (t) => {
  const root = fixture(t);
  write(
    root,
    "docs/README.md",
    "| gate-log | active，最新节点 §13.1 | reviews/first.md | references/tools.md | references/retirement-conditions.md |\n",
  );
  write(
    root,
    "docs/references/retirement-conditions.md",
    [
      "| 机制 | 入口 |",
      "| --- | --- |",
      "| 还在 | [a.ts](../../src/a.ts)，说明见[工具](./tools.md#section) |",
      "| 外部 | [说明](https://example.invalid/page) 与 [本页](#top) |",
      "",
    ].join("\n"),
  );
  const present = await checkHandoff(root, { artifacts: false });
  equal(check(present, "docs-pointers").status, "passed");
  deepEqual(check(present, "docs-pointers").details, []);

  write(
    root,
    "docs/references/retirement-conditions.md",
    [
      "| 机制 | 入口 |",
      "| --- | --- |",
      "| 已删 | [gone.ts](../../src/gone.ts) |",
      "| 出了仓库 | [outside](../../../outside.md) |",
      "| 还在 | [a.ts](../../src/a.ts) |",
      "",
    ].join("\n"),
  );
  const broken = await checkHandoff(root, { artifacts: false });
  const docs = check(broken, "docs-pointers");
  equal(docs.status, "failed");
  deepEqual(docs.details, [
    "docs/references/retirement-conditions.md links to ../../../outside.md, which does not exist",
    "docs/references/retirement-conditions.md links to ../../src/gone.ts, which does not exist",
  ]);
});

test("耗时表覆盖按 review 点名缺口与消失的文件；指令文件除标题与 Host Boundary 一节外必须逐节相同", async (t) => {
  const root = fixture(t);
  write(
    root,
    "tooling/testing/test-durations.json",
    `${JSON.stringify({ durationsMs: { "tests/a.test.ts": 12, "tests/gone.test.ts": 3 } })}\n`,
  );
  write(root, "tests/new.test.ts", "// synthetic\n");
  const shared = "intro line\n\n## Scope\n\n- rule one\n\n";
  write(
    root,
    "CLAUDE.md",
    `# Instructions For Claude Code\n${shared}## Claude Code Host Boundary\n\n- tmux is an adapter\n\n## Handoff\n\n- summarize\n`,
  );
  write(
    root,
    "AGENTS.md",
    `# Instructions\n${shared}## Host Boundary\n\n- threads are an adapter\n\n## Handoff\n\n- summarize\n`,
  );
  const report = await checkHandoff(root, { artifacts: false });
  equal(report.status, "passed");
  deepEqual(check(report, "test-durations").details, [
    "review tests/new.test.ts has no measured duration (run wf timings apply after a full gate)",
    "review tests/gone.test.ts is in tooling/testing/test-durations.json but no longer exists",
  ]);
  deepEqual(check(report, "instructions-parity").details, []);
  write(
    root,
    "AGENTS.md",
    `# Instructions\n${shared}## Host Boundary\n\n- threads are an adapter\n\n## Handoff\n\n- summarize differently\n`,
  );
  const drifted = await checkHandoff(root, { artifacts: false });
  equal(drifted.status, "failed");
  deepEqual(check(drifted, "instructions-parity").details, [
    'section "Handoff" differs between CLAUDE.md and AGENTS.md',
  ]);
  write(root, "AGENTS.md", `# Instructions\n${shared}## Handoff\n\n- summarize\n\n## Extra\n\nx\n`);
  match(
    check(await checkHandoff(root, { artifacts: false }), "instructions-parity").details.join("\n"),
    /section headings differ/u,
  );
  write(root, "tooling/testing/test-durations.json", "{}\n");
  equal(
    check(await checkHandoff(root, { artifacts: false }), "test-durations").status,
    "unavailable",
  );
});

test("空白错误、本机路径、凭证样式、未索引文档与指针漂移各自点名；测试里的凭证只作 review", async (t) => {
  const root = fixture(t);
  const user = os.userInfo().username;
  write(root, "src/a.ts", "export const a = 1; \n");
  write(
    root,
    "notes.md",
    `see /Users/${user}/Documents/private\nAPI_KEY=abcdefghijklmnop12345678\n`,
  );
  write(
    root,
    "tests/b.test.ts",
    "const token = 'abcdefghijklmnop12345678';\nTOKEN=abcdefghijklmnop12345678\n",
  );
  write(root, "tests/c.test.ts", "const home = '/Users/someone/Workspace';\n");
  write(
    root,
    "notes-temp.md",
    "logs under /var/folders/xx/y\ntoken = process.env[TOKEN_VARIABLE]\n",
  );
  write(root, "docs/reviews/second.md", "# second\n");
  write(
    root,
    "docs/progress/consolidation-gate-log.md",
    "### 13.1 first\n\nbody\n\n### 13.2 second\n\nbody\n",
  );
  const report = await checkHandoff(root, { artifacts: false });
  equal(report.status, "failed");
  equal(report.exitCode, 1);
  const whitespace = check(report, "whitespace");
  equal(whitespace.status, "failed");
  match(whitespace.details.join("\n"), /src\/a\.ts:1: trailing whitespace/u);
  const privateContent = check(report, "private-content");
  equal(privateContent.status, "failed");
  deepEqual(privateContent.details, [
    "notes.md:1: machine-path",
    "notes.md:2: credential-assignment",
    "review notes-temp.md:1: temporary-path",
    "review tests/b.test.ts:1: credential-assignment",
    "review tests/b.test.ts:2: credential-assignment",
  ]);
  const docs = check(report, "docs-pointers");
  equal(docs.status, "failed");
  deepEqual(docs.details, [
    "docs/README.md points at §13.1 but the gate log ends at §13.2",
    "docs/reviews/second.md is not indexed in docs/README.md",
  ]);
});

test("build:check 在构建锁下真实运行：失败的脚本让制品项失败，日志留在 .build/handoff 下", async (t) => {
  const root = fixture(t);
  const passed = await checkHandoff(root, { artifacts: true });
  equal(check(passed, "artifacts").status, "passed");
  match(check(passed, "artifacts").details.join("\n"), /logs under \.build\/handoff\/run-/u);
  process.env.HANDOFF_FIXTURE_FAIL = "1";
  try {
    const failed = await checkHandoff(root, { artifacts: true });
    equal(check(failed, "artifacts").status, "failed");
    equal(failed.status, "failed");
  } finally {
    delete process.env.HANDOFF_FIXTURE_FAIL;
  }
  ok(check(passed, "git").details.some((line) => line.startsWith("branch ")));
});

test("必需的 build:check 没能执行（等锁前已取消、构建锁一直被占用）时该项 unavailable 并让整体 unavailable、退出码 2；只有显式 --no-artifacts 才不计入", async (t) => {
  const root = fixture(t);
  const controller = new AbortController();
  controller.abort();
  const cancelled = await checkHandoff(root, { artifacts: true, signal: controller.signal });
  equal(cancelled.status, "unavailable");
  equal(cancelled.exitCode, 2);
  deepEqual(check(cancelled, "artifacts"), {
    name: "artifacts",
    status: "unavailable",
    details: [
      "build:check did not run (build-lock-aborted); the handoff is unavailable until it runs",
    ],
  });
  // 另一条活着的进程持有夹具的构建锁：等待预算为零时立即报 busy，同样不能当作通过。
  write(
    root,
    ".build/locks/build.lock/owner.json",
    `${JSON.stringify({ pid: process.pid, token: "fixture-holder", command: "fixture" })}\n`,
  );
  const timeout = process.env.WAKEFLOW_BUILD_LOCK_TIMEOUT_SECONDS;
  process.env.WAKEFLOW_BUILD_LOCK_TIMEOUT_SECONDS = "0";
  try {
    const busy = await checkHandoff(root, { artifacts: true });
    equal(busy.status, "unavailable");
    equal(busy.exitCode, 2);
    match(check(busy, "artifacts").details.join("\n"), /did not run \(build-lock-busy\)/u);
  } finally {
    if (timeout === undefined) delete process.env.WAKEFLOW_BUILD_LOCK_TIMEOUT_SECONDS;
    else process.env.WAKEFLOW_BUILD_LOCK_TIMEOUT_SECONDS = timeout;
  }
  const skipped = await checkHandoff(root, { artifacts: false });
  equal(skipped.status, "passed");
  equal(skipped.exitCode, 0);
  match(check(skipped, "artifacts").details.join("\n"), /skipped on request \(--no-artifacts\)/u);
});

test("version-bytes（ADR-0021）：当前版本的 tag 存在时比较两份制品清单的文件摘要，同版本改字节必须先 bump；没有 tag 只记录未比较", async (t) => {
  const root = fixture(t);
  const manifest = (sha: string) =>
    `${JSON.stringify({ kind: "WakeflowPluginArtifactManifest", version: "1.2.3", files: [{ path: "lib/a.js", sha256: sha }] })}\n`;
  const versionInput = (version: string) =>
    `${JSON.stringify({ kind: "WakeflowReleaseVersion", schemaVersion: 1, version })}\n`;
  write(root, "assets/release/version.json", versionInput("1.2.3"));
  write(
    root,
    "plugins/codex-wakeflow/artifact-manifest.json",
    manifest(`sha256:${"a".repeat(64)}`),
  );
  write(
    root,
    "plugins/claude-code-wakeflow/artifact-manifest.json",
    manifest(`sha256:${"b".repeat(64)}`),
  );
  git(root, ["add", "."]);
  git(root, ["commit", "-qm", "release bytes"]);
  const untagged = check(await checkHandoff(root, { artifacts: false }), "version-bytes");
  equal(untagged.status, "passed");
  match(untagged.details.join("\n"), /tag v1\.2\.3 is absent locally/u);

  git(root, ["tag", "v1.2.3"]);
  deepEqual(check(await checkHandoff(root, { artifacts: false }), "version-bytes"), {
    name: "version-bytes",
    status: "passed",
    details: ["artifact bytes match v1.2.3"],
  });

  // 同一版本号下改了一个文件的字节：失败并点名清单、文件与要做的 bump。
  write(
    root,
    "plugins/codex-wakeflow/artifact-manifest.json",
    manifest(`sha256:${"c".repeat(64)}`),
  );
  const changed = check(await checkHandoff(root, { artifacts: false }), "version-bytes");
  equal(changed.status, "failed");
  match(
    changed.details.join("\n"),
    /plugins\/codex-wakeflow\/artifact-manifest\.json: 1 file\(s\) differ from v1\.2\.3 \(lib\/a\.js\); bump assets\/release\/version\.json/u,
  );

  // bump 之后当前版本没有 tag：回到"未比较"，新字节可以继续提交。
  write(root, "assets/release/version.json", versionInput("1.2.4"));
  equal(check(await checkHandoff(root, { artifacts: false }), "version-bytes").status, "passed");
});

test("remote-gate（open-items C12）：当前分支在远端的门是红的即失败并点名提交，绿的与进行中通过，没有运行或读不到是未核对且不拦交接", async (t) => {
  const root = fixture(t);
  const branch = "main";
  git(root, ["branch", "-M", branch]);
  const run = (
    conclusion: string | null,
    status = "completed",
    createdAt = "2026-11-14T02:00:00Z",
  ) => ({
    headSha: "a".repeat(40),
    headBranch: branch,
    event: "push",
    status,
    conclusion,
    createdAt,
  });
  const asked: unknown[] = [];
  const withRuns = async (runs: readonly ReturnType<typeof run>[] | null) =>
    checkHandoff(root, {
      artifacts: false,
      readRemoteGate: (_root, query) => {
        asked.push(query);
        return runs;
      },
    });

  const red = await withRuns([run("failure")]);
  equal(red.status, "failed");
  equal(red.exitCode, 1);
  deepEqual(check(red, "remote-gate").details, [
    "the remote gate for main is failure at aaaaaaaa; read that run before pushing more",
  ]);
  deepEqual(asked, [{ branch }]);

  // 最近的一次说了算：更早的绿不遮住后来的红，更早的红也不拖住后来的绿。
  const laterGreen = await withRuns([
    run("failure", "completed", "2026-11-13T02:00:00Z"),
    run("success", "completed", "2026-11-14T02:00:00Z"),
  ]);
  equal(laterGreen.status, "passed");
  deepEqual(check(laterGreen, "remote-gate").details, [
    "the remote gate for main is green at aaaaaaaa",
  ]);
  const pending = await withRuns([run(null, "in_progress")]);
  equal(check(pending, "remote-gate").status, "passed");
  match(check(pending, "remote-gate").details.join(""), /in progress/u);

  for (const runs of [[], null] as const) {
    const unchecked = await withRuns(runs);
    equal(unchecked.status, "passed");
    equal(check(unchecked, "remote-gate").status, "unavailable");
    match(check(unchecked, "remote-gate").details.join(""), /^not checked: /u);
  }
});

test("node-pin（open-items D14）：正在运行的 Node 与 .nvmrc 一致通过，不一致即失败并说出两个版本，没有开关", async (t) => {
  const root = fixture(t);
  const running = process.versions.node;
  write(root, ".nvmrc", `${running}\n`);
  const pinned = await checkHandoff(root, { artifacts: false });
  equal(pinned.status, "passed");
  deepEqual(check(pinned, "node-pin"), {
    name: "node-pin",
    status: "passed",
    details: [`Node ${running} is the version .nvmrc pins`],
  });

  write(root, ".nvmrc", "0.0.1\n");
  const allow = process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;
  // 整门的开关不管交接清单：这一项报告事实。
  process.env.WAKEFLOW_ALLOW_UNPINNED_NODE = "1";
  try {
    const other = await checkHandoff(root, { artifacts: false });
    equal(other.status, "failed");
    equal(other.exitCode, 1);
    deepEqual(check(other, "node-pin"), {
      name: "node-pin",
      status: "failed",
      details: [
        `this is Node ${running}; .nvmrc pins 0.0.1: run the checks and the gate on the pinned version`,
      ],
    });
  } finally {
    if (allow === undefined) delete process.env.WAKEFLOW_ALLOW_UNPINNED_NODE;
    else process.env.WAKEFLOW_ALLOW_UNPINNED_NODE = allow;
  }
});

test("dependency-audit：随制品发出的依赖有通告即失败并按严重程度报数，只在开发依赖里的通过并按 review 列出，读不到是未核对且不拦交接", async (t) => {
  const root = fixture(t);
  const none = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
  const asked: string[] = [];
  const withAudit = (result: { all: typeof none; shipped: typeof none } | null) =>
    checkHandoff(root, {
      artifacts: false,
      readDependencyAudit: (directory) => {
        asked.push(directory);
        return result;
      },
    });

  const clean = await withAudit({ all: none, shipped: none });
  equal(clean.status, "passed");
  deepEqual(check(clean, "dependency-audit"), {
    name: "dependency-audit",
    status: "passed",
    details: ["npm audit reports no vulnerabilities"],
  });
  deepEqual(asked, [root]);

  // 只在开发依赖里：通过，列出来供查看（1.4.6 开头清点里 MCP 客户端、js-yaml、smol-toml 那一类）。
  const developmentOnly = await withAudit({
    all: { ...none, high: 1, moderate: 2 },
    shipped: none,
  });
  equal(developmentOnly.status, "passed");
  equal(developmentOnly.exitCode, 0);
  deepEqual(check(developmentOnly, "dependency-audit"), {
    name: "dependency-audit",
    status: "passed",
    details: [
      "review npm audit reports 3 (1 high, 2 moderate) in development dependencies only; run npm audit for the advisories",
    ],
  });

  // 发出去的依赖里有：失败；整棵树里多出来的那部分仍按 review 另列。
  const shipped = await withAudit({
    all: { ...none, high: 4, moderate: 2 },
    shipped: { ...none, high: 3 },
  });
  equal(shipped.status, "failed");
  equal(shipped.exitCode, 1);
  deepEqual(check(shipped, "dependency-audit"), {
    name: "dependency-audit",
    status: "failed",
    details: [
      "npm audit reports 3 (3 high) in dependencies that ship in the artifacts; run npm audit --omit=dev for the advisories",
      "review npm audit reports 3 (1 high, 2 moderate) in development dependencies only; run npm audit for the advisories",
    ],
  });
  // 发出去的依赖里任何一条都算，不分等级。
  const low = await withAudit({ all: { ...none, info: 1 }, shipped: { ...none, info: 1 } });
  equal(check(low, "dependency-audit").status, "failed");
  equal(check(low, "dependency-audit").details.length, 1);

  const unchecked = await withAudit(null);
  equal(unchecked.status, "passed");
  equal(unchecked.exitCode, 0);
  equal(check(unchecked, "dependency-audit").status, "unavailable");
  match(check(unchecked, "dependency-audit").details.join(""), /^not checked: /u);
});
