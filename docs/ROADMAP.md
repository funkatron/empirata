# Empirata development roadmap

## Primary AI direction (2026-11-12)

**Target:** Faithful Interstel DOS v2.05C computer behavior is the primary development track and intended default opponent. The original executable exposes two computer grades (internal `840=1` and `840=2`); do not assert their player-facing names without manual/UI confirmation. The modern executor stays in the repo for saves and fixtures that already use it. The Game menu does not offer it. No claim that modern is stronger is warranted.

**Architecture:** one authoritative game engine for legal actions, combat, production, fog, turn progression, and performance; separate computer decision policies. Preserve the merged mutable-turn, player-view indexing, rendering, autosave and benchmark optimizations. Do not duplicate game rules or expose hidden map knowledge to either policy. Keep modern AI code, regression tests, and research baselines in the repo; fix it only when shared changes cause regressions.

**Migration:** (1) reconcile recovered ALG claims with actual engine/tests, since the ruleset mapping table contains stale pre-implementation statuses; (2) add a game-level policy/difficulty setting and original grade parameters with save/replay coverage; (3) implement classic production and movement in bounded deterministic steps; (4) make Classic DOS the default once the minimum classic policy is usable and visibly distinguish incomplete features until then. Keep both factions symmetrical and verify CI/Copilot before merge. No merge or deployment without authorization.

## Current status (2026-12-24)

Use this section for **what to work on now**. Older dated sections below are historical context and detailed specifications.

**Product (v0.13.61):** New campaigns use **Classic DOS**, grade 1 or grade 2, on an **Organic** map. The Game menu does not offer Modern or the Ellipse generator. Rules-lab saves without `aiPolicy` keep modern for fixture compatibility, and a campaign save that already uses it keeps that executor. A saved Ellipse game still loads.

### Shipped since v0.12.3 (2026-12-15)

Unlike the period before it, this one changed both the classic computer and the rules for orders. The README "Version" sections hold the detail.

- **Classic computer, traced against the DOS program:** transports carry armies again (0.12.25); path planning uses the original passability tables (0.12.26); city production follows the `0x3490` tree (0.12.27); the per-turn reset of force heading for a city, and fighters turning home on low fuel (0.12.29); single steps use the original move test (0.12.30).
- **Orders as in the manual:** Escort is for ships only and follows behind (0.13.8, 0.13.10); Go Home for ships and fighters (0.13.9); carrier patrols (0.13.11); flight paths, also drawn on the map (0.13.12, 0.13.13); Go Random (0.13.14).
- **Maps:** a Tiny density, then map sizes Normal, Medium, Small and Tiny, and a round limit as lab settings (0.12.19, 0.12.28); fairer Tiny starts and new dice on New game (0.12.23); no cities beside lakes (0.13.17); one sea on Organic maps (0.13.18); the Ellipse generator retired from play (0.13.19); homes chosen so each has a neutral city on its land (0.13.20).
- **Watching and playing:** computer turns run in slices and faster with large armies (0.12.4–0.12.8); match statistics with per-round charts, also at the end of your own games (0.12.9, 0.12.10, 0.12.16); routes and three-round trails while watching (0.12.31–0.12.33; since 0.13.45 only the selected unit leaves a trail); route lines drawn by the rules that move the unit (0.13.2–0.13.4).
- **Sound:** effects, then recordings set to a common loudness, in live matches and in Safari (0.12.11–0.12.15, 0.12.24).
- **Interface and site:** a centred map with a chart frame (0.12.18); one finger drags the map (0.12.20); no text under 12 px (0.13.5, 0.13.6); tapping, Next and the N key open Selection (0.13.15, 0.13.16); the site published as a folder with fingerprinted addresses (0.12.13, 0.12.17); a webpage at the site root with the game at `/play/` (0.13.0, 0.13.1).
- **Checks:** 1018 engine and UI unit tests in 175 files, engine coverage 97.10% lines and 94.58% branches (2026-12-24). Every pull request runs lint, the unit tests with the coverage gate, the bundle smokes and ten Chromium browser smokes; WebKit smokes run on `main` and do not block deploy. The `verify` job's limit is 12 minutes: the unit tests take about six of them.

### Shipped from v0.7.43 to v0.12.3 (2026-11-29 to 2026-12-15)

No change to the computer player's decisions or to the game rules shipped between v0.7.43 and v0.12.3. Engine changes were limited to report codes, unit names in reports, undo bookkeeping, attack odds and saved games; the rest went to the interface, two-player matches and localization. The README "Version" sections hold the detail.

