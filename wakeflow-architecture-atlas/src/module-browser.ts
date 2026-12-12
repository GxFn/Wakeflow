import graph from "../plans/review-2026-12-12-1.4.12/import-graph.json";
import {icon} from "./atlas-visuals";
import {fileRoute, relationsFor} from "./evidence-view";
import {rankedMatches, type SearchEntry} from "./reader-state";

interface Mention {
  readonly page: string;
  readonly title: string;
  readonly id: string;
  readonly label: string;
  readonly symbol: string;
}

interface ModuleEntry extends SearchEntry {
  readonly parents: string[];
  readonly imports: readonly string[];
  readonly mentions: Mention[];
}

interface DocumentSource {
  readonly id: string;
  readonly title: string;
  readonly body: string;
}

// Only this view loads the full SWC adjacency snapshot. Mentions are a separate
// index of reviewed symbols. An occurrence in a diagram does not add an import.
function moduleIndex(documents: readonly DocumentSource[]) {
  const index = new Map<string,ModuleEntry>();
  for (const [path,imports] of Object.entries(graph.entries)) {
    const title = path.split("/").at(-1)!;
    index.set(path,{id:path,title,group:"modules",searchText:path.toLowerCase(),parents:[],imports,mentions:[]});
  }
  for (const entry of index.values()) {
    for (const child of entry.imports) index.get(child)?.parents.push(entry.id);
  }
  for (const doc of documents) {
    if (!doc.body.includes("起点 → 终点")) continue;
    for (const edge of relationsFor(doc).values()) {
      // Participants in a sequence diagram represent roles. Use the explicit
      // per-message references there, not the representative file of a role.
      const references = edge.sequence ? [] : [edge.from.ref,edge.to.ref];
      for (const m of edge.basis.matchAll(/`((?:src|tooling)\/[\w./-]+\.ts#[\w$]+)`/gu)) references.push(m[1]);
      for (const ref of new Set(references)) {
        const [path,symbol] = ref.split("#");
        const entry = index.get(path);
        if (entry) entry.mentions.push({page:doc.id,title:doc.title,id:edge.id,label:edge.label,symbol:symbol ?? ""});
      }
    }
  }
  for (const entry of index.values()) {
    const keywords = entry.mentions.map(m => m.id + " " + m.symbol);
    index.set(entry.id,{...entry,searchText:entry.searchText + " " + keywords.join(" ").toLowerCase()});
  }
  return index;
}

let cachedIndex: Map<string, ModuleEntry> | undefined;

function pathLink(path: string) {
  const link = document.createElement("a");
  link.href = fileRoute(path);
  const split = path.lastIndexOf("/");
  const name = document.createElement("strong");
  const folder = document.createElement("small");
  name.textContent = path.slice(split+1);
  folder.textContent = path.slice(0,split);
  link.append(name,folder);
  return link;
}

function neighbors(title: string, paths: readonly string[]) {
  const side = document.createElement("section");
  const label = document.createElement("strong");
  label.textContent = title;
  const count = document.createElement("span");
  count.textContent = String(paths.length);
  label.append(count);
  side.append(label);
  if (!paths.length) side.append("索引内没有直接引用");
  const list = document.createElement("div");
  list.className = "module-list";
  list.append(...paths.map(pathLink));
  side.append(list);
  return side;
}

export function mountModuleBrowser(article: HTMLElement, documents: readonly DocumentSource[]) {
  const index = cachedIndex ??= moduleIndex(documents);
  const entries = [...index.values()];
  const panel = document.createElement("section");
  panel.className = "module-browser";
  panel.setAttribute("aria-label","探索静态依赖");
  panel.innerHTML = `
    <header>${icon("tree",17)}<strong>探索静态依赖</strong><small></small></header>
    <label>${icon("search",18)}<input type="search" aria-label="查找模块" placeholder="文件名、路径、图中符号或关系编号" autocomplete="off"></label>
    <div class="module-results" hidden></div>
    <div class="module-current"></div>
    <footer>只统计内部 TS 静态引用，包含类型和再导出。选择相邻文件可继续追查，浏览器后退可回到上一层。</footer>`;
  const count = entries.reduce((total,item) => total + item.imports.length,0);
  panel.querySelector("header small")!.textContent = entries.length + " 个模块 · " + count.toLocaleString("zh-CN") + " 条引用";
  const input = panel.querySelector("input")!;
  const found = panel.querySelector<HTMLElement>(".module-results")!;
  const current = panel.querySelector<HTMLElement>(".module-current")!;
  article.querySelector("h1")!.after(panel);

  function filter() {
    const query = input.value.trim();
    found.hidden = !query;
    current.hidden = !!query;
    found.replaceChildren();
    if (!query) return;
    const matches = rankedMatches(entries,query);
    const status = document.createElement("span");
    status.setAttribute("role","status");
    status.textContent = matches.length ? matches.length + " 个模块 · 回车打开第一项" : "没有匹配的 TS 模块。可尝试较短的文件名，或查看下方库存。";
    found.append(status);
    const list = document.createElement("div");
    list.className = "module-list";
    for (const item of matches) {
      const link = pathLink(item.id);
      const alias = item.mentions.find(m => [m.id,m.symbol].some(s => s.toLowerCase().includes(query.toLowerCase())));
      if (alias) link.querySelector("small")!.append(" · " + alias.symbol + " " + alias.id);
      list.append(link);
    }
    found.append(list);
  }
  input.oninput = filter;
  input.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === "Enter") found.querySelector("a")?.click();
    if (event.key === "Escape") { input.value = ""; filter(); }
  };
  panel.addEventListener("click",event => {
    const link = event.target instanceof Element && event.target.closest("a");
    if (link && link.hash === location.hash) { input.value = ""; filter(); }
  });

  function select(path?: string) {
    input.value = "";
    filter();
    current.replaceChildren();
    if (!path) {
      const starter = document.createElement("div");
      starter.className = "module-starters";
      starter.append("从入口开始");
      for (const entry of entries.filter(item => item.id.startsWith("src/entrypoints/") && item.mentions.length).slice(0,4)) {
        const link = document.createElement("a");
        link.href = fileRoute(entry.id);
        link.textContent = entry.title;
        starter.append(link);
      }
      current.append(starter);
      return;
    }
    const file = index.get(path);
    if (!file) {
      current.textContent = "此路径不在当前 TS 静态索引中。";
      return;
    }
    const heading = document.createElement("div");
    heading.className = "module-focus";
    const title = document.createElement("strong");
    title.textContent = file.title;
    const label = document.createElement("span");
    label.textContent = file.id;
    heading.append(title,label);
    const groups = document.createElement("div");
    groups.className = "module-neighbors";
    groups.append(neighbors("上游 · 谁引用它",file.parents),neighbors("下游 · 它引用谁",file.imports));
    current.append(heading,groups);
    const references = document.createElement("div");
    references.className = "module-mentions";
    const summary = document.createElement("strong");
    summary.textContent = file.mentions.length ? "沿图中证据继续查" : "本文件没有单独标注的关系锚点";
    references.append(summary);
    for (const ref of file.mentions) {
      const link = document.createElement("a");
      link.href = "#/doc/" + ref.page + "?anchor=" + ref.id;
      const code = document.createElement("code");
      code.textContent = ref.id;
      link.append(code, ref.symbol + " · " + ref.label + " · " + ref.title);
      references.append(link);
    }
    current.append(references);
  }
  select();
  return (path:string) => {
    select(path);
    panel.scrollIntoView({block:"start",behavior:"instant"});
  };
}
