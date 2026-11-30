/**
 * 级别 3（公共工具）：用量记录不改变任何判断（ADR-0034），在 fresh-initialize 之后的预备工作区上。
 *
 * 用量文件的位置是这项设计里唯一的硬约束，这里把它钉住：维护计划的摘要盖住 `.wakeflow-local/runtime` 自己
 * 与它每个直接子节点，所以在 `hosts/<host>/observations/usage/` 里建目录、建文件、追加，核心布局检查的摘要
 * 都不变，私有模式普查仍是 `current`；而同样的东西放在 `runtime/` 的直接子目录里，摘要就变了。经真实的入口
 * 再走一遍生产里一定会发生的次序——reconcile 的 preview 自己那一行落盘之后才 apply——apply 照样完成；
 * `wakeflow_verify` 的各道门在有没有这份文件时逐一相同。
 */
import { deepEqual, equal, notEqual } from "node:assert/strict";
import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { MAINTAIN_WORKSPACE_TOOL } from "../../src/capabilities/workspace/tool.js";
import { createWakeflowMcpServer } from "../../src/entrypoints/wakeflow-public-mcp-server.js";
import { createToolUsageRecorder } from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import {
  hostObservationsRootRef,
  hostUsageRecordsRootRef,
  WAKEFLOW_LOCAL_RUNTIME_ROOT_REF,
} from "../../src/kernel/layout.js";
import { inspectWakeflowPrivateModes } from "../../src/workspace/maintenance/wakeflow-private-mode-census.js";
import { inspectWakeflowWorkspaceCoreLayout } from "../../src/workspace/maintenance/wakeflow-workspace-core-layout-inspection.js";
import { createMinimalWakeflowFreshConfigSelection } from "../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { runGit } from "../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../support/prepared-workspace.js";
import { connectWakeflowMcpServerForTest } from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

const HOST = CODEX_TEST_HOST_RUNTIME.current.hostId;

const workspaceStore = createPreparedWorkspaceStore<undefined, undefined>({
  prefix: "wakeflow-usage-neutrality-",
  keyOf: () => "fresh",
  build: async (base) => {
    const root = path.join(base, "Workspace");
    mkdirSync(root);
    runGit(root, "init", "--quiet");
    const selection = createMinimalWakeflowFreshConfigSelection();
    (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
    const fresh = { root, action: "fresh-initialize", request: { selection } } as const;
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...fresh,
      mode: "preview",
    });
    if (preview.mode !== "preview" || preview.planDigest === null) {
      throw new Error("Expected a ready fresh plan.");
    }
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...fresh,
      mode: "apply",
      planDigest: preview.planDigest,
    });
    return undefined;
  },
});

interface Workspace {
  readonly root: string;
  readonly observations: string;
  readonly usage: string;
}

async function workspace(t: TestContext): Promise<Workspace> {
  const prepared = await workspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  const root = path.join(prepared.fixtureRoot, "Workspace");
  return {
    root,
    observations: path.join(root, ...hostObservationsRootRef(HOST).split("/")),
    usage: path.join(root, ...hostUsageRecordsRootRef(HOST).split("/")),
  };
}

async function client(t: TestContext) {
  const connection = await connectWakeflowMcpServerForTest(
    createWakeflowMcpServer(CODEX_TEST_HOST_RUNTIME, "1.0.0-test"),
  );
  t.after(connection.close);
  return connection.client;
}

function usageLines(usage: string): readonly Record<string, unknown>[] {
  return readdirSync(usage)
    .sort()
    .flatMap((name) => readFileSync(path.join(usage, name), "utf8").split("\n"))
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

test("在 observations/usage 里建目录、建文件、追加：核心布局摘要不变，私有模式仍是 current", async (t) => {
  const { root, observations, usage } = await workspace(t);
  const rooted = await RootedDirectory.open(root);
  t.after(() => rooted.close());
  const digest = async () => (await inspectWakeflowWorkspaceCoreLayout(rooted)).inspectionDigest;
  const before = await digest();
  // 初始化之后的工作区还没有 observations：它由第一条 hook 记录建出，同样不在摘要盖住的那一层。
  equal(statSync(observations, { throwIfNoEntry: false }), undefined);
  mkdirSync(observations, { mode: 0o700 });
  equal(await digest(), before);
  const recorder = createToolUsageRecorder(HOST, { role: null, version: "1.4.6" });
  const call = {
    tool: "wakeflow_status",
    request: {},
    outcome: { ok: true, result: {} },
    milliseconds: 1,
  } as const;
  await recorder.record(root, call);
  equal(usageLines(usage).length, 1);
  equal(await digest(), before);
  await recorder.record(root, call);
  equal(usageLines(usage).length, 2);
  equal(await digest(), before);
  equal((await inspectWakeflowPrivateModes(rooted)).status, "current");
  // 对照：同样的目录放在 runtime 的直接子节点上，摘要就变了——逐次调用的记录不能放在那一层。
  mkdirSync(path.join(root, ...WAKEFLOW_LOCAL_RUNTIME_ROOT_REF.split("/"), "usage"), {
    mode: 0o700,
  });
  notEqual(await digest(), before);
});

test("reconcile 的 preview 自己那一行落盘之后才 apply：apply 照样完成，两次调用各有一行", async (t) => {
  const { root, observations, usage } = await workspace(t);
  mkdirSync(observations, { mode: 0o700 });
  // 让 reconcile 有事可做：私有树的根放宽了，计划是把模式收回来。
  chmodSync(path.join(root, ".wakeflow-local"), 0o755);
  const mcp = await client(t);
  const reconcile = { root, action: "reconcile", request: {} } as const;
  const preview = await mcp.callTool({
    name: "wakeflow_maintain_workspace",
    arguments: { ...reconcile, mode: "preview" },
  });
  equal(preview.isError, undefined);
  const plan = preview.structuredContent as { status: string; planDigest: string };
  equal(plan.status, "ready");
  // preview 返回时它自己的那一行已经在盘上：usage 目录与月文件都是这次 preview 之后才有的。
  equal(usageLines(usage).length, 1);
  const applied = await mcp.callTool({
    name: "wakeflow_maintain_workspace",
    arguments: { ...reconcile, mode: "apply", planDigest: plan.planDigest },
  });
  equal(applied.isError, undefined);
  equal((applied.structuredContent as { status: string }).status, "completed");
  equal(statSync(path.join(root, ".wakeflow-local")).mode & 0o777, 0o700);
  deepEqual(
    usageLines(usage).map((line) => [line.op, line.ok, line.status]),
    [
      ["mode=preview,action=reconcile", true, "ready"],
      ["mode=apply,action=reconcile", true, "completed"],
    ],
  );
});

test("verify 的各道门在有没有用量文件时逐一相同", async (t) => {
  const { root, observations, usage } = await workspace(t);
  const mcp = await client(t);
  const gates = async (): Promise<unknown> => {
    const result = await mcp.callTool({ name: "wakeflow_verify", arguments: { root } });
    equal(result.isError, undefined);
    return (result.structuredContent as { gates: unknown }).gates;
  };
  const without = await gates();
  equal(statSync(usage, { throwIfNoEntry: false }), undefined);
  mkdirSync(observations, { mode: 0o700 });
  const withObservations = await gates();
  // 上一次 verify 自己写下了第一行；再跑两次，文件在长，门不变。
  equal(usageLines(usage).length, 1);
  deepEqual(await gates(), withObservations);
  deepEqual(await gates(), withObservations);
  deepEqual(withObservations, without);
  equal(usageLines(usage).length, 3);
});
