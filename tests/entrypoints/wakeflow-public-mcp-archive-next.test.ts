import { deepEqual, equal } from "node:assert/strict";
import { type TestContext, test } from "node:test";

import { CANCEL_DEMAND_TOOL } from "../../src/capabilities/demand/tool.js";
import { WINDOW_SESSION_CLEARED } from "../../src/capabilities/observation/decide.js";
import { STATUS_TOOL } from "../../src/capabilities/observation/tool.js";
import { WAKEFLOW_PUBLIC_TOOLS } from "../../src/entrypoints/wakeflow-public-mcp-catalog.js";
import { withWorkspaceNext } from "../../src/entrypoints/wakeflow-public-mcp-follow-up.js";
import { fail } from "../../src/kernel/error.js";
import {
  judgmentWindow,
  writeJudgmentRecord,
} from "../capabilities/observation/window-judgment-workspace.fixture.js";
import {
  cleanupDeliveryWorkspaceFixture,
  createDeliveryWorkspaceFixture,
} from "../governance/delivery/delivery-workspace.fixture.js";
import {
  cleanupControllerImplementationReviewDecisionServiceFixture,
  createControllerImplementationReviewDecisionServiceFixture,
} from "../governance/review/controller-implementation-review-decision-service.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  type Caller,
  type CallerWorkspace,
  callerWorkspace,
  connectCaller,
  DEMAND_TEXT,
  MAIN_PIDS,
  openPod,
  PIDS,
  publishPackage,
  sessionOf,
} from "./wakeflow-caller-pod.fixture.js";
import {
  connectWakeflowMcpTestClient,
  wakeflowMcpTextContent,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

/**
 * 级别 3（公共工具）：完成与取消之后结果的 `next` 是工作区的下一步（1.4.13 N，登记 H62，使用者裁决甲）。Demand 切片
 * 归档之后交回空的 `next`（根已删）；入口层在这一次调用归档了 Demand 时，用同一份执行选项再读一次不带 Demand 的
 * status，把它的 `next` 放进结果——与这个调用者自己读 `wakeflow_status` 得到的一样。
 *
 * - 取消时有一个被 `/clear` 清空的窗口等着接手：结果的 `next` 是那个窗口的一步，归 Controller（经生产服务体，
 *   Claude Code 认出调用者）。
 * - 空闲的工作区：取消之后是使用者的一步。
 * - 那一读以已归类的错误失败：结果原样交回，`next` 仍是空的，归档照样成立；那一读拿到的是取消调用的同一份执行
 *   选项（丢了调用者就过不了）。经测试客户端，取消的运行换成包着拒绝那一读的组合。
 * - 接受带着 `thenComplete`：目录里的决定工具嵌着同一个组合过的完成，经测试客户端，决定的 `next`、嵌着的完成结果的
 *   `next` 与之后读的 status 三者一样。
 */

interface NextValue {
  readonly frontier: string | null;
  readonly owner: string;
  readonly suggestedTool: string | null;
  readonly blockers: readonly string[];
}

interface Cancellation {
  readonly kind: string;
  readonly disposition: string;
  readonly package: { readonly status: string };
  readonly next: NextValue;
}

const NO_NEXT = { frontier: null, owner: "none", suggestedTool: null, blockers: [] };

async function mainPodWithDemand(t: TestContext) {
  const workspace = await callerWorkspace(t, { pod: false });
  const setup = await connectCaller(t, PIDS.unrecognised);
  await openPod(workspace, setup, "main", MAIN_PIDS);
  const design = await connectCaller(t, PIDS.mainDesign);
  const { requirementId } = await publishPackage(workspace, design, "first");
  const controller = await connectCaller(t, PIDS.mainController);
  const request = { root: workspace.root, requirementId, demand: DEMAND_TEXT };
  const preview = await controller.call<{ planDigest: string }>("wakeflow_create_demand", {
    ...request,
    mode: "preview",
  });
  const created = await controller.call<{ publication: { demandId: string } }>(
    "wakeflow_create_demand",
    { ...request, mode: "apply", planDigest: preview.planDigest },
  );
  return { workspace, controller, demandId: created.publication.demandId };
}

async function cancel(workspace: CallerWorkspace, controller: Caller, demandId: string) {
  const request = { root: workspace.root, demandId, reason: "The user stopped this work." };
  const preview = await controller.call<{ planDigest: string }>("wakeflow_cancel_demand", {
    ...request,
    mode: "preview",
  });
  return controller.call<Cancellation>("wakeflow_cancel_demand", {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
  });
}

/** 清空：绑定的会话以 `clear` 结束，同一个宿主进程随即以 `clear` 开始一个没有绑定的会话（观察器的形状）。 */
async function writeClear(workspace: CallerWorkspace, pid: number, cwd: string) {
  const common = { hostId: "claude-code", cwd, hostProcessId: pid } as const;
  await writeJudgmentRecord(workspace, {
    ...common,
    event: "session-end",
    sessionId: sessionOf(pid),
    at: "2026-12-01T09:20:00.000Z",
    endReason: "clear",
  });
  await writeJudgmentRecord(workspace, {
    ...common,
    event: "session-start",
    sessionId: "c1ea0000-0000-4000-8000-000000000002",
    at: "2026-12-01T09:20:00.500Z",
    startSource: "clear",
  });
}

test("取消时一个被清空的窗口等着接手：结果的 next 是那个窗口的一步，归 Controller，与调用者随后读的 status 一样", {
  timeout: 60_000,
}, async (t) => {
  const { workspace, controller, demandId } = await mainPodWithDemand(t);
  const product = judgmentWindow(workspace, "main", "product");
  await writeClear(workspace, PIDS.mainProduct, product.root);
  const cancelled = await cancel(workspace, controller, demandId);
  equal(cancelled.disposition, "cancelled");
  equal(cancelled.package.status, "withdrawn");
  deepEqual(cancelled.next, {
    frontier: WINDOW_SESSION_CLEARED,
    owner: "controller",
    suggestedTool: "wakeflow_register_window_binding",
    blockers: [],
  });
  const status = await controller.call<{ next: NextValue }>("wakeflow_status", {
    root: workspace.root,
  });
  deepEqual(cancelled.next, status.next);
});

test("空闲的工作区：取消之后结果的 next 是使用者的一步", { timeout: 60_000 }, async (t) => {
  const { workspace, controller, demandId } = await mainPodWithDemand(t);
  const cancelled = await cancel(workspace, controller, demandId);
  equal(cancelled.disposition, "cancelled");
  deepEqual(cancelled.next, {
    frontier: "requirement-authoring",
    owner: "user",
    suggestedTool: null,
    blockers: [],
  });
});

test("不带 Demand 的 status 那一读以已归类的错误失败：取消的结果原样交回，next 仍是空的；预览不读；那一读拿到的是取消调用的同一份执行选项", {
  timeout: 60_000,
}, async (t) => {
  const fixture = await createDeliveryWorkspaceFixture();
  try {
    // 服务把同一份执行选项（调用者也在里面）交给取消的运行；那一读必须拿到同一个对象。
    const seen: { archive?: unknown; reads: unknown[] } = { reads: [] };
    const recording: typeof CANCEL_DEMAND_TOOL = {
      ...CANCEL_DEMAND_TOOL,
      run: (host, value, execution) => {
        seen.archive = execution;
        return CANCEL_DEMAND_TOOL.run(host, value, execution);
      },
    };
    const refusing: typeof STATUS_TOOL = {
      ...STATUS_TOOL,
      run: async (_host, _value, execution) => {
        seen.reads.push(execution);
        return fail("precondition-failed", "workspace-unreadable", "$request.root");
      },
    };
    const client = await connectWakeflowMcpTestClient(t, {
      wakeflow_cancel_demand: withWorkspaceNext(recording, refusing).run,
    });
    const request = {
      root: fixture.workspacePath,
      demandId: fixture.demandId,
      reason: "The user stopped this work.",
    };
    const preview = (
      await client.callTool({
        name: "wakeflow_cancel_demand",
        arguments: { ...request, mode: "preview" },
      })
    ).structuredContent as { readonly kind: string; readonly planDigest: string | null };
    equal(preview.kind, "WakeflowDemandCancellationPreview");
    equal(seen.reads.length, 0);
    const applied = await client.callTool({
      name: "wakeflow_cancel_demand",
      arguments: { ...request, mode: "apply", planDigest: preview.planDigest },
    });
    equal(applied.isError, undefined, wakeflowMcpTextContent(applied));
    const cancelled = applied.structuredContent as Cancellation;
    equal(seen.reads.length, 1);
    equal(seen.archive === undefined, false);
    equal(seen.reads[0], seen.archive);
    equal(cancelled.kind, "WakeflowDemandCancellationMutation");
    equal(cancelled.disposition, "cancelled");
    equal(cancelled.package.status, "withdrawn");
    deepEqual(cancelled.next, NO_NEXT);
  } finally {
    await cleanupDeliveryWorkspaceFixture(fixture);
  }
});

test("接受带着 thenComplete（目录里的决定工具，经客户端）：决定的 next、嵌着的完成结果的 next 与之后读的 status 一样，是工作区的下一步", {
  timeout: 60_000,
}, async (t) => {
  const fixture = await createControllerImplementationReviewDecisionServiceFixture({
    coverAllCriteria: true,
  });
  try {
    const catalogueRun = (name: string) => {
      const tool = WAKEFLOW_PUBLIC_TOOLS.find((entry) => entry.name === name);
      if (tool === undefined) throw new Error(`The catalogue lacks ${name}.`);
      return tool.run;
    };
    const client = await connectWakeflowMcpTestClient(t, {
      wakeflow_record_implementation_review_decision: catalogueRun(
        "wakeflow_record_implementation_review_decision",
      ),
      wakeflow_status: catalogueRun("wakeflow_status"),
    });
    const called = await client.callTool({
      name: "wakeflow_record_implementation_review_decision",
      arguments: { ...fixture.decisionRequest, thenComplete: true },
    });
    equal(called.isError, undefined, wakeflowMcpTextContent(called));
    const decided = called.structuredContent as {
      readonly status: string;
      readonly next: NextValue;
      readonly thenComplete?: {
        readonly status: string;
        readonly completion?: { readonly disposition: string; readonly next: NextValue };
      };
    };
    equal(decided.status, "committed");
    equal(decided.thenComplete?.status, "completed", JSON.stringify(decided.thenComplete));
    equal(decided.thenComplete?.completion?.disposition, "completed");
    const status = (
      await client.callTool({ name: "wakeflow_status", arguments: { root: fixture.workspacePath } })
    ).structuredContent as { readonly next: NextValue };
    // 这个夹具的主 pod 里还有没登记的窗口：工作区的下一步是登记它，归 Controller。
    const composed = {
      frontier: "pod-window-registration",
      owner: "controller",
      suggestedTool: "wakeflow_register_window_binding",
      blockers: [],
    };
    deepEqual(status.next, composed);
    deepEqual(decided.thenComplete?.completion?.next, composed);
    deepEqual(decided.next, composed);
  } finally {
    await cleanupControllerImplementationReviewDecisionServiceFixture(fixture);
  }
});
