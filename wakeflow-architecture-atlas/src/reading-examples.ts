import {caseAnchor, comparisonColumns} from "./reader-state";
import {icon} from "./atlas-visuals";
import {caseRoute} from "./evidence-view";

// A comparison is an ordinary Markdown table outside the reader. Use the
// already sanitized cells and their resolved links for both presentations.
export function presentComparisons(article: HTMLElement, page: string): void {
  let ordinal = 0;
  for (const table of article.querySelectorAll("table")) {
    const titles = [...table.querySelectorAll("thead th")].map(cell => cell.textContent.trim());
    const rows = [...table.tBodies[0]?.rows ?? []];
    if (titles.join("|") !== comparisonColumns.join("|")
      || rows.length < 2 || rows.some(row => row.cells.length !== titles.length)) continue;
    const wrap = table.parentElement!;
    const group = ++ordinal;
    const name = "case-" + group;
    const key = page + "/" + name;
    const section = document.createElement("section");
    section.className = "case-study";
    let heading = wrap.previousElementSibling;
    while (heading && !heading.matches("h2")) heading = heading.previousElementSibling;
    if (heading?.id) section.setAttribute("aria-labelledby",heading.id);
    section.innerHTML = `
      <header>${icon("branch",17)}<strong>切换情境</strong><button type="button">${icon("list",15)}<span>全部对照</span></button></header>
      <div class="case-body">
        <div class="case-options" role="radiogroup" aria-label="选择情境"></div>
        <div class="case-answer" aria-live="polite" aria-atomic="true">
          <div class="case-fact"></div><div class="case-result"></div><div class="case-links"></div>
        </div>
      </div>`;
    const body = section.querySelector<HTMLElement>(".case-body")!;
    const options = section.querySelector<HTMLElement>(".case-options")!;
    const fields = section.querySelectorAll<HTMLElement>(".case-answer > div");
    const select = (index: number) => {
      choices.set(key, index);
      fields.forEach((field,i) => {
        const source = rows[index].cells[i+1];
        const label = document.createElement("small");
        label.textContent = titles[i+1];
        field.replaceChildren(label, ...[...source.childNodes].map(n => n.cloneNode(true)));
      });
      const compare = document.createElement("a");
      compare.href = caseRoute({id:page,anchor:caseAnchor(group,rows[index].cells[0].textContent)});
      compare.textContent = "对照图中依据 ↗";
      compare.className = "compare-link";
      fields[2].append(compare);
    };
    // Replace this history entry, so switching scenarios does not fill the
    // Back stack and returning from evidence restores the exact comparison.
    const remember = (index: number) => {
      const anchor = caseAnchor(group,rows[index].cells[0].textContent);
      history.replaceState(history.state,"","#/doc/" + page + "?anchor=" + encodeURIComponent(anchor));
    };
    section.addEventListener("click",event => {
      if (!(event.target instanceof Element) || !event.target.closest("a")) return;
      const row = event.target.closest("tr");
      remember(row ? rows.indexOf(row) : choices.get(key) ?? 0);
    });
    const current = choices.get(key) ?? 0;
    rows.forEach((row,i) => {
      const label = document.createElement("label");
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = name;
      radio.id = caseAnchor(group,row.cells[0].textContent);
      radio.checked = current === i;
      radio.addEventListener("change",() => {
        select(i);
        remember(i);
      });
      const number = document.createElement("span");
      number.setAttribute("aria-hidden","true");
      number.textContent = String(i+1).padStart(2,"0");
      label.append(radio,number,row.cells[0].textContent.trim());
      label.insertAdjacentHTML("beforeend",icon("right",15));
      options.append(label);
    });
    select(current);
    const toggle = section.querySelector("button")!;
    toggle.setAttribute("aria-pressed","false");
    toggle.onclick = () => {
      body.hidden = !body.hidden;
      wrap.hidden = !body.hidden;
      toggle.setAttribute("aria-pressed",String(body.hidden));
      toggle.querySelector("span")!.textContent = body.hidden ? "逐项查看" : "全部对照";
      section.querySelector("header strong")!.textContent = body.hidden ? "情境对照" : "切换情境";
    };
    wrap.before(section);
    wrap.hidden = true;
    section.append(wrap);
  }
}

// Preserve a reader's place across theme changes and return visits in this tab.
const choices = new Map<string, number>();
