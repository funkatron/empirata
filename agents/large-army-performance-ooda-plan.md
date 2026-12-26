# Large-army computer turns (2026-12-15)

## Observe

- Measured on a cloud machine (no iPad numbers). One side's computer turn: 10–35 ms at 10–25 units, about 90 ms at 50, about 230 ms at 100, 200–580 ms at 150–180.
- In Chromium at round 340 with 112 units: 24 long tasks in 12 rounds, median 146 ms, longest 280 ms. Drawing and saving take 1–2 ms.
- CPU profile, islands seed 7, grade 2, rounds 340–380 (138 units, 14.76 s): `updateKnowledge` 19% self; `getPlayerViewShared` 27% inclusive; classic transport objective pick about 22%; `classicRouteStep` 21%; `structuredClone` 5%.

## Orient

- Computation dominates, not display.
- Nearly half the time is bookkeeping (sight refresh and view building) that can be made cheaper with identical results.
- The rest is classic DOS path logic; changing it risks parity and is out of scope.
- A turn is one synchronous block, so however fast it gets, Pause waits for it.

## Decide

Two PRs.

1. **Bookkeeping, no decision changes** (this PR, 0.12.4).
   - `updateKnowledge`: one coverage byte per cell with three flags (surface, submarine, army or fighter) instead of a Map of Sets of observer kinds. Flags are derived from `canDetect`. Observer order is unchanged, so first-seen order and chart marks are unchanged.
   - `getPlayerViewShared`: on a cache miss with the same cities and intel, reuse the frozen cells whose terrain and visibility did not change (`patchCells`).
   - Not done: a version stamp to skip validation. Knowledge is also edited in place outside `updateKnowledge` (`adjudication.ts`, tests), and a stamp would miss that.
2. **Slice the turn** (next PR): run a computer turn in pieces so the page keeps drawing and Pause answers at once.

## Act

1. Change `src/engine/knowledge.ts`. Done when: `exportSave` hashes of three full games match the old code.
   - islands 7 grade 2, round 380: `aedc7e0b58e8d5e0`, 36.8 s → 28.9 s.
   - continents 17 grade 1, round 280: `621767f471dd8d11`, 71.6 s → 53.6 s.
   - continents 11 grade 1, round 230: `e0f45cf464b01e14`, 26.8 s → 19.9 s.
2. `tests/shared-view-cells.test.mjs`: shared view equals fresh view through 60 rounds; follows in-place edits; full 8×8 sighting matrix against `canDetect`. Done when: breaking the reuse check or a coverage flag in `dist/` fails a test. Both did.
3. Lint, `npm test`, Chromium smokes, bundle smokes.

## Remaining cost after PR 1

Profile total 14.76 s → 11.03 s. Top: `classicRouteStep` 11.4%, `classicTilePassableChart` 8.8%, `classicUnitReachableGoal` 8.6%, `classicChartPathCost` 8.5%, view validation 8.3%, `clonePlain` 7.8%, `structuredClone` 6.9%, `updateKnowledge` 6.4%.

## PR 2: rounds in slices (0.12.5)

### Observe

- `startRoundPlayback` ran each of a round's four phases as one block; a computer turn with 100+ units blocked the page for 100–370 ms.
- Pause called `finishOpenLabRound`, which ran the rest of the round before answering.
- The map and the save are refreshed only at the end of a batch, so nothing on screen depended on the game changing between phases.

### Decide

- The classic turn becomes a generator (`playAiOpponentSteps`): it yields before each unit and between a unit's squares. `playAiOpponent` drains it, so there is one code path.
- `labRoundSteps(game)` runs a whole computer vs computer round on a private copy and returns the game after the round. `game` in the UI changes once per round.
- The UI takes steps for 12 ms, then yields with `setTimeout(0)`.
- Pause drops the open round. Nothing is lost, and the round replays identically because the input game, RNG state included, was never changed. Pause no longer finishes the round in progress.
- Not done: slicing the computer turn in a human game (`computerTakesTurn`); input would have to be locked while it runs.
- Not done: the transport objective pick. It is classic decision code and takes 50–110 ms in one piece with many units (about 22% of late-game time).

### Act

