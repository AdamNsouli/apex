# Modes, agents and ultracode

How APEX decides, in detail. The short version is in the [README](../README.md).

## Live modes

For each request APEX classifies the task locally into a kind (coding, agentic work through files and tools, reasoning, knowledge, a business sector, or general) and a tier, then scores every confirmed model at every effort on that kind's benchmark. Pairs below the tier's floor (a share of the strongest score) or slower than its wait limit are dropped; of the rest it takes the highest value, `score − cost per task ÷ worth of a point`. A quick task values a point at 3 cents, so a slightly weaker pair for a fraction of the usage wins; a critical one at $1.20, so the stronger pair wins unless it is far dearer. A higher effort on a smaller model and a lower effort on a bigger one compete on the same terms. Cost is AA's measured benchmark USD per task, so an effort that burns more tokens costs more. Nothing here names a model.

Since AA's index v5 its free API no longer fills the coding and agentic indices, so those, reasoning (HLE-Diamond, CritPt) and knowledge (AA-Omniscience) come from AA's public model pages, read once a day, with a dated snapshot in `core/task-scores.mjs` behind them (refresh with `node scripts/refresh-task-scores.mjs`). Coding is Terminal-Bench 4.0 with FrontierCode 2.0; agentic work is AutomationBench with Terminal-Bench 4.0. Scores from different versions of AA's index are never mixed. When AA reports no response time, the wait limit uses AA's median time per benchmark task (5, 7.5, 11.7 and 20 minutes by tier).

| Tier     | When                                                                       | Floor (share of best) | Worth of a point | Wait limit |
| -------- | -------------------------------------------------------------------------- | --------------------- | ---------------- | ---------- |
| Quick    | simple, low-risk requests                                                  | 40%                   | $0.03            | 30 s       |
| Everyday | ordinary requests                                                          | 60%                   | $0.15            | 60 s       |
| Hard     | complex requests                                                           | 80%                   | $0.40            | 150 s      |
| Critical | high-risk (money, legal, admissions, production, security) or failed twice | 90%                   | $1.20            | 300 s      |

| Mode (`/apex mode …`) | What it is for                        | How it differs from Balanced                                       |
| --------------------- | ------------------------------------- | ------------------------------------------------------------------ |
| Save (`save`)         | when your usage limit is close        | a point of score is worth 70%, so it settles for cheaper pairs     |
| Balanced (`balanced`) | almost everything                     | the tiers above                                                    |
| Best (`best`)         | exams, university, money, launch work | a point is worth 6×, the floor is 10 points higher, waits up to 2× |

All three use the same rule: drop pairs under the tier's floor or over its wait limit, then take the most score for the usage. So no mode ever hands an ordinary prompt a five-minute answer or a model far too weak for it. A critical task keeps at least Balanced's floor and point worth in Save. **Max Power once** (`/apex quality-once`, or the button) sends one prompt to the strongest pair whatever it costs or takes, then goes back to your mode. Names from earlier versions still work and carry over: eco and Cost Efficient become Save; quality, Max Power and Max Power + Speed become Best; sports, Time Efficient and Max Speed become Balanced. An unknown saved mode becomes Balanced.

**Subagents.** Every agent is judged by its own task when it starts, not by the main chat's:

| Kind of work                                                              | Type                        | Usual strength                              |
| ------------------------------------------------------------------------- | --------------------------- | ------------------------------------------- |
| Find or trace something in local files                                    | `apex:scout`                | quick or everyday                           |
| Answer a question from the web                                            | `apex:researcher`           | everyday                                    |
| Check existing work                                                       | `apex:reviewer`             | hard; critical for security, payments, data |
| Make one fully decided change                                             | `apex:builder`              | everyday or hard                            |
| Test, think, or anything needing a browser, simulator, connector or skill | the type that was asked for | by its task                                 |

