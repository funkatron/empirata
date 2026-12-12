# Rev 7 Phase 5 — accessibility pass and 0.8.0 (OODA plan)

**December 12, 2026. Done in 0.8.0** (#340–#345, checklist in `docs/ACCESSIBILITY.md`). Step D changed during review: the corner triangle marks the viewer's opponent rather than Red (Edward, 2026-12-12). Covers steps 5.2 and 5.3 of [`rev7-ui-ooda-plan.md`](rev7-ui-ooda-plan.md). Step 5.1 (layout smoke) already runs in CI. Written to the `AGENTS.md` Planning standard: each Act step can be executed without a design decision.

**Goal:** the rev 7 interface meets WCAG 2.2 level AA where a browser wargame can, the gaps that remain are written down, and the version moves to 0.8.0.

**Out of scope:** a light colour scheme (rev 7 is a dark design; `color-scheme:dark` stays); full screen-reader play of the fogged map beyond the cursor readout in step C; text smaller than 12 px (10–11 px labels pass contrast and are a design matter); the regex-on-source UI tests (existing follow-up); any engine or rules change.

**Assumptions:** `main` is at 0.7.78 (`11474d8`). Edward tests on iPad Safari and desktop Chrome. No screen reader is available to the cloud agent, so VoiceOver checks are a manual script for Edward (step E).

## Observe (v0.7.78, measured 2026-12-12)

Method: axe-core 4.14.1 on the built app in Chromium at 390 and 1194 px (default, Help open, Game menu open); token contrast computed from `public/styles.css` and `src/ui/palette.ts`; a keyboard Tab walk; a read of `public/index.html`, `public/styles.css`, `src/ui/main.ts`, `src/ui/panels.ts`, `src/ui/help.ts`, `src/ui/render.ts`.

**Already passing.** Text contrast on solid surfaces (lowest: red player name on `--panel`, 5.88:1). All pointer targets are at least 24 × 24 (2.5.8). No overflow at 320–1440 px or with WCAG text spacing. Reduced motion and reduced transparency are honoured; there is no script-driven animation. Dialogs are native `<dialog>` with names. Panel toggles carry `aria-pressed` plus an underline bar, so state is not colour alone.

| # | Finding | WCAG | Where |
| --- | --- | --- | --- |
| F1 | `#nextUnit` accessible name ("Next unit or city awaiting orders…") does not contain its visible text ("Next 3"). Same for `#undoButton` when disabled ("Nothing to undo" vs "Undo") and `#spectatorSide` (`aria-label` "Spectator viewpoint" vs label "Observe") | 2.5.3 | `main.ts` `syncNextButton`, `syncUndoButton`; `index.html` |
| F2 | No `<h1>`; `.strip` is outside any landmark and has `aria-label` on a plain `div` | 1.3.1, 4.1.2 | `index.html` lines 8, 33 |
| F3 | `<canvas id="map">` has no role; its label describes pointer use only | 4.1.2 | `index.html` line 15 |
| F4 | Opening Help leaves focus on the Help button; the panel is elsewhere in the DOM | 2.4.3 | `main.ts` `setHelpOpen` |
| F5 | Focus ring is the browser default (`outline-color` only, 1 px auto). On the map, the ring (`--highlight` #e6eef3) is 2.89:1 on land and 1.72:1 on sand | 2.4.7, 1.4.11 | `styles.css` line 19 |
| F6 | Field borders use `--line` #3b5263: 2.18:1 on `--bg`, 1.90:1 on `--panel` | 1.4.11 | selects, inputs in the Game menu and panels |
| F7 | Floating panels are 80% `--panel` over the map. Red player names fall to 3.89:1 over sand and 4.41:1 over land | 1.4.3 | `.panel` in `styles.css` |
| F8 | Game menu controls are 32–36 px tall (pass AA, fail the 44 px rule in `AGENTS.md` §6) | project rule | `.game-dialog-body` |
| F9 | The map cannot be fully worked by keyboard: no way to pick a Move To, Patrol or Escort target, or to select a unit, city or enemy that is not awaiting orders. Tab on the map during targeting cancels the order | 2.1.1 | `main.ts` keydown handler, `tapTile` |
| F10 | On the map, owner is shown by colour alone: blue #68c4f1 vs red #f47c73 is 1.35:1 | 1.4.1 | `render.ts` lines 184, 194 |
| F11 | Undo end turn has a fixed 3 s limit that cannot be extended | 2.2.1 | Edward's decision of 2026-12-12 |
| F12 | Console error on static hosting: `GET /match/health` 404 at load | AGENTS §5 | pre-existing, not accessibility |

## Orient

- `AGENTS.md`: one PR per step, branch from fresh `main`, patch bump per user-visible change, `verify` and `browser-smoke` green, Edward's OK to merge, commits as Edward with no agent attribution.
- Layout stability: nothing below adds, removes or resizes shell chrome. Step B changes control heights inside the Game menu dialog only (an overlay, exempt) and includes before/after screenshots.
- Localization: new strings live in one constant per module; no concatenated sentences.
- F11 is not changed. The grace period is a convenience on top of a deliberate action, and in live matches it is bounded by fairness to the opponent. It is recorded in the checklist as a known gap. If Edward wants it adjustable, that is a separate step.
- F12 is deferred: report only.
- New dev dependency: `axe-core` (Deque, MPL-2.0, dev-only, about 600 KB, not shipped). Reason: `AGENTS.md` §8 requires an automated checker, and CI should keep the result from regressing.

## Decide

| Step | PR (branch) | Fixes | Version | Size |
| --- | --- | --- | --- | --- |
| A | Names, landmarks and an axe smoke in CI (`a11y/names-landmarks`) | F1–F4 | 0.7.79 | S |
| B | Focus ring, field borders, panel opacity, Game menu target size (`a11y/focus-contrast`) | F5–F8 | 0.7.80 | S |
| C | Keyboard map cursor (`a11y/map-cursor`) | F9, F3 description | 0.7.81 | M |
| D | Owner marks on the map (`a11y/owner-marks`) — **needs Edward's OK on the look** | F10 | 0.7.82 | S |
| E | Checklist, manual script, 0.8.0 (`release/0.8.0`) | 5.3 | 0.8.0 | S |

Success: `node --test smoke/a11y.mjs` reports zero violations in every state; `tests/ui-contrast.test.mjs` passes; a keyboard-only player can select, order, target, confirm and end a turn; the checklist names what was not tested.

Version bump (every step): `package.json` line 3; `package-lock.json` lines 3 and 9; `public/index.html` `<title>` and the `.brand small` text; a new `## Version x.y.z — title` section at the top of the version list in `README.md` (above line 17).

## Act

Setup for every step: `npm i --prefix /tmp/n24 node@24; export PATH=/tmp/n24/node_modules/.bin:$PATH; npm ci`. Smokes: `export PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome EMPIRATA_SMOKE_ENGINE=chromium EMPIRATA_LAYOUT_ENGINES=chromium EMPIRATA_CAPTURE_DIR=/tmp/cap`. Each step ends with `npm run lint && npm test && node scripts/build-single-file.cjs && node --test smoke/bundle.mjs smoke/ui-load.mjs smoke/observer.mjs smoke/live-local.mjs smoke/layout.mjs smoke/a11y.mjs`, all passing.

### Step A — names, landmarks, axe smoke (0.7.79)

1. **`package.json`, `package-lock.json` (changed).** `npm i -D axe-core@^4.14.1`.
2. **`smoke/a11y.mjs` (new).** Copy `serve()` from `smoke/layout.mjs`. Launch with `launchSmokeBrowser('chromium')` from `smoke/browser.mjs`. Read `node_modules/axe-core/axe.min.js` with `readFile` and inject it with `page.evaluate(source)`. Run `axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']},rules:{'page-has-heading-one':{enabled:true},region:{enabled:true}}})`. One `test()` per viewport `[390,844]` and `[1194,834]`; in each, wait with `page.waitForFunction(()=>document.querySelector('#inspector').children.length>0)`, then check four states: default; Help open (`#helpButton` click); Game menu open (`#gameMenu` click, then set `open` on every `details`); Reports open at 390 (`#toggleReports` click). Assert `violations` is empty; on failure print `id`, `help` and the first target of each. No sleeps.
3. **`.github/workflows/verify.yml` (changed).** Append ` smoke/a11y.mjs` to the `browser-smoke` run line and add "accessibility" to the step name.
4. **`public/index.html` (changed).**
   - Line 8: replace `<strong>EMPIRATA</strong>` with `<h1 class="brand-name"><strong>EMPIRATA</strong></h1>`.
   - Line 15: canvas becomes `<canvas id="map" tabindex="0" role="application" aria-label="Game map" aria-describedby="mapHint"></canvas>` followed by `<p id="mapHint" class="visually-hidden">Tap or click a square to select a unit or city. Use two fingers or a mouse drag to pan. Keyboard: Tab selects the next unit or city awaiting orders, arrow keys move the selected unit, Escape cancels, Shift+Tab leaves the map.</p>`.
   - Line 33: `<div class="strip" aria-label="Map key and turn">` becomes `<section class="strip" aria-label="Map key and turn">`, with the matching `</section>`.
   - `#spectatorSide`: remove `aria-label="Spectator viewpoint"` (the `<label for>` names it).
5. **`public/styles.css` (changed).** Add `.brand-name{margin:0;font:inherit}` and `.visually-hidden{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap;border:0}`.
6. **`src/ui/main.ts` (changed).**
   - `syncNextButton`: label becomes `` total?`Next ${total} awaiting orders: ${units} ${units===1?'unit':'units'}, ${cities} ${cities===1?'city':'cities'}`:'Next: nothing awaiting orders' ``. The name must contain the visible text ("Next 3"), which is why the total comes first. `title` stays `` `${label} (Tab or N)` ``.
   - `syncUndoButton`: the no-undo label becomes `` `Undo unavailable${why}` `` where `why` keeps its two current values and gains a default of `': nothing to undo'` when `undoCleared` is null. The other labels already start with "Undo".
   - `setHelpOpen(open)`: after setting `aria-expanded`, when `open` is true call `el('helpCardTitle').focus({preventScroll:true})`. The Escape and Close paths already return focus to `#helpButton`.
7. **Tests.** `tests/ui-structure.test.mjs` line 126: the strip regex becomes `/<section class="strip"[\s\S]*?<\/section>/`. `tests/undo-reveal.test.mjs` line 69: match `Undo unavailable\$\{why\}`. `index.html` line 40 static `aria-label`/`title` on `#undoButton` become "Undo unavailable: nothing to undo". Add to `tests/ui-structure.test.mjs`: the page has exactly one `<h1`; the canvas has `role="application"` and `aria-describedby="mapHint"`.
8. **Done when:** `node --test smoke/a11y.mjs` prints 2 passing tests and zero violations (today it reports `label-content-name-mismatch`, `page-has-heading-one`, `region`; the markup and label above were trialled against the 0.7.78 build at 320–1194 px and gave zero violations with the header and strip heights unchanged); `smoke/layout.mjs` still passes (the strip is still 32 px tall, header slots unmoved); in a browser, clicking Help puts the focus ring on the Help title.

### Step B — focus ring, borders, opacity, menu targets (0.7.80)

All in **`public/styles.css` (changed)** unless noted.

1. Tokens in `:root`: add `--line-strong:#7d9bb0;--panel-alpha:90%`. Replace the two literal `#7d9bb0` uses (`.topbar #helpButton[aria-expanded="true"]`, `.bottombar .tog[aria-pressed="true"]`) with `var(--line-strong)`.
2. Focus ring: add, after the base `button` rules, `:where(button,select,input,summary,textarea,[tabindex]):focus-visible{outline:2px solid var(--highlight);outline-offset:-2px}`. The inset offset keeps the ring inside the control, so scrolling containers never clip it and nothing moves. Remove `outline-color:var(--highlight)` from the `button:hover,button:focus-visible` and `.game-menu-trigger` rules.
3. Map focus ring: replace `canvas:focus-visible{…}` with `.canvas-holder:has(#map:focus-visible)::after{content:'';position:absolute;inset:0 0 0 var(--dock-w);z-index:1;pointer-events:none;border:2px solid var(--highlight);box-shadow:inset 0 0 0 2px var(--bg)}`. Light line beside dark line: one of the two is at least 3:1 against any map colour.
4. Field borders: add `.panel select,.game-dialog-body select,.game-dialog-body input[type=number],.game-dialog-body #campaignEmail,#leaveLink,#diagnosticsText{border-color:var(--line-strong)}` after the existing rules for those selectors (5.30:1 on `--panel`, 6.09:1 on `--bg`).
5. Panel opacity: in `.panel`, change `color-mix(in srgb,var(--panel) 80%,transparent)` to `color-mix(in srgb,var(--panel) var(--panel-alpha),transparent)`. At 90% the worst case (red name over coast highlight #e3d49c) is 4.66:1. `.status-line` (80%) and `.target-card` (88%) hold no player-coloured text and stay as they are. **Decision (Edward, 2026-12-12):** 90%, and the blur under the panels is removed; the status line and target card keep theirs.
6. Higher contrast: add `@media(prefers-contrast:more){.panel,.status-line,.target-card{background:var(--panel);-webkit-backdrop-filter:none;backdrop-filter:none}}`.
7. Game menu targets: `.game-dialog-body select,.game-dialog-body input[type=number],.game-dialog-body #campaignEmail` `min-height:32px` becomes `min-height:var(--tap)`; add `.game-dialog-body button,.game-submenu>summary{min-height:var(--tap)}`, `.game-submenu>summary{display:flex;align-items:center}` and `.game-dialog-dismiss{min-width:var(--tap);min-height:var(--tap)}`. The dialog body already scrolls.
8. **`tests/ui-contrast.test.mjs` (new).** Read `public/styles.css`, parse the `:root` custom properties with one regex into a map, and import `MAP` from `../dist/ui/palette.js`. Implement `contrast(a,b)` (WCAG relative luminance) and `over(fg,bg,alpha)` (per-channel mix). Assert: `--muted`, `--link`, `--action`, `--warn`, `--player-blue`, `--player-red`, `--player-green`, `--neutral` on `--panel` are ≥ 4.5; the same colours on `over(--panel, MAP.coastHighlight, --panel-alpha)` are ≥ 4.5; `--line-strong` on `--bg`, `--panel`, `--chrome`, `--control` is ≥ 3. What makes it fail: a token change that lowers contrast. It does not fail on renames elsewhere.
9. **`smoke/a11y.mjs` (changed).** Add a test at 1194 px: press Tab until `document.activeElement.id==='gameMenu'` (bounded loop of 10), then assert `getComputedStyle(document.activeElement).outlineStyle==='solid'` and `outlineWidth==='2px'`. Open the Game menu and assert every visible `button, select, input:not([type=file]), summary` inside `#gameMenuDialog` has a bounding height ≥ 44.
10. **Screenshots** (PR body): 1194 px default before/after (panel opacity), Game menu before/after, a focused button, the focused map. Use `EMPIRATA_CAPTURE_DIR=/tmp/cap`.
11. **Done when:** `node --test tests/ui-contrast.test.mjs` passes (fails if `--panel-alpha` is set back to 80%); the new smoke assertions pass; `smoke/layout.mjs` passes unchanged.

### Step C — keyboard map cursor (0.7.81)

One mechanism: a cursor square moved with Shift+arrows; Enter or Space acts on it exactly as a tap does. Because it calls `tapTile`, selection, the stack picker, target placement and confirm-on-second-tap all work without new order code.

1. **`src/ui/map-cursor.ts` (new, no DOM).**
   - `export function cursorKeyDelta(key:string,shift:boolean):Coord|null` — returns null unless `shift`; maps `ArrowUp`→`{x:0,y:-1}`, `ArrowDown`→`{x:0,y:1}`, `ArrowLeft`→`{x:-1,y:0}`, `ArrowRight`→`{x:1,y:0}`, `Q`→`{x:-1,y:-1}`, `E`→`{x:1,y:-1}`, `Z`→`{x:-1,y:1}`, `C`→`{x:1,y:1}` (upper case, as Shift produces).
   - `export function moveCursor(from:Coord,delta:Coord,width:number,height:number):Coord` — adds and clamps to `0..width-1`, `0..height-1`.
   - `export function cursorStart(o:{target:Coord|null;unit:Coord|null;city:Coord|null;center:Coord}):Coord` — first non-null of target, unit, city, else center.
   - `export function describeCell(view:PlayerView,pos:Coord,unitName:(u:{id:string;owner:FactionId;kind:UnitType})=>string):string` — reads `view.cells[pos.y*view.width+pos.x]`, `view.ownUnits` (not aboard) and `view.enemies` at `pos`. Strings come from one `const TEXT` object in this module with `{x}`, `{y}`, `{name}`, `{count}` placeholders filled by a small `fill(template,values)` helper: `"{x}, {y}."`, `"Unexplored."`, `"Land."`, `"Sea."`, `"{owner} city."`, `"Neutral city."`, `"{name}."`, `"{name}, last seen earlier."` (stale enemy), `"{count} units here."` (when more than one). Parts are joined with a space.
2. **`src/ui/palette.ts` (changed).** Add `cursor:'#ffffff'` to `MARK` with the comment "Keyboard map cursor brackets".
3. **`public/index.html` (changed).** After `#mapHint` add `<div id="mapCursorText" class="visually-hidden" role="status" aria-live="polite"></div>`. Append to the `#mapHint` text: " Shift plus arrow keys move a cursor; Enter acts on the cursor square."
4. **`src/ui/main.ts` (changed).**
   - State beside `orderMode`: `let mapCursor:Coord|null=null;`.
   - `function paintMapCursor():void` — return if `!mapCursor`. With `x=mapCursor.x*tileSize-cameraX`, `y=mapCursor.y*tileSize-cameraY`, `leg=tileSize*.3`, draw four corner brackets (two legs each) as one path; stroke it with `MARK.outline` at `lineWidth` 4, then `MARK.cursor` at `lineWidth` 2. Wrap in `ctx.save()`/`ctx.restore()`.
   - `buildRenderParams`: `postPaint` becomes `()=>{paintOrderOverlays(displayUnits);paintPlayerMarkers();paintOrderPreview();paintMapCursor();}`.
   - `function moveMapCursor(delta:Coord):void` — `const w=canvas.clientWidth,h=canvas.clientHeight;` start = `mapCursor??cursorStart({target:orderMode?.target??null,unit:view.ownUnits.find(u=>u.id===selectedUnit)?.position??null,city:view.ownCities.find(c=>c.id===selectedCity)?.position??null,center:{x:Math.floor((cameraX+w/2)/tileSize),y:Math.floor((cameraY+h/2)/tileSize)}})`; `mapCursor=moveCursor(start,delta,view.width,view.height)`; if the cursor square is not wholly inside `0..w`, `0..h` in screen space, call `focus(mapCursor)` (it paints), else `schedulePaint()`; then `el('mapCursorText').textContent=describeCell(view,mapCursor,unitName)`.
   - Keydown handler, placed directly after the `Tab` block and before `if(target.matches('button')…)`: `if(target===canvas){const delta=cursorKeyDelta(ev.key,ev.shiftKey);if(delta){ev.preventDefault();moveMapCursor(delta);return;}if((ev.key==='Enter'||ev.key===' ')&&mapCursor){ev.preventDefault();tapTile(mapCursor);return;}}`.
   - In the existing `Escape` branch, set `mapCursor=null` and `el('mapCursorText').textContent=''` before the existing logic, and make sure `schedulePaint()` runs on the `orderMode` path (`cancelOrderMode` already repaints; confirm, else add it).
   - `canvas` `pointerdown` listener: add `if(mapCursor){mapCursor=null;schedulePaint();}` as its first statement after the mouse-button check.
   - `refresh()`: first line `if(mapCursor&&(mapCursor.x>=view.width||mapCursor.y>=view.height))mapCursor=null;`.
5. **`src/ui/help.ts` (changed).** Append to `PLAY_KEYS`: `['Shift+Arrows','Move the map cursor; Shift+Q E Z C move it diagonally']`, `['Enter','Act on the cursor square like a tap: select, set a target, or confirm it']`. Add the same two rows to the observing key list.
6. **Tests.**
   - `tests/ui-map-cursor.test.mjs` (new, imports `../dist/ui/map-cursor.js`): `cursorKeyDelta` returns null without Shift and for other keys, and the eight deltas with Shift; `moveCursor` clamps at all four edges; `cursorStart` precedence; `describeCell` for an unexplored cell, open sea, own city, a single own unit (name via a stub `unitName`), a stale enemy, and a stack of three (count text). Build views as plain objects in the test.
   - `tests/ui-help.test.mjs`: assert the two new rows appear in the Turns topic for a player.
   - `smoke/a11y.mjs`: keyboard-only test at 1194 px on the default Close Quarters lab. Focus `#map`; press Shift+ArrowRight; wait for `#mapCursorText` to be non-empty; read the cursor coordinates from that text. Click the Selection panel's Move To order button (select it by its accessible name with `page.getByRole('button',{name:/^Move To/})`), focus `#map`, press Shift+ArrowRight twice then Enter; wait for `#targetCard` to be visible; press Enter; wait for `#targetCard` to be hidden and `#orderBanner` hidden. Assert `#inspector` text matches `/Moving to \d+,/` (the order line from `src/ui/inspector-panel.ts`). No pointer events on the canvas, no sleeps.
7. **Done when:** the new unit tests and the keyboard smoke pass; in a browser, Shift+arrows draw white brackets that follow the camera, Enter on an own unit selects it, and Tab still means Next.

### Step D — owner marks on the map (0.7.82) — needs Edward's OK on the look

Rule: owner is shown by a corner mark as well as colour. Blue: no mark. Red: a filled triangle in the tile's top-left corner. Green: a filled square in the top-left corner. Neutral cities: no mark.

1. **`src/ui/map-art.ts` (changed).** `export function drawOwnerMark(ctx:CanvasRenderingContext2D,owner:string|null|undefined,x:number,y:number,tile:number):void` — return when `tile<12` or owner is not `'red'` or `'green'`. `const s=tile*.28,inset=1;` Red: path `(x+inset,y+inset)`, `(x+inset+s,y+inset)`, `(x+inset,y+inset+s)`, closed. Green: `rect(x+inset,y+inset,s*.75,s*.75)`. Fill with `ownerColor(owner)`, then stroke with `MARK.outline` at `lineWidth` 1.
2. **`src/ui/render.ts` (changed).** Call `drawOwnerMark(ctx,c.city.owner,px,py,p.tileSize)` after `drawCity` at line 184, and `drawOwnerMark(ctx,u.owner,px,py,p.tileSize)` after `drawUnit` at line 194, inside the same `globalAlpha` so stale contacts keep a faded mark.
3. **`public/index.html`, `public/styles.css` (changed).** Add to the strip, after the Unexplored key: `<span class="strip-key strip-owner"><i class="key-red"></i>Red</span>`. CSS: `.strip-key .key-red{border:0;background:var(--player-red);clip-path:polygon(0 0,100% 0,0 100%)}` and `@media(max-width:479px){.strip-owner{display:none}}`. Measured: with the key shown the strip overflows at 360 px and fits from 480 px, so it hides below 480 px and the strip stays on one line.
4. **`src/ui/help.ts` (changed).** Add to the Turns topic's "Map controls" sentence: " A corner triangle marks Red's units and cities."
5. **Tests.** `tests/ui-owner-mark.test.mjs` (new): call `drawOwnerMark` with a recording stub context (an object whose `beginPath`, `moveTo`, `lineTo`, `rect`, `closePath`, `fill`, `stroke` push their names into an array). Assert: blue, neutral and null draw nothing; red fills once using `PLAYER.red`; green fills once using `PLAYER.green`; nothing is drawn at `tile=10`. `smoke/layout.mjs` must still report a 32 px strip at every width.
6. **Screenshots** (PR body): the Close Quarters map at 1194 px before/after, and at overview zoom.
7. **Done when:** the unit test passes and a red unit on the map shows a corner triangle that survives a greyscale screenshot.

### Step E — checklist and 0.8.0

1. **`docs/ACCESSIBILITY.md` (new).** Sections: target (WCAG 2.2 AA); how it is checked (`smoke/a11y.mjs`, `tests/ui-contrast.test.mjs`, keyboard smoke); a table of WCAG criteria touched by F1–F10 with the PR that fixed each; **known gaps**: F11 (3 s Undo end turn cannot be extended), dark scheme only, map contents beyond the cursor readout are not exposed to screen readers, Tab on the map means Next so forward Tab leaves the map only when nothing awaits orders (Shift+Tab always leaves; stated in Help and `#mapHint`), no screen reader was run by the agent; **manual script for Edward** (iPad Safari with VoiceOver, and a hardware keyboard): open the page and hear the title and "Game map"; swipe through header, panels, bottom bar and confirm each control's name; open and close Help and the Game menu and confirm focus returns; with a keyboard, Tab to the map, Shift+arrows, Enter on a unit, order Move To, Enter twice, End turn, Undo end turn within 3 s; turn on Reduce Transparency and Increase Contrast and confirm solid panels.
2. **`agents/rev7-ui-ooda-plan.md` (changed).** Mark 5.2 and 5.3 done with PR numbers. **`docs/ROADMAP.md` (changed).** Update the rev 7 paragraph (line 34) to say rev 7 shipped in 0.8.0.
3. **Version 0.8.0** in the five places listed under Decide. README section title: "Version 0.8.0 — Rev 7 interface".
4. **Done when:** `grep -rn "0\.7\.8" package.json package-lock.json public/index.html` prints nothing; CI `verify`, `browser-smoke` and `deploy` are green on `main`; the deployed page title reads "v0.8.0".

## Risks, and what to check first

- **Step A changes strings that source-regex tests pin.** If `npm test` fails, look at `tests/ui-structure.test.mjs`, `tests/undo-reveal.test.mjs` and `smoke/layout.mjs` line 247 (`undo` label) first.
- **`role="application"` on the canvas** tells screen readers to pass keys through. If VoiceOver on iPad stops reading the map's name, fall back to `role="img"` plus the same description; the keyboard handling does not depend on the role.
- **Inset focus ring on small controls.** Check the 24 px coordinate chip (`.xy`) and inline report links by eye; if the ring crowds the text, give those two selectors `outline-offset:1px`.
- **Panel opacity 90% departs from the rev 7 design's 80%.** If Edward prefers 80%, the alternative is a lighter text-only red token for `.pl-red`; the contrast test then checks that token instead.
- **Step C key clash.** Shift+Q/E/Z/C only act while the map has focus, and typing into fields returns earlier in the handler. If a browser reserves Shift+arrow on a focused canvas, check `ev.preventDefault()` runs before the browser default.
- **Step D is a visible change to map art.** It is the only step that alters how the game looks on the map; it can be dropped or redrawn without affecting A–C.
- **axe-core in CI** adds about 10 s to `browser-smoke`. If it proves flaky, the cause is almost always a state not yet rendered; wait on a condition, never add a sleep.
