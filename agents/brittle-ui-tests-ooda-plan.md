# Brittle UI tests → outcome tests (OODA)

Handoff 12-13, item 3; scope widened by Edward 12-13 to the static HTML/CSS regexes (Part 2). "Brittle tests" in `AGENTS.md`: a refactor that keeps behavior must break no test; a behavior change must break at least one. Today 7 test files read `src/ui/main.ts` as text and match its code with regexes. Renaming a local, reordering two statements, or reformatting a line turns them red, and none of them would notice if the behavior broke in a way the regex still matched.

## Observe

Source-text assertions on `src/ui/main.ts` (12-13, `main` at `3186303`). IDs are used in Decide.

| ID | File:line | Asserts (in `main.ts` text) |
| --- | --- | --- |
| MP1 | `tests/match-page.test.mjs:19` | `el('undoButton')…disabled=true` (live match dims Undo) |
| MP2 | `tests/match-page.test.mjs:43` | text contains `attachLiveMatch` |
| MP3 | `tests/match-page.test.mjs:44-45` | text lacks `multiplayer-match-session` / `multiplayer-match-client` |
| HL1 | `tests/ui-help.test.mjs:32-35` | 10 key-handling snippets present, `ev.key==='u'` absent |
| OB1 | `tests/ui-observer-status.test.mjs:24` | `setPlayButton` sets label `Pause`/`Play` |
| OB2 | `tests/ui-observer-status.test.mjs:25` | `+N` label follows `roundsPerAdvance` |
| OB3 | `tests/ui-observer-status.test.mjs:26` | `observerActions` hidden unless `ai-vs-ai` |
| OB4 | `tests/ui-observer-status.test.mjs:27` | live seat disables Play/+N and hides them |
| SG1 | `tests/ui-saved-games.test.mjs:67-69` | New, Load and Import each call `rememberReplacedGame` |
| TC1 | `tests/ui-target-card.test.mjs:68` | End turn disabled while `orderMode` |
| TC2 | `tests/ui-target-card.test.mjs:69` | `#nextRound` click returns in `orderMode` |
| TC3 | `tests/ui-target-card.test.mjs:70,117-119` | prompt strings in `ORDER_PROMPT` |
| TC4 | `tests/ui-target-card.test.mjs:114` | `#directionRing` has a click listener |
| TC5 | `tests/ui-target-card.test.mjs:115-116` | escort halo drawn for `escortCandidates`; filter is "other friendly, not aboard" |
| TC6 | `tests/ui-target-card.test.mjs:170` | adjacent enemy tap opens the Attack preview |
| UE1 | `tests/ui-undo-end-turn.test.mjs:16` | `END_TURN_GRACE_MS=3000` |
| UE2 | `:17-20` | `beginEndTurnGrace` stores resolve/opponent, sets a timer, neither moves nor sends |
| UE3 | `:21-22` | `resolveEndTurn` does nothing once cancelled |
| UE4 | `:23-25` | computer turn runs `advanceLabRound`, clears Undo; lab End turn uses the grace period |
| UE5 | `:29-31` | live End turn goes through the grace period; one `op:'endTurn'` in the file |
| UE6 | `:32-33` | `dispatch` refuses before sending a live command |
| UE7 | `:34-35` | `undo` handles the grace period before the `seated()` return |
| UE8 | `:36` | `refreshSeat` cancels the grace period when the turn is no longer ours |
| UE9 | `:40-42` | `cancelEndTurnGrace` clears the timer, touches no game |
| UE10 | `:43` | Undo / Ctrl+Z undo End turn first |
| UE11 | `:44` | Undo button reads "Undo end turn" during the grace period |
| UE12 | `:48-49` | orders and order previews refused during the grace period |
| UE13 | `:50` | End turn disabled during the grace period |
| UE14 | `:53` | New game / load / import and seat changes cancel the grace period |
| UR1 | `tests/undo-reveal.test.mjs:67-70` | `dispatch` clears Undo after a reveal; button says why |

Already covered by browser smokes (checked against the files):

- `smoke/layout.mjs:189,205-206`: End turn disabled while targeting, back after Cancel (TC1, TC2).
- `smoke/layout.mjs:182`: the order banner shows while targeting (TC3 behaviour; the wording is copy).
- `smoke/layout.mjs:228-250`: ring has 8 buttons, a tap presses Northeast, Cancel removes it (TC4).
- `smoke/layout.mjs:359-365`, `smoke/observer.mjs:178-186`: adjacent enemy tap previews odds without fighting; the card's Attack fights (TC6).
- `smoke/layout.mjs:251-280`: End turn opens the grace period, round unchanged, header/strip/status show Red, Undo reads "Undo end turn", Undo end turn returns the turn (UE2 no-move, UE9, UE11, UE13).
- `smoke/live-local.mjs:133-149`: live End turn waits; an undone End turn is never sent; an expired one is sent exactly once (UE5).
- `smoke/live-local.mjs`: the page boots, joins, leaves and rejoins a match (MP2).
- `smoke/a11y.mjs:140-160`: Shift+Arrows, Enter and Escape drive the map cursor (part of HL1).

