# A neutral city on each home's land, then the seed-pinned baselines (OODA)

Edward, 12-24: on Organic maps a home city is often alone on its landmass, and the classic computer then builds only armies for a long time. He chose "Neutral city on home land": Organic maps are to put at least one neutral city on each home's land. He also asked for a plan for step 2 of `agents/retire-ellipse-ooda-plan.md` (moving the seed-pinned baselines to Organic). The map change comes first, because it changes which cities are homes on many seeds, and the baselines should be recorded once.

Status: PR 1 built as v0.13.20, with a 24-square minimum between homes chosen for company; PR 2 built as v0.13.21; PR 3 built as v0.13.22 (branch `map/home-floor`). Step 2 of the Ellipse plan: all five groups done.

## Observe

Facts, with where each comes from.

- **The stall.** Organic Islands seed 7, sparse, classic grade 2, computer vs computer: Blue's home `(4,17)` is the only city on a 51-square island. Blue builds 29 armies and no transport in 160 rounds; its city first chooses a transport near round 155. Red has two neutral cities on its land and expands. (Probe run 12-24; recorded in `agents/retire-ellipse-ooda-plan.md`, "Follow-up 1, batch 1".)
- **Likely cause, read and not traced.** `chooseClassicCityProduction` (`src/engine/ai/classic-production.ts`, ALG-AI-002 `0x3490` `[D]`): a city building armies keeps building them unless more than five of its armies are near and either no empty land is beside the city or another city also builds armies. With one city that means armies until the squares beside the city are full.
- **How starts are chosen now.**
  - Standard size, Organic: `makeCampaignMap` (`src/engine/scenario.ts`) calls `generateOrganicTerrain`, then `placeCampaignCities` (`src/engine/mapgen.ts`). `placeCampaignCities` picks the two cities farthest apart (Chebyshev distance), then `oceanConnectedStarts` keeps that pair if both can reach an ocean port, else the widest pair that can.
  - Smaller sizes and Tiny density: `generateSizedCampaign` and `generateTinyCampaign` call `placeCampaignCities`, then `fairTinyStarts`, which picks the most even pair (`startImbalance`) among ocean-connected pairs at least half as far apart as the widest.
  - `applyCitiesToGame` turns `positions` and `pair` into cities: `pair[0]` is Blue, `pair[1]` is Red (reversed by `swap`).
- **How often a home is alone**, and whether a better pair exists. Measured 12-24 on 60 seeds each, Organic, by a probe that labels land with 8-neighbour steps and tries every pair through `oceanConnectedStarts`:

  | Size | Density | Layout | A home alone | A pair exists where both homes have another city on their land |
  | --- | --- | --- | --- | --- |
  | Standard | Sparse | Continents | 14 | 59 |
  | Standard | Sparse | Islands | 40 | 60 |
  | Standard | Sparse | Archipelago | 52 | 56 |
  | Standard | Standard | Continents | 4 | 60 |
  | Standard | Standard | Islands | 14 | 60 |
  | Standard | Standard | Archipelago | 27 | 60 |
  | Medium | Sparse | Continents | 3 | 60 |
  | Medium | Sparse | Islands | 25 | 56 |
  | Medium | Sparse | Archipelago | 42 | 44 |
  | Medium | Standard | Continents | 1 | 60 |
  | Medium | Standard | Islands | 2 | 60 |
  | Medium | Standard | Archipelago | 7 | 60 |
  | Small | Sparse | Continents | 7 | 59 |
  | Small | Sparse | Islands | 23 | 50 |
  | Small | Sparse | Archipelago | 35 | 36 |
  | Small | Standard | Continents | 0 | 60 |
  | Small | Standard | Islands | 2 | 60 |
  | Small | Standard | Archipelago | 11 | 60 |
  | Tiny | Sparse | Continents | 1 | 59 |
  | Tiny | Sparse | Islands | 11 | 59 |
  | Tiny | Sparse | Archipelago | 25 | 53 |
  | Tiny | Standard | Continents | 1 | 59 |
  | Tiny | Standard | Islands | 6 | 60 |
  | Tiny | Standard | Archipelago | 13 | 60 |

  On the smaller sizes the last column is an upper bound: the probe did not apply the half-of-widest rule of `fairTinyStarts`.
