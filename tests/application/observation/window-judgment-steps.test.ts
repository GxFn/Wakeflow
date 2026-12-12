import { deepEqual, equal } from "node:assert/strict";
import { test } from "node:test";

import {
  judgeWindow,
  type WindowFacts,
  type WindowVerdict,
} from "../../../src/application/observation/window-judgment.js";
import {
  deriveClaimBlocker,
  derivePrepareBlockers,
} from "../../../src/capabilities/delivery/decide.js";
import {
  decideEndpointCommand,
  type EndpointBindingState,
  type EndpointCommand,
  type EndpointState,
} from "../../../src/capabilities/endpoint/decide.js";
import {
  WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES,
  WAKEFLOW_TEST_TARGET_PHASE_RULES,
  wakeflowOutcomeRecording,
} from "../../../src/contracts/vocabulary/wakeflow-target-phases.js";
import { isReleasableOrphanWorkClaim } from "../../../src/governance/delivery/work-claims.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import type { WakeflowWindowStep } from "../../../src/workspace/host-runtime/wakeflow-window-transport-port.js";
import { BOUND, windowFactsOf } from "./window-judgment-product.fixture.js";

/**
 * 级别 0（纯逻辑）：窗口判断给出的步骤按次序过各自的准入（1.4.12 T0c）。判断（执行组）点名动作，宿主层把它写成
 * 步骤（`port.renderSteps`），准入在别处：登记的四个操作是端点的 `decideEndpointCommand`，记结局是投递切片的守卫读的
 * 那张表（`wakeflowOutcomeRecording`）与路由的绑定，重新准备是 `derivePrepareBlockers` 与 `deriveClaimBlocker`——这条缝
 * 哪一边的测试都看不见。在 T0a 的乘积（共用夹具）乘上认领所在目标的阶段与两种工作类型、Claude Code 的两种传输上逐个
 * 状态：取判断与步骤，一步一步检查，每步之后把它对阶段、认领与绑定的效果带给下一步。一个状态通过：判断请使用者，或
 * 不点名步骤，或每一步都在它那一轮被准入；剩下的活归目标或测试窗口时，那个窗口还跑着收到投递的会话（更严的那一条：
 * 没有它，L07 DE1 会藏在"等目标"后面）。不通过的状态必须落在一条预期失败里，被拒的正是它钉住的一步与原因；预期失败
 * 里的状态通过了就是修好了（一部分或全部），测试失败，修它的那一批收窄或删掉这一条。Codex 不在这里：它的端口对任何
 * 动作都不给步骤、在场永远说不出（1.4.10 关掉，`codex-window-transport-port.ts`），每个状态要么因"不点名步骤"通过、
 * 要么因在场说不出而先观察，测不到这条缝。1.4.12 E3c（H40）：不持有认领的窗口也可能有一份等新信封的投递，它的
 * 步骤最后要重新准备，或在窗口的事做完之后由再判断给出这一步；判断说不用动就不通过。
 */

const WINDOW = "window-under-test";
const LAUNCHED = "session-launched";
/** inspect 交回的那一代绑定：认领与投递的信封记下的都是它。 */
const INSPECTED: EndpointBindingState = Object.freeze({
  bindingId: "binding-inspected",
  bindingDigest: "digest-inspected",
  handleValue: BOUND,
  launchIntentDigest: "intent",
});
const CLAIM_DIGEST = "claim-digest";
/** 换绑之前的那一代绑定：等一份新信封的目标，它的投递签发给的是这一代（1.4.12 E3c，H40）。 */
const EARLIER_BINDING = "binding-earlier";
/** 两个会话都有 `session-start` 记录：恢复的是绑定的那个，开出来的是新的。 */
const STARTED: ReadonlySet<string> = new Set([BOUND, LAUNCHED]);
const NONE: ReadonlySet<string> = new Set();
/** 存活观察的种类只进回执，端点的决定只读 `presence`（`capabilities/endpoint/decide.ts` 的 `ClosureLiveness`）。 */
const TRANSPORTS = Object.freeze({
  tmux: { transport: CLAUDE_CODE_HOST.transports.tmux, livenessKind: "tmux-panes" },
  desktop: { transport: CLAUDE_CODE_HOST.transports.desktop, livenessKind: "desktop-sessions" },
} as const);
type TransportName = keyof typeof TRANSPORTS;
/** 助手打印的观察里是哪个会话：恢复与原地重启还是绑定的那个，开窗口与认下接替的是另一个。 */
const HELPER_SESSION: Readonly<Record<string, string>> = {
  resume: BOUND,
  launch: LAUNCHED,
  rebind: LAUNCHED,
};
/** 把绑定的那段对话找回来的步骤：tmux 助手的 `resume`，桌面 app 的 `unarchive_session`。 */
const RESTORING = new Set(["resume", "unarchive_session"]);
const IMPLEMENTATION_RULES: Readonly<
  Record<string, { readonly frontier: { owner: string } | null }>
