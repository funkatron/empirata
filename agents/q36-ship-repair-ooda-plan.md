# Q36 OODA — ship repair order 8 (2026-11-28)

## Observe

- E6 in `agents/classic-trace-engine-prs-ooda-2026-11-26.md` is `1D09:07B2` / order 8. E5 (v0.7.10) is on `main`.
- `0x3D10` [D]: a ship at or below half HP, not already order 8, and an empty transport, calls `1D09:07B2`. The search starts at distance `0x2710`. Success stores order 8 and the city in `24A`.
- `0x3D76` [D] clears an empty transport's order unless it is 8 or `0xE`.
- `0x4086` [D] returns status 1 when HP is full. The picker is `0x46FC` toward that stored city.
- Empirata already sought a port with `go-home`, but it re-picked the nearest city every activation, cleared the order on arrival, and repaired only the one point from docking.

## Orient

- One PR, ALG-AI-001, classic policy only. Human Return Home and fighter fuel still use an unpinned `go-home`.
- Standing orders run before the classic executor. A pinned city must not be sailed or cleared there, or the executor never gets its one step.
- `moveUnit` clears standing orders, so the pinned city is restored after a repair step. Full HP clears the order on the next activation, which is when `0x4086` sees it.

## Decide

- `classicNearestRepairCity` chooses the city once. The executor docks in place until HP is full, then drops the order.
- Patch 0.7.11. Golden hashes move only if one of these seeds damages a ship enough to reach port.

## Act

Branch `cursor/classic-ship-repair-8ab4`. Tests in `tests/alg-ai-001-ship-repair.test.mjs`.