- **Cost in distance.** On standard-size sparse maps, the widest pair with company is closer together than today's pair by a median of 0 (Continents), 9 (Islands) and 24 (Archipelago) squares; the largest loss seen was 74, 54 and 68.
- **Tests that read starts or cities:** `tests/mapgen.test.mjs` ("both homes can reach a city on the same navigable ocean…", determinism for study seeds), `tests/map-size.test.mjs`, `tests/lakeside-cities.test.mjs`, `tests/tiny-map-round-limit.test.mjs`. Golden parity (`tests/golden-parity.mjs`) still runs on Ellipse maps through `scripts/campaign-maps.mjs`, so this change does not move its hashes.
- **Seed-pinned tests still on the Ellipse default** (step 2): `tests/alg-ai-004-resign.test.mjs` (Continents 17), `tests/classic-chart-mask.test.mjs` (Continents 17, grade 2), `tests/classic-chart-search.test.mjs` (Continents 17), `tests/classic-inland-production.test.mjs` (Continents 42, two calls), and the `makeCampaign` callers `tests/ai-generated-campaign.test.mjs`, `tests/held-out-evaluation.test.mjs` (digests in `agents/evaluation/held-out-reconnaissance.json`), `tests/campaign-study.test.mjs`, and `tests/golden-parity.mjs` (`GOLDEN`: four hashes and draw counts, Continents and Islands seed 17, classic and modern, 150 rounds).

## Orient

- No Interstel 2.05 rule changes. The computer's production rule is `[D]` and stays as it is; the map is what changes.
- Only new Organic maps change. Saved games keep their cities and homes. The Ellipse generator is not touched.
- Terrain and city positions do not change in PR 1. Only which two cities are homes changes, and only on seeds where a home is alone today. A seed whose homes both have company keeps its map exactly, as with the lakeside and joined-seas changes.
- A map change is user-visible: patch version bump, README section, and the four places that carry the version.
- Each side must still reach an ocean port (`oceanConnectedStarts`) and, on smaller maps, the starts must stay fair (`fairTinyStarts`).
- Out of scope: any change to the classic or modern computer; the Ellipse generator; adding or moving terrain.

## Decide

**Rule.** A pair of homes *has company* when each home's land (8-neighbour land squares, cities included) holds at least one city that is neither home. Two homes on the same land need one neutral city there.

**PR 1: choose homes with company (v0.13.20).** Where today's pair has company, nothing changes. Otherwise pick, among ocean-connected pairs with company, the widest (standard size) or the most even (smaller sizes), by the existing rules. Where no such pair exists, keep today's pair.

**PR 2: maps where no pair has company (v0.13.21).** PR 1 leaves these as they are: 1 of 60 Continents and 4 of 60 Archipelago at standard size, sparse; on smaller sparse maps up to 24 of 60 (Small Archipelago). Edward, 12-24: **move a city.** The neutral city farthest from both homes moves onto the lone home's land. The city count stays; another part of the map loses a city. (Not chosen: adding a city, or leaving those maps.)

**Then step 2 of the Ellipse plan**, one PR per group, in the order under Act.

Success for PR 1: over 60 seeds per layout at standard size and sparse density, the number of maps with a lone home falls from 14, 40 and 52 to at most 1, 0 and 4; maps whose homes had company are byte-for-byte the same; Islands seed 7 at grade 2 has Blue capturing a city within 160 rounds.

Risks, and what to check first if wrong:

- **Homes end up close together.** Check the separation of the new pair against the old over the 60 seeds. If any pair is closer than half the old distance, list those seeds in the PR for Edward before merging.
- **The new homes are less fair.** On standard size nothing checks fairness today either. On smaller sizes `fairTinyStarts` still ranks by `startImbalance`. Check: `tests/tiny-map-round-limit.test.mjs` and the win-gap figures in README 0.12.23 are not expected to hold exactly; rerun that measurement only if Edward asks.
- **Company exists but the computer still stalls** (for example a neutral city across a long island). Check Islands seed 7 and three more seeds that changed, grade 1 and 2, 160 rounds, with the probe from step 1.
- **Tests pinned to an Organic seed change.** The ten unit files and three smokes moved on 12-24 name Organic seeds 7, 11, 17, 42, 83 and 4242. Run them all; where an assertion leaned on the old homes, choose a seed for that test as `match-stats` did, and leave the assertion alone.

## Act

Each step leaves the build and tests green.

### PR 1 — homes with company

