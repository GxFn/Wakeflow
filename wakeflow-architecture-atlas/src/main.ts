import DOMPurify from "dompurify";
import {marked} from "marked";
import mermaid from "mermaid";
import {parse as parseYaml} from "yaml";

import type {DependencyExplorerHandle} from "./dependency-explorer";
import "./styles.css";
import {presentComparisons} from "./reading-examples";
import {contractNames, flowBase, flowEntries, flowIndex} from "./guide-data";
import {caseRoute, linkModuleCodes, mountCaseView, relationCard, relationsFor} from "./evidence-view";
import "./exploration.css";
import {icon, layerIllustration, topicIcons, type IconName} from "./atlas-visuals";
import {directoryTopics, topicSections, rankedMatches, bookmarkIds, guideSteps, containsEdge, readingFrame, readingCases, type ReadingCase} from "./reader-state";
import {statusLabel, statusClass, fileNodePaths, reviewPresentation, GROUP_LABELS, type TruthKind} from "./document-state";

interface FlowFrontmatter {
  readonly diagramId?: string;
  readonly viewType?: string;
  readonly truthKind?: TruthKind;
  readonly reviewDepth?: string;
  readonly verifiedAt?: string;
  readonly snapshotObservedAt?: string;
  readonly baselineCommit?: string;
  readonly sourceFingerprint?: string;
  readonly audience?: readonly string[];
  readonly reviewSnapshot?: string;
}

interface FlowDocument {
  readonly id: string;
  readonly relativePath: string;
  readonly title: string;
  readonly body: string;
  readonly frontmatter: FlowFrontmatter;
  readonly group: string;
  readonly searchText: string;
}

interface ParsedDocument {
  readonly body: string;
  readonly frontmatter: FlowFrontmatter;
}

interface DiagramTransform {
  scale: number;
  x: number;
  y: number;
}

interface DragState {
  readonly pointerId: number;
  readonly startClientX: number;
  readonly startClientY: number;
  readonly startX: number;
  readonly startY: number;
}

interface DiagramEvidenceBinding {
  readonly element: Element;
  readonly textNode: Text;
  readonly fullText: string;
  readonly compactText: string;
  readonly token: string;
}

type DiagramFitMode = "read" | "all" | "actual";

interface DiagramShell {
  readonly root: HTMLElement;
  readonly canvas: HTMLElement;
  readonly controls: HTMLElement;
  readonly evidenceCount: number;
  readonly signal: AbortSignal;
  readonly focusElement: (node: SVGElement) => void;
  readonly fit: (mode: DiagramFitMode) => void;
  readonly destroy: () => void;
}

const rawModules = {
  ...import.meta.glob("../maps/**/*.md", {eager: true, import: "default", query: "?raw"}),
  ...import.meta.glob("../plans/**/*.md", {eager: true, import: "default", query: "?raw"}),
} as Record<string, string>;
const evidenceAssets = import.meta.glob(["../plans/**/*.json", "../plans/evidence/*.png", "../plans/review-*/*.jpg", "../plans/review-*/*.mjs"], {
  eager: true, import: "default", query: "?url&no-inline",
}) as Record<string, string>;
const currentReviewSnapshot = parseDocument(rawModules["../maps/02-file-review-index.md"] ?? "").frontmatter.reviewSnapshot;

const article = requiredElement<HTMLElement>("article");
const mainContent = requiredElement<HTMLElement>("main-content");
const navigation = requiredElement<HTMLElement>("doc-navigation");
const sidebar = requiredElement<HTMLElement>("sidebar");
const menuToggle = requiredElement<HTMLButtonElement>("menu-toggle");
const themeToggle = requiredElement<HTMLButtonElement>("theme-toggle");
const searchInput = requiredElement<HTMLInputElement>("doc-search");
const searchResults = requiredElement<HTMLElement>("search-results");
const metadataPanel = requiredElement<HTMLElement>("metadata-panel");
const tableOfContents = requiredElement<HTMLElement>("table-of-contents");
const docBar = requiredElement<HTMLElement>("doc-bar");
const context = requiredElement<HTMLElement>("context-panel");
const finder = requiredElement<HTMLDialogElement>("finder");
const scrim = requiredElement<HTMLElement>("nav-scrim");

const directory = parseDocument(rawModules["../maps/README.md"] ?? "").body;
const topics = directoryTopics(directory);
const guide = guideSteps(directory);
const simulations = flowIndex(directory);
const documents = Object.entries(rawModules)
  .map(([modulePath, raw]) => createDocument(modulePath, raw))
  .sort(compareDocuments);
const documentById = new Map(documents.map((document) => [document.id, document]));

let currentDocument: FlowDocument | null = null;
let selectModule: ((path: string) => void) | undefined;
const maps = documents.filter(item => !item.id.startsWith("plans/"));
const cases = maps.flatMap(item => readingCases(item.id, item.body));
const flowScenarios = simulations.flatMap(flow=>flowEntries(flow, documentById.get(flow.pageId)?.body ?? ""));
const favorites = bookmarkIds(storageRead("flow-atlas-stars"),documentById);
let activeFilter = 0;
let displayMode = storageRead("flow-atlas-view") === "list" ? "list" : "grid";
let noticeTimeout = 0;
let renderGeneration = 0;
let articleLinksBound = false;
const activeDependencyExplorers = new Set<DependencyExplorerHandle>();
const activeDiagramShells = new Set<DiagramShell>();
const guidedPages = {
  flows: {id:"README", label:"业务推演", glyph:"branch"},
  tools: {id:"01-overall-architecture/review-evidence", label:"MCP 工具", glyph:"tool"},
} as const;
const toolNames = contractNames(documentById.get(guidedPages.tools.id)?.body ?? "");

marked.setOptions({gfm: true, breaks: false});

function requiredElement<ElementType extends HTMLElement>(id: string): ElementType {
  const element = document.getElementById(id);
  if (element === null) throw new Error(`Missing required element #${id}.`);
  return element as ElementType;
}

function parseDocument(raw: string): ParsedDocument {
  if (!raw.startsWith("---\n")) return {body: raw, frontmatter: {}};
  const closing = raw.indexOf("\n---\n", 4);
  if (closing < 0) return {body: raw, frontmatter: {}};
  const frontmatterValue = parseYaml(raw.slice(4, closing));
  const frontmatter =
    typeof frontmatterValue === "object" && frontmatterValue !== null
      ? frontmatterValue as FlowFrontmatter
      : {};
  return {
    frontmatter,
    body: raw.slice(closing + 5),
  };
}

function createDocument(modulePath: string, raw: string): FlowDocument {
  const marker = modulePath.includes("/plans/") ? "/plans/" : "/maps/";
  const markerIndex = modulePath.lastIndexOf(marker);
  if (markerIndex < 0) throw new Error(`Unexpected documentation path: ${modulePath}`);
  const relativePath = (marker === "/plans/" ? "plans/" : "") + modulePath.slice(markerIndex + marker.length);
  const id = relativePath.replace(/\.md$/u, "");
  const parsed = parseDocument(raw);
  const title = parsed.body.match(/^#\s+(.+)$/mu)?.[1]?.trim() ?? id;
  const presentation = reviewPresentation(id, parsed.frontmatter.truthKind, currentReviewSnapshot);
  const topic = topics.find(t => t.id === presentation.group + "/README");
  return {
    id,
    relativePath,
    title,
    body: parsed.body,
    frontmatter: {...parsed.frontmatter, truthKind: presentation.truthKind},
    group: presentation.group,
    searchText: `${topic?.title ?? ""} ${GROUP_LABELS[presentation.group] ?? ""}\n${title}\n${parsed.body}`.toLocaleLowerCase("zh-CN"),
  };
}

function compareDocuments(left: FlowDocument, right: FlowDocument): number {
  const rank = (document: FlowDocument) => {
    if (document.id === "README") return 0;
    const step = document.id.includes("/") ? -1 : guide.findIndex(entry => entry.id === document.id);
    if (step >= 0) return 1 + step / guide.length;
    return 2;
  };
  return rank(left) - rank(right)
    || left.id.localeCompare(right.id, "zh-CN", {numeric: true});
}

function documentRoute(id: string): string {
  return `#/doc/${id}`;
}

function renderNavigation(): void {
  const journeys = document.createElement("a");
  journeys.className = "case-entry";
  journeys.href = "#/doc/README?anchor=跨专题阅读";
  journeys.innerHTML = icon("route",16) + "业务旅程";
  navigation.append(journeys);
  const scenarios = document.createElement("a");
  scenarios.className = "case-entry";
  scenarios.href = "#/cases";
  scenarios.innerHTML = icon("branch",16) + "情境对照<small>" + cases.length + "</small>";
  navigation.append(scenarios);
  for (const [key,guide] of Object.entries(guidedPages)) {
    const entry = document.createElement("a");
    entry.className = "case-entry";
    entry.href = "#/" + key;
    entry.innerHTML = icon(guide.glyph,16) + guide.label;
    if (key==="flows") entry.innerHTML+="<small>"+flowScenarios.length+"</small>";
    navigation.append(entry);
  }
  const groups = new Map<string, FlowDocument[]>();
  for (const item of documents) {
    const group = groups.get(item.group) ?? [];
    group.push(item);
    groups.set(item.group, group);
  }
  const groupRank = (name: string) => name === "根目录" ? -1 : name === "review-records" ? 1 : name === "review-history" ? 2 : name === "plans" ? 3 : 0;
  for (const [key, items] of [...groups].sort(([a],[b]) => groupRank(a) - groupRank(b))) {
    const topic = topics.find(t => t.id === key + "/README");
    const section = document.createElement("details");
    section.className = "navigation-group";
    section.name = "topics";
    const summary = document.createElement("summary");
    summary.innerHTML = topic ? `<span>${topic.number}</span>` : icon(key === "根目录" ? "book" : "files", 16);
    summary.append(document.createTextNode(topic?.title ?? GROUP_LABELS[key] ?? key));
    summary.insertAdjacentHTML("beforeend", icon("right", 15));
    section.append(summary);
    for (const item of items.sort((a,b) => Number(b.id.endsWith("/README")) - Number(a.id.endsWith("/README")))) {
      const link = document.createElement("a");
      link.href = documentRoute(item.id);
      link.dataset.documentId = item.id;
      link.className = "navigation-item";
      link.textContent = item.title;
      if (item.frontmatter.truthKind === "stale" || item.frontmatter.truthKind === "in-progress-worktree") {
        link.append(" · " + statusLabel(item.frontmatter.truthKind));
      }
      section.append(link);
    }
    navigation.append(section);
  }
}

function setActiveNavigation(id: string | null): void {
  document.body.classList.toggle("home", id === null);
  const route = id === "README" && decodeRoutePart(location.hash).endsWith("?anchor=跨专题阅读")
    ? location.hash : id ? documentRoute(id) : location.hash.split("/").slice(0,2).join("/") || "#/home";
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>(".primary-nav a")) {
    if (decodeRoutePart(anchor.hash) === decodeRoutePart(route === "#/delivery" ? "#/flows" : route)) anchor.setAttribute("aria-current", "page");
    else anchor.removeAttribute("aria-current");
  }
  docBar.hidden = id === null;
  for (const link of navigation.querySelectorAll<HTMLAnchorElement>("[data-document-id]")) {
    const active = link.dataset.documentId === id;
    link.classList.toggle("active", active);
    if (!active) {
      link.removeAttribute("aria-current");
      continue;
    }
    link.setAttribute("aria-current", "page");
    const section = link.closest("details");
    if (section && !section.open) section.open = true;
    requestAnimationFrame(() => {
      if (link.offsetTop < sidebar.scrollTop + 55 || link.offsetTop > sidebar.scrollTop + sidebar.clientHeight - 50) {
        sidebar.scrollTop = link.offsetTop - sidebar.clientHeight * 0.35;
      }
    });
  }
}

