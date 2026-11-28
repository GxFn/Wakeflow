import {
  WAKEFLOW_POD_REQUEST_SCHEMA,
  type WakeflowPodRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-pod-request.generated.js";
import {
  WAKEFLOW_POD_RESULT_SCHEMA,
  type WakeflowPodResultV1,
} from "../../contracts/generated/entrypoints/wakeflow-pod-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";

/**
 * Wakeflow Capabilities / Pod：`wakeflow_pod` 的公共合同（ADR-0010 D6，gate-log §13.91）。
 *
 * 一个效果型工具：preview 零写推导创建或关闭计划，apply 用同一意图重算计划并在摘要相符时
 * 执行一次配置事务，recover 凭 podId 对账回执。请求与结果都由生成的 wire Schema 闭合。
 */

export const WAKEFLOW_POD_PUBLIC_SCHEMA_VERSION = 1 as const;

export type PodRequest = Readonly<WakeflowPodRequestV1>;
export type PodResult = Readonly<WakeflowPodResultV1>;

/** 本切片唯一工具的合同；登记在 `tool.ts`。 */
export const POD_CONTRACT = wakeflowToolContract({
  name: "wakeflow_pod",
  title: "Manage Wakeflow Pod",
  description:
    "Create or close one worktree pod, the only execution-environment abstraction: preview derives the plan without writing, apply recomputes it from the same intent when the plan digest matches and runs one config transaction, recover reconciles receipts by podId. create derives the pod's window set (controller, design, test, one product window per repository) plus a worktree intent per repository; the Agent creates windows and worktrees by host means and registers them. close is two-phase: record branch dispositions once the pod's Demand is archived, then remove the pod after its windows are decommissioned and checkouts are gone.",
  shape: "effect",
  destructive: true,
  requestSchema: WAKEFLOW_POD_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_POD_RESULT_SCHEMA,
});
