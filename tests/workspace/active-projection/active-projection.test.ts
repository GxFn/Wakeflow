import { deepEqual, equal, notEqual, rejects } from "node:assert/strict";
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  statSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { type TestContext, test } from "node:test";

import {
  parseWakeflowDurableIdOfKind,
  type WakeflowDurableId,
} from "../../../src/contracts/identity/wakeflow-durable-id.js";
import { computeCanonicalJsonSha256Digest } from "../../../src/foundation/crypto/canonical-json-sha256.js";
import { computeSha256Digest, type Sha256Digest } from "../../../src/foundation/crypto/sha256.js";
import {
  issueDurableAtomicFileStageAddress,
  releaseDurableAtomicFileStageAddress,
} from "../../../src/foundation/filesystem/durable-atomic-file-stage-address.js";
import type { PortableResourcePath } from "../../../src/foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../../src/foundation/text/utf8.js";
import {
  type ActiveProjectionDemandEvidence,
  type ActiveProjectionDemandFacts,
  type ActiveProjectionFacts,
  type ActiveProjectionFile,
  inspectActiveProjectionTargets,
  publishActiveProjection,
  renderActiveProjectionFiles,
} from "../../../src/workspace/active-projection/active-projection.js";
import { materializeActiveLayout } from "../../../src/kernel/active-layout.js";
import { WakeflowError } from "../../../src/kernel/error.js";
import {
  demandProjectionIndexRef,
  demandProjectionProgressRef,
  demandProjectionRootRef,
  WAKEFLOW_ACTIVE_CURRENT_ROOT_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
} from "../../../src/kernel/layout.js";
import { durableAtomicFileStageRefForTest } from "../../foundation/filesystem/durable-atomic-file-test-support.js";
import {
  isWorkspaceLockHeld,
  withWorkspaceLock,
  workspaceLockRef,
} from "../../../src/kernel/workspace-locks.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";

useDisposableDurability();

/**
 * 1 级组件测试，放在缺省 2 级的 workspace 目录里：它测一个模块在一次性根上的读写，不经能力服务。
 * 工作区活动投影（gate-log §13.94 D5）：事实 → 四份文件的渲染，标记与指纹只绑定事实；发布在投影锁内
 * 逐文件 CAS，任一目标 unsafe（手写、符号链接、模式、硬链接）整轮零写；不活动 Demand 的页面目录只在
 * 每个成员都带标记时退休。两级容器的检查与物化在 `tests/kernel/active-layout.test.ts`。
 */

const DEMAND_A = parseWakeflowDurableIdOfKind(
  "demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  "demand",
);
const DEMAND_B = parseWakeflowDurableIdOfKind(
  "demand_bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  "demand",
);
const POD_ID = "pod_99999999-9999-4999-8999-999999999999";
const REPOSITORY_ID = "repository_22222222-2222-4222-8222-222222222222";
const MARKER = /^<!-- wakeflow:(active|demand)-projection:v1:(sha256:[0-9a-f]{64}) -->$/mu;

function digest(seed: string): Sha256Digest {
  return computeCanonicalJsonSha256Digest({ seed });
}

async function fixture(t: TestContext): Promise<RootedDirectory> {
  const absolutePath = realpathSync(mkdtempSync(path.join(os.tmpdir(), "wakeflow-projection-")));
  const root = await RootedDirectory.open(absolutePath);
  t.after(async () => {
    await root.close();
    rmSync(absolutePath, { recursive: true, force: true });
  });
  return root;
}

function demandFacts(
  demandId: WakeflowDurableId<"demand">,
  overrides: Partial<ActiveProjectionDemandFacts> = {},
): ActiveProjectionDemandFacts {
  return {
    demandId,
    title: "Plan one target task",
    demandType: "requirement",
    podId: POD_ID,
    podName: "main",
    lifecycle: "active",
    streamRevision: 2,
    stateDigest: digest(`state:${demandId}`),
    reviewSnapshotDigest: digest(`review:${demandId}`),
    route: {
      disposition: "work-available",
      frontier: "implementation-delivery-planning",
      owner: "controller",
      suggestedTool: "wakeflow_prepare_delivery",
      blockers: [],
    },
    progress: {
      implementationTargets: 1,
      implementationAccepted: 0,
      deliveriesInFlight: 0,
      resultsAwaitingReview: 0,
      testTargets: 0,
      testAccepted: 0,
    },
    targets: [
      {
        targetTaskId: "target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        workType: "implementation",
        phase: "planned",
        repositoryId: REPOSITORY_ID,
        windowId: "window_88888888-8888-4888-8888-888888888888",
        windowTitle: "ProductA",
      },
    ],
    lastEventId: null,
    awaitingDecision: null,
    parkedQuestions: [],
    evidenceCount: 0,
    goal: "Ship the sample feature end to end",
    completionDefinition: "The sample route answers and its test passes",
    requirementId: "requirement_dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    testingDecision: { mode: "controller-only", summary: "Controller runs the suite" },
    ...overrides,
  };
}

