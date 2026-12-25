# Retire the Ellipse generator from play (2026-12-25)

**Observe.** Edward (12-24): "we should retire the ellipse generation from ever being used, except for legacy tests. But we should plan on moving those to the new generator." The game offered Ellipse in three places: the Coastlines choice in More options, the Lab's study maps, and anything that carried an old map's settings forward (a map recipe file, New game on a finished game, the Play fields filled from the game on screen).

**Decide.** Edward chose "Make it Organic, say so" for old recipes and old games.

**Act (v0.13.19).**
- The Coastlines control is removed. `startCampaign` always builds `organic-v1`.
- Study maps (seeds 17, 83, 211) start as Organic, Sparse.
- A request that names Ellipse (old recipe, New game on an old Ellipse game, or Start with the layout and seed shown from an Ellipse game at standard size) builds the Organic map and adds `notice.ellipseRetired` to the status message.
- Saved Ellipse games load and play unchanged. The tooltip on the map name still says what the map on screen was built with.
- Strings: removed `gameMenuDialog.coastlines`, `campaignAlgorithm.organic`, `campaignAlgorithm.ellipse`, `menu.error.generator`; renamed the study heading to `testScenariosMenu.studyMapsSparse`; `menu.moreSummary` no longer names coasts; added `notice.ellipseRetired`.
- The engine is unchanged: `generateEllipseCampaign` stays, and `makeCampaignMap` and the match server still accept `ellipse-v1`.

**Note on the review sheet.** An earlier, interrupted run of this session had already edited the German review sheet for this change (revisions 10 and 11) before any code was committed. This PR uses the wording that run put in the sheet for `notice.ellipseRetired`, and adds the one row it lacked. Sheet revision 12.

## Plan: move the legacy tests to Organic

Not done here. Today `makeCampaignMap` and `scripts/campaign-maps.mjs` default to `ellipse-v1`, so a test that names no generator runs on Ellipse.

1. **Tests that only need "some campaign map"** (about 20 files, for example `report-codes`, `sound-cues`, `match-stats`, `player-view-isolation`, and the smokes `map-art`, `match-stats`, `cvc-autoplay-classic`): name `organic-v1` explicitly, one small PR at a time, fixing any assertion that leaned on an Ellipse map's shape.
2. **Tests whose subject is the computer's play on a known map** (`campaign-study`, `held-out-evaluation`, `ai-generated-campaign`, `classic-*`, golden parity): these pin behaviour to seeds. Moving them means new baselines. Regenerate each fixture on Organic, review the differences as map changes and not rule changes, and keep the modern AI frozen.
3. **Match server tests** (`match-server`, `match-client`, `match-session`): switch their recipes to `organic-v1`; then decide whether the server should refuse or convert an `ellipse-v1` request.
4. **Then flip the defaults** in `resolveMapgenOptions`, `mapRecipeFromCampaign` and `scripts/campaign-maps.mjs` to `organic-v1`.
5. **Last**, keep `generateEllipseCampaign` only for loading old recipes in tests, or delete it and the `ellipse-v1` type if nothing reads it.
