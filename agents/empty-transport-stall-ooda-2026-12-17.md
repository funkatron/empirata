# Empty transports stop carrying armies — OODA and DOS trace (2026-12-17)

Static disassembly (`ndisasm -b16`) of a privately supplied unpacked Interstel 2.05C image
(227,408 bytes). Its SHA-256 differs from the one the older tools expect, but the direction
table `2E32:6300` and every address below match the ruleset. [D] = read from code.

## Observe

Islands, Sparse, seed 7, classic grade 2, computer against computer. From about round 220,
Red's two transports roam empty while about 60 armies wait at Red's cities. Red's
`armiesLoaded` stays at 12 from round 240.

- The empty-transport city search `0x1D92C` found no city in 3,119 checks over five maps.
- A transport claimed by an army (`classicBoardGoal`) never re-ran that search. It kept the
  goal for 100+ rounds and sailed in straight lines, because the route step to the army's land
  square was always null.
- The army's walk to its ship (`0x45E4`) was refused by the move rules ("Clear sentry or loading
  orders before moving"). It never showed, because its path to a ship at sea always failed first.
- Once armies could board, a loaded transport beside the home coast put its army ashore the
  next turn (`classicTransportLandingChoice`), so armies shuttled on and off.

## DOS evidence [D]

- `0x1D9B5`: `call 1E46:0CBA; or ax,ax; jnz skip`. The search keeps a city only when no
  neighbour's charted glyph is sea. `0CBA` = `0x1F11A`: non-rim neighbours with `6CD6[glyph] != 0`.
- Glyph tables (`2E32:`): 0 uncharted, 1 neutral city, 2 sea, 3 land, then ten glyphs per player
  (4 city, 5 army, 6 fighter over land, 7 fighter over sea, 8–13 ships). `6C82` = owner,
  `6CD6` = sea or ship, `63CE` = on land, `6D44` = class (−1 city, −2 terrain).
- Ship table `DS:2B3E` passes glyphs 0, 2, 7, 17, 27. Army table `DS:2AD8` passes 0, 1, 3, 5, 6,
  15, 16, 25, 26.
- Path searches `0x1AF98` (entries `1A9E:000C/002C/004C/006C`) and `0x1AC96` (`1A9E:014A`, used by
  `0x4714`): the next square is accepted when it is the goal, passable or not (`0x1AFE8`/`0x1B01A`,
  `0x1ACE6`/`0x1AD18`). So a ship can reach a land goal and an army can reach a ship at sea.
- With that rule, `0x1D92C` still needs an uncharted square beside an own city, so its misses
  (and the wandering) are faithful.
- `0x4418`, order `0xE` dispatch: status 1 (reissue) when `6C82[glyph at 24A]` is the player, or
  when `1A9E:000C` from the ship to `24A` is empty. A claim stores the army's own square, so the
  transport reissues (`0x1D92C` miss, fresh heading) on its next activation.
- `0x1DF56` has one caller, `0x1D5BA`, which is skipped when the order is `0xE` (`0x1D5A7`).
  The 2026-11-27 boarding trace had that branch backwards: a DOS transport does not pick up
  an adjacent army. The army steps onto the ship.
- `0x1F454` (army city task) has no owner test: any city with a nonzero tally within 12/20 that
  `1A9E:000C` reaches. Enemy cities qualify.
- `0x1DD44` measures with `1A9E:006C`.
- `12C2:0845` (`0x13465`): an embarked army acts when a non-rim neighbour has `63CE` set and is
  not the player's, or has class −1. Plain land counts, so Empirata's test there is right.
- No transport routine moves its cargo. Armies leave a ship on their own class-3 chain.

## Orient

Classic policy only; modern stays frozen (its goldens do not move). The person's route overlay
(`classicRoutePath`) keeps to enterable squares.

## Decide

1. Both Empirata path searches (chart BFS and land BFS) accept the goal square.
   `classicChartPathCosts` gives an unreached destination the best reached neighbour + 1.
   The "sea square beside the city, plus one" fallbacks go: they now count twice.
2. `classicBoardGoalHolds` = `0x4418`. A failing claim is dropped and the empty-transport
   search runs. The Load Ship shortcut goes.
3. A boarding sentry keeps order 1 while it steps (`0x45E4`).
4. The classic executor no longer runs `classicTransportLandingChoice`.

## Act / measured (300 rounds or 90 s, classic grade 2; cities and loaded/landed per side)

| Map | main | this change |
|---|---|---|
| Islands 7 Sparse | blue 6, 45/41 · red 3, 12/12 (62 armies idle) | blue 4, 16/16 · red 4, 7/6 |
| Islands 7 Standard | 16 · 24 | 19 · 19 |
| Continents 11 Sparse | blue wins later (r300 ongoing) | blue wins r295 |
| Continents 11 Standard | 52 · 3 (r246) | 53 · 2 (r226) |
| Archipelago 5 Standard | 9 · 8 | 6 · 5 |
| Islands 3 Standard | 10 · 3 | 17 · 7 |

The Islands 7 Sparse pile-up is gone, but that game is still unresolved at round 300: the DOS
computer's empty transports wander, and an army boards only when one passes within 10.
