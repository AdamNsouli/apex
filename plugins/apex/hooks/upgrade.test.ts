import { test, expect, mock } from "claude-code/testing";

// What somebody already has on disk when they install this version. The first test
// starts from what 0.24 saved, the second from nothing at all.
const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const NOW = 1797918000000;
const model = (id) => ({
  id,
  name: id,
  line: null,
  efforts: LEVELS,
  effortSupported: true,
  context: 1000000,
  outputCap: 128000,
  capabilities: {},
  thinking: { adaptive: { supported: true } },
});
// Scores as 0.24 kept them: index 5.1, no cost and no response time.
const benchmark = (id, effort, score) => ({
  id: id + effort,
  slug: effort === "max" ? id : id + "-" + effort,
  name: id + " (" + effort + ")",
  effort,
  qualifier: null,
  benchmarkVersion: "5.1",
  scores: { general: score },
  rawEvaluations: {},
  prices: { input: 5, output: 25 },
  benchmarkCostPerTask: null,
  latencyMs: null,
});
const from024 = () => ({
  control: {
    revision: 57,
    mode: "balanced",
    routing: "auto",
    creditsConsent: false,
    budgetUsd: 0,
    taskOverride: null,
    verifiedIds: ["claude-haiku-5-5", "claude-sonnet-5-5", "claude-opus-5-5"],
    mappings: LEVELS.map((effort) => ({
      runtimeId: "claude-opus-5-5",
      aaSlug: "claude-opus-5-5" + (effort === "max" ? "" : "-" + effort),
      effort,
    })),
    backend: "subscription",
    modeRevision: 57,
    modeConsumedRevision: 57,
    qualityOnce: null,
    ultracode: "off",
    agents: "auto",
    main: "lock",
    context: 200000,
    reader: "auto",
    output: "trim",
    limits: "auto",
    consumedBy: "old-chat:10:main",
    consumedOnceRevision: null,
  },
  catalogue: {
    runtime: [
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-sonnet-5-6",
      "claude-opus-5-5",
      "claude-opus-5-6",
    ].map(model),
    aa: {
      models: LEVELS.map((e, i) => benchmark("claude-opus-5-5", e, 50 + i)),
      version: "5.1",
      tier: "free",
      fetchedAt: NOW - 3600000,
      source: "https://artificialanalysis.ai/",
    },
    lastRefresh: NOW - 3600000,
    lastAARefresh: NOW - 3600000,
    lastChange: null,
  },
  display: { dock: "compact" },
  ultracodeArmed: false,
  history: [
    {
      at: NOW - 86400000,
      set: "claude-opus-5-5",
      req: "claude-opus-5-5",
      eff: "low",
      ans: "claude-opus-5-5",
      tier: "simple",
      agent: false,
    },
  ],
  learning: { kinds: {}, recent: [] },
});
function harness($, on, writes: Record<string, any>, reading = true) {
  const sent: any[] = [];
  on("store.get", (_$, e) => ({ value: writes[e.key] }));
  on("store.set", (_$, e) => {
    writes[e.key] = e.value;
    return { value: undefined };
  });
  const clock = mock.clock(on, { now: NOW });
  mock.env(on, {});
  on("session.version", () => ({ value: { version: "2.1.354" } }));
  on("settings.read", () => ({ value: {} }));
  on("command.register", () => ({ value: {} }));
  on("session.start", (_$, e) => ({ cwd: e.cwd }));
  on("session.authorize", () => ({ value: null }));
  on("agent.list", () => ({ value: [] }));
  on("session.usage", () => ({
    value: reading ? { context: { tokens: 50000, window: 1000000 } } : null,
  }));
  on("ui.render", { component: "AbovePrompt" }, async ($, e) =>
    $.ui.resolve(e).Text({ children: "" }),
  );
  on("http.fetch", () => ({
    value: { status: 503, ok: false, headers: {}, text: "" },
  }));
  on("turn.step", async function* (_$, e) {
    sent.push({ model: e.model, effort: e.effort });
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: "end_turn",
      usage: {
        model: e.model,
        input_tokens: 10,
        output_tokens: 10,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    };
  });
  return {
    sent,
    start: async () => {
      await $.session.start({
        cwd: "/tmp/apex-upgrade",
        surface: "terminal",
        isInteractive: true,
      });
      await clock.settle();
    },
    step: async () => {
      const s = $.turn.step({
        turnId: "t",
        index: 0,
        model: "claude-opus-5-6",
        effort: "max",
        messageCount: 2,
      });
      let r = await s.next();
      while (!r.done) r = await s.next();
      await clock.settle();
    },
    strip: () =>
      $.ui.mount({
        plugin: "apex",
        surface: "terminal",
        component: "AbovePrompt",
        props: {
          hasSurvey: false,
          isWorking: false,
          maxRows: 4,
          bodyColumns: 120,
          scroll: { offset: 0, bodyRows: 4 },
          view: {},
        },
      }),
  };
}
test("settings and history saved by 0.24 are kept, and routing works at once", async ($, on) => {
  const writes: Record<string, any> = from024();
  const before = from024().control;
  const h = harness($, on, writes);
  await h.start();
  const ui = await h.strip();
  // The newer models are offered, never switched on by the upgrade.
  expect(await ui.find({ key: "newer-use" })).toBeDefined();
  expect(writes.control.verifiedIds).toEqual(before.verifiedIds);
  await h.step();
  // The chat's own newer model is tuned, not swapped for the older one allowed.
  expect(h.sent[0].model).toBe("claude-opus-5-6");
  expect(h.sent[0].effort).not.toBe("max");
  for (const key of [
    "mode",
    "backend",
    "verifiedIds",
    "mappings",
    "ultracode",
    "agents",
    "main",
    "context",
    "reader",
    "output",
    "limits",
  ])
    expect(writes.control[key]).toEqual(before[key]);
  expect(writes.display.dock).toBe("compact");
  expect(writes.history.length).toBe(2);
  expect(writes.history.some((r) => r.at === NOW - 86400000)).toBe(true);
  // One press takes the offer, and keeps what was allowed before.
  await ui.press({ key: "newer-use" });
  expect(writes.control.verifiedIds).toContain("claude-opus-5-6");
  expect(writes.control.verifiedIds).toContain("claude-opus-5-5");
  await ui.unmount();
});
test("a request with no usage reading goes out as it was", async ($, on) => {
  const h = harness($, on, from024(), false);
  await h.start();
  await h.step();
  expect(h.sent[0]).toEqual({ model: "claude-opus-5-6", effort: "max" });
  // Held on purpose, with the reason saved: not a crash the engine skipped.
  const why = (await $.command.run({ command: "apex", args: "why" })).text;
  expect(why).toContain("context_tokens_unknown");
});
test("a first run with nothing saved changes no request and says what is missing", async ($, on) => {
  const writes: Record<string, any> = {};
  const h = harness($, on, writes);
  await h.start();
  const ui = await h.strip();
  expect(await ui.find({ key: "dock-inspect" })).toBeDefined();
  expect(await ui.find({ key: "fix" })).toBeDefined();
  await h.step();
  expect(h.sent[0]).toEqual({ model: "claude-opus-5-6", effort: "max" });
  await ui.unmount();
});
