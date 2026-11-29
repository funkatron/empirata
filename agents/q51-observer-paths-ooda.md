# Q51 OODA — Observer path polish

## Observe

- `paintOrderOverlays` in `src/ui/main.ts` returned immediately unless the scenario was computer vs computer.
- The destinations checkbox lived only inside the hidden spectator card, and it started off.
- The selected route was cached in `pathOverlayKey` until the next paint happened to miss that key.
- `docs/ROADMAP.md` still listed the rim check, the crush-order trace, and the carrier `n=10` probe as open. The ruleset summary still said carrier order `0xA` was unmodelled. `docs/WORKSTREAM_STATUS.md` was last updated 2026-11-16.

## Orient

- Showing or hiding a path is a map overlay. Sidebar and toolbar controls stay where they are.
- The computer-vs-computer checkbox stays in the spectator card. The lab switch is an extra control on the map key, hidden in computer vs computer so that key stays the same there.
- Documentation updates are a separate slice from this UI change.

## Decide

- Draw lab order paths with the same destinations toggle, starting on.
- Clear the path cache in `tapTile` and the city-stack `select`.
- Count the canvas strokes in `smoke/observer.mjs` for a Close Quarters move order.
- Leave the roadmap, ruleset summary, and workstream ledger for the documentation slice.

## Act

- Version 0.7.25 for the visible path change. No engine rule change.
