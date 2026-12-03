import type { WakeflowHostId } from "../contracts/vocabulary/wakeflow-host-id.js";
import {
  sameFileNodeIdentity,
  type FileNodeSnapshot,
} from "../foundation/filesystem/file-node-snapshot.js";
import {
  type PortableResourcePath,
  parsePortableResourcePath,
} from "../foundation/filesystem/portable-resource-path.js";
import { RootedDirectory } from "../foundation/filesystem/rooted-directory.js";
import {
  readStableResourceDirectoryPage,
  readStableRootDirectoryPage,
  type StableDirectoryEntry,
} from "../foundation/filesystem/stable-directory-read.js";
import { UUID_V4_PATTERN_BODY } from "../foundation/identity/uuid-v4.js";
import { throwIfAborted } from "../foundation/node/abort-signal.js";
import { fail } from "./error.js";
import { hostHookObservationsRootRef } from "./layout.js";

/**
 * 记录文件名 `<紧凑时刻>-<事件>-<记录标识>.json`。事件段按文法认（1.4.11）：后来的构建写的新事件名也是"记录命名"，
 * 读者在预筛里跳过它（不读、不计 skipped），修剪照龄删它；1.4.10 及更早的读者把它算成外来文件，计入 skipped
 * 且永不修剪，所以新事件要晚一版才写。写入方只写 `HOST_HOOK_EVENTS` 里的事件。标识是固定形状的 UUID，事件段
 * 与它之间的切分因此唯一。
 */
export const HOST_HOOK_FILE_NAME_PATTERN = new RegExp(
  `^(\\d{8}T\\d{9}Z)-([a-z][a-z0-9-]{0,31})-(${UUID_V4_PATTERN_BODY})\\.json$`,
  "u",
);

/**
 * 新记录写在按 UTC 日分的目录下（1.4.3，open-items B15）。此前还按记录标识的前两位再分一层：一个用了
 * 一个月的工作区里 618 条记录散在 501 个目录中，平均每个目录 1.2 个文件，status 每次全读一遍时目录比记录
 * 还费。更早的平铺文件与分过片的文件照旧读得到，随保留期自然消失，不迁移。
 */
export function partitionedHostHookRef(
  hostId: WakeflowHostId,
  fileName: string,
): PortableResourcePath {
  if (!HOST_HOOK_FILE_NAME_PATTERN.test(fileName))
    throw new Error("Invalid hook observation file name.");
  return parsePortableResourcePath(
    `${hostHookObservationsRootRef(hostId)}/${fileName.slice(0, 8)}/${fileName}`,
    "$record",
  );
}

/** 1.4.2 及之前写入的位置：日目录下再按记录标识的前两位分一层。只读，不再写。 */
export function shardedHostHookRef(hostId: WakeflowHostId, fileName: string): PortableResourcePath {
  const match = HOST_HOOK_FILE_NAME_PATTERN.exec(fileName);
  if (match === null) throw new Error("Invalid hook observation file name.");
  return parsePortableResourcePath(
    `${hostHookObservationsRootRef(hostId)}/${fileName.slice(0, 8)}/${(match[3] as string).slice(0, 2)}/${fileName}`,
    "$record",
  );
}

function isDay(name: string): boolean {
  if (!/^\d{8}$/u.test(name)) return false;
  const iso = `${name.slice(0, 4)}-${name.slice(4, 6)}-${name.slice(6, 8)}T00:00:00.000Z`;
  const time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time).toISOString() === iso;
}

const PAGE_SIZE = 2048;

async function visitDirectory(
  root: RootedDirectory,
  ref: PortableResourcePath | null,
  visit: (entry: Readonly<StableDirectoryEntry>) => Promise<void>,
  options: { readonly signal?: AbortSignal },
  order: "ascending" | "descending" = "ascending",
): Promise<void> {
  let afterName: string | undefined;
  let expectedNode: Readonly<FileNodeSnapshot> | undefined;
  // 降序（最新在前）要先读完整个目录再反向走：分页游标只按名字升序前进。
  const collected: Readonly<StableDirectoryEntry>[] = [];
  for (;;) {
    const pageOptions = {
      maximumEntries: PAGE_SIZE,
      ...(afterName === undefined ? {} : { afterName }),
      ...(expectedNode === undefined ? {} : { expectedNode }),
      ...options,
    };
    const page =
      ref === null
        ? await readStableRootDirectoryPage(root, pageOptions)
        : await readStableResourceDirectoryPage(root, ref, pageOptions);
    expectedNode ??= page.directoryNode;
    if (order === "ascending") for (const entry of page.entries) await visit(entry);
    else collected.push(...page.entries);
    if (!page.hasMore) break;
    afterName = page.entries.at(-1)?.name;
  }
  for (let index = collected.length - 1; index >= 0; index -= 1) {
    await visit(collected[index] as Readonly<StableDirectoryEntry>);
  }
}

