# Q53 — ship step, sealift length, fuel, embarked armies

## Observe

- `0x1D50E` calls `0x1DF56` only when the order byte is not `0xE`. `0x1DF56` returns immediately unless the order is `0xE`. The only caller is `0x1D5BA`, so the pickup scan does not change a ship step.
- `0x485E` writes a direction and `0x1D50E` returns before the grade-1 masks. Order 8, transport order `0xB`, and a carrier with `180C < 0` skip it.
- `0xDA38` keeps a city when Chebyshev is strictly under the running best and `1A9E:006C` is nonzero and no greater than that best. The best then becomes the path length minus 1. Empirata ranks by Chebyshev.
- `0x18BFF` subtracts `(move points − 1)` from fuel on a stay when the chart glyph class is not 6 and move points are greater than 1, then the normal decrement runs. Class 6 skips the extra subtract. `settleFighterLoiter` already drops unused moves for an airborne fighter that is not aboard and not on an owned city.
- `classicArmyActivation` returns before the class-3 chain when `unit.aboard` is set. The executor also skips cargo.

## Orient

- Classic policy only. One behavior per PR. Docs that only correct stale paragraphs stay off the version bump.
- Do not invent a writer for the empty 10-slot fighter list, and do not run a DOSBox campaign save.
- A fighter on a carrier square is aboard in this engine, so the class-6 skip is already the aboard return. Owned-city refuel stays.

## Decide

1. v0.7.28 — ship explore probe before contact.
2. v0.7.29 — loaded-transport objective uses path length minus 1.
3. v0.7.30 — activate an embarked army on the class-3 chain and disembark a land step.
4. Docs, no version bump — ALG-006, ALG-007, ALG-002 mapping, ALG-010 fuel formula, workstream and roadmap lines.

## Act

Branch each slice `cursor/<desc>-8ab4`, stack the later PRs, and run the focused tests plus the classic goldens.

## Result

The fuel window is recorded in ALG-010 and was not given a second subtraction. `settleFighterLoiter` already drops unused airborne moves, and a fighter on a carrier is cargo.
