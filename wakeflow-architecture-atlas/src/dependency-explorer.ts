import cytoscape from "cytoscape";
import elk from "cytoscape-elk";
import {icon} from "./atlas-visuals";
import type {Relation} from "./reader-state";
import {fileRoute} from "./evidence-view";

cytoscape.use(elk);

type ExplorerTheme = "light" | "dark";
type FocusMode = "overview" | "all" | "neighborhood" | "upstream" | "downstream";
type RelationKind = "import" | "contract";
type NodeKind = "root" | "shared" | "host-entry" | "domain" | "host-impl" | "generated";

interface DependencyGroup {
  readonly id: string;
  readonly label: string;
  readonly parentId?: string;
  readonly kind: NodeKind;
}

interface DependencyNode {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly path: string;
  readonly evidenceId?: string;
  readonly sourceKind: string;
  readonly groupId?: string;
  readonly groupLabel: string;
  readonly kind: NodeKind;
}

interface DependencyEdge {
  readonly id: string;
  readonly source: string;
  readonly target: string;
  readonly relation: string;
  readonly evidenceId?: string;
  readonly kind: RelationKind;
}

interface DependencyGraphModel {
  readonly groups: readonly DependencyGroup[];
  readonly nodes: readonly DependencyNode[];
  readonly edges: readonly DependencyEdge[];
}

export interface DependencyExplorerSelection {
  readonly kind: "节点" | "关系";
  readonly title: string;
  readonly summary: string;
  readonly evidenceToken?: string;
}

export interface DependencyExplorerOptions {
  readonly source: string;
  readonly relations: ReadonlyMap<string,Relation>;
  readonly selectRelation: (token: string | null) => void;
  readonly filePaths?: Readonly<Record<string, string>>;
  readonly theme: ExplorerTheme;
  readonly onLocateEvidence: (token: string) => void;
}

export interface DependencyExplorerHandle {
  readonly root: HTMLElement;
  hasElement(key: string): boolean;
  reveal(key: string): void;
  destroy(): void;
}

