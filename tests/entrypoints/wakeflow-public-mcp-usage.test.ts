/**
 * 级别 3（公共工具）：公共 MCP 入口给每次调用追加的用量记录（ADR-0034），经内存 Transport 的官方客户端。
 *
 * 入口是唯一恰好看见每次公共调用一次的地方，所以这里钉住的是"每种结局各一行"与"记录从不改变结果"：成功、
 * 拒绝、`unexpected`（另有一条事故记录）、被角色门拒绝、被取消的调用，各写下预期的那一行；宿主的
 * `observations` 不在时不写也不建目录；记录写不进去（月文件的位置是个目录、目录只读）时，调用返回的文本与
 * 能写时逐字节相同。工具的运行按名字换成替身，目录、请求 Schema 与入口都是真的。
 *
 * 1.4.12 从结果里抄的四样（ADR-0034 的 2026-12-07 补记）：窗口 inspect、status 与登记这一例不换替身，真的工具在窗口
 * 判断的一次性工作区（`window-judgment-workspace.fixture.ts`，一个主 pod 与一个工作树 pod）上经入口跑，行里的槽对照
 * 配置文件；导入的计数、不认得的前沿与没有 `next` 的结果用替身。
 */
import { deepEqual, equal, match, ok, rejects } from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../src/capabilities/endpoint/tool.js";
import { STATUS_TOOL } from "../../src/capabilities/observation/tool.js";
import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import type { WakeflowToolName } from "../../src/contracts/vocabulary/wakeflow-tool-names.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { createWakeflowMcpServer } from "../../src/entrypoints/wakeflow-public-mcp-server.js";
import { filesystemMutation } from "../../src/foundation/filesystem/filesystem-mutation.js";
import { OperationAbortedError } from "../../src/foundation/node/abort-signal.js";
import { fail, WakeflowError } from "../../src/kernel/error.js";
import {
  hostObservationsRootRef,
  hostUsageRecordsRootRef,
  WAKEFLOW_INCIDENTS_ROOT_REF,
} from "../../src/kernel/layout.js";
import {
  createJudgmentWorkspace,
  judgmentWindow,
  writeJudgmentRecord,
} from "../capabilities/observation/window-judgment-workspace.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import { disposableRoot } from "../support/temp-root.js";
import {
  connectWakeflowMcpServerForTest,
  connectWakeflowMcpTestClient,
  wakeflowMcpTextContent,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

const HOST = CODEX_TEST_HOST_RUNTIME.current.hostId;
const DEMAND = "demand_11111111-1111-4111-8111-111111111111";
const MONTH_FILE = /^calls-\d{4}-\d{2}\.jsonl$/u;

interface Workspace {
  readonly root: string;
  readonly host: string;
  readonly usage: string;
}

/** 一个只有私有运行时骨架的一次性工作区；`observations` 给了才建（它是窗口启动之后才有的）。 */
function workspace(t: TestContext, observations = true): Workspace {
  const root = disposableRoot(t, "wakeflow-mcp-usage-");
  const host = path.join(root, ".wakeflow-local", "runtime", "hosts", HOST);
  mkdirSync(path.join(host, "identity"), { recursive: true, mode: 0o700 });
  if (observations) {
    mkdirSync(path.join(root, ...hostObservationsRootRef(HOST).split("/")), { mode: 0o700 });
  }
  return { root, host, usage: path.join(root, ...hostUsageRecordsRootRef(HOST).split("/")) };
}

function usageLines(usage: string): readonly Record<string, unknown>[] {
  if (!existsSync(usage)) return [];
  return readdirSync(usage)
    .filter((name) => MONTH_FILE.test(name) && statSync(path.join(usage, name)).isFile())
    .sort()
    .flatMap((name) => readFileSync(path.join(usage, name), "utf8").split("\n"))
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

/** 一行里随时间变的两项单独核对，其余原样返回。 */
function stable(line: Record<string, unknown> | undefined): Record<string, unknown> {
  ok(line !== undefined, "expected a usage line");
  const { at, ms, ...rest } = line;
  match(String(at), /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u);
  ok(typeof ms === "number" && Number.isSafeInteger(ms) && ms >= 0);
  return rest;
}

test("成功的调用：一行，带操作、结果的 status 与 Demand id，结果原样返回", async (t) => {
  const { root, usage } = workspace(t);
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_create_demand: async () => ({ status: "ready", demandId: DEMAND, note: "kept" }),
  });
  const result = await client.callTool({
    name: "wakeflow_create_demand",
    arguments: { root, mode: "apply", title: "A title that must not be recorded" },
  });
  equal(result.isError, undefined);
  deepEqual(result.structuredContent, { status: "ready", demandId: DEMAND, note: "kept" });
  const lines = usageLines(usage);
  equal(lines.length, 1);
  deepEqual(stable(lines[0]), {
    v: 1,
    tool: "wakeflow_create_demand",
    op: "mode=apply",
    ok: true,
    status: "ready",
    demand: DEMAND,
    version: null,
  });
});

