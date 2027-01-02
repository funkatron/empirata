# Empirata: unit symbols, implementation plan (January 2, 2027)

**Tier:** Standard. Display only: no game rule, save format, setting or match message changes.

**Status:** approved by Edward on January 2, 2027 (Gate 1), with the answers in section 2.

| What | Where |
| --- | --- |
| Approved look | [`docs/design/units/`](../docs/design/units/README.md) |
| Artboards | https://claude.ai/artifact/7DqMzYNfgfX5qGbCgm3tHP, pages **Panel icons (new)** and **Map states (new)**; the drawings are on **The whole set, chosen** |
| Drawing data and prototype painter | [`docs/design/units/prototype.md`](../docs/design/units/prototype.md) ("the data doc"; not reviewed) |
| Repository | `meadestreet/empirata`, `main` at `e7a8033`, version 0.13.61 |

## 1. Goal

Give every unit and the port a modern icon, on the map and in the panels, and show realistic symbols when the map is zoomed in to 96 points per square or more.

**Out of scope:** the unit portraits, terrain, fog, the opponent triangle, stack count, selection frames, cargo mark, colors, sounds, rules, website pictures (painted terrain pull request H retakes them), and every label. No new text, so no localization work.

## 2. Decisions

**Made by Edward, January 1, 2027**

1. Three forms by square size: tiny below 20, flat from 20, realistic from 96.
2. The drawings: army D, transport B, destroyer A, the drafts of the other five, city E, port H with the tower crane. The flat city icon stays.
3. Full player colors. From 96, a symbol fills its square.
4. A unit in a city: from 96 the city is full size and dimmed behind it; below 96 it stays as today.
5. Panel icons change with the flat icons.

**Made by Edward, January 2, 2027**

| # | Question | Decision |
| --- | --- | --- |
| Q1 | 16 px icons in panels (ship list, war report, attack card, reports, cargo names) | Flat, like the larger panel icons |
| Q2 | A unit in a city at the starting zoom (30 points per square, drawn at 20) | Flat, the same form as units outside. Tiny takes over when the square is below 20 or the drawing is below 16 |
| Q3 | Rollout | Directly for everyone, in two steps (S2, then S4), without a Lab switch |
| Q4 | Merging | S1 to S4 when CI is green and the row's check in section 6 is done |

**Chosen in this plan**

- The attack replay shows symbols without wake or smoke, because its squares are dark, not water.
- The tank's outline gets round corners like every other icon. Today's army icon alone has sharp ones. The approved boards were drawn round.
- A symbol is cut off at the edge of its square, as on the approved boards. Uncut, a wake would reach 7% into the next square and the fighter's shadow 10%.
- Until its picture is painted, a square shows the flat form in today's arrangement. This lasts a few frames after crossing 96.

## 3. Observe

Labels: *read* = seen in the source at `e7a8033`; *ran* = measured or executed; *inferred* = reasoned.

**How symbols are drawn today** (*read*)

```
sprite-paths.ts ─┬─▶ unit-sprites.ts paintUnitSprite ─▶ map-art.ts drawUnit ─┬─▶ render.ts cell loop
                 │                                                          └─▶ main.ts paintReplay
                 ├─▶ map-art.ts drawCity ─────────────────────────────────────▶ render.ts cell loop
                 └─▶ icons.ts gameIcon (always `large`) ─▶ panels at 16, 24 and 28 px
```

- `paintUnitSprite` switches to `small` when the **drawn** size is below 16. A unit in a city is drawn at 0.66 of the square.
- `render.ts`: a city is 0.74 of the square, or 0.44 with a unit on it; the unit is at offset 0.28.
- The fighter has its own branch and a light canopy. The new fighter has a dark canopy inside `detail`, so the branch and `MARK.detailLight` have no use left.
- `drawUnit` uses a helper layer when the map is fading a contact, so overlapping strokes fade evenly.
- `gameIcon` callers: `ship-list`, `reports`, `target-card`, `war-report` (16 px); `inspector-panel` (16, 24, 28); `group` (24).
- Old shapes are also copied in `docs/design/rev7/design-system/icons/*.svg` and `components/GameIcons/preview.html`.
- The closest zoom is 85% of the view's shorter side (`maxTileSize`). On the iPad that is more than 1000 device pixels per square.

