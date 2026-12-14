import type { WakeflowConfigModel } from "../../configuration/wakeflow-config.js";
import type { WakeflowWorkspaceHostResourceProfile } from "../workspace-host-resource-profile.js";
import { createWakeflowGitignoreBodyAuthority } from "./wakeflow-gitignore-body-authority.js";
import type { WakeflowManagedTextEnvelopeTarget } from "./wakeflow-managed-text-envelope.js";
import { createWakeflowProgramInstructionBodyAuthority } from "./wakeflow-program-instruction-body-authority.js";

/**
 * Wakeflow Workspace / Managed Integration：托管正文的历史准入（open-items C5，§13.167）。
 *
 * 五种托管正文——程序指令块、外部指令块、仓库 `.gitignore` 块、支撑面 `.gitignore` 块、支撑面整文件
 * 记忆——都只准入"精确等于当前渲染"的已有正文。渲染器一改，每个已有工作区的 reconcile 与 local-layout
 * 门就以 unknown-managed-body / unadmitted-source 阻塞，出口只剩手删技能承诺不会覆盖的块。本模块是
 * 有界的版本演进接缝：每个组件一张历史渲染表，表项带退役版本与一个用相同输入重算旧正文的函数；生产者
 * 把历史正文作为额外 currentTargets / currentContents 交给转换层，旧正文于是被准入并重组为当前渲染。
 *
 * 改任何一个渲染器时必须把被替换的渲染登记进来：黄金测试
 * `tests/workspace/managed-integration/wakeflow-managed-text-history.test.ts` 钉住当前渲染在固定夹具下
 * 的摘要，改了文本不登记就红；CLAUDE.md / AGENTS.md 的 Change Discipline 有同一条规则。
 *
 * 边界：转换层最多收 8 个 current 目标，表加当前渲染合计不得超过 8 项，所以每张表最多 7 项；重算时旧
 * 渲染器抛错或返回 null（输入形状已变到它算不出来）就跳过——只有仍能重算的前序目标才准入；与当前渲染
 * 或彼此相同的正文去重（转换层拒绝重复摘要）。
 */

export interface WakeflowManagedTextHistoricalRender<Inputs extends readonly unknown[]> {
  /** 该渲染被替换时的发布版本（semver），只做登记用途。 */
  readonly retiredIn: string;
  /** 用与当前渲染器相同的输入重算旧正文；算不出来返回 null。 */
  readonly render: (...inputs: Inputs) => string | null;
}

export type WakeflowProgramInstructionHistoryInputs = readonly [
  configValue: unknown,
  profileValue: unknown,
];
export type WakeflowExternalInstructionHistoryInputs = readonly [
  configValue: unknown,
  profileValue: unknown,
  targetValue: unknown,
];
export type WakeflowHostProfilesHistoryInputs = readonly [
  profiles: readonly Readonly<WakeflowWorkspaceHostResourceProfile>[],
];
/**
 * 支撑面记忆的渲染器在 `support` 切片，比本切片高一级，这里不能调用它；所以第四个输入是同一组输入算出的
 * 当前正文，历史渲染从它撤回后来加的文字。
 */
export type WakeflowSupportMemoryHistoryInputs = readonly [
  configValue: unknown,
  profileValue: unknown,
  surfaceIdValue: unknown,
  currentBody: string,
];

/**
 * 从一份正文里撤回某一行行尾加上的文字：恰好一行以 `linePrefix` 开头、以 `suffix` 结尾时去掉 `suffix`，
 * 否则（找不到或不止一行）返回 null，历史渲染于是被跳过而不是准入一份从未存在过的正文。
 */
function withoutLineSuffix(body: string, linePrefix: string, suffix: string): string | null {
  const lines = body.split("\n");
  const matches = lines.flatMap((line, index) =>
    line.startsWith(linePrefix) && line.endsWith(suffix) ? [index] : [],
  );
  if (matches.length !== 1) return null;
  const index = matches[0] as number;
  lines[index] = (lines[index] as string).slice(0, -suffix.length);
  return lines.join("\n");
}

/**
 * 1.4.13 之前的程序指令块：Controller 窗口标识那一行没有"只是主 pod 的"那句（open-items H57 ①）。
 * 用相同输入算出当前正文，再撤回这一句。
 */
function programInstructionBodyBeforePrimaryPodNote(
  configValue: unknown,
  profileValue: unknown,
): string | null {
  const current = createWakeflowProgramInstructionBodyAuthority(
    configValue as WakeflowConfigModel,
    profileValue as Readonly<WakeflowWorkspaceHostResourceProfile>,
  ).body;
  return (
    withoutLineSuffix(
      current,
      "- Controller window ID: ",
      " (primary pod only). In another pod, use that pod's Controller window ID from full status.",
    ) ??
    withoutLineSuffix(
      current,
      "- Controller 窗口 ID：",
      "（只是主 pod 的）。在别的 pod 里，用完整的 status 里那个 pod 的 Controller 窗口 ID。",
    )
  );
}