function facts(
  overrides: Partial<ActiveProjectionFacts> = {},
  demands: readonly ActiveProjectionDemandFacts[] = [demandFacts(DEMAND_A)],
): ActiveProjectionFacts {
  return {
    language: "en",
    program: {
      programId: "program_11111111-1111-4111-8111-111111111111",
      displayName: "Example Program",
    },
    configDigest: digest("config"),
    pods: [
      {
        podId: POD_ID,
        name: "main",
        placement: "primary",
        lifecycle: "open",
        activeDemandId: DEMAND_A,
        worktrees: [],
      },
    ],
    unmergedAccepted: [],
    demands,
    demandCoverage: "complete",
    activeDemands: observedDemands(...demands.map((demand) => demand.demandId)),
    ...overrides,
  };
}

/** 看全了活动 Demand 的一轮：退休遍历只在带着这份证据时进行。 */
function observedDemands(
  ...activeDemandIds: readonly WakeflowDurableId<"demand">[]
): ActiveProjectionDemandEvidence {
  return { observed: true, activeDemandIds };
}

function markerOf(content: string): { readonly kind: string; readonly fingerprint: string } {
  const match = MARKER.exec(content);
  if (match?.[1] === undefined || match[2] === undefined) throw new Error("marker missing");
  return { kind: match[1], fingerprint: match[2] };
}

function absolute(root: RootedDirectory, ref: PortableResourcePath): string {
  return path.join(root.absolutePath, ...ref.split("/"));
}

interface DiskSnapshot {
  readonly inode: number;
  readonly mode: number;
  readonly bytes: string;
}

function snapshot(root: RootedDirectory, refs: readonly PortableResourcePath[]) {
  const result = new Map<PortableResourcePath, DiskSnapshot>();
  for (const ref of refs) {
    const stat = statSync(absolute(root, ref));
    result.set(ref, {
      inode: stat.ino,
      mode: stat.mode & 0o777,
      bytes: readFileSync(absolute(root, ref), "utf8"),
    });
  }
  return result;
}

function refsOf(files: readonly Readonly<ActiveProjectionFile>[]): readonly PortableResourcePath[] {
  return files.map((entry) => entry.resourcePath);
}

function workspaceFingerprint(files: readonly Readonly<ActiveProjectionFile>[]): Sha256Digest {
  const first = files[0];
  if (first === undefined) throw new Error("no files");
  return first.fingerprint;
}

function demandFingerprint(files: readonly Readonly<ActiveProjectionFile>[]): Sha256Digest {
  const page = files.find((entry) => entry.kind === "demand");
  if (page === undefined) throw new Error("no demand page");
  return page.fingerprint;
}

