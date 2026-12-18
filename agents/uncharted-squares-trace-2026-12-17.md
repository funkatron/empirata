# Uncharted squares and the ALG-AI-001 masks: trace (2026-12-17)

Question: do DOS computer ships and armies plan paths through uncharted squares, when Empirata's do not?

Evidence comes from the unpacked 2.05C image Edward supplied (227,408 bytes, SHA-256 `145cfabac7ec…`). The image is read as bytes only and is not in the repository. The data segment base is `0x2E320`.

## Observe

### Both path searches read the player's chart

- `0x1AA6C` (the shared body behind `1A9E:000C/002C/004C/006C`) and `0x1AB2A` (`1A9E:014A`) build the same map pointer: `ES:234 + 6444[player]`, where the player number comes from `6CB4`. That pointer is the player's own chart. On the chart, an uncharted square holds glyph 0.
- The far pointer `2C86:0ED6` that the four wrappers push is the output word for the chosen direction (`0x1ABCA` writes `[0x9194]` through it). It is not a map.
- The test is the same in both searches (`0x1ACD2`…`0x1ACE0`): read `glyph = chart[square]`, then require `table[glyph] != 0`. Nothing else is checked: terrain, city owner and friendly stacks are not tested. The goal square is the one exception (v0.12.25 trace).

### Fixed tables (`1A9E:000C/002C/004C/006C`)

| Entry | Table | Passable glyphs |
|---|---|---|
| `000C` | `DS:2AD8` | 0, 1, 3, 5, 6, 15, 16, 25, 26 |
| `002C` | `DS:2AFA` | 1, 3, 4, 5, 6, 14, 15, 16, 24, 25, 26 |
| `004C` | `DS:2B1C` | 1, 3, 4, 5, 6, 14, 15, 16, 24, 25, 26 |
| `006C` | `DS:2B3E` | 0, 2, 7, 17, 27 |

### Per-player masks (`1A9E:014A`, chosen in `0x4714`)

The pointer is `DS:(base + 0x22*player)`, with players 1 to 3 (`0x4750`…`0x47DA`). Its only code reference is `0x4714`. Every byte is 0 or 1. The row for player 0 is the text "…se wait while processing cities.", which agrees with the ruleset's note.

| Mask | Player 1 | Player 2 | Player 3 |
|---|---|---|---|
| Army `0x618` | 0,1,3,5,6,14,15,16,24,25,26 | 0,1,3,4,5,6,15,16,24,25,26 | 0,1,3,4,5,6,14,15,16,25,26 |
| Fighter `0x67E` | 0,2,3,4,12,15–23,25–33 | 0,2,3,5–14,22,25–33 | 0,2,3,5–13,15–24,32 |
| Ship A `0x6E4` | 0,2,7–13,17–23,27–33 | same | same |
| Ship B `0x74A` | 0,2,17–23,27–33 | 0,2,7–13,27–33 | 0,2,7–13,17–23 |

How to read these rows:

- Army: passes uncharted, land, neutral and enemy cities, and any land unit. It blocks its own city (except as the goal) and anything at sea.
- Fighter: passes its own city (4, 14 or 24) and its own carrier (12, 22 or 32).
- Ship A: passes uncharted, sea and every sea unit of any owner.
- Ship B: Ship A without its own ships.
- No mask passes a square because it is coastal or not; there is no coastal rule.

**Answer [D]:** yes. Uncharted squares (glyph 0) pass in all four per-player masks and in the `2AD8` and `2B3E` tables. Only `2AFA` and `2B1C` block them.

## Orient: Empirata today

