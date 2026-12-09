import { deepEqual, equal, rejects } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";
import { CANCEL_DEMAND_TOOL, CREATE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import {
  INSPECT_BOARD_TOOL,
  PUBLISH_REQUIREMENT_TOOL,
} from "../../../src/capabilities/requirement/tool.js";
import { STATUS_TOOL } from "../../../src/capabilities/observation/tool.js";
import { MAINTAIN_WORKSPACE_TOOL } from "../../../src/capabilities/workspace/tool.js";
import { parseWakeflowConfig } from "../../../src/configuration/wakeflow-config.js";
import {
  SUMMARY_SECTION_MAXIMUM,
  SUMMARY_TOTAL_MAXIMUM,
} from "../../../src/capabilities/requirement/decide.js";
import { REQUIREMENT_SUMMARY_ANCHORS } from "../../../src/contracts/vocabulary/requirement-sections.js";
import { TEST_CONTRACT_STEP_MAXIMUM } from "../../../src/contracts/vocabulary/test-step-vocabulary.js";
import { filesystemMutation } from "../../../src/foundation/filesystem/filesystem-mutation.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { parseUtcInstant } from "../../../src/foundation/time/utc-instant.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import { workspaceLockRef } from "../../../src/kernel/workspace-locks.js";
import {
  requirementClaimStateRef,
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
} from "../../../src/kernel/layout.js";
import { createMinimalWakeflowFreshConfigSelection } from "../../configuration/wakeflow-fresh-config-selection.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../../governance/ledger/requirement-package.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { makeWorkspaceLockBusyAndExpired } from "../../support/expired-lock-wait.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";
import { createPreparedWorkspaceStore } from "../../support/prepared-workspace.js";

useDisposableDurability();

/**
 * 2 级（能力）：requirement 切片测试。一次性工作区经 Fresh 初始化后，走两段 preview、apply、重放、
 * supersedes、activate、withdraw、recover 与看板查询；隐私命中与缺章在 preview 阻塞。预览的确认摘要里，
 * 两个可选章节写了就按条目列出；"默认与假设"没写时由 Wakeflow 补一行未列出（1.4.8），记录的章节不含它。
 */

interface Workspace {
  readonly root: string;
  readonly designSurfaceId: string;
  readonly designPath: string;
  readonly designWindowId: string;
}

interface WorkspaceFacts {
  readonly designSurfaceId: string;
  readonly designRelativePath: string;
  readonly designWindowId: string;
}

/**
 * Fresh 初始化链只跑一次：本文件四个测试都从同一个"已初始化、草稿目录已建好"的工作区出发，
 * 之前每个测试各跑一遍 `fresh-initialize` 的 preview 与 apply。链留在基线里，每个测试仍然
 * 按需复制到自己的临时目录，仍是真实文件系统工作区，仍在 `t.after` 里删掉自己的副本。
 */
type FixtureLanguage = "en" | "zh-Hans";

const requirementWorkspaceStore = createPreparedWorkspaceStore<
  FixtureLanguage,
  Readonly<WorkspaceFacts>
>({
  prefix: "wakeflow-requirement-slice-",
  keyOf: (language) => `fresh-${language}`,
  build: async (fixtureRoot, language) => {
    const initialized = spawnSync("git", ["init", "--quiet"], {
      cwd: fixtureRoot,
      encoding: "utf8",
      shell: false,
    });
    if (initialized.status !== 0) throw new Error("Cannot initialize fixture Git.");
    const selection = createMinimalWakeflowFreshConfigSelection();
    (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
    (selection.presentation as Record<string, unknown>).language = language;
    const preview = await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixtureRoot,
      action: "fresh-initialize",
      mode: "preview",
      request: { selection },
    });
    if (preview.mode !== "preview" || preview.planDigest === null)
      throw new Error("Expected a ready Fresh plan.");
    await MAINTAIN_WORKSPACE_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixtureRoot,
      action: "fresh-initialize",
      mode: "apply",
      request: { selection },
      planDigest: preview.planDigest,
    });
    const config = parseWakeflowConfig(
      JSON.parse(readFileSync(path.join(fixtureRoot, "wakeflow.config.json"), "utf8")),
    );
    const design = config.topology.supportSurfaces.find(
      (surface) => surface.capability === "design",
    );
    const designWindow = config.topology.windows.find((window) => window.role === "design");
    if (design === undefined || designWindow === undefined)
      throw new Error("Fresh config lacks a design surface.");
    mkdirSync(path.join(fixtureRoot, design.path, "drafts"), { recursive: true });
    return Object.freeze({
      designSurfaceId: design.surfaceId,
      designRelativePath: design.path,
      designWindowId: designWindow.windowId,
    });
  },
});

async function fixture(t: TestContext, language: FixtureLanguage = "en"): Promise<Workspace> {
  const prepared = await requirementWorkspaceStore.materialize(language);
  t.after(() => rmSync(prepared.fixtureRoot, { recursive: true, force: true }));
  const root = realpathSync(prepared.fixtureRoot);
  return {
    root,
    designSurfaceId: prepared.facts.designSurfaceId,
    designPath: path.join(root, prepared.facts.designRelativePath),
    designWindowId: prepared.facts.designWindowId,
  };
}

function writeDrafts(
  workspace: Workspace,
  requirement = FIXTURE_REQUIREMENT_MARKDOWN,
  landing = FIXTURE_LANDING_MARKDOWN,
) {
  writeFileSync(path.join(workspace.designPath, "drafts", "requirement.md"), requirement, {
    mode: 0o644,
  });
  writeFileSync(path.join(workspace.designPath, "drafts", "landing.md"), landing, { mode: 0o644 });
}

function packageInput(workspace: Workspace, overrides: Record<string, unknown> = {}) {
  return {
    designSurfaceId: workspace.designSurfaceId,
    title: "示例需求",
    demandType: "requirement",
    priority: "P1",
    originWindowId: workspace.designWindowId,
    testingDecision: { mode: "controller-only", summary: "聚焦测试加场景验收。" },
    requirementPath: "drafts/requirement.md",
    landingPath: "drafts/landing.md",
    ...overrides,
  };
}

const CONFIRMED_AT = "2026-09-04T10:00:00.000Z";
const clock = () => parseUtcInstant("2026-09-04T10:05:00.000Z");

/** 等到调用停在它的栅栏上；调用先结束就说明交错没有发生。 */
async function untilBarrier(barrier: Promise<void>, command: Promise<unknown>, label: string) {
  await Promise.race([
    barrier,
    command.then(() => {
      throw new Error(`${label} finished without reaching its barrier.`);
    }),
  ]);
}

async function expectFailure(
  promise: Promise<unknown>,
  code: string,
  reason: string,
): Promise<void> {
  await rejects(promise, (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    equal(`${error.code}/${error.reason}`, `${code}/${reason}`);
    return true;
  });
}

