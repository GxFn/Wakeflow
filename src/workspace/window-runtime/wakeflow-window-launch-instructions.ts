import type { WakeflowConfigModel } from "../../configuration/wakeflow-config.js";
import type { JsonObject } from "../../foundation/data/json-value.js";
import type {
  WakeflowWindowResolvedLaunchValues,
  WakeflowWindowSessionChoices,
} from "../wakeflow-window-session-values.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";
import type { WakeflowWindowLaunchIntent } from "./wakeflow-window-launch-intent.js";

/** Pure rendering port. No host calls, project IDs, absolute paths or binding authority. */
export interface WakeflowWindowLaunchInstructionInput {
  readonly model: WakeflowConfigModel;
  readonly intent: Readonly<WakeflowWindowLaunchIntent>;
  readonly profile: Readonly<WakeflowWorkspaceHostResourceProfile>;
  readonly attachedWorktrees: readonly {
    readonly repositoryId: string;
    readonly status: "receipt-present" | "receipt-missing";
    readonly pathFromWorkspaceRoot: string | null;
  }[];
  /**
   * 这一次解析出的启动取值（1.4.11，open-items H18、L36）：给了它，启动参数用每一项的 `used`；没给（没有解析器的
   * 宿主）照配置渲染。
   */
  readonly resolved?: Readonly<WakeflowWindowResolvedLaunchValues> | null;
}

export type WakeflowWindowLaunchInstructionsRenderer = (
  input: WakeflowWindowLaunchInstructionInput,
) => JsonObject;

/**
 * 一个窗口自己解析后的启动取值（open-items G14）：宿主画像把 Config 的宿主段与模板缺省按这个窗口的角色
 * 解析成"名字 → 取值"，例如 model、effort、permissionMode、transport。共享代码不知道这些名字的含义，只在
 * 握手时把它们记进绑定、在 status 里逐项比较；没有配置的一项是 null。
 */
export type WakeflowWindowLaunchValues = Readonly<Record<string, string | null>>;

/** Pure rendering port, same boundary as the instructions renderer. */
export type WakeflowWindowLaunchValuesRenderer = (
  input: Pick<WakeflowWindowLaunchInstructionInput, "model" | "intent" | "profile">,
) => WakeflowWindowLaunchValues;

/**
 * 启动取值的解析（1.4.11）：配置与会话最后的取值一起，按宿主的规则定下每一项用什么。与取值渲染器同一边界（纯
 * 函数）；`session` 为 null 时用的就是配置的取值（宿主写明的 `transport` 那一项除外）。
 */
export type WakeflowWindowLaunchValuesResolver = (
  input: Pick<WakeflowWindowLaunchInstructionInput, "model" | "intent" | "profile"> & {
    readonly session: Readonly<WakeflowWindowSessionChoices> | null;
  },
) => Readonly<WakeflowWindowResolvedLaunchValues>;
