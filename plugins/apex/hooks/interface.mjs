// What APEX draws: the strip above the prompt and the side panel. The shapes are in
// look.mjs, the charts in charts.mjs, the words in core/presentation.mjs.
import {
  MODES,
  modeSpec,
  REASONS,
  present,
  money,
  short,
  reason,
  whyShort,
  activityLine,
  comparison,
  chatSaving,
  agentRows,
  agoText,
  tookText,
  effortLabel,
} from "../core/presentation.mjs";
import { limitLean } from "../core/limits.mjs";
import { duration } from "../core/receipt.mjs";
import { look, modelColor, shortName } from "./look.mjs";
import {
  meters,
  usageRows,
  modelMix,
  mixLegend,
  timeline,
  bars,
  pairWords,
  dayColumns,
} from "./charts.mjs";
export { MODES, REASONS, money, short, reason };
export const describe = (state) =>
  present(state, {
    scope: state.ui?.scope === "auto" ? "main" : (state.ui?.scope ?? "main"),
    selectedId: state.ui?.selectedId,
  });
const DOT = " · ";
const say = (...parts) => parts.filter(Boolean).join(DOT);
const kitFor = (elements, props, state, surface, room = 2) =>
  look(elements, {
    surface,
    version: state.hostVersion,
    // A wide panel keeps its lines a comfortable length.
    width: Math.min(84, Math.max(16, (props.bodyColumns ?? 80) - room)),
  });
const requestsIn = (d) => d.scoped.filter((e) => e.kind !== "tool");
const leanNote = (state) => {
  const lean = limitLean(
    state.hostUsage?.rateLimits,
    state.control.limits ?? "auto",
  );
  return lean.steps === 2
    ? "Plan almost used up, so APEX is on Save"
    : lean.steps
      ? "Plan running low, so APEX picks a step cheaper"
      : "";
};
// What a status that needs you can be answered with, in one press.
function remedy(k, state, d, actions) {
  if (d.fix === "resume")
    return k.button("auto", "Resume", actions.toggle, { variant: "primary" });
  if (d.fix === "refresh")
    return d.refreshEligible
      ? k.button("refresh", "Refresh", actions.refresh, { variant: "primary" })
      : null;
  if (d.fix)
    return k.button(
      "fix",
      { budget: "Set a limit", match: "Match them" }[d.fix] ?? "Set up",
      () => actions.setup(d.fix),
      { variant: "primary" },
    );
  return null;
}
// An agent's own view is not a warning, and made-up data never needs fixing.
const needsYou = (state, d) => Boolean(d.blocker) && !state.demo;
function modeRow(k, state, actions) {
  const mode = state.control.mode;
  return k.stack(
    [
      k.wrapRow(
        Object.entries(MODES).map(([id, spec], i) =>
          k.choice(
            "mode-" + id,
            spec.label,
            modeSpec(mode) === spec,
            () => actions.change({ kind: "mode", mode: id }),
            k.terminal ? { hotkey: ["s", "b", "e"][i] } : {},
          ),
        ),
        { columnGap: k.terminal ? 3 : 1 },
      ),
      k.note(modeSpec(mode).plain),
    ],
    { rowGap: k.terminal ? 0 : 0.3 },
  );
}
const onceButton = (k, state, actions) =>
  k.button(
    "quality-once",
    state.control.qualityOnce ? "Cancel Max Power" : "Max Power, next message",
    () =>
      actions.change({
        kind: "quality_once",
        armed: !state.control.qualityOnce,
      }),
  );
const holdButton = (k, d, actions) =>
  k.button(
    "auto",
    d.status === "Paused" ? "Resume APEX" : "Pause APEX",
    actions.toggle,
  );

// ------------------------------------------------------------------ the strip
// A row under the strip that asks one thing: words left, answers right.
const askRow = (k, words, buttons) =>
  k.width < 60
    ? k.stack([k.text(words), k.wrapRow(buttons)], { paddingX: 1 })
    : k.row([k.fill(k.text(words)), ...buttons.map((b) => k.fixed(b))], {
        paddingX: 1,
      });
