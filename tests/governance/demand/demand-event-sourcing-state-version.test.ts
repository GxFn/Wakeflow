import { equal, throws } from "node:assert/strict";
import { test } from "node:test";
import { ModuleError } from "../../../src/foundation/error/module-error.js";
import { DEMAND_EVENT_SOURCING_EVENT_TYPES } from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-event-version-codec.js";
import {
  assertSupportedDemandEventSourcingStateModelVersion,
  DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION,
  parseDemandEventSourcingStateModelVersion,
} from "../../../src/governance/demand/event-sourcing/demand-event-sourcing-state-version.js";

const STATE_VERSION_CODE = "wakeflow-demand-event-sourcing-state-version";

test("Demand Event Sourcing state-model version 独立于 event version", () => {
  equal(
    DEMAND_EVENT_SOURCING_EVENT_TYPES.join(","),
    [
      "delivery.delivery-outcome-recorded",
      "delivery.delivery-prepared",
      "delivery.delivery-rearmed",
      "evidence.managed-evidence-recorded",
      "lifecycle.decision-recorded",
      "lifecycle.demand-cancelled",
      "lifecycle.demand-completed",
      "lifecycle.demand-continued",
      "lifecycle.demand-escalated",
      "publication.demand-published",
      "result.callback-reissued",
      "result.target-result-recorded",
      "review.product-defect-remediation-authorized",
      "review.target-result-decided",
      "tasking.target-task-planned",
    ].join(","),
  );
  equal(parseDemandEventSourcingStateModelVersion(1), 1);
  assertSupportedDemandEventSourcingStateModelVersion(
    DEMAND_EVENT_SOURCING_CURRENT_STATE_MODEL_VERSION,
  );
  throws(
    () => assertSupportedDemandEventSourcingStateModelVersion(2),
    (error: unknown) =>
      error instanceof ModuleError &&
      error.code === STATE_VERSION_CODE &&
      error.reason === "unsupported-version",
  );
  throws(
    () => parseDemandEventSourcingStateModelVersion(0),
    (error: unknown) => error instanceof ModuleError && error.code === STATE_VERSION_CODE,
  );
});
