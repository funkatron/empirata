# Empirata: the two required map rules (OODA plan)

December 28, 2026. Edward chose the recommended option for all four decisions. Status: PR 1 built as v0.13.43, PR 2 as v0.13.44.

## Summary

- The manual requires two things that our Organic maps often break: no city alone on a land bigger than one square, and no land with cities but no port.
- The fix: after a map is made, **move** the offending neutral cities. Land never changes. The number of cities stays the same.
- **Saved games and live matches do not change.** Old seeds keep their land, but many get some cities in new places.

## Observe

### What the manual says (scan read as images, pp. 58, 62, 63)

| Page | Rule, in our words |
| --- | --- |
| 58, rule 3 (marked REQUIRED) | One-square island cities and empty lands are fine. Any other land with cities needs at least two, one of them a port. |
| 58, rule 4 (marked REQUIRED) | No cities beside lakes. Done in 0.13.17. |
| 62, Sprinkle Cities | Places 60 to 70 cities, then checks each one, "moving and removing" those it does not like. |
| 63, Validate Cities | Checks the same three rules and shows a message for each bad city. |

The original's exact way of choosing where to move a city is not described and was not traced.

### How often today's maps break the rules

`main` 0.13.42 (`10b30f8`), Organic, seeds 1 to 100 for each row. "Alone" is a city alone on land of two or more squares.

| Size, density | Layout | Maps with a break | Cities alone | Lands with no port |
| --- | --- | --- | --- | --- |
| Standard, standard | Continents | 48 | 44 | 21 |
| Standard, standard | Islands | 78 | 158 | 0 |
| Standard, standard | Archipelago | 100 | 627 | 0 |
| Standard, sparse | Continents | 58 | 54 | 60 |
| Standard, sparse | Islands | 96 | 293 | 0 |
| Standard, sparse | Archipelago | 100 | 579 | 0 |
| Medium, standard | C / I / A | 28 / 53 / 93 | 26 / 75 / 304 | 11 / 0 / 0 |
| Medium, sparse | C / I / A | 23 / 70 / 88 | 19 / 114 / 160 | 12 / 0 / 0 |
| Small, standard | C / I / A | 19 / 38 / 73 | 18 / 48 / 140 | 12 / 0 / 0 |
| Small, sparse | C / I / A | 18 / 31 / 26 | 18 / 31 / 28 | 9 / 0 / 0 |
| Tiny, standard | C / I / A | 7 / 21 / 44 | 5 / 22 / 50 | 2 / 0 / 0 |
| Tiny, sparse | C / I / A | 7 / 23 / 41 | 7 / 23 / 43 | 2 / 0 / 0 |
| Tiny density | C / I / A | 14 / 29 / 51 | 14 / 34 / 78 | 1 / 0 / 0 |

- Every land without a port has a legal shore square, so all of them can be fixed.
- Of the 627 lone cities on standard Archipelago maps, 199 stand on land with no legal square two or more away from other cities. Those lands cannot take a second city.
- On standard-size maps no home breaks either rule. Five homes on the smaller sparse Archipelago maps are alone.

### The code

- `makeCampaignMap` (`src/engine/scenario.ts`) is the only way a campaign map is made.
  - Standard size: `generateOrganicTerrain`, then `placeCampaignCities`, which ends with `companionedStarts` and `settleHomes`.
  - Smaller sizes: `generateSizedCampaign`. Tiny density: `generateTinyCampaign`. Both call `placeCampaignCities` with `settleHomes: false`, then `fairTinyStarts` and `settleSmallerHomes`.
- Already in `src/engine/mapgen.ts` and reusable: `floodSizes`, `citySquareTest`, `lakesideTest`, `mainOceanLabel`, `isCoastal` (imported), `touchesMainOcean`, `MIN_MOVED_CITY_SPACING` (2).
- `touchesMainOcean` answers true for an inland square, so a port test must ask `isCoastal` first.

### Trial of the repair

A scratch script outside the repo moved cities by the method under Decide, on the same 2,700 maps.

