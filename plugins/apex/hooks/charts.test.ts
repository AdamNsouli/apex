import { test, expect, mock } from "claude-code/testing";

// The panel draws its numbers as charts: plan usage, a column per request, and
// bars for a pick against your own setting and what it was chosen from. Shown
// here with the labelled demo data.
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
const paneProps = (width) => ({
  title: "APEX",
  isFocused: true,
  bodyColumns: width,
  placement: "inline" as const,
});

test("the panel shows plan usage, agents and a column per request", async ($, on) => {
  const clock = setup(on);
  await $.session.start({
    cwd: "/tmp/apex-charts-test",
    surface: "terminal",
    isInteractive: true,
  });
  await clock.settle();
  await $.command.run({ command: "apex", args: "demo" });
  for (const surface of ["terminal", "desktop"] as const)
    for (const width of [44, 72, 120]) {
      const ui = await $.ui.mount({
        plugin: "apex",
        surface,
        component: "Pane",
        requestId: "apex",
        props: paneProps(width),
      });
      const says = async (text) =>
        expect(await ui.find({ type: "Text", text })).toBeDefined();
      await says("Plan used");
      await says("5 hours");
      await says("82%");
      await says("resets in 2 h");
      await says(/Plan running low, so APEX picks a step cheaper/);
      await says("This chat");
      await says("8 requests");
      // 8 demo requests: 2 Sonnet, 2 Haiku, 4 Opus.
      await says("Sonnet 5.6 2");
      await says("Haiku 5.5 2");
      await says("Opus 5.6 4");
      await says(/^About \d+% cheaper than Opus 5\.6 High on every step$/);
      await says(/not a bill/);
      // Every agent APEX judged, what it is doing and why it got that model.
      await says("2 working");
      await says("Scout");
      await says(/quick task · was a general/);
      // Only the terminal draws with characters; elsewhere the shapes are boxes.
      const art = await ui.find({ type: "Text", text: /[▁▂▃▄▅▆▇█━╸]/ });
      if (surface === "terminal") expect(art).toBeDefined();
      else expect(art).toBeUndefined();
      await ui.unmount();
    }
});

test("a request's page compares the pick with your setting and charts the candidates", async ($, on) => {
  const clock = setup(on);
  await $.session.start({
    cwd: "/tmp/apex-charts-test",
    surface: "terminal",
    isInteractive: true,
  });
  await clock.settle();
  await $.command.run({ command: "apex", args: "demo" });
  const ui = await $.ui.mount({
    plugin: "apex",
    surface: "terminal",
    component: "Pane",
    requestId: "apex",
    props: paneProps(80),
  });
  await ui.press({ key: "inspect" });
  await ui.press({ key: "receipt-demo:8" });
  const says = async (text) =>
    expect(await ui.find({ type: "Text", text })).toBeDefined();
  await says("Test score");
  await says("Cost per test task");
  await says("This pick");
  await says("Your setting");
  await says("What it chose from");
  await says("Opus 5.6 Low");
  await says(/cheaper, .* than your Opus 5\.6 High/);
  // Back to the list, where every request can be opened.
  await ui.press({ key: "follow-live" });
  expect(await ui.find({ key: "receipt-demo:1" })).toBeDefined();
  expect(await ui.find({ key: "follow-live" })).toBeUndefined();
  await ui.unmount();
});

test("with no requests and no plan reading the panel draws no empty charts", async ($, on) => {
  const clock = setup(on);
  await $.session.start({
    cwd: "/tmp/apex-charts-test",
    surface: "terminal",
    isInteractive: true,
  });
  await clock.settle();
  const ui = await $.ui.mount({
    plugin: "apex",
    surface: "terminal",
    component: "Pane",
    requestId: "apex",
    props: paneProps(72),
  });
  expect(await ui.find({ type: "Text", text: /Plan used/ })).toBeUndefined();
  expect(await ui.find({ type: "Text", text: /This chat/ })).toBeUndefined();
  await ui.unmount();
});
