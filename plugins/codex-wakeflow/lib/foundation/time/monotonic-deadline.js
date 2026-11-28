import { monotonicDurationBetween } from "./monotonic-duration.js";
/**
 * 从 `start` 和 `duration` 构造精确截止时刻。
 *
 * 零时长合法并产生立即到期的截止时刻；`bigint` 加法不会产生 `number` 溢出。两个输入的品牌
 * 就是准入的证明（时钟读数与时长构造器各自检查过），这里不再复验。
 */
export function monotonicDeadlineAfter(start, duration) {
    return (start + duration);
}
/** `now` 等于或晚于截止时刻时返回 `true`；本函数不读取时钟。 */
export function isMonotonicDeadlineReached(deadline, now) {
    return now >= deadline;
}
/**
 * 返回 `now` 到截止时刻的精确剩余时长；已经到期时固定返回零。
 *
 * 归零只表达“无需继续等待”，不决定调用方应报错、重试还是执行下一动作。
 */
export function monotonicDeadlineRemaining(deadline, now) {
    return monotonicDurationBetween(now, deadline);
}
