# ALG-AI-001 fighter homing `0x1FB92` and city order `0x1DC3C`

```text
RUN_ID: fighter-home-1dc3c-2026-11-28
TRACE_ID: fighter-home-1dc3c
IMAGE_SHA256: 145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b (227408)
FINDING: 0x1FB92 homes a fighter onto an own carrier (order 6, 24A = carrier index, 180C updated). 0x1DC3C sails a ship to a known non-neutral city (order 0xB, 24A = city location).
EMPIRATA_GAP: 0x1FB92 and 0x1FA10 run in v0.7.14. 0x1DC3C runs in v0.7.15. The 0x1F94E lists are empty, so a full tank only draws rand()%3.
NOTES: tasking 0x1F7B8; home 0x1FB92; city drop 0x1FA10; order 6 dispatch 0x3F9A; city order 0x1DC3C; order 0xB dispatch 0x41C0
```

Type 1 reissue is `0x4462` case 1 (`0x4482`), a far call to `1F23:0588` (`0x1F7B8`). The two homes of a fighter are inside that task. `1E46:08A7` is the already-decoded alive-and-ours test (`0x1ED07`).

## 1. When tasking reaches the carrier search [D]

`0x1F7B8` copies `163C[unit]` into `91B4`.

- Fuel `>= 63B9` (20): halve `91B4`. If `180C[unit] >= 0`, subtract 4. Then `0x1F94E` with count 10 and list `2C86:(6CB4*0x3C+0x78)`. A hit returns. If the retry word is still 0, `rand() % 3`: remainder 0 continues, 1 jumps to the carrier section below, 2 calls `0x1F920` (order 3) and returns. The continue calls `0x1F94E` with count `0x14` and list `2C86:(6CB4*0x28+0xD02)` (the 20-slot hostile ring). A hit returns. A set retry word calls `0x1F920` and returns. Otherwise fall through.
- Fuel `< 20`: do not halve, and do not call either list. Go straight to the carrier section. `91B4` is still the raw fuel, so the later `fuel == 91B4` test is true.

The earlier note that tasking skips the fighter when the tank is not full is wrong. A short tank skips the halve and the two lists, then still searches.

Carrier section, before either home call:

- `62EC != 0` and the order byte is 3: threshold is 14 when `180C >= 0`, else 12 (`0` or `1`, times 2, plus `0xC`). If that threshold is still below `91B4`, call `0x1F920` and return.
- `62EA != 0` (grade 2): `call 0x1FB92(unit, 1)`. Nonzero returns.
- `call 0x1FA10(unit)`. Nonzero returns. This is the own-city heading below, and it drops a home.
- `call 0x1FB92(unit, 0)`. Nonzero returns.
- Else set the retry word and jump back to the count-10 list. That pass skips the `rand() % 3`. If the count-`0x14` list also misses, the set retry word calls `0x1F920` and returns. It does not search for a carrier again.

`0x1F94E` is the list walk already traced: first nonzero location within `91B4`, order 4 when fuel equals `91B4`, otherwise order 5. `0x1F920` writes order 3.

## 2. Staying with a carrier, `0x1FB92` argument 1 [D]

`[bp+6]` is the fighter. `[bp+8]` is the flag from the caller. Fighter location is `84E`.

When the flag is nonzero and `180C[fighter] >= 0`, `DI` is that carrier index.

- Carrier `84E == 0`, or the carrier's order byte is 8: write `180C[fighter] = 0xFFFF` and return 0. No decrement.
- Else Chebyshev distance to the carrier, then add `(distance − 1) / 5 + 1`. This padding is unconditional on this path. `62EC` does not gate it.
- Fighter fuel `<` the padded distance: decrement `180C[carrier]`, write `180C[fighter] = 0xFFFF`, return 0 (`0x1FC76` / `0x1FC87`).
- Fuel covers it: order byte 6, `24A[fighter] =` the carrier index, return 1. The count is not changed.

When the flag is 0, or `180C` is still negative, this block is skipped and the search in §3 runs.

## 3. Choosing a carrier [D]

`rand() % 6D9E` picks the start. The scan steps forward through every other unit and stops when it returns to the start. A candidate must be all of:

- type byte 6
- `1E46:08A7` nonzero (slot occupied and owned by the current player)
- `84E` nonzero and different from the fighter's square

Then:

