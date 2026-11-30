/**
 * 第 0 级纯逻辑测试：RFC 8785 规范化适配层。钉住规范字节（RFC 示例、UTF-16 键序、既有黄金摘要，以及
 * 难例：2^53 以外的整数、次正规数、指数记法两个切换点的两侧、空键、整数样式的键、深度上限），并核对
 * 输入错误到 `CanonicalJsonError` 的映射。期望值都是字面量字节，不依赖 `canonicalize` 的任何版本：
 * 升级依赖或换实现之后这些字节必须原样（1.4.6 批 2 的字节证明把 4.0.0 换成了 5.1.0）。
 */
import { equal } from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";

import {
  CanonicalJsonError,
  type CanonicalJsonErrorReason,
  canonicalizeJson,
  encodeCanonicalJson,
} from "../../../src/foundation/data/canonical-json.js";
import { JSON_VALUE_MAXIMUM_DEPTH } from "../../../src/foundation/data/json-value.js";

function expectCanonicalJsonError(
  action: () => unknown,
  reason: CanonicalJsonErrorReason,
  expectedPath?: string,
): CanonicalJsonError {
  let caught: unknown;
  try {
    action();
  } catch (error: unknown) {
    caught = error;
  }

  if (!(caught instanceof CanonicalJsonError)) {
    throw new Error("Expected CanonicalJsonError.");
  }
  equal(caught.name, "CanonicalJsonError");
  equal(caught.code, "wakeflow-canonical-json");
  equal(caught.reason, reason);
  if (expectedPath !== undefined) equal(caught.path, expectedPath);
  return caught;
}

test("RFC 8785 primitive serialization example is reproduced exactly", () => {
  const value = {
    // biome-ignore lint/correctness/noPrecisionLoss: RFC 8785 示例数值必须原样书写
    numbers: [333333333.33333329, 1e30, 4.5, 2e-3, 1e-27],
    string: '€$\u000f\nA\'B"\\\\"/',
    literals: [null, true, false],
  };
  const expected = String.raw`{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":"€$\u000f\nA'B\"\\\\\"/"}`;

  equal(canonicalizeJson(value), expected);
  equal(Buffer.from(encodeCanonicalJson(value)).toString("utf8"), expected);
  equal(canonicalizeJson(null), "null");
  equal(canonicalizeJson("plain"), '"plain"');
  equal(canonicalizeJson(1e30), "1e+30");
});

test("property names use recursive raw UTF-16 ordering while arrays keep order", () => {
  const value = {
    "\ufb33": "Hebrew",
    "😀": "Emoji",
    "€": "Euro",
    ö: "Latin",
    "\u0080": "Control",
    "1": "One",
    "\r": "Carriage Return",
    nested: { z: 1, a: 2 },
    list: [{ z: 1, a: 2 }, "tail"],
  };
  const expected = String.raw`{"\r":"Carriage Return","1":"One","list":[{"a":2,"z":1},"tail"],"nested":{"a":2,"z":1},"":"Control","ö":"Latin","€":"Euro","😀":"Emoji","דּ":"Hebrew"}`;

  equal(canonicalizeJson(value), expected);
});

test("existing Wakeflow golden canonical bytes and digest stay unchanged", () => {
  const value = {
    z: 3,
    nested: { beta: 2, alpha: 1 },
    list: [{ y: true, x: null }, "tail"],
  };
  const expected = '{"list":[{"x":null,"y":true},"tail"],"nested":{"alpha":1,"beta":2},"z":3}';
  const expectedDigest = "04c388804319fd9e79ca995acf88a5be8f47a2e04634aa2dcae809c3514509cc";
  const bytes = encodeCanonicalJson(value);

  equal(canonicalizeJson(value), expected);
  equal(Buffer.from(bytes).toString("utf8"), expected);
  equal(createHash("sha256").update(bytes).digest("hex"), expectedDigest);
});

test("hard-case numbers keep their canonical bytes", () => {
  // 2^53 以外的整数、最小与最大的次正规数、1e21 切换点的两侧、1e-6 切换点的两侧。
  const cases: readonly (readonly [number, string])[] = [
    [2 ** 53 + 2, "9007199254740994"],
    [-(2 ** 53) - 2, "-9007199254740994"],
    [2 ** 68, "295147905179352830000"],
    [Number.MIN_VALUE, "5e-324"],
    [2.225073858507201e-308, "2.225073858507201e-308"],
    [1e21 - 2 ** 17, "999999999999999900000"],
    [1e21, "1e+21"],
    [1e-6, "0.000001"],
    [9.999999999999997e-7, "9.999999999999997e-7"],
    [1e-7, "1e-7"],
  ];
  for (const [value, expected] of cases) equal(canonicalizeJson(value), expected);

  equal(
    canonicalizeJson(cases.map(([value]) => value)),
    "[9007199254740994,-9007199254740994,295147905179352830000,5e-324,2.225073858507201e-308,999999999999999900000,1e+21,0.000001,9.999999999999997e-7,1e-7]",
  );
});