export async function mountDependencyExplorer(
  host: HTMLElement,
  options: DependencyExplorerOptions,
): Promise<DependencyExplorerHandle> {
  const model = parseMermaidDependencyGraph(options.source, options.filePaths);
  if (model.nodes.length === 0) throw new Error("未从 Mermaid 源图中解析出文件节点。");

  host.className = "dependency-explorer";
  host.innerHTML = `
    <header class="dependency-explorer-header">
      <span class="figure-label">${icon("tree",16)} 文件依赖</span>
      <div class="dependency-count" aria-live="polite"></div>
      <button type="button" class="import-switch">逐条读</button>
    </header>
    <div class="dependency-toolbar" aria-label="文件依赖图控制栏">
      <label class="dependency-search">
        <span>查找文件</span>
        <input type="search" placeholder="文件、路径、符号或编号" autocomplete="off" />
      </label>
      <label class="dependency-filter">
        <span>关系</span>
        <select>
          <option value="all">全部关系</option>
          <option value="import">普通导入</option>
          <option value="contract">合同与生成边</option>
        </select>
      </label>
      <fieldset class="dependency-focus-controls">
        <legend>聚焦范围</legend>
        <button type="button" data-focus-mode="overview" class="active">入口概览</button>
        <button type="button" data-focus-mode="all">全图</button>
        <button type="button" data-focus-mode="neighborhood" disabled>相邻</button>
        <button type="button" data-focus-mode="upstream" disabled>上游</button>
        <button type="button" data-focus-mode="downstream" disabled>下游</button>
      </fieldset>
      <div class="dependency-view-controls">
        <button type="button" data-graph-action="less" aria-label="缩小依赖图" title="缩小">${icon("minus",16)}</button>
        <button type="button" data-graph-action="more" aria-label="放大依赖图" title="放大">${icon("plus",16)}</button>
        <button type="button" data-graph-action="layout" aria-label="重新布局" title="重新布局">${icon("sliders",16)}</button>
        <button type="button" data-graph-action="fit" aria-label="适配视图" title="适配视图">${icon("target",16)}</button>
        <button type="button" data-graph-action="fullscreen" aria-label="全屏" title="全屏">${icon("expand",16)}</button>
      </div>
    </div>
    <div class="import-results" hidden></div>
    <div class="import-list" hidden></div>
    <div class="import-pager" hidden>
      <button type="button" aria-label="上一条引用">${icon("left",16)}</button>
      <output></output>
      <button type="button" aria-label="下一条引用">${icon("right",16)}</button>
      <button type="button">恢复全图</button>
    </div>
    <div class="dependency-workspace">
      <div class="dependency-canvas-wrap">
        <div class="dependency-loading" role="status">ELK 正在计算正交布局…</div>
        <div class="dependency-canvas" role="application" tabindex="0" aria-label="交互式 TypeScript 文件依赖图"></div>
        <p class="dependency-canvas-hint">拖动画布 · Ctrl / ⌘ + 滚轮缩放 · 点选文件查看关联</p>
      </div>
      <aside class="dependency-inspector" aria-label="所选文件或关系的审阅信息">
        <p class="dependency-inspector-kind">尚未选择</p>
        <h4>选择文件或关系</h4>
        <p class="dependency-inspector-summary">你将看到所属边界、入站/出站关系以及可定位的证据编号。</p>
        <dl></dl>
        <button type="button" class="dependency-evidence-button" disabled>定位边级证据</button>
      </aside>
    </div>
    <footer class="dependency-legend">
      <div class="dependency-legend-items" aria-label="节点分组图例"></div>
      <dl class="dependency-terms">
        <div><dt>相邻</dt><dd>当前文件及与它直接相连的一层文件。</dd></div>
        <div><dt>上游/下游</dt><dd>分别表示依赖当前文件、以及被当前文件依赖的方向。</dd></div>
        <div><dt>线型</dt><dd>实线包含值导入，虚线只导入类型。选中后可核对成员。</dd></div>
        <div><dt>证据编号</dt><dd>选择文件或连线可以跳到下方证据表。</dd></div>
      </dl>
    </footer>
  `;

  const canvas = requiredChild<HTMLElement>(host, ".dependency-canvas");
  const loading = requiredChild<HTMLElement>(host, ".dependency-loading");
  const count = requiredChild<HTMLElement>(host, ".dependency-count");
  const search = requiredChild<HTMLInputElement>(host, ".dependency-search input");
  const results = requiredChild<HTMLElement>(host,".import-results");
  const list = requiredChild<HTMLElement>(host,".import-list");
  const toggle = requiredChild<HTMLButtonElement>(host,".import-switch");
  const pager = requiredChild<HTMLElement>(host,".import-pager");
  const [previous,next,restore] = pager.querySelectorAll("button");
  const evidence = new Map(model.nodes.map(node => {
    const edge = model.edges.find(e => e.source === node.id || e.target === node.id);
    const data = edge && options.relations.get(edge.id);
    return [node.id,edge?.source === node.id ? data?.from : data?.to];
  }));
  const relationFilter = requiredChild<HTMLSelectElement>(host, ".dependency-filter select");
  const inspectorKind = requiredChild<HTMLElement>(host, ".dependency-inspector-kind");
  const inspectorTitle = requiredChild<HTMLElement>(host, ".dependency-inspector h4");
  const inspectorSummary = requiredChild<HTMLElement>(host, ".dependency-inspector-summary");
  const inspectorList = requiredChild<HTMLDListElement>(host, ".dependency-inspector dl");
  const evidenceButton = requiredChild<HTMLButtonElement>(host, ".dependency-evidence-button");
  const fullscreenButton = requiredChild<HTMLButtonElement>(host, "[data-graph-action='fullscreen']");
  const focusButtons = [...host.querySelectorAll<HTMLButtonElement>("[data-focus-mode]")];
  renderLegend(requiredChild<HTMLElement>(host, ".dependency-legend-items"), model);
  search.value = "";
  relationFilter.value = "all";
  relationFilter.parentElement!.hidden = !model.edges.some(edge => edge.kind === "contract");

  const cy = cytoscape({
    container: canvas,
    elements: createElements(model),
    style: createStyles(options.theme),
    minZoom: 0.22,
    maxZoom: 3.5,
    selectionType: "single",
    boxSelectionEnabled: false,
    userZoomingEnabled: false,
  });

  function zoom(factor: number, x = cy.width()/2, y = cy.height()/2): void {
    cy.zoom({level: cy.zoom()*factor, renderedPosition: {x,y}});
  }
  const wheelZoom = (event: WheelEvent) => {
    if (!event.ctrlKey && !event.metaKey && document.fullscreenElement !== host) return;
    event.preventDefault();
    const bounds = canvas.getBoundingClientRect();
    zoom(Math.exp(-Math.max(-100, Math.min(100,event.deltaY))*.003),event.clientX-bounds.left,event.clientY-bounds.top);
  };
  canvas.addEventListener("wheel",wheelZoom,{passive:false});
  requiredChild<HTMLButtonElement>(host,"[data-graph-action='less']").onclick = () => zoom(1/1.2);
  requiredChild<HTMLButtonElement>(host,"[data-graph-action='more']").onclick = () => zoom(1.2);
  let destroyed = false;
  let focusMode: FocusMode = "all";
  let activeNodeId: string | null = null;
  let selectedEvidenceToken: string | null = null;
  let fullscreenFitTimer: number | null = null;
  let resizeFitTimer: number | null = null;
  let layoutReady = false;
  const fullPositions = new Map<string, cytoscape.Position>();

  function fitVisible(): void {
    if (selectedEvidenceToken && cy.getElementById(selectedEvidenceToken).isEdge()) {
      focusPair(cy.getElementById(selectedEvidenceToken));
      return;
    }
    const visible = cy.elements().not(".is-filtered, .is-context-muted");
    if (focusMode === "all") cy.fit(visible, 30);
    else fitElements(cy, visible);
  }

  const resizeObserver = new ResizeObserver(() => {
    cy.resize();
    if (!layoutReady || destroyed) return;
    if (resizeFitTimer !== null) window.clearTimeout(resizeFitTimer);
    resizeFitTimer = window.setTimeout(() => {
      if (destroyed) return;
      fitVisible();
    }, 120);
  });
  resizeObserver.observe(canvas);

  function updateCount(): void {
    const visibleEdges = cy.edges().not(".is-filtered, .is-context-muted").length;
    const fileNodes = cy.nodes().filter((node) => !Boolean(node.data("isGroup")));
    const mutedNodes = fileNodes.filter(".is-context-muted").length;
    const focusDescription = mutedNodes > 0 ? ` · 聚焦 ${model.nodes.length - mutedNodes} 个文件` : "";
    count.textContent = !list.hidden ? `${model.edges.length} 条关系`
      : selectedEvidenceToken && !activeNodeId ? selectedEvidenceToken + " · 2 个文件"
      : `${model.nodes.length} 个文件 · ${visibleEdges} 条可见关系${focusDescription}`;
  }

  function updateFocusButtons(): void {
    for (const button of focusButtons) {
      const mode = button.dataset.focusMode as FocusMode;
      const active = mode === focusMode && !(selectedEvidenceToken && !activeNodeId);
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
      button.disabled = mode !== "overview" && mode !== "all" && activeNodeId === null;
    }
  }

  function setInspector(
    selection: DependencyExplorerSelection | null,
    rows: readonly [string, string][] = [],
  ): void {
    inspectorList.replaceChildren();
    host.classList.toggle("pair-view",selection?.kind === "关系");
    pager.hidden = selection?.kind !== "关系";
    if (selection?.kind !== "关系") options.selectRelation(null);
    requiredChild<HTMLElement>(host, ".dependency-inspector").scrollTop = 0;
    if (selection === null) {
      host.classList.remove("has-selection");
      inspectorKind.textContent = "尚未选择";
      inspectorTitle.textContent = "选择文件或关系";
      inspectorSummary.textContent = "你将看到所属边界、入站/出站关系以及可定位的证据编号。";
      selectedEvidenceToken = null;
      evidenceButton.disabled = true;
      evidenceButton.textContent = "定位证据";
      return;
    }
    host.classList.add("has-selection");
    inspectorKind.textContent = selection.kind;
    inspectorTitle.textContent = selection.title;
    inspectorSummary.textContent = selection.summary;
    for (const [termValue, descriptionValue] of rows) {
      const term = document.createElement("dt");
      term.textContent = termValue;
      const description = document.createElement("dd");
      if (/^(src|tooling)\/[\w./-]+\.ts$/u.test(descriptionValue)) {
        const link = document.createElement("a");
        link.href = fileRoute(descriptionValue);
        link.textContent = descriptionValue;
        link.title = "查看完整静态上下游";
        description.append(link);
      } else description.textContent = descriptionValue;
      inspectorList.append(term, description);
    }
    selectedEvidenceToken = selection.evidenceToken ?? null;
    evidenceButton.disabled = selectedEvidenceToken === null;
    evidenceButton.textContent = selection.kind === "节点" ? "定位文件证据" : "定位边级证据";
  }

  function setFocusMode(nextMode: FocusMode, fit = true): void {
    const needsActiveNode = nextMode === "neighborhood" || nextMode === "upstream" || nextMode === "downstream";
    focusMode = needsActiveNode && activeNodeId === null ? "overview" : nextMode;
    if (focusMode === "overview") applyOverviewPositions(cy);
    else restoreFullPositions(cy, fullPositions);
    cy.elements().removeClass("is-context-muted narrow-link");
    if (focusMode === "overview" || (focusMode !== "all" && activeNodeId !== null)) {
      const keep = focusMode === "overview"
        ? collectOverviewIds(cy)
        : collectFocusIds(cy, activeNodeId as string, focusMode);
      cy.elements().forEach((element) => {
        element.toggleClass("is-context-muted", !keep.has(element.id()));
      });
      const links = cy.edges().not(".is-context-muted, .is-filtered");
      if (links.length === 1 && host.clientWidth < 540) {
        links.addClass("narrow-link");
        links.source().position({x:0,y:0});
        links.target().position({x:0,y:182});
      }
      if (fit) fitElements(cy, cy.elements().not(".is-context-muted, .is-filtered"));
    } else if (fit) {
      fitVisible();
    }
    updateFocusButtons();
    updateCount();
  }

  function clearSelection(fit = true): void {
    activeNodeId = null;
    cy.elements().unselect();
    setInspector(null);
    setFocusMode("all", fit);
  }

  function selectNode(node: cytoscape.NodeSingular): void {
    displayList(false);
    results.hidden = true;
    search.value = "";
    activeNodeId = node.id();
    cy.elements().unselect();
    node.select();
    const incoming = node.incomers("edge").not(".is-filtered").length;
    const outgoing = node.outgoers("edge").not(".is-filtered").length;
    const selection: DependencyExplorerSelection = {
      kind: "节点",
      title: String(node.data("label")),
      summary: `${evidence.get(node.id())?.name ?? node.data("groupLabel")} · ${incoming} 条入站 / ${outgoing} 条出站`,
      evidenceToken: optionalString(node.data("evidenceId")),
    };
    setInspector(selection, [
      ["路径", String(node.data("path"))],
      ["符号", evidence.get(node.id())?.ref.split("#")[1] ?? "见节点表"],
      ["职责", evidence.get(node.id())?.effect ?? String(node.data("sourceKind"))],
      ["边界", String(node.data("groupLabel"))],
      ["文件证据", optionalString(node.data("evidenceId")) ?? "未标注"],
    ]);
    setFocusMode(focusMode === "all" || focusMode === "overview" ? "neighborhood" : focusMode);
  }

  function selectEdge(edge: cytoscape.EdgeSingular, remember = true): void {
    displayList(false);
    results.hidden = true;
    activeNodeId = null;
    focusMode = "all";
    restoreFullPositions(cy, fullPositions);
    search.value = "";
    cy.elements().removeClass("is-context-muted narrow-link");
    const source = edge.source();
    const target = edge.target();
    cy.elements().unselect();
    edge.select();
    const data = options.relations.get(edge.id());
    if (remember) options.selectRelation(edge.id());
    const index = model.edges.findIndex(item => item.id === edge.id());
    previous.disabled = index <= 0;
    next.disabled = index === model.edges.length - 1;
    pager.querySelector("output")!.value = `引用 ${index+1} / ${model.edges.length}`;
    previous.onclick = () => selectEdge(cy.getElementById(model.edges[index-1].id));
    next.onclick = () => selectEdge(cy.getElementById(model.edges[index+1].id));
    restore.onclick = () => clearSelection();
    const selection: DependencyExplorerSelection = {
      kind: "关系",
      title: String(edge.data("relation")),
      summary: `${String(source.data("label"))} → ${String(target.data("label"))}`,
      evidenceToken: optionalString(edge.data("evidenceId")),
    };
    setInspector(selection, [
      ["起点", String(source.data("path"))],
      ["终点", String(target.data("path"))],
      ["依据", data?.basis.replaceAll("`","") ?? String(edge.data("relation"))],
      ["测试", data?.coverage ?? "见证据表"],
      ["边证据", optionalString(edge.data("evidenceId")) ?? "未标注"],
    ]);
    updateFocusButtons();
    focusPair(edge);
    updateCount();
  }

  function focusPair(edge: cytoscape.EdgeSingular): void {
    // Keep the complete pair legible even if the original edge spans many layers.
    const pair = edge.connectedNodes();
    const vertical = cy.width() < 500;
    cy.elements().not(pair.union(edge)).addClass("is-context-muted");
    edge.source().position({x:0,y:0});
    edge.target().position(vertical ? {x:0,y:182} : {x:374,y:0});
    fitElements(cy,pair,24);
  }

  function applyRelationFilter(): void {
    const value = relationFilter.value;
    cy.edges().forEach((edge) => {
      edge.toggleClass("is-filtered", value !== "all" && edge.data("kind") !== value);
    });
    if (activeNodeId !== null) setFocusMode(focusMode, false);
    updateCount();
  }

  function applySearch(): void {
    const query = search.value.trim().toLocaleLowerCase("zh-CN");
    results.replaceChildren();
    results.hidden = !query;
    if (!query) return;
    for (const node of model.nodes) {
      const symbol = evidence.get(node.id)?.ref.split("#")[1] ?? "";
      if (![node.label,node.path,symbol,node.id].some(s => s.toLowerCase().includes(query))) continue;
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = [node.id,node.shortLabel,symbol].filter(Boolean).join(" · ");
      button.onclick = () => selectNode(cy.getElementById(node.id));
      results.append(button);
    }
    for (const edge of model.edges) {
      const data = options.relations.get(edge.id);
      if (![edge.id,data?.basis ?? ""].some(value => value.toLowerCase().includes(query))) continue;
      results.append(edgeButton(edge));
    }
    if (!results.childElementCount) results.textContent = "本图没有匹配的文件、符号或关系。";
  }

  function edgeButton(edge: DependencyEdge) {
    const button = document.createElement("button");
    button.type = "button";
    const label = document.createElement("small");
    label.textContent = edge.id + " · " + edge.relation;
    const name = (id: string) => model.nodes.find(n => n.id === id)?.shortLabel ?? id;
    button.append(label,name(edge.source) + " → " + name(edge.target));
    button.onclick = () => selectEdge(cy.getElementById(edge.id));
    return button;
  }
  list.append(...model.edges.map(edgeButton));

  function displayList(active:boolean) {
    host.classList.toggle("show-import-list",active);
    list.hidden = !active;
    toggle.setAttribute("aria-pressed",String(active));
    toggle.textContent = active ? "查看画布" : "逐条读";
    updateCount();
  }
  toggle.onclick = () => {
    search.value = "";
    applySearch();
    displayList(Boolean(list.hidden));
  };

  async function runLayout(): Promise<void> {
    layoutReady = false;
    loading.hidden = false;
    cy.elements().removeClass("is-context-muted");
    await runElkLayout(cy);
    if (destroyed) return;
    captureFullPositions(cy, fullPositions);
    layoutReady = true;
    loading.hidden = true;
    setFocusMode(focusMode, true);
  }

  cy.on("tap", "node", (event) => {
    const node = event.target as cytoscape.NodeSingular;
    if (Boolean(node.data("isGroup"))) return;
    selectNode(node);
  });
  cy.on("tap", "edge", (event) => selectEdge(event.target as cytoscape.EdgeSingular));
  cy.on("mouseover", "edge", (event) => (event.target as cytoscape.EdgeSingular).addClass("is-hovered"));
  cy.on("mouseout", "edge", (event) => (event.target as cytoscape.EdgeSingular).removeClass("is-hovered"));
  cy.on("tap", (event) => {
    if (event.target === cy && (activeNodeId || selectedEvidenceToken)) clearSelection();
  });

  for (const button of focusButtons) {
    button.addEventListener("click", () => {
      const mode = button.dataset.focusMode as FocusMode;
      if (mode === "overview" || mode === "all") {
        search.value = "";
        results.hidden = true;
        activeNodeId = null;
        cy.elements().unselect();
        setInspector(null);
      }
      setFocusMode(mode);
    });
  }
  relationFilter.addEventListener("change", applyRelationFilter);
  search.addEventListener("input", applySearch);
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.isComposing && !results.hidden) results.querySelector("button")?.click();
    if (event.key !== "Escape") return;
    search.value = "";
    applySearch();
    search.blur();
  });
  evidenceButton.addEventListener("click", () => {
    if (selectedEvidenceToken !== null) options.onLocateEvidence(selectedEvidenceToken);
  });
  requiredChild<HTMLButtonElement>(host, "[data-graph-action='layout']")
    .addEventListener("click", () => void runLayout());
  requiredChild<HTMLButtonElement>(host, "[data-graph-action='fit']")
    .addEventListener("click", () => fitVisible());
  fullscreenButton.addEventListener("click", () => {
    if (document.fullscreenElement === host) void document.exitFullscreen();
    else void host.requestFullscreen();
  });
  canvas.addEventListener("keydown", (event) => {
    if (event.key === "Escape") clearSelection();
    if (event.key === "+" || event.key === "=") zoom(1.2);
    if (event.key === "-") zoom(1/1.2);
    if (event.key === "0") fitVisible();
  });

  const fullscreenListener = () => {
    const fullscreen = document.fullscreenElement === host;
    fullscreenButton.innerHTML = icon(fullscreen ? "shrink" : "expand",16);
    fullscreenButton.title = fullscreen ? "退出全屏" : "全屏";
    fullscreenButton.setAttribute("aria-label",fullscreenButton.title);
    const resizeAndFit = () => {
      if (destroyed) return;
      cy.resize();
      fitVisible();
    };
    requestAnimationFrame(() => requestAnimationFrame(resizeAndFit));
    if (fullscreenFitTimer !== null) window.clearTimeout(fullscreenFitTimer);
    fullscreenFitTimer = window.setTimeout(resizeAndFit, 180);
  };
  document.addEventListener("fullscreenchange", fullscreenListener);

  updateCount();
  updateFocusButtons();
  await runLayout();
  // On small screens show a legible, connected pair first. The full reference
  // list remains a single tap away. Mounting a second figure never changes URL.
  if (canvas.clientWidth < 540 && model.edges.length) {
    selectEdge(cy.getElementById(model.edges[0].id),false);
  }

  return {
    root: host,
    hasElement: key => cy.getElementById(key).length > 0,
    reveal: key => {
      search.value = "";
      applySearch();
      relationFilter.value = "all";
      applyRelationFilter();
      const element = cy.getElementById(key);
      cy.elements().unselect();
      if (element.isNode()) selectNode(element);
      if (element.isEdge()) {
        selectEdge(element);
      }
    },
    destroy: () => {
      canvas.removeEventListener("wheel",wheelZoom);
      destroyed = true;
      if (fullscreenFitTimer !== null) window.clearTimeout(fullscreenFitTimer);
      if (resizeFitTimer !== null) window.clearTimeout(resizeFitTimer);
      resizeObserver.disconnect();
      document.removeEventListener("fullscreenchange", fullscreenListener);
      cy.destroy();
    },
  };
}