| Standard size | Maps changed | Cities moved per map (most) | Lands with cities, before and after |
| --- | --- | --- | --- |
| Standard density, Continents | 48 | 0.5 (3) | 3.1 to 2.7 |
| Standard density, Islands | 78 | 1.0 (4) | 8.2 to 7.2 |
| Standard density, Archipelago | 100 | 3.4 (7) of 64 | 16.5 to 13.1 |
| Sparse, Continents | 58 | 0.7 (2) | 2.4 to 2.0 |
| Sparse, Islands | 96 | 1.7 (3) | 5.6 to 3.9 |
| Sparse, Archipelago | 100 | 3.1 (4) of 12 | 8.3 to 5.2 |

- With homes held fixed, every map was fixed except five smaller sparse Archipelago maps: Medium 16; Small 43 and 100; Tiny 16 and 81. In each, a home sits alone on land with no room for a second city.
- The repair took 5 ms or less per map in the workspace.
- **Fairness on the smaller maps.** Moving neutral cities can make starts less even (`startImbalance`, 0 is even; these means cover only the maps that needed a repair). Medium, standard, Archipelago: 1.6 today, 3.4 if the homes stay, 1.5 if the homes are chosen again. Choosing again was as even or better than keeping homes in 19 of 21 smaller settings. The exceptions are Small, standard, Continents (3.7 against 2.5) and Tiny, sparse, Islands (2.4 against 2.3).

## What happens to existing things

| Thing | Effect |
| --- | --- |
| Saved games on the device, exported saves | None. A save holds its own land and cities. |
| Live matches in progress | None. The server stores the whole game, not the seed. |
| Service record | None. It uses the game's own id. |
| A new game on an old seed | Same land. If the map already obeyed the rules, it is identical. Otherwise some neutral cities move. |
| Homes on an old seed | Standard size: never change. Smaller sizes: can change on a map that needed a repair (decision 3). |
| Exported map recipes | Still load. They hold a seed, not the cities, so they give the new version of that map. |
| Computer's play on a changed map | Differs, since the cities differ. No computer rule changes. |
| Ellipse maps | None. They are archived research. |

Earlier map changes (0.13.18 to 0.13.22) treated old seeds the same way.

## Orient

- No game rule changes, only where neutral cities start.
- Out of scope: terrain, the Ellipse generator, both computers, a map editor, the manual's advice on land area (p. 58, rules 1 and 2).
- One-square island cities stay. Armies can take them from a transport since 0.13.31.
- `requireStartPortOpportunity: false` (used by one test) keeps skipping all these rules.
- "Land" means squares joined by any of the eight steps, as elsewhere in `mapgen.ts`. The manual does not define it.

## Decide

| # | Decision | Chosen (Edward, 2026-12-28) | Not chosen |
| --- | --- | --- | --- |
| 1 | How to fix a map | Move cities, keep the count | Add a second city where one fits and move the rest; or remove lone cities (standard Archipelago would lose about 6 of 64, sparse about 6 of 12) |
| 2 | Old seeds | Same seed gives the repaired map | A new generator name, so old recipe files still give the old, rule-breaking map |
| 3 | Homes on smaller maps that needed a repair | Choose them again for even starts | Keep them |
| 4 | Which maps | Every size and density | Standard size only |

The steps below follow the chosen column.

**The repair, exactly.** `fixed` is the list of city indexes that may not move (the homes, or none).

1. *Alone pass.* List lands of two or more squares holding exactly one city, largest first, ties by lower label. While the list has a land not yet marked stuck:
   1. A land *has room* if a legal square on it is at least 2 from every city. *Legal* means `citySquareTest(tiles, layout, true, width, height)` is true and `lakesideTest` is false.
   2. Donor: the city of the last listed land without room; if none, of the last listed land. Skip fixed cities. If there is no donor, stop.
   3. Target: the legal square nearest the donor (Chebyshev) on another listed land that has room. If none, on a land that already has two or more cities. Try `minSpacing` first, then one less each time down to `MIN_MOVED_CITY_SPACING`. Ignore the donor's own old square when testing spacing. Ties: lowest `y`, then lowest `x`.
   4. Move the donor and rebuild the list. If there is no target, mark the donor's land stuck.
2. *Port pass.* For each land of two or more squares with cities but no port on the main ocean: move the non-fixed city on that land with the shortest distance to a legal port square of the same land, with the same spacing steps. Ties: lowest city index, then `y`, then `x`.

Each move in the alone pass empties one listed land and adds none, so it ends. Donors never come from a land with two cities, so a home never loses its company. City indexes never change, so ids (`generated-<i>`) stay in their slots.

