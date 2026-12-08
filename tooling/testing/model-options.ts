type ModelTestEnvironment = Readonly<Record<string, string | undefined>>;

/**
 * The receipt's model options: the shared seed, the stateful models' runs, the exploration scale
 * and the replay request. While `WAKEFLOW_MODEL_ONLY` names a property the replay request is left
 * out (the stateful models are never named by it, so a path copied from a property's failure never
 * reaches them) and the name is recorded instead, so the receipt shows a focused run.
 */
interface ModelTestOptions {
  readonly seed: number;
  readonly numRuns: number;
  readonly scale: number;
  readonly only?: string;
  readonly path?: string;
  readonly replayPath?: string;
}

/**
 * The gate's seed and the stateful models' runs when nothing is set (1.4.12 T0a: the gate's seed is
 * fixed). Module constants, not exports: no production module reads them, so knip's production
 * mode would report an export; the tests pin the literals.
 */
const MODEL_TEST_DEFAULT_SEED = 20261003;
const MODEL_TEST_DEFAULT_RUNS = 200;

/**
 * One named property's options (1.4.12 T0a): the shared seed, the exploration scale applied to the
 * runs each property declares for the gate (`WAKEFLOW_MODEL_SCALE`, 1 when unset), and the replay
 * path only while `WAKEFLOW_MODEL_ONLY` names this property, so a path copied from one failure never
 * reaches another property in the same run.
 */
interface PropertyTestOptions {
  readonly seed: number;
  readonly scale: number;
  readonly path?: string;
}

const PROPERTY_NAME_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;

/** Bounded, reproducible pure-model inputs; these never enable runtime fault injection. */
export function modelTestOptions(environment: ModelTestEnvironment): ModelTestOptions;
export function modelTestOptions(
  environment: ModelTestEnvironment,
  property: string,
): PropertyTestOptions;
export function modelTestOptions(
  environment: ModelTestEnvironment,
  property?: string,
): ModelTestOptions | PropertyTestOptions {
  const seedText = environment.WAKEFLOW_MODEL_SEED ?? String(MODEL_TEST_DEFAULT_SEED);
  const runsText = environment.WAKEFLOW_MODEL_RUNS ?? String(MODEL_TEST_DEFAULT_RUNS);
  const scaleText = environment.WAKEFLOW_MODEL_SCALE ?? "1";
  const path = environment.WAKEFLOW_MODEL_PATH;
  const replayPath = environment.WAKEFLOW_MODEL_REPLAY_PATH;
  const only = environment.WAKEFLOW_MODEL_ONLY;
  const seed = Number(seedText);
  const numRuns = Number(runsText);
  const scale = Number(scaleText);
  if (
    !/^-?\d+$/u.test(seedText) ||
    !Number.isInteger(seed) ||
    seed < -2147483648 ||
    seed > 2147483647 ||
    !/^\d+$/u.test(runsText) ||
    !Number.isInteger(numRuns) ||
    numRuns < 1 ||
    numRuns > 1000 ||
    !/^\d+$/u.test(scaleText) ||
    !Number.isInteger(scale) ||
    scale < 1 ||
    scale > 1000 ||
    (only !== undefined && !PROPERTY_NAME_PATTERN.test(only)) ||
    (property !== undefined && !PROPERTY_NAME_PATTERN.test(property)) ||
    (path !== undefined && (path.length > 512 || !/^\d+(?::\d+)*$/u.test(path))) ||
    (replayPath !== undefined &&
      (replayPath.length > 1024 || !/^[A-Za-z0-9+/]*:[A-Za-z0-9+/]*$/u.test(replayPath)))
  )
    throw new Error("Invalid bounded model test options.");
  if (property !== undefined)
    return { seed, scale, ...(path !== undefined && only === property ? { path } : {}) };
  return {
    seed,
    numRuns,
    scale,
    ...(only === undefined ? {} : { only }),
    ...(path === undefined || only !== undefined ? {} : { path }),
    ...(replayPath === undefined || only !== undefined ? {} : { replayPath }),
  };
}

/** The full gate's refusal (1.4.12 T0a): a gate receipt stands for the standard run. */
export class ModelOptionsError extends Error {
  readonly code = "model-options-not-standard";
  constructor(variables: readonly string[]) {
    super(
      `the full gate runs the model and property tests as the gate declares them; unset ${variables.join(", ")} ` +
        "(another seed, run count or scale, a named property and a replay path are for a focused local run).",
    );
  }
}

/** Throws when any model option differs from the gate's own; otherwise returns nothing. */
export function requireStandardModelOptions(environment: ModelTestEnvironment): void {
  const differs = (value: string | undefined, standard: string) =>
    value !== undefined && value !== standard;
  const named = [
    [
      "WAKEFLOW_MODEL_SEED",
      differs(environment.WAKEFLOW_MODEL_SEED, String(MODEL_TEST_DEFAULT_SEED)),
    ],
    [
      "WAKEFLOW_MODEL_RUNS",
      differs(environment.WAKEFLOW_MODEL_RUNS, String(MODEL_TEST_DEFAULT_RUNS)),
    ],
    ["WAKEFLOW_MODEL_SCALE", differs(environment.WAKEFLOW_MODEL_SCALE, "1")],
    ["WAKEFLOW_MODEL_ONLY", environment.WAKEFLOW_MODEL_ONLY !== undefined],
    ["WAKEFLOW_MODEL_PATH", environment.WAKEFLOW_MODEL_PATH !== undefined],
    ["WAKEFLOW_MODEL_REPLAY_PATH", environment.WAKEFLOW_MODEL_REPLAY_PATH !== undefined],
  ] as const;
  const set = named.filter(([, isSet]) => isSet).map(([variable]) => variable);
  if (set.length > 0) throw new ModelOptionsError(set);
}
