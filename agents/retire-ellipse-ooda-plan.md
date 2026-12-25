# Retire the Ellipse generator from play (OODA)

Edward, 12-24 (`lakeside-cities-2026-12-24.md`, round 2): "the Ellipse generator should be retired from play, kept only for legacy tests, and those tests moved to Organic later." This plan covers the first two parts. One PR, v0.13.19.

## Observe

`main` at `f3f0ed3` (v0.13.18). A player can get an Ellipse map five ways:

| # | Entry point | Code |
| --- | --- | --- |
| E1 | Game menu › More options › Coastlines › "Ellipse · study" | `public/play/index.html` `#campaignAlgorithm`; read in `startCampaign` (`src/ui/main.ts`) |
| E2 | Lab › "Study maps · ellipse · sparse" (seeds 17, 83, 211) | `#studyLayout`, `#studySeed`, `#studyMode`, `#studyStart`; handler in `src/ui/main.ts` |
| E3 | Import map recipe naming `ellipse-v1` | `parseMapRecipe` (`src/engine/map-recipe.ts`) → `applyRecipeToMenu` → `showRecipeInMenu` (`src/ui/game-menu.ts`) sets `#campaignAlgorithm` |
| E4 | Result dialog › New game, after an Ellipse game | `#resultNewGame` handler passes `game.campaignMap.algorithm` to `startCampaign` |
| E5 | A match request carrying `ellipse-v1` | client: `liveMatch.begin({algorithm})` in `startCampaign`; server: `requireRequest` (`src/multiplayer/multiplayer-match-session.ts`) |

Other facts:

- A save stores its tiles and cities, so an Ellipse save loads and plays whatever the menu offers.
- `resolveMapgenOptions` (`src/engine/mapgen.ts`) defaults to `ellipse-v1`. 48 of 57 `makeCampaignMap(` calls in `tests/`, `smoke/` and `scripts/` rely on that default, golden parity among them.
- `makeCampaignMap` already forces `organic-v1` for a smaller size or Tiny density.
- `moreOptionsSummary` (`src/ui/game-menu.ts`) names the coast in the line under More options, through `menu.moreSummary` (English and German).
- Tests on these controls: `tests/ui-game-menu.test.mjs` (two assertions pass `algorithm:'ellipse-v1'`); `smoke/page-structure.mjs` (default value, the "switches Coastlines off" test, "study maps are in Lab"); `smoke/map-screenshots.mjs` (WebKit only; starts its game with the study controls).
- Match tests send `algorithm:'ellipse-v1'` in their requests: `tests/match-session.test.mjs`, `tests/match-server.test.mjs` (two places), `tests/match-client.test.mjs`.
- `tests/german-review.test.mjs` fails until removed, changed and added messages reach the review sheet and `docs/german-review.tsv`.

## Orient

- No rule of the game changes. Golden parity and every engine test must pass untouched.
- "Kept only for legacy tests": the engine keeps `generateEllipseCampaign`, `generateEllipseTerrain`, the `'ellipse-v1'` value of `MapAlgorithm`, and the default in `resolveMapgenOptions`. `parseMapRecipe` and `isMapAlgorithm` keep accepting `ellipse-v1`, because old recipe files must still parse.
- Layout stability: the Coastlines row and the study section are removed for good, not toggled. The rows below Coastlines move up one row once, in this release. A before/after picture of More options goes in the PR.
- Edward's decisions, 12-24:
  - **Study maps: remove the section.** The Play tab with a custom seed covers the need.
  - **Old maps: use Organic instead.** An `ellipse-v1` recipe, and New game after an Ellipse game, start an Organic map with the same layout, seed and density, and a notice says the Ellipse generator was retired.
- Decided here: the match server refuses `ellipse-v1`. The page no longer sends it; a page loaded before the update that does gets the existing "Invalid match request."
- Out of scope: moving the 48 legacy test calls to Organic, changing the engine default, deleting the Ellipse generator, `scripts/` study tools.

## Decide

One retirement rule, in one place: `playAlgorithm(algorithm)` in `src/engine/map-recipe.ts` returns `'organic-v1'` and is the only algorithm the page starts a game with. `wasEllipse(algorithm)` says whether a recorded algorithm was Ellipse (`undefined` counts: old saves carry no field and meant Ellipse).

Success: no control, recipe, replay or match request starts an Ellipse game; an old Ellipse save still loads; the engine suite is unchanged and green.

Risks, and what to check first if wrong:

- Match tests may depend on the Ellipse map of their seed (positions, who sees what). Check: run the four match test files after step 4. If a test needs a particular geometry, build that test's game on Organic and adjust its coordinates from the new map; do not weaken the assertion.
- `smoke/map-screenshots.mjs` cannot run here (WebKit). Check: its edited steps use the same selectors `smoke/page-structure.mjs` exercises in Chromium; CI on `main` runs it.

