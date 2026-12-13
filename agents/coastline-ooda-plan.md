# Coastline redesign — OODA plan (2026-12-13)

Roadmap art backlog item: "Coastline corner tiles — redesign". Edward's choices (12-13):

- Style: **pixel-art curves** (hard pixels, no anti-aliasing; nearest-neighbour scaling stays).
- Scope: **corners and straight shore**.
- Edge: **sand strip + shallows** between grass and sea, as now.
- Curve size: **wide curve** — a corner rounds over most of a tile quarter.

Done when corners read as smooth coast at maximum zoom in the map screenshots (`smoke/map-screenshots.mjs`), with tile size and map rules unchanged.

## Observe

- All shore geometry is in `src/ui/coast-shape.ts` (pure, no DOM): `coastMaskAt` → 8-bit mask; `shoreWaterPixels(mask)` → 32×32 water bitmap; `shoreRimPixels(mask)` → shallows/sand/highlight rects. `map-art.ts` paints them into a cached 32×32 sprite per mask and fills water from the atlas sea row.
- Today (render of a test island, `coastrender.mjs` in the session scratchpad):
  - Straight shore: water depth follows `DEPTH` (3–5 px) — a fine zigzag that reads as noise, not a wave.
  - **Convex corners** (land cell with sea on two adjacent sides): the two edge strips overlap square, and the sand rows cross, leaving a small sand "spur" outside the corner. This is the jagged look in the roadmap item.
  - **Concave corners** (sea only diagonally): a 15-px triangle cove with a sand rim — a hard 45° notch.
- Tests: `tests/coast-shape.test.mjs` pins the current shapes (cove of 15 px, rim of 4 px, depth bounds). These are outcome tests of the geometry, so the shape-specific ones will change with the shapes; the structural ones (bits, mirroring, no spurs, rim inside the tile, tiles join) stay.
- `smoke/map-art.mjs` checks coast water matches the sea tile; unaffected by geometry.

## Orient

- The overlay is per land cell and knows only its 8 neighbours, so every shape must be decided by the mask alone and must **join** its neighbours' shapes at the tile edge: the water depth where a cell's edge meets the next cell must be equal on both sides.
- One distance field covers every case: for each pixel of a land cell, water = distance to the nearest sea neighbour's region (with corners rounded) < shore depth. Concretely:
  - Straight edge: water where `distance to that edge < depth(t)`, `depth(t)` a smooth, slow wave (period 32 so tiles join; steps of at least 2 px so it reads as pixel-art, not noise).
  - Convex corner (N and E sea): replace the square overlap with a quarter circle of radius **R ≈ 14** centred inside the land cell: land is the rounded square, water is outside it. The edge depth fades into the arc so the two straight runs meet it without a step.
  - Concave corner (NE sea only, N and E land): a **fillet** — a quarter circle of radius ≈ depth + 6 centred on the shared corner, so the cove is a round bite, not a triangle. The N and E land cells see no diagonal sea of their own, so the fillet must stay inside this cell (the neighbours' straight edges already meet the corner at depth).
  - Peninsula tips and one-tile islands fall out of the same rules (two or more convex corners).
- Rim (shallows, sand, highlight) is derived from the water bitmap instead of per-edge rects: shallows = water pixels 4-adjacent to land; sand = land pixels within 2 px (4-adjacent steps) of water; highlight = a sparse, deterministic subset of sand. This keeps the rim continuous around every curve, and removes the crossing spur for good.
- Pixel-art curve: rasterise circles with a midpoint test (pixel centre inside), then clean up single-pixel jags so every step on the arc is a run, not a lone pixel.
- Cost: 256 masks × 32×32, cached; unchanged.

## Decide — PRs

**PR J — shapes and tests (one PR).**

1. `coast-shape.ts`: new `shoreWaterPixels` (distance-field rules above, smooth `DEPTH` wave), new rim derived from the water bitmap. Keep exports and types so `map-art.ts` changes only if the rim format changes (it may become a per-pixel ink array; then `shoreSprite` paints that).
2. Tests (`tests/coast-shape.test.mjs`), outcome-based:
   - mask bits (unchanged); mirrored masks give mirrored bitmaps (unchanged);
   - **joins**: for every mask pair that can sit side by side, the water/rim columns at the shared edge match;
   - **convex corner is round**: the corner pixel and a band along the diagonal are water out to ≥ R/3 from the corner; water boundary along the diagonal is monotone (no spur, no notch);
   - **concave cove is round**: the cove is wider than the old triangle and its boundary has no 45° run longer than 2 px;
   - **straight shore**: depth stays within 2..6 px and changes by at most 1 px per 2 px along the edge;
   - rim stays inside the tile; sand is never on water; every water pixel touching land is shallows.
3. Map screenshots: capture `smoke/map-screenshots.mjs` at max zoom before and after; attach to the PR for Edward.
4. Docs: `docs/TERRAIN_ART.md` (shore section), ROADMAP item removed when Edward accepts the look, README version section (0.8.10).

## Act — checks

- `npm test`, `npm run lint`, Chromium smokes (map-art, layout, page-structure); CI WebKit.
- Mutations: square convex corner (R=0) must fail "convex corner is round"; break the edge-depth period must fail "joins"; drop the shallows pass must fail the rim test.
- Visual: scratchpad island render + max-zoom screenshots, shown to Edward before merge (he decides whether the look is right; CI cannot).

## Done (12-13)

- Shapes as planned (corner radius 16, cove radius 5.5, wave 3–5 px); the rim stays 1×1 `ShoreRect`s, so `map-art.ts` is unchanged.
- 10 coast tests, 872/872 in all. Mutations caught: no corner rounding, the old zigzag depth, no shallows, no cove.
- Before/after in-game crops were reviewed by Edward: "Ship it".
