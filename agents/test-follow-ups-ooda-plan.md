# Test follow-ups after the brittle-UI-tests work — OODA plan

Edward chose (12-13): **a** plan the `coastline-*` / `match-client` follow-ups, **b** test UE8, **c** move the smokes onto `smoke/serve.mjs`.
Parent plan: [`brittle-ui-tests-ooda-plan.md`](brittle-ui-tests-ooda-plan.md).

## Observe

- **Static servers.** `smoke/serve.mjs` exports `serve()`, used by `smoke/ui-behavior.mjs` and `smoke/page-structure.mjs`. Seven more copies of the same handler (route → `dist/` path, traversal check, content type, 404) live in:
  - `smoke/a11y.mjs`, `smoke/layout.mjs`: a local `function serve()` that returns the server;
  - `smoke/observer.mjs` (two copies, one per test), `smoke/map-paint-timing.mjs`: inline, `await new Promise(done=>server.listen(0,'127.0.0.1',done))`;
  - `smoke/map-screenshots.mjs`, `smoke/capture-production.mjs`: top level, same inline listen.
- **Content types differ.** `serve.mjs`, `a11y`, `layout` and `observer` send `.svg` as `application/octet-stream`. `map-paint-timing`, `map-screenshots` and `capture-production` send `image/svg+xml`. `dist/` holds `.svg` (the terrain atlas, loaded through an `<img>` in `src/ui/map-art.ts:33`), `.jpg`, `.webp` and `.woff2`. Chromium refuses an SVG `<img>` sent as octet-stream, so in the four smokes that use the first group, the terrain atlas never loads: `atlas.onload` never runs, and terrain is drawn from the unrasterized image or the flat-sea fallback.
- **Path filters.** `map-paint-timing.yml`, `map-screenshots.yml` and `capture-production-browser.yml` run on pull requests only when their own smoke or workflow file changes. None of them lists `smoke/serve.mjs`.
- **UE8.** `refreshSeat` (`src/ui/main.ts:1373`) cancels the End turn grace period when a live status says the turn is no longer ours: `if(endTurnGrace!==null&&(!seat.yourTurn||showStatus))cancelEndTurnGrace();`. The parent plan dropped UE8 as needing a fault-injecting server.
- **The seat token is per tab.** `readSeatToken` uses `sessionStorage` (`src/multiplayer/multiplayer-match-client.ts:19`), so a second tab joins only through the seat link. The link can be read from `#leaveLink` in the leave dialog, as `smoke/live-local.mjs:73-78` already does. Two tabs on one seat both get the server's event stream. Ending the turn in one tab pushes `yourTurn:false` to the other. That is a real player situation, and no fault injection is needed.
- **Grace override.** `window.empirataEndTurnGraceMs` (`src/ui/end-turn-grace.ts`) is read per End turn press; `live-local.mjs` sets it with `page.evaluate`.
- **Coastline tests.** `tests/coastline-diagonal.test.mjs` (3 tests) and `tests/coastline-mask.test.mjs` (4 tests) match regexes against `src/ui/map-art.ts` and `src/ui/render.ts`. Between them they assert:
  1. the terrain layer passes all eight neighbours, from known terrain (`observerTerrain`);
  2. the diagonal bits are in the sprite cache key;
  3. a diagonal sea contact carves a cove only when both cardinal neighbours are land;
  4. cove pixels are `xx+yy<=4`, and the cove's rim is `xx+yy===5`;
  5. there are no edge spurs from diagonals;
  6. water pixels are filled from the atlas sea row with `source-in`;
  7. the sprite cache is cleared when the atlas loads;
  8. `imageSmoothingEnabled=false`.
- **Where the logic lives.** `shoreSprite(mask)` (`map-art.ts:61-138`) mixes the pixel geometry (depth table, cove carving, rim pixels) with canvas painting. `drawCoast(ctx,x,y,size,n,e,s,w,ne,se,sw,nw)` builds the mask, and is called once, from `stampTerrainCell` in `render.ts:81-83`, with `seaAt(dx,dy)=code(x+dx,y+dy)===2`. Off-map cells and unknown cells (code `0`) are not sea.
- **match-client.** `tests/match-client.test.mjs:17,120` reads `multiplayer-match-client.ts` to assert it does not import the session. `tests/ui-module-boundary.test.mjs` already proves the session is unreachable from `dist/ui/main.js`. The page imports the client, so a client import of the session would fail that test too.
- **Guard.** `tests/ui-module-boundary.test.mjs` allows exactly `coastline-diagonal`, `coastline-mask` and `match-client` to read `src/**/*.ts`.