function storageRead(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function storageWrite(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* Keep settings for this tab. */ }
}

function notifyReader(message: string): void {
  const notice = requiredElement("notice");
  notice.textContent = message;
  notice.classList.add("visible");
  window.clearTimeout(noticeTimeout);
  noticeTimeout = window.setTimeout(() => notice.classList.remove("visible"), 2000);
}

function buttonGlyph(button: HTMLButtonElement, glyph: IconName, label: string): void {
  button.innerHTML = icon(glyph);
  button.setAttribute("aria-label", label);
  button.title = label;
}

function initializeTheme(): void {
  const saved = storageRead("flow-atlas-theme");
  const preferred = matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  setTheme(saved === "dark" || saved === "light" ? saved : preferred, false);
}

function setTheme(theme: "light" | "dark", rerender = true): void {
  document.documentElement.dataset.theme = theme;
  if (rerender) storageWrite("flow-atlas-theme",theme);
  const dark = theme === "dark";
  buttonGlyph(themeToggle,dark ? "sun" : "moon",dark ? "切换到浅色主题" : "切换到深色主题");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    look: "classic",
    themeVariables: {
      darkMode: dark,
      fontFamily: '-apple-system, "PingFang SC", "Microsoft Yahei", sans-serif',
      fontSize: "16px",
      primaryTextColor: dark ? "#e5e7f6" : "#222437",
      primaryColor: dark ? "#24253c" : "#f4f3ff",
      primaryBorderColor: dark ? "#8586c6" : "#9e96e3",
      clusterBkg: dark ? "#181a27" : "#f5f7fc",
      clusterBorder: dark ? "#35394d" : "#dadeee",
      lineColor: dark ? "#9e9fc7" : "#797ca2",
      edgeLabelBackground: dark ? "#181a27" : "#f5f7fc",
    },
    htmlLabels: false,
    maxTextSize: 100000,
    elk: {
      mergeEdges: false,
      nodePlacementStrategy: "BRANDES_KOEPF",
      nodePlacementAlignment: "BALANCED",
      cycleBreakingStrategy: "GREEDY_MODEL_ORDER",
      considerModelOrder: "PREFER_NODES",
      keepEntryNodeOnTop: true,
    },
    flowchart: {
      curve: "linear",
      defaultRenderer: "elk",
      inheritDir: false,
      nodeSpacing: 36,
      rankSpacing: 46,
      padding: 14,
      wrappingWidth: 260,
    },
    sequence: {
      actorMargin: 38,
      width: 120,
      height: 48,
      boxMargin: 14,
      boxTextMargin: 8,
      diagramMarginX: 36,
      diagramMarginY: 28,
      hideUnusedParticipants: true,
      messageAlign: "left",
      messageMargin: 30,
      mirrorActors: false,
      noteMargin: 14,
      rightAngles: true,
      wrap: false,
      wrapPadding: 12,
    },
  });
  if (rerender && currentDocument) void renderRoute(true);
}

function readingPath(activeId?: string): HTMLElement {
  const nav = document.createElement("nav");
  nav.className = "reading-path";
  nav.setAttribute("aria-label", "初读路线");
  for (const [i,step] of guide.entries()) {
    if (!documentById.has(step.id)) continue;
    const link = document.createElement("a");
    link.href = documentRoute(step.id);
    link.title = step.question;
    if (step.id === activeId) link.setAttribute("aria-current","step");
    const number = document.createElement("span");
    number.textContent = String(i + 1).padStart(2,"0");
    const label = document.createElement("strong");
    label.textContent = step.label;
    link.append(number,label);
    if (!activeId) {
      const lead = document.createElement("small");
      lead.textContent = step.question;
      link.append(lead);
    }
    nav.append(link);
  }
  return nav;
}

