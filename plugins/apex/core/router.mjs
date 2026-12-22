import { stepPair } from "./steps.mjs";
import { CONTEXT_DEFAULT, CONTEXT_MIN, CONTEXT_MAX } from "./context.mjs";
import {
  selectPair,
  tierFor,
  MODES,
  ONCE,
  modeName,
  migrateMode,
} from "./scoring.mjs";
export { modeName, migrateMode };
import { LEVELS, TASK_INDEX, finite, withoutSuperseded } from "./catalogue.mjs";
export const initialControl = () => ({
  revision: 0,
  mode: "balanced",
  routing: "auto",
  creditsConsent: false,
  budgetUsd: 0,
  taskOverride: null,
  verifiedIds: [],
  mappings: [],
  backend: "unknown",
  modeRevision: 0,
  modeConsumedRevision: 0,
  qualityOnce: null,
  ultracode: "auto",
  agents: "auto",
  // "lock" keeps the main chat on the model holding its cache: a different model
  // would store the whole conversation again. Effort and subagents are still routed.
  main: "lock",
  context: CONTEXT_DEFAULT,
  reader: "auto",
  output: "trim",
  limits: "auto",
});
// Ultracode is Claude Code's multi-agent mode. It is a session switch, not a field
// of a request, and it uses far more than one model call. It follows the size of
// the task within the mode: Best (and Max Power once) for hard and critical tasks,
// Balanced and Save never enable it automatically. `ultracode: "off"` rules it out
// altogether. Even then only a newly classified task typed at an idle prompt
// qualifies: a continuation ("yes", "go ahead"), a slash command, a message with
// attachments (a plugin's prompt cannot carry them) and a message typed over a
// running turn are all sent normally.
export const ULTRACODE_TIERS = Object.freeze({
  best: ["hard", "critical"],
  best_once: ["hard", "critical"],
  balanced: [],
  save: [],
});
// The mode a main request is dispatched under: a saved "Max Power once" wins.
export const effectiveMode = (control) =>
  control.qualityOnce ? "best_once" : migrateMode(control.mode);
// For the same tasks APEX also asks Claude to split the work across parallel
// subagents: a note the model reads beside the prompt (never shown). A continuation,
// a slash command or a message typed over a running turn gets none.
import { teamNote } from "./delegation.mjs";
import { isApexType, judgedIntent } from "./judge.mjs";
export const fanOutNote = () => teamNote();
// Guidance, not a tool-level prohibition: APEX cannot disable native agent tools.
export const executionNote = () =>
  "APEX: this is specified implementation work. Follow the supplied plan incrementally, reuse its existing research, and verify the relevant source rather than repeating a broad codebase audit. Use one main agent; do not launch Workflow, parallel research or subagents unless the user explicitly requested parallel work. If a material design gap or failing check needs deeper reasoning, report it and investigate that bounded issue. Keep all safety, approval and acceptance requirements.";
