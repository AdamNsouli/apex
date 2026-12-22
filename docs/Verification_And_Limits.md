# Verification and limits — 1.0.0

What was checked for this release, how, and what was not.

| Claim                                                                                                | How it was checked                                                                                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| The hooks change model and effort on the next request, and leave the answer and the chat as they are | Native tests on Claude Code 2.1.292 (the oldest supported) and 2.1.354, with a stand-in for the model                    |
| Settings, history and learning survive the update                                                    | Native test that starts from what 0.24 saved                                                                             |
| A first run with nothing saved changes no request                                                    | Native test with an empty store                                                                                          |
| Picks follow the benchmark numbers, and a newer usable model is never replaced by an older version   | Offline tests, and every mode and difficulty tried from Opus 5.6                                                         |
| Changing effort keeps the chat's cache on current models, straight to Anthropic                      | 120 real effort changes in the maintainer's transcripts, none followed by a cache rewrite, and Anthropic's documentation |
| Fits the need at 87% of the benchmark cost of always using high effort                               | Offline replay of 200 of the maintainer's prompts, labelled by hand, chat on Opus 5.6 high                               |
| The subagent judge: kind 83%, strength 74%, never two levels too low                                 | 84 real agent tasks that were not used for tuning, labelled by a separate model before the judge was written             |
| The strip and panel in a terminal                                                                    | The real terminal app at 150, 84 and 56 columns, turned into images                                                      |
| The strip and panel in the desktop app                                                               | The test harness, and an emulation made from the shipped code                                                            |
| The browser workspace                                                                                | Chromium with the real local companion and labelled made-up data                                                         |

## Not verified

- **Live savings and answer quality.** Benchmarks and replays say how APEX decides, not how good each answer was or what your plan or bill did.
- **The desktop app's own painting** of the strip and panel.
- **The live starting size** of the four light agent types, and how often the main chat follows the guide on when to send one.
- **Saving from changing effort between steps** of one task.
- **What your plan includes.** APEX cannot see it, so a model other than the chat's own waits for your yes.
- **The effort Claude really used.** Claude does not report it.
- Screen readers, terminal themes and fonts beyond the ones pictured, and native Windows for the browser workspace (macOS, Linux and WSL only).

## Limits by design

- When the chat's size, a model's benchmark, its abilities, your access or the budget is unknown, the request goes out with your own settings and the reason is saved.
- With benchmarks older than three days nothing is picked below your setting; after seven days APEX stops switching.
- The rules for how good is good enough, how long to wait and what a point is worth are judgement calls, listed in [Modes_And_Agents.md](./Modes_And_Agents.md).
- Word rules and one small Haiku rating read the task. They can misjudge it. A failed check makes the next step stronger; an answer that is wrong without failing does not, until you say so.
- Receipts live in memory, at most 1,000 for a session. The request record keeps 35 days of time, model and effort, never text.
- A closed session refreshes nothing.
