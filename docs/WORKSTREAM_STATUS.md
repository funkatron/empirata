# Empirata parallel workstream ledger

Updated 2026-12-15. This ledger tracks independent areas of work and their CI gates. **These are workstreams, not claims that separate autonomous subagents have been launched.** For day-to-day priorities see [ROADMAP.md](ROADMAP.md#current-status-2026-12-15).

Classic DOS computer play through v0.7.43 is the current engine; the product is v0.12.3, and nothing since v0.7.43 changed the computer player's decisions or the game rules. The Game menu does not offer Modern. The ruleset summary for carrier order `0xA` matches the v0.7.13 station probe.

| Stream | Scope | Status | Dependency / gate | Evidence |
|---|---|---|---|---|
| A — CI and reliability | Green verify, reproducible installs, replay/screenshot tooling | **Stable; verify each new PR independently** | Baseline for engine and eval PRs | `main` verify green; Node 24; **906** unit tests in 162 files, engine coverage 95.85% lines / 93.65% branches (2026-12-15); seven Chromium browser smokes gate every PR; WebKit smokes on `main`; replay and map-screenshot workflows |
| B — Reconnaissance AI | Frontier scouting, stale sightings, held-out policy comparison | **Active; opt-in evaluation available** | Smoke artifact and incomplete-shard diagnosis before any full rerun | #51 scout targeting; #50 stale sightings/idle transports; #52 evaluation runner; #60 opt-in smoke/full evaluation and incomplete-status reporting |
| C — Manual/DOS conformance | Unit/rules audit, detection/combat, 2.05C comparisons | **In progress** | Independent of AI tuning | `docs/MANUAL_CONFORMANCE_AUDIT.md`, `tests/manual-unit-roster.test.mjs` |
| D — Campaign outcomes | Baseline study + follow-on telemetry on holdout maps | **Baseline complete; tuning pending** | Do not mutate raw 42-campaign archive | #45 baseline + `STRATEGY_AND_TACTICS_PLAN.md`; `tests/ai-campaign.test.mjs`, `ai-vs-ai` |
| E — UI / graphics | Fit world, Game menu, rev 7 interface, accessibility | **Rev 7 shipped in v0.8.0**; Game menu tabs v0.10.0; new-game audit v0.11.2–v0.12.0. Accessibility known gaps in `docs/ACCESSIBILITY.md`. iPad manual checks pending (see ROADMAP) | terrain deploy verify remains optional | [`agents/p4-priority1-audit.md`](../agents/p4-priority1-audit.md); `tests/ui-gestures.test.mjs`; `tests/ui-camera.test.mjs`; `smoke/ui-load.mjs` |
| F — Gameplay defects | Lost ports, post-capture production, ownership memory | **Engine closed 2026-11-15** (optional UI inspector audit) | Strategy/port recovery remains separate from knowledge correctness | `tests/p0-capture-contamination.test.mjs`, adjudication + AI post-capture suites |
| G — Independent review | Adversarial testing and wargaming second pass | **Pending** | Manual audit + campaign evidence | `docs/ROADMAP.md` Priority 3A |
| H — Two-player matches | Live host, reconnect, seat links, email turn notices, invite sheet | **Shipped** v0.7.44–v0.7.50, v0.11.0 | Match server deployment per `DEPLOYMENT.md` | `agents/multiplayer-ooda-plan.md`; `smoke/live-local.mjs`; `tests/*match*` |
| I — Localization | ICU catalog, German preview | **German awaiting native review** (review sheet with Edward) | Review changes go into `src/i18n/de/` | `docs/LOCALIZATION.md`; `agents/localization-ooda-plan.md` |

## Coordination rules

1. Never have concurrent changes overwrite the same source file without refreshing its current SHA and reconciling the diff.
2. Treat each commit as a bounded change with a matching test; report the exact CI conclusion, not deployment success alone.
3. Distinguish test failure, historical-rule uncertainty, and strategy-performance failure.
4. Independent documentation and test-design work can proceed while implementation CI runs. Code changes that depend on a failing implementation should wait for the CI gate.
5. Update this ledger when a stream changes status, with commit and test evidence. Do not invent subagent identities or report parallel execution that did not occur.

## Next verification gates (2026-11-09)

- [ ] Inspect an explicitly dispatched **smoke** evaluation artifact, including completion metadata; PR validation alone does not demonstrate campaign completion.
- [ ] Diagnose incomplete campaign shards and plan resumable checkpoints before authorizing another full 72-campaign run. Treat time limits as censored, not draws.
- [x] #62 camera and screenshot-profile work merged. Desktop screenshot capture for #65 passed; iPad portrait/landscape visual approval remains separate.
- [x] #65 grassland/ocean atlas squash-merged as `8933f3b`; #69 evidence-only PR closed without merge. Do not equate merge with verified deployment.
- [ ] Verify deployment of the terrain milestone independently.
- [ ] Complete source-backed DOS visual comparisons, renderer inventory updates, and touch/stack interaction audit before further UI redesign.