export function wantsExecutionNote({
  control,
  intent,
  fresh,
  text,
  origin,
  turnId,
}) {
  return (
    intent?.execution === "specified" &&
    ["save", "balanced"].includes(effectiveMode(control)) &&
    control.routing === "auto" &&
    fresh === true &&
    origin?.kind === "composer" &&
    !turnId &&
    typeof text === "string" &&
    text.trim().length > 0 &&
    !/^\s*\//.test(text)
  );
}
export function wantsFanOut({ control, intent, fresh, text, origin, turnId }) {
  const mode = effectiveMode(control);
  return (
    (ULTRACODE_TIERS[mode] ?? []).includes(tierFor(intent ?? {})) &&
    control.routing === "auto" &&
    (control.agents ?? "auto") === "auto" &&
    fresh === true &&
    origin?.kind === "composer" &&
    !turnId &&
    typeof text === "string" &&
    text.trim().length > 0 &&
    !/^\s*\//.test(text)
  );
}
export function wantsUltracode({
  control,
  intent,
  fresh,
  text,
  origin,
  attachments,
  turnId,
  pinned = false,
}) {
  const mode = effectiveMode(control);
  return (
    control.ultracode === "auto" &&
    control.routing === "auto" &&
    !pinned &&
    fresh === true &&
    origin?.kind === "composer" &&
    !turnId &&
    !attachments?.length &&
    typeof text === "string" &&
    text.trim().length > 0 &&
    !/^\s*\//.test(text) &&
    (ULTRACODE_TIERS[mode] ?? []).includes(tierFor(intent))
  );
}
export function applyControl(state, c) {
  if (c.expectedRevision !== state.revision)
    throw new Error("revision_conflict");
  const next = { ...state };
  if (c.kind === "mode" && modeName(c.mode)) {
    next.mode = modeName(c.mode);
    next.modeRevision = state.revision + 1;
  } else if (c.kind === "quality_once" && typeof c.armed === "boolean")
    next.qualityOnce = c.armed ? { revision: state.revision + 1 } : null;
  else if (c.kind === "ultracode" && ["off", "auto"].includes(c.value))
    next.ultracode = c.value;
  else if (c.kind === "agents" && ["off", "auto"].includes(c.value))
    next.agents = c.value;
  else if (c.kind === "main" && ["lock", "auto"].includes(c.value))
    next.main = c.value;
  else if (c.kind === "limits" && ["auto", "off"].includes(c.value))
    next.limits = c.value;
  else if (c.kind === "output" && ["trim", "off"].includes(c.value))
    next.output = c.value;
  else if (c.kind === "reader" && ["auto", "local"].includes(c.value))
    next.reader = c.value;
  else if (
    c.kind === "context" &&
    (c.value === "off" ||
      (Number.isInteger(c.value) &&
        c.value >= CONTEXT_MIN &&
        c.value <= CONTEXT_MAX))
  )
    next.context = c.value;
  else if (
    c.kind === "context" &&
    (c.value === "off" ||
      (Number.isInteger(c.value) &&
        c.value >= CONTEXT_MIN &&
        c.value <= CONTEXT_MAX))
  )
    next.context = c.value;
  else if (
    c.kind === "routing" &&
    ["auto", "manual_hold", "disabled"].includes(c.value)
  )
    next.routing = c.value;
  else if (
    c.kind === "credits" &&
    typeof c.allowed === "boolean" &&
    finite(c.budgetUsd) !== null &&
    c.budgetUsd >= 0 &&
    (!c.allowed || c.budgetUsd > 0)
  ) {
    next.creditsConsent = c.allowed;
    next.budgetUsd = c.budgetUsd;
  } else if (
    c.kind === "task" &&
    (c.task === null || Object.hasOwn(TASK_INDEX, c.task))
  )
    next.taskOverride = c.task;
  else if (
    c.kind === "availability" &&
    Array.isArray(c.ids) &&
    c.ids.length <= 100 &&
    c.ids.every((x) => typeof x === "string" && x.length < 150) &&
    ["api", "subscription"].includes(c.backend)
  ) {
    next.verifiedIds = [...new Set(c.ids)];
    next.backend = c.backend;
  } else if (
    c.kind === "mapping" &&
    typeof c.runtimeId === "string" &&
    c.runtimeId.length > 0 &&
    c.runtimeId.length <= 200 &&
    typeof c.aaSlug === "string" &&
    c.aaSlug.length > 0 &&
    c.aaSlug.length <= 200 &&
    (c.effort === null || LEVELS.includes(c.effort))
  ) {
    next.mappings = [
      ...state.mappings.filter(
        (m) => !(m.runtimeId === c.runtimeId && m.effort === c.effort),
      ),
      { runtimeId: c.runtimeId, aaSlug: c.aaSlug, effort: c.effort },
    ].slice(-200);
  } else throw new Error("invalid_control");
  next.revision++;
  return next;
}
// Subagents (the Agent tool, workflows) are routed too, under the base mode. One
// that was given its own model (by its definition or the Agent call) keeps it: an
// agent is taken to have inherited the session's model only when it asks for the
// same one the main chat does. Search and lookup agents are routed as quick tasks;
// any other agent is routed as the main chat's current task. In the speed modes
// every agent is a quick task (the fastest pair over the quick floor), unless the
// main task is critical: a critical floor is never lowered.
export const QUICK_AGENTS = Object.freeze([
  "Explore",
  "claude-code-guide",
  "statusline-setup",
]);
// Built-in agents run at the chat's effort; any other type may set its own, and an
// equal value then says nothing about where it came from.
const INHERITS_EFFORT = new Set([
  "general-purpose",
  "Explore",
  "Plan",
  "claude",
]);
export const inheritsEffort = (type) => INHERITS_EFFORT.has(type);
export function agentPlan({
  control,
  agentType,
  agentDescription = "",
  agentModel,
  mainModel,
  mainIntent,
  judged = null,
  reading = null,
  modelGiven = false,
  effortInherited = false,
}) {
  if ((control.agents ?? "auto") !== "auto")
    return { route: false, reason: "agent_routing_off" };
  const save = effectiveMode(control) === "save";
  const own = judged?.sure ? judgedIntent(judged, { save, reading }) : null;
  // APEX's own types name a fallback model only for when routing is off.
  const inherited =
    Boolean(mainModel) && (agentModel === mainModel || isApexType(agentType));
  if (modelGiven || !inherited)
    // It keeps the model it was given. If it merely inherited the chat's effort,
    // that effort was never a choice about this task, so it is still judged.
    return own && effortInherited
      ? { route: true, intent: own, lockModel: true }
      : { route: false, reason: "agent_model_chosen" };
  if (own) return { route: true, intent: own };
  // Unknown workflow workers may be architects/reviewers. Require a positive
  // bounded reader label before assigning ordinary execution rather than judgment.
  if (
    agentType === "workflow-subagent" &&
    typeof agentDescription === "string" &&
    (/^map:[a-z][\w-]*$/i.test(agentDescription.trim()) ||
      (/^(?:read[- ]only\s+)?(?:map|search|lookup|locate|find files)\b/i.test(
        agentDescription.trim(),
      ) &&
        /\b(?:existing|source|files?|fields?|definitions?|references?|call sites)\b/i.test(
          agentDescription,
        ))) &&
    !/architect|review|audit|design|diagnos|security|decid|solution|strategy|safe (?:way|approach)|choose|compare|investigat|figure out|determine/i.test(
      agentDescription,
    )
  )
    return {
      route: true,
      intent: {
        task: "agentic_coding",
        risk: "normal",
        difficulty: "standard",
        execution: "specified",
        failures: 0,
      },
    };
  // Search and lookup agents are quick tasks. The legacy Save helper shortcut
  // cannot erase a specified parent's implementation floor or risk signal.
  const saveHelper = save && mainIntent?.execution !== "specified";
  if (
    QUICK_AGENTS.includes(agentType) ||
    (saveHelper && tierFor(mainIntent ?? {}) !== "critical")
  )
    return {
      route: true,
      intent: {
        task: "general",
        risk: "normal",
        difficulty: "simple",
        failures: 0,
      },
    };
  // The main task's contract does not establish the work of an unknown worker or
  // reviewer. Keep its risk/difficulty, without assuming specified execution.
  if (mainIntent?.execution === "specified") {
    const { execution, ...judgment } = mainIntent;
    return { route: true, intent: judgment };
  }
  return { route: true, intent: mainIntent };
}
// Called synchronously at a MAIN dispatch boundary, before any await. Subagents
// never call this. Consumption does not change the user's acknowledged intent
// revision: a new arm/cancel still requires the ordinary revision check.
export function captureDispatch(control, requestId) {
  const once = control.qualityOnce;
  return {
    effective: { ...control, mode: effectiveMode(control) },
    onceRevision: once?.revision ?? null,
    next: {
      ...control,
      qualityOnce: null,
      modeConsumedRevision: control.modeRevision ?? 0,
      consumedBy: requestId,
      consumedOnceRevision: once?.revision ?? null,
    },
  };
}
// A simple task is a mechanical edit or lookup named by its first word, or a short
// factual question. A question that asks for judgment, a plan or new work is not
// simple however short it is. This is a wording heuristic, not a measure of difficulty.
const SIMPLE_START =
  /^\s*(format|copy|rename|explain this line|summari[sz]e|tl;?dr|list|define|translate|spell|proofread|reword|rephrase|shorten|convert|sort|count|capitali[sz]e|fix (the |this |a )?typo)\b/;
