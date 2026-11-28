import {
  createWakeflowDurableId,
  type WakeflowDurableId,
} from "../../contracts/identity/wakeflow-durable-id.js";
import { JsonValueError, parseJsonValue } from "../../foundation/data/json-value.js";
import { type Fail, failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parseUuidV4 } from "../../foundation/identity/uuid-v4.js";
import {
  type ControllerImplementationReviewDecision,
  ControllerImplementationReviewDecisionError,
  parseControllerImplementationReviewDecision,
} from "./controller-implementation-review-decision.js";
import {
  type ControllerTestReviewDecision,
  ControllerTestReviewDecisionError,
  parseControllerTestReviewDecision,
} from "./controller-test-review-decision.js";

/** Controller对implementation或Test TargetResult作出的共享持久Decision联合。 */

const DECISION_ID_PREFIX = "target-review-decision_";

export type ControllerReviewDecision =
  | ControllerImplementationReviewDecision
  | ControllerTestReviewDecision;

export type ControllerReviewDecisionErrorReason = "json" | "decision";

export class ControllerReviewDecisionError extends ModuleError<ControllerReviewDecisionErrorReason> {
  static override readonly code = "wakeflow-controller-review-decision";
}

const fail: Fail<ControllerReviewDecisionErrorReason> = failWith(ControllerReviewDecisionError);

export function parseControllerReviewDecision(value: unknown): Readonly<ControllerReviewDecision> {
  let json: ReturnType<typeof parseJsonValue>;
  try {
    json = parseJsonValue(value, "$decision");
  } catch (error: unknown) {
    if (error instanceof JsonValueError) fail("json", "$decision", error);
    throw error;
  }
  if (json === null || Array.isArray(json) || typeof json !== "object") {
    fail("decision", "$decision");
  }
  const kind = "kind" in json ? json.kind : undefined;
  try {
    if (kind === "WakeflowControllerImplementationReviewDecision") {
      return parseControllerImplementationReviewDecision(json);
    }
    if (kind === "WakeflowControllerTestReviewDecision") {
      return parseControllerTestReviewDecision(json);
    }
  } catch (error: unknown) {
    if (
      error instanceof ControllerImplementationReviewDecisionError ||
      error instanceof ControllerTestReviewDecisionError
    ) {
      fail("decision", "$decision", error);
    }
    throw error;
  }
  fail("decision", "$decision/kind");
}

function decisionUuid(value: unknown) {
  const decision = parseControllerReviewDecision(value);
  return parseUuidV4(decision.targetReviewDecisionId.slice(DECISION_ID_PREFIX.length));
}

export function controllerReviewDecisionEventId(value: unknown): WakeflowDurableId<"demand-event"> {
  return createWakeflowDurableId("demand-event", decisionUuid(value));
}
