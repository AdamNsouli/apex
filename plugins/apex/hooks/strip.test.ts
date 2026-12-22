import { test, expect, mock } from "claude-code/testing";

// The strip and rail read plainly: model names, plan usage, why the last pick,
// and what APEX did in this chat. The demo is labelled and removable.
function setup(on) {
  mock.store(on, {});
  mock.env(on, {});
  const clock = mock.clock(on, { now: 2000000000000 });
  on("session.version", () => ({ value: { version: "2.1.330" } }));
  on("settings.read", () => ({ value: {} }));
  on("session.authorize", () => ({ value: null }));
  on("command.register", () => ({ value: {} }));
  on("session.start", (_$, e) => ({ cwd: e.cwd }));
  on("ui.render", { component: "AbovePrompt" }, async ($, e) =>
    $.ui.resolve(e).Text({ children: "" }),
  );
  return clock;
}
const strip = (bodyColumns) => ({
  hasSurvey: false,
  isWorking: false,
  maxRows: 4,
  bodyColumns,
  scroll: { offset: 0, bodyRows: 4 },
  view: {},
});

test("demo fills the strip with labelled sample data, and off removes it", async ($, on) => {
  const clock = setup(on);
  await $.session.start({
    cwd: "/tmp/apex-strip-test",
    surface: "terminal",
    isInteractive: true,
  });
  await clock.settle();
  const out = (await $.command.run({ command: "apex", args: "demo" })).text;
  expect(out).toContain("Nothing was sent");
  const ui = await $.ui.mount({
    plugin: "apex",
    surface: "terminal",
    component: "AbovePrompt",
    props: strip(120),
  });
  const says = async (text) =>
    expect(await ui.find({ type: "Text", text })).toBeDefined();
  // Which model, how hard it thinks, and why.
  await says("Opus 5.6");
  await says("Low");
  await says(/^Everyday task/);
  // Plan usage is two meters: a coloured line and the figure.
  await says("82%");
  await says("41%");
  await says(/^━{4}/);
  await says(
    /Demo data · 2 agents working: Scout, Reviewer · About \d+% cheaper/,
  );
  await ui.redraw(strip(64));
  await says("82%");
  expect(await ui.find({ type: "Text", text: "41%" })).toBeUndefined();
  // However narrow, it still names the model and opens the panel.
  await ui.redraw(strip(28));
  await says("Opus 5.6");
  expect(await ui.find({ key: "dock-inspect" })).toBeDefined();
  await $.command.run({ command: "apex", args: "demo off" });
  await ui.redraw(strip(120));
  expect(await ui.find({ type: "Text", text: /Demo data/ })).toBeUndefined();
});
