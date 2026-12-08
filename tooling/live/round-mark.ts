import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { listAt, windowRootPath } from "../metrics/workspace-census.js";
import { isRecord, readBoundedFile } from "../verification/files.js";
import { LiveError } from "./contracts.js";
import { liveRoundById } from "./round-catalog.js";
import {
  loadRoundRuntime,
  type RoundBinding,
  type RoundConfiguredValues,
  type RoundRuntime,
} from "./round-runtime.js";
import type { LiveRound } from "./round-vocabulary.js";

/**
 * Wakeflow Tooling / Live：现场一轮的标记（`wf live mark`，设计说明第 3 节；格式按决定第 4 条在这一批定下）。
 *
 * 标记写在工作区之外：`.build/live-check/<run>/markers.jsonl`，只追加，一行一条。不写进工作区——那里每一次提示是一条
 * hook 记录、每一次工具调用是一行用量，Controller 也读它。一条标记是：
 *
 * - `mark`：`begin`（点名一轮与产品槽对到的仓库）、`row`（这一行从此刻开始）或 `end`；
 * - `at`：时刻（UTC，毫秒）；
 * - `typedDigest`（可缺省）：驱动者在 Controller 里打的那句话的摘要（运行时的 `computePromptDigest`），判定时把这一段的
 *   起点移到 120 秒内摘要相同的那条提示记录上（"锚在记录上"）；
 * - `snapshot`（可缺省）：这一刻只读的快照——每个槽的窗口、绑定（句柄、登记时刻、带过去的会话取值）、工作认领在不在、
 *   配置的启动取值，以及工作区里所有绑定的句柄。绑定只有当前一份，重开之前的句柄只在快照里。
 *
 * 驱动者可以手写标记（没有 `snapshot`）：判定时槽的会话退回"会话第一条记录的工作目录对上窗口的根"（pod 的窗口
 * 对不上它自己的检出，为"未观察"），要快照的断言为"未观察"。一行的段到下一条标记为止，所以最后一行之后要有结束
 * 标记，否则那一行未观察（"没有结束标记"）。快照带着窗口标识与会话句柄（只供本机判定），所以这个文件在 `.build/`
 * 下，从不提交，也从不印出。
 */

const LIVE_CHECK_DIRECTORY = [".build", "live-check"] as const;
const RUN_PATTERN = /^[a-z0-9][a-z0-9.-]{0,63}$/u;
const SLOT_VALUE_PATTERN = /^(?:[a-z][a-z0-9-]{0,31}\/)?[^/\s,=]{1,128}$/u;
const AT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/u;
const DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/u;
const MARKERS_MAXIMUM_BYTES = 4 * 1024 * 1024;
const TYPED_MAXIMUM_BYTES = 64 * 1024;

/** 快照里一个窗口的绑定。 */
export interface LiveSnapshotBinding {
  readonly bindingId: string;
  readonly handle: string;
  readonly registeredAt: string;
  readonly carried: Readonly<{ permissionMode: string | null; effort: string | null }>;
}

export interface LiveSnapshotWindow {
  readonly windowId: string;
  readonly binding: LiveSnapshotBinding | null;
  readonly claimed: boolean;
  readonly configured: RoundConfiguredValues | null;
}

export interface LiveSnapshot {
  /** 槽 → 窗口；配置里对不上的槽为 null。 */
  readonly windows: Readonly<Record<string, LiveSnapshotWindow | null>>;
  /** 这一刻工作区里所有绑定的会话句柄（会话事实"进程接着跑了别的会话"要它）。 */
  readonly boundHandles: readonly string[];
}

export interface LiveMarker {
  readonly kind: "WakeflowLiveMarker";
  readonly schemaVersion: 1;
  readonly mark: "begin" | "row" | "end";
  readonly at: string;
  readonly round?: string;
  readonly slots?: Readonly<Record<string, string>>;
  readonly row?: string;
  readonly typedDigest?: string | null;
  readonly snapshot?: LiveSnapshot | null;
}

export type LiveMarkAction =
  | Readonly<{ begin: Readonly<{ round: string; slots: Readonly<Record<string, string>> }> }>
  | Readonly<{ row: Readonly<{ id: string; typed?: string }> }>
  | Readonly<{ end: true }>;

