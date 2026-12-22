import { duration, verdict } from "./receipt.mjs";
import { migrateMode } from "./scoring.mjs";
export const VERSION = "0.27.0-beta.1";
export const MODES = {
  save: {
    label: "Save",
    short: "Save",
    plain: "Cheaper picks, for when a limit is close.",
    detail:
      "Spends less: a slightly lower bar and cheaper picks, for when your usage limit is close. Critical tasks keep their full bar.",
  },
  balanced: {
    label: "Balanced",
    short: "Balanced",
    plain: "The best value for each task.",
    detail:
      "Matches reasoning to the task. Specified implementation uses a smaller execution budget; harder decisions keep stronger picks. No automatic Ultracode or parallel-agent nudge.",
  },
  best: {
    label: "Best",
    short: "Best",
    plain: "Stronger picks, sometimes slower.",
    detail:
      "A higher bar and stronger picks, waiting up to twice as long. Ultracode and parallel subagents for hard and critical tasks.",
  },
};
// "Max Power once": one prompt on the strongest pair. Not a mode you stay in.
export const ONCE_MODE = {
  label: "Max Power once",
  short: "Once",
  plain: "The strongest pair, for one message.",
  detail: "This prompt only: the strongest pair, whatever it costs or takes.",
};
// A mode saved by an older version (eco, quality, sports, max speed...) or unknown
// reads as the mode it became, never as a crash.
export const modeSpec = (mode) => {
  const m = migrateMode(mode);
  return m === "best_once" ? ONCE_MODE : MODES[m];
};
// A few words for the strip; the full sentence stays in REASONS for Inspect.
export const SHORT_REASONS = {
  step_effort_recover: "more effort after an error",
  step_effort_routine: "less effort for a routine step",
  balanced_policy: "best value for the task",
  save_policy: "cheapest that is good enough",
  best_policy: "strongest worth the wait",
  specified_execution_policy: "following a supplied plan",
  failure_escalation: "raised after failed checks",
  execution_failure_escalation: "raised after a failed check",
  switch_does_not_pay_back: "kept: switching costs more",
  effort_change_does_not_pay_back: "kept: an effort change costs more",
  switch_hysteresis: "kept to avoid flip-flopping",
  manual_hold: "your settings in control",
  stale_data_floor: "old benchmarks: no downgrades",
  quality_floor: "kept to protect quality",
};
const TIER_WORDS = {
  quick: "Quick task",
  everyday: "Everyday task",
  hard: "Hard task",
  critical: "Critical task",
};
// Reasons that only say the mode did its usual job.
const ROUTINE = new Set(["balanced_policy", "save_policy", "best_policy"]);
// "Hard task · best value for the task" for the latest main request.
export function whyShort(e, { brief = false } = {}) {
  if (!e) return "";
  if (brief && TIER_WORDS[e.tier] && !e.learnedSteps && ROUTINE.has(e.reason))
    return TIER_WORDS[e.tier];
  return [
    TIER_WORDS[e.tier],
    e.learnedSteps ? "raised after a bad answer" : null,
    SHORT_REASONS[e.reason],
  ]
    .filter(Boolean)
    .join(" · ");
}
// "2 model switches · 3 outputs trimmed · 1 subagent hint" for this chat.
export function activityLine(state) {
  const main = (state.events ?? []).filter(
    (e) => e.kind !== "tool" && !e.agentId,
  );
  let switches = 0;
  for (let i = 1; i < main.length; i++)
    if (main[i].apexRequested?.model !== main[i - 1].apexRequested?.model)
      switches++;
  const a = state.activity ?? {};
  const hints =
    (a.notes?.scout ?? 0) + (a.notes?.review ?? 0) + (a.notes?.team ?? 0);
  const n = (count, one, many = one + "s") =>
    count ? count + " " + (count === 1 ? one : many) : null;
  return [
    n(switches, "model switch", "model switches"),
    n(a.trimmed ?? 0, "output trimmed", "outputs trimmed"),
    n(hints, "subagent hint"),
  ]
    .filter(Boolean)
    .join(" · ");
}
// Two bare counts read better as words: "in 9 s", "2 min ago".
export function agoText(ms) {
  if (!Number.isFinite(ms)) return "never";
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 1
    ? "just now"
    : m < 90
      ? m + " min ago"
      : m < 2160
        ? Math.round(m / 60) + " h ago"
        : Math.round(m / 1440) + " days ago";
}
export function tookText(ms) {
  if (!Number.isFinite(ms) || ms < 0) return "";
  const s = Math.round(ms / 1000);
  return s < 90 ? s + " s" : Math.round(s / 60) + " min";
}
const positive = (n) => typeof n === "number" && Number.isFinite(n) && n > 0;
// "74% cheaper", "1.6 times the cost" or "" when there is nothing to say.
// "35% cheaper than X", "2.3 times the cost of X", "about the same cost as X".
function costAgainst(ratio, what) {
  if (ratio <= 0.97)
    return Math.round((1 - ratio) * 100) + "% cheaper than " + what;
  if (ratio >= 1.95)
    return ratio.toFixed(1).replace(/\.0$/, "") + " times the cost of " + what;
  if (ratio >= 1.03)
    return Math.round((ratio - 1) * 100) + "% dearer than " + what;
  return "about the same cost as " + what;
}
const plainPair = (state, p) =>
  modelName(state, p.model).replace(/^Claude /, "") +
  (p.effort ? " " + effortLabel(p.effort) : "");