> = WAKEFLOW_IMPLEMENTATION_TARGET_PHASE_RULES;
const TEST_RULES: Readonly<Record<string, { readonly stage: string | null }>> =
  WAKEFLOW_TEST_TARGET_PHASE_RULES;

type WorkType = "implementation" | "test";
/**
 * 认领所在的目标：阶段，与判断看不见的两件事——这一代的落地记录到了没有；准备好而记录没到时，那一次发送是发出去
 * 之前就失败了，还是发出去了（`deriveDeliveryDisposition`：前者第一次就记为发送前被拒，后者是 indeterminate，认领
 * 留着）。记结局那一步按它们定处置；别的认领 `attempt` 为 null。
 */
interface Holding {
  readonly workType: WorkType;
  readonly phase: string;
  readonly recordArrived: boolean;
  readonly attempt: "failed-before-send" | "sent" | null;
  /** 投递签发给了窗口换绑之前的那一代、窗口不持有认领（1.4.12 E3c，H40）；认领所在的目标为 false。 */
  readonly earlier: boolean;
}
type HoldingShape = readonly [phase: string, recordArrived: boolean, attempt: Holding["attempt"]];
const phaseOf = (workType: WorkType, phase: string) =>
  workType === "test" ? `test-${phase}` : phase;
const holdingsIn = (shapes: readonly HoldingShape[], earlier = false): readonly Holding[] =>
  (["implementation", "test"] as const).flatMap((workType) =>
    shapes.map(([phase, recordArrived, attempt]) =>
      Object.freeze({
        workType,
        phase: phaseOf(workType, phase),
        recordArrived,
        attempt,
        earlier,
      }),
    ),
  );
const NO_CLAIM = [null];
const LANDED = holdingsIn([["host-effect-accepted", true, null]]);
const NOT_LANDED = holdingsIn([
  ["delivery-prepared", false, "failed-before-send"],
  ["delivery-prepared", false, "sent"],
  ["delivery-prepared", true, null],
]);
/** 发出去了而结局未定：投递事实读成说不出（`landingOf`），所以只在说不出的事实下。 */
const INDETERMINATE = holdingsIn([
  ["host-effect-indeterminate", false, null],
  ["host-effect-indeterminate", true, null],
]);
/** 投递事实说不出时判断看不见落地：六种都可能。 */
const UNREAD = [...LANDED, ...NOT_LANDED, ...INDETERMINATE];
/**
 * 等一份新信封的目标（1.4.12 E3c，H40）：放掉认领、重开并换绑之后停下，目标留在准许 `after-binding-replaced` 的三个
 * 阶段。记结局不在它的步骤里，发送的情形无关。
 */
const EARLIER = holdingsIn(
  [
    ["delivery-prepared", false, null],
    ["host-effect-accepted", true, null],
    ["host-effect-indeterminate", false, null],
  ],
  true,
);