1. Engine and UI change. Done when: `tests/lab-round-steps.test.mjs` passes (80 rounds equal to phase by phase; dropped steps leave the game unchanged; one yield per unit at least; phases in order; modern policy; refusals), and making the turn mutate its input fails two of them. Both hold.
2. `smoke/cvc-autoplay-classic.mjs`: with a clock that forces one step per timer, three slices leave the game unchanged, Pause drops the round, and the replayed round equals an uninterrupted one.
3. `smoke/observer.mjs` "can be paused between rounds": expectation changed to the new rule (Pause lands on the rounds already finished).
4. Browser measurement, islands 7 grade 2, round 340, 113 units, 20 s of Play: tasks over 50 ms 76 → 22; longest 374 ms → 89 ms; longest frame gap 381 ms → 91 ms; Pause handler up to 74 ms → 0 ms; rounds advanced 37 vs 34.

## PR 3: classic path searches (0.12.6)

### Observe

- After PR 2 the slowest steps were all `transport, order none`: 50–113 ms each, 19 of them in 30 late rounds.
- `classicTransportObjectivePick` ran up to nine searches per known hostile city (the city, then each charted sea square beside it), plus a route search to the approach square.
- Every search asked `classicTilePassableChart` about a blocked square once per neighbour, and that function scanned all of the side's units for the friendly-stack test.
- `classicRouteStep` and `classicRoutePath` ran the same search twice (reachable, then with parents).

### Orient

- These are classic decision inputs, so the rule is: same answers, shown by a reference search in tests and by identical saves.
- A search's result for a square does not depend on the budget as long as the depth fits it, and passability does not depend on the square it is entered from.

### Decide

- One search (`chartSearch` in `classic-path.ts`) behind reachable, cost, step and path; passability asked once per square; friendly squares worked out once per search (`classicFriendlySquares`).
- `classicChartPathCosts`: one search to the deepest budget (125) per pick; a destination counts only when its depth fits its own budget. Used by the loaded-transport pick and the empty-transport city search.
- Not done: building the side's view (`getPlayerViewShared`) is now about 44% of late-game time. It clones every unit per call.

### Act

1. Done when: the three save hashes still match. They do: `aedc7e0b58e8d5e0`, `621767f471dd8d11`, `e0f45cf464b01e14`. Wall 29.1 → 22.7 s, 54.0 → 44.4 s, 20.2 → 18.1 s. Late-game profile 11.15 s → 6.64 s.
2. `tests/classic-chart-search.test.mjs`: cost, reachability, step and path equal a per-question reference search for six unit kinds on both sides at round 260; the friendly-square allowance; the shared search equals a search per destination; a winding path past its budget does not count. Dropping the budget check, or the allowance, in `dist/` fails a test.
3. Slowest step of a round at rounds 340–370: 113 ms → 7.7 ms. Browser, 20 s of Play: tasks over 50 ms 22 → 0, longest frame gap 91 ms → 33 ms.

## PR 4: the computer's turn in a human game (0.12.7)

- Observe: `computerTakesTurn` ran `advanceLabRound` in one block after the end-turn grace period.
- Decide: `labRoundSteps` also covers games with a human (same three phases, equal to `advanceLabRound`). The UI takes 12 ms slices on a private copy and commits once. While it runs, `dispatch` refuses with `notice.computerMoving` (English and German), End turn is ignored, and a replaced game (New game, Load, Undo) drops the turn.
- Act: `tests/lab-round-steps.test.mjs` (60 rounds equal `advanceLabRound`; game unchanged mid-turn; resignation offer refused); `smoke/cvc-autoplay-classic.mjs` (sliced turn equals `advanceLabRound`, moves refused meanwhile, no second turn, dropped on replacement). Removing the refusal in `dist/` fails the smoke. Real Chromium: five End turns at round 301 advanced five rounds, no long tasks, no page errors.

## PR 5: map view cost (0.12.8)

