import { deepEqual, equal, throws } from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import {
  wakeflowArtifactWriterOf,
  wakeflowHostRuntimeAt,
} from "../../src/entrypoints/wakeflow-artifact-identity.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { TOOL_USAGE_ROOT_LABEL } from "../../src/entrypoints/wakeflow-tool-usage-record.js";
import { parseSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import type { CommandExecution } from "../../src/kernel/command-shell.js";
import { fail, WakeflowError } from "../../src/kernel/error.js";
import type { WakeflowHostRuntime } from "../../src/workspace/host/wakeflow-host.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";
import {
  connectWakeflowMcpTestClient,
  wakeflowMcpTextContent,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：本进程的制品身份与过期制品守卫（§13.127、§3.6 C6）。组合根从入口文件定出制品根，一次
 * 读出 manifest 的版本与摘要；守卫在命令外壳里、请求准入之后与打开工作区根之前，按工具的范围只拦变更（裁定
 * X1）。写者戳从同一份身份映射，随执行选项交给每个工具（C11）。
 */

/** 制品身份从这个入口路径定出：`lib/entrypoints/<入口>.js` 的上两级。 */
function artifactAt(root: string) {
  const runtime = wakeflowHostRuntimeAt(
    pathToFileURL(path.join(root, "lib/entrypoints/probe.js")).href,
    CODEX_TEST_HOST_RUNTIME.current,
    CODEX_TEST_HOST_RUNTIME.peers,
  );
  if (runtime.artifact === null) throw new Error("the composition root always carries an identity");
  return runtime.artifact;
}

test("a generated process reads its version once and refuses mutation if its manifest changed or disappeared", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "wakeflow-artifact-guard-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "lib/entrypoints"), { recursive: true });
  mkdirSync(path.join(root, "mcp"));
  writeFileSync(path.join(root, "mcp/server.mjs"), "");
  const manifest = path.join(root, "artifact-manifest.json");
  writeFileSync(
    manifest,
    JSON.stringify({ kind: "WakeflowPluginArtifactManifest", version: "1.2.0" }),
  );
  const identity = artifactAt(root);
  equal(identity.version, "1.2.0");
  equal(typeof identity.manifestDigest, "string");
  identity.assertUnchanged();
  // The version axis is fixed at startup like the digest: a rewrite does not move it.
  writeFileSync(manifest, JSON.stringify({ version: "1.3.0" }));
  equal(identity.version, "1.2.0");
  throws(
    identity.assertUnchanged,
    (e: unknown) => e instanceof WakeflowError && e.reason === "runtime-artifact-outdated",
  );
  // A manifest without a usable version still identifies the artifact by digest.
  equal(artifactAt(root).version, "1.3.0");
  writeFileSync(manifest, "next");
  const unversioned = artifactAt(root);
  equal(unversioned.version, null);
  equal(typeof unversioned.manifestDigest, "string");
  rmSync(manifest);
  throws(
    identity.assertUnchanged,
    (e: unknown) => e instanceof WakeflowError && e.reason === "runtime-artifact-unavailable",
  );
  equal(identity.readCurrentManifestDigest(), null);
});

/** 一个过期的服务进程：每次调用守卫都记一次并拒绝，像 manifest 已在进程脚下换掉。 */
function staleRuntime(counter: { guarded: number }): Readonly<WakeflowHostRuntime> {
  return Object.freeze({
    ...CODEX_TEST_HOST_RUNTIME,
    artifact: Object.freeze({
      version: null,
      manifestDigest: null,
      readCurrentManifestDigest: () => null,
      assertUnchanged: () => {
        counter.guarded += 1;
        fail("precondition-failed", "runtime-artifact-outdated", "$runtime");
      },
    }),
  });
}

/** 生产的全部工具，运行原样（夹具只在没有给出运行时才换上拒绝执行的替身）。 */
const REAL_RUNS = Object.fromEntries(WAKEFLOW_PUBLIC_TOOLS.map((tool) => [tool.name, tool.run]));

test("ruling X1: the stale-artifact guard runs in the shell after admission and before the root opens, for mutating scopes only", async (t) => {
  const counter = { guarded: 0 };
  const opened = t.mock.method(RootedDirectory, "open");
  // 入口在结果建好之后为用量记录再开一次根（ADR-0034），用它自己的位置记号；守卫的次序只看外壳开的那些。
  const opens = (byUsageRecord: boolean): number =>
    opened.mock.calls.filter(
      (entry) => (entry.arguments[1] === TOOL_USAGE_ROOT_LABEL) === byUsageRecord,
    ).length;
  const client = await connectWakeflowMcpTestClient(t, REAL_RUNS, {
    runtime: staleRuntime(counter),
  });
  const root = path.join(os.tmpdir(), "wakeflow-guard-missing-root", "nowhere");
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    equal(result.isError, true, name);
    const { code, reason } = JSON.parse(wakeflowMcpTextContent(result)).error;
    return `${code}/${reason}`;
  };
  const pod = { root, intent: { kind: "create", name: "probe", idempotencyKey: "probe" } };
  const maintenance = { root, action: "reconcile", request: {} };
  const planDigest = `sha256:${"a".repeat(64)}`;

  // Read scopes (a read tool, a preview, an inspect) reach the root and fail there; the guard is never asked.
  for (const [name, args] of [
    ["wakeflow_status", { root }],
    ["wakeflow_pod", { ...pod, mode: "preview" }],
    ["wakeflow_maintain_workspace", { ...maintenance, mode: "preview" }],
    [
      "wakeflow_register_window_binding",
      { root, operation: "inspect", windowId: "window_00000000-0000-4000-8000-000000000000" },
    ],
  ] as const) {
    equal((await call(name, args)).startsWith("root-invalid/"), true, name);
  }
  equal(counter.guarded, 0);
  equal(opens(false), 4, "each read-scoped call opened the root once");

  // Mutating scopes are refused by the guard; the root is never opened.
  for (const [name, args] of [
    ["wakeflow_pod", { ...pod, mode: "apply", planDigest }],
    ["wakeflow_maintain_workspace", { ...maintenance, mode: "apply", planDigest }],
    [
      "wakeflow_maintain_workspace",
      {
        root,
        mode: "recover",
        operationId: "maintenance_operation_11111111-1111-4111-8111-111111111111",
      },
    ],
    [
      "wakeflow_rearm_delivery",
      {
        root,
        demandId: "demand_11111111-1111-4111-8111-111111111111",
        idempotencyKey: "guard-rearm",
        deliveryId: "target-delivery_11111111-1111-4111-8111-111111111111",
      },
    ],
  ] as const) {
    equal(await call(name, args), "precondition-failed/runtime-artifact-outdated", name);
  }
  equal(counter.guarded, 4);
  equal(opens(false), 4, "a refused mutation never opens the workspace root");

  // X1's accepted byte change: a malformed mutation sent to a stale server gets the request's own
  // refusal (before: runtime-artifact-outdated), and the guard is not asked.
  for (const [name, args] of [
    ["wakeflow_maintain_workspace", { ...maintenance, mode: "apply" }],
    ["wakeflow_pod", { ...pod, mode: "apply", planDigest, intent: { kind: "explode" } }],
  ] as const) {
    equal(await call(name, args), "invalid-request/schema", name);
  }
  equal(counter.guarded, 4);
  equal(opens(false), 4);
  equal(opens(true), 10, "the usage record tried the root once per call, after the result");
});

