import { test, expect, mock } from "claude-code/testing";

// Every agent is judged by its own task as it starts: type, model and effort. The
// fixture's cheap model reaches a quick task's floor, the strong one a critical one's.
const NOW = 2000000000000;
const FIND =
  "Look in ~/work/app/src/ for the import parser. Report paths with line numbers.";
function harness(
  $,
  on,
  { denied = [] as string[], answer = "", early = false, model = "" } = {},
) {
  const ids = ["fixture-cheap", "fixture-strong"];
  const row = (id, score, cost) => ({
    id: id + "-high",
    slug: id + "-high",
    name: id,
    effort: "high",
    benchmarkVersion: "synthetic-judge",
    scores: { general: score },
    prices: { input: 1, output: 2, cacheRead: 0.1, cacheWrite: 1.25 },
    benchmarkCostPerTask: cost,
    latencyMs: 1000,
  });
  const writes: Record<string, any> = {
    control: {
      revision: 0,
      mode: "balanced",
      routing: "auto",
      backend: "subscription",
      verifiedIds: ids,
      mappings: [],
      taskOverride: null,
      agents: "auto",
      reader: answer ? "auto" : "local",
    },
    catalogue: {
      runtime: ids.map((id) => ({
        id,
        name: id,
        line: null,
        efforts: ["high"],
        effortSupported: true,
        context: 1000000,
        outputCap: 1000,
        capabilities: {},
        thinking: { adaptive: { supported: true } },
      })),
      aa: {
        models: [row("fixture-cheap", 45, 0.05), row("fixture-strong", 100, 5)],
        fetchedAt: NOW,
      },
      lastRefresh: NOW,
      lastAARefresh: NOW,
    },
  };
  on("store.get", (_$, e) => ({ value: writes[e.key] }));
  on("store.set", (_$, e) => {
    writes[e.key] = e.value;
    return { value: undefined };
  });
  const clock = mock.clock(on, { now: NOW });
  mock.env(on, {});
  on("session.version", () => ({ value: { version: "2.1.354" } }));
  on("settings.read", () => ({ value: model ? { model } : {} }));
  on("session.authorize", () => ({ value: null }));
  on("command.register", () => ({ value: {} }));
  on("session.start", (_$, e) => ({ cwd: e.cwd }));
  on("session.usage", () => ({
    value: { context: { tokens: 1000, window: 1000000 }, rateLimits: [] },
  }));
  on("agent.list", () => ({ value: [] }));
  on("model.complete", () => ({
    value: { isAnswered: true, text: answer, usage: {} } as any,
  }));
  const registered: any[] = [];
  on("agent.register", (_$, e) => {
    registered.push(e);
    return { value: { agent: "apex:" + e.name } } as any;
  });
  const spawned: any[] = [];
  on("agent.spawn", async (_$, e) => {
    spawned.push(e);
    // The first step can run before the spawn has answered.
    if (early) await step("a" + spawned.length);
    if (denied.includes(e.subagentType)) return { deny: "not allowed" };
    return {
      model: e.model ?? "fixture-strong",
      agentId: "a" + spawned.length,
    };
  });
  on("prompt.compose", () => ({
    sections: [{ id: "intro", text: "You are Claude.", scope: "shared" }],
  }));
  const sent = new Map<string, any>();
  on("turn.step", async function* (_$, e) {
    sent.set(e.agentId ?? "main", e);
    return {
      turnId: e.turnId,
      index: e.index,
      answer: "",
      toolUses: [],
      stopReason: "end_turn",
      usage: {
        model: e.model,
        input_tokens: 100,
        output_tokens: 10,
        cache_read_input_tokens: 0,
        cache_creation_input_tokens: 0,
      },
    };
  });
  let index = 0;
  const step = async (agentId = null, model = "fixture-strong") => {
    const s = $.turn.step({
      turnId: "t",
      index: index++,
      model,
      effort: "high",
      messageCount: 2,
      ...(agentId ? { agentId } : {}),
    });
    let r = await s.next();
    while (!r.done) r = await s.next();
  };
  const spawn = (extra = {}) =>
    $.agent.spawn({
      description: "Find the import parser",
      prompt: FIND,
      subagentType: "general-purpose",
      ...extra,
    } as any);
  const start = async () => {
    await $.session.start({
      cwd: "/tmp/apex-judge-test",
      surface: "terminal",
      isInteractive: true,
    });
    await clock.settle();
    await step();
  };
  return { writes, registered, spawned, sent, step, spawn, start };
}

