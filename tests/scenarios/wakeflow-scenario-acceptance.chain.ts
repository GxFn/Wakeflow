import { deepEqual, equal, ok } from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, test } from "node:test";

import type { CallToolResult } from "@modelcontextprotocol/client";
import {
  PREPARE_DELIVERY_CONTRACT,
  REARM_DELIVERY_CONTRACT,
  RECORD_DELIVERY_OUTCOME_CONTRACT,
} from "../../src/capabilities/delivery/contract.js";
import {
  CANCEL_DEMAND_CONTRACT,
  COMPLETE_DEMAND_CONTRACT,
  CONTINUE_DEMAND_CONTRACT,
  CREATE_DEMAND_CONTRACT,
} from "../../src/capabilities/demand/contract.js";
import { WINDOW_BINDING_CONTRACT } from "../../src/capabilities/endpoint/contract.js";
import { RECORD_EVIDENCE_CONTRACT } from "../../src/capabilities/evidence/contract.js";
import { STATUS_CONTRACT, VERIFY_CONTRACT } from "../../src/capabilities/observation/contract.js";
import { POD_CONTRACT } from "../../src/capabilities/pod/contract.js";
import {
  INSPECT_BOARD_CONTRACT,
  PUBLISH_REQUIREMENT_CONTRACT,
} from "../../src/capabilities/requirement/contract.js";
import {
  IMPLEMENTATION_REVIEW_DECISION_CONTRACT,
  IMPORT_TARGET_RESULT_CONTRACT,
  INSPECT_TARGET_RESULT_REVIEW_CONTRACT,
  TEST_REVIEW_DECISION_CONTRACT,
} from "../../src/capabilities/result-review/contract.js";
import { PLAN_TARGET_TASK_CONTRACT } from "../../src/capabilities/tasking/contract.js";
import { MAINTAIN_WORKSPACE_CONTRACT } from "../../src/capabilities/workspace/contract.js";
import { parseWakeflowConfig } from "../../src/configuration/wakeflow-config.js";
import { parseWakeflowDurableIdOfKind } from "../../src/contracts/identity/wakeflow-durable-id.js";
import {
  WAKEFLOW_HOOK_HOST_ARGUMENT,
  WAKEFLOW_HOOK_OBSERVER_MARKER,
} from "../../src/contracts/vocabulary/wakeflow-hook-protocol.js";
import { WAKEFLOW_HOST_IDS } from "../../src/contracts/vocabulary/wakeflow-host-id.js";
import { createClaudeCodeWakeflowMcpServer } from "../../src/entrypoints/claude-code-wakeflow-mcp.js";
import { runWakeflowHookObserver } from "../../src/entrypoints/wakeflow-hook-observer.js";
import { computeSha256Digest } from "../../src/foundation/crypto/sha256.js";
import { RootedDirectory } from "../../src/foundation/filesystem/rooted-directory.js";
import { encodeUtf8 } from "../../src/foundation/text/utf8.js";
import { computeDeliveryPromptDigest } from "../../src/governance/delivery/delivery-envelope.js";
import { DELIVERY_LANDING_SILENCE_MILLISECONDS } from "../../src/governance/delivery/delivery-outcome.js";
import { DELIVERY_REARM_LIMIT } from "../../src/governance/delivery/delivery-rearm.js";
import { DEMAND_REWORK_ESCALATION_THRESHOLD } from "../../src/governance/demand/event-sourcing/demand-event-sourcing-decider.js";
import { DemandEventSourcingRepository } from "../../src/governance/demand/event-sourcing/demand-event-sourcing-repository.js";
import type { TaskPackage } from "../../src/governance/tasking/task-package.js";
import {
  CLAUDE_CODE_DESKTOP_ASSET_REF,
  WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE,
} from "../../src/hosts/claude-code/claude-code-desktop-asset.js";
import { CLAUDE_CODE_HOOK_OBSERVATION } from "../../src/hosts/claude-code/claude-code-hook-observation.js";
import { WAKEFLOW_CLAUDE_CODE_MCP_SERVER_PERMISSION_RULE } from "../../src/hosts/claude-code/claude-code-mcp-permission-rules.js";
import {
  CLAUDE_CODE_STATUSLINE_ASSET_REF,
  CLAUDE_CODE_STATUSLINE_MARKER,
} from "../../src/hosts/claude-code/claude-code-statusline-asset.js";
import {
  CLAUDE_CODE_TMUX_ASSET_REF,
  WAKEFLOW_CLAUDE_CODE_TMUX_PERMISSION_RULE,
} from "../../src/hosts/claude-code/claude-code-tmux-asset.js";
import {
  HOST_HOOK_RETENTION_MILLISECONDS,
  readHostHookObservations,
} from "../../src/kernel/hook-observations.js";
import {
  demandFinalRootRef,
  demandProjectionIndexRef,
  demandProjectionProgressRef,
  hostHookObservationsRootRef,
  hostUsageRecordsRootRef,
  WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
  WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
  WORK_CLAIMS_ROOT_REF,
  workClaimRef,
} from "../../src/kernel/layout.js";
import {
  MAXIMUM_WORK_CLAIM_GENERATION,
  WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
} from "../../src/governance/delivery/work-claims.js";
import { WAKEFLOW_MANAGED_TEXT_MARKER_PREFIX } from "../../src/workspace/managed-integration/wakeflow-managed-text-envelope.js";
import { createMinimalWakeflowFreshConfigSelection } from "../configuration/wakeflow-fresh-config-selection.fixture.js";
import {
  type ConnectedWakeflowMcpTestClient,
  connectWakeflowMcpServerForTest,
} from "../entrypoints/wakeflow-public-mcp-server.fixture.js";
import {
  FIXTURE_LANDING_MARKDOWN,
  FIXTURE_REQUIREMENT_MARKDOWN,
} from "../governance/ledger/requirement-package.fixture.js";
import { createImplementationTargetResultReportContentFixture } from "../governance/result/implementation-target-result-report.fixture.js";
import {
  ESCALATION_OPTIONS,
  implementationReviewJudgmentWire,
} from "../governance/review/controller-implementation-review-decision.fixture.js";
import {
  cleanupScenarioWorkspace,
  createScenarioWorkspace,
  renderScenarioReport,
  SCENARIO_CATALOG,
  type ScenarioOutcome,
  type ScenarioWorkspace,
  scenarioToolText,
} from "./wakeflow-scenario-acceptance.fixture.js";

/**
 * 级别 3（公共工具，场景链：前序场景即前提）。三十二个场景在同一个一次性工作区上顺序运行：初始化 → 健康工作区对账零步 → 重新配置一条声明差异 →
 * 窗口握手 → 窗口替换 → 需求包 → 创建 Demand →
 * 规划任务 → 投递准备与 indeterminate 结局 → 落地证据后 accepted → 四种来源的受管证据 → 结果导入与评审检查 → 回调落地 →
 * 升级、用户回答与带 resumption 的接受 → 实现接受后规划测试合同、投递测试并由 Controller 审查接受 →
 * 完成即归档 → 续接与取消 → pod 创建、握手、一 pod 一 Demand、worktree 投递与结果、两段关闭 →
 * 状态与校验（再建一个 ready 的 worktree pod 与活动 Demand；status 全域、带 demandId 的路由与归档回执、
 * 15 门与 hook 通道故障）→ 活动投影（Demand 变更后的四份文件、手写整轮零写、恢复后重建）→ 评审分支五条
 * → 退出路径（ADR-0024：两种 detach 的前提阻塞、关闭观察 pod、detach-repository、detach-workspace 与
 * detached 终态）。所有调用都
 * 经过公共 MCP 工具，即 Agent 真实使用的入口；宿主效果不在本骨架内，宿主 hook 记录由场景代替宿主写入，
 * worktree 由场景用真实 git 造出。
 */

interface ScenarioContext {
  readonly workspace: ScenarioWorkspace;
  readonly connection: ConnectedWakeflowMcpTestClient;
  readonly driver: ScenarioHostDriver;
  designSurfaceId?: string;
  designWindowId?: string;
  productWindowId?: string;
  repositoryId?: string;
  designPath?: string;
  memberRefs?: readonly string[];
  requirementId?: string;
  requirementStateDigest?: string;
  recordDigest?: string;
  demandId?: string;
  productBinding?: { readonly bindingId: string; readonly bindingDigest: string };
  productHandle?: string;
  targetTaskId?: string;
  taskPackageId?: string;
  delivery?: DeliveryPermit | undefined;
  deliveryAccepted?: boolean;
  targetAccepted?: boolean;
  testWindowId?: string;
  testHandle?: string;
  testTargetTaskId?: string;
  controllerWindowId?: string;
  controllerHandle?: string;
  evidence?: ScenarioEvidence;
  /** card-08 登记的支撑面目录树证据（kind document）：card-07 用它证明种类不一致被拒。 */
  documentEvidence?: ScenarioEvidence;
  callback?: CallbackPermit;
  /** card-09 两条场景共用的观察对象：第二个 ready 的 worktree pod、其活动 Demand 与在飞投递。 */
  observe?: ObservationScenarioState;
  /** 评审分支三条场景共用（open-items D4）：primary pod 上的第三个 Demand 与它的当前投递。 */
  reviewBranch?: ReviewBranchState;
}

/** 评审分支场景的状态：Demand、唯一的实现目标、当前许可与第一代声明摘要（rearm 不重渲染 prompt）。 */
interface ReviewBranchState {
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly taskPackageId: string;
  delivery?: DeliveryPermit | undefined;
  /** 第一代许可的声明摘要：目标会话从 prompt 里读到的就是它。 */
  firstClaimDigest?: string;
  reworkDecisionId?: string;
}

interface ScenarioEvidence {
  readonly evidenceId: string;
  readonly ref: string;
  readonly digest: string;
}

/** 结果导入签发的 wake-controller 回调许可；prompt 由目标 Agent 送进 Controller 窗口。 */
interface CallbackPermit {
  readonly callbackId: string;
  readonly prompt: string;
  readonly generation: number;
  readonly issuedAt: string;
}

interface ImportResult {
  readonly status: string;
  readonly result: {
    readonly targetResultId: string;
    readonly resultDigest: string;
    readonly supersedes?: string;
    readonly delivery: {
      readonly generation: number;
      readonly fence: { readonly claimDigest: string };
    };
  };
  readonly callback: {
    readonly callbackId: string;
    readonly permit: {
      readonly prompt: string;
      readonly promptRef: string;
      readonly promptDigest: string;
      readonly generation: number;
      readonly issuedAt: string;
      readonly hostAction: {
        readonly effect: string;
        readonly windowId: string;
        readonly desktopSessionId: string | null;
      };
    };
  };
  readonly event: { readonly streamRevision: number };
  readonly next: { readonly frontier: string | null };
}

interface ReviewInspection {
  readonly detail: string;
  readonly snapshotDigest: string;
  readonly reviewUnit: {
    readonly status: string;
    readonly workType: string;
    readonly reviewUnitDigest: string;
    readonly taskPackage: {
      readonly detail?: string;
      readonly taskPackageId: string;
      readonly acceptanceAnchors: readonly { readonly anchorId: string }[];
      readonly testStepIds?: readonly string[] | null;
    };
    readonly targetResult: {
      readonly targetResultId: string;
      readonly delivery: { readonly generation: number; readonly evidenceKind: string };
    };
    readonly priorReviewHistory: readonly {
      readonly decision: { readonly targetReviewDecisionId: string; readonly decision: string };
    }[];
    readonly currentDecision: {
      readonly decision: {
        readonly targetReviewDecisionId: string;
        /** 1.4.8：blocked 决定写明在等谁；等使用者时带问题的原文。 */
        readonly waitingOn?: { readonly party: string; readonly question?: string };
      };
    } | null;
    readonly callback: {
      readonly status: string;
      readonly generation: number;
      readonly callbackId: string;
      readonly landedRecordId: string | null;
    };
    readonly targetCompletion: { readonly status: string };
    readonly allowedDecisions: readonly string[];
    readonly supersededResults?: readonly string[];
    readonly resumptionBasis: {
      readonly kind: string;
      readonly escalationEventId?: string;
      readonly answered?: boolean;
    } | null;
    readonly testSteps:
      | readonly {
          readonly stepId: string;
          readonly observed: string | null;
          readonly verdict: string | null;
          readonly failure: { readonly classification: string } | null;
          readonly baseline: {
            readonly attemptOrdinal: number;
            readonly targetTaskId: string;
          } | null;
        }[]
      | null;
    readonly attemptScope: { readonly ordinal: number; readonly stepIds: readonly string[] } | null;
  };
}

interface DecisionResult {
  readonly status: string;
  readonly decision: {
    readonly targetReviewDecisionId: string;
    readonly decision: string;
    readonly callbackLanding: string;
    readonly targetCompletion: string;
  };
  readonly target: {
    readonly phase: string;
    readonly reworkCount?: number;
    readonly attemptCount?: number;
  };
  readonly attached: {
    readonly escalationEventId: string | null;
    readonly productDefectRemediationId?: string | null;
  };
  readonly event: { readonly eventId: string; readonly streamRevision: number };
  readonly next: { readonly frontier: string | null; readonly owner: string };
}

interface DeliveryPermit {
  readonly deliveryId: string;
  readonly claimId: string;
  readonly claimDigest: string;
  readonly prompt: string;
  readonly promptRef: string;
  readonly promptDigest: string;
  readonly issuedAt: string;
  readonly streamRevision: number;
}

interface OutcomeResult {
  readonly status: string;
  readonly outcome: {
    readonly disposition: string;
    readonly evidenceKind: string;
    readonly claimHandling: string;
  };
  readonly target: { readonly phase: string };
  readonly event: { readonly streamRevision: number };
  readonly next: {
    readonly frontier: string | null;
    readonly owner: string | null;
    readonly suggestedTool: string | null;
    readonly blockers: readonly string[];
  };
}

interface PodLaunchIntentView {
  readonly podName: string;
  readonly podPlacement: string;
  readonly execution: {
    readonly kind?: string;
    readonly arguments?: readonly string[];
    readonly tmux?: { readonly sessionName?: string };
  };
}

/** Claude 的会话 id 是 UUID 形：从标签确定性派生，同一标签在两次运行里相同。 */
function uuidShapedHandle(label: string): string {
  const hex = createHash("sha256").update(label).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** 一组 tmux 坐标：桌面会话传输的登记带上它必须被拒（locator-kind-mismatch）。 */
const FOREIGN_TMUX_COORDINATES = Object.freeze({
  socketName: null,
  sessionName: "wakeflow",
  windowId: "@1",
  paneId: "%1",
});

/** 启动参数核对：`--model` 跟着 card-01/reconfigure 写入的偏好。 */
function claudeArguments(execution: Record<string, unknown>, model: string): readonly string[] {
  const args = execution.arguments;
  if (!Array.isArray(args))
    throw new Error(`claude execution lacks arguments: ${JSON.stringify(execution)}`);
  const index = args.indexOf("--model");
  equal(index >= 0, true, JSON.stringify(execution));
  equal(args[index + 1], model);
  return args.map(String);
}

/**
 * 链只在一个组合上跑（open-items D13）：Claude Code 宿主、桌面会话传输（ADR-0025）、产品仓库嵌套在工作区根
 * 下面。Codex 与 tmux 两个组合在 1.4.2 的验证瘦身里删掉了，脚本里按宿主、按传输分叉的路也一并删掉；那两个
 * 组合的宿主适配由各自切片的测试守着，不再有端到端的链。宿主相关的取值集中在这一个对象里。
 */
const SCENARIO_HOST_DRIVER = Object.freeze({
  /** 组合的名字：出现在测试名与报告表的表头里。 */
  driverId: "claude-code-desktop",
  hostId: "claude-code",
  /** 制品的 hook launcher 交给观察器的那一份宿主 profile（主题 C 批 K2）。 */
  hookObservation: CLAUDE_CODE_HOOK_OBSERVATION,
  instructionFile: "CLAUDE.md",
  handleKind: "claude-session",
  createServer: () => createClaudeCodeWakeflowMcpServer("1.0.0-scenario"),
  handle: uuidShapedHandle,
  /** fresh-initialize 选择里的 `hosts`：桌面会话传输在这里选出。 */
  freshHosts: { "claude-code": { windowTransport: "desktop" } },
  /** reconfigure 换掉整个 hosts 段：传输选择必须随偏好一起写回，否则就是一次传输切换（K2 才支持）。 */
  launchPreference: (model: string): Record<string, unknown> => ({
    "claude-code": { launch: { modelByRole: { default: model } }, windowTransport: "desktop" },
  }),
  assertLaunchExecution: (execution: Record<string, unknown>, model: string): void => {
    assertDesktopLaunchExecution(execution);
    claudeArguments(execution, model);
  },
  /** pod 窗口的启动意图：worktree 落位上的桌面启动意图，没有 tmux 会话。 */
  assertPodLaunch: (launchIntent: PodLaunchIntentView): void => {
    equal(launchIntent.podPlacement, "worktree");
    equal(launchIntent.execution.tmux, undefined, "a desktop pod window has no tmux session");
    assertDesktopLaunchExecution(launchIntent.execution as Record<string, unknown>);
  },
  /**
   * 退役时交回的关闭证据：桌面 `list_sessions` 的会话行（open-items X17：关闭前在侧栏、空闲；归档后该行带
   * `archived`）。
   */
  closure: (handle: string): Record<string, unknown> => {
    const row = { sessionId: handle, desktopSessionId: `local_${handle}`, status: "idle" };
    return {
      preClose: { kind: "desktop-sessions", sessions: [{ ...row, archived: false }] },
      closeResult: { status: "closed" },
      postClose: { kind: "desktop-sessions", sessions: [{ ...row, archived: true }] },
    };
  },
});

type ScenarioHostDriver = typeof SCENARIO_HOST_DRIVER;

/** 桌面启动意图的形状（ADR-0025 D3/D4）：执行种类、宿主分配的会话 id、侧栏标题与 cwd，参数里没有 tmux 专属项。 */
function assertDesktopLaunchExecution(execution: Record<string, unknown>): void {
  const text = JSON.stringify(execution);
  equal(execution.kind, "claude-code-desktop", text);
  equal(execution.sessionIdPolicy, "host-assigned", text);
  equal(execution.tmux, undefined, text);
  const desktop = execution.desktop as { readonly title?: unknown; readonly cwd?: unknown };
  equal(typeof desktop?.title, "string", text);
  equal(typeof desktop?.cwd, "string", text);
  const args = Array.isArray(execution.arguments) ? execution.arguments.map(String) : [];
  equal(args.includes("--session-id"), false, text);
  equal(args.includes("--worktree"), false, text);
}

/** 登记观察里的定位子：桌面会话 id（`local_` + 句柄）。 */
function locatorObservation(handle: string): Record<string, unknown> {
  return { desktop: { sessionId: `local_${handle}` } };
}

async function call(
  context: ScenarioContext,
  name: string,
  args: Readonly<Record<string, unknown>>,
): Promise<CallToolResult> {
  const result = await context.connection.client.callTool({
    name,
    arguments: args,
  });
  if (result.isError === true) {
    const text = scenarioToolText(result);
    // 输入校验失败时带上脱敏后的请求，定位到底是哪个字段；路径一律换成占位符。
    const detail = text.includes("input is invalid")
      ? ` request=${JSON.stringify(args).split(context.workspace.fixtureRoot).join("<workspace>").slice(0, 1200)}`
      : "";
    throw new Error(`${name} failed: ${text}${detail}`);
  }
  return result;
}

function assertNoPrivatePath(context: ScenarioContext, result: CallToolResult): void {
  equal(
    JSON.stringify(result.structuredContent).includes(context.workspace.fixtureRoot),
    false,
    "public result leaked the disposable workspace path",
  );
}

/** 场景的 fresh 选择：Ledger 账本根、产品仓库嵌套在工作区根下面、`hosts` 选出桌面会话传输。 */
function scenarioFreshSelection(context: ScenarioContext) {
  const selection = createMinimalWakeflowFreshConfigSelection();
  (selection.storage as Record<string, unknown>).ledgerRoot = "Ledger";
  const repositorySelection = selection.topology.repositories[0] as
    | Record<string, unknown>
    | undefined;
  if (repositorySelection === undefined)
    throw new Error("fresh selection lacks the product repository");
  repositorySelection.path = context.workspace.productPlacement;
  (selection as Record<string, unknown>).hosts = structuredClone(context.driver.freshHosts);
  return selection;
}

/**
 * 初始化发布的宿主资产面（ADR-0025 D6）：桌面助手的字节在私有资产目录、它的允许规则在程序根设置里；tmux 助手
 * 与它的规则都不在；桌面会话传输没有状态栏，状态栏资产与本地设置条目都不出现。
 */
function assertPublishedHostSurface(context: ScenarioContext): string {
  const root = context.workspace.workspacePath;
  ok(existsSync(path.join(root, CLAUDE_CODE_DESKTOP_ASSET_REF)), "desktop helper asset missing");
  equal(
    existsSync(path.join(root, CLAUDE_CODE_TMUX_ASSET_REF)),
    false,
    "the tmux helper was published",
  );
  const rules = allowRulesOf(path.join(root, CLAUDE_SETTINGS_REF));
  ok(
    rules.includes(WAKEFLOW_CLAUDE_CODE_DESKTOP_PERMISSION_RULE),
    `desktop helper rule missing: ${rules.join(",")}`,
  );
  equal(
    rules.includes(WAKEFLOW_CLAUDE_CODE_TMUX_PERMISSION_RULE),
    false,
    `tmux helper rule: ${rules.join(",")}`,
  );
  const localSettings = path.join(root, CLAUDE_LOCAL_SETTINGS_REF);
  equal(
    existsSync(localSettings) && statusLineIsWakeflows(localSettings),
    false,
    "the desktop transport wrote a Wakeflow statusLine",
  );
  equal(
    existsSync(path.join(root, CLAUDE_CODE_STATUSLINE_ASSET_REF)),
    false,
    "the desktop transport published the status-line asset",
  );
  return `helper=${path.posix.basename(CLAUDE_CODE_DESKTOP_ASSET_REF)}, no statusline`;
}

async function scenarioFreshInitialize(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  const selection = scenarioFreshSelection(context);
  const before = readdirSync(root).sort();
  const preview = await call(context, MAINTAIN_WORKSPACE_CONTRACT.name, {
    root,
    action: "fresh-initialize",
    mode: "preview",
    request: { selection },
  });
  assertNoPrivatePath(context, preview);
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly planDigest: string | null;
    readonly launchIntents: readonly unknown[];
    readonly next: { readonly frontier: string | null };
  };
  equal(previewed.status, "ready");
  equal(previewed.next.frontier, "workspace-maintenance-apply");
  equal(readdirSync(root).sort().join(","), before.join(","), "preview wrote");
  const applied = await call(context, MAINTAIN_WORKSPACE_CONTRACT.name, {
    root,
    action: "fresh-initialize",
    mode: "apply",
    request: { selection },
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const result = applied.structuredContent as { readonly status: string };
  equal(result.status, "completed");
  equal(existsSync(path.join(root, "wakeflow.config.json")), true);
  equal(existsSync(path.join(root, ".wakeflow-active")), true);

  const config = parseWakeflowConfig(
    JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")),
  );
  const design = config.topology.supportSurfaces.find((surface) => surface.capability === "design");
  const designWindow = config.topology.windows.find((w) => w.role === "design");
  const productWindow = config.topology.windows.find((w) => w.role === "product");
  const testWindow = config.topology.windows.find((w) => w.role === "test");
  const controllerWindow = config.topology.windows.find((w) => w.role === "controller");
  const repository = config.topology.repositories[0];
  if (
    !design ||
    !designWindow ||
    !productWindow ||
    !testWindow ||
    !controllerWindow ||
    !repository
  ) {
    throw new Error("fresh config lacks the expected topology");
  }
  context.designSurfaceId = design.surfaceId;
  context.designWindowId = designWindow.windowId;
  context.productWindowId = productWindow.windowId;
  context.testWindowId = testWindow.windowId;
  context.controllerWindowId = controllerWindow.windowId;
  context.repositoryId = repository.repositoryId;
  context.designPath = path.join(root, design.path);
  equal(
    (config.hosts as Record<string, { readonly windowTransport?: string } | undefined>)[
      "claude-code"
    ]?.windowTransport,
    "desktop",
    "fresh config carries the selected window transport",
  );
  const surface = assertPublishedHostSurface(context);
  return `status=${result.status}; launchIntents=${previewed.launchIntents.length}; config+active present; ${surface}`;
}

interface MaintenancePreviewResult {
  readonly status: string;
  readonly blockerCodes: readonly string[];
  readonly planDigest: string | null;
  /** 共享步带 `stepKind`；宿主步（`boundary: host-capability`）带 `operationKind`。 */
  readonly plan: {
    readonly steps: readonly {
      readonly boundary?: string;
      readonly stepKind?: string;
      readonly operationKind?: string;
    }[];
  } | null;
  readonly launchIntents: readonly unknown[];
}

interface MaintenanceMutationResult {
  readonly status: string;
  readonly operationId: string | null;
  readonly stepReceipts: readonly unknown[];
  readonly next: {
    readonly frontier: string | null;
    readonly owner: string;
    readonly suggestedTool: string | null;
    readonly blockers: readonly string[];
  };
}

/** 维护工具的一次公共调用；root 永远是本场景的一次性工作区。 */
async function maintain(
  context: ScenarioContext,
  request: Readonly<Record<string, unknown>>,
): Promise<CallToolResult> {
  return await call(context, MAINTAIN_WORKSPACE_CONTRACT.name, {
    root: context.workspace.workspacePath,
    ...request,
  });
}

/** 计划里的写步骤种类，按计划顺序；preview 零步时为空数组。 */
function planStepKinds(previewed: MaintenancePreviewResult): readonly string[] {
  return (previewed.plan?.steps ?? []).map((step) => step.stepKind ?? "<host-step>");
}

/**
 * 工作区整树字节快照：相对路径到字节。判定"preview 零写"与"apply 只改声明差异"都靠它，
 * 因此不能只看目录项。排除的只有三类：Git 自身；维护协议记录自己这一次执行的地方
 * （事务日志与维护闸）——那是执行机制的痕迹，每次 apply 都会变，与"改了哪些声明"无关；以及公共 MCP 入口
 * 给每次调用（只读与 preview 也算）追加一行的本机用量记录（ADR-0034）——那是调用本身的痕迹，没有任何
 * 代码读它来做判断。`.wakeflow-local` 的其余部分（窗口绑定、工作声明、hook 记录、pod 回执、活动投影）都
 * 留在快照里：它们是运行时状态，一次 preview 动了它们同样是写。
 */
const WORKSPACE_SNAPSHOT_SKIPPED_PREFIXES: readonly string[] = Object.freeze([
  ".git",
  ".wakeflow-local/runtime/maintenance",
  ...WAKEFLOW_HOST_IDS.map((hostId) => hostUsageRecordsRootRef(hostId)),
]);

function snapshotWorkspaceBytes(
  root: string,
  skipPrefixes: readonly string[],
): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  const skipped = (relative: string): boolean =>
    skipPrefixes.some((prefix) => relative === prefix || relative.startsWith(`${prefix}/`));
  const walk = (directory: string, prefix: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;
      if (skipped(relative)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(absolute, relative);
      else if (entry.isFile()) files.set(relative, readFileSync(absolute));
    }
  };
  walk(root, "");
  return files;
}

function workspaceBytes(root: string): Map<string, Buffer> {
  return snapshotWorkspaceBytes(root, WORKSPACE_SNAPSHOT_SKIPPED_PREFIXES);
}

/** 两次快照之间字节不同、新增或消失的相对路径，排序后返回。 */
function changedWorkspacePaths(
  before: ReadonlyMap<string, Buffer>,
  after: ReadonlyMap<string, Buffer>,
): readonly string[] {
  const changed = new Set<string>();
  for (const [relative, bytes] of before) {
    const now = after.get(relative);
    if (now === undefined || !now.equals(bytes)) changed.add(relative);
  }
  for (const relative of after.keys()) if (!before.has(relative)) changed.add(relative);
  return [...changed].sort();
}

function readConfigDocument(root: string): Record<string, unknown> {
  return JSON.parse(readFileSync(path.join(root, "wakeflow.config.json"), "utf8")) as Record<
    string,
    unknown
  >;
}

function cloneConfigDocument(document: Record<string, unknown>): Record<string, unknown> {
  return JSON.parse(JSON.stringify(document)) as Record<string, unknown>;
}

function configSection(document: Record<string, unknown>, key: string): string {
  return JSON.stringify(document[key]);
}

/**
 * card-01/reconcile-noop（能力卡 1.4）：刚初始化完成的工作区是健康的，对账因此既无步骤也无写入。
 * apply 走的是同一条 preview→planDigest 通道，回执为 `no-op`，不开事务、不留操作标识。
 */
async function scenarioReconcileNoop(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const before = workspaceBytes(root);
  const preview = await maintain(context, { action: "reconcile", mode: "preview", request: {} });
  assertNoPrivatePath(context, preview);
  const previewed = preview.structuredContent as MaintenancePreviewResult;
  equal(previewed.status, "ready");
  deepEqual([...previewed.blockerCodes], []);
  deepEqual([...planStepKinds(previewed)], []);
  equal(previewed.launchIntents.length, 0);
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "reconcile preview wrote");
  const applied = await maintain(context, {
    action: "reconcile",
    mode: "apply",
    request: {},
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const mutation = applied.structuredContent as MaintenanceMutationResult;
  equal(mutation.status, "no-op");
  equal(mutation.operationId, null);
  deepEqual([...mutation.stepReceipts], []);
  deepEqual(
    { ...mutation.next },
    { frontier: null, owner: "none", suggestedTool: null, blockers: [] },
  );
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "reconcile apply wrote");
  return "preview=ready, 0 steps, zero-write; apply=no-op, 0 receipts, operationId=null, zero-write";
}

/**
 * card-01/reconfigure（能力卡 1.3）：改一条声明差异（`program.description`）并加一条宿主启动偏好
 * （`hosts.claude-code.launch.modelByRole.default`），preview 零写且只报描述差异带出的两步，apply 只改这两处；
 * `storage.ledgerRoot` 与 `pods[]` 的差异被拒。hosts 不是布局（§13.116 D1），偏好随后进入启动意图。
 */
const SCENARIO_LAUNCH_MODEL = "scenario-launch-model";

async function scenarioReconfigure(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const current = readConfigDocument(root);
  const rejections = await assertReconfigureRejections(context, current);
  const described = cloneConfigDocument(current);
  (described.program as Record<string, unknown>).description = "Scenario acceptance description";
  described.hosts = context.driver.launchPreference(SCENARIO_LAUNCH_MODEL);
  const before = workspaceBytes(root);
  const preview = await maintain(context, {
    action: "reconfigure",
    mode: "preview",
    request: { desiredConfig: described },
  });
  assertNoPrivatePath(context, preview);
  const previewed = preview.structuredContent as MaintenancePreviewResult;
  equal(previewed.status, "ready");
  deepEqual([...previewed.blockerCodes], []);
  const kinds = planStepKinds(previewed);
  deepEqual([...kinds], ["recompose-program-instruction", "publish-config"]);
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "reconfigure preview wrote");
  const applied = await maintain(context, {
    action: "reconfigure",
    mode: "apply",
    request: { desiredConfig: described },
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const mutation = applied.structuredContent as MaintenanceMutationResult;
  equal(mutation.status, "completed");
  equal(mutation.stepReceipts.length, kinds.length);
  const changed = changedWorkspacePaths(before, workspaceBytes(root));
  // 计划声明的两处写入，外加每次变更后统一刷新的两份活动投影（派生物，不在计划里）。
  const declared: readonly string[] = [context.driver.instructionFile, "wakeflow.config.json"];
  const refreshed: readonly string[] = [
    WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF,
    WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF,
  ];
  deepEqual([...changed], [...declared, ...refreshed].sort());
  const after = readConfigDocument(root);
  equal((after.program as Record<string, unknown>).description, "Scenario acceptance description");
  for (const section of ["topology", "storage", "pods", "presentation", "governance"]) {
    equal(configSection(after, section), configSection(current, section), `${section} changed`);
  }
  equal(configSection(after, "hosts"), configSection(described, "hosts"), "hosts not applied");
  return `ledgerRoot+pods refused(${rejections}); preview=ready, ${kinds.join("+")}, zero-write; apply=completed, declared writes ${declared.join("+")} plus the refreshed active projection; hosts.codex model preference applied`;
}

/** reconfigure 的两条不可变规则：ledgerRoot 初始化后不可改，pods[] 只由 wakeflow_pod 改。 */
async function assertReconfigureRejections(
  context: ScenarioContext,
  current: Record<string, unknown>,
): Promise<string> {
  const movedLedger = cloneConfigDocument(current);
  (movedLedger.storage as Record<string, unknown>).ledgerRoot = "Ledger-moved";
  const ledger = await maintain(context, {
    action: "reconfigure",
    mode: "preview",
    request: { desiredConfig: movedLedger },
  });
  assertNoPrivatePath(context, ledger);
  const ledgerPreview = ledger.structuredContent as MaintenancePreviewResult;
  equal(ledgerPreview.status, "blocked");
  equal(ledgerPreview.planDigest, null);
  equal(ledgerPreview.plan, null);
  deepEqual([...ledgerPreview.blockerCodes], ["reconfigure-layout-change-unsupported"]);
  const renamedPod = cloneConfigDocument(current);
  const pods = renamedPod.pods as Record<string, unknown>[];
  const primary = pods[0];
  if (primary === undefined) throw new Error("current config lacks the primary pod");
  primary.name = "renamed";
  const pod = await maintain(context, {
    action: "reconfigure",
    mode: "preview",
    request: { desiredConfig: renamedPod },
  });
  assertNoPrivatePath(context, pod);
  const podPreview = pod.structuredContent as MaintenancePreviewResult;
  equal(podPreview.status, "blocked");
  equal(podPreview.planDigest, null);
  deepEqual([...podPreview.blockerCodes], ["reconfigure-pods-change-unsupported"]);
  return `${ledgerPreview.blockerCodes.join(",")}|${podPreview.blockerCodes.join(",")}`;
}

interface BindingMutation {
  readonly kind: string;
  readonly disposition: string;
  readonly binding: { readonly bindingId: string; readonly bindingDigest: string } | null;
  readonly next: { readonly frontier: string | null };
}

/**
 * 代宿主触发一次 hook：喂宿主形状的 payload 给观察入口（§13.97 D9），工作区由入口按声明拓扑自己定位。
 * 场景因此端到端证明宿主的事件与字段映射，而不是绕开入口直接调内核写入器。
 */
async function observeHostHook(
  context: ScenarioContext,
  event: "SessionStart" | "UserPromptSubmit" | "Stop" | "SessionEnd",
  payload: { readonly sessionId: string; readonly cwd: string; readonly prompt?: string },
): Promise<void> {
  const outcome = await runWakeflowHookObserver({
    profile: context.driver.hookObservation,
    argv: [WAKEFLOW_HOOK_OBSERVER_MARKER, WAKEFLOW_HOOK_HOST_ARGUMENT, context.driver.hostId],
    env: {},
    stdin: JSON.stringify({
      session_id: payload.sessionId,
      cwd: payload.cwd,
      transcript_path: null,
      hook_event_name: event,
      ...(payload.prompt === undefined ? {} : { prompt: payload.prompt }),
    }),
  });
  equal(outcome.code, null, `the hook observer refused ${event}`);
  // D2：定位只认声明拓扑，所以场景工作区恰好被写中一次，临时目录里别的工作区不受牵连。
  deepEqual(
    outcome.written.map((record) => record.workspaceRoot),
    [context.workspace.workspacePath],
    `the hook observer wrote outside the scenario workspace for ${event}`,
  );
}

/** Agent 在宿主里启动窗口后，宿主 hook 会留下 session-start 记录；这里代替宿主触发这一条。会话在窗口根启动。 */
async function recordSessionStart(context: ScenarioContext, sessionId: string, windowId: string) {
  const cwd = await windowPlacementPath(context, windowId);
  await observeHostHook(context, "SessionStart", { sessionId, cwd });
}

/** 一次预期被拒的绑定调用：返回错误文本，断言它带着给定的稳定码。 */
async function expectBindingRefusal(
  context: ScenarioContext,
  args: Readonly<Record<string, unknown>>,
  code: string,
): Promise<string> {
  const refused = await context.connection.client.callTool({
    name: WINDOW_BINDING_CONTRACT.name,
    arguments: args,
  });
  equal(refused.isError, true, `${String(args.operation)} must be refused with ${code}`);
  const text = scenarioToolText(refused);
  equal(text.includes(code), true, text);
  return code;
}

/**
 * 桌面传输的定位子二选一（ADR-0025 D3）：带 tmux 坐标报 locator-kind-mismatch，缺桌面会话 id 报
 * desktop-session-required；两次拒绝都零写，随后的正常登记照旧。
 */
async function assertDesktopLocatorRefusals(
  context: ScenarioContext,
  windowId: string,
  observation: Readonly<Record<string, unknown>>,
): Promise<string> {
  const root = context.workspace.workspacePath;
  const before = workspaceBytes(root);
  const { desktop: _desktop, ...withoutLocator } = observation;
  const mismatch = await expectBindingRefusal(
    context,
    {
      root,
      operation: "register",
      windowId,
      observation: { ...withoutLocator, tmux: FOREIGN_TMUX_COORDINATES },
    },
    "locator-kind-mismatch",
  );
  const missing = await expectBindingRefusal(
    context,
    { root, operation: "register", windowId, observation: withoutLocator },
    "desktop-session-required",
  );
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "a refused register wrote");
  return `${mismatch}+${missing}`;
}

async function scenarioWindowHandshake(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.productWindowId)
    throw new Error("scenario ordering: fresh-initialize must run first");
  const inspected = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "inspect",
    windowId: context.productWindowId,
  });
  assertNoPrivatePath(context, inspected);
  const inspection = inspected.structuredContent as {
    readonly binding: { readonly status: string };
    readonly launchIntent: {
      readonly intentDigest: string;
      readonly root: { readonly configuredPlacement: string };
      readonly execution: {
        readonly kind: string;
        readonly tool: string;
        readonly model: string | null;
      };
    };
    readonly next: { readonly frontier: string | null };
  };
  equal(inspection.binding.status, "unregistered");
  // 1.4.13 J1（H54）：没有认领、没有落地的投递，经 MCP 的结果里没有落地之后的计数（数不出不是零）。
  equal("sinceLanding" in (inspected.structuredContent as object), false);
  // card-01/reconfigure 写入的宿主启动偏好进入产品窗口的启动意图（§13.116 D1）；执行参数按宿主核对。
  context.driver.assertLaunchExecution(
    inspection.launchIntent.execution as unknown as Record<string, unknown>,
    SCENARIO_LAUNCH_MODEL,
  );
  equal(inspection.next.frontier, "window-registration");
  const handle = { kind: context.driver.handleKind, value: context.driver.handle("scenario-1") };
  await recordSessionStart(context, handle.value, context.productWindowId);
  const observation = {
    handle,
    launchIntentDigest: inspection.launchIntent.intentDigest,
    observedAt: new Date().toISOString(),
    ...locatorObservation(handle.value),
  };
  const refusals = `; refused=${await assertDesktopLocatorRefusals(context, context.productWindowId, observation)}`;
  const registered = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "register",
    windowId: context.productWindowId,
    observation,
  });
  assertNoPrivatePath(context, registered);
  const mutation = registered.structuredContent as BindingMutation;
  equal(mutation.disposition, "registered");
  equal(
    JSON.stringify(registered.structuredContent).includes(handle.value),
    false,
    "raw handle leaked",
  );
  if (mutation.binding === null) throw new Error("registered binding missing");
  const replayed = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "register",
    windowId: context.productWindowId,
    observation,
  });
  const replay = replayed.structuredContent as BindingMutation;
  equal(replay.disposition, "replayed");
  equal(replay.binding?.bindingId, mutation.binding.bindingId);
  const projection = readFileSync(
    path.join(
      root,
      `.wakeflow-local/runtime/hosts/${context.driver.hostId}/projections/window-runtime`,
      `${context.productWindowId}.json`,
    ),
    "utf8",
  );
  equal(projection.includes('"status": "registered"'), true);
  equal(projection.includes(handle.value), false, "projection leaked the raw handle");
  context.productBinding = mutation.binding;
  return `inspect=${inspection.binding.status}; register=${mutation.disposition}; replay=${replay.disposition}; next=${mutation.next.frontier}${refusals}`;
}

