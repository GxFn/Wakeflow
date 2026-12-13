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
  labels: Record<string,string>;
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

export interface FlowGuide {
  key: string;
  label: string;
  pageId: string;
  tool: string;
  operations: string[];
  condition: string;
  result: string;
}

export function flowIndex(body: string): FlowGuide[] {
  return table(body,"推演键|流程与原文|关联工具|操作或视角|条件选段|结果选段").flatMap(row=>{
    const topic=link(row[1]);
    if (!topic) return [];
    return [{key:plain(row[0]), label:topic.text, pageId:topic.href.replace(/\.md$/u,""),
      tool:plain(row[2]), operations:plain(row[3]).split("、"), condition:plain(row[4]), result:plain(row[5])}];
  });
}

export function flowBase(key: string): string {
  return key==="delivery" ? "#/delivery" : "#/flows/"+key;
}

export function readFlow(body:string) {
  let title="", introduction="";
  for (const token of marked.lexer(body)) {
    if (token.type==="heading" && token.depth===2) {
      title=token.text.replace(/^推演 · /u,"");
      introduction="";
    }
    if (token.type==="paragraph") introduction=token.text.replaceAll("`","");
    if (token.type!=="table") continue;
    const candidate = token as Tokens.Table;
    const headers=candidate.header.map(plain);
    if (headers[0]!=="路线" || headers[3]!=="依次判定" || headers.length!==9) continue;
    const delivery=headers[1]==="投递情境";
    if (!delivery && headers[1]!=="推演情境") continue;
    const items: RouteCase[]=candidate.rows.map(row=>{
      const [id,name,input,path,...values]=row.map(plain);
      const labels:Record<string,string>={};
      const steps=path.split(/\s+/u).map(part=>{
        const [key,label]=part.split("·",2);
        if (label) labels[key]=label;
        return key;
      });
      return {id,name,input,steps,labels,fields:values.slice(0,4),result:values[4]};
    });
    return {title, introduction, items, fields:delivery
      ? ["outcome.disposition","outcome.evidenceKind","target.phase","outcome.claimHandling"]
      : headers.slice(4,8)};
  }
  return {title:"",introduction:"",items:[],fields:[]};
}

export const readRoutes = (body:string) => readFlow(body).items;

export function flowEntries(flow:FlowGuide,body:string) {
  const {fields,items}=readFlow(body);
  return items.map(item=>({
    id:flow.key+"/"+item.id, group:"flows", title:flow.label+" · "+item.name,
    flowUrl:flowBase(flow.key)+"/"+item.id, steps:item.steps,
    context:item.fields[0]+"　"+item.input,
    searchText:[flow.label,flow.tool,item.name,item.input,item.result,...fields,...item.fields,
      ...item.steps,...Object.values(item.labels)].join(" ").toLocaleLowerCase("zh-CN"),
  }));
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
  const [id,step] = route.split("/").slice(route.startsWith("#/flows/") ? 3 : 2);
  const params = new URLSearchParams(query);
  const active = samples.find(item=>item.id===id) ?? samples[0];
  const peers = samples.filter(item=>item!==active);
  return {
    active, step:active?.steps.includes(step) ? step : active?.steps.at(-1),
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
