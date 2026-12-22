import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyStep,
  addTool,
  stepHint,
  effortCacheModeFrom,
  effortCacheModeFor,
  cacheKept,
  stepPair,
} from "../plugins/apex/core/steps.mjs";

test("the previous step's tools decide the hint", () => {
  let s = addTool(emptyStep(), { tool: "Read" });
  s = addTool(s, { tool: "Bash", command: "rg foo src" });
  assert.equal(stepHint(1, s), "routine");
  assert.equal(stepHint(0, s), null);
  assert.equal(stepHint(2, emptyStep()), null);
  assert.equal(stepHint(1, addTool(s, { tool: "Edit" })), null);
  assert.equal(
    stepHint(
      1,
      addTool(s, { tool: "Bash", command: "npm test", isError: true }),
    ),
    "recover",
  );
});

test("an effort change keeps the cache by default, but not on a gateway, a cloud provider or with betas off", () => {
  assert.equal(effortCacheModeFrom(), "per_message");
  for (const env of [
    { gateway: true },
    { cloud: true },
    { disableBetas: true },
  ])
    assert.equal(effortCacheModeFrom(env), "per_request");
  assert.equal(
    effortCacheModeFrom({ cloud: true, capabilities: "foo,per_turn_effort" }),
    "always",
  );
  assert.equal(effortCacheModeFor("model-a", "always"), "per_message");
});

test("only the models documented to keep the cache are trusted to", () => {
  for (const id of [
    "claude-opus-5-6",
    "claude-opus-5-5",
    "claude-sonnet-5-6",
    "claude-haiku-5-5",
    "claude-fable-5-2",
    "claude-opus-6",
  ])
    assert.equal(effortCacheModeFor(id, "per_message"), "per_message", id);
  for (const id of ["claude-opus-5", "claude-haiku-4-5", "model-a", undefined])
    assert.equal(effortCacheModeFor(id, "per_message"), "per_request", id);
  assert.equal(
    effortCacheModeFor("claude-opus-5-6", "per_request"),
    "per_request",
  );
});

test("a lost cache after an effort change is noticed; other gaps are not blamed on it", () => {
  const a = { model: "m", effort: "low", at: 0, read: 90000, total: 100000 };
  const b = { ...a, effort: "high", at: 1000, total: 101000 };
  assert.equal(cacheKept(a, { ...b, read: 100000 }), true);
  assert.equal(cacheKept(a, { ...b, read: 0 }), false);
  assert.equal(cacheKept(a, { ...b, effort: "low", read: 0 }), null);
  assert.equal(cacheKept(a, { ...b, model: "n", read: 0 }), null);
  assert.equal(cacheKept(a, { ...b, at: 400000, read: 0 }), null);
  assert.equal(cacheKept(a, { ...b, total: 30000, read: 0 }), null);
  assert.equal(cacheKept(null, b), null);
});

test("one notch up or down on the same model, never another model", () => {
  const pool = [
    { model: "a", effort: "low" },
    { model: "a", effort: "medium" },
    { model: "a", effort: "high" },
    { model: "b", effort: "xhigh" },
  ];
  assert.equal(
    stepPair({ model: "a", effort: "medium" }, pool, "recover").effort,
    "high",
  );
  assert.equal(
    stepPair({ model: "a", effort: "medium" }, pool, "routine").effort,
    "low",
  );
  assert.equal(stepPair({ model: "a", effort: "high" }, pool, "recover"), null);
  assert.equal(stepPair({ model: "a", effort: "low" }, pool, "routine"), null);
  assert.equal(stepPair({ model: "a" }, pool, "recover"), null);
});
