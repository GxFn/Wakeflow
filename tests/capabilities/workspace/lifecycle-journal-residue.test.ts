import { deepEqual, equal, notEqual } from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { type TestContext, test } from "node:test";

import { CANCEL_DEMAND_TOOL, CREATE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { STATUS_TOOL, VERIFY_TOOL } from "../../../src/capabilities/observation/tool.js";
import { PUBLISH_REQUIREMENT_TOOL } from "../../../src/capabilities/requirement/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { DEMAND_LIFECYCLE_JOURNALS_ROOT_REF } from "../../../src/kernel/layout.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import { demandEventSourcingPublicationAuthoredDemand } from "../../governance/demand/demand-event-sourcing-publication-service.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../../governance/ledger/requirement-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { runGit } from "../../support/git-fixture.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 级别 2（能力）：生命周期日志目录里不属于任何 Demand 的残留由 reconcile 退役（B21，裁定 R7；设计 4.8 与
 * 5.2 的"Maintenance"）。
 *
 * 无主的日志（名下 Demand 在这里既没有根也没有归档）与外来的条目占着每一个 pod：创建的预览以
 * `pod-lifecycle-residue` 拒绝，status 多出维护，verify 报 `journal:<id>` 与 `journals:foreign-<n>`。钉住
 * 这条出口：预览零写、列出它们、由用户确认；计划在预览之后变了（`plan-drift`）或在 apply 重算之后、拿到锁
 * 之前变了（`plan-stale`）都被拒且什么都不删；apply 只删列出的，写者的暂存不碰；之后创建不再被挡住，
 * status 与 verify 回到基线。有根或有归档的 Demand 的日志从不列出——它们归那个 Demand 的 recover。
 * 工作区是 fresh-initialize 之后放上两份待认领需求包的预备基线。
 */

const ORPHAN = "demand_33333333-3333-4333-8333-333333333333";
/** 与 foundation 签发的暂存名同形、名字里的属主早已不在：死掉的写者留下的暂存，由下一次同目标写入回收。 */
const DEAD_WRITER_STAGE = `.wakeflow-atomic-v1-create-${"a".repeat(64)}-${"b".repeat(64)}-m600__2147483647-0-66666666-6666-4666-8666-666666666666.tmp`;
const MAINTAIN_ACTION = {
  owner: "controller",
  tool: "wakeflow_maintain_workspace",
  reason: "workspace-maintenance",
  subject: null,
};

/** 基线里两份待认领需求包的标识（与路径无关）。 */
interface PendingPackages {
  readonly first: string;
  readonly second: string;
}

async function freshInitialize(root: string): Promise<void> {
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
}

/** 经公共的发布工具从 Design 草稿放上一份待认领的需求包。 */
async function publishPackage(root: string, title: string): Promise<string> {
  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const design = config.topology.supportSurfaces.find((surface) => surface.capability === "design");
  const designWindow = config.topology.windows.find((window) => window.role === "design");
  if (design === undefined || designWindow === undefined) {
    throw new Error("Fresh config lacks the Design surface or window.");
  }
  const drafts = path.join(root, design.path, "drafts");
  mkdirSync(drafts, { recursive: true });
  writeFileSync(path.join(drafts, "requirement.md"), FIXTURE_REQUIREMENT_MARKDOWN);
  writeFileSync(path.join(drafts, "landing.md"), FIXTURE_LANDING_MARKDOWN);
  const packageInput = {
    designSurfaceId: design.surfaceId,
    title,
    demandType: "requirement",
    priority: "P1",
    originWindowId: designWindow.windowId,
    testingDecision: { mode: "controller-only", summary: "Focused checks." },
    requirementPath: "drafts/requirement.md",
    landingPath: "drafts/landing.md",
    confirmation: { confirmedAt: "2026-09-04T10:00:00.000Z" },
  };
  const clock = { clock: () => parseUtcInstant("2026-09-04T10:05:00.000Z") };
  const request = { root, action: "publish", package: packageInput } as const;
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "preview" },
    clock,
  );
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null) {
    throw new Error("Expected a ready publication plan.");
  }
  const published = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: ready.planDigest },
    clock,
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation") {
    throw new Error("Expected a publication.");
  }
  return published.package.requirementId;
}

