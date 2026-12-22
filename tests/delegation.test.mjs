import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isExploration,
  wantsReview,
} from "../plugins/apex/core/delegation.mjs";

test("read-only Bash counts as exploration; a build does not", () => {
  assert.equal(isExploration({ tool: "Bash", command: "rg foo src" }), true);
  assert.equal(
    isExploration({ tool: "Bash", command: "npm run build", isReadOnly: true }),
    true,
  );
  assert.equal(
    isExploration({ tool: "Bash", command: "npm run build" }),
    false,
  );
  assert.equal(isExploration({ tool: "Edit" }), false);
});

test("one reviewer only for fresh critical code changes in Balanced or Best", () => {
  const base = {
    mode: "balanced",
    tier: "critical",
    task: "agentic_coding",
    fresh: true,
  };
  assert.equal(wantsReview(base), true);
  assert.equal(wantsReview({ ...base, mode: "save" }), false);
  assert.equal(wantsReview({ ...base, tier: "hard" }), false);
  assert.equal(wantsReview({ ...base, task: "legal" }), false);
  assert.equal(wantsReview({ ...base, execution: "specified" }), false);
  assert.equal(wantsReview({ ...base, agents: "off" }), false);
  assert.equal(wantsReview({ ...base, fresh: false }), false);
});
