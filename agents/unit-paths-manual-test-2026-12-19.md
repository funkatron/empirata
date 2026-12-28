# Manual test: routes for every unit (v0.12.31)

1. Open https://funkatron.github.io/empirata/ (Safari on iPad, and one desktop browser).
2. Game menu → Watch computers → Start. Set the speed to 50 and press +50 twice.
3. In Overview, "Show order destinations and routes on map" is ticked. Faint dashed lines in each side's colour run from some units to their destination markers.
4. Tap a unit with a route: its line is brighter and thicker than the others.
5. Untick the box: the faint lines and markers go away; a selected unit's route stays.
6. Pan and pinch-zoom with the routes on: the map stays smooth.
7. Switch the language to German: the box reads "Befehlsziele und -wege auf der Karte zeigen".

## v0.12.32: last-round trails

8. Watching computers with the box ticked, press +1. Thin solid lines run from where units started the round to where they are now. Dashed lines are routes ahead.
9. Set Observe to "Blue intelligence only": only blue units have trails.
10. Untick the box: the trails go away.

## v0.12.33: trails fade by age

11. Tick the box and press +1 three times. Each unit shows up to three trail segments; the newest is brightest.
12. Press Undo: all trails go away until the next round is played.

## v0.13.45: a trail for the selected unit only

This replaces steps 8 to 11: trails are no longer drawn for every unit.

13. Press +1 three times with nothing selected: dashed routes, no solid trails.
14. Tap a unit that moved: up to three solid lines behind it, the newest brightest. Tap another: the trail moves to it.
15. Untick the box: the selected unit keeps its route and its trail.
