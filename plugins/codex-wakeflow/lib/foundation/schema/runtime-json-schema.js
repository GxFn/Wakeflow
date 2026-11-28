import { Ajv2020 } from "ajv/dist/2020.js";
import { JsonValueError, parseJsonValue, } from "../data/json-value.js";
import { PassiveOwnDataError, parseDenseArray } from "../data/passive-own-data.js";
import { failWith, ModuleError } from "../error/module-error.js";
/** 运行时 Schema 目录构建或编译失败时返回的稳定、脱敏错误。 */
class RuntimeJsonSchemaError extends ModuleError {
    static code = "wakeflow-runtime-json-schema";
}
const fail = failWith(RuntimeJsonSchemaError);
function schemaObject(value, path, reason) {
    let admitted;
    try {
        admitted = parseJsonValue(value, path);
    }
    catch (error) {
        if (error instanceof JsonValueError)
            fail(reason, error.path, error);
        throw error;
    }
    if (admitted === null || Array.isArray(admitted) || typeof admitted !== "object") {
        fail(reason, path);
    }
    // 上述准入已经排除原始值和 JsonArray；此处恢复 TypeScript 无法保留的只读类型收窄。
    return admitted;
}
function dependencySchemas(value) {
    let dependencies;
    try {
        dependencies = parseDenseArray(value, 64, "$dependencies");
    }
    catch (error) {
        if (error instanceof PassiveOwnDataError) {
            fail("schema-dependency", error.path, error);
        }
        throw error;
    }
    const result = [];
    const ids = new Set();
    for (const [index, dependency] of dependencies.entries()) {
        const path = `$dependencies/${index}`;
        const schema = schemaObject(dependency, path, "schema-dependency");
        const id = schema.$id;
        if (typeof id !== "string" || id.length === 0 || ids.has(id)) {
            fail("schema-dependency", `${path}/$id`);
        }
        ids.add(id);
        result.push(schema);
    }
    return Object.freeze(result);
}
const DETAIL_PATTERN = /[^A-Za-z0-9_.:-]+/gu;
const DETAIL_MAXIMUM = 128;
function detailToken(value) {
    return String(value)
        .replace(DETAIL_PATTERN, "-")
        .replace(/^-+|-+$/gu, "");
}
/** 每个关键字最能定位的参数名：缺的属性、多出的属性、期望的类型、常量或允许的取值。 */
const DETAIL_PARAMETER_KEYS = Object.freeze({
    required: "missingProperty",
    additionalProperties: "additionalProperty",
    type: "type",
    const: "allowedValue",
    enum: "allowedValues",
});
const ENUM_VALUE_PATTERN = /^[A-Za-z0-9_-]+$/u;
/** 枚举的取值用 `.` 连成一个令牌；有一个取值不是短记号就不列（只报关键字）。 */
function detailParameter(parameter) {
    if (parameter === undefined)
        return undefined;
    if (!Array.isArray(parameter))
        return detailToken(parameter);
    const values = parameter.filter((value) => typeof value === "string" && ENUM_VALUE_PATTERN.test(value));
    return values.length === parameter.length && values.length > 0 ? values.join(".") : undefined;
}
/** 把 Ajv 的第一条错误压成一个令牌：关键字加上最能定位的参数。 */
function validationDetail(error) {
    if (error === undefined)
        return "unknown";
    const keyword = detailToken(error.keyword ?? "unknown") || "unknown";
    const parameterKey = DETAIL_PARAMETER_KEYS[keyword];
    const params = (error.params ?? {});
    const parameter = detailParameter(parameterKey === undefined ? undefined : params[parameterKey]);
    const label = keyword === "additionalProperties" ? "additional" : keyword;
    const token = parameter === undefined ? label : `${label}:${parameter}`;
    // 取值太多装不下时只报关键字，不报被截断的半个取值。
    return (token.length > DETAIL_MAXIMUM ? label : token) || "unknown";
}
function validationPath(instancePath) {
    return instancePath.length === 0 ? "$" : `$${instancePath}`;
}
const UNION_KEYWORDS = Object.freeze(["oneOf", "anyOf"]);
const EXPLAIN_MAXIMUM_DEPTH = 8;
function isPlainObject(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}
function pointerSegment(key) {
    return key.replaceAll("~", "~0").replaceAll("/", "~1");
}
function pointerKey(segment) {
    return segment.replaceAll("~1", "/").replaceAll("~0", "~");
}
function childOf(node, key) {
    if (Array.isArray(node))
        return node[Number(key)];
    return isPlainObject(node) && Object.hasOwn(node, key) ? node[key] : undefined;
}
function valueAt(start, keys) {
    let value = start;
    for (const key of keys)
        value = childOf(value, key);
    return value;
}
/** 取 JSON 指针指向的 Schema 节点并跟随本文档内的 `$ref`；走不到、或引用指向文档之外，返回 null。 */
function resolveNode(root, pointer) {
    let current = pointer;
    for (let hop = 0; hop < EXPLAIN_MAXIMUM_DEPTH; hop += 1) {
        const node = valueAt(root, current.split("/").slice(1).map(pointerKey));
        if (!isPlainObject(node))
            return null;
        const reference = node.$ref;
        if (reference === undefined)
            return { pointer: current, node };
        if (typeof reference !== "string" || !reference.startsWith("#/"))
            return null;
        current = reference.slice(1);
    }
    return null;
}
/** 一个成员 Schema 固定下来的取值：`const` 或 `enum`；都没有返回 null。 */
function fixedValues(schema) {
    if (Object.hasOwn(schema, "const"))
        return [schema.const];
    return Array.isArray(schema.enum) ? schema.enum : null;
}
/**
 * 联合的各支，按书写顺序；走不到的一支是 null。成员 Schema 是本文档内的 `$ref` 时跟到它指向的定义取固定
 * 的取值（`action: { $ref: "#/$defs/detachAction" }` 的枚举在定义里），与 `resolveNode` 同一套跳转。
 */
