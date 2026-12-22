# tests — Index

Current status: APEX 1.0.0.
Code and assets are public; dataset and inference fixtures are synthetic.
See the root README and verification document for actual limits.

- [steps.test.mjs](./steps.test.mjs) — step hints from the previous step, per-message effort detection and one-notch moves.
- [learning.test.mjs](./learning.test.mjs) — complaint and retry detection, strikes, tier raise, forgiveness and malformed state.
- [report.test.mjs](./report.test.mjs) — weekly report maths: dated IDs, mismatches, 7-day window and 35-day pruning.
- [browser.cjs](./browser.cjs) — release source or supporting artifact.
- [failures.test.mjs](./failures.test.mjs) — which tool errors count as real failures and how failures raise the tier.
- [overhead.test.mjs](./overhead.test.mjs) — fixed-load maths, server grouping, advice thresholds and malformed input.
- [wiring.test.mjs](./wiring.test.mjs) — the settings-wiring check passes on the source and fails on deliberately broken copies.
- [companion.test.mjs](./companion.test.mjs) — release source or supporting artifact.
- [core.test.mjs](./core.test.mjs) — release source or supporting artifact.
- [presentation.test.mjs](./presentation.test.mjs) — dispatch consumption, frozen evidence and shared UI state contracts.
- [ultracode.test.mjs](./ultracode.test.mjs) — which prompts qualify for ultracode and the setting itself.
- [simple.test.mjs](./simple.test.mjs) — which prompts the classifier treats as simple.
- [unanchored.test.mjs](./unanchored.test.mjs) — routing across models from any starting pair, the cache payback sum, the stale-data floor and the replay on example prompts.
- [fixtures](./fixtures/_index.md) — example data for tests; made up, never real prompts.
- [policy.test.mjs](./policy.test.mjs) — tier policy, automatic effort mapping and the daily change record, on synthetic benchmark data.
- [value.test.mjs](./value.test.mjs) — how prompts are read (task kind, high stakes), the per-task snapshot, and value picks on data shaped like the real models.
- [specified.test.mjs](./specified.test.mjs) — specified implementation versus unresolved decisions, failure escalation and independent read-only worker budgets; synthetic handoffs only.
- [modes.test.mjs](./modes.test.mjs) — the six modes on synthetic data: each picks what its name says, critical floors hold, old names migrate, ultracode and subagent rules per mode.
- [anthropic-guidance.test.mjs](./anthropic-guidance.test.mjs) — prompting notes.
- [context.test.mjs](./context.test.mjs) — compacting offers.
- [current-models.test.mjs](./current-models.test.mjs) — public pages, newer models and shipped benchmarks.
- [delegation.test.mjs](./delegation.test.mjs) — when to send an agent.
- [judge.test.mjs](./judge.test.mjs) — kind, strength and light type of an agent's task.
- [limits.test.mjs](./limits.test.mjs) — plan limits.
- [look.test.mjs](./look.test.mjs) — the drawing kit, savings text and every page at any width.
- [output.test.mjs](./output.test.mjs) — output trimming.
- [reader.test.mjs](./reader.test.mjs) — the small rating.