test("渲染：一个 Demand 得两份工作区页与两份 Demand 页，标记合法且指纹只随绑定事实变化", () => {
  const files = renderActiveProjectionFiles(facts());
  deepEqual(refsOf(files), [
    WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
    WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
    demandProjectionIndexRef(DEMAND_A),
    demandProjectionProgressRef(DEMAND_A),
  ]);
  deepEqual(
    files.map((entry) => [entry.kind, entry.demandId]),
    [
      ["workspace", null],
      ["workspace", null],
      ["demand", DEMAND_A],
      ["demand", DEMAND_A],
    ],
  );
  // Demand 页面住在 .wakeflow-active/projections/<demandId>/，不进 Demand 根（权威树）。
  equal(demandProjectionRootRef(DEMAND_A), `.wakeflow-active/projections/${DEMAND_A}`);
  equal(
    files.every(
      (entry) => !entry.resourcePath.startsWith(`${WAKEFLOW_ACTIVE_CURRENT_ROOT_REF}/demand_`),
    ),
    true,
  );
  for (const entry of files) {
    const marker = markerOf(entry.content);
    equal(marker.kind, entry.kind === "workspace" ? "active" : "demand");
    equal(marker.fingerprint, entry.fingerprint);
    equal(entry.digest, computeSha256Digest(entry.bytes));
  }
  const workspace = workspaceFingerprint(files);
  equal(files[1]?.fingerprint, workspace);
  const demand = demandFingerprint(files);
  equal(files[3]?.fingerprint, demand);
  notEqual(workspace, demand);

  // 未绑定的事实不改指纹：程序显示名只进正文；Demand 标题不进 Demand 页指纹。
  const renamedProgram = renderActiveProjectionFiles(
    facts({
      program: { programId: "program_11111111-1111-4111-8111-111111111111", displayName: "Other" },
    }),
  );
  equal(workspaceFingerprint(renamedProgram), workspace);
  notEqual(renamedProgram[0]?.digest, files[0]?.digest, "the body still follows the facts");
  const retitled = renderActiveProjectionFiles(
    facts({}, [demandFacts(DEMAND_A, { title: "Other" })]),
  );
  equal(demandFingerprint(retitled), demand);

  // 绑定的事实各自改指纹：语言、配置摘要、状态摘要、评审快照摘要、路由、pod 集合。
  const bound: readonly (readonly [string, ActiveProjectionFacts])[] = [
    ["language", facts({ language: "zh-Hans" })],
    ["configDigest", facts({ configDigest: digest("config-2") })],
    ["stateDigest", facts({}, [demandFacts(DEMAND_A, { stateDigest: digest("state-2") })])],
    [
      "reviewSnapshotDigest",
      facts({}, [demandFacts(DEMAND_A, { reviewSnapshotDigest: digest("review-2") })]),
    ],
    [
      "route",
      facts({}, [
        demandFacts(DEMAND_A, {
          route: {
            disposition: "blocked",
            frontier: null,
            owner: "none",
            suggestedTool: null,
            blockers: ["work-claim-held"],
          },
        }),
      ]),
    ],
    [
      "pods",
      facts({
        pods: [
          {
            podId: POD_ID,
            name: "main",
            placement: "primary",
            lifecycle: "closing",
            activeDemandId: null,
            worktrees: [],
          },
        ],
      }),
    ],
    ["demandCoverage", facts({ demandCoverage: "incomplete" })],
  ];
  for (const [label, changed] of bound) {
    const rendered = renderActiveProjectionFiles(changed);
    notEqual(
      workspaceFingerprint(rendered),
      workspace,
      `${label} must change the workspace fingerprint`,
    );
    if (label !== "configDigest" && label !== "pods" && label !== "demandCoverage") {
      notEqual(demandFingerprint(rendered), demand, `${label} must change the demand fingerprint`);
    }
  }
  deepEqual(refsOf(renderActiveProjectionFiles(facts({}, []))), [
    WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
    WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
  ]);
});

test("发布：created → current（inode 不变）→ 事实变化后 updated（CAS 替换）；文件 0600；页面在 projections 目录", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());
  const refs = refsOf(files);

  const created = await publishActiveProjection(root, files);
  equal(created.disposition, "created");
  deepEqual(
    created.targets.map((target) => target.status),
    ["current", "current", "current", "current"],
  );
  deepEqual(created.retired, []);
  const first = snapshot(root, refs);
  for (const [ref, disk] of first) {
    equal(disk.mode, 0o600, `${ref} mode`);
    equal(disk.bytes, files.find((entry) => entry.resourcePath === ref)?.content);
  }
  equal(existsSync(absolute(root, demandProjectionRootRef(DEMAND_A))), true);
  equal(existsSync(path.join(root.absolutePath, ".wakeflow-active", "current", DEMAND_A)), false);

  const current = await publishActiveProjection(root, files);
  equal(current.disposition, "current");
  deepEqual(
    current.targets.map((target) => [target.status, target.currentDigest]),
    created.targets.map((target) => [target.status, target.currentDigest]),
  );
  notEqual(
    current.observationDigest,
    created.observationDigest,
    "the receipt binds its disposition",
  );
  for (const [ref, disk] of snapshot(root, refs)) {
    equal(disk.inode, first.get(ref)?.inode, `${ref} must keep its inode on a no-op round`);
  }

  const changed = renderActiveProjectionFiles(
    facts({}, [demandFacts(DEMAND_A, { stateDigest: digest("state-2"), streamRevision: 3 })]),
  );
  const before = await inspectActiveProjectionTargets(root, changed);
  deepEqual(
    before.map((target) => target.status),
    ["stale", "stale", "stale", "stale"],
  );
  const updated = await publishActiveProjection(root, changed);
  equal(updated.disposition, "updated");
  equal(
    updated.targets.every((target) => target.status === "current"),
    true,
  );
  for (const [ref, disk] of snapshot(root, refs)) {
    notEqual(disk.inode, first.get(ref)?.inode, `${ref} must be replaced, not rewritten in place`);
    equal(disk.mode, 0o600);
    equal(disk.bytes, changed.find((entry) => entry.resourcePath === ref)?.content);
  }
});