function unionBranches(root, resolved, union) {
    return resolved.node[union].map((_branch, index) => {
        const branch = resolveNode(root, `${resolved.pointer}/${union}/${index}`);
        if (branch === null)
            return null;
        const properties = isPlainObject(branch.node.properties) ? branch.node.properties : {};
        const fixed = new Map();
        for (const name of Object.keys(properties)) {
            const member = resolveNode(root, `${branch.pointer}/properties/${pointerSegment(name)}`);
            const allowed = member === null ? null : fixedValues(member.node);
            if (allowed !== null)
                fixed.set(name, allowed);
        }
        return { pointer: branch.pointer, fixed };
    });
}
/** 区分各支的成员：至少两支都固定了取值的成员（`mode`、`action`、`kind`），按首次出现的顺序。 */
function discriminatingMembers(branches) {
    const fixedBy = new Map();
    for (const branch of branches) {
        for (const name of branch?.fixed.keys() ?? [])
            fixedBy.set(name, (fixedBy.get(name) ?? 0) + 1);
    }
    return new Set([...fixedBy].flatMap(([name, count]) => (count > 1 ? [name] : [])));
}
function memberMatches(instance, name, allowed) {
    return Object.hasOwn(instance, name) && allowed.includes(instance[name]);
}
/**
 * 实例选中的那一支的指针：恰好一支相符时才有。认一支看的是它的区分成员：只有这一支固定的成员（观测来源的
 * `hostId`、受管路径的 `resourceType`）说不出调用方选的是哪一支，它的取值是这一支自己的规则，选中之后由
 * 这一支报。一个区分成员都没有的一支（可空联合里唯一的对象支）按它自己的固定成员认；一个固定成员都没有的
 * 一支不算相符。
 */
function selectedBranch(branches, discriminating, instance) {
    const selected = branches.flatMap((branch) => {
        if (branch === null)
            return [];
        const own = [...branch.fixed];
        const shared = own.filter(([name]) => discriminating.has(name));
        const recognising = shared.length > 0 ? shared : own;
        const matches = recognising.length > 0 &&
            recognising.every(([name, allowed]) => memberMatches(instance, name, allowed));
        return matches ? [branch.pointer] : [];
    });
    return selected.length === 1 ? (selected[0] ?? null) : null;
}
/**
 * 这一支在 `name` 之外、实例给了的每个区分成员上都与实例一致：这一支固定了它，并且实例给的在允许的取值里。
 * 实例没给的成员不排除任何一支（缺了它由选中那一支的规则去报）。
 */
function agreesExcept(branch, discriminating, instance, name) {
    return [...discriminating].every((member) => {
        if (member === name || !Object.hasOwn(instance, member))
            return true;
        const allowed = branch.fixed.get(member);
        return allowed !== undefined && memberMatches(instance, member, allowed);
    });
}
/**
 * 没有一支相符时，说出区分成员该取什么：在其余区分成员都与实例一致的那些支里，这个成员都固定了取值、而实例
 * 给的不在其中（或没给），就报它的枚举（或缺失）错误——`action` 写成了哪一支都不认的词时，列出的是与实例
 * `mode` 相同的各支的 `action`。找不到这样的成员、或有一支走不到，返回 null。
 */
