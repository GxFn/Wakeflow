import { deepEqual, equal, notEqual, ok, rejects } from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { COMPLETE_DEMAND_TOOL } from "../../src/capabilities/demand/tool.js";
import { STATUS_TOOL } from "../../src/capabilities/observation/tool.js";
import { QUICK_DEMAND_TOOL } from "../../src/entrypoints/wakeflow-public-mcp-quick-demand.js";
import type { CommandExecution } from "../../src/kernel/command-shell.js";
import { fail, isWakeflowError } from "../../src/kernel/error.js";
import {
  cleanupAcceptedDemandCompletionWorkspaceFixture,
  createAcceptedDemandCompletionWorkspaceFixture,
} from "../governance/lifecycle/demand-completion-service.fixture.js";
import { PLANNING_REPOSITORY_ID } from "../governance/tasking/target-task-planning-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../support/host-runtimes.js";

/** 公共结果是无原型的 JSON 快照：比较前落成普通对象。 */
function plain(value: unknown): unknown {
  return JSON.parse(JSON.stringify(value));
}

useDisposableDurability();

/**
 * 2 级（能力，入口层的组合）：快速 Demand（ADR-0029 决定 9，open-items K9，1.4 第 4 段）。一句话加一个仓库：
 * 预览零写并给出生成的两份文档；确认之后一次调用走完发布、认领、规划、准备投递，回来的是可以直接发送的
 * 投递许可。限制是结构性的（工作区空闲、仓库在配置里）；计划与确认的内容不符被拒；原样重放不产生第二份。
 * 过期制品守卫（裁定 X1、X2）：apply 在请求准入之后整次过一次，之后每一次内层变更之前各过一次。
 */

const CONTEXT = Object.freeze({ signal: new AbortController().signal, writer: null });
const CONFIRMED_AT = "2026-11-18T08:00:00.000Z";

function quickDemand(value: unknown, execution: Readonly<CommandExecution> = CONTEXT) {
  return QUICK_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, value, execution);
}

/** 第 `after` 次之后开始拒绝的守卫：前几次照常放行，像制品在两步之间被换掉。 */
function guardFailingAfter(after: number) {
  const counter = { calls: 0 };
  const execution: Readonly<CommandExecution> = Object.freeze({
    ...CONTEXT,
    beforeMutation: () => {
      counter.calls += 1;
      if (counter.calls > after)
        fail("precondition-failed", "runtime-artifact-outdated", "$runtime");
    },
  });
  return { counter, execution };
}

type Fixture = Awaited<ReturnType<typeof createAcceptedDemandCompletionWorkspaceFixture>>;

/** 把夹具里那个已接受的 Demand 完成并归档：留下一个窗口都已登记、此刻空闲的工作区。 */
async function archiveFixtureDemand(fixture: Fixture): Promise<void> {
  const request = { root: fixture.workspacePath, demandId: fixture.demandId };
  const preview = await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "preview",
  });
  if (preview.kind !== "WakeflowDemandCompletionPreview" || preview.planDigest === null) {
    throw new Error("Expected a ready completion preview.");
  }
  await COMPLETE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
}

function quickRequest(fixture: Fixture, overrides: Readonly<Record<string, unknown>> = {}) {
  return {
    root: fixture.workspacePath,
    mode: "preview",
    repositoryId: PLANNING_REPOSITORY_ID,
    title: "README 加一行安装说明",
    request: "在 README 的开头加一行安装命令。\n# 这一行不是标题",
    doneWhen: ["README 开头有一行安装命令", "别的文件没有改动"],
    ...overrides,
  };
}