- **Two-player matches:** a live match ends the turn in place, reconnects and recovers after disconnects (0.7.44–0.7.46); diagnostics (0.7.47); local play on a match server and leaving a match (0.7.49); seat links and turn notices by email through Resend (0.7.50); mail forwarding for the domain (0.8.1); Undo end turn in live matches (0.7.78, 0.8.8); the invite sheet for the other player (0.11.0); the match's own seed and map fields (0.11.1, 0.11.3).
- **Rev 7 interface:** built step by step in 0.7.51–0.7.84 and shipped as **v0.8.0** (see the rev 7 paragraph below). Follow-ups: saved-game rename and copy (0.8.3), attack odds that count seen damage (0.8.4), escort and patrol pickers (0.8.6, 0.8.7), new portraits (0.7.65, 0.8.9), smooth coastlines (0.8.10).
- **Accessibility:** names and landmarks, focus ring, contrast and menu targets, keyboard map cursor (0.7.79–0.7.82). Known gaps are in [ACCESSIBILITY.md](ACCESSIBILITY.md#known-gaps).
- **Localization:** reports carry message codes (0.8.11, 0.8.12); all interface text in an ICU catalog (0.8.13, 0.8.14); German as a preview (0.9.0). See [LOCALIZATION.md](LOCALIZATION.md).
- **Game menu and new games:** tabs (0.10.0, 0.10.1); computer vs computer from Play, random seeds that stay random, one Watch computers entry, and the first visit opening on Play (0.11.2–0.12.0).
- **Fixes:** no sliver of a hidden third line under the status line (0.12.1); the stack picker lists cargo under its ship and shows damage (0.12.2); the busy spinner keeps turning with Reduce Motion (0.12.3).
- **Checks (2026-12-15):** 906 engine and UI unit tests in 162 files, engine coverage 95.85% lines and 93.65% branches. The figures for today are in the section above.

### Open, in suggested order

Each item needs its own OODA plan under `agents/` before code changes.

1. **Classic DOS parity: evidence-only items.** The checklist in [agents/classic-parity-chatgpt-pack.md](../agents/classic-parity-chatgpt-pack.md) was reconciled on 2026-12-15: every code item is covered by a named test. What remains needs DOSBox or binary evidence from the local trace workflow ([§5a](../agents/classic-parity-chatgpt-pack.md#5a-still-open-needs-evidence-not-code)): the startup seed schedule, a logged live fight, the damage table, the city-assault grade factor, and production phase timing.
2. **Manual findings.** Every rule finding in [manual/findings.md](manual/findings.md) (MF-01 to MF-16) is closed or done. Still open there: campaign evaluation with original-like city density and unusual maps, fuel-safe fighter strategy and convoy scheduling, and the manual pages not yet read as images. The interface gaps of the 2026-12-27 manual pass are built in v0.13.34 to v0.13.41. Its two map rules (pp. 58, 63), no city alone on a bigger island and no land with cities but no port, are kept on standard-size maps since v0.13.43 and on every size since v0.13.44 ([agents/required-map-rules-ooda-plan.md](../agents/required-map-rules-ooda-plan.md)).
3. **Independent second pass** ([Priority 3A](#mandatory-independent-second-pass--testing-and-wargaming-review); workstream G): an adversarial testing review and a wargaming review of the validated rules. Not started.
4. **Large-army observer performance:** bookkeeping cut in v0.12.4, rounds run in slices in v0.12.5, classic path searches shared in v0.12.6, a human game's computer turn sliced in v0.12.7, standing orders stopped copying the game for each step in v0.13.24, sight refreshed only where it changed in v0.13.25, views and path searches made cheaper in v0.13.26 (`agents/large-army-performance-ooda-plan.md`). Still open in [Observer performance with large armies](#observer-performance-with-large-armies-2026-10-30): confirm on iPad. After v0.13.26 no single cost stands out; the largest is army activation taking a full view after each order change, and cutting that touches classic decision code.
5. **Computer vs computer match statistics** ([Priority 2](#priority-2--computer-versus-computer-observability)): done. 0.12.9 added the nine per-side counters (Overview panel and game-over dialog); 0.12.10 added the map seed and per-round charts of cities held and units alive; 0.12.16 shows the same summary in the game-over dialog of games with a human.
6. **Accessibility gaps:** no light theme, and map contents reach screen readers only through the cursor readout. Text under 12 px was raised in v0.13.5 (`agents/text-size-ooda-2026-12-20.md`).
7. **Ellipse generator: finished** ([agents/retire-ellipse-ooda-plan.md](../agents/retire-ellipse-ooda-plan.md), Follow-ups): ten unit test files, the smokes and `scripts/bench-rounds.mjs` moved to Organic on 2026-12-24, and the four seed-pinned classic unit tests golden parity and the engine default on 2026-12-25. The generator stays in the engine for saved games, old recipes, the retirement tests and the archived research baselines (campaign study, held-out evaluation), which stay on Ellipse (Edward, 2026-12-24).
8. **A neutral city on each home's land** (Edward, 2026-12-24; [agents/home-land-city-ooda-plan.md](../agents/home-land-city-ooda-plan.md)): v0.13.20 chooses homes that each have a neutral city on their land, where a pair of cities allows it (lone-home maps at the standard size, sparse, of 60 seeds: Continents 14 to 2, Islands 40 to 0, Archipelago 52 to 7; homes chosen for company are at least 24 squares apart). v0.13.21 moves a neutral city onto a lone home's land where no pair had company (lone-home maps now 0, 0 and 2; the two are homes on islands of one to three squares). v0.13.22 settles every standard-size map (Edward, 2026-12-25): homes at least 24 squares apart, each with company, over 300 seeds of each layout. v0.13.23 gives the smaller sizes a minimum too, evenness first ([agents/home-distance-by-size-ooda-plan.md](../agents/home-distance-by-size-ooda-plan.md)). Still open: a few Medium, Small and Tiny sparse Archipelago maps keep a lone home.
9. **German review:** the German catalog is a draft awaiting a native speaker. A review sheet (one row per string) is with Edward; fold its changes back into `src/i18n/de/`.

### Manual checks for Edward

- iPad Safari: the [accessibility manual check](ACCESSIBILITY.md#manual-check-on-ipad-for-edward), the first visit in a private window, **Share…** in the invite sheet, and the iPad layout.
- The opt-in observer smoke on iPad (`npm run test:observer`), for item 4 above.

## Status snapshot (2026-11-29)

Kept for the classic computer player history and standing notes; the section above supersedes its product line.

**Live queue:** [Q31 multi-track handoff](../agents/q31-multi-track-handoff-2026-11-21.md) and [classic migration slices](../agents/classic-migration-slices.md). Do not reopen finished Q31 tracks:

- **B (production):** ship-mix **#104** and own-unit inventory **#184** are on `main`.
- **C (map / CI / docs):** coastline **#76** and **#95**, Actions Node 24 **#96**, and the performance baseline **#94** are on `main`. The workstream ledger date is refreshed in this documentation slice.

**Done through v0.7.43:** escort station including the carrier `n=10` probe at `0x1D39F` (v0.7.13), the `0xDF58` crush-order trace, the DOSBox `0x4C52` byte run, and lab order paths. Closed findings: the 10-slot fighter list has no gameplay writer and stays empty; the `0x4C52` run did not activate a campaign save; v0.7.27 drops a boarding wait when a transport is on the army's square; v0.7.28 probes uncharted water before ship contact; v0.7.29 ranks a sealift by sea path length; v0.7.30 activates an embarked army on that chain; v0.7.31 checks grade 2 neighbor masks before that probe; v0.7.32 captures a city when combat efficiency is at least `rand % 100`; v0.7.33 removes a fighter that moves or stays on a city it does not own; v0.7.34 does the same when that fighter launches from a carrier; v0.7.35 charges classic unused fighter moves when the unit activation ends; v0.7.36 stops a human classic overload walk on a city once capacity is full; v0.7.37 keeps the higher DOS slot when a ship is overloaded; v0.7.38 repeats a classic computer step while that unit still has move points. The order tick still runs once per activation. v0.7.39 activates a classic computer unit once more when that activation stayed and move points remain. v0.7.40 calls the order tick again after each successful step while move points remain. v0.7.41 starts every classic movement scan at a random slot below the unit high-water mark. v0.7.42 repairs a ship that ends the movement phase on an owned coastal city with move points left. `0x1DF56` does not change a ship step. The type-6 fuel stay is the class-6 skip in ALG-010, not an extra burn.

**UI:** Order paths in the lab are v0.7.25. The destinations control in computer vs computer stays in the spectator card.

**Engine queue (historical):** The [review-driven execution queue](#review-driven-execution-queue-2026-11-09) **P0**–**P4** is **closed**. Playwright capture stays opt-in.

**Evaluation discipline:** The frozen [42-campaign baseline](evaluation/strategy-baseline/BASELINE_INTERPRETATION.md) and [held-out manifest audit](../agents/evaluation/held-out-manifest-audit.json) are screening tools, not optimization targets. Long campaigns stay opt-in (`npm run evaluate:ai`, held-out workflow).

**Tooling:** Node **24**, `npm ci` + `npm run build` before tests; CI generates `dist/` and root `index.html` — **not** committed (enforced in `.gitignore`). Cloud Agent install/start scripts live in `.cursor/`.

**UI (Priority 1):** Game menu, map toolbar, fit-world, and pinch-zoom are in source. iPad pan, pinch, and menu gestures were checked in use on 2026-11-29 and work. Finish the rest of the Priority 1 checklist only where a behavior still fails.

**UI (rev 7, December 2026):** The rev 7 interface, built from the frozen design in [docs/design/rev7](design/rev7/README.md) by the step plan in [agents/rev7-ui-ooda-plan.md](../agents/rev7-ui-ooda-plan.md), shipped in **v0.8.0**: map-first shell, floating and docked panels, Selection, Reports, Help, targeting previews, Undo rules with a 3-second Undo end turn, and an accessibility pass to WCAG 2.2 AA (see [ACCESSIBILITY.md](ACCESSIBILITY.md) for checks and known gaps).

**Art backlog (separate from rev 7 steps):** painted terrain. Bright grass, decorative woods, a smooth coastline and a clearer grid replace the pixel-art land and sea. Edward approved the plan on 2027-01-01: [agents/painted-terrain-ooda-plan.md](../agents/painted-terrain-ooda-plan.md), with the approved look in [docs/design/terrain](design/terrain/README.md). Modern unit, city and port symbols, realistic from 96 points per square: approved on 2027-01-02, [agents/unit-symbols-ooda-plan.md](../agents/unit-symbols-ooda-plan.md), with the approved look in [docs/design/units](design/units/README.md). Done earlier: the coastline redesign (v0.8.10) and the combined-arms army portrait (v0.8.9).

**Docs debt:** `ENGINE_STATUS.md` is a milestone archive with a stale banner — prefer this roadmap and [WORKSTREAM_STATUS.md](WORKSTREAM_STATUS.md), and use [ENGINE_STATUS.md](ENGINE_STATUS.md) only for deep history.

This is the working roadmap for the browser-based Empire rules laboratory. Items are proposals until marked implemented and verified. Historical rule fidelity, reproducibility, and accessibility remain core constraints.

Strategic priorities: [capture and sustain cities](AI_CAPTURE_STRATEGY.md).

## Verified integration baseline (2026-11-12)

PRs [#88](https://github.com/meadestreet/empirata/pull/88) and [#89](https://github.com/meadestreet/empirata/pull/89) passed seeded engine and real WebKit captured-city inspector checks for both factions and human production. The original reported stall was **not reproduced**; historical DOS scheduling parity remains unverified. [#90](https://github.com/meadestreet/empirata/pull/90) corrected embarked-unit error guidance without movement changes, and [#91](https://github.com/meadestreet/empirata/pull/91) improved selected CvC inspector visibility.

Merged [#92](https://github.com/meadestreet/empirata/pull/92) introduced shared mutable AI-turn state, reusable faction-limited PlayerView/indexes, phased observer playback, cached/coalesced map painting, and compact latest-wins autosaving. The planned P1 extraction **must preserve** these contracts. See [performance-aware AI integration baseline](PERFORMANCE_AI_INTEGRATION.md) for evidence, next PR sequence, and PR cleanup policy. The older 2026-11-09 queue below is retained as historical context; its pending P0 browser-verification and P2 error-guidance notes are superseded by this update.

## Strategy/tactics baseline and plan (2026-10-31)

The [42-campaign study](evaluation/strategy-baseline/BASELINE_INTERPRETATION.md) records 8,150 rounds across matched sparse/dense worlds, swapped factions and a nearby-rival cohort. All saves and unit-accounting checks validate; time-limited games remain censored. The [overall strategy and tactics plan](STRATEGY_AND_TACTICS_PLAN.md) uses that evidence to prioritize faction-neutral control, failure diagnosis, access-aware allocation, concentrated hostile operations and sustained capture.

PR #43's default harbor setup and PR #44's shared controller are separate foundations. The generated baseline is unaffected by #43; #44 has limited early decision-preservation checks, not a demonstrated campaign-strength improvement. No strategic tuning is implemented by the study. Preserve the raw baseline and evaluate later policies on fixed horizons and holdout maps.


Detailed execution design: [Technical implementation plan](TECHNICAL_IMPLEMENTATION_PLAN.md).

## Manual research follow-up (2026-10-30)

The [expanded manual reference](manual/README.md) records selected scan checks,
strategy guidance and twelve implementation findings. Prioritize city/submarine
and observer-specific detection, combat factor verification, sentry activation,
and fighter order constraints before evaluating additional fleet/air composition.
The manual's major-invasion advice supports distant convoy rendezvous and repeat
reinforcement, while neutral expansion must continue during war. Add evaluation
maps near the documented 60–70-city density and validator constraints alongside
unusual stress maps. Remaining visual checks and independent review stay open.

## Review-driven execution queue (2026-11-09)

Source: external Codex project-review handoff (2026-11-09). These are **review findings and hypotheses**, not newly verified engine defects or claims of DOS parity. Existing sections below remain authoritative for detailed gameplay symptoms. Execute one bounded change per PR; do not tune strategy until the two P0 investigations are resolved or explicitly reclassified with evidence.

### P0: Correct evaluation-contaminating gameplay behavior

**Status (2026-11-15): closed in engine with focused regression tests.** Remaining human UX check is optional (see P4).

**Engine evidence:** `tests/adjudication.test.mjs` (A-015/A-016 and production-leak fixture), `tests/ai-post-capture-production.test.mjs`, and `tests/p0-capture-contamination.test.mjs` (neutral-observer/Green knowledge, off-sight production leak, human explicit-assignment path). Capture now corrects **every** faction's remembered `previousOwner` on that city (including Green lab knowledge not listed in `players`), not only the defender.

**Findings**
1. **Lost-port ownership memory** — fixed stale friendly/enemy ownership for any faction that remembered the pre-capture owner; save/reload covered. Old campaign saves before the fix are not repaired (explicitly out of scope). Long-term port-recovery **strategy** remains open elsewhere.
2. **Production after capture** — not an engine stall: captured factories reset to unassigned by design; **human** players must choose production in the inspector; **AI** assigns army production after movement (post-capture pass uses live `g.cities`). Browser inspector validation for the human path remains optional.

### P1: Reduce `src/engine/game.ts` coupling without behavior changes

3. **Closed (2026-11-15):** `planAi*` and private planning helpers live in `src/engine/ai/modern-planners.ts` (`PlayerView`-typed); re-exported from `src/engine/index.ts` and `game.ts` for existing tests. Planners score only faction-available `PlayerView` intelligence and return intentions; `playAiOpponent` still applies legal actions in `game.ts`.
4. **Closed (2026-11-15):** `playAiOpponent` lives in `src/engine/ai/modern-executor.ts` via `createModernAiExecutor()`; `game.ts` injects authoritative ops (`moveUnit`, `routeStep`, `log`, etc.) so planners stay knowledge-only and the engine applies legal actions.

### P2: Remove misleading behavior and clarify model ownership

5. **Closed (2026-11-16):** Embarked units already directed to `disembarkArmy` / `launchFighter` (`tests/embarked-move-guidance.test.mjs`). Friendly same-square stacking without a city now throws an explicit `Error` (not `RuleNotImplemented('CARGO')`); regression in `tests/p2-cargo-rule-surface.test.mjs`.
6. **Closed (2026-11-16):** [`MODERN_AI_UNIT_FIELDS.md`](MODERN_AI_UNIT_FIELDS.md) documents save validation and semantics; types cross-link. No `AiUnitState` map.

### P3: Documentation accuracy

7. **Closed (2026-11-16):** [TEST_STRATEGY.md](TEST_STRATEGY.md) matches Node 24, **483**-test CI, and verify workflow; [ENGINE_STATUS.md](ENGINE_STATUS.md) alignment snapshot at v0.5.3; [DOS_ALGORITHM_RULESET.md](DOS_ALGORITHM_RULESET.md) §2 classic AI rows reconciled.

### P4: Remaining UI confidence

8. **Closed (2026-11-16):** Audit [`agents/p4-priority1-audit.md`](../agents/p4-priority1-audit.md); G2/G5/G1 shipped; fit/menu pass browser screenshots.
9. **Closed (policy):** Default verify includes `smoke/ui-load.mjs`; Playwright remains opt-in (G6 / 9A). No default Playwright until budget proves acceptable.
10. **Closed (2026-12-11, 0.7.75): Favicon.** `public/index.html` links a 64 px PNG as a data URL (a small map with the gold target marker), so no page load requests `/favicon.ico` and the single-file build needs no extra file. `smoke/capture-production.mjs` passes under Chromium.
11. **Closed (2026-12-11): WebKit in testing — decided, middle option.** Edward plays on iPad Safari, so WebKit is not dropped, but it no longer gates anything:
    - **Chromium gates pull requests and `main`.** `browser-smoke` in `verify.yml` runs `smoke/observer.mjs`, `smoke/live-local.mjs` and `smoke/layout.mjs` on Chromium for every PR and push. `deploy` needs it. The cloud agent sessions have the same engine, so a failure can be reproduced before merge.
    - **WebKit runs on `main` only and does not block `deploy`.** `webkit-smoke` runs `smoke/layout.mjs` (layout and load at 8 widths) on WebKit.
    - `smoke/browser.mjs` picks the engine: `EMPIRATA_SMOKE_ENGINE=chromium|webkit` overrides a smoke's default; `smoke/layout.mjs` keeps `EMPIRATA_LAYOUT_ENGINES`.
    - Unchanged: the opt-in WebKit workflows (`capture-production-browser.yml`, `map-screenshots.yml`, `map-paint-timing.yml`).
    - Still needed: the manual iPad Safari check of 0.7.60 onward.

### Fast tactical verification policy

- Prefer deterministic **small seeded fixtures with only the required units, cities, known terrain, and faction knowledge**. Assert decisions or state transitions over 1–5 rounds where feasible; use short 10–30-round scenarios only when the behavior requires them.
- Repeat asymmetric cases with factions swapped; preserve fog-of-war and legal-action boundaries. Record the seed, starting state, expected decision, and reason for failure.
- Build on existing `makeAiInvasionLab()` and `advanceLabRound()` infrastructure rather than inventing a parallel simulator. Priority follow-ons after P0: idle transport reassignment, destroyer investigation of stale sightings, and coordinated landing with a small pre-seeded force.
- Long held-out campaigns remain **manual/opt-in milestone checks**, never the routine PR feedback loop. Do not modify the frozen 42-campaign baseline. A single passing scenario is a regression check, not proof of overall AI strength.
- For engine changes: Node 24, `npm run build`, `npm test`, GitHub CI and Copilot/Cursor review checks before merge. UI changes also require relevant browser evidence. Do not commit generated `dist/` or root standalone `index.html` as source patches (enforced in `.gitignore`). Keep `AGENTS.md` and `agents/` guidance authoritative.

## Gameplay issue — Lost ports and stale ownership (2026-10-27)

Round 753/758 screenshots show Blue with 186–189 units and three cities, with remembered friendly city markers where Red shows ownership. Capture notifications must update the former owner's ownership memory without revealing subsequent enemy production or movements. Add lost-port recovery objectives using known reachable targets, and bound reserve production even when no transport exists. Test landlocked starts and loss of the last port; do not assume a fleet can always be rebuilt. Use the supplied save as diagnostic evidence; validate fixes in newly constructed games. Existing-save repair and backward compatibility are explicitly out of scope.

## Gameplay issue — Production after city capture (2026-10-27)

**User observation (2026-10-27):** Captured cities appeared not to start producing units. Existing A-016 tests show that manually assigned production on a captured city completes a unit. `playAiOpponent` also includes a post-capture production assignment pass; PR #88 adds a faction-swapped fixture for AI assignment and actual completion. The original observed visual symptom has not been reproduced, and inspector/browser validation remains open.

- Reproduce captures by both factions, including computer-versus-computer play. Trace ownership, production selection, progress, and first-unit completion across subsequent turns.
- Check whether the AI assigns production on its next eligible turn, and whether human players receive a clear production-selection prompt or indication.
- Verify capture-related production resets and any delay against the original rules; distinguish deliberate timing from a stalled city.
- Add regression tests for production assignment and eventual unit completion, plus save/reload continuity. Confirm the inspector displays the actual state.

Prioritize this investigation alongside reconnaissance: expansion must result in usable production capacity.

## Campaign evaluation follow-up (2026-10-30)

Twelve 100-round clean campaigns across three layouts, two seeds and swapped
starts establish a post-PR-17 baseline. Eight gained one city; four gained none.
See [results and measurement limits](evaluation/2026-10-30-campaign-outcomes.md).
Next: trace discovery-to-capture delay, land access, port access and landed-unit
objectives in ordinary campaigns before tuning invasion size or adding fighters.
Long-distance transport rendezvous remains open.

## Immediate priority — General gameplay reconnaissance (2026-10-27)

Scenario success is regression evidence, not evidence of a generally effective strategy.
Withdraw the proposed transport-plus-eight-armies prerequisite for naval scouts.

1. Enable ground reconnaissance from the opening turn, independent of fleet or reserve size.
2. Select production from faction-known geography and objectives: reachable land expansion, unexplored navigable coastline, and useful overseas troop movement. Compare early naval scouts with transport exploration; do not prescribe either universally.
3. Preserve useful production progress and avoid fleet-wide unit-count thresholds as substitutes for local needs. Reserve troops for logistics without preventing early exploration.
4. Evaluate multiple map layouts and seeds: inland starts, open coast, isolated islands, blocked harbors, and nearby enemies. Record discoveries, captures, losses, idle rounds, and computation cost. Include save/replay and hidden-world equivalence checks.

Implement incrementally; keep existing invasion fixtures as regressions. Do not claim general improvement from a single fixture or silently tune test expectations to new behavior.

## Priority 1 — Map navigation and semantic UI architecture (2026-10-26)

### 1. Touch zoom, pan, and fit-entire-world

**Problem:** The map currently has +/- zoom buttons and single-pointer panning, with a fixed minimum tile size. A player on an iPad cannot zoom out far enough to see the entire 100 × 60 world. Touch gestures should behave as users expect.

**Required behavior**

- Two-finger **pinch inward zooms out** and **spread outward zooms in**, following conventional iPad map gestures. Single-finger drag pans; a tap selects. A two-finger gesture must never accidentally select, move, or attack.
- Pinch zoom remains anchored on the midpoint of the fingers: the world point beneath the midpoint stays in place as scale changes. Pan with two fingers during the same gesture.
- Support continuous zoom to **Fit entire map** even when individual tiles become tiny. Compute the minimum tile scale from the available map viewport and world dimensions, not a hard-coded 11px floor. No arbitrary zoom ceiling preventing the whole world from fitting.
- Add a map-local **Fit world** control beside zoom in/out and recenter. The existing +/- buttons and keyboard alternatives remain for discoverability and accessibility.
- At overview scales, simplify gridlines, labels, and unit glyphs as needed; retain recognizable land, sea, fog and city/unit markers where feasible. Do not make microscopic tiles individually tappable as if they were usable targets; offer zoom-to-selection or tap-to-zoom behavior.
- Zoom and pan should work in both iPad portrait and landscape, and after resize/orientation changes. Recalculate fit scale on viewport change while avoiding disorienting jumps at ordinary zoom.
- Touch interaction should not scroll the page while manipulating the map, but ordinary page scrolling outside the canvas must continue.
- Preserve viewport center across zoom and support a clear path from whole-world overview back to the currently selected unit/city.
- Prefer non-blocking gestures, avoid accidental clicks after touch end, and respect reduced-motion settings if animation is introduced.

**Acceptance tests**

1. Simulated two-pointer movement changes zoom in the correct direction and preserves the world point beneath the gesture center.
2. Dragging one or both pointers pans without generating an order or a map click; a true tap still selects.
3. Fit world shows all 100 × 60 cells without cropping at representative iPad portrait and landscape sizes and a narrow phone-sized viewport.
4. Map zoom is reversible, does not yield NaN/negative scales, and stays within computed bounds after resize.
5. Existing +/- buttons, pointer controls and keyboard input continue working.

### 2. Semantic hierarchy and control locality

**Principle:** The scope of a control should match its location in the interface. Global controls belong in global navigation; map controls belong on/near the map; selected-object controls belong by the selection; reports belong by the activity they describe. The visual hierarchy should communicate the effect and risk of an action.

**Proposed structure**

| Scope | Placement | Examples |
| --- | --- | --- |
| Whole game / persistent state | **Top-level Game menu** in the header | New game, choose scenario, restart, load/import, save/export, preferences, quit/return if applicable |
| Simulation session | Header near round indicator or a dedicated **Simulation** menu | Next round, play/pause, speed, batch advance, spectator mode; only show relevant actions in AI-vs-AI |
| Map viewport | Compact toolbar physically attached to the map | Pinch hint, +/−, Fit world, recenter/focus, optional layer/legend toggles |
| Selected city/unit | Selection inspector in sidebar (or contextual panel where practical) | Movement, orders, production, cargo, details, legal actions |
| Game state / feedback | Sidebar adjacent to map | Current player, cities, units, visible threats, event log, turn report, alerts |
| Help | Local help icons by each section heading; global Help menu for reference | Tooltips, gesture guidance, keyboard shortcuts, rules reference |

**Specific migration:** Move **Start Close Quarters**, **Original test map**, **AI Invasion**, **Computer vs computer**, **New skirmish**, and save/import/export controls out of the map-adjacent sidebar into the top-level **Game** menu (with clear confirmation before destructive reset). The sidebar should instead prioritize **selection controls and a readable event/turn log**, with game status visible without scrolling when practical. Keep viewport controls in the map toolbar.

**Behavior and usability**

- Use explicit labels for actions whose scope is ambiguous; icon-only buttons only where conventions are clear and accessible names/tooltips exist.
- Make the global Game menu easy to find and operate by touch, keyboard and assistive technology. Correct focus management, Escape-to-close, click-outside-to-dismiss and meaningful accessible roles.
- Preserve a persistent, obvious way to advance turns; avoid hiding the primary action in a deep menu.
- Group related settings by *what they affect*, not merely by implementation module. Avoid repeating the same action in unrelated panels.
- Use progressive disclosure for rarely used/debug-only tools. Prefer concise section titles and help icons beside headings over long explanatory paragraphs and help icons at the bottom.
- Separate **game-changing operations** (new scenario, import, reset) from **observation-only operations** (spectator viewpoint, map zoom) visually and semantically.
- In portrait, keep the map primary and make inspector/log easy to reach without losing map context. In landscape, use the side panel for controls and reports rather than setup commands.
- Avoid floating inspectors or palettes obscuring active map regions; ensure touch targets remain accessible without consuming excessive screen space.
- Preserve existing controls, saved games and scenario workflows through the migration; update documentation and onboarding text.

**Acceptance tests**

1. Every global state-changing action is reachable from the Game menu and absent from the ordinary selection/log sidebar.
2. Zoom, Fit world and focus remain map-local; selected-unit actions are only shown in selection context.
3. AI playback and viewpoint controls appear only when relevant; changing the view never changes game state.
4. Keyboard navigation, screen-reader labeling, touch, and iPad portrait/landscape layouts pass a usability audit.
5. The sidebar remains useful when nothing is selected: status plus recent events/turn report, not a large scenario setup panel.
6. Regression tests cover new-game confirmation, import/export, simulation playback, selection, and no accidental orders during gestures.

**Implementation sequence**

1. Capture full-page iPad portrait and landscape screenshots; inventory controls and classify each by scope and risk.
2. Implement gesture-safe camera math and Fit world, with pure testable camera helpers before wiring pointer events.
3. Add top-level Game menu; migrate scenario and save controls without removing working behaviors.
4. Rework sidebar for selected-object actions, status and event log; reduce text clutter and place local help beside section headings.
5. Audit responsive layout, touch targets, focus/keyboard/screen-reader access, and screenshots. Fix any regressions.
6. Run engine and UI smoke tests; confirm successful standalone bundle and GitHub Pages deployment.

## AI role allocation and neutral expansion (2026-10-30)

Mobile scouting must exclude reserved city defenders and remain available with a
small fleet. Destroyers with exhausted reconnaissance should escort a loaded
transport or hold and reassess, instead of moving without a useful goal.
See [unit roles and proposed patrol assignments](ai-unit-roles.md). Follow up with
escort distribution, corridor coverage and role-transition diagnostics. Other
naval and air roles remain proposals pending rules and campaign verification.

2026-10-31 follow-up: [additional unit roles](AI_ADDITIONAL_UNIT_ROLES.md) records
escort replacement, fresh-transport interception and coastal perimeter duty for
naval combat ships. Perimeters favor charted friendly landmasses without known
hostiles ashore; unseen interiors remain reconnaissance gaps. New submarine and
heavy-ship production, coordinated bombardment and shared hunter/escort allocation
remain planned work.

## Observer performance with large armies (2026-10-30)

**Implemented follow-up (2026-10-31):** observer batches refresh the map and save
once after the selected round count completes. Progress still updates between
rounds; Pause refreshes and saves the completed partial batch. Six coordinator
checks cover counts 1/10/50/100, cancellation and repeated playback. Browser smoke
checks now assert one map redraw per batch and observe live progress for Pause.
No measured overall speed improvement is claimed.

**Implemented follow-up (2026-11-13):** CvC “show map beneath fog” no longer rebuilds
the full-map atlas on every observer refresh. True geography is cached
(`tilesRevision` + `tileSize`); fog is always a live viewport overlay. Knowledge
mode (reveal off) still invalidates stamps when exploration changes. Unit tests
cover cache-key stability; browser paint timing stays on GitHub Actions.

**Observed:** AI turns become noticeably slower as unit counts grow. Investigate
whether suppressing intermediate round movement/map redraws speeds up observer
mode. This is a performance hypothesis, not a measured diagnosis.

- Profile AI decisions, pathfinding, state cloning, view construction and map/UI
  rendering separately at representative small and large unit counts.
- Compare current playback with rendering only the final state of a 10/50/100-round
  step, plus an optional reduced redraw cadence for continuous playback. Check
  whether the present implementation animates moves or merely redraws round ends;
  avoid removing rendering work that does not actually occur.
- Preserve the same rounds, RNG draws, decisions and final save under every
  display policy. Keep progress/spinner updates, cancellation between rounds,
  accessible status and responsive input even when the map is not redrawn.
- Measure wall time, time spent computing/rendering, pause latency and memory on
  iPad portrait/landscape. Include prolonged high-unit campaigns; do not infer
  benefits from the initial small-force scenario alone.
- If computation dominates, separately investigate bounded/reused navigation,
  repeated scans and cloning rather than claiming display suppression solves it.

**Verification checklist**

- [x] Profile representative large-unit observer sessions (2026-12-15, `agents/large-army-performance-ooda-plan.md`).
- [x] Compare current redraws with batch-end/reduced redraw modes (batch refresh after N rounds; see 2026-10-31 follow-up).
- [x] Confirm identical deterministic outcomes and save/resume behavior (coordinator tests + observer smoke).
- [ ] Confirm responsive progress and pause on iPad (opt-in `npm run test:observer`).
- [x] Document measured benefit and remaining computation costs: computation dominates, drawing and saving take 1–2 ms; v0.12.4 cut bookkeeping by 22–27% (`agents/large-army-performance-ooda-plan.md`).

## Strategic/tactical AI program: faction neutrality and campaign evaluation (2026-10-31)

**Architectural rule:** one strategy implementation for every computer-controlled
faction. Ownership, private intelligence, current turn and legal actions must be
supplied by the active faction, not encoded as Red/Blue special cases. Keep
human-vs-computer and computer-vs-computer on the same AI path; allow faction
differences only from actual game state, map position and seeded randomness.

**Integrated work sequence**

1. Replace the Red-only core strategy and Blue faction-swapping adapter with
   a single faction-parameterized planner. Audit production, reconnaissance,
   land/sea/air movement, logistics, combat, capture and victory handling for
   remaining faction assumptions, including helpers outside the turn driver.
2. Test **equivariance under faction relabeling**: swap players, unit/city
   ownership and private knowledge in the fixture; the planned actions and
   resulting state must swap correspondingly. Preserve strict fog-of-war
   isolation, legal moves, replay determinism and save/resume.
3. Evaluate the clean opening on matched seeds, alternative layouts, mirrored
   starting positions and swapped starting sides. Measure win/loss/draw or
   unfinished results, first reconnaissance, unit production, transport loads,
   landings, captures, losses, stalls and turn/compute budgets. Repeated runs
   of a fixed seed are reproducibility tests, **not independent trials**.
4. Use observed bottlenecks to prioritize coordinated landings, defense,
   target selection, navy/air roles and attrition recovery. Measure the effects
   across diverse maps rather than optimizing one laboratory encounter.

**Completion checks**

- [ ] One shared AI strategy path, with no Red/Blue hardcoded assumptions in
  decision helpers; side-specific public wrappers may remain for compatibility.
- [ ] Side-swap property tests and knowledge-isolation regressions pass.
- [ ] Multi-seed, side-swapped campaign reports distinguish player-order, map,
  RNG and strategy advantages.
- [ ] Gameplay changes pass rules, tactical fixture and broader campaign tests,
  with an independent testing/wargaming review.

Tracked separately but under this program: PR #43 equalizes clean-campaign
harbors; PR #44 removes the faction-swapping strategy adapter. Validate both
in CI before merging and assess their outcomes separately before comparing the
combined behavior.

## Priority 2 — Computer-versus-computer observability

- Automatic alternating faction viewpoints (implemented in source; preserve fog-of-war separation).
- Both-player city/unit scorecards (implemented in source).
- Optional synchronized side-by-side maps on wide screens, with each player's own fog of war and no omniscient leakage.
- Match statistics: cities captured, production, combat losses, units sunk, idle/stalled turns, transports built/loaded/landed, and reproducible seed.
- Bounded campaign and replacement-fleet endurance tests; compare AI strategy versions across identical seeds.

## Priority 3A — Comprehensive original-manual rules and unit audit

Conduct a thorough, page-by-page review of the original **Empire: Wargame of the Century (Interstel DOS 2.05C)** manual, treating the manual as the primary documented-rules source. Cross-check every claim against the current engine, UI, tests, and scenario fixtures; do not assume current implementations are correct.

- Inventory **every unit type** in the manual and compare names, roles, movement allowances, terrain/domain restrictions, sight/reconnaissance, fuel and refueling, hit points/damage, combat effectiveness, production costs and first/repeat build times, carrying capacity, loading/unloading, repairs, and special orders.
- Audit **all game rules**, including turn sequence, movement, combat odds and resolution, city capture and ownership, production, transport/carrier logistics, fog of war, exploration, stacking, terrain and coastal ports, aircraft operations, automated orders, end conditions, and edge cases.
- Build a traceable **manual-to-implementation matrix**: manual section/page, exact rule summary, corresponding source function, existing test, status (matches / differs / unimplemented / ambiguous), and action required.
- Distinguish documented rules from observed DOS 2.05C behavior, assumptions, and deliberate modern Empirata extensions. Where the manual is silent or ambiguous, document the uncertainty rather than inventing a definitive rule.
- Create or improve deterministic regression tests for each rule and unit; correct engine behavior only after establishing the relevant evidence. Prioritize gameplay-impacting discrepancies.
- Verify that UI labels, unit statistics, tooltips/help, and any player-facing rules explanations agree with the validated reference.
- Publish an auditable rules-conformance report and maintain a checklist of unresolved differences.

**Completion criteria:** Every manual unit and substantive rule is accounted for, with source citations, implementation status, and either a passing regression test or an explicitly documented gap.

### Original DOS 2.05C executable re-examination

Treat the original DOS game as a complementary primary source to the printed manual. Revisit the previously supplied 2.05C executable and existing `DOS_CALL_SITE_AUDIT_2026-10-23.md`, with an evidence-driven plan:

- Establish the exact executable version/hash, relevant game data, repeatable DOSBox-X/debugger environment, and saved test fixtures; keep commercial binaries and raw disassembly out of the public repository.
- Run controlled A/B gameplay experiments for ambiguous mechanics: combat rolls and damage, city assault and capture, unit detection, repair, cargo loss/capacity, aircraft fuel, order interruption, and production/turn timing.
- Compare equivalent states and commands in DOS and Empirata, documenting observations, uncertainty, and edition/patch differences rather than assuming the manual or existing code must be correct.
- For unresolved behaviors, trace targeted executable control flow and game-state writes, rather than inferring RNG or rules from raw linear disassembly. Confirm actual runtime addresses and call sites.
- Investigate original AI decisions separately from rules fidelity, including reconnaissance, production, embarkation, amphibious assault, and stalemates; do not silently import original AI quirks into the modern experimental opponent.
- Preserve a reproducible evidence record for each case: DOS build/hash, setup or save, commands, observations, expected Empirata behavior, source location, confidence, and regression test.
- Explicitly flag cases that cannot be resolved without an executable, debugger, or original save fixture; never claim parity from inference alone.

Use findings in the **mandatory independent testing and wargaming second pass**. Prioritize high-impact disagreements between manual, executable, and Empirata.

### Mandatory independent second pass — testing and wargaming review

After the primary manual-to-engine audit, conduct a separate adversarial review from **both** perspectives:

- **Testing expert:** Challenge test oracles and source assumptions; examine branch/boundary coverage, combat probability distributions, invariants, property-based and metamorphic tests, deterministic replay/save-resume, fog-of-war information leaks, malformed states, and cross-rule interactions. A test that reproduces the implementation's own assumptions is not sufficient evidence of historical correctness.
- **Wargaming expert:** Evaluate the strategic consequences of the validated rules, including unit roles and counters, scouting economics, force concentration, production opportunity costs, transport vulnerability, amphibious logistics, beachhead selection, attrition, city capture, stalemates, and victory progression. Distinguish historically intended mechanics from shortcomings of the modern AI.
- Construct adversarial scenarios in which individually correct mechanics interact badly (e.g., embarkation timing plus movement allowances, fog plus submarine detection, transport damage plus cargo capacity, city defense plus landing tactics).
- Publish a **separate second-pass findings report** with severity, manual evidence, reproducible fixture, expected/actual results, strategic impact, and corrective regression test. Re-run representative autonomous campaigns after significant fixes.

**Second-pass exit criteria:** Every high-severity finding is fixed and regression-tested or explicitly documented as unresolved; remaining risks and original-DOS ambiguities are visible. Do not declare the audit complete solely because the first-pass tests pass.
 No unverified claim of full historical fidelity.

## Priority 3 — Historical fidelity and deeper strategy

- Verify remaining rule ambiguities against Interstel DOS 2.05C behavior.
- Improve logistics, multi-objective strategy, pathfinding, attrition recovery and victory/end-state detection.
- Keep modern experimental AI separate from claims about the original DOS opponent.

## Priority 2A — Reconnaissance, efficient exploration, and amphibious safety

**Observed issue (2026-10-26):** A computer-versus-computer game reached round 498 with only two controlled cities and a large accumulation of armies. Passing 100-round transport movement tests does not demonstrate meaningful conquest. The owner also observed loaded transports approaching hostile armies too closely and risking the loss of all embarked troops.

### Reconnaissance and exploration pathfinding

- Define explicit roles for ground scouts, naval scouts, troop transports, and assault armies. Transports should not double as expendable scouts when safer reconnaissance units are available.
- Prefer frontier destinations by expected **new tiles revealed per movement point**, navigable connectivity, nearby strategic objectives, and information freshness. Penalize repeated visits, loops, blocked routes, and already-covered terrain.
- Track each faction's discovered terrain, city sightings, enemy sightings, and age of intelligence. Never read hidden opponent positions or actual unexplored terrain to plan a move.
- Use a shared faction intelligence model: scout discoveries should influence transport routes, beachhead selection, and army objectives.
- Improve route planning for known terrain with bounded search work and reusable navigation data; replan when new information or obstacles invalidate a route.
- Instrument new cells revealed, redundant moves, stalled turns, exploration coverage, and CPU time per AI round.

### Transport survival and beachhead selection

- Avoid known enemy army attack ranges when planning transport approach and docking; distinguish currently visible threats from stale sightings.
- Prefer a safe offshore staging position and a viable landing tile with a land route toward the objective. Do not sail directly into a known hostile port or cluster of defenders simply because it is geographically closest.
- Coordinate naval scouting, troop delivery, disembarkation, and the subsequent land assault; retain a retreat/reposition option when the beachhead becomes unsafe.
- Treat losses of a transport plus its cargo as a high strategic cost. Evaluate risk against the entire embarked force, not only the hull.
- Under fog of war, danger remains uncertain; make conservative decisions using available intelligence rather than giving the AI omniscience.

### Acceptance tests

1. A ground or naval scout reveals substantially more unique map cells than an aimless nearest-neighbor baseline under a fixed deterministic seed.
2. Known hostile armies near one beach cause a loaded transport to select a safer reachable landing, when one exists.
3. Stale sightings influence caution but do not permanently block a coast without fresh evidence.
4. A 100–200-round ordinary AI-vs-AI campaign reports city discoveries, attempted landings, successful landings, city captures, stalled rounds, and loaded-transport losses; test for strategic progress, not just movement.
5. Save/resume yields identical decisions and results; no faction receives information from the opponent's private fog-of-war state.
6. Exploration and navigation work remain bounded as the map becomes known and unit counts grow.

## Decision record

2026-10-26: Requested by the project owner: full-world pinch-to-zoom-out on iPad, and a semantic UI hierarchy in which game-wide settings move to a top-level Game menu while the sidebar is reserved for contextual controls and logs. This is a **roadmap entry**, not a claim that the UI changes have been implemented.

2026-10-26: Added reconnaissance efficiency, information-aware pathfinding, and threat-aware amphibious landing criteria after reviewing the round-498 AI-vs-AI screenshot and transport exposure near enemy armies.

### Round-764 save investigation

Confirmed from the supplied campaign save: Blue has 191 armies, one carrier, no transport, and three cities. Its intelligence incorrectly retains friendly ownership for `c-blue` and `c-frontier`, both actually Red-owned. Red has 25 armies, one transport, six cities, and every city has null production. The current faction-wide reserve policy pauses Red factories while allowing Blue's unlimited army production because Blue has no transport.

The capture-event fix prevents new stale ownership records but does not repair existing saves. No existing-save migration or repair is required. Regression coverage targets future captures and new games. Production should respond to local expansion, defense, reconnaissance and logistics demand rather than merely removing all limits or assigning every captured city unconditional production.

### Local reserve production — first implementation

Production now counts unembarked armies connected to each city through faction-known land, stopping at hostile cities and unknown terrain. The provisional eight-army reserve ceiling applies without requiring a transport; disconnected reserves no longer suppress a new factory. This is a bounded correction, not a completed strategic production planner. Remaining work: reserve demand proportional to reachable objectives/threats, coordinated factories, early naval reconnaissance, fleet capacity and port recovery. Existing global transport selection remains a limitation.

## Priority — Clean campaign openings and air-unit strategy (2026-10-27)

2026-10-30: AI factories now remain active rather than pausing at reserve
thresholds. Each city reserves a stationed army and prioritizes producing a
replacement when missing; transport loading excludes those defenders. Fleet
targets scale without fixed ship ceilings. Hostile objectives can attract
multiple transports, nearby groups coordinate larger landing waves, and strong
expeditions can make opportunistic distant coastal scout drops while retaining
their assault reserve. Long-distance rendezvous scheduling remains open work.

2026-10-29: Navigation now applies the same beach eligibility checks as actual
unloading. It continues around a city-only or occupied shore instead of holding
at a position where cargo cannot land. Seven paired 200-round generated-map
settings found one additional Red city in three settings and unchanged final
holdings in four; this small self-play sample does not establish a general
strategic advantage. See the [approach evaluation](evaluation/2026-10-29-landing-approaches.md).
Enclosed-sea production decisions, ground exploration speed, recruitment and
rendezvous remain open; fighter strategy remains a separate priority below.

### Clean computer-versus-computer campaign
- Make a clean campaign the normal AI-vs-AI evaluation: one owned city per faction, no starting mobile units, neutral remaining cities, zero production progress, and initial production chosen by the AI.
- Initialize fresh knowledge from starting cities only. Remove inherited Close Quarters encounters, scouting memories, cargo, event logs and production advantages. Retain the constructed skirmish as a separately labeled QA fixture.
- Verify the no-starting-units detail against the actual DOS 2.05C manual/executable before labeling the opening historically exact. Current specification IMP-002 cites manual pp. 15–16 for one starting city and initial production.
- Use reproducible varied seeds/layouts; validate legal starting-city placement and assess coastal access rather than guaranteeing a port without source evidence.
- Test production through first completion, early discoveries, expansion and bounded campaign progress. Compare both factions under the same policy. Existing tactical fixtures remain regressions, not primary strategy benchmarks.

### Air-unit strategy
- Include fighters in production decisions, particularly for inland cities that cannot build ships. Evaluate scouting value, local defense and interception against production time and army demand.
- Implement fuel-aware outbound and return routes using known friendly cities/carriers. Preserve a refueling reserve and replan when a destination is captured; do not send aircraft on inevitable fuel-loss missions.
- Feed aerial discoveries into faction intelligence and land/naval planning, retaining normal detection restrictions. Fighters cannot capture cities; discovered overseas objectives still need army logistics.
- Add carrier basing and coordinated naval air operations after reliable city-based flight and refueling.
- Validate scouting, combat, fuel, refueling and carrier rules against manual evidence. Benchmark useful discoveries, survival, objective support and cost across clean campaigns, not just prepared encounters.