test("被拒绝的调用：一行，带错误信封里的 code 与 reason；没有事故记录", async (t) => {
  const { root, usage } = workspace(t);
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_prepare_delivery: async () =>
      fail("precondition-failed", "hook-evidence-missing", "$request.targetTaskId", {
        details: { blocker: "hook-evidence-missing" },
      }),
  });
  const result = await client.callTool({
    name: "wakeflow_prepare_delivery",
    arguments: { root, demandId: DEMAND },
  });
  equal(result.isError, true);
  deepEqual(usageLines(usage).map(stable), [
    {
      v: 1,
      tool: "wakeflow_prepare_delivery",
      ok: false,
      code: "precondition-failed",
      reason: "hook-evidence-missing",
      demand: DEMAND,
      version: null,
    },
  ]);
  equal(existsSync(path.join(root, ...WAKEFLOW_INCIDENTS_ROOT_REF.split("/"))), false);
});

test("unexpected 的调用：一行，另有一条事故记录；事故 id 不进这一行", async (t) => {
  const { root, usage } = workspace(t);
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_verify: async () => {
      throw new Error(`could not read ${root}/private.txt`);
    },
  });
  t.mock.method(process.stderr, "write", () => true);
  const result = await client.callTool({ name: "wakeflow_verify", arguments: { root } });
  equal(result.isError, true);
  const envelope = JSON.parse(wakeflowMcpTextContent(result)) as {
    error: { code: string; reason: string; details: { incidentId: string } };
  };
  equal(envelope.error.code, "unexpected");
  const lines = usageLines(usage);
  deepEqual(lines.map(stable), [
    {
      v: 1,
      tool: "wakeflow_verify",
      ok: false,
      code: "unexpected",
      reason: envelope.error.reason,
      version: null,
    },
  ]);
  equal(JSON.stringify(lines).includes(envelope.error.details.incidentId), false);
  equal(readdirSync(path.join(root, ...WAKEFLOW_INCIDENTS_ROOT_REF.split("/"))).length, 1);
});

test("被角色门拒绝的调用：工具没有运行，仍然记下一行", async (t) => {
  const { root, usage } = workspace(t);
  let ran = 0;
  const client = await connectWakeflowMcpTestClient(
    t,
    {
      wakeflow_complete_demand: async () => {
        ran += 1;
        return {};
      },
    },
    {
      authorizeCall: async () =>
        fail("precondition-failed", "tool-not-for-role", "$caller", {
          details: { role: "product", tool: "wakeflow_complete_demand" },
        }),
    },
  );
  const result = await client.callTool({
    name: "wakeflow_complete_demand",
    arguments: { root, demandId: DEMAND, mode: "preview" },
  });
  equal(result.isError, true);
  equal(ran, 0);
  deepEqual(usageLines(usage).map(stable), [
    {
      v: 1,
      tool: "wakeflow_complete_demand",
      op: "mode=preview",
      ok: false,
      code: "precondition-failed",
      reason: "tool-not-for-role",
      demand: DEMAND,
      version: null,
    },
  ]);
});