test("发布：缺确认阻塞并给摘要，确认后 ready，apply 写记录并上板，同内容重发为 current；apply 与 recover 刷新活动投影，preview 不刷新（A5）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  // 活动投影刷新与否看工作区导航页：调用之前删掉它，刷新会把它写回来。
  const projectionIndex = path.join(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  rmSync(projectionIndex);
  writeDrafts(workspace);
  const blocked = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root, mode: "preview", action: "publish", package: packageInput(workspace) },
    { clock },
  );
  if (blocked.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  equal(blocked.status, "blocked");
  deepEqual(blocked.blockers, ["user-confirmation-missing"]);
  equal(blocked.next.frontier, "requirement-confirmation");
  // 这份包没写"默认与假设"：摘要里由 Wakeflow 补一行未列出，站在 requirement 文档的章节之后（1.4.8）。
  deepEqual(
    blocked.summary?.sections.map((section) => section.anchor),
    [
      "goal",
      "completion-definition",
      "non-goals",
      "acceptance-criteria",
      "defaults-and-assumptions",
      "testing-decision",
    ],
  );
  const notListed = blocked.summary?.sections[4];
  deepEqual(
    [notListed?.path, notListed?.heading, notListed?.text],
    ["requirement.md", "Defaults and assumptions", "None listed."],
  );
  equal(JSON.stringify(blocked).includes(root), false, "preview leaked the workspace path");

  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  equal(ready.status, "ready");
  // 三项都没有的包（1.4.12 E2b）：摘要没有 effects，与 1.4.11 逐字节相同（指纹在实现前取自基线）。
  equal(Object.hasOwn(ready.summary ?? {}, "effects"), false);
  equal(
    createHash("sha256").update(JSON.stringify(ready.summary)).digest("hex"),
    "d143a684591698e3e15621ac7c12067c534cd54487d604833c1a2d2c04a7605f",
  );
  equal(ready.next.frontier, "requirement-publication-apply");
  equal(ready.requirementId?.startsWith("requirement_"), true);
  equal(existsSync(projectionIndex), false, "preview does not refresh the projection");

  const applied = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: ready.planDigest },
    { clock },
  );
  if (applied.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(applied.disposition, "published");
  equal(applied.package.requirementId, ready.requirementId);
  equal(applied.package.status, "pending");
  equal(applied.package.revision, 1);
  equal(applied.next.frontier, "requirement-claim");
  equal(applied.next.suggestedTool, "wakeflow_create_demand");
  equal(existsSync(projectionIndex), true, "apply refreshes the active projection");
  const recordDir = path.join(root, "Ledger", "requirements", applied.package.requirementId);
  equal(existsSync(path.join(recordDir, "record.json")), true);
  equal(existsSync(path.join(recordDir, "requirement.md")), true);
  equal(existsSync(path.join(recordDir, "landing.md")), true);
  const record = JSON.parse(readFileSync(path.join(recordDir, "record.json"), "utf8")) as {
    recordedAt: string;
    sections: readonly { anchor: string }[];
    confirmation: { confirmedAt: string };
  };
  equal(
    record.recordedAt,
    CONFIRMED_AT,
    "recordedAt is the confirmation time so record bytes follow the request",
  );
  equal(record.confirmation.confirmedAt, CONFIRMED_AT);
  // 记录的章节来自文档：摘要里补的那一行不进记录。
  equal(record.sections.length, 8);
  equal(
    record.sections.some((section) => section.anchor === "defaults-and-assumptions"),
    false,
  );
  const stateFile = path.join(
    root,
    ".wakeflow-active/current/board",
    `${applied.package.requirementId}.json`,
  );
  equal(statSync(stateFile).mode & 0o777, 0o600);
  equal(
    readFileSync(path.join(root, ".wakeflow-active/current/board/index.md"), "utf8").includes(
      applied.package.requirementId,
    ),
    true,
  );

  const again = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: ready.planDigest },
    { clock: () => parseUtcInstant("2026-09-04T11:00:00.000Z") },
  );
  if (again.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(again.disposition, "current");
  equal(again.package.stateDigest, applied.package.stateDigest);

  await expectFailure(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest: `sha256:${"0".repeat(64)}` },
      { clock },
    ),
    "precondition-failed",
    "plan-drift",
  );

  const list = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root, view: "list" });
  if (list.kind !== "WakeflowBoardList") throw new Error("Expected a list.");
  deepEqual({ ...list.counts }, { pending: 1, parked: 0, claimed: 0, withdrawn: 0, archived: 0 });
  equal(list.packages[0]?.requirementId, applied.package.requirementId);
  equal(list.truncated, false);
  const view = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: applied.package.requirementId,
  });
  if (view.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  equal(
    view.record.sections.some((section) => section.anchor === "acceptance-criteria"),
    true,
  );
  equal(view.record.confirmedAt, CONFIRMED_AT);
  equal(JSON.stringify(view).includes(root), false, "package view leaked the workspace path");
  equal(
    JSON.stringify(view).includes(path.join(root, "Ledger")),
    false,
    "package view leaked the ledger path",
  );

  rmSync(projectionIndex);
  const recovered = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { root, mode: "recover", operationId: applied.package.requirementId },
    { clock },
  );
  if (recovered.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(recovered.disposition, "recovered");
  equal(recovered.package.stateDigest, applied.package.stateDigest);
  equal(existsSync(projectionIndex), true, "recover refreshes the active projection");
});

test("发布被打断在暂存阶段：recover 没有可恢复的记录，同一个请求再发一次把它做完（ADR-0031，5a 的 A 行）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (
    ready.kind !== "WakeflowRequirementPublicationPreview" ||
    ready.planDigest === null ||
    typeof ready.requirementId !== "string"
  )
    throw new Error("Expected a ready preview.");
  // 进程死在暂存写到一半时留下的样子：只有暂存目录和一个成员，记录没有生效，磁盘上没有任何日志。
  const stage = path.join(root, "Ledger", "transactions", `.${ready.requirementId}.stage`);
  mkdirSync(stage);
  chmodSync(stage, 0o755);
  writeFileSync(path.join(stage, "landing.md"), FIXTURE_LANDING_MARKDOWN);
  chmodSync(path.join(stage, "landing.md"), 0o644);

  // recover 只把已经生效的记录后面的收尾做完；记录没有生效就没有东西可恢复。
  await expectFailure(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root, mode: "recover", operationId: ready.requirementId },
      { clock },
    ),
    "not-found",
    "record-absent",
  );
  const applied = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: ready.planDigest },
    { clock },
  );
  if (applied.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(applied.disposition, "published");
  equal(applied.package.requirementId, ready.requirementId);
  equal(existsSync(stage), false);
  equal(
    readFileSync(
      path.join(root, "Ledger", "requirements", ready.requirementId, "landing.md"),
      "utf8",
    ),
    FIXTURE_LANDING_MARKDOWN,
  );
});

test("创建被打断在认领之前：同一个请求再发一次沿用标记里的时间把它做完（ADR-0031，5a 的 B 行）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const publishRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, publishRequest, {
    clock,
  });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  const published = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...publishRequest, mode: "apply", planDigest: ready.planDigest },
    { clock },
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const createRequest = {
    root,
    mode: "apply",
    requirementId: published.package.requirementId,
    demand: {
      title: "被打断的认领",
      goal: "验证创建被打断之后重发续上。",
      completionDefinition: "重发得到同一个 Demand。",
    },
  };
  // 让看板目录写不进去：Demand 根已经改名生效、根里留着发布标记，认领没有落账——创建停在半路。
  const boardPath = path.join(root, ".wakeflow-active/current/board");
  const indexPath = path.join(boardPath, "index.md");
  chmodSync(boardPath, 0o500);
  const firstAt = parseUtcInstant("2026-09-04T12:00:00.000Z");
  try {
    await rejects(
      CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, createRequest, { clock: () => firstAt }),
    );
  } finally {
    chmodSync(boardPath, 0o700);
  }
  const stillPending = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: published.package.requirementId,
  });
  if (stillPending.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  equal(stillPending.package.status, "pending");

  // 时钟已经往前走了。重发的请求读到标记、沿用它记下的时间，得到同一份事务，各步按"已经做过"重入。
  const replayed = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, createRequest, {
    clock: () => parseUtcInstant("2026-09-04T12:30:00.000Z"),
  });
  if (replayed.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  equal(replayed.publication.claim.requirementId, published.package.requirementId);
  const demandRoot = path.join(root, ".wakeflow-active/current", replayed.publication.demandId);
  const identity = JSON.parse(readFileSync(path.join(demandRoot, "identity.json"), "utf8")) as {
    createdAt: string;
  };
  equal(identity.createdAt, firstAt);
  equal(existsSync(path.join(demandRoot, "transactions", "publication.json")), false);
  equal(existsSync(indexPath), true);
});

test("创建被打断在认领之前、需求包随后被撤回：recover 退役这个认领不了的根并放开 pod（L10）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const publishRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, publishRequest, {
    clock,
  });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  const published = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...publishRequest, mode: "apply", planDigest: ready.planDigest },
    { clock },
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const createRequest = {
    root,
    mode: "apply",
    requirementId: published.package.requirementId,
    demand: { title: "被打断", goal: "之后包被撤回。", completionDefinition: "看 recover。" },
  };
  const boardPath = path.join(root, ".wakeflow-active/current/board");
  chmodSync(boardPath, 0o500);
  try {
    await rejects(CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, createRequest, { clock }));
  } finally {
    chmodSync(boardPath, 0o700);
  }
  const current = path.join(root, ".wakeflow-active/current");
  const demandId = readdirSync(current).find((name) => name.startsWith("demand_"));
  if (demandId === undefined) throw new Error("Expected the Demand root in place.");

  const withdrawRequest = {
    root,
    mode: "preview",
    action: "withdraw",
    requirementId: published.package.requirementId,
    expectedStateDigest: published.package.stateDigest,
    reason: "不做了",
  };
  const withdrawPreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    withdrawRequest,
    { clock },
  );
  if (
    withdrawPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    withdrawPreview.planDigest === null
  )
    throw new Error("Expected a ready withdrawal.");
  await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...withdrawRequest, mode: "apply", planDigest: withdrawPreview.planDigest },
    { clock },
  );

  // 这次创建再也认领不了：recover 把根退役并说明，不再一直报认领冲突。
  await rejects(
    CREATE_DEMAND_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { root, mode: "recover", operationId: demandId },
      { clock },
    ),
    (error: unknown) =>
      error instanceof WakeflowError &&
      error.code === "precondition-failed" &&
      error.reason === "creation-abandoned" &&
      error.details?.requirementId === published.package.requirementId &&
      error.details?.packageStatus === "withdrawn",
  );
  equal(existsSync(path.join(current, demandId)), false, "the unclaimable root is still there");
  deepEqual(
    readdirSync(current).filter((name) => name.includes(demandId)),
    [],
    "no retired remainder of the root",
  );

  // pod 放开了：原请求只剩"包已撤回"这一条阻塞，不再有 pod-busy。
  const again = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, createRequest, { clock });
  if (again.kind !== "WakeflowDemandCreationPreview") throw new Error("Expected a preview.");
  deepEqual(again.blockers, ["package-claim:withdrawn"]);
});