/**
 * 可达性。前三条是调研 t0c 第 4 节的，第四条是 T0c 第 1 项读出来的：
 * - 认领只在投递准备好（结局还没记）、已接受（有落地）、indeterminate（没有落地记录）。判断的"落地"只认已接受的结局
 *   点名的记录（`window-delivery-facts.ts` 的 `landingOf`），所以准备好时它为空，而记录可能已经到了；indeterminate 时
 *   投递事实说不出（发送证明不了落地，没有记录也证明不了没落地）；结果导入
 *   了，阶段到 result-reported、认领随导入释放，还持有认领要一次中断（L07 DE2）；投递事实说不出（null）时六种都可能。
 * - 认领在没有登记的窗口上算孤儿：`isReleasableOrphanWorkClaim` 下面照算（去掉第四条时才用得上）。
 * - 在场说不出（unknown、unobservable）时先观察：Controller 给 inspect 一份新的观察再照步骤做（windows-and-pods 参考），
 *   所以读 inspect 那份存活观察的一步与"剩下的活归谁"这时都不算。
 * - 没有登记的窗口不持有活动 Demand 的认领：认领只由准备与 rearm 在读到绑定之后取、取下之后再读一次绑定
 *   （`delivery/service.ts` 的 `takeClaim`）；配置里的窗口只有 decommission 退役登记，持有认领时拒绝（`claim-held`，在
 *   绑定存储的锁内复核），replace 同样拒绝、窗口仍是登记的；换传输在有活动 Demand 时阻塞；分离仓库、关 pod 在占着它的
 *   Demand 活动时阻塞，窗口随之离开配置（此后是 window-unknown）；对账只清配置之外的窗口的登记。所以"没有登记的窗口
 *   持有已落地投递的认领"（调研第 4 节的第三族）一串依次的调用与宿主事件到不了。
 *   并发不在这条规则里（登记 B29，等真实发生）：准备在绑定存储的锁外写下认领、再读绑定，`settleClaim` 释放延后的孤儿、
 *   追加之后才取新认领而不再读绑定，其间的 decommission 或 replace 都看不到认领。留下的是没有登记的窗口持有一个刚准备
 *   好的投递的认领，或登记的窗口持有的认领记着旧绑定；落地跟不上（观察器只为绑定的会话写 user-prompt-submit），记结局
 *   （binding-missing、binding-changed）、重新准备（target-phase:delivery-prepared）与 rearm（binding-changed）都拒绝——
 *   一条死路，修在投递切片，不在这里钉。中断留下的认领（不活动的 Demand）也不在这里。
 */
function holdings(facts: WindowFacts): readonly (Holding | null)[] {
  if (!facts.claimHeld) return facts.earlierBindingDelivery ? EARLIER : NO_CLAIM;
  if (facts.binding === "unregistered" || facts.delivery?.resultImported === true) return [];
  if (facts.delivery === null) return UNREAD;
  return facts.delivery.landing === null ? NOT_LANDED : LANDED;
}

/**
 * 一个状态里步骤、准入与条目读的全部。它们只拿到投影；备忘按投影的每一个成员取键（`checkerFor`），所以要多读一个
 * 事实就得先把它加进投影，键随之变。
 */
interface Projection {
  readonly transport: TransportName;
  readonly condition: WindowVerdict["condition"];
  readonly action: WindowVerdict["action"];
  readonly reason: WindowVerdict["reason"];
  readonly bound: boolean;
  readonly presence: WindowFacts["presence"]["kind"];
  readonly checkout: WindowFacts["checkout"];
  /**
   * 记下的结局留着认领时再判断一次的结果（"之后再 inspect"）：accepted 是同一份事实换上落地，indeterminate 是同一份
   * 事实而投递说不出；没有认领为 null。
   */
  readonly afterRecord: Readonly<Record<"accepted" | "indeterminate", Verdict>> | null;
  readonly holding: Holding | null;
}
type Verdict = Pick<WindowVerdict, "action" | "reason">;
/** 步骤一路改的：窗口的绑定、认领、目标的阶段、上一个助手打印的会话、对话有没有被找回来。 */
interface Run {
  binding: EndpointBindingState | null;
  claimHeld: boolean;
  phase: string | null;
  observed: string | null;
  restored: boolean;
  /** 步骤里重新准备过。 */
  prepared: boolean;
}
type Outcome = Readonly<
  { end: "pass" | "asks" | "observe-first" } | { end: "refused"; refused: string }
