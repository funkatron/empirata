# Flight paths (v0.13.12)

**Observe.** Manual p. 40 ("Flight Paths", key F) describes a path from one own city to another. Any fighter landing or built in the first city "will automatically accept orders to fly to the destination city". A path may not exceed a fighter's 20-space fuel. Empirata had no flight paths (finding MF-10).

**Orient.** This comes from the manual text only; there is no binary trace. No computer player sets paths, so the frozen AI is unchanged.

**Decide.**
- Add `City.flightPath` (a city id).
- At the start of the active player's turn, `followFlightPaths` gives each idle (`none`) fighter in such a city a Move To the destination. Doing it then, not on every standing-order pass, means clearing a fighter's order during the turn does not re-send it at once.
- A path whose city or destination is no longer the owner's is dropped.

**Act.**
- `setFlightPath` in `src/engine/game.ts`.
- Multiplayer op `setFlightPath`.
- Save validation.
- A city panel `<select>` lists own cities within 20 squares; it has a 44 px touch target.
- Four strings, with German, on the review sheet (revision 8).
- Tests in `tests/flight-paths.test.mjs`.

**Follow-up (v0.13.13).** `drawFlightPaths` in `src/ui/main.ts` draws each own path as an owner-coloured line (40% opacity and thin; 90% and thicker when either city is selected, so many paths do not crowd a busy map) with an arrowhead that stops just outside the destination square. It runs under the "Show order paths" toggle, for both local and seated play (`view.ownCities`).

**Not done.** Go Random for fighters.
