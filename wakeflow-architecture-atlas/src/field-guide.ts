import {icon} from "./atlas-visuals";
import {fileRoute,relationsFor} from "./evidence-view";
import {filterTools, readContracts, readRoutes, paneIndex, schemaGroups, toolPanes, tracePanes, traceState, type Entry, type RouteCase, type SchemaBranch} from "./guide-data";
import excerpts from "../plans/review-2026-12-13-reading/excerpts.json";
import "./field-guide.css";

interface Snapshot {file: string; symbol: string; start: number; lines: string[]}
interface Page {id:string; body:string; frontmatter:{baselineCommit?:string; sourceFingerprint?:string}}
interface Options {
  page:Page;
  copy:()=>void;
  resolve:(path:string)=>string|null;
}

const snippets:Record<string,Snapshot> = excerpts.slices;
const fingerprints:Record<string,string> = excerpts.fingerprints;
function matchesPage(page:Page) {
  return page.frontmatter.baselineCommit===excerpts.baseline &&
    !!page.frontmatter.sourceFingerprint && page.frontmatter.sourceFingerprint===fingerprints[page.id];
}
const reference = (id:string, key = "") => "#/doc/" + id + (key ? "?anchor="+encodeURIComponent(key) : "");
const el = <T extends keyof HTMLElementTagNameMap>(kind:T, content:string, css="") => {
  const node = document.createElement(kind);
  node.textContent = content;
  if (css) node.className = css;
  return node;
};
function anchor(href:string, label:string, css="") {
  const a = el("a",label,css);
  a.href = href;
  return a;
}
function action(label:string,fn:()=>void,css="") {
  const button = el("button",label,css);
  button.type = "button";
  button.onclick = fn;
  return button;
}
function selectButton(button:HTMLButtonElement,active:boolean) {
  button.setAttribute("aria-pressed",String(active));
}
function heading(pretitle:string,title:string,options:Options) {
  const head = el("header","","guide-heading");
  const text = el("div","");
  text.append(el("small",pretitle),el("h1",title));
  const copy = action("复制链接",options.copy,"guide-copy");
  copy.insertAdjacentHTML("afterbegin",icon("link",15));
  head.append(text,copy);
  return head;
}

