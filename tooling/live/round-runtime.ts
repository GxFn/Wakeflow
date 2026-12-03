import path from "node:path";
import { pathToFileURL } from "node:url";
import {
  type ArchiveRuntime,
  loadArchiveRuntime,
  type RuntimeHookRecord,
  type RuntimeRoot,
} from "../metrics/archive-runtime.js";
import { LiveError } from "./contracts.js";

/**
 * Wakeflow Tooling / Live：`wf live mark` 与 `wf live check` 从制品里加载的运行时读法（设计说明第 4 节"运行时"）。
 *
 * 先经 `loadArchiveRuntime` 核对制品与它的清单（同 `wf metrics`），再按同一种做法按路径导入另外几处读法：配置的
 * 领域解析、本宿主的身份画像与传输的资源 profile、绑定清单的零写入读法（`inspectWakeflowWindowHostBindingInventory`，
 * 读两遍比较，不建锁、不恢复暂存）、窗口工作认领的零写入检查、窗口配置的启动取值（与登记进绑定的是同一个渲染器）、
 * 会话事实与清空链（`createWindowSessionFactsBuilder`）、助手的续跑短句记录、prompt 摘要、证据记录的 payload 位置。
 * 整份只读：根都以 `durability: "none"` 打开，从不写；不调用任何 MCP 工具（一次调用就会往工作区写一行用量）。
 *
 * 只认 Claude Code 的制品：Codex 的现场一轮不由本工具判定（设计说明第 5 节）。
 */

/** 运行时绑定里本工具读到的成员。 */
export interface RoundBinding {
  readonly windowId: string;
  readonly bindingId: string;
  readonly handle: Readonly<{ kind: string; value: string }>;
  readonly registeredAt: string;
  readonly launch?: Readonly<{ values: Readonly<Record<string, string | null>> }>;
}

/** 配置的启动取值（运行时渲染器给出的，绑定登记的也是它）里本工具读的三项。 */
export interface RoundConfiguredValues {
  readonly permissionMode: string | null;
  readonly effort: string | null;
  readonly model: string | null;
}

/** 会话事实（运行时 `WindowSessionIndex`）里本工具读的成员。 */
export interface RoundSessionFacts {
  readonly links: Readonly<{ predecessorOf: (sessionId: string) => string | null }>;
  readonly endedBy: (sessionId: string) => string | null;
  readonly movedOnFrom: (sessionId: string, bound: ReadonlySet<string>) => unknown;
}

export interface RoundNudge {
  readonly windowId: string;
  readonly textDigest: string;
  readonly sentAt: string;
}

export interface RoundRuntime {
  readonly archive: ArchiveRuntime;
  /** hook 记录的保留期（毫秒，内核的 `HOST_HOOK_RETENTION_MILLISECONDS`）。 */
  readonly hookRetentionMilliseconds: number;
  readBindings(
    root: RuntimeRoot,
    config: Readonly<Record<string, unknown>>,
  ): Promise<readonly RoundBinding[]>;
  claimPresent(root: RuntimeRoot, windowId: string): Promise<boolean>;
  configuredValues(
    config: Readonly<Record<string, unknown>>,
    window: Readonly<{ role: string; podPlacement: string; podName: string }>,
  ): RoundConfiguredValues;
  sessionFacts(records: readonly RuntimeHookRecord[]): RoundSessionFacts;
  listNudges(root: RuntimeRoot): Promise<readonly RoundNudge[]>;
  promptDigest(text: string): string | null;
  evidencePayloadRoot(evidenceId: string): string;
}

type Module = Readonly<Record<string, unknown>>;

function member<Value>(module: Module, name: string, kind: "function" | "object"): Value {
  const value = module[name];
  if (typeof value !== kind || value === null) {
    throw new LiveError("live-runtime-member-unavailable");
  }
  return value as Value;
}

function recordAt(value: unknown, key: string): Readonly<Record<string, unknown>> | null {
  if (typeof value !== "object" || value === null) return null;
  const found = (value as Readonly<Record<string, unknown>>)[key];
  return typeof found === "object" && found !== null && !Array.isArray(found)
    ? (found as Readonly<Record<string, unknown>>)
    : null;
}

const HOST_ID = "claude-code";
/** 会话事实的会话数上限：与一次读取的 hook 记录上限同数，记录不会多出会话。 */
const FACTS_SESSION_MAXIMUM = 16384;

