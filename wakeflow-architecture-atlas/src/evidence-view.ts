import DOMPurify from "dompurify";
import {marked} from "marked";
import {icon} from "./atlas-visuals";
import {flowBase,readFlow,type FlowGuide} from "./guide-data";
import {readRelations, type Relation, type ReadingCase} from "./reader-state";

const cache = new Map<string, Map<string,Relation>>();

export function relationsFor(page: {id: string; body: string}) {
  let index = cache.get(page.id);
  if (!index) {
    index = readRelations(page.body);
    cache.set(page.id, index);
  }
  return index;
}

export function fileRoute(path: string): string {
  return "#/doc/02-file-review-index?anchor=" + encodeURIComponent("file:" + path);
}

export function linkModuleCodes(container: Element): void {
  for (const code of container.querySelectorAll("code")) {
    const text = code.textContent.trim();
    const [path] = text.split("#");
    if (code.closest("a") || !/^(src|tooling)\/[\w./-]+\.ts$/u.test(path)) continue;
    const link = document.createElement("a");
    link.className = "module-link";
    link.href = fileRoute(path);
    link.title = "查看此文件的上下游与相关专题";
    code.replaceWith(link);
    link.append(code);
  }
}

function inline(value: string): string {
  return DOMPurify.sanitize(marked.parseInline(value, {async: false}), {
    ALLOWED_TAGS:["code","strong","em","br"], ALLOWED_ATTR:[],
  });
}

// The two ends, the explanation and the test come from the same adjacent tables.
export function relationCard(edge: Relation, page: string): HTMLElement {
  const card = document.createElement("section");
  card.className = "relation-card";
  card.dataset.edge = edge.id;
  card.tabIndex = -1;
  card.setAttribute("aria-label","关系依据 " + edge.id);
  card.innerHTML = `
    <header><span></span><strong></strong><small></small></header>
    <div class="endpoints"><div></div>${icon("arrow",20)}<div></div></div>
    <div class="edge-explanation"></div>
    <div class="edge-test">${icon("test",16)}<div></div></div>
    <footer><a class="to-graph">${icon("tree",16)}在图中查看</a><a class="to-row">对照证据表 ${icon("right",15)}</a></footer>`;
  card.querySelector("header span")!.textContent = edge.id;
  card.querySelector("header strong")!.textContent = edge.label;
  card.querySelector("header small")!.textContent = edge.coverage;
  card.querySelector("header small")!.classList.toggle("direct",edge.coverage === "直接锚点");
  card.querySelectorAll<HTMLElement>(".endpoints > div").forEach((box,index) => {
    const node = index === 0 ? edge.from : edge.to;
    const title = document.createElement("strong");
    title.textContent = node.name;
    title.title = node.effect;
    // A sequence participant can handle several operations. Its representative
    // symbol is not necessarily the implementation of this particular message.
    if (edge.sequence) {
      const role = document.createElement("small");
      role.textContent = index === 0 ? "发起方" : "接收方";
      box.append(role,title);
      return;
    }
    const [path,symbol] = node.ref.split("#");
    const file = /^(src|tooling)\/[\w./-]+\.ts$/u.test(path) ? document.createElement("a") : document.createElement("span");
    if (file instanceof HTMLAnchorElement) {
      file.href = fileRoute(path);
      file.setAttribute("aria-label","查看文件 " + path);
    }
    file.title = path;
    file.textContent = path;
    box.append(title,file);
    if (symbol) {
      const name = document.createElement("code");
      name.textContent = symbol;
      box.append(name);
    }
  });
  card.querySelector(".edge-explanation")!.innerHTML = inline(edge.basis);
  linkModuleCodes(card.querySelector(".edge-explanation")!);
  card.querySelector(".edge-test div")!.innerHTML = inline(edge.test);
  const route = "#/doc/" + page + "?anchor=";
  card.querySelector<HTMLAnchorElement>(".to-graph")!.href = route + "graph-" + edge.id;
  card.querySelector<HTMLAnchorElement>(".to-row")!.href = route + "row-" + edge.id;
  return card;
}

export const caseRoute = (item: Pick<ReadingCase,"id"|"anchor">) =>
  "#/cases/" + item.id + "/" + encodeURIComponent(item.anchor);

interface CaseViewOptions {
  items: readonly ReadingCase[];
  simulations: readonly FlowGuide[];
  selected: string;
  resolve: (id: string, href: string) => {id: string; body: string} | undefined;
  search: () => void;
  copy: () => void;
}