async function scenarioWindowReplace(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.productWindowId || !context.productBinding) {
    throw new Error("scenario ordering: window-handshake must run first");
  }
  const inspected = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "inspect",
    windowId: context.productWindowId,
  });
  const inspection = inspected.structuredContent as {
    readonly launchIntent: {
      readonly intentDigest: string;
      readonly root: { readonly configuredPlacement: string };
    };
  };
  const handle = { kind: context.driver.handleKind, value: context.driver.handle("scenario-2") };
  await recordSessionStart(context, handle.value, context.productWindowId);
  const stale = await context.connection.client.callTool({
    name: WINDOW_BINDING_CONTRACT.name,
    arguments: {
      root,
      operation: "replace",
      windowId: context.productWindowId,
      observation: {
        handle,
        launchIntentDigest: inspection.launchIntent.intentDigest,
        observedAt: new Date().toISOString(),
        ...locatorObservation(handle.value),
      },
      expectedBindingId: context.productBinding.bindingId,
      expectedBindingDigest: `sha256:${"0".repeat(64)}`,
    },
  });
  equal(stale.isError, true, "stale binding expectation must be rejected");
  equal(scenarioToolText(stale).includes("binding-drift"), true, scenarioToolText(stale));
  const replaced = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "replace",
    windowId: context.productWindowId,
    observation: {
      handle,
      launchIntentDigest: inspection.launchIntent.intentDigest,
      observedAt: new Date().toISOString(),
      ...locatorObservation(handle.value),
    },
    expectedBindingId: context.productBinding.bindingId,
    expectedBindingDigest: context.productBinding.bindingDigest,
  });
  assertNoPrivatePath(context, replaced);
  const mutation = replaced.structuredContent as BindingMutation;
  equal(mutation.disposition, "replaced");
  if (mutation.binding === null) throw new Error("replaced binding missing");
  equal(
    mutation.binding.bindingId === context.productBinding.bindingId,
    false,
    "binding generation did not change",
  );
  const bindingFile = readFileSync(
    path.join(
      root,
      `.wakeflow-local/runtime/hosts/${context.driver.hostId}/identity/window-bindings`,
      `${context.productWindowId}.json`,
    ),
    "utf8",
  );
  equal(bindingFile.includes(handle.value), true);
  equal(bindingFile.includes("scenario-1"), false, "old generation still on disk");
  const replacedText = JSON.stringify(replaced.structuredContent);
  equal(replacedText.includes(handle.value), false, "replace result leaked the raw handle");
  equal(replacedText.includes("scenario-1"), false, "replace result leaked the old handle");
  const replacedProjection = readFileSync(
    path.join(
      root,
      `.wakeflow-local/runtime/hosts/${context.driver.hostId}/projections/window-runtime`,
      `${context.productWindowId}.json`,
    ),
    "utf8",
  );
  equal(replacedProjection.includes(handle.value), false, "projection leaked the raw handle");
  equal(replacedProjection.includes("scenario-1"), false, "projection kept the old generation");
  context.productBinding = mutation.binding;
  context.productHandle = handle.value;
  // 桌面会话发消息即续、没有可换的 pane：relocate 被拒 relocate-not-applicable（ADR-0025 D3），绑定不变。
  const relocate = await expectBindingRefusal(
    context,
    {
      root,
      operation: "relocate",
      windowId: context.productWindowId,
      observation: {
        handle,
        launchIntentDigest: inspection.launchIntent.intentDigest,
        observedAt: new Date().toISOString(),
        ...locatorObservation(handle.value),
      },
      expectedBindingId: mutation.binding.bindingId,
      expectedBindingDigest: mutation.binding.bindingDigest,
    },
    "relocate-not-applicable",
  );
  return `stale-cas=rejected; replace=${mutation.disposition}; generation changed; relocate=${relocate}`;
}

interface PublicationPreview {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly requirementId: string | null;
  readonly summary: { readonly sections: readonly { readonly anchor: string }[] } | null;
  readonly next: { readonly frontier: string | null };
}

async function scenarioRequirementPackage(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.designSurfaceId || !context.designWindowId || !context.designPath) {
    throw new Error("scenario ordering: fresh-initialize must run first");
  }
  mkdirSync(path.join(context.designPath, "drafts"), { recursive: true });
  writeFileSync(
    path.join(context.designPath, "drafts", "requirement.md"),
    FIXTURE_REQUIREMENT_MARKDOWN,
    { mode: 0o644 },
  );
  writeFileSync(path.join(context.designPath, "drafts", "landing.md"), FIXTURE_LANDING_MARKDOWN, {
    mode: 0o644,
  });
  const packageInput = {
    designSurfaceId: context.designSurfaceId,
    title: "Scenario acceptance requirement",
    demandType: "requirement",
    priority: "P1",
    originWindowId: context.designWindowId,
    testingDecision: {
      mode: "real-environment",
      summary: "Controller validates focused checks, then a test window runs the test contract.",
    },
    requirementPath: "drafts/requirement.md",
    landingPath: "drafts/landing.md",
  };
  const blocked = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput,
  });
  assertNoPrivatePath(context, blocked);
  const blockedPreview = blocked.structuredContent as PublicationPreview;
  equal(blockedPreview.status, "blocked");
  equal(blockedPreview.blockers.includes("user-confirmation-missing"), true);
  equal(blockedPreview.next.frontier, "requirement-confirmation");
  equal((blockedPreview.summary?.sections.length ?? 0) > 0, true, "preview summary is empty");
  const confirmed = { ...packageInput, confirmation: { confirmedAt: new Date().toISOString() } };
  const before = workspaceBytes(root);
  const ready = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "preview",
    action: "publish",
    package: confirmed,
  });
  const readyPreview = ready.structuredContent as PublicationPreview;
  equal(readyPreview.status, "ready");
  if (readyPreview.planDigest === null) throw new Error("ready preview lacks a plan digest");
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "preview wrote");
  const applied = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "apply",
    action: "publish",
    package: confirmed,
    planDigest: readyPreview.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const mutation = applied.structuredContent as {
    readonly disposition: string;
    readonly package: {
      readonly requirementId: string;
      readonly status: string;
      readonly stateDigest: string;
    };
    readonly next: { readonly frontier: string | null; readonly suggestedTool: string | null };
  };
  equal(mutation.disposition, "published");
  equal(mutation.package.status, "pending");
  equal(mutation.next.frontier, "requirement-claim");
  const board = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root,
    view: "list",
  });
  assertNoPrivatePath(context, board);
  const list = board.structuredContent as {
    readonly counts: { readonly pending: number };
    readonly packages: readonly { readonly requirementId: string; readonly status: string }[];
  };
  equal(list.counts.pending, 1);
  equal(list.packages[0]?.requirementId, mutation.package.requirementId);
  equal(
    existsSync(
      path.join(root, "Ledger", "requirements", mutation.package.requirementId, "record.json"),
    ),
    true,
  );
  context.requirementId = mutation.package.requirementId;
  context.requirementStateDigest = mutation.package.stateDigest;
  return `preview=blocked:${blockedPreview.blockers.length}; ready; apply=${mutation.disposition}; board pending=${list.counts.pending}`;
}

async function scenarioCreateDemand(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.requirementId)
    throw new Error("scenario ordering: requirement-package must run first");
  const demandRequest = {
    root,
    requirementId: context.requirementId,
    demand: {
      title: "Scenario acceptance demand",
      goal: "Implement the confirmed requirement through the new TS chain.",
      completionDefinition: "The confirmed implementation and focused checks are accepted.",
    },
  };
  const demandPreview = await call(context, CREATE_DEMAND_CONTRACT.name, {
    ...demandRequest,
    mode: "preview",
  });
  const demandPlan = demandPreview.structuredContent as {
    readonly status: string;
    readonly planDigest: string;
    readonly demandId: string;
  };
  equal(demandPlan.status, "ready");
  const demandApplied = await call(context, CREATE_DEMAND_CONTRACT.name, {
    ...demandRequest,
    mode: "apply",
    planDigest: demandPlan.planDigest,
  });
  assertNoPrivatePath(context, demandApplied);
  const demand = demandApplied.structuredContent as {
    readonly publication: {
      readonly demandId: string;
      readonly claim: { readonly requirementId: string; readonly stateRevision: number };
    };
  };
  context.demandId = demand.publication.demandId;
  equal(demand.publication.claim.requirementId, context.requirementId);
  equal(demand.publication.claim.stateRevision, 2);
  const board = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root,
    view: "package",
    requirementId: context.requirementId,
  });
  const view = board.structuredContent as {
    readonly package: {
      readonly status: string;
      readonly recordDigest: string;
      readonly claim: { readonly demandId: string } | null;
    };
    readonly record: { readonly sections: readonly { readonly anchor: string }[] };
  };
  equal(view.package.status, "claimed");
  equal(view.package.claim?.demandId, context.demandId);
  context.recordDigest = view.package.recordDigest;
  context.memberRefs = [
    `requirements/${context.requirementId}/requirement.md`,
    `requirements/${context.requirementId}/landing.md`,
  ];
  const route = await routeFrontiers(context);
  equal(route.disposition, "work-available");
  equal(route.kinds.includes("implementation-task-planning"), true);
  return `claim=claimed rev2; route=${route.disposition}:${route.kinds.join("+")}`;
}

async function routeFrontiers(context: ScenarioContext) {
  const routeCall = await call(context, STATUS_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
  });
  assertNoPrivatePath(context, routeCall);
  const route = routeCall.structuredContent as {
    readonly route: {
      readonly disposition: string;
      readonly frontiers: readonly { readonly kind: string }[];
    };
  };
  return {
    disposition: route.route.disposition,
    kinds: route.route.frontiers.map((frontier) => frontier.kind),
  };
}

async function scenarioPlanImplementationTask(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (
    !context.demandId ||
    !context.memberRefs ||
    !context.repositoryId ||
    !context.productWindowId ||
    !context.recordDigest
  ) {
    throw new Error("scenario ordering: create-demand must run first");
  }
  const demandRoot = path.join(root, ".wakeflow-active", "current");
  const request = {
    root,
    demandId: context.demandId,
    idempotencyKey: "scenario-plan-1",
    expectedStreamRevision: 1,
    taskPackage: {
      assignment: {
        repositoryId: context.repositoryId,
        windowId: context.productWindowId,
      },
      workType: "implementation",
      objective: "实现场景验收需求的最小切片",
      confirmedContext: ["Demand 权威已发布", "本轮只规划任务，不执行投递"],
      selectedAuthorityMemberRefs: [...context.memberRefs],
      boundaries: {
        inScope: ["按需求设计实现最小切片"],
        outOfScope: ["投递与宿主效果"],
        forbidden: ["直接调用宿主发送能力"],
      },
      completionExpectations: ["聚焦检查通过", "结果按合同回报"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "scenario-slice",
          claim: "最小切片满足需求设计",
          probe: "运行聚焦检查",
          expected: "检查通过且无越界改动",
          requirementRef: {
            recordDigest: context.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: null,
      sectionAnchors: ["goal"],
    },
  };
  const invented = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      ...request,
      idempotencyKey: "scenario-plan-invented",
      taskPackage: {
        ...request.taskPackage,
        acceptanceAnchors: [
          {
            ...request.taskPackage.acceptanceAnchors[0],
            requirementRef: {
              ...request.taskPackage.acceptanceAnchors[0]?.requirementRef,
              itemId: "ac-9",
            },
          },
        ],
      },
    },
  });
  equal(invented.isError, true, "an invented acceptance anchor must be rejected");
  equal(
    scenarioToolText(invented).includes("anchor-item-unknown"),
    true,
    scenarioToolText(invented),
  );
  const committed = await call(context, PLAN_TARGET_TASK_CONTRACT.name, request);
  assertNoPrivatePath(context, committed);
  const result = committed.structuredContent as {
    readonly status: string;
    readonly targetTask: {
      readonly phase: string;
      readonly targetTaskId: string;
      readonly taskPackageId: string;
    };
    readonly next: { readonly frontier: string | null; readonly suggestedTool: string | null };
  };
  equal(result.status, "committed");
  equal(result.targetTask.phase, "planned");
  equal(result.next.frontier, "implementation-delivery-planning");
  // 同仓库第二个包必须声明 replacement：旧目标进入 superseded，后续投递、评审与完成只针对新目标。
  const replacementRequest = {
    ...request,
    idempotencyKey: "scenario-plan-replacement",
    expectedStreamRevision: 2,
    taskPackage: {
      ...request.taskPackage,
      objective: "改按更小的切片实现场景验收需求",
      lineage: { kind: "replacement", replacesTargetTaskId: result.targetTask.targetTaskId },
    },
  };
  const replaced = await call(context, PLAN_TARGET_TASK_CONTRACT.name, replacementRequest);
  assertNoPrivatePath(context, replaced);
  const replacement = replaced.structuredContent as typeof result & {
    readonly targetTask: { readonly lineage: { readonly replacesTargetTaskId?: string } | null };
  };
  equal(replacement.status, "committed");
  equal(replacement.targetTask.phase, "planned");
  equal(replacement.targetTask.lineage?.replacesTargetTaskId, result.targetTask.targetTaskId);
  context.targetTaskId = replacement.targetTask.targetTaskId;
  context.taskPackageId = replacement.targetTask.taskPackageId;
  const afterCommit = readdirSync(demandRoot, { recursive: true }).length;
  const replayed = await call(context, PLAN_TARGET_TASK_CONTRACT.name, replacementRequest);
  const replay = replayed.structuredContent as { readonly status: string };
  equal(replay.status, "idempotent");
  equal(readdirSync(demandRoot, { recursive: true }).length, afterCommit, "replay wrote");
  const route = await routeFrontiers(context);
  // 包只锚 ac-1（需求有两条）：投递规划之后列着规划缺口（1.4.12 批 N1）；`next` 仍是投递规划。
  deepEqual(route.kinds, ["implementation-delivery-planning", "implementation-task-planning"]);
  return `invented-anchor=rejected; append=${result.status}; replacement=${replacement.status}; replay=${replay.status}; next=${replacement.next.suggestedTool}`;
}

interface RouteInspection {
  readonly route: null | {
    readonly lifecycle: string;
    readonly disposition: string;
    readonly frontiers: readonly { readonly kind: string }[];
    readonly blockers: readonly { readonly kind: string; readonly waitingOn?: string }[];
    readonly observedEventStream: { readonly streamRevision: number };
  };
  readonly archive: null | { readonly outcome: string; readonly archiveRef: string };
  readonly next: {
    readonly frontier: string | null;
    readonly suggestedTool: string | null;
    readonly owner: string;
  };
}

async function inspectRoute(context: ScenarioContext): Promise<RouteInspection> {
  const call_ = await call(context, STATUS_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
  });
  assertNoPrivatePath(context, call_);
  return call_.structuredContent as RouteInspection;
}

async function boardPackageStatus(context: ScenarioContext): Promise<string> {
  const board = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root: context.workspace.workspacePath,
    view: "package",
    requirementId: context.requirementId,
  });
  return (board.structuredContent as { readonly package: { readonly status: string } }).package
    .status;
}

async function currentStreamRevision(context: ScenarioContext): Promise<number> {
  const route = await inspectRoute(context);
  const revision = route.route?.observedEventStream.streamRevision;
  if (revision === undefined) throw new Error("expected an active route with a stream revision");
  return revision;
}

/** 准备投递的请求：Controller 撰写的目标、重点与边界由 Wakeflow 渲染进 prompt 骨架。 */
function prepareDeliveryRequest(
  context: ScenarioContext,
  idempotencyKey: string,
  expectedStreamRevision: number,
  targetTaskId = context.targetTaskId,
): Readonly<Record<string, unknown>> {
  if (!context.demandId || !targetTaskId) {
    throw new Error("scenario ordering: plan-implementation-task must run first");
  }
  return {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    targetTaskId,
    authored: {
      goal: "按任务包完成本轮工作，只动分配给你的范围。",
      focus: ["先读任务包与需求锚点", "验证通过后再回写结果"],
      boundary: "不触碰其他仓库；不自行提交。",
    },
    language: "en",
  };
}

/** Controller 一次调用准备投递：取得声明、追加信封、拿到许可；宿主发送不在这里。 */
async function prepareDelivery(
  context: ScenarioContext,
  idempotencyKey: string,
  expectedStreamRevision: number,
  targetTaskId = context.targetTaskId,
): Promise<{ readonly status: string; readonly permit: DeliveryPermit }> {
  const prepared = await call(
    context,
    PREPARE_DELIVERY_CONTRACT.name,
    prepareDeliveryRequest(context, idempotencyKey, expectedStreamRevision, targetTaskId),
  );
  assertNoPrivatePath(context, prepared);
  const body = prepared.structuredContent as {
    readonly status: string;
    readonly delivery: { readonly deliveryId: string };
    readonly permit: {
      readonly prompt: string;
      readonly promptRef: string;
      readonly promptDigest: string;
      readonly hostAction: { readonly effect: string };
      readonly fence: {
        readonly claimId: string;
        readonly claimDigest: string;
        readonly streamRevision: number;
      };
      readonly issuedAt: string;
    };
  };
  equal(body.permit.hostAction.effect, "send-prompt-to-window");
  return {
    status: body.status,
    permit: {
      deliveryId: body.delivery.deliveryId,
      claimId: body.permit.fence.claimId,
      claimDigest: body.permit.fence.claimDigest,
      prompt: body.permit.prompt,
      promptRef: body.permit.promptRef,
      promptDigest: body.permit.promptDigest,
      issuedAt: body.permit.issuedAt,
      streamRevision: body.permit.fence.streamRevision,
    },
  };
}

/**
 * 宿主 hook 在某个窗口的会话里留下一条记录；这里代替宿主触发它。`user-prompt-submit` 证明 prompt 落地
 * （投递或回调），`stop` 证明目标会话在结果之后结束了本轮（accept 的完成证据，§13.87 D2）。
 */
async function recordSessionEvent(
  context: ScenarioContext,
  windowId: string | undefined,
  handle: string | undefined,
  event: "user-prompt-submit" | "stop",
  prompt: string | null = null,
  cwd?: string,
): Promise<void> {
  if (!windowId || !handle) {
    throw new Error("scenario ordering: the window handshake must run first");
  }
  // D2 d：session-start 之后的事件只写进已持有该句柄绑定的工作区，所以窗口必须先握手。
  // worktree pod 的产品窗口在宿主自选的检出里运行，调用方按实际检出路径给 cwd。
  await observeHostHook(context, event === "stop" ? "Stop" : "UserPromptSubmit", {
    sessionId: handle,
    cwd: cwd ?? (await windowPlacementPath(context, windowId)),
    ...(prompt === null ? {} : { prompt }),
  });
}

/** 窗口按配置声明的根：宿主会话的 cwd 在没有 worktree 检出时就是它。 */
async function windowPlacementPath(context: ScenarioContext, windowId: string): Promise<string> {
  const inspected = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root: context.workspace.workspacePath,
    operation: "inspect",
    windowId,
  });
  const placement = (
    inspected.structuredContent as {
      readonly launchIntent: { readonly root: { readonly configuredPlacement: string } };
    }
  ).launchIntent.root.configuredPlacement;
  return path.resolve(context.workspace.workspacePath, placement);
}

/** 目标窗口收到 prompt 后，宿主 hook 会留下 user-prompt-submit 记录。 */
async function landPrompt(
  context: ScenarioContext,
  prompt: string,
  windowId = context.productWindowId,
  handle = context.productHandle,
): Promise<void> {
  await recordSessionEvent(context, windowId, handle, "user-prompt-submit", prompt);
}

/** Agent 记录一次发送尝试；处置由 Wakeflow 按证据派生，而不是由 Agent 宣称。 */
async function recordOutcome(
  context: ScenarioContext,
  permit: DeliveryPermit,
  idempotencyKey: string,
  attempt: { readonly status: "sent" | "failed-before-send" } = { status: "sent" },
): Promise<OutcomeResult> {
  if (!context.demandId) throw new Error("scenario ordering: create-demand must run first");
  const recorded = await call(context, RECORD_DELIVERY_OUTCOME_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision: await currentStreamRevision(context),
    deliveryId: permit.deliveryId,
    claimDigest: permit.claimDigest,
    attempt,
    // 发送前就失败的尝试没有回读可言；发出的尝试等待目标会话的记录。
    readback: { status: attempt.status === "sent" ? "pending" : "unavailable" },
    observedAt: new Date(Math.max(Date.now(), Date.parse(permit.issuedAt) + 1)).toISOString(),
  });
  assertNoPrivatePath(context, recorded);
  return recorded.structuredContent as OutcomeResult;
}

interface RearmResult {
  readonly status: string;
  readonly rearm: {
    readonly kind: string;
    readonly previousGeneration: number;
    readonly generation: number;
  };
  readonly delivery: { readonly deliveryId: string; readonly generation: number };
  readonly permit: {
    readonly prompt: string;
    readonly promptRef: string;
    readonly promptDigest: string;
    readonly issuedAt: string;
    readonly fence: {
      readonly claimId: string;
      readonly claimDigest: string;
      readonly streamRevision: number;
    } | null;
  };
  readonly event: { readonly streamRevision: number };
  readonly next: { readonly frontier: string | null };
}

/** 目标模式的 rearm：同信封同 prompt，换一个声明与围栏，代际加一；宿主发送仍不在这里。 */
async function rearmDelivery(
  context: ScenarioContext,
  deliveryId: string,
  idempotencyKey: string,
  expectedStreamRevision: number,
): Promise<RearmResult> {
  const rearmed = await call(context, REARM_DELIVERY_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    deliveryId,
  });
  assertNoPrivatePath(context, rearmed);
  return rearmed.structuredContent as RearmResult;
}

async function scenarioDeliveryChain(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.productWindowId)
    throw new Error("scenario ordering: window-handshake must run first");
  const before = await inspectRoute(context);
  equal(before.route?.frontiers[0]?.kind, "implementation-delivery-planning");
  const expectedStreamRevision = await currentStreamRevision(context);
  const prepared = await prepareDelivery(context, "scenario-prepare-1", expectedStreamRevision);
  equal(prepared.status, "committed");
  equal(prepared.permit.prompt.includes(context.workspace.fixtureRoot), false);
  equal(prepared.permit.prompt.includes(prepared.permit.deliveryId), true);
  equal(prepared.permit.prompt.includes(prepared.permit.claimDigest), true);
  // X15（1.4 第 3 段）：投递 prompt 随 Demand 归档，任何传输下都不带 Controller 的桌面会话。
  equal(
    prepared.permit.prompt.includes("controller desktop session"),
    false,
    "an archived prompt carries no desktop session",
  );
  // K6：许可 prompt 由 Wakeflow 落在 Demand 根下，助手按 promptRef 读取并核对 promptDigest，Agent 不再重打。
  equal(
    prepared.permit.promptRef,
    `.wakeflow-active/current/${context.demandId}/artifacts/permits/delivery/${prepared.permit.deliveryId}.txt`,
  );
  equal(
    readFileSync(path.join(root, ...prepared.permit.promptRef.split("/")), "utf8"),
    prepared.permit.prompt,
  );
  equal(prepared.permit.promptDigest, computeDeliveryPromptDigest(prepared.permit.prompt));
  equal(existsSync(path.join(root, ...workClaimRef(context.productWindowId).split("/"))), true);
  const afterPrepare = await inspectRoute(context);
  equal(afterPrepare.route?.frontiers[0]?.kind, "implementation-host-effect-execution");
  const replayed = await prepareDelivery(context, "scenario-prepare-1", expectedStreamRevision);
  equal(replayed.status, "idempotent");
  equal(replayed.permit.deliveryId, prepared.permit.deliveryId);
  equal(replayed.permit.claimDigest, prepared.permit.claimDigest);

  // 发送已发出但目标会话还没有留下记录：结局是 indeterminate，声明保留，等待证据。
  const indeterminate = await recordOutcome(context, prepared.permit, "scenario-outcome-1");
  equal(indeterminate.status, "recorded");
  equal(indeterminate.outcome.disposition, "indeterminate");
  equal(indeterminate.outcome.claimHandling, "retain");
  equal(indeterminate.target.phase, "host-effect-indeterminate");
  equal(indeterminate.next.blockers.includes("landing-evidence-missing"), true);
  equal(existsSync(path.join(root, ...workClaimRef(context.productWindowId).split("/"))), true);
  context.delivery = prepared.permit;
  context.deliveryAccepted = false;
  return `prepare=${prepared.status}; replay=${replayed.status}; outcome=${indeterminate.outcome.disposition}; claim=${indeterminate.outcome.claimHandling}`;
}

async function scenarioAmbiguousResolution(context: ScenarioContext): Promise<string> {
  if (!context.delivery) throw new Error("scenario ordering: delivery-chain must run first");
  await landPrompt(context, context.delivery.prompt);
  const accepted = await recordOutcome(context, context.delivery, "scenario-outcome-2");
  equal(accepted.status, "recorded");
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.outcome.evidenceKind, "hook-record");
  equal(accepted.outcome.claimHandling, "retain");
  equal(accepted.target.phase, "host-effect-accepted");
  // 主 Demand 的包只锚 ac-1：规划缺口列在结果导入之后，目标还开着时不被选中，next 照旧是导入（1.4.12 批 N1）。
  equal(accepted.next.frontier, "implementation-target-result-import");
  const route = await inspectRoute(context);
  equal(route.route?.frontiers[0]?.kind, "implementation-target-result-import");
  equal(route.route?.frontiers[1]?.kind, "implementation-task-planning");
  context.deliveryAccepted = true;
  return `outcome=${accepted.outcome.disposition}; evidence=${accepted.outcome.evidenceKind}; route=${route.route?.frontiers[0]?.kind}`;
}

/** 卡 5 与卡 8 依赖卡 7 已把实现目标推到 accepted；顺序错误直接报告，不重走链路。 */
function requireAcceptedImplementation(context: ScenarioContext): void {
  if (context.targetAccepted !== true) {
    throw new Error("scenario ordering: escalate-and-resume must run first");
  }
}

/** 窗口握手：Agent 启动窗口留下 session-start 记录后登记私有绑定（卡 2 的同一条链）。 */
async function registerWindow(
  context: ScenarioContext,
  windowId: string,
  handleValue: string,
): Promise<void> {
  const root = context.workspace.workspacePath;
  const inspected = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "inspect",
    windowId,
  });
  const inspection = inspected.structuredContent as {
    readonly launchIntent: {
      readonly intentDigest: string;
      readonly root: { readonly configuredPlacement: string };
    };
  };
  const handle = { kind: context.driver.handleKind, value: handleValue };
  await recordSessionStart(context, handle.value, windowId);
  const registered = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "register",
    windowId,
    observation: {
      handle,
      launchIntentDigest: inspection.launchIntent.intentDigest,
      observedAt: new Date().toISOString(),
      ...locatorObservation(handleValue),
    },
  });
  equal((registered.structuredContent as BindingMutation).disposition, "registered");
}

async function registerTestWindow(context: ScenarioContext): Promise<void> {
  if (!context.testWindowId) throw new Error("scenario ordering: fresh-initialize must run first");
  const handle = context.driver.handle("scenario-test");
  await registerWindow(context, context.testWindowId, handle);
  context.testHandle = handle;
}

/** Controller 窗口的握手：回调许可指向它，落地记录也在它的会话里。 */
async function registerControllerWindow(context: ScenarioContext): Promise<void> {
  if (!context.controllerWindowId) {
    throw new Error("scenario ordering: fresh-initialize must run first");
  }
  const handle = context.driver.handle("scenario-controller");
  await registerWindow(context, context.controllerWindowId, handle);
  context.controllerHandle = handle;
}

interface EvidenceRecording {
  readonly disposition: string;
  readonly evidenceId: string;
  readonly planDigest: string;
  readonly plan: {
    readonly kind: string;
    readonly recorded: boolean;
    readonly contentReview: { readonly disposition: string; readonly opaqueFileCount: number };
  };
}

/** 经公共工具 preview 再 apply 一份受管证据；preview 阻塞是断言失败而不是分支。 */
async function recordEvidenceSelection(
  context: ScenarioContext,
  selection: Readonly<Record<string, unknown>>,
): Promise<EvidenceRecording> {
  const root = context.workspace.workspacePath;
  if (!context.demandId) throw new Error("scenario ordering: create-demand must run first");
  const preview = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
    selection,
  });
  assertNoPrivatePath(context, preview);
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
    readonly plan: EvidenceRecording["plan"] | null;
  };
  if (previewed.planDigest === null || previewed.plan === null) {
    throw new Error(`evidence preview is not ready: ${previewed.blockers.join(",")}`);
  }
  const applied = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    selection,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const mutation = applied.structuredContent as {
    readonly disposition: string;
    readonly publication: { readonly evidenceId: string } | null;
  };
  if (mutation.publication === null) throw new Error("evidence apply returned no publication");
  return {
    disposition: mutation.disposition,
    evidenceId: mutation.publication.evidenceId,
    planDigest: previewed.planDigest,
    plan: previewed.plan,
  };
}

/** 只 preview，返回阻塞项；用于断言内容审阅拒绝。 */
async function previewEvidenceBlockers(
  context: ScenarioContext,
  selection: Readonly<Record<string, unknown>>,
): Promise<readonly string[]> {
  const preview = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root: context.workspace.workspacePath,
    mode: "preview",
    demandId: context.demandId,
    selection,
  });
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
  };
  equal(previewed.status, "blocked");
  return previewed.blockers;
}

const EVIDENCE_FILE_PATH = "artifacts/review/verification.txt";
const EVIDENCE_FILE_CONTENT = "verification passed\n";

function productFileSelection(context: ScenarioContext) {
  return {
    kind: "test-output",
    source: {
      kind: "managed-path",
      root: { kind: "repository", repositoryId: context.repositoryId },
      path: EVIDENCE_FILE_PATH,
      resourceType: "file",
    },
    contentReview: "reject",
  };
}

/** 报告引用的证据必须先成为本 Demand 的受管证据记录（§13.87 D3）；这里从产品仓库登记一份。 */
async function recordEvidence(context: ScenarioContext): Promise<ScenarioEvidence> {
  if (!context.demandId || !context.repositoryId) {
    throw new Error("scenario ordering: create-demand must run first");
  }
  const filePath = path.join(context.workspace.productPath, ...EVIDENCE_FILE_PATH.split("/"));
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, EVIDENCE_FILE_CONTENT);
  const recording = await recordEvidenceSelection(context, productFileSelection(context));
  return {
    evidenceId: recording.evidenceId,
    ref: `artifacts/managed-evidence/${recording.evidenceId}/payload/content`,
    digest: computeSha256Digest(encodeUtf8(EVIDENCE_FILE_CONTENT)),
  };
}

/** MCP 结果是线上的 JSON：Demand 标识在这里解析一次，再交给只收带品牌标识的路径构造器（L22）。 */
function scenarioDemandRootRef(demandId: string): string {
  return demandFinalRootRef(parseWakeflowDurableIdOfKind(demandId, "demand"));
}

async function loadTaskPackage(
  context: ScenarioContext,
  taskPackageId: string,
): Promise<TaskPackage> {
  if (!context.demandId) throw new Error("scenario ordering: create-demand must run first");
  const demandRoot = await RootedDirectory.open(
    path.join(
      context.workspace.workspacePath,
      ...scenarioDemandRootRef(context.demandId).split("/"),
    ),
  );
  try {
    const planned = await new DemandEventSourcingRepository(demandRoot).findTargetTaskPlannedEvent(
      parseWakeflowDurableIdOfKind(taskPackageId, "task-package"),
    );
    if (planned === null) throw new Error("planned task package missing");
    return planned.event.data.taskPackage;
  } finally {
    await demandRoot.close();
  }
}

function importRequest(
  context: ScenarioContext,
  permit: DeliveryPermit,
  idempotencyKey: string,
  expectedStreamRevision: number,
  content: unknown,
): Readonly<Record<string, unknown>> {
  return {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    deliveryId: permit.deliveryId,
    claimDigest: permit.claimDigest,
    report: { workType: "implementation", content },
  };
}

async function inspectReview(
  context: ScenarioContext,
  targetTaskId: string,
  detail?: "full" | "summary",
): Promise<ReviewInspection> {
  const inspected = await call(context, INSPECT_TARGET_RESULT_REVIEW_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    targetTaskId,
    ...(detail === undefined ? {} : { detail }),
  });
  assertNoPrivatePath(context, inspected);
  const inspectedText = JSON.stringify(inspected.structuredContent);
  for (const handle of [context.productHandle, context.testHandle, context.controllerHandle]) {
    if (handle !== undefined)
      equal(inspectedText.includes(handle), false, "review inspection leaked a raw handle");
  }
  return inspected.structuredContent as ReviewInspection;
}

/** 实现评审决定请求：判断字段来自夹具，基线来自刚读取的检查投影。 */
function implementationDecisionRequest(
  context: ScenarioContext,
  inspection: ReviewInspection,
  decision: "accept" | "rework" | "blocked" | "escalate",
  idempotencyKey: string,
  expectedStreamRevision: number,
): Readonly<Record<string, unknown>> {
  return {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    targetResultId: inspection.reviewUnit.targetResult.targetResultId,
    reviewUnitDigest: inspection.reviewUnit.reviewUnitDigest,
    ...implementationReviewJudgmentWire(decision),
  };
}

/**
 * 卡 8：受管证据的四种来源、内容审阅与同内容幂等。产品仓库文件成为 card-07 引用的证据；
 * 支撑面目录树、产品会话的 hook 记录、https 链接与提交引用各成一份记录，结果不含句柄与路径。
 */