## Act

Order keeps the build and tests green after each step.

1. **Rule helpers.** `src/engine/map-recipe.ts` (changed): add
   - `export const PLAY_ALGORITHM: MapAlgorithm = 'organic-v1';`
   - `export function wasEllipse(algorithm: MapAlgorithm | undefined): boolean` → `algorithm !== 'organic-v1'`.
   - `export function playRecipe(recipe: MapRecipe): MapRecipe` → `{...recipe, algorithm: PLAY_ALGORITHM}`.
   Exported through `src/engine/index.ts` if that file lists exports by name. Test: `tests/map-recipe.test.mjs` (existing file, or new if none): `wasEllipse(undefined)`, `wasEllipse('ellipse-v1')` true, `wasEllipse('organic-v1')` false; `playRecipe` keeps layout, seed, density and size and sets `organic-v1`; `parseMapRecipe` still accepts an `ellipse-v1` recipe. Done when: `node --test tests/map-recipe.test.mjs` passes.

2. **Page: remove E1 and E2.** `public/play/index.html` (changed): delete the `<label class="option-row">` holding `#campaignAlgorithm`; delete the study heading, the three `option-row` labels (`#studyLayout`, `#studySeed`, `#studyMode`) and `#studyStart`.
   `src/ui/game-menu.ts` (changed): drop `algorithm` from `MoreOptions` and from the `t('menu.moreSummary', …)` arguments; in `syncMoreOptionsSummary` delete the line that disables `#campaignAlgorithm` and the `algorithm:` argument; in `showRecipeInMenu` delete the line that sets `#campaignAlgorithm`.
   `src/ui/main.ts` (changed): remove `'campaignAlgorithm'` from the change-listener id list; delete the `studyStart` listener.
   Catalogs, `src/i18n/en/page.ts` and `src/i18n/de/page.ts`: delete `gameMenuDialog.coastlines`, `campaignAlgorithm.organic`, `campaignAlgorithm.ellipse`, `testScenariosMenu.studyMapsEllipseSparse`, `studySeed.seed`, `studyStart.startStudyMap`, and `gameMenuDialog.layout`, `gameMenuDialog.players`, `campaignMode.userVsComputer`, `campaignMode.computerVsComputer` if the study section was their only use (grep `public/` and `src/` first). `src/i18n/en/ui.ts` and `de/ui.ts`: delete `error.studyMap`; rewrite `menu.moreSummary` without the `{algorithm, select, …}` part and its separator.

3. **`startCampaign` builds Organic only (E1, E4).** `src/ui/main.ts`: replace the `algorithm?: MapAlgorithm` parameter with `retiredEllipse = false` at the end of the list; `chosenAlgorithm` becomes `PLAY_ALGORITHM`; drop the `isMapAlgorithm` check and the line that sets `#campaignAlgorithm`; pass `retiredEllipse` through the `askToLeave` re-call. The closing `uiMessage` appends `t('notice.ellipseRetired')` when `retiredEllipse`. The `#resultNewGame` handler passes `wasEllipse(game.campaignMap.algorithm)` in that position.
   Data flow: `game.campaignMap.algorithm` (saved game) → `wasEllipse` → `startCampaign(..., retiredEllipse)` → `makeCampaignMap(..., {algorithm:'organic-v1', …})` → `game.campaignMap.algorithm==='organic-v1'` and the notice in `#toast`.
   New message `notice.ellipseRetired` (en/de `ui.ts`): "Ellipse maps were retired, so this is an Organic map with the same seed."

4. **Recipes and matches (E3, E5).** `src/ui/main.ts` recipe import: `const recipe=parseMapRecipe(text)`, then `applyRecipeToMenu(playRecipe(recipe))`; the notice is `notice.recipeLoaded` plus `notice.ellipseRetired` when `wasEllipse(recipe.algorithm)`. `liveMatch.begin` sends `algorithm: PLAY_ALGORITHM`.
   `src/multiplayer/multiplayer-match-session.ts`: `requireRequest` accepts only `'organic-v1'`.
   Tests: the four match request fixtures change to `organic-v1`; add to `tests/match-session.test.mjs` "a match request for an Ellipse map is refused" (`assert.throws(…, /Invalid match request/)`).