test("手写：去掉标记后整轮零写，兄弟文件字节与 inode 不变，回执 unsafe/handwritten", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());
  await publishActiveProjection(root, files);
  const handwritten = demandProjectionIndexRef(DEMAND_A);
  writeFileSync(absolute(root, handwritten), "# My notes\n\nkept by hand\n");
  const before = snapshot(root, refsOf(files));

  const changed = renderActiveProjectionFiles(
    facts({}, [demandFacts(DEMAND_A, { stateDigest: digest("state-2") })]),
  );
  const receipt = await publishActiveProjection(root, changed);
  equal(receipt.disposition, "unsafe");
  deepEqual(receipt.retired, []);
  deepEqual(
    receipt.targets.map((target) => [target.status, target.reason]),
    [
      ["stale", null],
      ["stale", null],
      ["unsafe", "handwritten"],
      ["stale", null],
    ],
  );
  deepEqual(snapshot(root, refsOf(files)), before, "an unsafe round must write nothing");
});

test("不安全目标：符号链接、0644（模式漂移）、0666、硬链接都让整轮零写并给出原因", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());
  await publishActiveProjection(root, files);
  const refs = refsOf(files);
  const changed = renderActiveProjectionFiles(facts({ configDigest: digest("config-2") }));
  const indexPath = absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  const statusPath = absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF);
  const progressPath = absolute(root, demandProjectionProgressRef(DEMAND_A));

  async function expectZeroWrite(reason: string, ref: PortableResourcePath): Promise<void> {
    const siblings = refs.filter((entry) => entry !== ref);
    const before = snapshot(root, siblings);
    const receipt = await publishActiveProjection(root, changed);
    equal(receipt.disposition, "unsafe");
    equal(receipt.targets.find((target) => target.resourcePath === ref)?.reason, reason);
    deepEqual(snapshot(root, siblings), before, `${reason}: siblings must stay untouched`);
  }

  const indexBytes = readFileSync(indexPath);
  unlinkSync(indexPath);
  symlinkSync(statusPath, indexPath);
  await expectZeroWrite("symlink", WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF);
  unlinkSync(indexPath);
  writeFileSync(indexPath, indexBytes, { mode: 0o600 });

  // 模式按私有模式普查的分类：收敛修得了的 0644 是 `mode-drift`，组可写的 0666 是 `mode`；两者都让整轮零写。
  chmodSync(statusPath, 0o644);
  await expectZeroWrite("mode-drift", WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF);
  chmodSync(statusPath, 0o666);
  await expectZeroWrite("mode", WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF);
  chmodSync(statusPath, 0o600);

  linkSync(progressPath, `${progressPath}.link`);
  await expectZeroWrite("links", demandProjectionProgressRef(DEMAND_A));
  unlinkSync(`${progressPath}.link`);

  const receipt = await publishActiveProjection(root, changed);
  equal(receipt.disposition, "updated");
});

test("退休：不在事实里的 Demand 页面目录只在每个成员都带标记时退休，否则整目录留下并报 unsafe", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  await publishActiveProjection(root, renderActiveProjectionFiles(facts()), {
    activeDemands: observedDemands(DEMAND_A),
  });

  const withoutDemands = renderActiveProjectionFiles(facts({}, []));
  const evidence = { activeDemands: observedDemands() };
  const retiredA = await publishActiveProjection(root, withoutDemands, evidence);
  equal(retiredA.disposition, "updated");
  deepEqual(retiredA.retired, [{ demandId: DEMAND_A, disposition: "retired" }]);
  equal(existsSync(absolute(root, demandProjectionRootRef(DEMAND_A))), false);

  await publishActiveProjection(
    root,
    renderActiveProjectionFiles(facts({}, [demandFacts(DEMAND_B)])),
    { activeDemands: observedDemands(DEMAND_B) },
  );
  const directoryB = absolute(root, demandProjectionRootRef(DEMAND_B));
  writeFileSync(path.join(directoryB, "notes.md"), "kept by hand\n", { mode: 0o600 });
  const kept = await publishActiveProjection(root, withoutDemands, evidence);
  deepEqual(kept.retired, [{ demandId: DEMAND_B, disposition: "unsafe" }]);
  equal(existsSync(path.join(directoryB, "index.md")), true);
  equal(existsSync(path.join(directoryB, "developer-progress.md")), true);
  equal(existsSync(path.join(directoryB, "notes.md")), true);

  unlinkSync(path.join(directoryB, "notes.md"));
  const retiredB = await publishActiveProjection(root, withoutDemands, evidence);
  deepEqual(retiredB.retired, [{ demandId: DEMAND_B, disposition: "retired" }]);
  equal(existsSync(directoryB), false);
});

