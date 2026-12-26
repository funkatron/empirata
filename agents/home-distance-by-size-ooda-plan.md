# Home distance by map size — OODA plan

Status: built as v0.13.23 (branch `map/home-distance-by-size`).

## Observe

On `main` at `d0780b7`, standard-size homes are at least 24 squares apart (`agents/home-land-city-ooda-plan.md`, PR 3). The smaller sizes have no minimum: `fairTinyStarts` takes the most even pair that is at least half as far apart as the widest, and homes can be 3 squares apart.

Close homes make short games. Classic grade 2, sparse, three layouts:

| Size | Home distance | Games | Finished before round 50 |
| --- | --- | --- | --- |
| Small | under 8 | 22 | 11 |
| Small | 8 to 9 | 26 | 6 |
| Small | 14 or more | 333 | 3 |
| Medium | under 17 | 37 | 8 |
| Medium | 17 to 19 | 24 | 1 |
| Medium | 20 or more | 158 | 0 |
| Tiny | under 5 | 10 | 8 |
| Tiny | 5 to 6 | 27 | 16 |
| Tiny | 12 or more | 55 | 5 |

## Orient

- Map generation only. The computers, saved games, the Ellipse generator and standard-size maps do not change.
- Putting homes farther apart usually makes the starts less even in nearby neutral cities (`startImbalance`).
- Small maps have few cities (four on Small and Tiny, sparse), so some have no other pair.

## Decide (Edward, 2026-12-25)

- Minimum distance: **Medium 17, Small 8, Tiny 5**. Standard stays at 24. Tiny density uses the Tiny distance (assumed).
- **Evenness comes before distance.** A map keeps its close homes where every pair farther apart makes the starts much less even.
- "Much less even" is more than 4 added to `startImbalance` (`MAX_ADDED_IMBALANCE`). Chosen from this measurement, 600 sparse maps a size; of the close maps, how many are fixed at each limit:

  | Limit | Medium (96) | Small (37) | Tiny (39) |
  | --- | --- | --- | --- |
  | 0 | 55 | 4 | 4 |
  | 2 | 77 | 9 | 18 |
  | **4** | **86** | **13** | **24** |
  | 6 | 91 | 18 | 28 |
  | none | 94 | 22 | 32 |

  At 4 the fixed maps average 4.4 (Medium), 4.6 (Small) and 3.3 (Tiny); the median over all maps is 4, 4 and 2.

## Act

1. `src/engine/mapgen.ts`: `MIN_HOME_DISTANCE` becomes a record by `MapSize`. The search in `settleHomes` moves to `bestSettledPair(tiles, positions, layout, minSpacing, minDistance, cost, width, height)`: the pair that needs the fewest city moves, then the lowest cost, then the widest. `settleHomes` passes minus the distance as the cost, so standard maps do not change.
2. Same file: `settleSmallerHomes` (exported) keeps the chosen pair when it is far enough apart; otherwise it calls `bestSettledPair` with `startImbalance` as the cost and passes over pairs above the limit. `generateTinyCampaign` and `generateSizedCampaign` call it after `fairTinyStarts`, in place of `giveLoneHomesCompany`, which it calls itself.
3. Tests: `tests/mapgen.test.mjs` (hand-drawn: a farther even pair is taken; an uneven one is not) and `tests/map-size.test.mjs` (known close seeds).
4. Version 0.13.23, README, roadmap.

Done when: standard-size maps are identical to `main`; only maps with close homes change; no home loses its company; `npm test` passes with the golden hashes unchanged.

## Done notes (2026-12-25)

- Compared with `main`, 300 seeds for each layout and setting. Close homes before and after, of 900: Medium sparse 140 and 15, Small sparse 62 and 40, Tiny sparse 53 and 19, Tiny standard 28 and 0, Tiny density 22 and 1. Medium and Small at standard density: none before.
- Every changed map had close homes. No terrain changed. Standard size: no map changed, in either density. A city moved on 107 of the 230 changed maps.
- Games on changed sparse maps, classic grade 2, finished before round 50, before and after: Medium 11 and 0 of 50, Small 7 and 1 of 13, Tiny 21 and 11 of 24.
- Small gains least: with four cities there is often no other even pair.
- Not changed: homes that are far enough apart but alone (a few sparse Archipelago maps).
