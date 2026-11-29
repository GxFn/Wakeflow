import { deepEqual, equal, notEqual } from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { REQUIREMENT_BOARD_INDEX_REF } from "../../../src/kernel/layout.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：每一次维护 apply 的共同收尾（G11，§13.209；1.4.5 批 6 的维护修正）。
 *
 * 看板索引是认领状态的投影，任何一种计划 apply 之后都按当前渲染重写。此前只有物化事务那条路走到这一步，
 * 后来加的计划（模式收回、门残留、已知 Demand 候选的结算、生命周期日志残留、hook 暂存残留）在它之前就返回：
 * 一次真实进程的测试看到模式收回的 apply 之后 `board-consistency: index-stale` 还在。这里钉住两种此前跳过它
 * 的计划——私有模式收回与门残留——apply 之后陈旧的索引回到当前渲染；以及唯一的例外：还没有活动布局的工作区
 * 里退役门残留不建出看板（否则之后的 fresh-initialize 以 `fresh-active-not-absent` 阻塞）。
 * 工作区是 fresh-initialize 之后的预备基线。
 */

const workspaceStore = createPreparedWorkspaceStore<undefined, undefined>({
  prefix: "wakeflow-maintenance-apply-refresh-",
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

async function workspace(t: TestContext): Promise<string> {
  const prepared = await workspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  return path.join(prepared.fixtureRoot, "Workspace");
}

const indexOf = (root: string) => path.join(root, ...REQUIREMENT_BOARD_INDEX_REF.split("/"));

/** 把索引改成不是当前渲染的样子，返回改之前（当前渲染）的字节。 */
function makeIndexStale(root: string): string {
  const current = readFileSync(indexOf(root), "utf8");
  writeFileSync(indexOf(root), `${current}\nA line the renderer never writes.\n`, { mode: 0o600 });
  notEqual(readFileSync(indexOf(root), "utf8"), current);
  return current;
}

/** 与 foundation 签发的暂存名同形的孤儿暂存，名字里的属主早已不在。 */
function leaveOrphanStage(root: string): void {
  const transactions = path.join(root, ".wakeflow-local", "runtime", "maintenance", "transactions");
  writeFileSync(
    path.join(
      transactions,
      `.wakeflow-atomic-v1-create-${"a".repeat(64)}-${"b".repeat(64)}-m600__2147483647-0-66666666-6666-4666-8666-666666666666.tmp`,
    ),
    "{}\n",
    { mode: 0o600 },
  );
}

/** 预览 reconcile、确认计划的种类，再用它的摘要 apply；返回 apply 的步骤回执种类。 */
async function reconcileOnce(root: string, planKind: string): Promise<readonly string[]> {
  const reconcile = { root, action: "reconcile", request: {} } as const;
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "preview",
  });
  if (preview.mode !== "preview" || preview.planDigest === null) {
    throw new Error(`Expected a ready ${planKind}.`);
  }
  equal((preview.plan as { kind?: string } | null)?.kind, planKind);
  const applied = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...reconcile,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (applied.mode !== "apply") throw new Error("Expected an apply result.");
  return applied.stepReceipts.map((receipt) => (receipt as { kind: string }).kind);
}

test("私有模式收回的 apply 之后，陈旧的看板索引回到当前渲染（G11）", async (t) => {
  const root = await workspace(t);
  const rendered = makeIndexStale(root);
  chmodSync(path.join(root, ".wakeflow-local"), 0o755);
  deepEqual(await reconcileOnce(root, "WakeflowPrivateModeConvergencePlan"), [
    "WakeflowPrivateModeConvergenceReceipt",
  ]);
  equal(readFileSync(indexOf(root), "utf8"), rendered);
});

test("门残留退役的 apply 之后，陈旧的看板索引回到当前渲染（G11）", async (t) => {
  const root = await workspace(t);
  const rendered = makeIndexStale(root);
  leaveOrphanStage(root);
  deepEqual(await reconcileOnce(root, "WakeflowMaintenanceGateResiduePlan"), [
    "WakeflowMaintenanceGateResidueReceipt",
  ]);
  equal(readFileSync(indexOf(root), "utf8"), rendered);
});

test("还没有活动布局的工作区里退役门残留，收尾不建出看板与活动布局", async (t) => {
  const root = await workspace(t);
  // 第一次初始化没做完的样子：维护协议的目录在，配置与活动布局都还没有。
  rmSync(path.join(root, ".wakeflow-active"), { recursive: true, force: true });
  rmSync(path.join(root, "wakeflow.config.json"));
  leaveOrphanStage(root);
  deepEqual(await reconcileOnce(root, "WakeflowMaintenanceGateResiduePlan"), [
    "WakeflowMaintenanceGateResidueReceipt",
  ]);
  equal(existsSync(path.join(root, ".wakeflow-active")), false);
});