The four types carry a short tool list, so they start far smaller than `general-purpose` (about 67k tokens on the maintainer's setup), and that saving repeats at every step. APEX moves an agent to one only when its kind is certain and nothing in the task asks for a tool the type lacks. A small Haiku reading of the task sets the strength, with a floor for risky work. An agent given its own model keeps it; if it only inherited the chat's effort, the effort is still chosen.

The main chat gets a short standing guide on when to send which agent. In a long chat that keeps searching by itself, a reminder comes with your next prompt, never in the middle of a task. APEX never starts or refuses an agent. In Best, a big task that cannot use ultracode also gets a note asking for a small parallel team. `/apex agents off` removes all of it.

On 200 of the maintainer's labelled prompts with the 30 Oct data, starting on Opus 5.5 high (benchmark cost per AA task; real prompts are smaller, so compare modes, not bills): always Opus high $3.52 and 37 s; Save $2.58, typically 15 s, 43 of 200 below their labelled need; Balanced $2.96, 19 s, 14 of 200; Best $5.39, 37 s, 8 of 200; Max Power once $10.30, about 11 minutes, 0 of 200.

These are transparent heuristics, not measured task-success probabilities, and the shares and wait limits are judgment calls. The wait limit compares AA's median end-to-end seconds, not your prompt. Routing is not held at the model the chat started on: unresolved high-risk or twice-failing tasks use the critical tier, complex ones use hard, and concretely specified implementation uses everyday until a failure promotes it to hard. Moving to a different model pays one cache write for the whole conversation, so it is made only when it repays that over the next five requests, counting both usage and score (Max Power once needs a higher score), or when no effort of the current model reaches the task's floor. A change of effort alone keeps the cache on Opus 5.5, Sonnet 5.5, Haiku 5.5, Fable 5.1 and later when Claude Code talks to Anthropic directly, so there it is free. On older models, gateways and cloud providers it is priced as a rewrite and made only when it repays that, raises the task score, or the current effort is below the floor. With benchmark data older than three days nothing goes below the starting pair. If a task has no index for every compared pair, general intelligence is used for all of them and the receipt says so. If the benchmark data has no cost-per-task figures, native settings are kept.

## Ultracode for the hardest tasks

Ultracode is Claude Code's multi-agent mode. It is a session switch, not a field of a request, so APEX cannot set it the way it sets model and effort. It follows the size of the task within your mode:

| Mode                 | Ultracode               |
| -------------------- | ----------------------- |
| Best, Max Power once | hard and critical tasks |
| Balanced             | never automatically     |
| Save                 | never                   |

A qualifying task typed at an idle prompt is held for a moment: APEX runs `/effort ultracode on`, sends your message as your own words, and runs `/effort ultracode off` when that turn ends. Everything else is sent as typed: ordinary tasks, continuations such as "yes", slash commands, messages with attachments, and messages typed over a running turn. Held routing and pins leave it alone. If a session ends while it is on, the next session start turns it off. Ultracode uses far more than a normal request and has no benchmark, so these tiers are a judgment call; `/apex ultracode off` rules it out in every mode, and `/apex ultracode auto` restores the table.

## Credits and costs

**Credits → Allow within estimate budget** grants APEX routing consent within an API-equivalent estimate budget. It does not activate Claude account extra usage or buy credits. The dialog provides the native `/usage-credits` command to manage account billing yourself. Actual billed charges and subscription entitlement remain **unknown**.

AA's benchmark `cost_per_task` is displayed separately from the forecast for your request. Token prices and benchmark latency do not guarantee your provider's price, cache behavior or response time. Unknown cache prices produce unknown observed costs; APEX retains the request's reservation instead of treating that charge as zero. The budget limits APEX's routing decisions, not all Claude spending.

## Data, privacy and limitations

Artificial Analysis publishes broad task indices, not a forecast of success on every individual prompt. Exact model-version and effort mappings need verification when identifiers differ. The dashboard supports that confirmation. Model access is also confirmed by you: the API list alone does not establish subscription access.

Catalogues refresh at most once per day while the session is open. Partial refreshes retain the prior snapshot. After 72 hours, automatic quality downgrades stop; after seven days, switching stops. Closed sessions do not run a background monitoring service.

Your AA key is held in local companion memory or supplied via `APEX_AA_API_KEY`. Native login authorization uses Claude's opaque handle only for first-party model discovery. APEX does not export the login token. Native local store holds routing preferences, the dock display preference and normalized benchmark cache. Receipts are session-only, capped at 1,000 events; export before closing. No transcript, tool arguments, paths or private reasoning are kept in receipts. Your normal Claude provider still receives the normal conversation.

This public repository contains code and synthetic fixtures, not an AA dataset. Use a key and license appropriate to your use. A hosted/shared redistribution service needs its own authorization from AA.