1. **Probe script (new): `scripts/diagnose-home-company.mjs`.**
   - Imports `../dist/engine/index.js`. For each size in `standard, medium, small, tiny`, density in `sparse, standard`, layout in `continents, islands, archipelago`, and seed 1 to 60: `makeCampaignMap(layout, seed, 'ai-vs-ai', false, {algorithm: 'organic-v1', density, size})`.
   - Labels land with an 8-neighbour flood over `game.tiles` (squares that are not `'sea'`), inside the frame.
   - Prints one line per setting: maps built, maps where a home is the only city on its land, and the Chebyshev distance between the homes (median and minimum).
   - With `--play <layout> <seed> <grade>`: plays 160 rounds with `advanceLabRound` and prints `sideStats(game, side)` for both sides.
   - Done when: `npm run build && node scripts/diagnose-home-company.mjs` prints 24 lines, and the standard-size sparse lines read 14, 40 and 52 lone-home maps. Save the output as the "before" table for the PR.

2. **Rule helper (changed): `src/engine/mapgen.ts`.**
   - Add `export function startsHaveCompany(tiles: Terrain[], positions: readonly Coord[], pair: readonly [number, number], width = MAP_WIDTH, height = MAP_HEIGHT): boolean`.
   - Data flow: `floodSizes(tiles, width, height, 'land')` gives `label`; for each home `h` in `pair`, count positions `i` with `i !== pair[0] && i !== pair[1]` and `label[index(positions[i])] === label[index(positions[h])]`; return true when both counts are at least 1.
   - To avoid flooding once per pair, also add the unexported `landCompanyTest(tiles, positions, width, height): (pair: readonly [number, number]) => boolean`, which floods once and returns the test; `startsHaveCompany` calls it.
   - Export `startsHaveCompany` from `src/engine/index.ts` if that file lists exports by name (grep `oceanConnectedStarts` there).
   - Tests, in `tests/mapgen.test.mjs` (changed): three hand-built 12×8 maps given as ASCII rows and turned into `Terrain[]`. (i) two islands, one city each: false. (ii) each island has a second city: true. (iii) both homes and one neutral city on one island: true; both homes alone on one island: false. Also: land that touches only at a corner counts as one land.
   - Done when: `node --test tests/mapgen.test.mjs` passes.

3. **Standard size (changed): `placeCampaignCities` in `src/engine/mapgen.ts`.**
   - After the existing `if (options.requireOceanPorts) pair = oceanConnectedStarts(...)` line, add: `if (options.requireOceanPorts) pair = companionedStarts(tiles, positions, pair, options.minSpacing, width, height);`.
   - New unexported `companionedStarts(tiles, positions, chosen, minSpacing, width, height): [number, number]`:
     1. `const company = landCompanyTest(...)`. If `company(chosen)`, return `chosen`.
     2. For `a` from 0 and `b` from `a + 1`: skip unless `company([a, b])`. Call `oceanConnectedStarts(tiles, positions.slice(), [a, b], minSpacing, width, height)` inside `try`; skip when it throws or returns a different pair. (Pass a copy: that function can move cities.) Keep the pair with the greatest Chebyshev distance; a later pair replaces the best only when strictly farther.
     3. Return the best pair, or `chosen` when there is none.
   - `generateTinyCampaign` and `generateSizedCampaign` also call `placeCampaignCities`; step 4 then re-chooses for them, so their result is decided there.
   - Done when: `node scripts/diagnose-home-company.mjs` shows at most 1, 0 and 4 lone-home maps on the standard-size sparse lines.

4. **Smaller sizes (changed): `fairTinyStarts` in `src/engine/mapgen.ts`.**
   - Build `usable` as now. Then `const company = landCompanyTest(tiles, positions, width, height); const withCompany = usable.filter(u => company(u.pair));` and continue with `withCompany` when it is not empty, else with `usable`. The half-of-widest filter and the sort are unchanged and apply to the list in use.
   - Done when: the probe's Medium, Small and Tiny lines show fewer lone-home maps than the "before" table, and none more.

