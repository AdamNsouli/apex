// Benchmark rows read from Artificial Analysis' public model pages.
//
// One page per release (https://artificialanalysis.ai/models/<runtime id>) carries
// every effort level with its overall index, sector scores, prices, cost and time
// per task, and the single benchmarks behind coding, agentic, reasoning and
// knowledge scores, which AA's free API leaves empty. APEX reads the pages of the
// models it may use at most once a day (robots.txt allows it) and ships one dated
// copy (task-scores.mjs) for a first start without a network.
//
// Page text is data only: it is parsed as JSON, every value is range-checked, and the
// work spent on a page that has changed shape is bounded.
const MAX_PAGE = 16 * 1024 * 1024;
const MAX_OBJECT = 200000;
const MAX_MISSES = 20;
const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const num = (x) => (typeof x === "number" && Number.isFinite(x) ? x : null);
const round = (x, d = 4) =>
  num(x) === null ? null : Number(Number(x).toFixed(d));

export const pageUrl = (id) =>
  "https://artificialanalysis.ai/models/" + encodeURIComponent(id);

// AA renames a benchmark's field with each new version (terminalBench40 →
// terminalBench41), so tests are matched by family and the version is kept in the
// name. `pickTests` later settles on one version all compared rows share.
export const TEST_FAMILIES = Object.freeze({
  terminal: /^terminalbench\d+$/i,
  repo: /^frontiercode\d+$/i,
  automation: /^automationbenchpartialscore$/i,
  hle: /^hlediamond$/i,
  critpt: /^critptagentichard$/i,
  omniscience: /^omniscienceaccuracy$/i,
});
export const familyOf = (field) =>
  Object.keys(TEST_FAMILIES).find((f) => TEST_FAMILIES[f].test(field)) ?? null;

// The JSON object starting at `start`, found by matching braces outside strings.
function objectAt(text, start) {
  let depth = 0,
    quoted = false;
  const end = Math.min(text.length, start + MAX_OBJECT);
  for (let i = start; i < end; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") i++;
      else if (c === '"') quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) {
      try {
        return JSON.parse(text.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}
// The page streams its data as escaped string chunks: self.__next_f.push([1,"…"]).
function pageData(html) {
  const chunks = [];
  for (const m of html.matchAll(
    /self\.__next_f\.push\(\[1,("(?:[^"\\]|\\[\s\S])*")\]\)/g,
  ))
    try {
      chunks.push(JSON.parse(m[1]));
    } catch {}
  return chunks.length ? chunks.join("") : html.replace(/\\"/g, '"');
}
// The index version the page names most often ("Intelligence Index v5.1").
function indexVersion(html) {
  const seen = new Map();
  for (const [, v] of html.matchAll(/Intelligence Index v(\d+(?:\.\d+)*)/g))
    seen.set(v, (seen.get(v) ?? 0) + 1);
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
const SECTORS = {
  finance: "financeAndAccounting",
  strategy: "strategyAndOps",
  legal: "legal",
  engineering: "engineering",
  economics: "economics",
  healthcare: "healthcareAndMedical",
};
// Null when a figure is impossible (an index outside 0-100, a negative price, cost
// or time): a row that wrong is not evidence.
function toRow(o) {
  const amounts = [
    o.price1mInputTokens,
    o.price1mOutputTokens,
    o.cacheHitPrice,
    o.intelligenceIndexCostPerTask?.cost?.total,
    o.intelligenceIndexTimePerTask,
  ];
  if (
    !(o.intelligenceIndex >= 0 && o.intelligenceIndex <= 100) ||
    amounts.some((x) => num(x) !== null && x < 0)
  )
    return null;
  const cost = o.intelligenceIndexCostPerTask?.cost ?? {};
  const tests = {};
  for (const [k, v] of Object.entries(o))
    if (familyOf(k) && num(v) !== null && v >= 0 && v <= 1) tests[k] = round(v);
  return {
    name: String(o.name).slice(0, 120),
    general: round(o.intelligenceIndex, 2),
    sectors: Object.fromEntries(
      Object.entries(SECTORS).flatMap(([t, k]) =>
        !(o.capabilities?.[k] >= 0 && o.capabilities[k] <= 100)
          ? []
          : [[t, round(o.capabilities[k], 2)]],
      ),
    ),
    tests,
    prices: {
      input: num(o.price1mInputTokens),
      output: num(o.price1mOutputTokens),
      cacheRead: num(o.cacheHitPrice),
    },
    costPerTask: round(cost.total),
    timePerTaskS: round(o.intelligenceIndexTimePerTask, 1),
  };
}
// One release page → { version, models: { slug: row } }, or null when the page no
// longer has the shape this reads (the caller keeps what it had).
export function parseReleasePage(html, id) {
  if (
    typeof html !== "string" ||
    html.length > MAX_PAGE ||
    !/^[a-z0-9.-]{1,100}$/i.test(id ?? "")
  )
    return null;
  const version = indexVersion(html);
  if (!version) return null;
  const text = pageData(html);
  const wanted = new Set([id, ...LEVELS.map((l) => id + "-" + l)]);
  const models = {};
  let misses = 0;
  for (const m of text.matchAll(
    /\{"id":"[0-9a-f-]{36}","slug":"([a-z0-9.-]+)","name"/g,
  )) {
    if (!wanted.has(m[1]) || models[m[1]]) continue;
    const o = objectAt(text, m.index);
    const row = num(o?.intelligenceIndex) === null ? null : toRow(o);
    if (row) models[m[1]] = row;
    else if (++misses >= MAX_MISSES) break;
  }
  return Object.keys(models).length ? { version, models } : null;
}
// Fold pages into one snapshot. Pages naming another index version than the first
// are left out: their scores are on another scale.
export function joinPages(pages, at) {
  const ok = pages.filter(Boolean);
  if (!ok.length) return null;
  const version = ok[0].version;
  return {
    version,
    at,
    models: Object.assign(
      {},
      ...ok.filter((p) => p.version === version).map((p) => p.models),
    ),
  };
}
// For each family, the newest test version that every row has, else null: a family
// measured on different versions is not comparable.
export function pickTests(rows) {
  const out = {};
  const versionOf = (k) => Number(/(\d+)$/.exec(k)?.[1] ?? 0);
  for (const family of Object.keys(TEST_FAMILIES)) {
    const fields = new Set(
      rows.flatMap((r) =>
        Object.keys(r.tests ?? {}).filter((k) => familyOf(k) === family),
      ),
    );
    out[family] =
      [...fields]
        .sort((a, b) => versionOf(b) - versionOf(a))
        .find((k) => rows.every((r) => num(r.tests?.[k]) !== null)) ?? null;
  }
  return out;
}
