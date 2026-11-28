import { equal, throws } from "node:assert/strict";
import { test } from "node:test";

import { ModuleError } from "../../../src/foundation/error/module-error.js";
import {
  createWakeflowMaintenanceOperationId,
  parseWakeflowMaintenanceOperationId,
  WakeflowMaintenanceOperationIdError,
  wakeflowMaintenanceIntentRef,
} from "../../../src/workspace/maintenance/wakeflow-maintenance-operation-id.js";

const UUID = "11111111-1111-4111-8111-111111111111";

test("maintenance operation ID is domain-local UUID identity", () => {
  const operationId = createWakeflowMaintenanceOperationId(() => UUID);
  equal(operationId, `maintenance_operation_${UUID}`);
  equal(parseWakeflowMaintenanceOperationId(operationId), operationId);
  equal(
    wakeflowMaintenanceIntentRef(operationId),
    `.wakeflow-local/runtime/maintenance/transactions/${operationId}.intent.json`,
  );
});

test("maintenance operation ID rejects aliases and invalid factories", () => {
  // 前缀不对是操作标识解析器自己的 `format`。
  throws(
    () => parseWakeflowMaintenanceOperationId(UUID),
    (error: unknown) =>
      error instanceof WakeflowMaintenanceOperationIdError && error.reason === "format",
  );
  // UUID 部分不合文法、UUID 源给出坏值：UUID 解析器的失败原样穿出。请求入口（maintain_workspace）
  // 把这两类与上面那一类都拒绝为 invalid-request/operation-id。
  for (const action of [
    () =>
      parseWakeflowMaintenanceOperationId(
        "maintenance_operation_11111111-1111-5111-8111-111111111111",
      ),
    () => createWakeflowMaintenanceOperationId(() => "invalid"),
  ]) {
    throws(action, (error: unknown) => error instanceof ModuleError);
  }
});