function renderHome(scenarios = false): void {
  renderGeneration += 1;
  destroyDiagramViews();
  currentDocument = null;
  document.title = "Wakeflow 架构图谱";
  setActiveNavigation(null);
  closeMobileSidebar();
  closeContext();
  metadataPanel.replaceChildren();
  tableOfContents.replaceChildren();
  if (scenarios) {
    document.title = "情境对照 · Wakeflow";
    mountCaseView(article,{
      items:cases, selected:location.hash, simulations,
      resolve:(id,path) => documentById.get(resolveDocumentLink(id,path) ?? ""),
      search:() => openFinder("cases"), copy:copyCurrentLink,
    });
    mainContent.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
    return;
  }
  const reference = documentById.get("02-file-review-index")?.frontmatter;
  const version = documentById.get("README")?.body.match(/插件\s+\*\*([\d.a-z-]+)\*\*/iu)?.[1];
  const blocks = maps.reduce((total,item) => total + (item.body.match(/^```mermaid\s*$/gmu)?.length ?? 0), 0);
  const review = currentReviewSnapshot ? documentRoute(currentReviewSnapshot + "/handoff") : "#/doc/README";
  // This template contains only reader constants and numeric counters. Repository text uses textContent.
  article.innerHTML = `
    <section class="hero">
      <div class="hero-copy">
        <div class="hero-edition"><span class="edition-line"></span>ARCHITECTURE ATLAS<span id="edition-version"></span></div>
        <h1>架构与代码图谱</h1>
        <p id="project-intro"></p>
        <div class="hero-stats">
          <span><strong>${topics.length}</strong> 专题</span>
          <a href="#/doc/README"><strong>${maps.length}</strong> 文档</a>
          <a href="#/doc/01-diagram-review-ledger"><strong>${blocks}</strong> 图表</a>
        </div>
        <div class="hero-links">
          <a class="action-primary" href="#/doc/00-project-overview">开始阅读 ${icon("arrow",17)}</a>
          <a class="action-secondary" href="#/doc/01-overall-architecture/README">${icon("layers",17)} 九层架构</a>
          <a id="case-open" href="#/cases">${icon("branch",16)} 情境对照</a>
        </div>
      </div>
      <div class="hero-art">${layerIllustration(documentRoute("02-file-review-index"))}</div>
    </section>
    <nav class="guide-shortcuts" aria-label="交互查阅">
      <a href="#/flows">${icon("branch",17)} 业务推演</a>
      <a href="#/tools">${icon("tool",17)} MCP 工具</a>
    </nav>
    <section class="topic-section" aria-labelledby="browse-heading">
      <div class="browse-header">
        <h2 id="browse-heading">浏览专题</h2>
        <div class="category-tabs" role="group" aria-label="主题筛选">
          ${["全部", ...topicSections.map(entry => entry.name)].map((name,i) => `<button type="button" data-filter="${i}">${name}</button>`).join("")}
        </div>
        <div class="view-switch" role="group" aria-label="展示方式">
          <button type="button" aria-label="网格视图" title="网格视图" data-view="grid">${icon("grid",16)}</button>
          <button type="button" aria-label="列表视图" title="列表视图" data-view="list">${icon("list",17)}</button>
        </div>
      </div>
      <div id="topic-grid"></div>
    </section>
    <footer class="atlas-footer">
      <a href="#/doc/00-agentic-diagram-standard">绘图标准</a>
      <a href="#/doc/01-diagram-review-ledger">逐图台账</a>
      <a id="review-link">${icon("git",16)}<span></span></a>
    </footer>`;
  requiredElement("project-intro").textContent = directory.match(/^> (.+)$/mu)?.[1] ?? "";
  article.querySelector(".hero")!.after(readingPath());
  const reviewLink = requiredElement<HTMLAnchorElement>("review-link");
  reviewLink.href = review;
  reviewLink.querySelector("span")!.textContent = "核验基线 " + (reference?.baselineCommit?.slice(0,8) ?? "未记录");
  requiredElement("edition-version").textContent = version ? "v" + version : "";
  const grid = requiredElement("topic-grid");
  for (const topic of topics) {
    const anchor = document.createElement("a");
    anchor.href = documentRoute(topic.id);
    anchor.className = "topic-card";
    anchor.dataset.number = topic.number;
    anchor.dataset.color = String((Number(topic.number)-1) % 6);
    anchor.innerHTML = `
      <span class="topic-icon">${icon(topicIcons[Number(topic.number)-1] ?? "book",22)}</span>
      <span class="topic-number">${topic.number}</span>
      <h3></h3>
      <p></p>
      <span class="topic-counts">${icon("page",14)} ${topic.pages} 篇 ${icon("tree",14)} ${topic.diagrams} 图</span>
      <span class="topic-go">${icon("northeast",17)}</span>`;
    anchor.querySelector("h3")!.textContent = topic.title;
    anchor.querySelector("p")!.textContent = topic.question + "？";
    grid.append(anchor);
  }
  function updateTopics() {
    const filter = topicSections[activeFilter-1];
    for (const card of grid.querySelectorAll<HTMLElement>(".topic-card")) {
      card.hidden = filter !== undefined && !filter.numbers.includes(card.dataset.number ?? "");
    }
    for (const button of article.querySelectorAll<HTMLElement>("[data-filter]")) {
      button.setAttribute("aria-pressed", String(Number(button.dataset.filter) === activeFilter));
    }
    for (const button of article.querySelectorAll<HTMLElement>("[data-view]")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === displayMode));
    }
    grid.dataset.layout = displayMode;
  }
  for (const button of article.querySelectorAll<HTMLButtonElement>("[data-filter], [data-view]")) {
    button.addEventListener("click", () => {
      if (button.dataset.view) {
        displayMode = button.dataset.view;
        storageWrite("flow-atlas-view",displayMode);
      } else activeFilter = Number(button.dataset.filter);
      updateTopics();
    });
  }
  updateTopics();
  mainContent.focus({preventScroll:true});
  window.scrollTo({top:0, behavior:"instant"});
}

async function copyCurrentLink() {
  try {
    await navigator.clipboard.writeText(location.href);
    notifyReader("已复制本地链接");
  } catch { notifyReader("复制失败，请从地址栏复制"); }
}

function renderDocBar(item: FlowDocument): void {
  const group = topics.find(t => t.id === item.group + "/README");
  const saved = favorites.has(item.id);
  const focused = document.body.classList.contains("focus-mode");
  const state = item.frontmatter.truthKind;
  docBar.innerHTML = `
    <div class="crumbs"><a href="#/home">首页</a>${icon("right",14)}<a data-group></a>
      <span class="status-mark ${statusClass(state)}">${statusLabel(state)}</span>
    </div>
    <div class="doc-actions">
      <button type="button" class="icon-button" id="save-place" aria-pressed="${saved}"></button>
      <button type="button" class="icon-button" id="copy-link"></button>
      <button type="button" class="icon-button" id="focus-mode" aria-pressed="${focused}"></button>
      <button type="button" class="icon-button" id="outline-toggle" aria-expanded="false" aria-controls="context-panel"></button>
    </div>`;
  const crumb = docBar.querySelector<HTMLAnchorElement>("[data-group]")!;
  crumb.textContent = group ? group.number + " " + group.title : GROUP_LABELS[item.group] ?? "专题目录";
  crumb.href = documentRoute(group?.id ?? (item.group === "review-records" && currentReviewSnapshot ? currentReviewSnapshot + "/handoff" : "README"));
  const save = requiredElement<HTMLButtonElement>("save-place");
  buttonGlyph(save,"bookmark",saved ? "移除收藏" : "收藏本页");
  save.onclick = () => {
    if (favorites.has(item.id)) favorites.delete(item.id);
    else favorites.add(item.id);
    storageWrite("flow-atlas-stars",JSON.stringify([...favorites]));
    const added = favorites.has(item.id);
    save.setAttribute("aria-pressed", String(added));
    buttonGlyph(save, "bookmark", added ? "移除收藏" : "收藏本页");
    notifyReader(added ? "已加入我的收藏" : "已移除收藏");
  };
  const copy = requiredElement<HTMLButtonElement>("copy-link");
  buttonGlyph(copy,"link","复制页面链接");
  copy.onclick = copyCurrentLink;
  const focus = requiredElement<HTMLButtonElement>("focus-mode");
  buttonGlyph(focus, "panel", focused ? "展开侧栏" : "专注阅读");
  focus.onclick = () => {
    closeContext();
    const enabled = document.body.classList.toggle("focus-mode");
    focus.setAttribute("aria-pressed",String(enabled));
    buttonGlyph(focus,"panel",enabled ? "展开侧栏" : "专注阅读");
  };
  const outline = requiredElement<HTMLButtonElement>("outline-toggle");
  buttonGlyph(outline,"list","本页目录与核验状态");
  outline.onclick = () => {
    const open = context.classList.toggle("open");
    if (open) markOutline();
    outline.setAttribute("aria-expanded",String(open));
  };
}

function prepareTables(): void {
  for (const table of article.querySelectorAll("table")) {
    const headers = [...table.querySelectorAll("thead th")].map(th => th.textContent?.trim() ?? "");
    const wrap = document.createElement("div");
    wrap.className = "table-scroll";
    table.replaceWith(wrap);
    wrap.append(table);
    if (headers[0] === "节点") table.classList.add("node-table");
    if (headers[0] === "编号" && headers[1]?.includes("终点")) table.classList.add("edge-table");
    if (headers[0] === "源文件") table.classList.add("file-table");
    if (headers.length >= 3) {
      table.classList.add("responsive-table");
      for (const row of table.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
        [...row.cells].forEach((cell,i) => {
          cell.dataset.label = headers[i];
          // A single wrapping value preserves mixed prose and code on narrow screens.
          const value = document.createElement("div");
          value.append(...cell.childNodes);
          cell.append(value);
        });
      }
    }
  }
}

// Preserve both original tables and their links for readers investigating a claim.
function foldEvidence(): void {
  for (const table of article.querySelectorAll<HTMLTableElement>("table.node-table")) {
    const nodes = table.parentElement;
    const heading = nodes?.nextElementSibling;
    const edges = heading?.nextElementSibling;
    const edgeTable = edges?.querySelector("table.edge-table");
    if (!nodes || heading?.textContent !== "逐边证据" || !edges || !edgeTable) continue;
    const section = document.createElement("details");
    section.className = "sources";
    const summary = document.createElement("summary");
    summary.innerHTML = icon("files",16);
    summary.append("源码与测试证据");
    const count = document.createElement("small");
    count.textContent = `${table.querySelectorAll("tbody tr").length} 个节点 · ${edgeTable.querySelectorAll("tbody tr").length} 条关系`;
    summary.append(count);
    summary.insertAdjacentHTML("beforeend", icon("right",16));
    nodes.before(section);
    section.append(summary,nodes,heading,edges);
  }
}

function showContainingSection(item: Element): void {
  const details = item.closest("details.sources");
  if (details instanceof HTMLDetailsElement) details.open = true;
}

function closeContext(): void {
  context.classList.remove("open");
  document.getElementById("outline-toggle")?.setAttribute("aria-expanded","false");
}

async function renderDocument(item: FlowDocument): Promise<void> {
  const resetScroll = currentDocument?.id !== item.id;
  const previousScroll = window.scrollY;
  destroyDiagramViews();
  currentDocument = item;
  setActiveNavigation(item.id);
  document.title = item.title + " · Wakeflow";
  renderDocBar(item);
  const generation = ++renderGeneration;
  const rendered = await marked.parse(item.body);
  if (generation !== renderGeneration) return;
  article.innerHTML = DOMPurify.sanitize(rendered, {USE_PROFILES: {html: true}});
  if (item.id === "01-overall-architecture/review-evidence" && item.frontmatter.viewType === "evidence") {
    const {mountReviewDashboard} = await import("./review-dashboard");
    if (generation !== renderGeneration) return;
    mountReviewDashboard(article, {
      truthKind: item.frontmatter.truthKind,
      verifiedAt: item.frontmatter.verifiedAt,
      snapshotObservedAt: item.frontmatter.snapshotObservedAt,
    });
  }
  if (guide.some(step => step.id === item.id)) article.prepend(readingPath(item.id));
  prepareTables();
  foldEvidence();
  assignHeadingIds();
  if (item.id === "README") {
    const routes = article.querySelector("#跨专题阅读 + ul");
    routes?.classList.add("journey-grid");
    for (const item of routes?.querySelectorAll("li") ?? []) {
      for (const child of [...item.childNodes]) if (child.nodeType === Node.TEXT_NODE) child.remove();
    }
  }
  renderMetadata(item);
  renderTableOfContents();
  rewriteArticleLinks(item);
  const simulation = simulations.find(flow=>flow.pageId===item.id);
  if (simulation || item.id===guidedPages.tools.id) {
    const open = document.createElement("a");
    open.className = "guide-shortcut";
    open.href = simulation ? flowBase(simulation.key) : "#/tools";
    open.innerHTML = icon(simulation ? "branch" : "tool",16);
    open.append(simulation ? "推演 · " + simulation.label : "打开 MCP 工具");
    open.insertAdjacentHTML("beforeend",icon("arrow",15));
    article.querySelector("h1 + p")?.after(open);
    for (const table of article.querySelectorAll<HTMLTableElement>("table")) {
      const start=table.querySelector("th")?.textContent;
      if (start!=="路线" && start!=="工具名") continue;
      const wrap=table.parentElement!;
      const section=document.createElement("details");
      section.className="guide-table";
      const caption=document.createElement("summary");
      caption.textContent="展开原文对照表 · "+table.tBodies[0].rows.length+" 项";
      const link=open.cloneNode(true);
      wrap.before(link,section);
      section.append(caption,wrap);
    }
  }
  if (item.id==="README") {
    const table = article.querySelector("#业务推演 + p + .table-scroll table");
    const heading = table?.querySelector("th");
    if (heading) heading.textContent="交互入口";
    table?.querySelectorAll("tbody tr").forEach(row=>{
      const cell = row.querySelector("td");
      const flow = simulations.find(x=>x.key===cell?.textContent.trim());
      if (!cell || !flow) return;
      const link = document.createElement("a");
      link.href=flowBase(flow.key);
      link.setAttribute("aria-label","开始推演"+flow.label);
      link.textContent="开始推演 ↗";
      cell.replaceChildren(link);
    });
  }
  // Preserve the ordinary Markdown tables for offline readers. The large
  // operation index is also available as a role-filtered reader.
  if (item.id === guidedPages.tools.id) {
    for (const row of article.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
      const value = row.cells[0]?.querySelector("code")?.textContent ?? "";
      if (!/^wakeflow_\w+$/u.test(value)) continue;
      const original = row.cells[0].querySelector("a");
      if (original) {
        const link = document.createElement("a");
        link.href = "#/tools/" + value;
        link.textContent = "按操作查看 ↗";
        link.className = "tool-row-link";
        original.after(link);
      }
    }
  }
  if (item.frontmatter.truthKind === "current-code" && !item.id.startsWith("plans/")) {
    for (const table of article.querySelectorAll(".node-table,.edge-table,.file-table")) linkModuleCodes(table);
  }
  presentComparisons(article,item.id);
  bindArticleLinks();
  await renderMermaidDiagrams(generation);
  if (generation !== renderGeneration) return;
  mainContent.focus({preventScroll: true});
  window.scrollTo({top: resetScroll ? 0 : previousScroll, behavior: "instant"});
  closeMobileSidebar();
  markOutline();
}

function renderMetadata(item: FlowDocument): void {
  metadataPanel.replaceChildren();
  const heading = document.createElement("h2");
  heading.textContent = "核验状态";
  const status = document.createElement("span");
  status.className = `metadata-status ${statusClass(item.frontmatter.truthKind)}`;
  status.textContent = statusLabel(item.frontmatter.truthKind);
  const list = document.createElement("dl");
  const values: readonly [string, string | undefined][] = [
    ["深度", item.frontmatter.reviewDepth],
    ["核验日期", item.frontmatter.verifiedAt],
    ["提交", item.frontmatter.baselineCommit?.slice(0, 12)],
    ["来源指纹", item.frontmatter.sourceFingerprint?.replace(/^sha256:/u, "").slice(0, 12)],
  ];
  for (const [label, value] of values) {
    if (value === undefined) continue;
    const term = document.createElement("dt");
    term.textContent = label;
    const description = document.createElement("dd");
    description.textContent = value;
    list.append(term, description);
  }
  metadataPanel.append(heading, status, list);
}

function slugify(value: string): string {
  const normalized = value
    .normalize("NFC")
    .toLocaleLowerCase("zh-CN")
    .replace(/[^\p{Letter}\p{Number}\s-]/gu, "")
    .trim()
    .replace(/[\s-]+/gu, "-");
  return normalized.length > 0 ? normalized : "section";
}

function assignHeadingIds(): void {
  const used = new Map<string, number>();
  for (const heading of article.querySelectorAll<HTMLHeadingElement>("h1, h2, h3, h4")) {
    const base = slugify(heading.textContent ?? "section");
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    heading.id = count === 0 ? base : `${base}-${count + 1}`;
  }
}

function renderTableOfContents(): void {
  tableOfContents.replaceChildren();
  for (const heading of article.querySelectorAll<HTMLHeadingElement>("h2, h3, h4")) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `toc-level-${heading.tagName.slice(1)}`;
    button.textContent = heading.textContent;
    button.addEventListener("click", () => {
      closeContext();
      showContainingSection(heading);
      heading.scrollIntoView({behavior:scrollBehavior(),block:"start"});
    });
    tableOfContents.append(button);
  }
}

function rewriteArticleLinks(item: FlowDocument): void {
  for (const anchor of article.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const href = anchor.getAttribute("href") ?? "";
    if (/^[a-z]+:/iu.test(href) || href.startsWith("#")) continue;
    const [file, fragment] = href.split("#", 2);
    if (file?.endsWith(".md")) {
      const id = resolveDocumentLink(item.id, file);
      if (id !== null) anchor.href = documentRoute(id) + (fragment ? `?anchor=${encodeURIComponent(decodeRoutePart(fragment))}` : "");
    } else if (file !== undefined && /\.(?:json|png|mjs)$/u.test(file)) {
      const base = item.id.startsWith("plans/") ? `/${item.id}` : `/maps/${item.id}`;
      const resolved = new URL(file, `http://atlas.invalid${base}`).pathname;
      const asset = evidenceAssets[`..${resolved}`];
      if (asset) anchor.href = asset;
    }
  }
  for (const image of article.querySelectorAll<HTMLImageElement>("img[src]")) {
    const source = image.getAttribute("src") ?? "";
    if (/^[a-z]+:/iu.test(source) || source.startsWith("/")) continue;
    const base = item.id.startsWith("plans/") ? `/${item.id}` : `/maps/${item.id}`;
    const resolved = new URL(source, `http://atlas.invalid${base}`).pathname;
    const asset = evidenceAssets[`..${resolved}`];
    if (asset) image.src = asset;
  }
}

function bindArticleLinks(): void {
  if (articleLinksBound) return;
  articleLinksBound = true;
  article.addEventListener("click", (event) => {
    const item = currentDocument;
    if (item === null) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest<HTMLAnchorElement>("a[href]");
    if (anchor === null) return;
    const href = anchor.getAttribute("href");
    if (href === null) return;
    if (href.startsWith("#/")) return;
    if (href.startsWith("#")) {
      event.preventDefault();
      document.getElementById(href.slice(1))?.scrollIntoView({behavior: "smooth"});
      return;
    }
    if (!href.endsWith(".md") && !href.includes(".md#")) return;
    const [pathPart, anchorPart] = href.split("#", 2);
    const resolved = resolveDocumentLink(item.id, pathPart ?? "");
    if (resolved !== null) {
      event.preventDefault();
      location.hash = documentRoute(resolved);
      if (anchorPart !== undefined) {
        setTimeout(() => document.getElementById(anchorPart)?.scrollIntoView(), 0);
      }
    }
  });
}

function resolveDocumentLink(currentId: string, href: string): string | null {
  const base = (currentId.startsWith("plans/") ? currentId : `maps/${currentId}`).split("/");
  base.pop();
  for (const segment of href.replace(/\.md$/u, "").split("/")) {
    if (segment === "." || segment === "") continue;
    if (segment === "..") base.pop();
    else base.push(segment);
  }
  const physicalPath = base.join("/");
  const id = physicalPath.startsWith("maps/") ? physicalPath.slice(5)
    : physicalPath.startsWith("plans/") ? physicalPath : null;
  return id !== null && documentById.has(id) ? id : null;
}

async function renderMermaidDiagrams(generation: number): Promise<void> {
  const blocks = [...article.querySelectorAll<HTMLElement>("pre > code.language-mermaid")];
  for (const [index, block] of blocks.entries()) {
    if (generation !== renderGeneration) return;
    const source = block.textContent ?? "";
    const pre = block.parentElement;
    if (pre === null) continue;
    if (currentDocument?.frontmatter.viewType === "file-dependency") {
      const host = document.createElement("section");
      pre.replaceWith(host);
      try {
        const {mountDependencyExplorer} = await import("./dependency-explorer");
        if (generation !== renderGeneration) return;
        const handle = await mountDependencyExplorer(host, {
          source,
          filePaths: fileNodePaths(currentDocument?.body ?? ""),
          relations: relationsFor(currentDocument),
          selectRelation: token => {
            if (token) rememberRelation(token,true);
            else if (location.hash.includes("?anchor=graph-E-") && currentDocument) {
              const key = location.hash.split("?anchor=graph-")[1];
              if (figureRows(host).has(key)) history.replaceState(history.state,"",documentRoute(currentDocument.id));
            }
          },
          theme: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
          onLocateEvidence: (token) => {
            const row = figureRows(host).get(token);
            if (row) showRow(row);
            else locateEvidence(token);
          },
        });
        if (generation !== renderGeneration) {
          handle.destroy();
          return;
        }
        activeDependencyExplorers.add(handle);
        for (const [key,row] of figureRows(host)) {
          if (handle.hasElement(key)) addRowLink(row,key,() => {
            handle.reveal(key);
            host.querySelector(".dependency-workspace")?.scrollIntoView({block:"center",behavior:scrollBehavior()});
          });
        }
        continue;
      } catch {
        host.replaceWith(pre);
      }
    }
    const shell = createDiagramShell(source);
    activeDiagramShells.add(shell);
    pre.replaceWith(shell.root);
    try {
      const result = await mermaid.render(`flow-atlas-${generation}-${index}`, source);
      if (generation !== renderGeneration || !shell.root.isConnected) {
        shell.destroy();
        activeDiagramShells.delete(shell);
        return;
      }
      shell.canvas.innerHTML = result.svg;
      decorateDiagramSemantics(shell.canvas, source);
      bindEvidenceVisibility(shell);
      bindDiagramSelection(shell);
      shell.fit("read");
    } catch {
      if (generation !== renderGeneration || !shell.root.isConnected) {
        shell.destroy();
        activeDiagramShells.delete(shell);
        return;
      }
      shell.canvas.textContent = "流程图渲染失败。请在Markdown源文件中检查Mermaid语法。";
      shell.canvas.classList.add("diagram-error");
    }
  }
}

function destroyDiagramViews(): void {
  selectModule = undefined;
  for (const explorer of activeDependencyExplorers) explorer.destroy();
  activeDependencyExplorers.clear();
  for (const shell of activeDiagramShells) shell.destroy();
  activeDiagramShells.clear();
}

function createDiagramShell(source: string): DiagramShell {
  const root = document.createElement("section");
  const kind = diagramKind(source);

  const evidenceCount = source.match(/\bE-[A-Z0-9]+-[0-9]{2}\b/gu)?.length ?? 0;
  root.className = `diagram-shell diagram-kind-${kind}`;
  if (evidenceCount >= 16) root.classList.add("diagram-dense");
  const toolbar = document.createElement("div");
  toolbar.className = "diagram-toolbar";
  const instructions = document.createElement("span");
  instructions.className = "figure-label";
  instructions.innerHTML = icon("tree",16);
  const typeLabel = kind === "sequence" ? "时序" : kind === "state" ? "状态" : "关系";
  instructions.append(` ${typeLabel} · ${evidenceCount} 条`);
  instructions.title = diagramKindLabel(kind);
  const controls = document.createElement("div");
  controls.className = "diagram-controls";
  const viewport = document.createElement("div");
  viewport.className = "diagram-viewport";
  viewport.setAttribute("role", "region");
  viewport.setAttribute("aria-label", "可缩放和拖动的流程图画布");
  const canvas = document.createElement("div");
  canvas.className = "diagram-canvas";
  viewport.tabIndex = 0;
  viewport.title = "拖动平移，按住 Ctrl 或 ⌘ 滚动缩放，双击返回阅读视图";
  viewport.append(canvas);
  toolbar.append(instructions, controls);
  root.append(toolbar, viewport);

  const lifecycle = new AbortController();
  const listenerOptions = {signal: lifecycle.signal};
  const transform: DiagramTransform = {scale: 1, x: 0, y: 0};
  let drag: DragState | null = null;
  let fitMode: DiagramFitMode = "read";
  let manuallyAdjusted = false;
  let destroyed = false;
  let fullscreen = false;
  let fitFrame: number | null = null;
  const cancelFit = () => {
    if (fitFrame !== null) cancelAnimationFrame(fitFrame);
    fitFrame = null;
  };
  const stopDrag = () => {
    const pointerId = drag?.pointerId;
    drag = null;
    viewport.classList.remove("dragging");
    if (pointerId !== undefined && viewport.hasPointerCapture(pointerId)) viewport.releasePointerCapture(pointerId);
  };
  const applyTransform = () => {
    if (destroyed) return;
    percent.textContent = Math.round(transform.scale * 100) + "%";
    for (const button of controls.querySelectorAll<HTMLElement>("[data-fit]")) {
      button.setAttribute("aria-pressed",String(!manuallyAdjusted && button.dataset.fit === fitMode));
    }
    canvas.style.transform = `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`;
  };
  const fit = (mode: DiagramFitMode) => {
    if (destroyed) return;
    fitMode = mode;
    manuallyAdjusted = false;
    cancelFit();
    stopDrag();
    const svg = canvas.querySelector<SVGSVGElement>("svg");
    if (svg === null || viewport.clientWidth === 0 || viewport.clientHeight === 0) return;
    const viewBox = svg.viewBox.baseVal;
    const diagramWidth = Math.max(1, viewBox.width);
    const diagramHeight = Math.max(1, viewBox.height);
    svg.style.width = `${diagramWidth}px`;
    svg.style.height = `${diagramHeight}px`;
    canvas.style.width = `${diagramWidth}px`;
    canvas.style.height = `${diagramHeight}px`;
    const frame = readingFrame(diagramWidth, diagramHeight, viewport.clientWidth);
    if (mode === "read" && !fullscreen) viewport.style.height = frame.height + "px";
    else viewport.style.removeProperty("height");
    const availableWidth = Math.max(1, viewport.clientWidth - 32);
    const availableHeight = Math.max(1, viewport.clientHeight - 32);
    const fullScale = Math.min(1.3,availableWidth / diagramWidth,availableHeight / diagramHeight);
    const readingScale = fullscreen ? Math.min(1.12,Math.max(.82,fullScale)) : frame.scale;
    transform.scale = mode === "actual" ? 1 : mode === "all" ? fullScale : readingScale;
    transform.x = (viewport.clientWidth - diagramWidth * transform.scale)/2;
    transform.y = Math.max(16,(viewport.clientHeight - diagramHeight * transform.scale)/2);
    if (transform.x < 0 && mode === "read" && kind === "flow") {
      const first = canvas.querySelector<SVGGraphicsElement>("g.node");
      const point = first?.getCTM();
      if (point) transform.x = Math.max(viewport.clientWidth - diagramWidth*transform.scale - 16,
        Math.min(16,viewport.clientWidth/2 - point.e*transform.scale));
    }
    if (transform.x < 0 && kind === "sequence") transform.x = 16;
    applyTransform();
  };
  const zoomAt = (factor: number, pointX = viewport.clientWidth / 2, pointY = viewport.clientHeight / 2) => {
    manuallyAdjusted = true;
    cancelFit();
    const scale = Math.min(5, Math.max(Math.min(.18,transform.scale), transform.scale * factor));
    const ratio = scale / transform.scale;
    transform.x = pointX - (pointX - transform.x) * ratio;
    transform.y = pointY - (pointY - transform.y) * ratio;
    transform.scale = scale;
    applyTransform();
  };
  const scheduleFit = () => {
    if (destroyed || manuallyAdjusted) return;
    cancelFit();
    fitFrame = requestAnimationFrame(() => {
      fitFrame = null;
      if (!destroyed && !manuallyAdjusted && root.isConnected) fit(fitMode);
    });
  };
  const fullscreenButton = diagramButton("全屏", () => {
    if (document.fullscreenElement === root) void document.exitFullscreen();
    else void root.requestFullscreen();
  }, lifecycle.signal);
  fullscreenButton.setAttribute("aria-pressed", "false");
  buttonGlyph(fullscreenButton, "expand", "全屏查看");
  const percent = diagramButton("100%",() => fit("actual"),lifecycle.signal);
  percent.className = "percent";
  percent.title = "恢复 1:1";
  percent.setAttribute("aria-label","恢复实际大小");
  const zoomIn = diagramButton("放大",() => zoomAt(1.2),lifecycle.signal);
  const zoomOut = diagramButton("缩小",() => zoomAt(1/1.2),lifecycle.signal);
  buttonGlyph(zoomIn,"plus","放大");
  buttonGlyph(zoomOut,"minus","缩小");
  for (const mode of ["read","all"] as const) {
    const button = diagramButton(mode === "all" ? "全图" : "阅读", () => fit(mode),lifecycle.signal);
    button.dataset.fit = mode;
    controls.append(button);
  }
  controls.append(zoomOut,percent,zoomIn,fullscreenButton);
  viewport.addEventListener("keydown", event => {
    if (event.target !== viewport) return;
    if (event.key === "+" || event.key === "=") zoomAt(1.2);
    else if (event.key === "-") zoomAt(1/1.2);
    else if (event.key === "0") fit("all");
    else if (event.key.startsWith("Arrow")) {
      manuallyAdjusted = true;
      transform.x += event.key === "ArrowLeft" ? 42 : event.key === "ArrowRight" ? -42 : 0;
      transform.y += event.key === "ArrowUp" ? 42 : event.key === "ArrowDown" ? -42 : 0;
      applyTransform();
    } else return;
    event.preventDefault();
  },listenerOptions);
  document.addEventListener("fullscreenchange", () => {
    const nextFullscreen = document.fullscreenElement === root;
    if (nextFullscreen === fullscreen) return;
    fullscreen = nextFullscreen;
    buttonGlyph(fullscreenButton, fullscreen ? "shrink" : "expand", fullscreen ? "退出全屏" : "全屏查看");
    fullscreenButton.setAttribute("aria-pressed", String(fullscreen));
    // Fullscreen is an explicit layout change. Ordinary resize preserves a manual view.
    manuallyAdjusted = false;
    stopDrag();
    scheduleFit();
  }, listenerOptions);
  const resizeObserver = new ResizeObserver(scheduleFit);
  resizeObserver.observe(viewport);
  viewport.addEventListener("wheel", (event) => {
    if (!event.ctrlKey && !event.metaKey && !fullscreen) return;
    event.preventDefault();
    const bounds = viewport.getBoundingClientRect();
    zoomAt(Math.exp(-Math.max(-100,Math.min(100,event.deltaY)) * .003), event.clientX - bounds.left, event.clientY - bounds.top);
  }, {...listenerOptions, passive: false});
  viewport.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    drag = {
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      startX: transform.x,
      startY: transform.y,
    };
  }, listenerOptions);
  viewport.addEventListener("pointermove", (event) => {
    if (drag === null || drag.pointerId !== event.pointerId) return;
    if (!viewport.hasPointerCapture(event.pointerId)) {
      if (Math.hypot(event.clientX - drag.startClientX, event.clientY - drag.startClientY) < 4) return;
      viewport.setPointerCapture(event.pointerId);
      viewport.classList.add("dragging");
    }
    manuallyAdjusted = true;
    cancelFit();
    transform.x = drag.startX + event.clientX - drag.startClientX;
    transform.y = drag.startY + event.clientY - drag.startClientY;
    applyTransform();
  }, listenerOptions);
  const finish = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId) return;
    stopDrag();
  };
  viewport.addEventListener("pointerup", finish, listenerOptions);
  viewport.addEventListener("pointercancel", finish, listenerOptions);
  viewport.addEventListener("pointerleave", (event) => {
    if (!viewport.hasPointerCapture(event.pointerId)) finish(event);
  }, listenerOptions);
  viewport.addEventListener("dblclick", () => fit("read"), listenerOptions);
  return {
    root, canvas, controls, evidenceCount, signal: lifecycle.signal, fit,
    focusElement: (element) => {
      fit("actual");
      const box = element.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      transform.x += bounds.left + bounds.width/2 - box.left - box.width/2;
      transform.y += bounds.top + bounds.height/2 - box.top - box.height/2;
      manuallyAdjusted = true;
      applyTransform();
    },
    destroy: () => {
      destroyed = true;
      resizeObserver.disconnect();
      lifecycle.abort();
      cancelFit();
      stopDrag();
    },
  };
}