const residueWorkspaceStore = createPreparedWorkspaceStore<undefined, PendingPackages>({
  prefix: "wakeflow-lifecycle-journal-residue-",
  keyOf: () => "two-pending-packages",
  build: async (base) => {
    const root = path.join(base, "Workspace");
    const product = path.join(base, "ProductA");
    mkdirSync(root);
    mkdirSync(product);
    runGit(root, "init", "--quiet");
    runGit(product, "init", "--quiet");
    runGit(product, "commit", "--quiet", "--allow-empty", "-m", "init");
    await freshInitialize(root);
    return Object.freeze({
      first: await publishPackage(root, "First residue package"),
      second: await publishPackage(root, "Second residue package"),
    });
  },
});

async function residueWorkspace(
  t: TestContext,
): Promise<{ root: string; lifecycle: string; packages: PendingPackages }> {
  const prepared = await residueWorkspaceStore.materialize(undefined);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  const root = path.join(prepared.fixtureRoot, "Workspace");
  const lifecycle = path.join(root, ...DEMAND_LIFECYCLE_JOURNALS_ROOT_REF.split("/"));
  mkdirSync(lifecycle, { recursive: true, mode: 0o700 });
  return { root, lifecycle, packages: prepared.facts };
}

/** 公共结果是冻结的空原型对象：比较前归一成普通 JSON。 */
function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

async function refusalOf(pending: Promise<unknown>): Promise<WakeflowError> {
  try {
    await pending;
  } catch (error: unknown) {
    if (error instanceof WakeflowError) return error;
    throw error;
  }
  throw new Error("Expected a refusal.");
}

async function previewReconcile(root: string) {
  const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "preview",
    request: {},
  });
  if (preview.mode !== "preview") throw new Error("Expected a preview.");
  return preview;
}

function applyReconcile(root: string, planDigest: string | null) {
  if (planDigest === null) throw new Error("Expected a ready plan.");
  return MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    action: "reconcile",
    mode: "apply",
    planDigest,
    request: {},
  });
}

function createPreview(root: string, requirementId: string) {
  return CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "preview",
    requirementId,
    demand: demandEventSourcingPublicationAuthoredDemand(),
  });
}

async function createDemand(root: string, requirementId: string): Promise<string> {
  const preview = await createPreview(root, requirementId);
  if (preview.kind !== "WakeflowDemandCreationPreview") throw new Error("Expected a preview.");
  if (preview.planDigest === null) throw new Error(preview.blockers.join(","));
  const created = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    requirementId,
    demand: demandEventSourcingPublicationAuthoredDemand(),
    planDigest: preview.planDigest,
  });
  if (created.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a Demand.");
  return created.publication.demandId;
}

async function cancelDemand(root: string, demandId: string): Promise<void> {
  const request = { root, demandId, reason: "Not needed any more." };
  const preview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCancellationPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready cancellation preview.");
  }
  const cancelled = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  if (cancelled.kind !== "WakeflowDemandCancellationMutation") {
    throw new Error("Expected a cancellation.");
  }
}

async function maintenanceActions(root: string) {
  const overview = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  return plain(overview.nextActions.filter((action) => action.reason === "workspace-maintenance"));
}

async function journalGate(root: string) {
  const verified = await VERIFY_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root });
  const gate = verified.gates.find((entry) => entry.name === "append-candidates-clear");
  return { status: gate?.status, code: gate?.code ?? null };
}

/** 目录里每个名字与它的节点：比较它证明预览没有写任何东西。 */
function directorySnapshot(directory: string): readonly string[] {
  return readdirSync(directory)
    .sort()
    .map((name) => {
      const stats = statSync(path.join(directory, name), { bigint: true });
      return `${name}:${stats.ino}:${stats.mtimeNs}`;
    });
}