async function scenarioRecordEvidence(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (
    !context.demandId ||
    !context.repositoryId ||
    !context.designSurfaceId ||
    !context.designPath ||
    !context.productHandle
  ) {
    throw new Error("scenario ordering: ambiguous-resolution must run first");
  }
  const file = await recordEvidence(context);
  context.evidence = file;
  const replay = await recordEvidenceSelection(context, productFileSelection(context));
  equal(replay.disposition, "already-recorded");
  equal(replay.evidenceId, file.evidenceId);
  equal(replay.plan.recorded, true);

  mkdirSync(path.join(context.designPath, "reviews"), { recursive: true });
  writeFileSync(path.join(context.designPath, "reviews", "notes.md"), "design reviewed\n");
  writeFileSync(
    path.join(context.designPath, "reviews", "shot.bin"),
    Uint8Array.from([0x00, 0xff, 0x01, 0x02]),
  );
  const treeSelection = (contentReview: string) => ({
    kind: "document",
    source: {
      kind: "managed-path",
      root: { kind: "support-surface", surfaceId: context.designSurfaceId },
      path: "reviews",
      resourceType: "tree",
    },
    contentReview,
  });
  const opaqueBlockers = await previewEvidenceBlockers(context, treeSelection("reject"));
  equal(opaqueBlockers.includes("opaque-content:shot.bin"), true);
  const tree = await recordEvidenceSelection(context, treeSelection("controller-confirmed"));
  equal(tree.disposition, "recorded");
  equal(tree.plan.contentReview.disposition, "controller-confirmed");
  equal(tree.plan.contentReview.opaqueFileCount, 1);
  context.documentEvidence = {
    evidenceId: tree.evidenceId,
    ref: `artifacts/managed-evidence/${tree.evidenceId}/payload/notes.md`,
    digest: computeSha256Digest(encodeUtf8("design reviewed\n")),
  };

  writeFileSync(
    path.join(context.workspace.productPath, "artifacts", "review", "secret.txt"),
    "token = abcdefghijklmnop\n",
  );
  const credentialBlockers = await previewEvidenceBlockers(context, {
    ...productFileSelection(context),
    source: { ...productFileSelection(context).source, path: "artifacts/review/secret.txt" },
    contentReview: "controller-confirmed",
  });
  equal(credentialBlockers.includes("privacy:credential-assignment:content:1"), true);

  const workspaceRoot = await RootedDirectory.open(root);
  let recordId: string;
  try {
    const records = await readHostHookObservations(workspaceRoot, context.driver.hostId, {
      sessionId: context.productHandle,
      event: "user-prompt-submit",
    });
    const record = records.records[0];
    if (record === undefined) throw new Error("expected a product session prompt record");
    recordId = record.recordId;
  } finally {
    await workspaceRoot.close();
  }
  const observation = await recordEvidenceSelection(context, {
    kind: "hook-observation",
    source: { kind: "observation", hostId: context.driver.hostId, recordId },
    contentReview: "reject",
  });
  equal(observation.disposition, "recorded");
  equal(observation.plan.kind, "hook-observation");
  equal(
    JSON.stringify(observation).includes(context.productHandle),
    false,
    "hook-observation evidence leaked the raw handle",
  );
  const link = await recordEvidenceSelection(context, {
    kind: "link",
    source: { kind: "link", url: "https://example.com/ci/runs/42" },
    contentReview: "reject",
  });
  // 提交证据由 Wakeflow 只读地核实（ADR-0028）：产品仓库是真实仓库，所以先有一个真实的提交；仓库里
  // 没有的提交号在 preview 被拦下。
  gitInProduct(context, "commit", "--quiet", "--allow-empty", "-m", "evidence baseline");
  const commitOid = gitInProduct(context, "rev-parse", "HEAD").trim();
  const unknownCommit = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
    selection: {
      kind: "commit",
      source: { kind: "commit", repositoryId: context.repositoryId, commitOid: "c".repeat(40) },
      contentReview: "reject",
    },
  });
  deepEqual(
    (unknownCommit.structuredContent as { readonly blockers: readonly string[] }).blockers,
    [`commit-unknown:${"c".repeat(40)}`],
  );
  // 一次调用即记下（ADR-0029 决定 2）：真实的提交经公共工具不带 planDigest 直接 apply。
  const commitApplied = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    selection: {
      kind: "commit",
      source: { kind: "commit", repositoryId: context.repositoryId, commitOid },
      contentReview: "reject",
    },
  });
  assertNoPrivatePath(context, commitApplied);
  const commit = commitApplied.structuredContent as {
    readonly kind: string;
    readonly disposition: string;
  };
  equal(commit.kind, "WakeflowRecordEvidenceMutation");
  equal(commit.disposition, "recorded");
  const recovered = await call(context, RECORD_EVIDENCE_CONTRACT.name, {
    root,
    mode: "recover",
    demandId: context.demandId,
  });
  const recovery = recovered.structuredContent as { readonly disposition: string };
  equal(recovery.disposition, "healthy");
  return `file=${file.evidenceId.slice(0, 17)}…; replay=${replay.disposition}; opaque-reject=blocked; tree=${tree.disposition}(confirmed); credential=blocked; observation=${observation.disposition}; link=${link.disposition}; commit=${commit.disposition}; recover=${recovery.disposition}`;
}

/**
 * 卡 7：导入只接受同 Demand 受管证据里能复验摘要的定位符，拒绝泄露隐私的报告文本；导入落账即释放
 * 声明并签发回调许可，重放幂等；完成证据到达前 accept 不在允许集合内，也会被记录工具拒绝。
 */
async function scenarioImportAndReview(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (
    !context.demandId ||
    !context.targetTaskId ||
    !context.taskPackageId ||
    !context.productWindowId ||
    !context.delivery ||
    context.deliveryAccepted !== true
  ) {
    throw new Error("scenario ordering: ambiguous-resolution must run first");
  }
  await registerControllerWindow(context);
  const evidence = context.evidence ?? (await recordEvidence(context));
  context.evidence = evidence;
  const taskPackage = await loadTaskPackage(context, context.taskPackageId);
  const content = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
  const permit = context.delivery;
  const revision = await currentStreamRevision(context);

  const wrongDigest = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: importRequest(
      context,
      permit,
      "scenario-import-wrong-digest",
      revision,
      createImplementationTargetResultReportContentFixture(taskPackage, {
        ref: evidence.ref,
        digest: `sha256:${"f".repeat(64)}`,
      }),
    ),
  });
  equal(wrongDigest.isError, true, "a locator whose digest does not match must be rejected");
  equal(scenarioToolText(wrongDigest).includes("evidence-digest-mismatch"), true);
  equal(
    scenarioToolText(wrongDigest).includes("$request.report.content.evidenceLocators[0]"),
    true,
  );
  const leaking = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: importRequest(context, permit, "scenario-import-credential", revision, {
      ...content,
      // 假凭证在运行时拼出，源码里不留凭证形态的字面量。
      summary: `${content.summary} 详见 API_KEY=${"synthetic".repeat(3)}`,
    }),
  });
  equal(leaking.isError, true, "a report carrying a credential must be rejected");
  equal(scenarioToolText(leaking).includes("privacy:credential-assignment"), true);
  if (context.documentEvidence !== undefined) {
    // 定位符种类必须等于记录种类（切片 8 D5）：把 document 记录当 test-output 引用被拒。
    const mismatched = await context.connection.client.callTool({
      name: IMPORT_TARGET_RESULT_CONTRACT.name,
      arguments: importRequest(context, permit, "scenario-import-kind-mismatch", revision, {
        ...content,
        evidenceLocators: [
          ...content.evidenceLocators,
          {
            kind: "test-output",
            ref: context.documentEvidence.ref,
            digest: context.documentEvidence.digest,
          },
        ],
      }),
    });
    equal(
      mismatched.isError,
      true,
      "a locator whose kind differs from the record must be rejected",
    );
    equal(scenarioToolText(mismatched).includes("evidence-kind-mismatch"), true);
  }
  equal(
    existsSync(path.join(root, ...workClaimRef(context.productWindowId).split("/"))),
    true,
    "a rejected import must not release the claim",
  );

  const imported = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(context, permit, "scenario-import-1", revision, content),
  );
  assertNoPrivatePath(context, imported);
  const importResult = imported.structuredContent as ImportResult;
  equal(importResult.status, "committed");
  equal(importResult.callback.permit.hostAction.effect, "send-prompt-to-window");
  equal(importResult.callback.permit.hostAction.windowId, context.controllerWindowId);
  equal(importResult.callback.permit.generation, 1);
  equal(
    importResult.callback.permit.promptRef,
    `.wakeflow-active/current/${context.demandId}/artifacts/permits/callback/${importResult.callback.callbackId}.txt`,
  );
  equal(
    readFileSync(path.join(root, ...importResult.callback.permit.promptRef.split("/")), "utf8"),
    importResult.callback.permit.prompt,
  );
  equal(
    importResult.callback.permit.promptDigest,
    computeDeliveryPromptDigest(importResult.callback.permit.prompt),
  );
  equal(
    importResult.callback.permit.prompt.includes(INSPECT_TARGET_RESULT_REVIEW_CONTRACT.name),
    true,
    "the callback prompt must point the Controller at the review inspection tool",
  );
  equal(importResult.callback.permit.prompt.includes(context.workspace.fixtureRoot), false);
  equal(importResult.next.frontier, "implementation-result-review");
  equal(existsSync(path.join(root, ...workClaimRef(context.productWindowId).split("/"))), false);
  const replayed = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(context, permit, "scenario-import-1", revision, content),
  );
  const replay = replayed.structuredContent as ImportResult;
  equal(replay.status, "idempotent");
  equal(replay.callback.callbackId, importResult.callback.callbackId);
  equal(replay.result.resultDigest, importResult.result.resultDigest);

  // R5（§13.210）：评审前一次更正——目标以 supersedes 点名第一份结果再导入一次：新身份、新回调（代际 1）、
  // 检视里 supersededResults 列出被取代的那份；点错对象或第二次取代被拒；决定之后只有返工（见能力测试）。
  const wrongSupersede = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: {
      ...importRequest(
        context,
        permit,
        "scenario-supersede-wrong",
        await currentStreamRevision(context),
        content,
      ),
      supersedes: `target-result_${"0".repeat(8)}-0000-4000-8000-${"0".repeat(12)}`,
    },
  });
  equal(wrongSupersede.isError, true, "a supersede must name the current result");
  equal(scenarioToolText(wrongSupersede).includes("supersede-result-mismatch"), true);
  const superseded = await call(context, IMPORT_TARGET_RESULT_CONTRACT.name, {
    ...importRequest(
      context,
      permit,
      "scenario-supersede-1",
      await currentStreamRevision(context),
      {
        ...content,
        summary: `${content.summary} 更正：补充了遗漏的验证说明。`,
      },
    ),
    supersedes: importResult.result.targetResultId,
  });
  assertNoPrivatePath(context, superseded);
  const supersedeResult = superseded.structuredContent as ImportResult;
  equal(supersedeResult.status, "committed");
  equal(supersedeResult.result.supersedes, importResult.result.targetResultId);
  equal(supersedeResult.result.targetResultId === importResult.result.targetResultId, false);
  equal(supersedeResult.callback.callbackId === importResult.callback.callbackId, false);
  equal(supersedeResult.callback.permit.generation, 1);
  const exhausted = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: {
      ...importRequest(
        context,
        permit,
        "scenario-supersede-2",
        await currentStreamRevision(context),
        content,
      ),
      supersedes: supersedeResult.result.targetResultId,
    },
  });
  equal(exhausted.isError, true, "one correction per delivery");
  equal(scenarioToolText(exhausted).includes("supersede-exhausted"), true);
  const afterSupersede = await inspectReview(context, context.targetTaskId);
  equal(
    afterSupersede.reviewUnit.targetResult.targetResultId,
    supersedeResult.result.targetResultId,
  );
  deepEqual(afterSupersede.reviewUnit.supersededResults, [importResult.result.targetResultId]);

  const pending = await inspectReview(context, context.targetTaskId);
  equal(pending.reviewUnit.status, "reported");
  equal(pending.reviewUnit.callback.status, "pending");
  equal(pending.reviewUnit.targetCompletion.status, "pending");
  equal(pending.reviewUnit.allowedDecisions.includes("accept"), false);
  equal(pending.reviewUnit.allowedDecisions.includes("rework"), true);
  const premature = await context.connection.client.callTool({
    name: IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    arguments: implementationDecisionRequest(
      context,
      pending,
      "accept",
      "scenario-decision-premature",
      await currentStreamRevision(context),
    ),
  });
  equal(premature.isError, true, "accept without completion evidence must be rejected");
  equal(scenarioToolText(premature).includes("target-completion-pending"), true);

  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");
  const confirmed = await inspectReview(context, context.targetTaskId);
  equal(confirmed.reviewUnit.targetCompletion.status, "confirmed");
  equal(confirmed.reviewUnit.allowedDecisions.includes("accept"), true);
  // K5：summary 档只换任务包；两份 digest、允许集合照旧，决策请求可以直接引用它。
  const summary = await inspectReview(context, context.targetTaskId, "summary");
  equal(confirmed.detail, "full");
  equal(summary.detail, "summary");
  equal(confirmed.reviewUnit.taskPackage.detail, undefined);
  equal(summary.reviewUnit.taskPackage.detail, "summary");
  equal(
    summary.reviewUnit.taskPackage.taskPackageId,
    confirmed.reviewUnit.taskPackage.taskPackageId,
  );
  equal(summary.reviewUnit.taskPackage.testStepIds, null);
  deepEqual(
    summary.reviewUnit.taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId),
    confirmed.reviewUnit.taskPackage.acceptanceAnchors.map((anchor) => anchor.anchorId),
  );
  equal(summary.snapshotDigest, confirmed.snapshotDigest);
  equal(summary.reviewUnit.reviewUnitDigest, confirmed.reviewUnit.reviewUnitDigest);
  deepEqual(summary.reviewUnit.allowedDecisions, confirmed.reviewUnit.allowedDecisions);
  equal(JSON.stringify(summary).length < JSON.stringify(confirmed).length, true);
  // 后面的回调落地与 rearm 场景跟随当前（取代后）的那份结果的回调。
  context.callback = {
    callbackId: supersedeResult.callback.callbackId,
    prompt: supersedeResult.callback.permit.prompt,
    generation: supersedeResult.callback.permit.generation,
    issuedAt: supersedeResult.callback.permit.issuedAt,
  };
  return `wrong-digest=rejected; private-path=rejected; kind-mismatch=${context.documentEvidence === undefined ? "skipped" : "rejected"}; import=${importResult.status}; replay=${replay.status}; claim=released; callback=${pending.reviewUnit.callback.status}; completion=${pending.reviewUnit.targetCompletion.status}->${confirmed.reviewUnit.targetCompletion.status}; accept-before-stop=rejected; allowed=${confirmed.reviewUnit.allowedDecisions.join("|")}; summary=${summary.detail}/${summary.reviewUnit.taskPackage.acceptanceAnchors.length}-anchors/same-digests`;
}

/**
 * 卡 6 回调：许可 prompt 落进 Controller 会话即 landed；未静默与已落地的回调都不能重臂。静默后重发
 * 需要注入时钟，由 tests/capabilities/result-review/service.test.ts 覆盖。
 */
async function scenarioWakeController(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.callback || !context.targetTaskId) {
    throw new Error("scenario ordering: import-and-review must run first");
  }
  const rearmRequest = (idempotencyKey: string, expectedStreamRevision: number) => ({
    root,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    deliveryId: context.callback?.callbackId,
  });
  const early = await context.connection.client.callTool({
    name: REARM_DELIVERY_CONTRACT.name,
    arguments: rearmRequest("scenario-callback-rearm-early", await currentStreamRevision(context)),
  });
  equal(early.isError, true, "a callback that is not silent yet must not be re-issued");
  equal(scenarioToolText(early).includes("callback-pending"), true);

  await landPrompt(
    context,
    context.callback.prompt,
    context.controllerWindowId,
    context.controllerHandle,
  );
  const landed = await inspectReview(context, context.targetTaskId);
  equal(landed.reviewUnit.callback.status, "landed");
  equal(typeof landed.reviewUnit.callback.landedRecordId, "string");
  ok(landed.reviewUnit.callback.callbackId.startsWith("target-delivery_"));
  equal(landed.reviewUnit.callback.generation, 1);
  const afterLanding = await context.connection.client.callTool({
    name: REARM_DELIVERY_CONTRACT.name,
    arguments: rearmRequest("scenario-callback-rearm-landed", await currentStreamRevision(context)),
  });
  equal(afterLanding.isError, true, "a landed callback must not be re-issued");
  equal(scenarioToolText(afterLanding).includes("callback-landed"), true);
  return `rearm-before-silence=callback-pending; landing=${landed.reviewUnit.callback.status}; rearm-after-landing=callback-landed; silence-reissue=service-test-with-injected-clock`;
}

/**
 * 卡 7：escalate 在同一提交附带升级事件并把 Route 交给用户；用户经 continue_demand record-decision
 * 回答后，带 resumption 的 accept 回到同一结果，目标 accepted，Route 前进到测试规划。
 */
async function scenarioEscalateAndResume(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.demandId || !context.targetTaskId || !context.callback) {
    throw new Error("scenario ordering: wake-controller must run first");
  }
  const before = await inspectReview(context, context.targetTaskId);
  const escalateRequest = implementationDecisionRequest(
    context,
    before,
    "escalate",
    "scenario-decision-escalate",
    await currentStreamRevision(context),
  );
  const escalatedCall = await call(
    context,
    IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    escalateRequest,
  );
  assertNoPrivatePath(context, escalatedCall);
  const escalated = escalatedCall.structuredContent as DecisionResult;
  equal(escalated.status, "committed");
  equal(escalated.target.phase, "escalated");
  equal(escalated.decision.callbackLanding, "landed");
  equal(escalated.decision.targetCompletion, "confirmed");
  const escalationEventId = escalated.attached.escalationEventId;
  if (escalationEventId === null) throw new Error("escalate must attach the escalation event");
  const replayed = await call(
    context,
    IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    escalateRequest,
  );
  const replay = replayed.structuredContent as DecisionResult;
  equal(replay.status, "idempotent");
  equal(replay.decision.targetReviewDecisionId, escalated.decision.targetReviewDecisionId);
  const awaiting = await inspectRoute(context);
  equal(awaiting.route?.disposition, "awaiting-decision");
  equal(awaiting.route?.frontiers[0]?.kind, "decision-required");

  const waiting = await inspectReview(context, context.targetTaskId);
  equal(waiting.reviewUnit.status, "escalated");
  equal(waiting.reviewUnit.callback.status, "acknowledged");
  equal(waiting.reviewUnit.resumptionBasis?.kind, "decision-recorded");
  equal(waiting.reviewUnit.resumptionBasis?.escalationEventId, escalationEventId);
  equal(waiting.reviewUnit.resumptionBasis?.answered, false);
  equal(waiting.reviewUnit.allowedDecisions.length, 0);

  const decision = {
    text: "按当前实现接受，需求补充由设计侧另行提交。",
    chosenOption: ESCALATION_OPTIONS[0].option,
  };
  const decisionPreview = await call(context, CONTINUE_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
    action: "record-decision",
    decision,
  });
  const previewed = decisionPreview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(previewed.status, "ready", previewed.blockers.join(","));
  const recorded = await call(context, CONTINUE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    action: "record-decision",
    decision,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, recorded);
  const recording = recorded.structuredContent as {
    readonly disposition: string;
    readonly next: { readonly frontier: string | null };
  };
  equal(recording.disposition, "decision-recorded");
  equal(recording.next.frontier, "implementation-result-review");

  const answered = await inspectReview(context, context.targetTaskId);
  equal(answered.reviewUnit.resumptionBasis?.answered, true);
  equal(answered.reviewUnit.allowedDecisions.includes("accept"), true);
  const withoutResumption = await context.connection.client.callTool({
    name: IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    arguments: implementationDecisionRequest(
      context,
      answered,
      "accept",
      "scenario-decision-no-resumption",
      await currentStreamRevision(context),
    ),
  });
  equal(withoutResumption.isError, true, "re-deciding an escalated unit needs a resumption");
  equal(scenarioToolText(withoutResumption).includes("resumption-missing"), true);
  const acceptedCall = await call(context, IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name, {
    ...implementationDecisionRequest(
      context,
      answered,
      "accept",
      "scenario-decision-accept",
      await currentStreamRevision(context),
    ),
    resumption: {
      previousDecisionId: escalated.decision.targetReviewDecisionId,
      basis: { kind: "decision-recorded", escalationEventId },
      summary: "用户已回答升级问题：按当前实现接受。",
    },
  });
  assertNoPrivatePath(context, acceptedCall);
  const accepted = acceptedCall.structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "accepted");
  equal(accepted.attached.escalationEventId, null);
  // 真实环境、包只锚 ac-1：接受之后 ac-2 还没有实现包，next 先指规划，测试规划列在它之后（1.4.12 批 N1，规则 b）。
  equal(accepted.next.frontier, "implementation-task-planning");
  context.delivery = undefined;
  context.deliveryAccepted = false;
  context.targetAccepted = true;
  return `escalate=${escalated.status}; replay=${replay.status}; route=${awaiting.route?.disposition}; callback=${waiting.reviewUnit.callback.status}; record-decision=${recording.disposition}; accept-without-resumption=rejected; resumed-accept=${accepted.status}; phase=${accepted.target.phase}; next=${accepted.next.frontier}`;
}

/**
 * 卡 5 修订 5.2：实现接受后 Controller 撰写测试合同追加 test 任务包，Wakeflow 派生窗口、环境与基线；
 * 测试投递、逐步证据导入与 Controller 测试审查走同一批公共工具，接受后 Route 到完成预检。
 */
/** 真实环境测试任务包：两步合同都绑定需求包的验收条目。 */
function realEnvironmentTestTaskPackage(
  context: ScenarioContext,
  overrides: Readonly<{
    readonly recordDigest?: string;
    readonly memberRefs?: readonly string[];
    readonly maxAttempts?: number;
  }> = {},
) {
  const recordDigest = overrides.recordDigest ?? context.recordDigest;
  const memberRefs = overrides.memberRefs ?? context.memberRefs;
  if (!memberRefs || !recordDigest) {
    throw new Error("scenario ordering: create-demand must run first");
  }
  const requirementRef = (itemId: string) => ({
    recordDigest,
    sectionAnchor: "acceptance-criteria",
    itemId,
  });
  return {
    workType: "test",
    objective: "在已确认真实环境中验证已接受实现",
    confirmedContext: ["全部实现目标已被 Controller 接受", "测试环境由需求包 landing 成员描述"],
    selectedAuthorityMemberRefs: [...memberRefs],
    boundaries: {
      inScope: ["执行测试合同的批准步骤"],
      outOfScope: ["修改产品代码"],
      forbidden: ["创建未批准环境或配置"],
    },
    completionExpectations: ["每一步都返回可复核证据"],
    testContract: {
      question: "已接受实现能否在真实环境中保持目标行为？",
      objectBoundary: "只观察当前 Demand 的产品入口与已确认测试环境",
      steps: [
        {
          given: "已确认的真实环境与冻结实现基线",
          when: "发布需求包并查看看板",
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "看板列出该包为 pending",
          requirementRef: requirementRef("ac-1"),
        },
        {
          given: "需求包已在看板",
          when: "创建 Demand",
          // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
          then: "看板状态变为 claimed",
          requirementRef: requirementRef("ac-2"),
        },
      ],
      allowedSkills: [],
      setupPolicy: "reuse-existing",
      maxAttempts: overrides.maxAttempts ?? 1,
      stopConditions: ["环境与冻结 Authority 不一致时立即停止"],
    },
    lineage: null,
  };
}

/** test 目标的逐步报告导入、测试会话结束本轮，再由 Controller 接受。 */
async function importAndAcceptTest(
  context: ScenarioContext,
  targetTaskId: string,
  permit: DeliveryPermit,
  keySuffix: string,
): Promise<{ readonly importResult: ImportResult; readonly decision: DecisionResult }> {
  const root = context.workspace.workspacePath;
  const evidence = context.evidence;
  if (!evidence) throw new Error("scenario ordering: import-and-review must run first");
  const steps = ["ts-1", "ts-2"].map((stepId) => ({
    stepId,
    observed: `${stepId} 在已确认环境中观察到合同所述行为。`,
    evidence: { ref: evidence.ref, digest: evidence.digest },
    verdict: "pass",
  }));
  const imported = await call(context, IMPORT_TARGET_RESULT_CONTRACT.name, {
    root,
    demandId: context.demandId,
    idempotencyKey: `scenario-test-import-${keySuffix}`,
    expectedStreamRevision: await currentStreamRevision(context),
    deliveryId: permit.deliveryId,
    claimDigest: permit.claimDigest,
    report: {
      workType: "test",
      content: {
        outcome: "completed",
        summary: "已按测试合同执行两步并返回逐步证据。",
        evidenceLocators: [{ kind: "test-output", ref: evidence.ref, digest: evidence.digest }],
        verification: ["逐项复验 Evidence ref 与 digest。"],
        risks: ["结果仍需 Controller 独立审查。"],
        steps,
        outsideInstructions: [],
      },
    },
  });
  assertNoPrivatePath(context, imported);
  const importResult = imported.structuredContent as ImportResult;
  equal(importResult.status, "committed");
  equal(importResult.callback.permit.hostAction.windowId, context.controllerWindowId);
  // X15（1.4 第 3 段）：回调的去处只在许可里——桌面会话传输给出 Controller 当前绑定的会话。
  equal(
    importResult.callback.permit.hostAction.desktopSessionId,
    `local_${context.controllerHandle ?? ""}`,
    "the callback permit names the Controller's desktop session",
  );
  // 测试会话留下 Stop 记录后，accept 才进入允许集合。
  await recordSessionEvent(context, context.testWindowId, context.testHandle, "stop");
  const inspection = await inspectReview(context, targetTaskId);
  equal(inspection.reviewUnit.workType, "test");
  equal(inspection.reviewUnit.testSteps?.length, 2);
  equal(inspection.reviewUnit.allowedDecisions.includes("accept"), true);
  const decided = await call(context, TEST_REVIEW_DECISION_CONTRACT.name, {
    root,
    demandId: context.demandId,
    idempotencyKey: `scenario-test-decision-${keySuffix}`,
    expectedStreamRevision: await currentStreamRevision(context),
    targetResultId: inspection.reviewUnit.targetResult.targetResultId,
    reviewUnitDigest: inspection.reviewUnit.reviewUnitDigest,
    decision: "accept",
    assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
    independentChecks: [
      {
        checkId: "controller-test-evidence",
        method: "重新读取逐步 Evidence 并复验冻结测试问题。",
        outcome: "passed",
        observation: "全部合同步骤的 Evidence 闭合且未观察到产品缺陷。",
      },
    ],
    rationale: "Controller 独立检查已关闭当前真实环境风险。",
    blockingReasons: [],
    residualRisks: ["该决定不替代后续 Demand completion 检查。"],
  });
  assertNoPrivatePath(context, decided);
  const decision = decided.structuredContent as DecisionResult;
  equal(decision.status, "committed");
  equal(decision.target.phase, "test-accepted");
  equal(decision.attached.productDefectRemediationId, null);
  return { importResult, decision };
}

async function scenarioTestContract(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (
    !context.demandId ||
    !context.memberRefs ||
    !context.recordDigest ||
    !context.testWindowId ||
    !context.evidence
  ) {
    throw new Error("scenario ordering: create-demand and import-and-review must run first");
  }
  requireAcceptedImplementation(context);
  const afterAccept = await inspectRoute(context);
  // 包只锚 ac-1：规划缺口排在测试规划之前（1.4.12 批 N1）。这里走 ac-2 不需要实现改动的路，直接规划测试；测试目标
  // 一出现，实现规划不再被接纳，缺口也不再列出。
  deepEqual(
    afterAccept.route?.frontiers.map((frontier) => frontier.kind),
    ["implementation-task-planning", "test-task-planning"],
  );
  await registerTestWindow(context);
  const revision = await currentStreamRevision(context);
  const requirementRef = (itemId: string) => ({
    recordDigest: context.recordDigest,
    sectionAnchor: "acceptance-criteria",
    itemId,
  });
  const request = {
    root,
    demandId: context.demandId,
    idempotencyKey: "scenario-test-plan-1",
    expectedStreamRevision: revision,
    taskPackage: realEnvironmentTestTaskPackage(context),
  };
  const invented = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      ...request,
      idempotencyKey: "scenario-test-plan-invented",
      taskPackage: {
        ...request.taskPackage,
        testContract: {
          ...request.taskPackage.testContract,
          steps: [
            {
              ...request.taskPackage.testContract.steps[0],
              requirementRef: requirementRef("ac-9"),
            },
          ],
        },
      },
    },
  });
  equal(
    invented.isError,
    true,
    "a test step bound to an invented acceptance item must be rejected",
  );
  equal(scenarioToolText(invented).includes("step-item-unknown"), true, scenarioToolText(invented));
  const committed = await call(context, PLAN_TARGET_TASK_CONTRACT.name, request);
  assertNoPrivatePath(context, committed);
  const planned = committed.structuredContent as {
    readonly status: string;
    readonly targetTask: {
      readonly workType: string;
      readonly targetTaskId: string;
      readonly windowId: string;
      readonly lineage: unknown;
      readonly testContract: { readonly stepCount: number; readonly environmentMemberRef: string };
    };
    readonly next: { readonly frontier: string | null };
  };
  equal(planned.status, "committed");
  equal(planned.targetTask.workType, "test");
  equal(planned.targetTask.windowId, context.testWindowId);
  equal(planned.targetTask.testContract.stepCount, 2);
  equal(planned.targetTask.testContract.environmentMemberRef.endsWith("landing.md"), true);
  equal(planned.targetTask.lineage, null);
  equal(planned.next.frontier, "test-delivery-planning");
  context.testTargetTaskId = planned.targetTask.targetTaskId;
  const second = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      ...request,
      idempotencyKey: "scenario-test-plan-2",
      expectedStreamRevision: revision + 1,
    },
  });
  equal(second.isError, true, "a second open test target must be rejected");
  equal(scenarioToolText(second).includes("test-target-open"), true, scenarioToolText(second));

  const prepared = await prepareDelivery(
    context,
    "scenario-test-prepare-1",
    revision + 1,
    planned.targetTask.targetTaskId,
  );
  equal(prepared.status, "committed");
  equal(prepared.permit.prompt.includes("ts-1"), true, "prompt must carry the contract steps");
  // X15（1.4 第 3 段）：Controller 已登记，prompt 仍不带它的桌面会话——回调的去处在导入结果返回的许可里。
  equal(
    prepared.permit.prompt.includes(`local_${context.controllerHandle ?? ""}`),
    false,
    "an archived prompt carries no desktop session id on any transport",
  );
  equal(prepared.permit.prompt.includes(context.workspace.fixtureRoot), false);
  await landPrompt(context, prepared.permit.prompt, context.testWindowId, context.testHandle);
  const accepted = await recordOutcome(context, prepared.permit, "scenario-test-outcome-1");
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.target.phase, "test-host-effect-accepted");
  const { importResult, decision } = await importAndAcceptTest(
    context,
    planned.targetTask.targetTaskId,
    prepared.permit,
    "1",
  );
  const route = await inspectRoute(context);
  equal(route.route?.frontiers[0]?.kind, "demand-completion-preflight");
  return `invented-step=rejected; plan=${planned.status}; second-open=rejected; delivery=${accepted.outcome.disposition}; import=${importResult.status}; review=${decision.status}; next=${route.route?.frontiers[0]?.kind}`;
}

async function scenarioCompleteAndArchive(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  requireAcceptedImplementation(context);
  const beforeCompletion = await inspectRoute(context);
  equal(beforeCompletion.route?.frontiers[0]?.kind, "demand-completion-preflight");
  const before = workspaceBytes(root);
  const preview = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
  });
  assertNoPrivatePath(context, preview);
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
    readonly verify: { readonly gates: readonly { readonly status: string }[] } | null;
  };
  equal(previewed.status, "ready", previewed.blockers.join(","));
  equal(
    previewed.verify?.gates.every((gate) => gate.status === "pass"),
    true,
  );
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "preview wrote");
  const applied = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const completed = applied.structuredContent as {
    readonly disposition: string;
    readonly archive: { readonly archiveRef: string; readonly fileCount: number };
    readonly package: { readonly status: string };
    readonly terminalEvent: { readonly eventId: string };
    readonly next: { readonly frontier: string | null };
  };
  equal(completed.disposition, "completed");
  equal(completed.package.status, "archived");
  // 1.4.12 批 E2a（L10 C1）：完成归档之后没有这个 Demand 的下一步，续接从使用者的愿望开始。1.4.13 N（H62，使用者
  // 裁决甲）：结果的 `next` 是工作区的下一步，与不带 Demand 的 status 一样（此前是空的）；场景的服务没有制品身份，
  // 工作区的下一步就是它。
  equal(completed.next.frontier, "runtime-artifact-unavailable");
  if (!context.demandId) throw new Error("demand missing");
  equal(
    existsSync(path.join(root, ...scenarioDemandRootRef(context.demandId).split("/"))),
    false,
    "active root survived completion",
  );
  equal(
    existsSync(
      path.join(root, "Ledger", ...completed.archive.archiveRef.split("/"), "manifest.json"),
    ),
    true,
  );
  equal(await boardPackageStatus(context), "archived");
  // 阅读面（I22，1.4 第 3 段）：归档修订目录的旁边有这个 Demand 的一页，账本根的历史索引里有它的一行；
  // 页面不带本机路径。它们是投影，不进完成工具的结果。
  const archivePage = readFileSync(
    path.join(root, "Ledger", ...`${completed.archive.archiveRef}.md`.split("/")),
    "utf8",
  );
  equal(archivePage.includes(`- Demand: \`${context.demandId}\``), true, archivePage);
  equal(archivePage.includes(context.workspace.fixtureRoot), false);
  equal(
    readFileSync(path.join(root, "Ledger", "history.md"), "utf8").includes(
      `](${completed.archive.archiveRef}.md)`,
    ),
    true,
    "the history index links the archived Demand's page",
  );
  const archived = await inspectRoute(context);
  equal(archived.route, null);
  equal(archived.archive?.outcome, "completed");
  const recovered = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "recover",
    operationId: context.demandId,
  });
  const recovery = recovered.structuredContent as {
    readonly disposition: string;
    readonly terminalEvent: { readonly eventId: string };
  };
  equal(recovery.disposition, "recovered");
  equal(recovery.terminalEvent.eventId, completed.terminalEvent.eventId);
  return `complete=${completed.disposition}; archive files=${completed.archive.fileCount}; package=${completed.package.status}; recover=${recovery.disposition}`;
}

/**
 * 真实环境 Demand 续接后仍能规划新的实现包：续接前已 test-accepted 的 test 目标是历史，
 * 不算已存在或未终结的测试目标。
 */
async function planContinuationImplementation(
  context: ScenarioContext,
): Promise<{ readonly targetTaskId: string; readonly taskPackageId: string }> {
  if (!context.demandId || !context.repositoryId || !context.productWindowId) {
    throw new Error("scenario ordering: create-demand must run first");
  }
  if (!context.memberRefs || !context.recordDigest || !context.targetTaskId) {
    throw new Error("scenario ordering: plan-implementation must run first");
  }
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey: "scenario-continuation-plan-1",
    expectedStreamRevision: await currentStreamRevision(context),
    taskPackage: {
      assignment: { repositoryId: context.repositoryId, windowId: context.productWindowId },
      workType: "implementation",
      objective: "收紧聚焦检查",
      confirmedContext: ["上一轮已完成并归档", "续接只收紧聚焦检查"],
      selectedAuthorityMemberRefs: [...context.memberRefs],
      boundaries: { inScope: ["收紧聚焦检查"], outOfScope: ["投递"], forbidden: ["越界改动"] },
      completionExpectations: ["聚焦检查通过"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "scenario-tightened",
          claim: "聚焦检查已收紧",
          probe: "运行聚焦检查",
          expected: "检查通过",
          requirementRef: {
            recordDigest: context.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: { kind: "continuation", continuesTargetTaskId: context.targetTaskId },
      sectionAnchors: ["goal"],
    },
  });
  assertNoPrivatePath(context, planned);
  const result = planned.structuredContent as {
    readonly status: string;
    readonly targetTask: {
      readonly phase: string;
      readonly targetTaskId: string;
      readonly taskPackageId: string;
    };
    readonly next: { readonly frontier: string | null };
  };
  equal(result.status, "committed", JSON.stringify(planned.structuredContent));
  equal(result.targetTask.phase, "planned");
  equal(result.next.frontier, "implementation-delivery-planning");
  return result.targetTask;
}