export async function loadRoundRuntime(artifact: string): Promise<RoundRuntime> {
  const archive = await loadArchiveRuntime(artifact);
  if (archive.candidate.hostId !== HOST_ID) throw new LiveError("live-check-claude-code-only");
  const load = async (relative: string): Promise<Module> =>
    import(pathToFileURL(path.join(artifact, "lib", ...relative.split("/"))).href);
  const [
    configuration,
    hostData,
    authority,
    bindingStore,
    claims,
    launch,
    facts,
    helperFiles,
    promptDigest,
    evidencePaths,
    hookObservations,
  ] = await Promise.all(
    [
      "configuration/wakeflow-config.js",
      "hosts/claude-code/claude-code-host-data.js",
      "workspace/window-runtime/wakeflow-window-host-binding-store-authority.js",
      "workspace/window-runtime/wakeflow-window-host-binding-store.js",
      "governance/delivery/work-claims.js",
      "hosts/claude-code/claude-code-window-launch-instructions.js",
      "application/observation/window-session-facts.js",
      "kernel/helper-observation-file.js",
      "kernel/prompt-digest.js",
      "governance/evidence/managed-evidence-resource-paths.js",
      "kernel/hook-observations.js",
    ].map(load),
  );
  const parseConfig = member<(value: unknown) => unknown>(
    configuration as Module,
    "parseWakeflowConfig",
    "function",
  );
  const host = member<Module>(hostData as Module, "CLAUDE_CODE_HOST_DATA", "object");
  const compile = member<(model: unknown, resources: unknown, identity: unknown) => unknown>(
    authority as Module,
    "compileWakeflowWindowHostBindingStoreAuthority",
    "function",
  );
  const inspectInventory = member<
    (root: RuntimeRoot, authority: unknown) => Promise<{ bindings: readonly RoundBinding[] }>
  >(bindingStore as Module, "inspectWakeflowWindowHostBindingInventory", "function");
  const inspectClaim = member<(root: RuntimeRoot, windowId: string) => Promise<{ status: string }>>(
    claims as Module,
    "inspectWorkClaim",
    "function",
  );
  const renderValues = member<(input: unknown) => Readonly<Record<string, string | null>>>(
    launch as Module,
    "renderClaudeCodeWindowLaunchValues",
    "function",
  );
  const factsBuilder = member<
    (maximum: number) => {
      add(record: RuntimeHookRecord): void;
      build(): RoundSessionFacts;
    }
  >(facts as Module, "createWindowSessionFactsBuilder", "function");
  const nudges = member<(root: RuntimeRoot, hostId: string) => Promise<readonly RoundNudge[]>>(
    helperFiles as Module,
    "listHelperNudgeRecords",
    "function",
  );
  const digest = member<(text: string) => string | null>(
    promptDigest as Module,
    "computePromptDigest",
    "function",
  );
  const recordAddress = member<(id: string) => { payloadRootRef: string }>(
    evidencePaths as Module,
    "managedEvidenceRecordAddress",
    "function",
  );
  const retention = (hookObservations as Module).HOST_HOOK_RETENTION_MILLISECONDS;
  const identityProfile = host.identityProfile;
  const transports = recordAt(host, "transports");
  if (typeof retention !== "number" || transports === null || identityProfile === undefined) {
    throw new LiveError("live-runtime-member-unavailable");
  }
  /** 配置选的传输（缺省是宿主的缺省传输）的资源 profile。 */
  const resourceProfileOf = (config: Readonly<Record<string, unknown>>): unknown => {
    const chosen = recordAt(recordAt(config, "hosts"), HOST_ID)?.windowTransport;
    const key = typeof chosen === "string" ? chosen : host.defaultTransport;
    const profile =
      typeof key === "string" ? recordAt(transports, key)?.resourceProfile : undefined;
    if (profile === undefined) throw new LiveError("live-runtime-member-unavailable");
    return profile;
  };
  const runtime: RoundRuntime = {
    archive,
    hookRetentionMilliseconds: retention,
    readBindings: async (root, config) => {
      const model = parseConfig(config);
      const compiled = compile(model, resourceProfileOf(config), identityProfile);
      return (await inspectInventory(root, compiled)).bindings;
    },
    claimPresent: async (root, windowId) =>
      (await inspectClaim(root, windowId)).status === "claimed",
    configuredValues: (config, window) => {
      // 渲染器只读配置的 `hosts`、窗口的角色与 pod 的位置和名字、profile 的启动模板（tmux 会话名由后两者定）。
      const values = renderValues({
        model: { hosts: recordAt(config, "hosts") ?? {} },
        intent: window,
        profile: resourceProfileOf(config),
      });
      return {
        permissionMode: values.permissionMode ?? null,
        effort: values.effort ?? null,
        model: values.model ?? null,
      };
    },
    sessionFacts: (records) => {
      const builder = factsBuilder(FACTS_SESSION_MAXIMUM);
      for (const record of records) builder.add(record);
      return builder.build();
    },
    listNudges: (root) => nudges(root, HOST_ID),
    promptDigest: (text) => digest(text),
    evidencePayloadRoot: (evidenceId) => recordAddress(evidenceId).payloadRootRef,
  };
  return Object.freeze(runtime);
}