Facts the plan relies on (checked 12-13 with a build):

- `makeCloseQuartersLab()` starts with Blue knowing 41 of 6,000 squares, so any Blue army step reveals.
- Close Quarters has 9 Blue units: an aboard-free transport, armies, a carrier, fighters. Escort candidates exist.
- `setOrder` (`src/engine/game.ts:138-141`) rejects an escort target that is the unit itself, another owner's, or aboard. That is the rule TC5 says the UI copies.
- Playwright is 1.65.1, so `page.clock` (fake timers, 1.45+) is available. The grace period uses `window.setTimeout`, which `page.clock.install()` replaces.
- `smoke/layout.mjs` runs every check at 8 viewports × 2 engines. Behaviour checks do not depend on width and should not multiply.

## Orient

- Fidelity: no gameplay change. Every step is test or refactor only; no version bump (no user-visible change).
- `src/ui/map-art.ts` needs `Path2D` at load, so new pure helpers live in their own modules, not in `render.ts` or `main.ts` (as `pick-dim.ts`, `owner-mark.ts`).
- Extracting a helper must not change behavior: `main.ts` calls it in place of the inline code, with the same inputs.
- In scope since 12-13: the regexes on `public/index.html` and `public/styles.css`, and the two other UI source reads (`src/ui/panels.ts` in `ui-structure`, `src/ui/game-menu.ts` in `ui-game-menu`). See Part 2.
- Out of scope: `tests/coastline-diagonal.test.mjs` and `tests/coastline-mask.test.mjs` (25 assertions on `map-art.ts` / `render.ts` text) and `tests/match-client.test.mjs:17` (1 on the client source). Different area (map drawing, protocol); a separate plan.
- Out of scope: moving `serve()` out of `smoke/layout.mjs` and `smoke/a11y.mjs` (follow-up; the new smoke gets its own copy via a shared module only it uses at first).
- Never wait on the wall clock: the new smoke uses `page.clock`, not `empirataEndTurnGraceMs`. Existing smokes that use the override stay as they are.

## Decide

Each ID gets exactly one fate.

| Fate | IDs |
| --- | --- |
| **Drop: already covered** (list above) | MP2, TC1, TC2, TC3, TC4, TC6, UE2, UE5 (incl. "one `op:'endTurn'`": live-local counts the requests), UE9, UE11, UE13 |
| **Unit test on an extracted pure helper** | UR1 → `undo-state.ts`; UE1 → `end-turn-grace.ts`; TC5 → `pick-dim.ts` |
| **Module-boundary test on the compiled import graph** | MP3 |
| **New browser check in `smoke/ui-behavior.mjs`** (one viewport, fake clock) | HL1, OB3, SG1, UE3, UE4, UE6 (local half), UE10, UE12, UE14 (New / Load / Import), UR1 (end to end) |
| **Extend `smoke/observer.mjs`** | OB1, OB2 |
| **Extend `smoke/live-local.mjs`** | MP1, OB4, UE6 (live half: nothing sent during the grace period), UE7, UE14 (Leave during the grace period) |
| **Drop with a recorded reason** | UE8: only reachable if the server reports a turn change the player did not send, or a disconnect during the 3 s window. Neither can be driven without a fault-injecting server. Risk accepted; recorded here and in PR B's body. |

PR split (each PR keeps `npm test` and the Chromium smokes green):

1. **PR A `test/ui-pure-helpers`**: three extractions + unit tests; delete UR1, UE1, TC5 assertions.
2. **PR B `test/ui-behavior-smoke`**: new `smoke/ui-behavior.mjs`, observer and live-local additions, CI wiring; delete the assertions they replace.
3. **PR C `test/no-main-source-tests`**: module-boundary test for MP3, delete the remaining `main.ts` readers, add a guard.

Success: `grep -l "src/ui/main.ts" tests/*.mjs` prints only `tests/ci-scope.test.mjs` (it checks CI path filters, not code) and the new guard test; every row above is either deleted-as-covered or replaced by a test that fails when the behaviour breaks.

Risks, and what to check first if wrong:

- `page.clock.install()` must run before the page's scripts, or `main.ts` keeps the real `setTimeout`. Call it before `page.goto`. If the grace period still fires on real time, check that order first.
- `computerTakesTurn` uses `requestAnimationFrame` then `setTimeout(…,0)`. With a fake clock, `page.clock.runFor(3000)` fires the grace timer; the inner `setTimeout(0)` needs another `runFor(1)` after a frame. Wait on the condition (`#round` text changes), never on time.
- WebKit fake clock and `requestAnimationFrame`: if the WebKit job stalls, check `page.clock` rAF handling there first; keep the new smoke Chromium-only in PRs as for the others.

