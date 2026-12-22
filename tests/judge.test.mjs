import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_GUIDE,
  AGENT_TYPES,
  judgeAgent,
  judgedIntent,
  leanType,
  wantsScout,
} from "../plugins/apex/core/judge.mjs";
import {
  agentPlan,
  inheritsEffort,
  initialControl,
  route,
} from "../plugins/apex/core/router.mjs";
import { tierFor } from "../plugins/apex/core/scoring.mjs";

const all = new Set(AGENT_TYPES.map((t) => t.name));
const lean = (description, prompt, type = "general-purpose") =>
  leanType(judgeAgent({ description, prompt, type }), {
    type,
    description,
    available: all,
  });
const local = "Look in ~/work/app/src/ and report paths with line numbers.";
const decided =
  "Change `src/a.ts` so empty rows are skipped.\n1. edit parse()\n2. add a test\n3. export it\nDo not touch src/b.ts. Done when npm test passes.";

test("the kind of work comes from what the agent is called", () => {
  const cases = [
    ["Find block edit and write paths", local, "scout"],
    ["Trace settings load order", local, "scout"],
    [
      "Research loan rules",
      "Search the web for the official rules.",
      "research",
    ],
    ["Find open recordings", "Search the web for free recordings.", "research"],
    ["Review importer diff", local, "review"],
    ["Security audit", local, "review"],
    ["Build W8 states", decided, "build"],
    ["Phone-side audit fixes", decided, "build"],
    ["Fix review items", decided, "build"],
    ["Run the test suites", local, "test"],
    ["Rival concepts", "Propose three directions.", "think"],
  ];
  for (const [d, p, role] of cases)
    assert.equal(judgeAgent({ description: d, prompt: p }).role, role, d);
});

test("a certain, self-contained task moves to the light type", () => {
  assert.equal(lean("Find the import parser", local), "apex:scout");
  assert.equal(lean("Find the import parser", local, "Explore"), "apex:scout");
  assert.equal(lean("Review importer diff", local), "apex:reviewer");
  assert.equal(lean("Skip empty rows, fix importer", decided), "apex:builder");
});

test("anything that may need another tool, or was chosen on purpose, stays", () => {
  for (const extra of [
    "Open the simulator and take screenshots.",
    "Use the mcp__drive__search tool.",
    "Follow the impeccable skill.",
    "Start your own subagents.",
  ])
    assert.equal(
      lean("Review importer diff", local + " " + extra),
      null,
      extra,
    );
  assert.equal(lean("Read the page", local, "web-fetch"), null);
  assert.equal(lean("Review importer diff", local, "my-reviewer"), null);
  // An open-ended build keeps every tool; so does a task nothing names.
  assert.equal(lean("Build the new home page", "Make it great."), null);
  assert.equal(lean("Stuff", "Do the thing."), null);
});

test("stakes keep a review strong whatever the small model says", () => {
  const j = judgeAgent({
    description: "Payments security review",
    prompt: local,
  });
  assert.equal(j.tier, "critical");
  assert.equal(
    judgedIntent(j, { reading: { tier: "quick" } }).readerTier,
    "hard",
  );
  const plain = judgeAgent({
    description: "Review importer diff",
    prompt: local,
  });
  assert.equal(
    judgedIntent(plain, { reading: { tier: "everyday" } }).readerTier,
    "everyday",
  );
  assert.equal(judgedIntent(plain, { save: true }).readerTier, "everyday");
});

test("an agent is planned by its own task, not the main chat's", () => {
  const control = initialControl();
  const mainIntent = {
    task: "coding",
    risk: "high",
    difficulty: "complex",
    failures: 0,
  };
  const plan = (extra) =>
    agentPlan({
      control,
      agentType: "general-purpose",
      agentModel: "m",
      mainModel: "m",
      mainIntent,
      judged: judgeAgent({ description: "Find the parser", prompt: local }),
      ...extra,
    });
  assert.equal(tierFor(plan().intent), "quick");
  // Nothing certain about it: the main task's demands stand, as before.
  const unsure = plan({ judged: judgeAgent({ description: "Stuff" }) });
  assert.equal(tierFor(unsure.intent), "critical");
  // A given model is kept; an effort it only inherited is still judged.
  assert.equal(plan({ modelGiven: true }).route, false);
  const given = plan({ modelGiven: true, effortInherited: true });
  assert.deepEqual([given.route, given.lockModel], [true, true]);
  // APEX's own types name a fallback model, which is not a choice.
  assert.equal(
    plan({ agentType: "apex:scout", agentModel: "sonnet-x" }).route,
    true,
  );
  assert.equal(
    plan({ control: { ...control, agents: "off" } }).reason,
    "agent_routing_off",
  );
});