**Checked** (*ran*, headless Chromium on the cloud server)

- The data doc redraws three approved boards (whole set, tiny forms, port sizes) with zero pixel difference.
- The new icons fit every panel without moving anything; the sizes do not change.
- Marks at 96 points: triangle, count, frame, cargo mark and fading work with today's sizes on all symbols, on woods and under fog. No change needed.
- The symbols also read on today's pixel terrain, so this work does not have to wait for the painted map.

| One picture painted (median of 5) | 128 px | 256 px | 512 px | 1024 px |
| --- | --- | --- | --- | --- |
| Fastest to slowest symbol | 1.8 to 2.5 ms | 3.2 to 5.0 ms | 7.8 to 13.8 ms | 22 to 44 ms |

Stamping a finished picture takes about 0.02 to 0.2 ms at 300 to 600 px when it is not scaled (*corrected in S3*: scaled, 0.1 to 0.4 ms). A flat icon takes about 0.05 ms. So each picture must be painted once and reused.

**Worth watching:** the flat transport and cruiser are the most alike of the new set. At 24 px, 15% of their combined area differs; the next pair differs by 24%.

## 4. Orient

1. **Fair play.** The painter receives a kind, a color and a state. It never sees the game.
2. **Layout stability.** No control moves and no size changes.
3. **No DOM measuring.** Gradient boxes are fixed numbers in the data, not read from a temporary SVG.
4. **Same weathering.** The prototype seeds its grain from the option's name (`cruiserA`). The real names differ, so the seeds are stored as numbers.
5. **Memory.** Terrain already plans up to about 136 MB. Symbol pictures get a limit of 64 MB (16.8 million pixels).
6. **Overlap with painted terrain D.** Both change `render.ts`: D the terrain layers and grid, this plan the cell loop. Whichever comes second starts from a fresh `main`.
7. **Project rules.** One branch and pull request for each row in section 6, made with the GitHub connector, no agent footer, commits as Edward. Bump the patch version in `package.json`, `package-lock.json`, `public/play/index.html`, `public/index.html` and the README with each change to what is served. Fetch `main` before choosing a number.

## 5. Cases (what "correct" means)

| # | Given | When | Then |
| --- | --- | --- | --- |
| C1 | A unit alone in its square | the square is 19.9, 20, 95.9, 96 | tiny, flat, flat, close |
| C2 | A unit in a city | the square is 24, 24.3, 30, 95.9, 96 | tiny, flat, flat, flat in today's arrangement, close |
| C3 | Any two unit types | drawn flat at 24 px, or tiny at 12 px | their filled areas differ by at least 12% (flat) and 20% (tiny) of the combined area |
| C4 | Any panel | it shows a unit, city or port | the flat form, in the owner's color, at today's size |
| C5 | Squares of 96 or more | the map has painted its queue | every visible unit and city is a close symbol; nothing is painted again while panning |
| C6 | Squares of 96 or more | some picture of a square is not ready | the whole square shows flat forms in today's arrangement, never a mix |
| C7 | A ship at sea, in a port, in the replay | close zoom | wake and smoke; none; none |
| C8 | A faded or dimmed unit | close zoom | the symbol fades as one picture; no part shows through another |
| C9 | A change of zoom within close zoom | sharper pictures are not ready | the older picture is shown, scaled, until they are |
| C10 | Many kinds, colors and states on screen | close zoom | the picture limit holds, except that pictures used in the current frame are never dropped; painting always comes to an end |
| C11 | A loaded ship, a stack, an opponent, a selection | close zoom | today's marks, at today's places and sizes |
| C12 | Any symbol | it is painted | no pixel falls outside its square |

## 6. Decide: pull requests

Named S1 to S4, so they are not confused with terrain A to H.