## Act

Setup per session: `npm i --prefix /tmp/n24 node@24`, `PATH=/tmp/n24/node_modules/.bin:$PATH`, `npm ci`. Smokes: `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome EMPIRATA_SMOKE_ENGINE=chromium EMPIRATA_LAYOUT_ENGINES=chromium`, `npm run build`, then `node --test smoke/<name>.mjs`.

### PR A: pure helpers (`test/ui-pure-helpers`)

A1. **New `src/ui/undo-state.ts`.**
- `export type UndoCleared='combat'|'reveal'|null;`
- `export function undoClearedBy(before:Game,after:Game,drawsBefore:number):UndoCleared` returns `'combat'` if `after.rng.draws!==drawsBefore`, else `'reveal'` if `knowledgeRevealed(before.knowledge[before.active],after.knowledge[before.active],before.active)`, else `null`. Import `knowledgeRevealed` from `../engine/knowledge.js` and the `Game` type from `../engine/types.js`.
- `export function undoButtonLabel(o:{graceActive:boolean;nextLabel:string|null;stackDepth:number;cleared:UndoCleared}):string`: `graceActive` → `'Undo end turn'`; else `nextLabel` set → `stackDepth>0 ? 'Undo '+nextLabel : 'Undo: restore the previous game'`; else `'Undo unavailable'+why` with `why` from the three cases now at `main.ts:650`. Whether the button is disabled stays in `main.ts` (it also depends on `gameOutcome` and `replacedGame`); during the grace period it is enabled.
- `src/ui/main.ts` changes: in `dispatch` (`:622-626`) replace the two `if` tests with `const cleared=undoClearedBy(snapshot,game,draws); if(cleared){undoStack=[];undoCleared=cleared;} else {…push…; undoCleared=null;}`. In `syncUndoButton` (`:642-653`) build label/disabled from `undoButtonLabel`. Delete the local `UndoCleared`-like union if one exists (`grep -n "undoCleared:" src/ui/main.ts`).
- **Tests**: new `tests/ui-undo-state.test.mjs` imports `dist/ui/undo-state.js`. Cases: (a) same game → `null`; (b) Close Quarters, Blue army steps onto uncharted ground → `'reveal'` (reuse the step search from `tests/undo-reveal.test.mjs:36-64`); (c) a draws change → `'combat'` even if also revealed (combat wins); (d) labels: grace → `Undo end turn`/enabled; one stack entry → `Undo move`; replaced game only → `Undo: restore the previous game`; each `cleared` → its `Undo unavailable: …` text.
- Delete `tests/undo-reveal.test.mjs:66-71` (the `dispatch drops Undo…` test) and the `main` read at `:6`.
- **Done when**: `npm test` passes; `grep -c "main.ts" tests/undo-reveal.test.mjs` prints `0`; `smoke/layout.mjs` passes (it exercises Undo after production switch at `:382-405`).