export interface LiveMarkRequest {
  /** 仓库根：标记写在它的 `.build/` 下。 */
  readonly repository: string;
  readonly run: string;
  readonly workspace: string;
  readonly artifact: string;
  readonly action: LiveMarkAction;
  /** 标记的时刻（毫秒）；缺省是墙钟。 */
  readonly now?: number;
}

export interface LiveMarkResult {
  readonly kind: "WakeflowLiveMark";
  readonly schemaVersion: 1;
  readonly status: "passed";
  readonly run: string;
  readonly mark: "begin" | "row" | "end";
  readonly row: string | null;
  readonly at: string;
  /** `taken`，或快照读不出的原因（标记照样写下）。 */
  readonly snapshot: string;
  readonly typed: "digest-recorded" | "none" | "no-digest";
}

export function liveRunDirectory(repository: string, run: string): string {
  if (!RUN_PATTERN.test(run)) throw new LiveError("live-run-invalid");
  return path.join(repository, ...LIVE_CHECK_DIRECTORY, run);
}

// ---- 解析 ------------------------------------------------------------------------

function text(value: unknown, pattern: RegExp, code: string): string {
  if (typeof value !== "string" || !pattern.test(value)) throw new LiveError(code);
  return value;
}

function optionalText(value: unknown, maximum: number): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= maximum ? value : null;
}

function parseBinding(value: unknown): LiveSnapshotBinding | null {
  if (value === null) return null;
  if (!isRecord(value) || !isRecord(value.carried)) throw new LiveError("live-markers-invalid");
  const bindingId = optionalText(value.bindingId, 128);
  const handle = optionalText(value.handle, 256);
  const registeredAt = optionalText(value.registeredAt, 64);
  if (bindingId === null || handle === null || registeredAt === null) {
    throw new LiveError("live-markers-invalid");
  }
  return {
    bindingId,
    handle,
    registeredAt,
    carried: {
      permissionMode: optionalText(value.carried.permissionMode, 64),
      effort: optionalText(value.carried.effort, 64),
    },
  };
}

function parseConfigured(value: unknown): RoundConfiguredValues | null {
  if (value === null || !isRecord(value)) return null;
  return {
    permissionMode: optionalText(value.permissionMode, 64),
    effort: optionalText(value.effort, 64),
    model: optionalText(value.model, 128),
  };
}

function parseSnapshot(value: unknown): LiveSnapshot | null {
  if (value === undefined || value === null) return null;
  if (!isRecord(value) || !isRecord(value.windows) || !Array.isArray(value.boundHandles)) {
    throw new LiveError("live-markers-invalid");
  }
  const windows: Record<string, LiveSnapshotWindow | null> = {};
  for (const [slot, entry] of Object.entries(value.windows)) {
    if (entry === null) {
      windows[slot] = null;
      continue;
    }
    if (!isRecord(entry) || typeof entry.claimed !== "boolean") {
      throw new LiveError("live-markers-invalid");
    }
    const windowId = optionalText(entry.windowId, 128);
    if (windowId === null) throw new LiveError("live-markers-invalid");
    windows[slot] = {
      windowId,
      binding: parseBinding(entry.binding),
      claimed: entry.claimed,
      configured: parseConfigured(entry.configured),
    };
  }
  return {
    windows,
    boundHandles: value.boundHandles.filter(
      (handle): handle is string => typeof handle === "string",
    ),
  };
}

function parseSlots(value: unknown): Readonly<Record<string, string>> {
  if (value === undefined) return {};
  if (!isRecord(value)) throw new LiveError("live-markers-invalid");
  const slots: Record<string, string> = {};
  for (const [slot, repository] of Object.entries(value)) {
    slots[slot] = text(repository, SLOT_VALUE_PATTERN, "live-markers-invalid");
  }
  return slots;
}