function unmatchedDiscriminator(branches, discriminating, instance, instancePath) {
    const recognised = branches.flatMap((branch) => (branch === null ? [] : [branch]));
    if (recognised.length !== branches.length)
        return null;
    for (const name of discriminating) {
        const candidates = recognised.filter((branch) => agreesExcept(branch, discriminating, instance, name));
        const allowed = candidates.map((branch) => branch.fixed.get(name));
        if (candidates.length === 0 || allowed.some((values) => values === undefined))
            continue;
        const values = [...new Set(allowed.flatMap((entry) => entry ?? []))];
        if (memberMatches(instance, name, values))
            continue;
        return Object.freeze({
            instancePath: `${instancePath}/${pointerSegment(name)}`,
            keyword: Object.hasOwn(instance, name) ? "enum" : "required",
            params: Object.hasOwn(instance, name) ? { allowedValues: values } : { missingProperty: name },
        });
    }
    return null;
}
/** 沿实例路径在 Schema 里往里走一步：对象成员走 `properties`，数组元素走 `items`。 */
function descendStep(root, pointer, key) {
    const resolved = resolveNode(root, pointer);
    if (resolved === null)
        return null;
    const { node } = resolved;
    if (isPlainObject(node.properties) && Object.hasOwn(node.properties, key)) {
        return `${resolved.pointer}/properties/${pointerSegment(key)}`;
    }
    return isPlainObject(node.items) && /^[0-9]+$/u.test(key) ? `${resolved.pointer}/items` : null;
}
/** 这一支里还有一层联合没过：沿它的实例路径往里走，报更里面那一支的规则。 */
function explainNested(context, pointer, instance, instancePath, errors, depth) {
    const nested = errors.find((error) => UNION_KEYWORDS.includes(error.keyword ?? ""));
    if (nested === undefined)
        return null;
    const keys = nested.instancePath.split("/").slice(1).map(pointerKey);
    let inner = pointer;
    for (const key of keys) {
        if (inner === null)
            return null;
        inner = descendStep(context.root, inner, key);
    }
    if (inner === null)
        return null;
    return explainNode(context, inner, valueAt(instance, keys), `${instancePath}${nested.instancePath}`, depth + 1);
}
function explainNode(context, pointer, instance, instancePath, depth) {
    if (depth > EXPLAIN_MAXIMUM_DEPTH)
        return null;
    const resolved = resolveNode(context.root, pointer);
    if (resolved === null)
        return null;
    const union = UNION_KEYWORDS.find((keyword) => Array.isArray(resolved.node[keyword]));
    if (union !== undefined) {
        if (!isPlainObject(instance))
            return null;
        const branches = unionBranches(context.root, resolved, union);
        const discriminating = discriminatingMembers(branches);
        const branch = selectedBranch(branches, discriminating, instance);
        return branch === null
            ? unmatchedDiscriminator(branches, discriminating, instance, instancePath)
            : explainNode(context, branch, instance, instancePath, depth + 1);
    }
    const validate = context.subValidator(resolved.pointer);
    if (validate === null || validate(instance))
        return null;
    const errors = validate.errors ?? [];
    const first = errors[0];
    if (first === undefined)
        return null;
    return (explainNested(context, resolved.pointer, instance, instancePath, errors, depth) ??
        Object.freeze({
            instancePath: `${instancePath}${first.instancePath}`,
            ...(first.keyword === undefined ? {} : { keyword: first.keyword }),
            params: first.params,
        }));
}
/**
 * 判别联合的失败说清是哪一支（ADR-0029：拒绝要可操作）。
 *
 * Ajv 对 oneOf / anyOf 报的是每一支各自的第一条错误，排在最前面的往往来自调用方根本没想用的那一支：
 * 提交来源缺 `commitOid` 被报成"缺 root"（那是受管路径那一支的规则）。请求里的联合都靠取值固定的成员
 * 区分（`mode`、`operation`、`kind`…，见 `selectedBranch`）：实例与恰好一支的这类成员全部相符时，
 * 那一支就是调用方想用的，单独按它再校验一次、报它的错误，并沿着实例路径往里继续找。认不出唯一的一支、走到本文档之外的引用、
 * 或子 Schema 取不出来，都返回 null——调用方照旧报 Ajv 的第一条错误，所以它只会更准，不会更糟。
 */