- Observe: after PR 3, `getPlayerViewShared` was about 44% of late-game time. By caller: the turn loop 26%, army activation 6% (18% once the loop's share fell), legal-direction and wander probes 6%.
- Orient: a view is a snapshot. Several readers hold one across `setOrder`, so sharing live units or building fields lazily would change what they see. Skipping the cell validation needs a change stamp that in-place knowledge edits would not bump.
- Decide: only changes that keep each snapshot exactly as it was.
  - The turn loop builds its per-square view only for a transport or a unit on Sentry, the only readers; other units get one on demand.
  - `classicShipContactStep` is skipped for kinds without contact masks (it returned the plan unchanged).
  - A view's last 30 events are found from the end of the log.
- Act: save hashes unchanged (`aedc7e0b58e8d5e0`, `621767f471dd8d11`, `e0f45cf464b01e14`); wall 22.7 → 21.7 s, 44.4 → 41.7 s, 18.1 → 15.8 s (noise about 5%). Tests: events equal filter-and-slice for both sides through 60 rounds; contact step unchanged for kinds without masks.
- Not done, and why: the remaining cost is validating the cell cache and cloning units for every view (about 2,000 views a round at 138 units). Cutting it needs a reliable "game changed" stamp on every mutation path, or readers that take less than a full view. Both are design changes with parity risk.

## PR 6: standing orders move on one copy (0.13.24, 2026-12-25)

### Observe

- A scenario with many units, so a measurement does not have to play 170 to 300 rounds first: `node scripts/large-army-scenario.mjs [layout] [seed] [units] [rounds]`. It plays until the game holds that many units and keeps the save under `data/` (not in git), named with the package version.
- The three save hashes above no longer match on any build: the classic computer has changed since 0.12.8 and those games now play out differently (islands 7 reaches 298 units by round 380, where it had 138).
- Profile, Continents seed 17, grade 2, standard density, 25 rounds from 250 units (round 170): `structuredClone` 48.7% self. Nearly all of it was `own` in `moveUnitRules`, called from `executeStandingOrders`: one copy of the whole game for each square a unit moved under a standing order. Islands seed 7 from 250 units: 20.7%.

### Orient

- `executeStandingOrders` already works on a copy its caller made (`endTurn`, `runMoveToOrders`). The copy per step only protected the `catch`, which relies on a refused step leaving the game as it was.
- Read through: on every path a standing order can reach (`moveUnitRules`, `embarkArmy`, `boardFighter`, `launchFighterRules`), every `throw` comes before the first change. A standing order never steps onto a hostile unit or a foreign city, so combat and capture are not reached.

### Decide

- `executeStandingOrders` passes `mutable` to `moveUnit` and `launchFighter`. One line of behaviour; the rest is a test that holds the rule in place.

### Act

1. Done when: saved games equal `main` for seven games. They do (hash, time before and after):
   - big Continents (25 rounds from 250 units): `fc02638d47c5`, 38.7 s to 18.1 s.
   - big Islands (25 rounds from 251 units): `8a61e49632e1`, 16.5 s to 13.6 s.
   - islands 7 grade 2 sparse, 200 rounds: `0058e8294da9`, 21.6 s to 11.9 s.
   - continents 11 grade 1 standard, 120 rounds: `e9591865130a`, 14.1 s to 4.4 s.
   - archipelago 5 modern, 120 rounds: `e3cd03dca5ee`, 5.8 s to 5.6 s.
   - skirmish lab, 100 rounds: `97ac36bc6567`, 13.5 s to 13.1 s.
   - small continents 7 grade 2, 150 rounds: `0cd99518b9c1`, 0.8 s both.
2. `tests/standing-orders-in-place.test.mjs`: five kinds of refused step leave a game unchanged when it may be changed in place; an order stopped by a refusal loses only its order; the game passed to `runMoveToOrders` is not changed. In `dist/`, a change placed before a refusal fails two tests, and removing the caller's copy fails two.
3. Round time at 250 to 330 units, Continents 17: median 1,469 ms to about 750 ms.

### Remaining cost

Same scenario after this PR, 19.6 s: `updateAllKnowledge` 44.8% inclusive (`updateKnowledge` 28.5% self). It recomputes what every side can see after every single step. `getPlayerViewShared` 20.7%, `chartSearch` 12.3%. Next candidate: refresh sight only around the unit that moved. That changes when sightings are found within a turn unless done exactly, so it needs its own plan.
