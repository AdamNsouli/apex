import test from "node:test";
import assert from "node:assert/strict";
import {
  comparison,
  chatSaving,
  agentRows,
} from "../plugins/apex/core/presentation.mjs";
import { newestModels } from "../plugins/apex/core/catalogue.mjs";
import { look } from "../plugins/apex/hooks/look.mjs";
import { dock, pane } from "../plugins/apex/hooks/interface.mjs";
import { previewState } from "../scripts/native-preview.mjs";

const kinds = ["Box", "Text", "Button", "Input", "Select"];
const table = (...extra) =>
  Object.fromEntries(
    [...kinds, ...extra].map((type) => [type, (props) => ({ type, props })]),
  );
const nodes = (n) =>
  !n || typeof n !== "object"
    ? []
    : [n, ...[n.props?.children].flat(9).flatMap(nodes)];
const words = (n) =>
  nodes(n)
    .filter((x) => x.type === "Text")
    .map((x) => [x.props.children].flat().join(""));
const actions = new Proxy({}, { get: () => () => {} });

test("the saving compares every step with your own setting and is silent without costs", () => {
  const state = previewState();
  const all = chatSaving(state, state.events);
  assert.equal(all.requests, 8);
  assert.match(
    all.text,
    /^About \d+% cheaper than always using Opus 5\.6 High$/,
  );
  assert.ok(all.ratio > 0 && all.ratio < 1);
  // Costs known for one request only: it says so instead of speaking for all.
  const one = state.events.map((e, i) =>
    i ? { ...e, decisionSnapshot: null } : e,
  );
  assert.match(chatSaving(state, one).text, /, on 1 of 8$/);
  const bare = state.events.map((e) => ({
    ...e,
    decisionSnapshot: null,
    ranked: [],
  }));
  assert.equal(chatSaving(state, bare).text, "");
  assert.equal(chatSaving(state, []).text, "");
});
test("one pick is compared in plain words", () => {
  const state = previewState();
  assert.match(
    comparison(state, state.events.at(-1)),
    /% cheaper than your Opus 5\.6 High, \d+ points? weaker in tests/,
  );
});
test("every blocker offers something that fixes it", () => {
  const at = Date.now();
  const api = {
    ...previewState(at).control,
    backend: "api",
    creditsConsent: false,
  };
  const cases = {
    resume: {
      control: { ...previewState(at).control, routing: "manual_hold" },
    },
    refresh: { evidenceFetchedAt: at - 9 * 86400000, nextRefreshAt: at - 1 },
    plan: { control: { ...previewState(at).control, backend: "unknown" } },
    budget: { control: api },
    match: { catalogue: [] },
  };
  for (const [fix, extra] of Object.entries(cases)) {
    const state = previewState(at, { demo: false, ...extra });
    const keys = nodes(
      pane(table(), { bodyColumns: 56 }, state, actions, "desktop"),
    ).map((n) => n.props?.key);
    assert.ok(
      keys.includes({ resume: "auto", refresh: "refresh" }[fix] ?? "fix"),
      fix,
    );
  }
});
test("agents are listed with what they do, on what, and why", () => {
  const rows = agentRows(previewState());
  assert.deepEqual(rows.map((r) => r.name).sort(), [
    "Researcher",
    "Reviewer",
    "Scout",
  ]);
  assert.ok(rows.every((r) => r.pair && r.progress && r.why));
});
test("first setup offers the newest of each line and never Fable", () => {
  const ids = [
    "claude-opus-5-5",
    "claude-fable-5-2",
    "claude-opus-5-6",
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
  ];
  assert.deepEqual(newestModels(ids.map((id) => ({ id }))), [
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5-6",
  ]);
  assert.deepEqual(newestModels([]), []);
});
test("only the terminal draws with characters", () => {
  const art = /[▁▂▃▄▅▆▇█━╸■]/;
  for (const view of [
    "compact",
    "inspect",
    "report",
    "settings",
    "evidence",
    "credits",
  ]) {
    const state = previewState(Date.now(), { ui: { view } });
    const box = pane(
      table("Progress"),
      { bodyColumns: 56 },
      state,
      actions,
      "desktop",
    );
    assert.ok(!words(box).some((t) => art.test(t)), view);
  }
  const state = previewState();
  assert.ok(
    words(pane(table(), { bodyColumns: 56 }, state, actions, "terminal")).some(
      (t) => art.test(t),
    ),
  );
});
test("text sizes are sent only to a version that draws them", () => {
  const sized = (tree) =>
    nodes(tree).some(
      (n) =>
        n.type === "Text" &&
        (n.props.size || n.props.tabular || n.props.weight),
    );
  const state = previewState();
  const old = { ...state, hostVersion: "2.1.292" };
  assert.ok(
    sized(
      pane(table("Progress"), { bodyColumns: 56 }, state, actions, "desktop"),
    ),
  );
  // The oldest supported version refuses the whole tree over one unknown prop.
  assert.ok(
    !sized(pane(table(), { bodyColumns: 56 }, old, actions, "desktop")),
  );
  assert.ok(
    !sized(
      pane(table("Progress"), { bodyColumns: 56 }, old, actions, "desktop"),
    ),
  );
});
test("every page draws at any width, with and without data", () => {
  const empty = {
    events: [],
    agents: [],
    hostUsage: null,
    demo: false,
    catalogue: [],
    report: null,
    evidenceFetchedAt: null,
  };
  for (const extra of [{}, empty])
    for (const surface of ["terminal", "desktop"])
      for (const bodyColumns of [16, 28, 40, 60, 100, 200]) {
        for (const view of [
          "compact",
          "inspect",
          "report",
          "settings",
          "evidence",
          "credits",
        ])
          assert.equal(
            pane(
              table(),
              { bodyColumns },
              previewState(Date.now(), { ...extra, ui: { view } }),
              actions,
              surface,
            ).type,
            "Box",
          );
        const strip = dock(
          table(),
          { bodyColumns, maxRows: 4, view: {} },
          previewState(Date.now(), extra),
          actions,
          surface,
        );
        assert.ok(nodes(strip).some((n) => n.props?.key === "dock-inspect"));
      }
});
test("the signal lights one bar for each step of effort", () => {
  const k = look(table(), {
    surface: "terminal",
    width: 80,
    version: "2.1.354",
  });
  const lit = (effort) =>
    [
      nodes(k.signal({ model: "claude-opus-5-6", effort }))
        .filter((n) => n.type === "Text" && n.props.color === "claude")
        .map((n) => [n.props.children].flat().join("")),
    ]
      .flat()
      .join("").length;
  assert.deepEqual(
    ["low", "medium", "high", "xhigh", "max"].map(lit),
    [1, 2, 3, 4, 5],
  );
});
