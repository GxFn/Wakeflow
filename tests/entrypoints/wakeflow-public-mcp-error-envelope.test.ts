import { deepEqual, equal, match } from "node:assert/strict";
import os from "node:os";
import { test } from "node:test";
import { PREPARE_DELIVERY_CONTRACT } from "../../src/capabilities/delivery/contract.js";
import { COMPLETE_DEMAND_CONTRACT } from "../../src/capabilities/demand/contract.js";
import { STATUS_CONTRACT } from "../../src/capabilities/observation/contract.js";
import { MAINTAIN_WORKSPACE_CONTRACT } from "../../src/capabilities/workspace/contract.js";
import { DurableAtomicFileWriteError } from "../../src/foundation/filesystem/durable-atomic-file-write-contract.js";
import { StableFileReadError } from "../../src/foundation/filesystem/stable-file-read.js";
import { failIo, WakeflowError } from "../../src/kernel/error.js";
import {
  createTaskPackageFixture,
  TASKING_DEMAND_ID,
} from "../governance/tasking/task-package.fixture.js";
import { useDisposableDurability } from "../support/disposable-durability.js";
import {
  connectWakeflowMcpTestClient,
  wakeflowMcpTextContent,
} from "./wakeflow-public-mcp-server.fixture.js";

useDisposableDurability();

function prepareDeliveryRequest() {
  const taskPackage = createTaskPackageFixture();
  return {
    root: "/workspace/private-delivery",
    demandId: taskPackage.demandId,
    idempotencyKey: "envelope-prepare-1",
    expectedStreamRevision: 2,
    targetTaskId: taskPackage.targetTaskId,
    authored: {
      goal: "按任务包完成本轮实现。",
      focus: ["先读任务包"],
      boundary: "不触碰其他仓库。",
    },
  } as const;
}

test("Workspace注册组只公开合同错误字段", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_maintain_workspace: async () => {
      throw new WakeflowError("invalid-request", "shape", "$request", {
        details: { operationId: "maintenance_operation_11111111-1111-4111-8111-111111111111" },
      });
    },
  });
  const result = await client.callTool({
    name: MAINTAIN_WORKSPACE_CONTRACT.name,
    arguments: {
      root: "/workspace/private-maintenance",
      action: "reconcile",
      mode: "preview",
      request: {},
    },
  });
  equal(result.isError, true);
  deepEqual(JSON.parse(wakeflowMcpTextContent(result)), {
    error: {
      code: "invalid-request",
      details: {
        operationId: "maintenance_operation_11111111-1111-4111-8111-111111111111",
      },
      path: "$request",
      reason: "shape",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: MAINTAIN_WORKSPACE_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes("private-maintenance"), false);
});

test("Authority注册组返回稳定code、reason与path且不回显root", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw new WakeflowError("precondition-failed", "demand-authority", "$demandRoot");
    },
  });
  const root = "/workspace/private-demand-route";
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root, demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  deepEqual(JSON.parse(wakeflowMcpTextContent(result)), {
    error: {
      code: "precondition-failed",
      path: "$demandRoot",
      reason: "demand-authority",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: STATUS_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes(root), false);
});

test("Execution注册组把窗口占用作为稳定前置条件错误返回且不回显路径", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_prepare_delivery: async () => {
      throw new WakeflowError("precondition-failed", "window-claimed", "$request.targetTaskId", {
        details: { blockers: "window-claimed:demand_22222222-2222-4222-8222-222222222222" },
      });
    },
  });
  const request = prepareDeliveryRequest();
  const result = await client.callTool({
    name: PREPARE_DELIVERY_CONTRACT.name,
    arguments: request,
  });
  equal(result.isError, true);
  deepEqual(JSON.parse(wakeflowMcpTextContent(result)), {
    error: {
      code: "precondition-failed",
      details: { blockers: "window-claimed:demand_22222222-2222-4222-8222-222222222222" },
      path: "$request.targetTaskId",
      reason: "window-claimed",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: PREPARE_DELIVERY_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes(request.root), false);
});

test("Review注册组返回稳定Completion前置条件错误且不回显root", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_complete_demand: async () => {
      throw new WakeflowError("precondition-failed", "completion-route", "$demandRoot");
    },
  });
  const root = "/workspace/private-completion";
  const result = await client.callTool({
    name: COMPLETE_DEMAND_CONTRACT.name,
    arguments: {
      root,
      mode: "preview",
      demandId: TASKING_DEMAND_ID,
    },
  });
  equal(result.isError, true);
  deepEqual(JSON.parse(wakeflowMcpTextContent(result)), {
    error: {
      code: "precondition-failed",
      path: "$demandRoot",
      reason: "completion-route",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: COMPLETE_DEMAND_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes(root), false);
});

test("内核错误的 cause 链只投影 errno 与内层 reason 两个记号，不回显消息（§13.165 G3）", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw new WakeflowError("io-failure", "demand-root-remove", "$demandRoot", {
        cause: Object.assign(new Error("EACCES: permission denied, rm '/Users/someone/private'"), {
          code: "EACCES",
        }),
      });
    },
  });
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root: "/workspace/private-errno", demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  deepEqual(withoutIncidentId(JSON.parse(wakeflowMcpTextContent(result))), {
    error: {
      causeCode: "EACCES",
      code: "io-failure",
      path: "$demandRoot",
      reason: "demand-root-remove",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: STATUS_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes("permission denied"), false);
});

