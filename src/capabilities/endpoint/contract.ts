import {
  WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_REQUEST_SCHEMA,
  type WakeflowWindowHostBindingRegistrationRequestV1,
} from "../../contracts/generated/entrypoints/wakeflow-window-host-binding-registration-request.generated.js";
import { WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA } from "../../contracts/generated/entrypoints/wakeflow-window-host-binding-registration-result.generated.js";
import { wakeflowToolContract } from "../../kernel/tool-registry.js";

/**
 * Wakeflow Capabilities / Endpoint：`wakeflow_register_window_binding` 的公共合同（能力卡 2）。
 *
 * 一个工具六种操作：inspect、register、replace、relocate、decommission、release-claim。请求与
 * 结果都由 wire Schema 准入；原始句柄、tmux 坐标、桌面会话 id 与工作区路径永不出现在结果里。
 */

export const WAKEFLOW_WINDOW_HOST_BINDING_PUBLIC_SCHEMA_VERSION = 1 as const;

export type WindowBindingRequest = Readonly<WakeflowWindowHostBindingRegistrationRequestV1>;

/**
 * 本切片唯一工具的合同；登记在 `tool.ts`。顶层 oneOf 不匹配时，请求解析报的是请求点名的那个操作自己的规则
 * （open-items W39）：replace 缺 expectedBindingId 报 `required:expectedBindingId`，而不是第一支（inspect）的
 * `additional:observation`。
 */
export const WINDOW_BINDING_CONTRACT = wakeflowToolContract({
  name: "wakeflow_register_window_binding",
  title: "Register Wakeflow Window Binding",
  description:
    "Manage one logical window's execution endpoint. inspect returns the recomputed launch intent with binding, claim and locator state; register binds the observed handle (a SessionStart hook record is required; Claude Code also supplies tmux coordinates or the desktop session id); replace binds a new handle with CAS on the old binding; relocate records a resumed session's new tmux pane; decommission retires the window with pre-close, close-result and post-close evidence; release-claim releases an expired or orphaned work claim. Wakeflow never creates, inspects, or closes host windows; session handles and host coordinates stay in private files, while a desktop inspection carries the desktop session id the app's tools take.",
  shape: "append",
  destructive: true,
  requestSchema: WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_REQUEST_SCHEMA,
  resultSchema: WAKEFLOW_WINDOW_HOST_BINDING_REGISTRATION_RESULT_SCHEMA,
});