function plant(directory: string, name: string, text: string): string {
  const file = path.join(directory, name);
  writeFileSync(file, text, { mode: 0o600 });
  return file;
}

/** 换掉一个文件（新的节点）：列出时的节点不再在那个名字下。 */
function replace(file: string): void {
  rmSync(file);
  writeFileSync(file, "replaced\n", { mode: 0o600 });
}

/** 下一次取 pod 变更锁的调用停在打开锁文件之前；`reached` 兑现时它已经停住，`release` 放行。 */
function holdNextPodLock(t: TestContext): { reached: Promise<void>; release: () => void } {
  const reached = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  let armed = true;
  const openLockFile = filesystemMutation.openLockFile;
  t.mock.method(
    filesystemMutation,
    "openLockFile",
    async (target: string, flags: number, mode: number) => {
      if (armed && /[/\\]locks[/\\]pod-mutation\.lock$/u.test(target)) {
        armed = false;
        reached.resolve();
        await released.promise;
      }
      return openLockFile.call(filesystemMutation, target, flags, mode);
    },
  );
  return { reached: reached.promise, release: () => released.resolve() };
}

test("无主的日志与外来的文件：预览零写列出它们并交给用户，过期的计划被拒，apply 只删列出的；之后创建不再被 pod-lifecycle-residue 挡住，status 与 verify 回到基线", {
  timeout: 90_000,
}, async (t) => {
  const { root, lifecycle, packages } = await residueWorkspace(t);
  deepEqual(await maintenanceActions(root), [], "baseline: no maintenance");
  deepEqual(await journalGate(root), { status: "pass", code: null });

  const orphan = plant(lifecycle, `${ORPHAN}.json`, "garbage\n");
  const notes = plant(lifecycle, "notes.txt", "x");
  plant(lifecycle, DEAD_WRITER_STAGE, "{}\n");
  deepEqual(await maintenanceActions(root), [MAINTAIN_ACTION]);
  deepEqual(await journalGate(root), {
    status: "fail",
    code: `journal:${ORPHAN},journals:foreign-1`,
  });
  const refused = await refusalOf(createPreview(root, packages.first));
  equal(`${refused.code}/${refused.reason}`, "precondition-failed/pod-lifecycle-residue");
  deepEqual(refused.details, { demandId: ORPHAN });

  const before = directorySnapshot(lifecycle);
  const preview = await previewReconcile(root);
  deepEqual(plain(preview.plan), {
    kind: "WakeflowLifecycleJournalResiduePlan",
    schemaVersion: 1,
    demandIds: [ORPHAN],
    foreignEntries: 1,
    kept: 0,
  });
  equal(preview.next.frontier, "workspace-maintenance-apply");
  equal(preview.next.owner, "user", "the user confirms a plan that deletes files");
  deepEqual(directorySnapshot(lifecycle), before, "preview writes nothing");

  // 预览之后日志被换掉：apply 重算出另一份计划，旧摘要被拒，什么都没有删。
  replace(orphan);
  const drifted = await refusalOf(applyReconcile(root, preview.planDigest));
  equal(`${drifted.code}/${drifted.reason}`, "precondition-failed/plan-drift");
  equal(existsSync(orphan) && existsSync(notes), true);

  // apply 重算之后、拿到锁之前外来的文件被换掉：锁里重新观察对不上，以 plan-stale 拒绝，什么都没有删。
  const current = await previewReconcile(root);
  const held = holdNextPodLock(t);
  const applying = refusalOf(applyReconcile(root, current.planDigest));
  await held.reached;
  replace(notes);
  held.release();
  const stale = await applying;
  equal(`${stale.code}/${stale.reason}`, "precondition-failed/plan-stale");
  equal(existsSync(orphan) && existsSync(notes), true);

  const confirmed = await previewReconcile(root);
  const applied = await applyReconcile(root, confirmed.planDigest);
  if (applied.mode !== "apply") throw new Error("Expected an apply result.");
  deepEqual(plain(applied.stepReceipts), [
    { kind: "WakeflowLifecycleJournalResidueReceipt", retired: 2, skipped: 0 },
  ]);
  equal(applied.next.frontier, "workspace-maintenance");
  deepEqual(readdirSync(lifecycle), [DEAD_WRITER_STAGE], "a writer's stage is left alone");

  deepEqual(await maintenanceActions(root), []);
  deepEqual(await journalGate(root), { status: "pass", code: null });
  const ready = await createPreview(root, packages.first);
  equal(ready.kind, "WakeflowDemandCreationPreview");
  notEqual(ready.kind === "WakeflowDemandCreationPreview" ? ready.planDigest : null, null);
  const ordinary = await previewReconcile(root);
  equal((ordinary.plan as { kind?: string } | null)?.kind, "WakeflowMaintenancePlanSummary");
});