/** 一行标记；手写的也照这个格式（`snapshot` 可缺省）。 */
function parseLiveMarker(line: string): LiveMarker {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch {
    throw new LiveError("live-markers-invalid");
  }
  if (!isRecord(value) || value.kind !== "WakeflowLiveMarker" || value.schemaVersion !== 1) {
    throw new LiveError("live-markers-invalid");
  }
  const mark = value.mark;
  if (mark !== "begin" && mark !== "row" && mark !== "end") {
    throw new LiveError("live-markers-invalid");
  }
  const at = text(value.at, AT_PATTERN, "live-markers-invalid");
  const typedDigest =
    value.typedDigest === undefined || value.typedDigest === null
      ? null
      : text(value.typedDigest, DIGEST_PATTERN, "live-markers-invalid");
  return {
    kind: "WakeflowLiveMarker",
    schemaVersion: 1,
    mark,
    at,
    ...(mark === "begin"
      ? {
          round: text(value.round, /^[a-z0-9][a-z0-9.-]{0,63}$/u, "live-markers-invalid"),
          slots: parseSlots(value.slots),
        }
      : {}),
    ...(mark === "row"
      ? { row: text(value.row, /^[a-z0-9.-]{1,128}$/u, "live-markers-invalid") }
      : {}),
    typedDigest,
    snapshot: parseSnapshot(value.snapshot),
  };
}

