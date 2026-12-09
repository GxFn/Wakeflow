import { WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA, } from "../contracts/generated/entrypoints/wakeflow-quick-demand-request.generated.js";
import { WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA, } from "../contracts/generated/entrypoints/wakeflow-quick-demand-result.generated.js";
import { wakeflowToolContract } from "../kernel/tool-registry.js";
export const QUICK_DEMAND_CONTRACT = wakeflowToolContract({
    name: "wakeflow_quick_demand",
    title: "Start A Quick Wakeflow Demand",
    description: "For a small change in one repository: turn the user's sentence into a Demand that is ready to deliver, with one confirmation. preview writes nothing and returns the generated two-document requirement package to read to the user; apply, with that planDigest and the time the user confirmed, publishes the package, claims it, plans one implementation target and prepares its delivery, and returns the delivery under `delivery` - send its permit as usual. Limits are structural: one repository, one implementation target, controller-only checking, an idle pod (the calling Controller's, else the primary pod). A step that refuses stops there (`stoppedAt`) and leaves state the ordinary tools continue from. Finish by accepting the result with `thenComplete`.",
    shape: "effect",
    destructive: true,
    requestSchema: WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA,
    resultSchema: WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA,
});