const QUESTION_START =
  /^\s*(what|who|when|where|which|how (many|much|old|long|far)|is|are|was|were|does|do|did|can|could)\b/;
const NEEDS_THOUGHT =
  /should|best|better|recommend|advice|think|opinion|why|implement|build|refactor|debug|design|plan|write|create|review|analy[sz]e|compare|strategy|decide/;
// A wrong answer here costs money, a legal position, a deadline or data: the task
// is held to the critical tier. Money and agreements (equity, vesting, licences,
// patents, signing), and admissions (tuition, fees, deadlines) count, not only code.
const RISK =
  /security|authenticat|authoriz|payment|production|migration|delete|concurren|medical|diagnos|legal|contract|financial|\btax|tuition|\bfees?\b|deadline|admission|patent|licen[cs]e|vesting|equity|investor|shareholder|wages|salary|visa|should i sign|sign (it|this|and send)/;
// Whole words only: "codex" or "decode" is not a request to write code.
const CODING =
  /\b(code|coding|codebase|function|debug|program|typescript|javascript|python|react|component|compile|bug|unit tests?|refactor|repo|api|script)\b/;
const CHANGE =
  /\b(implement|build|fix|refactor|debug|update|change|edit|add|remove|rewrite|migrate)\b/;
const AGENTIC =
  /\b(update|sync|organi[sz]e|clean up|install|commit|push|merge|pr|deploy|run|set ?up|configure|files?|folder|vault|notes|index|changes|system)\b/;
