import { JsonValueError, parseJsonValue } from "../data/json-value.js";
import { failWith, ModuleError } from "../error/module-error.js";
export class EventSourcingVersionEvolutionError extends ModuleError {
    static code = "wakeflow-event-sourcing-version-evolution";
}
const fail = failWith(EventSourcingVersionEvolutionError);
function snapshotJson(value, path, reason = "codec") {
    try {
        return parseJsonValue(value, path);
    }
    catch (error) {
        if (error instanceof JsonValueError)
            fail(reason, path, error);
        throw error;
    }
}
/** 编解码器按版本登记：至少一个、版本不重复且不超过当前版本，当前版本必须在。 */
function indexCodecs(definition) {
    if (definition.codecs.length === 0)
        fail("definition", "$/codecs");
    const codecs = new Map();
    for (const [index, codec] of definition.codecs.entries()) {
        if (codec.version > definition.currentVersion || codecs.has(codec.version)) {
            fail("definition", `$/codecs/${index}/version`);
        }
        codecs.set(codec.version, codec);
    }
    if (!codecs.has(definition.currentVersion)) {
        fail("definition", "$/currentVersion");
    }
    return codecs;
}
/** 演进步骤按起始版本登记：每一步恰好升一级、起止版本都有编解码器、同一起点只有一步。 */
function indexSteps(definition, codecs) {
    const steps = new Map();
    for (const [index, step] of definition.steps.entries()) {
        if (step.toVersion !== step.fromVersion + 1) {
            fail("definition", `$/steps/${index}/toVersion`);
        }
        if (step.toVersion > definition.currentVersion ||
            steps.has(step.fromVersion) ||
            !codecs.has(step.fromVersion) ||
            !codecs.has(step.toVersion)) {
            fail("definition", `$/steps/${index}`);
        }
        steps.set(step.fromVersion, step);
    }
    return steps;
}
/** 一个事件家族的不可变、可复用版本演进计划。 */
export class EventSourcingVersionEvolutionRegistry {
    #currentVersion;
    #supportedVersions;
    #codecs;
    #steps;
    /**
     * 定义是编码器模块的常量，形状由类型保证、不再复验；这里只核对类型表达不了的版本关系：
     * 版本唯一且不超过当前版本、每一步恰好升一级、每个受支持版本都能连续走到当前版本。
     */
    constructor(definition) {
        const codecs = indexCodecs(definition);
        const steps = indexSteps(definition, codecs);
        for (const version of codecs.keys()) {
            for (let current = version; current < definition.currentVersion; current += 1) {
                if (!steps.has(current))
                    fail("missing-step", `$/steps/${current}`);
            }
        }
        this.#currentVersion = definition.currentVersion;
        this.#supportedVersions = Object.freeze([...codecs.keys()].sort((left, right) => left - right));
        this.#codecs = codecs;
        this.#steps = steps;
    }
    get currentVersion() {
        return this.#currentVersion;
    }
    get supportedVersions() {
        return this.#supportedVersions;
    }
    /** 从任一受支持的持久化版本确定性演进到当前版本。 */
    evolve(sourceVersionValue, sourceDataValue) {
        if (!Number.isSafeInteger(sourceVersionValue) || sourceVersionValue < 1) {
            fail("input", "$sourceVersion");
        }
        const sourceVersion = sourceVersionValue;
        let codec = this.#codecs.get(sourceVersion);
        if (codec === undefined)
            fail("unsupported-version", "$sourceVersion");
        let data = snapshotJson(sourceDataValue, "$data");
        let parsed;
        try {
            parsed = codec.parse(data);
        }
        catch (error) {
            fail("codec", "$data", error);
        }
        data = snapshotJson(parsed, "$data");
        for (let version = sourceVersion; version < this.#currentVersion; version += 1) {
            const step = this.#steps.get(version);
            if (step === undefined)
                fail("missing-step", `$/steps/${version}`);
            let upcasted;
            try {
                upcasted = step.upcast(data);
            }
            catch (error) {
                fail("upcast", `$/steps/${version}`, error);
            }
            codec = this.#codecs.get(step.toVersion);
            if (codec === undefined) {
                fail("missing-step", `$/codecs/${step.toVersion}`);
            }
            const intermediate = snapshotJson(upcasted, `$/steps/${version}`, "upcast");
            try {
                parsed = codec.parse(intermediate);
            }
            catch (error) {
                fail("codec", `$/codecs/${step.toVersion}`, error);
            }
            data = snapshotJson(parsed, `$/codecs/${step.toVersion}`);
        }
        return Object.freeze({
            sourceVersion,
            currentVersion: this.#currentVersion,
            data,
        });
    }
}