/** One request against your own setting, by public benchmark figures. */
export function comparison(state, e) {
  if (!e?.original || !e.apexRequested) return "";
  const yours = plainPair(state, e.original);
  if (
    e.original.model === e.apexRequested.model &&
    (e.original.effort ?? null) === (e.apexRequested.effort ?? null)
  )
    return "Same as your own setting";
  const sel = e.decisionSnapshot?.selected,
    base = e.decisionSnapshot?.baseline;
  const cost =
    positive(sel?.benchmarkCostPerTask) && positive(base?.benchmarkCostPerTask)
      ? costAgainst(
          sel.benchmarkCostPerTask / base.benchmarkCostPerTask,
          "your " + yours,
        )
      : "";
  const gap =
    positive(sel?.taskScore) && positive(base?.taskScore)
      ? Math.round(sel.taskScore - base.taskScore)
      : null;
  const points = Math.abs(gap) + (Math.abs(gap) === 1 ? " point " : " points ");
  const score =
    gap === null
      ? ""
      : gap === 0
        ? "same test score"
        : points + (gap > 0 ? "stronger" : "weaker") + " in tests";
  if (cost) return cost + (score ? ", " + score : "");
  return score
    ? score + (gap === 0 ? " as your " : " than your ") + yours
    : "Instead of your " + yours;
}
/**
 * What this chat's picks cost against your own setting on every step, by public
 * benchmark cost: { requests, changed, ratio, text }. An estimate, never a bill.
 */