5. **Tests.**
   - `tests/mapgen.test.mjs` (changed), new test "a home is not alone on its land where the map allows it": for seeds 1 to 30, layouts `continents`, `islands`, `archipelago`, sparse, standard size: build the Organic map; with the test's own 8-neighbour flood, if any pair of cities both has company and passes `oceanConnectedStarts` unchanged, assert the map's homes have company. Assert at least 60 of the 90 maps had such a pair, so the test cannot pass by finding nothing.
   - New test "a map whose homes already had company keeps its homes": Organic Continents seeds 1 to 10, sparse: where the widest ocean-connected pair has company, the homes are that pair.
   - `tests/map-size.test.mjs` (changed), new test "on a smaller map a home has company where a fair pair allows it": sizes `medium` and `small`, seeds 1 to 20, Islands.
   - Engine test of the outcome, in `tests/classic-inland-production.test.mjs` or a new `tests/home-company-play.test.mjs`: Organic Islands seed 7, grade 2, 160 rounds: `sideStats(game, 'blue').citiesCaptured > 0` and the same for Red. This fails on `main` today (Blue captures 0).
   - Run every file moved on 12-24 (`tests/match-stats`, `sound-cues`, `lab-round-steps`, `shared-view-cells`, `move-tracer`, `report-codes`, `report-render`, `player-view-isolation`, `campaign-ai-policy`, `ui-saved-games`; smokes `cvc-autoplay-classic`, `map-art`, `match-stats`, `page-structure`).
   - Mutation check on the built files, restored after: make `companionedStarts` return `chosen` at once → the first new test and the play test fail.
   - Done when: `npm test` passes with coverage at or above 85% lines and 80% branches; the four smokes pass in Chromium.

6. **Version and docs.** 0.13.20 in `package.json`, `package-lock.json` (lines 3 and 9), `public/play/index.html` title and banner, `public/index.html`; README "Version 0.13.20 — A neighbour for every home" with the before and after counts and the share of seeds whose homes changed; `docs/ROADMAP.md` open item 8; `docs/manual/findings.md` if it lists the stall; this file's Done notes. No interface text changes, so the German sheet is untouched; `tests/german-review.test.mjs` must still pass.

7. **PR.** Branch `map/home-company`. The description carries the before and after probe tables, the closest new pairs, and the count PR 2 is for. Merge on Edward's OK.

### PR 2 — move a city onto a lone home's land

Runs only where the pair chosen in PR 1 still lacks company. Everything else keeps its map.

1. **Share the candidate test (changed): `src/engine/mapgen.ts`.** Move the square test out of the candidate loop of `placeCampaignCities` into the unexported `citySquareTest(tiles, layout, requireOceanPorts, width, height): (p: Coord) => boolean`: true when `p` is land, `2 <= x < width - 2`, `2 <= y < height - 2`, coastal unless `layout === 'continents'`, touching the main ocean when coastal and `requireOceanPorts`, and not lakeside when `requireOceanPorts`. `placeCampaignCities` keeps its loop order, its shuffle and its separate lakeside check after the shuffle, so the random stream and every existing map are unchanged. Done when: `node --test tests/mapgen.test.mjs tests/lakeside-cities.test.mjs tests/map-size.test.mjs` pass with no change to those files.

2. **The move (new, unexported): `giveLoneHomesCompany(tiles, positions, pair, layout, minSpacing, width, height): void`** in `src/engine/mapgen.ts`. It changes `positions` in place and keeps every index, so city ids (`generated-<i>`) stay with their slots.
   - `label` from `floodSizes(tiles, width, height, 'land')`. A home is *lone* when no neutral city shares its label.
   - For each home in the order `pair[0]`, `pair[1]`, tested again just before its turn (a move for the first can give the second company when both share one land):
     1. **Donor.** Among neutral cities that are on neither home's land, take the one whose smaller distance to the two homes is greatest (Chebyshev). Ties: the lowest index. If there is none, stop for this home.
     2. **Square.** Among squares with the home's label that pass `citySquareTest`, hold no city, and are at least `spacing` from every city except the donor: take the one farthest from the home. Ties: lowest `y`, then lowest `x`. Try `spacing = minSpacing`, then one less each time down to 2. If none is found at 2, leave this home alone.
     3. `positions[donor] = square`.
   - Call it with `requireOceanPorts` true only: in `placeCampaignCities` after `companionedStarts` (standard size), and in `generateTinyCampaign` and `generateSizedCampaign` after `fairTinyStarts`. In `placeCampaignCities` it must not run for the two smaller-map callers, whose homes are chosen later; add `settleHomes?: boolean` (default true) to its options. When it is false, `placeCampaignCities` skips both `companionedStarts` and `giveLoneHomesCompany`. Those two callers pass `false`, then call `fairTinyStarts` and `giveLoneHomesCompany` themselves, in that order.
   - Tests, in `tests/mapgen.test.mjs`: (i) hand-built map, two one-city islands and a third island with two neutral cities: after the move each home has company, the city count is the same, and the moved city is the one farthest from both homes. (ii) a home on a one-square island: nothing moves and nothing throws. (iii) the moved city is never beside a lake and never closer than 2 to another city. (iv) over seeds 1 to 60, Archipelago, sparse, standard size: the homes have company on every map except those where the lone home's land has no legal square, and the test counts those and asserts the count is at most the number PR 1's probe printed.
   - Mutation check, restored after: make `giveLoneHomesCompany` return at once → tests (i) and (iv) fail.
   - Done when: the probe shows no lone-home map at standard size other than those counted in test (iv); `npm test` passes.

