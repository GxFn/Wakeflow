/** Local line icons, shared by the masthead, navigator and chart tools. */
const icons = {
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "m6 6 12 12M18 6 6 18",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M20.8 14A9 9 0 0 1 10 3.2 9 9 0 1 0 20.8 14Z",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5",
  bookmark: "M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z",
  book: "M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1Zm0 0v14",
  tree: "M9 3h6v5H9zM2 16h6v5H2zM16 16h6v5h-6zM12 8v4m-7 4v-4h14v4",
  git: "M2 12h5m10 0h5m-5 0a5 5 0 1 1-10 0 5 5 0 1 1 10 0Z",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  northeast: "M6 18 18 6M6 6h12v12",
  left: "m15 6-6 6 6 6",
  right: "m9 6 6 6-6 6",
  grid: "M4 3h5a1 1 0 0 1 1 1v6H3V4a1 1 0 0 1 1-1Zm10 0h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1",
  page: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4",
  layers: "m12 2 10 5-10 5L2 7Zm-10 10 10 5 10-5M2 17l10 5 10-5",
  cube: "m12 2 9 5v10l-9 5-9-5V7Zm0 20V12M3 7l9 5 9-5M7.5 4.5l9 5V15",
  sliders: "M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z",
  branch: "M5 3v13m3 2a3 3 0 1 1-6 0 3 3 0 1 1 6 0Zm13-12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM5 14c0-4 13 1 13-5",
  plan: "M4 4h16v16H4zM4 9h16m-11 0v11m5-7h2m-2 3h2",
  send: "M21 3 9 14 3 11Zm0 0-5 18-7-7m0 0v6l3.5-2.5",
  review: "M20 12a8 8 0 1 1-4-7m-7 6 3 3 9-10",
  test: "M8 3h8M10 3v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8",
  plug: "m4 20 5-5m11-11-5 5M8 7l9 9M6 9l9 9m-7-7-3 3 5 5 3-3m-2-8 3-3 5 5-3 3",
  route: "M3 6a3 3 0 1 1 6 0 3 3 0 1 1-6 0Zm12 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0ZM9 6h9a3 3 0 0 1 0 6H6a3 3 0 0 0 0 6h9",
  chip: "M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
  terminal: "M2 4h20v16H2zm4 5 3 3-3 3m6 0h5",
  files: "M8 3h12v14H8zM4 7v14h12M11 7h6m-6 4h4",
  shield: "m12 2 8 3v7q0 6-8 10-8-4-8-10V5Zm-4 10 3 3 5-6",
  boxes: "m12 2 5 3v5l-5 3-5-3V5Zm0 11v6l-5 3-5-3v-6l5-3m10 0 5 3v6l-5 3-5-3",
  activity: "M2 12h5l3-9 4 18 3-9h5",
  tool: "M20 3a6 6 0 0 1-7 8L5 20a2 2 0 0 1-3-3l9-8a6 6 0 0 1 8-7l-4 4 3 3 3-4",
  expand: "M9 4H4v5m16 0V4h-5M4 15v5h5m6 0h5v-5",
  shrink: "M4 9h5V4m6 0v5h5M9 20v-5H4m16 0h-5v5",
  link: "M10 13a4 4 0 0 0 6 .5l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6-.5l-4 4a4 4 0 0 0 6 6l2-2",
  plus: "M4 12h16m-8-8v16",
  minus: "M4 12h16",
  panel: "M3 4h18v16H3zM9 4v16",
  target: "M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM12 2v4m0 12v4m-10-10h4m12 0h4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  check: "m5 12 4 4L19 6",
  hash: "m10 3-4 18M18 3l-4 18M4 9h17M3 15h17",
} as const;
export type IconName = keyof typeof icons;
export const topicIcons: IconName[] = ["layers","cube","sliders","branch","plan","send","review","test","plug","route","chip","terminal","files","shield","boxes","activity","tool"];
export function icon(name: IconName, size = 18): string {
  return `<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[name]}"/></svg>`;
}

const strata = ["foundation","contracts","kernel","configuration","governance","workspace","application","capabilities / hosts","entrypoints"];
const tones = ["#27d7bf","#36d4cb","#48c9e6","#62b7ff","#739dff","#878bff","#9c86fc","#b092ff","#c8aaff"];