A2. **New `src/ui/end-turn-grace.ts`.**
- `export const END_TURN_GRACE_MS=3000;`
- `export function endTurnGraceMs(override:unknown):number` returns `override` when it is a number `>=0`, else `END_TURN_GRACE_MS`.
- `main.ts:675,681-685`: delete the constant; `endTurnGraceMs()` becomes `endTurnGraceMs((window as unknown as {empirataEndTurnGraceMs?:unknown}).empirataEndTurnGraceMs)` at its one call site (`:707`).
- **Tests**: add to new `tests/ui-end-turn-grace.test.mjs`: `END_TURN_GRACE_MS===3000` (Edward's decision, 12-12); `endTurnGraceMs(undefined)===3000`; `(0)===0`; `(50)===50`; `(-1)===3000`; `('50')===3000`.
- Delete `tests/ui-undo-end-turn.test.mjs:16`.
- *(Done in PR A, 12-13.)* The refactor broke two UE regexes as this plan predicts: the `setTimeout(resolveEndTurn,endTurnGraceMs())` match (UE2) and the `syncUndoButton` body match (UE11). Both are "Drop: already covered", so PR A deletes them instead of PR B.
- **Done when**: `npm test` passes; `npm run lint` clean.

A3. **Escort candidates into `src/ui/pick-dim.ts`.**
- Add `export function escortCandidates<U extends {id:string;aboard?:string|null}>(ownUnits:readonly U[],unitId:string):U[]` returning `ownUnits.filter(u=>u.id!==unitId&&!u.aboard)`.
- `main.ts:1087-1089`: the local `escortCandidates(unit)` becomes `return escortCandidatesOf(view.ownUnits,unit.id)` (import renamed to avoid the clash), or replace the three call sites (`:1048`, `:1084`, `:1189`) directly; pick whichever leaves fewer lines.
- **Tests** in `tests/ui-pick-dim.test.mjs`: (a) excludes the unit itself and aboard units, keeps others; (b) **agreement with the engine**: for every Blue unit `u` in `makeCloseQuartersLab()`, and for every other Blue unit `t`, `escortCandidates(view.ownUnits,u.id).some(c=>c.id===t.id)` equals "`setOrder(game,u.id,{kind:'escort',targetId:t.id})` does not throw". Put one army aboard the transport first (`cargo.aboard=ship.id`, as in `smoke/bundle.mjs:22`) so the aboard case is covered.
- Delete `tests/ui-target-card.test.mjs:115-116`.
- **Done when**: `npm test` passes; the agreement test fails if `!u.aboard` is removed from the helper (try it once locally, then revert).

### PR B: behaviour smoke (`test/ui-behavior-smoke`)

B1. **New `smoke/serve.mjs`**: export `serve()`, a copy of `smoke/layout.mjs:19-31`. Only `ui-behavior.mjs` imports it (switching layout/a11y is a follow-up).

B2. **New `smoke/ui-behavior.mjs`.** One Chromium page per test at 1194×834 (an iPad landscape width already in `VIEWPORTS`), via `launchSmokeBrowser('chromium')` from `smoke/browser.mjs`. Each test: `await page.clock.install()` **before** `page.goto`; collect `pageerror`s and assert none at the end. Helpers: `selectUnitAt(x,y)` via `window.empirataMapPaintProbe.selectMapCell`; `unitSquare()` from `#inspector [data-center]`; `round()` from `#round`. Wait for conditions with `page.waitForFunction`; advance time only with `page.clock.runFor(ms)`.

Tests (one `test()` each; the IDs they replace in brackets):

1. *End turn becomes final after 3 s* [UE4]: End turn, `runFor(2999)`, `#round` unchanged and `#undoEndTurn` visible; `runFor(1)`, wait for `#round` to change; `#undoButton` disabled and its `aria-label` starts with `Undo unavailable`.
2. *Undone End turn never fires* [UE3]: End turn, click `#undoEndTurn`, `runFor(10000)`; `#round` unchanged, `#nextRound` enabled.
3. *Ctrl/⌘+Z undoes End turn* [UE10]: focus the map canvas, End turn, `page.keyboard.press('Control+z')`; `#undoEndTurn` hidden, `#nextRound` enabled, round unchanged.
4. *The turn is closed during the grace period* [UE6 local, UE12]: select the Blue army at 9,25; End turn; press `ArrowUp`; `unitSquare()` still `9,25`. Click `#moveToButton` (rendered in the Selection panel, as `smoke/layout.mjs:180`); `#orderBanner` stays hidden.
5. *Starting, loading or importing a game cancels a pending End turn and keeps the outgoing game* [UE14, SG1]: (a) End turn, `runFor(3001)` + wait, so the game is past round 1 and worth keeping. (b) End turn again; open Game menu → Lab → Close Quarters (`#newGame`); `#undoEndTurn` hidden; `runFor(10000)`; `#round` is `1` (the cancelled timer did not move Red in the new game); `#savedGamesCount` went up by 1. (c) Load that saved row (its Load button in `#savedGamesList`); `#round` shows the kept game's round. The outgoing Close Quarters game is round 1 with no slot, so it is *not* kept (`tests/ui-saved-games.test.mjs:16`): `#savedGamesCount` is unchanged, and Undo still brings it back. (d) `page.setInputFiles('#saveFile', …)` with an export of a round-2 game built in Node (`exportSave(advanceLabRound(makeCloseQuartersLab()))` from `dist/engine/index.js`); the outgoing game appears in the list. Undo after each restores the previous game (`#round` back).
6. *Moving onto uncharted ground clears Undo and says why* [UR1 end to end]: select army 9,25, press an arrow into an unknown square (try the 8 directions until `unitSquare()` changes); `#undoButton` disabled, `aria-label` matches `/^Undo unavailable: /` and differs from the "nothing to undo" one.
7. *Every key in the Help keyboard table does something* [HL1]: rows come from the rendered Help panel (`#helpBody th[scope=row]`), not from a list in the test. For each row, an observable effect: `Tab, N` → focus map, Tab: selected unit changes (`#inspector .selection-title`); `N` the same. `Ctrl+Z` → after an Undo-able production switch, progress restored. `Arrows` → selected army's square changes. `Esc` → selection clears. `Shift+Arrows` → `#mapCursorText` non-empty (as `smoke/a11y.mjs:138-143`). `Enter` → acts on the cursor (reuse a11y's flow). `+ / −` → `window.empirataMapPaintProbe.camera().tileSize` grows / shrinks (as `smoke/layout.mjs:69`). Fail with "no check for row X" if the table gains a row the test does not know. Also: pressing `u` with a unit selected changes nothing (`U is retired`).
8. *Observer controls stay out of a player's game* [OB3]: on load (Close Quarters), `#observerActions` hidden; start Computer vs computer (`#aiVsAiGame`, as `smoke/layout.mjs:140-151`), visible; New game Close Quarters, hidden again.