function diagramKind(source: string): "flow" | "sequence" | "state" | "other" {
  if (/^\s*flowchart\b/mu.test(source)) return "flow";
  if (/^\s*sequenceDiagram\b/mu.test(source)) return "sequence";
  if (/^\s*stateDiagram(?:-v2)?\b/mu.test(source)) return "state";
  return "other";
}

function diagramKindLabel(kind: ReturnType<typeof diagramKind>): string {
  switch (kind) {
    case "flow": return "架构 / 流程图";
    case "sequence": return "运行时序图";
    case "state": return "状态与恢复图";
    default: return "审阅图";
  }
}

function decorateDiagramSemantics(canvas: HTMLElement, source: string): void {
  const rules: readonly [string, RegExp][] = [
    ["semantic-gap", /\[(?:未实现|未验证)\]/u],
    ["semantic-progress", /\[(?:进行中|待复核|已实现\/进行中)\]/u],
    ["semantic-authority", /\[(?:事件权威|外部权威|权威闭合|权威)\]/u],
    ["semantic-external", /\[(?:外部|外部效果|人工|输入|执行平面|执行者|瞬时)\]/u],
    ["semantic-view", /\[(?:读模型|投影|视图|消费者|公开结果)\]/u],
    ["semantic-contract", /\[(?:Schema|生成|合同|计划)\]/u],
    ["semantic-public", /\[(?:当前公共MCP|公共|公开3工具)\]/u],
    ["semantic-current", /\[(?:已实现|已提交|已关闭证据)\]/u],
  ];
  for (const node of canvas.querySelectorAll("g.node")) {
    const label = normalizeDiagramText(node.textContent ?? "");
    const match = rules.find(([, pattern]) => pattern.test(label));
    if (match !== undefined) {
      node.classList.add(match[0]);
    } else if (/(?:归档未实现|rejected|blocked|cancelled)/iu.test(label)) {
      node.classList.add("semantic-gap");
    } else if (/(?:indeterminate|返工|redesign|待决定|Testing)/iu.test(label)) {
      node.classList.add("semantic-progress");
    } else if (/(?:accepted|completed|已记录|已规划|已准备|已Claim|Active Demand|已claim)/iu.test(label)) {
      node.classList.add("semantic-current");
    }
  }
  for (const actor of canvas.querySelectorAll("g.actor")) {
    const label = normalizeDiagramText(actor.textContent ?? "");
    if (/(?:Controller|Authority|Repository|Store|权威)/u.test(label)) actor.classList.add("semantic-authority");
    else if (/(?:Agent|宿主|客户端|用户)/u.test(label)) actor.classList.add("semantic-external");
  }
  const participantLabels = [...source.matchAll(/^\s*(?:participant|actor)\s+[A-Za-z0-9_]+\s+as\s+(.+)$/gmu)]
    .map((match) => normalizeDiagramText(match[1] ?? ""));
  const actorRects = [...canvas.querySelectorAll<SVGRectElement>("rect.actor.actor-top")];
  for (const [index, actorRect] of actorRects.entries()) {
    const label = actorRect.parentElement?.querySelector("text.actor")?.textContent ?? participantLabels[index] ?? "";
    const key = actorRect.getAttribute("name");
    if (key && actorRect.parentElement) actorRect.parentElement.dataset.participant = key;
    if (/(?:Controller|Authority|Repository|Store|权威|Decider|Handler|控制窗口|Wakeflow)/u.test(label)) {
      actorRect.classList.add("semantic-authority");
    } else if (/(?:Agent|宿主|客户端|用户|调用方|产品窗口|测试窗口)/u.test(label)) {
      actorRect.classList.add("semantic-external");
    } else {
      actorRect.classList.add("semantic-contract");
    }
  }
}

