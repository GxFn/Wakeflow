/**
 * Wakeflow Contracts / Vocabulary：审阅记录里的短标识（1.4.5 主题 D 批 3）。
 *
 * 验收锚点与独立检查的标识用同一条词法：字母或数字开头，其后是字母、数字与 `.`、`_`、`-`，至多 128 个
 * 字符。实现与测试的审阅决定、投递信封的返工整改项、Demand 状态里的验收锚点都按它准入；Schema 里的同一条
 * pattern 管 Schema 校验过的字段，这里给 Schema 之外逐项检查的读者。
 */

export const REVIEW_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