3. **Version and docs.** 0.13.21, the same five places as PR 1; README section naming how many maps per layout move a city; this file's Done notes.

### PR 3 — every standard-size map gets settled homes (v0.13.22)

Edward, 12-25: choose other homes where a lone home's island has no room for a second city, and keep homes at least 24 squares apart on every standard-size map.

Observed on `main` at `462e6b6`, 300 seeds per layout, standard size, sparse:

- Homes under 24 squares apart: Continents 5, 37, 49, 88, 114, 156, 159, 178, 263 (9 to 23 squares). No Islands or Archipelago seed.
- A lone home left: Archipelago 14, 47, 133, 154, 185, 287.
- Standard density: neither.
- **Why the homes are close.** `oceanConnectedStarts` already takes the widest pair that can reach the sea. On these maps the second continent has cities but none is a port, so both homes fall on the one continent that has a port (seed 37: nine cities on the larger land, no port). A higher minimum alone finds no other pair.

Rule. Homes are *settled* when they have company and are at least 24 squares apart. A map whose homes are settled after PR 1 and PR 2 is unchanged. Otherwise look for another pair at least 24 apart that becomes settled when neutral cities move, and take the pair that needs the fewest moves, then the widest. If there is none, keep the PR 2 result.

1. **`src/engine/mapgen.ts` (changed).**
   - Rename `MIN_COMPANIONED_HOME_DISTANCE` to `MIN_HOME_DISTANCE`; it now covers both uses.
   - New unexported `moveCityToShore(tiles, positions, home, pair, layout, minSpacing, width, height): boolean`. Among neutral cities on `home`'s land and squares of that land that pass `citySquareTest`, are coastal and are not lakeside, take the city and square with the shortest distance between them, at `minSpacing` from every other city, then one less each time down to `MIN_MOVED_CITY_SPACING`. Ties: lowest city index, then lowest `y`, then lowest `x`. Move the city; return whether one moved.
   - New exported `settleHomes(tiles, positions, chosen, layout, minSpacing, width, height): [number, number]`. Runs `giveLoneHomesCompany` on a copy; if the homes are settled, writes the copy back and returns `chosen`. Otherwise, for each pair at least 24 apart, widest first, on a fresh copy of the unmoved cities: `moveCityToShore` for each home that cannot reach a port, then `giveLoneHomesCompany`; accept when `oceanConnectedStarts` returns the same pair and the homes have company.
   - `placeCampaignCities` calls `settleHomes` where it called `giveLoneHomesCompany`. The Tiny and sized generators are unchanged.
2. **Tests, `tests/mapgen.test.mjs` (changed).** Hand-drawn: a portless land gains a port and a home. Generated: over 60 seeds of each layout, sparse, homes are at least 24 apart, have company and reach the sea; a map settled before is unchanged; moved cities keep the count, are off lakes and touch no city. The two tests that name Archipelago 14 and 47 as exceptions lose the exceptions.
3. **Version and docs.** 0.13.22 in the usual places; README section; roadmap item 8; Done notes here.

Done when: the probe shows no lone home and no pair under 24 at standard size; `npm test` passes with the golden hashes unchanged. Risk: a moved city ends far from where it was; `moveCityToShore` takes the shortest move for this reason.

### Step 2 of the Ellipse plan — seed-pinned baselines to Organic

After PR 1 (and PR 2 if it changes maps). One PR per group. For each test: name `organic-v1`, run it, and where it fails decide from the failure whether the assertion is about the map or about a rule. A rule must not change; a map-dependent number is recorded again with a comment naming this move.