function parseMermaidDependencyGraph(source: string, filePaths: Readonly<Record<string, string>> = {}): DependencyGraphModel {
  const groups = new Map<string, DependencyGroup>();
  const nodes = new Map<string, DependencyNode>();
  const edges: DependencyEdge[] = [];
  const groupStack: string[] = [];

  for (const rawLine of source.split("\n")) {
    const line = rawLine.trim();
    const groupMatch = line.match(/^subgraph\s+([A-Za-z0-9_]+)\["([^"]+)"\]$/u);
    if (groupMatch !== null) {
      const [, id, label] = groupMatch;
      if (id === undefined || label === undefined) continue;
      const parentId = groupStack.at(-1);
      groups.set(id, {id, label, parentId, kind: groupKind(id)});
      groupStack.push(id);
      continue;
    }
    if (line === "end") {
      groupStack.pop();
      continue;
    }
    const edgeMatch = line.match(/^([A-Za-z0-9_]+)\s+-->\|"([^"]+)"\|\s+([A-Za-z0-9_]+)$/u);
    if (edgeMatch !== null) {
      const [, sourceId, rawRelation, targetId] = edgeMatch;
      if (sourceId === undefined || rawRelation === undefined || targetId === undefined) continue;
      const evidenceId = rawRelation.match(/E-[A-Z0-9]+-[0-9]{2}/u)?.[0];
      const relation = rawRelation.replace(/^E-[A-Z0-9]+-[0-9]{2}\s*/u, "").trim();
      edges.push({
        id: evidenceId ?? `edge:${edges.length + 1}`,
        source: sourceId,
        target: targetId,
        relation,
        evidenceId,
        kind: /合同|Schema|生成/u.test(relation) ? "contract" : "import",
      });
      continue;
    }
    const nodeMatch = line.match(/^([A-Za-z0-9_]+)\["([^"]+)"\]$/u);
    if (nodeMatch === null) continue;
    const [, id, rawLabel] = nodeMatch;
    if (id === undefined || rawLabel === undefined) continue;
    const label = rawLabel.replaceAll("\\n", "\n");
    const path = filePaths[id] ?? label.split("\n").at(-1)?.trim() ?? label;
    const evidenceId = label.match(/\[(F-[A-Z0-9-]+)\]/u)?.[1];
    const sourceKind = label.match(/^\[([^\]]+)\]/u)?.[1] ?? "源码";
    const groupId = groupStack.at(-1);
    const group = groupId === undefined ? undefined : groups.get(groupId);
    const kind: NodeKind = sourceKind === "生成" || path.includes("/contracts/generated/")
      ? "generated" : group?.kind ?? (path.startsWith("src/entrypoints/") ? "host-entry"
        : path.startsWith("src/hosts/") ? "host-impl"
        : /src\/(capabilities|governance)\//u.test(path) ? "domain" : "shared");
    nodes.set(id, {
      id,
      label,
      shortLabel: shortenPath(path),
      path,
      evidenceId,
      sourceKind,
      groupId,
      groupLabel: group?.label ?? path.split("/").slice(1, 3).join(" / "),
      kind,
    });
  }

  return {
    groups: [...groups.values()],
    nodes: [...nodes.values()].map(node => ({...node, evidenceId: node.evidenceId ?? node.id})),
    edges: edges.filter((edge) => nodes.has(edge.source) && nodes.has(edge.target)),
  };
}