function createUnionExplainer(root, subValidator) {
    const context = { root, subValidator };
    return (value) => explainNode(context, "", value, "", 0);
}
/** 不调用对象方法地比较两个已准入JSON值，成员顺序不影响对象相等性。 */
function sameJsonValue(left, right) {
    if (left === right)
        return true;
    if (left === null || right === null || typeof left !== "object" || typeof right !== "object") {
        return false;
    }
    const leftIsArray = Array.isArray(left);
    if (leftIsArray !== Array.isArray(right))
        return false;
    if (leftIsArray) {
        const leftArray = left;
        const rightArray = right;
        return (leftArray.length === rightArray.length &&
            leftArray.every((entry, index) => {
                const other = rightArray[index];
                return other !== undefined && sameJsonValue(entry, other);
            }));
    }
    const leftRecord = left;
    const rightRecord = right;
    const leftKeys = Object.keys(leftRecord);
    if (leftKeys.length !== Object.keys(rightRecord).length)
        return false;
    return leftKeys.every((key) => {
        if (!Object.hasOwn(rightRecord, key))
            return false;
        const leftValue = leftRecord[key];
        const rightValue = rightRecord[key];
        return (leftValue !== undefined && rightValue !== undefined && sameJsonValue(leftValue, rightValue));
    });
}
/** JSON Schema `uniqueItems`的无原型安全实现。 */
function uniqueJsonItems(enabled, value) {
    if (!enabled || !Array.isArray(value))
        return true;
    const items = value;
    for (let right = 1; right < items.length; right += 1) {
        const rightItem = items[right];
        if (rightItem === undefined)
            continue;
        for (let left = 0; left < right; left += 1) {
            const leftItem = items[left];
            if (leftItem !== undefined && sameJsonValue(leftItem, rightItem))
                return false;
        }
    }
    return true;
}
/**
 * 为不访问网络的本地 Schema 目录返回可复用的校验器。
 *
 * Schema 目录的形状与 `$id` 在调用时立即准入；Ajv 实例与编译推迟到第一次校验，
 * 因此在模块初始化时创建校验器不再产生编译成本，未被使用的校验器永远不编译。
 * 每个校验器拥有独立的 Ajv 实例，避免不同领域 Schema 目录的 `$id`、格式或错误
 * 状态相互污染；编译失败在第一次校验时以 `schema-compile` 报出。值的类型从 `rootSchema` 推出。
 */
export function createRuntimeJsonSchemaValidator(rootSchema, dependencies = []) {
    const root = schemaObject(rootSchema, "$schema", "schema-input");
    const admittedDependencies = dependencySchemas(dependencies);
    let compiled = null;
    return (value) => {
        if (compiled === null) {
            compiled = compileRuntimeJsonSchemaValidator(root, admittedDependencies);
        }
        return compiled(value);
    };
}
function compileRuntimeJsonSchemaValidator(root, admittedDependencies) {
    const ajv = new Ajv2020({
        allErrors: false,
        strict: true,
        validateSchema: true,
    });
    ajv.addFormat("regex", {
        type: "string",
        validate(value) {
            try {
                new RegExp(value, "u");
                return true;
            }
            catch {
                return false;
            }
        },
    });
    ajv.removeKeyword("uniqueItems");
    ajv.addKeyword({
        keyword: "uniqueItems",
        type: "array",
        schemaType: "boolean",
        validate: uniqueJsonItems,
        errors: false,
    });
    ajv.addKeyword({
        keyword: "x-wakeflow-runtime-export",
        schemaType: "string",
        valid: true,
        errors: false,
    });
    let validate;
    try {
        for (const dependency of admittedDependencies) {
            ajv.addSchema(dependency, dependency.$id);
        }
        validate = ajv.compile(root);
    }
    catch (error) {
        fail("schema-compile", "$schema", error);
    }
    const rootId = typeof root.$id === "string" ? root.$id : null;
    const explainUnion = createUnionExplainer(root, (pointer) => {
        if (pointer === "")
            return validate;
        if (rootId === null)
            return null;
        try {
            return ajv.getSchema(`${rootId}#${pointer}`) ?? null;
        }
        catch {
            return null;
        }
    });
    return (value) => {
        if (validate(value)) {
            return Object.freeze({ ok: true, value: value });
        }
        const errors = validate.errors ?? [];
        const first = explainUnion(value) ?? errors[0];
        return Object.freeze({
            ok: false,
            path: validationPath(first?.instancePath ?? ""),
            detail: validationDetail(first),
        });
    };
}