## Orient

- No gameplay rule changes. There is no Interstel fidelity impact; the coastline work only restructures code, and pixels must not change.
- Smallest change per PR; every PR keeps `npm test`, lint and the Chromium smokes green.
- **The SVG content-type fix changes what four smokes see** (the atlas starts loading). That is closer to production, but it could reveal a latent failure. If a smoke fails because of it, treat that as a finding: report it, don't paper over it.
- **c was offered as "layout and accessibility"**, but the same copy sits in five more files. Leaving five copies behind keeps the drift that caused the SVG difference, so PR E moves all seven. This widening is stated here and in the PR body.
- **a was chosen as "plan".** The coastline step changes renderer source (`map-art.ts`, `render.ts`), so it waits for Edward's go-ahead (asked as multiple choice when PRs E and F are done). The match-client deletion is test-only and rides in PR F.

## Decide

| PR | Branch content | Success criteria |
|----|----------------|------------------|
| **E** | every static-server smoke uses `smoke/serve.mjs`; `serve.mjs` gains `.svg .jpg .webp .woff2` types; the three path-filtered workflows also trigger on `smoke/serve.mjs` | `grep -l "createServer(" smoke/*.mjs` prints only `smoke/serve.mjs`; Chromium smokes pass; the three path-filtered workflows run on the PR and pass |
| **F** | UE8 check in `smoke/live-local.mjs`; delete the `match-client` regex and its `readFileSync`; drop `match-client` from the guard's allowlist | live-local passes; removing the cancel line in `refreshSeat` makes it fail; adding `import '../multiplayer/multiplayer-match-session.js'` to the client makes `ui-module-boundary` fail |
| **G** (after Edward's OK) | pure `src/ui/coast-shape.ts` + `tests/coast-shape.test.mjs`; atlas-and-cache browser check; delete both coastline tests; empty the guard's allowlist | see Act G |

Risks, and what to check first:

- **E**: an SVG that now loads changes timings in `observer.mjs`, `layout.mjs` and `a11y.mjs`. Check first: rerun the failing smoke with the old content type to confirm it's the SVG change.
- **F**: the second tab's End turn arrives while the first tab's stream is reconnecting. Check first: in the first tab, wait for `body.your-turn` to drop before asserting.
- **G**: pixel output changes. Check first: compare the 256 sprites before and after (Act G3).

## Act

### E — `smoke/serve.mjs` everywhere

1. `smoke/serve.mjs` (changed): replace the type map with a module constant `TYPES={'.js':'text/javascript','.css':'text/css','.html':'text/html','.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.woff2':'font/woff2'}`. `serve()` keeps its signature: `serve():Promise<http.Server>`, listening on `127.0.0.1:0`.
2. `smoke/a11y.mjs`, `smoke/layout.mjs` (changed): delete the local `serve()` and its now-unused imports (`createServer`, `readFile`, `resolve`/`extname`/`sep`, `fileURLToPath` if unused); add `import {serve} from './serve.mjs';`.
3. `smoke/observer.mjs` (changed): in both tests, replace the `root`/`createServer`/`listen` block with `const server=await serve();`. Closing stays `server.close(done)`.
4. `smoke/map-paint-timing.mjs`, `smoke/map-screenshots.mjs`, `smoke/capture-production.mjs` (changed): the same; a top-level `const server=await serve();`.
5. `.github/workflows/map-paint-timing.yml`, `map-screenshots.yml`, `capture-production-browser.yml` (changed): add `'smoke/serve.mjs'` to `pull_request.paths`.
6. Done when:
   - `grep -l "createServer(" smoke/*.mjs` prints `smoke/serve.mjs` only;
   - locally, `node --test smoke/observer.mjs smoke/live-local.mjs smoke/layout.mjs smoke/a11y.mjs smoke/ui-behavior.mjs smoke/page-structure.mjs` passes with `EMPIRATA_SMOKE_ENGINE=chromium EMPIRATA_LAYOUT_ENGINES=chromium`;
   - `node --test smoke/map-paint-timing.mjs` passes;
   - `node smoke/map-screenshots.mjs` exits 0;
   - on the PR, the three path-filtered workflows run and pass.

### F — UE8 and match-client

1. `smoke/live-local.mjs` (changed): a new block at the end of the test's `try`, using a fresh context so its storage is separate. Steps:
   - `const first = await browser.newPage();` `goto(base)`; wait for `body.match-server`.
   - Start a two-player match: `#gameMenu`, `selectOption('#campaignOpponent','human')`, `#startCampaign`; wait for `body.live-match.your-turn`.
   - Read the seat link: `#gameMenu`, `selectOption('#campaignMode','ai-vs-ai')`, `#startCampaign`, wait for `#leaveDialog[open]`, `inputValue('#leaveLink')`, `#leaveCancel`.
   - `const second = await first.context().newPage();` `goto(link)`; wait for `body.live-match.your-turn`.
   - Record `/match/commands` request bodies from `first` in `firstSent`.
   - `first`: set `empirataEndTurnGraceMs=600000`, click `#nextRound`, wait for `#undoEndTurn` visible.
   - `second`: set `empirataEndTurnGraceMs=0`, click `#nextRound`, wait until `body` lacks `your-turn`.
   - `first`: wait until `body` lacks `your-turn` (30 s timeout), then assert:
     - `#undoEndTurn` is hidden ("a turn ended elsewhere drops the pending End turn");
     - `#undoButton` is disabled and its accessible name does not start with "Undo end turn";
     - `firstSent.filter(b=>b.includes('endTurn'))` is empty.
   - Close both pages.
2. `tests/match-client.test.mjs` (changed): delete the test 'the client does not import the session', `clientSource` and the `readFileSync` import if nothing else uses it.
3. `tests/ui-module-boundary.test.mjs` (changed): remove `match-client.test.mjs` from the `src/**/*.ts` allowlist.
4. `agents/brittle-ui-tests-ooda-plan.md` (changed): mark UE8 covered, pointing to this plan.
5. Done when:
   - `npm test` passes;
   - the live-local smoke passes;
   - mutation 1: in `dist/ui/main.js` change `if(endTurnGrace!==null&&(!seat.yourTurn||showStatus))cancelEndTurnGrace();` to a no-op → live-local fails on the `#undoEndTurn` assertion;
   - mutation 2: append `import './multiplayer-match-session.js';` to `dist/multiplayer/multiplayer-match-client.js` → `node --test tests/ui-module-boundary.test.mjs` fails.

### G — coastline outcome tests (waits for Edward)

1. `src/ui/coast-shape.ts` (new, no DOM):
   - Bits: `export const COAST={N:1,E:2,S:4,W:8,NE:16,SE:32,SW:64,NW:128} as const;`
   - `export function coastMaskAt(codes:Uint8Array,width:number,height:number,x:number,y:number):number` — bit set when that neighbour is on the map and `codes[i]===2` (sea).
   - `export const SHORE_SIZE=32;`
   - `export function shoreWaterPixels(mask:number):Uint8Array` — `SHORE_SIZE²` entries, `1` = water. Moves the depth table and the cove carving from `shoreSprite` unchanged.
   - `export type ShoreInk='shallows'|'sand'|'highlight';`
   - `export function shoreRimPixels(mask:number):{x:number,y:number,w:number,h:number,ink:ShoreInk}[]` — the `fillRect` calls of the edge and cove-rim loops, in paint order.
2. `src/ui/map-art.ts` (changed):
   - `drawCoast(ctx,x,y,size,mask:number)` replaces the eight booleans.
   - `shoreSprite(mask)` marks pixels from `shoreWaterPixels`, keeps the atlas `source-in` fill (or `MAP.sea` before the atlas loads), then paints `shoreRimPixels` with `MAP.shallows`/`MAP.sand`/`MAP.coastHighlight`.
   - The cache is still keyed by `mask` and still cleared in `atlas.onload`.
3. Before/after check (not committed):
   - before the change, a scratch Playwright script draws all 256 sprites on the built page and saves their `getImageData` bytes;
   - after the change, it draws them again and compares;
   - all 256 must be byte-equal, with the atlas loaded and before it loads.
4. `src/ui/render.ts` (changed): `stampTerrainCell` calls `drawCoast(layer,px,py,LAYER_TILE,coastMaskAt(codes,width,height,x,y))` and drops `seaAt`.
5. `tests/coast-shape.test.mjs` (new), against `dist/ui/coast-shape.js`:
   - each of the eight neighbour offsets sets exactly its bit;
   - off-map and unknown (`0`) neighbours set no bit;
   - `N` water is exactly `y<depth[x]`;
   - `S`/`W`/`E` are mirrors or transposes of it;
   - `NE` alone gives 15 water pixels in the top-right corner (`xx+yy<=4`), the same for each corner;
   - `NE|N`, `NE|E` and `NE|N|E` add no pixels beyond the cardinal strips (no spurs, no cove);
   - every diagonal-only mask has water only within 5 px of its corners;
   - the cove rim is the 4 pixels with `xx+yy===5`.
6. `smoke/page-structure.mjs` (changed): a test "coast water uses the sea artwork, also when the atlas loads late". Steps:
   - route `**/terrain-atlas.svg` and hold it;
   - load the page;
   - in the page, `import('./ui/map-art.js')`, draw `drawCoast(…,COAST.N)` on a 32×32 canvas and keep pixel (16,1);
   - release the route and wait for `isTerrainAtlasReady()`;
   - draw `drawCoast` again, and `drawTerrain(ctx,'sea',0,0,32,0,0)` on another canvas;
   - assert (16,1) now equals the sea tile's (16,1) (cache cleared, atlas sea row used);
   - assert it differs from the first draw (sanity: not vacuous).
7. Delete `tests/coastline-diagonal.test.mjs` and `tests/coastline-mask.test.mjs`. In `tests/ui-module-boundary.test.mjs` the `src/**/*.ts` allowlist becomes empty.
8. Done when:
   - `npm test` and the smokes pass;
   - Act G3 shows 256 equal sprites;
   - mutation `xx+yy>4` → `xx+yy>5` fails `coast-shape`;
   - mutation `ne&&!n&&!e` → `ne` fails `coast-shape`;
   - removing `shoreCache.clear()` fails the page-structure test.

## Done notes

- **E (#358).** All seven copies moved; 37/37 Chromium smokes. The three path-filtered WebKit workflows ran on the PR and passed.
- **F.** UE8 runs in `smoke/live-local.mjs`, one seat in two tabs. The two Playwright pages need an explicit `browser.newContext()`: a `browser.newPage()` context refuses a second page. Both mutations caught.
- **G (Edward: a, 12-13).**
  - The browser check went into a new `smoke/map-art.mjs` instead of `page-structure.mjs`, because coast drawing is not page structure. It runs in the Chromium and WebKit steps of `verify.yml`.
  - 512 sprites compared (256 masks, before and after the atlas loads): byte-equal before and after the refactor.
  - Mutations caught:
    - `xx+yy>4` → `>5` fails 2 coast-shape tests;
    - an unguarded NE cove fails 1;
    - flat-sea fill fails map-art;
    - no `shoreCache.clear()` fails map-art.
  - **Finding:** Playwright's `waitForFunction` does not await an async predicate. The returned promise counts as truthy, so the wait ends at once (checked: `waitForFunction(async()=>false)` resolves in ~70 ms). `smoke/map-art.mjs` polls instead. The same pattern means two existing waits do not wait: `smoke/observer.mjs:73` (the save holds the final round) and `smoke/capture-production.mjs:123` (the save holds army production). Edward chose (b) to fix them in G: `waitForAsync(page,check,arg,{timeout,what})` in `smoke/browser.mjs` polls the check, and all three smokes use it. When the observer wait expects a round the game never reaches, it now times out after 30 s; before, it passed at once.

## Round 2 (12-13, Edward: "Continue work")

The handoff's Next list is now Edward's (iPad check, mail deploy, branch deletion: the API refused it), or waits for a decision (localization). Two test gaps remain in the same family.

### Observe

- **Fixed sleeps.** "Never wait on the wall clock" (AGENTS.md, Brittle tests). Six sleeps in the smokes wait on time, not a condition:
  - `smoke/live-local.mjs:51` — `waitForTimeout(500)` before a reload, so the local save is written first;
  - `smoke/live-local.mjs:97` — 500 ms after a reload, then asserts the page did not rejoin the match;
  - `smoke/map-paint-timing.mjs:33` — 250 ms for the atlas rebuild;
  - `smoke/observer.mjs:105`, `:122`, `:132` — 200 or 850 ms, then assert the round did not move. The checks are: Pause stops play; playback stops cleanly after a speed change; starting another scenario cancels pending work.
- **Not a sleep:** `smoke/layout.mjs:64` `settled()` re-measures every 150 ms until two measurements agree. That is a poll for a condition, so it stays.
- **Playback timers.** `startRoundPlayback` schedules ticks with `setTimeout` (`0` within a round, `750` between repeats; `src/ui/main.ts:597-609`). The atlas `onload` sets `atlasReady` and dispatches `empirata-terrain-ready` in one task. Its listener (`main.ts:907`) invalidates and repaints synchronously.
- **Local saves.** `loadLocal()` in `dist/engine/index.js` reads the stored local game; `observer.mjs` and `capture-production.mjs` already poll it.
- **Seen damage.** The engine is unit-tested (`tests/seen-damage.test.mjs`), and so is the card text (`attackCardHtml` with `seenHits`). The page glue is not tested: `main.ts:1010` passes `enemy.damageAtLeast` as the defender's damage and as `seenHits`. In Close Quarters a Red submarine sits beside the Blue destroyer (`smoke/layout.mjs:338`). `ui-behavior.mjs` already imports a crafted save through `#saveFile`.

### Decide

| PR | Content | Success criteria |
|----|---------|------------------|
| **H** | the six sleeps become conditions, or the fake clock | no `waitForTimeout` left in the smokes, except the `settled()` poll and the `waitForAsync` interval; observer, live-local and map-paint-timing pass; a broken Pause is still caught |
| **I** | Attack-card check with seen damage, in `smoke/ui-behavior.mjs` | passes; replacing `enemy.damageAtLeast??0` with `0` in `dist/ui/main.js` fails it |

Risk (H): the fake clock also fakes `Date` and `performance`, which `observer.mjs`'s timing checks read. Check first: install the clock with time flowing (no `pauseAt`), so the other subtests run as before, and use `runFor` only where a check needs "nothing more happens".

### Act

**H**

1. `smoke/observer.mjs`, test 'Observer speed, progress and cancellation':
   - `await page.clock.install()` before `page.goto`;
   - replace `waitForTimeout(200|850)` with `await page.clock.runFor(1000)`, which fires every timer due within one second of page time, including a 750 ms repeat;
   - done when the test passes, and a mutated Pause (`autoPlay` click no longer clears `playback` in `dist/ui/main.js`) fails it.
2. `smoke/live-local.mjs:51`: replace the sleep with `waitForAsync(page, async round => (await (await import('/engine/index.js')).loadLocal())?.round === round, Number(localRound), {what: 'the local game to be saved'})`.
3. `smoke/live-local.mjs:97`: replace the sleep with `until(() => document.getElementById('scenarioName').textContent.includes('COMPUTER'))`, then assert. A stored seat token adds `live-match` synchronously at start-up (`connect` sets `activeToken` before its fetch), so "the local game is showing" is the moment to check.
4. `smoke/map-paint-timing.mjs:33`: replace the sleep with `waitForAsync` on `isTerrainAtlasReady()` from `./ui/map-art.js`. WebKit only; its path-filtered workflow runs on the PR.

**I**

5. `smoke/ui-behavior.mjs`, new test 'the Attack card counts the hits you saw, and no more':
   - build `makeCloseQuartersLab()`;
   - find the Red submarine beside the Blue destroyer;
   - set its `damage` to 1 and `knowledge.blue.seenDamage[id]={damage:1,round:game.round}`;
   - import it with `exportSave`, then open the attack through Selection's `[data-attack]`;
   - assert `#targetCardNote` contains "the 1 hit you saw it take", and the Red side reads "Strength 1 of 2".
   - Second case: the same save with the submarine's real damage 1 but no `seenDamage`. The note then says the odds assume it is undamaged, and the Red side reads "up to 2 of 2".

### Done notes (round 2)

- **H.**
  - The clock is installed after the 'All four options' subtest, not before `goto`. Before `goto` it broke that subtest's "one map redraw per completed batch" check, because the fake clock also drives `requestAnimationFrame`.
  - Mutation: Pause that only flips its flag (no `clearTimeout`, no generation bump) fails the `runFor` checks at `observer.mjs:108` and `:125`. The old sleeps catch it too.
  - Removing `pausePlayback()` from `startScenario` is caught by neither the old test nor the new one: another path still cancels the work.
- **I.**
  - The Attack preview test needs `page.clock.runFor(100)`: `ui-behavior.mjs` pauses the clock, and the card opens on the next frame.
  - The note checks are loose (the seen case names "1 hit"; the unseen case names no hits) so copy edits don't break them. The strength numbers carry the rest.
  - Mutation: `const seen = 0` in place of `enemy.damageAtLeast ?? 0` in `dist/ui/main.js` fails it.