/** Reader shortcut into the real headings in the file index. These are not dependency edges. */
export function layerIllustration(fileIndex: string): string {
  const surfaces = strata.map((name, i) => {
    const color = tones[i];
    const n = i + 1;
    const y = 302 - i * 28;
    const target = (file: string) => fileIndex + "?anchor=src" + file;
    const labelLink = (file: string, x: number, width: number) =>
      `<a href="${target(file)}" aria-label="查看第 ${n} 层 ${file} 的源文件">
        <rect x="${x-4}" y="-13" width="${width}" height="26" fill="transparent"/>
        <text x="${x}" y="5">${file}</text>
      </a>`;
    const label = n === 8
      ? labelLink("capabilities",392,110) + '<text x="500" y="5">/</text>' + labelLink("hosts",515,56)
      : labelLink(name,392,166);
    const face = `<g class="plate">
      <use href="#slab" transform="translate(0 5)" fill="var(--slab)" stroke="${color}" stroke-opacity=".58"/>
      <use href="#slab" fill="var(--slab)" stroke="${color}"/>
      <use href="#slab" fill="${color}" opacity="${n === 9 ? ".28" : ".12"}"/>
      <use href="#slab" fill="url(#lattice)" opacity=".63"/>
      <use href="#slab" fill="url(#light)" stroke="${color}" stroke-width="1.2"/>
      <g stroke="${color}" fill="none" opacity=".7"><path d="M70 8l61 27 20-9 39 17m60-7 54-24-16-7 17-8"/><circle cx="190" cy="43" r="2.3" fill="${color}"/><circle cx="250" cy="36" r="2.3" fill="${color}"/></g>
      <path d="M70 6l120 53q9 4 18 0L329 6" stroke="${color}" stroke-width="3" fill="none" opacity=".5" filter="url(#glow)"/>
      ${n === 9 ? topPanel() : ""}
    </g>`;
    const guide = `<path d="M342 0h21" stroke="${color}" stroke-opacity=".6" stroke-dasharray="2 3"/><circle cx="365" cy="0" r="2.4" fill="${color}"/><text class="level" x="374" y="4.5">${n}</text>`;
    // Keep the visible strip and the text independent so overlapping plates
    // never steal keyboard focus or a click intended for an adjacent label.
    const panel = `<a href="${target(n === 8 ? "capabilities" : name)}" tabindex="-1" aria-hidden="true">${face}</a>`;
    return `<g class="stratum" style="--layer:${color}" transform="translate(0 ${y})">${panel}${guide}${label}</g>`;
  });
  return `<svg class="stack" viewBox="0 0 568 385" xmlns="http://www.w3.org/2000/svg" role="group" aria-label="从第九层入口到第一层基础，选择层名查看源文件">
    <defs>
      <path id="slab" d="M61 -5 188 -60Q199 -65 210 -60L337 -5Q349 0 337 5L210 60Q199 65 188 60L61 5Q49 0 61 -5Z"/>
      <pattern id="lattice" width="32" height="14" patternUnits="userSpaceOnUse"><path d="M0 0 32 14M0 14 32 0" fill="none" stroke="var(--lattice)" stroke-width=".55"/></pattern>
      <linearGradient id="light" x1="0%" x2="94%" y1="0%" y2="80%"><stop stop-color="#fff" stop-opacity=".18"/><stop offset=".48" stop-color="#fff" stop-opacity=".01"/><stop offset="1" stop-color="#fff" stop-opacity=".13"/></linearGradient>
      <filter id="glow" x="-50%" y="-120%" width="200%" height="340%"><feGaussianBlur stdDeviation="4"/></filter>
    </defs>
    <g class="orbit" stroke="currentColor" fill="none">
      <path d="M2 174 185 94Q199 88 213 94L396 174M2 250 185 330Q199 336 213 330L396 250M32 100 32 281M366 321 250 372H137L6 315" stroke-dasharray="3 5"/>
      <path d="M26 37h48l65 29M7 299h35l19-9M307 50l46-20h74M310 333l40 18h90"/>
      <circle cx="26" cy="37" r="3"/><circle cx="7" cy="299" r="3"/><circle cx="428" cy="30" r="3"/><circle cx="442" cy="351" r="3"/>
    </g>
    ${surfaces.join("")}
  </svg>`;
}

function topPanel(): string {
  return `<g fill="none" stroke="var(--trace)" stroke-width="1.35" stroke-linejoin="round">
    <path d="M171-2 132-19l-27 12H81M177-10l-21-9 35-15v-13M162 8l-28 12-19-8h-14M198 14v19l22 10M227-11l28-12h22M233 4l27 12 45-20h17"/>
    <g fill="var(--trace)">${[[81,-7],[191,-47],[101,12],[220,43],[277,-23],[322,-4]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.2"/>`).join("")}</g>
    <path d="M162 0l37-16 37 16v6l-37 16-37-16Z" fill="#7566da"/>
    <path d="M162 0l37-16 37 16-37 16Z" fill="#d8d4ff"/>
    <path d="M177 0l22-9 22 9-22 9Z" fill="#7968d8" stroke="none"/>
  </g>`;
}