function groupKind(groupId: string): NodeKind {
  switch (groupId) {
    case "ROOTS": return "root";
    case "HOST_ENTRY": return "host-entry";
    case "DOMAIN": return "domain";
    case "HOST_IMPL": return "host-impl";
    default: return "shared";
  }
}

function shortenPath(path: string): string {
  const normalized = path.replace(/^src\//u, "");
  const segments = normalized.split("/");
  if (segments.at(-1) === "*") return segments.slice(-2).join("/");
  return /^(service|decide|contract|prompt)\.ts$/u.test(segments.at(-1) ?? "")
    ? segments.slice(-2).join("/") : segments.at(-1) ?? normalized;
}

function createElements(model: DependencyGraphModel): cytoscape.ElementDefinition[] {
  const nodeElements: cytoscape.ElementDefinition[] = model.nodes.map((node) => ({
    data: {
      id: node.id,
      label: node.shortLabel,
      wrapped: node.shortLabel.replaceAll("-", "-\u200b").replaceAll("/", "/\u200b"),
      fullLabel: node.label,
      path: node.path,
      evidenceId: node.evidenceId ?? "",
      sourceKind: node.sourceKind,
      groupLabel: node.groupLabel,
      searchText: `${node.label}\n${node.path}\n${node.evidenceId ?? ""}`.toLocaleLowerCase("zh-CN"),
      isGroup: false,
    },
    classes: `dependency-node kind-${node.kind}`,
  }));
  const edgeElements: cytoscape.ElementDefinition[] = model.edges.map((edge) => ({
    data: {
      id: edge.id,
      source: edge.source,
      target: edge.target,
      relation: edge.relation,
      evidenceId: edge.evidenceId ?? "",
      kind: edge.kind,
    },
    classes: `dependency-edge relation-${edge.kind}` + (edge.relation === "仅导入类型" ? " type-only" : ""),
  }));
  return [...nodeElements, ...edgeElements];
}

function renderLegend(container: HTMLElement, model: DependencyGraphModel): void {
  container.replaceChildren();
  const entries = new Map<string, {label: string; kind: NodeKind}>();
  for (const node of model.nodes) {
    const key = node.groupId ?? `kind:${node.kind}`;
    if (!entries.has(key)) {
      entries.set(key, {
        label: node.groupId === undefined && node.kind === "generated" ? "生成合同" : node.groupLabel,
        kind: node.kind,
      });
    }
  }
  for (const entry of entries.values()) {
    const item = document.createElement("span");
    const swatch = document.createElement("i");
    swatch.className = `legend-${legendKind(entry.kind)}`;
    item.append(swatch, document.createTextNode(entry.label));
    container.append(item);
  }
}

function legendKind(kind: NodeKind): "root" | "shared" | "host" | "domain" | "generated" {
  if (kind === "root") return "root";
  if (kind === "shared") return "shared";
  if (kind === "domain") return "domain";
  if (kind === "generated") return "generated";
  return "host";
}

function createStyles(theme: ExplorerTheme): cytoscape.StylesheetJson {
  const dark = theme === "dark";
  const foreground = dark ? "#ebecf7" : "#232439";
  const muted = dark ? "#a0a5b9" : "#63697e";
  const surface = dark ? "#151722" : "#ffffff";
  const selectionColor = dark ? "#b6adff" : "#6457d9";
  const groupBackground = dark ? "#202e45" : "#edf2fa";
  return [
    {
      selector: "node.dependency-node",
      style: {
        label: "data(wrapped)",
        shape: "round-rectangle",
        width: 190,
        height: 64,
        padding: "10px",
        "background-color": surface,
        "border-color": "#93b7ff",
        "border-width": 2,
        color: foreground,
        "font-family": "Inter, ui-sans-serif, system-ui, sans-serif",
        "font-size": 15,
        "font-weight": 500,
        "text-wrap": "wrap",
        "text-overflow-wrap": "whitespace",
        "text-max-width": "176px",
        "text-valign": "center",
        "text-halign": "center",
        "overlay-opacity": 0,
        "transition-property": "opacity, border-width, border-color, background-color",
        "transition-duration": 160,
      },
    },
    {
      selector: "node.dependency-group",
      style: {
        label: "data(label)",
        shape: "round-rectangle",
        "background-color": groupBackground,
        "background-opacity": dark ? 0.42 : 0.7,
        "border-color": dark ? "#405575" : "#c8d5e8",
        "border-width": 1.5,
        "border-style": "dashed",
        color: muted,
        "font-family": "Inter, ui-sans-serif, system-ui, sans-serif",
        "font-size": 14,
        "font-weight": 700,
        "text-valign": "top",
        "text-halign": "center",
        "text-margin-y": -12,
        padding: "34px",
        "compound-sizing-wrt-labels": "include",
      },
    },
    {selector: "node.kind-root", style: {"background-color": dark ? "#263a60" : "#e5edfc", "border-color": "#5f8fe7"}},
    {selector: "node.kind-shared", style: {"background-color": dark ? "#1c3135" : "#e7f8f4", "border-color": dark ? "#4c9c9d" : "#6fb5b3"}},
    {selector: "node.kind-host-entry", style: {"background-color": dark ? "#352852" : "#f0e7fc", "border-color": "#9364d6"}},
    {selector: "node.kind-domain", style: {"background-color": dark ? "#173c31" : "#e4f5eb", "border-color": "#3e9b65"}},
    {selector: "node.kind-host-impl", style: {"background-color": dark ? "#49331f" : "#fff0dd", "border-color": "#d4872e"}},
    {selector: "node.kind-generated", style: {"background-color": dark ? "#44391a" : "#fff4c9", "border-color": "#c79721"}},
    {
      selector: "edge",
      style: {
        width: 2,
        "line-color": dark ? "#7286a5" : "#8291a8",
        "target-arrow-color": dark ? "#7286a5" : "#8291a8",
        "target-arrow-shape": "triangle",
        "arrow-scale": 0.9,
        "curve-style": "taxi",
        "taxi-direction": "rightward",
        "taxi-turn": 24,
        "taxi-turn-min-distance": 12,
        label: "",
        color: foreground,
        "font-size": 13,
        "font-weight": 700,
        "text-rotation": "autorotate",
        "text-background-color": surface,
        "text-background-opacity": 0,
        "text-background-padding": "4px",
        "transition-property": "opacity, width, line-color, target-arrow-color",
        "transition-duration": 140,
      },
    },
    {
      selector: "edge.type-only",
      style: {
        "line-color": "#9364d6",
        "target-arrow-color": "#9364d6",
        "line-style": "dashed",
      },
    },
    {
      selector: "edge:selected, edge.narrow-link",
      style: {"curve-style":"straight","text-rotation":"none"},
    },
    {
      selector: "edge:selected, edge.is-hovered",
      style: {
        label: "data(relation)",
        width: 4,
        "line-color": selectionColor,
        "target-arrow-color": selectionColor,
        "text-background-opacity": 1,
        "z-index": 30,
      },
    },
    {
      selector: "node:selected",
      style: {"border-width": 5, "border-color": selectionColor, "z-index": 25},
    },
    {
      selector: ".is-context-muted",
      style: {opacity: 0, "events": "no"},
    },
    {
      selector: ".is-filtered",
      style: {display: "none"},
    },
  ];
}

async function runElkLayout(cy: cytoscape.Core): Promise<void> {
  const completed = new Promise<void>((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      resolve();
    };
    cy.one("layoutstop", finish);
    window.setTimeout(finish, 3500);
  });
  const layout = cy.layout({
    name: "elk",
    fit: false,
    animate: false,
    nodeDimensionsIncludeLabels: true,
    elk: {
      algorithm: "layered",
      "elk.direction": "RIGHT",
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.spacing.nodeNode": 54,
      "elk.layered.spacing.nodeNodeBetweenLayers": 92,
    },
  } as unknown as cytoscape.LayoutOptions);
  layout.run();
  await completed;

  const positions = new Set(
    cy.nodes().filter((node) => !Boolean(node.data("isGroup")))
      .map((node) => {
        const fileNode = node as cytoscape.NodeSingular;
        return `${Math.round(fileNode.position("x"))}:${Math.round(fileNode.position("y"))}`;
      }),
  );
  if (positions.size > 1) return;
  cy.layout({name: "breadthfirst", directed: true, spacingFactor: 1.4, fit: false}).run();
}

