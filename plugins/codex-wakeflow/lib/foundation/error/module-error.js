/**
 * Wakeflow Foundation / Error：模块错误的共同机制（1.4.5 层次计划 R1 试点）。
 *
 * 一个模块的错误类只写自己的原因联合与一行静态 code（`static override readonly code = …`）；名字、code、
 * 原因、位置、cause 与消息在这里写一次。消息由字段导出，与内核的 `WakeflowError` 同形：
 * `<code>: <reason> at <path>`，不再有逐原因的消息表——源码里没有读模块错误消息的地方，事故记录按字段记它。
 * 原因不在运行时对照任何表：类型就是检查。
 *
 * 构造器经 `new.target` 读子类的类名与静态 code，所以消息在 `super` 时就定了。`name`、`code`、`reason`、
 * `path` 是实例的自有数据属性，顺序与各模块原来手写的类相同（内核边界与事故记录按自有属性读）。
 * TypeScript 没有抽象静态成员：子类漏写 code 不是编译错误，由旧错误码家族表的清点测试拦下。
 */
export class ModuleError extends Error {
    name;
    code;
    reason;
    path;
    constructor(reason, path, options) {
        const { name, code } = new.target;
        super(`${code}: ${reason} at ${path}`, options);
        this.name = name;
        this.code = code;
        this.reason = reason;
        this.path = path;
    }
}
/**
 * 一个被抛出的值带的 `reason` 记号；不是带字符串 `reason` 的对象就是 null（调用方读作"不是归过类的错误"）。
 * 按形状读而不按类：`OperationAbortedError` 与内核的 `WakeflowError` 也带 `reason`，它们不是 `ModuleError`。
 */
export function errorReasonOf(error) {
    if (typeof error !== "object" || error === null)
        return null;
    const reason = error.reason;
    return typeof reason === "string" ? reason : null;
}
/** 一个模块错误类的 `fail`：没有 cause 时不带 `cause` 选项，与各模块原来手写的帮助函数相同。 */
export function failWith(ErrorClass) {
    return (reason, path, cause) => {
        throw new ErrorClass(reason, path, cause === undefined ? undefined : { cause });
    };
}
