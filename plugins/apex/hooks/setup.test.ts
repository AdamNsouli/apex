import { test, expect, mock } from "claude-code/testing";

// First-time setup is one press: how you pay, with the newest Haiku, Sonnet and
// Opus on the account. Fable is never included without being asked for.
test("Setup starts APEX in one press, without Fable", async ($, on) => {
  const model = (id) => ({
    id,
    name: id,
    line: null,
    efforts: ["low", "high"],
    effortSupported: true,
    context: 200000,
    outputCap: 1000,
    capabilities: {},
    thinking: {},
  });
  const writes: Record<string, any> = {
    catalogue: {
      runtime: [
        "claude-opus-5-5",
        "claude-opus-5-6",
        "claude-sonnet-5-6",
        "claude-haiku-5-5",
        "claude-fable-5-2",
      ].map(model),
      aa: null,
      lastRefresh: 2000000000000,
    },
  };
  on("store.get", (_$, e) => ({ value: writes[e.key] }));
  on("store.set", (_$, e) => {
    writes[e.key] = e.value;
    return { value: undefined };
  });
  mock.env(on, {});
  mock.clock(on, { now: 2000000000000 });
  on("session.version", () => ({ value: { version: "2.1.292" } }));
  on("settings.read", () => ({ value: {} }));
  on("session.authorize", () => ({ value: null }));
  on("command.register", () => ({ value: {} }));
  on("session.start", (_$, e) => ({ cwd: e.cwd }));
  await $.session.start({
    cwd: "/tmp/apex-setup-test",
    surface: "terminal",
    isInteractive: true,
  });
  const ui = await $.ui.mount({
    plugin: "apex",
    surface: "terminal",
    component: "Pane",
    requestId: "apex",
    props: {
      title: "APEX",
      isFocused: true,
      bodyColumns: 72,
      placement: "inline",
    },
  });
  await ui.press({ key: "settings" });
  expect(await ui.find({ type: "Text", text: "Start here" })).toBeDefined();
  // Nothing technical is in the way until it is asked for.
  expect(await ui.find({ key: "backend" })).toBeUndefined();
  await ui.press({ key: "start-subscription" });
  expect(writes.control.backend).toBe("subscription");
  expect(writes.control.verifiedIds).toEqual([
    "claude-haiku-5-5",
    "claude-sonnet-5-6",
    "claude-opus-5-6",
  ]);
  expect(await ui.find({ key: "start-subscription" })).toBeUndefined();
  await ui.press({ key: "advanced" });
  expect(await ui.find({ key: "backend" })).toBeDefined();
  await ui.unmount();
});