B3. **`smoke/observer.mjs`** [OB1, OB2]: after the first Play click, `#autoPlay` has `aria-pressed="true"` and `aria-label="Pause"`; after Pause, `"false"`/`"Play"`. Select `#roundSpeed` `10`: `#advanceRoundsLabel` text is `+10`; back to `1`: `+1`.

B4. **`smoke/live-local.mjs`** [MP1, OB4, UE6 live, UE7, UE14 live]: after join, `#undoButton` visible and disabled; `#observerActions` hidden. In the grace-period block (`:133-149`): during the grace period click a production tile and assert no new `/match/commands` request (`sent` unchanged); press `Control+z` and assert `#undoEndTurn` hidden; End turn again, click `#leaveMatch` (confirm if asked), assert `#undoEndTurn` hidden and no `endTurn` sent.

- *(Found while doing B4, 12-13.)* The new live Ctrl+Z check failed: the `keydown` handler in `main.ts` returned for seated players before calling `undo()`, so Ctrl/⌘+Z could not undo End turn in a live match (the button could). The old regex (UE7) read only `undo()`'s body and missed it. Edward: fix in PR B with a 0.8.8 bump. The handler now calls `undo()`, which still returns for seats outside the grace period.

B5. **CI**: append `smoke/ui-behavior.mjs` to the Chromium step in `.github/workflows/verify.yml:87`; add it to the WebKit step (`:109`) with `EMPIRATA_SMOKE_ENGINE=webkit`.

B6. **Delete the replaced assertions**: `tests/ui-undo-end-turn.test.mjs` main/body checks (UE2–UE14, keep the `html`/`css` ones at `:9-13,51-52`); `tests/ui-observer-status.test.mjs:23-28`; `tests/ui-saved-games.test.mjs:66-70`; `tests/ui-target-card.test.mjs:67-71,113-120,170` (keep the `html` line `:169`); `tests/ui-help.test.mjs:32-35` (keep the table and `Shift+Tab` checks on `helpHtml`); `tests/match-page.test.mjs:19`. Remove each file's `main`/`body` constants once unused.

- **Done when**: `node --test smoke/ui-behavior.mjs smoke/observer.mjs smoke/live-local.mjs smoke/layout.mjs` passes on Chromium locally; `npm test` passes; CI `verify` and `browser-smoke` green. Mutation check, once each, reverted: delete `cancelEndTurnGrace();` from `rememberReplacedGame` → test 5 fails; change `3000` to `30` → test 1 fails; remove the `endTurnGrace` line from `dispatch` → test 4 fails.

### PR C: no source-text tests (`test/no-main-source-tests`)

C1. **MP3 → `tests/ui-module-boundary.test.mjs`**: walk the compiled import graph from `dist/ui/main.js` (parse `import … from '…'` and `import('…')` specifiers, resolve relative paths, recurse); assert no reached module path ends in `multiplayer-match-session.js` or `multiplayer-match-client.js`, and that `multiplayer/multiplayer-match-page.js` (home of `attachLiveMatch`, `src/multiplayer/multiplayer-match-page.ts:293`) is reached. This tests the module boundary, which is the behaviour, so a rename inside a file breaks nothing.
- *(Done in PR C, 12-13.)* The page module itself imports `multiplayer-match-client.js`, so "the client is never reached" would be false. The old regexes checked `main.ts`'s own imports, so the test states two facts: `main.js`'s direct imports from `multiplayer/` are only `multiplayer-match-page.js`, and `multiplayer-match-session.js` (server side) is not reachable from the page.
C2. Delete `tests/match-page.test.mjs:42-46` and its `main` constant.
C3. **Guard** in the same file: no `tests/*.mjs` except `ci-scope.test.mjs` and itself reads `src/ui/main.ts`. Message: "Test behaviour, not main.ts text; see AGENTS.md Brittle tests."
- **Done when**: `grep -l "src/ui/main.ts" tests/*.mjs` lists only `ci-scope.test.mjs` and `ui-module-boundary.test.mjs`; `npm test` passes; CI green.

## Part 2: static markup and CSS (added 12-13)

### Observe

Regexes on `public/index.html` / `public/styles.css`, and two other UI source reads, by test. They match the serialized page: attribute order, whitespace, class strings, nested spans. Reordering two attributes or wrapping a line turns them red; a control that renders but cannot be used passes.

