// APEX's look: one small set of shapes, drawn with the host's own Box and Text.
//
// The signature is the signal: five rising bars. Their colour is the model and the
// number lit is the effort, the same way everywhere (strip, panel, agents, history).
// Colour means nothing else, except amber and red for a plan limit or a problem.
//
// A terminal draws characters; every other surface is an app with a proportional font,
// where characters used as bars come out ragged. So each shape has two drawings: thin
// line and block characters in a terminal, real boxes everywhere else.
import { modelName, effortLabel } from "../core/presentation.mjs";

const LEVELS = ["low", "medium", "high", "xhigh", "max"];
const STEPS = "▂▃▅▆█";
const HEIGHTS = [0.3, 0.45, 0.62, 0.8, 1];
export const effortStep = (effort) => LEVELS.indexOf(effort) + 1;
export const EFFORT_WORDS = { xhigh: "Extra high" };
export const effortWord = (effort) =>
  EFFORT_WORDS[effort] ?? effortLabel(effort);
export const shortName = (state, id) =>
  String(modelName(state, id) ?? "").replace(/^Claude /, "");

// Theme keys, so light and dark themes both keep their contrast.
export function modelColor(id) {
  const s = String(id ?? "");
  if (/haiku/i.test(s)) return "success";
  if (/sonnet/i.test(s)) return "suggestion";
  if (/opus/i.test(s)) return "claude";
  if (/fable/i.test(s)) return "merged";
  return "inactive";
}
const share = (value, max) =>
  Number.isFinite(value) && Number.isFinite(max) && max > 0
    ? Math.min(1, Math.max(0, value / max))
    : 0;
// Type sizes and weights arrived in a later host than the oldest APEX supports, and a
// host that does not know a prop refuses the whole drawing.
const hasType = (version, elements) => {
  const [a, b, c] = String(version ?? "")
    .split(".")
    .map(Number);
  const at = a * 1e6 + b * 1e4 + c;
  return at >= 2010354 && typeof elements.Progress === "function";
};