function captureFullPositions(
  cy: cytoscape.Core,
  positions: Map<string, cytoscape.Position>,
): void {
  positions.clear();
  cy.nodes().filter((node) => !Boolean(node.data("isGroup"))).forEach((node) => {
    const position = (node as cytoscape.NodeSingular).position();
    positions.set(node.id(), {x: position.x, y: position.y});
  });
}

function restoreFullPositions(
  cy: cytoscape.Core,
  positions: ReadonlyMap<string, cytoscape.Position>,
): void {
  for (const [id, position] of positions) {
    const node = cy.getElementById(id);
    if (!node.isNode()) continue;
    (node as cytoscape.NodeSingular).position(position);
  }
}

function applyOverviewPositions(cy: cytoscape.Core): void {
  const overviewIds = selectOverviewNodeIds(cy);
  const overviewSet = new Set(overviewIds);
  let sourceIds = overviewIds.filter((id) => {
    const node = cy.getElementById(id);
    return node.isNode() && node.incomers("edge").length === 0;
  });
  let targetIds = overviewIds.filter((id) => !sourceIds.includes(id));
  if (sourceIds.length === 0 || targetIds.length === 0) {
    const split = Math.max(1, Math.ceil(overviewIds.length / 2));
    sourceIds = overviewIds.slice(0, split);
    targetIds = overviewIds.slice(split);
  }
  const sourceStart = 250 - Math.max(0, sourceIds.length - 1) * 68;
  const targetStart = 250 - Math.max(0, targetIds.length - 1) * 68;
  for (const [index, id] of sourceIds.entries()) {
    const node = cy.getElementById(id);
    if (!node.isNode()) continue;
    (node as cytoscape.NodeSingular).position({x: 160, y: sourceStart + index * 136});
  }
  for (const [index, id] of targetIds.entries()) {
    const node = cy.getElementById(id);
    if (!node.isNode()) continue;
    (node as cytoscape.NodeSingular).position({x: 536, y: targetStart + index * 136});
  }
  cy.nodes().filter((node) => !overviewSet.has(node.id())).unselect();
}