- `src/engine/ai/classic-glyph-masks.ts` copies 136 bytes from image `0x2E410` (`DS:00F0`). That is not where `0x4714` points. The rows there make no sense as passability: for example, the "army player 0" row passes ships 8, 10 and 11. The real masks start at `0x2E938` (`DS:0618`).
- `classicTilePassableChart` covers for the bad rows with its own rules. They don't match DOS:
  - Uncharted squares are blocked. DOS: passable.
  - Only its own city passes. DOS: an army passes neutral and enemy cities and not its own; a ship passes no city; a fighter passes its own.
  - A square holding a friendly unit is blocked. DOS: an army passes its own land units; Ship A passes its own ships; Ship B does not.
  - Ship B blocks coastal sea. DOS has no such rule.
  - The chosen mask depends on unit kind: a transport always gets ship A. DOS: the ship mask depends only on the mode word `ES:62FA` (`ES:62E8[9]`).
  - Chart searches that model `006C` use the unit's mask rather than `2B3E`.

## Measure: uncharted alone (classic grade 2)

The change: in `classicTilePassableChart`, an uncharted square passes for every unit. Nothing else changed.

- Tiny, 108 games (3 layouts × 6 seeds × 6 dice, 150-round limit): 36 of 108 decided on main, 31 of 108 with the change. That is within noise.
- Standard and Sparse, six maps at 300 rounds: results moved both ways (Islands 7 Sparse 4·4 became 9·2; Archipelago 5 6·5 became 2·6).

Uncharted squares on their own do not explain the stalls. The wrong mask table is the larger difference.

## Decide

Edward chose: port the real masks (option a) and check the army `2AD8` search as well.

## Measure: prototype with the real masks (2026-12-18)

Prototype `src/engine/ai/classic-chart-mask.ts`:

- It builds a glyph chart from the player view. A city shows as the city; otherwise an own unit not aboard shows, then the latest enemy sighting, then the terrain.
- The computer's path searches test `table[glyph]` only:
  - Route step (`014A`) uses the unit's real mask. Ships use ship B on grade 2, where `62E8[*]` = 1.
  - Path cost and reachability (`006C`) use `2B3E` for ships and the unit's mask for armies and fighters.
- The following keep the old rules: a person's route overlay, the one-step legality checks (`0x4C52`, wander) and the army `2AD8` search.

Results:

- Tiny, 108 games: 33 of 108 decided (main: 36).
- Six maps, 300 rounds:
  - Islands 7 Sparse: 9·1 (main 4·4).
  - Islands 7 Standard: 14·29 (main 19·19).
  - Continents 11 Sparse: Blue wins at round 200 (main: round 295).
  - Continents 11 Standard: 52·1 (main 51·2).
  - Archipelago 5: 3·9 (main 6·5).
  - Islands 3: 16·6 (main 17·7).
- Unit tests: 960 pass, 8 fail. The failures are six chart-search and escort tests written to the old rules, and the two classic goldens. Modern goldens hold.

Conclusion: the real masks are a faithfulness fix, not a stall fix. Island stalls come from something else.

## Act (v0.12.26)

- `classic-chart-mask.ts` holds the real masks and `2B3E`, plus the chart glyph map.
- `chartSearch` takes a table:
  - `006C` (path cost and reach) always reads `2B3E`, whatever the unit, as in DOS. Every Empirata caller passes a ship.
  - `014A` (route step) reads the unit's mask.
  - A person's route (`classicRoutePath`) keeps `classicTilePassableChart`.
- `2AD8`: `classicLandTable2AD8Passable` already agreed with the table on the glyph map. A test now checks every charted square of a round-80 game, for both sides.
- Not changed: the one-step probes (`0x4C52` legalize, wander) still use `classicTilePassableChart`, with the old rows and the coastal rule.
  - DOS `0x4B52` is not a mask test. It is an enemy-nearby probe gated by `62F4`.
  - The real move check, `12C2:099C`, is untraced.
  - The old rows are now labelled [?] in `classic-glyph-masks.ts`. Follow-up: trace `12C2:099C`.
- `tools/disasm_alg_ai_001_masks.py` dumps the real tables.
- Classic goldens moved: continents +670 draws, islands +8. Modern goldens held.