test("预览零写并给出生成的需求包；工作区正忙、仓库不在配置里各是阻塞项；确认之后一次调用走完四步，重放不产生第二份", {
  timeout: 180_000,
}, async () => {
  const fixture = await createAcceptedDemandCompletionWorkspaceFixture({ coverAllCriteria: true });
  try {
    // 夹具的 Demand 还在进行：主 pod 正忙，快速 Demand 不可用。
    const busy = await quickDemand(quickRequest(fixture), CONTEXT);
    if (busy.kind !== "WakeflowQuickDemandPreview") throw new Error("Expected a preview.");
    equal(busy.status, "blocked");
    equal(busy.planDigest, null);
    deepEqual(busy.blockers, [`pod-busy:${fixture.demandId}`]);
    equal(busy.next.owner, "controller");

    await archiveFixtureDemand(fixture);
    const ledger = path.join(fixture.fixtureRoot, "wakeflow-ledger", "requirements");
    const packagesBefore = readdirSync(ledger).sort();

    const unknown = await quickDemand(
      quickRequest(fixture, {
        repositoryId: "repository_99999999-9999-4999-8999-999999999999",
      }),
      CONTEXT,
    );
    if (unknown.kind !== "WakeflowQuickDemandPreview") throw new Error("Expected a preview.");
    deepEqual(unknown.blockers, ["repository-unknown"]);

    const preview = await quickDemand(quickRequest(fixture), CONTEXT);
    if (preview.kind !== "WakeflowQuickDemandPreview") throw new Error("Expected a preview.");
    equal(preview.status, "ready", JSON.stringify(preview.blockers));
    equal(preview.next.owner, "user");
    equal(preview.next.suggestedTool, "wakeflow_quick_demand");
    deepEqual(plain(preview.summary.criteria), [
      { itemId: "ac-1", text: "README 开头有一行安装命令" },
      { itemId: "ac-2", text: "别的文件没有改动" },
    ]);
    deepEqual(preview.summary.steps, ["publish", "claim", "plan", "prepare"]);
    // 生成的需求文档只有固定的那几个章节：一句话里以 # 开头的行被转义，没有变成章节。
    const headings = preview.summary.requirement.split("\n").filter((line) => line.startsWith("#"));
    equal(headings.length, 6, preview.summary.requirement);
    ok(preview.summary.requirement.includes("\n\\# 这一行不是标题\n"));
    ok(preview.summary.requirement.includes("- AC-2 别的文件没有改动"));
    ok(preview.summary.landing.includes("controller-only"));
    // 没有闭合的围栏也关不住后面的章节（1.4.12 E2b，L05 X1）：围栏行同样被转义，预览照旧 ready。
    const fenced = await quickDemand(
      quickRequest(fixture, { request: "把下面这段放进 README：\n```bash\nnpm install\n  ~~~" }),
      CONTEXT,
    );
    if (fenced.kind !== "WakeflowQuickDemandPreview") throw new Error("Expected a preview.");
    equal(fenced.status, "ready", JSON.stringify(fenced.blockers));
    ok(fenced.summary.requirement.includes("\n\\```bash\nnpm install\n\\~~~\n"));
    // 缩进四格以上的围栏行内核照样当围栏读（`FENCE_PATTERN` 不限缩进），转义也不限（复审 N5）。
    const indented = await quickDemand(
      quickRequest(fixture, { request: "照这段改：\n    ```\n这里没有闭合" }),
      CONTEXT,
    );
    if (indented.kind !== "WakeflowQuickDemandPreview") throw new Error("Expected a preview.");
    equal(indented.status, "ready", JSON.stringify(indented.blockers));
    ok(indented.summary.requirement.includes("\n\\```\n这里没有闭合"));
    // 1.4.8：生成的包没有“默认与假设”一节，快速 Demand 的预览也不印需求发布预览里“未列出”的那一行——
    // 一句话的需求没有 Design 替使用者定下的事可列。
    for (const marker of ["defaults-and-assumptions", "None listed.", "默认与假设"]) {
      equal(JSON.stringify(preview).includes(marker), false, marker);
    }
    // 1.4 第 6 段现场：生成的文字要明说“提交”。只写在 commitExpectation 里时，目标窗口的 auto 模式把
    // git commit 当成没人要求的动作拒绝了；完成定义、完成预期与投递文本各说一次。
    ok(
      /已提交在仓库的当前分支上|is committed on the current branch/u.test(
        preview.summary.requirement,
      ),
      preview.summary.requirement,
    );
    // 预览没有发布任何东西：账本里的需求包还是原来那些。
    deepEqual(readdirSync(ledger).sort(), packagesBefore);

    // 没有确认、或确认的不是这份计划：拒绝，什么都不写。
    await rejects(
      quickDemand(
        quickRequest(fixture, { mode: "apply", planDigest: preview.planDigest }),
        CONTEXT,
      ),
      (error: unknown) => isWakeflowError(error) && error.code === "invalid-request",
    );
    await rejects(
      quickDemand(
        quickRequest(fixture, {
          mode: "apply",
          planDigest: preview.planDigest,
          confirmation: { confirmedAt: CONFIRMED_AT },
          title: "换了一个标题",
        }),
        CONTEXT,
      ),
      (error: unknown) => isWakeflowError(error) && error.reason === "plan-drift",
    );

    const apply = quickRequest(fixture, {
      mode: "apply",
      planDigest: preview.planDigest,
      confirmation: { confirmedAt: CONFIRMED_AT },
    });
    // 裁定 X1：过期的进程照样预览；apply 先准入请求（缺确认仍是 invalid-request），准入之后整次被守卫拒绝，
    // 什么都不写。
    const stale = guardFailingAfter(0);
    const stalePreview = await quickDemand(quickRequest(fixture), stale.execution);
    equal(stalePreview.kind, "WakeflowQuickDemandPreview");
    await rejects(
      quickDemand(
        quickRequest(fixture, { mode: "apply", planDigest: preview.planDigest }),
        stale.execution,
      ),
      (error: unknown) => isWakeflowError(error) && error.code === "invalid-request",
    );
    equal(stale.counter.calls, 0);
    await rejects(
      quickDemand(apply, stale.execution),
      (error: unknown) => isWakeflowError(error) && error.reason === "runtime-artifact-outdated",
    );
    equal(stale.counter.calls, 1);
    deepEqual(readdirSync(ledger).sort(), packagesBefore);

    const applied = await quickDemand(apply, CONTEXT);
    if (applied.kind !== "WakeflowQuickDemandMutation") throw new Error("Expected a mutation.");
    equal(applied.status, "prepared", JSON.stringify(applied.steps));
    equal(applied.stoppedAt, null);
    deepEqual(
      applied.steps.map((entry) => [entry.step, entry.status]),
      [
        ["publish", "published"],
        ["claim", "created"],
        ["plan", "committed"],
        ["prepare", "committed"],
      ],
    );
    notEqual(applied.demandId, fixture.demandId);
    const delivery = applied.delivery as {
      readonly permit: { readonly prompt: string };
      readonly next: unknown;
    };
    ok(delivery.permit.prompt.includes("在 README 的开头加一行安装命令。"), delivery.permit.prompt);
    ok(
      /把改动提交在当前分支上，不要推送|Commit the change on the current branch and do not push/u.test(
        delivery.permit.prompt,
      ),
      delivery.permit.prompt,
    );
    const taskPackagesRoot = path.join(
      fixture.workspacePath,
      ".wakeflow-active",
      "current",
      applied.demandId ?? "",
      "artifacts",
      "task-packages",
    );
    const taskPackage = JSON.parse(
      readFileSync(path.join(taskPackagesRoot, readdirSync(taskPackagesRoot)[0] ?? ""), "utf8"),
    ) as { readonly completionExpectations: readonly string[] };
    ok(
      taskPackage.completionExpectations.some((entry) =>
        /已提交在本仓库的当前分支上|is committed on the current branch/u.test(entry),
      ),
      JSON.stringify(taskPackage.completionExpectations),
    );
    deepEqual(plain(applied.next), plain(delivery.next));
    // 需求仍然是一份两个文档的需求包，就在账本里；Demand 是普通的 Demand。
    const packageRoot = path.join(ledger, applied.requirementId ?? "");
    equal(
      readFileSync(path.join(packageRoot, "requirement.md"), "utf8"),
      preview.summary.requirement,
    );
    equal(readFileSync(path.join(packageRoot, "landing.md"), "utf8"), preview.summary.landing);
    const status = await STATUS_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      root: fixture.workspacePath,
      demandId: applied.demandId ?? "",
    });
    // 投递已经准备好：路由停在"把许可发出去并记下结局"这一步。
    equal(status.route?.disposition, "work-available");
    equal(status.next.subject?.targetTaskId, applied.targetTaskId);

    // 同一次确认原样重放：每一步都重放，不产生第二份需求包、第二个 Demand 或第二份投递。
    const replayed = await quickDemand(apply, CONTEXT);
    if (replayed.kind !== "WakeflowQuickDemandMutation") throw new Error("Expected a mutation.");
    equal(replayed.status, "prepared", JSON.stringify(replayed.steps));
    equal(replayed.requirementId, applied.requirementId);
    equal(replayed.demandId, applied.demandId);
    equal(replayed.targetTaskId, applied.targetTaskId);
    deepEqual(
      replayed.steps.map((entry) => entry.status),
      ["current", "current", "idempotent", "idempotent"],
    );

    // 裁定 X2：整次调用与发布（重放）过了守卫，之后制品被换掉。认领沿用已有的 Demand、不写；规划是下一次内层
    // 变更，被守卫拒绝：停在规划，那一步的拒绝随结果交回，之前的各步照旧。
    const swapped = guardFailingAfter(2);
    const stopped = await quickDemand(apply, swapped.execution);
    if (stopped.kind !== "WakeflowQuickDemandMutation") throw new Error("Expected a mutation.");
    equal(swapped.counter.calls, 3);
    equal(stopped.status, "stopped");
    equal(stopped.stoppedAt, "plan");
    deepEqual(
      stopped.steps.map((entry) => [entry.step, entry.status, entry.error?.reason ?? null]),
      [
        ["publish", "current", null],
        ["claim", "current", null],
        ["plan", "refused", "runtime-artifact-outdated"],
      ],
    );
    equal(stopped.demandId, applied.demandId);
  } finally {
    await cleanupAcceptedDemandCompletionWorkspaceFixture(fixture);
  }
});