test("被取消的调用：客户端不再等回复，这次调用照样记下一行", async (t) => {
  const { root, usage } = workspace(t);
  const started = Promise.withResolvers<void>();
  const appended = Promise.withResolvers<void>();
  const openAppend = filesystemMutation.openAppend;
  t.mock.method(
    filesystemMutation,
    "openAppend",
    async (target: string, flags: number, mode: number) => {
      const handle = await openAppend.call(filesystemMutation, target, flags, mode);
      const close = handle.close.bind(handle);
      t.mock.method(handle, "close", async () => {
        await close();
        appended.resolve();
      });
      return handle;
    },
  );
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async (_host, _request, execution) => {
      const signal = execution?.signal;
      ok(signal !== undefined);
      started.resolve();
      await new Promise<void>((resolve) => {
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      throw new OperationAbortedError();
    },
  });
  // 被取消的调用以 io-failure/aborted 收场，入口照例为它留一条事故记录并向 stderr 写一行。
  t.mock.method(process.stderr, "write", () => true);
  const controller = new AbortController();
  const cancelled = rejects(
    client.callTool(
      { name: "wakeflow_status", arguments: { root, demandId: DEMAND, detail: "summary" } },
      { signal: controller.signal },
    ),
  );
  await started.promise;
  controller.abort();
  await cancelled;
  await appended.promise;
  deepEqual(usageLines(usage).map(stable), [
    {
      v: 1,
      tool: "wakeflow_status",
      op: "detail=summary",
      ok: false,
      code: "io-failure",
      reason: "aborted",
      demand: DEMAND,
      version: null,
    },
  ]);
});

test("启动时认出的角色与制品版本写进每一行", async (t) => {
  const { root, usage } = workspace(t);
  const run = async () => ({});
  const tools = WAKEFLOW_PUBLIC_TOOLS.map((tool) =>
    tool.name === "wakeflow_status" ? Object.freeze({ ...tool, run }) : tool,
  );
  const runtime = Object.freeze({
    ...CODEX_TEST_HOST_RUNTIME,
    artifact: Object.freeze({
      version: "9.9.9",
      manifestDigest: null,
      readCurrentManifestDigest: () => null,
      assertUnchanged: () => undefined,
    }),
  });
  const connection = await connectWakeflowMcpServerForTest(
    createWakeflowMcpServer(runtime, "1.0.0-test", "product", tools),
  );
  t.after(connection.close);
  await connection.client.callTool({ name: "wakeflow_status", arguments: { root } });
  deepEqual(usageLines(usage).map(stable), [
    { v: 1, tool: "wakeflow_status", ok: true, role: "product", version: "9.9.9" },
  ]);
});

test("observations 不在：不写，也不在宿主目录里建任何东西", async (t) => {
  const { root, host } = workspace(t, false);
  const client = await connectWakeflowMcpTestClient(t, { wakeflow_status: async () => ({}) });
  equal(
    (await client.callTool({ name: "wakeflow_status", arguments: { root } })).isError,
    undefined,
  );
  deepEqual(readdirSync(host), ["identity"]);
});

test("没有 root 或 root 不是目录的请求：结果照旧，什么都不写", async (t) => {
  const { root, host } = workspace(t);
  const client = await connectWakeflowMcpTestClient(t, { wakeflow_status: async () => ({}) });
  for (const value of [undefined, 42, "relative", path.join(root, "absent")]) {
    const result = await client.callTool({
      name: "wakeflow_status",
      arguments: value === undefined ? {} : { root: value },
    });
    equal(result.isError, undefined);
  }
  deepEqual(readdirSync(host).sort(), ["identity", "observations"]);
});

