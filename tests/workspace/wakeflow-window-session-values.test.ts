import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  isWakeflowWindowCarriedSessionValueName,
  WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES,
  type WakeflowWindowLaunchValueSource,
  wakeflowWindowCarriedSessionChoices,
  wakeflowWindowCarriedSessionValues,
  wakeflowWindowPassedEffort,
} from "../../src/workspace/wakeflow-window-session-values.js";

/**
 * 级别 0（纯逻辑）：Wakeflow 带过去的会话取值在绑定取值表里的两个名字（1.4.11，B2 挑错 B1）。读：1.4.10 写下的
 * 绑定没有它们、没有 `launch` 的绑定也一样，两项都是 null；写：只有被带上的（`source: session`）才写，用的是配置
 * 取值的（configured、tightened、not-kept）与传输自己定的（transport）都不写。名字合绑定取值表的文法，status 认得
 * 出它们不是配置的启动取值。1.4.13 第 S 批：这次启动传的推理强度从同一张表读出——带过去的，没有时是配置的。
 */

function value(used: string, source: WakeflowWindowLaunchValueSource) {
  return Object.freeze({ configured: "auto", observed: used, used, source });
}

test("读：1.4.10 的绑定（没有这两个名字）、没有 launch 的绑定是两个 null；带着它们的取回", () => {
  const configuredOnly = {
    transport: "tmux",
    model: null,
    effort: "xhigh",
    permissionMode: "auto",
    tmuxSocket: null,
    tmuxSession: "wakeflow",
  };
  deepEqual(wakeflowWindowCarriedSessionChoices(configuredOnly), {
    permissionMode: null,
    effort: null,
  });
  deepEqual(wakeflowWindowCarriedSessionChoices(undefined), { permissionMode: null, effort: null });
  deepEqual(
    wakeflowWindowCarriedSessionChoices({
      ...configuredOnly,
      sessionPermissionMode: "default",
      sessionEffort: "low",
    }),
    { permissionMode: "default", effort: "low" },
  );
});

test("这次启动传的强度：带过去的 sessionEffort，没有时是配置的 effort；没有 launch 或不记强度为 null", () => {
  const configuredOnly = { transport: "tmux", effort: "high", permissionMode: "auto" };
  equal(wakeflowWindowPassedEffort(configuredOnly), "high");
  equal(wakeflowWindowPassedEffort({ ...configuredOnly, sessionEffort: "low" }), "low");
  equal(wakeflowWindowPassedEffort(undefined), null);
  equal(
    wakeflowWindowPassedEffort({ transport: "project-thread", model: null, effort: null }),
    null,
  );
});

test("写：只有 source 为 session 的才写进取值表；别的来源与没有解析结果都不写", () => {
  deepEqual(
    wakeflowWindowCarriedSessionValues({
      permissionMode: value("default", "session"),
      effort: value("low", "session"),
      model: value("opus", "configured"),
    }),
    { sessionPermissionMode: "default", sessionEffort: "low" },
  );
  for (const source of ["configured", "tightened", "not-kept", "transport"] as const) {
    deepEqual(
      wakeflowWindowCarriedSessionValues({
        permissionMode: value("auto", source),
        effort: value("high", source),
      }),
      {},
      source,
    );
  }
  deepEqual(wakeflowWindowCarriedSessionValues(null), {});
});

test("两个名字合绑定取值表的文法，认得出；配置的启动取值名字不算", () => {
  for (const name of Object.values(WAKEFLOW_WINDOW_CARRIED_SESSION_VALUE_NAMES)) {
    equal(/^[a-z][A-Za-z0-9]{0,31}$/u.test(name), true, name);
    equal(isWakeflowWindowCarriedSessionValueName(name), true, name);
  }
  for (const name of ["permissionMode", "effort", "model", "transport", "tmuxSession"]) {
    equal(isWakeflowWindowCarriedSessionValueName(name), false, name);
  }
});