1. **Classic unit tests on one map:** `tests/alg-ai-004-resign.test.mjs`, `tests/classic-chart-mask.test.mjs`, `tests/classic-chart-search.test.mjs`, `tests/classic-inland-production.test.mjs`. Read each file first: note every coordinate, unit id, round number or count in it and where it came from. `classic-inland-production` passes `requireStartPortOpportunity: false` to get an inland home; on Organic that option also turns off the ocean-port and lakeside rules in `placeCampaignCities`, so check the test still gets an inland home, and pick another seed if not. Done when: the four files pass and each changed number has a comment saying it was re-recorded on Organic.
2. **Golden parity:** `tests/golden-parity.mjs`. Change `runGolden` to pass `algorithm: 'organic-v1'`. Run `node -e` with `runGolden` for the four cases and record the new `hash` and `draws` in `GOLDEN`, each with a comment line in the file's existing style: "v0.13.x: golden parity moved from Ellipse to Organic maps (seed 17). A map change, not a rule change." Before recording, confirm no source file changed in the PR, so the only difference is the map. Keep the old values in the comment, as earlier entries do. Done when: `node --test tests/golden-parity-classic.test.mjs tests/golden-parity-modern.test.mjs` pass.
3. **Study and evaluation:** `tests/ai-generated-campaign.test.mjs`, `tests/campaign-study.test.mjs`, `tests/held-out-evaluation.test.mjs`, with `scripts/campaign-study.mjs`, `scripts/evaluate-ai.mjs`, `scripts/held-out-capture-eval.mjs`, `scripts/compare-reconnaissance.mjs`, `scripts/reconnaissance-fixture.mjs`, `scripts/run-held-out.mjs` and the manifests under `agents/evaluation/`. These hold frozen research baselines for the modern computer. Edward, 12-24: **they stay on Ellipse.** Nothing in this group moves. `scripts/campaign-maps.mjs` keeps `algorithm='ellipse-v1'` as its own default and passes it to the engine by name, so it does not depend on the engine default. The only change here: add a comment at the top of `scripts/campaign-maps.mjs` and of each of the three tests saying the Ellipse maps are kept on purpose as archived research. Tests that use `makeCampaign` for other purposes already name `organic-v1` (`report-codes`, `report-render`, `player-view-isolation`) or do so in group 2 (golden parity).
4. **Defaults** (step 3 of the Ellipse plan): `resolveMapgenOptions` to `organic-v1`, once groups 1 and 2 are merged and `grep -rn "makeCampaignMap(" tests smoke scripts` shows no call that leaves the algorithm out on a standard-size, non-Tiny map. `scripts/campaign-maps.mjs` keeps its Ellipse default (group 3). `mapRecipeFromCampaign` reads a saved game with no algorithm as Ellipse on purpose (`wasEllipse(undefined)` is true); leave that reading as it is.
5. **The generator stays** (this replaces step 4 of the Ellipse plan). `generateEllipseCampaign`, `generateEllipseTerrain` and the `'ellipse-v1'` type remain in the engine for saved games, old recipes, the retirement tests and the archived research. Note this in `agents/retire-ellipse-ooda-plan.md` when group 4 merges.

## Done notes

### PR 1 — homes with company (v0.13.20, 2026-12-24)

- Built as planned: `landCompanyTest`, `startsHaveCompany`, `companionedStarts` and the `withCompany` filter in `fairTinyStarts`, all in `src/engine/mapgen.ts`; probe `scripts/diagnose-home-company.mjs` (it also takes `--seeds <layout>` for one line per seed).
- Probe, 60 seeds, lone-home maps before and after. Standard size, sparse: 14, 40, 52 to 1, 0, 4. Standard size, standard density: 4, 14, 27 to 0, 0, 0. Medium sparse: 3, 25, 42 to 0, 4, 16. Small sparse: 8, 25, 35 to 1, 10, 24. Tiny sparse: 2, 11, 25 to 1, 1, 7. The "before" counts for Small and Tiny differ by one or two from the table under Observe, which came from a different probe.
- No map whose homes had company changed (checked per seed, standard size, sparse, all three layouts).
- **Homes closer than half the old distance** (standard size, sparse; seed, old distance, new distance). Continents: 8 (85, 11). Islands: 7 (91, 37), 11 (84, 34), 24 (95, 46). Archipelago: 12 (74, 27), 14 (71, 16), 15 (75, 26), 19 (90, 42), 21 (81, 34), 24 (79, 39), 25 (69, 25), 34 (84, 27), 39 (74, 34), 46 (71, 32), 47 (80, 12), 48 (87, 19), 54 (80, 36), 56 (74, 36), 57 (93, 44). Listed in the PR for Edward, as the Risks section asks.
- Close homes make short games: classic grade 2 finishes Continents seed 8 in 44 rounds and Archipelago seed 47 in 26. A minimum distance for the new pair is not in the plan; it is a question for Edward.
- Play check, 160 rounds, classic: Islands seed 7 at grade 2, Blue captures 4 cities and builds 4 transports, Red captures 3 (grade 1: 4 and 4). Islands seed 11 at grade 2: 9 and 12.
- Still lone after PR 1, standard size, sparse: Continents 4, 8; Archipelago 8, 14, 31, 41, 47, 48, 60. These are for PR 2.
- **Minimum distance (Edward, 2026-12-25): 24 squares.** `companionedStarts` returns the pair already chosen when its best pair with company is closer than `MIN_COMPANIONED_HOME_DISTANCE` (24, Chebyshev). Standard size only; `fairTinyStarts` keeps its half-of-widest rule. This sends four seeds to PR 2: Continents 8 (11 squares) and Archipelago 14 (16), 47 (12), 48 (19). Lone-home maps, standard size, sparse, are now 2, 0 and 7; medians 71, 69 and 69. The counts in the lines above were measured before the floor. Test: "homes are not moved close together to give them company" (fails with the constant set to 0).
- Not from this PR: Continents seeds 5, 37 and 49 have homes 22, 14 and 23 squares apart on `main` as well (their pair already had company, so `companionedStarts` does not touch it). A question for a later PR if Edward wants a floor for every map.
- The smaller-map test asserts the rule exactly (company wherever an ocean-connected pair with company exists) and does not compare against a count.
- Mutation check: with `companionedStarts` returning `chosen` at once and `fairTinyStarts` ignoring `withCompany`, the three new outcome tests fail; restored after.

