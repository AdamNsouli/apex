// Reviewed facts and operational advice, not benchmark scores or account access.
// Runtime discovery and explicit user confirmation remain routing authority.
export const GUIDANCE_REVIEWED_AT = "2026-12-22";
export const GUIDANCE_REVIEW_DAYS = 30;
export const GUIDANCE_SOURCES = Object.freeze({
  models: "https://platform.claude.com/docs/en/models/overview",
  effort: "https://platform.claude.com/docs/en/build-with-claude/effort",
  thinking:
    "https://platform.claude.com/docs/en/build-with-claude/thinking/adaptive",
  choosing:
    "https://platform.claude.com/docs/en/about-claude/models/choosing-a-model",
  caching:
    "https://platform.claude.com/docs/en/build-with-claude/prompt-caching",
  code: "https://code.claude.com/docs/en/model-config",
  codeCaching: "https://code.claude.com/docs/en/prompt-caching",
  costs: "https://code.claude.com/docs/en/costs",
});
const levels = Object.freeze(["low", "medium", "high", "xhigh", "max"]);
const profile = (defaultEffort, purpose, startingEffort, thinking) =>
  Object.freeze({
    apiDefaultEffort: defaultEffort,
    purpose,
    startingEffort: Object.freeze(startingEffort),
    thinking: Object.freeze(thinking),
    efforts: levels,
    contextTokens: 1000000,
    maxOutputTokens: 128000,
    perMessageEffort: true,
  });
export const MODEL_GUIDANCE = Object.freeze({
  "claude-opus-5-6": profile(
    "medium",
    "Long-running agentic coding and knowledge work",
    {
      simple: "low where quality holds",
      specified: "medium",
      demanding: "higher effort where an evaluation shows a gain",
    },
    { default: "adaptive", alwaysOn: true },
  ),
  "claude-sonnet-5-6": profile(
    "medium",
    "Speed with strong intelligence for everyday work",
    {
      simple: "low (cheaper, checks less)",
      specified: "medium",
      demanding: "high, then xhigh, before max",
    },
    { default: "adaptive", alwaysOn: true },
  ),
  "claude-haiku-5-5": profile(
    "medium",
    "Short tools, classification, extraction and high-volume work",
    { simple: "low", specified: "medium", demanding: "high" },
    {
      default: "adaptive",
      withoutUpfront: "disabled",
      withoutUpfrontMax: "high",
    },
  ),
  "claude-sonnet-5-5": profile(
    "high",
    "Everyday coding and multistep tool workflows",
    { simple: "low or medium", specified: "medium", demanding: "high" },
    {
      default: "adaptive",
      withoutUpfront: "between_tools",
      withoutUpfrontMax: "high",
    },
  ),
  "claude-opus-5-5": profile(
    "medium",
    "Complex coding, reasoning and long-running knowledge work",
    {
      simple: "evaluate lower effort",
      specified: "medium",
      demanding: "sweep high and xhigh",
    },
    { default: "adaptive", alwaysOn: true },
  ),
  "claude-fable-5-2": profile(
    "high",
    "Demanding reasoning and long-horizon work after an evaluated capability gap",
    {
      simple: "evaluate lower effort",
      specified: "high",
      demanding: "evaluate xhigh",
    },
    { default: "adaptive", alwaysOn: true },
  ),
});

export function guidanceForModel(id) {
  if (!Object.hasOwn(MODEL_GUIDANCE, id ?? "")) return null;
  return {
    model: id,
    reviewedAt: GUIDANCE_REVIEWED_AT,
    source: GUIDANCE_SOURCES.effort,
    ...MODEL_GUIDANCE[id],
  };
}
export function guidanceStatus(now) {
  const ageDays = Number.isFinite(now)
    ? (now - Date.parse(GUIDANCE_REVIEWED_AT + "T00:00:00Z")) / 86400000
    : NaN;
  return {
    reviewedAt: GUIDANCE_REVIEWED_AT,
    stale: !Number.isFinite(ageDays) || ageDays > GUIDANCE_REVIEW_DAYS,
    effortTransport:
      "per message on an API key or subscription (cache kept); priced as a rewrite elsewhere",
    authority:
      "advice only; runtime capabilities and user access remain authoritative",
  };
}
export function guidanceText({
  model = null,
  runtime = [],
  verifiedIds = [],
  now,
}) {
  const status = guidanceStatus(now);
  const ids = model ? [model] : Object.keys(MODEL_GUIDANCE);
  return [
    `Anthropic guidance reviewed ${status.reviewedAt}${status.stale ? " (review overdue)" : ""}.`,
    ...ids.map((id) => {
      const g = guidanceForModel(id),
        live = runtime.find((m) => m.id === id);
      return g
        ? `${id}: API default ${g.apiDefaultEffort}; bounded implementation ${g.startingEffort.specified}; harder work ${g.startingEffort.demanding}. ${g.purpose}. Runtime efforts: ${live?.efforts?.join(", ") || "not discovered"}. User-confirmed: ${verifiedIds.includes(id) ? "yes" : "no"}.`
        : `${id}: no reviewed model-specific advice; use discovered capabilities, not a guessed alias/default.`;
    }),
    "Effort labels are model-specific; max is unconstrained spending, not a routine requirement. Evaluate quality before lowering effort or changing models.",
    "Thinking uses the output budget. Model/API defaults do not prove a native host's effective effort. Runtime limits and manual pins win.",
    "Cache: a model switch stores the whole conversation again. An effort change keeps it on an API key or a subscription for Opus 5.5+, Sonnet 5.5+, Fable 5.1+ and Haiku 5.5; APEX prices it as a rewrite with experimental betas off, on a gateway or cloud provider, or once it sees a change lose the cache.",
    "Benchmark USD is not subscription quota or a measured success probability. This command does not enable any model or spend credits.",
    ...Object.entries(GUIDANCE_SOURCES).map(([name, url]) => `${name}: ${url}`),
  ].join("\n");
}
