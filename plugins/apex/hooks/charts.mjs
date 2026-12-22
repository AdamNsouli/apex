// The panel's charts, drawn with the shapes in look.mjs. Each keeps a figure beside
// it, so nothing is read from colour or length alone.
import { LEAN_AT, SAVE_AT, readLimits, untilText } from "../core/limits.mjs";
import { effortWord, modelColor, shortName } from "./look.mjs";

const WINDOWS = [
  ["five_hour", "5 hours", "5h"],
  ["seven_day", "Week", "Week"],
];
// Grey while there is room, amber where APEX starts saving, red where it saves fully.
export function usageTone(kind, percent) {
  return percent >= (SAVE_AT[kind] ?? 95)
    ? "error"
    : percent >= (LEAN_AT[kind] ?? 80)
      ? "warning"
      : "inactive";
}
// The strip's small meters, one per plan window.
export function meters(k, rateLimits, cells = 8) {
  const l = readLimits(rateLimits);
  return WINDOWS.filter(([kind]) => l[kind]).map(([kind, , label]) =>
    k.fixed(
      k.row([
        k.note(label),
        k.level(l[kind].percent, {
          cells,
          color: usageTone(kind, l[kind].percent),
        }),
        k.figure(Math.round(l[kind].percent) + "%"),
      ]),
    ),
  );
}
// The panel's plan windows: a long bar, the figure and when it resets.
export function usageRows(k, rateLimits, now) {
  const l = readLimits(rateLimits),
    cells = Math.max(8, Math.min(28, k.width - 32));
  return WINDOWS.filter(([kind]) => l[kind]).map(([kind, label]) => {
    const { percent, resetsAt } = l[kind];
    return k.row([
      k.fixed(k.text(label), { width: 8 }),
      k.level(percent, { cells, color: usageTone(kind, percent) }),
      k.fixed(k.figure(Math.round(percent) + "%"), { width: 5 }),
      k.fill(k.note(untilText(resetsAt, now), { wrap: "truncate" })),
    ]);
  });
}
// Requests per model, in order of first use.
export function modelMix(state, events) {
  const counts = new Map();
  for (const e of events) {
    const id = e.apexRequested?.model;
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  return [...counts.entries()].map(([id, count]) => ({
    id,
    name: shortName(state, id),
    count,
    share: total ? count / total : 0,
    color: modelColor(id),
  }));
}
export const mixLegend = (k, mix, { percent = false } = {}) =>
  k.wrapRow(
    mix.map((m) =>
      k.fixed(
        k.row([
          k.swatch(m.color),
          k.note(
            m.name +
              " " +
              (percent
                ? Math.round(m.share * 100) + "% (" + m.count + ")"
                : "× " + m.count),
          ),
        ]),
      ),
    ),
    { columnGap: 2 },
  );
// One column per recent request, coloured by model and as tall as its effort.
export function timeline(k, state, events) {
  const fit = Math.max(4, Math.floor((k.width - 4) / (k.terminal ? 2 : 1.9)));
  const list = events.slice(-Math.min(28, fit));
  return [
    k.track(
      list.map((e) => ({ ...e.apexRequested, failed: e.status === "error" })),
      { rows: k.terminal ? 3 : 2.6 },
    ),
    mixLegend(k, modelMix(state, events)),
  ];
}
// Labelled bars on one scale: [{ label, pair?, value, text?, note?, color?, strong? }].
export function bars(k, items, { max } = {}) {
  if (!items.length) return [];
  const top =
    max ??
    Math.max(...items.map((i) => (Number.isFinite(i.value) ? i.value : 0)));
  const label = Math.min(
    24,
    Math.max(...items.map((i) => String(i.label).length)) + 1,
  );
  const cells = Math.max(6, Math.min(24, k.width - label - 22));
  return items.map((i) =>
    k.row([
      i.pair ? k.signal(i.pair) : null,
      k.fixed(k.line(i.label, i.strong ? { bold: true } : {}), {
        width: label,
      }),
      k.level(Number.isFinite(i.value) ? i.value : 0, {
        max: top || 1,
        cells,
        color: i.strong ? (i.color ?? "claude") : "inactive",
      }),
      k.fixed(
        (i.strong ? k.figure : k.text)(
          i.text ?? (Number.isFinite(i.value) ? String(i.value) : "unknown"),
        ),
      ),
      i.note ? k.note(i.note) : null,
    ]),
  );
}
export const pairWords = (state, p) =>
  p
    ? shortName(state, p.model) + (p.effort ? " " + effortWord(p.effort) : "")
    : "Waiting for a request";

// Requests per day, each column split by model.
export function dayColumns(k, days) {
  if (!days.length) return [];
  const peak = Math.max(1, ...days.map((d) => d.total)),
    height = k.terminal ? 5 : 5,
    wide = Math.max(
      3,
      Math.min(6, Math.floor((k.width - 4) / days.length) - 1),
    );
  const name = (day) =>
    ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][
      new Date(day + "T12:00:00Z").getUTCDay()
    ];
  return [
    k.row(
      days.map((d) => {
        const rows = (d.total / peak) * height;
        // The same model sits at the same place in every column.
        const parts = Object.entries(d.models).sort(([a], [b]) =>
          a < b ? -1 : 1,
        );
        let left = Math.round(rows);
        const blocks = parts.map(([id, n], i) => {
          if (!k.terminal)
            return k.block((n / d.total) * rows, wide, modelColor(id));
          const cells =
            i === parts.length - 1
              ? left
              : Math.min(left, Math.round((n / d.total) * Math.round(rows)));
          left -= cells;
          return cells ? k.block(cells, wide, modelColor(id)) : null;
        });
        return k.stack(
          [
            ...blocks.reverse(),
            k.fixed(k.figure(d.total)),
            k.fixed(k.note(name(d.day))),
          ],
          { width: wide, flexShrink: 0 },
        );
      }),
      { alignItems: "flex-end" },
    ),
  ];
}
