# Centred map with a chart frame (0.12.18)

## Observe

- At Fit, the camera was clamped to 0, so a map smaller than the view sat in the top-left corner and the rest of the canvas was empty.
- Edward asked for the map to be centred and the empty space filled with a border "spiritually referential" to the Interstel manual. From an art board of four styles he chose the command chart sheet, with one condition: the map must not get smaller; the frame shows only where the view is empty today.
- The manual scan is hosted externally and was not reachable from the work session, so the frame is an original design in the spirit of a "Planetary Task Force Command Manual", not a copy of its artwork.

## Orient

- The painter already clips its cell loops to the world, so a negative camera works without changes.
- Bands exist only along the direction with spare room. The other direction has none, so nothing can be drawn there without shrinking the map.

## Decide

- `clampCameraAxis` (camera.ts): centre a world that fits; otherwise clamp as before.
- `map-frame.ts`: `frameLayout` (pure) decides what fits in the bands; `drawChartFrame` paints paper hatching, border, ticks numbered every ten squares, and a title below the map or down the sides. Thresholds: ticks need 26 px, the title 58 px.
- Taps outside the world are ignored.
- Title text comes from the catalogue (`frame.title`, English and German); the map line reuses `stats.seed`.

## Act

- Unit tests for the camera and layout; a browser smoke for centring, hatching in the band, tap on the frame, and no band when zoomed in.

## Not done

- Safari and iPad not checked.
- The German title is unreviewed.

## Follow-up: zoom out past Fit

- Edward asked to be able to zoom out far enough to see the border all round.
- `minTileSize` in `src/ui/camera.ts` is the new lower zoom limit: the fit of the view less a margin (10% of the shorter side, between 36 and 64 px) on every side. Fit itself is unchanged.
- Unit test for the margin at five view sizes; the browser smoke zooms out past Fit, checks bands on all four sides and centring, and that Fit returns to full size.