// Offers to compact a long chat. Shown even when the strip is hidden: it appears
// once per threshold crossing and "Not now" clears it.
export function contextRow(elements, props, offer, actions, state, surface) {
  const k = kitFor(elements, props, state ?? {}, surface);
  return askRow(k, offer.text, [
    k.button("context-compact", "Compact now", actions.compact, {
      hotkey: "k",
      variant: "primary",
    }),
    k.button("context-dismiss", "Not now", actions.dismiss),
  ]);
}
// When a newer version of a model you allowed is on your account. "Use" is your
// confirmation; "Not now" hides the row for those models.
export function newerRow(elements, props, state, ids, actions, surface) {
  const k = kitFor(elements, props, state, surface);
  const one = ids.length === 1;
  return askRow(
    k,
    ids.map((id) => shortName(state, id)).join(" and ") +
      (one ? " is" : " are") +
      " on your account. Let APEX use " +
      (one ? "it?" : "them?"),
    [
      k.button(
        "newer-use",
        one ? "Use it" : "Use them",
        () => actions.use(ids),
        {
          variant: "primary",
        },
      ),
      k.button("newer-skip", "Not now", () => actions.skip(ids)),
    ],
  );
}
export function dock(elements, props, state, actions, surface = "terminal") {
  if (
    state.ui.dock === "hidden" ||
    props.hasSurvey ||
    (state.ui.paneShown && state.ui.placement === "dock")
  )
    return null;
  const k = kitFor(elements, props, state, surface),
    width = Math.max(16, (props.bodyColumns ?? 80) - 2),
    scope = props.view?.agentId ?? "main",
    d = present(state, { scope }),
    now = d.active ?? d.latest,
    pair = now?.apexRequested,
    trouble = needsYou(state, d);
  const gauges =
    width < 56
      ? []
      : meters(k, state.hostUsage?.rateLimits, width < 120 ? 5 : 8);
  const modeButton = k.button(
    "mode-toggle",
    modeSpec(state.control.mode).short + " ▾",
    actions.modeMenu,
    { hotkey: "m" },
  );
  const top = k.row(
    [
      k.fixed(
        k.row([
          k.signal(pair),
          k.line(pair ? shortName(state, pair.model) : "APEX", { bold: true }),
          pair?.effort
            ? k.text(effortLabel(pair.effort) + (width < 60 ? "" : " effort"))
            : null,
        ]),
      ),
      k.fill(
        trouble && width >= 48
          ? k.line(d.status, { color: "warning" })
          : width < 72
            ? k.text("")
            : k.note(
                pair
                  ? whyShort(now, { brief: width < 120 })
                  : "Ready for your first message",
                { wrap: "truncate" },
              ),
      ),
      ...gauges.slice(0, width < 90 ? 1 : 2),
      width < 34 ? null : k.fixed(modeButton),
      k.fixed(
        k.button("dock-inspect", "Open", () => actions.open("compact"), {
          hotkey: "i",
        }),
      ),
    ],
    { columnGap: k.terminal && width < 60 ? 1 : 2 },
  );
  const rows = [top];
  if (state.ui.modeMenu)
    rows.push(
      modeRow(k, state, actions),
      k.wrapRow([onceButton(k, state, actions), holdButton(k, d, actions)]),
    );
  else if (state.ui.dock !== "compact" && (props.maxRows ?? 2) >= 2)
    // Too narrow for it on the first row, the mode button takes the second.
    if (width < 34) rows.push(k.row([k.fixed(modeButton)]));
    else rows.push(secondRow(k, state, d, scope, trouble, actions, width));
  return k.stack(rows, { paddingX: 1, rowGap: k.terminal ? 0 : 0.35 });
}
// What needs you, else what APEX is doing, else what it has done in this chat.
function secondRow(k, state, d, scope, trouble, actions, width) {
  const cut = { wrap: "truncate" };
  if (scope !== "main") {
    const a = agentRows(state).find((x) => x.id === scope);
    return k.note(
      a
        ? say(a.name, a.progress, a.why)
        : say("Agent", (d.active ?? d.latest)?.status ?? "idle"),
      cut,
    );
  }
  if (trouble && d.blocker)
    return k.row([
      k.fill(k.line(d.blocker, { color: "warning" })),
      width < 48 ? null : k.fixed(remedy(k, state, d, actions) ?? k.text("")),
    ]);
  if (!state.demo && (d.pendingText || d.notice))
    return k.line(d.pendingText ?? d.notice);
  const working = agentRows(state).filter((a) => a.status === "running"),
    done = chatSaving(state, d.scoped),
    picks = requestsIn(d);
  if (!picks.length && !working.length)
    return k.note(
      state.demo ? "Demo data" : "Your first request will appear here.",
      cut,
    );
  const agents = working.length
    ? (working.length === 1 ? "1 agent" : working.length + " agents") +
      " working: " +
      working.map((a) => a.name).join(", ")
    : "";
  return k.row(
    [
      width < 60
        ? null
        : k.track(
            picks.slice(-12).map((e) => ({
              ...e.apexRequested,
              failed: e.status === "error",
            })),
          ),
      k.fill(
        k.note(
          say(
            state.demo ? "Demo data" : "",
            agents,
            done.text ? done.text + " (estimate)" : "",
          ) ||
            say(picks.length + (picks.length === 1 ? " request" : " requests")),
          cut,
        ),
      ),
    ],
    { columnGap: 2 },
  );
}

