import { JsonValueError, parseJsonValue } from "../data/json-value.js";
import { failWith, ModuleError } from "../error/module-error.js";
export class EventSourcingVersionEvolutionError extends ModuleError {
    static code = "wakeflow-event-sourcing-version-evolution";
}
const fail = failWith(EventSourcingVersionEvolutionError);
/** 历史版本按版本号登记：版本不重复，且都早于当前版本。 */
function indexHistory(definition) {
    const history = new Map();
    for (const [index, entry] of definition.history.entries()) {
        if (entry.version >= definition.currentVersion || history.has(entry.version)) {
            fail("definition", `$/history/${index}/version`);
        }
        history.set(entry.version, entry.validate);
    }
    return history;
}
/** 演进步骤按起始版本登记：每一步恰好升一级、起止版本都受支持、同一起点只有一步。 */
function indexSteps(definition, history) {
    const supported = (version) => version === definition.currentVersion || history.has(version);
    const steps = new Map();
    for (const [index, step] of definition.steps.entries()) {
        if (step.toVersion !== step.fromVersion + 1) {
            fail("definition", `$/steps/${index}/toVersion`);
        }
        if (step.toVersion > definition.currentVersion ||
            steps.has(step.fromVersion) ||
            !history.has(step.fromVersion) ||
            !supported(step.toVersion)) {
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
    #current;
    #history;
    #steps;
    /**
     * 定义是编码器模块的常量，形状由类型保证、不再复验；这里只核对类型表达不了的版本关系：
     * 版本唯一且早于当前版本、每一步恰好升一级、每个受支持版本都能连续走到当前版本。
     */
    constructor(definition) {
        const history = indexHistory(definition);
        const steps = indexSteps(definition, history);
        for (const version of history.keys()) {
            for (let current = version; current < definition.currentVersion; current += 1) {
                if (!steps.has(current))
                    fail("missing-step", `$/steps/${current}`);
            }
        }
        this.#currentVersion = definition.currentVersion;
        this.#supportedVersions = Object.freeze([...history.keys(), definition.currentVersion].sort((left, right) => left - right));
        this.#current = definition.current;
        this.#history = history;
        this.#steps = steps;
    }
    get supportedVersions() {
        return this.#supportedVersions;
    }
    /** 一个历史版本的数据由它自己的校验器认定，再转换成下一个版本的冻结 JSON 快照。 */
    #upcast(version, data, path) {
        const validate = this.#history.get(version);
        const step = this.#steps.get(version);
        if (validate === undefined || step === undefined)
            fail("missing-step", `$/steps/${version}`);
        const admitted = validate(data);
        if (!admitted.ok)
            fail("codec", `${path}${admitted.path.slice(1)}`);
        let upcasted;
        try {
            upcasted = step.upcast(data);
        }
        catch (error) {
            fail("upcast", `$/steps/${version}`, error);
        }
        try {
            return parseJsonValue(upcasted, `$/steps/${version}`);
        }
        catch (error) {
            if (error instanceof JsonValueError)
                fail("upcast", `$/steps/${version}`, error);
            throw error;
        }
    }
    /**
     * 从任一受支持的持久化版本确定性演进到当前版本。Schema 拒绝报 `codec`：来源版本的位置在 `$data` 之下，
     * 转换之后的位置在 `$/codecs/<版本>` 之下。
     */
    evolve(sourceVersion, sourceData) {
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
        if (!current.ok)
            fail("codec", `${path}${current.path.slice(1)}`);
        return current.value;
    }
}
