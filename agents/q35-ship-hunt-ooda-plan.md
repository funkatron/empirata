# Q35 OODA — ship hunt `0x1DE2A` (2026-11-28)

## Observe

- E5 in `agents/classic-trace-engine-prs-ooda-2026-11-26.md` is the ship hunt and its 5-slot sighting memory. E4 (v0.7.9) is on `main`.
- `0x1DE2A` [D] (`agents/alg-ai-001-carrier-1de2a-trace-2026-11-25.md`): mask `DS:4BE4`, classes 2…7, five locations at `0x5A`. Keep a location when Chebyshev and the sea path length are both within the running best, then set best to that length minus 1. Order 5 stores the map location.
- `0x1EB32` [D]: same location is ignored; otherwise the first empty slot, or shift down and put the new location first. The player stride is 60 bytes, which holds classes 2…7 only.
- Warship reissue `0x1D1FD` keeps order 5. The carrier caller `0x1D3CC` rewrites it to `0xA` only after the station search, which Empirata does not run.

## Orient

- One PR, ALG-AI-001, classic policy only. Recording the list on a modern game would change that save.
- Hunt runs on a warship reissue, before grade-1 `0x1DD44`. A grade-2 escort that is still alive is not a reissue. Reaching the hunt square is status 1 (`0x400E` when the ship is already there).
- The trace does not quote the initial best word. `0x7FFF` is above the path budget, so the first reachable location is kept.
- Carrier order `0xA` stays out. It depends on the unmodelled `n=10` station search.

## Decide

- `classicRememberHuntSighting` on each classic sighting of a ship. `classicShipHunt` picks the square. The executor writes `move-to`.
- Patch 0.7.10. Classic golden saves gain the memory when a ship is sighted. Modern golden stays.

## Act

Branch `cursor/classic-ship-hunt-8ab4`. Tests in `tests/alg-ai-001-ship-hunt.test.mjs`.
