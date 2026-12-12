import type { WakeflowHost } from "../../workspace/host/wakeflow-host.js";
import { CODEX_HOST_DATA } from "./codex-host-data.js";
import { codexMaintenanceCapability } from "./codex-maintenance-capability.js";
import {
  codexWindowExecutionPlacement,
  renderCodexWindowLaunchInstructions,
  renderCodexWindowLaunchValues,
} from "./codex-window-launch-instructions.js";
import { codexWindowTransportPort } from "./codex-window-transport-port.js";

/**
 * Wakeflow Host / Codex：本宿主的值——数据加执行（ADR-0013 决定 C）。
 *
 * 项目聊天一种传输：没有已发布资产面；聊天都从程序根启动，worktree 产品窗口的执行根由观察明确给出；宿主
 * 工具自己建线程并同步投递，发送返回即落地证据。窗口都从项目根执行。
 */
export const CODEX_HOST = Object.freeze({
  ...CODEX_HOST_DATA,
  transports: Object.freeze({
    "project-thread": Object.freeze({
      ...CODEX_HOST_DATA.transports["project-thread"],
      port: codexWindowTransportPort,
      assets: null,
      sessionRoot: "program-root" as const,
      worktreeExecutionRoot: "observed" as const,
      landingEvidence: "send-return" as const,
      clearedSessionRebind: "unsupported" as const,
      clearedSessionReturn: "none" as const,
      // 1.4.10：Codex 版只维护，窗口判断的新动作一律由这三条关掉——结束记录可能迟到半小时，不说明线程不在；
      // 没有助手，Wakeflow 不原地重启线程；线程由 Controller 用 `create_thread` 开（open-items Y26 的重开不给）。
      sessionEndMeansGone: false,
      restartInPlace: "none" as const,
      windowLaunch: "host-tool" as const,
      windowClose: "user-agreement" as const,
    }),
  }),
  renderLaunchInstructions: renderCodexWindowLaunchInstructions,
  // G14：握手时把这个窗口解析后的启动取值记进绑定；status 按字段比较本宿主窗口的启动取值。
  renderLaunchValues: renderCodexWindowLaunchValues,
  // 1.4.10：服务经 `sh -c 'exec node …'`、观察器经命令串启动，记录里的进程号不是线程的进程：认不出调用的窗口。
  callerResolution: "none" as const,
  executionPlacement: codexWindowExecutionPlacement,
  maintenance: Object.freeze({
    capability: codexMaintenanceCapability,
    privateAssetOperationKinds: Object.freeze([]),
  }),
}) satisfies Readonly<WakeflowHost>;