| PR | Content | Visible change | Check before merging |
| --- | --- | --- | --- |
| S1 | This plan; approved pictures and the data doc under `docs/design/units/`; a line in `docs/ROADMAP.md` | None | None |
| S2 | New flat and tiny icons on the map and in the panels | All icons below 96, and all panels | Chromium screenshots compared with the artboards |
| S3 | Close-zoom data, painter and picture store, with a showcase page and timings; not used by the game | The showcase page | None; **then Edward reads the timings on the iPad** |
| S4 | Close-zoom symbols on the map and in the replay | Symbols from 96 | **S3's iPad timings are within budget** |

**Stop rule:** if an iPad timing in S3 misses its budget, stop and report before S4. S2 does not depend on S3.

## 7. Act

### S1: record

- New `agents/unit-symbols-ooda-plan.md` (this file).
- New `docs/design/units/`: `README.md` (what was decided, and a table of pictures, in the manner of `docs/design/terrain/README.md`), the pictures of the three canvas pages, and `prototype.md` (the data doc, labeled as a prototype).
- **Done when:** the links resolve and CI is green.

### S2: flat and tiny icons

1. **New `src/ui/symbol-form.ts`** (no DOM):

   ```ts
   export type SymbolForm='tiny'|'flat'|'close';
   export const TINY_TILE=20, TINY_DRAWN=16, CLOSE_TILE=96;
   /** `tile`: points per square. `drawn`: points the unit itself is drawn at. */
   export function symbolForm(tile:number,drawn:number):SymbolForm;
   ```

   `tile>=CLOSE_TILE` gives `close`; otherwise `tile<TINY_TILE||drawn<TINY_DRAWN` gives `tiny`; otherwise `flat`. In S2 no caller treats `close` differently from `flat`.
2. **`src/ui/sprite-paths.ts`:** `UNIT_PATHS` becomes `Readonly<Record<UnitType,SpritePaths>>` with all eight entries of `FLAT` from the data doc, copied exactly. Delete `FIGHTER_PATHS`. `CITY_PATHS.port` becomes `PORT_H_FLAT`. `CITY_PATHS.city` and `OUTLINE` stay. Correct the file's opening comment about sizes.
3. **`src/ui/unit-sprites.ts`:** `paintUnitSprite(ctx,kind,ink,form:'tiny'|'flat')`. One path for all eight kinds: round joins; stroke, then fill; tiny uses `small` and `OUTLINE.small`; flat uses `large`, `OUTLINE.unit`, then `detail` in `MARK.detail`. Delete the fighter branch and `MARK.detailLight` in `palette.ts`.
4. **`src/ui/map-art.ts`:** `drawUnit(ctx,kind,x,y,size,ink,form,loaded=false)` and `drawSymbol` pass the form on. `drawCity` keeps its own limit of 16 drawn points.
5. **Callers:** `render.ts` passes `symbolForm(p.tileSize,p.tileSize*scale)`, `main.ts` `paintReplay` passes `symbolForm(s,s)`. Both change `close` to `flat` until S4.
6. **`src/ui/icons.ts` `gameIcon`:** drop the fighter and miter cases; units always use `large` and `detail` (Q1).
7. **Docs:** export the ten `docs/design/rev7/design-system/icons/*.svg` again from the new paths, keeping their `#e6eef3` fill and 48 px size; replace the shapes in `components/GameIcons/preview.html`. The rev 7 screens are a record and stay.
8. **Tests, written first:**
   - New `tests/ui-symbol-form.test.mjs`: C1 and the first four sizes of C2. Add it to the focused list in `.github/workflows/verify.yml`.
   - `tests/ui-icons.test.mjs`: for every unit, the 16 px and 28 px icons contain the same shapes (C4). Fails if somebody later swaps in the tiny form.
   - `smoke/map-art.mjs`: C3, by filling each shape on a 24 px or 12 px canvas and comparing. Measured lowest values of the new set: 15% and 23%.
   - `smoke/map-art.mjs`: `drawUnit` at alpha 0.48 gives one even opacity where outline and fill overlap (C8 for flat forms).