test("退休证据：没看全活动 Demand 的一轮一个页面目录都不删；看全且确认不活动才退休", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  await publishActiveProjection(root, renderActiveProjectionFiles(facts()), {
    activeDemands: observedDemands(DEMAND_A),
  });
  const directory = absolute(root, demandProjectionRootRef(DEMAND_A));
  const pages = [demandProjectionIndexRef(DEMAND_A), demandProjectionProgressRef(DEMAND_A)];
  const before = snapshot(root, pages);

  // 一次瞬时读失败会让在用的 Demand 掉出事实：文件集本身分不清"不活动"与"没读出来"。
  const withoutDemands = renderActiveProjectionFiles(facts({}, []));
  const unobserved = await publishActiveProjection(root, withoutDemands, {
    activeDemands: { observed: false, activeDemandIds: [] },
  });
  equal(unobserved.disposition, "updated", "工作区两页照常重写");
  deepEqual(unobserved.retired, []);
  deepEqual(snapshot(root, pages), before, "没看全的一轮不能删在用的 Demand 页面");

  // 不带证据的发布（fresh 物化那条路）同样不退休。
  deepEqual((await publishActiveProjection(root, withoutDemands)).retired, []);
  deepEqual(snapshot(root, pages), before);

  // 证据说它还活着：即便这一轮没渲染出它的页面，也不退休。
  const stillActive = await publishActiveProjection(root, withoutDemands, {
    activeDemands: observedDemands(DEMAND_A),
  });
  deepEqual(stillActive.retired, []);
  deepEqual(snapshot(root, pages), before);

  // 看全了、且证据里没有它：确实不活动，退休。
  const retired = await publishActiveProjection(root, withoutDemands, {
    activeDemands: observedDemands(),
  });
  deepEqual(retired.retired, [{ demandId: DEMAND_A, disposition: "retired" }]);
  equal(existsSync(directory), false);
});

test("投影锁的路径上不是锁文件：不是争用，是不可重试的 io-failure/projection-lock，内层原因 unsafe-lock；一个字节都不写（L24）", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const lockPath = path.join(
    root.absolutePath,
    ...workspaceLockRef("active-projection").split("/"),
  );
  rmSync(lockPath, { force: true });
  mkdirSync(lockPath, { recursive: true, mode: 0o700 });
  await rejects(
    publishActiveProjection(root, renderActiveProjectionFiles(facts())),
    (error: unknown) => {
      if (!(error instanceof WakeflowError)) return false;
      const details = error.toPublicDetails();
      deepEqual(
        [details.code, details.reason, details.path, details.retryable, details.causeReason],
        ["io-failure", "projection-lock", "$projection", false, "unsafe-lock"],
      );
      return true;
    },
  );
  equal(existsSync(absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF)), false);
});

test("投影锁被别人持有时这一轮以 projection-contended 失败，一个字节都不写；放开之后正常发布", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());
  const inside = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const holder = withWorkspaceLock(root, "active-projection", async () => {
    inside.resolve();
    await release.promise;
  });
  await inside.promise;
  try {
    // 争用的语义与等待多久无关，取锁上限因此由调用方给出（默认 10 s），这一轮只等 50 ms。
    await rejects(
      publishActiveProjection(root, files, { acquireTimeoutMilliseconds: 50 }),
      (error: unknown) =>
        error instanceof WakeflowError &&
        error.code === "concurrency-conflict" &&
        error.reason === "projection-contended" &&
        error.retryable,
    );
    equal(existsSync(absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF)), false);
  } finally {
    release.resolve();
    await holder;
  }
  const receipt = await publishActiveProjection(root, files);
  equal(receipt.disposition, "created");
  equal(existsSync(absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF)), true);
});

test("锁内渲染：渲染时投影锁已在，另一条调用链上的第二次发布撞上 projection-contended；回执仍来自这一轮渲染", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  let lockedWhileRendering: boolean | null = null;
  // 另一条调用链上的发布方：在锁外登记，由渲染闭包放行，所以它不继承这一轮持有的锁。
  const start = Promise.withResolvers<void>();
  const contender = start.promise.then(() =>
    publishActiveProjection(root, renderActiveProjectionFiles(facts()), {
      acquireTimeoutMilliseconds: 50,
    }).then(
      () => null,
      (error: unknown) => error,
    ),
  );

  const receipt = await publishActiveProjection(root, async () => {
    lockedWhileRendering = await isWorkspaceLockHeld(root, "active-projection");
    // 观察与落盘之间没有插队窗口：此刻别人拿不到锁，两轮刷新因此不能按与观察相反的顺序落盘。
    start.resolve();
    const refused = await contender;
    equal(
      refused instanceof WakeflowError &&
        refused.code === "concurrency-conflict" &&
        refused.reason === "projection-contended" &&
        refused.retryable,
      true,
    );
    return {
      files: renderActiveProjectionFiles(facts()),
      activeDemands: observedDemands(DEMAND_A),
    };
  });

  equal(lockedWhileRendering, true, "the render thunk must run while the projector lock is held");
  equal(receipt.disposition, "created");
  equal(await isWorkspaceLockHeld(root, "active-projection"), false);
  equal(
    markerOf(readFileSync(absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF), "utf8")).kind,
    "active",
  );
  // 锁内渲染交回的退休证据就是这一轮的证据：活动 Demand 的页面目录留下。
  equal(existsSync(absolute(root, demandProjectionIndexRef(DEMAND_A))), true);
});

