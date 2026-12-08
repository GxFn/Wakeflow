import { deepEqual } from "node:assert/strict";
import { test } from "node:test";

import type { ClearedChainBack } from "../../../src/application/observation/cleared-session-chain-read.js";
import {
  completionChainEnds,
  type TargetCompletionFacts,
  targetCompletionSessions,
} from "../../../src/application/observation/target-completion-sessions.js";

/**
 * 级别 0（纯逻辑）：完成证据读哪些会话、窗口算不算已经换掉（1.4.12 E1a 改正轮第三步，评审 B 的 B3）。每一行是一组
 * 事实——落地的会话（没有为回退）、窗口现在的绑定、投递时的绑定标识、清空链的答案——与它的答案；结果审查的服务只调
 * 这一处。评审者的三处改动各让一行失败：链上的答案只读落地的会话（链上那行）、说不出的链当成换掉（unknown 那行）、
 * 回退时没有绑定的窗口当成换掉（回退的第一行）。什么时候读链由 `completionChainEnds` 说，同一张表的最后几行钉住。
 */

const LANDING = "landing-session";
const SUCCESSOR = "successor-session";
const OTHER = "other-session";
const DELIVERY_BINDING = "binding-at-delivery";
const NEW_BINDING = "binding-after-delivery";

const CHAIN: ClearedChainBack = { kind: "chain", sessions: [SUCCESSOR, LANDING] };
const OFF_CHAIN: ClearedChainBack = { kind: "off-chain" };
const UNKNOWN: ClearedChainBack = { kind: "unknown" };

function bound(sessionId: string, bindingId: string): TargetCompletionFacts["window"] {
  return { sessionId, bindingId };
}

const ROWS: readonly Readonly<{
  name: string;
  facts: TargetCompletionFacts;
  sessions: readonly string[];
  replaced: boolean;
}>[] = [
  {
    name: "回退，窗口没有绑定：不读，不算换掉",
    facts: {
      landingSessionId: null,
      window: null,
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [],
    replaced: false,
  },
  {
    name: "回退，绑定还是投递时那一个：读它的会话",
    facts: {
      landingSessionId: null,
      window: bound(OTHER, DELIVERY_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [OTHER],
    replaced: false,
  },
  {
    name: "回退，绑定换了标识：不读，算换掉",
    facts: {
      landingSessionId: null,
      window: bound(OTHER, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [],
    replaced: true,
  },
  {
    name: "回退不看链：绑定换了标识，链的答案在链上也算换掉",
    facts: {
      landingSessionId: null,
      window: bound(SUCCESSOR, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: CHAIN,
    },
    sessions: [],
    replaced: true,
  },
  {
    name: "落地，窗口没有绑定：读落地的会话",
    facts: {
      landingSessionId: LANDING,
      window: null,
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [LANDING],
    replaced: false,
  },
  {
    name: "落地，窗口仍绑着落地的会话：读它",
    facts: {
      landingSessionId: LANDING,
      window: bound(LANDING, DELIVERY_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [LANDING],
    replaced: false,
  },
  {
    name: "落地，同一个会话换了绑定标识：读它，不看链",
    facts: {
      landingSessionId: LANDING,
      window: bound(LANDING, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: OFF_CHAIN,
    },
    sessions: [LANDING],
    replaced: false,
  },
  {
    name: "落地，窗口绑着清空之后的接续：读链上的会话",
    facts: {
      landingSessionId: LANDING,
      window: bound(SUCCESSOR, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: CHAIN,
    },
    sessions: [SUCCESSOR, LANDING],
    replaced: false,
  },
  {
    name: "落地，窗口绑着不在链上的会话：读落地的会话，算换掉",
    facts: {
      landingSessionId: LANDING,
      window: bound(OTHER, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: OFF_CHAIN,
    },
    sessions: [LANDING],
    replaced: true,
  },
  {
    name: "落地，链说不出（unknown）：读落地的会话，不算换掉",
    facts: {
      landingSessionId: LANDING,
      window: bound(OTHER, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: UNKNOWN,
    },
    sessions: [LANDING],
    replaced: false,
  },
  {
    name: "落地，链没读：读落地的会话，不算换掉",
    facts: {
      landingSessionId: LANDING,
      window: bound(OTHER, NEW_BINDING),
      deliveryBindingId: DELIVERY_BINDING,
      chain: null,
    },
    sessions: [LANDING],
    replaced: false,
  },
];

test("完成证据读哪些会话、算不算换掉：表里每一行", () => {
  for (const row of ROWS) {
    deepEqual(
      targetCompletionSessions(row.facts),
      { sessions: row.sessions, sessionReplaced: row.replaced },
      row.name,
    );
  }
});

test("什么时候读清空链：只在有落地记录、窗口绑着另一个会话时，从那个会话读到落地的会话", () => {
  deepEqual(completionChainEnds(null, bound(OTHER, NEW_BINDING)), null);
  deepEqual(completionChainEnds(LANDING, null), null);
  deepEqual(completionChainEnds(LANDING, bound(LANDING, NEW_BINDING)), null);
  deepEqual(completionChainEnds(LANDING, bound(SUCCESSOR, NEW_BINDING)), {
    from: SUCCESSOR,
    to: LANDING,
  });
});
