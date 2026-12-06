import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import type { TestContext } from "node:test";

import { WINDOW_BINDING_TOOL } from "../../../src/capabilities/endpoint/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowDurableIdOfKind } from "../../../src/contracts/identity/wakeflow-durable-id.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { runWakeflowHookObserver } from "../../../src/entrypoints/wakeflow-hook-observer.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { CODEX_HOOK_OBSERVATION } from "../../../src/hosts/codex/codex-hook-observation.js";
import { codexWorkspaceHostResourceProfile } from "../../../src/hosts/codex/wakeflow-workspace-host-resource-profile.js";
import { wakeflowWindowHostBindingRef } from "../../../src/workspace/wakeflow-window-runtime-paths.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { runGit } from "../../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";

/**
 * 退出路径（ADR-0024）的预备工作区：Workspace 旁边有两个产品仓库——ProductA 是 owner-managed，
 * ProductB 是 managed-block（fresh 在它的 `AGENTS.md` 里写了 Codex 的外部指令块）；两个仓库在 primary
 * pod 各有一个产品窗口。链在基线里跑一次，每个测试复制一份隔离副本。pod 切片收到的是 Codex 测试宿主
 * 运行时（`CODEX_TEST_HOST_RUNTIME`：本宿主 Codex 在首位，对端 Claude Code 的数据值随后）。
 */

export interface DetachConfigDocument {
  readonly topology: {
    readonly repositories: readonly { readonly repositoryId: string; readonly path: string }[];
    readonly windows: readonly {
      readonly windowId: string;
      readonly podId: string;
      readonly root: { readonly kind: string; readonly repositoryId?: string };
    }[];
  };
  readonly pods: readonly { readonly podId: string; readonly placement: string }[];
}

export interface DetachFixture {
  readonly base: string;
  readonly root: string;
  readonly productA: string;
  readonly productB: string;
  /** owner-managed 的仓库。 */
  readonly repositoryA: string;
  /** managed-block 的仓库：`AGENTS.md` 里有托管块。 */
  readonly repositoryB: string;
  readonly config: DetachConfigDocument;
}

const detachWorkspaceStore = createPreparedWorkspaceStore<undefined, null>({
  prefix: "wakeflow-detach-slice-",
  keyOf: () => "two-repositories",
  build: async (base) => {
    const root = path.join(base, "Workspace");
    mkdirSync(root);
    runGit(root, "init", "--quiet");
    for (const name of ["ProductA", "ProductB"]) {
      const product = path.join(base, name);
      mkdirSync(product);
      runGit(product, "init", "--quiet");
      runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
    }
    const selection = createMinimalWakeflowFreshConfigSelection();
    (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
    (selection.topology.repositories as Record<string, unknown>[]).push({
      selectionKey: "repository-2",
      path: "../ProductB",
      displayName: "Product B",
      instructionManagement: "managed-block",
    });
    (selection.topology.windows as Record<string, unknown>[]).push({
      selectionKey: "window-5",
      role: "product",
      displayName: "Product B",
      root: { kind: "repository", selectionKey: "repository-2" },
    });
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "preview",
      request: { selection },
    });
    if (preview.mode !== "preview" || preview.planDigest === null) {
      throw new Error("Expected a ready Fresh plan.");
    }
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root,
      action: "fresh-initialize",
      mode: "apply",
      request: { selection },
      planDigest: preview.planDigest,
    });
    return null;
  },
});

export function readDetachConfig(root: string): DetachConfigDocument {
  return JSON.parse(
    readFileSync(path.join(root, "wakeflow.config.json"), "utf8"),
  ) as DetachConfigDocument;
}

function repositoryIdByPath(config: DetachConfigDocument, relativePath: string): string {
  const repository = config.topology.repositories.find((entry) => entry.path === relativePath);
  if (repository === undefined) throw new Error(`config lacks the repository at ${relativePath}`);
  return repository.repositoryId;
}

/** 复制一份两仓库工作区；测试结束整棵删除。 */
export async function createDetachFixture(t: TestContext): Promise<DetachFixture> {
  const prepared = await detachWorkspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  const base = prepared.fixtureRoot;
  const root = path.join(base, "Workspace");
  const config = readDetachConfig(root);
  return Object.freeze({
    base,
    root,
    productA: path.join(base, "ProductA"),
    productB: path.join(base, "ProductB"),
    repositoryA: repositoryIdByPath(config, "../ProductA"),
    repositoryB: repositoryIdByPath(config, "../ProductB"),
    config,
  });
}

/**
 * 经真实的 Codex 观察器写下一个项目聊天的开始记录（RC-26），再经登记工具把它登记为 `windowId`；返回登记文件的
 * 绝对路径。分离的两条测试用它核对登记文件留下还是删掉。
 */
export async function registerDetachFixtureWindow(
  fixture: DetachFixture,
  windowId: string,
  thread: string,
): Promise<string> {
  const clock = { clock: () => parseUtcInstant("2026-10-26T12:00:00.000Z") };
  const started = await runWakeflowHookObserver({
    profile: CODEX_HOOK_OBSERVATION,
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, "codex"],
    env: {},
    stdin: JSON.stringify({
      session_id: thread,
      cwd: fixture.root,
      transcript_path: null,
      hook_event_name: "SessionStart",
    }),
    clock: () => new Date("2026-10-26T11:58:00.000Z"),
  });
  if (started.written.length !== 1) throw new Error("Expected one session-start record.");
  const inspected = await WINDOW_BINDING_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root: fixture.root, operation: "inspect", windowId },
    clock,
  );
  if (inspected.kind !== "WakeflowWindowBindingInspection") throw new Error("Expected inspect.");
  const registered = await WINDOW_BINDING_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root: fixture.root,
      operation: "register",
      windowId,
      observation: {
        handle: { kind: "codex-thread", value: thread },
        launchIntentDigest: inspected.launchIntent.intentDigest,
        observedAt: "2026-10-26T11:59:00.000Z",
      },
    },
    clock,
  );
  if (registered.kind !== "WakeflowWindowBindingMutation") throw new Error("Expected register.");
  return path.join(
    fixture.root,
    wakeflowWindowHostBindingRef(
      codexWorkspaceHostResourceProfile,
      parseWakeflowDurableIdOfKind(windowId, "window"),
    ),
  );
}