test("恢复：上一个发布方死在写工作区索引的半路，留下的暂存由下一次发布在锁内结算（ADR-0033 决定 6）", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());

  // 崩溃残留：写工作区索引写到一半的暂存文件。持有者死掉时锁已经由内核收走，磁盘上只有这份暂存。
  const partial = encodeUtf8("partial");
  const address = issueDurableAtomicFileStageAddress(
    "create",
    WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
    computeSha256Digest(partial),
    0o600,
  );
  const stageRef = durableAtomicFileStageRefForTest(WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, address);
  writeFileSync(absolute(root, stageRef), partial, { mode: 0o600 });
  releaseDurableAtomicFileStageAddress(address);

  const receipt = await publishActiveProjection(root, files);
  equal(receipt.disposition, "created");
  equal(existsSync(absolute(root, stageRef)), false, "the dead writer's stage is settled first");
  equal(existsSync(absolute(root, WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF)), true);
});

test("恢复：同一个目录里后一页留着死写者的暂存，前一页的结算不被它挡住（L10）", async (t) => {
  const root = await fixture(t);
  await materializeActiveLayout(root, { recovering: false });
  const files = renderActiveProjectionFiles(facts());
  equal((await publishActiveProjection(root, files)).disposition, "created");

  // 找同一个目录里的两页，给排在后面的那一页摆一份死写者的暂存。
  const directoryOf = (ref: PortableResourcePath) => ref.slice(0, ref.lastIndexOf("/"));
  const later = files.find((entry, index) =>
    files
      .slice(0, index)
      .some((earlier) => directoryOf(earlier.resourcePath) === directoryOf(entry.resourcePath)),
  );
  if (later === undefined) throw new Error("expected two pages in one directory");
  const partial = encodeUtf8("partial");
  const address = issueDurableAtomicFileStageAddress(
    "replace",
    later.resourcePath,
    computeSha256Digest(partial),
    0o600,
  );
  const stageRef = durableAtomicFileStageRefForTest(later.resourcePath, address);
  writeFileSync(absolute(root, stageRef), partial, { mode: 0o600 });
  releaseDurableAtomicFileStageAddress(address);

  const receipt = await publishActiveProjection(root, files);
  equal(receipt.disposition, "current");
  equal(existsSync(absolute(root, stageRef)), false, "the later page's dead stage is retired");
});