test("I/O 失败的原因只是出口的标签，下层的原因在 causeReason、系统错误在 causeCode；读的时候一直在变是可重试的 read-changed，不带事故 id（L24）", async (t) => {
  const write = new DurableAtomicFileWriteError("commit-uncertain", "$resourcePath", {
    cause: Object.assign(new Error("EIO: i/o error, rename '/Users/someone/private'"), {
      code: "EIO",
    }),
  });
  const read = new StableFileReadError("source-changed", "$resourcePath");
  let failure: DurableAtomicFileWriteError | StableFileReadError = write;
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => failIo("locator-write", "$locator", failure),
  });
  const call = async () =>
    JSON.parse(
      wakeflowMcpTextContent(
        await client.callTool({
          name: STATUS_CONTRACT.name,
          arguments: { root: "/workspace/private-label", demandId: TASKING_DEMAND_ID },
        }),
      ),
    );
  const envelope = {
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: STATUS_CONTRACT.name,
  };
  deepEqual(withoutIncidentId(await call()), {
    ...envelope,
    error: {
      causeCode: "EIO",
      causeReason: "commit-uncertain",
      code: "io-failure",
      path: "$locator",
      reason: "locator-write",
      retryable: false,
    },
  });
  failure = read;
  deepEqual(await call(), {
    ...envelope,
    error: {
      causeReason: "source-changed",
      code: "concurrency-conflict",
      path: "$locator",
      reason: "read-changed",
      retryable: true,
    },
  });
});

/** unexpected / io-failure 信封带一个事故 id（§13.166 G1）；形状固定，值随机。 */
function withoutIncidentId(envelope: { error: { details?: Record<string, string> } }) {
  const incidentId = envelope.error.details?.incidentId;
  match(
    incidentId ?? "",
    /^incident_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u,
  );
  const { details: original, ...rest } = envelope.error;
  const details = { ...original };
  delete details.incidentId;
  return {
    ...envelope,
    error: { ...rest, ...(Object.keys(details).length === 0 ? {} : { details }) },
  };
}

test("未知异常统一收敛为封闭码 unexpected，带事故 id，不返回消息与 stack", async (t) => {
  const privateMarker = "private-unexpected-error-marker";
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw new Error(privateMarker);
    },
  });
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root: "/workspace", demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  const parsed = JSON.parse(wakeflowMcpTextContent(result));
  const { details, ...rest } = parsed.error;
  deepEqual(rest, { code: "unexpected", path: "$", reason: "unhandled", retryable: false });
  match(details.incidentId, /^incident_/u);
  equal(wakeflowMcpTextContent(result).includes(privateMarker), false);
  equal(wakeflowMcpTextContent(result).includes("stack"), false);
});

test("旧错误类按家族表翻成封闭码，旧码与授权事实进 details，不带事故 id（§13.166 批次 1）", async (t) => {
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw Object.assign(new Error("/Users/someone/private lock message"), {
        code: "wakeflow-kernel-file-lock",
        reason: "timeout",
        path: "$lock",
        retryable: true,
        publicationAuthority: "recoverable",
      });
    },
  });
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root: "/workspace/private-lock", demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  deepEqual(JSON.parse(wakeflowMcpTextContent(result)), {
    error: {
      causeReason: "timeout",
      code: "concurrency-conflict",
      details: {
        legacyCode: "wakeflow-kernel-file-lock",
        publicationAuthority: "recoverable",
      },
      path: "$lock",
      reason: "timeout",
      retryable: true,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: STATUS_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes("/Users"), false);
});

test("不带 wakeflow- 前缀的异常不再逐字段投影：收敛为 unexpected，只投影内层 reason", async (t) => {
  const privateMarker = "private-legacy-error-marker";
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw Object.assign(new Error(privateMarker), {
        code: "legacy-conflict",
        reason: "stream-moved",
        causeCode: "event-store",
        eventAuthority: "unknown",
      });
    },
  });
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root: "/workspace", demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  deepEqual(withoutIncidentId(JSON.parse(wakeflowMcpTextContent(result))), {
    error: {
      causeReason: "stream-moved",
      code: "unexpected",
      path: "$",
      reason: "unhandled",
      retryable: false,
    },
    kind: "WakeflowMcpError",
    schemaVersion: 1,
    status: "error",
    tool: STATUS_CONTRACT.name,
  });
  equal(wakeflowMcpTextContent(result).includes(privateMarker), false);
  equal(wakeflowMcpTextContent(result).includes("event-store"), false);
});

test("异常字段里的 home 路径只留在 cause 上，信封里永不出现", async (t) => {
  const homePath = `${os.homedir()}/private-legacy-path`;
  const client = await connectWakeflowMcpTestClient(t, {
    wakeflow_status: async () => {
      throw Object.assign(new Error("legacy"), {
        code: "legacy-conflict",
        reason: "stream-moved",
        path: homePath,
      });
    },
  });
  const result = await client.callTool({
    name: STATUS_CONTRACT.name,
    arguments: { root: "/workspace", demandId: TASKING_DEMAND_ID },
  });
  equal(result.isError, true);
  const { details, ...rest } = JSON.parse(wakeflowMcpTextContent(result)).error;
  deepEqual(rest, {
    causeReason: "stream-moved",
    code: "unexpected",
    path: "$",
    reason: "unhandled",
    retryable: false,
  });
  match(details.incidentId, /^incident_/u);
  equal(wakeflowMcpTextContent(result).includes(homePath), false);
});
