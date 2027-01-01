# Empirata: painted terrain, implementation plan (January 1, 2027, revision 2)

**Tier:** Standard. Display only: no game rule, save format or match message changes.

**Status:** approved by Edward on January 1, 2027 (Gate 1). Pull request A (#505) added this plan, the approved pictures and the prototype code. Pull request B changed steps 3, 7 and 8 of the field in section 7; each change is marked there. Pull request C changed four details of its own section, listed at its end.

**Revision 2** adds the two changes Edward asked for: the drawing is optimized and measured again (section 3), and the phone size is drawn and checked (C13).

| What | Where |
| --- | --- |
| Approved look | [`docs/design/terrain/`](../docs/design/terrain/README.md), copied from the artboards "Empirata map terrain directions", page **Round 3 (current)**: https://claude.ai/artifact/674ShBDbgTGAWSdzB3Uic3 |
| Prototype code that drew them | [`docs/design/terrain/prototype.md`](../docs/design/terrain/prototype.md) (not reviewed, not tested) |
| Repository | `meadestreet/empirata`, `main` at `a0ad227`, version 0.13.60 |

## 1. Goal

Replace the pixel-art land and sea with painted terrain: bright grass, woods, a smooth coastline, and a grid that shows on grass and sea. Fog and unexplored land keep their square edges.

**Out of scope:** unit and city icons, portraits, the chart frame, fog colors, game rules, the computer players, the buttons and panels around the map, and any new terrain type. Woods are decoration: they never affect movement, sight or combat.

## 2. Decisions

| # | Decision | Who, when |
| --- | --- | --- |
| 1 | Artboards come before code | Edward, 2027-01-01 |
| 2 | Bright colors, with decorative woods | Edward, 2027-01-01 |
| 3 | Smoother coastline than round 1 | Edward, 2027-01-01 |
| 4 | Square edges for fog and unexplored land | Edward, 2027-01-01 |
| 5 | The game's grid must show on the painted map | Edward, 2027-01-01 |
| D1 | Grid strength: medium | Edward, 2027-01-01 |
| D2 | Rollout: a temporary switch in Game › Lab | Edward, 2027-01-01 |
| D4 | Merging: A to F when CI is green and the row's check is done. G always needs an explicit OK | Edward, 2027-01-01 |
| 6 | Optimize the map drawing as far as is reasonable | Edward, 2027-01-01 |
| 7 | Include the phone size | Edward, 2027-01-01 |

**Open, needs Edward:** D3, the legend colors for Land and Sea. It is asked at PR G, with an artboard.

## 3. Observe

Labels: *read* = seen in the source at `a0ad227`; *ran* = measured; *inferred* = reasoned.

**How the map is drawn today** (*read*: `src/ui/render.ts`, `src/ui/map-art.ts`, `src/ui/coast-shape.ts`)

```
view + game ─ terrainCodesFor (render.ts:71) ─▶ codes: 0 unknown, 1 land, 2 sea
codes ─ stampTerrainCell (render.ts:80) ─▶ terrain layer: one canvas, 32 px per square
                                            (standard map 100 × 60 = 3200 × 1920)
each frame: terrain layer ─▶ grid (strokeGrid, :148) ─▶ cities, units ─▶ fog layer ─▶ overlays
```

- A changed square and its 8 neighbors are stamped again; nothing else (`ensureTerrainLayer`, render.ts:90).
- The terrain layer is scaled with smoothing off when enlarged (`blitWorldLayer`, render.ts:54).
- Fog is a separate canvas, one pixel per square, drawn with hard edges (`ensureFogLayer`, render.ts:129). **This plan does not change it.**
- The grid is one light line, `MAP.grid` in `src/ui/palette.ts`, drawn when squares are 9 px or wider.
- The closest zoom makes one square 85% of the shorter side of the view (`maxTileSize`, `src/ui/camera.ts`).
- The art loads as `public/terrain-atlas.svg`. When it is ready, `map-art.ts` sends the window event `empirata-terrain-ready`, and `main.ts:1317` redraws.
- Timings come from `window.empirataMapPaintProbe.stats()` (`main.ts:787`).
- Map sizes: 30 × 18, 50 × 30, 70 × 42, 100 × 60 (`src/engine/mapgen.ts:20`).

**Measured** (*ran*: headless Chromium on the build server; the standard 100 × 60 map, Continents seed 83)

| Work | Today | First prototype | Optimized prototype |
| --- | --- | --- | --- |
| Whole map at 32 px per square | 32 to 37 ms | about 500 ms | 44 ms field + 114 ms paint = **158 ms** |
| The slowest 10 × 10 block of that | one step | not split | **4.9 ms** |
| 9 × 9 squares after a move | not measured | 13 ms | 1.5 ms field + 2.3 ms paint = **3.8 ms** |
| One 512 × 512 detail picture on a coast | not available | about 12 ms | 7 to 9 ms at 64 and 128 px per square; 19 to 21 ms at 256 and 512 |
| The same, all land or all open sea | not available | about 12 ms | 2 to 4 ms |
| All 4,852 trees of the map, from sprites | none | not measured | 23 ms |
| Textures as files (2048 × 2048 WebP, quality 75, encoded with Pillow) | 215 KB (atlas) | made in the browser in 1.6 s | 481 + 203 + 47 = 731 KB, no making |

**What made it faster.** Each item is part of section 7.

1. **A coarser field, smoothed up.** The coast field is blurred at 4 samples per square, then refined once to 8. That is about 15 times less blurring work, and the coast is as smooth as before.
2. **One field for the whole map.** The field is kept and updated near changes. Blocks and detail pictures read it; they never work it out again.
3. **A short path far from the coast.** 4,954 of the 6,000 squares (83%) are plain grass or plain sea and skip the coast arithmetic.
4. **Smaller copies of the textures** for 32 and 64 px per square. They read less memory and shimmer less.
5. **Uniform blocks skip the field** entirely.

**Not in the plan, kept as next steps if the iPad needs them** (section 8 gives the order): native pattern fills for plain squares; the short path at 256 and 512 px per square; a Web Worker. **Rejected:** WebGL, because it would be a second renderer beside the canvas one and is hard to test here.

## 4. Orient

1. **Fair play.** The painter receives only `codes`. Unknown squares stay 0 unless "Show entire map" is on while watching two computers, exactly as today. The painted picture must never show what the player has not charted.
2. **The center rule.** Everything within 0.2 of a square's width from its center is painted as that square's terrain. A unit icon therefore never stands in the wrong element, and a tap means what it shows.
3. **No coast at the edge of the unknown.** Where charted land or sea meets unexplored squares, no beach or shallows is drawn.
4. **No seams.** Painting a block alone gives the same pixels as painting the whole map and cutting that block out.
5. **Layout stability.** No control moves. The only new control is a checkbox inside the Lab tab.
6. **Localization.** One new message (the Lab switch) goes into English, German and the German review sheet, and is removed again in PR G.
7. **Device limits.** Canvas and texture memory are limited on an iPad and a phone, so both are capped (section 8).
8. **Project rules.** One branch and pull request per row in section 6, made with the GitHub connector; merging follows D4; bump the patch version in `package.json`, `public/play/index.html`, `public/index.html` and the README for each pull request that changes what is served. Fetch `main` before choosing a number.

## 5. Cases (what "correct" means)

| # | Given | When | Then |
| --- | --- | --- | --- |
| C1 | Any map and any mix of known squares | it is painted | every known square satisfies the center rule |
| C2 | A one-square island, or a one-square lake | it is painted | it shows as a small round island or lake |
| C3 | Known land next to unexplored squares | it is painted | no sand or shallows appears along that edge |
| C4 | Any block of squares | it is painted alone, and as part of the whole map | the pixels are byte-identical |
| C5 | A square changes | the map updates | no pixel changes farther than 5 squares away |
| C6 | Textures are not loaded, or fail to load | the map is drawn | land and sea show as flat colors; the game stays playable |
| C7 | A new or loaded game on a standard map | the first frame is drawn | it appears at once in flat colors, then fills in; no frame takes longer than the budget |
| C8 | A unit reveals new squares | the map updates | only nearby blocks are painted again |
| C9 | The player zooms in past 40 device pixels per square | the view settles | the map sharpens in steps; the old picture stays until the sharp one is ready |
| C10 | Fog and unexplored squares | any zoom | square edges, as today |
| C11 | A square is a known city, a coast square or unexplored | woods are placed | it has no trees |
| C12 | The Lab switch is off | any time | the map is drawn by today's code, unchanged, and no texture is downloaded |
| C13 | A phone-size view: 390 × 844 points, 3 device pixels per point | the map is played, zoomed and shown whole | C1 to C11 hold; the grid hides below 9 px squares, as today; at most 64 detail pictures are kept |
| C14 | Any sequence of changes to the codes | the kept field is updated | it equals, exactly, a field worked out from scratch |
| C15 | Any block | it is painted with the short paths, and without them | the pixels differ by at most 1 in any color channel |

## 6. Decide: pull requests

| PR | Content | Visible change | Edward's check |
| --- | --- | --- | --- |
| A | This plan as `agents/painted-terrain-ooda-plan.md`; Round 3 pictures and the prototype under `docs/design/terrain/`; the Art backlog line in `docs/ROADMAP.md` | None | None |
| B | Field, kept field and painter modules, with tests; not used by the game | None | None |
| C | Texture files, loader, block painter, new showcase page with a timing table | The showcase page | **Read the timings on the iPad** |
| D | Painted map and new grid behind the Lab switch | Lab switch | Play a few turns on the iPad |
| E | Woods | Trees, with the switch on | Look on the iPad |
| F | Sharp close zoom | Sharper close-up, with the switch on | Zoom and pan on the iPad |
| G | Painted map for everyone; remove the pixel art and the switch; legend colors (D3) | The new map | Explicit OK before this merges |
| H | New website screenshot | empirata.com | Look at the site |

Stop rule: if C's iPad timings miss the budget in section 8, stop and report before D.

Phone size: D, E and F each add Chromium screenshots at 390 × 844, and `smoke/terrain.mjs` runs its game checks at that size too (C13).

## 7. Act

Names marked "prototype" are functions in [`docs/design/terrain/prototype.md`](../docs/design/terrain/prototype.md), section 1 unless stated.

### PR B: field, kept field and painter (pure code)

**New `src/ui/terrain-field.ts`** (no DOM):

```ts
export const COARSE = 4;             // samples per square side while blurring
export const SAMPLES = 8;            // samples per square side in the result
export const DEPENDENCY_RADIUS = 5;  // squares
export const FIELD_BLOCK = 10;       // squares: the kept field is updated in blocks of this size
export const LAND = 1, SEA = 2, CITY = 4;   // codes: low two bits are terrain; CITY is a flag
export interface CellRect { x0: number; y0: number; x1: number; y1: number }  // x1, y1 exclusive
export interface TerrainFields {
  x0: number; y0: number;            // the square at sample 0
  columns: number; rows: number;     // squares × SAMPLES + 1
  shore: Float32Array;               // distance to the coast in squares, -1..1, positive on land
  open: Float32Array;                // 0..1, 1 is open sea
}
export function terrainFields(codes: Uint8Array, mapWidth: number, mapHeight: number, rect: CellRect): TerrainFields;
export interface FieldCache {
  readonly fields: TerrainFields;                      // the whole map; valid only where ensured
  invalidate(rect: CellRect): void;                    // marks the field blocks that rect touches as stale
  ensure(codes: Uint8Array, rect: CellRect): void;     // works out the stale blocks that rect touches
  clear(): void;
}
export function createFieldCache(mapWidth: number, mapHeight: number): FieldCache;
```

Steps inside `terrainFields`, in this order (prototype: `fields`):

1. `kind(x, y)` = `codes & 3` at coordinates clamped to the map.
2. Fill: an unknown square with at least one known neighbor (8 directions) counts as the majority kind of those neighbors; a tie counts as land. Other unknown squares stay 0.
3. Seed a grid of `COARSE` samples per square over `rect` grown by 3 squares: +1 land, -1 sea, 0 unknown. *Changed in B:* a sample on a border takes the mean of the squares that meet there. The prototype gave it to the square on the right or below, which moved every coast an eighth of a square and failed the mirror and straight-coast tests.
4. Blur 7 times with the kernel 1-2-1 in x, then y, clamping at the grid edge. After each pass, samples within 0.26 of a filled square's center are held at 0.1 or more of that square's sign. (Prototype: `blur`.)
5. Refine once to `SAMPLES` per square: even points `(left + 6 × center + right) / 8`, odd points the mean of their two neighbors, in x, then y. (Prototype: `refine`.)
6. Turn the result into distance: `value / sqrt(gradient² + 0.02)`, clamped to -1..1, then the mean over 3 × 3 samples.
7. Center margin (*changed in B*): a known square with other terrain beside it keeps `shore × sign` at `0.3 - d` or more, where `d` is the distance from its center, for every sample up to `d` = 1.3. The prototype kept 0.12 within 0.2 of the center. That failed C1: a pixel at 0.19 also reads samples farther out. A fixed margin over a wider circle passes C1 but makes the coast bumpy.
8. `open`: for each square, the share of sea among filled squares in the 5 × 5 around it (1 when there are none); seed at `COARSE` (borders as in step 3), blur 4 times with no hold, refine once, clamp to 0..1.
9. Cut both grids down to `rect`.

Shortcut: when every filled kind in the grown `rect` is land, or every one is sea, and none is unknown, skip steps 3 to 8 and fill `shore` with +1 or -1 and `open` with 0 or 1.

`createFieldCache` holds whole-map arrays and one "stale" flag per `FIELD_BLOCK` × `FIELD_BLOCK` block; every block starts stale. `ensure` calls `terrainFields` for each stale block that `rect` touches and copies its samples into the whole-map arrays. Because of C4, neighboring blocks agree on their shared edge samples.

**New `src/ui/terrain-paint.ts`** (no DOM):

```ts
export const LOOK = { /* the prototype's LOOKS.bright values (section 2), plus foam [236, 242, 234] */ } as const;
export interface TextureLevel { pxPerCell: number; size: number; grass: Uint8Array; sand: Uint8Array; water: Uint8Array }  // RGB, 3 bytes a pixel
export interface TerrainTextures {
  levels: TextureLevel[];                                 // 32 / 512, 64 / 1024, 128 / 2048
  noiseSize: number; wobble: Float32Array; patch: Float32Array;   // 512; values -0.5..0.5
}
export function makeNoise(seed: number, size: number, base: number, octaves: number, gain: number): Float32Array;
export function paintTerrain(out: Uint8ClampedArray, fields: TerrainFields, rect: CellRect, pxPerCell: number,
                             textures: TerrainTextures, options?: { plain?: boolean }): void;
```

- `makeNoise` is the prototype's `noise`, with the size as a parameter and 0.5 subtracted.
- `paintTerrain` is the loop of the prototype's `paintCells`. `fields` may be a block's own or the kept whole-map one; `fields.x0` and `fields.y0` give the offset.
- Texture level: the smallest with `pxPerCell` at least the requested one, read nearest; above 128, the 128 level read bilinear.
- Each square gets a class from the `SAMPLES + 1` squared field samples it covers:

  | Class | Test | Pixel |
  | --- | --- | --- |
  | Inland | least `shore` ≥ 0.31 | grass × `patch` |
  | Deep sea | greatest `shore` ≤ -0.61 and every `open` ≥ 0.999 | deep color + water texture |
  | Open sea | greatest `shore` ≤ -0.61 | color from `open` + water texture |
  | General | anything else, and every square above 128 px per square | bilinear `shore` and `open` → add `wobble × 0.1` → land branch (sand, wet sand, grass × `patch`) or sea branch (depth, shallows, waves, foam) |

- `options.plain` turns the first three classes off. The tests and the showcase use it (C15).

**Tests** (each must fail first against a stub that returns zeros):

- `tests/terrain-field.test.mjs`, importing `../dist/ui/terrain-field.js`:
  - C1 on 20 seeded random 24 × 16 maps with random unknown squares, plus all land, all sea, a checkerboard;
  - C2 (positive at the center, negative on every sample of the square's border; the reverse for a lake);
  - C3 (`shore ≥ 0.5` on every sample of the known land squares, `≤ -0.5` for sea);
  - C4 for 10 seeded rectangles, including map corners (exact equality);
  - C5 (a flip 6 squares away changes nothing; a flip 1 square away changes something);
  - C14: 50 seeded random changes, each followed by `invalidate` of the changed square grown by `DEPENDENCY_RADIUS` and `ensure` of the whole map, then compared with `terrainFields` for the whole map;
  - a mirrored map gives a mirrored `shore` (tolerance 1e-6);
  - a straight coast crosses zero within 0.05 squares of the square boundary.
- `tests/terrain-paint.test.mjs`, with 4 × 4 flat textures (green, yellow, blue) and flat noise:
  - a land center is green-dominant, a sea center blue-dominant, and a pixel 0.05 squares inland is sand-colored;
  - every alpha is 255;
  - C4 at 32 and at 128 px per square (byte-equal);
  - C15 at 32, 128 and 512 px per square.

**Done when:** `npm run lint && npm run build && node --test tests/terrain-field.test.mjs tests/terrain-paint.test.mjs` passes, and `npm test` passes.

### PR C: textures, block painter, showcase

1. **New `scripts/terrain-texture-source.mjs`**: the prototype's `textures()` for `LOOK`, returning three 2048 × 2048 RGBA arrays. **New `scripts/build-terrain-textures.mjs`**: opens a blank page in Playwright Chromium, puts each array on a canvas, and saves `canvas.toBlob(…, 'image/webp', 0.75)` as `public/terrain/grass.webp`, `sand.webp` and `water.webp`. Run by hand with `node scripts/build-terrain-textures.mjs`; the three files are committed. It adds no dependency.
2. **New `src/ui/terrain-textures.ts`**:
   ```ts
   export function terrainTextures(): TerrainTextures | null;      // null until loaded
   export function loadTerrainTextures(): Promise<TerrainTextures | null>;   // safe to call twice
   ```
   It loads each file from `new URL('../terrain/<name>.webp', import.meta.url)`, the way `map-art.ts` addresses the atlas. For each it draws the image to canvases of 2048, 1024 and 512 pixels with smoothing on, reads the pixels, and keeps them as RGB: three levels per texture, about 47 MB for all three textures. `wobble = makeNoise(5, 512, 32, 4, 0.5)` and `patch = makeNoise(6, 512, 5, 3, 0.5)`. On success it sends `empirata-terrain-ready`. On failure it warns once in the console and resolves null (C6). It does not retry.
3. **New `src/ui/terrain-canvas.ts`**:
   ```ts
   export function paintBlock(ctx: CanvasRenderingContext2D, cache: FieldCache, codes: Uint8Array,
                              rect: CellRect, pxPerCell: number, dx: number, dy: number): void;
   ```
   With textures: `cache.ensure(codes, rect)` → `paintTerrain` from `cache.fields` into `ctx.createImageData` → `putImageData(dx, dy)`. Without: one `fillRect` per square in `MAP.land` or `MAP.sea`. Last, every unknown square is covered with `MAP.voidTile`, which keeps C10.
4. **Changed `scripts/copy-assets.mjs`**: copy `public/terrain/` to `dist/terrain/`. **Changed `smoke/bundle.mjs`**: the three files in `dist/terrain/` equal those in `public/terrain/`.
5. **Rewritten `public/terrain-showcase.html`**: keeps its demo island and its `window.__terrainShowcaseReady` flag (used by `smoke/map-screenshots.mjs`), draws with `paintBlock` at 32 and 128 px per square, and shows a table with the median of 5 runs for the rows in section 8. It also prints the device pixel ratio.
6. **New `smoke/terrain.mjs`**, added to both browser lists in `.github/workflows/verify.yml` (lines 81 and 106): on the showcase page the textures load, a land center is green-dominant, a sea center is blue-dominant, the table has a number in every row, and there are no page errors. With the texture requests blocked, the island still draws in flat colors (C6). CI checks no time limits, because CI machines vary.

**Changed in C:**

- The two smaller texture levels are made by taking the mean of four pixels, not by drawing the picture smaller: the result is the same on every browser.
- The row for the slowest 10 × 10 block includes its field, because the game does both in one frame. The 4.9 ms in section 8 is painting alone.
- The showcase has a row without a budget for loading the textures, and a few unexplored squares.
- The tests of PR B joined the focused list in `verify.yml`, so that a change to `src/ui/` alone runs them too.

**Done when:** the commands of PR B pass, plus `node --test smoke/terrain.mjs smoke/bundle.mjs smoke/published-site.mjs`. **Then Edward** opens `https://app.empirata.com/terrain-showcase.html` on the iPad and sends a screenshot of the table.

### PR D: painted map and grid behind the Lab switch

1. **Saved key:** `localStorage` `empirata.terrain`, value `'painted'` or absent (absent means pixel art). In `src/ui/game-menu.ts` add `TERRAIN_KEY`, `paintedTerrainOn(storage)` and `storePaintedTerrain(on, storage)`, written like `labToolsOn` and `storeLabTools` (lines 197 to 211), including storage that throws.
2. **`public/play/index.html`:** a checkbox `#paintedTerrain` as the first control of `#gamePanelLab`; copy the markup of the `#showLabTools` row. Message `lab.paintedTerrain`: "Painted map (preview)" in `src/i18n/en/`, "Gemalte Karte (Vorschau)" in `src/i18n/de/`, then the German review sheet routine in `docs/LOCALIZATION.md`.
3. **`src/ui/render.ts`:**
   - `RenderParams` gains `terrainStyle: 'pixel' | 'painted'`; the terrain cache key includes it. The renderer owns one `FieldCache`, made again when the map size changes and cleared by `invalidateMapLayer`.
   - Painted, both paths use one queue of 10 × 10 blocks (the same grid as the field blocks). Each frame paints queued blocks with `paintBlock`, nearest the view center first, until 8 ms have passed (always at least one), then calls `schedulePaint` while the queue is not empty. `mapPaintStats` gains `pendingBlocks`.
   - Full rebuild: paint every square in flat colors at once, then queue every block (C7).
   - Update: paint each changed square in its flat color at once; grow it by `DEPENDENCY_RADIUS`; call `cache.invalidate` for that area and queue the blocks it touches (C8). Squares that did not change keep their old picture until their block is painted.
   - Painted: `blitWorldLayer` always draws with `imageSmoothingEnabled = true`.
   - `strokeGrid`: after today's light line, when painted, stroke the same path again. Squares under 24 px: 1 px in `MAP.gridInkSmall`. Otherwise: a band in `MAP.gridBand`, `min(square × 0.09, 5)` px wide, then a 2 px line in `MAP.gridInk`.
4. **`src/ui/palette.ts`:** `gridInk: 'rgba(6,26,22,.42)'`, `gridBand: 'rgba(6,26,22,.10)'`, `gridInkSmall: 'rgba(6,26,22,.30)'`.
5. **`src/ui/main.ts`:** `buildRenderParams` (line 738) passes the style. The checkbox stores the choice, calls `loadTerrainTextures()`, `invalidateMapLayer()` and `paint()`. At startup the textures load only when the switch is on. The probe (line 787) gains `setTerrainStyle(style)`.
6. **Tests:** `tests/ui-terrain-style.test.mjs` (on, off, storage that throws). `smoke/terrain.mjs` gains, at 1194 × 834 and at 390 × 844 with 3 device pixels per point: with the style painted, `pendingBlocks` reaches 0; three rounds of two computers with "Show entire map" off leave `fullRebuilds` unchanged; a second paint has `lastRebuild === false`. The existing smokes pass unchanged with the switch off (C12).
7. **Evidence in the pull request:** Chromium screenshots at Fit, playing zoom and close zoom, switch on and off, at both sizes.

**Done when:** the commands above pass and the Chromium smokes in `verify.yml` pass.

### PR E: woods

1. **New `src/ui/terrain-woods.ts`** (no DOM): `export function treesIn(codes, mapWidth, mapHeight, rect): Tree[]` with `Tree = {x, y, r, sprite}` in squares, sorted by `y`, then `x`. A square can hold trees only if it is known land without the `CITY` flag, all 8 neighbors are known land, and it is not on the map's edge. Use the prototype's `wood` and `hash` (section 2) with their thresholds.
2. **`render.ts` `terrainCodesFor`:** add `CITY` for a square with a known city (`p.view.cells[i].city`), or any city when the whole map is shown. A newly charted city then repaints its square.
3. **`terrain-canvas.ts`:** after `putImageData` and before the unknown squares, clip to the block and draw the trees of `rect` grown by one square, with `drawImage` from four 64 × 64 sprites made once from the prototype's tree drawing (section 2, `trees`).
4. **Tests:** `tests/terrain-woods.test.mjs`: C11; C4 for trees; the same input gives the same trees; on a 40 × 40 all-land map, 10% to 50% of squares hold a tree. The showcase table gains the row "All trees of the map".

### PR F: sharp close zoom

1. **New `src/ui/terrain-detail.ts`.** Pure parts:
   - `detailLevel(devicePxPerSquare)`: null at 40 or less; otherwise the smallest of 64, 128, 256, 512 that is at least `devicePxPerSquare / 1.25`; 512 above that.
   - `visibleTiles(level, view in squares, mapWidth, mapHeight)`: the 512 × 512 pictures that cover the view, cut to the map.
   - A cache that keeps at most 64 pictures and drops the least recently drawn.
2. **In `paintFrameWith`**, after the terrain layer: draw the ready pictures for the current level. Paint at most one missing or outdated picture per frame with `paintBlock` (it reads the kept field), nearest the center first, and call `schedulePaint` while any are missing. An outdated picture stays on screen until its replacement is ready (C9). A changed square marks the pictures within `DEPENDENCY_RADIUS` as outdated. `invalidateMapLayer` empties the cache.
3. **Tests:** `tests/terrain-detail.test.mjs`: levels at 40, 41, 80, 81, 160, 161, 320, 321 and 2000 give null, 64, 64, 128, 128, 256, 256, 512, 512; the pictures cover the view exactly; the cache drops the right picture. `smoke/terrain.mjs`, at both sizes: zoom in, wait until none are missing, the count is between 1 and 64, and a land center is green-dominant.

### PR G and PR H

- **G**, only after Edward's explicit OK: painted for everyone; remove the switch, its message (English, German, review sheet) and the pixel path. Delete `public/terrain-atlas.svg`, `public/terrain-atlas.png`, the terrain half of `map-art.ts`, `src/ui/coast-shape.ts`, `tests/coast-shape.test.mjs`, the first test of `smoke/map-art.mjs` and `scripts/coastline-screenshots.mjs`. Update `copy-assets.mjs`, `smoke/bundle.mjs`, `smoke/map-paint-timing.mjs` and the paths in `.github/workflows/map-paint-timing.yml`. Rewrite `docs/TERRAIN_ART.md`; update `docs/ROADMAP.md`. Legend colors per D3.
- **H**: read `marketing-sites.md` in the handbook first; retake `public/site/desktop.webp` by the recipe in the December 28 afternoon handoff.

## 8. Budgets (proposed) and how to measure

| Row in the showcase table | Build server (*ran*) | Budget on Edward's iPad |
| --- | --- | --- |
| Field for the whole map | 44 ms | 150 ms |
| Whole map painted at 32 px | 114 ms | 400 ms |
| The slowest 10 × 10 block | 4.9 ms | 16 ms |
| 9 × 9 squares after a move, field and paint | 3.8 ms | 16 ms |
| One detail picture, at each of the four levels | 7 to 21 ms | 33 ms |
| All trees of the map | 23 ms | 80 ms |

Also, read from the probe in the game: a frame while panning is no slower than 0.13.60 by more than 2 ms, with the switch off and on.

Memory: 64 detail pictures of 512 × 512 (64 MB), the terrain layer (25 MB on a standard map) and the textures (47 MB).

If a budget is missed, try in this order and measure again:

1. The short paths at 256 and 512 px per square.
2. Native pattern fills for inland and deep-sea squares. They need browser-only tests for C4.
3. A 24 px terrain layer.
4. Painting in a Web Worker. This needs a new plan step and Edward's OK.

If memory is the problem: keep sand and water at half size, then lower the detail cache to 32.

## 9. Risks, and the first check for each

| Risk | First check |
| --- | --- |
| The iPad is much slower than the build server | PR C's table, before anything is wired in |
| Safari runs out of memory and reloads the page | Two minutes of zooming and panning at PR F |
| Seams between blocks, or a stale kept field | The C4 and C14 tests |
| Trees make units hard to read | Edward's look at PR E; the prototype's thresholds are one constant each |
| The grid is too strong or too weak on the real screen | It can change in `palette.ts` alone |
| The optimized coast differs slightly from round 3's first pictures | The Round 3 page now shows the optimized painter's pictures |

## 10. Not established

- Every iPad number. All timings are from a server.
- A real phone. The phone size is checked in Chromium only.
- WebKit: nothing here has run in Safari.
- File sizes from Chromium's WebP encoder (measured with Pillow's).
- Memory use on a device; the figures in section 8 are arithmetic.
- How the painted map reads for color-blind players.
