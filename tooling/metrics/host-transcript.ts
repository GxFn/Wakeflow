import { closeSync, openSync, readSync } from "node:fs";

/**
 * Wakeflow Tooling / Metrics：宿主会话记录（Claude Code 的 JSONL；主会话与子 agent 的记录同一格式）的唯一读者。
 *
 * 逐块读（`readSync`），一行一个条目：一份主会话记录可以大过 V8 字符串的上限，整份读成一个字符串会失败。
 * 一行先按字节拼齐再解码，跨块的多字节字符不会被切坏。空行跳过；不是一个 JSON 对象的行只计数，交给调用方报。条目怎样解释由两个量法各自决定：`metrics transcript` 数工具调用（`demand-metrics.ts`），
 * `metrics transcript --time` 分时间（`transcript-time.ts`）；工具调用从条目里取出的写法只在这里。
 */

export type TranscriptEntry = Readonly<Record<string, unknown>>;

export interface TranscriptLines {
  /** 非空的行。 */
  readonly lines: number;
  /** 其中不是一个 JSON 对象的行。 */
  readonly unparsable: number;
}

export interface TranscriptToolUse {
  readonly id: string;
  readonly name: string;
  /** `input.command`（Bash 的命令行）；没有为空串。只给调用方分类，不输出。 */
  readonly command: string;
}

const CHUNK_BYTES = 1 << 20;
const NEWLINE = 0x0a;

export function isTranscriptRecord(value: unknown): value is TranscriptEntry {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function recordAt(value: unknown, key: string): TranscriptEntry {
  const member = isTranscriptRecord(value) ? value[key] : undefined;
  return isTranscriptRecord(member) ? member : {};
}

export function stringAt(value: unknown, key: string): string {
  const member = isTranscriptRecord(value) ? value[key] : undefined;
  return typeof member === "string" ? member : "";
}

export function listAt(value: unknown, key: string): readonly unknown[] {
  const member = isTranscriptRecord(value) ? value[key] : undefined;
  return Array.isArray(member) ? member : [];
}

/** 按文件里的次序把每个条目交给 `visit`。`chunkBytes` 只给测试缩小块，验证跨块的行。 */
export function forEachTranscriptEntry(
  file: string,
  visit: (entry: TranscriptEntry) => void,
  chunkBytes = CHUNK_BYTES,
): TranscriptLines {
  let lines = 0;
  let unparsable = 0;
  // 只为判断空行去掉空白，解析的是原文：`trim` 去掉的空白里有 JSON 不认的（BOM、不换行空格……），按原文解析才与
  // 此前整份读入、逐行解析的计数一致。
  const line = (bytes: Buffer): void => {
    const text = bytes.toString("utf8");
    if (text.trim() === "") return;
    lines += 1;
    let entry: unknown;
    try {
      entry = JSON.parse(text);
    } catch {
      unparsable += 1;
      return;
    }
    if (isTranscriptRecord(entry)) visit(entry);
    else unparsable += 1;
  };
  const descriptor = openSync(file, "r");
  try {
    const chunk = Buffer.alloc(chunkBytes);
    let pending: Buffer[] = [];
    for (;;) {
      const read = readSync(descriptor, chunk, 0, chunk.length, null);
      if (read === 0) break;
      const filled = chunk.subarray(0, read);
      let start = 0;
      for (
        let end = filled.indexOf(NEWLINE, start);
        end !== -1;
        end = filled.indexOf(NEWLINE, start)
      ) {
        pending.push(Buffer.from(filled.subarray(start, end)));
        line(Buffer.concat(pending));
        pending = [];
        start = end + 1;
      }
      if (start < read) pending.push(Buffer.from(filled.subarray(start)));
    }
    if (pending.length > 0) line(Buffer.concat(pending));
  } finally {
    closeSync(descriptor);
  }
  return { lines, unparsable };
}

/** 一个助手条目里的工具调用；别的条目没有。 */
export function toolUsesIn(entry: TranscriptEntry): readonly TranscriptToolUse[] {
  if (stringAt(entry, "type") !== "assistant") return [];
  return listAt(recordAt(entry, "message"), "content")
    .filter((item) => stringAt(item, "type") === "tool_use")
    .map((item) => ({
      id: stringAt(item, "id"),
      name: stringAt(item, "name"),
      command: stringAt(recordAt(item, "input"), "command"),
    }));
}
