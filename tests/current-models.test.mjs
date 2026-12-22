import test from "node:test";
import assert from "node:assert/strict";
import {
  parseReleasePage,
  joinPages,
  pickTests,
} from "../plugins/apex/core/aa-pages.mjs";
import {
  catalogueFromPages,
  joinCatalogue,
  newerModels,
  withShipped,
} from "../plugins/apex/core/catalogue.mjs";
import {
  route,
  initialControl,
  agentPlan,
} from "../plugins/apex/core/router.mjs";
import { TASK_SCORES } from "../plugins/apex/core/task-scores.mjs";
import { present } from "../plugins/apex/core/presentation.mjs";

// A page in AA's shape: escaped JSON split across streamed chunks, mid-object.
const id = "00000000-0000-0000-0000-000000000000";
const model = (slug, name, index, extra = {}) => ({
  id,
  slug,
  name,
  intelligenceIndex: index,
  note: 'a "quoted" } brace',
  capabilities: { legal: 50 },
  terminalBench41: 0.6,
  frontiercode20: 0.4,
  price1mInputTokens: 4,
  price1mOutputTokens: 20,
  cacheHitPrice: 0.2,
  intelligenceIndexTimePerTask: 250,
  intelligenceIndexCostPerTask: { cost: { total: 1.5 } },
  ...extra,
});
function page(models, version = "5.1") {
  const data = JSON.stringify({ models });
  const cut = Math.floor(data.length / 2);
  return (
    `<p>Intelligence Index v5.0.2</p><p>Intelligence Index v${version}</p><p>Intelligence Index v${version}</p>` +
    [data.slice(0, cut), data.slice(cut)]
      .map(
        (c) => `<script>self.__next_f.push([1,${JSON.stringify(c)}])</script>`,
      )
      .join("")
  );
}
test("a release page yields every effort level with scores, prices, cost and time", () => {
  const p = parseReleasePage(
    page([
      model("claude-x-1", "X 1 (Max)", 60),
      model("claude-x-1-low", "X 1 (Low)", 50),
      model("claude-y-1", "Y 1 (Max)", 99),
    ]),
    "claude-x-1",
  );
  assert.equal(p.version, "5.1");
  assert.deepEqual(Object.keys(p.models), ["claude-x-1", "claude-x-1-low"]);
  const low = p.models["claude-x-1-low"];
  assert.equal(low.general, 50);
  assert.equal(low.costPerTask, 1.5);
  assert.equal(low.timePerTaskS, 250);
  assert.deepEqual(low.tests, { terminalBench41: 0.6, frontiercode20: 0.4 });
});
test("a changed or hostile page gives nothing rather than wrong numbers", () => {
  assert.equal(parseReleasePage("<html>moved</html>", "claude-x-1"), null);
  assert.equal(parseReleasePage(page([]), "claude-x-1"), null);
  assert.equal(parseReleasePage(null, "claude-x-1"), null);
  const p = parseReleasePage(
    page([
      model("claude-x-1", "X", 60, {
        terminalBench41: "0.9",
        frontiercode20: 7,
      }),
    ]),
    "claude-x-1",
  );
  assert.deepEqual(p.models["claude-x-1"].tests, {});
});
test("pages of another index version are not mixed in, nor tests of another version", () => {
  const a = { version: "5.1", models: { a: {} } };
  assert.deepEqual(
    Object.keys(joinPages([a, { version: "6", models: { b: {} } }], 1).models),
    ["a"],
  );
  assert.equal(joinPages([null], 1), null);
  assert.equal(
    pickTests([
      { tests: { terminalBench40: 0.5, terminalBench41: 0.6 } },
      { tests: { terminalBench40: 0.4 } },
    ]).terminal,
    "terminalBench40",
  );
});

// The account state found on 22 Dec 2026: 5.6 is live, only 5.5 was confirmed.
const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const runtime = [
  "claude-sonnet-5-6",
  "claude-opus-5-6",
  "claude-fable-5-2",
  "claude-haiku-5-5",
  "claude-sonnet-5-5",
  "claude-opus-5-5",
].map((m) => ({
  id: m,
  name: m,
  efforts: LEVELS,
  effortSupported: true,
  context: 1000000,
  outputCap: 128000,
  thinking: { adaptive: { supported: true } },
  capabilities: {},
}));
const verified = ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"];
const aa = catalogueFromPages(TASK_SCORES);
const control = {
  ...initialControl(),
  backend: "subscription",
  verifiedIds: verified,
};
const native = { model: "claude-opus-5-6", effort: "high" };
const intent = {
  task: "agentic_coding",
  risk: "normal",
  difficulty: "standard",
  failures: 0,
};
const join = (ids) => joinCatalogue(runtime, aa.models, [], ids);
const ask = (models, extra = {}) =>
  route({
    original: native,
    control,
    intent,
    models,
    fetchedAt: aa.fetchedAt,
    now: aa.fetchedAt + 1000,
    inputTokens: 100000,
    effortCacheMode: "per_message",
    ...extra,
  });