### PR 2 — move a city (v0.13.21, 2026-12-25)

- Built as planned, with three differences:
  - `giveLoneHomesCompany` is exported, so the hand-drawn tests can call it (as `startsHaveCompany` is).
  - `citySquareTest` does not test for lakes. `placeCampaignCities` must test lakes after its shuffle to keep every existing map, so `giveLoneHomesCompany` calls `lakesideTest` itself.
  - The two tests from PR 1 that read homes off the finished map now compare against `placeCampaignCities(..., {settleHomes: false})`, because a moved city changes which pairs have company.
- Probe, 60 seeds, lone-home maps before and after. Standard size, sparse: 2, 0, 7 to 0, 0, 2. Medium sparse: 0, 4, 16 to 0, 0, 1. Small sparse: 1, 10, 24 to 0, 0, 1. Tiny sparse: 1, 1, 7 to 0, 0, 1. Standard density: none before or after.
- Maps where a city moved, standard size, sparse: Continents 4, 8; Archipelago 8, 14, 31, 41, 47, 48, 60 (two cities on 8, 41 and 48). No other seed's cities changed (compared per seed against `settleHomes: false`, both densities).
- **Still lone: Archipelago 14 and 47.** Blue's island on seed 14 is three squares, all within one step of the home; Red's on seed 47 is one square. No square is two steps from the home, so nothing moves there. A question for Edward: leave them, or choose other homes on such maps.
- Play check, classic grade 2, 160 rounds, transports built by Blue and Red: Continents 8: 4 and 3 (before: 0 and 3). Continents 4: 4 and 0. Archipelago 48: 5 and 5.
- Mutation check: with `giveLoneHomesCompany` returning at once, four tests fail (the hand-drawn move, the two generated-map tests, the small-map test); restored after.

### Step 2, group 1 — classic unit tests on Organic (2026-12-25)

- `tests/alg-ai-004-resign.test.mjs`, `tests/classic-chart-mask.test.mjs`, `tests/classic-chart-search.test.mjs` and `tests/classic-inland-production.test.mjs` name `organic-v1`. No source file changed and no version bump: tests only.
- Passed with only the map named: all of `alg-ai-004-resign` and `classic-chart-mask`, eight of nine tests in `classic-chart-search`, and the second test of `classic-inland-production`. None of them holds a coordinate, unit id or count from the Ellipse map.
- Two values depended on the map and were recorded again, each with a comment. No rule or assertion changed.
  - `classic-chart-search`, "a winding path longer than the destination's own budget does not count": the game is read at round 100, not 60. On Organic Continents seed 17 the fleets grow later; winding sea paths by round: none to 40, 8 at 50, none at 60, 44 at 70, 282 at 80, 1074 at 90, 954 at 100.
  - `classic-inland-production`, first test: seed 17, not 42. With `requireStartPortOpportunity: false`, Organic Continents seed 42 gives Red a coastal home; seed 17 gives an inland one (so do 86 of seeds 1 to 120).

### Step 2, group 2 — golden parity on Organic (2026-12-25)