function bindEvidenceVisibility(shell: {
  readonly canvas: HTMLElement;
  readonly controls: HTMLElement;
  readonly evidenceCount: number;
  readonly signal: AbortSignal;
}): void {
  if (shell.evidenceCount === 0) return;
  const bindings = collectEvidenceBindings(shell.canvas);
  if (bindings.length === 0) return;
  let visible = false;
  const button = diagramButton("显示证据编号", () => {
    visible = !visible;
    for (const binding of bindings) {
      binding.textNode.data = visible ? binding.fullText : binding.compactText;
    }
    shell.canvas.classList.toggle("evidence-identifiers-visible", visible);
    button.title = visible ? "隐藏证据编号" : "显示证据编号";
    button.setAttribute("aria-pressed", String(visible));
  }, shell.signal);
  button.classList.add("evidence-toggle");
  button.innerHTML = icon("hash",15) + "<span>编号</span>";
  button.setAttribute("aria-label","显示证据编号");
  button.title = "显示证据编号";
  button.setAttribute("aria-pressed", "false");
  shell.controls.prepend(button);
  for (const binding of bindings) binding.textNode.data = binding.compactText;
}

function collectEvidenceBindings(canvas: HTMLElement): DiagramEvidenceBinding[] {
  const bindings: DiagramEvidenceBinding[] = [];
  const labels = canvas.querySelectorAll(".edgeLabel, .messageText, .labelText");
  for (const element of labels) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    let textNode = walker.nextNode();
    while (textNode !== null) {
      const fullText = textNode.nodeValue ?? "";
      const match = fullText.match(/\b(E-[A-Z0-9]+-[0-9]{2})\s*/u);
      if (match !== null) {
        const token = match[1] ?? "";
        const compactText = fullText.replace(match[0], "").trimStart();
        (element as SVGElement).dataset.evidenceToken = token;
        bindings.push({element, textNode: textNode as Text, fullText, compactText, token});
        break;
      }
      textNode = walker.nextNode();
    }
  }
  return bindings;
}

