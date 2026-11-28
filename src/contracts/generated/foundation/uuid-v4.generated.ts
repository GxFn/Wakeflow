/**
 * 此文件由 Wakeflow JSON Schema 生成，禁止手工修改。
 * Source: src/contracts/schemas/foundation/uuid-v4.schema.json
 */

/** Wakeflow 规范小写 UUID v4 的 Schema 派生正则源。 */
export const UUID_V4_PATTERN_SOURCE = "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$" as const;

/** Schema 层的 UUID v4 文本；`foundation/identity/uuid-v4` 解析后授予品牌类型。 */
export type WakeflowUuidV4Text = string;