const MATH =
  /\bmath|\bproofs?\b|theorem|integral|equation|probability|statistic|calculus|differentiat|algebra/;
const isSimple = (t) =>
  SIMPLE_START.test(t) ||
  (QUESTION_START.test(t) && t.trim().length <= 80 && !NEEDS_THOUGHT.test(t));
// Specification detail reduces decisions, not the consequences of an error.
// Require corroborating evidence; neither length nor a path alone establishes it.
const SOURCE_PATH =
  /(?:^|[\s(\x60])(?:\.{0,2}\/|\/)?[\w@.-]+(?:\/[\w@.-]+)*\.(?:[cm]?[jt]sx?|py|rs|go|swift|jsonc?|md)\b/i;
const CODE_PATH =
  /(?:^|[\s(\x60])(?:\.{0,2}\/|\/)?[\w@.-]+(?:\/[\w@.-]+)*\.(?:[cm]?[jt]sx?|py|rs|go|swift|jsonc?)\b/i;
const SOFTWARE_REQUEST =
  /\b(?:implement|build|fix|refactor|debug|update|change|edit|add|remove|rewrite|migrate|design|architect|review|audit)\b[^.!?\n]{0,180}\b(?:code|bug|app|feature|function|component|endpoint|api|repo|website|test|ui|software|implementation)\b/i;
const SPEC_REFERENCE =
  /\b(?:approved|existing|supplied|provided|attached|reviewed|detailed|complete|exact)\s+(?:[\w-]+\s+){0,3}(?:plan|spec(?:ification)?|instructions|patch)\b|(?:execution|implementation)[_ -]plan\.md\b|(?:feature|repair|change)\s+(?:described|specified)\s+in\b/i;
const UNRESOLVED =
  /\b(?:choose|decide)\s+(?:(?:the|an?|between|which|our|best|right)\s+){0,3}(?:architecture|approach|strategy|design|solution|two|competing)\b|\b(?:architecture|approach|root cause|solution|diagnosis)\s+(?:is|remains)\s+(?:unknown|unclear|undecided)\b|\b(?:design|architect|investigate|diagnose|research|figure out|find|determine|debug)\b[^.!?\n]{0,70}\b(?:from scratch|root cause|unknown|conflicting|tradeoffs|trade-offs)\b|\b(?:work out|assess|evaluate|determine|decide|figure out)\s+(?:whether|which|how|if)\b|\bcompare\b[^.!?\n]{0,160}\b(?:select|choose|decide|tradeoffs|trade-offs)\b|\b(?:select|choose|decide|design)\b[^.!?\n]{0,80}\b(?:best|optimal|safest|appropriate)\b[^.!?\n]{0,50}\b(?:architecture|approach|strategy|design|solution|storage|migration)\b/i;
function specifiedExecution(text, software) {
  if (!software || UNRESOLVED.test(text)) return false;
  const lead = text
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, 400);
  if (
    /^(?:please\s+)?(?:design|architect|investigate|diagnose|research|review|audit|choose|decide)\b/.test(
      lead,
    )
  )
    return false;
  const path = SOURCE_PATH.test(text);
  const evidence = [
    /\b(?:acceptance|exit gate|verify|verification|expected (?:behavior|result)|tests? must|run (?:the )?tests?)\b/,
    /\b(?:preserve|keep [^.\n]{0,80}(?:intact|unchanged)|do not (?:change|delete|modify)|in.scope|out.of.scope|constraints?|must not)\b/,
    /\b(?:stage[sd]?|step[sd]?|file.level|file.by.file|implementation map|delivery sequence|bounded local)\b|(?:^|\n)\s*[1-9][.)]\s/m,
  ].filter((pattern) => pattern.test(text)).length;
  // Literal pairs or explicitly named symbols establish an edit; a broad
  // "change architecture to whatever is best" still requires judgment.
  const atom = "(?:\\x60[^\\x60\\n]+\\x60|\"[^\"\\n]+\"|'[^'\\n]+')";
  const exactEdit =
    new RegExp(
      "\\b(?:replace|rename|change)\\s+(?:the\\s+)?(?:(?:string|literal|text|label)\\s+)?" +
        atom +
        "\\s+(?:with|to)\\s+" +
        atom,
    ).test(text) ||
    /\brename\s+(?:the\s+)?(?:identifier|function|variable|component|field|symbol)\s+[a-z_$][\w$]*\s+to\s+[a-z_$][\w$]*\b/.test(
      text,
    );
  return (
    path &&
    ((SPEC_REFERENCE.test(text) && evidence >= 2) ||
      (exactEdit && evidence >= 1))
  );
}
export function classifyIntent(text, previous) {
  const full = String(text ?? "").toLowerCase();
  const t = full.slice(0, 12000);
  if (previous && /^\s*(yes|continue|go ahead|do it|ok|okay)[.!\s]*$/.test(t))
    return previous;
  const risk = RISK.test(full) ? "high" : "normal";
  const lead = t
    .replace(/<[^>]*>/g, "")
    .trim()
    .slice(0, 1000);
  const software =
    SOFTWARE_REQUEST.test(lead) ||
    (CODE_PATH.test(lead) &&
      /\b(?:replace|rename|change|edit|update)\b/.test(lead));
  let task = "general";
  for (const [name, re] of [
    // Requested software work wins over domain vocabulary in its constraints.
    // Risk is retained independently.
    ["coding", software ? /./s : /$a/],
    ["healthcare", /medical|diagnos|healthcare/],
    ["legal", /legal|contract|lawsuit|patent|licen[cs]e|trademark/],
    [
      "finance",
      /financial|accounting|\btax|vesting|equity|wages|salary|tuition/,
    ],
    ["economics", /economics|inflation/],
    ["engineering", /engineering|mechanical|electrical/],
    ["strategy", /strategy|business operation/],
    ["math", MATH],
    ["coding", CODING],
  ])
    if (re.test(t)) {
      task = name;
      break;
    }
  // Changing code, or working through files and tools, is agentic work: it is scored
  // on the tool-use and terminal benchmarks rather than on code-writing alone.
  if (
    (task === "coding" && CHANGE.test(t)) ||
    (task === "general" && AGENTIC.test(t))
  )
    task = "agentic_coding";
  // A short factual question is recall, scored on the knowledge benchmark.
  if (task === "general" && isSimple(t) && QUESTION_START.test(t))
    task = "knowledge";
  const difficulty =
    /architect|\bproofs?\b|multi.file|concurren|security|comprehensive|complex|hard task/.test(
      t,
    )
      ? "complex"
      : isSimple(t) && risk === "normal"
        ? "simple"
        : "standard";
  const ambiguous = t.length < 15 && !/^(hello|hi)\b/.test(t);
  return {
    task,
    risk: ambiguous ? "unknown" : risk,
    difficulty,
    ambiguous,
    ...(specifiedExecution(full, software) ? { execution: "specified" } : {}),
    failures: 0,
  };
}
export function estimatedCost(
  evidence,
  input,
  output,
  cacheRead = 0,
  cacheWrite = 0,
) {
  const p = evidence?.prices;
  if (
    !p ||
    [p.input, p.output, input, output].some((x) => finite(x) === null || x < 0)
  )
    return null;
  if (
    [cacheRead, cacheWrite].some((x) => finite(x) === null || x < 0) ||
    (cacheRead > 0 && (finite(p.cacheRead) === null || p.cacheRead < 0)) ||
    (cacheWrite > 0 && (finite(p.cacheWrite) === null || p.cacheWrite < 0))
  )
    return null;
  return (
    (input * p.input +
      output * p.output +
      cacheRead * (p.cacheRead ?? 0) +
      cacheWrite * (p.cacheWrite ?? 0)) /
    1e6
  );
}
const hold = (original, reason) => ({
  pair: original,
  reason,
  estimate: null,
  ranked: [],
});
export const forecastCost = (evidence, input, output) => {
  const p = evidence?.prices;
  if (
    !p ||
    finite(p.input) === null ||
    finite(p.cacheWrite) === null ||
    p.cacheWrite < 0
  )
    return null;
  return estimatedCost(
    { ...evidence, prices: { ...p, input: Math.max(p.input, p.cacheWrite) } },
    input,
    output,
  );
};
// Which thinking mode the engine would ask a model for. Claude Code uses adaptive
// thinking where a model has it, so two models that both have it can share a
// conversation; the other flags (turning thinking off, thinking between tools) are
// extras the engine sets per model and do not block a move.
export const thinkingMode = (m) =>
  m?.thinking?.adaptive?.supported
    ? "adaptive"
    : m?.thinking?.enabled?.supported
      ? "enabled"
      : m?.thinking == null
        ? "unknown"
        : "none";