// ------------------------------------------------------------------ the panel
const scopeOf = (props, state) =>
  state.ui.scope === "auto" || !state.ui.scope
    ? (props.view?.agentId ?? "main")
    : state.ui.scope;
const TABS = [
  ["back-compact", "compact", "Now"],
  ["inspect", "inspect", "History"],
  ["report", "report", "Week"],
  ["settings", "settings", "Setup"],
];
const tabOf = (view) =>
  ["evidence", "credits"].includes(view) ? "settings" : view;
function tabs(k, view, actions) {
  return k.wrapRow(
    TABS.map(([key, id, label], i) => {
      const go = () =>
        id === "report" ? actions.report?.() : actions.view(id);
      if (k.terminal)
        return tabOf(view) === id
          ? k.button(key, label, go, { variant: "primary" })
          : k.button(key, label, go, { hotkey: String(i + 1) });
      return k.button(key, label, go, {
        variant: tabOf(view) === id ? "primary" : "secondary",
      });
    }),
    { columnGap: k.terminal ? 2 : 0.5 },
  );
}
// One request in a list: its signal, a button naming the pair, then what it was for.
function requestRow(k, state, e, actions) {
  if (e.kind === "tool")
    return k.row([
      k.fixed(k.note("tool"), { width: 5 }),
      k.fill(k.note(short(e.tool, 40), { wrap: "truncate" })),
    ]);
  const ms = duration(e);
  return k.row([
    k.signal(e.apexRequested),
    k.fixed(k.text(pairWords(state, e.apexRequested))),
    k.fill(
      k.note(
        say(
          e.agentId ? "agent" : whyShort(e).split(DOT)[0],
          e.status === "streaming"
            ? "answering"
            : e.status === "error"
              ? "failed"
              : ms === null
                ? ""
                : tookText(ms),
        ),
        { wrap: "truncate" },
      ),
    ),
    k.fixed(
      k.button("receipt-" + e.id, "Why?", () => actions.select(e.id), {
        plain: true,
      }),
    ),
  ]);
}
function agentCard(k, state, a) {
  const tone =
    a.status === "failed"
      ? { color: "error", dimColor: false }
      : a.status === "running"
        ? { dimColor: false }
        : {};
  const narrow = k.width < 48;
  return k.row(
    [
      k.signal(a.pair),
      k.stack(
        [
          k.row([
            k.fixed(k.strong(a.name)),
            k.fill(k.line(a.task)),
            narrow ? null : k.fixed(k.note(a.progress, tone)),
          ]),
          k.note(
            say(
              narrow ? a.progress : "",
              a.pair ? pairWords(state, a.pair) : "",
              a.why,
            ),
            { wrap: "truncate" },
          ),
        ],
        { flexGrow: 1, flexShrink: 1, minWidth: 0 },
      ),
    ],
    { alignItems: "flex-start" },
  );
}
// Strikes from bad answers: "Coding: 1 bad answer, one step stronger".
function learningRows(k, state) {
  const kinds = Object.entries(state.learning?.kinds ?? {}).filter(
    ([, v]) => v?.strikes > 0,
  );
  if (!kinds.length) return [];
  return [
    k.section(
      "Learned from bad answers",
      kinds.map(([task, v]) =>
        k.text(
          task.replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase()) +
            ": " +
            v.strikes +
            (v.strikes === 1 ? " bad answer" : " bad answers") +
            ", so APEX picks " +
            (v.strikes >= 3 ? "two steps" : "one step") +
            " stronger",
        ),
      ),
    ),
  ];
}
// "Opus 5.6, low effort"
const pairTitle = (state, p) =>
  shortName(state, p.model) +
  (p.effort ? ", " + effortLabel(p.effort).toLowerCase() + " effort" : "");
const forThis = (text) =>
  text ? "This message: " + text[0].toLowerCase() + text.slice(1) : "";
