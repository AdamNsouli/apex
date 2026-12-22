# core — Index

Current status: APEX 1.0.0.
Code and assets are public; dataset and inference fixtures are synthetic.
See the root README and verification document for actual limits.

- [steps.mjs](./steps.mjs) — effort step by step: recover after errors, routine step-down when the cache is kept.
- [learning.mjs](./learning.mjs) — learning from bad answers: signals, strikes per task kind, tier raise and forgiveness.
- [report.mjs](./report.mjs) — the local request record and the weekly `/apex report` summary.
- [catalogue.mjs](./catalogue.mjs) — release source or supporting artifact.
- [overhead.mjs](./overhead.mjs) — turns the host's context breakdown into the fixed-load report and plain advice; report only.
- [router.mjs](./router.mjs) — release source or supporting artifact.
- [scoring.mjs](./scoring.mjs) — the tier policy: floor, wait limit and value (score minus cost over the worth of a point).
- [task-scores.mjs](./task-scores.mjs) — dated per-task benchmark snapshot (coding, agentic, reasoning, knowledge) from AA model pages; written by scripts/refresh-task-scores.mjs.
- [presentation.mjs](./presentation.mjs) — shared readiness, pending controls, main/agent scope and readable facts.
- [receipt.mjs](./receipt.mjs) — immutable evidence snapshots and historical receipt adapters.
- [aa-pages.mjs](./aa-pages.mjs) — reads scores, prices and speed from the public benchmark pages.
- [anthropic-guidance.mjs](./anthropic-guidance.mjs) — prompting notes per model.
- [context.mjs](./context.mjs) — when to offer compacting a long chat.
- [delegation.mjs](./delegation.mjs) — the guide and reminder on when to send a subagent.
- [demo.mjs](./demo.mjs) — labelled made-up data for `/apex demo`.
- [judge.mjs](./judge.mjs) — judges a subagent's task: kind, strength, light type.
- [limits.mjs](./limits.mjs) — plan limits and when to pick cheaper.
- [output.mjs](./output.mjs) — trims very long command output.
- [reader.mjs](./reader.mjs) — the small Haiku rating of a task.