**Done when:** `npm run lint && npm run build && npm test` and `node --test smoke/map-art.mjs smoke/layout.mjs smoke/a11y.mjs smoke/ui-behavior.mjs` pass, and screenshots at 1194 × 834 and 390 × 844 match the boards.

### S3: painter, picture store, showcase

1. **New `src/ui/symbol-parts.ts`** (data, no DOM):

   ```ts
   export type SymbolKind=UnitType|'city'|'port';
   export type Tone='ink'|'light'|'dark'|'deep'|'steel'|'shade'|'glass'|'outline';
   export type SymbolPart={d:string;fill?:Tone;stroke?:Tone;width?:number;
     body?:true;                       // gets the dark outline
     shade?:readonly [top:number,height:number]};   // gradient box, in grid units
   export const SYMBOL_PARTS:Readonly<Record<SymbolKind,readonly SymbolPart[]>>;
   export const WATERLINE:Partial<Record<SymbolKind,number>>;
   export const FUNNELS:Partial<Record<SymbolKind,readonly (readonly [x:number,y:number])[]>>;
   export const SEEDS:Readonly<Record<SymbolKind,readonly [grain:number,effects:number]>>;
   ```

   - Parts: `DETAILED[DETAIL_KEY[kind]]` from the data doc, in order, with `shade` from its `SHADE` table. Keep the small helpers (`p`, `l`, `f`, `s`, `R`, `C`) in the file, so shapes stay short.
   - Seeds, from the prototype's names (`length × 31 + first letter's code`, `length × 17`):

     | Kind | Grain, effects | Kind | Grain, effects |
     | --- | --- | --- | --- |
     | army | 252, 85 | submarine | 425, 170 |
     | transport | 426, 170 | fighter | 350, 136 |
     | destroyer | 410, 170 | city | 254, 85 |
     | cruiser | 347, 136 | port | 422, 170 |
     | battleship | 439, 187 | carrier | 347, 136 |

2. **New `src/ui/symbol-paint.ts`:**

   ```ts
   /** 'open': on its own square. 'dry': no wake or smoke (the replay). 'garrison': in front of a city.
       'behind': a city or port under a unit. */
   export type SymbolState='open'|'dry'|'garrison'|'behind';
   /** A new canvas of `px` × `px` pixels: one whole square, with the symbol in place. */
   export function paintSymbolPicture(kind:SymbolKind,ink:string,state:SymbolState,px:number):HTMLCanvasElement;
   ```

   Port the prototype's `realTones` (only its full-color branch), `paintBodyReal`, `puff` and `paintReal`. Replace `boxOf` with `part.shade`; replace name tests with `kind==='fighter'` and `kind==='army'` (dust). Leave out the tones and the camouflage code that no chosen symbol uses. By state:

   | State | Steps |
   | --- | --- |
   | open | symbol at 0, 0, full size, with water effects, smoke and dust |
   | dry | the same without water effects and smoke |
   | garrison | the dry symbol at 0.28, size 0.66, on a helper canvas; then drawn 4 times with shadow `#08131b`, blur `px × 0.03` |
   | behind | symbol full size; then `source-atop` fill `rgba(8,19,27,.45)` |

   Set the width and height of helper canvases to 0 after use; Safari gives their memory back late.
3. **New `src/ui/symbol-pictures.ts`:**

   ```ts
   export const MAX_PICTURE_PIXELS=16_777_216;            // 64 MB
   export function pictureSize(devicePx:number):128|256|512|1024;   // smallest at least devicePx/1.25, else 1024
   export interface SymbolPictures {
     beginFrame():void;
     /** The picture at `size`; else an older size of it; else null. Queues `size` when it is missing. */
     get(kind:SymbolKind,ink:string,state:SymbolState,size:number):CanvasImageSource|null;
     /** Paints queued pictures until `ms` have passed, always at least one. True when it painted any. */
     work(ms:number):boolean;
     readonly pending:number; readonly count:number;
   }
   export function createSymbolPictures(paint=paintSymbolPicture):SymbolPictures;
   ```

   - Key: `kind|ink|state`. One picture per key: a new size replaces the old one.
   - `beginFrame` empties the queue, so symbols that left the screen are not painted.
   - After each painted picture, while the total is over the limit, drop the least recently used picture **not used in this frame** (C10).
   - `paint` is a parameter, so the store can be tested in Node with a stand-in.