// Local, deliberately short source extracts. No file path from the URL is read.
function excerpt(sample:Snapshot): HTMLElement {
  const region = el("section","","quoted-source");
  const label = el("div","","quote-file");
  const last = sample.start+sample.lines.length-1;
  label.append(el("span",sample.file + " · " + sample.symbol),el("small","L" + sample.start + (last > sample.start ? "–"+last : "")));
  const pre = el("pre","");
  pre.tabIndex = 0;
  pre.setAttribute("aria-label",sample.symbol + " 源码");
  for (const [i,line] of sample.lines.entries()) {
    const code = el("code","");
    code.dataset.line = String(i+sample.start);
    for (const part of line.split(/("(?:[^"\\]|\\.)*"|\/\/.*|\b(?:export|const|if|else|return|throw|async|function|await|true|false|null)\b)/gu)) {
      if (!part) continue;
      if (/^"/u.test(part)) code.append(el("span",part,"literal"));
      else if (part.startsWith("//")) code.append(el("span",part,"comment"));
      else if (/^(?:export|const|if|else|return|throw|async|function|await|true|false|null)$/u.test(part)) code.append(el("span",part,"keyword"));
      else code.append(part);
    }
    pre.append(code);
  }
  region.append(label,pre);
  return region;
}

function sourceTabs(choices: [string, Snapshot][],page:Page,initial:number,changed:(value:number)=>void) {
  const frame = el("section","","quote-tabs");
  if (!matchesPage(page)) {
    frame.textContent="选段基线与本页不符，请按正文符号查证。";
    return frame;
  }
  const controls = el("div","","quote-actions");
  const surface = el("div","");
  function switchTo(index:number) {
    const sample = choices[index][1];
    controls.querySelectorAll("button").forEach((b,i)=>selectButton(b,i===index));
    surface.replaceChildren(sample ? excerpt(sample) : el("p","此步未附源码选段，请打开原图核对。"));
    changed(index);
  }
  choices.forEach(([name],i)=>controls.append(action(name,()=>switchTo(i))));
  controls.append(el("small","基线 " + excerpts.baseline));
  frame.append(controls,surface);
  switchTo(initial);
  return frame;
}

export function mountTrace(article:HTMLElement, options:Options) {
  const {page}=options;
  const samples=readRoutes(page.body);
  const edges=relationsFor(page);
  const {active:initial,step,comparison:peer,pane} = traceState(samples,location.hash);
  if (!initial) { article.replaceChildren(anchor(reference(page.id),"阅读投递判定原文")); return; }
  const root=el("div","","field-guide delivery-guide");
  root.append(heading("投递推演　/　Alpha 的实现任务","怎样确认任务已经送达？",options));
  const intro=el("p","固定同一份实现任务、原绑定和有效声明。选择一次发送的观察结果，查看首次记录时走到哪一步。","guide-intro");
  const choices=el("nav","","scenario-tabs");
  choices.setAttribute("aria-label","选择投递情境");
  const strip=el("section","","trace-strip");
  const summary=el("div","","trace-summary");
  summary.setAttribute("aria-live","polite");
  const path=el("div","","trace-path");
  const current=el("div","","trace-note");
  const columns=el("div","","trace-columns");
  const state=el("section","","result-board");
  const code=el("section","","trace-proof");
  columns.append(state,code);
  strip.append(summary,path,current);
  const foot=el("footer","仅按源码和测试断言对照，未发送真实消息。");
  foot.append(anchor(reference(page.id),"完整判定图 ↗"),anchor("#/tools/wakeflow_record_delivery_outcome","查看工具合同 ↗"));
  root.append(intro,choices,strip,columns,foot);
  article.replaceChildren(root);

  let comparison = peer ?? initial;
  let proof=pane;
  let previous=initial;
  function show(item:RouteCase,relation?:string,focus=false) {
    const ids = item.steps.filter(key=>edges.has(key));
    const active = relation && ids.includes(relation) ? relation : ids.at(-1);
    if (!active) {strip.replaceChildren(anchor(reference(page.id),"阅读判定原文"));return;}
    const edge=edges.get(active)!;
    if (comparison===item && previous!==item) comparison=previous;
    previous=item;
    if (focus) proof=0;
    const remember = () => {
      const query=new URLSearchParams({against:comparison.id,proof:tracePanes[proof]});
      history.replaceState(history.state,"","#/delivery/"+item.id+"/"+active+"?"+query);
    };
    choices.querySelectorAll("button").forEach((button,i)=>selectButton(button,samples[i]===item));
    summary.replaceChildren(el("strong",item.name),el("span",item.input));
    path.replaceChildren();
    for (const [i,key] of ids.entries()) {
      const data=edges.get(key)!;
      const button=action("",()=>show(item,key,true),"trace-step");
      button.append(el("small",String(i+1).padStart(2,"0") + " · " + data.from.name),el("strong",data.label));
      selectButton(button,key===active);
      button.onkeydown=event=>{
        const next = event.key==="ArrowRight"?ids[i+1]:event.key==="ArrowLeft"?ids[i-1]:undefined;
        if (next) {event.preventDefault();show(item,next,true);}
      };
      path.append(button);
      path.insertAdjacentHTML("beforeend",icon("arrow",19));
    }
    const last=edges.get(ids.at(-1)!)!;
    const terminal=el("div","","trace-end");
    terminal.append(el("small","本次结局"),el("strong",item.fields[0]));
    terminal.dataset.result=item.fields[0];
    path.append(terminal);
    if (focus) path.querySelector<HTMLButtonElement>("[aria-pressed=true]")?.focus({preventScroll:true});
    const details=anchor(reference(page.id,"graph-"+edge.id),edge.id+" · 原图 ↗");
    current.replaceChildren(el("span",edge.basis.replaceAll("`","")),details);
    const ref=anchor(reference(page.id,last.id),"核对依据 ↗");
    const label=el("div","","trace-label");
    label.append(el("strong","判定与回读"),ref);
    const pick=document.createElement("select");
    pick.setAttribute("aria-label","与另一种投递情境比较");
    const peers=samples.filter(s=>s!==item);
    if (comparison===item) comparison=peers[0]??item;
    for (const p of peers) pick.add(new Option(p.name,p.id,false,p===comparison));
    const compare=el("label","对照","compare-pick");
    compare.append(pick);
    const cells=el("div","","compare-cells");
    function values() {
      cells.replaceChildren();
      const titles=el("div","","compare-header");
      titles.append(el("span","回读字段"),el("span",comparison.name),el("span",item.name));
      cells.append(titles);
      ["outcome.disposition","outcome.evidenceKind","target.phase","outcome.claimHandling"].forEach((field,i)=>{
        const row=el("div","");
        row.className=item.fields[i]===comparison.fields[i]?"same-value":"changed-value";
        row.append(el("span",field),el("code",comparison.fields[i]),el("code",item.fields[i]));
        cells.append(row);
      });
    }
    pick.onchange=()=>{comparison=peers[pick.selectedIndex];values();remember();};
    values();
    state.replaceChildren(label,el("p",item.result),compare,cells);
    if (item.id==="incomplete" || comparison.id==="incomplete") {
      state.append(el("small","“未写入”一列显示查询失败后的原状态，没有成功回执。","quote-caption"));
    }
    code.replaceChildren(sourceTabs([
      ["本步源码",snippets[edge.id]],["情境断言",snippets[item.id]],
      ["声明处理",snippets.claims],["返回字段",snippets.response],
    ],page,proof,index=>{proof=index;remember();}));
    code.append(el("small","源码随所选步骤切换。断言对应整个情境，声明处理和返回字段仅适用于结局已提交的路径。","quote-caption"));
  }
  for (const item of samples) choices.append(action(item.name,()=>show(item)));
  show(initial,step);
}

type ToolSnapshot=(typeof excerpts.tools)[keyof typeof excerpts.tools];

function schemaView(data:ToolSnapshot["schemas"][number],operation:string) {
  const region=el("div","","schema-view");
  region.append(el("code",data.file));
  const {selected,others}=schemaGroups(data.variants,operation);
  const rowFor=(group:SchemaBranch)=>{
    const row=el("div","");
    row.append(el("strong",(group.name || "顶层对象")+" · L"+group.line));
    const keys=el("div","");
    for (const key of group.keys) keys.append(el("code",key));
    row.append(keys);
    return row;
  };
  if (selected.length) {
    region.append(el("small","与 "+operation+" 匹配的分支","schema-match"),...selected.map(rowFor));
    if (others.length) {
      const extra=el("details","");
      extra.append(el("summary","其余 "+others.length+" 个分支"),...others.map(rowFor));
      region.append(extra);
    }
  } else {
    region.append(...others.map(rowFor));
  }
  return region;
}

export function mountToolGuide(article:HTMLElement,options:Options) {
  const {page}=options;
  const {roles,entries}=readContracts(page.body);
  const fields = new Map(Object.entries(excerpts.tools).map(([id,record])=>[
    id, record.schemas.flatMap(schema=>schema.variants.flatMap(v=>v.keys)).join(" "),
  ]));
  const [requested,query=""]=location.hash.slice("#/tools/".length).split("?");
  const params = new URLSearchParams(query);
  let role = roles.find(x=>x.name===params.get("role"))??roles[0];
  if(!role || !entries.length) { article.replaceChildren(anchor(reference(page.id),"阅读合同表"));return; }
  let current=entries.find(entry=>entry.id===requested)??entries[0];
  let selected=params.get("op") ?? "";
  let pane=paneIndex(toolPanes,params.get("proof"));
  const root=el("div","","field-guide tool-guide");
  const roleBar=el("nav","","scenario-tabs");
  roleBar.setAttribute("aria-label","按窗口角色选择工具目录");
  const hint=anchor("#/doc/09-public-mcp-host-seams/runtime-call-flow?anchor=E-0903-03","如何判断调用权限 ↗");
  const shell=el("div","","tool-split");
  const left=el("div","","tool-picker");
  const queryBox=el("label","","tool-query");
  queryBox.innerHTML=icon("search",16);
  const search=document.createElement("input");
  search.type="search";
  // Free-text queries stay in the tab's history state, outside copied URLs.
  if (typeof history.state?.toolQuery === "string") search.value=history.state.toolQuery;
  search.placeholder="工具名、用途、字段";
  search.setAttribute("aria-label","搜索 MCP 工具");
  queryBox.append(search);
  const list=el("div","","tool-list");
  const mobile=document.createElement("select");
  mobile.setAttribute("aria-label","选择工具");
  const detail=el("section","","tool-inspect");
  left.append(queryBox,mobile,list);
  shell.append(left,detail);
  root.append(heading("MCP　/　"+entries.length+" 个工具 · "+entries.reduce((n,e)=>n+e.branches.length,0)+" 个操作与视角","这个窗口能用哪些工具？",options),
    el("p","按启动时识别的角色查目录。未能确定唯一角色时列出全部工具。每次调用仍单独校验权限和请求。","guide-intro"),roleBar,shell);
  article.replaceChildren(root);

  function show(item:Entry|null,op="") {
    detail.replaceChildren();
    list.querySelectorAll("button").forEach(b=>selectButton(b,b.dataset.tool===item?.id));
    if (!item) {
      history.replaceState({toolQuery:search.value},"","#/tools/"+current.id+"?"+new URLSearchParams({role:role.name}));
      detail.append(el("p","这个角色的目录中没有匹配项。试试其他关键词，或切换窗口角色。"));
      return;
    }
    current=item;
    const view=item.branches.find(b=>b.name===op)??item.branches[0];
    selected=view.name;
    mobile.value=item.id;
    const state = new URLSearchParams({role:role.name,op:view.name});
    const remember = () => {
      state.set("proof",toolPanes[pane]);
      history.replaceState({toolQuery:search.value},"","#/tools/"+item.id+"?"+state);
    };
    remember();
    const title=el("header","","tool-head");
    title.append(el("strong",item.name),el("code",item.shape),el("span",item.id));
    const tabs=el("div","","tool-ops");
    tabs.setAttribute("role","group");
    tabs.setAttribute("aria-label","操作与阅读视角");
    for (const branch of item.branches) {
      const button=action(branch.name,()=>{
        show(item,branch.name);
        detail.querySelector<HTMLButtonElement>(".tool-ops [aria-pressed=true]")?.focus({preventScroll:true});
      });
      selectButton(button,view===branch);
      tabs.append(button);
    }
    const info=el("div","","tool-facts");
    info.setAttribute("aria-live","polite");
    for (const [key,value] of [["核对输入",view.input],["读取结果",view.outcome]]) {
      info.append(el("strong",key),el("span",value));
    }
    const nav=el("nav","","guide-links");
    const [file,target]=view.reference.split("#");
    const doc=options.resolve(file), topic=options.resolve(item.topic);
    if(doc&&target)nav.append(anchor(reference(doc,target),target.startsWith("E-")?"查证 "+target+" ↗":"核对阻塞条件 ↗"));
    if(topic)nav.append(anchor(reference(topic),"专题解读 ↗"));
    if (item.id==="wakeflow_record_delivery_outcome") nav.append(anchor("#/delivery","投递推演 ↗"));
    nav.append(anchor(fileRoute(item.contract.split("#")[0]),"文件上下游 ↗"));
    detail.append(title,tabs,info,nav);
    const record:ToolSnapshot | undefined = excerpts.tools[item.id as keyof typeof excerpts.tools];
    if (!record || !matchesPage(page)) {
      detail.append(anchor(reference(page.id),"查看原始合同表"));
      return;
    }
    const compare=el("div","","tool-contract");
    const schemaTabs=el("div","","quote-actions");
    const panel=el("div","");
    const display = (index:number) => {
      pane=index;
      remember();
      schemaTabs.querySelectorAll("button").forEach((b,i)=>selectButton(b,i===index));
      if (index < 2) panel.replaceChildren(schemaView(record.schemas[index],view.name),
        el("small","列出分支的 required 成员，不含条件约束。仅按 Schema 明示的操作值匹配，其余视角展示完整分支列表。","quote-caption"));
      else if(index===2) panel.replaceChildren(excerpt(record.site),excerpt(record.definition),excerpt(record.binding));
      else if(index===3) panel.replaceChildren(excerpt(snippets.roles),excerpt(snippets.access));
      else panel.replaceChildren(el("small","这两处断言分别验证目录结构和角色限制，业务结果另见上方关系证据。","quote-caption"),excerpt(snippets.pairs),excerpt(snippets.roleTest));
    };
    ["请求合同","结果合同","登记位置","角色检查","测试断言"].forEach((name,i)=>schemaTabs.append(action(name,()=>display(i))));
    schemaTabs.append(el("small",excerpts.baseline));
    compare.append(schemaTabs,panel);
    detail.append(compare);
    display(pane);
    detail.append(anchor(reference(page.id,"公共目录合同和读者"),"对照完整登记表 ↗","table-entry"));
  }

  function narrow() {
    const choices=filterTools(entries,role.tools,search.value,fields);
    list.replaceChildren();
    mobile.replaceChildren();
    mobile.disabled=!choices.length;
    for(const item of choices) {
      const button=action("",()=>show(item));
      button.dataset.tool=item.id;
      button.append(el("strong",item.name),el("small",item.id));
      list.append(button);
      mobile.add(new Option(item.name,item.id));
    }
    if(!choices.length) list.append(el("small","没有匹配的工具"));
    const match=choices.includes(current)?current:choices[0];
    show(match??null,match===current?selected:"");
    const focus=list.querySelector<HTMLButtonElement>("[aria-pressed=true]");
    if (focus) list.scrollTop=Math.max(0,focus.offsetTop-list.clientHeight/2);
    roleBar.querySelectorAll("button").forEach((button,i)=>selectButton(button,roles[i]===role));
  }
  for (const option of roles) {
    const button=action(option.name+"窗口",()=>{role=option;search.value="";narrow();});
    button.append(el("small",String(option.tools?.size??entries.length)));
    roleBar.append(button);
  }
  roleBar.append(hint);
  search.oninput=narrow;
  mobile.onchange=()=>show(entries.find(item=>item.id===mobile.value)??null);
  narrow();
}
