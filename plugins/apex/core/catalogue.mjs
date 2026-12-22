import { TASK_SCORES } from "./task-scores.mjs";
import { pickTests } from "./aa-pages.mjs";
export const LEVELS = ["low", "medium", "high", "xhigh", "max"];
// AA API field per kind of task. Since AA's index v5 the API no longer fills the
// coding and agentic indices; those, reasoning and knowledge come from the per-task
// snapshot instead (TASK_FROM_EVALS), which fills any score the API leaves empty.
export const TASK_INDEX = Object.freeze({
  general: "artificial_analysis_intelligence_index",
  math: "artificial_analysis_math_index",
  knowledge: "artificial_analysis_knowledge_index",
  coding: "artificial_analysis_coding_index",
  agentic_coding: "artificial_analysis_agentic_index",
  engineering: "artificial_analysis_engineering_index",
  finance: "artificial_analysis_finance_and_accounting_index",
  strategy: "artificial_analysis_strategy_and_ops_index",
  legal: "artificial_analysis_legal_index",
  healthcare: "artificial_analysis_healthcare_and_medical_index",
  economics: "artificial_analysis_economics_index",
});
export const finite = (x) =>
  typeof x === "number" && Number.isFinite(x) ? x : null;
// The single benchmarks behind each task score, each a 0-1 pass rate, by family
// (aa-pages.mjs keeps the version AA measured).
// coding: Terminal-Bench and FrontierCode (terminals, real repositories).
// agentic_coding: AutomationBench (tool and SaaS workflows) and Terminal-Bench.
// math: HLE-Diamond and CritPt (hard reasoning). knowledge: AA-Omniscience accuracy.
export const TASK_FROM_TESTS = Object.freeze({
  coding: ["terminal", "repo"],
  agentic_coding: ["automation", "terminal"],
  math: ["hle", "critpt"],
  knowledge: ["omniscience"],
});
// `fields` names the test version used per family (pickTests), the same one for
// every compared row.
export function taskScoresFromTests(row, fields = pickTests([row ?? {}])) {
  if (!row) return {};
  return Object.fromEntries(
    Object.entries(TASK_FROM_TESTS).flatMap(([task, families]) => {
      const v = families.map((f) => finite(row.tests?.[fields[f]]));
      return v.every((x) => x !== null)
        ? [
            [
              task,
              Number(
                ((v.reduce((a, b) => a + b, 0) / v.length) * 100).toFixed(1),
              ),
            ],
          ]
        : [];
    }),
  );
}
// The page snapshot to use beside rows of index version `version`: the last one this
// computer read, else the one shipped with APEX. A new index version rescales every
// score, so a snapshot of another version is never mixed in.
export function snapshotFor(version, stored = null, shipped = TASK_SCORES) {
  return (
    [stored, shipped].find(
      (s) => s?.models && String(s.version) === String(version),
    ) ?? null
  );
}
// Benchmarks saved by an earlier version, with the models that came out since added
// from the copy shipped with this one. Saved rows win, and another index version is
// never mixed in.
export function withShipped(aa, shipped = catalogueFromPages(TASK_SCORES)) {
  if (!Array.isArray(aa?.models) || !Array.isArray(shipped?.models)) return aa;
  const version = (rows) =>
    rows.find((m) => m.benchmarkVersion)?.benchmarkVersion;
  if (String(version(aa.models)) !== String(version(shipped.models))) return aa;
  const have = new Set(aa.models.map((m) => m.slug));
  const missing = shipped.models.filter((m) => !have.has(m.slug));
  return missing.length ? { ...aa, models: [...aa.models, ...missing] } : aa;
}
// Fills what the API left empty (per-task scores, time per task) from the snapshot.
export function withTaskScores(a, snapshot = TASK_SCORES, fields = undefined) {
  if (!a?.scores || !snapshot?.version) return a;
  if (String(a.benchmarkVersion) !== String(snapshot.version)) return a;
  const row = snapshot.models?.[a.slug];
  if (!row) return a;
  const extra = {
    ...row.sectors,
    ...taskScoresFromTests(row, fields ?? pickTests([row])),
  };
  const scores = { ...a.scores };
  let filled = false;
  for (const [t, v] of Object.entries(extra))
    if (finite(scores[t]) === null) {
      scores[t] = v;
      filled = true;
    }
  const taskTimeMs =
    finite(a.taskTimeMs) ??
    (finite(row.timePerTaskS) === null ? null : row.timePerTaskS * 1000);
  return {
    ...a,
    scores,
    taskTimeMs,
    ...(filled
      ? {
          taskScoresFrom:
            snapshot.capturedAt ??
            new Date(snapshot.at ?? 0).toISOString().slice(0, 10),
        }
      : {}),
  };
}
// The benchmark catalogue built from the public pages alone, in the API's shape, so
// APEX routes without an Artificial Analysis key. Anthropic bills a five-minute
// cache write at 1.25x the input price; the pages do not list it.
export function catalogueFromPages(snapshot) {
  if (!snapshot?.version || !snapshot.models) return null;
  return {
    models: Object.entries(snapshot.models).map(([slug, row]) => ({
      id: slug,
      slug,
      name: row.name,
      ...parseEffortName(row.name),
      benchmarkVersion: String(snapshot.version),
      scores: {
        ...Object.fromEntries(Object.keys(TASK_INDEX).map((t) => [t, null])),
        ...row.sectors,
        general: finite(row.general),
      },
      rawEvaluations: {},
      prices: {
        ...row.prices,
        cacheWrite:
          finite(row.prices?.input) === null
            ? null
            : Number((row.prices.input * 1.25).toFixed(4)),
      },
      benchmarkCostPerTask: finite(row.costPerTask),
      latencyMs: null,
    })),
    version: String(snapshot.version),
    tier: "public pages",
    fetchedAt: snapshot.at,
    source: "https://artificialanalysis.ai/models",
  };
}
export function runtimeModels(body) {
  if (!Array.isArray(body?.data)) throw new Error("Invalid runtime catalogue");
  return body.data.map((m) => {
    if (typeof m.id !== "string" || typeof m.display_name !== "string")
      throw new Error("Invalid model identity");
    const effort = m.capabilities?.effort;
    return {
      id: m.id,
      name: m.display_name,
      line: m.line ?? null,
      efforts:
        effort?.supported === true
          ? LEVELS.filter((k) => effort[k]?.supported === true)
          : [],
      effortSupported:
        typeof effort?.supported === "boolean" ? effort.supported : null,
      context: finite(m.max_input_tokens),
      outputCap: finite(m.max_tokens),
      thinking: m.capabilities?.thinking?.types ?? null,
      capabilities: m.capabilities ?? null,
    };
  });
}
// A benchmark name states its effort as "(High)" or, when the run used the API's
// refusal fallback, "(Max, Default Fallback)". Anything else in the brackets,
// such as "Non-reasoning, High", is a different thinking mode and stays unparsed.
const EFFORT_NAME = new RegExp(
  "\\((" + LEVELS.join("|") + ")(?:,\\s*([^)]*\\bfallback))?\\)$",
  "i",
);
export function parseEffortName(name) {
  const m = EFFORT_NAME.exec(String(name ?? ""));
  return {
    effort: m ? m[1].toLowerCase() : null,
    qualifier: m?.[2]?.trim() ?? null,
  };
}
// Snapshots saved before fallback names were read have effort null: read it again.
export const withNamedEffort = (a) => {
  if (!a) return a;
  const named = parseEffortName(a.name);
  return {
    ...a,
    effort: a.effort ?? named.effort,
    qualifier: a.qualifier ?? named.qualifier,
  };
};
export function aaModels(body) {
  if (
    !Array.isArray(body?.data) ||
    finite(body.intelligence_index_version) === null
  )
    throw new Error("Invalid AA catalogue");
  return body.data
    .filter((m) => m.model_creator?.name === "Anthropic")
    .map((m) => {
      if (
        typeof m.id !== "string" ||
        typeof m.name !== "string" ||
        typeof m.slug !== "string" ||
        !m.evaluations
      )
        throw new Error("Invalid AA model");
      const p = m.pricing ?? {},
        perf = m.performance ?? {};
      const { effort, qualifier } = parseEffortName(m.name);
      return {
        id: m.id,
        slug: m.slug,
        name: m.name,
        effort,
        qualifier,
        benchmarkVersion: String(body.intelligence_index_version),
        scores: Object.fromEntries(
          Object.entries(TASK_INDEX).map(([t, k]) => [
            t,
            finite(m.evaluations[k]),
          ]),
        ),
        rawEvaluations: m.evaluations,
        prices: {
          input: finite(p.price_1m_input_tokens),
          output: finite(p.price_1m_output_tokens),
          cacheRead: finite(p.price_1m_cache_hit_tokens),
          cacheWrite: finite(p.price_1m_cache_write_tokens),
        },
        benchmarkCostPerTask: finite(
          m.artificial_analysis_intelligence_index_cost?.cost_per_task
            ?.total_cost,
        ),
        latencyMs:
          finite(perf.median_end_to_end_response_time_seconds) === null
            ? null
            : perf.median_end_to_end_response_time_seconds * 1000,
      };
    });
}
// AA publishes one record per effort level, slugged "<runtime id>-<level>" with
// the highest level under the bare runtime id. These pairs are only proposed: the
// caller saves them as explicit mappings, and the effort in the record's own name
// must agree with the level it is proposed for.
export function suggestMappings(runtimeModel, aa) {
  return LEVELS.flatMap((level) => {
    if (!runtimeModel.efforts.includes(level)) return [];
    const slug =
      level === "max" ? runtimeModel.id : runtimeModel.id + "-" + level;
    const a = withNamedEffort(aa.find((x) => x.slug === slug));
    return a?.effort === level
      ? [
          {
            runtimeId: runtimeModel.id,
            aaSlug: slug,
            effort: level,
            qualifier: a.qualifier,
          },
        ]
      : [];
  });
}
// "claude-opus-5-6-high" → "claude-opus-5-6".
export const releaseOf = (slug) =>
  String(slug ?? "").replace(/-(?:low|medium|high|xhigh)$/, "");
