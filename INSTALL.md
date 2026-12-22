# Install APEX

## You need

- Claude Code **2.1.292 or newer** (`claude --version`), signed in as usual. APEX never signs you in.
- Nothing else. Node.js 22+ is only for the optional browser workspace, and an Artificial Analysis key is optional.

## Install

```sh
claude plugin marketplace add AdamNsouli/apex
claude plugin install apex@apex-tools --scope user
```

Inside Claude Code the same commands are `/plugin marketplace add AdamNsouli/apex` and `/plugin install apex@apex-tools`. Follow Claude's own trust prompts, then restart Claude Code or use `/reload-plugins`. Chats that were already open keep the old version until they are restarted.

## Start

1. Type `/apex` and open **Setup**.
2. Press how you pay: **Claude subscription** or **Anthropic API**. This also allows the newest Haiku, Sonnet and Opus on your account. Fable uses a plan much faster, so you add it yourself: `/apex confirm-models claude-fable-5-2`.
3. Send a message. The strip above the prompt shows what APEX picked.

If the strip says **Paused**, you have a model or effort pinned in settings, or chose one with `/model` or `/effort`. Press **Resume** when you want APEX to choose again.

On **API billing** APEX changes nothing until you set a limit: Setup → Advanced → **API budget**, or `/apex credits allow 5` for an estimated $5. That is a limit on what APEX decides, not on your bill, and it ends with the session.

Something wrong? `/apex doctor` prints the version, the plan, the models, the age of the benchmarks and what is missing.

## Commands

| Command                                                 | Effect                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `/apex`                                                 | Open the panel                                                                 |
| `/apex demo`, `/apex demo off`                          | Fill it with labelled made-up data, or remove that                             |
| `/apex mode save`, `balanced`, `best`                   | Change the mode                                                                |
| `/apex quality-once`, `/apex quality-once cancel`       | Max Power for the next message                                                 |
| `/apex hold`, `/apex auto`                              | Pause, resume                                                                  |
| `/apex why`                                             | The last pick in full, as text                                                 |
| `/apex report`                                          | Which models answered in the last 7 days                                       |
| `/apex main lock`, `auto`                               | Keep the main chat on its model (default), or let it move when that pays back  |
| `/apex agents auto`, `off`                              | Judge and guide subagents, or leave them alone                                 |
| `/apex ultracode auto`, `off`                           | Let the mode use Claude Code's multi-agent mode for big tasks, or never        |
| `/apex reader auto`, `local`                            | Let Haiku rate longer prompts, or use word rules only                          |
| `/apex learning`, `/apex learning reset`                | What it learned from bad answers, or forget it                                 |
| `/apex limits auto`, `off`                              | Pick cheaper near a plan limit, or ignore limits                               |
| `/apex output trim`, `off`                              | Shorten very long command output for Claude, or not                            |
| `/apex context on`, `off`, `200k`                       | Offer to compact a long chat, never, or from this size                         |
| `/apex dock expanded`, `compact`, `hidden`              | Two rows, one row or no strip                                                  |
| `/apex confirm-models ID...`                            | Allow more models                                                              |
| `/apex refresh`                                         | Read the benchmarks now, within the daily limit                                |
| `/apex overhead`                                        | What your tools and instructions add to every request                          |
| `/apex guidance ID`                                     | Prompting notes for a model                                                    |
| `/apex doctor`, `/apex models`                          | Health check, every model with its scores                                      |
| `/apex map ID BENCHMARK EFFORT`, `/apex map-efforts ID` | Match a model to its benchmark by hand                                         |
| `/apex credits allow USD`, `/apex credits off`          | API budget for APEX's decisions                                                |
| `/apex dashboard`                                       | Optional browser workspace. Its link holds a private token, so do not share it |

## An Artificial Analysis key (optional)

APEX reads the public model pages once a day without a key. To use your own key, set `APEX_AA_API_KEY` in the environment Claude Code starts in, or enter it in the browser workspace, where it is kept in memory only. Never put it in a prompt or in Git.

## Update

```sh
claude plugin marketplace update apex-tools
claude plugin update apex@apex-tools --scope user
```

Then restart. Settings, history and what it learned are kept. New models are offered in the strip, never switched on by an update.

## Remove

```sh
claude plugin uninstall apex@apex-tools --scope user
claude plugin marketplace remove apex-tools
```

To stop it without removing it, use `/apex hold`.

## From a checkout

`node scripts/install.mjs` runs the two official commands; `node scripts/install.mjs --local` installs the checkout you are in. It never changes other installations or billing.