/** 续接轮次的实现目标：投递、落地、导入、目标会话结束本轮后接受；接受后路由进入测试规划。 */
async function acceptContinuationImplementation(
  context: ScenarioContext,
  target: { readonly targetTaskId: string; readonly taskPackageId: string },
): Promise<string> {
  if (!context.evidence) throw new Error("scenario ordering: import-and-review must run first");
  const prepared = await prepareDelivery(
    context,
    "scenario-continuation-prepare-1",
    await currentStreamRevision(context),
    target.targetTaskId,
  );
  equal(prepared.status, "committed");
  await landPrompt(context, prepared.permit.prompt);
  const outcome = await recordOutcome(context, prepared.permit, "scenario-continuation-outcome-1");
  equal(outcome.outcome.disposition, "accepted");
  const taskPackage = await loadTaskPackage(context, target.taskPackageId);
  const imported = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(
      context,
      prepared.permit,
      "scenario-continuation-import-1",
      await currentStreamRevision(context),
      createImplementationTargetResultReportContentFixture(taskPackage, context.evidence),
    ),
  );
  equal((imported.structuredContent as ImportResult).status, "committed");
  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");
  const inspection = await inspectReview(context, target.targetTaskId);
  equal(inspection.reviewUnit.allowedDecisions.includes("accept"), true);
  const decided = await call(
    context,
    IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    implementationDecisionRequest(
      context,
      inspection,
      "accept",
      "scenario-continuation-accept-1",
      await currentStreamRevision(context),
    ),
  );
  const accepted = decided.structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "accepted");
  // 续接前的 test 目标是历史：路由必须回到测试规划，而不是直接进入完成预检。包只锚 ac-1、ac-2 还没有实现包：
  // next 先指规划，测试规划列在它之后（1.4.12 批 N1，规则 b）。
  equal(accepted.next.frontier, "implementation-task-planning");
  deepEqual((await routeFrontiers(context)).kinds, [
    "implementation-task-planning",
    "test-task-planning",
  ]);
  return accepted.target.phase;
}

/** 经公共工具 preview 再 apply 续接一个已完成的 Demand；续接后路由回到实现规划。 */
async function continueDemand(
  context: ScenarioContext,
  continuation: Readonly<{
    readonly kind: string;
    readonly summary: string;
    /** requirement-supplement 续接并入的 supplement 包。 */
    readonly requirementId?: string;
  }>,
): Promise<string> {
  const root = context.workspace.workspacePath;
  const preview = await call(context, CONTINUE_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
    action: "continue",
    continuation,
  });
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(previewed.status, "ready", previewed.blockers.join(","));
  const applied = await call(context, CONTINUE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    action: "continue",
    continuation,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const continued = applied.structuredContent as {
    readonly disposition: string;
    readonly package: { readonly status: string } | null;
    readonly next: { readonly frontier: string | null };
  };
  equal(continued.disposition, "continued");
  equal(continued.package?.status, "claimed");
  equal(continued.next.frontier, "implementation-task-planning");
  const reopened = await inspectRoute(context);
  equal(reopened.archive, null);
  equal(reopened.route?.lifecycle, "active");
  equal(reopened.route?.disposition, "work-available");
  return continued.disposition;
}

/** 完成预检通过后 apply：Demand 归档，下一步是续接。 */
async function completeDemand(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  const preview = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
  });
  const previewed = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(previewed.status, "ready", previewed.blockers.join(","));
  const applied = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const completed = applied.structuredContent as {
    readonly disposition: string;
    readonly next: { readonly frontier: string | null };
  };
  equal(completed.disposition, "completed");
  // 1.4.13 N（H62，使用者裁决甲）：归档之后结果的 `next` 是工作区的下一步（此前是空的）；场景的服务没有制品身份。
  equal(completed.next.frontier, "runtime-artifact-unavailable");
  return completed.disposition;
}

/**
 * 续接后的真实环境一整轮：规划实现、投递、接受，再规划新的 test 目标、投递、接受，最后完成。
 * 续接前的 test 目标是历史，不阻塞新一轮测试，也不让路由跳过测试。
 */
async function runContinuedGeneration(context: ScenarioContext): Promise<string> {
  const target = await planContinuationImplementation(context);
  const implementation = await acceptContinuationImplementation(context, target);
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey: "scenario-continuation-test-plan-1",
    expectedStreamRevision: await currentStreamRevision(context),
    taskPackage: realEnvironmentTestTaskPackage(context),
  });
  const plannedResult = planned.structuredContent as {
    readonly status: string;
    readonly targetTask: { readonly targetTaskId: string };
  };
  equal(plannedResult.status, "committed");
  const testTarget = plannedResult.targetTask.targetTaskId;
  const prepared = await prepareDelivery(
    context,
    "scenario-continuation-test-prepare-1",
    await currentStreamRevision(context),
    testTarget,
  );
  equal(prepared.status, "committed");
  await landPrompt(context, prepared.permit.prompt, context.testWindowId, context.testHandle);
  const outcome = await recordOutcome(
    context,
    prepared.permit,
    "scenario-continuation-test-outcome-1",
  );
  equal(outcome.outcome.disposition, "accepted");
  const { decision } = await importAndAcceptTest(
    context,
    testTarget,
    prepared.permit,
    "continuation-1",
  );
  equal(decision.target.phase, "test-accepted");
  const route = await inspectRoute(context);
  equal(route.route?.frontiers[0]?.kind, "demand-completion-preflight");
  const completed = await completeDemand(context);
  return `implementation=${implementation}; test=${decision.target.phase}; complete=${completed}`;
}

async function scenarioCompleteAndContinue(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.demandId) throw new Error("scenario ordering: complete-and-archive must run first");
  const continuation = { kind: "optimization", summary: "Tighten the focused checks." };
  const firstContinue = await continueDemand(context, continuation);
  const generation = await runContinuedGeneration(context);
  const continued = { disposition: await continueDemand(context, continuation) };
  const replanned = `${firstContinue}; ${generation}`;
  const reopened = await inspectRoute(context);

  const reason = "Scenario acceptance cancels the continued Demand.";
  const cancelPreview = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: context.demandId,
    reason,
  });
  const cancelPlanned = cancelPreview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPlanned.status, "ready", cancelPlanned.blockers.join(","));
  const cancelled = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: context.demandId,
    reason,
    planDigest: cancelPlanned.planDigest,
  });
  assertNoPrivatePath(context, cancelled);
  const cancellation = cancelled.structuredContent as {
    readonly disposition: string;
    readonly package: { readonly status: string };
    readonly releasedClaims: number;
  };
  equal(cancellation.disposition, "cancelled");
  equal(cancellation.package.status, "withdrawn");
  equal(await boardPackageStatus(context), "withdrawn");
  equal(
    existsSync(path.join(root, ...scenarioDemandRootRef(context.demandId).split("/"))),
    false,
    "active root survived cancellation",
  );
  const afterCancel = await context.connection.client.callTool({
    name: CONTINUE_DEMAND_CONTRACT.name,
    arguments: {
      root,
      mode: "preview",
      demandId: context.demandId,
      action: "continue",
      continuation,
    },
  });
  const blocked = afterCancel.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
  };
  equal(blocked.status, "blocked");
  equal(blocked.blockers.includes("archive-outcome:cancelled"), true);
  return `continue=${continued.disposition}; route=${reopened.route?.disposition}; replan=${replanned}; cancel=${cancellation.disposition}; package=${cancellation.package.status}; continue-after-cancel=blocked`;
}

// ---- card-04/supplement-continuation（Q7 裁决，open-items H2 / H3 / H10） -----------------------

const SUPPLEMENT_REQUIREMENT_MARKDOWN = `# 补充需求

## 需求增量

在已完成的切片之上再加一条可以核对的行为。

## 完成定义

补充的行为已实现，聚焦检查通过。

## 验收标准

- AC-1 补充的行为在聚焦检查里可见。

## 用户确认

用户于 2026-11-10T02:00:00Z 确认了需求增量与完成定义。
`;

interface BoardPackageView {
  readonly package: {
    readonly status: string;
    readonly recordDigest: string;
    readonly supplements?: string;
    readonly claim: { readonly demandId: string } | null;
  };
}

async function boardPackage(
  context: ScenarioContext,
  requirementId: string,
): Promise<BoardPackageView["package"]> {
  const board = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root: context.workspace.workspacePath,
    view: "package",
    requirementId,
  });
  return (board.structuredContent as BoardPackageView).package;
}

async function previewContinuation(
  context: ScenarioContext,
  continuation: Readonly<Record<string, unknown>>,
): Promise<{ readonly status: string; readonly blockers: readonly string[] }> {
  const preview = await call(context, CONTINUE_DEMAND_CONTRACT.name, {
    root: context.workspace.workspacePath,
    mode: "preview",
    demandId: context.demandId,
    action: "continue",
    continuation,
  });
  return preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
  };
}

/**
 * 补充需求挂在原 Demand 上（Q7 裁决）：supplement 包发布时说出它补充的需求；它不单独认领，status 指向
 * 完成了父需求的那个 Demand；requirement-supplement 续接引用它，新任务包的验收锚点与权威成员来自这份冻结的
 * 包；完成时两份包一起归档、清单带上它；再续接两份一起带回，取消两份一起撤回。
 */
async function scenarioSupplementContinuation(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.designPath || !context.repositoryId || !context.productWindowId) {
    throw new Error("scenario ordering: requirement-package must run first");
  }
  const parent = await createPrimaryDemand(context, {
    title: "Supplement parent requirement",
    keyPrefix: "scenario-supplement",
    objective: "实现之后要被补充的最小切片",
    anchorId: "supplement-parent",
  });
  await acceptImplementation(context, parent, "scenario-supplement");
  await completeDemand(context);

  // 发布：supplement 包必须说出父需求；说了才上板，看板与 status 都带着它。
  writeFileSync(
    path.join(context.designPath, "drafts", "supplement.md"),
    SUPPLEMENT_REQUIREMENT_MARKDOWN,
    { mode: 0o644 },
  );
  const supplementInput = {
    demandType: "supplement",
    requirementPath: "drafts/supplement.md",
  };
  const orphan = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "preview",
    action: "publish",
    package: {
      designSurfaceId: context.designSurfaceId,
      title: "Supplement requirement",
      priority: "P2",
      originWindowId: context.designWindowId,
      testingDecision: CONTROLLER_ONLY_TESTING,
      landingPath: "drafts/landing.md",
      confirmation: { confirmedAt: new Date().toISOString() },
      ...supplementInput,
    },
  });
  const orphanPreview = orphan.structuredContent as PublicationPreview;
  equal(orphanPreview.status, "blocked");
  ok(orphanPreview.blockers.includes("supplements-required"), orphanPreview.blockers.join(","));
  const supplement = await publishScenarioPackage(
    context,
    "Supplement requirement",
    CONTROLLER_ONLY_TESTING,
    { ...supplementInput, supplements: parent.requirementId },
  );
  const pendingView = await boardPackage(context, supplement.requirementId);
  equal(pendingView.status, "pending");
  equal(pendingView.supplements, parent.requirementId);
  const overview = (await call(context, STATUS_CONTRACT.name, { root })).structuredContent as {
    readonly board: {
      readonly pending: readonly {
        readonly requirementId: string;
        readonly supplements?: string;
        readonly attachTo?: string | null;
      }[];
    };
    readonly nextActions: readonly {
      readonly tool: string | null;
      readonly reason: string;
      readonly subject: string | null;
    }[];
  };
  deepEqual(
    overview.board.pending
      .filter((entry) => entry.requirementId === supplement.requirementId)
      .map((entry) => [entry.supplements, entry.attachTo]),
    [[parent.requirementId, parent.demandId]],
  );
  deepEqual(
    overview.nextActions
      .filter((action) => action.subject === supplement.requirementId)
      .map((action) => [action.tool, action.reason]),
    [[CONTINUE_DEMAND_CONTRACT.name, "supplement-attach"]],
  );

  // 它不单独认领；续接的谱系与包必须相配。
  const claimAlone = await previewDemandOn(context, supplement.requirementId);
  equal(claimAlone.status, "blocked");
  ok(
    claimAlone.blockers.includes(`supplement-of:${parent.requirementId}`),
    claimAlone.blockers.join(","),
  );
  const summary = "Add the supplemented behaviour.";
  const withoutPackage = await previewContinuation(context, {
    kind: "requirement-supplement",
    summary,
  });
  ok(
    withoutPackage.blockers.includes("supplement-package-required"),
    withoutPackage.blockers.join(","),
  );
  const wrongKind = await previewContinuation(context, {
    kind: "optimization",
    summary,
    requirementId: supplement.requirementId,
  });
  ok(
    wrongKind.blockers.includes("supplement-package-kind:optimization"),
    wrongKind.blockers.join(","),
  );
  const notASupplement = await previewContinuation(context, {
    kind: "requirement-supplement",
    summary,
    requirementId: parent.requirementId,
  });
  ok(
    notASupplement.blockers.some((blocker) => blocker.startsWith("supplement-package-")),
    notASupplement.blockers.join(","),
  );

  // 续接：原 Demand 重开，两份包都由它认领。
  await continueDemand(context, {
    kind: "requirement-supplement",
    summary,
    requirementId: supplement.requirementId,
  });
  const claimedView = await boardPackage(context, supplement.requirementId);
  equal(claimedView.status, "claimed");
  equal(claimedView.claim?.demandId, parent.demandId);
  equal((await boardPackage(context, parent.requirementId)).status, "claimed");

  // 规划：锚点指向 supplement 包自己的 ac-1，权威成员是它的文档；它没有的条目被拒，并报出每份包各有几条。
  const supplementPlan = (itemId: string, idempotencyKey: string) => ({
    root,
    demandId: parent.demandId,
    idempotencyKey,
    taskPackage: {
      assignment: { repositoryId: context.repositoryId, windowId: context.productWindowId },
      workType: "implementation",
      objective: "实现补充的行为",
      confirmedContext: ["原需求已完成并归档", "补充需求包已并入本 Demand"],
      selectedAuthorityMemberRefs: supplement.memberRefs,
      boundaries: { inScope: ["补充的行为"], outOfScope: ["投递"], forbidden: ["越界改动"] },
      completionExpectations: ["聚焦检查通过"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "supplement-behaviour",
          claim: "补充的行为可见",
          probe: "运行聚焦检查",
          expected: "检查通过",
          requirementRef: {
            recordDigest: supplement.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId,
          },
        },
      ],
      lineage: { kind: "continuation", continuesTargetTaskId: parent.targetTaskId },
      sectionAnchors: ["requirement-delta"],
    },
  });
  const invented = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      ...supplementPlan("ac-2", "scenario-supplement-plan-invented"),
      expectedStreamRevision: await currentStreamRevision(context),
    },
  });
  equal(invented.isError, true, "the supplement package has one criterion only");
  const inventedText = scenarioToolText(invented);
  ok(inventedText.includes("anchor-item-unknown"), inventedText);
  ok(inventedText.includes(`acceptance-items:${supplement.requirementId}:1`), inventedText);
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    ...supplementPlan("ac-1", "scenario-supplement-plan-2"),
    expectedStreamRevision: await currentStreamRevision(context),
  });
  assertNoPrivatePath(context, planned);
  const target = (
    planned.structuredContent as {
      readonly status: string;
      readonly targetTask: { readonly targetTaskId: string; readonly taskPackageId: string };
    }
  ).targetTask;

  // 完成门的验收全集含 supplement 包的条目：接受之前它还没被覆盖。
  const early = await call(context, COMPLETE_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: parent.demandId,
  });
  const earlyPreview = early.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly verify: {
      readonly gates: readonly { readonly gate: string; readonly detail: string | null }[];
    } | null;
  };
  equal(earlyPreview.status, "blocked");
  ok(
    earlyPreview.blockers.includes("verify:requirement-coverage:fail"),
    earlyPreview.blockers.join(","),
  );
  equal(
    earlyPreview.verify?.gates.find((gate) => gate.gate === "requirement-coverage")?.detail,
    `uncovered:1:${supplement.requirementId}/ac-1`,
  );
  await acceptImplementation(
    context,
    { ...parent, targetTaskId: target.targetTaskId, taskPackageId: target.taskPackageId },
    "scenario-supplement-2",
    // 投递的 prompt 指向任务包，阅读顺序里的需求文档是任务包选定的 supplement 包成员——不是源需求的文档
    // （1.3.0 终验：此前这里只断言 prompt 非空，而阅读顺序一直指向源需求）。
    (prompt) => {
      for (const memberRef of supplement.memberRefs) ok(prompt.includes(memberRef), memberRef);
      ok(!prompt.includes(`requirements/${parent.requirementId}/`), prompt);
    },
  );
  await completeDemand(context);

  // 归档：两份包都以本 Demand 归档，清单列出并入的 supplement 包。
  equal((await boardPackage(context, parent.requirementId)).status, "archived");
  equal((await boardPackage(context, supplement.requirementId)).status, "archived");
  // 场景工作区的账本根是工作区内的 Ledger（fresh-initialize 的选择）。
  const archives = path.join(root, "Ledger", "archives", parent.demandId);
  // 修订目录是十位数字；旁边的 `<修订号>.md` 是人读页面（1.4 第 3 段），不是归档。
  const latest =
    readdirSync(archives)
      .filter((name) => /^[0-9]{10}$/u.test(name))
      .sort()
      .at(-1) ?? "";
  const manifest = JSON.parse(
    readFileSync(path.join(archives, latest, "manifest.json"), "utf8"),
  ) as {
    readonly requirementId: string;
    readonly supplements?: readonly {
      readonly requirementId: string;
      readonly recordDigest: string;
    }[];
  };
  equal(manifest.requirementId, parent.requirementId);
  deepEqual(
    manifest.supplements?.map((entry) => [entry.requirementId, entry.recordDigest]),
    [[supplement.requirementId, supplement.recordDigest]],
  );
  // 一个 Demand 一条归档候选：并入的包不让它在 status 里出现两次。
  const archived = (await call(context, STATUS_CONTRACT.name, { root, demandId: parent.demandId }))
    .structuredContent as RouteInspection;
  equal(archived.archive?.outcome, "completed");
  equal(archived.next.frontier, null);

  // 再续接（不带新包）：此前并入的包与源需求包一起回到 claimed；取消时一起撤回。
  await continueDemand(context, { kind: "optimization", summary: "Tighten the focused checks." });
  equal((await boardPackage(context, supplement.requirementId)).status, "claimed");
  const reason = "Scenario acceptance cancels the supplemented Demand.";
  const cancelPreview = (
    await call(context, CANCEL_DEMAND_CONTRACT.name, {
      root,
      mode: "preview",
      demandId: parent.demandId,
      reason,
    })
  ).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPreview.status, "ready", cancelPreview.blockers.join(","));
  await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: parent.demandId,
    reason,
    planDigest: cancelPreview.planDigest,
  });
  equal((await boardPackage(context, parent.requirementId)).status, "withdrawn");
  equal((await boardPackage(context, supplement.requirementId)).status, "withdrawn");
  return "publish=supplements-required without a parent, pending with supplements; status=supplement-attach to the completed Demand; claim-alone=supplement-of; continue=required/kind/parent blockers then continued with both packages claimed; plan=anchor on the supplement's ac-1, invented item rejected with per-package counts; completion=uncovered until accepted; archive=both archived, manifest lists the supplement; re-continue=both claimed; cancel=both withdrawn";
}

// ---- card-04/research-demand（open-items H5，§13.94 D8） --------------------------------------

const RESEARCH_REQUIREMENT_MARKDOWN = `# 调研

## 研究问题

聚焦检查的失败输出里，哪一类信息对定位问题最有用？

## 边界

只读现有检查的输出，不改代码，不引入新的检查。

## 用户确认

用户于 2026-11-10T03:00:00Z 确认了研究问题与边界。
`;

const RESEARCH_LANDING_MARKDOWN = `# 调研方法

## 已知事实

现有聚焦检查只输出通过或失败。

## 方法

读三次失败的输出，归纳缺的是哪一类信息。
`;

/**
 * research Demand 从发布到归档：它没有实现任务，也没有测试；完成物是一份回答研究问题的文档，登记为 document
 * 类受管证据后直接完成。完成后不能续接——后续工作要一个新的需求包。
 */
async function scenarioResearchDemand(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.designPath || !context.repositoryId || !context.productWindowId) {
    throw new Error("scenario ordering: requirement-package must run first");
  }
  writeFileSync(
    path.join(context.designPath, "drafts", "research.md"),
    RESEARCH_REQUIREMENT_MARKDOWN,
    { mode: 0o644 },
  );
  writeFileSync(
    path.join(context.designPath, "drafts", "research-landing.md"),
    RESEARCH_LANDING_MARKDOWN,
    { mode: 0o644 },
  );
  const requirement = await publishScenarioPackage(
    context,
    "Research requirement",
    { mode: "not-applicable", summary: "Research has nothing to test." },
    {
      demandType: "research",
      requirementPath: "drafts/research.md",
      landingPath: "drafts/research-landing.md",
    },
  );
  const demandRequest = {
    root,
    requirementId: requirement.requirementId,
    demand: {
      title: "Research demand",
      goal: "Answer the research question with one document.",
      completionDefinition: "The answer is recorded as document evidence.",
    },
  };
  const preview = (
    await call(context, CREATE_DEMAND_CONTRACT.name, {
      ...demandRequest,
      mode: "preview",
    })
  ).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(preview.status, "ready", preview.blockers.join(","));
  const created = await call(context, CREATE_DEMAND_CONTRACT.name, {
    ...demandRequest,
    mode: "apply",
    planDigest: preview.planDigest,
  });
  const demandId = (
    created.structuredContent as { readonly publication: { readonly demandId: string } }
  ).publication.demandId;
  context.demandId = demandId;

  // 没有可规划的任务：路由直接停在"等完成物"，完成预检被同一个原因挡住。
  const waiting = await inspectRoute(context);
  equal(waiting.route?.frontiers[0]?.kind, "research-completion-required");
  equal(waiting.route?.disposition, "blocked");
  const refused = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      root,
      demandId,
      idempotencyKey: "scenario-research-plan-1",
      expectedStreamRevision: 1,
      taskPackage: {
        assignment: { repositoryId: context.repositoryId, windowId: context.productWindowId },
        workType: "implementation",
        objective: "调研不该有实现任务",
        confirmedContext: ["research Demand"],
        selectedAuthorityMemberRefs: requirement.memberRefs,
        boundaries: { inScope: ["无"], outOfScope: ["无"], forbidden: ["无"] },
        completionExpectations: ["无"],
        commitExpectation: "leave-uncommitted",
        acceptanceAnchors: [
          {
            anchorId: "research-none",
            claim: "无",
            probe: "无",
            expected: "无",
            requirementRef: {
              recordDigest: requirement.recordDigest,
              sectionAnchor: "acceptance-criteria",
              itemId: "ac-1",
            },
          },
        ],
        lineage: null,
        sectionAnchors: [],
      },
    },
  });
  equal(refused.isError, true, "a research Demand plans no implementation task");
  ok(
    scenarioToolText(refused).includes("research-demand-has-no-implementation"),
    scenarioToolText(refused),
  );
  const completion = (mode: "preview" | "apply", planDigest?: string | null) =>
    call(context, COMPLETE_DEMAND_CONTRACT.name, {
      root,
      mode,
      demandId,
      ...(planDigest == null ? {} : { planDigest }),
    });
  const early = (await completion("preview")).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
  };
  equal(early.status, "blocked");
  ok(
    early.blockers.some((blocker) => blocker.includes("research-evidence")),
    early.blockers.join(","),
  );

  // 完成物：一份回答研究问题的文档，放在配置认识的支撑面里，登记为 document 类受管证据。
  mkdirSync(path.join(context.designPath, "research"), { recursive: true });
  writeFileSync(
    path.join(context.designPath, "research", "answer.md"),
    "# 结论\n\n失败输出里缺的是出错的输入；三次失败都要靠重跑才能知道是哪一条。\n",
    { mode: 0o644 },
  );
  const answer = await recordEvidenceSelection(context, {
    kind: "document",
    source: {
      kind: "managed-path",
      root: { kind: "support-surface", surfaceId: context.designSurfaceId },
      path: "research/answer.md",
      resourceType: "file",
    },
    contentReview: "reject",
  });
  equal(answer.disposition, "recorded");
  const ready = await inspectRoute(context);
  equal(ready.route?.disposition, "work-available");
  equal(ready.next.suggestedTool, COMPLETE_DEMAND_CONTRACT.name);

  const planned = (await completion("preview")).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(planned.status, "ready", planned.blockers.join(","));
  const completed = (await completion("apply", planned.planDigest)).structuredContent as {
    readonly disposition: string;
    readonly next: { readonly frontier: string | null };
  };
  equal(completed.disposition, "completed");
  // research 不能续接：归档后的 next 不指向 continue，continue 的预览也说明原因。1.4.13 N（H62，使用者裁决甲）：
  // 结果的 `next` 是工作区的下一步（此前是空的）；场景的服务没有制品身份，工作区的下一步就是它。
  equal(completed.next.frontier, "runtime-artifact-unavailable");
  const again = await previewContinuation(context, {
    kind: "optimization",
    summary: "Follow up on the research.",
  });
  equal(again.status, "blocked");
  ok(again.blockers.includes("demand-type:research"), again.blockers.join(","));
  return "publish=research/not-applicable; route=research-completion-required and blocked until a document; plan=research-demand-has-no-implementation; evidence=document from a support surface; complete=archived with no target and no test; continue=demand-type:research";
}

// ---- card-06/indeterminate-resolution（open-items H6，能力卡 6 Q3） -----------------------------

async function productPromptRecordIds(context: ScenarioContext): Promise<readonly string[]> {
  if (!context.productHandle) throw new Error("scenario ordering: window-handshake must run first");
  const workspaceRoot = await RootedDirectory.open(context.workspace.workspacePath);
  try {
    const records = await readHostHookObservations(workspaceRoot, context.driver.hostId, {
      sessionId: context.productHandle,
      event: "user-prompt-submit",
    });
    return records.records.map((record) => record.recordId);
  } finally {
    await workspaceRoot.close();
  }
}

/**
 * 没有落地证据的投递（indeterminate）的两个正式出口。prompt 没到目标会话：Controller 以 resolution
 * rejected-before-send 结案，声明释放，只能 rearm（同信封、新围栏）。prompt 到了、只是记录对不上：Controller
 * 引用目标会话在许可签发之后的一条 hook 记录，以 resolution accepted 结案。两种都记为 controller-resolution，
 * 没有记录可引用的 accepted 被拒；不凭猜测重记，也不凭猜测重发。
 */
async function scenarioIndeterminateResolution(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  const branch = await createPrimaryDemand(context, {
    title: "Indeterminate resolution requirement",
    keyPrefix: "scenario-resolution",
    objective: "实现用来走 indeterminate 出口的最小切片",
    anchorId: "resolution-slice",
  });
  const prepared = await prepareDelivery(
    context,
    "scenario-resolution-prepare",
    await currentStreamRevision(context),
    branch.targetTaskId,
  );
  const outcomeRequest = async (
    permit: DeliveryPermit,
    idempotencyKey: string,
    resolution?: Readonly<Record<string, unknown>>,
  ) => ({
    root,
    demandId: branch.demandId,
    idempotencyKey,
    expectedStreamRevision: await currentStreamRevision(context),
    deliveryId: permit.deliveryId,
    claimDigest: permit.claimDigest,
    attempt: { status: "sent" },
    readback: { status: "pending" },
    observedAt: new Date(Math.max(Date.now(), Date.parse(permit.issuedAt) + 1)).toISOString(),
    ...(resolution === undefined ? {} : { resolution }),
  });
  const refusal = async (
    permit: DeliveryPermit,
    idempotencyKey: string,
    resolution?: Readonly<Record<string, unknown>>,
  ): Promise<string> => {
    const refused = await context.connection.client.callTool({
      name: RECORD_DELIVERY_OUTCOME_CONTRACT.name,
      arguments: await outcomeRequest(permit, idempotencyKey, resolution),
    });
    equal(refused.isError, true, scenarioToolText(refused));
    return scenarioToolText(refused);
  };

  // 第一段：prompt 从未到达目标会话。
  const silent = await recordOutcome(context, prepared.permit, "scenario-resolution-outcome-1");
  equal(silent.outcome.disposition, "indeterminate");
  equal(silent.outcome.claimHandling, "retain");
  ok(
    (await refusal(prepared.permit, "scenario-resolution-outcome-again")).includes(
      "landing-evidence-missing",
    ),
    "recording again without evidence stays refused",
  );
  // accepted 的解决必须引用一条记录；没有记录可引用，就不能说它到了。
  ok(
    (
      await refusal(prepared.permit, "scenario-resolution-accept-unproven", {
        disposition: "accepted",
        hookRecordId: "record-that-does-not-exist",
        rationale: "The prompt probably arrived.",
      })
    ).includes("resolution-evidence-missing"),
    "an accepted resolution needs a hook record",
  );
  const rejected = (
    await call(
      context,
      RECORD_DELIVERY_OUTCOME_CONTRACT.name,
      await outcomeRequest(prepared.permit, "scenario-resolution-reject", {
        disposition: "rejected-before-send",
        rationale: "The target pane was gone; the prompt is not in the session.",
      }),
    )
  ).structuredContent as OutcomeResult;
  equal(rejected.outcome.disposition, "rejected-before-send");
  equal(rejected.outcome.evidenceKind, "controller-resolution");
  equal(rejected.outcome.claimHandling, "release-authorized");
  equal(rejected.next.suggestedTool, REARM_DELIVERY_CONTRACT.name);

  // 唯一合法的再发送是 rearm：同一个信封、同一个 prompt、新围栏。
  const rearmed = await rearmDelivery(
    context,
    prepared.permit.deliveryId,
    "scenario-resolution-rearm",
    rejected.event.streamRevision,
  );
  equal(rearmed.status, "rearmed");
  equal(rearmed.permit.prompt, prepared.permit.prompt);
  const fence = rearmed.permit.fence;
  if (fence === null) throw new Error("a target rearm must carry a fence");
  const second: DeliveryPermit = {
    ...prepared.permit,
    claimId: fence.claimId,
    claimDigest: fence.claimDigest,
    issuedAt: rearmed.permit.issuedAt,
    streamRevision: fence.streamRevision,
  };

  // 第二段：这一代的 prompt 到了，但宿主留下的记录对不上（这里是一段别的文本）：仍是 indeterminate，
  // Controller 核对后引用那条记录结案。
  const before = new Set(await productPromptRecordIds(context));
  const again = await recordOutcome(context, second, "scenario-resolution-outcome-2");
  equal(again.outcome.disposition, "indeterminate");
  await landPrompt(context, "The host rewrote this prompt beyond recognition.");
  const landed = (await productPromptRecordIds(context)).filter((id) => !before.has(id));
  equal(landed.length, 1, "the target session has exactly one new prompt record");
  ok(
    (await refusal(second, "scenario-resolution-outcome-unmatched")).includes(
      "landing-evidence-missing",
    ),
    "a record that matches neither the digest nor the permit id is not landing evidence",
  );
  const accepted = (
    await call(
      context,
      RECORD_DELIVERY_OUTCOME_CONTRACT.name,
      await outcomeRequest(second, "scenario-resolution-accept", {
        disposition: "accepted",
        hookRecordId: landed[0],
        rationale: "The target session shows the delivery; the host altered the text.",
      }),
    )
  ).structuredContent as OutcomeResult;
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.outcome.evidenceKind, "controller-resolution");
  equal(accepted.target.phase, "host-effect-accepted");
  equal(accepted.next.frontier, "implementation-target-result-import");
  // 已经结案的投递不再接受解决。
  ok(
    (
      await refusal(second, "scenario-resolution-late", {
        disposition: "rejected-before-send",
        rationale: "Too late.",
      })
    ).length > 0,
  );

  // 收尾：取消这个 Demand，primary pod 留给后面的场景。
  const reason = "Scenario acceptance cancels the resolution Demand.";
  const cancelPreview = (
    await call(context, CANCEL_DEMAND_CONTRACT.name, {
      root,
      mode: "preview",
      demandId: branch.demandId,
      reason,
    })
  ).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPreview.status, "ready", cancelPreview.blockers.join(","));
  await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: branch.demandId,
    reason,
    planDigest: cancelPreview.planDigest,
  });
  return "silent=indeterminate, re-record refused landing-evidence-missing; accepted-without-record=resolution-evidence-missing; resolution rejected-before-send=controller-resolution, claim released, rearm only; rearm=same prompt new fence; unmatched record=still indeterminate; resolution accepted with the hook record=controller-resolution, route to result import";
}

// ---- card-07/bug-attempt-capacity（open-items D4） ---------------------------------------------

const BUG_REQUIREMENT_MARKDOWN = `# 缺陷

## 复现

运行聚焦检查，第二条断言偶发失败。

## 范围

只修聚焦检查涉及的切片。

## 非目标

不改动投递与评审。

## 验收标准

- AC-1 聚焦检查的第一条断言通过。
- AC-2 聚焦检查的第二条断言稳定通过。

## 用户确认

用户于 2026-11-10T04:00:00Z 确认了复现、范围与非目标。
`;

const BUG_LANDING_MARKDOWN = `# 缺陷落地

## 已核实的代码事实

第二条断言依赖一个未固定的顺序。

## 修复方案

固定顺序，保留断言。

## 测试决策

real-environment：测试窗口在已确认环境里跑测试合同。
`;

/**
 * bug 类型的 Demand 走到测试预算用尽：测试合同只给一次尝试，flaky 的失败步骤想重跑时被 attempt-capacity 拒绝，
 * 剩下的出口是升级给用户；用户决定不再继续，Demand 取消归档。
 */
async function scenarioBugAttemptCapacity(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.designPath || !context.testWindowId || !context.testHandle) {
    throw new Error("scenario ordering: test-contract must run first");
  }
  writeFileSync(path.join(context.designPath, "drafts", "bug.md"), BUG_REQUIREMENT_MARKDOWN, {
    mode: 0o644,
  });
  writeFileSync(path.join(context.designPath, "drafts", "bug-landing.md"), BUG_LANDING_MARKDOWN, {
    mode: 0o644,
  });
  const branch = await createPrimaryDemand(context, {
    title: "Bug requirement",
    keyPrefix: "scenario-bug",
    objective: "修复聚焦检查第二条断言的偶发失败",
    anchorId: "bug-fix",
    testingDecision: REAL_ENVIRONMENT_TESTING,
    packageOverrides: {
      demandType: "bug",
      requirementPath: "drafts/bug.md",
      landingPath: "drafts/bug-landing.md",
    },
    sectionAnchors: ["reproduction"],
  });
  const evidence = await acceptImplementation(context, branch, "scenario-bug-impl");
  const testTarget = await planTestContract(context, branch, "scenario-bug-test-plan", {
    maxAttempts: 1,
  });
  const permit = await deliverTest(context, testTarget.targetTaskId, "scenario-bug-test-1");
  await importTestResult(context, permit, "scenario-bug-test-import-1", evidence, [
    passingTestStep("ts-1", evidence),
    failingTestStep("ts-2", evidence, "flaky"),
  ]);
  const inspection = await inspectReview(context, testTarget.targetTaskId);
  equal(inspection.reviewUnit.allowedDecisions.includes("accept"), false);
  const revision = await currentStreamRevision(context);
  const overBudget = await context.connection.client.callTool({
    name: TEST_REVIEW_DECISION_CONTRACT.name,
    arguments: testDecisionRequest(context, inspection, "scenario-bug-rerun", revision, {
      decision: "request-another-attempt",
      assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
      outcome: "inconclusive",
      stepIds: ["ts-2"],
    }),
  });
  equal(overBudget.isError, true, "the contract froze one attempt");
  ok(
    scenarioToolText(overBudget).includes("attempt-capacity:1"),
    scenarioToolText(overBudget).slice(0, 300),
  );
  // 预算用尽之后的出口是升级：问题交给用户，Demand 等回答。
  const escalated = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(context, inspection, "scenario-bug-escalate", revision, {
        decision: "escalate",
        assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
        outcome: "inconclusive",
        escalation: {
          classification: "needs-decision",
          userDecision: {
            issue: "第二步在唯一一次尝试里失败且像是偶发，测试合同没有给第二次尝试。",
            requirementRefs: [],
            evidence: [],
            options: [
              { option: "取消这个 Demand。", impact: "修复不验收，需求包撤回。" },
              { option: "接受当前证据。", impact: "第二条验收标准没有通过的测试。" },
            ],
            recommendation: "建议取消后以更宽的测试预算重新发布。",
          },
        },
      }),
    )
  ).structuredContent as DecisionResult;
  equal(escalated.status, "committed");
  equal(escalated.target.phase, "test-escalated");
  const waiting = await inspectRoute(context);
  equal(waiting.route?.disposition, "awaiting-decision");

  const reason = "The user chose to cancel after the test budget ran out.";
  const cancelPreview = (
    await call(context, CANCEL_DEMAND_CONTRACT.name, {
      root,
      mode: "preview",
      demandId: branch.demandId,
      reason,
    })
  ).structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPreview.status, "ready", cancelPreview.blockers.join(","));
  await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: branch.demandId,
    reason,
    planDigest: cancelPreview.planDigest,
  });
  equal((await boardPackage(context, branch.requirementId)).status, "withdrawn");
  return "package=bug (reproduction/scope/non-goals, fix plan); test contract maxAttempts 1; flaky step rerun=attempt-capacity:1; escalate=needs-decision, Demand awaiting-decision; cancel=withdrawn";
}

// ---- card-10/pod-lifecycle（ADR-0010，§13.91 D7） --------------------------------------------

