// What counts as searching, and the two notes a big or costly task gets with its
// prompt. A third note used to arrive in the middle of a task, after four searches in
// a row: over 14 days it was sent 232 times and followed 18 times, so it is gone. The
// standing guide in judge.mjs and a note at the start of a prompt replace it.

const SEARCH_TOOLS = new Set(["Read", "Grep", "Glob", "LS", "NotebookRead"]);
const SEARCH_BASH =
  /^\s*(?:cd\s+[^;&|]+(?:&&|;)\s*)?(?:rg|grep|find|ls|fd|cat|sed\s+-n|head|tail|wc|tree|git\s+(?:log|show|grep|ls-files|blame))\b/;

export const isExploration = ({ tool, command, isReadOnly }) =>
  SEARCH_TOOLS.has(tool) ||
  (tool === "Bash" &&
    (isReadOnly === true || SEARCH_BASH.test(String(command ?? ""))));

// Best (and Max Power once): a big task split for speed and quality.
export const teamNote = () =>
  "APEX: this is a big task. Split independent parts across a small team of parallel subagents (Agent tool), each with a bounded, non-overlapping job and a clear deliverable. Send searching and reading to apex:scout agents and fully decided changes in separate files to apex:builder agents. Keep design decisions and edits that touch the same files in this chat. Before finishing, have one apex:reviewer check the result against the request.";

// A critical software change in Balanced or Best: one independent review.
export const reviewNote = () =>
  "APEX: a wrong result here is costly. When the change is made, before you report it done, start one apex:reviewer agent with the request and the diff; fix what it confirms. One reviewer, not a team.";

export function wantsReview({
  mode,
  tier,
  task,
  execution,
  agents = "auto",
  fresh,
}) {
  return (
    fresh === true &&
    agents === "auto" &&
    tier === "critical" &&
    ["balanced", "best"].includes(mode) &&
    ["coding", "agentic_coding"].includes(task) &&
    execution !== "specified"
  );
}
