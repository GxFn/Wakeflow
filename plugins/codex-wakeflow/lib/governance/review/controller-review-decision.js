import { createWakeflowDurableId, } from "../../contracts/identity/wakeflow-durable-id.js";
import { parseJsonValue } from "../../foundation/data/json-value.js";
import { failWith, ModuleError } from "../../foundation/error/module-error.js";
import { parseUuidV4 } from "../../foundation/identity/uuid-v4.js";
import { parseControllerImplementationReviewDecision, } from "./controller-implementation-review-decision.js";
import { parseControllerTestReviewDecision, } from "./controller-test-review-decision.js";
/** Controller对implementation或Test TargetResult作出的共享持久Decision联合。 */
const DECISION_ID_PREFIX = "target-review-decision_";
class ControllerReviewDecisionError extends ModuleError {
    static code = "wakeflow-controller-review-decision";
}
const fail = failWith(ControllerReviewDecisionError);
export function parseControllerReviewDecision(value) {
    const json = parseJsonValue(value, "$decision");
    if (json === null || Array.isArray(json) || typeof json !== "object") {
        fail("decision", "$decision");
    }
    const kind = "kind" in json ? json.kind : undefined;
    if (kind === "WakeflowControllerImplementationReviewDecision") {
        return parseControllerImplementationReviewDecision(json);
    }
    if (kind === "WakeflowControllerTestReviewDecision") {
        return parseControllerTestReviewDecision(json);
    }
    fail("decision", "$decision/kind");
}
function decisionUuid(value) {
    const decision = parseControllerReviewDecision(value);
    return parseUuidV4(decision.targetReviewDecisionId.slice(DECISION_ID_PREFIX.length));
}
export function controllerReviewDecisionEventId(value) {
    return createWakeflowDurableId("demand-event", decisionUuid(value));
}