interface PodMutation {
  readonly disposition: string;
  readonly pod: { readonly podId: string; readonly name: string; readonly state: string } | null;
  readonly windows: readonly {
    readonly windowId: string;
    readonly role: string;
    readonly bound: boolean;
  }[];
  readonly worktrees: readonly { readonly repositoryId: string; readonly receipt: string }[];
  readonly retiredReceipts: number;
  readonly next: { readonly frontier: string | null; readonly blockers: readonly string[] };
}

interface PodPreview {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly plan: { readonly kind: string; readonly pod: { readonly state: string } } | null;
  readonly next: { readonly frontier: string | null };
}

function gitInProduct(context: ScenarioContext, ...args: readonly string[]): string {
  return gitAt(context.workspace.productPath, ...args);
}

/** 在任一目录里跑 git：隔离的作者身份，失败即抛。 */
function gitAt(cwd: string, ...args: readonly string[]): string {
  const result = spawnSync("git", [...args], {
    cwd,
    encoding: "utf8",
    shell: false,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "scenario",
      GIT_AUTHOR_EMAIL: "scenario@example.invalid",
      GIT_COMMITTER_NAME: "scenario",
      GIT_COMMITTER_EMAIL: "scenario@example.invalid",
    },
  });
  if (result.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  return result.stdout;
}

async function podPreview(context: ScenarioContext, intent: Readonly<Record<string, unknown>>) {
  const result = await call(context, POD_CONTRACT.name, {
    root: context.workspace.workspacePath,
    mode: "preview",
    intent,
  });
  assertNoPrivatePath(context, result);
  return result.structuredContent as PodPreview;
}

async function podApply(context: ScenarioContext, intent: Readonly<Record<string, unknown>>) {
  const previewed = await podPreview(context, intent);
  if (previewed.planDigest === null) {
    throw new Error(`pod preview is not ready: ${previewed.blockers.join(",")}`);
  }
  const result = await call(context, POD_CONTRACT.name, {
    root: context.workspace.workspacePath,
    mode: "apply",
    intent,
    planDigest: previewed.planDigest,
  });
  assertNoPrivatePath(context, result);
  return result.structuredContent as PodMutation;
}

/** 再发布一个需求包：同一份草稿、不同标题得到不同的需求标识。 */
const CONTROLLER_ONLY_TESTING = Object.freeze({
  mode: "controller-only",
  summary: "Controller validates focused checks.",
});
const REAL_ENVIRONMENT_TESTING = Object.freeze({
  mode: "real-environment",
  summary: "Controller validates focused checks, then a test window runs the test contract.",
});

async function publishScenarioPackage(
  context: ScenarioContext,
  title: string,
  testingDecision: Readonly<{
    readonly mode: string;
    readonly summary: string;
  }> = CONTROLLER_ONLY_TESTING,
  // 类型、草稿路径与 supplement 的父需求；缺省是用场景草稿发布的 requirement 包。
  overrides: Readonly<Record<string, unknown>> = {},
) {
  const root = context.workspace.workspacePath;
  if (!context.designSurfaceId || !context.designWindowId) {
    throw new Error("scenario ordering: requirement-package must run first");
  }
  const packageInput = {
    designSurfaceId: context.designSurfaceId,
    title,
    demandType: "requirement",
    priority: "P2",
    originWindowId: context.designWindowId,
    testingDecision,
    requirementPath: "drafts/requirement.md",
    landingPath: "drafts/landing.md",
    confirmation: { confirmedAt: new Date().toISOString() },
    ...overrides,
  };
  const ready = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "preview",
    action: "publish",
    package: packageInput,
  });
  const readyPreview = ready.structuredContent as PublicationPreview;
  if (readyPreview.planDigest === null) {
    throw new Error(`package preview is not ready: ${readyPreview.blockers.join(",")}`);
  }
  const applied = await call(context, PUBLISH_REQUIREMENT_CONTRACT.name, {
    root,
    mode: "apply",
    action: "publish",
    package: packageInput,
    planDigest: readyPreview.planDigest,
  });
  const mutation = applied.structuredContent as {
    readonly package: { readonly requirementId: string };
  };
  const board = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root,
    view: "package",
    requirementId: mutation.package.requirementId,
  });
  const view = board.structuredContent as { readonly package: { readonly recordDigest: string } };
  const requirementId = mutation.package.requirementId;
  return {
    requirementId,
    recordDigest: view.package.recordDigest,
    memberRefs: [
      `requirements/${requirementId}/requirement.md`,
      `requirements/${requirementId}/landing.md`,
    ],
  };
}

async function previewDemandOn(context: ScenarioContext, requirementId: string, podId?: string) {
  const preview = await call(context, CREATE_DEMAND_CONTRACT.name, {
    root: context.workspace.workspacePath,
    mode: "preview",
    requirementId,
    ...(podId === undefined ? {} : { podId }),
    demand: {
      title: "Pod scenario demand",
      goal: "Advance one requirement inside a worktree pod.",
      completionDefinition: "The implementation result is imported from the pod's worktree.",
    },
  });
  assertNoPrivatePath(context, preview);
  return preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
}

/** pod 窗口握手：返回绑定，供退役用；产品窗口另带 worktree 观察。 */
async function registerPodWindow(
  context: ScenarioContext,
  windowId: string,
  handleValue: string,
  cwd: string,
  worktree?: { readonly porcelain: string; readonly commonDir: string },
) {
  const root = context.workspace.workspacePath;
  const inspected = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "inspect",
    windowId,
  });
  assertNoPrivatePath(context, inspected);
  const inspection = inspected.structuredContent as {
    readonly launchIntent: {
      readonly intentDigest: string;
      readonly podName: string;
      readonly podPlacement: string;
    } & PodLaunchIntentView;
  };
  // pod 窗口的执行位置：worktree 落位上的桌面启动意图，没有 tmux 会话。
  context.driver.assertPodLaunch(inspection.launchIntent);
  // 与另外两个辅助函数同一条路：session-start 由观察入口按宿主 payload 落地，不绕开入口直接写内核
  // （§13.97 D9）。会话直接在窗口根或检出里启动。
  await observeHostHook(context, "SessionStart", { sessionId: handleValue, cwd });
  const registered = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root,
    operation: "register",
    windowId,
    observation: {
      handle: { kind: context.driver.handleKind, value: handleValue },
      launchIntentDigest: inspection.launchIntent.intentDigest,
      observedAt: new Date().toISOString(),
      ...locatorObservation(handleValue),
      ...(worktree === undefined ? {} : { worktree }),
    },
  });
  assertNoPrivatePath(context, registered);
  const mutation = registered.structuredContent as BindingMutation & {
    readonly worktree: { readonly branch: string | null } | null;
  };
  equal(mutation.disposition, "registered");
  if (mutation.binding === null) throw new Error("pod window binding missing");
  return {
    binding: mutation.binding,
    worktree: mutation.worktree,
    podName: inspection.launchIntent.podName,
  };
}

/** 私有绑定文件里的原始句柄：关闭证据里的会话清单按它匹配（桌面会话行的 sessionId 就是句柄）。 */
function boundHandleValue(context: ScenarioContext, windowId: string): string {
  const binding = JSON.parse(
    readFileSync(
      path.join(
        context.workspace.workspacePath,
        `.wakeflow-local/runtime/hosts/${context.driver.hostId}/identity/window-bindings`,
        `${windowId}.json`,
      ),
      "utf8",
    ),
  ) as { readonly handle: { readonly value: string } };
  return binding.handle.value;
}

async function decommissionPodWindow(
  context: ScenarioContext,
  windowId: string,
  binding: { readonly bindingId: string; readonly bindingDigest: string },
) {
  const result = await call(context, WINDOW_BINDING_CONTRACT.name, {
    root: context.workspace.workspacePath,
    operation: "decommission",
    windowId,
    expectedBindingId: binding.bindingId,
    expectedBindingDigest: binding.bindingDigest,
    closure: context.driver.closure(boundHandleValue(context, windowId)),
  });
  equal((result.structuredContent as BindingMutation).disposition, "decommissioned");
}

async function scenarioPodLifecycle(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId || !context.productWindowId) {
    throw new Error("scenario ordering: fresh-initialize must run first");
  }
  const configPath = path.join(root, "wakeflow.config.json");
  const before = readFileSync(configPath, "utf8");
  const createIntent = { kind: "create", name: "feature-pod", idempotencyKey: "scenario-pod-1" };
  const previewed = await podPreview(context, createIntent);
  equal(previewed.status, "ready", previewed.blockers.join(","));
  equal(previewed.plan?.kind, "create");
  equal(previewed.next.frontier, "pod-create-apply");
  equal(readFileSync(configPath, "utf8"), before, "pod preview wrote the config");
  const created = await podApply(context, createIntent);
  equal(created.disposition, "created");
  equal(created.pod?.state, "creating");
  equal(created.next.frontier, "pod-window-registration");
  const replayed = await podApply(context, createIntent);
  equal(replayed.disposition, "already-created");
  const taken = await podPreview(context, { ...createIntent, idempotencyKey: "scenario-pod-2" });
  equal(taken.status, "blocked");
  equal(taken.blockers.includes("name-taken"), true, "name-taken blocker");
  const config = parseWakeflowConfig(JSON.parse(readFileSync(configPath, "utf8")));
  equal(config.pods.length, 2);
  equal(config.topology.windows.length, 8);
  if (created.pod === null) throw new Error("created pod missing");
  const podId = created.pod.podId;
  const windowOf = (role: string) => {
    const window = created.windows.find((entry) => entry.role === role);
    if (window === undefined) throw new Error(`pod window ${role} missing`);
    return window.windowId;
  };

  // 握手：controller、design、test 按各自根登记；产品窗口在真实 worktree 里登记并交回 git 事实。
  const controllerBinding = await registerPodWindow(
    context,
    windowOf("controller"),
    context.driver.handle("pod-controller"),
    root,
  );
  equal(controllerBinding.podName, "feature-pod");
  const designBinding = await registerPodWindow(
    context,
    windowOf("design"),
    context.driver.handle("pod-design"),
    path.join(root, "Design"),
  );
  const testBinding = await registerPodWindow(
    context,
    windowOf("test"),
    context.driver.handle("pod-test"),
    path.join(root, "Test"),
  );
  // 用真实意图摘要，让拒绝落在 worktree 检查而不是意图漂移上（worktree 检查先于会话检查）。
  const productInspection = (
    await call(context, WINDOW_BINDING_CONTRACT.name, {
      root,
      operation: "inspect",
      windowId: windowOf("product"),
    })
  ).structuredContent as { readonly launchIntent: { readonly intentDigest: string } };
  // 会话证据先到位，让拒绝只剩 worktree 回执缺席这一个原因（会话在窗口根启动）。
  const missingWorktreeHandle = context.driver.handle("pod-product-nowt");
  await observeHostHook(context, "SessionStart", {
    sessionId: missingWorktreeHandle,
    cwd: context.workspace.productPath,
  });
  const missingWorktree = await context.connection.client.callTool({
    name: WINDOW_BINDING_CONTRACT.name,
    arguments: {
      root,
      operation: "register",
      windowId: windowOf("product"),
      observation: {
        handle: { kind: context.driver.handleKind, value: missingWorktreeHandle },
        launchIntentDigest: productInspection.launchIntent.intentDigest,
        observedAt: new Date().toISOString(),
        ...locatorObservation(missingWorktreeHandle),
      },
    },
  });
  equal(missingWorktree.isError, true, "a worktree pod product window needs git facts");
  equal(
    scenarioToolText(missingWorktree).includes("worktree-receipt-required"),
    true,
    scenarioToolText(missingWorktree),
  );
  const { checkout, branch: podBranch } = podCheckoutOf(context, "feature-pod");
  gitInProduct(context, "commit", "--quiet", "--allow-empty", "-m", "pod baseline");
  gitInProduct(context, "worktree", "add", "--quiet", checkout, "-b", podBranch);
  const worktree = {
    porcelain: gitInProduct(context, "-C", checkout, "worktree", "list", "--porcelain"),
    commonDir: gitInProduct(context, "-C", checkout, "rev-parse", "--git-common-dir").trim(),
  };
  const productHandle = context.driver.handle("pod-product");
  const productBinding = await registerPodWindow(
    context,
    windowOf("product"),
    productHandle,
    checkout,
    worktree,
  );
  equal(productBinding.worktree?.branch, podBranch);
  const readyState = await call(context, POD_CONTRACT.name, {
    root,
    mode: "recover",
    podId,
  });
  assertNoPrivatePath(context, readyState);
  const ready = readyState.structuredContent as PodMutation;
  equal(ready.disposition, "healthy");
  equal(ready.pod?.state, "ready");
  equal(ready.worktrees[0]?.receipt, "present");

  // 一 pod 一 Demand：第二个包在同一 pod 上被拒，primary 上仍可创建。
  const first = await publishScenarioPackage(context, "Pod scenario requirement");
  const second = await publishScenarioPackage(context, "Pod scenario second requirement");
  const demandPreview = await previewDemandOn(context, first.requirementId, podId);
  equal(demandPreview.status, "ready", demandPreview.blockers.join(","));
  const demandApplied = await call(context, CREATE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    requirementId: first.requirementId,
    podId,
    demand: {
      title: "Pod scenario demand",
      goal: "Advance one requirement inside a worktree pod.",
      completionDefinition: "The implementation result is imported from the pod's worktree.",
    },
    planDigest: demandPreview.planDigest,
  });
  const podDemandId = (
    demandApplied.structuredContent as { readonly publication: { readonly demandId: string } }
  ).publication.demandId;
  const busy = await previewDemandOn(context, second.requirementId, podId);
  equal(busy.status, "blocked");
  equal(busy.blockers.includes(`pod-busy:${podDemandId}`), true, busy.blockers.join(","));
  const primaryFree = await previewDemandOn(context, second.requirementId);
  equal(primaryFree.status, "ready", primaryFree.blockers.join(","));

  // 任务只能派给本 pod 的产品窗口；投递 prompt 带 pod 名与相对 worktree 的工作区根。
  context.demandId = podDemandId;
  const planRequest = {
    root,
    demandId: podDemandId,
    idempotencyKey: "scenario-pod-plan-1",
    expectedStreamRevision: 1,
    taskPackage: {
      assignment: { repositoryId: context.repositoryId, windowId: windowOf("product") },
      workType: "implementation",
      objective: "在 pod 的 worktree 里实现最小切片",
      confirmedContext: ["Demand 权威已发布"],
      selectedAuthorityMemberRefs: first.memberRefs,
      boundaries: { inScope: ["最小切片"], outOfScope: ["合并回主线"], forbidden: ["动主检出"] },
      completionExpectations: ["聚焦检查通过"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "pod-slice",
          claim: "最小切片满足需求设计",
          probe: "运行聚焦检查",
          expected: "检查通过",
          requirementRef: {
            recordDigest: first.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: null,
      sectionAnchors: ["goal"],
    },
  };
  const mismatched = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      ...planRequest,
      idempotencyKey: "scenario-pod-plan-mismatch",
      taskPackage: {
        ...planRequest.taskPackage,
        assignment: { repositoryId: context.repositoryId, windowId: context.productWindowId },
      },
    },
  });
  equal(mismatched.isError, true, "a primary product window cannot serve a pod Demand");
  equal(
    scenarioToolText(mismatched).includes("assignment-window-pod-mismatch"),
    true,
    `pod mismatch rejection: ${scenarioToolText(mismatched).slice(0, 180)}`,
  );
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, planRequest);
  const plannedResult = planned.structuredContent as {
    readonly targetTask: { readonly targetTaskId: string; readonly taskPackageId: string };
  };
  const targetTaskId = plannedResult.targetTask.targetTaskId;
  const prepared = await prepareDelivery(
    context,
    "scenario-pod-prepare-1",
    await currentStreamRevision(context),
    targetTaskId,
  );
  equal(prepared.permit.prompt.includes(`feature-pod (${podId})`), true, "prompt names the pod");
  // prompt 里的工作区根相对检出给出：兄弟布局是 `../Workspace/`，Claude 的检出在仓库的 `.claude/worktrees/` 下、
  // 仓库又在工作区根里，是四层 `../`（open-items D3）。
  const workspaceFromCheckout = `${path.relative(checkout, root).split(path.sep).join("/")}/`;
  equal(
    prepared.permit.prompt.includes(workspaceFromCheckout),
    true,
    `worktree-relative workspace root ${workspaceFromCheckout}`,
  );
  equal(
    prepared.permit.prompt.includes(context.workspace.fixtureRoot),
    false,
    "prompt leaked a private path",
  );
  // worktree pod 的产品会话在检出里运行，hook 的 cwd 是检出路径而不是仓库根（§13.97 D2）。
  await recordSessionEvent(
    context,
    windowOf("product"),
    productHandle,
    "user-prompt-submit",
    prepared.permit.prompt,
    checkout,
  );
  const outcome = await recordOutcome(context, prepared.permit, "scenario-pod-outcome-1");
  equal(outcome.outcome.disposition, "accepted");

  // worktree pod 的实现结果必须带分支（隔离交付的分支规则）；回调落到 pod 的 Controller。
  mkdirSync(path.join(checkout, "artifacts", "pod"), { recursive: true });
  writeFileSync(path.join(checkout, "artifacts", "pod", "verification.txt"), "pod checks passed\n");
  const podEvidence = await recordEvidenceSelection(context, {
    kind: "test-output",
    source: {
      kind: "managed-path",
      root: { kind: "pod-worktree", podId, repositoryId: context.repositoryId },
      path: "artifacts/pod/verification.txt",
      resourceType: "file",
    },
    contentReview: "reject",
  });
  equal(podEvidence.disposition, "recorded");
  const evidence = {
    ref: `artifacts/managed-evidence/${podEvidence.evidenceId}/payload/content`,
    digest: computeSha256Digest(encodeUtf8("pod checks passed\n")),
  };
  const taskPackage = await loadTaskPackage(context, plannedResult.targetTask.taskPackageId);
  const content = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
  const revision = await currentStreamRevision(context);
  const detached = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: importRequest(
      context,
      prepared.permit,
      "scenario-pod-import-detached",
      revision,
      content,
    ),
  });
  equal(detached.isError, true, "a worktree pod result without a branch must be rejected");
  equal(
    scenarioToolText(detached).includes("worktree-branch-required"),
    true,
    `detached rejection: ${scenarioToolText(detached).slice(0, 180)}`,
  );
  const imported = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(context, prepared.permit, "scenario-pod-import-1", revision, {
      ...content,
      repositoryChange: { ...content.repositoryChange, branch: podBranch },
    }),
  );
  const importResult = imported.structuredContent as ImportResult;
  equal(importResult.status, "committed");
  equal(importResult.callback.permit.hostAction.windowId, windowOf("controller"));
  equal(
    importResult.callback.permit.prompt.includes("feature-pod"),
    true,
    "callback names the pod",
  );

  // 取消前先把待评审的结果评掉（F5.5）：返工决定不需要完成证据。
  const pendingReview = await inspectReview(context, targetTaskId);
  equal(pendingReview.reviewUnit.allowedDecisions.includes("rework"), true, "rework allowed");
  const reworked = await call(
    context,
    IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    implementationDecisionRequest(
      context,
      pendingReview,
      "rework",
      "scenario-pod-rework",
      await currentStreamRevision(context),
    ),
  );
  equal((reworked.structuredContent as DecisionResult).decision.decision, "rework");

  // 关闭第一段：Demand 仍活动 → 阻塞；取消归档后带分支处置 → closing。
  const closeIntent = (branches: readonly unknown[]) => ({ kind: "close", podId, branches });
  const active = await podPreview(context, closeIntent([]));
  equal(active.status, "blocked");
  equal(active.blockers.includes(`demand-active:${podDemandId}`), true, active.blockers.join(","));
  const reason = "Pod scenario cancels its Demand before closing the pod.";
  const cancelPreview = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: podDemandId,
    reason,
  });
  const cancelPlanned = cancelPreview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPlanned.status, "ready", cancelPlanned.blockers.join(","));
  const cancelled = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: podDemandId,
    reason,
    planDigest: cancelPlanned.planDigest,
  });
  equal((cancelled.structuredContent as { readonly disposition: string }).disposition, "cancelled");
  const missingDisposition = await podPreview(context, closeIntent([]));
  equal(
    missingDisposition.blockers.includes(`branch-disposition-missing:${context.repositoryId}`),
    true,
    "branch disposition required",
  );
  const closing = await podApply(
    context,
    closeIntent([{ repositoryId: context.repositoryId, disposition: "abandoned" }]),
  );
  equal(closing.disposition, "closing");
  equal(closing.pod?.state, "closing");
  equal(closing.next.frontier, "pod-window-decommission");

  // 关闭第二段：退役四个窗口、处置检出，然后 closed；配置与回执目录都不再有该 pod。
  const boundBlocked = await podPreview(context, closeIntent([]));
  equal(boundBlocked.blockers.filter((entry) => entry.startsWith("window-bound:")).length, 4);
  for (const [role, binding] of [
    ["product", productBinding.binding],
    ["controller", controllerBinding.binding],
    ["design", designBinding.binding],
    ["test", testBinding.binding],
  ] as const) {
    await decommissionPodWindow(context, windowOf(role), binding);
  }
  const disposal = await podPreview(context, closeIntent([]));
  equal(
    disposal.blockers.includes(`worktree-present:${context.repositoryId}`),
    true,
    "checkout still present",
  );
  gitInProduct(context, "worktree", "remove", "--force", checkout);
  const closed = await podApply(context, closeIntent([]));
  equal(closed.disposition, "closed");
  equal(closed.pod, null);
  equal(closed.retiredReceipts, 1);
  const finalConfig = parseWakeflowConfig(JSON.parse(readFileSync(configPath, "utf8")));
  equal(finalConfig.pods.length, 1);
  equal(finalConfig.topology.windows.length, 4);
  equal(
    existsSync(
      path.join(root, ".wakeflow-local", "runtime", "hosts", context.driver.hostId, "pods", podId),
    ),
    false,
    "receipt directory survived pod closure",
  );
  const unknown = await podPreview(context, closeIntent([]));
  equal(unknown.blockers.includes(`pod-unknown:${podId}`), true, "pod removed from config");
  return `create=${created.disposition}; replay=${replayed.disposition}; ready; pod-busy; plan-mismatch=rejected; prompt=worktree-relative; import=branch-required→${importResult.status}; close=${closing.disposition}→${closed.disposition}`;
}

// ---- card-09/status-and-verify 与 card-09/active-projection（能力卡 9，§13.94 D1、D3、D5） ----------

/** 工作区级十六门，按名字排序（§13.94 D3；window-runtime-projection 见 §13.111；artifact-older-than-stream 见 1.2 批 D′ C11）。 */
const WORKSPACE_GATE_NAMES = Object.freeze([
  "active-projection",
  "append-candidates-clear",
  "artifact-older-than-stream",
  "board-consistency",
  "config-authority",
  "demand-root-audit",
  "evidence-integrity",
  "host-hook-channel",
  "host-settings-assets",
  "ledger-layout",
  "local-layout",
  "pod-execution-location",
  "runtime-artifact",
  "window-identity",
  "window-runtime-projection",
  "work-claims",
]);

/** 投影文件的标记（§13.94 D5）：工作区页带 active，Demand 页带 demand。 */
const PROJECTION_MARKER_PATTERN =
  /<!-- wakeflow:(active|demand)-projection:v1:(sha256:[0-9a-f]{64}) -->/u;

interface StatusView {
  readonly overall: string;
  readonly config: { readonly windows: number };
  readonly board: {
    readonly counts: {
      readonly pending: number;
      readonly parked: number;
      readonly claimed: number;
      readonly withdrawn: number;
      readonly archived: number;
    };
    readonly pending: readonly { readonly requirementId: string }[];
  };
  readonly demands: readonly {
    readonly demandId: string;
    readonly lifecycle: string | null;
    readonly podId: string | null;
  }[];
  readonly windows: readonly {
    readonly windowId: string;
    readonly identity: string;
    readonly bindingId: string | null;
    readonly claim: {
      readonly status: string;
      readonly demandId: string | null;
      readonly deliveryId: string | null;
      readonly generation: number | null;
    };
  }[];
  readonly claims: readonly {
    readonly windowId: string;
    readonly claimId: string;
    readonly demandId: string;
    readonly deliveryId: string;
    readonly generation: number;
    readonly orphan: boolean;
  }[];
  readonly pods: readonly {
    readonly podId: string;
    readonly placement: string;
    readonly state: string;
    readonly activeDemandId: string | null;
    readonly worktrees: readonly {
      readonly repositoryId: string;
      readonly receipt: string;
      readonly disposal: unknown;
    }[];
  }[];
  readonly repositories: readonly {
    readonly repositoryId: string;
    readonly status: string;
    readonly head: string | null;
    readonly branch: string | null;
    readonly detached: boolean;
    readonly worktrees: readonly {
      readonly name: string;
      readonly branch: string | null;
      readonly prunable: boolean;
    }[];
  }[];
  readonly hooks: readonly {
    readonly hostId: string;
    readonly directory: string;
    readonly skipped: number;
  }[];
  readonly unmergedAccepted: readonly unknown[];
  readonly projection: {
    readonly status: string;
    readonly targets: readonly {
      readonly resourcePath: string;
      readonly status: string;
      readonly reason: string | null;
    }[];
    readonly wayOut?: string;
  };
  readonly policy: Readonly<Record<string, number>>;
  readonly route: null | {
    readonly demandId: string;
    readonly disposition: string;
    readonly frontiers: readonly { readonly kind: string }[];
  };
  readonly archive: null | { readonly demandId: string; readonly outcome: string };
  readonly next: { readonly frontier: string | null; readonly owner?: string | null };
  readonly nextActions: readonly { readonly reason: string; readonly subject: string | null }[];
}

interface VerifyGateView {
  readonly name: string;
  readonly status: string;
  readonly code: string | null;
}

interface VerifyView {
  readonly ok: boolean;
  readonly summary: { readonly pass: number; readonly fail: number; readonly unavailable: number };
  readonly gates: readonly VerifyGateView[];
  readonly demand: null | {
    readonly status: string;
    readonly gates: readonly {
      readonly gate: string;
      readonly status: string;
      readonly detail: string | null;
    }[];
  };
  readonly repairsApplied: boolean;
  readonly next: { readonly frontier: string | null; readonly blockers: readonly string[] };
}

interface PodWindowBinding {
  readonly bindingId: string;
  readonly bindingDigest: string;
}

interface ReadyPod {
  readonly podId: string;
  readonly name: string;
  readonly branch: string;
  readonly checkout: string;
  readonly handles: readonly string[];
  readonly windowOf: (role: string) => string;
  /** 四次握手登记得到的绑定：card-11 关闭这个 pod 时据此退役窗口。 */
  readonly bindingOf: (role: string) => PodWindowBinding;
}

interface ObservationScenarioState {
  readonly pod: ReadyPod;
  readonly demandId: string;
  /** card-10 取消归档的 pod Demand：带它调用 status 得到归档回执。 */
  readonly archivedDemandId: string;
  readonly deliveryId: string;
}

async function readStatus(
  context: ScenarioContext,
  demandId?: string,
): Promise<{ readonly view: StatusView; readonly json: string }> {
  const result = await call(context, STATUS_CONTRACT.name, {
    root: context.workspace.workspacePath,
    ...(demandId === undefined ? {} : { demandId }),
  });
  assertNoPrivatePath(context, result);
  return {
    view: result.structuredContent as StatusView,
    json: JSON.stringify(result.structuredContent),
  };
}

async function readVerify(context: ScenarioContext, demandId?: string): Promise<VerifyView> {
  const result = await call(context, VERIFY_CONTRACT.name, {
    root: context.workspace.workspacePath,
    ...(demandId === undefined ? {} : { demandId }),
  });
  assertNoPrivatePath(context, result);
  return result.structuredContent as VerifyView;
}

function gateOf(view: VerifyView, name: string): VerifyGateView {
  const gate = view.gates.find((entry) => entry.name === name);
  if (gate === undefined) throw new Error(`verify lacks the ${name} gate`);
  return gate;
}

function failingGatesText(view: VerifyView): string {
  return view.gates
    .filter((gate) => gate.status !== "pass")
    .map((gate) => `${gate.name}:${gate.status}:${gate.code ?? ""}`)
    .join(",");
}

function resourceAbsolutePath(context: ScenarioContext, ref: string): string {
  return path.join(context.workspace.workspacePath, ...ref.split("/"));
}

/**
 * pod 产品窗口的检出位置与分支（open-items D3）。检出在仓库自己的 `.claude/worktrees/<名字>` 下、分支
 * `worktree-<名字>`——助手与 `claude --worktree` 实际产生的布局，嵌套在仓库里而仓库又嵌套在工作区根里。
 */
function podCheckoutOf(
  context: ScenarioContext,
  podName: string,
): { readonly checkout: string; readonly branch: string } {
  return {
    checkout: path.join(
      context.workspace.productPath,
      ".claude",
      "worktrees",
      `wakeflow-${podName}`,
    ),
    branch: `worktree-wakeflow-${podName}`,
  };
}

/** 经公共工具建一个 worktree pod 并带到 ready：四个窗口握手，产品窗口在真实 worktree 里交回 git 事实。 */
async function createReadyPod(
  context: ScenarioContext,
  spec: {
    readonly name: string;
    readonly idempotencyKey: string;
    readonly handlePrefix: string;
  },
): Promise<ReadyPod> {
  const root = context.workspace.workspacePath;
  const created = await podApply(context, {
    kind: "create",
    name: spec.name,
    idempotencyKey: spec.idempotencyKey,
  });
  equal(created.disposition, "created");
  if (created.pod === null) throw new Error("created pod missing");
  const podId = created.pod.podId;
  const windowOf = (role: string) => {
    const window = created.windows.find((entry) => entry.role === role);
    if (window === undefined) throw new Error(`pod window ${role} missing`);
    return window.windowId;
  };
  const handleOf = (role: string) => context.driver.handle(`${spec.handlePrefix}-${role}`);
  const bindings = new Map<string, PodWindowBinding>();
  const register = async (
    role: string,
    cwd: string,
    worktree?: Parameters<typeof registerPodWindow>[4],
  ) => {
    const registered = await registerPodWindow(
      context,
      windowOf(role),
      handleOf(role),
      cwd,
      worktree,
    );
    bindings.set(role, registered.binding);
  };
  await register("controller", root);
  await register("design", path.join(root, "Design"));
  await register("test", path.join(root, "Test"));
  const { checkout, branch } = podCheckoutOf(context, spec.name);
  gitInProduct(context, "worktree", "add", "--quiet", checkout, "-b", branch);
  await register("product", checkout, {
    porcelain: gitInProduct(context, "-C", checkout, "worktree", "list", "--porcelain"),
    commonDir: gitInProduct(context, "-C", checkout, "rev-parse", "--git-common-dir").trim(),
  });
  const recovered = await call(context, POD_CONTRACT.name, {
    root,
    mode: "recover",
    podId,
  });
  equal((recovered.structuredContent as PodMutation).pod?.state, "ready");
  return {
    podId,
    name: spec.name,
    branch,
    checkout,
    handles: ["controller", "design", "test", "product"].map(handleOf),
    windowOf,
    bindingOf: (role: string) => {
      const binding = bindings.get(role);
      if (binding === undefined) throw new Error(`pod window ${role} binding missing`);
      return binding;
    },
  };
}

/** 在 pod 上认领一个新需求包、规划实现任务并准备投递：产品窗口由此持有一份工作声明。 */
async function createObserveDemand(
  context: ScenarioContext,
  pod: ReadyPod,
): Promise<{ readonly demandId: string; readonly deliveryId: string }> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const requirement = await publishScenarioPackage(context, "Observation scenario requirement");
  const preview = await previewDemandOn(context, requirement.requirementId, pod.podId);
  equal(preview.status, "ready", preview.blockers.join(","));
  const applied = await call(context, CREATE_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    requirementId: requirement.requirementId,
    podId: pod.podId,
    demand: {
      title: "Pod scenario demand",
      goal: "Advance one requirement inside a worktree pod.",
      completionDefinition: "The implementation result is imported from the pod's worktree.",
    },
    planDigest: preview.planDigest,
  });
  const demandId = (
    applied.structuredContent as { readonly publication: { readonly demandId: string } }
  ).publication.demandId;
  context.demandId = demandId;
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    root,
    demandId,
    idempotencyKey: "scenario-observe-plan-1",
    expectedStreamRevision: 1,
    taskPackage: {
      assignment: { repositoryId: context.repositoryId, windowId: pod.windowOf("product") },
      workType: "implementation",
      objective: "在观察场景的 pod worktree 里实现最小切片",
      confirmedContext: ["Demand 权威已发布"],
      selectedAuthorityMemberRefs: requirement.memberRefs,
      boundaries: { inScope: ["最小切片"], outOfScope: ["合并回主线"], forbidden: ["动主检出"] },
      completionExpectations: ["聚焦检查通过"],
      commitExpectation: "leave-uncommitted",
      acceptanceAnchors: [
        {
          anchorId: "observe-slice",
          claim: "最小切片满足需求设计",
          probe: "运行聚焦检查",
          expected: "检查通过",
          requirementRef: {
            recordDigest: requirement.recordDigest,
            sectionAnchor: "acceptance-criteria",
            itemId: "ac-1",
          },
        },
      ],
      lineage: null,
      sectionAnchors: ["goal"],
    },
  });
  const targetTaskId = (
    planned.structuredContent as { readonly targetTask: { readonly targetTaskId: string } }
  ).targetTask.targetTaskId;
  const prepared = await prepareDelivery(
    context,
    "scenario-observe-prepare-1",
    await currentStreamRevision(context),
    targetTaskId,
  );
  return { demandId, deliveryId: prepared.permit.deliveryId };
}

/** D1：overall、pod 段、窗口身份与声明、hook 通道、投影新鲜度、Demand 摘要与 next。 */
function assertStatusWorkspace(
  context: ScenarioContext,
  view: StatusView,
  state: ObservationScenarioState,
): void {
  const { pod, demandId, deliveryId } = state;
  equal(view.overall, "active");
  equal(view.route, null);
  equal(view.archive, null);
  // Source composition has no artifact manifest; that limitation precedes operational suggestions.
  deepEqual(view.nextActions[0], {
    owner: "user",
    tool: null,
    reason: "runtime-artifact-unavailable",
    subject: null,
  });
  deepEqual(view.nextActions[1], {
    owner: "controller",
    tool: "wakeflow_register_window_binding",
    reason: "pod-window-registration",
    subject: context.designWindowId,
  });
  equal(view.nextActions[2]?.reason, "implementation-host-effect-execution");
  equal(view.nextActions[2]?.subject, demandId);
  equal(view.next.frontier, "runtime-artifact-unavailable");
  equal(view.pods.length, 2);
  const primary = view.pods.find((entry) => entry.placement === "primary");
  const worktreePod = view.pods.find((entry) => entry.podId === pod.podId);
  if (primary === undefined || worktreePod === undefined) throw new Error("status lacks a pod");
  equal(primary.worktrees.length, 0, "primary pod runs in the main checkout");
  equal(worktreePod.placement, "worktree");
  equal(worktreePod.state, "ready");
  equal(worktreePod.activeDemandId, demandId);
  deepEqual(worktreePod.worktrees, [
    { repositoryId: context.repositoryId, receipt: "present", disposal: null },
  ]);
  equal(view.windows.length, view.config.windows);
  // primary 的 design 窗口从未握手：它是唯一的未登记窗口，其余七个都已登记。
  deepEqual(
    view.windows.filter((window) => window.identity === "unregistered").map((w) => w.windowId),
    [context.designWindowId],
  );
  equal(view.windows.filter((window) => window.identity === "registered").length, 7);
  const productWindow = view.windows.find((window) => window.windowId === pod.windowOf("product"));
  equal(productWindow?.identity, "registered");
  deepEqual(productWindow?.claim, { status: "held", demandId, deliveryId, generation: 1 });
  equal(view.hooks.find((host) => host.hostId === context.driver.hostId)?.directory, "private");
  equal(
    view.hooks.every((host) => host.skipped === 0),
    true,
    "hook channels are clean",
  );
  equal(view.projection.status, "current");
  const demand = view.demands.find((entry) => entry.demandId === demandId);
  equal(demand?.lifecycle, "active");
  equal(demand?.podId, pod.podId);
  equal(view.unmergedAccepted.length, 0);
}