export function look(
  elements,
  { surface = "terminal", width = 72, version } = {},
) {
  const { Box, Text, Button } = elements;
  const terminal = surface === "terminal";
  const rich = !terminal && hasType(version, elements);
  const sized = (size, weight) => (rich ? { size, weight } : {});
  const text = (children, props = {}) =>
    Text({ children: String(children), wrap: "wrap", ...props });
  const row = (children, props = {}) =>
    Box({
      flexDirection: "row",
      alignItems: terminal ? "flex-start" : "center",
      columnGap: 1,
      children: children.filter(Boolean),
      ...props,
    });
  const stack = (children, props = {}) =>
    Box({
      flexDirection: "column",
      children: children.filter(Boolean),
      ...props,
    });
  // Takes the room its neighbours leave, and cuts its text rather than theirs.
  const fill = (child) =>
    Box({ flexGrow: 1, flexShrink: 1, minWidth: 0, children: [child] });
  const fixed = (child, props = {}) =>
    Box({ flexShrink: 0, children: [child], ...props });

  const k = {
    terminal,
    width,
    text,
    row,
    stack,
    fill,
    fixed,
    wrapRow: (children, props = {}) =>
      row(children, { flexWrap: "wrap", ...props }),
    strong: (s, props = {}) => text(s, { bold: true, ...props }),
    note: (s, props = {}) =>
      text(s, { dimColor: true, ...sized("footnote"), ...props }),
    title: (s, props = {}) =>
      text(s, { bold: true, ...sized("title", "semibold"), ...props }),
    figure: (s, props = {}) =>
      text(s, { bold: true, ...(rich ? { tabular: true } : {}), ...props }),
    line: (s, props = {}) => text(s, { wrap: "truncate", ...props }),
    button: (key, label, onPress, { disabled, ...props } = {}) =>
      disabled
        ? text(label, { dimColor: true })
        : Button({
            key,
            label,
            onPress,
            ...(props.hotkey && terminal ? { plain: true } : {}),
            ...props,
          }),
    // One of several: the chosen one is marked in words' own weight, never by
    // colour alone.
    choice: (key, label, chosen, onPress, props = {}) =>
      terminal
        ? Button({
            key,
            label: (chosen ? "● " : "○ ") + label,
            onPress,
            plain: true,
            ...(chosen ? {} : { dimColor: true }),
            ...props,
          })
        : Button({
            key,
            label,
            onPress,
            variant: chosen ? "primary" : "secondary",
            ...props,
          }),
    section: (label, children, aside) =>
      stack(
        [
          row([
            fill(k.line(label, { bold: true })),
            aside ? fixed(k.note(aside)) : null,
          ]),
          ...children,
        ],
        { rowGap: terminal ? 0 : 0.35, marginTop: 1 },
      ),
    // A level from 0 to `max`, across `cells` or, without it, the room there is.
    level: (value, { max = 100, cells = 10, color = "inactive" } = {}) => {
      const s = share(value, max);
      if (terminal) {
        const halves = s > 0 ? Math.max(1, Math.round(s * cells * 2)) : 0;
        const on = "━".repeat(halves >> 1) + (halves % 2 ? "╸" : "");
        const off = "━".repeat(Math.max(0, cells - on.length));
        return Box({
          flexDirection: "row",
          flexShrink: 0,
          children: [
            on ? Text({ children: on, color, wrap: "truncate" }) : null,
            off
              ? Text({ children: off, color: "subtle", wrap: "truncate" })
              : null,
          ].filter(Boolean),
        });
      }
      return Box({
        width: cells,
        height: 0.35,
        flexShrink: 0,
        backgroundColor: "promptBorder",
        children: [
          Box({
            width: Math.max(s > 0 ? 2 : 0, Math.round(s * 100)) + "%",
            height: 0.35,
            backgroundColor: color,
            children: [],
          }),
        ],
      });
    },
    // The signal: five rising bars, as many lit as the effort is high.
    signal: (pair, { big = false } = {}) => {
      const lit = effortStep(pair?.effort),
        color = modelColor(pair?.model);
      if (terminal)
        return Box({
          flexDirection: "row",
          flexShrink: 0,
          children: [
            lit
              ? Text({ children: STEPS.slice(0, lit), color, wrap: "truncate" })
              : null,
            lit < 5
              ? Text({
                  children: STEPS.slice(lit),
                  color: "subtle",
                  wrap: "truncate",
                })
              : null,
          ].filter(Boolean),
        });
      return Box({
        flexDirection: "row",
        alignItems: "flex-end",
        columnGap: big ? 0.35 : 0.25,
        height: big ? 1.4 : 1,
        flexShrink: 0,
        children: HEIGHTS.map((h, i) =>
          Box({
            width: big ? 0.75 : 0.5,
            height: big ? h * 1.4 : h,
            backgroundColor: i < lit ? color : "promptBorder",
            children: [],
          }),
        ),
      });
    },
    // One column per request: the same colour and height as its signal.
    track: (pairs, { rows = 1 } = {}) => {
      if (!pairs.length) return null;
      if (terminal && rows === 1)
        return Box({
          flexDirection: "row",
          flexShrink: 0,
          children: pairs.map((p) =>
            Text({
              children: STEPS[Math.max(0, effortStep(p.effort) - 1)],
              color: p.failed ? "error" : modelColor(p.model),
            }),
          ),
        });
      if (terminal) {
        const UP = "▁▂▃▄▅▆▇█";
        return stack(
          Array.from({ length: rows }, (_, r) =>
            Box({
              flexDirection: "row",
              children: pairs.map((p) => {
                const tall = Math.round(
                  HEIGHTS[Math.max(0, effortStep(p.effort) - 1)] * rows * 8,
                );
                const cell = Math.min(
                  8,
                  Math.max(0, tall - (rows - 1 - r) * 8),
                );
                return Text({
                  children: (cell ? UP[cell - 1] : " ") + " ",
                  color: p.failed ? "error" : modelColor(p.model),
                });
              }),
            }),
          ),
        );
      }
      return Box({
        flexDirection: "row",
        alignItems: "flex-end",
        columnGap: rows === 1 ? 0.3 : 0.5,
        height: rows,
        flexShrink: 0,
        children: pairs.map((p) =>
          Box({
            width: rows === 1 ? 0.6 : pairs.length > 20 ? 1.3 : 2,
            height: HEIGHTS[Math.max(0, effortStep(p.effort) - 1)] * rows,
            backgroundColor: p.failed ? "error" : modelColor(p.model),
            children: [],
          }),
        ),
      });
    },
    // One bar split between parts: [{ share, color }].
    split: (parts, cells) => {
      if (terminal) {
        let used = 0;
        return Box({
          flexDirection: "row",
          children: parts.map((p, i) => {
            const n =
              i === parts.length - 1
                ? cells - used
                : Math.max(1, Math.round(p.share * cells));
            used += n;
            return Text({
              children: "━".repeat(Math.max(0, n)),
              color: p.color,
              wrap: "truncate",
            });
          }),
        });
      }
      return Box({
        flexDirection: "row",
        width: cells,
        height: 0.5,
        columnGap: 0.15,
        children: parts.map((p) =>
          Box({
            width: Math.max(2, Math.round(p.share * 98)) + "%",
            height: 0.5,
            flexShrink: 1,
            backgroundColor: p.color,
            children: [],
          }),
        ),
      });
    },
    // A solid block, `rows` tall and `cells` wide.
    block: (rows, cells, color) =>
      terminal
        ? stack(
            Array.from({ length: rows }, () =>
              Text({ children: "█".repeat(cells), color }),
            ),
          )
        : Box({
            width: cells,
            height: Math.max(0.1, rows),
            backgroundColor: color,
            children: [],
          }),
    swatch: (color) =>
      terminal
        ? Text({ children: "■", color })
        : Box({
            width: 0.8,
            height: 0.45,
            backgroundColor: color,
            children: [],
          }),
    // The one panel that stands off the page.
    card: (children) =>
      stack(children, {
        borderStyle: "round",
        borderColor: "promptBorder",
        paddingX: terminal ? 1 : 1.75,
        ...(terminal ? {} : { paddingY: 0.6, rowGap: 0.35 }),
      }),
  };
  return k;
}