// Requests a move to another model is judged over. Conservative: a chat that ends
// sooner never repays as much.
export const PAYBACK_REQUESTS = 5;
// Is moving the conversation to `winner` worth it, against staying on the model that
// holds the cache at its best acceptable effort (`stay`)? The move pays the new
// model's cache write for the whole context once; afterwards both only read it.
// Cost Efficient compares usage only, the time and speed modes compare waiting,
// Max Power the score. Balanced, given `wtp` (what a point of score is worth, from
// the task's tier), compares value: score over the next requests minus their usage
// priced in points, so a move up to a stronger model can pay for itself.
// Returns null when a price or cost needed for the sum is unknown.
export function switchPayback(
  winner,
  stay,
  inputTokens,
  objective = "value",
  wtp = null,
  { cachePair = null, effortCacheMode = "unknown" } = {},
) {
  const w = winner.record?.evidence?.prices,
    s = stay.record?.evidence?.prices;
  const nums = [
    winner.costPerTaskUsd,
    stay.costPerTaskUsd,
    w?.cacheRead,
    s?.cacheRead,
    inputTokens,
  ];
  if (nums.some((x) => finite(x) === null || x < 0)) return null;
  const n = PAYBACK_REQUESTS,
    mtok = inputTokens / 1e6;
  // Host transport is not implied by API model support. Unverified effort
  // changes conservatively include rewriting the cached prompt prefix.
  const cached = cachePair ?? { model: stay.model, effort: stay.effort };
  const rewrite = (pair, moving = false) =>
    cachePair === null
      ? moving
      : pair.model !== cached.model ||
        (pair.effort !== cached.effort && effortCacheMode !== "per_message");
  const rewriteUsd = (pair, prices, moving = false) => {
    if (!rewrite(pair, moving)) return 0;
    if (finite(prices?.cacheWrite) === null || prices.cacheWrite < 0)
      return null;
    return mtok * Math.max(0, prices.cacheWrite - prices.cacheRead);
  };
  const stayRewrite = rewriteUsd(stay, s),
    moveRewrite = rewriteUsd(winner, w, true);
  if (stayRewrite === null || moveRewrite === null) return null;
  const stayUsd = n * (stay.costPerTaskUsd + mtok * s.cacheRead) + stayRewrite;
  const moveUsd =
    n * (winner.costPerTaskUsd + mtok * w.cacheRead) + moveRewrite;
  const pays =
    objective === "score"
      ? winner.rawScore > stay.rawScore
      : objective === "speed"
        ? winner.latencyMs != null &&
          stay.latencyMs != null &&
          winner.latencyMs < stay.latencyMs * 0.9
        : objective === "value" && Number.isFinite(wtp) && wtp > 0
          ? n * winner.rawScore - moveUsd / wtp >
            n * stay.rawScore - stayUsd / wtp
          : moveUsd < stayUsd * 0.95;
  return {
    pays,
    stayUsd,
    moveUsd,
    requests: n,
    horizonAssumption: "five_benchmark_equivalent_tasks_not_observed_requests",
    rewrite: rewrite(winner, true),
    effortCacheMode,
  };
}
export function route({
  original,
  control,
  intent,
  models,
  fetchedAt,
  now,
  inputTokens,
  spentUsd = 0,
  reservedUsd = 0,
  pinned = false,
  lastModel = null,
  lastEffort = undefined,
  stepsOnModel = 2,
  effortCacheMode = "unknown",
  stepHint = null,
  lockModel = false,
}) {
  if (control.routing !== "auto" || pinned)
    return hold(original, "manual_hold");
  if (!fetchedAt || now - fetchedAt > 7 * 86400000)
    return hold(original, "evidence_missing_or_expired");
  if (!["api", "subscription"].includes(control.backend))
    return hold(original, "backend_not_confirmed");
  const task = control.taskOverride ?? intent.task;
  // The whole allowed list is routed, not just the model the chat started on. The
  // starting pair is only the reference for receipts and, when the data is old, the
  // quality floor. When it has no evidence (an effort the benchmarks do not name, a
  // model they do not cover), the pair now holding the cache stands in, then the
  // strongest routable pair.
  // A locked main chat only chooses among the efforts of the model holding its cache.
  const held = lastModel ?? original.model;
  const routable = models.filter(
    (m) => m.routable && m.evidence && (!lockModel || m.runtimeId === held),
  );
  const same = (model, effort) => (m) =>
    m.runtimeId === model && m.effort === (effort ?? null);
  const baseline =
    routable.find(same(original.model, original.effort)) ??
    (lastModel ? routable.find(same(lastModel, lastEffort)) : undefined) ??
    [...routable].sort(
      (a, b) =>
        (b.evidence.scores?.general ?? 0) - (a.evidence.scores?.general ?? 0),
    )[0];
  if (!baseline?.evidence) return hold(original, "baseline_evidence_unknown");
  if (!Number.isFinite(inputTokens) || inputTokens < 0)
    return hold(original, "context_tokens_unknown");
  const risky =
    intent.risk !== "normal" ||
    intent.difficulty === "complex" ||
    intent.failures >= 2;
  const stale = now - fetchedAt > 72 * 3600000;
  // An older version never stands in for a newer one that can be used; only the
  // model you started on, or the one holding the cache, stays in the running.
  const compatible = withoutSuperseded(
    routable.filter(
      (m) =>
        m.evidence.benchmarkVersion === baseline.evidence.benchmarkVersion &&
        m.context >= inputTokens &&
        thinkingMode(m) === thinkingMode(baseline),
    ),
    (m) => m.runtimeId,
    [original.model, held],
  );
  const scored = (m, index) => finite(m.evidence?.scores?.[index]) !== null;
  // The task's own index is used only when every compared pair has it. Otherwise
  // general intelligence stands in for all of them, so the pairs stay comparable.
  const basis =
    scored(baseline, task) && compatible.every((m) => scored(m, task))
      ? task
      : "general";
  if (!scored(baseline, basis))
    return hold(original, "baseline_evidence_unknown");
  let eligible = compatible.filter((m) => scored(m, basis));
  // Old data cannot be trusted to place a cheaper pair, so it may not go below the
  // reference. Fresh data lets the task's tier set the floor instead.
  if (stale)
    eligible = eligible.filter(
      (m) => m.evidence.scores[basis] >= baseline.evidence.scores[basis],
    );
  // One speed measure for every pair: median response time where all have it, else
  // time per benchmark task where all have that, else none (no wait limit).
  const measured = (k) =>
    eligible.length > 0 &&
    eligible.every((m) => finite(m.evidence[k]) !== null);
  const waitBasis = measured("latencyMs")
    ? "latency"
    : measured("taskTimeMs")
      ? "task_time"
      : "latency";
  const candidates = eligible.map((m) => ({
    model: m.runtimeId,
    effort: m.effort ?? undefined,
    rawScore: m.evidence.scores[basis],
    benchmarkVersion: m.evidence.benchmarkVersion,
    costPerTaskUsd: finite(m.evidence.benchmarkCostPerTask),
    costUpperUsd: forecastCost(m.evidence, inputTokens, m.outputCap),
    latencyMs:
      waitBasis === "task_time" ? m.evidence.taskTimeMs : m.evidence.latencyMs,
    record: m,
  }));
  const cacheModel = lastModel ?? original.model;
  const cacheEffort = lastModel ? lastEffort : original.effort;
  const cachePair = { model: cacheModel, effort: cacheEffort };
  const mode = migrateMode(control.mode);
  const r = selectPair(
    candidates,
    mode,
    cacheModel +
      "|" +
      (lastModel ? (lastEffort ?? "default") : (original.effort ?? "default")),
    { tier: tierFor(intent), waitBasis },
  );
  if (r.kind !== "select") return hold(original, r.reason);
  let winner = r.selected;
  // Old data keeps every pick at or above the starting pair, whatever the mode, so
  // the receipt says that instead of naming a mode rule it could not follow.
  let reason = stale
    ? "stale_data_floor"
    : intent.execution === "specified" && mode !== "best_once"
      ? (intent.failures ?? 0) > 0
        ? "execution_failure_escalation"
        : "specified_execution_policy"
      : (intent.failures ?? 0) >= 2
        ? "failure_escalation"
        : mode + "_policy";
  // Standard tasks keep the previous pair for one more step rather than flap.
  if (lastModel && winner.model !== lastModel && stepsOnModel < 2 && !risky) {
    const previous = r.ranked.find(
      (p) => p.model === lastModel && p.effort === lastEffort,
    );
    if (previous) {
      winner = previous;
      reason = "switch_hysteresis";
    }
  }
  // A different model has to store the whole conversation again; the model that
  // holds it only reads it. The move is made when it pays back over the next few
  // requests, or when no effort of the current model reaches the task's floor.
  let cacheAssessment = null;
  if (winner.model !== cacheModel) {
    const stay = r.ranked.find((p) => p.model === cacheModel);
    if (stay) {
      const move = switchPayback(
        winner,
        stay,
        inputTokens,
        (MODES[mode] ?? ONCE).payback,
        r.target.wtp,
      );
      // Keep the model-switch barrier conservative: its current-model
      // alternative gets the optimistic warm-cache price. Uncertain effort
      // transport must not newly authorize a weaker cross-model move.
      cacheAssessment = move
        ? { ...move, comparison: "optimistic_current_model_alternative" }
        : null;
      if (!(move?.pays === true)) {
        winner = stay;
        reason = move ? "switch_does_not_pay_back" : "switch_cost_unknown";
      }
    }
  }
  // An effort-only move is not automatically cache-free. If the actual cached
  // pair still meets the same quality/wait floor, require the move to pay back.
  // A pair below that floor cannot trap a necessary capability escalation.
  if (winner.model === cacheModel && winner.effort !== cacheEffort) {
    const current = r.ranked.find(
      (p) => p.model === cacheModel && p.effort === cacheEffort,
    );
    if (current) {
      cacheAssessment = switchPayback(
        winner,
        current,
        inputTokens,
        (MODES[mode] ?? ONCE).payback,
        r.target.wtp,
        { cachePair, effortCacheMode },
      );
      // Cache forecasts are weaker evidence than the selected task benchmark.
      // Never block its measured capability improvement just to save a rewrite.
      const improvesCapability = winner.rawScore > current.rawScore;
      if (cacheAssessment && improvesCapability)
        cacheAssessment = {
          ...cacheAssessment,
          qualityImprovementProtected: true,
        };
      if (!(cacheAssessment?.pays === true) && !improvesCapability) {
        winner = current;
        reason = cacheAssessment
          ? "effort_change_does_not_pay_back"
          : "effort_change_cost_unknown";
      }
    }
  }
  // Effort step by step within a task (core/steps.mjs).
  if (stepHint === "recover") {
    const up = stepPair(winner, candidates, "recover");
    if (up) {
      winner = up;
      reason = "step_effort_recover";
    }
  } else if (
    stepHint === "routine" &&
    effortCacheMode === "per_message" &&
    r.tier !== "critical" &&
    !risky
  ) {
    const down = stepPair(winner, r.ranked, "routine");
    if (down) {
      winner = down;
      reason = "step_effort_routine";
    }
  }
  const changes =
    winner.model !== original.model || winner.effort !== original.effort;
  if (changes && control.backend === "api" && !control.creditsConsent)
    return hold(original, "paid_routing_consent_required");
  if (
    changes &&
    control.creditsConsent &&
    (winner.costUpperUsd === null ||
      spentUsd + reservedUsd + winner.costUpperUsd > control.budgetUsd)
  )
    return hold(original, "api_equivalent_budget");
  return {
    pair: {
      model: winner.model,
      ...(winner.effort !== undefined ? { effort: winner.effort } : {}),
    },
    reason,
    estimate: winner.costUpperUsd,
    ranked: r.ranked.map(({ record, ...p }) => p),
    task,
    scoreBasis: basis,
    waitBasis,
    tier: r.tier,
    risk: intent.risk,
    cacheAssessment,
    effortCacheMode,
  };
}
export class Ledger {
  constructor() {
    this.events = [];
    this.sequence = 0;
    this.spentUsd = 0;
    this.reservedUsd = 0;
    this.reservations = new Map();
    this.finished = new Set();
    this.unknownCosts = 0;
  }
  begin(id, fields, estimate) {
    if (this.reservations.has(id) || this.finished.has(id))
      throw new Error("duplicate_request");
    const reservation = estimate ?? 0;
    this.reservations.set(id, reservation);
    this.reservedUsd += reservation;
    const event = {
      id,
      sequence: ++this.sequence,
      timestamp: Date.now(),
      status: "streaming",
      ...fields,
      estimateUsd: estimate,
      observedUsd: null,
      responseModel: null,
      effectiveEffort: null,
    };
    this.events.push(event);
    this.events = this.events.slice(-1000);
    return event;
  }
  finish(id, usage, cost, status = "complete", completedAt = Date.now()) {
    const e = this.events.find((e) => e.id === id);
    if (!e || this.finished.has(id)) return;
    this.finished.add(id);
    if (this.finished.size > 2000)
      this.finished.delete(this.finished.values().next().value);
    e.status = status;
    e.completedAt = completedAt;
    e.responseModel = usage?.model ?? null;
    e.usage = usage
      ? {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          cache_read_input_tokens: usage.cache_read_input_tokens,
          cache_creation_input_tokens: usage.cache_creation_input_tokens,
        }
      : null;
    e.observedUsd = finite(cost);
    if (e.observedUsd !== null) {
      this.spentUsd += e.observedUsd;
      this.reservedUsd = Math.max(
        0,
        this.reservedUsd - (this.reservations.get(id) ?? 0),
      );
      this.reservations.delete(id);
    } else {
      this.unknownCosts++;
      e.retainedReservationUsd = this.reservations.get(id) ?? 0;
    }
  }
}