function nowView(k, state, d, actions) {
  const now = d.active ?? d.latest,
    pair = now?.apexRequested,
    picks = requestsIn(d),
    agents = agentRows(state),
    saving = chatSaving(state, d.scoped),
    trouble = needsYou(state, d);
  const usage = usageRows(
      k,
      state.hostUsage?.rateLimits,
      state.now ?? Date.now(),
    ),
    lean = leanNote(state),
    working = agents.filter((a) => a.status === "running").length;
  const planPart = usage.length
    ? k.section("Plan used", [...usage, lean ? k.note(lean) : null])
    : null;
  const agentPart = agents.length
    ? k.section(
        "Agents",
        agents.slice(0, 5).map((a) => agentCard(k, state, a)),
        working ? working + " working" : agents.length + " sent",
      )
    : null;
  return [
    k.card([
      k.row([
        k.signal(pair, { big: true }),
        k.fill(
          k.title(
            pair
              ? pairTitle(state, pair)
              : trouble && d.fix !== "resume"
                ? "Finish setup"
                : "Ready",
            { wrap: "truncate" },
          ),
        ),
        trouble && (pair || d.fix === "resume")
          ? k.fixed(k.text(d.status, { color: "warning" }))
          : null,
      ]),
      ...(trouble
        ? [
            k.text(d.blocker, { color: "warning" }),
            k.row([remedy(k, state, d, actions)].filter(Boolean)),
          ]
        : [
            k.text(
              now
                ? whyShort(now) || reason(now.reason)
                : "APEX picks a model and effort when you send a message.",
            ),
            now ? k.note(forThis(comparison(state, now))) : null,
          ]),
    ]),
    !state.demo && (d.pendingText || d.notice)
      ? k.text(d.pendingText ?? d.notice)
      : null,
    k.section("How it picks", [
      modeRow(k, state, actions),
      k.wrapRow(
        [
          onceButton(k, state, actions),
          d.status === "Paused" ? null : holdButton(k, d, actions),
        ].filter(Boolean),
      ),
    ]),
    ...(working ? [agentPart, planPart] : [planPart, agentPart]),
    picks.length
      ? k.section(
          "This chat",
          [
            ...timeline(k, state, picks),
            saving.text ? k.text(saving.text) : null,
            saving.text
              ? k.note(
                  "The whole chat, estimated from public benchmark costs. Not a bill.",
                )
              : null,
            k.stack(
              picks
                .slice(-3)
                .reverse()
                .map((e) => requestRow(k, state, e, actions)),
              { marginTop: k.terminal ? 1 : 0.5, rowGap: k.terminal ? 0 : 0.3 },
            ),
          ],
          picks.length + (picks.length === 1 ? " request" : " requests"),
        )
      : null,
    ...learningRows(k, state),
    state.demo ? k.note("Demo data. /apex demo off removes it.") : null,
  ];
}
// A short fact on one line: what it is, then what it says.
const fact = (k, label, value) =>
  k.row(
    [
      k.fixed(k.note(label), { width: Math.min(20, Math.floor(k.width / 3)) }),
      k.fill(k.text(value)),
    ],
    { alignItems: "flex-start" },
  );
