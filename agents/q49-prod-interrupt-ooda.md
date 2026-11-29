# Q49 OODA — Interrupt a long build (`0x356A`)

## Observe

- `0x3490` runs before `6D8E` increments. When `E06` is already nonnegative and not 0, it compares `6D8E + cost(army)` with the city deadline `18F4`. If the army cost is still inside the deadline and `1E46:08E3` is nonzero, `0x356A` writes `E06 = 0` and leaves the tree.
- If that test misses, `6D8E + cost(current type)` must equal `18F4` or the city is skipped. The full tree, including `0x3ADC`, runs on that equal deadline. It does not run mid-build.
- `12C2:099C` clears `637a`, then returns 0 before storing it when `63C0[player]` is 0. Computers keep `63C0` at 0. The `09C4` abort is the human chart-copy path.

## Orient

- Classic production only. `08E3` is the existing `classicRememberedArmyNearCity` (Chebyshev under 15, land path of 1 through 15).
- Empirata's clock is `requiredProductionTurns` and `city.progress`. Remaining turns greater than a first-cycle army is the deadline test. `progress === 0` still re-enters the chooser.
- One ALG. Version 0.7.24. The `637a` note is a ruleset correction, not a second behavior.

## Decide

- `chooseClassicCityProduction` returns army from an in-progress non-army build only when `classicInterruptForNearbyArmy` is true.

## Act

- Tests for the long fighter, the nearly finished fighter, an army build, and an empty ring.
- `npm test`. Update the classic golden when the hash moves.