export function chatSaving(state, events) {
  const list = events.filter((e) => e.kind !== "tool" && !e.agentId);
  let ours = 0,
    yours = 0,
    known = 0,
    changed = 0;
  for (const e of list) {
    if (
      e.original?.model !== e.apexRequested?.model ||
      (e.original?.effort ?? null) !== (e.apexRequested?.effort ?? null)
    )
      changed++;
    const a = e.decisionSnapshot?.selected?.benchmarkCostPerTask,
      b = e.decisionSnapshot?.baseline?.benchmarkCostPerTask;
    if (positive(a) && positive(b)) {
      ours += a;
      yours += b;
      known++;
    }
  }
  const ratio = known ? ours / yours : null;
  const settings = new Set(
    list.map((e) => (e.original ? plainPair(state, e.original) : "")),
  );
  const against =
    settings.size === 1 && [...settings][0]
      ? "always using " + [...settings][0]
      : "your own settings";
  // Said only for the requests whose costs are known, and it says how many.
  const words = ratio === null ? "" : costAgainst(ratio, against);
  return {
    requests: list.length,
    known,
    changed,
    ratio,
    text: words
      ? (words.startsWith("about") ? "A" + words.slice(1) : "About " + words) +
        (known < list.length ? ", on " + known + " of " + list.length : "")
      : "",
  };
}
const AGENT_NAMES = {
  "apex:scout": "Scout",
  "apex:researcher": "Researcher",
  "apex:reviewer": "Reviewer",
  "apex:builder": "Builder",
  Explore: "Search agent",
  Plan: "Planner",
  "general-purpose": "General agent",
  claude: "General agent",
  "workflow-subagent": "Workflow agent",
};
/** This chat's agents, working ones first, then the newest. */
export function agentRows(state) {
  return [...(state.agents ?? [])]
    .sort(
      (a, b) =>
        (b.status === "running") - (a.status === "running") || b.at - a.at,
    )
    .map((a) => {
      const took = tookText((a.endedAt ?? state.now) - a.at);
      const steps = a.steps
        ? a.steps + (a.steps === 1 ? " step" : " steps")
        : "";
      const why = a.modelGiven
        ? "model chosen when it was sent"
        : (TIER_WORDS[a.tier]?.toLowerCase() ?? "keeps its own settings");
      return {
        id: a.id,
        name: AGENT_NAMES[a.type] ?? String(a.type ?? "Agent"),
        task: a.description,
        pair: a.model ? { model: a.model, effort: a.effort } : null,
        status: a.status,
        progress: [
          {
            running: "working",
            done: "done",
            stopped: "stopped",
            failed: "failed",
          }[a.status] ?? a.status,
          steps,
          a.status === "running" ? "" : took,
        ]
          .filter(Boolean)
          .join(" · "),
        why,
      };
    });
}
export const REASONS = {
  step_effort_recover:
    "One effort notch higher for this step: a tool call in the step before it failed.",
  step_effort_routine:
    "One effort notch lower for this step: the step before it only read and searched. The cached conversation is kept.",
  specified_execution_policy:
    "You gave a clear plan to follow, so a lighter pick is enough. Risky work still gets a strong one.",
  execution_failure_escalation:
    "The specified implementation hit a failing check. Raised the reasoning tier; repeated failures use the critical floor.",
  failure_escalation:
    "Two or more real checks failed on this task (a failed test, build, script or edit). Raised the reasoning tier one step; three failures use the critical floor. Searches that find nothing and refused calls do not count.",
  stale_data_floor:
    "The benchmark data is over three days old, so APEX stayed at or above your starting model whatever the mode. Run /apex refresh.",
  manual_hold: "Your native model and effort settings are in control.",
  evidence_missing_or_expired:
    "Fresh Artificial Analysis evidence is needed before switching.",
  backend_not_confirmed:
    "Confirm your billing backend and permitted model IDs in Setup.",
  baseline_evidence_unknown:
    "The native model / effort pair lacks verified task evidence.",
  context_tokens_unknown: "Claude has not reported the context token count.",
  no_eligible_evidence:
    "No verified pair meets the capability and evidence requirements.",
  incomparable_benchmarks: "The benchmark versions cannot be compared fairly.",
  missing_task_evidence: "This task has no comparable benchmark evidence.",
  quality_floor: "Kept the native pair to protect task quality.",
  baseline_quality_floor:
    "The alternative falls below the baseline quality floor.",
  cost_evidence_missing:
    "The benchmark data has no cost-per-task figures, so efficiency cannot be compared.",
  cache_payback_unknown_or_negative:
    "The forecast does not justify the switch's cache transition.",
  paid_routing_consent_required:
    "API-funded changes need explicit APEX routing consent.",
  api_equivalent_budget:
    "The change exceeds the estimate budget or its cost is unknown.",
  switch_hysteresis:
    "Kept the recent eligible pair to avoid unnecessary switching.",
  agent_native_settings:
    "This agent keeps its native model and effort settings.",
  agent_routing_off:
    "Agent routing is off (/apex agents auto turns it on); this agent keeps its own settings.",
  agent_model_chosen:
    "This agent was given its own model, so APEX leaves it alone.",
  switch_does_not_pay_back:
    "Stayed on the model that holds this chat: moving would cost more to re-store the conversation than it saves over the next few requests.",
  switch_cost_unknown:
    "Stayed on the model that holds this chat: the prices needed to judge a move are missing.",
  effort_change_does_not_pay_back:
    "Kept the eligible cached effort: the alternative's estimated benefit does not repay storing the conversation again (this setup does not keep the cache when effort changes).",
  effort_change_cost_unknown:
    "Kept the eligible cached effort: the cache prices needed to evaluate an effort change are missing.",
  save_policy: "The best value for this task, with Save's slightly lower bar.",
  best_policy: "The best value for this task, with Best's higher bar.",
  best_once_policy:
    "Max Power once: selected as the strongest pair for this task.",
  balanced_policy:
    "The best value among the picks that are good enough for this task and not too slow.",
  cost_efficient_policy:
    "Selected as the cheapest pair good enough for this task.",
  time_efficient_policy:
    "Selected as the fastest pair good enough for this task that costs at most twice the cheapest.",
  max_power_policy: "Selected as the strongest pair for this task.",
  max_speed_policy:
    "Selected as the fastest pair over the low speed floor, whatever it costs.",
  max_power_speed_policy:
    "Selected as the fastest pair within 95% of the strongest, whatever it costs.",
  // Receipts written by 0.4 to 0.9 carry the earlier mode names.
  eco_policy:
    "Selected for the most score for the usage, with Eco's lower floor and cheaper points.",
  quality_policy: "Selected for the strongest comparable task evidence.",
  sports_policy: "Selected as the fastest pair good enough for this task.",
  // Receipts written before 0.4.0 carry the earlier weighted-utility codes.
  eco_utility: "Selected for lower forecast cost within the quality floor.",
  balanced_utility:
    "Selected for the balance of task evidence, speed and forecast cost.",
  quality_utility: "Selected for the strongest comparable task evidence.",
  sports_utility:
    "Selected for speed close to the strongest comparable task evidence.",
};
export const reason = (code) =>
  REASONS[code] ??
  "Native settings retained; inspect the recorded decision code.";