>;
const PASS: Outcome = { end: "pass" };
const OBSERVE_FIRST: Outcome = { end: "observe-first" };
const refused = (refusal: string): Outcome => ({ end: "refused", refused: refusal });

/** 认领的年龄与持有会话按记录结束没有不是窗口事实：取放行最少的值，放行的就只凭窗口事实与孤儿判断。 */
function endpointState(projection: Projection, run: Run): EndpointState {
  const hostId = CLAUDE_CODE_HOST.hostId;
  const { port } = TRANSPORTS[projection.transport].transport;
  const orphan = isReleasableOrphanWorkClaim(
    { hostId, bindingId: INSPECTED.bindingId },
    { hostId, currentBindingId: run.binding?.bindingId ?? null, holderListed: true },
  );
  return {
    windowKnown: true,
    launchIntentDigest: "intent",
    hasLocator: port.hasLocator,
    relocation: port.relocation,
    worktreeRequired: projection.checkout !== "not-applicable",
    binding: run.binding,
    claim: run.claimHeld
      ? { claimId: "claim", claimDigest: CLAIM_DIGEST, expired: false, orphan }
      : null,
    handleOwners: new Map(run.binding === null ? [] : [[run.binding.handleValue, WINDOW]]),
    startedSessions: STARTED,
    endedSessions: NONE,
    clearEndedSessions: NONE,
    holderGone: false,
  };
}

function registration(
  step: Extract<WakeflowWindowStep, { kind: "registration" }>,
  projection: Projection,
  run: Run,
): Outcome | null {
  const { presence } = projection;
  if (step.observation === "inspect-liveness" && presence !== "present" && presence !== "absent")
    return OBSERVE_FIRST;
  if (step.observation === "helper-output" && run.observed === null)
    return refused(`${step.operation}: no helper observation before it`);
  const observation = {
    handleValue: run.observed ?? "",
    launchIntentDigest: "intent",
    locatorRefusal: null,
    hasWorktreeObservation: true,
  };
  const expected = {
    expectedBindingId: INSPECTED.bindingId,
    expectedBindingDigest: INSPECTED.bindingDigest,
  };
  const command: EndpointCommand =
    step.operation === "release-claim"
      ? {
          operation: "release-claim",
          expectedClaimDigest: CLAIM_DIGEST,
          liveness: {
            kind: TRANSPORTS[projection.transport].livenessKind,
            presence: presence === "present" ? "alive" : "absent",
          },
        }
      : step.operation === "register"
        ? { operation: "register", observation }
        : { operation: step.operation, observation, ...expected };
  const decision = decideEndpointCommand(WINDOW, endpointState(projection, run), command);
  if (!decision.accepted) return refused(`${step.operation}: ${decision.reason}`);
  if (step.operation === "release-claim") run.claimHeld = false;
  if (step.operation === "register" || step.operation === "replace")
    run.binding = {
      ...INSPECTED,
      bindingId: "binding-new",
      bindingDigest: "digest-new",
      handleValue: observation.handleValue,
    };
  return null;
}

/**
 * 记结局：阶段由守卫读的那张表准入，再按服务的次序要路由的绑定还是信封记下的那一个（没有是 binding-missing，换过是
 * binding-changed）。处置照 `deriveDeliveryDisposition`：这一代的落地记录到了是 accepted；没到时，准备好的投递发出去
 * 之前就失败了记为发送前被拒，发出去了第一次记是 indeterminate（认领留着）；indeterminate 的由 Controller 显式解决为
 * 发送前被拒——同一串步骤里对发出去的那一次再记一次也是这个解决，不是第二个 indeterminate（聚合拒绝它）。被拒的处置
 * 释放认领。重新准备：窗口要有绑定（路由的 `binding-missing`），阶段与认领的阻塞项来自切片的两个纯决定，绑定换过就
 * 不必先 rearm。
 */
