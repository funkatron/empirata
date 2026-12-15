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
