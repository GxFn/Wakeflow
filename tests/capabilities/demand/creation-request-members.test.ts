import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";

import { CREATE_DEMAND_TOOL } from "../../../src/capabilities/demand/tool.js";
import { isWakeflowError } from "../../../src/kernel/error.js";
import {
  cleanupDemandEventSourcingPublicationWorkspaceFixture,
  createDemandEventSourcingPublicationWorkspaceFixture,
  demandEventSourcingPublicationAuthoredDemand,
} from "../../governance/demand/demand-event-sourcing-publication-service.fixture.js";
import { useDisposableDurability } from "../../support/disposable-durability.js";
import { CODEX_TEST_HOST_RUNTIME } from "../../support/host-runtimes.js";

useDisposableDurability();

/**
 * 2 级（能力）：创建 Demand 时 Controller 自己写的标题、目标与完成定义不合 Demand 身份的规则，是请求的
 * `invalid-request/demand`，路径是请求里的那个成员，规则在 `causeReason`（W，层次计划 §10.2）；预览里
 * 也是拒绝，不是阻塞项（RC4）。
 */

test("标题不是规范的 NFC 文本：预览与应用都以 invalid-request/demand 拒绝，路径是 $request/demand/title", async (t) => {
  const fixture = await createDemandEventSourcingPublicationWorkspaceFixture();
  t.after(() => cleanupDemandEventSourcingPublicationWorkspaceFixture(fixture));
  const request = {
    root: fixture.workspacePath,
    requirementId: fixture.requirementId,
    demand: { ...demandEventSourcingPublicationAuthoredDemand(), title: "Café checkout" },
  };
  const refused = (error: unknown) => {
    if (!isWakeflowError(error)) return false;
    equal(error.code, "invalid-request");
    equal(error.reason, "demand");
    equal(error.path, "$request/demand/title");
    equal(error.toPublicDetails().causeReason, "text");
    return true;
  };
  await rejects(
    CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, { ...request, mode: "preview" }),
    refused,
  );
  await rejects(
    CREATE_DEMAND_TOOL.run(CODEX_TEST_HOST_RUNTIME, {
      ...request,
      mode: "apply",
      planDigest: `sha256:${"0".repeat(64)}`,
    }),
    refused,
  );
});