| ID | Test (file:line) | What it is about |
| --- | --- | --- |
| H1 | `match-page:9` menu reserves opponent, email, turn-status, copy-seed | ids exist; `#campaignOpponent` disabled without a server |
| H2 | `match-page:17` (css part) live match: Undo dimmed in place, waiting End turn hidden by visibility | CSS rule text |
| H3 | `match-page:28` live match drops import/export/lab from the menu | CSS rule text |
| H4 | `ui-help:48` Help is a panel, not a dialog | button `aria-controls`/`aria-expanded`, panel hidden, no `#helpDialog` |
| H5 | `ui-observer-status:7` Play and +N in the End turn slot, not status line or Overview | markup position, labels |
| H6 | `ui-observer-status:18` strip spinner | markup |
| H7 | `ui-saved-games:61` Saved games disclosure with list and JSON buttons | markup |
| H8 | `ui-target-card:13` preview card overlay, Confirm/Attack/Cancel, hint, direction ring | markup, copy |
| H9 | `ui-target-card:169` Attack button hidden, orange | markup |
| H10 | `ui-undo-end-turn:9` Undo end turn in the status line | markup, `[hidden]` CSS |
| H11 | `ui-undo-end-turn:51-52` `body.turn-ended` visibility rules | CSS rule text |
| S1 | `ui-structure:9` Game menu controls; no Modern AI; defaults; retired ids gone | ids, option values |
| S2 | `ui-structure:37` stack dialog; no static Cancel; `::backdrop` rule | ids, CSS |
| S3 | `ui-structure:45` fog toggle checked by default, label and hint copy | markup, copy |
| S4 | `ui-structure:51` screen-reader names for menu, regions, zoom | markup |
| S5 | `ui-structure:62` panel toggles: `aria-controls`, pressed; Next holds its count | markup |
| S6 | `ui-structure:70` panels in the map holder, titles, Close names, fades; breakpoint in CSS = `panels.ts`; reduced-transparency and contrast-more rules | markup, CSS, `panels.ts` text |
| S7 | `ui-structure:90` Overview `.kv` rows; Show order paths checkbox; cvc/player rows; tap height | markup, CSS |
| S8 | `ui-structure:103` dock head, `panels.ts` dock query and list, 288 px, map narrows, Overview above Reports | markup, CSS, `panels.ts` text |
| S9 | `ui-structure:114` status line contents; Confirm not in it; retired classes gone | markup |
| S10 | `ui-structure:126` strip: map key, round, turn, above the bottom bar | markup |
| S11 | `ui-structure:136` inline PNG favicon | real bytes: already an outcome |
| S12 | `ui-structure:146` one `h1`; map canvas name and description; Observe label | markup |
| G1 | `ui-game-menu:8` current-game callout beside Start new campaign; old hint gone | markup, copy |
| G2 | `ui-game-menu:14` four note sentences, read from `game-menu.ts` text | source text |

Not brittle, kept as they are: `ui-contrast` (computes ratios from CSS token values), `match-server:524` (checks what the server sends), S11 (decodes the PNG).

Already covered by smokes: H6 (`layout.mjs:440-451`), H9 and the Attack button (`layout.mjs:359-365`), H11 (`layout.mjs:272`), Play/+N in the End turn slot (`layout.mjs:432-437`), dock width, map width and Hide dock (`layout.mjs:94-95,312-344`), one panel at a time when narrow (`layout.mjs:291`), fades (`layout.mjs:100`), Next count (`layout.mjs:175`).

Facts: `el(id)` in `main.ts:41` is `getElementById(id)!`, so most missing ids already throw at boot and fail every smoke's `pageerror` check, but not all ids are touched at boot. Playwright 1.65 `emulateMedia` supports `contrast:'more'` but not `prefers-reduced-transparency`. `axe-core` is installed and `smoke/a11y.mjs` runs it.

### Orient

Selectors follow "Brittle tests": role and accessible name first (`getByRole`, `getByLabel`); an element id where the id is the only handle (ids here act as test ids). Never class strings, attribute order or display copy, except where the copy *is* the accessible name.

CSS is tested by its effect in the state it is for (computed style, box, visibility) after reaching that state the way a user does, or by `emulateMedia`. Only where the state cannot be emulated (`prefers-reduced-transparency`) read the rule through the CSSOM (`document.styleSheets`), which ignores whitespace and order, and say why in the test.

### Decide

| Fate | IDs |
| --- | --- |
| **Keep as is** | S11 |
| **Drop: covered by a smoke** | H6, H9, H11 |
| **Drop: copy or visual polish only** (recorded reason) | S3 hint sentence, H8 hint sentence, G1 "old hint gone", S2 `::backdrop` styling (visual; the dialog itself is checked) |
| **Unit test** | G2 → `currentGameNote` |
| **New `smoke/page-structure.mjs`** | H1, H4, H5 (positions), H7, H8 (structure), H10, S1–S10, S12, G1 (note shown) |
| **Extend `smoke/live-local.mjs`** | H2, H3 |

**PR D `test/page-structure-smoke`** (after PR B, which adds `smoke/serve.mjs`).