function collectFocusIds(cy: cytoscape.Core, nodeId: string, mode: FocusMode): Set<string> {
  const keep = new Set<string>([nodeId]);
  if (mode === "all") {
    cy.elements().forEach((element) => {
      keep.add(element.id());
    });
    return keep;
  }
  const visibleEdges = cy.edges().not(".is-filtered");
  if (mode === "neighborhood") {
    visibleEdges.forEach((edge) => {
      if (edge.source().id() !== nodeId && edge.target().id() !== nodeId) return;
      keep.add(edge.id());
      keep.add(edge.source().id());
      keep.add(edge.target().id());
    });
  } else {
    const frontier = [nodeId];
    const traversed = new Set<string>();
    while (frontier.length > 0) {
      const current = frontier.shift();
      if (current === undefined || traversed.has(current)) continue;
      traversed.add(current);
      visibleEdges.forEach((edge) => {
        const followsDirection = mode === "upstream"
          ? edge.target().id() === current
          : edge.source().id() === current;
        if (!followsDirection) return;
        const next = mode === "upstream" ? edge.source().id() : edge.target().id();
        keep.add(edge.id());
        keep.add(next);
        frontier.push(next);
      });
    }
  }
  for (const id of [...keep]) {
    const element = cy.getElementById(id);
    if (!element.isNode()) continue;
    let parents = element.parents();
    parents.forEach((parent) => {
      keep.add(parent.id());
    });
    while (parents.length > 0) {
      parents = parents.parents();
      parents.forEach((parent) => {
        keep.add(parent.id());
      });
    }
  }
  return keep;
}