/** 程序指令块（工作区根的 CLAUDE.md / AGENTS.md）：输入同 `createWakeflowProgramInstructionBodyAuthority`。 */
export const WAKEFLOW_PROGRAM_INSTRUCTION_BODY_HISTORY: readonly WakeflowManagedTextHistoricalRender<WakeflowProgramInstructionHistoryInputs>[] =
  Object.freeze([{ retiredIn: "1.4.13", render: programInstructionBodyBeforePrimaryPodNote }]);

/** 外部指令块（managed-block 仓库与外部支撑面的指令文件）：输入同 `createWakeflowExternalInstructionBodyAuthority`。 */
export const WAKEFLOW_EXTERNAL_INSTRUCTION_BODY_HISTORY: readonly WakeflowManagedTextHistoricalRender<WakeflowExternalInstructionHistoryInputs>[] =
  Object.freeze([]);

/**
 * 1.4.4 之前的仓库 `.gitignore` 托管块：工作区根上有四个锁文件——配置的、重组 `.gitignore` 的、每个宿主
 * 一个的重组程序指令的——托管块逐一忽略它们。ADR-0033 把锁搬进私有的锁目录，这四条规则随之消失。
 */
function gitignoreBodyWithRootLockRules(
  profiles: readonly Readonly<WakeflowWorkspaceHostResourceProfile>[],
): string {
  const current = createWakeflowGitignoreBodyAuthority(profiles);
  const rules = new Set<string>([
    ...current.rules,
    "/.wakeflow-config-authority.lock",
    "/.wakeflow-gitignore-recomposition.lock",
    ...current.hostIds.map((hostId) => `/.wakeflow-program-instruction-${hostId}.lock`),
  ]);
  return `${[...rules].sort().join("\n")}\n`;
}

/** 仓库 `.gitignore` 托管块：输入同 `createWakeflowGitignoreBodyAuthority`。 */
export const WAKEFLOW_GITIGNORE_BODY_HISTORY: readonly WakeflowManagedTextHistoricalRender<WakeflowHostProfilesHistoryInputs>[] =
  Object.freeze([{ retiredIn: "1.4.4", render: gitignoreBodyWithRootLockRules }]);

/** 支撑面 `.gitignore` 托管块：输入同 `createWakeflowSupportGitignoreBodyAuthority`。 */
export const WAKEFLOW_SUPPORT_GITIGNORE_BODY_HISTORY: readonly WakeflowManagedTextHistoricalRender<WakeflowHostProfilesHistoryInputs>[] =
  Object.freeze([]);

/**
 * 1.4.13 之前的支撑面记忆：窗口标识那一行没有"只是主 pod 的"那句（open-items H57 ①）。从同一组输入算出的
 * 当前正文撤回这一句。
 */
function supportMemoryBodyBeforePrimaryPodNote(
  _configValue: unknown,
  _profileValue: unknown,
  _surfaceIdValue: unknown,
  currentBody: string,
): string | null {
  return (
    withoutLineSuffix(
      currentBody,
      "- Window ID: ",
      " (primary pod only). In another pod, use the window ID in your delivery or find your pod and role in full status.",
    ) ??
    withoutLineSuffix(
      currentBody,
      "- 窗口 ID：",
      "（只是主 pod 的）。在别的 pod 里，以投递里的窗口 ID 为准，或在完整的 status 里按 pod 与角色找。",
    )
  );
}

/**
 * 支撑面整文件记忆：输入同 `createWakeflowSupportMemoryAuthority`，另加由它们算出的当前正文（见
 * `WakeflowSupportMemoryHistoryInputs`）。
 */
export const WAKEFLOW_SUPPORT_MEMORY_BODY_HISTORY: readonly WakeflowManagedTextHistoricalRender<WakeflowSupportMemoryHistoryInputs>[] =
  Object.freeze([{ retiredIn: "1.4.13", render: supportMemoryBodyBeforePrimaryPodNote }]);

/**
 * 用相同输入重算历史正文：算不出的（抛错或 null）、与当前渲染相同的、彼此重复的都去掉，按表序返回。
 */
export function historicalWakeflowManagedTextBodies<Inputs extends readonly unknown[]>(
  history: readonly WakeflowManagedTextHistoricalRender<Inputs>[],
  currentBody: string,
  ...inputs: Inputs
): readonly string[] {
  const bodies: string[] = [];
  for (const entry of history) {
    let body: string | null;
    try {
      body = entry.render(...inputs);
    } catch {
      body = null;
    }
    if (body === null || body === currentBody || bodies.includes(body)) continue;
    bodies.push(body);
  }
  return Object.freeze(bodies);
}

/**
 * 历史正文套上当前目标的 component 与 owner 作为额外 current 目标：转换层要求每个 current 目标与
 * desired 同 component、同 owner，历史正文只在正文上不同。
 */
export function historicalWakeflowManagedTextTargets<Inputs extends readonly unknown[]>(
  history: readonly WakeflowManagedTextHistoricalRender<Inputs>[],
  current: Readonly<WakeflowManagedTextEnvelopeTarget>,
  ...inputs: Inputs
): readonly Readonly<WakeflowManagedTextEnvelopeTarget>[] {
  return Object.freeze(
    historicalWakeflowManagedTextBodies(history, current.body, ...inputs).map((body) =>
      Object.freeze({ component: current.component, owner: current.owner, body }),
    ),
  );
}