test("empty and integer-like property names sort by UTF-16 code units, not by value", () => {
  const value = Object.fromEntries([
    ["2", "two"],
    ["a", []],
    ["10", "ten"],
    ["", { "": null }],
    ["1", {}],
  ]);

  equal(canonicalizeJson(value), '{"":{"":null},"1":{},"10":"ten","2":"two","a":[]}');
});

test("the deepest admitted nesting keeps its canonical bytes and one level more is refused", () => {
  // 每一层容器在嵌套成员的前后都有兄弟成员：序列化器回到外层之后要接着写后面的成员。
  let nested: unknown = "leaf";
  let expected = '"leaf"';
  for (let depth = 0; depth < JSON_VALUE_MAXIMUM_DEPTH; depth += 1) {
    if (depth % 2 === 0) {
      nested = [0, nested, 1];
      expected = `[0,${expected},1]`;
    } else {
      nested = { z: 1, m: nested, a: 0 };
      expected = `{"a":0,"m":${expected},"z":1}`;
    }
  }
  const bytes = encodeCanonicalJson(nested);

  equal(JSON_VALUE_MAXIMUM_DEPTH, 128);
  equal(canonicalizeJson(nested), expected);
  equal(bytes.byteLength, 1542);
  equal(
    createHash("sha256").update(bytes).digest("hex"),
    "e395e7ae826ae84a11fe98249f30614ee8fd2be3e7443e8e55a9aa623da885d1",
  );
  expectCanonicalJsonError(() => canonicalizeJson([nested]), "maximum-depth");
});

test("UTF-8 encoding returns independent byte arrays and preserves Unicode", () => {
  const first = encodeCanonicalJson({ decomposed: "e\u0301", composed: "\u00e9" });
  const second = encodeCanonicalJson({ decomposed: "e\u0301", composed: "\u00e9" });
  const expected = '{"composed":"é","decomposed":"é"}';

  equal(Buffer.from(first).toString("utf8"), expected);
  equal(Buffer.from(second).toString("utf8"), expected);
  first[0] = 0;
  equal(Buffer.from(second).toString("utf8"), expected);
});

test("invalid input is mapped to one canonical error family without executing behavior", () => {
  expectCanonicalJsonError(
    () => canonicalizeJson({ list: [undefined] }),
    "unsupported-type",
    "$/list/0",
  );
  expectCanonicalJsonError(() => canonicalizeJson({ value: -0 }), "negative-zero", "$/value");
  expectCanonicalJsonError(
    () => canonicalizeJson({ value: "\ud800" }),
    "lone-surrogate",
    "$/value",
  );

  let trapCalls = 0;
  const proxy = new Proxy(
    { value: true },
    {
      get: () => {
        trapCalls += 1;
        return undefined;
      },
      getOwnPropertyDescriptor: () => {
        trapCalls += 1;
        return undefined;
      },
      getPrototypeOf: () => {
        trapCalls += 1;
        return null;
      },
      ownKeys: () => {
        trapCalls += 1;
        return [];
      },
    },
  );
  expectCanonicalJsonError(() => canonicalizeJson({ nested: proxy }), "proxy", "$/nested");
  equal(trapCalls, 0);

  let toJsonCalls = 0;
  expectCanonicalJsonError(
    () =>
      canonicalizeJson({
        toJSON: () => {
          toJsonCalls += 1;
          return "not-data";
        },
      }),
    "unsupported-type",
    "$/toJSON",
  );
  equal(toJsonCalls, 0);

  equal(canonicalizeJson({ toJSON: "ordinary-data" }), '{"toJSON":"ordinary-data"}');
});

test("inherited toJSON hooks are rejected without execution", () => {
  for (const prototype of [Object.prototype, Array.prototype]) {
    const previous = Object.getOwnPropertyDescriptor(prototype, "toJSON");
    let hookCalls = 0;
    try {
      Object.defineProperty(prototype, "toJSON", {
        configurable: true,
        value: () => {
          hookCalls += 1;
          return "forged";
        },
      });
      const error = expectCanonicalJsonError(
        () => canonicalizeJson([true], "$.payload"),
        "canonicalizer-failure",
        "$.payload",
      );
      equal(error.message.includes("forged"), false);
      equal(hookCalls, 0);
    } finally {
      if (previous === undefined) Reflect.deleteProperty(prototype, "toJSON");
      else Object.defineProperty(prototype, "toJSON", previous);
    }
  }
});