/** D7：policy 段原样报告各自模块导出的常量；脱敏边界含每个绑定句柄。 */
function assertStatusPolicyAndPrivacy(
  context: ScenarioContext,
  status: { readonly view: StatusView; readonly json: string },
  state: ObservationScenarioState,
): void {
  deepEqual(status.view.policy, {
    deliveryLandingSilenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
    deliveryRearmLimit: DELIVERY_REARM_LIMIT,
    workClaimGenerationLimit: MAXIMUM_WORK_CLAIM_GENERATION,
    workClaimRecoveryWindowMilliseconds: WORK_CLAIM_RECOVERY_WINDOW_MILLISECONDS,
    // 回调复用投递的落地静默与声明代际上限（S5）。
    targetResultCallbackSilenceMilliseconds: DELIVERY_LANDING_SILENCE_MILLISECONDS,
    targetResultCallbackGenerationLimit: MAXIMUM_WORK_CLAIM_GENERATION,
    demandReworkEscalationThreshold: DEMAND_REWORK_ESCALATION_THRESHOLD,
    // §13.97 D7 e：hook 记录只按龄保留，保留天数由 policy 段原样报出。
    hostHookRetentionMilliseconds: HOST_HOOK_RETENTION_MILLISECONDS,
  });
  const handles = [
    ...state.pod.handles,
    context.productHandle,
    context.testHandle,
    context.controllerHandle,
  ];
  for (const handle of handles) {
    if (handle !== undefined) equal(status.json.includes(handle), false, "status leaked a handle");
  }
  equal(status.json.includes(state.pod.checkout), false, "status leaked the worktree path");
}

/** 看板计数与待认领列表和 `wakeflow_inspect_board` 的 list 视图一致。 */
async function assertStatusBoard(context: ScenarioContext, view: StatusView): Promise<void> {
  const listed = await call(context, INSPECT_BOARD_CONTRACT.name, {
    root: context.workspace.workspacePath,
    view: "list",
  });
  const board = listed.structuredContent as {
    readonly counts: StatusView["board"]["counts"];
    readonly packages: readonly { readonly requirementId: string; readonly status: string }[];
  };
  deepEqual(view.board.counts, board.counts);
  deepEqual(
    view.board.pending.map((entry) => entry.requirementId).sort(),
    board.packages
      .filter((entry) => entry.status === "pending")
      .map((entry) => entry.requirementId)
      .sort(),
  );
  equal(view.board.counts.claimed >= 1 && view.board.counts.pending >= 1, true, "board has both");
}

/** claims[] 与 window-work-claims 目录下的声明文件逐项一致；唯一的声明由 pod 产品窗口持有。 */
function assertStatusClaims(
  context: ScenarioContext,
  view: StatusView,
  state: ObservationScenarioState,
): void {
  const directory = resourceAbsolutePath(context, WORK_CLAIMS_ROOT_REF);
  const fromFiles = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => {
      const claim = JSON.parse(readFileSync(path.join(directory, name), "utf8")) as {
        readonly windowId: string;
        readonly claimId: string;
        readonly holder: {
          readonly demandId: string;
          readonly deliveryId: string;
          readonly generation: number;
        };
      };
      return `${claim.windowId}|${claim.claimId}|${claim.holder.demandId}|${claim.holder.deliveryId}|${claim.holder.generation}`;
    });
  const fromStatus = view.claims
    .map((c) => `${c.windowId}|${c.claimId}|${c.demandId}|${c.deliveryId}|${c.generation}`)
    .sort();
  deepEqual(fromStatus, fromFiles, "claims[] must mirror the claim files");
  equal(view.claims.length, 1);
  equal(view.claims[0]?.windowId, state.pod.windowOf("product"));
  equal(view.claims[0]?.demandId, state.demandId);
  equal(view.claims[0]?.orphan, false);
  equal(
    existsSync(resourceAbsolutePath(context, workClaimRef(state.pod.windowOf("product")))),
    true,
  );
}

/** D2：仓库事实来自指针文件：HEAD、当前分支、登记的 worktree 与 prunable。 */
function assertStatusRepositories(context: ScenarioContext, view: StatusView, pod: ReadyPod): void {
  equal(view.repositories.length, 1);
  const repository = view.repositories[0];
  if (repository === undefined) throw new Error("status lacks the product repository");
  equal(repository.repositoryId, context.repositoryId);
  equal(repository.status, "observed");
  equal(repository.head, gitInProduct(context, "rev-parse", "HEAD").trim());
  equal(repository.branch, gitInProduct(context, "rev-parse", "--abbrev-ref", "HEAD").trim());
  equal(repository.detached, false);
  deepEqual(repository.worktrees, [
    { name: path.basename(pod.checkout), branch: pod.branch, prunable: false },
  ]);
}

/** 带 demandId：活动 Demand 附 Route，其首个前沿就是 nextActions 为它列出的前沿；归档 Demand 附归档回执。 */
async function assertStatusRoutes(
  context: ScenarioContext,
  view: StatusView,
  state: ObservationScenarioState,
): Promise<string> {
  const active = (await readStatus(context, state.demandId)).view;
  if (active.route === null) throw new Error("active Demand has no route");
  equal(active.route.demandId, state.demandId);
  equal(active.route.disposition, "work-available");
  equal(active.archive, null);
  const frontier = active.route.frontiers[0]?.kind ?? null;
  equal(frontier, "implementation-host-effect-execution");
  equal(active.next.frontier, frontier);
  const action = view.nextActions.find((entry) => entry.subject === state.demandId);
  equal(action?.reason, frontier, "nextActions must list the Demand's first frontier");
  const archived = (await readStatus(context, state.archivedDemandId)).view;
  equal(archived.route, null);
  equal(archived.archive?.demandId, state.archivedDemandId);
  equal(archived.archive?.outcome, "cancelled");
  equal(archived.next.frontier, null);
  return `route=${frontier}; archive=${archived.archive?.outcome}`;
}

/** Source runtime identity stays unavailable; a malformed hook adds a distinct failure. */
async function assertVerifyGates(
  context: ScenarioContext,
  state: ObservationScenarioState,
): Promise<string> {
  const clean = await readVerify(context);
  deepEqual(
    clean.gates.map((gate) => gate.name),
    WORKSPACE_GATE_NAMES,
  );
  equal(clean.ok, false, failingGatesText(clean));
  deepEqual(clean.summary, { pass: 15, fail: 0, unavailable: 1 });
  equal(gateOf(clean, "runtime-artifact").code, "manifest-unavailable,window-runtime-unverified:7");
  equal(clean.repairsApplied, false);
  equal(clean.demand, null);
  equal(clean.next.frontier, "runtime-artifact-unavailable");
  // 宿主资产由初始化按传输发布（桌面会话传输只有桌面助手），字节与设置条目都 current（无码）。
  equal(gateOf(clean, "host-settings-assets").code, null, "host assets are current");
  equal(gateOf(clean, "window-identity").code, "unregistered:1", "unregistered is not damage");
  // 带 demandId：demand.gates 原样复用 demand 切片的门（D3，不改名）。它们是完成预检的语义，
  // 所以在飞投递让 work-claims-released 报出持有声明的窗口；这不影响工作区级的 ok。
  const withDemand = await readVerify(context, state.demandId);
  equal(withDemand.demand?.status, "current");
  const demandGates = withDemand.demand?.gates ?? [];
  deepEqual(
    demandGates.filter((gate) => gate.status !== "pass").map((gate) => gate.gate),
    ["work-claims-released", "requirement-coverage"],
    JSON.stringify(demandGates),
  );
  equal(
    demandGates.find((gate) => gate.gate === "work-claims-released")?.detail,
    state.pod.windowOf("product"),
  );
  equal(
    demandGates
      .find((gate) => gate.gate === "requirement-coverage")
      ?.detail?.startsWith("uncovered:"),
    true,
  );
  equal(withDemand.ok, false, "runtime identity remains unavailable independently of Demand gates");

  const stray = path.join(
    resourceAbsolutePath(context, hostHookObservationsRootRef(context.driver.hostId)),
    "not-a-hook-record.json",
  );
  writeFileSync(stray, "{}\n", { mode: 0o600 });
  const broken = await readVerify(context);
  const hookGate = gateOf(broken, "host-hook-channel");
  equal(hookGate.status, "fail");
  equal(hookGate.code, `${context.driver.hostId}:skipped-1`);
  equal(broken.ok, false);
  // §13.94：只有 hook 通道一门失败。投影指纹有意忽略本地运行时（D5），所以 active-projection 仍 pass。
  deepEqual(
    broken.gates.filter((gate) => gate.status !== "pass").map((gate) => [gate.name, gate.code]),
    [
      ["host-hook-channel", `${context.driver.hostId}:skipped-1`],
      ["runtime-artifact", "manifest-unavailable,window-runtime-unverified:7"],
    ],
  );
  deepEqual(broken.summary, { pass: 14, fail: 1, unavailable: 1 });
  equal(broken.next.frontier, "runtime-artifact-unavailable");
  deepEqual(broken.next.blockers, ["host-hook-channel:fail", "runtime-artifact:unavailable"]);
  equal((await readStatus(context)).view.overall, "degraded", "skipped hook records degrade");
  rmSync(stray);
  const restored = await readVerify(context);
  equal(restored.ok, false, failingGatesText(restored));
  deepEqual(restored.summary, { pass: 15, fail: 0, unavailable: 1 });
  return `verify=15/0/1 (source manifest and peer runtime unverified); demand gates=work-claims-released+requirement-coverage fail; hook-file→host-hook-channel=fail(${hookGate.code}) summary=14/1/1 overall=degraded; removed→15/0/1`;
}

async function scenarioStatusAndVerify(context: ScenarioContext): Promise<string> {
  if (!context.demandId || !context.designWindowId) {
    throw new Error("scenario ordering: pod-lifecycle must run first");
  }
  // card-10 结束时 feature-pod 已关闭、其 Demand 已取消归档（context.demandId）：这里按同一条公共工具路径
  // 再建一个 ready 的 worktree pod，在其上认领、规划并准备投递，得到"两个 pod、活动 Demand、worktree 回执"。
  const archivedDemandId = context.demandId;
  const pod = await createReadyPod(context, {
    name: "observe-pod",
    idempotencyKey: "scenario-pod-observe",
    handlePrefix: "observe",
  });
  const demand = await createObserveDemand(context, pod);
  const state: ObservationScenarioState = {
    pod,
    demandId: demand.demandId,
    archivedDemandId,
    deliveryId: demand.deliveryId,
  };
  context.observe = state;
  const status = await readStatus(context);
  assertStatusWorkspace(context, status.view, state);
  assertStatusPolicyAndPrivacy(context, status, state);
  await assertStatusBoard(context, status.view);
  assertStatusClaims(context, status.view, state);
  assertStatusRepositories(context, status.view, pod);
  const routes = await assertStatusRoutes(context, status.view, state);
  const verify = await assertVerifyGates(context, state);
  return `overall=${status.view.overall}; pods=2 (${pod.name} ready/present); windows=7 registered+1 unregistered; claims=1=files; repository=head+worktree; policy=constants; ${routes}; ${verify}`;
}

interface ProjectionTarget {
  readonly ref: string;
  readonly kind: "active" | "demand";
  readonly path: string;
}

function projectionTargetsOf(
  context: ScenarioContext,
  demandIdText: string,
): readonly ProjectionTarget[] {
  const demandId = parseWakeflowDurableIdOfKind(demandIdText, "demand");
  const refs: readonly { readonly ref: string; readonly kind: ProjectionTarget["kind"] }[] = [
    { ref: WAKEFLOW_ACTIVE_WORKSPACE_INDEX_REF, kind: "active" },
    { ref: WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF, kind: "active" },
    { ref: demandProjectionIndexRef(demandId), kind: "demand" },
    { ref: demandProjectionProgressRef(demandId), kind: "demand" },
  ];
  return refs.map((target) => ({ ...target, path: resourceAbsolutePath(context, target.ref) }));
}

function projectionMarkerOf(
  text: string,
): { readonly kind: string; readonly fingerprint: string } | null {
  const match = PROJECTION_MARKER_PATTERN.exec(text);
  return match === null ? null : { kind: match[1] ?? "", fingerprint: match[2] ?? "" };
}

/** 每份目标都在、都带标记且种类正确；返回各自的指纹。 */
function readProjectionFingerprints(targets: readonly ProjectionTarget[]): readonly string[] {
  return targets.map((target) => {
    equal(existsSync(target.path), true, `${target.ref} missing`);
    const marker = projectionMarkerOf(readFileSync(target.path, "utf8"));
    if (marker === null) throw new Error(`${target.ref} lacks the projection marker`);
    equal(marker.kind, target.kind, target.ref);
    return marker.fingerprint;
  });
}

/** workspace-current-status.md 的 pod 段：配置里的两个 pod 各一行，worktree pod 带活动 Demand 与回执。 */
function assertPodSection(context: ScenarioContext, state: ObservationScenarioState): void {
  const config = parseWakeflowConfig(
    JSON.parse(
      readFileSync(path.join(context.workspace.workspacePath, "wakeflow.config.json"), "utf8"),
    ),
  );
  equal(config.pods.length, 2);
  const text = readFileSync(
    resourceAbsolutePath(context, WAKEFLOW_ACTIVE_WORKSPACE_STATUS_REF),
    "utf8",
  );
  // D5 的 pod 段：每个 pod 一行，行里有名字、标识、位置与生命周期；worktree pod 的行还带活动 Demand 与回执。
  const rows = text.split("\n").filter((line) => line.startsWith("| "));
  for (const pod of config.pods) {
    const row = rows.find((line) => line.includes(`\`${pod.podId}\``));
    ok(row !== undefined, `pod row missing: ${pod.podId}`);
    for (const cell of [pod.name, pod.placement, pod.lifecycle]) {
      ok(row.includes(cell), `${pod.podId} row lacks ${cell}`);
    }
  }
  const worktreeRow = rows.find((line) => line.includes(`\`${state.pod.podId}\``)) ?? "";
  ok(worktreeRow.includes(`\`${state.demandId}\``), "worktree pod row lacks its active Demand");
  ok(worktreeRow.includes(": present"), "worktree pod row lacks the receipt");
}

/** 一次 Demand 变更：在 pod worktree 里登记一份受管证据（evidence 事件触发投影刷新）。 */
async function recordObserveEvidence(
  context: ScenarioContext,
  pod: ReadyPod,
  fileName: string,
  content: string,
): Promise<void> {
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const directory = path.join(pod.checkout, "artifacts", "observe");
  mkdirSync(directory, { recursive: true });
  writeFileSync(path.join(directory, fileName), content);
  const recording = await recordEvidenceSelection(context, {
    kind: "test-output",
    source: {
      kind: "managed-path",
      root: { kind: "pod-worktree", podId: pod.podId, repositoryId: context.repositoryId },
      path: `artifacts/observe/${fileName}`,
      resourceType: "file",
    },
    contentReview: "reject",
  });
  equal(recording.disposition, "recorded");
}

async function scenarioActiveProjection(context: ScenarioContext): Promise<string> {
  const state = context.observe;
  if (state === undefined) throw new Error("scenario ordering: status-and-verify must run first");
  const targets = projectionTargetsOf(context, state.demandId);
  const progress = targets[3];
  if (progress === undefined) throw new Error("projection targets incomplete");

  // 变更后：四份文件在、标记种类正确，工作区两页共用一个指纹、Demand 两页共用一个指纹，status 报 current。
  await recordObserveEvidence(context, state.pod, "round-1.txt", "observation round one\n");
  const fingerprints = readProjectionFingerprints(targets);
  equal(fingerprints[0], fingerprints[1], "workspace pages share the active fingerprint");
  equal(fingerprints[2], fingerprints[3], "demand pages share the demand fingerprint");
  const fresh = (await readStatus(context)).view;
  equal(fresh.projection.status, "current");
  deepEqual(
    fresh.projection.targets.map((target) => target.resourcePath).sort(),
    targets.map((target) => target.ref).sort(),
  );
  equal(
    fresh.projection.targets.every((target) => target.status === "current"),
    true,
  );
  assertPodSection(context, state);

  // 手写（去掉进度页的标记）后再变更：整轮零写（D5），status 报 unsafe/handwritten；verify 的门 pass 且
  // code 以 handwritten 开头，同轮被挡下的三份兄弟只在 code 里报出（D3）。
  const original = readFileSync(progress.path);
  writeFileSync(progress.path, original.toString("utf8").replace(PROJECTION_MARKER_PATTERN, ""));
  equal(projectionMarkerOf(readFileSync(progress.path, "utf8")), null);
  const before = new Map(targets.map((target) => [target.ref, readFileSync(target.path)] as const));
  await recordObserveEvidence(context, state.pod, "round-2.txt", "observation round two\n");
  for (const target of targets) {
    equal(before.get(target.ref)?.equals(readFileSync(target.path)), true, `${target.ref} written`);
  }
  const unsafe = (await readStatus(context)).view;
  equal(unsafe.projection.status, "unsafe");
  deepEqual(
    unsafe.projection.targets.find((target) => target.resourcePath === progress.ref),
    { resourcePath: progress.ref, status: "unsafe", reason: "handwritten" },
  );
  equal(unsafe.projection.targets.filter((target) => target.status === "stale").length, 3);
  // 1.4.12 批 E2a（L12 D1，L01 F9）：手写的页面挡住整轮，维护修不了被挡下的兄弟页，status 不再点名维护；出路归
  // 使用者，写在投影一节里。动作表的头总是 runtime-artifact-unavailable（链没有制品），这里读整张表。
  const unsafeReasons = unsafe.nextActions.map((action) => action.reason);
  equal(unsafeReasons.includes("workspace-maintenance"), false, unsafeReasons.join(","));
  equal(unsafeReasons.at(-1), "projection-page-unsafe", unsafeReasons.join(","));
  equal(unsafe.projection.wayOut?.includes("marker") ?? false, true, unsafe.projection.wayOut);
  const unsafeVerify = await readVerify(context);
  const projectionGate = gateOf(unsafeVerify, "active-projection");
  equal(projectionGate.status, "pass");
  equal(projectionGate.code, "handwritten,blocked:3");
  equal(unsafeVerify.ok, false, failingGatesText(unsafeVerify));
  deepEqual(unsafeVerify.summary, { pass: 15, fail: 0, unavailable: 1 });

  // 恢复标记后再变更：重建为 current，四份文件都换了字节。
  writeFileSync(progress.path, original);
  await recordObserveEvidence(context, state.pod, "round-3.txt", "observation round three\n");
  const rebuilt = (await readStatus(context)).view;
  equal(rebuilt.projection.status, "current");
  equal(rebuilt.projection.wayOut, undefined);
  equal(
    rebuilt.nextActions.some((action) => action.reason === "projection-page-unsafe"),
    false,
  );
  readProjectionFingerprints(targets);
  for (const target of targets) {
    equal(before.get(target.ref)?.equals(readFileSync(target.path)), false, `${target.ref} stale`);
  }
  const currentVerify = await readVerify(context);
  equal(gateOf(currentVerify, "active-projection").code, null);
  equal(currentVerify.ok, false, failingGatesText(currentVerify));
  deepEqual(currentVerify.summary, { pass: 15, fail: 0, unavailable: 1 });
  assertPodSection(context, state);
  return `evidence→4 files current; handwritten→zero-write, status=unsafe/handwritten, gate=pass(${projectionGate.code}); restored→current; pod section=2 pods`;
}

/** primary pod 上新建的 Demand：需求包、唯一的实现目标与包的权威摘要（评审分支与测试分支场景共用）。 */
interface PrimaryDemandBranch {
  readonly demandId: string;
  readonly requirementId: string;
  readonly targetTaskId: string;
  readonly taskPackageId: string;
  readonly recordDigest: string;
  readonly memberRefs: readonly string[];
}

/**
 * 在 primary pod 上发布需求包并认领，规划唯一的实现目标（open-items D4 的评审 / 测试分支场景共用）。
 * card-04 的原 Demand 已取消归档、card-10 已证明 primary 可认领；调用方保证上一个 Demand 已完成。
 */
async function createPrimaryDemand(
  context: ScenarioContext,
  options: Readonly<{
    readonly title: string;
    readonly keyPrefix: string;
    readonly objective: string;
    readonly anchorId: string;
    readonly testingDecision?: Readonly<{ readonly mode: string; readonly summary: string }>;
    /** 需求包的类型与草稿路径；缺省是用场景草稿发布的 requirement 包。 */
    readonly packageOverrides?: Readonly<Record<string, unknown>>;
    /** 任务包引用的章节；缺省是 requirement 包的 goal。 */
    readonly sectionAnchors?: readonly string[];
  }>,
): Promise<PrimaryDemandBranch> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId || !context.productWindowId) {
    throw new Error("scenario ordering: window-replace must run first");
  }
  const requirement = await publishScenarioPackage(
    context,
    options.title,
    options.testingDecision ?? CONTROLLER_ONLY_TESTING,
    options.packageOverrides,
  );
  const demandRequest = {
    root,
    requirementId: requirement.requirementId,
    demand: {
      title: `${options.title} demand`,
      goal: "Drive one implementation target through the branch this scenario exercises.",
      completionDefinition:
        "The implementation result is accepted and the testing decision is closed.",
    },
  };
  const preview = await call(context, CREATE_DEMAND_CONTRACT.name, {
    ...demandRequest,
    mode: "preview",
  });
  const plan = preview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(plan.status, "ready", plan.blockers.join(","));
  const applied = await call(context, CREATE_DEMAND_CONTRACT.name, {
    ...demandRequest,
    mode: "apply",
    planDigest: plan.planDigest,
  });
  assertNoPrivatePath(context, applied);
  const demandId = (
    applied.structuredContent as { readonly publication: { readonly demandId: string } }
  ).publication.demandId;
  context.demandId = demandId;
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    root,
    demandId,
    idempotencyKey: `${options.keyPrefix}-plan-1`,
    expectedStreamRevision: 1,
    taskPackage: {
      assignment: { repositoryId: context.repositoryId, windowId: context.productWindowId },
      workType: "implementation",
      objective: options.objective,
      confirmedContext: ["Demand 权威已发布"],
      selectedAuthorityMemberRefs: requirement.memberRefs,
      boundaries: {
        inScope: ["最小切片"],
        outOfScope: ["投递与宿主效果"],
        forbidden: ["直接调用宿主发送能力"],
      },
      completionExpectations: ["聚焦检查通过"],
      commitExpectation: "leave-uncommitted",
      // 两条验收标准都由实现锚点覆盖：controller-only 的 Demand 完成预检按已接受实现的锚点算覆盖（Q8）。
      acceptanceAnchors: ["ac-1", "ac-2"].map((itemId, index) => ({
        anchorId: `${options.anchorId}-${index + 1}`,
        claim: `最小切片满足需求设计（${itemId}）`,
        probe: "运行聚焦检查",
        expected: "检查通过",
        requirementRef: {
          recordDigest: requirement.recordDigest,
          sectionAnchor: "acceptance-criteria",
          itemId,
        },
      })),
      lineage: null,
      sectionAnchors: [...(options.sectionAnchors ?? ["goal"])],
    },
  });
  assertNoPrivatePath(context, planned);
  const target = (
    planned.structuredContent as {
      readonly targetTask: { readonly targetTaskId: string; readonly taskPackageId: string };
    }
  ).targetTask;
  return {
    demandId,
    requirementId: requirement.requirementId,
    targetTaskId: target.targetTaskId,
    taskPackageId: target.taskPackageId,
    recordDigest: requirement.recordDigest,
    memberRefs: requirement.memberRefs,
  };
}

/** 评审分支三条场景共用的 Demand（controller-only 测试决策）。 */
async function createReviewBranchDemand(context: ScenarioContext): Promise<ReviewBranchState> {
  return {
    ...(await createPrimaryDemand(context, {
      title: "Review branch requirement",
      keyPrefix: "scenario-branch",
      objective: "实现评审分支场景的最小切片",
      anchorId: "branch-slice",
    })),
  };
}

/**
 * 实现目标走到接受：投递、落地、本 Demand 的受管证据、导入、回调落地与完成记录、accept。返回证据供测试报告引用；
 * `inspectPrompt` 让调用方核对本轮 prompt 的内容（例如缺陷修复依据）。
 */
async function acceptImplementation(
  context: ScenarioContext,
  branch: PrimaryDemandBranch,
  keyPrefix: string,
  inspectPrompt?: (prompt: string) => void,
): Promise<ScenarioEvidence> {
  if (!context.controllerWindowId)
    throw new Error("scenario ordering: import-and-review must run first");
  const prepared = await prepareDelivery(
    context,
    `${keyPrefix}-prepare`,
    await currentStreamRevision(context),
    branch.targetTaskId,
  );
  equal(prepared.status, "committed");
  inspectPrompt?.(prepared.permit.prompt);
  await landPrompt(context, prepared.permit.prompt);
  const outcome = await recordOutcome(context, prepared.permit, `${keyPrefix}-outcome`);
  equal(outcome.outcome.disposition, "accepted");
  const evidence = await recordEvidence(context);
  const taskPackage = await loadTaskPackage(context, branch.taskPackageId);
  const content = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
  const imported = (
    await call(
      context,
      IMPORT_TARGET_RESULT_CONTRACT.name,
      importRequest(
        context,
        prepared.permit,
        `${keyPrefix}-import`,
        await currentStreamRevision(context),
        content,
      ),
    )
  ).structuredContent as ImportResult;
  equal(imported.status, "committed");
  await landPrompt(
    context,
    imported.callback.permit.prompt,
    context.controllerWindowId,
    context.controllerHandle,
  );
  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");
  const inspection = await inspectReview(context, branch.targetTaskId);
  equal(inspection.reviewUnit.allowedDecisions.includes("accept"), true);
  const accepted = (
    await call(
      context,
      IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
      implementationDecisionRequest(
        context,
        inspection,
        "accept",
        `${keyPrefix}-accept`,
        await currentStreamRevision(context),
      ),
    )
  ).structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "accepted");
  return evidence;
}

interface PlannedTestTarget {
  readonly targetTaskId: string;
  readonly taskPackageId: string;
  /** test 目标的谱系：复测时带授权身份；首次合同为 null。 */
  readonly lineage: { readonly kind: string; readonly productDefectRemediationId: string } | null;
}

/** 规划本 Demand 的真实环境测试合同（两步、可配 maxAttempts 与 retest 谱系）。 */
async function planTestContract(
  context: ScenarioContext,
  branch: PrimaryDemandBranch,
  idempotencyKey: string,
  options: Readonly<{
    readonly maxAttempts?: number;
    readonly testLineageRequest?: Readonly<{
      readonly kind: "retest";
      readonly retestsTargetTaskId: string;
    }>;
  }> = {},
): Promise<PlannedTestTarget> {
  const planned = await call(context, PLAN_TARGET_TASK_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision: await currentStreamRevision(context),
    // test 包的 `lineage` 就是复测谱系（retest），没有待消费复测时为 null。
    taskPackage: {
      ...realEnvironmentTestTaskPackage(context, {
        recordDigest: branch.recordDigest,
        memberRefs: branch.memberRefs,
        ...(options.maxAttempts === undefined ? {} : { maxAttempts: options.maxAttempts }),
      }),
      lineage: options.testLineageRequest ?? null,
    },
  });
  assertNoPrivatePath(context, planned);
  const result = planned.structuredContent as {
    readonly status: string;
    readonly targetTask: PlannedTestTarget & { readonly workType: string };
  };
  equal(result.status, "committed");
  equal(result.targetTask.workType, "test");
  return result.targetTask;
}

/** 测试会话的逐步报告：通过步骤与带失败分类的步骤。 */
function passingTestStep(stepId: string, evidence: ScenarioEvidence) {
  return {
    stepId,
    observed: `${stepId} 在已确认环境中观察到合同所述行为。`,
    evidence: { ref: evidence.ref, digest: evidence.digest },
    verdict: "pass",
  };
}

const FAILING_STEP_ACTION = Object.freeze({
  flaky: { likelyOwner: "environment", recommendedAction: "在同一环境重跑该步骤确认。" },
  "product-defect": {
    likelyOwner: "implementation",
    recommendedAction: "按失败步骤返工实现后复测。",
  },
  "harness-defect": {
    likelyOwner: "test",
    recommendedAction:
      "期望值与验收标准矛盾：把这一步的 then 改成看板状态变为 claimed 且带认领时间。",
  },
});

function failingTestStep(
  stepId: string,
  evidence: ScenarioEvidence,
  classification: keyof typeof FAILING_STEP_ACTION,
) {
  return {
    stepId,
    observed: `${stepId} 在已确认环境中没有观察到合同所述行为。`,
    evidence: { ref: evidence.ref, digest: evidence.digest },
    verdict: "fail",
    failure: { classification, ...FAILING_STEP_ACTION[classification] },
  };
}

/** 导入一份 test 结果（逐步记录），再让测试会话留下 Stop 记录。 */
async function importTestResult(
  context: ScenarioContext,
  permit: DeliveryPermit,
  idempotencyKey: string,
  evidence: ScenarioEvidence,
  steps: readonly Readonly<Record<string, unknown>>[],
): Promise<ImportResult> {
  const imported = await call(context, IMPORT_TARGET_RESULT_CONTRACT.name, {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision: await currentStreamRevision(context),
    deliveryId: permit.deliveryId,
    claimDigest: permit.claimDigest,
    report: {
      workType: "test",
      content: {
        outcome: "completed",
        summary: "已按测试合同执行并返回逐步证据。",
        evidenceLocators: [{ kind: "test-output", ref: evidence.ref, digest: evidence.digest }],
        verification: ["逐项复验 Evidence ref 与 digest。"],
        risks: ["结果仍需 Controller 独立审查。"],
        steps,
        outsideInstructions: [],
      },
    },
  });
  assertNoPrivatePath(context, imported);
  const result = imported.structuredContent as ImportResult;
  equal(result.status, "committed");
  await recordSessionEvent(context, context.testWindowId, context.testHandle, "stop");
  return result;
}

type TestJudgment = Readonly<{
  readonly decision: "accept" | "request-another-attempt" | "blocked" | "escalate";
  readonly assessment: Readonly<{
    readonly conclusion: string;
    readonly evidenceSufficiency: string;
  }>;
  readonly outcome: "passed" | "failed" | "inconclusive";
  readonly stepIds?: readonly string[];
  readonly escalation?: Readonly<Record<string, unknown>>;
}>;

/** 测试评审决定请求：基线来自刚读取的检查投影。 */
function testDecisionRequest(
  context: ScenarioContext,
  inspection: ReviewInspection,
  idempotencyKey: string,
  expectedStreamRevision: number,
  judgment: TestJudgment,
): Readonly<Record<string, unknown>> {
  return {
    root: context.workspace.workspacePath,
    demandId: context.demandId,
    idempotencyKey,
    expectedStreamRevision,
    targetResultId: inspection.reviewUnit.targetResult.targetResultId,
    reviewUnitDigest: inspection.reviewUnit.reviewUnitDigest,
    decision: judgment.decision,
    assessment: judgment.assessment,
    independentChecks: [
      {
        checkId: `controller-${judgment.decision}`,
        method: "重读逐步证据并对照合同 then。",
        outcome: judgment.outcome,
        observation:
          judgment.outcome === "passed"
            ? "全部合同步骤的证据闭合。"
            : judgment.outcome === "failed"
              ? "失败步骤在真实环境复现，与实现有关。"
              : "失败与产品行为无关，需重跑确认。",
      },
    ],
    rationale: `Controller 完成独立检查并决定 ${judgment.decision}。`,
    blockingReasons: [],
    residualRisks: ["该决定不替代后续 Demand completion 检查。"],
    ...(judgment.stepIds === undefined ? {} : { stepIds: judgment.stepIds }),
    ...(judgment.escalation === undefined ? {} : { escalation: judgment.escalation }),
  };
}

/** 一次 test 投递：准备、落地到 test 窗口、结局 accepted。 */
async function deliverTest(
  context: ScenarioContext,
  targetTaskId: string,
  idempotencyKey: string,
): Promise<DeliveryPermit> {
  const prepared = await prepareDelivery(
    context,
    `${idempotencyKey}-prepare`,
    await currentStreamRevision(context),
    targetTaskId,
  );
  equal(prepared.status, "committed");
  await landPrompt(context, prepared.permit.prompt, context.testWindowId, context.testHandle);
  const outcome = await recordOutcome(context, prepared.permit, `${idempotencyKey}-outcome`);
  equal(outcome.outcome.disposition, "accepted");
  return prepared.permit;
}

/**
 * 卡 7 测试重跑：flaky 失败步骤只允许 request-another-attempt 与 escalate；accept 被拒（verdict），范围外步骤被拒
 * （step-scope）；重跑投递只带失败子集，检查投影给出 attemptScope 与上一轮的通过基线；再重跑被拒
 * （no-pending-step：没有失败步骤，也没有未观察且无基线的步骤，W23）；accept 后 attemptCount 为 2，
 * Demand 完成归档。
 */
async function scenarioTestRerun(context: ScenarioContext): Promise<string> {
  if (!context.testWindowId || !context.testHandle) {
    throw new Error("scenario ordering: test-contract must run first");
  }
  // 上一场景的 controller-only Demand 停在完成预检：完成归档，primary pod 才能认领下一个。
  const previous = await completeDemand(context);
  const branch = await createPrimaryDemand(context, {
    title: "Test rerun requirement",
    keyPrefix: "scenario-rerun",
    objective: "实现测试重跑场景的最小切片",
    anchorId: "rerun-slice",
    testingDecision: REAL_ENVIRONMENT_TESTING,
  });
  const evidence = await acceptImplementation(context, branch, "scenario-rerun-impl");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "test-task-planning");
  const testTarget = await planTestContract(context, branch, "scenario-rerun-test-plan", {
    maxAttempts: 2,
  });
  const permit = await deliverTest(context, testTarget.targetTaskId, "scenario-rerun-test-1");
  await importTestResult(context, permit, "scenario-rerun-test-import-1", evidence, [
    passingTestStep("ts-1", evidence),
    failingTestStep("ts-2", evidence, "flaky"),
  ]);
  const inspection = await inspectReview(context, testTarget.targetTaskId);
  deepEqual([...inspection.reviewUnit.allowedDecisions], ["request-another-attempt", "escalate"]);
  equal(inspection.reviewUnit.testSteps?.[1]?.failure?.classification, "flaky");
  const rejected = async (
    label: string,
    request: Readonly<Record<string, unknown>>,
    code: string,
  ) => {
    const result = await context.connection.client.callTool({
      name: TEST_REVIEW_DECISION_CONTRACT.name,
      arguments: request,
    });
    equal(result.isError, true, label);
    equal(
      scenarioToolText(result).includes(code),
      true,
      `${label}: ${scenarioToolText(result).slice(0, 200)}`,
    );
  };
  const revision = await currentStreamRevision(context);
  const rerunJudgment: TestJudgment = {
    decision: "request-another-attempt",
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
    outcome: "inconclusive",
  };
  await rejected(
    "a failed step cannot be accepted",
    testDecisionRequest(context, inspection, "scenario-rerun-accept-early", revision, {
      decision: "accept",
      assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
      outcome: "passed",
    }),
    "verdict",
  );
  await rejected(
    "the rerun scope must be the failed steps",
    testDecisionRequest(context, inspection, "scenario-rerun-scope", revision, {
      ...rerunJudgment,
      stepIds: ["ts-1"],
    }),
    "step-scope",
  );
  const rerunCall = await call(
    context,
    TEST_REVIEW_DECISION_CONTRACT.name,
    testDecisionRequest(context, inspection, "scenario-rerun-decision", revision, {
      ...rerunJudgment,
      stepIds: ["ts-2"],
    }),
  );
  assertNoPrivatePath(context, rerunCall);
  const rerun = rerunCall.structuredContent as DecisionResult;
  equal(rerun.status, "committed");
  equal(rerun.target.phase, "test-another-attempt-requested");
  equal(rerun.target.attemptCount, 1);
  equal(rerun.next.frontier, "test-delivery-rerun-planning");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "test-delivery-rerun-planning");

  const rerunPermit = await deliverTest(context, testTarget.targetTaskId, "scenario-rerun-test-2");
  equal(rerunPermit.prompt.includes("ts-2"), true, "the rerun prompt names the failed step");
  await importTestResult(context, rerunPermit, "scenario-rerun-test-import-2", evidence, [
    passingTestStep("ts-2", evidence),
  ]);
  const second = await inspectReview(context, testTarget.targetTaskId);
  deepEqual(second.reviewUnit.attemptScope, { ordinal: 2, stepIds: ["ts-2"] });
  equal(second.reviewUnit.testSteps?.[0]?.verdict, null);
  equal(second.reviewUnit.testSteps?.[0]?.baseline?.attemptOrdinal, 1);
  equal(second.reviewUnit.testSteps?.[1]?.verdict, "pass");
  equal(second.reviewUnit.priorReviewHistory.length, 1);
  deepEqual([...second.reviewUnit.allowedDecisions], ["accept", "escalate"]);
  const secondRevision = await currentStreamRevision(context);
  await rejected(
    "nothing failed or unobserved in the rerun, so no further rerun",
    testDecisionRequest(context, second, "scenario-rerun-again", secondRevision, {
      ...rerunJudgment,
      stepIds: ["ts-2"],
    }),
    "no-pending-step",
  );
  const accepted = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(context, second, "scenario-rerun-accept", secondRevision, {
        decision: "accept",
        assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
        outcome: "passed",
      }),
    )
  ).structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "test-accepted");
  equal(accepted.target.attemptCount, 2);
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "demand-completion-preflight");
  const completed = await completeDemand(context);
  return `previous=${previous}; flaky=request-another-attempt only; early-accept=verdict; scope=step-scope; rerun=${rerun.status}/${rerun.target.phase}; attempt2=ts-2 with baseline; rerun-again=no-pending-step; accept=attemptCount ${accepted.target.attemptCount}; demand=${completed}`;
}