function toolStep(tool: string, holding: Holding | null, run: Run): Outcome | null {
  if (holding === null || run.phase === null) return refused(`${tool}: no delivery for it`);
  const issuedTo = holding.earlier ? EARLIER_BINDING : INSPECTED.bindingId;
  if (tool === "wakeflow_record_delivery_outcome") {
    if (wakeflowOutcomeRecording(run.phase) === null)
      return refused(`${tool}: target-phase:${run.phase}`);
    if (run.binding?.bindingId !== issuedTo)
      return refused(`${tool}: ${run.binding === null ? "binding-missing" : "binding-changed"}`);
    const disposition = holding.recordArrived
      ? "accepted"
      : holding.attempt === "sent" && wakeflowOutcomeRecording(run.phase) === "first"
        ? "indeterminate"
        : "rejected";
    run.phase = phaseOf(holding.workType, `host-effect-${disposition}`);
    run.claimHeld &&= disposition !== "rejected";
    return null;
  }
  if (tool !== "wakeflow_prepare_delivery") return refused(`${tool}: no admission modelled for it`);
  if (run.binding === null) return refused(`${tool}: binding-missing`);
  const holder = run.claimHeld
    ? { demandId: "demand", targetTaskId: "target", deliveryId: "delivery" }
    : null;
  const claimed = deriveClaimBlocker(holder, "demand", "target", ["delivery"]).blocker;
  const blockers = [
    ...derivePrepareBlockers({
      workType: holding.workType,
      phase: run.phase,
      generation: 1,
      bindingReplaced: run.binding.bindingId !== issuedTo,
    }),
    ...(claimed === null ? [] : [claimed]),
  ];
  if (blockers.length > 0) return refused(`${tool}: ${blockers.join(",")}`);
  run.phase = phaseOf(holding.workType, "delivery-prepared");
  run.claimHeld = true;
  run.prepared = true;
  return null;
}

function applyStep(step: WakeflowWindowStep, projection: Projection, run: Run): Outcome | null {
  switch (step.kind) {
    case "ask-user":
      return { end: "asks" };
    case "helper":
      run.observed = HELPER_SESSION[step.command] ?? run.observed;
      run.restored ||= RESTORING.has(step.command);
      return null;
    case "host-tool":
      run.restored ||= RESTORING.has(step.tool);
      return null;
    case "registration":
      return registration(step, projection, run);
    case "tool":
      return toolStep(step.tool, projection.holding, run);
  }
}

/** 剩下的活归目标或测试窗口（阶段表：实现的前沿是导入结果，测试的 stage 是 test-result-planning）时它要有一步。 */
function ownerHasStep(projection: Projection, run: Run): Outcome {
  const { holding, presence } = projection;
  if (holding === null || run.phase === null) return PASS;
  const windowOwnsRest =
    holding.workType === "test"
      ? TEST_RULES[run.phase]?.stage === "test-result-planning"
      : IMPLEMENTATION_RULES[run.phase]?.frontier?.owner === "target-result-import";
  if (!windowOwnsRest) return PASS;
  if (presence === "unknown" || presence === "unobservable") return OBSERVE_FIRST;
  const runsDelivery =
    run.binding?.bindingId === INSPECTED.bindingId && (presence === "present" || run.restored);
  return runsDelivery
    ? PASS
    : refused(`owner: ${run.phase} waits on a window that does not run the delivery`);
}

function renderStepsOf(projection: Projection, verdict: Verdict): readonly WakeflowWindowStep[] {
  return TRANSPORTS[projection.transport].transport.port.renderSteps({
    ...verdict,
    windowId: WINDOW,
    bound: projection.bound,
    launchValues: null,
  });
}

/**
 * 一串步骤。记下的结局留着认领（落地记录到了是 accepted，发出去的那一次第一次记是 indeterminate）时步骤到此为止：
 * Controller 再 inspect，照新的判断做（参考里"结果留着认领就停下"）——这里取同一份事实换了落地的那个判断，从此刻的
 * 状态接着走，只再判断一次。
 */