test("状态页：已接受分支段只声称投影真看得到的东西（§13.94 D5：投影作用域没有仓库指针）", () => {
  const unmergedAccepted = [
    {
      demandId: DEMAND_A,
      targetTaskId: "target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      repositoryId: REPOSITORY_ID,
      branch: "wakeflow/demand-a",
      commit: "1111111111111111111111111111111111111111",
    },
  ];
  const en = renderActiveProjectionFiles(facts({ unmergedAccepted }))[1]?.content ?? "";
  const zh =
    renderActiveProjectionFiles(facts({ unmergedAccepted, language: "zh-Hans" }))[1]?.content ?? "";

  equal(/^## Accepted implementation results with a recorded branch$/mu.test(en), true);
  equal(/^## 已接受且记录了分支的实现结果$/mu.test(zh), true);
  // 旧标题声称分支仍在，而投影根本核对不了仓库指针。
  equal(en.includes("Accepted results whose branch still exists"), false);
  equal(zh.includes("已接受但分支仍在的结果"), false);
  equal(en.includes("may already be merged or deleted"), true);
  equal(en.includes("wakeflow_status reports the merge state"), true);
  equal(zh.includes("这里列出的分支可能已经合并或删除"), true);
  equal(zh.includes("合并状态由 wakeflow_status 报告"), true);
  // 行本身不变：段落改的是说法，不是内容。
  for (const content of [en, zh]) {
    equal(
      content.includes(
        "| `demand_aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa` | `target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc` | `repository_22222222-2222-4222-8222-222222222222` | `wakeflow/demand-a` | `1111111111111111111111111111111111111111` |",
      ),
      true,
    );
  }
});

test("正在等使用者的事项（1.4 第 3 段）：索引页列出停在使用者这里的 Demand 与未合并的已接受分支；没有时写无；目标行给窗口的显示名", () => {
  const idle = renderActiveProjectionFiles(facts())[0]?.content ?? "";
  // 这一栏在 Demand 列表之前，没有等的事项时明说没有。
  const heading = idle.indexOf("## Waiting on the user");
  equal(heading !== -1 && heading < idle.indexOf("## Active demands"), true);
  equal(idle.slice(heading, idle.indexOf("## Active demands")).includes("\nnone\n"), true);

  const escalated = demandFacts(DEMAND_A, {
    title: "Escalated one",
    awaitingDecision: "Keep the old endpoint or remove it?",
    route: {
      disposition: "awaiting-decision",
      frontier: "decision-required",
      owner: "user",
      suggestedTool: "wakeflow_continue_demand",
      blockers: [],
    },
  });
  const blocked = demandFacts(DEMAND_B, {
    title: "Blocked one",
    route: {
      disposition: "blocked",
      frontier: "implementation-delivery-planning",
      owner: "user",
      suggestedTool: null,
      blockers: ["repository-window-missing"],
    },
  });
  const unmergedAccepted = [
    {
      demandId: DEMAND_A,
      targetTaskId: "target-task_cccccccc-cccc-4ccc-8ccc-cccccccccccc",
      repositoryId: REPOSITORY_ID,
      branch: "wakeflow/demand-a",
      commit: "1111111111111111111111111111111111111111",
    },
  ];
  const busy = facts({ unmergedAccepted }, [escalated, blocked]);
  const en = renderActiveProjectionFiles(busy)[0]?.content ?? "";
  equal(
    en.includes(
      `- [Escalated one](projections/${DEMAND_A}/index.md) · \`${DEMAND_A}\` · your decision: Keep the old endpoint or remove it?`,
    ),
    true,
    en,
  );
  equal(
    en.includes(
      `- [Blocked one](projections/${DEMAND_B}/index.md) · \`${DEMAND_B}\` · your step: implementation-delivery-planning (repository-window-missing)`,
    ),
    true,
    en,
  );
  equal(
    en.includes(
      "- [1 accepted branch recorded as not merged yet: merge or discard](current/workspace-current-status.md)",
    ),
    true,
    en,
  );
  // 轮到 Controller 的 Demand 不在这一栏里。
  const controllerTurn = renderActiveProjectionFiles(facts())[0]?.content ?? "";
  equal(
    controllerTurn
      .slice(controllerTurn.indexOf("## Waiting"), controllerTurn.indexOf("## Active demands"))
      .includes(DEMAND_A),
    false,
  );
  const zh = renderActiveProjectionFiles({ ...busy, language: "zh-Hans" })[0]?.content ?? "";
  equal(zh.includes("## 正在等使用者的事项"), true);
  equal(zh.includes("等你决定: Keep the old endpoint or remove it?"), true);
  equal(zh.includes("有 1 个已接受的分支记录为尚未合并：合并或放弃"), true);

  // 目标行：窗口的显示名在标识之前；配置里已没有这个窗口时只给标识。
  const page = renderActiveProjectionFiles(facts())[2]?.content ?? "";
  equal(page.includes("| ProductA `window_88888888-8888-4888-8888-888888888888` |"), true, page);
  const first = demandFacts(DEMAND_A).targets[0];
  if (first === undefined) throw new Error("fixture has no target");
  const untitled = renderActiveProjectionFiles(
    facts({}, [demandFacts(DEMAND_A, { targets: [{ ...first, windowTitle: null }] })]),
  );
  equal(untitled[2]?.content.includes("| `window_88888888-8888-4888-8888-888888888888` |"), true);
  notEqual(
    demandFingerprint(untitled),
    demandFingerprint(renderActiveProjectionFiles(facts())),
    "the window title is part of what the Demand page shows",
  );
});

test("正在等使用者的事项（1.4.8）：搁置着等回答的问题列进这一栏——一个接在后面，几个写个数并各占一行缩进，路由轮到 Controller 时也列；指纹没有新的输入", () => {
  const waitingBlock = (content: string) =>
    content.slice(content.indexOf("## Waiting on the user"), content.indexOf("## Active demands"));
  // 一个目标搁置等回答，另一个目标还在干活：路由的下一步归 Controller，这一栏照样列出它。
  const oneParked = demandFacts(DEMAND_A, {
    title: "Parked one",
    parkedQuestions: ["Keep | the legacy route?"],
  });
  const en = renderActiveProjectionFiles(facts({}, [oneParked]))[0]?.content ?? "";
  equal(
    waitingBlock(en).includes(
      `- [Parked one](projections/${DEMAND_A}/index.md) · \`${DEMAND_A}\` · your answer: Keep \\| the legacy route?\n`,
    ),
    true,
    en,
  );
  const zh =
    renderActiveProjectionFiles({ ...facts({}, [oneParked]), language: "zh-Hans" })[0]?.content ??
    "";
  equal(zh.includes("· 等你回答: Keep \\| the legacy route?\n"), true, zh);

  // 几个问题：写个数，每个问题一行缩进，至多八个，其余写还有几个。
  const questions = Array.from({ length: 10 }, (_, index) => `Question ${index + 1}?`);
  const many = renderActiveProjectionFiles(
    facts({}, [demandFacts(DEMAND_A, { title: "Parked many", parkedQuestions: questions })]),
  )[0]?.content;
  const block = waitingBlock(many ?? "");
  equal(
    block.includes("· your answer (10 questions)\n  - Question 1?\n  - Question 2?\n"),
    true,
    block,
  );
  equal(block.includes("  - Question 8?\n  - … 2 more\n"), true, block);
  equal(block.includes("Question 9?"), false, block);
  const three = renderActiveProjectionFiles({
    ...facts({}, [demandFacts(DEMAND_A, { parkedQuestions: questions.slice(0, 3) })]),
    language: "zh-Hans",
  })[0]?.content;
  equal(
    (three ?? "").includes(
      "· 等你回答（3 个问题）\n  - Question 1?\n  - Question 2?\n  - Question 3?\n",
    ),
    true,
    three,
  );

  // 没有回答的升级卡住整条 Demand，先于搁置的问题。
  const escalatedToo = renderActiveProjectionFiles(
    facts({}, [
      demandFacts(DEMAND_A, {
        awaitingDecision: "Keep the old endpoint or remove it?",
        parkedQuestions: ["Keep the legacy route?"],
      }),
    ]),
  )[0]?.content;
  equal(
    (escalatedToo ?? "").includes("· your decision: Keep the old endpoint or remove it?\n"),
    true,
  );

  // 指纹：问题来自评审快照，快照摘要已经在指纹里，这一栏没有给指纹加输入——同样的其余事实、有没有问题，
  // 指纹一样（真实的问题变了，快照摘要跟着变）。
  const unparked = demandFacts(DEMAND_A, { title: "Parked one" });
  equal(
    workspaceFingerprint(renderActiveProjectionFiles(facts({}, [oneParked]))),
    workspaceFingerprint(renderActiveProjectionFiles(facts({}, [unparked]))),
  );
  equal(
    demandFingerprint(renderActiveProjectionFiles(facts({}, [oneParked]))),
    demandFingerprint(renderActiveProjectionFiles(facts({}, [unparked]))),
  );
});

test("覆盖提示（§13.129）：incomplete 在两份工作区页的 Demand 列表前加提示并改工作区指纹；complete 与 unobserved 同字节、不加提示", () => {
  const complete = renderActiveProjectionFiles(facts());
  const unobserved = renderActiveProjectionFiles(facts({ demandCoverage: "unobserved" }));
  const incomplete = renderActiveProjectionFiles(facts({ demandCoverage: "incomplete" }));
  deepEqual(
    unobserved.map((entry) => entry.content),
    complete.map((entry) => entry.content),
    "fresh 初始化那条路与看全的一轮同字节，初始化后的第一次 status 才不会判 stale",
  );
  for (const entry of complete) {
    equal(entry.content.includes("Demand coverage is incomplete"), false);
  }
  const pages = incomplete.filter((entry) => entry.kind === "workspace");
  equal(pages.length, 2);
  for (const entry of pages) {
    const heading = entry.content.indexOf("## Active demands");
    const notice = entry.content.indexOf("> Demand coverage is incomplete this round");
    equal(heading !== -1 && notice > heading, true, "提示紧跟 Demand 标题、在列表之前");
    const between = entry.content.slice(entry.content.indexOf("\n", heading), notice);
    equal(between.trim(), "", "标题与提示之间只有空行，列表不能插在前面");
  }
  // Demand 页不提覆盖：那是工作区一级的事实，Demand 页只说自己。
  for (const entry of incomplete.filter((page) => page.kind === "demand")) {
    equal(entry.content.includes("coverage"), false);
  }
  notEqual(workspaceFingerprint(incomplete), workspaceFingerprint(complete));
  equal(demandFingerprint(incomplete), demandFingerprint(complete));
});

test("渲染：Demand 标题在 200 码点上限处恰为 emoji 时四份页面仍 well-formed，行内标题恰为上限个码点并以省略号结尾（R-ROOT-05）", () => {
  // 第 199 个码点是 emoji：按码元 `slice(0, 199)` 会把它的代理对切开。
  const title = `${"t".repeat(198)}😀${"x".repeat(8)}`;
  const files = renderActiveProjectionFiles(facts({}, [demandFacts(DEMAND_A, { title })]));
  for (const entry of files) {
    equal(entry.content.isWellFormed(), true, entry.resourcePath);
  }
  const page = files.find((entry) => entry.resourcePath === demandProjectionIndexRef(DEMAND_A));
  if (page === undefined) throw new Error("no demand index page");
  const heading = page.content.split("\n").find((line) => line.startsWith("# Demand: "));
  if (heading === undefined) throw new Error("no demand heading");
  const rendered = heading.slice("# Demand: ".length);
  equal([...rendered].length, 200);
  equal(rendered.endsWith("😀…"), true);
});