function normalizeDiagramText(value: string): string {
  return value.replace(/\s+/gu, " ").trim();
}

function diagramButton(label: string, action: () => void, signal?: AbortSignal): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = label;
  button.setAttribute("aria-label", `${label}流程图`);
  button.addEventListener("click", action, signal === undefined ? undefined : {signal});
  return button;
}

function figureRows(root: HTMLElement): Map<string,HTMLTableRowElement> {
  const evidenceRows = new Map<string,HTMLTableRowElement>();
  for (let block = root.nextElementSibling; block && !block.matches("pre, .diagram-shell, .dependency-explorer"); block = block.nextElementSibling) {
    for (const row of block.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
      const id = row.cells[0]?.textContent?.trim() ?? "";
      if (/^(?:E-[A-Z0-9]+-\d{2}|[A-Z][A-Z0-9]*)$/u.test(id) && !evidenceRows.has(id)) evidenceRows.set(id,row);
    }
  }
  return evidenceRows;
}

function addRowLink(row: HTMLTableRowElement, key: string, reveal: () => void): void {
  const button = document.createElement("button");
  button.className = "row-ref";
  button.type = "button";
  button.title = "回到图中";
  button.setAttribute("aria-label","在图中查看 " + key);
  button.textContent = key;
  button.onclick = () => {
    rememberRelation(key,true);
    reveal();
  };
  row.cells[0].replaceChildren(button);
}

/** Use the figure's own adjacent tables, so message order and evidence stay in one place. */
function addRelationView(shell: DiagramShell, rows: Map<string, HTMLTableRowElement>, reset: () => void): void {
  const {root, signal, canvas} = shell;
  const sequence = root.classList.contains("diagram-kind-sequence");
  const list = document.createElement(sequence ? "ol" : "ul");
  list.className = "figure-relations";
  list.setAttribute("aria-label", sequence ? "按时间查看交接" : "逐条查看关系");
  for (const [id,row] of rows) {
    if (!id.startsWith("E-")) continue;
    const [from,to] = (row.cells[1]?.textContent ?? "").split(" → ");
    const sender = rows.get(from)?.cells[2]?.textContent;
    const recipient = rows.get(to)?.cells[2]?.textContent;
    if (!sender || !recipient) return;
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const endpoints = document.createElement("span");
    endpoints.textContent = sender + " → " + recipient;
    const action = document.createElement("strong");
    action.textContent = row.cells[2]?.textContent ?? "";
    const reference = document.createElement("small");
    reference.textContent = id;
    button.append(endpoints, action, reference);
    if (sequence) {
      const note = document.createElement("em");
      note.textContent = row.cells[3].textContent;
      button.append(note);
    }
    button.title = "查看本条关系的源码证据";
    button.dataset.relation = id;
    button.addEventListener("click", () => showRow(row), {signal});
    li.append(button);
    list.append(li);
  }
  if (list.childElementCount !== shell.evidenceCount || !list.childElementCount) return;
  const viewport = canvas.parentElement!;
  viewport.after(list);
  const toolbar = shell.controls.parentElement!;
  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "view-alternative";
  toolbar.prepend(toggle);
  const viewBox = canvas.querySelector("svg")!.viewBox.baseVal;
  let preference: boolean | undefined;
  const update = () => {
    const compact = preference ?? readingFrame(viewBox.width, viewBox.height, root.clientWidth).compact;
    if (document.fullscreenElement === root) return;
    root.classList.toggle("compact", compact);
    toggle.setAttribute("aria-pressed",String(compact));
    toggle.textContent = compact ? "查看原图" : sequence ? "步骤列表" : "逐条读";
    list.hidden = !compact;
    viewport.hidden = compact;
    shell.controls.hidden = compact;
    if (compact && !root.classList.contains("compact-reading")) reset();
  };
  toggle.addEventListener("click", () => {
    preference = !root.classList.contains("compact");
    update();
    if (!preference) {
      shell.fit("read");
      const current = list.querySelector<HTMLButtonElement>("[aria-current=true]");
      if (current?.dataset.relation) rows.get(current.dataset.relation)?.querySelector("button")?.click();
    }
  }, {signal});
  const resize = new ResizeObserver(update);
  resize.observe(root);
  signal.addEventListener("abort", () => resize.disconnect(), {once:true});
  update();
}

