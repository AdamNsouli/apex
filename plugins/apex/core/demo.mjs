// Made-up requests, agents and a plan reading, every one labelled as demo, so the
// strip and panel can be looked at without spending any usage.
import { historyRow } from "./report.mjs";

// [score, cost per task] per effort: fictional, close to the shape of real ones.
const FIGURES = {
  "claude-haiku-5-5": { low: [17, 0.18], medium: [24, 0.26], high: [31, 0.4] },
  "claude-sonnet-5-6": {
    low: [46, 0.56],
    medium: [49, 0.74],
    high: [54, 1.42],
  },
  "claude-opus-5-6": {
    low: [59, 1.44],
    medium: [60, 1.75],
    high: [61, 2.2],
    xhigh: [62, 3.48],
    max: [65, 11.56],
  },
};
const YOURS = { model: "claude-opus-5-6", effort: "high" };
const PLAN = [
  ["claude-sonnet-5-6", "medium", "everyday"],
  ["claude-haiku-5-5", "low", "quick"],
  ["claude-opus-5-6", "high", "hard"],
  ["claude-opus-5-6", "xhigh", "critical"],
  ["claude-sonnet-5-6", "low", "everyday"],
  ["claude-haiku-5-5", "medium", "quick"],
  ["claude-opus-5-6", "medium", "hard"],
  ["claude-opus-5-6", "low", "everyday"],
];
const evidence = (model, effort) => {
  const [score, cost] = FIGURES[model][effort];
  return {
    model,
    effort,
    taskScore: score,
    intelligence: score,
    benchmarkCostPerTask: cost,
    aaSlug: model + "-" + effort,
    benchmarkVersion: "demo",
  };
};
const candidate = (model, effort) => {
  const [score, cost] = FIGURES[model][effort];
  return {
    model,
    effort,
    rawScore: score,
    costPerTaskUsd: cost,
    costUpperUsd: cost / 10,
  };
};
export function demoData(now, sequence) {
  const n = PLAN.length;
  const events = PLAN.map(([model, effort, tier], i) => {
    const at = now - (n - i) * 60000;
    return {
      id: "demo:" + (i + 1),
      demo: true,
      mode: "balanced",
      sequence: sequence(),
      timestamp: at,
      startedAt: at,
      completedAt: at + 9000 + i * 1000,
      kind: "request",
      status: "complete",
      agentId: null,
      task: "coding",
      risk: "normal",
      revision: 1,
      tier,
      reason: "balanced_policy",
      original: YOURS,
      apexRequested: { model, effort },
      responseModel: model,
      ranked: [
        candidate("claude-opus-5-6", "high"),
        candidate("claude-opus-5-6", "medium"),
        candidate("claude-opus-5-6", "low"),
        candidate("claude-sonnet-5-6", "medium"),
        candidate("claude-sonnet-5-6", "low"),
      ],
      decisionSnapshot: {
        fetchedAt: now - 3600000,
        selected: evidence(model, effort),
        baseline: evidence(YOURS.model, YOURS.effort),
      },
    };
  });
  const agent = (id, more) => ({
    id: "demo:" + id,
    demo: true,
    asked: "general-purpose",
    modelGiven: false,
    status: "done",
    endedAt: null,
    ...more,
  });
  return {
    events,
    agents: [
      agent("scout", {
        type: "apex:scout",
        description: "Find where sign-in tokens refresh",
        model: "claude-sonnet-5-6",
        effort: "low",
        tier: "quick",
        steps: 6,
        at: now - 40000,
        status: "running",
      }),
      agent("reviewer", {
        type: "apex:reviewer",
        description: "Review the payment rules",
        model: "claude-opus-5-6",
        effort: "high",
        tier: "critical",
        steps: 14,
        at: now - 95000,
        status: "running",
      }),
      agent("researcher", {
        type: "apex:researcher",
        description: "Check the refund window in the docs",
        model: "claude-sonnet-5-6",
        effort: "medium",
        tier: "everyday",
        steps: 9,
        at: now - 400000,
        endedAt: now - 320000,
      }),
    ],
    rateLimits: [
      {
        kind: "five_hour",
        percentUsed: 82,
        resetsAt: new Date(now + 5400000).toISOString(),
      },
      {
        kind: "seven_day",
        percentUsed: 41,
        resetsAt: new Date(now + 3 * 86400000).toISOString(),
      },
    ],
    trimmed: 2,
    notes: { scout: 1, review: 0, team: 0 },
    // A made-up week for /apex report: 3–11 requests a day.
    history: Array.from({ length: 49 }, (_, i) => {
      const [model, effort] = PLAN[i % n];
      return historyRow(now - (i % 7) * 86400000 - i * 600000, {
        original: { model: YOURS.model },
        requested: { model, effort },
        answered: model,
        tier: "everyday",
        agent: i % 9 === 0,
      });
    }).filter((_, i) => i % 7 !== 3 || i < 20),
  };
}
