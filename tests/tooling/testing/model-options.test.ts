import { deepEqual, doesNotThrow, equal, throws } from "node:assert/strict";
import { test } from "node:test";

import {
  ModelOptionsError,
  modelTestOptions,
  requireStandardModelOptions,
} from "../../../tooling/testing/model-options.js";

/**
 * 级别 0（纯逻辑；`tests/tooling` 的缺省是 4 级）：模型与性质测试的选项（1.4.12 T0a，调研 s8 §2.0）。种子共用；
 * 放大倍数只供本地探索，回执记下它；回放的 path 只给 `WAKEFLOW_MODEL_ONLY` 点名的那一条性质，点名了一条性质时
 * 不带名字的形状（回执与有状态的模型）不带回放请求、记下那个名字。整门拒绝与它自己不同的任何选项。不带名字那一面的其余边界在
 * `tests/tooling/verification/ci-workflow.test.ts`。
 */

test("具名性质：种子共用，倍数缺省为 1，path 只在 WAKEFLOW_MODEL_ONLY 点名它时生效；点名了别的时不带名字的形状也不带", () => {
  deepEqual(modelTestOptions({}, "landing-rule"), { seed: 20261003, scale: 1 });
  const replay = {
    WAKEFLOW_MODEL_SEED: "-7",
    WAKEFLOW_MODEL_PATH: "3:1",
    WAKEFLOW_MODEL_REPLAY_PATH: "A:B",
    WAKEFLOW_MODEL_SCALE: "25",
  };
  deepEqual(modelTestOptions(replay, "landing-rule"), { seed: -7, scale: 25 });
  deepEqual(modelTestOptions({ ...replay, WAKEFLOW_MODEL_ONLY: "other-rule" }, "landing-rule"), {
    seed: -7,
    scale: 25,
  });
  deepEqual(modelTestOptions({ ...replay, WAKEFLOW_MODEL_ONLY: "landing-rule" }, "landing-rule"), {
    seed: -7,
    scale: 25,
    path: "3:1",
  });
  deepEqual(modelTestOptions({ ...replay, WAKEFLOW_MODEL_ONLY: "landing-rule" }), {
    seed: -7,
    numRuns: 200,
    scale: 25,
    only: "landing-rule",
  });
  deepEqual(modelTestOptions(replay), {
    seed: -7,
    numRuns: 200,
    scale: 25,
    path: "3:1",
    replayPath: "A:B",
  });
});

test("名字、倍数与 WAKEFLOW_MODEL_ONLY 越界即拒绝，其余变量照旧核对", () => {
  for (const [environment, name] of [
    [{}, "Landing"],
    [{}, ""],
    [{ WAKEFLOW_MODEL_SCALE: "0" }, "landing-rule"],
    [{ WAKEFLOW_MODEL_SCALE: "1001" }, "landing-rule"],
    [{ WAKEFLOW_MODEL_SCALE: "2.5" }, undefined],
    [{ WAKEFLOW_MODEL_ONLY: "../x" }, undefined],
    [{ WAKEFLOW_MODEL_RUNS: "0" }, "landing-rule"],
  ] as const)
    throws(() =>
      name === undefined ? modelTestOptions(environment) : modelTestOptions(environment, name),
    );
});

test("整门的选项：缺省的种子与次数、倍数 1、不点名、不回放才放行；拒绝时说出设了的变量", () => {
  doesNotThrow(() => requireStandardModelOptions({}));
  doesNotThrow(() =>
    requireStandardModelOptions({
      WAKEFLOW_MODEL_SEED: "20261003",
      WAKEFLOW_MODEL_RUNS: "200",
      WAKEFLOW_MODEL_SCALE: "1",
    }),
  );
  const differing = {
    WAKEFLOW_MODEL_SEED: "7",
    WAKEFLOW_MODEL_RUNS: "1000",
    WAKEFLOW_MODEL_SCALE: "25",
    WAKEFLOW_MODEL_ONLY: "landing-rule",
    WAKEFLOW_MODEL_PATH: "3:1",
    WAKEFLOW_MODEL_REPLAY_PATH: "A:B",
  };
  for (const [variable, value] of Object.entries(differing)) {
    throws(
      () => requireStandardModelOptions({ [variable]: value }),
      (error: unknown) => {
        if (!(error instanceof ModelOptionsError)) return false;
        equal(error.code, "model-options-not-standard");
        return error.message.includes(`unset ${variable} (`);
      },
    );
  }
  throws(
    () => requireStandardModelOptions(differing),
    (error: unknown) =>
      error instanceof ModelOptionsError &&
      error.message.includes(`unset ${Object.keys(differing).join(", ")} (`),
  );
});
