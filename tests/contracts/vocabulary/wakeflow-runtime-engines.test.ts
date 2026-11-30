import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  parseWakeflowNodeEngineBounds,
  WAKEFLOW_NODE_ENGINES,
} from "../../../src/contracts/vocabulary/wakeflow-runtime-engines.js";

/**
 * 第 0 级（pure）：运行时 Node 引擎范围的声明与解析（A6，§13.167）。范围是几段 `>=A.B.C <D`，1.4.6 起
 * 两段（24 那一段不变，加 26 那一段，25 不在内）；解析按书写顺序每段一项，任何一段形状不对即拒绝。
 */
test("the Node engine range parses to one numeric bound per part and malformed ranges are rejected（A6，§13.167）", () => {
  equal(WAKEFLOW_NODE_ENGINES, ">=24.19.0 <25 || >=26.13.1 <27");
  deepEqual(parseWakeflowNodeEngineBounds(), [
    { minimum: [24, 19, 0], exclusiveMajor: 25 },
    { minimum: [26, 13, 1], exclusiveMajor: 27 },
  ]);
  deepEqual(parseWakeflowNodeEngineBounds(">=1.2.3 <4"), [
    { minimum: [1, 2, 3], exclusiveMajor: 4 },
  ]);
  equal(Object.isFrozen(parseWakeflowNodeEngineBounds()), true);
  equal(Object.isFrozen(parseWakeflowNodeEngineBounds()[0]), true);
  for (const malformed of [
    "^24",
    ">=24 <25",
    ">=24.19.0",
    "24.19.0 - 25",
    "",
    ">=24.19.0 <25 ||",
    ">=24.19.0 <25||>=26.13.1 <27",
    ">=24.19.0 <25 || ^26",
  ]) {
    throws(() => parseWakeflowNodeEngineBounds(malformed), TypeError);
  }
});
