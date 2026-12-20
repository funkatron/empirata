# Cleanup: old move rules after the 0.12.30 move check (2026-12-20)

Follow-up from `agents/move-check-099c-trace-2026-12-18.md` ("Follow-up, not in 0.12.30").

## Observe

- Since 0.12.30 every computer step and search uses `classicMoveCheck` (`12C2:099C`), `classicDangerProbe` (`0x4B52`) or the real chart masks (`classic-chart-mask.ts`, `DS:0618`).
- The old rows (`classic-glyph-masks.ts`, image `0x2E410`, not read by `0x4714`), the grade-2 coastal rule (`classic-mask.ts`) and the world `classicTilePassable` now have no engine caller. Only tests import them.
- `classicTilePassableChart` still reads the rows and the coastal rule. Its only caller is `classicRoutePath` (search with `dos = null`), which draws a unit's planned route (`unitOrderPath`: route lines in the game, the observer and match sessions). It never moves a unit.
- The rows are wrong data. The third player's army row (`[5,18,19,…]`) holds none of the land glyphs `0,1,3`, so a third player's army never had a route line drawn. A grade-2 destroyer's route was kept off coastal water, a rule DOS does not have.

## Orient

Deleting the rows and the coastal rule changes only the drawn route, never a move. The classic and modern goldens should hold.

## Decide

- Delete `classic-glyph-masks.ts` and `classic-mask.ts`, and their exports.
- Delete `classicTilePassable` (world).
- `classicTilePassableChart` keeps its chart, own-city, friendly-stack and terrain rules.
- `classic-glyph.ts` keeps only `classicDosPlayerIndex`. The glyph candidate helpers fed only the rows.
- Tests: drop the row and coastal tests. Add tests that a third player's army gets a route over land, and that a grade-2 destroyer's route may go onto coastal water.

## Act / checks

See the PR. The manual check is in the PR body.
