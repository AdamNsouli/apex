# APEX

[![Verify APEX](https://github.com/AdamNsouli/apex/actions/workflows/verify.yml/badge.svg)](https://github.com/AdamNsouli/apex/actions/workflows/verify.yml)

**The right Claude for every step.** APEX is a mod for Claude Code. It picks how hard Claude thinks on each request, which model and type each subagent gets, and shows you why.

![The APEX strip and panel, laid out as the desktop app draws them, with made-up data](docs/screenshots/desktop-now.png)

## Why

One setting for a whole chat is wrong most of the time: too strong for "rename this file", too weak for a payment bug. APEX reads each task, compares every model and effort you allow on current public benchmarks, and takes the best value that is good enough. You keep working; the next request simply goes out with better settings.

- **Every request:** effort is chosen for the task and changes step by step. After a tool fails, the next step gets more.
- **Every subagent:** judged by its own task. It gets a light type with only the tools it needs, and its own model and effort.
- **When to send one:** the main chat gets a short guide, and a reminder in long chats that keep searching by themselves.
- **Current by itself:** scores, prices and speed are read once a day from Artificial Analysis. When a newer model is on your account, one button lets APEX use it, and an older version never replaces a newer one.
- **Your plan:** from 80% of the 5-hour limit or 90% of the week it picks a step cheaper, and near the end it saves.
- **Less waste:** very long command output is trimmed for Claude and kept in a file for you.
- **It learns:** "that's wrong" or sending the same prompt again makes that kind of task stronger for a while.
- **Always explained:** press **Why?** on any request.

## Install

You need Claude Code 2.1.292 or newer.

```sh
claude plugin marketplace add AdamNsouli/apex
claude plugin install apex@apex-tools --scope user
```

Restart Claude Code, type `/apex`, open **Setup** and press how you pay for Claude. That is all: no key, no account, no other software.

Or ask Claude: _"Install APEX from the GitHub repository AdamNsouli/apex. Read its INSTALL.md first, do not touch my login or billing, then open /apex and tell me what is left to do."_

More in [INSTALL.md](INSTALL.md). To look around without sending anything, type `/apex demo`.

## Use

| Mode         | For                                                        |
| ------------ | ---------------------------------------------------------- |
| **Balanced** | Almost everything: the best value for each task            |
| **Save**     | When your limit is close: settles for a bit less           |
| **Best**     | Exams, money, launch work: pays more for a stronger answer |

**Max Power, next message** sends one message to the strongest pick, then goes back to your mode. **Pause APEX** leaves your own settings alone until you resume. Choosing a model or effort yourself in Claude Code pauses it too.

The panel has four pages:

| Page    | What it answers                                                                             |
| ------- | ------------------------------------------------------------------------------------------- |
| Now     | What is running and why, which agents are out, how much of your plan is used                |
| History | Every request. **Why?** compares it with your own setting and shows what it was chosen from |
| Week    | Which models really answered, how often APEX changed yours, day by day                      |
| Setup   | Is everything in order; one press to start; technical settings under Advanced               |

Useful commands: `/apex` opens the panel, `/apex mode save|balanced|best`, `/apex hold` and `/apex auto` pause and resume, `/apex why`, `/apex report`, `/apex main lock|auto`, `/apex agents auto|off`. The full list is in [INSTALL.md](INSTALL.md#commands).

By default the main chat **stays on its model** and only its effort changes, because another model would have to store the whole chat again. `/apex main auto` allows moves that pay back. Subagents are free to use any model you allow.

## What was measured

| Question                                                                    | Result                                                                                   |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| 200 labelled prompts, chat on Opus 5.6 high, main chat staying on its model | 87% of the benchmark cost of always using high; none below the need it was labelled with |
| 84 real agent tasks the rules had not been tuned on                         | Right kind of work 83%, right strength 74%, never two levels too weak                    |
| 22 agents of those moved to a light type                                    | All of the right kind, none missing a tool it had used                                   |
| 120 effort changes in real chats                                            | None lost the chat's cache                                                               |

The first three are offline replays of one person's work, not live results. They say how APEX decides, not how good each answer was.

## What it does not do

- It never starts, refuses or stops an agent, and never re-sends or rewrites your messages. In Best it can turn on Claude Code's multi-agent mode for a big task; `/apex ultracode off` rules that out.
- It cannot see which effort Claude really used, or what you were billed. Savings on screen are estimates from public benchmark costs.
- Benchmarks are broad. A high score is not a promise about your prompt.
- It has not been checked live how small the light agent types start, how often the main chat follows the guide, or how the panel is painted in the desktop app.
- When something it needs is unknown or out of date, it leaves your own settings alone and says so.

## Privacy and cost

Nothing is sent to the makers of APEX. Settings, the request record (time, models, effort) and benchmarks stay on your computer. Once a day it reads public benchmark pages. For a longer prompt or an agent's task it asks Haiku for one tiny rating through your own Claude account; `/apex reader local` turns that off. On API billing it changes nothing until you set a dollar limit.

## More

[How it picks](docs/Routing_Policy.md) · [Modes, agents and ultracode in detail](docs/Modes_And_Agents.md) · [The interface](docs/Native_Interface.md) · [Architecture](docs/Architecture.md) · [What was and was not verified](docs/Verification_And_Limits.md) · [Security](SECURITY.md) · [Changelog](CHANGELOG.md)

An optional browser workspace (`/apex dashboard`, needs Node.js 22) shows the same session with exports: [picture](docs/screenshots/dashboard-receipt.png).

## Develop

```sh
npm run check
npm test
claude plugin validate plugins/apex
npm run test:native
```

The browser test also needs `npm install --no-save playwright@1.62.1`, `npx playwright install chromium` and `npm run test:browser`. The plugin itself has no dependencies.

APEX by Zoran. MIT licence. An independent project, not made or endorsed by Anthropic or Artificial Analysis. Benchmarks: [Artificial Analysis](https://artificialanalysis.ai).