### Act

D1. **Unit test for G2**, `tests/ui-game-menu.test.mjs`: import `currentGameNote` from `dist/ui/game-menu.js` (check it does not touch the DOM at import; it reads `document` only inside functions, `src/ui/game-menu.ts:5`). For each `CurrentGameKeep` value (`'server'|'device'|'saved'|'undo'`, `src/ui/game-menu.ts:57`): the note contains `Round 7` for `round=7`; the four notes are distinct; `'server'` and `'device'` mention Leave match; `'undo'` mentions Undo. Delete the `source` read and test 2. **Done when** the test fails if two branches return the same string.

D2. **New `smoke/page-structure.mjs`**: `launchSmokeBrowser('chromium')`, `serve()` from `smoke/serve.mjs`, viewport 1194×834 unless a step says otherwise, `pageerror`s collected and asserted empty. One `test()` per row group:

1. *Game menu* [S1, H1, H7, G1, S4 menu part]: `getByRole('button',{name:'Game menu, campaigns and saved games'})` opens the dialog. Inside: `getByRole('region',{name:'Campaign setup, test scenarios, and save files'})`; `getByRole('button',{name:'Start new campaign'})`; `#campaignAiPolicy` option values do not include `modern-experimental`; `#campaignAlgorithm` value `organic-v1`, `#campaignDensity` value `standard`; `#campaignOpponent` disabled (no match server; `live-local` covers enabled); each of `campaignEmail, campaignLayout, campaignSeedSource, campaignSeed, campaignClassicGrade, copyMapSeed, exportMapRecipe, importMapRecipe, testScenariosMenu, savedGamesMenu, savedGamesList, turnStatus, scenarioName, stackDialog, stackChoices, stackTitle` matches exactly one element; `#startSkirmish, #campaignMap, #campaignPreset` match none. Open Lab: `getByRole('button',{name:'Continents · seed 83'})` visible. Saved games: `#savedGamesMenu` is a `<details>` whose summary text starts `Saved games ·`; inside it, buttons named `Export JSON` and `Import JSON` and the `#savedGamesList` list. `#currentGameNote` text is non-empty.
2. *Map and bottom bar names* [S4, S5, S12]: `getByRole('navigation',{name:'Map and turn controls'})`; inside, `getByRole('group',{name:'Zoom'})` with buttons `Zoom out`, `Zoom in`; button `Center`. For `[toggleSelection,selectionCard],[toggleReports,reportsCard],[toggleOverview,overviewCard]`: `aria-controls` equals the panel id, the panel exists, `aria-pressed` is `true` on a first wide visit. `getByRole('heading',{level:1})` count 1, text `EMPIRATA`. `getByRole('application',{name:'Game map'})`: its `aria-describedby` element has non-empty text. `getByLabel('Observe')` is a `select`.
3. *Panels* [S6, S7, H5 Overview part]: for Selection, Reports, Overview: the panel's `closest('.canvas-holder')` is non-null; `getByRole('heading',{name})` inside it; a button named `Close <title>` inside it. Overview contains `#spectatorCard, #gameResult, #cityCount, #labOrderGoals, #roundSpeed` and not `#autoPlay`/`#advanceRounds`; Reports contains `#labMessages` before `#events`. No `.sidebar`. Overview rows: for `Controlled cities, Active units, Visible enemies, Awaiting orders` a visible row with a non-empty value; `Current view` row hidden. `getByLabel('Show order paths')` checked; its label box height ≥ 44. Start Computer vs computer (as `layout.mjs:140-151`): `Current view` visible, `Awaiting orders` hidden.
4. *Breakpoints agree* [S6 `NARROW_QUERY`, S8 `DOCK_QUERY`]: at 699×900 open Selection then Reports: only Reports shows; at 700×900: both show. At 1023×800 with Overview open: `body.docked` false; at 1024×800: true, and Overview's box `y` < Reports' box `y`; `getByRole('group',{name:'Dock'})` holds button `Hide dock`. This replaces the `panels.ts` text reads: if CSS and `panels.ts` disagree, one side of the boundary fails.
5. *High contrast and reduced transparency* [S6]: `emulateMedia({contrast:'more'})`: `.panel`, `#statusLine`, `#targetCard` computed `background-color` equals that of a probe element styled `background:var(--panel)`. Reduced transparency (not emulatable): walk `document.styleSheets` for a `CSSMediaRule` whose `conditionText` includes `prefers-reduced-transparency` and that holds a rule for `.panel` whose `style.background` (or `backgroundColor`) is `var(--panel)`; comment why the CSSOM is used.
6. *Status line and strip* [S9, S10, H10, H5 status part, H8 structure]: `#mapBusy, #mapBusyMeter, #orderBanner, #orderCancel, #statusMessage, #toast, #undoEndTurn` are inside `#statusLine`; `#orderConfirm`, `#autoPlay`, `#advanceRounds` are not; `#mapBusyMeter` has role `progressbar`; `#undoEndTurn` hidden at load. None of `#orderStatus, .map-busy, .map-message, .toolbar, .topstate, .map-key` exists. `getByRole('region',{name:'Map key and turn'})` contains the texts `Land`, `Sea`, `Unexplored` and `#round`, `#stripTurn`; its bottom ≤ the navigation's top. `#targetCard` is inside `.canvas-holder`, has role `group` and an `aria-labelledby` that resolves; inside it, buttons named `Confirm` and `Cancel`. `getByRole('group',{name:'Direction',includeHidden:true})` exists.
7. *Help* [H4]: no `#helpDialog`. `getByRole('button',{name:'Help'})` has `aria-expanded="false"`, its `aria-controls` element is hidden; click: `true`, the panel visible; Escape inside it closes and returns focus to the button (already behaviour in `main.ts:1661`).
8. *Fog toggle* [S3]: start Computer vs computer; `getByLabel('Show entire map beneath fog (75%)')` is checked.