test("a search sent to a general agent runs as a light scout on the cheap model", async ($, on) => {
  const h = harness($, on);
  await h.start();
  expect(h.registered.map((r) => r.name).sort()).toEqual([
    "builder",
    "researcher",
    "reviewer",
    "scout",
  ]);
  const r: any = await h.spawn();
  expect(h.spawned[0].subagentType).toBe("apex:scout");
  expect(h.spawned[0].prompt).toBe(FIND);
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-cheap");
});
test("a security review keeps the strong model", async ($, on) => {
  const h = harness($, on);
  await h.start();
  const r: any = await h.spawn({ description: "Payments security review" });
  expect(h.spawned[0].subagentType).toBe("apex:reviewer");
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-strong");
});
test("the small model's reading of the agent's task raises it", async ($, on) => {
  const h = harness($, on, {
    answer: '{"tier":"critical","task":"coding","importance":4}',
  });
  await h.start();
  const r: any = await h.spawn();
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-strong");
});
test("an agent given its own model keeps it", async ($, on) => {
  const h = harness($, on);
  await h.start();
  const r: any = await h.spawn({ model: "fixture-strong" });
  expect(h.spawned[0].model).toBe("fixture-strong");
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-strong");
});
test("a rule that forbids the light type falls back to the agent that was asked for", async ($, on) => {
  const h = harness($, on, { denied: ["apex:scout"] });
  await h.start();
  const r: any = await h.spawn();
  expect(r.deny).toBeUndefined();
  expect(h.spawned.map((s) => s.subagentType)).toEqual([
    "apex:scout",
    "general-purpose",
  ]);
});
test("the main chat gets the guide, an agent without the Agent tool does not, and off removes it all", async ($, on) => {
  const h = harness($, on);
  await h.start();
  const ids = async (tools) =>
    (
      await $.prompt.compose({
        model: "fixture-strong",
        promptModel: "fixture-strong",
        surfaces: ["terminal"],
        outputStyle: null,
        traits: [],
        tools,
      } as any)
    ).sections.map((s) => s.id);
  expect(await ids(["Read", "Agent"])).toEqual(["intro", "apex:agents"]);
  expect(await ids(["Read"])).toEqual(["intro"]);
  await $.command.run({ command: "apex", args: "agents off" });
  expect(await ids(["Read", "Agent"])).toEqual(["intro"]);
  await h.spawn();
  expect(h.spawned[0].subagentType).toBe("general-purpose");
});
test("a model you pinned is never replaced through a light type", async ($, on) => {
  const h = harness($, on, { model: "fixture-strong" });
  await h.start();
  const r: any = await h.spawn();
  expect(h.spawned[0].subagentType).toBe("general-purpose");
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-strong");
});
test("a first step that beats the spawn's answer does not lose the judgement", async ($, on) => {
  const h = harness($, on, { early: true });
  await h.start();
  const r: any = await h.spawn();
  await h.step(r.agentId);
  expect(h.sent.get(r.agentId).model).toBe("fixture-cheap");
});
test("another chat turning agents off leaves this chat's instructions alone", async ($, on) => {
  const h = harness($, on);
  await h.start();
  const compose = async () =>
    (
      await $.prompt.compose({
        model: "fixture-strong",
        promptModel: "fixture-strong",
        surfaces: ["terminal"],
        outputStyle: null,
        traits: [],
        tools: ["Agent"],
      } as any)
    ).sections.map((s) => s.id);
  const before = await compose();
  expect(before).toContain("apex:agents");
  h.writes.control = { ...h.writes.control, revision: 9, agents: "off" };
  await h.step();
  expect(await compose()).toEqual(before);
});