test("窗口 inspect 的一行带配置槽与判断，status 与登记的一行带 next 与责任方：真的工具经入口（1.4.12）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await createJudgmentWorkspace(t, CODEX_TEST_HOST_RUNTIME);
  const { root } = workspace;
  mkdirSync(path.join(root, ...hostObservationsRootRef(HOST).split("/")), {
    recursive: true,
    mode: 0o700,
  });
  const usage = path.join(root, ...hostUsageRecordsRootRef(HOST).split("/"));
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const product = judgmentWindow(workspace, "main", "product");
  const configured = config.topology.windows.find(
    (window) => window.windowId === product.windowId,
  )?.root;
  ok(configured?.kind === "repository");
  const repository = configured.repositoryId;
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_register_window_binding: WINDOW_BINDING_TOOL.run as never,
    wakeflow_status: STATUS_TOOL.run as never,
  });
  const inspect = async (podName: string, role: string) => {
    const windowId = judgmentWindow(workspace, podName, role).windowId;
    const result = await client.callTool({
      name: "wakeflow_register_window_binding",
      arguments: { root, operation: "inspect", windowId },
    });
    equal(result.isError, undefined);
    return result.structuredContent as Record<string, Record<string, unknown>>;
  };
  await inspect("main", "product");
  await inspect("feature-x", "product");
  const controller = await inspect("main", "controller");
  await client.callTool({ name: "wakeflow_status", arguments: { root } });
  const thread = "codex-thread:controller";
  const started = new Date(Date.now() - 60_000).toISOString();
  await writeJudgmentRecord(workspace, {
    hostId: "codex",
    event: "session-start",
    sessionId: thread,
    cwd: root,
    at: started,
    hostProcessId: 7001,
  });
  const registered = await client.callTool({
    name: "wakeflow_register_window_binding",
    arguments: {
      root,
      operation: "register",
      windowId: judgmentWindow(workspace, "main", "controller").windowId,
      observation: {
        handle: { kind: "codex-thread", value: thread },
        launchIntentDigest: controller.launchIntent?.intentDigest,
        observedAt: new Date(Date.now() - 30_000).toISOString(),
      },
    },
  });
  equal(registered.isError, undefined);
  const inspected = (window: string) => ({
    v: 1,
    tool: "wakeflow_register_window_binding",
    op: "operation=inspect",
    ok: true,
    window,
    judgment: "unregistered/launch-and-bind",
    next: "window-registration",
    nextOwner: "controller",
    version: null,
  });
  deepEqual(usageLines(usage).map(stable), [
    // 槽取自配置：产品窗口是它的仓库在配置里的键，工作树 pod 的同一个槽带 @worktree，Controller 只是角色。
    inspected(`product:${repository}`),
    inspected(`product:${repository}@worktree`),
    inspected("controller"),
    {
      v: 1,
      tool: "wakeflow_status",
      ok: true,
      next: "pod-window-registration",
      nextOwner: "controller",
      version: null,
    },
    // 登记是变更：没有槽与判断，next 与责任方照抄（next 的阻塞项里有窗口标识，它们不进行）。
    {
      v: 1,
      tool: "wakeflow_register_window_binding",
      op: "operation=register",
      ok: true,
      next: "window-registration",
      nextOwner: "controller",
      version: null,
    },
  ]);
  const text = JSON.stringify(usageLines(usage));
  for (const window of workspace.windows) equal(text.includes(window.windowId), false);
  equal(text.includes(thread), false);
  equal(text.includes(root), false);
});