D3. **`smoke/live-local.mjs`** [H2, H3]: while joined, open the Game menu: `#importSave, #exportSave, #importMapRecipe, #testScenariosMenu, #labSection` hidden, `#copyMapSeed` visible; close it. After End turn has been sent (`:148`, `your-turn` gone): `#nextRound` computed `visibility` is `hidden` and its box width > 0 (slot kept); `#turnStatus` visible; `#undoButton` visible and disabled.

D4. **Delete** the replaced assertions: `match-page.test.mjs:9-40` (whole file goes once PR C has removed `:42-46`); `ui-help.test.mjs:48-54`; `ui-observer-status.test.mjs:7-21` (file goes if empty); `ui-saved-games.test.mjs:61-64` and its `html` read; `ui-target-card.test.mjs:13-18,169` and its `html` read; `ui-undo-end-turn.test.mjs` (file goes); `ui-structure.test.mjs`: everything but the favicon test, and the `css`/`panelsSource` reads; `ui-game-menu.test.mjs:8-12`.

D5. **CI**: add `smoke/page-structure.mjs` to the Chromium step (`verify.yml:87`) and the WebKit step (`:109`, `EMPIRATA_SMOKE_ENGINE=webkit`). Extend the PR C guard: no test reads `public/index.html` or `public/styles.css` except `ui-structure` (favicon), `ui-contrast` (tokens) and `match-server` (served page), and no test reads `src/**` except the follow-up allowlist (`coastline-diagonal`, `coastline-mask`, `match-client`) and `ci-scope` (paths only).

- **Done when**: `node --test smoke/page-structure.mjs smoke/live-local.mjs` passes on Chromium; `npm test` passes; CI green. Mutation checks, once each, reverted: swap two attributes on `#helpButton` → nothing fails; remove `aria-label="Zoom in"` → test 2 fails; change `NARROW_QUERY` to `(max-width: 599px)` → test 4 fails; delete the `prefers-contrast:more` rule → test 5 fails.

*(Done in PR D, 12-13.)* Mutation checks: Modern AI offered, `NARROW_QUERY` at 599 px, the contrast-more rule removed, and Zoom in with neither `aria-label` nor `title` each fail a test; reordering `#helpButton`'s attributes, or removing only its `aria-label` from Zoom in (the `title` still names it), fails none, as intended. Emptied files deleted: `match-page`, `ui-observer-status`, `ui-undo-end-turn`; `ui-structure` keeps the favicon test. The guard in `tests/ui-module-boundary.test.mjs` covers `main.ts`, the page and stylesheet sources, and any `src/**/*.ts` text, with the allowlists above.

### Risks

- `getByRole` names depend on icon spans being `aria-hidden`; if a name comes out as `close Close Selection`, fix the markup only if axe agrees it is wrong, else match the name the browser computes and note it.
- WebKit `emulateMedia({contrast})` support: if test 5 fails only on WebKit, check that first.
- Breakpoint test (4) resizes one page; if panel state carries over between sizes, use a fresh page per size.

## Follow-ups (not in these PRs)

- Source-text tests outside the UI shell: `tests/coastline-diagonal.test.mjs`, `tests/coastline-mask.test.mjs` (map art and render), `tests/match-client.test.mjs:17`. A separate plan; the PR D guard allowlists them by name until then.
- Move `serve()` from `smoke/layout.mjs` and `smoke/a11y.mjs` to `smoke/serve.mjs`.
- UE8 (`refreshSeat` drops the grace period on a server-side turn change): covered later without a fault-injecting server. One seat open in two tabs, End turn in the second tab during the first tab's grace period (`smoke/live-local.mjs`; PR F of [`test-follow-ups-ooda-plan.md`](test-follow-ups-ooda-plan.md)).
