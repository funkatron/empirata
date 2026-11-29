# Q45 OODA — Sentry path toward the claimed transport (`0x45E4`)

## Observe

- `0x45E4` pushes `84E` of the unit index in `24A` and calls `0x4714`. `0x4714` returns `-1` when that square is the army's own square. Otherwise it calls `1A9E:014A` with the army mask (`0x618`). A zero return stores order 0 and calls `1E46:09C4`.
- The army mask does not include sea-class glyphs (`docs/DOS_ALGORITHM_RULESET.md`).
- Empirata kept the army on Sentry and only moved the transport (`classicArmyActivation`).

## Orient

- Classic policy only. The transport's sail to the army (`0x1F6AA` / `classicBoardGoal`) stays.
- `classicLandPath2AD8` is the chart land path already used for army orders. It rejects a charted sea goal.
- `1E46:09C4` is a fallback direction after the clear. It is not reimplemented here. The army stands still on the failure turn and reissues next time.
- One ALG. Stack on the order-9 branch so the version continues past 0.7.19.

## Decide

- While the boarding sentry still holds, step along that land path. Stay with no step when the army is already on the ship's square. When the path is null, clear the order and the claim.

## Act

- Update the boarding test that expected no step on a land path. Add the same-square hold and the charted-sea drop.
- `npm test`. Update the classic golden only if the hash moves.