/**
 * 卡 7 产品缺陷修复闭环：product-defect 失败步骤只允许 escalate；escalate{product-defect} 在同一提交追加修复授权，
 * 实现目标回到 product-defect-rework-requested；修复投递的 prompt 带缺陷修复依据；导入接受后待消费复测要求测试合同
 * 带 retest 谱系；复测通过接受，Demand 完成归档。
 */
async function scenarioProductDefectRemediation(context: ScenarioContext): Promise<string> {
  if (!context.testWindowId || !context.testHandle) {
    throw new Error("scenario ordering: test-rerun must run first");
  }
  const branch = await createPrimaryDemand(context, {
    title: "Product defect requirement",
    keyPrefix: "scenario-defect",
    objective: "实现缺陷修复场景的最小切片",
    anchorId: "defect-slice",
    testingDecision: REAL_ENVIRONMENT_TESTING,
  });
  const evidence = await acceptImplementation(context, branch, "scenario-defect-impl");
  const testTarget = await planTestContract(context, branch, "scenario-defect-test-plan", {
    maxAttempts: 2,
  });
  const permit = await deliverTest(context, testTarget.targetTaskId, "scenario-defect-test-1");
  await importTestResult(context, permit, "scenario-defect-test-import-1", evidence, [
    passingTestStep("ts-1", evidence),
    failingTestStep("ts-2", evidence, "product-defect"),
  ]);
  const inspection = await inspectReview(context, testTarget.targetTaskId);
  deepEqual([...inspection.reviewUnit.allowedDecisions], ["escalate"]);
  equal(inspection.reviewUnit.testSteps?.[1]?.failure?.classification, "product-defect");
  const rejected = async (
    label: string,
    request: Readonly<Record<string, unknown>>,
    code: string,
  ) => {
    const result = await context.connection.client.callTool({
      name: TEST_REVIEW_DECISION_CONTRACT.name,
      arguments: request,
    });
    equal(result.isError, true, label);
    equal(
      scenarioToolText(result).includes(code),
      true,
      `${label}: ${scenarioToolText(result).slice(0, 200)}`,
    );
  };
  const revision = await currentStreamRevision(context);
  await rejected(
    "a product defect cannot be rerun away",
    testDecisionRequest(context, inspection, "scenario-defect-rerun", revision, {
      decision: "request-another-attempt",
      assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
      outcome: "inconclusive",
      stepIds: ["ts-2"],
    }),
    "classification",
  );
  const escalateJudgment: TestJudgment = {
    decision: "escalate",
    assessment: { conclusion: "defect-observed", evidenceSufficiency: "sufficient" },
    outcome: "failed",
  };
  const remediation = (failedStepIds: readonly string[]) => ({
    classification: "product-defect",
    remediation: {
      affectedTargets: [
        {
          targetTaskId: branch.targetTaskId,
          failedStepIds,
          correctionObjective: "修复入口在真实环境下的返回状态。",
        },
      ],
      authorizationRationale: "测试证据指向实现缺陷，授权按失败步骤返工。",
    },
  });
  await rejected(
    "the remediation must name the failed step",
    testDecisionRequest(context, inspection, "scenario-defect-escalate-wrong-step", revision, {
      ...escalateJudgment,
      escalation: remediation(["ts-1"]),
    }),
    "remediation-step",
  );
  const escalateRequest = testDecisionRequest(
    context,
    inspection,
    "scenario-defect-escalate",
    revision,
    {
      ...escalateJudgment,
      escalation: remediation(["ts-2"]),
    },
  );
  const escalatedCall = await call(context, TEST_REVIEW_DECISION_CONTRACT.name, escalateRequest);
  assertNoPrivatePath(context, escalatedCall);
  const escalated = escalatedCall.structuredContent as DecisionResult;
  equal(escalated.status, "committed");
  equal(escalated.target.phase, "test-product-defect");
  equal(escalated.attached.escalationEventId, null);
  const remediationId = escalated.attached.productDefectRemediationId;
  if (typeof remediationId !== "string") throw new Error("escalate must attach the remediation");
  equal(escalated.next.frontier, "implementation-delivery-planning");
  const replay = (await call(context, TEST_REVIEW_DECISION_CONTRACT.name, escalateRequest))
    .structuredContent as DecisionResult;
  equal(replay.status, "idempotent");
  equal(replay.attached.productDefectRemediationId, remediationId);
  const route = await inspectRoute(context);
  equal(route.route?.frontiers[0]?.kind, "implementation-delivery-planning");

  // 修复投递：同一 TaskPackage、prompt 带缺陷修复依据（授权身份与失败步骤）；接受后待消费复测。
  await acceptImplementation(context, branch, "scenario-defect-fix", (prompt) => {
    equal(
      prompt.includes("Product-defect remediation basis"),
      true,
      "prompt carries the remediation",
    );
    equal(prompt.includes(remediationId), true, "prompt names the remediation authorization");
    equal(prompt.includes("ts-2"), true, "prompt names the failed step");
  });
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "test-task-planning");
  const noLineage = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      root: context.workspace.workspacePath,
      demandId: context.demandId,
      idempotencyKey: "scenario-defect-retest-no-lineage",
      expectedStreamRevision: await currentStreamRevision(context),
      taskPackage: realEnvironmentTestTaskPackage(context, {
        recordDigest: branch.recordDigest,
        memberRefs: branch.memberRefs,
        maxAttempts: 2,
      }),
    },
  });
  equal(noLineage.isError, true, "a retest without lineage must be rejected");
  equal(
    scenarioToolText(noLineage).includes("lineage-retest-required"),
    true,
    scenarioToolText(noLineage),
  );
  const wrongLineage = await context.connection.client.callTool({
    name: PLAN_TARGET_TASK_CONTRACT.name,
    arguments: {
      root: context.workspace.workspacePath,
      demandId: context.demandId,
      idempotencyKey: "scenario-defect-retest-wrong-lineage",
      expectedStreamRevision: await currentStreamRevision(context),
      taskPackage: {
        ...realEnvironmentTestTaskPackage(context, {
          recordDigest: branch.recordDigest,
          memberRefs: branch.memberRefs,
          maxAttempts: 2,
        }),
        lineage: { kind: "retest", retestsTargetTaskId: branch.targetTaskId },
      },
    },
  });
  equal(wrongLineage.isError, true, "the retest lineage must point at the defective test target");
  equal(
    scenarioToolText(wrongLineage).includes("lineage-retest-target"),
    true,
    scenarioToolText(wrongLineage),
  );
  const retest = await planTestContract(context, branch, "scenario-defect-retest-plan", {
    maxAttempts: 2,
    testLineageRequest: { kind: "retest", retestsTargetTaskId: testTarget.targetTaskId },
  });
  equal(retest.lineage?.kind, "retest");
  equal(retest.lineage?.productDefectRemediationId, remediationId);
  const retestPermit = await deliverTest(context, retest.targetTaskId, "scenario-defect-retest");
  await importTestResult(context, retestPermit, "scenario-defect-retest-import", evidence, [
    passingTestStep("ts-1", evidence),
    passingTestStep("ts-2", evidence),
  ]);
  const retestInspection = await inspectReview(context, retest.targetTaskId);
  equal(retestInspection.reviewUnit.allowedDecisions.includes("accept"), true);
  const accepted = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(
        context,
        retestInspection,
        "scenario-defect-retest-accept",
        await currentStreamRevision(context),
        {
          decision: "accept",
          assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
          outcome: "passed",
        },
      ),
    )
  ).structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "test-accepted");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "demand-completion-preflight");
  const completed = await completeDemand(context);
  return `product-defect=escalate only; rerun=classification; wrong-step=remediation-step; escalate=${escalated.status}/${escalated.target.phase} remediation attached; replay=${replay.status}; fix prompt=remediation basis; retest=lineage required+target checked, planned with remediation; accept=${accepted.target.phase}; demand=${completed}`;
}

/** 测试合同里一步的 then 换掉之后的真实环境测试任务包（替换合同用）。 */
function testTaskPackageWithThen(
  context: ScenarioContext,
  branch: PrimaryDemandBranch,
  stepIndex: number,
  expected: string,
) {
  const base = realEnvironmentTestTaskPackage(context, {
    recordDigest: branch.recordDigest,
    memberRefs: branch.memberRefs,
    maxAttempts: 2,
  });
  return {
    ...base,
    testContract: {
      ...base.testContract,
      steps: base.testContract.steps.map((step, index) =>
        // biome-ignore lint/suspicious/noThenProperty: Given/When/Then 合同步骤字段（§13.85 D1）
        index === stepIndex ? { ...step, then: expected } : step,
      ),
    },
  };
}

/**
 * 卡 7 测试合同替换（1.4.11 B4）：一步判为 harness-defect，按同一份冻结合同再跑仍失败，尝试用尽只剩上报；
 * escalate{harness-defect} 点名那一步，升级带 Wakeflow 的两个记号、路由归使用者；记号以外的回答被拒；选了换合同，
 * 旧目标收尾为 test-contract-replaced、路由进测试规划；不带谱系、改了没点名的步骤的替换合同各被拒；点名的那一步改了
 * 期望值的替换合同带 contract-replacement 谱系；新一代沿用没点名的 ts-1（1.4.12 E1）：首次投递只跑 ts-2，只记 ts-2
 * 的 completed 导入被接受，检查结果里 ts-1 没有记录、来源是第一代的第 1 次尝试，接受被接受，Demand 完成归档。
 */
async function scenarioTestContractReplacement(context: ScenarioContext): Promise<string> {
  if (!context.testWindowId || !context.testHandle) {
    throw new Error("scenario ordering: product-defect-remediation must run first");
  }
  const branch = await createPrimaryDemand(context, {
    title: "Test contract replacement requirement",
    keyPrefix: "scenario-replace",
    objective: "实现合同替换场景的最小切片",
    anchorId: "replace-slice",
    testingDecision: REAL_ENVIRONMENT_TESTING,
  });
  const evidence = await acceptImplementation(context, branch, "scenario-replace-impl");
  const testTarget = await planTestContract(context, branch, "scenario-replace-test-plan", {
    maxAttempts: 2,
  });
  const rejected = async (
    label: string,
    tool: string,
    request: Readonly<Record<string, unknown>>,
    code: string,
  ) => {
    const result = await context.connection.client.callTool({ name: tool, arguments: request });
    equal(result.isError, true, label);
    equal(
      scenarioToolText(result).includes(code),
      true,
      `${label}: ${scenarioToolText(result).slice(0, 200)}`,
    );
  };
  const permit = await deliverTest(context, testTarget.targetTaskId, "scenario-replace-test-1");
  await importTestResult(context, permit, "scenario-replace-test-import-1", evidence, [
    passingTestStep("ts-1", evidence),
    failingTestStep("ts-2", evidence, "harness-defect"),
  ]);
  const first = await inspectReview(context, testTarget.targetTaskId);
  deepEqual([...first.reviewUnit.allowedDecisions], ["request-another-attempt", "escalate"]);
  const rerun = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(
        context,
        first,
        "scenario-replace-rerun",
        await currentStreamRevision(context),
        {
          decision: "request-another-attempt",
          assessment: { conclusion: "inconclusive", evidenceSufficiency: "insufficient" },
          outcome: "inconclusive",
          stepIds: ["ts-2"],
        },
      ),
    )
  ).structuredContent as DecisionResult;
  equal(rerun.target.phase, "test-another-attempt-requested");
  const rerunPermit = await deliverTest(
    context,
    testTarget.targetTaskId,
    "scenario-replace-test-2",
  );
  equal(rerunPermit.prompt.includes("ts-2"), true, "the rerun names the same frozen step");
  await importTestResult(context, rerunPermit, "scenario-replace-test-import-2", evidence, [
    failingTestStep("ts-2", evidence, "harness-defect"),
  ]);
  const second = await inspectReview(context, testTarget.targetTaskId);
  deepEqual([...second.reviewUnit.allowedDecisions], ["escalate"]);
  const revision = await currentStreamRevision(context);
  const harness = (stepIds: readonly string[]) => ({
    decision: "escalate" as const,
    assessment: { conclusion: "inconclusive", evidenceSufficiency: "sufficient" },
    outcome: "failed" as const,
    escalation: {
      classification: "harness-defect",
      stepIds,
      userDecision: {
        issue: "ts-2 的期望值与验收标准矛盾，按同一份合同再跑也过不了。",
        requirementRefs: [],
        evidence: [],
        recommendation: "换合同，只改 ts-2 的期望值。",
      },
    },
  });
  await rejected(
    "a passed step cannot be named",
    TEST_REVIEW_DECISION_CONTRACT.name,
    testDecisionRequest(
      context,
      second,
      "scenario-replace-wrong-step",
      revision,
      harness(["ts-1"]),
    ),
    "harness-step",
  );
  const escalated = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(
        context,
        second,
        "scenario-replace-escalate",
        revision,
        harness(["ts-2"]),
      ),
    )
  ).structuredContent as DecisionResult;
  equal(escalated.status, "committed");
  equal(escalated.target.phase, "test-harness-defect");
  if (escalated.attached.escalationEventId === null) throw new Error("escalate must attach");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "decision-required");
  const waiting = (await inspectReview(context, testTarget.targetTaskId)).reviewUnit as unknown as {
    readonly currentDecision: {
      readonly decision: {
        readonly escalation: {
          readonly userDecision: { readonly options: readonly { readonly option: string }[] };
        };
      };
    };
  };
  deepEqual(
    waiting.currentDecision.decision.escalation.userDecision.options.map((entry) => entry.option),
    ["replace-test-contract", "keep-test-contract"],
  );
  const root = context.workspace.workspacePath;
  const answer = (chosenOption: string) => ({
    root,
    mode: "preview",
    demandId: context.demandId,
    action: "record-decision",
    decision: { text: "换掉这份合同。", chosenOption },
  });
  const unknown = (await call(context, CONTINUE_DEMAND_CONTRACT.name, answer("换掉吧")))
    .structuredContent as { readonly status: string; readonly blockers: readonly string[] };
  equal(unknown.status, "blocked");
  deepEqual([...unknown.blockers], ["decision-option-unknown"]);
  const ready = (
    await call(context, CONTINUE_DEMAND_CONTRACT.name, answer("replace-test-contract"))
  ).structuredContent as { readonly status: string; readonly planDigest: string | null };
  equal(ready.status, "ready");
  const recorded = (
    await call(context, CONTINUE_DEMAND_CONTRACT.name, {
      ...answer("replace-test-contract"),
      mode: "apply",
      planDigest: ready.planDigest,
    })
  ).structuredContent as {
    readonly disposition: string;
    readonly next: { readonly frontier: string };
  };
  equal(recorded.disposition, "decision-recorded");
  equal(recorded.next.frontier, "test-task-planning");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "test-task-planning");

  const lineage = { kind: "retest", retestsTargetTaskId: testTarget.targetTaskId };
  const planRequest = (key: string, taskPackage: Readonly<Record<string, unknown>>) => ({
    root,
    demandId: context.demandId,
    idempotencyKey: key,
    taskPackage,
  });
  await rejected(
    "the replacement carries the retest lineage",
    PLAN_TARGET_TASK_CONTRACT.name,
    planRequest(
      "scenario-replace-no-lineage",
      testTaskPackageWithThen(context, branch, 1, "看板状态变为 claimed 且带认领时间"),
    ),
    "lineage-retest-required",
  );
  await rejected(
    "a step that was not named stays word for word",
    PLAN_TARGET_TASK_CONTRACT.name,
    planRequest("scenario-replace-unnamed", {
      ...testTaskPackageWithThen(context, branch, 0, "看板列出该包为 claimed"),
      lineage,
    }),
    "contract-step-changed",
  );
  const replacement = (
    await call(
      context,
      PLAN_TARGET_TASK_CONTRACT.name,
      planRequest("scenario-replace-plan", {
        ...testTaskPackageWithThen(context, branch, 1, "看板状态变为 claimed 且带认领时间"),
        lineage,
      }),
    )
  ).structuredContent as {
    readonly status: string;
    readonly targetTask: PlannedTestTarget & { readonly workType: string };
  };
  equal(replacement.status, "committed");
  equal(replacement.targetTask.lineage?.kind, "contract-replacement");
  const replacementPermit = await deliverTest(
    context,
    replacement.targetTask.targetTaskId,
    "scenario-replace-test-3",
  );
  // 没点名、逐字没变的 ts-1 在被换掉的那一代是有效通过，环境与设置策略没变：沿用，首次投递只跑 ts-2。
  equal(
    replacementPermit.prompt.includes("- run only: ts-2 ("),
    true,
    "the replacement's first prompt runs only the replaced step",
  );
  await importTestResult(context, replacementPermit, "scenario-replace-test-import-3", evidence, [
    passingTestStep("ts-2", evidence),
  ]);
  const replaced = await inspectReview(context, replacement.targetTask.targetTaskId);
  const carried = replaced.reviewUnit.testSteps?.[0];
  equal(carried?.verdict, null);
  equal(carried?.baseline?.targetTaskId, testTarget.targetTaskId);
  equal(carried?.baseline?.attemptOrdinal, 1);
  deepEqual(replaced.reviewUnit.attemptScope, { ordinal: 1, stepIds: ["ts-2"] });
  const accepted = (
    await call(
      context,
      TEST_REVIEW_DECISION_CONTRACT.name,
      testDecisionRequest(
        context,
        replaced,
        "scenario-replace-accept",
        await currentStreamRevision(context),
        {
          decision: "accept",
          assessment: { conclusion: "satisfied", evidenceSufficiency: "sufficient" },
          outcome: "passed",
        },
      ),
    )
  ).structuredContent as DecisionResult;
  equal(accepted.target.phase, "test-accepted");
  equal((await inspectRoute(context)).route?.frontiers[0]?.kind, "demand-completion-preflight");
  const completed = await completeDemand(context);
  return `harness-defect rerun=same contract, then escalate only; passed step=harness-step; escalate=${escalated.target.phase} with the two tokens; unknown answer=decision-option-unknown; replace=${recorded.next.frontier}; replacement=lineage required, unnamed step verbatim, planned as ${replacement.targetTask.lineage?.kind}; first prompt=run only ts-2, completed import of ts-2 alone, ts-1 carried from generation 1 attempt 1; accept=${accepted.target.phase}; demand=${completed}`;
}

/**
 * 卡 6：发送前失败的结局是 rejected-before-send，声明随之释放、Route 指向 rearm；可 rearm 时不能换新信封；
 * rearm 同信封同 prompt、新声明新围栏、代际加一且同键重放幂等；第二代落地后结局 accepted。
 */
async function scenarioRejectedBeforeSendRearm(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.productWindowId) throw new Error("scenario ordering: window-replace must run first");
  const branch = await createReviewBranchDemand(context);
  context.reviewBranch = branch;
  const claimPath = path.join(root, ...workClaimRef(context.productWindowId).split("/"));
  const prepared = await prepareDelivery(
    context,
    "scenario-branch-prepare-1",
    await currentStreamRevision(context),
    branch.targetTaskId,
  );
  equal(prepared.status, "committed");
  equal(existsSync(claimPath), true, "prepare takes the window work claim");

  const rejected = await recordOutcome(context, prepared.permit, "scenario-branch-outcome-1", {
    status: "failed-before-send",
  });
  equal(rejected.status, "recorded");
  equal(rejected.outcome.disposition, "rejected-before-send");
  equal(rejected.outcome.claimHandling, "release-authorized");
  equal(rejected.target.phase, "host-effect-rejected");
  equal(rejected.next.frontier, "implementation-host-effect-rearm");
  equal(rejected.next.suggestedTool, REARM_DELIVERY_CONTRACT.name);
  equal(existsSync(claimPath), false, "a rejected outcome must release the claim");
  const route = await inspectRoute(context);
  equal(route.route?.frontiers[0]?.kind, "implementation-host-effect-rearm");
  const reprepared = await context.connection.client.callTool({
    name: PREPARE_DELIVERY_CONTRACT.name,
    arguments: prepareDeliveryRequest(
      context,
      "scenario-branch-prepare-while-rearmable",
      rejected.event.streamRevision,
      branch.targetTaskId,
    ),
  });
  equal(reprepared.isError, true, "a rearmable target must not get a new envelope");
  equal(
    scenarioToolText(reprepared).includes("rearm-available"),
    true,
    scenarioToolText(reprepared),
  );

  const rearmed = await rearmDelivery(
    context,
    prepared.permit.deliveryId,
    "scenario-branch-rearm-2",
    rejected.event.streamRevision,
  );
  equal(rearmed.status, "rearmed");
  equal(rearmed.rearm.kind, "target");
  equal(rearmed.rearm.previousGeneration, 1);
  equal(rearmed.rearm.generation, 2);
  equal(rearmed.delivery.deliveryId, prepared.permit.deliveryId);
  equal(rearmed.delivery.generation, 2);
  equal(rearmed.permit.prompt, prepared.permit.prompt, "rearm keeps the envelope prompt");
  const fence = rearmed.permit.fence;
  if (fence === null) throw new Error("a target rearm must carry a fence");
  equal(fence.claimId === prepared.permit.claimId, false, "rearm takes a fresh claim");
  equal(fence.claimDigest === prepared.permit.claimDigest, false, "rearm issues a fresh fence");
  equal(rearmed.next.frontier, "implementation-host-effect-execution");
  equal(existsSync(claimPath), true, "rearm holds the window work claim again");
  const replay = await rearmDelivery(
    context,
    prepared.permit.deliveryId,
    "scenario-branch-rearm-2",
    rejected.event.streamRevision,
  );
  equal(replay.status, "idempotent");
  equal(replay.permit.fence?.claimDigest, fence.claimDigest);

  // 第二代发送：目标会话收到的仍是第一代的 prompt（rearm 不重渲染），落地记录让结局 accepted。
  const permit: DeliveryPermit = {
    ...prepared.permit,
    claimId: fence.claimId,
    claimDigest: fence.claimDigest,
    issuedAt: rearmed.permit.issuedAt,
    streamRevision: fence.streamRevision,
  };
  await landPrompt(context, permit.prompt);
  const accepted = await recordOutcome(context, permit, "scenario-branch-outcome-2");
  equal(accepted.outcome.disposition, "accepted");
  equal(accepted.outcome.evidenceKind, "hook-record");
  equal(accepted.target.phase, "host-effect-accepted");
  equal(accepted.next.frontier, "implementation-target-result-import");
  branch.delivery = permit;
  branch.firstClaimDigest = prepared.permit.claimDigest;
  return `rejected=${rejected.outcome.disposition}/${rejected.outcome.claimHandling}; re-prepare=rearm-available; rearm=gen${rearmed.rearm.generation} same-prompt new-fence; replay=${replay.status}; landing=${accepted.outcome.disposition}`;
}

/**
 * 卡 7 返工闭环：目标按 prompt 里第一代的声明摘要导入（rearm 不重渲染 prompt），陌生摘要被拒；回调落地与完成
 * 记录之后 rework 为 committed、目标 rework-requested、返工计数 1，Route 回到投递规划；返工投递是新信封且
 * prompt 带返工依据；第二轮落地、导入后检查投影把 rework 列进历史，上一轮的完成记录不算这一轮。
 */
async function scenarioReworkLoop(context: ScenarioContext): Promise<string> {
  const branch = context.reviewBranch;
  if (!branch?.delivery || !branch.firstClaimDigest || !context.controllerWindowId) {
    throw new Error("scenario ordering: rejected-before-send-rearm must run first");
  }
  const evidence = await recordEvidence(context);
  const taskPackage = await loadTaskPackage(context, branch.taskPackageId);
  const content = createImplementationTargetResultReportContentFixture(taskPackage, evidence);
  const revision = await currentStreamRevision(context);
  const stranger = await context.connection.client.callTool({
    name: IMPORT_TARGET_RESULT_CONTRACT.name,
    arguments: importRequest(
      context,
      { ...branch.delivery, claimDigest: `sha256:${"e".repeat(64)}` },
      "scenario-branch-import-stranger",
      revision,
      content,
    ),
  });
  equal(stranger.isError, true, "a claim digest this envelope never issued must be rejected");
  equal(scenarioToolText(stranger).includes("fence-mismatch"), true, scenarioToolText(stranger));
  const imported = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(
      context,
      { ...branch.delivery, claimDigest: branch.firstClaimDigest },
      "scenario-branch-import-1",
      revision,
      content,
    ),
  );
  assertNoPrivatePath(context, imported);
  const first = imported.structuredContent as ImportResult;
  equal(first.status, "committed");
  equal(first.result.delivery.generation, 2);
  equal(first.result.delivery.fence.claimDigest, branch.delivery.claimDigest);
  equal(first.callback.permit.hostAction.windowId, context.controllerWindowId);
  await landPrompt(
    context,
    first.callback.permit.prompt,
    context.controllerWindowId,
    context.controllerHandle,
  );
  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");
  const reported = await inspectReview(context, branch.targetTaskId);
  equal(reported.reviewUnit.status, "reported");
  equal(reported.reviewUnit.callback.status, "landed");
  equal(reported.reviewUnit.targetCompletion.status, "confirmed");
  deepEqual([...reported.reviewUnit.allowedDecisions], ["accept", "rework", "blocked", "escalate"]);
  equal(reported.reviewUnit.priorReviewHistory.length, 0);
  equal(reported.reviewUnit.targetResult.delivery.generation, 2);
  equal(reported.reviewUnit.targetResult.delivery.evidenceKind, "hook-record");

  const reworkRequest = implementationDecisionRequest(
    context,
    reported,
    "rework",
    "scenario-branch-rework",
    await currentStreamRevision(context),
  );
  const reworkedCall = await call(
    context,
    IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
    reworkRequest,
  );
  assertNoPrivatePath(context, reworkedCall);
  const reworked = reworkedCall.structuredContent as DecisionResult;
  equal(reworked.status, "committed");
  equal(reworked.decision.decision, "rework");
  equal(reworked.decision.callbackLanding, "landed");
  equal(reworked.target.phase, "rework-requested");
  equal(reworked.target.reworkCount, 1);
  equal(reworked.attached.escalationEventId, null);
  equal(reworked.next.frontier, "implementation-delivery-planning");
  const replayed = (
    await call(context, IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name, reworkRequest)
  ).structuredContent as DecisionResult;
  equal(replayed.status, "idempotent");
  equal(replayed.decision.targetReviewDecisionId, reworked.decision.targetReviewDecisionId);
  const route = await routeFrontiers(context);
  equal(route.disposition, "work-available");
  equal(route.kinds[0], "implementation-delivery-planning");
  branch.reworkDecisionId = reworked.decision.targetReviewDecisionId;

  // 返工投递：新信封、代际 1，prompt 带返工依据（决定、上一份结果、必改项），仍不含私有路径。
  const reprepared = await prepareDelivery(
    context,
    "scenario-branch-prepare-2",
    await currentStreamRevision(context),
    branch.targetTaskId,
  );
  equal(reprepared.status, "committed");
  equal(
    reprepared.permit.deliveryId === branch.delivery.deliveryId,
    false,
    "rework gets a new envelope",
  );
  const prompt = reprepared.permit.prompt;
  equal(prompt.includes("Rework basis"), true, "the rework prompt carries the rework section");
  equal(
    prompt.includes(reworked.decision.targetReviewDecisionId),
    true,
    "prompt names the decision",
  );
  equal(prompt.includes(first.result.targetResultId), true, "prompt names the previous result");
  equal(
    prompt.includes("[failed] controller-rework"),
    true,
    "prompt lists the required correction",
  );
  equal(prompt.includes(context.workspace.fixtureRoot), false, "the rework prompt leaked a path");
  await landPrompt(context, prompt);
  const landed = await recordOutcome(context, reprepared.permit, "scenario-branch-outcome-3");
  equal(landed.outcome.disposition, "accepted");
  const secondCall = await call(
    context,
    IMPORT_TARGET_RESULT_CONTRACT.name,
    importRequest(
      context,
      reprepared.permit,
      "scenario-branch-import-2",
      await currentStreamRevision(context),
      { ...content, summary: "返工后实现已完成，必改项已修正，聚焦验证通过。" },
    ),
  );
  assertNoPrivatePath(context, secondCall);
  const second = secondCall.structuredContent as ImportResult;
  equal(second.status, "committed");
  equal(second.result.targetResultId === first.result.targetResultId, false);
  equal(second.result.delivery.generation, 1);
  const stale = await inspectReview(context, branch.targetTaskId);
  equal(stale.reviewUnit.targetCompletion.status, "pending", "last round's stop must not count");
  equal(stale.reviewUnit.allowedDecisions.includes("accept"), false);
  await landPrompt(
    context,
    second.callback.permit.prompt,
    context.controllerWindowId,
    context.controllerHandle,
  );
  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");
  const pending = await inspectReview(context, branch.targetTaskId);
  equal(pending.reviewUnit.status, "reported");
  equal(pending.reviewUnit.targetResult.targetResultId, second.result.targetResultId);
  equal(pending.reviewUnit.targetResult.delivery.generation, 1);
  equal(pending.reviewUnit.priorReviewHistory.length, 1);
  equal(pending.reviewUnit.priorReviewHistory[0]?.decision.decision, "rework");
  equal(
    pending.reviewUnit.priorReviewHistory[0]?.decision.targetReviewDecisionId,
    reworked.decision.targetReviewDecisionId,
  );
  equal(pending.reviewUnit.currentDecision, null);
  equal(pending.reviewUnit.callback.status, "landed");
  equal(pending.reviewUnit.targetCompletion.status, "confirmed");
  equal(pending.reviewUnit.allowedDecisions.includes("accept"), true);
  branch.delivery = reprepared.permit;
  return `stranger-digest=fence-mismatch; import=gen2 via first-generation digest; rework=${reworked.status}/${reworked.target.phase}; replay=${replayed.status}; route=${route.kinds[0]}; rework-prompt=basis+correction; second-import=${second.status}; stale-stop=pending; history=rework`;
}

/**
 * 卡 7 blocked 与恢复：reported 单元带 resumption 被拒；blocked 为 committed、目标 review-blocked、Route 前沿为
 * 评审阻塞，检查投影 resumptionBasis 为 condition-cleared 且仍允许 accept；再决定缺 resumption、指错前一决定、
 * basis 用 decision-recorded 各被拒；带 condition-cleared 的 accept 回到同一结果，controller-only 的 Demand
 * 直接进入完成预检。1.4.8：这次搁置写明在等使用者回答——status 的下一步归使用者、阻塞项带 waitingOn，问题随
 * 评审单元带出；不带回答的 accept 被拒（resumption-user-answer-missing），带着使用者原话的 accept 落账。
 */
async function scenarioBlockedAndResume(context: ScenarioContext): Promise<string> {
  const branch = context.reviewBranch;
  if (!branch?.delivery || !branch.reworkDecisionId) {
    throw new Error("scenario ordering: rework-loop must run first");
  }
  const reported = await inspectReview(context, branch.targetTaskId);
  equal(reported.reviewUnit.status, "reported");
  const rejectedDecision = async (
    label: string,
    request: Readonly<Record<string, unknown>>,
    code: string,
  ): Promise<void> => {
    const result = await context.connection.client.callTool({
      name: IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name,
      arguments: request,
    });
    equal(result.isError, true, label);
    equal(
      scenarioToolText(result).includes(code),
      true,
      `${label}: ${scenarioToolText(result).slice(0, 200)}`,
    );
  };
  await rejectedDecision(
    "a reported unit has nothing to resume",
    {
      ...implementationDecisionRequest(
        context,
        reported,
        "accept",
        "scenario-branch-resumption-unexpected",
        await currentStreamRevision(context),
      ),
      resumption: {
        previousDecisionId: branch.reworkDecisionId,
        basis: { kind: "condition-cleared" },
        summary: "没有可续的决定。",
      },
    },
    "resumption-unexpected",
  );

  const userQuestion = "保留旧的默认值，还是按新需求改掉？";
  const userAnswer = "保留旧的默认值。";
  const blockedCall = await call(context, IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name, {
    ...implementationDecisionRequest(
      context,
      reported,
      "blocked",
      "scenario-branch-blocked",
      await currentStreamRevision(context),
    ),
    waitingOn: { party: "user", question: userQuestion },
  });
  assertNoPrivatePath(context, blockedCall);
  const blocked = blockedCall.structuredContent as DecisionResult;
  equal(blocked.status, "committed");
  equal(blocked.decision.decision, "blocked");
  equal(blocked.decision.callbackLanding, "landed");
  equal(blocked.decision.targetCompletion, "confirmed");
  equal(blocked.target.phase, "review-blocked");
  equal(blocked.target.reworkCount, 1);
  equal(blocked.attached.escalationEventId, null);
  equal(blocked.next.frontier, "implementation-review-blocked");
  // 没有别的前沿能动，这一个在等使用者：下一步是使用者的；status 说的是同一件事，阻塞项带着 waitingOn。
  equal(blocked.next.owner, "user");
  const route = await routeFrontiers(context);
  equal(route.kinds[0], "implementation-review-blocked");
  const parkedStatus = await inspectRoute(context);
  equal(parkedStatus.route?.disposition, "blocked");
  equal(parkedStatus.next.owner, "user");
  equal(parkedStatus.next.suggestedTool, null);
  deepEqual(
    parkedStatus.route?.blockers.map((blocker) => [blocker.kind, blocker.waitingOn]),
    [["external-condition", "user"]],
  );
  equal(
    JSON.stringify(parkedStatus).includes(userQuestion),
    false,
    "the question is not in status",
  );
  const waiting = await inspectReview(context, branch.targetTaskId);
  equal(waiting.reviewUnit.status, "review-blocked");
  deepEqual(waiting.reviewUnit.currentDecision?.decision.waitingOn, {
    party: "user",
    question: userQuestion,
  });
  equal(
    waiting.reviewUnit.currentDecision?.decision.targetReviewDecisionId,
    blocked.decision.targetReviewDecisionId,
  );
  deepEqual(waiting.reviewUnit.resumptionBasis, { kind: "condition-cleared" });
  equal(waiting.reviewUnit.callback.status, "acknowledged");
  equal(waiting.reviewUnit.allowedDecisions.includes("accept"), true);
  equal(waiting.snapshotDigest === reported.snapshotDigest, false);

  const base = implementationDecisionRequest(
    context,
    waiting,
    "accept",
    "scenario-branch-resumed",
    await currentStreamRevision(context),
  );
  await rejectedDecision("accept after blocked needs a resumption", base, "resumption-missing");
  await rejectedDecision(
    "the resumption must point at the blocked decision",
    {
      ...base,
      idempotencyKey: "scenario-branch-resumed-wrong-previous",
      resumption: {
        previousDecisionId: branch.reworkDecisionId,
        basis: { kind: "condition-cleared" },
        summary: "指向了返工决定。",
      },
    },
    "resumption-previous-decision",
  );
  await rejectedDecision(
    "blocked resumes on a cleared condition, not on a recorded decision",
    {
      ...base,
      idempotencyKey: "scenario-branch-resumed-wrong-basis",
      resumption: {
        previousDecisionId: blocked.decision.targetReviewDecisionId,
        basis: { kind: "decision-recorded", escalationEventId: blocked.event.eventId },
        summary: "blocked 之后不能以用户决定续审。",
      },
    },
    "resumption-basis",
  );
  await rejectedDecision(
    "ending a wait for the user needs the user's answer",
    {
      ...base,
      idempotencyKey: "scenario-branch-resumed-without-answer",
      resumption: {
        previousDecisionId: blocked.decision.targetReviewDecisionId,
        basis: { kind: "condition-cleared" },
        summary: "使用者已经回答，但没有把回答带上。",
      },
    },
    "resumption-user-answer-missing",
  );
  const acceptedCall = await call(context, IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name, {
    ...base,
    resumption: {
      previousDecisionId: blocked.decision.targetReviewDecisionId,
      basis: { kind: "condition-cleared", userAnswer },
      summary: "使用者已回答，可以继续评审。",
    },
  });
  assertNoPrivatePath(context, acceptedCall);
  const accepted = acceptedCall.structuredContent as DecisionResult;
  equal(accepted.status, "committed");
  equal(accepted.decision.decision, "accept");
  equal(accepted.target.phase, "accepted");
  equal(accepted.target.reworkCount, 1);
  equal(accepted.attached.escalationEventId, null);
  equal(accepted.next.frontier, "demand-completion-preflight");
  const after = await inspectRoute(context);
  equal(after.route?.frontiers[0]?.kind, "demand-completion-preflight");
  branch.delivery = undefined;
  return `resumption-on-reported=resumption-unexpected; blocked=${blocked.status}/${blocked.target.phase}; waiting-on=${parkedStatus.route?.blockers[0]?.waitingOn}/owner=${parkedStatus.next.owner}; route=${route.kinds[0]}; basis=${waiting.reviewUnit.resumptionBasis?.kind}; gates=missing+previous-decision+basis+user-answer rejected; resumed-accept=${accepted.target.phase}; next=${accepted.next.frontier}`;
}

// ---- card-04/quick-demand（ADR-0029 决定 9，open-items K9、H13，1.4 第 4 段） ----------------------------