function detail(k, state, e, actions) {
  const ms = duration(e),
    sel = e.decisionSnapshot?.selected,
    base = e.decisionSnapshot?.baseline;
  const head = [
    k.row([
      k.button("follow-live", "Back to the list", () => actions.select(null)),
    ]),
    k.card([
      k.row([
        k.signal(e.apexRequested, { big: true }),
        k.fill(
          k.title(
            e.kind === "tool" ? e.tool : pairWords(state, e.apexRequested),
            {
              wrap: "truncate",
            },
          ),
        ),
      ]),
      k.note(
        say(
          e.agentId ? "Agent" : "Main chat",
          e.status === "complete" ? "finished" : e.status,
          ms === null ? "" : tookText(ms),
          whyShort(e).split(DOT)[0],
        ),
      ),
      e.kind === "tool" ? null : k.text(reason(e.reason)),
      e.kind === "tool" ? null : k.note(comparison(state, e)),
    ]),
  ];
  if (e.kind === "tool")
    return [
      ...head,
      k.note("APEX does not record a tool's arguments, paths or output."),
    ];
  const same = (p, q) =>
    p?.model === q?.model && (p?.effort ?? null) === (q?.effort ?? null);
  // Everything it compared, with your own setting always among them.
  const ranked = (e.ranked ?? []).slice(0, 5).map((p) => ({
    pair: p,
    value: p.rawScore,
    cost: p.costPerTaskUsd,
  }));
  if (sel && !ranked.some((r) => same(r.pair, e.apexRequested)))
    ranked.unshift({
      pair: e.apexRequested,
      value: sel.taskScore,
      cost: sel.benchmarkCostPerTask,
    });
  if (base && !ranked.some((r) => same(r.pair, e.original)))
    ranked.push({
      pair: e.original,
      value: base.taskScore,
      cost: base.benchmarkCostPerTask,
    });
  const more = Boolean(state.ui.more),
    task = e.task ? String(e.task).replaceAll("_", " ") : "not recorded";
  return [
    ...head,
    ranked.length
      ? k.section(
          "What it chose from",
          bars(
            k,
            ranked.map((r) => ({
              pair: r.pair,
              label: pairWords(state, r.pair),
              value: r.value,
              note: say(
                Number.isFinite(r.cost) ? "$" + r.cost.toFixed(2) : "",
                same(r.pair, e.original) ? "yours" : "",
              ),
              color: modelColor(r.pair.model),
              strong: same(r.pair, e.apexRequested),
            })),
          ),
          "test score, cost per test task",
        )
      : null,
    k.section("Details", [
      fact(k, "Your setting", pairWords(state, e.original)),
      fact(k, "APEX asked for", pairWords(state, e.apexRequested)),
      fact(
        k,
        "Answered by",
        e.responseModel ? shortName(state, e.responseModel) : "not reported",
      ),
      fact(
        k,
        "Task",
        task +
          (e.risk && !["normal", "unknown"].includes(e.risk)
            ? ", " + e.risk + " risk"
            : ""),
      ),
      e.mode
        ? fact(
            k,
            "Mode",
            modeSpec(e.mode).label +
              (e.onceRevision && e.mode !== "best_once"
                ? ", Max Power once"
                : "") +
              (e.learnedSteps ? ", raised after bad answers" : ""),
          )
        : null,
      ...(more
        ? [
            fact(k, "Effort used", "Claude does not report it"),
            fact(
              k,
              "Cost",
              Number.isFinite(e.observedUsd)
                ? money(e.observedUsd) + " at API prices"
                : "not reported",
            ),
            fact(k, "Forecast", money(e.estimateUsd)),
            fact(
              k,
              "Scored on",
              sel?.mathProxy
                ? "general scores, standing in for maths"
                : String(e.scoreBasis ?? e.task ?? "not recorded").replaceAll(
                    "_",
                    " ",
                  ) + " tests",
            ),
            fact(
              k,
              "Benchmark",
              sel
                ? sel.aaSlug +
                    ", version " +
                    sel.benchmarkVersion +
                    ", read " +
                    agoText(
                      (state.now ?? Date.now()) - e.decisionSnapshot.fetchedAt,
                    )
                : "none saved with this request",
            ),
          ]
        : []),
    ]),
    k.wrapRow([
      k.button("receipt-more", more ? "Less" : "More", () =>
        actions.draft("more", !more),
      ),
      ...(more
        ? [k.button("receipt-json", "Print as JSON", () => actions.print(e))]
        : []),
    ]),
  ];
}
const PAGE = 12;
const pager = (k, kind, page, total, size, actions) =>
  total > size
    ? k.row([
        k.button(
          (kind === "historyPage" ? "history" : "evidence") + "-prev",
          "Newer",
          () => actions.page(kind, -1),
          { disabled: page === 0 },
        ),
        k.note("Page " + (page + 1) + " of " + Math.ceil(total / size)),
        k.button(
          (kind === "historyPage" ? "history" : "evidence") + "-next",
          "Older",
          () => actions.page(kind, 1),
          { disabled: (page + 1) * size >= total },
        ),
      ])
    : null;