export interface VisitHostHookDirectoryOptions {
  readonly signal?: AbortSignal;
  readonly sinceDay?: string;
  readonly recordId?: string;
  /** 只进入满足条件的日目录；根层条目总是访问。缺省进入全部。 */
  readonly selectDay?: (day: string) => boolean;
  /** 只进入满足条件的分片目录。缺省进入全部。 */
  readonly selectShard?: (day: string, shard: string) => boolean;
  /** 进入一个被识别的日目录或分片目录之前回调；路径已相对工作区根。 */
  readonly onDirectory?: (
    entry: Readonly<StableDirectoryEntry>,
    kind: "day" | "shard",
  ) => Promise<void> | void;
  /** 每一层按名字降序（最新在前）访问；缺省升序。 */
  readonly order?: "ascending" | "descending";
}

/**
 * Only recognized private directories are traversed. Everything else is handed
 * to the record reader for diagnosis, never followed or removed as a directory.
 * Each directory has bounded pages and a stable snapshot across its pages.
 */
export async function visitHostHookDirectory(
  root: RootedDirectory,
  hostId: WakeflowHostId,
  visit: (entry: Readonly<StableDirectoryEntry>) => Promise<void>,
  options: VisitHostHookDirectoryOptions = {},
): Promise<void> {
  throwIfAborted(options.signal);
  const signal = options.signal === undefined ? {} : { signal: options.signal };
  const order = options.order ?? "ascending";
  const rootRef = hostHookObservationsRootRef(hostId);
  const parent = await root.inspectResourceOrNull(rootRef, "$hooks");
  if (parent === null) return;
  const scoped = await RootedDirectory.open(parent.physicalPath, "$hooks");
  const fromWorkspaceRoot = (
    entry: Readonly<StableDirectoryEntry>,
  ): Readonly<StableDirectoryEntry> =>
    Object.freeze({
      ...entry,
      resourcePath: parsePortableResourcePath(`${rootRef}/${entry.resourcePath}`),
    });
  const scopedVisit = (entry: Readonly<StableDirectoryEntry>): Promise<void> =>
    visit(fromWorkspaceRoot(entry));
  try {
    if (!sameFileNodeIdentity(parent.node, await scoped.assertCurrent("$hooks")))
      fail("io-failure", "observation-scope-changed", "$hooks");
    await visitDirectory(
      scoped,
      null,
      async (day) => {
        if (
          !isDay(day.name) ||
          day.node.kind !== "directory" ||
          day.node.permissionBits !== 0o700
        ) {
          await scopedVisit(day);
          return;
        }
        if (options.sinceDay !== undefined && day.name < options.sinceDay) return;
        if (options.selectDay !== undefined && !options.selectDay(day.name)) return;
        await options.onDirectory?.(fromWorkspaceRoot(day), "day");
        await visitDirectory(
          scoped,
          day.resourcePath,
          async (shard) => {
            if (
              !/^[0-9a-f]{2}$/u.test(shard.name) ||
              shard.node.kind !== "directory" ||
              shard.node.permissionBits !== 0o700
            ) {
              await scopedVisit(shard);
              return;
            }
            if (options.recordId !== undefined && !options.recordId.startsWith(shard.name)) return;
            if (options.selectShard !== undefined && !options.selectShard(day.name, shard.name))
              return;
            await options.onDirectory?.(fromWorkspaceRoot(shard), "shard");
            await visitDirectory(scoped, shard.resourcePath, scopedVisit, signal, order);
          },
          signal,
          order,
        );
      },
      signal,
      order,
    );
    const after = await root.inspectExistingResource(rootRef, "$hooks");
    if (!sameFileNodeIdentity(parent.node, after.node))
      fail("io-failure", "observation-scope-changed", "$hooks");
  } finally {
    await scoped.close();
  }
}