test("阻塞：缺章、隐私命中、测试决策与类型不符；未知窗口与设计面是错误", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(
    workspace,
    `${FIXTURE_REQUIREMENT_MARKDOWN}\n## 附注\n\n密钥 sk-ant-abcdefghijklmnopqrstuvwxyz0123456789\n`,
    "## 已核实的代码事实\n\nx\n",
  );
  const preview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace, {
        confirmation: { confirmedAt: CONFIRMED_AT },
        testingDecision: { mode: "not-applicable", summary: "无" },
      }),
    },
    { clock },
  );
  if (preview.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  equal(preview.status, "blocked");
  equal(
    preview.blockers.some((blocker) => blocker.startsWith("privacy-violation:requirement.md:")),
    true,
  );
  equal(preview.blockers.includes("missing-section:landing.md#landing-plan"), true);
  equal(preview.blockers.includes("missing-section:landing.md#testing-decision"), true);
  equal(preview.blockers.includes("testing-decision-mode"), true);
  equal(JSON.stringify(preview).includes("sk-ant-"), false, "preview echoed a credential");
  await expectFailure(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, {
          originWindowId: "window_00000000-0000-4000-8000-000000000000",
        }),
      },
      { clock },
    ),
    "not-found",
    "origin-window",
  );
  await expectFailure(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, {
          designSurfaceId: "surface_00000000-0000-4000-8000-000000000000",
        }),
      },
      { clock },
    ),
    "not-found",
    "design-surface",
  );
});

test("parked 包 activate 回到 pending，withdraw 用 CAS，supersedes 撤回旧包", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const parkedRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, {
      confirmation: { confirmedAt: CONFIRMED_AT },
      parked: { trigger: "等待接口冻结" },
    }),
  };
  const parkedPreview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, parkedRequest, {
    clock,
  });
  if (
    parkedPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    parkedPreview.planDigest === null
  )
    throw new Error("Expected ready.");
  const parked = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...parkedRequest, mode: "apply", planDigest: parkedPreview.planDigest },
    { clock },
  );
  if (parked.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(parked.package.status, "parked");

  const activateRequest = {
    root,
    mode: "preview",
    action: "activate",
    requirementId: parked.package.requirementId,
    expectedStateDigest: parked.package.stateDigest,
  };
  const activatePreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    activateRequest,
    { clock },
  );
  if (
    activatePreview.kind !== "WakeflowRequirementPublicationPreview" ||
    activatePreview.planDigest === null
  )
    throw new Error("Expected ready.");
  const activated = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...activateRequest, mode: "apply", planDigest: activatePreview.planDigest },
    { clock },
  );
  if (activated.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(activated.disposition, "activated");
  equal(activated.package.status, "pending");
  equal(activated.package.revision, 2);

  const stale = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...activateRequest, action: "withdraw", reason: "过时" },
    { clock },
  );
  if (stale.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  deepEqual(stale.blockers, ["claim-state-drift"]);

  // 改内容重发：新包 supersedes 旧包，旧包自动撤回。
  writeDrafts(
    workspace,
    FIXTURE_REQUIREMENT_MARKDOWN.replace(
      "让 Controller 能从需求包创建 Demand。",
      "让 Controller 能从需求包创建 Demand，并看到看板。",
    ),
  );
  const successorRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, {
      confirmation: { confirmedAt: CONFIRMED_AT },
      supersedes: parked.package.requirementId,
    }),
  };
  const successorPreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    successorRequest,
    { clock },
  );
  if (
    successorPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    successorPreview.planDigest === null
  )
    throw new Error("Expected ready.");
  equal(successorPreview.requirementId === parked.package.requirementId, false);
  const successor = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...successorRequest, mode: "apply", planDigest: successorPreview.planDigest },
    { clock: () => parseUtcInstant("2026-09-04T12:00:00.000Z") },
  );
  if (successor.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(successor.disposition, "published");
  equal(successor.superseded?.status, "withdrawn");
  equal(successor.superseded?.requirementId, parked.package.requirementId);
  const list = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "list",
    filter: { statuses: ["pending"] },
  });
  if (list.kind !== "WakeflowBoardList") throw new Error("Expected a list.");
  deepEqual(
    list.packages.map((entry) => entry.requirementId),
    [successor.package.requirementId],
  );
  deepEqual({ ...list.counts }, { pending: 1, parked: 0, claimed: 0, withdrawn: 1, archived: 0 });

  const withdrawRequest = {
    root,
    mode: "preview",
    action: "withdraw",
    requirementId: successor.package.requirementId,
    expectedStateDigest: successor.package.stateDigest,
    reason: "范围合并",
  };
  const withdrawPreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    withdrawRequest,
    { clock },
  );
  if (
    withdrawPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    withdrawPreview.planDigest === null
  )
    throw new Error("Expected ready.");
  const withdrawn = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...withdrawRequest, mode: "apply", planDigest: withdrawPreview.planDigest },
    { clock },
  );
  if (withdrawn.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(withdrawn.disposition, "withdrawn");
  equal(withdrawn.next.frontier, null);
  // 看板视图带撤回原因：被替代包是 superseded-by:<后继>，用户撤回的是请求里的原因（§13.126）。
  const supersededView = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: parked.package.requirementId,
  });
  if (supersededView.kind !== "WakeflowBoardPackage") throw new Error("Expected a package.");
  deepEqual(
    { ...supersededView.package.withdrawal },
    {
      reason: `superseded-by:${successor.package.requirementId}`,
      withdrawnAt: "2026-09-04T12:00:00.000Z",
    },
  );
  const withdrawnView = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: successor.package.requirementId,
  });
  if (withdrawnView.kind !== "WakeflowBoardPackage") throw new Error("Expected a package.");
  equal(withdrawnView.package.withdrawal?.reason, "范围合并");
  equal(withdrawnView.package.status, "withdrawn");
  const index = readFileSync(path.join(root, ".wakeflow-active/current/board/index.md"), "utf8");
  equal(index.includes(successor.package.requirementId), false, "withdrawn package still listed");
});

/** 带确认时间的发布预览与它的 apply；效果测试共用。 */
function publicationSteps(workspace: Workspace) {
  const preview = async (overrides: Record<string, unknown>) => {
    const request = {
      root: workspace.root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace, {
        confirmation: { confirmedAt: CONFIRMED_AT },
        ...overrides,
      }),
    };
    const result = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
    if (result.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected a preview.");
    return { request, result };
  };
  const apply = async (request: Record<string, unknown>, planDigest: string | null) => {
    if (planDigest === null) throw new Error("Expected a ready preview.");
    const applied = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest },
      { clock },
    );
    if (applied.kind !== "WakeflowRequirementPublicationMutation")
      throw new Error("Expected a mutation.");
    return applied;
  };
  return { preview, apply };
}

/** 结果对象没有原型：比较前摊成普通对象。 */
function effectsOf(result: { readonly summary: { readonly effects?: readonly object[] } | null }) {
  return result.summary?.effects?.map((effect) => ({ ...effect }));
}

const CHANGED_REQUIREMENT_MARKDOWN = FIXTURE_REQUIREMENT_MARKDOWN.replace(
  "让 Controller 能从需求包创建 Demand。",
  "让 Controller 能从需求包创建 Demand，并看到看板。",
);

test("确认摘要说出这次应用做什么（1.4.12 E2b）：替代的包撤回或保持原样、补充的工作交给谁、搁置到什么时候；效果的文字不进记录，计划记着对被替代包的处置，它在预览与应用之间变了是 plan-drift（复审 M1）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  writeDrafts(workspace);
  const first = await preview({});
  const original = (await apply(first.request, first.result.planDigest)).package.requirementId;

  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  const before = await preview({ supersedes: original });
  deepEqual(effectsOf(before.result), [
    {
      kind: "supersedes",
      text: `Replaces "示例需求" (${original}): applying this withdraws it from the board.`,
    },
  ]);
  // 旧包在预览与应用之间被认领（复审 M1）：使用者确认的是"撤回它"，apply 不能把它留在原地——计划记着对它的
  // 处置，计划摘要变了，拿早先那次预览的摘要应用是 plan-drift。
  const claimed = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: workspace.root,
    mode: "apply",
    requirementId: original,
    demand: { title: "认领旧包", goal: "让旧包处于认领中。", completionDefinition: "旧包已认领。" },
  });
  if (claimed.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  const demandId = claimed.publication.demandId;
  await expectFailure(
    apply(before.request, before.result.planDigest),
    "precondition-failed",
    "plan-drift",
  );
  const after = await preview({ supersedes: original });
  deepEqual(effectsOf(after.result), [
    {
      kind: "supersedes",
      text: `Replaces "示例需求" (${original}), which Demand ${demandId} has claimed: applying this leaves it as it is, and this package should be claimed only after that Demand is completed or cancelled.`,
    },
  ]);
  equal(after.result.planDigest === before.result.planDigest, false);
  // 再确认一次说法变了的那一页、用它的摘要应用：旧包保持原样；效果的文字不进记录。
  const successor = await apply(after.request, after.result.planDigest);
  equal(successor.superseded?.status, "claimed");
  const record = readFileSync(
    path.join(
      workspace.root,
      "Ledger",
      "requirements",
      successor.package.requirementId,
      "record.json",
    ),
    "utf8",
  );
  equal(record.includes("effects") || record.includes("Replaces"), false);

  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const supplement = await preview({
    title: "补充需求",
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
    supplements: original,
  });
  deepEqual(effectsOf(supplement.result), [
    {
      kind: "supplements",
      text: `Adds to "示例需求" (${original}): this work goes to Demand ${demandId} after that Demand completes it; if that Demand is cancelled, no Demand takes this work: Design withdraws or republishes it.`,
    },
  ]);
  const parked = await preview({ title: "搁置的需求", parked: { trigger: "接口冻结之后" } });
  deepEqual(effectsOf(parked.result), [
    { kind: "parked", text: "Parked on the board until: 接口冻结之后" },
  ]);
});

