# Q44 OODA — Order 9 station hold (`0x40E4`)

## Observe

- `0x40E4` has one caller, `0x3E2B`. Cities run from the high index down. A city with tally 0 is skipped. Chebyshev to `24A` of 6 or less returns 0 (keep). None returns 1 (drop). Recorded in `agents/alg-ai-001-remaining-traces-2026-11-29.md`.
- Arrival already turns order `0xA` into Sentry and sets `classicStationOrder` (`classic-executor.ts`). The next activation never asked whether the station was still worth holding, so the carrier sat there.
- Own cities stay at tally 0 (`classicCityTallyOf`).

## Orient

- Classic policy only. Modern AI does not set `classicStationOrder`.
- `24A` is the station square, not the carrier's current square. Store it as `classicStationAt` when the order becomes Sentry.
- One ALG. Stack on the army-ring branch so versions continue past 0.7.18.

## Decide

- `classicOrder9Holds` is the scan. A later Sentry with `classicStationOrder` stays when it returns true. Otherwise the order and the square are cleared and the same activation reissues.

## Act

- Tests: a tallied city at distance 2 keeps the hold; distance 7 drops it; an own fighter city does not keep the arrival hold.
- `npm test`. Update the classic golden only if the hash moves.
