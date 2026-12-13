import {marked, type Tokens} from "marked";

export interface Branch {
  name: string;
  input: string;
  outcome: string;
  reference: string;
}

export interface Entry {
  id: string;
  shape: string;
  name: string;
  topic: string;
  contract: string;
  stem: string;
  branches: Branch[];
}

export interface RouteCase {
  id: string;
  name: string;
  input: string;
  steps: string[];
  fields: string[];
  result: string;
}

// Read only the named GFM tables. Each link retains its original Markdown target.
function table(body: string, columns: string) {
  for (const token of marked.lexer(body)) {
    if (token.type !== "table") continue;
    const data = token as Tokens.Table;
    if (data.header.map(cell => cell.text).join("|") === columns) return data.rows;
  }
  return [];
}

const plain = (cell: Tokens.TableCell) => cell.text.replaceAll("`","").trim();
const link = (cell: Tokens.TableCell) => cell.tokens.find(t => t.type === "link") as Tokens.Link | undefined;

export function readRoutes(body: string): RouteCase[] {
  const rows = table(body,"路线|投递情境|这次读到什么|依次判定|投递结局|依据种类|目标阶段|声明处置|可以确认的最后一步");
  return rows.map(row => {
    const [id,name,input,path,outcome,basis,phase,claim,result] = row.map(plain);
    return {id,name,input,steps:path.split(/\s+/u),fields:[outcome,basis,phase,claim],result};
  });
}

export function readContracts(body: string) {
  const roles = table(body,"目录角色|可见工具").map(([name,access]) => ({
    name: plain(name),
    tools: plain(access) === "全部" ? null : new Set(plain(access).split("、")),
  }));
  const items = new Map<string,Entry>();
  for (const [name,shape,contract,stem] of table(body,"工具与下钻|声明形状|登记合同|Schema 词干")) {
    const ref = link(name);
    if (!ref) continue;
    const id = ref.text.replaceAll("`","");
    items.set(id,{id,shape:plain(shape),name:id,topic:ref.href,contract:plain(contract),stem:plain(stem),branches:[]});
  }
  for (const row of table(body,"工具名|用途|操作或视角|核对输入|读取结果|相关依据")) {
    const [id,title,name,input,outcome] = row.map(plain);
    const item = items.get(id);
    const reference = link(row[5])?.href;
    if (!item || !reference) continue;
    item.name = title;
    item.branches.push({name,input,outcome,reference});
  }
  return {roles,entries:[...items.values()].filter(item => item.branches.length > 0)};
}

export function filterTools(entries: Entry[], allowed: Set<string> | null, text: string, fields?: ReadonlyMap<string,string>) {
  const words = text.trim().toLowerCase().split(/\s+/u);
  return entries.filter(item => {
    if (allowed && !allowed.has(item.id)) return false;
    const terms = [item.id,item.name,item.shape,item.contract,item.stem,fields?.get(item.id),
      ...item.branches.flatMap(b=>[b.name,b.input,b.outcome])].join(" ").toLowerCase();
    return words.every(word => terms.includes(word));
  });
}

// Preserve the directory's canonical names when the same tool occurs again in
// an operation row. Do not index example calls from arbitrary documents.
export function contractNames(body: string): string[] {
  return table(body,"工具与下钻|声明形状|登记合同|Schema 词干").map(([cell])=>plain(cell).match(/\[(wakeflow_\w+)\]/u)?.[1]??"").filter(Boolean);
}

export function paneIndex(names: readonly string[], selected: string|null): number {
  return Math.max(0,names.indexOf(selected??""));
}

export function traceState(samples: RouteCase[], hash: string) {
  const [route, query] = hash.split("?");
  const [, , id, step] = route.split("/");
  const params = new URLSearchParams(query);
  const active = samples.find(item=>item.id===id) ?? samples[0];
  const peers = samples.filter(item=>item!==active);
  return {
    active, step,
    comparison: peers.find(item=>item.id===params.get("against")) ?? peers[0],
    pane: paneIndex(tracePanes,params.get("proof")),
  };
}
export const tracePanes = ["source","test","claim","result"] as const;
export const toolPanes = ["request","result","binding","roles","tests"] as const;

export interface SchemaBranch {
  name: string;
  keys: string[];
  line: number;
  match?: string[];
}

// Only exact Schema discriminators can mark a branch. Labels such as
// “首次记录” or “单项工作” have no matching discriminator.
export function schemaGroups(variants: readonly SchemaBranch[], operation: string) {
  const selected = variants.filter(v=>v.match?.includes(operation));
  return {selected, others:variants.filter(v=>!selected.includes(v))};
}
