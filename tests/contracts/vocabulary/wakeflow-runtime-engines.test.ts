import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  parseWakeflowNodeEngineBounds,
  WAKEFLOW_NODE_ENGINES,
} from "../../../src/contracts/vocabulary/wakeflow-runtime-engines.js";

/**
 * 第 0 级（pure）：运行时 Node 引擎范围的声明与解析（A6，§13.167）。范围是几段 `>=A.B.C <D`；1.4.7 起
 * 声明的只有 26 这一段，解析仍按"几段"做（下一次换大版本时再用上）：按书写顺序每段一项，任何一段
 * 形状不对即拒绝。
 */
test("the Node engine range parses to one numeric bound per part and malformed ranges are rejected（A6，§13.167）", () => {
  equal(WAKEFLOW_NODE_ENGINES, ">=26.13.1 <27");
  deepEqual(parseWakeflowNodeEngineBounds(), [{ minimum: [26, 13, 1], exclusiveMajor: 27 }]);
  deepEqual(parseWakeflowNodeEngineBounds(">=1.2.3 <4"), [
    { minimum: [1, 2, 3], exclusiveMajor: 4 },
  ]);
  // 几段的写法照样解析：声明的值现在只有一段，这条路由显式的范围守着。
  deepEqual(parseWakeflowNodeEngineBounds(">=1.2.3 <2 || >=3.4.5 <4"), [
    { minimum: [1, 2, 3], exclusiveMajor: 2 },
    { minimum: [3, 4, 5], exclusiveMajor: 4 },
  ]);
  equal(Object.isFrozen(parseWakeflowNodeEngineBounds()), true);
  equal(Object.isFrozen(parseWakeflowNodeEngineBounds()[0]), true);
  for (const malformed of [
    "^26",
    ">=26 <27",
    ">=26.13.1",
    "26.13.1 - 27",
    "",
    ">=26.13.1 <27 ||",
    ">=26.13.1 <27||>=28.0.0 <29",
    ">=26.13.1 <27 || ^28",
  ]) {
    throws(() => parseWakeflowNodeEngineBounds(malformed), TypeError);
  }
});
