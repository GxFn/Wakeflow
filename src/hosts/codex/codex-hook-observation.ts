import type { HostHookObservationProfile } from "../../kernel/hook-observations.js";

/**
 * Wakeflow Host / Codex：钩子观察器的 Codex 一份（主题 C 批 K2）。Codex 交给 hook 的 prompt 没有宿主外壳，
 * 原样计算摘要；Codex 的窗口是项目线程，没有窗口状态可投影。制品的 launcher 把它交给两宿主共用的观察器
 * （`src/entrypoints/wakeflow-hook-observer.ts`）；它在每个 hook 上加载，只引内核的类型。
 */
export const CODEX_HOOK_OBSERVATION: Readonly<HostHookObservationProfile> = Object.freeze({
  hostId: "codex",
  unwrapPrompt: (prompt: string): string => prompt,
  projectWindowState: null,
});