interface QuickDemandPreview {
  readonly status: string;
  readonly blockers: readonly string[];
  readonly planDigest: string | null;
  readonly summary: { readonly requirement: string; readonly criteria: readonly unknown[] };
}

interface QuickDemandMutation {
  readonly status: string;
  readonly stoppedAt: string | null;
  readonly requirementId: string;
  readonly demandId: string;
  readonly targetTaskId: string;
  readonly steps: readonly { readonly step: string; readonly status: string }[];
  /** `wakeflow_prepare_delivery` 的结果原样：许可在 `permit` 里，投递标识在 `delivery` 里。 */
  readonly delivery: {
    readonly delivery: { readonly deliveryId: string };
    readonly permit: {
      readonly prompt: string;
      readonly promptRef: string;
      readonly promptDigest: string;
      readonly fence: {
        readonly claimId: string;
        readonly claimDigest: string;
        readonly streamRevision: number;
      };
      readonly issuedAt: string;
    };
  };
}

/**
 * 快速 Demand 走完整条路：上一个场景的 Demand 已取消，主 pod 空闲、窗口都已登记。预览零写；确认之后一次
 * 调用得到可以直接发送的投递许可；目标交回带提交的结果（任务包要求提交）；评审单元带着 Wakeflow 自己对
 * 目标会话的观察；接受时带 `thenComplete`，同一次调用里完成并归档，归档旁边有这个 Demand 的一页。
 */
async function scenarioQuickDemand(context: ScenarioContext): Promise<string> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId || !context.controllerWindowId) {
    throw new Error("scenario ordering: import-and-review must run first");
  }
  const request = {
    root,
    repositoryId: context.repositoryId,
    title: "聚焦检查的提示语",
    request: "把聚焦检查失败时的提示语改成一句完整的话。",
    doneWhen: ["失败时的提示语是一句完整的话"],
  };
  const before = workspaceBytes(root);
  const previewed = await call(context, "wakeflow_quick_demand", { ...request, mode: "preview" });
  assertNoPrivatePath(context, previewed);
  const preview = previewed.structuredContent as QuickDemandPreview;
  equal(preview.status, "ready", preview.blockers.join(","));
  equal(preview.summary.criteria.length, 1);
  deepEqual(changedWorkspacePaths(before, workspaceBytes(root)), [], "preview wrote");

  const applied = await call(context, "wakeflow_quick_demand", {
    ...request,
    mode: "apply",
    planDigest: preview.planDigest,
    confirmation: { confirmedAt: "2026-09-21T10:00:00.000Z" },
  });
  assertNoPrivatePath(context, applied);
  const quick = applied.structuredContent as QuickDemandMutation;
  equal(quick.status, "prepared", JSON.stringify(quick.steps));
  deepEqual(
    quick.steps.map((entry) => entry.step),
    ["publish", "claim", "plan", "prepare"],
  );
  equal((await boardPackage(context, quick.requirementId)).status, "claimed");
  context.demandId = quick.demandId;
  const prepared = quick.delivery;
  const permit: DeliveryPermit = {
    deliveryId: prepared.delivery.deliveryId,
    claimId: prepared.permit.fence.claimId,
    claimDigest: prepared.permit.fence.claimDigest,
    prompt: prepared.permit.prompt,
    promptRef: prepared.permit.promptRef,
    promptDigest: prepared.permit.promptDigest,
    issuedAt: prepared.permit.issuedAt,
    streamRevision: prepared.permit.fence.streamRevision,
  };
  equal(permit.prompt.includes("把聚焦检查失败时的提示语改成一句完整的话。"), true);

  await landPrompt(context, permit.prompt);
  const outcome = await recordOutcome(context, permit, "scenario-quick-outcome");
  equal(outcome.outcome.disposition, "accepted");
  const evidence = await recordEvidence(context);
  const evidenceRef = { ref: evidence.ref, digest: evidence.digest };
  // 任务包要求提交：completed 的结果必须是已提交的。产品仓库是真实仓库，导入只认仓库里真有的提交
  // （ADR-0028），所以这里先真的提交一次。
  gitInProduct(context, "commit", "--quiet", "--allow-empty", "-m", "quick demand change");
  const commitOid = gitInProduct(context, "rev-parse", "HEAD").trim();
  const branch = gitInProduct(context, "rev-parse", "--abbrev-ref", "HEAD").trim();
  const imported = (
    await call(
      context,
      IMPORT_TARGET_RESULT_CONTRACT.name,
      importRequest(
        context,
        permit,
        "scenario-quick-import",
        await currentStreamRevision(context),
        {
          outcome: "completed",
          summary: "提示语已改成一句完整的话。",
          repositoryChange: {
            repositoryId: context.repositoryId,
            disposition: "committed",
            branch,
            commits: [{ algorithm: "sha1", value: commitOid }],
          },
          evidenceLocators: [{ kind: "test-output", ...evidenceRef }],
          verification: ["聚焦检查：通过"],
          risks: [],
          anchorEvidence: [{ anchorId: "ac-1", evidenceRefs: [evidenceRef] }],
          anchorResults: [
            { anchorId: "ac-1", status: "passed", observed: "提示语现在是一句完整的话。" },
          ],
          outsideInstructions: [],
        },
      ),
    )
  ).structuredContent as ImportResult;
  equal(imported.status, "committed");
  await landPrompt(
    context,
    imported.callback.permit.prompt,
    context.controllerWindowId,
    context.controllerHandle,
  );
  await recordSessionEvent(context, context.productWindowId, context.productHandle, "stop");

  const inspection = await inspectReview(context, quick.targetTaskId);
  // H13：评审单元带着导入那一刻 Wakeflow 自己的观察；这条路上没有任何任务包之外的 prompt。
  const sessionPrompts = (
    inspection.reviewUnit as unknown as {
      readonly sessionPrompts?: { readonly status: string; readonly outsidePrompts: number };
    }
  ).sessionPrompts;
  equal(sessionPrompts === undefined, false, "the review unit carries the session observation");
  equal(sessionPrompts?.outsidePrompts, 0);
  equal(inspection.reviewUnit.allowedDecisions.includes("accept"), true);

  const accepted = (
    await call(context, IMPLEMENTATION_REVIEW_DECISION_CONTRACT.name, {
      ...implementationDecisionRequest(
        context,
        inspection,
        "accept",
        "scenario-quick-accept",
        await currentStreamRevision(context),
      ),
      thenComplete: true,
    })
  ).structuredContent as DecisionResult & {
    readonly acceptance?: unknown;
    readonly thenComplete?: {
      readonly status: string;
      readonly blockers?: readonly string[];
      readonly completion?: {
        readonly archive: { readonly archiveRef: string };
        readonly attention?: {
          readonly state: string;
          readonly summary: string;
          readonly lines: readonly string[];
          readonly omitted: number;
          readonly page: string;
          readonly answersRecorded?: number;
        };
      };
    };
  };
  equal(accepted.status, "committed");
  equal(accepted.target.phase, "accepted");
  equal(
    accepted.thenComplete?.status,
    "completed",
    JSON.stringify(accepted.thenComplete?.blockers ?? accepted.thenComplete),
  );
  // 1.4.8：接受的结果带着这次接受在记录里留下的（锚点目标自己报了通过，没有要使用者看的）；嵌着的完成结果
  // 带着"需要你看的"，与页面同一个位置。摘要末尾那一句取决于写者戳，这里不钉。
  deepEqual(JSON.parse(JSON.stringify(accepted.acceptance)), {
    anchors: [
      { anchorId: "ac-1", criterion: "ac-1", conclusion: "met", basis: "target-word", grounds: [] },
    ],
    attention: {
      summary: "This accept leaves nothing in the record that needs the user's attention.",
      lines: [],
      omitted: 0,
    },
  });
  const attention = accepted.thenComplete?.completion?.attention;
  deepEqual(
    [attention?.state, attention?.lines, attention?.omitted, attention?.answersRecorded],
    ["none", [], 0, 0],
  );
  equal(
    attention?.summary.startsWith("Nothing in this Demand's record needs your attention."),
    true,
    attention?.summary,
  );
  equal(attention?.page, `${accepted.thenComplete?.completion?.archive.archiveRef}.md`);
  // 接受即归档：需求包已归档，活动根已删，归档旁边有这个 Demand 的一页。
  equal((await boardPackage(context, quick.requirementId)).status, "archived");
  equal(
    existsSync(path.join(root, ...scenarioDemandRootRef(quick.demandId).split("/"))),
    false,
    "active root survived the accept",
  );
  const archiveRef = accepted.thenComplete?.completion?.archive.archiveRef ?? "";
  const page = readFileSync(path.join(root, "Ledger", ...`${archiveRef}.md`.split("/")), "utf8");
  equal(page.includes(`- Demand: \`${quick.demandId}\``), true, page.slice(0, 400));
  return `preview=ready zero-write; apply=${quick.steps.map((entry) => entry.status).join("+")}; session prompts=${sessionPrompts?.status}; accept thenComplete=${accepted.thenComplete?.status}; package=archived`;
}

// ---- card-11/detach-workspace（ADR-0024：退出路径） ------------------------------------------------------

/** 计划里每一步的种类：共享步取 `stepKind`，宿主步取 `operationKind`（ADR-0024 把 Claude 的两个宿主步也按步骤种类命名）。 */
function planKinds(previewed: MaintenancePreviewResult): readonly string[] {
  return (previewed.plan?.steps ?? []).map(
    (step) => step.stepKind ?? step.operationKind ?? "<host-step>",
  );
}

/** 一次维护 preview：结果脱敏并按公共形状返回。 */
async function previewMaintenance(
  context: ScenarioContext,
  request: Readonly<Record<string, unknown>>,
): Promise<MaintenancePreviewResult> {
  const result = await maintain(context, { ...request, mode: "preview" });
  assertNoPrivatePath(context, result);
  return result.structuredContent as MaintenancePreviewResult;
}

/** 以 preview 返回的 planDigest apply 同一请求。 */
async function applyMaintenance<T extends MaintenanceMutationResult>(
  context: ScenarioContext,
  request: Readonly<Record<string, unknown>>,
  planDigest: string | null,
): Promise<T> {
  const result = await maintain(context, { ...request, mode: "apply", planDigest });
  assertNoPrivatePath(context, result);
  return result.structuredContent as T;
}

/** detach-workspace 的结果多一个 `leftBehind`：不碰并列出的相对路径或种类名（ADR-0024）。 */
interface DetachMutationResult extends MaintenanceMutationResult {
  readonly leftBehind?: readonly string[];
}

const CLAUDE_SETTINGS_REF = ".claude/settings.json";
const CLAUDE_LOCAL_SETTINGS_REF = ".claude/settings.local.json";
/** 用户自己的条目都不含 wakeflow 字样：detach 之后必须原样留下。 */
const USER_ALLOW_RULE = "Read(./docs/**)";
const USER_STATUS_LINE = Object.freeze({ type: "command", command: "echo scenario-status" });
const USER_IGNORE_RULE = "scenario-user-ignored/";
const OWNER_INSTRUCTION_TEXT = "# Product C\n\nOwner notes that Wakeflow must keep.\n";

/** 与 ProductA 同一父目录下的另一个产品仓库：配置里的相对放置（两种布局都成立）与磁盘绝对路径。 */
function siblingProduct(
  context: ScenarioContext,
  name: string,
): { readonly placement: string; readonly root: string } {
  const placement = path.posix.join(path.posix.dirname(context.workspace.productPlacement), name);
  return { placement, root: path.resolve(context.workspace.workspacePath, placement) };
}

interface AddedRepository {
  readonly name: string;
  readonly repositoryId: string;
  readonly windowId: string;
  readonly root: string;
  readonly instructionPath: string;
}

/**
 * 新建一个产品 Git 仓库（一次空提交，可带所有者自己的指令文件），再经 reconfigure 把它作为 `managed-block`
 * 仓库连同 primary pod 的产品窗口加进配置（能力卡 1.3）：apply 把托管块写进新仓库的指令文件。
 */
async function addManagedBlockRepository(
  context: ScenarioContext,
  name: string,
  ownerInstruction?: string,
): Promise<AddedRepository> {
  const { placement, root } = siblingProduct(context, name);
  mkdirSync(root, { mode: 0o755 });
  gitAt(root, "init", "--quiet");
  gitAt(root, "commit", "--quiet", "--allow-empty", "-m", "init");
  const instructionPath = path.join(root, context.driver.instructionFile);
  if (ownerInstruction !== undefined)
    writeFileSync(instructionPath, ownerInstruction, { mode: 0o644 });
  const desired = cloneConfigDocument(readConfigDocument(context.workspace.workspacePath));
  const topology = desired.topology as {
    readonly repositories: Record<string, unknown>[];
    readonly windows: Record<string, unknown>[];
  };
  const pods = desired.pods as readonly { readonly podId: string; readonly placement: string }[];
  const primary = pods.find((pod) => pod.placement === "primary");
  if (primary === undefined) throw new Error("current config lacks the primary pod");
  const repositoryId = `repository_${randomUUID()}`;
  const windowId = `window_${randomUUID()}`;
  topology.repositories.push({
    repositoryId,
    path: placement,
    displayName: name,
    instructionManagement: "managed-block",
  });
  topology.windows.push({
    windowId,
    podId: primary.podId,
    role: "product",
    displayName: name,
    root: { kind: "repository", repositoryId },
  });
  const request = { action: "reconfigure", request: { desiredConfig: desired } };
  const previewed = await previewMaintenance(context, request);
  equal(previewed.status, "ready", `${name}: ${previewed.blockerCodes.join(",")}`);
  const applied = await applyMaintenance(context, request, previewed.planDigest);
  equal(applied.status, "completed");
  const instruction = readFileSync(instructionPath, "utf8");
  ok(instruction.includes(WAKEFLOW_MANAGED_TEXT_MARKER_PREFIX), `${name} lacks the managed block`);
  if (ownerInstruction !== undefined) {
    ok(instruction.startsWith(ownerInstruction.trimEnd()), `${name} owner text was not kept`);
  }
  return { name, repositoryId, windowId, root, instructionPath };
}

function windowRuntimeProjectionPath(context: ScenarioContext, windowId: string): string {
  return path.join(
    context.workspace.workspacePath,
    `.wakeflow-local/runtime/hosts/${context.driver.hostId}/projections/window-runtime`,
    `${windowId}.json`,
  );
}

function configWindowIds(document: Record<string, unknown>): readonly string[] {
  const topology = document.topology as {
    readonly windows: readonly { readonly windowId: string }[];
  };
  return topology.windows.map((window) => window.windowId);
}

function configRepositoryIds(document: Record<string, unknown>): readonly string[] {
  const topology = document.topology as {
    readonly repositories: readonly { readonly repositoryId: string }[];
  };
  return topology.repositories.map((repository) => repository.repositoryId);
}

/** 多个根的字节快照：preview 零写与"只碰声明的根"都靠它。 */
function snapshotRoots(roots: readonly string[]): ReadonlyMap<string, ReadonlyMap<string, Buffer>> {
  return new Map(
    roots.map((directory) => [
      directory,
      snapshotWorkspaceBytes(directory, WORKSPACE_SNAPSHOT_SKIPPED_PREFIXES),
    ]),
  );
}

function assertRootsUnchanged(
  before: ReadonlyMap<string, ReadonlyMap<string, Buffer>>,
  roots: readonly string[],
  label: string,
): void {
  for (const directory of roots) {
    const snapshot = before.get(directory);
    if (snapshot === undefined) throw new Error(`no snapshot for ${label}`);
    const now = snapshotWorkspaceBytes(directory, WORKSPACE_SNAPSHOT_SKIPPED_PREFIXES);
    deepEqual(changedWorkspacePaths(snapshot, now), [], label);
  }
}

/** 前提阻塞：observe pod 仍打开且其 Demand 仍活动时，两种 detach 的 preview 都 blocked、不给 planDigest。 */
async function assertDetachPreconditionBlockers(
  context: ScenarioContext,
  state: ObservationScenarioState,
): Promise<void> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const previews = [
    await previewMaintenance(context, { action: "detach-workspace", request: {} }),
    await previewMaintenance(context, {
      action: "detach-repository",
      request: { repositoryId: context.repositoryId },
    }),
  ];
  for (const blocked of previews) {
    const codes = blocked.blockerCodes.join(",");
    equal(blocked.status, "blocked", codes);
    equal(blocked.planDigest, null);
    equal(blocked.plan, null);
    ok(blocked.blockerCodes.includes(`detach-pod-open:${state.pod.podId}`), codes);
    ok(blocked.blockerCodes.includes(`detach-demand-active:${state.demandId}`), codes);
  }
  // detach-workspace 不接受 repositoryId（ADR-0024：在代码里准入）。
  const misdirected = await context.connection.client.callTool({
    name: MAINTAIN_WORKSPACE_CONTRACT.name,
    arguments: {
      root,
      action: "detach-workspace",
      mode: "preview",
      request: { repositoryId: context.repositoryId },
    },
  });
  equal(misdirected.isError, true, "detach-workspace must not accept a repositoryId");
}

/** 取消 card-09 留下的 observe Demand 并按 card-10 的同一条路两段关闭其 pod：detach 的两个前提阻塞由此清除。 */
async function closeObservePod(
  context: ScenarioContext,
  state: ObservationScenarioState,
): Promise<void> {
  const root = context.workspace.workspacePath;
  if (!context.repositoryId) throw new Error("scenario ordering: fresh-initialize must run first");
  const reason = "Detach scenario cancels the observation Demand before closing its pod.";
  const cancelPreview = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "preview",
    demandId: state.demandId,
    reason,
  });
  const cancelPlanned = cancelPreview.structuredContent as {
    readonly status: string;
    readonly blockers: readonly string[];
    readonly planDigest: string | null;
  };
  equal(cancelPlanned.status, "ready", cancelPlanned.blockers.join(","));
  const cancelled = await call(context, CANCEL_DEMAND_CONTRACT.name, {
    root,
    mode: "apply",
    demandId: state.demandId,
    reason,
    planDigest: cancelPlanned.planDigest,
  });
  equal((cancelled.structuredContent as { readonly disposition: string }).disposition, "cancelled");
  const closeIntent = (branches: readonly unknown[]) => ({
    kind: "close",
    podId: state.pod.podId,
    branches,
  });
  const closing = await podApply(
    context,
    closeIntent([{ repositoryId: context.repositoryId, disposition: "abandoned" }]),
  );
  equal(closing.disposition, "closing");
  for (const role of ["product", "controller", "design", "test"]) {
    await decommissionPodWindow(context, state.pod.windowOf(role), state.pod.bindingOf(role));
  }
  gitInProduct(context, "worktree", "remove", "--force", state.pod.checkout);
  const closed = await podApply(context, closeIntent([]));
  equal(closed.disposition, "closed");
  equal(closed.pod, null);
}

/**
 * detach-repository ProductB：preview 零写，步骤含托管块删除与窗口投影退役并以 publish-config 收尾（没有
 * retire-config）；apply 后配置不再含该仓库与其窗口，只含托管块的指令文件随块一起消失，投影不在，ProductC 不动。
 */
async function detachRepository(
  context: ScenarioContext,
  productB: AddedRepository,
  productC: AddedRepository,
): Promise<string> {
  const root = context.workspace.workspacePath;
  ok(
    existsSync(windowRuntimeProjectionPath(context, productB.windowId)),
    "ProductB projection missing",
  );
  const request = { action: "detach-repository", request: { repositoryId: productB.repositoryId } };
  const roots = [root, productB.root, productC.root];
  const before = snapshotRoots(roots);
  const previewed = await previewMaintenance(context, request);
  equal(previewed.status, "ready", previewed.blockerCodes.join(","));
  const kinds = planKinds(previewed);
  ok(kinds.includes("remove-managed-block"), kinds.join(","));
  ok(kinds.includes("retire-window-projections"), kinds.join(","));
  equal(kinds.at(-1), "publish-config", kinds.join(","));
  equal(kinds.includes("retire-config"), false, kinds.join(","));
  assertRootsUnchanged(before, roots, "detach-repository preview wrote");
  const applied = await applyMaintenance(context, request, previewed.planDigest);
  equal(applied.status, "completed");
  const after = readConfigDocument(root);
  equal(
    configRepositoryIds(after).includes(productB.repositoryId),
    false,
    "ProductB still configured",
  );
  equal(
    configWindowIds(after).includes(productB.windowId),
    false,
    "ProductB window still configured",
  );
  ok(configRepositoryIds(after).includes(productC.repositoryId), "ProductC left the config");
  equal(
    existsSync(productB.instructionPath),
    false,
    "a block-only instruction file must be removed",
  );
  equal(
    existsSync(windowRuntimeProjectionPath(context, productB.windowId)),
    false,
    "projection kept",
  );
  assertRootsUnchanged(before, [productC.root], "detach-repository touched ProductC");
  return `detach-repository=${applied.status} (${kinds.join("+")}; block-only file gone; projection gone)`;
}

function readJsonDocument(file: string): Record<string, unknown> {
  return JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
}

function allowRulesOf(file: string): readonly string[] {
  const permissions = readJsonDocument(file).permissions as
    | { readonly allow?: unknown }
    | undefined;
  return Array.isArray(permissions?.allow) ? permissions.allow.map(String) : [];
}

/** Wakeflow 自己的状态行条目：命令里带现行标记（与维护操作的所有权判定同一常量）。 */
function statusLineIsWakeflows(file: string): boolean {
  const entry = readJsonDocument(file).statusLine as { readonly command?: unknown } | undefined;
  return (
    typeof entry?.command === "string" && entry.command.includes(CLAUDE_CODE_STATUSLINE_MARKER)
  );
}

/**
 * detach 之前程序根带 Wakeflow 的 MCP 规则；再放一条用户自己的允许规则、在 Test 面写一条用户自己的
 * `statusLine`（桌面会话传输没有状态栏，这一条是用户自己写进来的）——detach 必须精确删 Wakeflow 的条目、
 * 留下用户的（ADR-0024）。
 */
function prepareClaudeUserSettings(context: ScenarioContext): void {
  const root = context.workspace.workspacePath;
  const programSettings = path.join(root, CLAUDE_SETTINGS_REF);
  const rules = allowRulesOf(programSettings);
  ok(
    rules.some((rule) => rule.startsWith(WAKEFLOW_CLAUDE_CODE_MCP_SERVER_PERMISSION_RULE)),
    "program root lacks Wakeflow's MCP rule before detach",
  );
  const document = readJsonDocument(programSettings);
  document.permissions = {
    ...(document.permissions as Record<string, unknown>),
    allow: [...rules, USER_ALLOW_RULE],
  };
  writeFileSync(programSettings, `${JSON.stringify(document, null, 2)}\n`);
  const testLocal = path.join(root, "Test", CLAUDE_LOCAL_SETTINGS_REF);
  for (const local of [path.join(root, CLAUDE_LOCAL_SETTINGS_REF), testLocal]) {
    equal(existsSync(local) && statusLineIsWakeflows(local), false, "desktop wrote a statusLine");
  }
  const local = existsSync(testLocal) ? readJsonDocument(testLocal) : {};
  local.statusLine = { ...USER_STATUS_LINE };
  mkdirSync(path.dirname(testLocal), { recursive: true });
  writeFileSync(testLocal, `${JSON.stringify(local, null, 2)}\n`);
}

/** detach 之后：三处 settings 都没有含 wakeflow 的允许规则，用户规则与用户状态行原样留下。 */
function assertClaudeSettingsDetached(context: ScenarioContext): string {
  const root = context.workspace.workspacePath;
  for (const surface of ["", "Design", "Test"]) {
    const label = surface === "" ? "program root" : surface;
    const settings = path.join(root, surface, CLAUDE_SETTINGS_REF);
    if (existsSync(settings)) {
      const wakeflowRules = allowRulesOf(settings).filter((rule) => /wakeflow/iu.test(rule));
      deepEqual(wakeflowRules, [], `${label} still allows a Wakeflow rule`);
    }
    const local = path.join(root, surface, CLAUDE_LOCAL_SETTINGS_REF);
    if (existsSync(local)) {
      equal(statusLineIsWakeflows(local), false, `${label} still carries Wakeflow's statusLine`);
    }
  }
  ok(
    allowRulesOf(path.join(root, CLAUDE_SETTINGS_REF)).includes(USER_ALLOW_RULE),
    "user rule lost",
  );
  deepEqual(
    readJsonDocument(path.join(root, "Test", CLAUDE_LOCAL_SETTINGS_REF)).statusLine,
    { ...USER_STATUS_LINE },
    "user statusLine lost",
  );
  return "no Wakeflow rules, user rule kept, no Wakeflow statusLine, user statusLine kept";
}

interface DetachWorkspaceEvidence {
  readonly configDocumentBefore: Record<string, unknown>;
  readonly text: string;
}

/**
 * detach-workspace：用户自己的内容先放进去（工作区 .gitignore 一行；用户规则与用户状态行），preview 零写、
 * 两个宿主步按桌面会话传输核对、retire-config 收尾；apply 后配置改名为 wakeflow.detached.json（字节不变），托管块只删 Wakeflow 的、
 * 所有者正文与用户行留下，全部窗口投影不在，不碰的目录都在且列入 leftBehind，owner-managed 的 ProductA 整树不动。
 */
async function detachWholeWorkspace(
  context: ScenarioContext,
  productC: AddedRepository,
): Promise<DetachWorkspaceEvidence> {
  const root = context.workspace.workspacePath;
  if (!context.productWindowId)
    throw new Error("scenario ordering: fresh-initialize must run first");
  const gitignorePath = path.join(root, ".gitignore");
  const gitignoreBefore = readFileSync(gitignorePath, "utf8");
  ok(gitignoreBefore.includes(".wakeflow-local"), "workspace .gitignore lacks Wakeflow's block");
  const separator = gitignoreBefore.endsWith("\n") ? "" : "\n";
  writeFileSync(gitignorePath, `${gitignoreBefore}${separator}${USER_IGNORE_RULE}\n`);
  prepareClaudeUserSettings(context);
  const configBefore = readFileSync(path.join(root, "wakeflow.config.json"));
  const configDocumentBefore = readConfigDocument(root);
  const windowIds = configWindowIds(configDocumentBefore);
  ok(
    existsSync(windowRuntimeProjectionPath(context, context.productWindowId)),
    "projection missing",
  );

  const request = { action: "detach-workspace", request: {} };
  const roots = [root, context.workspace.productPath, productC.root];
  const before = snapshotRoots(roots);
  const previewed = await previewMaintenance(context, request);
  equal(previewed.status, "ready", previewed.blockerCodes.join(","));
  const kinds = planKinds(previewed);
  ok(kinds.includes("remove-managed-block"), kinds.join(","));
  ok(kinds.includes("retire-window-projections"), kinds.join(","));
  equal(kinds.at(-1), "retire-config", kinds.join(","));
  equal(kinds.includes("publish-config"), false, kinds.join(","));
  // ADR-0024 的两个 Claude 宿主步：规则删除步在计划里；状态行删除步只在有 Wakeflow 的状态行条目时计划，
  // 桌面会话传输没有状态栏（ADR-0025 D6），所以不在。
  ok(kinds.includes("remove-portable-settings-rules"), kinds.join(","));
  equal(kinds.includes("remove-statusline-entry"), false, kinds.join(","));
  assertRootsUnchanged(before, roots, "detach-workspace preview wrote");
  const detached = await applyMaintenance<DetachMutationResult>(
    context,
    request,
    previewed.planDigest,
  );
  equal(detached.status, "completed");
  const leftBehind = detached.leftBehind ?? [];
  for (const pattern of [/ledger/iu, /active/iu, /local/iu]) {
    ok(
      leftBehind.some((entry) => pattern.test(entry)),
      `leftBehind lacks ${pattern}: ${leftBehind.join(",")}`,
    );
  }
  equal(existsSync(path.join(root, "wakeflow.config.json")), false, "config survived detach");
  ok(
    readFileSync(path.join(root, "wakeflow.detached.json")).equals(configBefore),
    "wakeflow.detached.json is not the renamed config",
  );
  for (const directory of [".wakeflow-active", ".wakeflow-local", "Ledger", "Design", "Test"]) {
    ok(existsSync(path.join(root, directory)), `${directory} was removed by detach`);
  }
  for (const windowId of windowIds) {
    equal(
      existsSync(windowRuntimeProjectionPath(context, windowId)),
      false,
      `${windowId} projection kept`,
    );
  }
  const gitignoreAfter = readFileSync(gitignorePath, "utf8");
  equal(
    gitignoreAfter.includes(".wakeflow-local"),
    false,
    "workspace .gitignore still carries the block",
  );
  ok(gitignoreAfter.includes(USER_IGNORE_RULE), "the user's .gitignore rule was lost");
  const ownerInstruction = readFileSync(productC.instructionPath, "utf8");
  equal(
    ownerInstruction.includes(WAKEFLOW_MANAGED_TEXT_MARKER_PREFIX),
    false,
    "ProductC block kept",
  );
  ok(ownerInstruction.startsWith(OWNER_INSTRUCTION_TEXT.trimEnd()), "ProductC owner text damaged");
  assertRootsUnchanged(
    before,
    [context.workspace.productPath],
    "detach touched owner-managed ProductA",
  );
  const host = assertClaudeSettingsDetached(context);
  return {
    configDocumentBefore,
    text: `detach-workspace=${detached.status} (${kinds.join("+")}; leftBehind=${leftBehind.length}; config→detached.json byte-equal; user .gitignore rule kept; ProductC owner text kept; projections gone; ProductA untouched; ${host})`,
  };
}

/** detached 终态：status 与 verify 的只读回答，reconcile / reconfigure / fresh-initialize 的阻塞码。 */
async function assertDetachedTerminalState(
  context: ScenarioContext,
  configDocumentBefore: Record<string, unknown>,
): Promise<string> {
  const status = await readStatus(context);
  equal(status.view.overall, "detached");
  const owner = status.view.next.owner;
  ok(owner === null || owner === "none", `next has an owner: ${JSON.stringify(status.view.next)}`);
  const verify = await readVerify(context);
  equal(verify.ok, true, failingGatesText(verify));
  equal(verify.summary.fail, 0, failingGatesText(verify));
  ok(JSON.stringify(verify).includes("detached"), "verify does not report the detached state");
  const reconcile = await previewMaintenance(context, { action: "reconcile", request: {} });
  equal(reconcile.status, "blocked", reconcile.blockerCodes.join(","));
  equal(reconcile.planDigest, null);
  ok(reconcile.blockerCodes.includes("workspace-detached"), reconcile.blockerCodes.join(","));
  const reconfigure = await previewMaintenance(context, {
    action: "reconfigure",
    request: { desiredConfig: configDocumentBefore },
  });
  equal(reconfigure.status, "blocked", reconfigure.blockerCodes.join(","));
  ok(reconfigure.blockerCodes.includes("workspace-detached"), reconfigure.blockerCodes.join(","));
  const selection = scenarioFreshSelection(context);
  const fresh = await previewMaintenance(context, {
    action: "fresh-initialize",
    request: { selection },
  });
  equal(fresh.status, "blocked", fresh.blockerCodes.join(","));
  ok(fresh.blockerCodes.includes("detached-file-present"), fresh.blockerCodes.join(","));
  return `status=${status.view.overall} (next owner ${String(owner)}); verify ok=${verify.ok} fail=${verify.summary.fail}; reconcile+reconfigure=workspace-detached; fresh=detached-file-present`;
}

/**
 * card-11/detach-workspace（ADR-0024）：退出路径与进入路径共用一个事务。card-09 留下的 observe pod 仍打开、其 Demand
 * 仍活动，所以两种 detach 先都被前提阻塞；取消 Demand、关闭 pod 后，经 reconfigure 加两个 managed-block 仓库，用
 * detach-repository 分离其中一个，再 detach-workspace 整个工作区，最后核对 detached 终态下五个入口的回答。
 */
async function scenarioDetachWorkspace(context: ScenarioContext): Promise<string> {
  const state = context.observe;
  if (state === undefined) throw new Error("scenario ordering: status-and-verify must run first");
  await assertDetachPreconditionBlockers(context, state);
  await closeObservePod(context, state);
  const productB = await addManagedBlockRepository(context, "ProductB");
  const productC = await addManagedBlockRepository(context, "ProductC", OWNER_INSTRUCTION_TEXT);
  const repository = await detachRepository(context, productB, productC);
  const workspace = await detachWholeWorkspace(context, productC);
  const terminal = await assertDetachedTerminalState(context, workspace.configDocumentBefore);
  return `blocked=detach-pod-open+detach-demand-active (both intents), repositoryId on detach-workspace rejected; observe pod closed; ${repository}; ${workspace.text}; ${terminal}`;
}

const SCENARIO_RUNNERS: Readonly<Record<string, (context: ScenarioContext) => Promise<string>>> =
  Object.freeze({
    "card-01/fresh-initialize": scenarioFreshInitialize,
    "card-01/reconcile-noop": scenarioReconcileNoop,
    "card-01/reconfigure": scenarioReconfigure,
    "card-02/window-handshake": scenarioWindowHandshake,
    "card-02/window-replace": scenarioWindowReplace,
    "card-03/requirement-package": scenarioRequirementPackage,
    "card-04/create-demand": scenarioCreateDemand,
    "card-05/plan-implementation-task": scenarioPlanImplementationTask,
    "card-06/delivery-chain": scenarioDeliveryChain,
    "card-06/ambiguous-resolution": scenarioAmbiguousResolution,
    "card-08/evidence": scenarioRecordEvidence,
    "card-07/import-and-review": scenarioImportAndReview,
    "card-06/wake-controller": scenarioWakeController,
    "card-07/escalate-and-resume": scenarioEscalateAndResume,
    "card-05/test-contract": scenarioTestContract,
    "card-08/complete-and-archive": scenarioCompleteAndArchive,
    "card-04/complete-and-continue": scenarioCompleteAndContinue,
    "card-10/pod-lifecycle": scenarioPodLifecycle,
    "card-09/status-and-verify": scenarioStatusAndVerify,
    "card-09/active-projection": scenarioActiveProjection,
    "card-06/rejected-before-send-rearm": scenarioRejectedBeforeSendRearm,
    "card-07/rework-loop": scenarioReworkLoop,
    "card-07/blocked-and-resume": scenarioBlockedAndResume,
    "card-07/test-rerun": scenarioTestRerun,
    "card-07/product-defect-remediation": scenarioProductDefectRemediation,
    "card-07/test-contract-replacement": scenarioTestContractReplacement,
    "card-04/supplement-continuation": scenarioSupplementContinuation,
    "card-04/research-demand": scenarioResearchDemand,
    "card-06/indeterminate-resolution": scenarioIndeterminateResolution,
    "card-07/bug-attempt-capacity": scenarioBugAttemptCapacity,
    "card-04/quick-demand": scenarioQuickDemand,
    "card-11/detach-workspace": scenarioDetachWorkspace,
  });

/**
 * 每个场景一个 `test()`（open-items D8）：场景在同一个一次性工作区上顺序推进，前序场景失败时后续场景以
 * `skip` 明确标出被谁挡住，而不是整条链消失成一个 `not-run`。报告表在组结束时照旧输出。链由
 * `wakeflow-scenario-acceptance-claude-code-desktop.test.ts` 登记。
 */
export function registerScenarioAcceptance(): void {
  const driver = SCENARIO_HOST_DRIVER;
  describe(`scenario acceptance on ${driver.driverId} (nested layout)`, () => {
    let context: ScenarioContext | null = null;
    const outcomes: ScenarioOutcome[] = [];
    let blockedBy: string | null = null;
    before(async () => {
      const workspace = createScenarioWorkspace();
      const connection = await connectWakeflowMcpServerForTest(driver.createServer());
      context = { workspace, connection, driver };
    });
    after(async () => {
      const report = renderScenarioReport(outcomes);
      process.stdout.write(`\n${driver.driverId}/nested:\n${report}\n`);
      if (context !== null) {
        equal(report.includes(context.workspace.fixtureRoot), false);
        await context.connection.close();
        cleanupScenarioWorkspace(context.workspace);
      }
    });
    for (const scenario of SCENARIO_CATALOG) {
      test(`${scenario.scenarioId} on ${driver.driverId}: ${scenario.title}`, async (t) => {
        const runner = SCENARIO_RUNNERS[scenario.scenarioId];
        if (runner === undefined) {
          outcomes.push({ ...scenario, verdict: "not-run", evidence: "no runner" });
          throw new Error(`no runner for ${scenario.scenarioId}`);
        }
        if (context === null) throw new Error("scenario context was not created");
        if (blockedBy !== null) {
          outcomes.push({ ...scenario, verdict: "not-run", evidence: `blocked by ${blockedBy}` });
          t.skip(`blocked by ${blockedBy}`);
          return;
        }
        try {
          const evidence = await runner(context);
          outcomes.push({ ...scenario, verdict: "pass", evidence });
        } catch (error: unknown) {
          blockedBy = scenario.scenarioId;
          const message = error instanceof Error ? error.message : String(error);
          outcomes.push({
            ...scenario,
            verdict: "defect",
            evidence: message
              .split(context.workspace.fixtureRoot)
              .join("<workspace>")
              .slice(0, 200),
          });
          throw error;
        }
      });
    }
  });
}