function historyView(k, elements, state, d, actions) {
  if (state.ui.selectedId && d.selected)
    return detail(k, state, d.selected, actions);
  const page = state.ui.historyPage ?? 0,
    known = new Map(agentRows(state).map((a) => [a.id, a]));
  const rows = d.scoped
    .slice()
    .reverse()
    .slice(page * PAGE, page * PAGE + PAGE);
  return [
    d.agents.length && elements.Select
      ? elements.Select({
          key: "scope",
          label: "Show",
          value: state.ui.scope ?? "auto",
          options: [
            { value: "auto", label: "What is on screen" },
            { value: "main", label: "Main chat" },
            ...d.agents.map((id, i) => ({
              value: id,
              label: known.has(id)
                ? known.get(id).name + ": " + short(known.get(id).task, 30)
                : "Agent " + (i + 1),
            })),
          ],
          onSelect: actions.scope,
        })
      : null,
    k.section(
      "Requests",
      rows.length
        ? rows.map((e) => requestRow(k, state, e, actions))
        : [k.note("Nothing here yet. Each message you send adds a row.")],
      "newest first",
    ),
    pager(k, "historyPage", page, d.scoped.length, PAGE, actions),
    activityLine(state) ? k.note("This chat: " + activityLine(state)) : null,
  ];
}
// The week: which model really answered, how often APEX changed it, and when.
function weekView(k, state) {
  const r = state.report;
  if (!r || !r.total)
    return [
      k.section("This week", [
        k.note(
          "No finished requests in the last 7 days yet. APEX counts them in every chat.",
        ),
      ]),
    ];
  const pct = (n) => Math.round((n / r.total) * 100) + "%",
    mix = modelMix(
      state,
      r.models.flatMap((m) =>
        Array.from({ length: m.count }, () => ({
          apexRequested: { model: m.id },
        })),
      ),
    );
  return [
    k.card([
      k.title(
        r.total + (r.total === 1 ? " request" : " requests") + " this week",
      ),
      k.text(
        r.changed
          ? "APEX used another model than your own setting on " +
              r.changed +
              " of them (" +
              pct(r.changed) +
              "). Changes of effort are not counted."
          : "All on the model you set. Changes of effort are not counted.",
      ),
      k.note(
        r.mismatched
          ? r.mismatched +
              (r.mismatched === 1 ? " was" : " were") +
              " answered by a different model than APEX asked for."
          : "Every answer came from the model APEX asked for.",
      ),
    ]),
    k.section("Who answered", [
      k.split(mix, Math.min(56, k.width - 2)),
      mixLegend(k, mix, { percent: true }),
    ]),
    k.section("By day", dayColumns(k, r.days)),
    k.note(
      (r.demo ? "Includes demo data. " : "") +
        "Counted on this computer only; nothing is sent anywhere.",
    ),
  ];
}
function modelsView(k, state, actions) {
  const page = state.ui.evidencePage ?? 0,
    size = 15,
    list = state.catalogue.slice(page * size, page * size + size),
    task = state.control.taskOverride ?? state.intent.task;
  return [
    k.row([
      k.button("setup-back", "Back to Setup", () => actions.view("settings")),
    ]),
    k.section(
      "Models compared",
      list.length
        ? [
            ...bars(
              k,
              list.map((m) => ({
                pair: { model: m.runtimeId, effort: m.effort },
                label: pairWords(state, {
                  model: m.runtimeId,
                  effort: m.effort,
                }),
                value: m.evidence?.scores?.general,
                note: Number.isFinite(m.evidence?.benchmarkCostPerTask)
                  ? "$" + m.evidence.benchmarkCostPerTask.toFixed(2)
                  : "",
                color: modelColor(m.runtimeId),
                strong: m.routable,
              })),
            ),
            k.note(
              "Coloured rows can be picked. Grey rows are left out, and why is below.",
            ),
          ]
        : [
            k.note(
              "No benchmarks matched yet. Refresh them in Setup, or match a model by hand under Advanced.",
            ),
          ],
      "test score, cost per test task",
    ),
    list.length
      ? k.section(
          "Figures",
          list.map((m) =>
            k.stack([
              k.strong(
                pairWords(state, { model: m.runtimeId, effort: m.effort }),
              ),
              k.note(
                say(
                  "Intelligence " + (m.evidence?.scores?.general ?? "unknown"),
                  "this task " + (m.evidence?.scores?.[task] ?? "unknown"),
                  "$" +
                    (m.evidence?.prices?.input ?? "?") +
                    " in, $" +
                    (m.evidence?.prices?.output ?? "?") +
                    " out per million tokens",
                  m.evidence?.slug ?? "no benchmark",
                ),
              ),
              m.routable
                ? null
                : k.note("Left out: " + m.exclusions.join(", ")),
            ]),
          ),
        )
      : null,
    pager(k, "evidencePage", page, state.catalogue.length, size, actions),
  ];
}
function budgetView(k, elements, state, actions) {
  const d = present(state);
  return [
    k.row([
      k.button("setup-back", "Back to Setup", () => actions.view("settings")),
    ]),
    k.section("API budget", [
      k.text(
        state.control.creditsConsent
          ? "APEX may change models on API billing, up to an estimated $" +
              state.control.budgetUsd +
              "."
          : "Only for API billing: APEX changes nothing that costs money until you set a limit.",
      ),
      k.note("This does not buy credits or change your Claude account."),
      elements.Input
        ? elements.Input({
            key: "credit-budget",
            label: "Limit in dollars",
            value: state.ui.budget,
            placeholder: "for example 5",
            onInput: actions.budget,
            onSubmit: actions.credits,
          })
        : null,
      k.wrapRow([
        k.button(
          "credits-allow",
          "Allow up to this",
          () => actions.credits(state.ui.budget),
          { variant: "primary" },
        ),
        ...(state.control.creditsConsent
          ? [
              k.button("credits-revoke", "Take permission back", () =>
                actions.change({
                  kind: "credits",
                  allowed: false,
                  budgetUsd: 0,
                }),
              ),
            ]
          : []),
      ]),
    ]),
    k.section("Seen so far", [
      fact(k, "Cost", d.observed),
      fact(k, "Set aside", money(state.cost?.reservedApiEquivalentUsd)),
      fact(k, "Cost unknown", d.unknownCosts + " requests"),
    ]),
  ];
}
// A thing that must be in order for APEX to work: a mark, what it is, and its state.
const check = (k, ok, label, value, button) =>
  k.row([
    k.fixed(
      ok
        ? k.text("✓", { color: "success" })
        : k.text("!", { color: "warning" }),
      { width: 2 },
    ),
    k.fixed(k.strong(label), { width: 13 }),
    k.fill(k.text(value)),
    button ? k.fixed(button) : null,
  ]);
