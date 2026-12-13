import {marked, type Tokens} from "marked";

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
    if (containsEdge(entry.searchText, terms[0])) total += 30;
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

export function guideSteps(index: string) {
  const firstRead = index.split("## 第一次读 Wakeflow")[1]?.split("\n## ")[0] ?? "";
  return [...firstRead.matchAll(/^\|\s*\[([^\]]+)\]\((?:\.\/)?([\w/-]+)\.md\)\s*\|\s*([^|]+)\|/gmu)]
    .map(([, label, id, question]) => ({label, id, question: question.trim()}));
}

/** A diagram label defines the edge. References in the ledger and tables do not. */
export function containsEdge(body: string, query: string): boolean {
  const token = query.trim().toLowerCase();
  if (!/^e-[a-z0-9]+-\d{2}$/u.test(token)) return false;
  const text = body.toLowerCase();
  return text.includes('|"' + token + " ") || text.includes(": " + token + " ");
}

/** Grow the page with the graph. Only the explicit overview fits both axes at any scale. */
export function readingFrame(width: number, height: number, viewportWidth: number) {
  const scale = Math.min(1.08, Math.max(.82, (viewportWidth - 32) / Math.max(1, width)));
  return {scale, height: Math.max(208, Math.ceil(height * scale + 40)), compact: width * scale + 32 > viewportWidth + 1};
}

export const comparisonColumns = ["对照情境", "已知事实", "可以确定什么", "继续查证"];

export function caseAnchor(group: number, name: string): string {
  return "case-" + group + "-" + name.trim().replace(/\s+/gu, "-");
}

export interface ReadingCase extends SearchEntry {
  readonly anchor: string;
  readonly context: string;
  readonly topicKey: string;
  readonly fact: string;
  readonly conclusion: string;
  readonly links: readonly {label: string; href: string}[];
}

// Only index comparison tables. An example search should find the situation or
// the conclusion, not another page merely linked from the evidence column.
export function readingCases(id: string, body: string): ReadingCase[] {
  if (!body.includes(comparisonColumns[0])) return [];
  const results: ReadingCase[] = [];
  let context = "";
  let group = 0;
  for (const token of marked.lexer(body)) {
    if (token.type === "heading" && token.depth === 2) {
      context = token.text.replace(/^\d+\s+/u,"").replaceAll("`","");
    }
    if (token.type !== "table") continue;
    const headings = token.header.map((cell: Tokens.TableCell) => cell.text.trim());
    if (headings.join("|") !== comparisonColumns.join("|") || token.rows.length < 2) continue;
    group++;
    for (const row of token.rows) {
      const title = row[0].text.trim();
      const text = [context,title,row[1].text,row[2].text].join(" ");
      const links = (row[3].tokens as Tokens.TableCell["tokens"])
        .flatMap(t => t.type === "link" ? [{label: t.text, href: t.href}] : []);
      results.push({id, title, group:"cases", anchor:caseAnchor(group,title), context,
        topicKey:id + "/" + group, fact:row[1].text, conclusion:row[2].text, links,
        searchText:text.toLocaleLowerCase("zh-CN")});
    }
  }
  return results;
}

export interface EvidenceNode {
  readonly name: string;
  readonly ref: string;
  readonly effect: string;
}

export interface Relation {
  readonly id: string;
  readonly sequence: boolean;
  readonly from: EvidenceNode;
  readonly to: EvidenceNode;
  readonly label: string;
  readonly basis: string;
  readonly test: string;
  readonly coverage: "直接锚点" | "间接覆盖" | "未覆盖";
}

// Node names are local to a diagram, even when two diagrams share a page.
export function readRelations(body: string): Map<string, Relation> {
  const relations = new Map<string, Relation>();
  const nodes = new Map<string, EvidenceNode>();
  let sequence = false;
  for (const token of marked.lexer(body)) {
    if (token.type === "code" && token.lang === "mermaid") {
      nodes.clear();
      sequence = token.text.trimStart().startsWith("sequenceDiagram");
    }
    if (token.type !== "table") continue;
    const header = token.header.map((c: Tokens.TableCell) => c.text).join("|");
    if (header === "节点|文件与符号|图中含义|输入、输出与效果") {
      nodes.clear();
      for (const [key,ref,name,effect] of token.rows) {
        nodes.set(key.text, {ref:ref.text.replaceAll("`",""),name:name.text,effect:effect.text});
      }
    }
    if (header !== "编号|起点 → 终点|关系|代码依据|测试与断言") continue;
    for (const row of token.rows) {
      const [raw,pair,label,basis,test] = row.map((cell: Tokens.TableCell) => cell.text);
      const id = raw.replaceAll("`","");
      const [a,b] = pair.split(" → ");
      const from = nodes.get(a), to = nodes.get(b);
      if (!from || !to) continue;
      const coverage = test.startsWith("间接覆盖") ? "间接覆盖" : test.startsWith("未覆盖") ? "未覆盖" : "直接锚点";
      relations.set(id,{id,from,to,label,basis,test,coverage,sequence});
    }
  }
  return relations;
}
