import { type JsonValue, JsonValueError, parseJsonValue } from "../data/json-value.js";
import { type Fail, failWith, ModuleError } from "../error/module-error.js";

/**
 * Wakeflow Foundation / Event Sourcing：持久化事件数据的逐版本内存演进注册表。
 *
 * 注册表保存一个事件家族各版本的校验器和连续的 `vN → vN+1` 转换步骤。来源版本的数据先由它自己版本的
 * 校验器认定；每一步转换的输出重新转换为冻结的 `JsonValue`，再由目标版本的校验器认定。走到当前版本时，
 * 返回的就是当前版本校验器认定过的值：它的类型由那个校验器决定，调用方不再从未知值重新解析。本模块不读取
 * 文件、时间或配置，不修改持久化字节，也不解释事件标识、事件流位置或领域状态。
 */

/**
 * 一个版本的校验器：接受就给出它认定的值，拒绝就给出位置（以 `$` 起头）。运行时 JSON Schema 校验器正是这个
 * 形状；本切片在 foundation 的层级里低于 Schema 切片，所以按形状声明，不引用它的类型。
 */
export type EventSourcingVersionValidator<Value> = (
  value: JsonValue,
) =>
  | Readonly<{ readonly ok: true; readonly value: Value }>
  | Readonly<{ readonly ok: false; readonly path: string }>;

/** 当前版本之前、仍受支持的一个持久化版本。 */
export interface EventSourcingHistoricalVersion {
  readonly version: number;
  readonly validate: EventSourcingVersionValidator<unknown>;
}

export interface EventSourcingVersionUpcastStep {
  readonly fromVersion: number;
  readonly toVersion: number;
  readonly upcast: (value: Readonly<JsonValue>) => unknown;
}

export interface EventSourcingVersionEvolutionDefinition<Current> {
  readonly currentVersion: number;
  /** 当前版本的校验器；演进结果的类型就是它认定的类型。 */
  readonly current: EventSourcingVersionValidator<Current>;
  readonly history: readonly Readonly<EventSourcingHistoricalVersion>[];
  readonly steps: readonly Readonly<EventSourcingVersionUpcastStep>[];
}

export type EventSourcingVersionEvolutionErrorReason =
  | "definition"
  | "unsupported-version"
  | "codec"
  | "missing-step"
  | "upcast";

export class EventSourcingVersionEvolutionError extends ModuleError<EventSourcingVersionEvolutionErrorReason> {
  static override readonly code = "wakeflow-event-sourcing-version-evolution";
}

const fail: Fail<EventSourcingVersionEvolutionErrorReason> = failWith(
  EventSourcingVersionEvolutionError,
);

/** 历史版本按版本号登记：版本不重复，且都早于当前版本。 */
function indexHistory<Current>(
  definition: EventSourcingVersionEvolutionDefinition<Current>,
): Map<number, EventSourcingVersionValidator<unknown>> {
  const history = new Map<number, EventSourcingVersionValidator<unknown>>();
  for (const [index, entry] of definition.history.entries()) {
    if (entry.version >= definition.currentVersion || history.has(entry.version)) {
      fail("definition", `$/history/${index}/version`);
    }
    history.set(entry.version, entry.validate);
  }
  return history;
}

/** 演进步骤按起始版本登记：每一步恰好升一级、起止版本都受支持、同一起点只有一步。 */
function indexSteps<Current>(
  definition: EventSourcingVersionEvolutionDefinition<Current>,
  history: ReadonlyMap<number, EventSourcingVersionValidator<unknown>>,
): Map<number, Readonly<EventSourcingVersionUpcastStep>> {
  const supported = (version: number) =>
    version === definition.currentVersion || history.has(version);
  const steps = new Map<number, Readonly<EventSourcingVersionUpcastStep>>();
  for (const [index, step] of definition.steps.entries()) {
    if (step.toVersion !== step.fromVersion + 1) {
      fail("definition", `$/steps/${index}/toVersion`);
    }
    if (
      step.toVersion > definition.currentVersion ||
      steps.has(step.fromVersion) ||
      !history.has(step.fromVersion) ||
      !supported(step.toVersion)
    ) {
      fail("definition", `$/steps/${index}`);
    }
    steps.set(step.fromVersion, step);
  }
  return steps;
}

/** 一个事件家族的不可变、可复用版本演进计划。 */
export class EventSourcingVersionEvolutionRegistry<Current> {
  readonly #currentVersion: number;
  readonly #supportedVersions: readonly number[];
  readonly #current: EventSourcingVersionValidator<Current>;
  readonly #history: ReadonlyMap<number, EventSourcingVersionValidator<unknown>>;
  readonly #steps: ReadonlyMap<number, Readonly<EventSourcingVersionUpcastStep>>;

  /**
   * 定义是编码器模块的常量，形状由类型保证、不再复验；这里只核对类型表达不了的版本关系：
   * 版本唯一且早于当前版本、每一步恰好升一级、每个受支持版本都能连续走到当前版本。
   */
  constructor(definition: EventSourcingVersionEvolutionDefinition<Current>) {
    const history = indexHistory(definition);
    const steps = indexSteps(definition, history);
    for (const version of history.keys()) {
      for (let current = version; current < definition.currentVersion; current += 1) {
        if (!steps.has(current)) fail("missing-step", `$/steps/${current}`);
      }
    }
    this.#currentVersion = definition.currentVersion;
    this.#supportedVersions = Object.freeze(
      [...history.keys(), definition.currentVersion].sort((left, right) => left - right),
    );
    this.#current = definition.current;
    this.#history = history;
    this.#steps = steps;
  }

  get supportedVersions(): readonly number[] {
    return this.#supportedVersions;
  }

  /** 一个历史版本的数据由它自己的校验器认定，再转换成下一个版本的冻结 JSON 快照。 */
  #upcast(version: number, data: Readonly<JsonValue>, path: string): Readonly<JsonValue> {
    const validate = this.#history.get(version);
    const step = this.#steps.get(version);
    if (validate === undefined || step === undefined) fail("missing-step", `$/steps/${version}`);
    const admitted = validate(data);
    if (!admitted.ok) fail("codec", `${path}${admitted.path.slice(1)}`);
    let upcasted: unknown;
    try {
      upcasted = step.upcast(data);
    } catch (error: unknown) {
      fail("upcast", `$/steps/${version}`, error);
    }
    try {
      return parseJsonValue(upcasted, `$/steps/${version}`);
    } catch (error: unknown) {
      if (error instanceof JsonValueError) fail("upcast", `$/steps/${version}`, error);
      throw error;
    }
  }

  /**
   * 从任一受支持的持久化版本确定性演进到当前版本。Schema 拒绝报 `codec`：来源版本的位置在 `$data` 之下，
   * 转换之后的位置在 `$/codecs/<版本>` 之下。
   */
  evolve(sourceVersion: number, sourceData: Readonly<JsonValue>): Readonly<Current> {
    if (sourceVersion !== this.#currentVersion && !this.#history.has(sourceVersion)) {
      fail("unsupported-version", "$sourceVersion");
    }
    let data = sourceData;
    let path = "$data";
    for (let version = sourceVersion; version < this.#currentVersion; version += 1) {
      data = this.#upcast(version, data, path);
      path = `$/codecs/${version + 1}`;
    }
    const current = this.#current(data);
    if (!current.ok) fail("codec", `${path}${current.path.slice(1)}`);
    return current.value;
  }
}