// Models on the account that are newer versions of ones you confirmed (Opus 5.6 when
// you confirmed Opus 5.5) and are not confirmed themselves. Another family (a dearer
// line you never allowed) is never proposed.
const lineVersion = (id) => {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?$/.exec(id ?? "");
  return m
    ? { line: m[1], version: Number(m[2]) * 100 + Number(m[3] ?? 0) }
    : null;
};
// Entries whose line has a newer version in the same list are dropped (Opus 5.5 once
// Opus 5.6 can be used), except the models named in `keep`.
export function withoutSuperseded(list, idOf, keep = []) {
  const top = new Map();
  for (const v of list.map((x) => lineVersion(idOf(x))).filter(Boolean))
    top.set(v.line, Math.max(top.get(v.line) ?? 0, v.version));
  return list.filter((x) => {
    const v = lineVersion(idOf(x));
    return !v || v.version === top.get(v.line) || keep.includes(idOf(x));
  });
}
export function newerModels(runtime, verifiedIds = []) {
  const top = new Map();
  for (const v of verifiedIds.map(lineVersion).filter(Boolean))
    top.set(v.line, Math.max(top.get(v.line) ?? 0, v.version));
  return runtime
    .map((m) => m.id)
    .filter((id) => {
      const v = lineVersion(id);
      return v && top.has(v.line) && v.version > top.get(v.line);
    });
}
// Only exact identities are joined; human name similarity is displayed as a setup
// aid, never routing authority. Where you saved mappings for a model they are the
// whole truth for it. Otherwise the exact effort variants AA publishes for it join
// by themselves (slug "<id>-<level>", the highest level under the bare id, and the
// level the record's own name states must agree), so a new model needs no setup beyond
// confirming access. A variant benchmarked with a fallback option on joins this way
// only for a model whose access you confirmed, and stays marked as such. Failing both,
// the bare slug joins by exact identity.
// The newest Haiku, Sonnet and Opus on the account, for first-time setup. Fable is
// left out because it uses a plan much faster; it can be allowed by hand.
export function newestModels(runtime) {
  const best = new Map();
  for (const m of runtime ?? []) {
    const v = lineVersion(m.id);
    if (!v || !["haiku", "sonnet", "opus"].includes(v.line)) continue;
    if (v.version > (best.get(v.line)?.version ?? -1))
      best.set(v.line, { version: v.version, id: m.id });
  }
  return ["haiku", "sonnet", "opus"]
    .map((line) => best.get(line)?.id)
    .filter(Boolean);
}
export function joinCatalogue(
  runtime,
  benchmarks,
  mappings = [],
  verifiedIds = [],
  pages = null,
) {
  const allowed = new Set(verifiedIds);
  const snapshot = snapshotFor(benchmarks[0]?.benchmarkVersion, pages);
  // One test version for every row that can be compared here.
  const usable = Object.entries(snapshot?.models ?? {})
    .filter(([slug]) => allowed.has(releaseOf(slug)))
    .map(([, row]) => row);
  const fields = pickTests(usable);
  const aa = benchmarks.map((a) =>
    withTaskScores(withNamedEffort(a), snapshot, fields),
  );
  return runtime.flatMap((m) => {
    const explicit = mappings.filter((x) => x.runtimeId === m.id);
    const auto = explicit.length ? [] : suggestMappings(m, aa);
    const matches = explicit.length
      ? explicit.map((map) => ({
          a: aa.find((a) => a.slug === map.aaSlug),
          effort: map.effort,
          verified: true,
          source: "user",
        }))
      : auto.length
        ? auto.map((s) => ({
            a: aa.find((a) => a.slug === s.aaSlug),
            effort: s.effort,
            verified: allowed.has(m.id),
            source: "auto",
          }))
        : aa
            .filter((a) => a.slug === m.id)
            .map((a) => ({
              a,
              effort: a.effort,
              verified: false,
              source: "slug",
            }));
    if (!matches.length)
      return [
        {
          ...m,
          runtimeId: m.id,
          effort: null,
          evidence: null,
          exclusions: ["no_exact_benchmark_match"],
          routable: false,
        },
      ];
    return matches.map(({ a, effort, verified, source }) => {
      const exclusions = [];
      if (!a) exclusions.push("mapped_benchmark_missing");
      if (a?.qualifier && !verified)
        exclusions.push("benchmark_qualifier_unconfirmed");
      if (typeof m.effortSupported !== "boolean")
        exclusions.push("effort_capability_unknown");
      if (a?.effort != null && a.effort !== effort)
        exclusions.push("benchmark_effort_mismatch");
      if (!allowed.has(m.id)) exclusions.push("account_not_confirmed");
      if (effort != null && !m.efforts.includes(effort))
        exclusions.push("unsupported_effort");
      if (effort == null && m.effortSupported)
        exclusions.push("benchmark_effort_unknown");
      if (!m.capabilities || !(m.context > 0) || !(m.outputCap > 0))
        exclusions.push("capabilities_incomplete");
      return {
        ...m,
        runtimeId: m.id,
        effort: effort ?? null,
        evidence: a ?? null,
        mappingVerified: source === "user",
        mappingSource: source,
        exclusions,
        routable: exclusions.length === 0,
      };
    });
  });
}
// What a refresh changed, in words a person can act on: models that appeared on or
// left the account, plus new effort variants and score, cost, price or speed changes
// for the models whose access you confirmed (the only ones routing can use). The
// first discovery, with nothing before it, reports no new or dropped models.
export function describeRefresh(before, after, verifiedIds = [], at = null) {
  const idsOf = (r) => new Set((r?.runtime ?? []).map((m) => m.id));
  const was = idsOf(before),
    is = idsOf(after);
  const mine = (slug) =>
    verifiedIds.some(
      (id) => slug === id || LEVELS.some((l) => slug === id + "-" + l),
    );
  const rows = (r) =>
    new Map(
      (r?.aa?.models ?? []).filter((a) => mine(a.slug)).map((a) => [a.slug, a]),
    );
  const old = rows(before),
    now = rows(after);
  const fields = {
    ...Object.fromEntries(
      Object.keys(TASK_INDEX).map((t) => [t, (a) => a.scores?.[t]]),
    ),
    input: (a) => a.prices?.input,
    output: (a) => a.prices?.output,
    "cost per task": (a) => a.benchmarkCostPerTask,
    "latency ms": (a) => a.latencyMs,
  };
  const moved = (name, a, b) => {
    if (a == null && b == null) return null;
    if (a == null || b == null)
      return name + " " + (a ?? "none") + " → " + (b ?? "none");
    const big =
      name in TASK_INDEX
        ? Math.abs(b - a) >= 0.5
        : name === "cost per task"
          ? a
            ? Math.abs(b - a) / a >= 0.1
            : b !== a
          : name === "latency ms"
            ? Math.abs(b - a) >= 2000 && Math.abs(b - a) / a >= 0.3
            : a !== b;
    return big ? name + " " + a + " → " + b : null;
  };
  const changedEvidence = [];
  for (const [slug, next] of now) {
    const prev = old.get(slug);
    if (!prev) continue;
    const changes = Object.entries(fields)
      .map(([name, read]) => moved(name, read(prev), read(next)))
      .filter(Boolean);
    if (changes.length) changedEvidence.push({ slug, changes });
  }
  return {
    at,
    newModels: was.size
      ? [...is].filter((id) => !was.has(id)).slice(0, 20)
      : [],
    droppedModels: was.size
      ? [...was].filter((id) => !is.has(id)).slice(0, 20)
      : [],
    newEvidence: old.size
      ? [...now.keys()].filter((s) => !old.has(s)).slice(0, 20)
      : [],
    changedEvidence: changedEvidence.slice(0, 20),
  };
}
export async function fetchAAPages(fetchPage) {
  const all = [];
  let version = null,
    tier = null;
  for (let page = 1; page <= 20; page++) {
    const body = await fetchPage(page);
    if (
      !body.pagination ||
      body.pagination.page !== page ||
      !Number.isInteger(body.pagination.total_pages) ||
      body.pagination.total_pages < 1
    )
      throw new Error("Invalid AA pagination");
    if (version !== null && version !== body.intelligence_index_version)
      throw new Error("AA methodology changed during refresh");
    version = body.intelligence_index_version;
    tier = body.tier;
    all.push(...aaModels(body));
    if (!body.pagination.has_more) {
      if (page !== body.pagination.total_pages)
        throw new Error("Incomplete AA pages");
      return { models: all, version: String(version), tier };
    }
  }
  throw new Error("AA page limit exceeded; prior snapshot retained");
}