// Same Markdown as the inline comparison. Keep the selected condition in the
// address so Back from another article and a fresh tab restore the same case.
export function mountCaseView(article: HTMLElement, options: CaseViewOptions) {
  const {items,resolve} = options;
  const groups = new Map<string,ReadingCase[]>();
  for (const item of items) {
    if (!groups.has(item.topicKey)) groups.set(item.topicKey,[]);
    groups.get(item.topicKey)!.push(item);
  }
  article.innerHTML = `
    <section class="case-desk">
      <div class="desk-heading">
        <div><h1>情境对照</h1><p>${groups.size} 个问题 · ${items.length} 种情境</p></div>
        <button type="button">${icon("search",17)}搜索情境</button>
      </div>
      <div class="desk-layout">
        <nav aria-label="选择问题"></nav>
        <select aria-label="选择问题"></select>
        <section class="desk-main">
          <h2></h2>
          <div class="desk-choices" role="group" aria-label="选择情境"></div>
          <div class="desk-outcome" aria-live="polite"></div>
          <div class="desk-evidence"></div>
        </section>
      </div>
    </section>`;
  const root = article.querySelector<HTMLElement>(".case-desk")!;
  root.querySelector("button")!.onclick = options.search;
  const nav = root.querySelector("nav")!;
  const select = root.querySelector("select")!;
  const choices = root.querySelector<HTMLElement>(".desk-choices")!;
  const outcomes = root.querySelector<HTMLElement>(".desk-outcome")!;
  const evidence = root.querySelector<HTMLElement>(".desk-evidence")!;
  const questions = [...groups.values()];
  function show(item: ReadingCase, remember = true) {
    const group = groups.get(item.topicKey)!;
    if (remember) history.replaceState(history.state, "", caseRoute(item));
    select.selectedIndex = questions.indexOf(group);
    nav.querySelectorAll("button").forEach((button,i) => {
      button.setAttribute("aria-pressed",String(i === select.selectedIndex));
    });
    root.querySelector("h2")!.textContent = item.context;
    if (choices.dataset.topic !== item.topicKey) {
      choices.dataset.topic = item.topicKey;
      choices.replaceChildren(...group.map(entry => {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = entry.title;
        button.onclick = () => show(entry);
        return button;
      }));
    }
    choices.querySelectorAll("button").forEach((button,i) => {
      button.setAttribute("aria-pressed",String(group[i] === item));
    });
    outcomes.innerHTML = `
      <div><small>已知事实</small>${inline(item.fact)}</div>
      <div><small>可以确定什么</small>${inline(item.conclusion)}</div>
      <footer><a>阅读原文 ${icon("northeast",14)}</a><button type="button">${icon("link",14)}复制情境链接</button></footer>`;
    outcomes.querySelector("a")!.href = "#/doc/" + item.id + "?anchor=" + encodeURIComponent(item.anchor);
    const route = item.links.find(link=>link.href.includes("#E-LAND-"))?.href.split("#")[1];
    if (route) {
      const trace = document.createElement("a");
      const paths: Record<string,string> = {"E-LAND-05":"codex","E-LAND-03":"failed","E-LAND-01":"identity"};
      trace.href = "#/delivery/" + (paths[route] ?? "claude") + "/" + route;
      trace.textContent = "投递推演 ↗";
      outcomes.querySelector("a")!.after(trace);
    } else {
      // One edge can be shared by several outcomes. Offer the actual choices
      // instead of silently selecting one by the phrasing of a case title.
      const [file,key] = item.links[0]?.href.split("#") ?? [];
      const page = file && key && resolve(item.id,file);
      const flow = page && options.simulations.find(entry=>entry.pageId===page.id);
      if (page && flow) {
        const related=readFlow(page.body).items.filter(scene=>scene.steps.includes(key));
        if (related.length) {
          const links=document.createElement("nav");
          links.className="case-flows";
          links.textContent="相关推演";
          for (const scene of related) {
            const link=document.createElement("a");
            link.href=flowBase(flow.key)+"/"+scene.id+"/"+key;
            link.textContent=scene.name+" ↗";
            links.append(link);
          }
          outcomes.querySelector("footer")!.before(links);
        }
      }
    }
    outcomes.querySelector("button")!.onclick = () => {
      history.replaceState(history.state, "", caseRoute(item));
      options.copy();
    };
    evidence.replaceChildren();
    // Links can be complementary (e.g. two host transports). Keep their own labels.
    for (const link of item.links) {
      const [path,anchor] = link.href.split("#");
      const page = resolve(item.id,path);
      if (!page) continue;
      const edge = anchor && relationsFor(page).get(anchor);
      if (edge) {
        const caption = document.createElement("div");
        caption.className = "desk-caption";
        caption.textContent = link.label;
        evidence.append(caption,relationCard(edge,page.id));
      } else {
        const other = document.createElement("a");
        other.href = "#/doc/" + page.id + (anchor ? "?anchor=" + encodeURIComponent(anchor) : "");
        other.textContent = link.label + " ↗";
        evidence.append(other);
      }
    }
  }
  questions.forEach(([first,...others],i) => {
    const button = document.createElement("button");
    button.type = "button";
    const number = String(i+1).padStart(2,"0");
    button.innerHTML = "<span>" + number + "</span><strong></strong><small>" + (others.length+1) + "</small>";
    button.querySelector("strong")!.textContent = first.context;
    button.onclick = () => show(first);
    nav.append(button);
    select.add(new Option(number + "  " + first.context,String(i)));
  });
  select.onchange = () => show(questions[select.selectedIndex][0]);
  const current = items.find(item => caseRoute(item) === options.selected) ?? items[0];
  if (current) show(current,false);
}