test("导入的一行带记提交证据的计数，结果原样带着它；前沿与责任方不认得就不写，结果没有 next 就不写（1.4.12）", async (t) => {
  const { root, usage } = workspace(t);
  const commitRecording = {
    recorded: 2,
    alreadyRecorded: 0,
    unobserved: 1,
    blocked: 0,
    failed: 0,
    skipped: 0,
  };
  const imported = {
    kind: "WakeflowTargetResultImportResult",
    status: "committed",
    demandId: DEMAND,
    commitRecording,
    next: {
      frontier: "implementation-result-review",
      owner: "controller",
      suggestedTool: "wakeflow_record_implementation_review_decision",
      blockers: [],
    },
  };
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_import_target_result: async () => imported,
    wakeflow_status: async () => ({ next: { frontier: "made-up-frontier", owner: "nobody" } }),
    wakeflow_inspect_target_result_review: async () => ({ demandId: DEMAND }),
  });
  const result = await client.callTool({
    name: "wakeflow_import_target_result",
    arguments: { root, demandId: DEMAND, report: { workType: "implementation" } },
  });
  deepEqual(result.structuredContent, imported);
  await client.callTool({ name: "wakeflow_status", arguments: { root } });
  await client.callTool({
    name: "wakeflow_inspect_target_result_review",
    arguments: { root, demandId: DEMAND, detail: "summary" },
  });
  deepEqual(usageLines(usage).map(stable), [
    {
      v: 1,
      tool: "wakeflow_import_target_result",
      op: "report.workType=implementation",
      ok: true,
      status: "committed",
      demand: DEMAND,
      next: "implementation-result-review",
      nextOwner: "controller",
      commits: "recorded=2,unobserved=1",
      version: null,
    },
    { v: 1, tool: "wakeflow_status", ok: true, version: null },
    {
      v: 1,
      tool: "wakeflow_inspect_target_result_review",
      op: "detail=summary",
      ok: true,
      demand: DEMAND,
      version: null,
    },
  ]);
});

/** 这个月与下个月的月文件名：跨月的那一刻跑到也不会漏。 */
function monthFileNames(): readonly string[] {
  const now = new Date();
  const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return [now, next].map((date) => `calls-${date.toISOString().slice(0, 7)}.jsonl`);
}

test("记录写不进去时，调用返回的文本与能写时逐字节相同", async (t) => {
  const outcomes: Record<string, () => Promise<unknown>> = {
    success: async () => ({ status: "committed", demandId: DEMAND, items: [1, 2, 3] }),
    refusal: async () => {
      throw new WakeflowError("concurrency-conflict", "stream-revision", "$request");
    },
  };
  for (const [label, run] of Object.entries(outcomes)) {
    const writable = workspace(t);
    const absent = workspace(t, false);
    const blocked = workspace(t);
    mkdirSync(blocked.usage, { mode: 0o700 });
    for (const name of monthFileNames()) mkdirSync(path.join(blocked.usage, name));
    const readOnly = workspace(t);
    const observations = path.dirname(readOnly.usage);
    // 只读的目录里是空的，用例中途失败时一次性根照样删得掉。
    chmodSync(observations, 0o500);
    const client = await connectWakeflowMcpTestClient(t, {
      wakeflow_plan_target_task: run as never,
    });
    const call = async (root: string) => {
      const result = await client.callTool({
        name: "wakeflow_plan_target_task" satisfies WakeflowToolName,
        arguments: { root, demandId: DEMAND, taskPackage: { workType: "test" } },
      });
      return {
        text: wakeflowMcpTextContent(result),
        isError: result.isError,
        structured: result.structuredContent,
      };
    };
    const expected = await call(writable.root);
    equal(usageLines(writable.usage).length, 1, label);
    for (const other of [absent, blocked, readOnly]) {
      deepEqual(await call(other.root), expected, label);
      equal(usageLines(other.usage).length, 0, label);
    }
    equal(existsSync(readOnly.usage), false);
    // 写回去之后，没写成的那一次随下一行带出来：同一个服务进程对 blocked 与 readOnly 各丢了一条。
    chmodSync(observations, 0o700);
    deepEqual(await call(readOnly.root), expected, label);
    deepEqual(
      usageLines(readOnly.usage).map((line) => line.dropped),
      [2],
      label,
    );
  }
});
