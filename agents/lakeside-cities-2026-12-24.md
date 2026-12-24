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
