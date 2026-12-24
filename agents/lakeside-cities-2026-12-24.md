# No cities beside lakes (2026-12-24)

**Observe.** The manual's world rules say "Cities cannot be by lakes" (World Building, Table VIII, rule 3). Organic maps already refused a coastal city that did not touch the main ocean. Ellipse maps had no such check. Over 100 seeds per setting, 205 cities in 91 of 2,700 maps touched an enclosed lake; on Ellipse Islands maps some touched only a lake, so their ships were trapped. No home city was affected.

**Orient.** The Ellipse generator was marked bit-identical for study replay. Edward chose "Both generators", accepting that affected seeds get different cities.

**Decide.**
- A lake is sea that is not part of the main ocean as `mainOceanLabel` finds it (water reaching the map edge counts as ocean).
- Refuse a candidate after the shuffle, not before it, so the random stream is unchanged and a map with no lakeside pick keeps its cities.
- Terrain is never changed.

**Act.** `lakesideTest` in `src/engine/mapgen.ts`, used in `generateEllipseCampaign` and in `placeCampaignCities` (when ocean ports are required). Version 0.13.17.

**Check.**
- Old build against new, 100 seeds × 27 settings: lakeside cities 205 → 0; 91 maps have different cities; terrain differs in none; one map has fewer cities; no new errors.
- `tests/lakeside-cities.test.mjs` uses its own flood fill; its main test fails on the old build.
- Golden parity (seed 17) is unchanged.

**Found and not changed.** A first version of the rule treated the unsailable outer frame as land. It flagged 1,301 cities, because land reaching the map edge often splits the sea into separate large seas. Those are not lakes, so the rule was narrowed. Recorded as still open in `docs/manual/findings.md`.

## Round 2: split seas on Organic maps (v0.13.18)

**Observe.** Over 60 seeds per setting on standard-size maps, land beside the unsailable frame split the sea in 27 to 45 maps, and up to 13% of ports were on a cut-off sea. Smaller sizes were almost free of it.

**Decide.** Edward chose "Ring where split, Organic". He also said the Ellipse generator should be retired from play, kept only for legacy tests, and those tests moved to Organic later.

**Act.** `joinSeasAtEdge` turns the row beside the frame into sea when more than one sea reaches it. `generateOrganicTerrain` first runs its old search; if that result is not split it is returned unchanged. Otherwise the search runs again with the seas joined in every attempt, so the playability check judges the terrain that is returned. `generateSizedCampaign` joins before placing cities.

**Check.**
- First version joined after choosing. `tests/mapgen.test.mjs` caught archipelago seed 83 falling to 9.8% land, below the playable range. The re-search fixed that; land share in changed maps now moves by 0.3% to 6%.
- Old build against new, 60 seeds per setting: cut-off ports 50 → 0, 254 → 0 (Islands), 17 → 0, 111 → 0 (Continents), 7 → 0, 42 → 0 (Archipelago). Terrain changed in 28, 44 and 30 of 60 maps. No map lost cities.
- Golden parity is unchanged.