function bindDiagramSelection(shell: DiagramShell): void {
  const {canvas,signal,root} = shell;
  const evidenceRows = figureRows(root);
  const detail = document.createElement("div");
  detail.className = "figure-detail";
  detail.hidden = true;
  detail.innerHTML = `<div aria-live="polite"><strong></strong><span></span></div>
    <button class="figure-jump" type="button"></button>
    <button class="icon-button" aria-label="取消选择" title="取消选择" type="button">${icon("close",16)}</button>`;
  root.append(detail);
  const jump = detail.querySelector<HTMLButtonElement>(".figure-jump")!;
  const sequence = root.classList.contains("diagram-kind-sequence");
  const messages: Array<() => void> = [];
  const steps = document.createElement("nav");
  steps.className = "step-buttons";
  steps.setAttribute("aria-label","时序讲解");
  const previous = document.createElement("button");
  const next = document.createElement("button");
  const position = document.createElement("output");
  let index = -1;
  if (sequence) {
    const start = document.createElement("button");
    start.type = previous.type = next.type = "button";
    start.className = "step-start";
    start.innerHTML = icon("route",16) + "分步讲解";
    start.title = "从第一步开始，按左右方向键切换步骤";
    start.onclick = () => advance(0);
    shell.controls.before(start);
    buttonGlyph(previous,"left","上一步");
    buttonGlyph(next,"right","下一步");
    previous.setAttribute("aria-keyshortcuts","ArrowLeft");
    next.setAttribute("aria-keyshortcuts","ArrowRight");
    previous.onclick = () => advance(index-1);
    next.onclick = () => advance(index+1);
    steps.append(previous,position,next);
    detail.prepend(steps);
  }
  function advance(to: number) {
    const control = document.activeElement;
    messages[to]?.();
    // The last step disables Next (and the first disables Previous). Keep
    // keyboard focus on the opposite control so the return trip still works.
    if (control === next && next.disabled) previous.focus({preventScroll:true});
    if (control === previous && previous.disabled) next.focus({preventScroll:true});
  }
  let selected: SVGElement | undefined;
  const clearSelection = () => {
    if (selected) {
      selected.classList.remove("selected");
      selected.setAttribute("aria-pressed","false");
    }
    selected = undefined;
    index = -1;
    root.classList.remove("stepping","tracing","compact-reading");
    root.querySelector(".figure-relations [aria-current]")?.removeAttribute("aria-current");
    for (const node of canvas.querySelectorAll(".step-party,.active-wire")) node.classList.remove("step-party","active-wire");
  };
  const reset = () => {
    if (selected?.dataset.evidenceToken && currentDocument &&
        location.hash.endsWith("?anchor=graph-" + selected.dataset.evidenceToken)) {
      history.replaceState(history.state,"",documentRoute(currentDocument.id));
    }
    clearSelection();
    detail.hidden = true;
  };
  detail.querySelector<HTMLButtonElement>(".icon-button")!.onclick = reset;
  const elements = canvas.querySelectorAll<SVGElement>("g.node, g.actor, [data-participant], [data-evidence-token]");
  for (const element of elements) {
    const message = element.dataset.evidenceToken;
    const key = message ?? element.dataset.participant
      ?? element.id.match(/(?:flowchart|state)-([A-Za-z0-9_]+)-/u)?.[1] ?? "";
    const row = evidenceRows.get(key);
    const text = normalizeDiagramText(element.textContent ?? "");
    element.tabIndex = 0;
    element.setAttribute("role","button");
    element.setAttribute("aria-label", message ? `关系 ${text} ${message}` : `节点 ${text}`);
    element.setAttribute("aria-pressed","false");
    const messageIndex = sequence && message ? messages.length : -1;
    const lineId = element.querySelector("[data-id]")?.getAttribute("data-id");
    const wire = lineId && message
      ? [...canvas.querySelectorAll<SVGElement>("path[id]")].find(path => path.id.endsWith("-" + lineId))
      : null;
    const activate = (fromTable = false) => {
      const compactItem = message && root.classList.contains("compact")
        ? root.querySelector<HTMLButtonElement>(`[data-relation="${message}"]`) : null;
      if (fromTable && !compactItem && root.classList.contains("compact")) {
        root.querySelector<HTMLButtonElement>(".view-alternative")?.click();
      }
      clearSelection();
      if (message && row) rememberRelation(message,true);
      selected = element;
      selected.classList.add("selected");
      selected.setAttribute("aria-pressed","true");
      detail.hidden = false;
      const heading = detail.querySelector("strong")!;
      heading.textContent = message ? `${message} · ${text}` : text;
      detail.querySelector("span")!.textContent = row?.cells[message ? 3 : 1]?.textContent ?? "";
      if (message && row && !sequence) {
        const ends = row.cells[1].textContent.trim().split(" → ");
        const labels = ends.map(id => evidenceRows.get(id)?.cells[2]?.textContent ?? id);
        heading.textContent = labels.join(" → ") + " · " + text;
        if (wire) {
          root.classList.add("tracing");
          wire.classList.add("active-wire");
          for (const node of canvas.querySelectorAll("g.node")) {
            const id = node.id.match(/(?:flowchart|state)-([A-Za-z0-9_]+)-/u)?.[1];
            if (id && ends.includes(id)) node.classList.add("step-party");
          }
        }
      }
      index = messageIndex;
      steps.hidden = index < 0;
      if (index >= 0 && row) {
        root.classList.add("stepping");
        previous.disabled = index === 0;
        next.disabled = index === messages.length - 1;
        position.value = `${index+1} / ${messages.length}`;
        const parties = row.cells[1].textContent.trim().split(" → ");
        for (const node of canvas.querySelectorAll<SVGElement>("[data-participant]")) {
          if (parties.includes(node.dataset.participant!)) node.classList.add("step-party");
        }
        const names = parties.map(id => evidenceRows.get(id)?.cells[2].textContent ?? id);
        heading.textContent = names.join(" → ") + " · " + text;
      }
      jump.hidden = !row;
      jump.textContent = message ? "定位证据 ↓" : "定位源码 ↓";
      jump.onclick = () => { if (row) showRow(row); };
      if (compactItem) {
        root.classList.add("compact-reading");
        compactItem.setAttribute("aria-current","true");
        compactItem.scrollIntoView({block:"center",behavior:scrollBehavior()});
        if (fromTable) compactItem.focus({preventScroll:true});
        return;
      }
      if (index >= 0) {
        const bounds = element.getBoundingClientRect();
        const view = canvas.parentElement!.getBoundingClientRect();
        if (bounds.left < view.left || bounds.right > view.right || bounds.top < view.top || bounds.bottom > view.bottom) {
          shell.focusElement(element);
        }
        if (!document.fullscreenElement) {
          const target = element.getBoundingClientRect();
          const top = document.querySelector(".topbar")!.getBoundingClientRect().bottom + 24;
          const bottom = Math.min(innerHeight - 12,detail.getBoundingClientRect().top) - 48;
          if (target.top < top || target.bottom > bottom || fromTable) {
            element.scrollIntoView({block:"center",behavior:scrollBehavior()});
          }
        }
      } else if (fromTable) {
        const box = element.getBoundingClientRect();
        const view = canvas.parentElement!.getBoundingClientRect();
        if (box.left < view.left || box.right > view.right || box.top < view.top || box.bottom > view.bottom) {
          shell.focusElement(element);
        }
        const canShowFullFigure = root.offsetHeight < innerHeight - 100;
        (canShowFullFigure ? root : element).scrollIntoView({block:"center",behavior:scrollBehavior()});
      }
    };
    if (messageIndex >= 0) messages.push(activate);
    if (row) addRowLink(row,key,() => activate(true));
    element.addEventListener("click", () => activate(), {signal});
    wire?.addEventListener("click", event => {event.stopPropagation(); activate();}, {signal});
    // Mermaid emits the line just after its message label. Both select the same evidence.
    const line = element.nextElementSibling;
    if (sequence && message && line?.matches(".messageLine0,.messageLine1")) {
      line.addEventListener("click", () => activate(), {signal});
    }
    element.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    }, {signal});
  }
  addRelationView(shell,evidenceRows,reset);
  root.addEventListener("keydown",event => {
    if (event.key === "Escape") reset();
    if (index < 0 || event.target === canvas.parentElement || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      advance(index + (event.key === "ArrowRight" ? 1 : -1));
    }
  },{signal});
  canvas.addEventListener("click",event => {
    if (event.target instanceof Element && !event.target.closest("g.node, g.actor, [data-participant], [data-evidence-token], .messageLine0, .messageLine1")) reset();
  },{signal});
}

function scrollBehavior(): ScrollBehavior {
  return matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth";
}

function rememberRelation(key: string, graph: boolean): void {
  if (currentDocument && /^E-[A-Z0-9]+-\d{2}$/u.test(key)) {
    history.replaceState(history.state,"",documentRoute(currentDocument.id) + "?anchor=" + (graph ? "graph-" : "") + key);
  }
}

function showRow(row: HTMLElement): void {
  if (document.fullscreenElement) {
    void document.exitFullscreen().then(() => showRow(row));
    return;
  }
  showContainingSection(row);
  const key = row.querySelector<HTMLButtonElement>(".row-ref")?.textContent;
  const section = row.closest("details.sources");
  const edge = key && section && currentDocument && relationsFor(currentDocument).get(key);
  if (edge && currentDocument) {
    rememberRelation(edge.id,false);
    const card = relationCard(edge,currentDocument.id);
    section.querySelector(".relation-card")?.remove();
    section.querySelector("summary")!.after(card);
    card.querySelector<HTMLAnchorElement>(".to-row")!.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      history.replaceState(history.state,"",card.querySelector<HTMLAnchorElement>(".to-row")!.hash);
      highlightRow(row);
    };
    card.querySelector<HTMLAnchorElement>(".to-graph")!.onclick = event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      row.querySelector<HTMLButtonElement>(".row-ref")!.click();
    };
    card.focus({preventScroll:true});
    card.scrollIntoView({behavior:scrollBehavior(),block:"center"});
    return;
  }
  highlightRow(row);
}

function highlightRow(row: HTMLElement): void {
  row.scrollIntoView({behavior:scrollBehavior(),block:"center"});
  row.classList.add("evidence-highlight");
  window.setTimeout(() => row.classList.remove("evidence-highlight"),2400);
}

function locateEvidence(token: string, view: "graph" | "row" | "card" = "card"): void {
  for (const row of article.querySelectorAll<HTMLTableRowElement>("tbody tr")) {
    if (row.cells[0]?.textContent?.trim() === token) {
      const button = row.querySelector<HTMLButtonElement>(".row-ref");
      if (!button && !row.closest(".edge-table") && currentDocument?.frontmatter.diagramId) continue;
      if (view === "graph" && button) button.click();
      else if (view === "row") {
        showContainingSection(row);
        button?.focus({preventScroll:true});
        highlightRow(row);
      } else showRow(row);
      return;
    }
  }
}

let searchScope = "maps";
let activeResult = 0;
function chooseResult(index: number, scroll = true): void {
  const choices = [...searchResults.querySelectorAll<HTMLAnchorElement>("a")];
  activeResult = (index + choices.length) % (choices.length || 1);
  for (const [i, link] of choices.entries()) link.setAttribute("aria-selected",String(i === activeResult));
  const choice = choices[activeResult];
  if (!choice) {
    searchInput.removeAttribute("aria-activedescendant");
    return;
  }
  searchInput.setAttribute("aria-activedescendant",choice.id);
  if (scroll) choice.scrollIntoView({block:"nearest"});
}

function renderSearch(): void {
  const query = searchInput.value.trim();
  const saved = [...favorites].reverse().map(id => documentById.get(id)!).filter(Boolean);
  const byCase = searchScope === "cases";
  const byFlow = searchScope === "flows";
  const entries: readonly (FlowDocument | ReadingCase | typeof flowScenarios[number])[] = byFlow ? flowScenarios : byCase ? cases
    : searchScope === "saved" ? saved : searchScope === "all" ? documents : maps;
  searchInput.placeholder = byFlow ? "搜索推演、错误码或步骤编号" : byCase ? "搜索情境、条件或返回字段" : "搜索专题、文件、符号或证据编号";
  const matches = query ? rankedMatches(entries,query) : searchScope === "maps"
    ? [...topics.map(t => documentById.get(t.id)!).filter(Boolean), ...maps.filter(m => !topics.some(t => t.id === m.id))]
    : entries;
  for (const button of finder.querySelectorAll<HTMLButtonElement>("[data-search-scope]")) {
    button.setAttribute("aria-pressed",String(button.dataset.searchScope === searchScope));
  }
  const tools = searchScope==="maps" && /^wakeflow_\w+$/iu.test(query)
    ? toolNames.filter(name=>name.includes(query.toLowerCase())) : [];
  requiredElement("search-count").textContent = (matches.length+tools.length) + (byFlow || byCase || tools.length ? " 项" : " 篇");
  searchResults.replaceChildren();
  for (const [index,name] of tools.entries()) {
    const link=document.createElement("a");
    link.href="#/tools/"+name;
    link.id="found-"+index;
    link.setAttribute("role","option");
    link.innerHTML=icon("tool",17)+"<div><strong></strong><small>工具合同 · 操作、角色与登记位置</small></div>"+icon("arrow",16);
    link.querySelector("strong")!.textContent=name;
    link.onclick=()=>finder.close();
    link.onpointermove=()=>chooseResult(index,false);
    searchResults.append(link);
  }
  if (!matches.length && !tools.length) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = searchScope === "saved" && !saved.length
      ? "还没有收藏。在文档标题上方点书签即可收藏。"
      : byCase || byFlow ? "没有匹配的情境，试试关键词或切换到当前图谱。" : "没有匹配的文档，试试专题名或文件名。";
    searchResults.append(empty);
  }
  matches.forEach((item,position) => {
    const index = position + tools.length;
    const link = document.createElement("a");
    const edge = query.match(/^E-[A-Z0-9]+-\d{2}$/iu)?.[0].toUpperCase();
    const anchor = "anchor" in item ? item.anchor : "body" in item && edge && containsEdge(item.body,edge) ? edge : "";
    link.href = "flowUrl" in item ? item.flowUrl + (edge && item.steps.includes(edge) ? "/"+edge : "")
      : "anchor" in item ? caseRoute(item) :
      documentRoute(item.id) + (anchor ? "?anchor=" + encodeURIComponent(anchor) : "");
    link.setAttribute("role","option");
    link.id = "found-" + index;
    link.innerHTML = icon(byFlow || byCase ? "branch" : favorites.has(item.id) ? "bookmark" : "page",17) + "<div><strong></strong><small></small></div>" + icon("arrow",16);
    link.querySelector("strong")!.textContent = item.title;
    link.querySelector("small")!.textContent = "context" in item ? item.context : item.relativePath;
    link.onclick = () => {
      finder.close();
      if (location.hash === link.hash && anchor && !byCase) revealAnchor(anchor);
    };
    link.onpointermove = () => {if (activeResult !== index) chooseResult(index,false);};
    searchResults.append(link);
  });
  searchResults.scrollTop = 0;
  chooseResult(0,false);
}