test("the server maps the runtime's artifact identity to a writer stamp once and hands it to every tool through the execution options (C11)", async (t) => {
  const manifestDigest = parseSha256Digest(`sha256:${"a".repeat(64)}`);
  deepEqual(wakeflowArtifactWriterOf({ version: "1.2.0", manifestDigest }), {
    version: "1.2.0",
    manifestDigest,
  });
  // No manifest, no version, or a version the stamp admission refuses: no stamp rather than a
  // failing commit later.
  equal(wakeflowArtifactWriterOf({ version: null, manifestDigest }), null);
  equal(wakeflowArtifactWriterOf({ version: "1.2.0", manifestDigest: null }), null);
  equal(wakeflowArtifactWriterOf({ version: "1.2.0+build.7", manifestDigest }), null);

  const writer = wakeflowArtifactWriterOf({ version: "1.2.0", manifestDigest });
  const seen: unknown[] = [];
  const probe = async (_host: unknown, _value: unknown, execution?: Readonly<CommandExecution>) => {
    seen.push(execution?.writer);
    return { kind: "probe" };
  };
  const artifact = (version: string | null) =>
    Object.freeze({
      version,
      manifestDigest,
      readCurrentManifestDigest: () => manifestDigest,
      assertUnchanged: () => undefined,
    });
  // A versioned identity, an identity whose version the stamp refuses, and no identity at all (test builds).
  for (const identity of [artifact("1.2.0"), artifact("1.2.0+build.7"), null]) {
    const client = await connectWakeflowMcpTestClient(
      t,
      { wakeflow_status: probe },
      { runtime: Object.freeze({ ...CODEX_TEST_HOST_RUNTIME, artifact: identity }) },
    );
    const result = await client.callTool({
      name: "wakeflow_status",
      arguments: { root: os.tmpdir() },
    });
    equal(result.isError, undefined);
  }
  deepEqual(seen, [writer, null, null]);
});
