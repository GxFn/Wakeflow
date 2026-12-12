/** Only presentation state. All labels, counts and document identities come from maps. */
export interface SearchEntry {
  readonly id: string;
  readonly title: string;
  readonly group: string;
  readonly searchText: string;
}

export interface Topic {
  id: string;
  number: string;
  title: string;
  question: string;
  pages: number;
  diagrams: number;
}

export function directoryTopics(index: string): Topic[] {
  const topics: Topic[] = [];
  for (const line of index.split("\n")) {
    const row = line.match(/^\|\s*\[(\d+)\s+([^\]]+)\]\(\.?(?:\/)?([\w-]+\/README)\.md\)\s*\|\s*([^|]+)\|\s*(\d+)\s*\|\s*(\d+)\s*\|/u);
    if (!row) continue;
    topics.push({
      id: row[3], number: row[1], title: row[2].trim(), question: row[4].trim(),
      pages: Number(row[5]), diagrams: Number(row[6]),
    });
  }
  return topics;
}

export const topicSections = [
  {name: "架构基础", numbers: ["01", "02", "04", "11"]},
  {name: "需求与执行", numbers: ["05", "06", "07", "08", "10", "13"]},
  {name: "工作区与宿主", numbers: ["03", "09", "12", "15"]},
  {name: "证据与维护", numbers: ["14", "16", "17"]},
];

export function rankedMatches<T extends SearchEntry>(entries: readonly T[], query: string): T[] {
  const terms = query.trim().toLocaleLowerCase("zh-CN").split(/\s+/u).filter(Boolean);
  if (!terms.length) return [];
  const score = (entry: T): number => {
    const title = entry.title.toLocaleLowerCase("zh-CN");
    const path = entry.id.toLowerCase();
    let total = entry.group === "review-history" || entry.group === "plans" ? -100 : 0;
    if (/^e-[a-z0-9]+-\d{2}$/u.test(terms[0]) && entry.searchText.includes('|"' + terms[0] + ' ')) total += 30;
    for (const term of terms) {
      if (title === term) total += 24;
      else if (title.includes(term)) total += 12;
      else if (path.includes(term)) total += 6;
      else if (!entry.searchText.includes(term)) return -Infinity;
    }
    return total;
  };
  return entries.map(item => ({item, score: score(item)}))
    .filter(hit => Number.isFinite(hit.score))
    .sort((a, b) => b.score - a.score)
    .map(hit => hit.item);
}

export function bookmarkIds(serialized: string | null, known: ReadonlyMap<string, unknown>): Set<string> {
  if (serialized) {
    try {
      const ids: unknown = JSON.parse(serialized);
      if (Array.isArray(ids)) return new Set(ids.filter(id => typeof id === "string" && known.has(id)));
    } catch {
      // The rest of the reader works even if this browser's settings are invalid.
    }
  }
  return new Set();
}