test("有根或有归档的 Demand 的日志从不列出：计划只列无主的那一份，apply 之后它们原样还在", {
  timeout: 90_000,
}, async (t) => {
  const { root, lifecycle, packages } = await residueWorkspace(t);
  const archived = await createDemand(root, packages.first);
  await cancelDemand(root, archived);
  const active = await createDemand(root, packages.second);
  const archivedJournal = plant(lifecycle, `${archived}.json`, "garbage\n");
  const activeJournal = plant(lifecycle, `${active}.json`, "garbage\n");
  plant(lifecycle, `${ORPHAN}.json`, "garbage\n");

  const preview = await previewReconcile(root);
  deepEqual(plain(preview.plan), {
    kind: "WakeflowLifecycleJournalResiduePlan",
    schemaVersion: 1,
    demandIds: [ORPHAN],
    foreignEntries: 0,
    kept: 0,
  });
  const applied = await applyReconcile(root, preview.planDigest);
  if (applied.mode !== "apply") throw new Error("Expected an apply result.");
  deepEqual(plain(applied.stepReceipts), [
    { kind: "WakeflowLifecycleJournalResidueReceipt", retired: 1, skipped: 0 },
  ]);
  deepEqual(readdirSync(lifecycle).sort(), [`${archived}.json`, `${active}.json`].sort());
  equal(readFileSync(archivedJournal, "utf8"), "garbage\n");
  equal(readFileSync(activeJournal, "utf8"), "garbage\n");
});

test("目录只计入 kept（日志名下的与外来的都是）：apply 删掉列出的文件、不碰目录；只剩它们时 reconcile 回到平常的布局维护", {
  timeout: 90_000,
}, async (t) => {
  const { root, lifecycle, packages } = await residueWorkspace(t);
  mkdirSync(path.join(lifecycle, `${ORPHAN}.json`), { mode: 0o700 });
  mkdirSync(path.join(lifecycle, "folder"), { mode: 0o700 });
  plant(lifecycle, "notes.txt", "x");

  const preview = await previewReconcile(root);
  deepEqual(plain(preview.plan), {
    kind: "WakeflowLifecycleJournalResiduePlan",
    schemaVersion: 1,
    demandIds: [],
    foreignEntries: 1,
    kept: 2,
  });
  const applied = await applyReconcile(root, preview.planDigest);
  if (applied.mode !== "apply") throw new Error("Expected an apply result.");
  deepEqual(plain(applied.stepReceipts), [
    { kind: "WakeflowLifecycleJournalResidueReceipt", retired: 1, skipped: 0 },
  ]);
  deepEqual(readdirSync(lifecycle).sort(), [`${ORPHAN}.json`, "folder"]);

  // 留下的仍由 verify 点名、仍占着 pod：那是用户自己的事，reconcile 不再给出这份计划。
  equal((await journalGate(root)).status, "fail");
  const refused = await refusalOf(createPreview(root, packages.first));
  equal(`${refused.code}/${refused.reason}`, "precondition-failed/pod-lifecycle-residue");
  const ordinary = await previewReconcile(root);
  equal((ordinary.plan as { kind?: string } | null)?.kind, "WakeflowMaintenancePlanSummary");
});