4. **New `public/unit-showcase.html`**, copied by `scripts/copy-assets.mjs` to `dist/`. In the manner of `terrain-showcase.html`: all ten symbols in three colors and four states, at 96 and 256 points; then the timing table of section 8 with a "Measure again" button, and `window.__unitShowcaseReady`. Safari's clock has steps of 1 ms, as Edward's terrain timings show, so each timing paints the picture 10 times and divides.
5. **Tests, written first:**
   - `tests/ui-symbol-pictures.test.mjs` (with the stand-in painter; add it to the focused list in `verify.yml`): sizes at 128, 160, 161, 320, 321, 640, 641, 3000 give 128, 128, 256, 256, 512, 512, 1024, 1024; C9; C10, with more pictures in one frame than the limit holds; `work` paints at least one and ends; `beginFrame` forgets the queue.
   - New `smoke/unit-symbols.mjs`, in both browser lists of `verify.yml`: each `shade` equals the path's `getBBox` within 0.01, and every other filled, non-glass part is at most 1.2 high; the center of each symbol is in the owner's hue; `open` and `dry` differ for ships only; two paintings are identical; every timing row has a number; no page errors.

**Done when:** S2's commands and `node --test smoke/unit-symbols.mjs smoke/bundle.mjs smoke/published-site.mjs` pass, and the showcase matches **The whole set, chosen**. **Then Edward** opens `https://app.empirata.com/unit-showcase.html` on the iPad and sends a screenshot of the table.

**Changed in S3**

- `scripts/publish-site.mjs` lists the new page in `PAGES`. The plan had missed it; without it the page is not published.
- Gradient boxes are kept in one table beside the parts and joined to them when the module loads.
- The painter was compared with the prototype: ten symbols in four states at 96 and 256 px have identical pixels.
- Drawing finished pictures is slower than inferred when they are scaled, because the server has no graphics chip. The default smoothing quality is enough: a picture is never shown below 0.6 of its painted size. If the iPad misses this budget, the next step is to paint at the exact size once a zoom has settled.

### S4: close zoom in the game

1. **`src/ui/map-art.ts`:** export `drawCargoMark(ctx,x,y,size)`, taken out of `drawSymbol`, which now calls it.
2. **`src/ui/render.ts`:** the renderer owns one `createSymbolPictures()`.
   - At the start of a frame: `beginFrame()`; `size=pictureSize(p.tileSize*Math.abs(ctx.getTransform().a||1))`.
   - In the cell loop, when `p.tileSize>=CLOSE_TILE`, ask for the square's pictures first: a city alone `open`; a unit alone `open`; both: the city `behind` and the unit `garrison`. A city that only the observer sees follows the same rule.
   - If every picture is there, draw the square with them: `ctx.drawImage(picture,px,py,p.tileSize,p.tileSize)` with smoothing on, at the default quality. The unit's picture uses `unitAlpha`. If any is missing, use today's code for the whole square (C6).
   - Cargo mark: at `px,py` and full size, or at offset 0.28 and size 0.66 in a city. Owner mark, selection frames and stack count keep their code and order.
   - After `postPaint`: `if(pictures.work(8))`, schedule another frame with the same parameters, through the existing animation-frame path, so that a newer call to `paint` still wins.
   - `mapPaintStats` gains `symbolPictures` and `pendingSymbols`.
3. **Replay:** the renderer gains `drawReplayUnit(kind,x,y,size,ink)`: the `dry` picture when close and ready, otherwise `drawUnit`. `paintReplay` in `main.ts` calls it. It runs inside `postPaint`, before `work`.
4. **Tests:** `smoke/unit-symbols.mjs` gains, in the game at 1194 × 834 and at 390 × 844 with 3 device pixels per point:
   - below 96 no pictures are made; at 96 `pendingSymbols` reaches 0 and stays there (C5);
   - a pan of half a square paints no new picture;
   - zooming through 96 in both directions five times gives no page error and ends with nothing pending;
   - with a unit dimmed to 0.45, sampled pixels equal 0.55 of the terrain plus 0.45 of the undimmed symbol, within 3 of 255 (C8);
   - every symbol painted on a clear canvas leaves the pixels outside its square empty (C12).

   `smoke/map-art.mjs`'s label test passes unchanged (C11).
