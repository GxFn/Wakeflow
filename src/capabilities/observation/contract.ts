import {
  WAKEFLOW_STATUS_REQUEST_SCHEMA,
  type WakeflowStatusRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-status-request.generated.js";
import { WAKEFLOW_STATUS_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-status-result.generated.js";
import {
  WAKEFLOW_VERIFY_REQUEST_SCHEMA,
  type WakeflowVerifyRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-verify-request.generated.js";
import { WAKEFLOW_VERIFY_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-verify-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";

/**
 * Wakeflow Capabilities / Observation：只读面的公共合同（能力卡 9，gate-log §13.94）。
 *
 * 两个读工具：`wakeflow_status`（工作区定向；带 demandId 即附路由或归档回执）与
 * `wakeflow_verify`（严格校验：门集合、汇总与 `ok`；带 demandId 另评估该 Demand 的门）。
 * 观察不写；两个工具各自观察一次，投影由同一份观察派生。
 */

export const WAKEFLOW_OBSERVATION_PUBLIC_SCHEMA_VERSION = 2 as const;

export type StatusRequest = Readonly<WakeflowStatusRequestV1>;
export type VerifyRequest = Readonly<WakeflowVerifyRequestV1>;

/** 本切片两个读工具的合同；登记在 `tool.ts`。 */
export const STATUS_CONTRACT = wakeflowToolContract({
  name: "wakeflow_status",
  title: "Wakeflow Status",
  description:
    "Read the workspace orientation from one observation: overall state, config summary, requirement board counts with pending packages, active Demands with their route disposition and frontier, windows with identity and work claims, pods with execution location, repository pointer facts, host hook channels, accepted results whose branch still exists, projection freshness, effective policy thresholds, and the next actions. Window hook producer manifests are evidence only; unverified peer runtimes are reported separately from the serving process. Pass demandId to attach that Demand's controller route (or its archive receipt). Reads only.",
  shape: "read",
  destructive: false,
  requestSchema: WAKEFLOW_STATUS_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_STATUS_RESULT_SCHEMA,
});

export const VERIFY_CONTRACT = wakeflowToolContract({
  name: "wakeflow_verify",
  title: "Verify Wakeflow Workspace",
  description:
    "Strictly verify the workspace without repairing anything: sixteen gates (config authority, local layout, ledger layout, board consistency, Demand root audit, append candidates, evidence integrity, work claims, host hook channel, window identity, window runtime projection, pod execution location, host settings assets, active projection, runtime artifact, including unverified bound runtimes, artifact older than stream) each pass, fail, or unavailable; ok requires every gate to pass and unavailable counts separately from fail. Pass demandId to also evaluate that Demand's own gates. Reads only; repairsApplied is always false.",
  shape: "read",
  destructive: false,
  requestSchema: WAKEFLOW_VERIFY_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_VERIFY_RESULT_SCHEMA,
});
