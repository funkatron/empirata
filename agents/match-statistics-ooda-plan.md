# Match statistics: OODA plan

## Observe

- The roadmap asks for per-side statistics in computer vs computer games: units built and lost, enemy units destroyed, cities captured and lost, transports built, armies loaded and landed, idle turns.
- The event log keeps only the last 300 events, so totals cannot be rebuilt from it late in a game.
- Edward chose: watch games only; the full list; a table in the Overview panel and the same table in the game-over dialog.

## Orient

- Counters must live in game state (`Game.stats`) and be saved, or a reload would lose them.
- Counting must not change play: no random draws, no change to any other field. Check: full-game save hashes are unchanged once `stats` is removed.
- In a game with a human, both sides' numbers would leak hidden information, so the UI shows the table only when `scenario` is `ai-vs-ai`. The engine counts in every game, which keeps one code path.
- An old save has no `stats`. Counting starts at the round it is continued from (`since`), and the table says so.

## Decide

- `src/engine/stats.ts`: `SideStats`, `MatchStats`, `STAT_KEYS`, `countStat`, `sideStats`, `statsSince`.
- Count at the single place each event happens: unit removal (`removeUnitAndCargo`, cargo overload, fighter losses), city capture, production completion, embark and disembark, end of turn (idle).
- A capturing army becomes the garrison: not a loss. A failed attack on a neutral city: a loss, no side credited.
- `importSave` validates `stats` strictly.
- `src/ui/match-stats.ts` renders one table used in both places; labels in the English and German catalogs.

## Act

- Engine counters, save validation, UI table, styles, catalog keys.
- Tests: `tests/match-stats.test.mjs` (unit and city bookkeeping identities over a real game, save round trip, old save, damaged save); `smoke/match-stats.mjs` (table in the Overview panel and game-over dialog in English and German, none in a game with a human).
- Version 0.12.9, README entry with the counting rules, roadmap item 5 updated.

## Follow-up: seed and history (0.12.10)

- Observe: the roadmap also asks for a reproducible seed, and totals alone do not show when a game turned.
- Orient: one point per round (cities and units per side) is small, about 60 bytes a round. It must be recorded in the one place the round number advances (`endTurn`), and saved. A 0.12.9 save has counters but no history, so `history` is optional.
- Decide: `stats.history` of `{round, sides}` points; `recordRound` before `g.round++`; strict validation on import (rising rounds, exact keys). UI: two fixed-height SVG line charts under the table, Red dashed so the lines differ by more than colour, each with a spoken label; a line naming layout and seed when the game has a generated map.
- Act: engine, validation, UI, labels in English and German, tests, golden hashes updated with a note (draws unchanged; removing `history` restores the 0.12.9 hashes).

## Not done

- Only cities and units are charted; the nine counters have no per-round history.
- No statistics shown in games with a human, by decision.
