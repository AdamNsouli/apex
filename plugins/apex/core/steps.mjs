// Effort step by step within a task. Each main-chat step after the first looks at
// the tool calls of the step before it:
// - any tool error → "recover": one effort notch higher for this step, on the
//   same model (quality first, like a measured capability gain);
// - only clean read/search calls → "routine": one notch lower, but only while it
//   still meets the task's floor, outside critical work and repeated failures,
//   and only where an effort change keeps the cached conversation;
// - anything else → no step hint; the task's own pick applies.
import { isExploration } from "./delegation.mjs";

export const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

export function emptyStep() {
  return { tools: 0, errors: 0, explore: 0 };
}
export function addTool(step, { tool, command, isReadOnly, isError }) {
  const s = step ?? emptyStep();
  return {
    tools: s.tools + 1,
    errors: s.errors + (isError ? 1 : 0),
    explore:
      s.explore +
      (!isError && isExploration({ tool, command, isReadOnly }) ? 1 : 0),
  };
}
// → "recover" | "routine" | null for step `index` given the previous step.
export function stepHint(index, previous) {
  if (!index || !previous || !previous.tools) return null;
  if (previous.errors) return "recover";
  if (previous.explore === previous.tools) return "routine";
  return null;
}
// Whether a change of effort keeps the cached conversation. Claude Code sends effort
// with each message, which keeps it, on an API key or a subscription for Opus 5.5+,
// Sonnet 5.5+, Fable 5.1+ and Haiku 5.5 (code.claude.com/docs/en/prompt-caching,
// read 22 Dec 2026; 120 real effort changes on the maintainer's computer kept it every
// time). Anything else is priced as a rewrite: betas turned off, a gateway, a cloud
// provider. `cacheKept` checks the claim on every change while a session runs.
const KEEPS = { opus: 505, sonnet: 505, fable: 501, haiku: 505 };
export function effortCacheModeFrom(env = {}) {
  if (/\bper_turn_effort\b/.test(String(env.capabilities ?? "")))
    return "always";
  return env.disableBetas || env.gateway || env.cloud
    ? "per_request"
    : "per_message";
}
export function effortCacheModeFor(model, sessionMode) {
  // Set by hand for this setup: taken at its word until a change loses the cache.
  if (sessionMode === "always") return "per_message";
  const m = /^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?:-\d{8})?$/.exec(
    model ?? "",
  );
  return m &&
    sessionMode === "per_message" &&
    Number(m[2]) * 100 + Number(m[3] ?? 0) >= (KEEPS[m[1]] ?? Infinity)
    ? "per_message"
    : "per_request";
}
// Two main requests in a row, { model, effort, at, read, total }: did an effort
// change keep the cache? null when the pair cannot tell (same effort, another model,
// a short or compacted context, or longer apart than the cache lives).
export function cacheKept(previous, next) {
  if (!previous || !next || previous.model !== next.model) return null;
  if (previous.effort === next.effort || previous.total < 20000) return null;
  if (next.at - previous.at > 240000 || next.total < previous.total * 0.9)
    return null;
  return next.read >= previous.total * 0.5;
}
const rank = (e) => EFFORTS.indexOf(e ?? "");
// The same model one notch up (recover) or down (routine) from `winner`, from
// `pool`, or null. Unknown or default efforts are left alone.
export function stepPair(winner, pool, direction) {
  const i = rank(winner?.effort);
  if (i < 0) return null;
  const same = pool
    .filter((p) => p.model === winner.model && rank(p.effort) >= 0)
    .sort((a, b) => rank(a.effort) - rank(b.effort));
  return direction === "recover"
    ? (same.find((p) => rank(p.effort) > i) ?? null)
    : (same.filter((p) => rank(p.effort) < i).at(-1) ?? null);
}