function runSteps(
  projection: Projection,
  steps: readonly WakeflowWindowStep[],
  run: Run,
  reinspected = false,
): Outcome {
  for (const step of steps) {
    const outcome = applyStep(step, projection, run);
    if (outcome !== null) return outcome;
    if (step.kind !== "tool" || step.tool !== "wakeflow_record_delivery_outcome" || !run.claimHeld)
      continue;
    if (reinspected || projection.afterRecord === null || projection.holding === null)
      return refused(`${step.tool}: the claim is still held after inspecting again`);
    const landed = run.phase === phaseOf(projection.holding.workType, "host-effect-accepted");
    const again = projection.afterRecord[landed ? "accepted" : "indeterminate"];
    // 这一次的尝试已经记过：再记的只能是对 indeterminate 的解决。
    const holding = { ...projection.holding, phase: run.phase ?? "", attempt: null };
    return runSteps(
      { ...projection, ...again, holding },
      renderStepsOf(projection, again),
      run,
      true,
    );
  }
  // 等一份新信封的目标而步骤里没有重新准备：判断说不用动就是死路（H40，旧投递的结局与导入都到不了），测试失败；
  // 窗口先要找回、重开、认下、重启或等这一轮时，做完之后窗口没有别的事，再 inspect 的判断是 `prepare-delivery`
  // （判断的用例与乘积钉住这一点），这里接着走渲染器给它的步骤，不自己造（第二评审 T4）。
  if (projection.holding?.earlier === true && !run.prepared) {
    if (projection.action === "none")
      return refused("none: the target waits on a delivery issued to an earlier binding");
    const again = renderStepsOf(projection, { action: "prepare-delivery", reason: null });
    if (again.length === 0) return refused("prepare-delivery: the renderer gives no step");
    for (const step of again) {
      const outcome = applyStep(step, projection, run);
      if (outcome !== null) return outcome;
    }
  }
  return ownerHasStep(projection, run);
}

function startSteps(projection: Projection, steps: readonly WakeflowWindowStep[]): Outcome {
  return runSteps(projection, steps, {
    binding: projection.bound ? INSPECTED : null,
    claimHeld: projection.holding !== null && !projection.holding.earlier,
    phase: projection.holding?.phase ?? null,
    observed: null,
    restored: false,
    prepared: false,
  });
}

interface ExpectedFailure {
  readonly row: string;
  readonly batch: string;
  readonly refused: readonly string[];
  readonly when: (projection: Projection) => boolean;
}
/**
 * 预期失败：每条以它代表的登记行为键、写明修它的批次，钉住今天被拒的那一步与原因（每个都要碰到）。条目里的状态
 * 通过了或被拒在别的地方、条目一个状态也碰不到（修在判断里，动作变了）、钉住的拒绝有一个不再出现，或条目外的状态
 * 失败了，测试都失败，消息点名条目。T0c 钉下的最后一条（检出没了而持有认领时先释放，活着的窗口拒绝）在 1.4.12 E3b
 * 修好：那一行先看投递，没落地先记结局。
 */
const EXPECTED_FAILURES: readonly ExpectedFailure[] = [];

interface Checked {
  readonly steps: readonly WakeflowWindowStep[];
  readonly outcome: Outcome;
  readonly entry: ExpectedFailure | undefined;
}
function check(projection: Projection): Checked {
  const steps = renderStepsOf(projection, projection);
  const entry = EXPECTED_FAILURES.find((candidate) => candidate.when(projection));
  return { steps, outcome: startSteps(projection, steps), entry };
}
/**
 * 同一个投影只检查一次：外层按投影里认领之外的每一个成员取键，里层按认领本身（几个固定的值；按身份认，只会多算、
 * 不会认错）。
 */
const checked = new Map<string, Map<Holding | null, Checked>>();
function checkerFor(base: Omit<Projection, "holding">): (holding: Holding | null) => Checked {
  const key = Object.values(base)
    .map((value) => (typeof value === "object" ? JSON.stringify(value) : String(value)))
    .join("|");
  const byHolding = checked.get(key) ?? new Map<Holding | null, Checked>();
  checked.set(key, byHolding);
  return (holding) => {
    const found = byHolding.get(holding) ?? check({ ...base, holding });
    byHolding.set(holding, found);
    return found;
  };
}