- `runGolden` in `tests/golden-parity.mjs` passes `algorithm: 'organic-v1'`. Seed 17, standard density and 150 rounds are unchanged. No source file changed.
- Before recording, the same build was played on both generators. Ellipse gave the four old values exactly, so only the map differs. Organic gave the same values in two runs.

  | Game | Ellipse (old) | Organic (new) |
  | --- | --- | --- |
  | Classic, Continents | `bfec0afbbd04070f`, 17648 draws | `5f6c585fcc891eff`, 20568 draws |
  | Classic, Islands | `44cfa1f0a0285eb0`, 11605 draws | `a93bea45041c7856`, 11810 draws |
  | Modern, Continents | `246472f2c0ae7329`, 90 draws | `1e72281c5c35ec4e`, 50 draws |
  | Modern, Islands | `3833fcb56c28b16f`, 22 draws | `d965788e6af467d6`, 38 draws |

- The new games are as active as the old: both sides build transports, land armies, capture cities and lose units in all four, and none ends before round 150.

### Decided for a later map PR (Edward, 2026-12-25)

- **Tiny islands.** Where a lone home's land has no room for a second city (standard size, sparse: Archipelago seeds 14 and 47), choose other homes.
- **Minimum distance on every standard-size map.** The 24-square minimum also applies where the homes already had company (standard size, sparse: Continents seeds 5, 37 and 49, at 22, 14 and 23 squares).
- Neither should move the golden values: those games use standard density, where over 60 seeds no home is alone and the closest homes are 47 squares apart.

### PR 3 — every standard-size map gets settled homes (v0.13.22, 2026-12-25)

- Built as planned: `settleHomes` (exported) and `moveCityToShore` in `src/engine/mapgen.ts`; `MIN_HOME_DISTANCE` replaces `MIN_COMPANIONED_HOME_DISTANCE`.
- 300 seeds per layout, standard size, both densities: no lone home and no pair under 24 squares. Before: 9 Continents maps with close homes and 6 Archipelago maps with a lone home, all sparse.
- Compared with `main` at `462e6b6` (tiles, cities and homes): only those 15 maps differ. Medium, Small and Tiny: none of 60 seeds differs in any layout or density.
- Changes, as seed (old distance, new distance, longest city move):
  - Continents: 5 (22, 87, 1), 37 (14, 70, 1), 49 (23, 92, 1), 88 (20, 82, 2), 114 (9, 92, 1), 156 (10, 65, 3), 159 (15, 70, 1), 178 (21, 80, 1), 263 (18, 81, 1).
  - Archipelago: 14 (71, 46, 47), 47 (80, 74, 70), 133 (90, 52, 71), 154 (88, 84, 41), 185 (75, 68, 59; two cities), 287 (83, 64, 48).
- Cost: 7 to 113 ms on the 15 maps here; other maps leave after the first check.
- `touchesMainOcean` answers true for an inland square ("lake-port rule N/A"), so a port test must ask `isCoastal` first. The first build missed this and settled no Continents map.
- Play check, classic grade 2, 160 rounds. Continents 37: on `main` the game ended in round 81 after two captures; now it runs all 160 rounds with 6 and 5 captures. Neither side builds a transport in that time; why was not traced. Archipelago 14: Blue lands 23 armies (8 on `main`).
- Left alone: Medium, Small and Tiny sparse Archipelago, one lone home each in 60 seeds. Edward's decision was for standard-size maps.

### Step 2, groups 3 to 5 — the archived research, the engine default, the generator (2026-12-25)

- One PR, two commits, because group 3 is comments only.
- Group 3: `scripts/campaign-maps.mjs`, `tests/ai-generated-campaign.test.mjs`, `tests/campaign-study.test.mjs` and `tests/held-out-evaluation.test.mjs` say that their Ellipse maps are archived research and stay.
- Group 4: `resolveMapgenOptions` defaults to `organic-v1`. No version bump: the game, the match server and the map recipes name the generator themselves, so nothing a player sees changes.
- Calls checked by matching parentheses, so calls over several lines count too. One standard-size call named no generator: `tests/map-size.test.mjs`, "The standard size is the original 100x60 and records no size". It checks only the width, the height and the size field. The rest name a generator, or use a smaller size or Tiny density, which are always Organic.
- New tests: a campaign map that names no generator is Organic (`tests/mapgen.test.mjs`); a saved game that records no generator is still read as Ellipse (`tests/map-recipe.test.mjs`).
- Group 5: the generator stays; noted in `agents/retire-ellipse-ooda-plan.md`.