5. **Tests for the page.**
   - `tests/ui-game-menu.test.mjs`: remove `{algorithm:'ellipse-v1'}` from the "changes with each folded setting" list and the "coastlines have no say" assertion; remove `algorithm` from `OPTIONS`.
   - `smoke/page-structure.mjs`: replace the `#campaignAlgorithm` default check with `count()===0` for `#campaignAlgorithm` and `#studyStart` ("no coast choice and no study maps"); rename the "switches Coastlines off" test to "a smaller map size is named in the summary and starts a game on that grid" and drop its four coast lines; drop "study maps are in Lab".
   - `smoke/ui-behavior.mjs` (new test): import a full save whose `campaignMap` is `{layout:'islands',seed:17}` with no `algorithm` and a decided result, press New game in the result dialog, and expect the scenario tooltip to read `organic-v1` and the toast to carry the retirement notice. A second test loads an `ellipse-v1` recipe through `#recipeFile` and starts: tooltip `organic-v1`, seed 17.
   - `smoke/map-screenshots.mjs`: start its game from Play (Watch, Continents, Sparse, custom seed 83) and build its reference game with `{algorithm:'organic-v1',density:'sparse'}`.
   Done when: `npm test` passes; `node --test smoke/page-structure.mjs smoke/ui-behavior.mjs smoke/layout.mjs smoke/a11y.mjs` pass in Chromium.
   Mutation check: restore `'ellipse-v1'` acceptance in `requireRequest` → the new match test fails; make `playRecipe` return its argument → the recipe smoke fails. Restore both.

6. **German sheet.** `npm run build`, `node scripts/german-review.mjs`, apply the listed deletions, the `menu.moreSummary` rewrite and the `notice.ellipseRetired` row to the review sheet, then `--write`. Done when: `node --test tests/german-review.test.mjs` passes.

7. **Version and docs.** 0.13.19 in `package.json`, `package-lock.json` (lines 3 and 9), `public/play/index.html` title and banner, `public/index.html`; README "Version 0.13.19" section and the "Campaign map generators" paragraph; `docs/manual/findings.md` item 6 ("Still open" → retired from play); this file's Done notes.

## Done notes (12-24, v0.13.19)

- Steps 1 to 7 done as written, with these differences:
  - **Missed in Observe, found in self-review:** `currentMenuRecipe` (`src/ui/game-menu.ts`) also read `#campaignAlgorithm`. Copy seed and Export map recipe use it when a lab game is on screen. `el()` is typed non-null, so `tsc` and lint passed and Export would have failed at run time. It now uses `PLAY_ALGORITHM`; `menu.error.generator` went with it. New smoke: "Export map recipe on a lab game writes the Play fields as an Organic recipe".
  - The notice is one message, `notice.ellipseRetired`, with the start or load notice as its `{notice}` placeholder, so translators order the two sentences.
  - The two browser tests went into `smoke/page-structure.mjs`, beside "New game after a finished campaign", not `smoke/ui-behavior.mjs`.
  - `map-recipe.ts` has `playRecipe` and `wasEllipse` as planned; `tests/map-recipe.test.mjs` already existed.
- The four match test files pass on Organic maps with no other change.
- German sheet: 12 rows deleted, `menu.moreSummary` rewritten, `notice.ellipseRetired` added at the end of Messages. No row had a reviewer's Status, suggestion or comment. `docs/german-review.tsv` records 653 messages.
- Mutation checks on built files, each restored after: the server accepting Ellipse fails the new match test; `playRecipe` returning its argument fails the unit test and the recipe smoke; `startCampaign` building `ellipse-v1` fails both new browser tests.
- Not run here: `smoke/map-screenshots.mjs` (WebKit only). Its start now goes through Play (Watch, Continents, Sparse, seed 83), so its pictures show an Organic map from this version on.
- A baseline `npm test` on `main` before the change was green apart from one failure caused by editing `public/play/index.html` while it ran.

## Duplicate work, resolved (12-24)

Another session opened #442 for the same task while this one was under way. Edward stopped it and asked for the duplicate to be resolved here. #443 is kept, because it follows the two decisions he gave in this session (remove the study maps; Organic instead for old maps). #442 is closed.

- **Taken from #442:** Start also gives the retirement notice when its layout and seed were put in the Play fields from an Ellipse game or recipe (`shownFromEllipse` in `src/ui/game-menu.ts`), in live matches too. The recipe browser test now loads the recipe from the open menu, as a player does, and checks the notice at load and at Start. Mutation check: `shownFromEllipse` always false fails it.
- **Not taken:** #442 kept the study maps as Organic and left the match server accepting `ellipse-v1`.
- **German sheet:** both sessions had edited it. #442 added `testScenariosMenu.studyMapsSparse`; that row is deleted again (it had no reviewer entry). The sheet now matches this branch: 653 messages, sheet revision 13.
- #442's plan for moving the older tests is the list below.

## Follow-ups (not in this PR)

