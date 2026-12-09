import {
  type WakeflowQuickDemandRequestV1,
  WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA,
} from "../contracts/generated/entrypoints/wakeflow-quick-demand-request.generated.js";
import {
  type WakeflowQuickDemandResultV1,
  WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA,
} from "../contracts/generated/entrypoints/wakeflow-quick-demand-result.generated.js";
import { wakeflowToolContract } from "../kernel/tool-registry.js";

/**
 * Wakeflow Entrypoint / MCP：快速 Demand 的工具合同（ADR-0029 决定 9）——名字、标题、描述、调用形状与两份
 * Schema，请求解析与结果准入由合同从同一对 Schema 编出。只有数据与校验，不引用任何切片的执行代码；执行在
 * `wakeflow-public-mcp-quick-demand.ts`。与认领、完成这些带预览的效果工具同样的注解：同一份计划重放不产生
 * 第二份。
 */

export type QuickDemandRequest = Readonly<WakeflowQuickDemandRequestV1>;
export type QuickDemandResult = Readonly<WakeflowQuickDemandResultV1>;

export const QUICK_DEMAND_CONTRACT = wakeflowToolContract({
  name: "wakeflow_quick_demand",
  title: "Start A Quick Wakeflow Demand",
  description:
    "For a small change in one repository: turn the user's sentence into a Demand that is ready to deliver, with one confirmation. preview writes nothing and returns the generated two-document requirement package to read to the user; apply, with that planDigest and the time the user confirmed, publishes the package, claims it, plans one implementation target and prepares its delivery, and returns the delivery under `delivery` - send its permit as usual. Limits are structural: one repository, one implementation target, controller-only checking, an idle pod (the calling Controller's, else the primary pod). A step that refuses stops there (`stoppedAt`) and leaves state the ordinary tools continue from. Finish by accepting the result with `thenComplete`.",
  shape: "effect",
  destructive: true,
  requestSchema: WAKEFLOW_QUICK_DEMAND_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_QUICK_DEMAND_RESULT_SCHEMA,
});