function openFinder(scope: string): void {
  closeMobileSidebar();
  closeContext();
  searchScope = scope;
  searchInput.value = "";
  renderSearch();
  finder.showModal();
  searchInput.focus();
}

function closeMobileSidebar(): void {
  sidebar.classList.remove("open");
  mainContent.inert = false;
  context.inert = false;
  document.querySelector<HTMLElement>(".topbar")!.inert = false;
  scrim.hidden = true;
  menuToggle.setAttribute("aria-expanded","false");
  menuToggle.setAttribute("aria-label", "打开图集导航");
}

function decodeRoutePart(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

async function renderRoute(force = false): Promise<void> {
  closeMobileSidebar();
  closeContext();
  const route = location.hash || "#/home";
  const prefix = "#/doc/";
  const key = route.split("/")[1];
  if (key==="delivery" || key==="flows" || key==="tools") {
    const guide = key==="tools" ? guidedPages.tools : guidedPages.flows;
    const chosen = key==="delivery" ? "delivery" : route.split("/")[2];
    const flow = key==="tools" ? undefined : simulations.find(item=>item.key===chosen) ?? simulations[0];
    const page = documentById.get(flow?.pageId ?? guide.id)!;
    const generation = ++renderGeneration;
    destroyDiagramViews();
    currentDocument=null;
    setActiveNavigation(null);
    document.title = (flow ? flow.label + "推演" : guide.label)+" · Wakeflow";
    article.replaceChildren();
    try {
      const {mountTrace,mountToolGuide} = await import("./field-guide");
      if (generation!==renderGeneration) return;
      const options = {page,simulations,copy:copyCurrentLink,resolve:(path:string)=>resolveDocumentLink(page.id,path)};
      if (flow) await mountTrace(article,{...options,count:flowScenarios.length,search:()=>openFinder("flows")},flow,()=>generation===renderGeneration);
      else mountToolGuide(article,options);
      if (generation!==renderGeneration) return;
    } catch {
      if (generation!==renderGeneration) return;
      const fallback = document.createElement("a");
      fallback.href = documentRoute(page.id);
      fallback.textContent = "未能加载交互视图，继续阅读专题原文";
      article.replaceChildren(fallback);
    }
    mainContent.focus({preventScroll:true});
    window.scrollTo({top:0,behavior:"instant"});
    return;
  }
  if (!route.startsWith(prefix)) {
    renderHome(route.startsWith("#/cases"));
    return;
  }
  const [pathPart, anchorPart] = route.slice(prefix.length).split("?anchor=", 2);
  const id = decodeRoutePart(pathPart ?? "");
  const item = documentById.get(id);
  if (item === undefined) {
    renderGeneration += 1;
    destroyDiagramViews();
    currentDocument = null;
    setActiveNavigation(null);
    article.innerHTML = '<h1>未找到文档</h1><p><a href="#/home">返回图谱首页</a></p>';
    return;
  }
  if (force || currentDocument !== item || !anchorPart || article.dataset.ready !== id || id === "README") {
    delete article.dataset.ready;
    await renderDocument(item);
    if (currentDocument !== item || route !== location.hash) return;
    if (id === "02-file-review-index") {
      const {mountModuleBrowser} = await import("./module-browser");
      if (currentDocument !== item || route !== location.hash) return;
      selectModule = mountModuleBrowser(article,maps);
    }
    article.dataset.ready = id;
  }
  if (anchorPart) revealAnchor(decodeRoutePart(anchorPart));
}

function revealAnchor(target: string): void {
  if (target.startsWith("file:") && selectModule) {
    selectModule(target.slice(5));
    return;
  }
  const reference = target.match(/^(?:(graph|row)-)?(E-[A-Z0-9]+-\d{2})$/u);
  if (reference) {
    const [,view,key] = reference;
    locateEvidence(key,view === "graph" || view === "row" ? view : "card");
    return;
  }
  const section = document.getElementById(target);
  if (!section || !article.contains(section)) return;
  if (section instanceof HTMLInputElement && section.matches(".case-options input[type=radio]")) {
    const panel = section.closest<HTMLElement>(".case-study")!;
    if (panel.querySelector<HTMLElement>(".case-body")!.hidden) panel.querySelector("button")!.click();
    if (!section.checked) section.click();
    panel.scrollIntoView({block:"center",behavior:scrollBehavior()});
    return;
  }
  showContainingSection(section);
  section.scrollIntoView();
}

menuToggle.innerHTML = icon("menu",20);
const closeNav = requiredElement<HTMLButtonElement>("nav-close");
closeNav.innerHTML = icon("close");
menuToggle.onclick = () => {
  if (sidebar.classList.contains("open")) return closeMobileSidebar();
  closeContext();
  sidebar.classList.add("open");
  mainContent.inert = true;
  context.inert = true;
  document.querySelector<HTMLElement>(".topbar")!.inert = true;
  menuToggle.setAttribute("aria-expanded","true");
  menuToggle.setAttribute("aria-label","关闭图集导航");
  scrim.hidden = false;
  closeNav.focus({preventScroll:true});
};
closeNav.onclick = scrim.onclick = () => {
  closeMobileSidebar();
  menuToggle.focus();
};
navigation.addEventListener("click", event => {
  if (event.target instanceof Element && event.target.closest("a")) closeMobileSidebar();
});
matchMedia("(max-width: 900px)").addEventListener("change",closeMobileSidebar);
themeToggle.onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
const searchOpen = requiredElement<HTMLButtonElement>("search-open");
searchOpen.innerHTML = `${icon("search",17)} <span>搜索图谱</span><kbd>${/Mac|iPhone|iPad/u.test(navigator.platform) ? "⌘" : "Ctrl"} K</kbd>`;
searchOpen.onclick = () => openFinder("maps");
const savedOpen = requiredElement<HTMLButtonElement>("saved-open");
savedOpen.innerHTML = icon("bookmark");
savedOpen.onclick = () => openFinder("saved");
finder.querySelector(".search-wrap")!.insertAdjacentHTML("afterbegin",icon("search",20));
requiredElement("finder-close").onclick = () => finder.close();
finder.onclick = event => {
  if (event.target === finder) {
    const box = finder.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) finder.close();
  }
};
for (const button of finder.querySelectorAll<HTMLButtonElement>("[data-search-scope]")) {
  button.onclick = () => {
    searchScope = button.dataset.searchScope ?? "maps";
    renderSearch();
    searchInput.focus();
  };
}
searchInput.addEventListener("input",renderSearch);
searchInput.addEventListener("keydown", event => {
  if (event.isComposing) return;
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    chooseResult(activeResult + (event.key === "ArrowDown" ? 1 : -1));
  } else if (event.key === "Enter") {
    event.preventDefault();
    searchResults.querySelectorAll("a")[activeResult]?.click();
  } else if (event.key === "Escape") {
    event.preventDefault();
    finder.close();
  }
});
document.addEventListener("keydown", event => {
  if (event.isComposing || event.defaultPrevented || document.fullscreenElement) return;
  const editable = event.target instanceof Element && event.target.closest("input,textarea,[contenteditable]");
  if (((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") || (event.key === "/" && !editable)) {
    event.preventDefault();
    if (!finder.open) openFinder("maps");
    else searchInput.focus();
  } else if (event.key === "Escape" && !finder.open) {
    if (sidebar.classList.contains("open")) {
      closeMobileSidebar();
      menuToggle.focus();
    }
    closeContext();
  }
});
document.addEventListener("click", event => {
  if (event.target instanceof Element && !event.target.closest("#context-panel,#outline-toggle")) closeContext();
});
const backTop = requiredElement<HTMLButtonElement>("back-top");
backTop.innerHTML = icon("arrow",18);
backTop.onclick = () => {
  mainContent.focus({preventScroll:true});
  window.scrollTo({top:0,behavior:scrollBehavior()});
};

function markOutline(): void {
  backTop.hidden = window.scrollY < window.innerHeight * .8;
  if (!currentDocument || context.offsetParent === null) return;
  const headings = [...article.querySelectorAll<HTMLHeadingElement>("h2[id],h3[id],h4[id]")];
  const index = headings.findLastIndex(h => h.getClientRects().length > 0 && h.getBoundingClientRect().top < 140);
  [...tableOfContents.children].forEach((entry,i) => entry.classList.toggle("active",i === index));
}

let scrollFrame = 0;
window.addEventListener("scroll", () => {
  if (!scrollFrame) scrollFrame = requestAnimationFrame(() => {
    scrollFrame = 0;
    markOutline();
  });
}, {passive:true});
window.addEventListener("hashchange", () => void renderRoute());

initializeTheme();
renderNavigation();
void renderRoute();