Move the older tests to Organic, then remove the generator (plan from #442, less the match-server step done here):

1. **Tests that only need some campaign map** (about 20 files, for example `report-codes`, `sound-cues`, `match-stats`, `player-view-isolation`, and the smokes `map-art`, `match-stats`, `cvc-autoplay-classic`): name `organic-v1` explicitly, one small PR at a time, fixing any assertion that leaned on an Ellipse map's shape.
2. **Tests whose subject is the computer's play on a known map** (`campaign-study`, `held-out-evaluation`, `ai-generated-campaign`, `classic-*`, golden parity): these pin behaviour to seeds, so moving them means new baselines. Regenerate each fixture on Organic, review the differences as map changes and not rule changes, and keep the modern AI frozen.
3. **Then change the defaults** in `resolveMapgenOptions`, `mapRecipeFromCampaign` and `scripts/campaign-maps.mjs` to `organic-v1`.
4. **Last**, keep `generateEllipseCampaign` only for reading old recipes in tests, or delete it and the `ellipse-v1` type if nothing reads it.

Also: `scripts/diagnose-study-maps.mjs` and `scripts/preview-organic-maps.mjs` still default to or compare with Ellipse.

## Follow-up 1, batch 1 (12-24)

Ten unit test files now name `organic-v1`: `campaign-ai-policy`, `lab-round-steps`, `match-stats`, `move-tracer`, `player-view-isolation`, `report-codes`, `report-render`, `shared-view-cells`, `sound-cues`, `ui-saved-games`. No source change, no version change.

- Nine files pass with only the map named. Layout, seed, density and policy are unchanged.
- `match-stats` leaned on the Ellipse map: on Organic Islands seed 7, Blue captures no city in 160 rounds, so the guard `citiesCaptured>0` failed. The file now plays Continents seed 17, where both sides capture cities, lose units and carry armies. The guard is unchanged. Each watched game is played once per file and handed out as a copy, so the file takes about 30 s where it took about 44 s.
- Mutation check on the built engine, restored after: dropping the combat loss count in `adjudication.js` fails two `match-stats` tests.

Still on the Ellipse default after batches 1 and 2:

- Step 1: nothing. Batch 2 (12-24) named `organic-v1` in `smoke/cvc-autoplay-classic.mjs`, `smoke/map-art.mjs`, `smoke/match-stats.mjs` and `scripts/bench-rounds.mjs`, with layouts and seeds unchanged; all pass in Chromium with no other change. `smoke/page-structure.mjs` keeps its one Ellipse game, which is the subject of "New game after a finished Ellipse game", and now names `ellipse-v1` so it does not depend on the default. `scripts/bench-rounds.mjs` timings for `campaign-continents-cvc-60` are for a different map from this point on.
- Step 3 (done 12-25): `resolveMapgenOptions` defaults to `organic-v1`. `mapRecipeFromCampaign` keeps reading a map with no recorded generator as Ellipse, for old saves, and `scripts/campaign-maps.mjs` keeps its Ellipse default, for the archived research.
- Step 4, replaced: **the generator stays.** `generateEllipseCampaign`, `generateEllipseTerrain` and the `'ellipse-v1'` type remain in the engine for saved games, old recipes, the retirement tests and the archived research. Nothing is left to do in this plan.
- Step 2, group 1 (done 12-25, see the Done notes of `agents/home-land-city-ooda-plan.md`): `alg-ai-004-resign`, `classic-chart-mask`, `classic-chart-search`, `classic-inland-production` now name `organic-v1`. Group 2 (done 12-25): `golden-parity` names `organic-v1`. Still on Ellipse, on purpose, as archived research (Edward, 12-24): `ai-generated-campaign`, `held-out-evaluation`, `campaign-study`.

**Found and not changed: a home city alone on its island.** On standard-size Organic maps a home city is often the only city on its landmass: 26 of 40 Islands seeds, 9 of 40 Continents, 35 of 40 Archipelago (Ellipse: 7, 1 and 34 of 40, on larger islands). On Islands seed 7, grade 2, Blue's island has 51 squares; Blue builds 29 armies and no transport in 160 rounds, and its city first chooses a transport near round 155. Red, with two neutral cities on its land, expands normally. Likely cause, read from `chooseClassicCityProduction` (`src/engine/ai/classic-production.ts`, ALG-AI-002 `0x3490` `[D]`) and not traced: a city building armies keeps building them unless more than five of its armies are near and either no empty land is beside the city or another city also builds armies. With one city, that means armies until the squares beside the city are full. So this looks like the DOS production rule meeting a map shape the Ellipse Islands and Continents maps rarely made. It needs Edward's decision: leave it, or have Organic maps put a neutral city on each home's land.