test("确认摘要的效果按工作区语言说（1.4.12 E2b）：中文工作区里替代、搁置与补充各一行，次序是替代、补充、搁置", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t, "zh-Hans");
  const { preview, apply } = publicationSteps(workspace);
  writeDrafts(workspace);
  const first = await preview({});
  const original = (await apply(first.request, first.result.planDigest)).package.requirementId;
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  const successor = await preview({ supersedes: original, parked: { trigger: "等待接口冻结" } });
  deepEqual(effectsOf(successor.result), [
    { kind: "supersedes", text: `替代“示例需求”（${original}）：应用后它从看板撤回。` },
    { kind: "parked", text: "在看板上搁置，直到：等待接口冻结" },
  ]);
  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const supplement = await preview({
    title: "补充需求",
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
    supplements: original,
  });
  deepEqual(effectsOf(supplement.result), [
    {
      kind: "supplements",
      text: `补充“示例需求”（${original}）：这份工作交给将来完成那个需求的 Demand。`,
    },
  ]);
});

test("父需求撤回了的 supplement 包在预览就阻塞（1.4.12 E2b，L05 D1）：被替代的父需求点出后继，Design 撤回的只说撤回、不回显原因；摘要说没有 Demand 会接这份工作", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  writeDrafts(workspace);
  const first = await preview({});
  const parent = (await apply(first.request, first.result.planDigest)).package.requirementId;
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  const replacing = await preview({ supersedes: parent });
  const successor = (await apply(replacing.request, replacing.result.planDigest)).package;

  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const supplement = {
    title: "补充需求",
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
  };
  const toSuperseded = await preview({ ...supplement, supplements: parent });
  equal(toSuperseded.result.planDigest, null);
  deepEqual(toSuperseded.result.blockers, [
    `supplements-parent-withdrawn:superseded-by:${successor.requirementId}`,
  ]);
  deepEqual(effectsOf(toSuperseded.result), [
    {
      kind: "supplements",
      text: `Adds to "示例需求" (${parent}), which is withdrawn: no Demand will ever take this work.`,
    },
  ]);
  // 后继才是该补充的那个；Design 再把后继撤回，它也一样。
  deepEqual(
    (await preview({ ...supplement, supplements: successor.requirementId })).result.blockers,
    [],
  );
  const withdrawRequest = {
    root: workspace.root,
    mode: "preview",
    action: "withdraw",
    requirementId: successor.requirementId,
    expectedStateDigest: successor.stateDigest,
    reason: "范围合并",
  };
  const withdrawPreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    withdrawRequest,
    { clock },
  );
  if (withdrawPreview.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  await apply(withdrawRequest, withdrawPreview.planDigest);
  deepEqual(
    (await preview({ ...supplement, supplements: successor.requirementId })).result.blockers,
    ["supplements-parent-withdrawn"],
  );
});

test("落地的 supplement 包重放返回它的记录（1.4.12 E2b 复审 M2）：父需求随后被 Design 撤回、或认领父需求的 Demand 随后被取消，同一个 apply 仍答 current；新的补充照旧在预览被挡住", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  writeDrafts(workspace);
  const first = await preview({});
  const parent = (await apply(first.request, first.result.planDigest)).package;
  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const supplement = {
    title: "补充需求",
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
  };

  // 探针 A：父需求 pending 时补充落地，Design 随后撤回父需求。
  const toPending = await preview({ ...supplement, supplements: parent.requirementId });
  equal((await apply(toPending.request, toPending.result.planDigest)).disposition, "published");
  const withdrawRequest = {
    root: workspace.root,
    mode: "preview",
    action: "withdraw",
    requirementId: parent.requirementId,
    expectedStateDigest: parent.stateDigest,
    reason: "范围合并",
  };
  const withdrawPreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    withdrawRequest,
    { clock },
  );
  if (withdrawPreview.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  await apply(withdrawRequest, withdrawPreview.planDigest);
  equal((await apply(toPending.request, toPending.result.planDigest)).disposition, "current");
  deepEqual(
    (await preview({ ...supplement, title: "另一个补充", supplements: parent.requirementId }))
      .result.blockers,
    ["supplements-parent-withdrawn"],
  );

  // 探针 C：父需求被 Demand 认领时补充落地，那个 Demand 随后被取消（父需求随之撤回）。
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  const second = await preview({ title: "第二个父需求" });
  const claimedParent = (await apply(second.request, second.result.planDigest)).package
    .requirementId;
  const claimed = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: workspace.root,
    mode: "apply",
    requirementId: claimedParent,
    demand: {
      title: "认领父需求",
      goal: "让父需求处于认领中。",
      completionDefinition: "父需求已认领。",
    },
  });
  if (claimed.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  const toClaimed = await preview({ ...supplement, supplements: claimedParent });
  equal((await apply(toClaimed.request, toClaimed.result.planDigest)).disposition, "published");
  const cancel = { root: workspace.root, demandId: claimed.publication.demandId, reason: "不做了" };
  const cancelPreview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancel,
    mode: "preview",
  });
  if (
    cancelPreview.kind !== "WakeflowDemandCancellationPreview" ||
    cancelPreview.planDigest === null
  )
    throw new Error("Expected a ready cancellation preview.");
  await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancel,
    mode: "apply",
    planDigest: cancelPreview.planDigest,
  });
  equal((await apply(toClaimed.request, toClaimed.result.planDigest)).disposition, "current");
});

test("status 按看板的次序列出认领（优先级，再按发布时间），没有 pod 能接时不列认领（1.4.12 E2a，L12 D5）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  const publish = async (overrides: Record<string, unknown>) => {
    const previewed = await preview(overrides);
    return (await apply(previewed.request, previewed.result.planDigest)).package;
  };
  // id 由内容派生，内容里有夹具每次新生成的 programId：逐个试标题。低优先级的取 id 在 `requirement_8` 之下的一个
  // （每试一次一半的机会），高优先级的取 id 排在它之后的一个（每次至少一半），两轮各以至多 2^-32 失败；
  // id 的次序与看板的次序相反——按 id 排就会把低优先级的排在前面。
  writeDrafts(workspace);
  let lowTitle: string | undefined;
  for (let attempt = 0; attempt < 32 && lowTitle === undefined; attempt += 1) {
    const candidate = `排序甲-${attempt}`;
    const previewed = await preview({ title: candidate, priority: "P2" });
    if ((previewed.result.requirementId ?? "~") < "requirement_8") lowTitle = candidate;
  }
  if (lowTitle === undefined) throw new Error("Expected a title whose id sorts below 8.");
  const low = await publish({ title: lowTitle, priority: "P2" });
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  let highTitle: string | undefined;
  for (let attempt = 0; attempt < 32 && highTitle === undefined; attempt += 1) {
    const candidate = `排序乙-${attempt}`;
    const previewed = await preview({ title: candidate, priority: "P1" });
    if ((previewed.result.requirementId ?? "") > low.requirementId) highTitle = candidate;
  }
  if (highTitle === undefined)
    throw new Error("Expected a title whose id sorts after the low one.");
  const high = await publish({ title: highTitle, priority: "P1" });
  equal(high.requirementId > low.requirementId, true);
  const claims = async () =>
    (await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root: workspace.root })).nextActions
      .filter((action) => action.reason === "requirement-claim")
      .map((action) => action.subject);
  deepEqual(await claims(), [high.requirementId, low.requirementId]);

  // 唯一的 pod（primary）被一个 Demand 占着：剩下的包没有 pod 能接，不列认领。
  const created = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: workspace.root,
    mode: "apply",
    requirementId: high.requirementId,
    demand: { title: "占着 primary", goal: "占着唯一的 pod。", completionDefinition: "pod 被占。" },
  });
  if (created.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  deepEqual(await claims(), []);
});