- If fuel `!= 91B4` and `180C[fighter] >= 0`, the carrier's order byte must be 9. Any other order skips it. A short tank left `91B4` equal to the fuel, so this test does not run. A full tank has already halved `91B4`, so the test does run whenever the fighter is already homed.
- Chebyshev to the carrier. If `62EC != 0`, add `(distance − 1) / 5 + 1`. Fuel `<` the padded distance skips it.
- Flag nonzero (the grade-2 call only): skip a carrier whose order byte is 8. Skip it when `180C[carrier] > 163C[carrier]` (the count is greater than the carrier's remaining HP). Equal HP is accepted. The flag-0 call does not apply either check.

Accept (`0x1FDC6`):

- If `180C[fighter] >= 0`, decrement `180C` of the carrier it used to name.
- Increment `180C[new carrier]` (`0x1FE0C`).
- `180C[fighter] =` the new index (`0x1FE1B`).
- Order byte 6. `24A[fighter] =` that same index.
- Return 1.

A full pass with no accept returns 0. The first home takes a carrier from `-1` to 0.

## 4. Order 6 on the next dispatch [D]

`0x3F9A` reads `24A` as a unit index (`8AD6`), not a heading.

Status 1 (reissue, so `0x1F7B8` runs again) unless every one of these holds:

- that unit's `84E` is nonzero
- its owner `17FA` is the current player
- its square is not the fighter's square
- its type byte is 6
- Chebyshev to it is `<=` remaining fuel (`8ACE`)

Otherwise status 0 and the picker stays `0x45E4`.

## 5. Dropping the home to head for an own city [D]

`0x1FA10` is the call between the two `0x1FB92` calls. `rand() % 6384` starts a city walk. A second `rand() % 2` picks the step: nonzero steps `+1`, zero steps `-1`, wrapping through the city count.

Keep a city when its owner `1098` is the current player, its `19D8` location is not the fighter's square, and fuel `>=` the Chebyshev distance. A full tank (`163C == 0x14`) also skips a city at distance `<= 5`.

On a hit: order byte 7, `24A` = the city location. If `180C[fighter] >= 0`, decrement the named carrier (`0x1FB42`) and write `0xFFFF` on the fighter (`0x1FB4E`). Return 1. No hit returns 0.

## 6. `0x1DC3C`, order `0xB` [D]

Callers, both near and both inside segment `1D09`:

| Caller | When |
|---|---|
| Warship reissue `0x1D21D` | Hunt `0x1DE2A` returned 0, then `rand() % 2` is nonzero. Remainder 0 skips this call and goes to the `62F2` escort test. |
| Carrier reissue `0x1D3F0` | The `n=10` probe missed and the hunt returned 0. No rand. |

Argument is the ship index. Cities run from `6384 − 1` down to 0. Best starts at `0x2710`. A city is kept when all of these hold:

- `51A[current player][city]` is nonzero (the city is known)
- owner byte `1098` is nonzero (neutral is out; the owner does not have to be the current player)
- Chebyshev from the ship to `19D8[city]` is strictly smaller than the best
- `1E46:0CBA` of the city location is nonzero (a charted sea square beside it)
- sea path `1A9E:006C` is nonzero and `<=` the best

A hit writes order byte `0xB` and `24A` = the city location, then sets best to that path length minus 1 and keeps scanning. A later city replaces the order only when it beats the new best. After the scan, best still `0x2710` returns 0. Otherwise return 1.

The carrier caller jumps to its epilogue on 1 and does not write `24A` again. The warship caller returns on 1 the same way. The order and the location were stored inside `0x1DC3C`. A later store of the returned AX would have replaced the city location with 1.

`0x41C0` then reads that location as the goal (`8AD6`) against the ship's square (`8AD8`):

- Chebyshev `< 2`: status 1.
- Goal glyph owner `6C82` is the current player and the distance is `> 10`: status 1.
- Otherwise status 0. The picker stays `0x46FC`.

So a long trip toward the ship's own city is dropped, and arriving next to the city (distance under 2) is dropped. A city owned by someone else is kept at any distance of 2 or more.

## Empirata

| DOS | Empirata |
|---|---|
| `0x1FB92` order 6 and the `180C` count | v0.7.14 `classicFighterTask`. Carrier count is `classicCarrierLink`. The fighter stores `classicHomeCarrierId` |
| `0x1FA10` order 7, which clears the home | v0.7.14, between the two home calls. `classicFighterCityOrder` |
| `0x1DC3C` order `0xB` | v0.7.15 `classicShipCityOrder`. The ship stores `classicCitySail`. A carrier calls it after the station probe and the hunt miss. A warship calls it when the reissue coin is odd |
| Order 6 dispatch `0x3F9A` | v0.7.14. A step onto the carrier boards. The count is not decremented |

## Not in this trace

The two `0x1F94E` lists are only named by the pointers pushed above. `0x45E4` (order 6 picker) and `0x46FC` (order `0xB` picker) are not re-opened. Slot free of a homed fighter still does not decrement the carrier; that stays the `0x19F51` note in the `180C` trace.
