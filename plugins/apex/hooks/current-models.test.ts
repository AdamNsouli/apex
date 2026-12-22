import { test, expect, mock } from "claude-code/testing";

// The account state found on 22 Dec 2026: Claude moved the chat to a newer Opus than
// the ones confirmed in APEX, and there is no Artificial Analysis key.
const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const NOW = 1797918000000;
function harness(
  $,
  on,
  {
    verified = ["claude-opus-5-5"],
    backend = "subscription",
    limit = "five_hour",
    env = {},
    display = undefined,
  }: Record<string, any> = {},
) {
  const writes: Record<string, any> = {
    control: {
      revision: 0,
      mode: "balanced",
      routing: "auto",
      backend,
      verifiedIds: verified,
      mappings: [],
      taskOverride: null,
    },
    catalogue: {
      runtime: ["claude-opus-5-6", "claude-opus-5-5", "claude-fable-5-2"].map(
        (id) => ({
          id,
          name: id,
          line: null,
          efforts: LEVELS,
          effortSupported: true,
          context: 1000000,
          outputCap: 128000,
          capabilities: {},
          thinking: { adaptive: { supported: true } },
        }),
      ),
      aa: null,
      lastRefresh: NOW,
      lastAARefresh: 0,
    },
    ...(display ? { display } : {}),
  };
  const sent: any[] = [],
    fetched: string[] = [];
  on("store.get", (_$, e) => ({ value: writes[e.key] }));
  on("store.set", (_$, e) => {
    writes[e.key] = e.value;
    return { value: undefined };
  });
  const clock = mock.clock(on, { now: NOW });
  mock.env(on, env);
  on("session.version", () => ({ value: { version: "2.1.354" } }));
  on("settings.read", () => ({ value: {} }));
  on("command.register", () => ({ value: {} }));
  on("session.start", (_$, e) => ({ cwd: e.cwd }));
  on("session.authorize", () => ({ value: null }));
  on("agent.list", () => ({ value: [] }));
  on("session.usage", () => ({
    value: {
      context: { tokens: 50000, window: 1000000 },
      rateLimits: [{ kind: limit, percentUsed: 10 }],
    },
  }));
  on("http.fetch", (_$, e) => {
    fetched.push(e.url);
    return { value: { status: 503, ok: false, headers: {}, text: "" } };
  });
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
        cache_read_input_tokens: 50000,
        cache_creation_input_tokens: 0,
      },
    };
  });
  return {
    writes,
    sent,
    fetched,
    settle: () => clock.settle(),
    start: async () => {
      await $.session.start({
        cwd: "/tmp/apex-current-models",
        surface: "terminal",
        isInteractive: true,
      });
      await clock.settle();
    },
    step: async (extra = {}) => {
      const s = $.turn.step({
        turnId: "t",
        index: 0,
        model: "claude-opus-5-6",
        effort: "max",
        messageCount: 2,
        ...extra,
      });
      let r = await s.next();
      while (!r.done) r = await s.next();
      await clock.settle();
    },
  };
}
test("a chat on an unconfirmed model still has its effort tuned, and stays on that model", async ($, on) => {
  const h = harness($, on);
  await h.start();
  await h.step();
  expect(h.sent[0].model).toBe("claude-opus-5-6");
  expect(h.sent[0].effort).not.toBe("max");
});
test("a subagent that inherited it is not moved to the older model", async ($, on) => {
  const h = harness($, on);
  await h.start();
  await h.step();
  await h.step({ agentId: "worker" });
  expect(h.sent[1].model).toBe("claude-opus-5-6");
});
test("a subscription needs no billing setup, and no model is confirmed for you", async ($, on) => {
  const h = harness($, on, { backend: "unknown", verified: [] });
  await h.start();
  await h.step();
  expect(h.writes.control.backend).toBe("subscription");
  expect(h.writes.control.verifiedIds).toEqual([]);
  expect(h.sent[0].effort).not.toBe("max");
});
test("only the public pages of usable or proposed models are read, and a failure keeps the data", async ($, on) => {
  const h = harness($, on);
  await h.start();
  expect(h.fetched.sort()).toEqual([
    "https://artificialanalysis.ai/models/claude-opus-5-5",
    "https://artificialanalysis.ai/models/claude-opus-5-6",
  ]);
  await h.step();
  expect(h.fetched.length).toBe(2);
  expect(h.sent[0].effort).not.toBe("max");
});
for (const [name, extra] of [
  ["spend limit", { limit: "spend_limit" }],
  ["base URL", { env: { ANTHROPIC_BASE_URL: "https://gateway.example" } }],
] as any)
  test(`a gateway's metered spend is never taken for a subscription (${name})`, async ($, on) => {
    const h = harness($, on, { backend: "unknown", verified: [], ...extra });
    await h.start();
    await h.step();
    expect(h.writes.control.backend).toBe("unknown");
    expect(h.sent[0].effort).toBe("max");
  });
test("Not now in one chat keeps what another chat saved", async ($, on) => {
  on("ui.render", { component: "AbovePrompt" }, async ($, e) =>
    $.ui.resolve(e).Text({ children: "" }),
  );
  const h = harness($, on);
  await h.start();
  await h.step();
  h.writes.display = { dock: "compact", skipModels: ["claude-sonnet-5-6"] };
  const ui = await $.ui.mount({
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
  });
  await ui.press({ key: "newer-skip" });
  await h.settle();
  expect(h.writes.display.dock).toBe("compact");
  expect(h.writes.display.skipModels).toEqual([
    "claude-sonnet-5-6",
    "claude-opus-5-6",
  ]);
});