test("父需求撤回了的 pending 补充包在 status 里有一步 Design 的出路（1.4.12 E2a，H37）：三种原因各点出父需求的去向，不再列认领；撤回或重新发布之后这一步消失", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const publish = async (overrides: Record<string, unknown>) => {
    const previewed = await preview(overrides);
    return (await apply(previewed.request, previewed.result.planDigest)).package;
  };
  const supplementTo = (parent: string, title: string, extra: Record<string, unknown> = {}) =>
    publish({
      title,
      demandType: "supplement",
      requirementPath: "drafts/supplement.md",
      supplements: parent,
      ...extra,
    });
  const withdraw = async (pending: { requirementId: string; stateDigest: string }) => {
    const request = {
      root: workspace.root,
      mode: "preview",
      action: "withdraw",
      requirementId: pending.requirementId,
      expectedStateDigest: pending.stateDigest,
      reason: "范围合并",
    };
    const previewed = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, {
      clock,
    });
    if (previewed.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected a preview.");
    await apply(request, previewed.planDigest);
  };
  /** 这个包在 status 里的条目与它在看板一节里写着的父需求去向。 */
  const statusOf = async (requirementId: string) => {
    const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, { root: workspace.root });
    const item = status.board.pending.find((entry) => entry.requirementId === requirementId);
    return {
      actions: status.nextActions
        .filter((action) => action.subject === requirementId)
        .map((action) => [action.reason, action.owner, action.tool]),
      parentWithdrawal: item?.parentWithdrawal === undefined ? null : { ...item.parentWithdrawal },
    };
  };
  const STRANDED = [["supplement-stranded", "user", "wakeflow_publish_requirement"]];

  // 原因一：父需求 pending 时补充落地，Design 随后撤回父需求。父需求还在时补充没有任何一步（它等父需求的 Demand）。
  writeDrafts(workspace);
  const first = await publish({ title: "父需求一" });
  const firstSupplement = await supplementTo(first.requirementId, "补充一");
  deepEqual(await statusOf(firstSupplement.requirementId), { actions: [], parentWithdrawal: null });
  await withdraw(first);
  const withdrawn = await statusOf(firstSupplement.requirementId);
  deepEqual(withdrawn.actions, STRANDED);
  equal(withdrawn.parentWithdrawal?.kind, "withdrawn");
  equal(withdrawn.parentWithdrawal?.wayOut.includes("withdraw this package"), true);
  await withdraw(firstSupplement);
  deepEqual(await statusOf(firstSupplement.requirementId), { actions: [], parentWithdrawal: null });

  // 原因二：父需求被替代。重新发布为后继的补充（supersedes 这一份）之后旧的那一份不在 pending 里，这一步消失。
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN);
  const second = await publish({ title: "父需求二" });
  const secondSupplement = await supplementTo(second.requirementId, "补充二");
  const successor = await publish({ title: "父需求二（新）", supersedes: second.requirementId });
  const superseded = await statusOf(secondSupplement.requirementId);
  deepEqual(superseded.actions, STRANDED);
  deepEqual(
    [superseded.parentWithdrawal?.kind, superseded.parentWithdrawal?.successorId],
    ["superseded", successor.requirementId],
  );
  equal(superseded.parentWithdrawal?.wayOut.includes(successor.requirementId), true);
  const republished = await supplementTo(successor.requirementId, "补充二（新）", {
    supersedes: secondSupplement.requirementId,
  });
  deepEqual(await statusOf(secondSupplement.requirementId), {
    actions: [],
    parentWithdrawal: null,
  });
  deepEqual(await statusOf(republished.requirementId), { actions: [], parentWithdrawal: null });

  // 原因三：认领父需求的 Demand 被取消。
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN.replace("看板", "看板与历史"));
  const third = await publish({ title: "父需求三" });
  const claimed = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root: workspace.root,
    mode: "apply",
    requirementId: third.requirementId,
    demand: {
      title: "认领父需求三",
      goal: "让父需求处于认领中。",
      completionDefinition: "父需求已认领。",
    },
  });
  if (claimed.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  const thirdSupplement = await supplementTo(third.requirementId, "补充三");
  const cancel = { root: workspace.root, demandId: claimed.publication.demandId, reason: "不做了" };
  const cancelPreview = await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancel,
    mode: "preview",
  });
  if (
    cancelPreview.kind !== "WakeflowDemandCancellationPreview" ||
    cancelPreview.planDigest === null
  )
    throw new Error("Expected a ready cancellation preview.");
  await CANCEL_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...cancel,
    mode: "apply",
    planDigest: cancelPreview.planDigest,
  });
  const cancelled = await statusOf(thirdSupplement.requirementId);
  deepEqual(cancelled.actions, STRANDED);
  deepEqual(
    [cancelled.parentWithdrawal?.kind, cancelled.parentWithdrawal?.demandId],
    ["demand-cancelled", claimed.publication.demandId],
  );
  await withdraw(thirdSupplement);
  deepEqual(await statusOf(thirdSupplement.requirementId), { actions: [], parentWithdrawal: null });
});

/** 确认摘要计入合计上限的码点数：各节、测试决策摘要与效果（`boundSummarySections`）。 */
function summaryTotal(result: {
  readonly summary: {
    readonly sections: readonly { readonly text: string }[];
    readonly testingDecision: { readonly summary: string };
    readonly effects?: readonly { readonly text: string }[];
  } | null;
}): number {
  if (result.summary === null) throw new Error("Expected a summary.");
  return [
    ...result.summary.sections.map((section) => section.text),
    result.summary.testingDecision.summary,
    ...(result.summary.effects ?? []).map((effect) => effect.text),
  ].reduce((sum, text) => sum + Array.from(text).length, 0);
}

test("落地的替代重放返回它的记录（1.4.12 E2b 复审 M2）：旧包已被这一份撤回，效果换成更长的那句、把摘要推过合计也不挡它；计划对旧包的处置仍是撤回，计划摘要不变", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview, apply } = publicationSteps(workspace);
  writeDrafts(workspace);
  const first = await preview({});
  const original = (await apply(first.request, first.result.planDigest)).package.requirementId;
  // 合计压到上限之下五个码点：落地方案里的测试决策与目标两节各约一万二。
  const landing = `${FIXTURE_LANDING_MARKDOWN}\n${"测".repeat(11_900)}\n`;
  writeDrafts(workspace, CHANGED_REQUIREMENT_MARKDOWN, landing);
  const pad =
    SUMMARY_TOTAL_MAXIMUM - 5 - summaryTotal((await preview({ supersedes: original })).result);
  writeDrafts(
    workspace,
    CHANGED_REQUIREMENT_MARKDOWN.replace("并看到看板。", `并看到看板。${"目".repeat(pad)}`),
    landing,
  );
  const replacing = await preview({ supersedes: original });
  equal(summaryTotal(replacing.result), SUMMARY_TOTAL_MAXIMUM - 5);
  const landed = await apply(replacing.request, replacing.result.planDigest);
  equal(landed.superseded?.status, "withdrawn");
  const again = await preview({ supersedes: original });
  deepEqual(effectsOf(again.result), [
    {
      kind: "supersedes",
      text: `Replaces "示例需求" (${original}), which is withdrawn: applying this leaves it as it is.`,
    },
  ]);
  equal(summaryTotal(again.result) > SUMMARY_TOTAL_MAXIMUM, true);
  equal(again.result.planDigest, replacing.result.planDigest);
  equal((await apply(replacing.request, replacing.result.planDigest)).disposition, "current");
});

test("草稿里的绝对路径有三种结局（1.4.12 E2b，L05 C3）：请求字段里是 privacy-violation，确认摘要的一节里是 output-boundary，别的章节照写", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const { preview } = publicationSteps(workspace);
  const local = path.join(homedir(), "notes", "plan.md");
  writeDrafts(workspace);
  await expectFailure(preview({ title: `计划见 ${local}` }), "privacy-violation", "private-value");
  writeDrafts(
    workspace,
    FIXTURE_REQUIREMENT_MARKDOWN.replace(
      "让 Controller 能从需求包创建 Demand。",
      `让 Controller 能从需求包创建 Demand，计划见 ${local}。`,
    ),
  );
  await expectFailure(preview({}), "output-boundary", "private-value");
  writeDrafts(
    workspace,
    FIXTURE_REQUIREMENT_MARKDOWN,
    FIXTURE_LANDING_MARKDOWN.replace("目前不存在。", `目前不存在，笔记在 ${local}。`),
  );
  equal((await preview({})).result.status, "ready");
});

test("同一份需求包的两次应用同时到达：账本记录锁让它们先后进行，两次都成功，账本里只有同一条记录", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  const apply = () =>
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest: ready.planDigest },
      { clock },
    );
  const results = await Promise.all([apply(), apply()]);
  for (const result of results) {
    equal(result.kind, "WakeflowRequirementPublicationMutation");
  }
  const requirementIds = results.map((result) =>
    result.kind === "WakeflowRequirementPublicationMutation" ? result.package.requirementId : null,
  );
  equal(requirementIds[0], requirementIds[1]);
  // 账本里只有这一条记录，暂存目录没有留下东西。
  deepEqual(readdirSync(path.join(root, "Ledger", "transactions")), []);
  equal(readdirSync(path.join(root, "Ledger", "requirements")).length, 1);
});

test("账本记录锁拿不到：等到超时是可重试的 concurrency-conflict/ledger-lock，锁文件不安全是不可重试的 io-failure/ledger-lock，内层原因是锁的原因（L24）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  const apply = () =>
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest: ready.planDigest },
      { clock },
    );
  const refusedAs = (code: string, retryable: boolean, causeReason: string) => (error: unknown) => {
    if (!(error instanceof WakeflowError)) return false;
    const details = error.toPublicDetails();
    deepEqual(
      [details.code, details.reason, details.path, details.retryable, details.causeReason],
      [code, "ledger-lock", "$ledger", retryable, causeReason],
    );
    return true;
  };
  makeWorkspaceLockBusyAndExpired(t, "ledger-record");
  await rejects(apply(), refusedAs("concurrency-conflict", true, "timeout"));
  t.mock.restoreAll();
  const lockPath = path.join(root, ...workspaceLockRef("ledger-record").split("/"));
  rmSync(lockPath, { force: true });
  mkdirSync(lockPath, { mode: 0o700 });
  await rejects(apply(), refusedAs("io-failure", false, "unsafe-lock"));
  rmSync(lockPath, { recursive: true });
  equal((await apply()).kind, "WakeflowRequirementPublicationMutation");
});

