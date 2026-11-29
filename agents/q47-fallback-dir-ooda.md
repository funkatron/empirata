# Q47 OODA — Fallback direction (`1E46:09C4`)

## Observe

- `0x4714` calls `1E46:09C4` (linear `0x1EE24`) only when `1A9E:014A` returns 0. The order byte is already 0. The direction comes back in the out-parameter. The function's own AX is discarded.
- The first direction is the word at `DS:0x530a` indexed by `xCode * 3 + yCode`. Those nine words are `[3, 4, 5, 2, -1, 6, 1, 0, 7]`.
- A blocked step with `dx == dy`, or with Chebyshev 1, leaves that direction and returns. A blocked step on one axis rolls `rand() % 2` and probes `(dir + sign) & 7`, then `(dir - sign) & 7`. Remainder 0 is sign `+1`.
- A blocked step with both axes open probes the longer axis: north/south from `DS:0x5310` (`[2, -1, 6]`), east/west from `DS:0x530c` at stride 3 (`xCode` 0 → 4, `xCode` 2 → 0). If that fails and `|dx - dy| > 1`, it probes `((candidate << 1) - primary) & 7`.
- `12C2:099C` stores the neighbor in `637a` when it copies a foreign glyph, and a later compare aborts the search. A blocked sea tile does not set `637a`.

## Orient

- Classic policy only. The call site that exists today is the army sentry path in `classicArmyActivation`.
- Chart passability is the `099C` stand-in. Empirata does not copy glyphs inside the probe, so a blocked tile keeps searching. That is the `637a == 0` path.
- A direction `099C` already rejected is not a step. The army stays put, which is what a rejected move does.
- One ALG. Version 0.7.22.

## Decide

- `classicGoalFallbackStep` returns the first chart-passable probe, or no step. The sentry failure path returns that step after clearing the claim.

## Act

- Tests for the land step with no draw, the one-draw side step, the longer-axis step, and the adjacent-sea stay.
- `npm test`. Update the classic golden when the hash moves.
