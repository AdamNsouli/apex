// Draws the shipped strip and panel as the desktop app lays them out: a proportional
// font, real boxes, native buttons. An approximation for looking at the design, never
// a screenshot of the app. Usage:
//   node scripts/native-preview.mjs out.html [compact|inspect|detail|report|settings|evidence] [dark|light] [panel width]
import { writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { dock, pane, newerRow } from "../plugins/apex/hooks/interface.mjs";
import { initialControl } from "../plugins/apex/core/router.mjs";
import { demoData } from "../plugins/apex/core/demo.mjs";
import { summariseHistory } from "../plugins/apex/core/report.mjs";

const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;");
const elements = Object.fromEntries(
  ["Box", "Text", "Button", "Input", "Select", "Progress"].map((type) => [
    type,
    (props) => ({ type, props }),
  ]),
);
export const THEMES = {
  dark: {
    page: "#091318",
    text: "#e6f2ee",
    dim: "#9db3ac",
    button: "#16282f",
    edge: "#24383f",
    onAccent: "#091318",
    claude: "#d97757",
    suggestion: "#8ab4f8",
    success: "#7ccf8a",
    merged: "#b79cff",
    warning: "#e8c66a",
    error: "#f0827a",
    inactive: "#8fa39d",
    promptBorder: "#2b4049",
  },
  light: {
    page: "#ffffff",
    text: "#1f1e1c",
    dim: "#6b6a65",
    button: "#f4f3ef",
    edge: "#dcdad2",
    onAccent: "#ffffff",
    claude: "#c6613f",
    suggestion: "#3b6fd4",
    success: "#2f7d43",
    merged: "#7a4fd0",
    warning: "#8a6100",
    error: "#b3352a",
    inactive: "#7d7b74",
    promptBorder: "#dcdad2",
  },
};
const CELL = 7.2,
  LINE = 20;
const across = (v) => (typeof v === "number" ? v * CELL + "px" : v);
const down = (v) => (typeof v === "number" ? v * LINE + "px" : v);
const SIZES = { caption: 11, footnote: 12, body: 13.5, heading: 15, title: 18 };
function html(node, c) {
  if (!node) return "";
  const p = node.props,
    ink = (k) => c[k] ?? k;
  const kids = (Array.isArray(p.children) ? p.children : [p.children]).filter(
    Boolean,
  );
  if (node.type === "Text") {
    const cut = p.wrap && p.wrap !== "wrap";
    return `<div style="font-size:${SIZES[p.size ?? "body"]}px;line-height:${p.size === "title" ? 1.35 : 1.45};color:${p.dimColor ? c.dim : ink(p.color ?? "text")};font-weight:${p.bold ? 600 : 400};min-width:0;${p.tabular ? "font-variant-numeric:tabular-nums;" : ""}${cut ? "overflow:hidden;text-overflow:ellipsis;white-space:nowrap" : "white-space:pre-wrap;overflow-wrap:anywhere"}">${esc(kids.join(""))}</div>`;
  }
  if (node.type === "Button")
    return `<button class="${p.variant ?? ""}">${esc(p.label)}</button>`;
  if (node.type === "Input")
    return `<label>${esc(p.label)}<input value="${esc(p.value)}" placeholder="${esc(p.placeholder)}"></label>`;
  if (node.type === "Select")
    return `<label>${esc(p.label)}<select><option>${esc(p.options.find((o) => o.value === p.value)?.label ?? p.value)}</option></select></label>`;
  const s = {
    display: "flex",
    "flex-direction": p.flexDirection ?? "row",
    "flex-wrap": p.flexWrap ?? "nowrap",
    "align-items": p.alignItems ?? "stretch",
    "flex-grow": p.flexGrow ?? 0,
    "flex-shrink": p.flexShrink ?? 1,
    "column-gap": across(p.columnGap ?? p.gap ?? 0),
    "row-gap": down(p.rowGap ?? p.gap ?? 0),
    padding: `${down(p.paddingY ?? p.padding ?? 0)} ${across(p.paddingX ?? p.padding ?? 0)}`,
    "margin-top": down(p.marginTop ?? 0),
    "min-width": "0",
  };
  if (p.width != null) s.width = across(p.width);
  if (p.height != null) s.height = down(p.height);
  if (p.backgroundColor) s.background = ink(p.backgroundColor);
  if (p.borderStyle) {
    s.border = "1px solid " + ink(p.borderColor ?? "promptBorder");
    s["border-radius"] = "8px";
  }
  return `<div style="${Object.entries(s)
    .map(([k, v]) => k + ":" + v)
    .join(";")}">${kids.map((x) => html(x, c)).join("")}</div>`;
}
export function previewState(now = Date.now(), extra = {}) {
  let n = 0;
  const demo = demoData(now, () => ++n);
  return {
    control: {
      ...initialControl(),
      backend: "subscription",
      verifiedIds: ["claude-haiku-5-5", "claude-sonnet-5-6", "claude-opus-5-6"],
    },
    connected: true,
    demo: true,
    now,
    events: demo.events,
    agents: demo.agents,
    hostUsage: { rateLimits: demo.rateLimits },
    activity: { trimmed: demo.trimmed, notes: demo.notes },
    report: { ...summariseHistory(demo.history, now), demo: true },
    learning: { kinds: {} },
    catalogue: demo.events[0].ranked.map((p) => ({
      runtimeId: p.model,
      effort: p.effort,
      routable: true,
      exclusions: [],
      evidence: {
        slug: p.model + "-" + p.effort,
        scores: { general: p.rawScore },
        prices: { input: 5, output: 25 },
        benchmarkCostPerTask: p.costPerTaskUsd,
      },
    })),
    evidenceFetchedAt: now - 7200000,
    nextRefreshAt: now + 79200000,
    aaStatus: "connected",
    runtime: [],
    aaVariants: [],
    newer: [],
    intent: { task: "coding" },
    hostVersion: "2.1.354",
    cost: {},
    ...extra,
    ui: {
      dock: "expanded",
      scope: "auto",
      view: "compact",
      selectedId: null,
      evidencePage: 0,
      historyPage: 0,
      ...extra.ui,
    },
  };
}
export function preview(view = "compact", theme = "dark", columns = 56) {
  const c = THEMES[theme],
    actions = new Proxy({}, { get: () => () => {} });
  const ui =
    view === "detail" ? { view: "inspect", selectedId: "demo:8" } : { view };
  const state = previewState(Date.now(), { ui });
  const strip = (bodyColumns, more = {}) =>
    `<section style="width:${bodyColumns * CELL}px">${html(dock(elements, { bodyColumns, maxRows: 4, view: {} }, { ...state, ...more, ui: { ...state.ui, ...more.ui } }, actions, "desktop"), c)}<div class="prompt">Message Claude</div></section>`;
  const live = { demo: false };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><title>APEX desktop preview</title><style>
*{box-sizing:border-box}body{margin:0;padding:28px;background:${c.page};color:${c.text};font:13.5px/1.45 system-ui;display:flex;gap:36px;align-items:flex-start}
main{display:flex;flex-direction:column;gap:26px}aside{border:1px solid ${c.edge};border-radius:12px;width:${columns * CELL + 24}px;padding:6px;flex-shrink:0}
button{font:500 12.5px system-ui;color:${c.text};background:${c.button};border:1px solid ${c.edge};border-radius:7px;padding:3px 10px;white-space:nowrap}
button.primary{background:${c.text};color:${c.page};border-color:${c.text}}
label{display:flex;flex-direction:column;gap:4px;font-size:12px;color:${c.dim}}input,select{font:13px system-ui;color:${c.text};background:${c.button};border:1px solid ${c.edge};border-radius:7px;padding:5px 8px}
.prompt{border:1px solid ${c.edge};border-radius:12px;padding:14px;margin-top:10px;color:${c.dim}}</style>
<main>${strip(104)}${strip(104, { ui: { modeMenu: true } })}${strip(72)}${strip(46)}${strip(104, { ...live, agents: [], evidenceFetchedAt: null })}<section style="width:${104 * CELL}px">${html(newerRow(elements, { bodyColumns: 104 }, { ...state, runtime: [] }, ["claude-opus-5-6", "claude-sonnet-5-6"], actions, "desktop"), c)}</section></main>
<aside>${html(pane(elements, { bodyColumns: columns }, state, actions, "desktop"), c)}</aside></html>`;
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [, , out, view, theme, columns] = process.argv;
  if (!out) throw new Error("Give an output file, for example preview.html");
  await writeFile(out, preview(view, theme, Number(columns) || 56));
}