export const money = (n) =>
  typeof n === "number" && Number.isFinite(n)
    ? "≈ $" + n.toFixed(4)
    : "unknown";
export const short = (s, width = 45) => {
  const v = String(s ?? "unknown");
  return v.length > width ? v.slice(0, Math.max(1, width - 1)) + "…" : v;
};
export const effortLabel = (effort) =>
  effort == null
    ? "Default"
    : String(effort).replace(/^./, (c) => c.toUpperCase());
// "claude-sonnet-5-5" → "Sonnet 5.5" when discovery gave no display name.
function prettyId(id) {
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(id ?? "");
  return m
    ? m[1][0].toUpperCase() +
        m[1].slice(1) +
        " " +
        m[2] +
        (m[3] ? "." + m[3] : "")
    : id;
}
export function modelName(state, id) {
  return (
    state?.runtime?.find((m) => m.id === id)?.name ??
    prettyId(id) ??
    "Waiting for a request"
  );
}
export function pairLabel(state, pair) {
  return pair
    ? modelName(state, pair.model) + " / " + effortLabel(pair.effort)
    : "Waiting for a request";
}
export function present(
  state = {},
  { scope = "main", selectedId = null, now = state.now ?? Date.now() } = {},
) {
  const control = state.control ?? {},
    all = state.events ?? [],
    requests = all.filter((e) => e.kind !== "tool");
  const scoped = all.filter(
    (e) =>
      scope === "all" || (scope === "main" ? !e.agentId : e.agentId === scope),
  );
  const active = scoped.findLast(
      (e) => e.kind !== "tool" && e.status === "streaming",
    ),
    latest = scoped.findLast((e) => e.kind !== "tool");
  const selected =
    scoped.find((e) => e.id === selectedId) ??
    active ??
    latest ??
    scoped.at(-1) ??
    null;
  const fetchedAt = state.evidenceFetchedAt ?? state.aa?.fetchedAt ?? null;
  const age = fetchedAt == null ? null : Math.max(0, now - fetchedAt);
  let status = "Routing",
    tone = "ready",
    blocker = null,
    // What answers the blocker: resume, refresh, plan, match or budget.
    fix = null;
  if (state.connected === false) {
    status = "Disconnected";
    tone = "error";
    blocker = "Reconnect to the Claude host.";
  } else if (scope !== "main" && scope !== "all") {
    status = "Native agent settings";
    tone = "neutral";
  } else if (state.pins || control.routing !== "auto") {
    status = "Paused";
    tone = "attention";
    fix = "resume";
    blocker = "Your own model and effort are in control.";
  } else if (age === null || age > 7 * 86400000) {
    status = "Watching only";
    tone = "attention";
    fix = "refresh";
    blocker =
      age === null
        ? "APEX has no benchmarks yet, so it cannot compare models."
        : "The benchmarks are over a week old, so APEX stopped using them.";
  } else if (
    !["api", "subscription"].includes(control.backend) ||
    (!control.verifiedIds?.length && !state.catalogue?.some((m) => m.routable))
  ) {
    status = "Watching only";
    tone = "attention";
    fix = "plan";
    blocker = "Say how you pay for Claude and APEX can start.";
  } else if (
    all.findLast((e) => e.kind !== "tool" && !e.agentId)?.reason ===
    "baseline_evidence_unknown"
  ) {
    // Never idle in silence: say which model has nothing to be judged on.
    status = "Watching only";
    tone = "attention";
    fix = "refresh";
    blocker =
      "No benchmarks yet for " +
      modelName(
        state,
        all.findLast((e) => e.kind !== "tool" && !e.agentId).original?.model,
      ) +
      ", so APEX keeps your settings.";
  } else if (!state.catalogue?.some((m) => m.routable)) {
    status = "Watching only";
    tone = "attention";
    fix = "match";
    blocker = "APEX could not match your models to their benchmarks.";
  } else if (control.backend === "api" && !control.creditsConsent) {
    status = "Watching only";
    tone = "attention";
    fix = "budget";
    blocker = "On API billing APEX waits until you set a dollar limit.";
  } else if (age > 72 * 3600000) {
    status = "Old benchmarks";
    tone = "attention";
    fix = "refresh";
    blocker =
      "Benchmarks are over 3 days old, so APEX will not pick weaker models until they refresh.";
  }
  const pending =
    (control.modeRevision ?? 0) > (control.modeConsumedRevision ?? 0);
  const mode = modeSpec(control.mode);
  const pendingText = control.qualityOnce
    ? "Max Power is set for your next message"
    : pending
      ? mode.label + " starts with your next message"
      : null;
  const known = requests.filter(
    (e) => typeof e.observedUsd === "number" && Number.isFinite(e.observedUsd),
  );
  const unknownRetained = requests.filter(
    (e) => e.status !== "streaming" && e.observedUsd == null,
  ).length;
  const unknown = state.cost?.unknownCostRequests ?? unknownRetained;
  const ledgerTotal = state.cost?.observedApiEquivalentUsd;
  const observedTotal = Number.isFinite(ledgerTotal)
    ? ledgerTotal
    : known.reduce((sum, e) => sum + e.observedUsd, 0);
  const nextRefreshAt =
    state.nextRefreshAt ?? (fetchedAt == null ? null : fetchedAt + 86400000);
  // A model the daily refresh found on the account stays unused until you confirm
  // your plan includes it. Say so for a week, then stop nagging.
  const found = (state.changes?.newModels ?? []).filter(
    (id) => !(control.verifiedIds ?? []).includes(id),
  );
  const notice =
    !state.newer?.length &&
    found.length &&
    state.changes?.at != null &&
    now - state.changes.at < 7 * 86400000
      ? (found.length === 1 ? "New model " : "New models ") +
        found.map((id) => modelName(state, id)).join(", ") +
        ". If your plan includes " +
        (found.length === 1 ? "it" : "them") +
        ": /apex confirm-models " +
        found.join(" ")
      : null;
  return {
    control,
    mode,
    status,
    tone,
    blocker,
    fix,
    notice,
    pending,
    pendingText,
    age,
    fetchedAt,
    nextRefreshAt,
    refreshEligible:
      !state.refreshBusy && (nextRefreshAt == null || now >= nextRefreshAt),
    requests,
    scoped,
    active,
    latest,
    selected,
    verdict: verdict(selected),
    duration: duration(selected),
    agents: [...new Set(all.map((e) => e.agentId).filter(Boolean))],
    currentPair: pairLabel(state, (active ?? latest)?.apexRequested),
    observed:
      known.length || observedTotal > 0
        ? money(observedTotal) + (unknown ? " · partial" : "")
        : "Not yet observed",
    unknownCosts: unknown,
    baselineProtected:
      state.intent?.risk !== "normal" ||
      state.intent?.difficulty === "complex" ||
      (state.intent?.failures ?? 0) >= 2,
  };
}
