import { deepEqual, equal, throws } from "node:assert/strict";
import { test } from "node:test";
import type { JsonValue } from "../../../src/foundation/data/json-value.js";
import {
  EventSourcingVersionEvolutionError,
  EventSourcingVersionEvolutionRegistry,
  type EventSourcingVersionValidator,
} from "../../../src/foundation/event-sourcing/event-sourcing-version-evolution.js";

/**
 * Foundation / Event Sourcing 版本演进注册表，0 级（纯逻辑）：各版本由自己的校验器认定，逐级转换到当前版本，
 * 结果就是当前版本校验器认定的值；Schema 拒绝与转换失败分开报，畸形的版本关系在构造时拒绝（open-items L27）。
 */

function record(value: JsonValue): Readonly<Record<string, JsonValue>> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Readonly<Record<string, JsonValue>>)
    : null;
}

/** 测试里的校验器：指定成员是字符串就接受，否则在那个成员的位置拒绝。 */
function requireText<Value>(member: string): EventSourcingVersionValidator<Value> {
  return (value: JsonValue) =>
    typeof record(value)?.[member] === "string"
      ? { ok: true, value: value as Value }
      : { ok: false, path: `$/${member}` };
}

const acceptAnything: EventSourcingVersionValidator<JsonValue> = (value) => ({ ok: true, value });

function evolutionError(reason: string, path: string) {
  return (error: unknown) =>
    error instanceof EventSourcingVersionEvolutionError &&
    error.reason === reason &&
    error.path === path;
}

test("Event Sourcing version registry 执行 v1→v2→v3 连续演进，结果是当前版本校验器认定的值", () => {
  const registry = new EventSourcingVersionEvolutionRegistry({
    currentVersion: 3,
    current: requireText<{ readonly count: number; readonly name: string }>("name"),
    history: [
      { version: 1, validate: requireText("label") },
      { version: 2, validate: requireText("label") },
    ],
    steps: [
      {
        fromVersion: 1,
        toVersion: 2,
        upcast: (value) => ({ count: 1, label: record(value)?.label }),
      },
      {
        fromVersion: 2,
        toVersion: 3,
        upcast: (value) => ({ count: record(value)?.count, name: record(value)?.label }),
      },
    ],
  });
  deepEqual(registry.supportedVersions, [1, 2, 3]);

  const source = Object.freeze({ label: "legacy" });
  const result = registry.evolve(1, source);
  equal(result.name, "legacy");
  equal(result.count, 1);
  deepEqual(JSON.parse(JSON.stringify(result)), { count: 1, name: "legacy" });
  deepEqual(source, { label: "legacy" });
  // 转换的输出是独立、冻结的 JSON 快照；已经是当前版本的数据原样认定，不再复制。
  equal(Object.isFrozen(result), true);
  const current = Object.freeze({ count: 1, name: "legacy" });
  equal(registry.evolve(3, current), current);
});

test("Event Sourcing version registry 拒绝未知版本与不闭合定义", () => {
  const registry = new EventSourcingVersionEvolutionRegistry({
    currentVersion: 1,
    current: acceptAnything,
    history: [],
    steps: [],
  });
  throws(() => registry.evolve(2, {}), evolutionError("unsupported-version", "$sourceVersion"));
  throws(
    () =>
      new EventSourcingVersionEvolutionRegistry({
        currentVersion: 2,
        current: acceptAnything,
        history: [{ version: 1, validate: acceptAnything }],
        steps: [],
      }),
    evolutionError("missing-step", "$/steps/1"),
  );
});

test("Event Sourcing version registry 区分 codec 与 upcast 失败，codec 的位置接在校验器给出的位置之后", () => {
  const invalidUpcast = new EventSourcingVersionEvolutionRegistry({
    currentVersion: 2,
    current: acceptAnything,
    history: [{ version: 1, validate: acceptAnything }],
    steps: [{ fromVersion: 1, toVersion: 2, upcast: () => undefined }],
  });
  throws(() => invalidUpcast.evolve(1, {}), evolutionError("upcast", "$/steps/1"));

  const throwingUpcast = new EventSourcingVersionEvolutionRegistry({
    currentVersion: 2,
    current: acceptAnything,
    history: [{ version: 1, validate: acceptAnything }],
    steps: [
      {
        fromVersion: 1,
        toVersion: 2,
        upcast: () => {
          throw new TypeError("upcast failed");
        },
      },
    ],
  });
  throws(
    () => throwingUpcast.evolve(1, {}),
    (error: unknown) =>
      evolutionError("upcast", "$/steps/1")(error) &&
      error instanceof Error &&
      error.cause instanceof TypeError,
  );

  const strict = new EventSourcingVersionEvolutionRegistry({
    currentVersion: 2,
    current: requireText("name"),
    history: [{ version: 1, validate: requireText("label") }],
    steps: [{ fromVersion: 1, toVersion: 2, upcast: (value) => value }],
  });
  // 来源版本的数据被它自己版本的校验器拒绝。
  throws(() => strict.evolve(1, {}), evolutionError("codec", "$data/label"));
  // 来源版本就是当前版本。
  throws(() => strict.evolve(2, {}), evolutionError("codec", "$data/name"));
  // 转换之后的数据被目标版本的校验器拒绝。
  throws(() => strict.evolve(1, { label: "legacy" }), evolutionError("codec", "$/codecs/2/name"));
});

test("Event Sourcing version registry 以 definition 拒绝畸形定义并给出精确路径", () => {
  const historical = (version: number) => ({ version, validate: acceptAnything });
  const step = (fromVersion: number, toVersion: number) => ({
    fromVersion,
    toVersion,
    upcast: (value: unknown) => value,
  });
  const cases: readonly (readonly [
    string,
    ConstructorParameters<typeof EventSourcingVersionEvolutionRegistry<JsonValue>>[0],
    string,
  ])[] = [
    [
      "duplicate historical version",
      {
        currentVersion: 2,
        current: acceptAnything,
        history: [historical(1), historical(1)],
        steps: [],
      },
      "$/history/1/version",
    ],
    [
      "historical version not below currentVersion",
      { currentVersion: 1, current: acceptAnything, history: [historical(1)], steps: [] },
      "$/history/0/version",
    ],
    [
      "non-consecutive step",
      { currentVersion: 3, current: acceptAnything, history: [historical(1)], steps: [step(1, 3)] },
      "$/steps/0/toVersion",
    ],
    [
      "duplicate fromVersion",
      {
        currentVersion: 2,
        current: acceptAnything,
        history: [historical(1)],
        steps: [step(1, 2), step(1, 2)],
      },
      "$/steps/1",
    ],
    [
      "step endpoint without a version",
      {
        currentVersion: 3,
        current: acceptAnything,
        history: [historical(2)],
        steps: [step(1, 2), step(2, 3)],
      },
      "$/steps/0",
    ],
  ];
  for (const [label, definition, path] of cases) {
    throws(
      () => new EventSourcingVersionEvolutionRegistry(definition),
      evolutionError("definition", path),
      label,
    );
  }
});