const PLANS = { subscription: "Claude subscription", api: "Anthropic API" };
function setupView(k, elements, state, actions, props) {
  const d = present(state),
    ids = state.control.verifiedIds ?? [],
    fresh = state.newer ?? [],
    newest = state.newest ?? [],
    at = state.now ?? Date.now(),
    open =
      state.ui.advanced ??
      (d.fix === "match" ||
        (!newest.length && (!PLANS[state.control.backend] || !ids.length)));
  const first = !ids.length && newest.length > 0;
  return [
    first
      ? k.card([
          k.title("Start here"),
          k.text(
            "APEX may then choose between " +
              newest.map((id) => shortName(state, id)).join(", ") +
              ". How do you pay for Claude?",
          ),
          k.wrapRow([
            k.button(
              "start-subscription",
              "Claude subscription",
              () => actions.start("subscription", newest),
              { variant: "primary" },
            ),
            k.button("start-api", "Anthropic API", () =>
              actions.start("api", newest),
            ),
          ]),
        ])
      : null,
    k.section("Working order", [
      check(
        k,
        Boolean(PLANS[state.control.backend]),
        "Plan",
        PLANS[state.control.backend] ?? "Not chosen yet",
      ),
      check(
        k,
        ids.length > 0,
        "Models",
        ids.length
          ? ids.map((id) => shortName(state, id)).join(", ")
          : "None allowed yet",
      ),
      fresh.length
        ? k.row([
            k.fill(
              k.text(
                "New on your account: " +
                  fresh.map((id) => shortName(state, id)).join(", "),
              ),
            ),
            k.fixed(
              k.button("newer-use", "Use them", () => actions.useNewer(fresh), {
                variant: "primary",
              }),
            ),
          ])
        : null,
      check(
        k,
        d.age !== null && d.age <= 72 * 3600000,
        "Benchmarks",
        (d.fetchedAt ? "Read " + agoText(at - d.fetchedAt) : "Not read yet") +
          ". Next read: " +
          (!d.nextRefreshAt || d.nextRefreshAt <= at
            ? "now"
            : "in " +
              Math.max(1, Math.round((d.nextRefreshAt - at) / 3600000)) +
              " h"),
        d.refreshEligible
          ? k.button("refresh", "Refresh", actions.refresh)
          : null,
      ),
      state.control.backend === "api"
        ? check(
            k,
            Boolean(state.control.creditsConsent),
            "Limit",
            state.control.creditsConsent
              ? "Up to an estimated $" + state.control.budgetUsd
              : "Not set, so APEX changes nothing",
            k.button("credits", "Set", () => actions.view("credits")),
          )
        : null,
      k.wrapRow([
        k.button("evidence", "Compare models", () => actions.view("evidence")),
        k.button("dashboard", "Get a browser link", actions.dashboard),
      ]),
    ]),
    k.section("Strip above the prompt", [
      k.wrapRow([
        k.choice(
          "dock-expanded",
          "Two rows",
          state.ui.dock === "expanded",
          () => actions.dock("expanded"),
        ),
        k.choice("dock-compact", "One row", state.ui.dock === "compact", () =>
          actions.dock("compact"),
        ),
        k.choice("dock-hidden", "Hidden", state.ui.dock === "hidden", () =>
          actions.dock("hidden"),
        ),
      ]),
    ]),
    k.section("Advanced", [
      k.row([
        k.button(
          "advanced",
          open ? "Hide advanced settings" : "Show advanced settings",
          () => actions.draft("advanced", !open),
        ),
      ]),
      ...(open ? advanced(k, elements, state, actions) : []),
    ]),
    k.note(
      "APEX by Zoran. An independent project; it never sees or changes your Claude account. Claude " +
        state.hostVersion +
        ".",
    ),
  ];
}
function advanced(k, elements, state, actions) {
  const { Input, Select } = elements;
  if (!Select || !Input)
    return [k.note("Type /apex for the same settings as commands.")];
  const models = state.runtime.map((m) => ({ value: m.id, label: m.name })),
    picked = state.runtime.find((m) => m.id === state.ui.mapRuntimeId);
  const mappable =
    state.ui.mapRuntimeId &&
    state.ui.mapSlug &&
    state.aaVariants.some(
      (m) =>
        m.slug === state.ui.mapSlug &&
        m.effort ===
          (state.ui.mapEffort === "default" ? null : state.ui.mapEffort),
    );
  return [
    Select({
      key: "backend",
      label: "How you pay for Claude",
      value: state.ui.backend,
      options: [
        { value: "unknown", label: "Not chosen" },
        { value: "subscription", label: "Claude subscription" },
        { value: "api", label: "Anthropic API" },
      ],
      onSelect: actions.backend,
    }),
    state.runtime.length
      ? Select({
          key: "access-id",
          label: "Allow a model your plan includes",
          value: state.ui.accessId,
          options: [{ value: "", label: "Choose a model" }, ...models],
          onSelect: (value) => actions.draft("accessId", value),
        })
      : null,
    state.runtime.length
      ? k.row([
          k.button(
            "confirm-id",
            "Allow this model",
            () =>
              actions.availability(
                [...new Set([...state.control.verifiedIds, state.ui.accessId])]
                  .filter(Boolean)
                  .join(" "),
              ),
            { disabled: !state.ui.accessId },
          ),
        ])
      : null,
    Input({
      key: "available-models",
      label: "Or type every allowed model ID",
      value: state.ui.ids,
      placeholder: "separated by spaces",
      onInput: actions.ids,
      onSubmit: actions.availability,
    }),
    Select({
      key: "task",
      label: "Judge every message as",
      value: state.control.taskOverride ?? "auto",
      options: [
        "auto",
        "general",
        "coding",
        "agentic_coding",
        "math",
        "healthcare",
        "legal",
        "finance",
        "economics",
        "engineering",
        "strategy",
      ].map((value) => ({
        value,
        label:
          value === "auto"
            ? "Whatever it is (recommended)"
            : value.replaceAll("_", " "),
      })),
      onSelect: (task) =>
        actions.change({ kind: "task", task: task === "auto" ? null : task }),
    }),
    ...(state.runtime.length && state.aaVariants.length
      ? [
          k.strong("Match a model to its benchmark by hand"),
          Select({
            key: "map-runtime",
            label: "Model",
            value: state.ui.mapRuntimeId,
            options: [{ value: "", label: "Choose a model" }, ...models],
            onSelect: (value) => actions.draft("mapRuntimeId", value),
          }),
          Select({
            key: "map-slug",
            label: "Benchmark",
            value: state.ui.mapSlug,
            options: [
              { value: "", label: "Choose a benchmark" },
              ...state.aaVariants.map((m) => ({
                value: m.slug,
                label: m.name + " / " + effortLabel(m.effort),
              })),
            ],
            onSelect: (value) => actions.draft("mapSlug", value),
          }),
          Select({
            key: "map-effort",
            label: "Effort",
            value: state.ui.mapEffort,
            options: ["default", ...(picked?.efforts ?? [])].map((value) => ({
              value,
              label: effortLabel(value),
            })),
            onSelect: (value) => actions.draft("mapEffort", value),
          }),
          k.row([
            k.button(
              "confirm-mapping",
              "Save this match",
              () =>
                actions.mapping(
                  state.ui.mapRuntimeId +
                    " " +
                    state.ui.mapSlug +
                    " " +
                    state.ui.mapEffort,
                ),
              { disabled: !mappable },
            ),
          ]),
        ]
      : []),
    Input({
      key: "mapping",
      label: "Or type a match",
      value: "",
      placeholder: "model-ID benchmark-ID effort",
      onSubmit: actions.mapping,
    }),
    // With API billing it has its own row above.
    state.control.backend === "api"
      ? null
      : k.row([
          k.button("credits", "API budget", () => actions.view("credits")),
        ]),
  ];
}
export function pane(elements, props, state, actions, surface = "terminal") {
  const k = kitFor(elements, props, state, surface, 4),
    d = present(state, {
      scope: scopeOf(props, state),
      selectedId: state.ui.selectedId,
    }),
    view = state.ui.view ?? "compact";
  const body =
    view === "compact"
      ? nowView(k, state, d, actions)
      : view === "settings"
        ? setupView(k, elements, state, actions, props)
        : view === "credits"
          ? budgetView(k, elements, state, actions)
          : view === "report"
            ? weekView(k, state)
            : view === "evidence"
              ? modelsView(k, state, actions)
              : historyView(k, elements, state, d, actions);
  return k.stack(
    [
      tabs(k, view, actions),
      state.ui.notice
        ? k.text(
            state.ui.notice,
            state.ui.noticeError ? { color: "error" } : { color: "success" },
          )
        : null,
      state.refreshError
        ? k.text(state.refreshError, { color: "warning" })
        : null,
      k.stack(body, {
        rowGap: k.terminal ? 0 : 0.4,
        marginTop: k.terminal
          ? view === "settings" || (view === "inspect" && !state.ui.selectedId)
            ? 0
            : 1
          : 0.5,
      }),
    ],
    { padding: 1, width: k.width + 2 },
  );
}