function collectOverviewIds(cy: cytoscape.Core): Set<string> {
  const overviewIds = selectOverviewNodeIds(cy);
  const overviewNodes = cy.nodes().filter((node) => overviewIds.includes(node.id()));
  const keep = new Set<string>();
  overviewNodes.forEach((node) => {
    keep.add(node.id());
  });
  cy.edges().not(".is-filtered").forEach((edge) => {
    if (!overviewNodes.contains(edge.source()) || !overviewNodes.contains(edge.target())) return;
    keep.add(edge.id());
  });
  for (const id of [...keep]) {
    const element = cy.getElementById(id);
    if (!element.isNode()) continue;
    let parents = element.parents();
    parents.forEach((parent) => {
      keep.add(parent.id());
    });
    while (parents.length > 0) {
      parents = parents.parents();
      parents.forEach((parent) => {
        keep.add(parent.id());
      });
    }
  }
  return keep;
}

function selectOverviewNodeIds(cy: cytoscape.Core): string[] {
  const fileNodes: cytoscape.NodeSingular[] = [];
  cy.nodes().filter((node) => !Boolean(node.data("isGroup"))).forEach((node) => {
    fileNodes.push(node as cytoscape.NodeSingular);
  });
  const sourceIds = new Set(
    fileNodes.filter((node) => node.incomers("edge").length === 0).map((node) => node.id()),
  );
  const commonTargets = fileNodes.filter((node) => {
    const incomingSources = new Set<string>();
    node.incomers("edge").forEach((edge) => {
      const sourceId = (edge as cytoscape.EdgeSingular).source().id();
      if (sourceIds.has(sourceId)) incomingSources.add(sourceId);
    });
    return incomingSources.size >= 2;
  });
  const ranked = [...fileNodes].sort((left, right) => {
    const rightDegree = right.incomers("edge").length + right.outgoers("edge").length;
    const leftDegree = left.incomers("edge").length + left.outgoers("edge").length;
    return rightDegree - leftDegree || left.id().localeCompare(right.id());
  });
  const selected: string[] = [];
  const add = (id: string) => {
    if (!selected.includes(id) && selected.length < 8) selected.push(id);
  };
  ranked.filter((node) => sourceIds.has(node.id())).slice(0, 4).forEach((node) => add(node.id()));
  commonTargets.sort((left, right) => right.incomers("edge").length - left.incomers("edge").length)
    .forEach((node) => add(node.id()));
  ranked.forEach((node) => add(node.id()));
  return selected;
}