test("设计面上的文档在读的时候一直被改写（Design 窗口正在写它）：可重试的 concurrency-conflict/read-changed，位置是请求里那个文档的路径，不是这份文档不合规矩（L24）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  writeDrafts(workspace);
  const draft = path.join(workspace.designPath, "drafts", "requirement.md");
  const inspect = RootedDirectory.prototype.inspectExistingResource;
  let churns = 0;
  t.mock.method(
    RootedDirectory.prototype,
    "inspectExistingResource",
    async function (this: RootedDirectory, ...args: Parameters<typeof inspect>) {
      const snapshot = await inspect.apply(this, args);
      if (args[0] === "drafts/requirement.md") {
        churns += 1;
        writeFileSync(`${draft}.next`, readFileSync(draft), { mode: 0o644 });
        renameSync(`${draft}.next`, draft);
      }
      return snapshot;
    },
  );
  await rejects(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: workspace.root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace),
      },
      { clock },
    ),
    (error: unknown) => {
      if (!(error instanceof WakeflowError)) return false;
      const details = error.toPublicDetails();
      deepEqual(
        [details.code, details.reason, details.retryable, details.causeReason],
        ["concurrency-conflict", "read-changed", true, "source-changed"],
      );
      equal(details.path.startsWith("$request.package"), true, details.path);
      return true;
    },
  );
  equal(churns, 3);
});

// B20：上一个用例在负载下偶发 `io-failure/claim-state-read-source-changed`。这里把那次交错钉成确定的：
// 先到的 apply 新建状态文件，停在"已链接、暂存还没删"（两个链接）；后到的 apply 找到记录、不取任何锁，
// 它对状态文件的读在这一刻看路径（两个链接），赢者删暂存后才打开（一个链接）——读输给了一次原子提交。
// 稳定读取从头重读一次，看到的是已提交的那一份：两次都成功，一次 published、一次 current。
test("后到的 apply 读状态文件时输给先到者的原子新建：重读后两次都成功，一次 published、一次 current（B20）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (
    ready.kind !== "WakeflowRequirementPublicationPreview" ||
    ready.planDigest === null ||
    typeof ready.requirementId !== "string"
  )
    throw new Error("Expected a ready preview.");
  const claimRef = requirementClaimStateRef(ready.requirementId);
  const claimPath = path.join(root, claimRef);

  const winnerPaused = Promise.withResolvers<void>();
  const loserInspected = Promise.withResolvers<void>();
  const winnerUnlinked = Promise.withResolvers<void>();
  let claimStage: string | null = null;
  let windowOpen = false;
  let captured = false;
  const link = filesystemMutation.link;
  const unlink = filesystemMutation.unlink;
  const inspect = RootedDirectory.prototype.inspectExistingResource;
  // 赢者的提交点：状态文件链接上之后有两个链接，记下它的暂存。
  t.mock.method(filesystemMutation, "link", async (existing: string, target: string) => {
    await link.call(filesystemMutation, existing, target);
    if (target === claimPath && claimStage === null) claimStage = existing;
  });
  // 赢者删暂存之前停住，等输者看过路径再删。
  t.mock.method(filesystemMutation, "unlink", async (target: string) => {
    if (target === claimStage && !windowOpen) {
      windowOpen = true;
      winnerPaused.resolve();
      await loserInspected.promise;
      await unlink.call(filesystemMutation, target);
      winnerUnlinked.resolve();
      return;
    }
    await unlink.call(filesystemMutation, target);
  });
  // 输者对状态文件的第一次路径检查落在双链接窗口里，等赢者删完暂存再返回那份两个链接的快照。
  t.mock.method(
    RootedDirectory.prototype,
    "inspectExistingResource",
    async function (this: RootedDirectory, ...args: Parameters<typeof inspect>) {
      const snapshot = await inspect.apply(this, args);
      if (windowOpen && !captured && args[0] === claimRef) {
        captured = true;
        loserInspected.resolve();
        await winnerUnlinked.promise;
      }
      return snapshot;
    },
  );

  const apply = () =>
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest: ready.planDigest },
      { clock },
    );
  const winner = apply();
  await untilBarrier(winnerPaused.promise, winner, "the first apply");
  // 输者找到赢者已发布的记录，不取账本记录锁；它对看板的第一次访问就是那次不取锁的读。
  const loser = apply();
  const results = await Promise.all([winner, loser]);

  equal(captured, true, "the second apply never read the claim state inside the two-link window");
  const mutations = results.map((result) => {
    if (result.kind !== "WakeflowRequirementPublicationMutation")
      throw new Error("Expected a publication mutation.");
    return result;
  });
  deepEqual(mutations.map((result) => result.disposition).sort(), ["current", "published"]);
  equal(mutations[0]?.package.requirementId, ready.requirementId);
  equal(mutations[1]?.package.requirementId, ready.requirementId);
  equal(mutations[0]?.package.revision, 1);
  equal(mutations[1]?.package.revision, 1);
  equal(mutations[0]?.package.stateDigest, mutations[1]?.package.stateDigest);
  deepEqual(readdirSync(path.join(root, "Ledger", "transactions")), []);
  equal(readdirSync(path.join(root, "Ledger", "requirements")).length, 1);
  // 看板目录里只有索引与这一份状态：两次新建没有留下暂存。
  deepEqual(readdirSync(path.dirname(claimPath)).sort(), [
    "index.md",
    `${ready.requirementId}.json`,
  ]);
});

test("看板索引被删之后认领：重建出来的索引是配置的语言，不是英文（L10）", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await fixture(t, "zh-Hans");
  const root = workspace.root;
  writeDrafts(workspace);
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const preview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (preview.kind !== "WakeflowRequirementPublicationPreview" || preview.planDigest === null)
    throw new Error("Expected ready.");
  // 摘要里"默认与假设"未列出的那一行也是配置的语言（1.4.8）。
  const notListed = preview.summary?.sections.find(
    (section) => section.anchor === "defaults-and-assumptions",
  );
  deepEqual([notListed?.heading, notListed?.text], ["默认与假设", "未列出默认与假设。"]);
  const published = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: preview.planDigest },
    { clock },
  );
  if (published.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const indexPath = path.join(root, ".wakeflow-active/current/board/index.md");
  equal(readFileSync(indexPath, "utf8").includes("# 需求看板"), true);
  rmSync(indexPath);

  const applied = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    requirementId: published.package.requirementId,
    demand: { title: "索引重建", goal: "认领之后看索引。", completionDefinition: "索引是中文。" },
  });
  if (applied.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  const rebuilt = readFileSync(indexPath, "utf8");
  equal(
    rebuilt.includes("# 需求看板"),
    true,
    "the rebuilt index is not in the configured language",
  );
  equal(rebuilt.includes(published.package.requirementId), true);
});

test("parked 包激活后被认领：create_demand 根先建后 CAS 认领，回执修订为 3，第二个活动 Demand 被拒", {
  timeout: 90_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const parkedRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, {
      confirmation: { confirmedAt: CONFIRMED_AT },
      parked: { trigger: "等待接口冻结" },
    }),
  };
  const parkedPreview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, parkedRequest, {
    clock,
  });
  if (
    parkedPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    parkedPreview.planDigest === null
  )
    throw new Error("Expected ready.");
  const parked = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...parkedRequest, mode: "apply", planDigest: parkedPreview.planDigest },
    { clock },
  );
  if (parked.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const activateRequest = {
    root,
    mode: "preview",
    action: "activate",
    requirementId: parked.package.requirementId,
    expectedStateDigest: parked.package.stateDigest,
  };
  const activatePreview = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    activateRequest,
    { clock },
  );
  if (
    activatePreview.kind !== "WakeflowRequirementPublicationPreview" ||
    activatePreview.planDigest === null
  )
    throw new Error("Expected ready.");
  await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...activateRequest, mode: "apply", planDigest: activatePreview.planDigest },
    { clock },
  );

  const demand = {
    title: "从激活的包创建",
    goal: "验证认领修订链。",
    completionDefinition: "回执带修订 3。",
  };
  // 认领一次调用即应用（ADR-0029 决定 2）：不带 planDigest 的 apply 就地推导计划并认领。
  const applied = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    requirementId: parked.package.requirementId,
    demand,
  });
  if (applied.kind !== "WakeflowDemandCreationMutation") throw new Error("Expected a mutation.");
  equal(applied.publication.claim.requirementId, parked.package.requirementId);
  equal(applied.publication.claim.stateRevision, 3);
  const view = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: parked.package.requirementId,
  });
  if (view.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  equal(view.package.status, "claimed");
  equal(view.package.claim?.demandId, applied.publication.demandId);
  equal(view.package.revision, 3);

  // 总控已有活动 Demand：再发布一个包可以，再认领被拒（ADR-0011 D7）。
  writeDrafts(
    workspace,
    FIXTURE_REQUIREMENT_MARKDOWN.replace("让 Controller 能从需求包创建 Demand。", "第二个需求。"),
  );
  const secondRequest = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const secondPreview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, secondRequest, {
    clock,
  });
  if (
    secondPreview.kind !== "WakeflowRequirementPublicationPreview" ||
    secondPreview.planDigest === null
  )
    throw new Error("Expected ready.");
  const second = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...secondRequest, mode: "apply", planDigest: secondPreview.planDigest },
    { clock },
  );
  if (second.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const secondDemandPreview = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "preview",
    requirementId: second.package.requirementId,
    demand,
  });
  if (secondDemandPreview.kind !== "WakeflowDemandCreationPreview")
    throw new Error("Expected a preview.");
  equal(secondDemandPreview.status, "blocked");
  equal(
    secondDemandPreview.blockers.some((blocker) => blocker.startsWith("pod-busy:demand_")),
    true,
    secondDemandPreview.blockers.join(","),
  );
  // 被阻塞的一次调用认领什么都不写：结果就是那份 preview，包仍然待领。
  const blockedClaim = await CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    mode: "apply",
    requirementId: second.package.requirementId,
    demand,
  });
  if (blockedClaim.kind !== "WakeflowDemandCreationPreview")
    throw new Error("Expected the blocked plan back.");
  deepEqual(blockedClaim.blockers, secondDemandPreview.blockers);
  const stillPending = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: second.package.requirementId,
  });
  if (stillPending.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  equal(stillPending.package.status, "pending");
});