const LANDING = Object.freeze({ recordId: "landing", recordedAt: "2026-12-07T08:00:00.000Z" });
const verdictKey = ({ action, reason }: Verdict): Verdict => ({ action, reason });
/** 同一份事实，记下 accepted（投递落地、结果没导入）或 indeterminate（投递说不出）之后的判断。 */
function afterRecordOf(facts: WindowFacts): Projection["afterRecord"] {
  if (!facts.claimHeld) return null;
  const delivery = {
    landing: null,
    resultImported: false,
    outsidePromptsSinceLanding: 0,
    nudgesSinceLanding: 0,
    quietMilliseconds: 0,
    ...facts.delivery,
  };
  return {
    accepted: verdictKey(judgeWindow({ ...facts, delivery: { ...delivery, landing: LANDING } })),
    indeterminate: verdictKey(judgeWindow({ ...facts, delivery: null })),
  };
}

function* states() {
  for (const transport of ["tmux", "desktop"] as const)
    for (const facts of windowFactsOf(TRANSPORTS[transport].transport)) {
      const { condition, action, reason } = judgeWindow(facts);
      const afterRecord = afterRecordOf(facts);
      const checkHolding = checkerFor({
        transport,
        condition,
        action,
        reason,
        bound: facts.binding === "registered",
        presence: facts.presence.kind,
        checkout: facts.checkout,
        afterRecord,
      });
      for (const holding of holdings(facts)) yield { facts, holding, ...checkHolding(holding) };
    }
}

test("窗口判断的步骤按次序过各自的准入：每个可达状态通过、请使用者、先观察，或落在钉住被拒一步的预期失败里", () => {
  const tally = new Map<string, number>();
  const refusals = new Map<string, Set<string>>();
  let count = 0;
  for (const { facts, holding, steps, outcome, entry } of states()) {
    count += 1;
    const state = () => JSON.stringify({ facts, holding, steps });
    if (entry !== undefined && outcome.end !== "refused")
      throw new Error(
        `the expected failure ${entry.row} has a state that now passes: narrow or delete it (batch ${entry.batch}): ${state()}`,
      );
    if (
      outcome.end === "refused" &&
      entry !== undefined &&
      !entry.refused.includes(outcome.refused)
    )
      throw new Error(
        `the expected failure ${entry.row} meets a refusal it does not pin, ${outcome.refused}: narrow or change it (batch ${entry.batch}): ${state()}`,
      );
    if (outcome.end === "refused" && entry === undefined)
      throw new Error(`${outcome.refused}: ${state()}`);
    if (entry !== undefined && outcome.end === "refused")
      refusals.set(entry.row, (refusals.get(entry.row) ?? new Set()).add(outcome.refused));
    const key = entry?.row ?? outcome.end;
    tally.set(key, (tally.get(key) ?? 0) + 1);
  }
  // indeterminate 的认领只配说不出的投递事实（1.4.12 E3b），读得出而没落地的事实下少了它的四种。1.4.12 E3c（H40）：
  // 已登记、不持有认领的窗口多了一维，目标等着一份签发给先前绑定的投递，配那三个阶段两种工作类型（570,240 起）。
  equal(count, 632_448);
  for (const entry of EXPECTED_FAILURES) {
    if (!tally.has(entry.row))
      throw new Error(
        `the expected failure ${entry.row} is reached by no state: no longer needed, delete it (batch ${entry.batch})`,
      );
    deepEqual(
      [...(refusals.get(entry.row) ?? [])].sort(),
      [...entry.refused].sort(),
      `the expected failure ${entry.row} no longer meets every refusal it pins: narrow it (batch ${entry.batch})`,
    );
  }
  deepEqual(
    [...tally.keys()].sort(),
    ["asks", "observe-first", "pass", ...EXPECTED_FAILURES.map((entry) => entry.row)].sort(),
  );
});