function fitElements(
  cy: cytoscape.Core,
  elements: cytoscape.CollectionReturnValue | cytoscape.NodeCollection,
  padding = 36,
): void {
  if (elements.length === 0) return;
  const fitTarget = elements.nodes().filter((node) => !Boolean(node.data("isGroup")));
  if (fitTarget.length === 0) return;
  cy.stop();
  cy.fit(fitTarget, padding);
  const minimumReadableZoom = cy.width() < 540 ? 0.55 : 0.65;
  const fittedZoom = cy.zoom();
  const targetZoom = Math.min(1.4,Math.max(fittedZoom, minimumReadableZoom));
  cy.zoom(targetZoom);
  const fileNodes = fitTarget;
  const rootNodes = fileNodes.filter(".kind-root");
  const materiallyClamped = targetZoom > fittedZoom * 1.2;
  const centerTarget = materiallyClamped && rootNodes.length > 0 ? rootNodes : fileNodes;
  const centered = centerTarget.length > 0 ? centerTarget : fitTarget;
  const bounds = centered.boundingBox({includeEdges: false, includeLabels: true, includeNodes: true});
  cy.pan({
    x: cy.width() / 2 - (bounds.x1 + bounds.w / 2) * targetZoom,
    y: cy.height() / 2 - (bounds.y1 + bounds.h / 2) * targetZoom,
  });
}

function optionalString(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function requiredChild<ElementType extends HTMLElement>(root: ParentNode, selector: string): ElementType {
  const element = root.querySelector(selector);
  if (element === null) throw new Error(`Missing dependency explorer element ${selector}.`);
  return element as ElementType;
}
