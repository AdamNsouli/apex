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
import { agentPlan, initialControl } from "../plugins/apex/core/router.mjs";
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
