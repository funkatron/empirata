# Brittle UI tests → outcome tests (OODA)

Handoff 12-13, item 3. "Brittle tests" in `AGENTS.md`: a refactor that keeps behavior must break no test; a behavior change must break at least one. Today 7 test files read `src/ui/main.ts` as text and match its code with regexes. Renaming a local, reordering two statements, or reformatting a line turns them red, and none of them would notice if the behavior broke in a way the regex still matched.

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
- Out of scope: the regexes on `public/index.html` and `public/styles.css` in the same files. They check static markup and CSS rules, a different brittleness. Recorded as a follow-up, not touched.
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
- `export function undoButtonLabel(o:{graceActive:boolean;nextLabel:string|null;stackDepth:number;cleared:UndoCleared}):{label:string;disabled:boolean|null}`: `graceActive` → `{label:'Undo end turn',disabled:false}`; else `nextLabel` set → `stackDepth>0 ? 'Undo '+nextLabel : 'Undo: restore the previous game'`; else `'Undo unavailable'+why` with `why` from the three cases now at `main.ts:650`. `disabled:null` means "the caller decides" (it also depends on `gameOutcome` and `replacedGame`, which stay in `main.ts`).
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

B5. **CI**: append `smoke/ui-behavior.mjs` to the Chromium step in `.github/workflows/verify.yml:87`; add it to the WebKit step (`:109`) with `EMPIRATA_SMOKE_ENGINE=webkit`.

B6. **Delete the replaced assertions**: `tests/ui-undo-end-turn.test.mjs` main/body checks (UE2–UE14, keep the `html`/`css` ones at `:9-13,51-52`); `tests/ui-observer-status.test.mjs:23-28`; `tests/ui-saved-games.test.mjs:66-70`; `tests/ui-target-card.test.mjs:67-71,113-120,170` (keep the `html` line `:169`); `tests/ui-help.test.mjs:32-35` (keep the table and `Shift+Tab` checks on `helpHtml`); `tests/match-page.test.mjs:19`. Remove each file's `main`/`body` constants once unused.

- **Done when**: `node --test smoke/ui-behavior.mjs smoke/observer.mjs smoke/live-local.mjs smoke/layout.mjs` passes on Chromium locally; `npm test` passes; CI `verify` and `browser-smoke` green. Mutation check, once each, reverted: delete `cancelEndTurnGrace();` from `rememberReplacedGame` → test 5 fails; change `3000` to `30` → test 1 fails; remove the `endTurnGrace` line from `dispatch` → test 4 fails.

### PR C: no source-text tests (`test/no-main-source-tests`)

C1. **MP3 → `tests/ui-module-boundary.test.mjs`**: walk the compiled import graph from `dist/ui/main.js` (parse `import … from '…'` and `import('…')` specifiers, resolve relative paths, recurse); assert no reached module path ends in `multiplayer-match-session.js` or `multiplayer-match-client.js`, and that `multiplayer/multiplayer-match-page.js` (home of `attachLiveMatch`, `src/multiplayer/multiplayer-match-page.ts:293`) is reached. This tests the module boundary, which is the behaviour, so a rename inside a file breaks nothing.
C2. Delete `tests/match-page.test.mjs:42-46` and its `main` constant.
C3. **Guard** in the same file: no `tests/*.mjs` except `ci-scope.test.mjs` and itself reads `src/ui/main.ts`. Message: "Test behaviour, not main.ts text; see AGENTS.md Brittle tests."
- **Done when**: `grep -l "src/ui/main.ts" tests/*.mjs` lists only `ci-scope.test.mjs` and `ui-module-boundary.test.mjs`; `npm test` passes; CI green.

## Follow-ups (not in these PRs)

- Static `index.html` / `styles.css` regexes in the same files (e.g. `tests/ui-undo-end-turn.test.mjs:9-13`, `tests/match-page.test.mjs:9-40`, `tests/ui-target-card.test.mjs:13-18`). Most duplicate layout-smoke outcomes; a separate plan.
- Move `serve()` from `smoke/layout.mjs` and `smoke/a11y.mjs` to `smoke/serve.mjs`.
- UE8 (`refreshSeat` drops the grace period on a server-side turn change) stays untested; needs a fault-injecting match server.