/** 一次运行的标记，按文件里的次序；第一条是开始，之后每行至多一条，开始与结束各一条，时刻不倒退。 */
export function readLiveMarkers(directory: string): readonly LiveMarker[] {
  const file = path.join(directory, "markers.jsonl");
  if (!existsSync(file)) return [];
  const markers = readBoundedFile(file, MARKERS_MAXIMUM_BYTES)
    .toString("utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map(parseLiveMarker);
  const rows = new Set<string>();
  for (const [index, marker] of markers.entries()) {
    const previous = markers[index - 1];
    if ((index === 0) !== (marker.mark === "begin")) throw new LiveError("live-markers-invalid");
    if (previous?.mark === "end") throw new LiveError("live-markers-invalid");
    if (previous !== undefined && Date.parse(marker.at) < Date.parse(previous.at)) {
      throw new LiveError("live-markers-invalid");
    }
    if (marker.row !== undefined) {
      if (rows.has(marker.row)) throw new LiveError("live-row-already-marked");
      rows.add(marker.row);
    }
  }
  return markers;
}

// ---- 槽与快照 --------------------------------------------------------------------

export interface LiveSlotWindow {
  readonly windowId: string;
  readonly role: string;
  readonly podPlacement: string;
  readonly podName: string;
  /** 窗口在配置里的落点（相对工作区根）；pod 的产品窗口给的是仓库的落点。 */
  readonly placement: string | null;
  /** 产品窗口的仓库在配置里的键（用量行里配置槽的那一段，1.4.12）；别的窗口为 null。 */
  readonly repositoryId: string | null;
}

/**
 * 一个槽在配置里的窗口：controller、design、test 是主 pod 里那个角色的窗口；产品槽按开始标记里的 `仓库` 或
 * `pod 名/仓库`（仓库按配置里的落点或它的最后一段认）。对不上为 null。
 */
export function resolveSlotWindow(
  config: Readonly<Record<string, unknown>>,
  role: string,
  mapping: string | undefined,
): LiveSlotWindow | null {
  const topology = isRecord(config.topology) ? config.topology : {};
  const pods = listAt(config, "pods");
  const [podName, repository] =
    mapping === undefined
      ? [null, null]
      : mapping.includes("/")
        ? (mapping.split("/", 2) as [string, string])
        : [null, mapping];
  const pod =
    podName === null
      ? pods.find((entry) => entry.placement === "primary")
      : pods.find((entry) => entry.name === podName);
  if (pod === undefined || (role === "product" && repository === null)) return null;
  for (const window of listAt(topology, "windows")) {
    if (window.podId !== pod.podId || window.role !== role || !isRecord(window.root)) continue;
    const placement = windowRootPath(config, window.root);
    if (
      role === "product" &&
      (placement === null ||
        (placement !== repository && path.posix.basename(placement) !== repository))
    )
      continue;
    if (typeof window.windowId !== "string") continue;
    return {
      windowId: window.windowId,
      role,
      podPlacement: typeof pod.placement === "string" ? pod.placement : "primary",
      podName: typeof pod.name === "string" ? pod.name : "",
      placement,
      repositoryId:
        window.root.kind === "repository" && typeof window.root.repositoryId === "string"
          ? window.root.repositoryId
          : null,
    };
  }
  return null;
}

/**
 * 一个窗口在用量行里的配置槽（写入方的写法，1.4.12）：角色，产品窗口加 `:` 与仓库在配置里的键，工作树 pod 带
 * `@worktree`。产品窗口没有仓库键为 null。
 */
function usageSlotOf(
  window: Pick<LiveSlotWindow, "role" | "podPlacement" | "repositoryId">,
): string | null {
  const mark = window.podPlacement === "worktree" ? "@worktree" : "";
  if (window.role !== "product") return `${window.role}${mark}`;
  return window.repositoryId === null ? null : `product:${window.repositoryId}${mark}`;
}

/**
 * 配置里每个窗口的标识与它的配置槽（产品窗口没有仓库键时槽为 null）。共用一个槽的窗口行分不出：工作树 pod 里同一个
 * 角色、同一个仓库的窗口，以及主 pod 里同一个仓库的几个产品窗口。
 */
export function configuredUsageSlots(
  config: Readonly<Record<string, unknown>>,
): readonly (readonly [windowId: string, slot: string | null])[] {
  const topology = isRecord(config.topology) ? config.topology : {};
  const pods = listAt(config, "pods");
  return listAt(topology, "windows").flatMap((window) => {
    if (typeof window.windowId !== "string") return [];
    const pod = pods.find((entry) => entry.podId === window.podId);
    const root = isRecord(window.root) ? window.root : {};
    const slot = usageSlotOf({
      role: typeof window.role === "string" ? window.role : "",
      podPlacement: typeof pod?.placement === "string" ? pod.placement : "primary",
      repositoryId:
        root.kind === "repository" && typeof root.repositoryId === "string"
          ? root.repositoryId
          : null,
    });
    return [[window.windowId, slot] as const];
  });
}

function snapshotBindingOf(binding: RoundBinding): LiveSnapshotBinding {
  return {
    bindingId: binding.bindingId,
    handle: binding.handle.value,
    registeredAt: binding.registeredAt,
    carried: {
      permissionMode: binding.launch?.values.sessionPermissionMode ?? null,
      effort: binding.launch?.values.sessionEffort ?? null,
    },
  };
}

/** 这一刻的快照：只读（根以 `durability: "none"` 打开，绑定与认领都是零写入的读法）。 */
async function takeLiveSnapshot(
  runtime: RoundRuntime,
  workspace: string,
  round: LiveRound,
  slots: Readonly<Record<string, string>>,
): Promise<LiveSnapshot> {
  const config = await runtime.archive.readConfigRecord(workspace);
  if (config === null) throw new LiveError("live-config-unreadable");
  const root = await runtime.archive.openRoot(workspace, "$workspace");
  try {
    const bindings = await runtime.readBindings(root, config);
    const windows: Record<string, LiveSnapshotWindow | null> = {};
    for (const [slot, role] of Object.entries(round.slots)) {
      const window = resolveSlotWindow(config, role, slots[slot]);
      if (window === null) {
        windows[slot] = null;
        continue;
      }
      const binding = bindings.find((entry) => entry.windowId === window.windowId);
      windows[slot] = {
        windowId: window.windowId,
        binding: binding === undefined ? null : snapshotBindingOf(binding),
        claimed: await runtime.claimPresent(root, window.windowId),
        configured: runtime.configuredValues(config, window),
      };
    }
    return { windows, boundHandles: bindings.map((binding) => binding.handle.value) };
  } finally {
    await root.close();
  }
}

function snapshotProblem(error: unknown): string {
  return error instanceof LiveError ? error.code : "snapshot-unreadable";
}

// ---- 写标记 ----------------------------------------------------------------------

function parseSlotMapping(round: LiveRound, slots: Readonly<Record<string, string>>): void {
  for (const [slot, value] of Object.entries(slots)) {
    if (round.slots[slot] !== "product" || !SLOT_VALUE_PATTERN.test(value)) {
      throw new LiveError("live-slot-invalid");
    }
  }
  for (const [slot, role] of Object.entries(round.slots)) {
    if (role === "product" && slots[slot] === undefined) throw new LiveError("live-slot-unmapped");
  }
}

/** 这条标记属于哪一轮、产品槽对到哪里；开始、行与结束各自的前提不满足时拒绝。 */
function admitMark(
  markers: readonly LiveMarker[],
  action: LiveMarkAction,
): Readonly<{ round: LiveRound; slots: Readonly<Record<string, string>> }> {
  const begin = markers[0];
  if ("begin" in action) {
    if (begin !== undefined) throw new LiveError("live-run-already-begun");
    const round = liveRoundById(action.begin.round);
    if (round === null) throw new LiveError("live-round-unknown");
    parseSlotMapping(round, action.begin.slots);
    return { round, slots: action.begin.slots };
  }
  if (begin === undefined) throw new LiveError("live-run-not-begun");
  if (markers.at(-1)?.mark === "end") throw new LiveError("live-run-ended");
  const round = liveRoundById(begin.round ?? "");
  if (round === null) throw new LiveError("live-round-unknown");
  if ("row" in action) {
    const rowId = action.row.id;
    if (!round.rows.some((row) => row.id === rowId)) throw new LiveError("live-row-unknown");
    if (markers.some((marker) => marker.row === rowId)) {
      throw new LiveError("live-row-already-marked");
    }
  }
  return { round, slots: begin.slots ?? {} };
}

/**
 * `wf live mark`：追加一条标记，附上这一刻的只读快照。快照读不出时标记照样写下，结果写明原因。只写
 * `.build/live-check/<run>/markers.jsonl`，从不碰工作区。
 */
export async function markLiveRound(request: LiveMarkRequest): Promise<LiveMarkResult> {
  const directory = liveRunDirectory(request.repository, request.run);
  const markers = readLiveMarkers(directory);
  const action = request.action;
  const { round, slots } = admitMark(markers, action);
  const at = new Date(request.now ?? Date.now()).toISOString();
  const runtime = await loadRoundRuntime(request.artifact);
  let snapshot: LiveSnapshot | null = null;
  let problem = "taken";
  try {
    snapshot = await takeLiveSnapshot(runtime, request.workspace, round, slots);
  } catch (error: unknown) {
    problem = snapshotProblem(error);
  }
  let typedDigest: string | null = null;
  let typed: LiveMarkResult["typed"] = "none";
  if ("row" in action && action.row.typed !== undefined) {
    const typedText = readBoundedFile(action.row.typed, TYPED_MAXIMUM_BYTES).toString("utf8");
    typedDigest = runtime.promptDigest(typedText.replace(/\n$/u, ""));
    typed = typedDigest === null ? "no-digest" : "digest-recorded";
  }
  const marker: LiveMarker = {
    kind: "WakeflowLiveMarker",
    schemaVersion: 1,
    mark: "begin" in action ? "begin" : "row" in action ? "row" : "end",
    at,
    ...("begin" in action ? { round: round.id, slots } : {}),
    ...("row" in action ? { row: action.row.id } : {}),
    typedDigest,
    snapshot,
  };
  mkdirSync(directory, { recursive: true });
  appendFileSync(path.join(directory, "markers.jsonl"), `${JSON.stringify(marker)}\n`);
  return {
    kind: "WakeflowLiveMark",
    schemaVersion: 1,
    status: "passed",
    run: request.run,
    mark: marker.mark,
    row: marker.row ?? null,
    at,
    snapshot: problem,
    typed,
  };
}

/** 驱动者的陈述：`attest.json` 里 `{ 行: { 附项: "yes" | "no" | "unseen" } }`；没有文件即没有陈述。 */
export function readLiveAttestations(
  directory: string,
): Readonly<Record<string, Readonly<Record<string, string>>>> {
  const file = path.join(directory, "attest.json");
  if (!existsSync(file)) return {};
  let value: unknown;
  try {
    value = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    throw new LiveError("live-attest-invalid");
  }
  if (!isRecord(value)) throw new LiveError("live-attest-invalid");
  const answers: Record<string, Readonly<Record<string, string>>> = {};
  for (const [row, entries] of Object.entries(value)) {
    if (!isRecord(entries)) throw new LiveError("live-attest-invalid");
    const rowAnswers: Record<string, string> = {};
    for (const [key, answer] of Object.entries(entries)) {
      if (answer !== "yes" && answer !== "no" && answer !== "unseen") {
        throw new LiveError("live-attest-invalid");
      }
      rowAnswers[key] = answer;
    }
    answers[row] = rowAnswers;
  }
  return answers;
}