test("预览边界：日历上不存在的确认时刻是请求错误；头部隐私命中不回显摘要；长附件路径的阻塞项被截断", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  await expectFailure(
    PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, {
          confirmation: { confirmedAt: "2026-02-31T10:00:00Z" },
        }),
      },
      { clock },
    ),
    "invalid-request",
    "confirmed-at",
  );

  const secret = "sk-ant-abcdefghijklmnopqrstuvwxyz0123456789";
  const leaked = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace, {
        confirmation: { confirmedAt: CONFIRMED_AT },
        testingDecision: { mode: "controller-only", summary: `密钥 ${secret}` },
      }),
    },
    { clock },
  );
  if (leaked.kind !== "WakeflowRequirementPublicationPreview")
    throw new Error("Expected a preview.");
  equal(leaked.status, "blocked");
  equal(leaked.summary, null);
  equal(JSON.stringify(leaked).includes(secret), false, "preview echoed a credential");

  const name = `${"a".repeat(236)}.md`;
  writeFileSync(
    path.join(workspace.designPath, "drafts", name),
    "## Notes\n\nx\n\n## Notes\n\ny\n",
    {
      mode: 0o644,
    },
  );
  const long = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace, {
        confirmation: { confirmedAt: CONFIRMED_AT },
        attachments: [`drafts/${name}`],
      }),
    },
    { clock },
  );
  if (long.kind !== "WakeflowRequirementPublicationPreview") throw new Error("Expected a preview.");
  equal(long.status, "blocked");
  const duplicate = long.blockers.find((blocker) => blocker.startsWith("duplicate-section:"));
  equal(Array.from(duplicate ?? "").length, 256);
  equal(duplicate?.endsWith("…"), true);
});

test("确认摘要超了上限（1.4.11 B4）：测试决策一节被截时预览照旧给出以省略号结尾的摘要，但带不带确认时间都是 blocked、没有 planDigest", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  writeDrafts(workspace, undefined, `${FIXTURE_LANDING_MARKDOWN}\n${"测".repeat(12_100)}\n`);
  for (const confirmation of [{ confirmation: { confirmedAt: CONFIRMED_AT } }, {}]) {
    const preview = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: workspace.root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, confirmation),
      },
      { clock },
    );
    if (preview.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected a preview.");
    equal(preview.status, "blocked");
    equal(preview.planDigest, null);
    equal(
      preview.blockers.includes("summary-section-truncated:landing.md#testing-decision"),
      true,
      preview.blockers.join(","),
    );
    equal(preview.blockers.includes("summary-total-exceeded"), false);
    const testing = preview.summary?.sections.find(
      (section) => section.anchor === "testing-decision",
    );
    equal(Array.from(testing?.text ?? "").length, 12_000);
    equal(testing?.text.endsWith("测…"), true);
  }
});

test("真实环境测试的验收标准超过合同的步骤上限（1.4.11）：预览带确认时间也是 blocked、没有 planDigest，阻塞项点名两个数；到上限为止 ready", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  for (const count of [TEST_CONTRACT_STEP_MAXIMUM + 1, TEST_CONTRACT_STEP_MAXIMUM]) {
    const items = Array.from(
      { length: count },
      (_value, index) => `- AC-${index + 1} 第 ${index + 1} 条可以单独核对的标准。`,
    ).join("\n");
    writeDrafts(
      workspace,
      FIXTURE_REQUIREMENT_MARKDOWN.replace(/- AC-1[^\n]*\n- AC-2[^\n]*\n/u, `${items}\n`),
    );
    const preview = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: workspace.root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, {
          testingDecision: { mode: "real-environment", summary: "在预发环境里逐条核对。" },
          confirmation: { confirmedAt: CONFIRMED_AT },
        }),
      },
      { clock },
    );
    if (preview.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected a preview.");
    const over = count > TEST_CONTRACT_STEP_MAXIMUM;
    equal(preview.status, over ? "blocked" : "ready", preview.blockers.join(","));
    equal(preview.planDigest === null, over);
    deepEqual(
      preview.blockers.filter((blocker) => blocker.startsWith("real-environment-criteria")),
      over ? [`real-environment-criteria-exceeded:${count}:${TEST_CONTRACT_STEP_MAXIMUM}`] : [],
    );
  }
});

test("privacy suppression survives truncated diagnostics across document and header sources", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const secret = "synthetic".repeat(3);
  const credential = `PASSWORD=${secret}`;
  const duplicates = Array.from(
    { length: 64 },
    (_, i) => `\n## Extra ${i}\n\none\n\n## Extra ${i}\n\ntwo\n`,
  ).join("");
  const cases = [
    {
      name: "requirement body",
      requirement: FIXTURE_REQUIREMENT_MARKDOWN.replace(
        "让 Controller",
        `${credential}\n让 Controller`,
      ),
      overrides: {},
    },
    {
      name: "landing body",
      landing: `${FIXTURE_LANDING_MARKDOWN}\n${credential}\n`,
      overrides: {},
    },
    { name: "title", overrides: { title: credential } },
    {
      name: "testing summary",
      overrides: { testingDecision: { mode: "controller-only", summary: credential } },
    },
    {
      name: "parked trigger with missing confirmation/sections",
      landing: "# Draft only\n",
      unconfirmed: true,
      overrides: { parked: { trigger: credential } },
    },
  ];
  for (const sample of cases) {
    await t.test(sample.name, async () => {
      writeDrafts(
        workspace,
        (sample.requirement ?? FIXTURE_REQUIREMENT_MARKDOWN) + duplicates,
        sample.landing ?? FIXTURE_LANDING_MARKDOWN,
      );
      const preview = await PUBLISH_REQUIREMENT_TOOL.run(
        CODEX_TEST_HOST_RUNTIME,
        {
          root: workspace.root,
          mode: "preview",
          action: "publish",
          package: packageInput(workspace, {
            ...(sample.unconfirmed ? {} : { confirmation: { confirmedAt: CONFIRMED_AT } }),
            ...sample.overrides,
          }),
        },
        { clock },
      );
      if (preview.kind !== "WakeflowRequirementPublicationPreview")
        throw new Error("Expected preview.");
      equal(preview.status, "blocked");
      equal(preview.blockers.length, 64);
      equal(preview.summary, null);
      equal(JSON.stringify(preview).includes(secret), false);
    });
  }
  // A saturated diagnostic list alone must not suppress a clean, useful summary.
  writeDrafts(workspace, FIXTURE_REQUIREMENT_MARKDOWN + duplicates);
  const clean = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root: workspace.root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace),
    },
    { clock },
  );
  if (clean.kind !== "WakeflowRequirementPublicationPreview") throw new Error("Expected preview.");
  equal(clean.blockers.length, 64);
  equal(clean.summary?.title, "示例需求");
});

test("摘要章节上限跟随两份文档乘以摘要锚点数", () => {
  const schema = JSON.parse(
    readFileSync(
      path.join(
        process.cwd(),
        "src/contracts/schemas/entrypoints/wakeflow-requirement-publication-result.schema.json",
      ),
      "utf8",
    ),
  ) as { readonly $defs: Record<string, unknown> };
  const found: number[] = [];
  JSON.stringify(schema, (key, value: unknown) => {
    if (key === "sections" && typeof value === "object" && value !== null) {
      const bound = (value as { readonly maxItems?: unknown }).maxItems;
      if (typeof bound === "number") found.push(bound);
    }
    return value;
  });
  deepEqual(found, [2 * REQUIREMENT_SUMMARY_ANCHORS.length]);
  // 每一节正文的上限跟着确认摘要的每节上限（1.4.11 B4）。
  const sectionText = (
    (schema.$defs.previewSummary as { readonly properties: Record<string, unknown> }).properties
      .sections as { readonly items: { readonly properties: Record<string, unknown> } }
  ).items.properties.text as { readonly maxLength: number };
  equal(sectionText.maxLength, SUMMARY_SECTION_MAXIMUM);
});

