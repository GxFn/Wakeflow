import type { WakeflowHostData } from "../../workspace/host/wakeflow-host.js";
import { codexWindowHostIdentityProfile } from "./codex-window-host-identity-profile.js";
import { codexWorkspaceHostResourceProfile } from "./wakeflow-workspace-host-resource-profile.js";

/**
 * Wakeflow Host / Codex：本宿主值的数据部分。
 *
 * 身份画像加唯一一种窗口传输（项目聊天）的资源 profile。传输键只在宿主内部有意义：Codex 的配置从不声明
 * `windowTransport`，所以总是取缺省键。只有纯数据：Claude Code 制品把它当作对端宿主携带（构建器的准入对端
 * 模块），本宿主的执行部分在 `codex-host.ts`。
 */
export const CODEX_HOST_DATA = Object.freeze({
  hostId: "codex" as const,
  identityProfile: codexWindowHostIdentityProfile,
  defaultTransport: "project-thread",
  transports: Object.freeze({
    "project-thread": Object.freeze({ resourceProfile: codexWorkspaceHostResourceProfile }),
  }),
}) satisfies Readonly<WakeflowHostData>;