**Success:** over seeds 1 to 100 in all 27 settings, no map breaks either rule; maps that obeyed the rules before are identical; terrain and city counts are identical on all.

## Act

Two PRs. Each leaves the build and tests green.

### PR 1: standard-size maps (v0.13.43), branch `map/required-rules`

1. **Probe (new): `scripts/diagnose-map-rules.mjs`.**
   - Imports `../dist/engine/index.js`. For the 27 settings above and seeds 1 to 100, calls `makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density, size})`. Uses its own flood fill.
   - Prints one line per setting: maps with a break, cities alone, lands with no port, mean `startImbalance`. `--json <file>` writes per seed: a hash of `tiles`, the city positions and the owners.
   - Done when: `npm run build && node scripts/diagnose-map-rules.mjs --json /tmp/before.json` gives the counts in the table above.
2. **Rule check (changed): `src/engine/mapgen.ts`.** Add `export type CityRuleBreak = {land: number; rule: 'alone' | 'no-port'}` and `export function cityRuleBreaks(tiles: Terrain[], positions: readonly Coord[], width = MAP_WIDTH, height = MAP_HEIGHT): CityRuleBreak[]`.
   - Data flow: `floodSizes(tiles, width, height, 'land')` gives `label` and `sizes`; group positions by label; skip lands of size 1; report `alone` for one city; report `no-port` when no city passes `isCoastal` and `touchesMainOcean`.
   - `src/engine/index.ts` already exports everything in `mapgen.ts`.
3. **Repair (changed): same file.** Add `export function validateCities(tiles: Terrain[], positions: Coord[], fixed: readonly number[], layout: CampaignLayout, minSpacing: number, width = MAP_WIDTH, height = MAP_HEIGHT): number`. It follows "The repair, exactly", changes `positions` in place, and returns how many cities ended in a new place. It returns 0 at once when `cityRuleBreaks` is empty.
4. **Use it (changed): `placeCampaignCities`.** After the `settleHomes(...)` line, inside the same `if`: `validateCities(tiles, positions, pair, layout, options.minSpacing, width, height);`. No random numbers are drawn, so nothing else shifts.
5. **Tests.**
   - `tests/mapgen.test.mjs`, small hand-drawn maps: two lone cities on roomy islands end on one island; a lone city on a two-square island leaves it; an odd lone city joins a land with two; a one-square island city stays; a portless land gets a port by the shortest move; fixed cities never move; a map that obeys the rules is unchanged and returns 0.
   - Same file, generated: seeds 1 to 40, three layouts, both densities, standard size. With the test's own flood fill: no break, city count unchanged, no city beside a lake, no two cities closer than 2, homes the same as before the repair. Assert that at least 100 of the 240 maps needed a repair, so the test cannot pass by finding nothing.
   - Existing tests that compare with `placeCampaignCities(..., {settleHomes: false})` may need their expected maps limited to seeds that had no break. Do not loosen an assertion.
   - Golden parity: Islands seed 17 (standard density) changes, so its classic and modern values in `tests/golden-parity.mjs` are recorded again with a comment: "a map change, not a rule change". Continents seed 17 does **not** change; if its values move, stop and find out why.
   - Pinned seeds likely to change (standard size, sparse): Continents 11, 42, 83; Islands 7, 11, 83. Files: `lab-round-steps`, `sight-refresh`, `shared-view-cells`, `classic-inland-production`, `home-company-play`, `sound-cues`, `campaign-ai-policy`, `mapgen`; smokes `match-stats`, `map-art`, `map-screenshots`. Fix by choosing another seed, never by weakening the check.
   - Mutation check, then restore: make `validateCities` return 0 at once; the generated test must fail.
   - Done when: `npm test` passes at 85% lines and 80% branches or better, and `npm run lint` is clean.
6. **Compare and play.**
   - Run the probe again with `--json /tmp/after.json`. Standard size shows 0 breaks; terrain hashes and home positions match on every seed; seeds with no break before are identical.
   - Classic grade 2 against itself, 160 rounds, seeds 3, 7 and 17, three layouts: cities captured, transports built, armies landed, before and after. Report the numbers; a side that captures nothing where it did before must be explained in the PR.
   - Look at three changed maps in Chromium.
7. **Docs and version.** 0.13.43 in `package.json`, `package-lock.json` (two places), `public/play/index.html`, `public/index.html`; a README section saying what happens to old seeds and saves; `docs/ROADMAP.md` item 2; `docs/manual/findings.md`. No interface text changes, so the German sheet is untouched.