test("newer versions of confirmed models are proposed; another family never is", () => {
  assert.deepEqual(newerModels(runtime, verified), [
    "claude-sonnet-5-6",
    "claude-opus-5-6",
  ]);
  assert.deepEqual(newerModels(runtime, ["claude-opus-5-6"]), []);
  assert.deepEqual(newerModels(runtime, []), []);
});
test("the public pages alone are enough to route, on the task's own benchmark", () => {
  const r = ask(join([...verified, native.model]), { lockModel: true });
  assert.equal(r.pair.model, "claude-opus-5-6");
  assert.equal(r.reason, "balanced_policy");
  assert.equal(r.scoreBasis, "agentic_coding");
  assert.equal(r.waitBasis, "task_time");
});
test("a subagent that inherits a new main model is never moved to a weaker, dearer old one", () => {
  const plan = agentPlan({
    control,
    agentType: "general-purpose",
    agentModel: native.model,
    mainModel: native.model,
    mainIntent: intent,
  });
  const pick = ask(join([...verified, native.model]), {
    intent: plan.intent,
    inputTokens: 0,
  });
  assert.equal(pick.pair.model, "claude-opus-5-6");
});
test("the task-time wait limit keeps the slowest efforts out of everyday work", () => {
  const r = ask(join([...verified, native.model]), { inputTokens: 0 });
  assert.ok(r.ranked.every((p) => p.latencyMs <= 450000));
});
test("a model with no benchmark row is named, not silently ignored", () => {
  const d = present({
    now: 1000,
    connected: true,
    control,
    evidenceFetchedAt: 900,
    catalogue: [{ routable: true }],
    events: [
      {
        kind: "request",
        status: "complete",
        reason: "baseline_evidence_unknown",
        original: { model: "claude-opus-7" },
      },
    ],
  });
  assert.equal(d.status, "Watching only");
  assert.match(d.blocker, /Opus 7/);
});

test("impossible figures drop the row instead of reaching the router", () => {
  for (const bad of [
    { intelligenceIndex: 1e300 },
    { intelligenceIndex: -4 },
    { price1mInputTokens: -1 },
    { intelligenceIndexTimePerTask: -9 },
    { intelligenceIndexCostPerTask: { cost: { total: -3 } } },
  ]) {
    const read = parseReleasePage(
      page([
        model("claude-opus-5-6", "Opus 5.6", 64),
        model("claude-opus-5-6-high", "Opus 5.6 (high)", 61, bad),
      ]),
      "claude-opus-5-6",
    );
    assert.deepEqual(Object.keys(read.models), ["claude-opus-5-6"]);
  }
});

test("a page that never closes its objects is given up on quickly", () => {
  const junk = `{"id":"${id}","slug":"claude-opus-5-6","name":"x",`.repeat(
    20000,
  );
  const started = Date.now();
  assert.equal(
    parseReleasePage("Intelligence Index v5.1" + junk, "claude-opus-5-6"),
    null,
  );
  assert.ok(Date.now() - started < 1500);
});

test("saved benchmarks gain newer models from the shipped copy, same index version only", () => {
  const row = (slug, benchmarkVersion, general) => ({
    slug,
    benchmarkVersion,
    scores: { general },
  });
  const shipped = { models: [row("a", "5.1", 1), row("b", "5.1", 2)] };
  const saved = { fetchedAt: 9, models: [row("a", "5.1", 7)] };
  const joined = withShipped(saved, shipped);
  assert.deepEqual(
    joined.models.map((m) => [m.slug, m.scores.general]),
    [
      ["a", 7],
      ["b", 2],
    ],
  );
  assert.equal(joined.fetchedAt, 9);
  const older = { models: [row("a", "5", 7)] };
  assert.equal(withShipped(older, shipped), older);
  assert.equal(withShipped(null, shipped), null);
});
