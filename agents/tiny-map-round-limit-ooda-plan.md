# Tiny map and round limit: OODA plan

## Observe
- Edward: watched games and simulations take hours to reach the end and the statistics.
- Trials (60 s cap a game): shrinking the land alone did not make games end. Classic finished 3 of 6 tiny, 0 of 6 small, 1 of 6 medium; modern 3 of 4 tiny, 2 of 4 small, 0 of 4 medium. Games stall rather than end.
- The grid is fixed at 100 × 60 (save checks, classic computer).

## Orient
- Edward chose "Tiny map plus limit".
- Keep the grid. A Tiny map is small land in the middle of the usual grid.
- A round limit is the only thing that makes every game end. It is a lab rule, off unless chosen.

## Decide
- `CityDensity` gains `tiny` (6 cities, spacing 3); `generateTinyCampaign` builds organic terrain for a 24 × 16 region and places it in the centre.
- `Game.roundLimit` (optional). `gameOutcome` ends the game once `round > roundLimit`: more cities, then more units, else a draw; `byRoundLimit` marks it.
- Menu: third City density option; Round limit select under More options; Coastlines disabled in place for Tiny.
- Not for games against another player (the limit is not sent to the match server).

## Act
- Engine, save check, menu, English and German text.
- Unit tests: Tiny maps over 3 layouts × 7 seeds, determinism, save and load, outcome rules, stop at the limit, bad saves.
- Browser tests: menu behaviour, and a watched game ending at its limit with statistics shown.

## Follow-up: replays and start balance (0.12.23)
- Edward saw Red win 10 of 10 on one Tiny seed. Cause 1: New game reused the seed, and the dice are seeded from it, so it was one game replayed. Cause 2: the old starts (farthest apart) left one side next to a neutral city.
- New game from the result dialog now rolls new dice. A custom seed from the menu still reproduces the game exactly.
- Tiny starts: `startImbalance` scores a pair; the most even pair that is sea-connected and at least half the widest separation is chosen.
- Measured: mean win gap between starts over 12 maps × 10 games fell from 5.7 to 3.9 of 10 (chance about 2.5).