### PR 2: smaller sizes and Tiny density (v0.13.44), branch `map/required-rules-small`

1. **`src/engine/mapgen.ts`.** New unexported `settleValidHomes(tiles, positions, chosen, layout, minSpacing, minDistance, width, height): [number, number]`, called by `generateSizedCampaign` and `generateTinyCampaign` in place of their `fairTinyStarts` and `settleSmallerHomes` lines:
   1. Run `fairTinyStarts`, then `settleSmallerHomes`, as now. If `cityRuleBreaks` is empty, return that pair, so maps that obey the rules are identical.
   2. Otherwise `validateCities(..., [], ...)` with no city fixed, then `fairTinyStarts` and `settleSmallerHomes` again, then `validateCities(..., pair, ...)`, because `settleSmallerHomes` can move a city.
2. **Watch for:** both generators retry with other terrain when a step throws. The new code must not make that happen. Check that terrain hashes match on every seed.
3. **Tests.** `tests/map-size.test.mjs`: seeds 1 to 40, Medium, Small and Tiny, three layouts, both densities, no break. The five maps the trial could not fix with homes fixed (listed above) are named cases. The minimum distance cases in that file must still pass. Tiny density: the same check in `tests/tiny-map-round-limit.test.mjs`. Pinned maps likely to change: Small, sparse, Continents 7 (`route-lines`).
4. **Done when:** the probe shows 0 breaks in all 27 settings, or each exception is listed for Edward before merging; mean `startImbalance` is no more than 0.5 above today's in any setting, or the setting is listed; `npm test` and lint pass.
5. Version, README and roadmap as in PR 1; Done notes in this file.

## Risks, and what to check first

| Risk | Check |
| --- | --- |
| Cities gather on fewer lands, so sparse Archipelago feels emptier (8.3 lands with cities become 5.2) | Look at three such maps in PR 1 before merging |
| Games last longer or end sooner | The 160-round comparison in PR 1, step 6 |
| Moved cities stand closer than usual (down to 2 squares) | Count them in the probe and report it |
| Homes on smaller maps end up closer together | `MIN_HOME_DISTANCE` cases in `tests/map-size.test.mjs`. In the trial, 4 maps fell below it when homes were chosen again |
| The trial script and the final code differ | The probe is the judge, not the trial numbers |

## Done notes

### PR 1: standard-size maps (v0.13.43, 2026-12-28)

- Built as planned: `cityRuleBreaks` and `validateCities` in `src/engine/mapgen.ts`, probe `scripts/diagnose-map-rules.mjs`. `moveCityToShore` now takes any city of the land and a list of cities that stay, so the port pass uses it as it is.
- The generated test covers 120 maps (seeds 1 to 20), not 240, to spare the 12-minute CI limit.
- Probe, 600 standard-size maps: 0 break a rule. Against 0.13.42, land, city counts and homes are the same on all 600, and every map that kept the rules is identical. No two cities touch.
- Golden parity: only Islands seed 17 moved, classic and modern, as expected.
- No other pinned test needed a new seed.
- Play, classic grade 2, 160 rounds, seeds 3, 7 and 17, three layouts, both densities (18 games): no side that captured cities before captures none now. Largest differences: Archipelago standard seed 3, Red 7 to 13 cities captured; Continents sparse seed 3, Red 2 to 6 captured and 0 to 3 transports.

### PR 2: smaller sizes and Tiny density (v0.13.44, 2026-12-28)

- Built as planned, with one addition in `settleValidHomes`: where the new homes would be closer than `MIN_HOME_DISTANCE` and the first homes are not, the first homes stay and cities move around them. Without it, Medium sparse Islands 24 and Small sparse Archipelago 57 fell one and two squares short.
- Probe, 2,100 smaller maps: 0 break a rule, including the five the trial could not fix. Land and city counts are the same on all, and every map that kept the rules is identical.
- Homes under the minimum distance: 7 maps, from 17. None is new.
- Mean start imbalance is no more than 0.5 above 0.13.42 in any setting, and lower in most.
- The rules test covers seeds 1 to 20 in all 21 settings, and the five cramped maps by name, all in `tests/map-size.test.mjs`.
- No pinned test needed a new seed.