test("the scout note waits for a long chat and a reason", () => {
  const base = { tokens: 250000, searches: 9, notedAt: 240000, sinceNote: 4 };
  assert.equal(wantsScout(base), true);
  assert.equal(wantsScout({ ...base, searches: 2 }), false);
  assert.equal(wantsScout({ ...base, searches: 2, notedAt: 100000 }), true);
  assert.equal(wantsScout({ ...base, sinceNote: 1 }), false);
  assert.equal(wantsScout({ ...base, tokens: 60000 }), false);
  assert.equal(wantsScout({ ...base, tier: "quick" }), false);
  assert.equal(wantsScout({ ...base, agents: "off" }), false);
});

test("every light type is named in the guide and none can start agents", () => {
  for (const t of AGENT_TYPES) {
    assert.ok(AGENT_GUIDE.includes("`apex:" + t.name + "`"), t.name);
    assert.ok(!t.tools.includes("Agent"));
  }
  for (const name of ["scout", "researcher", "reviewer"]) {
    const tools = AGENT_TYPES.find((t) => t.name === name).tools;
    assert.ok(!tools.includes("Edit") && !tools.includes("Write"));
  }
});

// An agent on Opus 5.6 was once sent to Opus 5.5 because only 5.5 was confirmed.
test("an older version never replaces a newer one that can be used", () => {
  const row = (runtimeId, effort, score, cost) => ({
    runtimeId,
    effort,
    routable: true,
    context: 200000,
    outputCap: 1000,
    capabilities: {},
    thinking: {},
    evidence: {
      benchmarkVersion: "v",
      scores: { general: score },
      prices: { input: 1, output: 2 },
      benchmarkCostPerTask: cost,
      latencyMs: 1000,
    },
  });
  // The older one is made far cheaper and stronger, so only the rule can stop it.
  const models = [
    row("claude-opus-5-5", "high", 90, 0.01),
    row("claude-opus-5-6", "high", 60, 2),
    row("claude-opus-5-6", "low", 55, 1),
  ];
  const go = (from) =>
    route({
      models,
      fetchedAt: 1000,
      now: 2000,
      inputTokens: 0,
      original: { model: from, effort: "high" },
      control: {
        ...initialControl(),
        backend: "subscription",
        verifiedIds: ["claude-opus-5-5"],
      },
      intent: {
        task: "general",
        risk: "normal",
        difficulty: "standard",
        failures: 0,
      },
    });
  for (const from of ["claude-opus-5-6", "claude-haiku-5-5"])
    assert.equal(go(from).pair.model, "claude-opus-5-6", from);
  // The model you chose yourself stays allowed.
  assert.equal(go("claude-opus-5-5").pair.model, "claude-opus-5-5");
});

test("an agent that needs a web page is never made a scout", () => {
  for (const [description, prompt, type] of [
    [
      "Look up Stripe idempotency rules",
      "Search the web for Stripe's official documentation.",
      "Explore",
    ],
    [
      "Look up idempotency rules",
      "Read https://stripe.com/blog/idempotency and report.",
      "Explore",
    ],
    [
      "Find where pay.ts calls Stripe",
      "Look in ~/app/src/pay.ts and fetch https://stripe.com/blog/idempotency",
      "general-purpose",
    ],
  ])
    assert.notEqual(lean(description, prompt, type), "apex:scout", description);
});
test("a review of access rules is high stakes even when its label is only a number", () => {
  const j = judgeAgent({
    description: "Review PR 412",
    prompt: "It rewrites the RLS policies and the payments table checks.",
  });
  assert.equal(j.stakes, true);
  assert.notEqual(
    judgedIntent(j, { save: true, reading: { tier: "quick" } }).readerTier,
    "quick",
  );
});
test("only built-in agents are taken to run at the chat's effort", () => {
  assert.equal(inheritsEffort("general-purpose"), true);
  assert.equal(inheritsEffort("my-reviewer"), false);
});
test("a very long blank prompt is judged at once", () => {
  const t = performance.now();
  judgeAgent({ description: "x", prompt: "\n".repeat(12000) });
  assert.ok(performance.now() - t < 200);
});