5. **Evidence in the pull request:** screenshots at 95 and 96 points, at the closest zoom, of a garrison, a loaded transport, fog and the replay, at both sizes.

**Done when:** all commands above and the Chromium list in `verify.yml` pass. Afterwards Edward plays a few turns zoomed in on the iPad.

**Changed in S4**

- C5 to C8 and C12 are checked on the renderer itself, over a charted stretch of a real map, where the square size can be set exactly. The game is checked for settling after zooming in and out at both sizes.
- `closeSymbols` in `render.ts` asks for a square's pictures together, so that one missing picture keeps the whole square flat.

**Changed after S4** (Edward, January 2, 2027, 13:26): the realistic symbols start at **38** points per square in place of 96. He saw 96 in the game and found it too late; the zoom he marked in a screenshot measures 39. `CLOSE_TILE` is 38, and pictures gain a size of 64 px for these squares. Everywhere else in this plan, read 96 as 38. A unit in a city takes the close arrangement from 38 as well. Flat icons now serve squares of 20 to 37 points, which includes the starting zoom of 30.

## 8. Budgets

| Row in the showcase table | Cloud server, slowest symbol (*ran*) | Budget on the iPad |
| --- | --- | --- |
| One picture, 128 px | 2.5 ms | 8 ms |
| One picture, 256 px (first close zoom on the iPad) | 5.0 ms | 16 ms |
| One picture, 512 px | 13.8 ms | 33 ms |
| One picture, 1024 px (closest zoom) | 44 ms | 100 ms |
| All 10 symbols in 3 colors at 256 px | 108 to 162 ms (*ran* in S3) | 400 ms, spread over frames |
| 100 finished pictures drawn | 13 ms scaled, 3 ms not scaled (*ran* in S3; the plan had inferred 2 ms) | 4 ms |

**Edward's iPad** (*ran*, January 2, 2027, 12:42; Safari, 1180 × 730 points, 2 device pixels per point): every row is within budget.

| Row | Time | Budget |
| --- | --- | --- |
| One picture, 128 px (slowest: port) | 5.3 ms | 8 ms |
| One picture, 256 px (slowest: fighter) | 6.3 ms | 16 ms |
| One picture, 512 px (slowest: port) | 15.5 ms | 33 ms |
| One picture, 1024 px (slowest: port) | 50.5 ms | 100 ms |
| All 10 symbols in 3 colors, 256 px | 176 ms | 400 ms |
| 100 finished pictures drawn | 2.6 ms | 4 ms |

If a budget is missed, in this order: leave out the 1024 size; draw the 420 grain marks from one shared picture; cut the halo from 4 draws to 2; paint the soft shadow once for the whole symbol instead of once per part. The last two change the look and need Edward's OK.

## 9. Risks, and the first check for each

| Risk | First check |
| --- | --- |
| Blurred shadows are slow in Safari | S3's table, before the game uses them |
| Safari draws the shadows differently | Edward's look at the showcase on the iPad |
| Flat forms flash while zooming past 96 | S4 on the iPad. If it bothers, paint ahead from 80 |
| Memory, together with the painted terrain | Two minutes of zooming and panning with both on |
| Transport and cruiser are confused zoomed out | Edward's play after S2. The form is one line of data |
| A conflict with terrain D in `render.ts` | Start the second one from a fresh `main` |

## 10. Not established

- How smooth zooming and panning feel in the game on the iPad. Only the pieces were timed there.
- A real phone; the phone size is checked in Chromium only.
- How the icons read for color-blind players. Shape and the opponent triangle carry the meaning today; neither depends on this plan.
- Woods were drawn with the terrain prototype, not with the final code of terrain pull request E.