test("带“可由 Controller 直接决定的事项”一节的需求包：预览的摘要把它列成 cd-N 给使用者确认，发布后的记录与看板的包视图带着 controller-decisions 这个锚点（ADR-0011 的 2026-11-30 补记）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(
    workspace,
    `${FIXTURE_REQUIREMENT_MARKDOWN}\n## Decisions the Controller may take\n\n1. A check that already failed in the baseline run is judged as no new failure.\n2. A check that differs between two runs of the same tree is listed, not blocking.\n`,
  );
  const request = {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
  };
  const ready = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
  if (ready.kind !== "WakeflowRequirementPublicationPreview" || ready.planDigest === null)
    throw new Error("Expected a ready preview.");
  deepEqual(ready.blockers, []);
  deepEqual(ready.summary?.missingSections, []);
  deepEqual(
    ready.summary?.sections.map((section) => section.anchor),
    [
      "goal",
      "completion-definition",
      "non-goals",
      "acceptance-criteria",
      "controller-decisions",
      "defaults-and-assumptions",
      "testing-decision",
    ],
  );
  const delegated = ready.summary?.sections.find(
    (section) => section.anchor === "controller-decisions",
  );
  equal(delegated?.heading, "Decisions the Controller may take");
  equal(
    delegated?.text,
    "cd-1: A check that already failed in the baseline run is judged as no new failure.\ncd-2: A check that differs between two runs of the same tree is listed, not blocking.",
  );

  const applied = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    { ...request, mode: "apply", planDigest: ready.planDigest },
    { clock },
  );
  if (applied.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  equal(applied.disposition, "published");
  const view = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: applied.package.requirementId,
  });
  if (view.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  deepEqual(
    view.record.sections
      .filter((section) => section.anchor === "controller-decisions")
      .map((section) => `${section.path}#${section.heading}`),
    ["requirement.md#Decisions the Controller may take"],
  );
});

test("带“默认与假设”一节的需求包：预览的摘要把它列成 da-N 给使用者确认、不再补未列出的那一行；写在 landing 里也算；发布后的记录带着这个锚点（1.4.8）", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  const section =
    "\n## Defaults and assumptions\n\n- Keep the current timeout; the other choice is to make it configurable.\n- One caller only; check by searching the references.\n";
  const previewOf = async (requirement: string, landing: string) => {
    writeDrafts(workspace, requirement, landing);
    const preview = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
      },
      { clock },
    );
    if (preview.kind !== "WakeflowRequirementPublicationPreview" || preview.planDigest === null)
      throw new Error("Expected a ready preview.");
    return preview;
  };
  const defaultsOf = (preview: Awaited<ReturnType<typeof previewOf>>) =>
    (preview.summary?.sections ?? [])
      .filter((entry) => entry.anchor === "defaults-and-assumptions")
      .map((entry) => `${entry.path}#${entry.heading}#${entry.text}`);

  const written = await previewOf(
    `${FIXTURE_REQUIREMENT_MARKDOWN}${section}`,
    FIXTURE_LANDING_MARKDOWN,
  );
  deepEqual(defaultsOf(written), [
    "requirement.md#Defaults and assumptions#da-1: Keep the current timeout; the other choice is to make it configurable.\nda-2: One caller only; check by searching the references.",
  ]);
  const inLanding = await previewOf(
    FIXTURE_REQUIREMENT_MARKDOWN,
    `${FIXTURE_LANDING_MARKDOWN}${section}`,
  );
  deepEqual(defaultsOf(inLanding), [
    "landing.md#Defaults and assumptions#da-1: Keep the current timeout; the other choice is to make it configurable.\nda-2: One caller only; check by searching the references.",
  ]);

  // 发布后的记录带着这个锚点（它来自文档）。
  const applied = await PUBLISH_REQUIREMENT_TOOL.run(
    CODEX_TEST_HOST_RUNTIME,
    {
      root,
      mode: "apply",
      action: "publish",
      package: packageInput(workspace, { confirmation: { confirmedAt: CONFIRMED_AT } }),
      planDigest: inLanding.planDigest,
    },
    { clock },
  );
  if (applied.kind !== "WakeflowRequirementPublicationMutation")
    throw new Error("Expected a mutation.");
  const view = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: applied.package.requirementId,
  });
  if (view.kind !== "WakeflowBoardPackage") throw new Error("Expected a package view.");
  deepEqual(
    view.record.sections
      .filter((entry) => entry.anchor === "defaults-and-assumptions")
      .map((entry) => `${entry.path}#${entry.heading}`),
    ["landing.md#Defaults and assumptions"],
  );
});

test("段落、表格或缺失的验收条目在发布前阻止，旧 v1 章节语法不被改写", async (t) => {
  const workspace = await fixture(t);
  for (const [demandType, body] of [
    ["requirement", "Only a prose acceptance statement."],
    ["requirement", "| ID | Expected |\n| --- | --- |\n| AC-1 | Works |"],
    ["bug", ""],
    ["supplement", ""],
  ] as const) {
    const requirement = FIXTURE_REQUIREMENT_MARKDOWN.replace(
      /- AC-1[\s\S]*?\n\n## 用户确认/u,
      `${body}\n\n## 用户确认`,
    );
    writeDrafts(workspace, requirement);
    const result = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      {
        root: workspace.root,
        mode: "preview",
        action: "publish",
        package: packageInput(workspace, {
          demandType,
          confirmation: { confirmedAt: CONFIRMED_AT },
        }),
      },
      { clock },
    );
    if (result.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected preview.");
    equal(result.status, "blocked");
    equal(result.blockers.includes("acceptance-criteria-empty:requirement.md"), true);
    equal(result.planDigest, null);
  }
});

const SUPPLEMENT_MARKDOWN = `# 补充需求

## 需求增量

在已有切片上再加一条行为。

## 完成定义

补充的行为已实现并通过聚焦检查。

## 验收标准

- AC-1 补充的行为可见。

## 用户确认

用户于 2026-09-04T10:00:00Z 确认了需求增量与完成定义。
`;

test("supplement 包发布时说出父需求（Q7 裁决）：没说、父需求不存在、测试模式不同于父需求都阻塞；发布后记录、看板与 inspect 都带着它，别的类型带了被拒", {
  timeout: 60_000,
}, async (t) => {
  const workspace = await fixture(t);
  const root = workspace.root;
  writeDrafts(workspace);
  const publish = async (overrides: Record<string, unknown>) => {
    const request = {
      root,
      mode: "preview",
      action: "publish",
      package: packageInput(workspace, {
        confirmation: { confirmedAt: CONFIRMED_AT },
        ...overrides,
      }),
    };
    const preview = await PUBLISH_REQUIREMENT_TOOL.run(CODEX_TEST_HOST_RUNTIME, request, { clock });
    if (preview.kind !== "WakeflowRequirementPublicationPreview")
      throw new Error("Expected a preview.");
    if (preview.planDigest === null) return { blockers: preview.blockers, requirementId: null };
    const applied = await PUBLISH_REQUIREMENT_TOOL.run(
      CODEX_TEST_HOST_RUNTIME,
      { ...request, mode: "apply", planDigest: preview.planDigest },
      { clock },
    );
    if (applied.kind !== "WakeflowRequirementPublicationMutation")
      throw new Error("Expected a mutation.");
    return { blockers: preview.blockers, requirementId: applied.package.requirementId };
  };
  const parent = await publish({});
  if (parent.requirementId === null) throw new Error(parent.blockers.join(","));
  // 别的类型不能带父需求。
  deepEqual((await publish({ title: "另一个需求", supplements: parent.requirementId })).blockers, [
    "supplements-demand-type",
  ]);

  writeFileSync(path.join(workspace.designPath, "drafts", "supplement.md"), SUPPLEMENT_MARKDOWN, {
    mode: 0o644,
  });
  const supplement = {
    title: "补充需求",
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
  };
  deepEqual((await publish(supplement)).blockers, ["supplements-required"]);
  deepEqual(
    (
      await publish({
        ...supplement,
        supplements: "requirement_99999999-9999-4999-8999-999999999999",
      })
    ).blockers,
    ["supplements-unknown"],
  );
  deepEqual(
    (
      await publish({
        ...supplement,
        supplements: parent.requirementId,
        testingDecision: { mode: "real-environment", summary: "测试窗口跑合同。" },
      })
    ).blockers,
    ["supplements-testing-mode:controller-only"],
  );
  const published = await publish({ ...supplement, supplements: parent.requirementId });
  if (published.requirementId === null) throw new Error(published.blockers.join(","));

  // supplement 的 supplement 不行：父需求必须是 Demand 的源需求。
  deepEqual(
    (await publish({ ...supplement, title: "再补充", supplements: published.requirementId }))
      .blockers,
    ["supplements-parent-type:supplement"],
  );

  const view = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: published.requirementId,
  });
  if (view.view !== "package") throw new Error("Expected a package view.");
  equal(view.package.supplements, parent.requirementId);
  equal(view.package.status, "pending");
  // 父需求自己的看板状态与视图里没有这一项。
  const parentView = await INSPECT_BOARD_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    root,
    view: "package",
    requirementId: parent.requirementId,
  });
  if (parentView.view !== "package") throw new Error("Expected a package view.");
  equal(Object.hasOwn(parentView.package, "supplements"), false);
});
