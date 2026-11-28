import type { ObservationHost } from "../../src/application/observation/workspace-observation.js";
import { CLAUDE_CODE_HOST } from "../../src/hosts/claude-code/claude-code-host.js";
import { CLAUDE_CODE_HOST_DATA } from "../../src/hosts/claude-code/claude-code-host-data.js";
import { CODEX_HOST } from "../../src/hosts/codex/codex-host.js";
import { CODEX_HOST_DATA } from "../../src/hosts/codex/codex-host-data.js";
import type {
  WakeflowHost,
  WakeflowHostRuntime,
  WakeflowHostTransport,
} from "../../src/workspace/host/wakeflow-host.js";

/**
 * 测试支撑：测试里交给切片的宿主运行时（ADR-0013 决定 C，theme C 批 H）。
 *
 * 切片拿到的是组合根固定的宿主运行时；测试用同样的宿主值，只有两处不同，都是此前门面夹具一直在测的那种：
 * - 本宿主不带 `renderLaunchValues`：登记出的绑定不带 `launch`，status 退回整份意图摘要的比较。要测逐项比较的
 *   测试用 `withCurrentHost(runtime, { renderLaunchValues })` 补上（与组合根一致的那种）。
 * - 没有制品身份（`artifact`、`artifactRoot` 为 null）：测试构建没有 manifest，服务进程的制品状态一律 unknown。
 * 对端宿主只有数据，与组合根相同；它的 profile 按工作区配置解析。
 */

function withoutLaunchValues(host: Readonly<WakeflowHost>): Readonly<WakeflowHost> {
  const { renderLaunchValues: _renderLaunchValues, ...rest } = host;
  return Object.freeze(rest);
}

/** Codex 是本宿主，Claude Code 是对端（只有数据）。 */
export const CODEX_TEST_HOST_RUNTIME: Readonly<WakeflowHostRuntime> = Object.freeze({
  current: withoutLaunchValues(CODEX_HOST),
  peers: Object.freeze([CLAUDE_CODE_HOST_DATA]),
  artifact: null,
  artifactRoot: null,
});

/** Claude Code 是本宿主（tmux 与桌面两种传输，按配置选一种），Codex 是对端（只有数据）。 */
export const CLAUDE_CODE_TEST_HOST_RUNTIME: Readonly<WakeflowHostRuntime> = Object.freeze({
  current: withoutLaunchValues(CLAUDE_CODE_HOST),
  peers: Object.freeze([CODEX_HOST_DATA]),
  artifact: null,
  artifactRoot: null,
});

/** 换掉本宿主值里的几项（渲染器、缺省传输、传输表），其余照旧。 */
export function withCurrentHost(
  runtime: Readonly<WakeflowHostRuntime>,
  overrides: Partial<WakeflowHost>,
): Readonly<WakeflowHostRuntime> {
  return Object.freeze({
    ...runtime,
    current: Object.freeze({ ...runtime.current, ...overrides }),
  });
}

/** 换掉本宿主某一种传输条目里的几项（例如资产期望），其余传输照旧。 */
export function withCurrentTransport(
  runtime: Readonly<WakeflowHostRuntime>,
  transportKey: string,
  overrides: Partial<WakeflowHostTransport>,
): Readonly<WakeflowHostRuntime> {
  const transport = runtime.current.transports[transportKey];
  if (transport === undefined) throw new Error(`test host has no ${transportKey} transport`);
  return withCurrentHost(runtime, {
    transports: Object.freeze({
      ...runtime.current.transports,
      [transportKey]: Object.freeze({ ...transport, ...overrides }),
    }),
  });
}

/**
 * 直接调观察（`observeWorkspace`）的测试用的宿主条目：Codex 是本宿主、Claude Code（tmux）是对端，两者都不带
 * 资产期望与制品身份——与 `CODEX_TEST_HOST_RUNTIME` 经观察切片建出的条目相同。
 */
export const CODEX_TEST_OBSERVATION_HOSTS: readonly Readonly<ObservationHost>[] = Object.freeze([
  Object.freeze({
    hostId: CODEX_HOST_DATA.hostId,
    resourceProfile: CODEX_HOST_DATA.transports["project-thread"].resourceProfile,
    identityProfile: CODEX_HOST_DATA.identityProfile,
    assets: null,
    artifact: null,
  }),
  Object.freeze({
    hostId: CLAUDE_CODE_HOST_DATA.hostId,
    resourceProfile: CLAUDE_CODE_HOST_DATA.transports.tmux.resourceProfile,
    identityProfile: CLAUDE_CODE_HOST_DATA.identityProfile,
    assets: null,
    artifact: null,
  }),
]);
