import {
  WINDOW_NUDGE_LIMIT,
  WINDOW_STALL_QUIET_MILLISECONDS,
  type WindowDeliveryFacts,
  type WindowFacts,
  type WindowPresence,
} from "../../../src/application/observation/window-judgment.js";
import { WAKEFLOW_WINDOW_SCREENS } from "../../../src/contracts/vocabulary/wakeflow-window-judgment.js";
import { CLAUDE_CODE_HOST } from "../../../src/hosts/claude-code/claude-code-host.js";
import { CODEX_HOST } from "../../../src/hosts/codex/codex-host.js";
import type { WakeflowHostTransport } from "../../../src/workspace/host/wakeflow-host.js";

/**
 * 窗口判断的事实乘积（1.4.12 T0a 写在 `window-judgment-product.test.ts` 里，T0c 搬到这里，两个测试共用）。乘积只取
 * `assembleWindowFacts` 交得出的组合：判断事实取自宿主值里的传输；没有绑定的窗口没有清空、换会话、对话过、在等与
 * 版本旧；清空与换会话只在凭进程认得出会话的传输上、互斥，在场且跑的就是绑定会话时都不成立；没有认领时没有投递
 * 事实；检出的分支只在检出没了时有值；目标等着一份签发给先前绑定的投递只在已登记、不持有认领的窗口上（1.4.12 E3c，
 * H40：此前"没有认领"只与"没有投递"配对）。夹具只造事实，断言在用例里。
 */

export const BOUND = "session-bound";

/** 判断读的四条传输事实，与汇集读的那一条（凭进程认不认得出会话）。 */
type FactsTransport = Pick<
  WakeflowHostTransport,
  | "restartInPlace"
  | "windowLaunch"
  | "windowClose"
  | "clearedSessionReturn"
  | "clearedSessionRebind"
>;

const CHECKOUTS = [
  ["not-applicable", "unknown"],
  ["present", "unknown"],
  ["unknown", "unknown"],
  ["missing", "present"],
  ["missing", "absent"],
  ["missing", "unknown"],
] as const;
const DELIVERIES: readonly (Readonly<WindowDeliveryFacts> | null)[] = [
  null,
  ...[null, { recordId: "landing", recordedAt: "2026-12-07T08:00:00.000Z" }].flatMap((landing) =>
    [false, true].flatMap((resultImported) =>
      [0, 1].flatMap((outsidePromptsSinceLanding) =>
        [WINDOW_STALL_QUIET_MILLISECONDS - 1, WINDOW_STALL_QUIET_MILLISECONDS].flatMap(
          (quietMilliseconds) =>
            // 推的次数只在落地之后才有：上限两侧各一个（1.4.12 E1a）。
            (landing === null ? [0] : [WINDOW_NUDGE_LIMIT - 1, WINDOW_NUDGE_LIMIT]).map(
              (nudgesSinceLanding) => ({
                landing,
                resultImported,
                outsidePromptsSinceLanding,
                nudgesSinceLanding,
                quietMilliseconds,
              }),
            ),
        ),
      ),
    ),
  ),
];

function presences(bound: boolean): WindowPresence[] {
  const running = bound ? [BOUND, null, "session-other"] : [null, "session-other"];
  return [
    { kind: "unknown" },
    { kind: "unobservable" },
    { kind: "absent", resumable: false },
    { kind: "absent", resumable: true },
    ...running.flatMap((sessionId) =>
      WAKEFLOW_WINDOW_SCREENS.map((screen) => ({ kind: "present" as const, sessionId, screen })),
    ),
  ];
}

const flags = (varies: boolean) => (varies ? [false, true] : [false]);

type SessionFacts = Pick<
  WindowFacts,
  "presence" | "cleared" | "switched" | "conversed" | "hostAwaitingUser" | "stale"
>;

/** 会话一面：没有绑定的窗口只有在场；清空与换会话互斥，只在认得出会话、跑的不是绑定会话时成立。 */
function sessionFacts(bound: boolean, rebind: boolean): SessionFacts[] {
  return presences(bound).flatMap((presence) => {
    const runsBound = presence.kind === "present" && presence.sessionId === BOUND;
    const changes: [boolean, boolean][] =
      bound && rebind && !runsBound
        ? [
            [false, false],
            [true, false],
            [false, true],
          ]
        : [[false, false]];
    return changes.flatMap(([cleared, switched]) =>
      flags(bound).flatMap((conversed) =>
        flags(bound).flatMap((hostAwaitingUser) =>
          flags(bound).map((stale) => ({
            presence,
            cleared,
            switched,
            conversed,
            hostAwaitingUser,
            stale,
          })),
        ),
      ),
    );
  });
}

/**
 * 认领一面：检出、是不是自己、认领与（只在有认领时的）投递事实，或（只在没有认领时的）签发给先前绑定的在飞投递。
 */
const HOLDINGS = CHECKOUTS.flatMap(([checkout, checkoutBranch]) =>
  [false, true].flatMap((self) =>
    [false, true].flatMap((claimHeld) =>
      (claimHeld ? DELIVERIES : [null]).flatMap((delivery) =>
        flags(!claimHeld).map((earlierBindingDelivery) => ({
          checkout,
          checkoutBranch,
          self,
          claimHeld,
          delivery,
          earlierBindingDelivery,
        })),
      ),
    ),
  ),
);

/** 一种传输上的乘积。 */
export function* windowFactsOf(transport: Readonly<FactsTransport>): Generator<WindowFacts> {
  const { restartInPlace, windowLaunch, windowClose, clearedSessionReturn } = transport;
  const judged = { restartInPlace, windowLaunch, windowClose, clearedSessionReturn };
  const rebind = transport.clearedSessionRebind === "helper-observation";
  for (const binding of ["registered", "unregistered", "unobserved"] as const) {
    const bound = binding === "registered";
    const holdings = bound ? HOLDINGS : HOLDINGS.filter((entry) => !entry.earlierBindingDelivery);
    for (const session of sessionFacts(bound, rebind))
      for (const holding of holdings)
        yield {
          binding,
          boundSessionId: bound ? BOUND : null,
          transport: judged,
          ...session,
          ...holding,
        };
  }
}

/** 三种真实传输上的乘积（T0a）。 */
export function* product(): Generator<WindowFacts> {
  yield* windowFactsOf(CLAUDE_CODE_HOST.transports.tmux);
  yield* windowFactsOf(CLAUDE_CODE_HOST.transports.desktop);
  yield* windowFactsOf(CODEX_HOST.transports["project-thread"]);
}
