# ALG-AI-001 carrier station gate `180C` and reissue `0x1D29E`

```text
RUN_ID: carrier-180c-2026-11-28
TRACE_ID: carrier-180c
IMAGE_SHA256: 145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b (227408)
FINDING: 180C[unit] is a signed word. A carrier runs the n=10 city scan only while that word is negative. Fighters store a carrier index there and increment the carrier's word.
EMPIRATA_GAP: order 0xA and the n=10 probe are still not run. Empirata has no 180C word.
NOTES: alloc 0x8C1; spawn 0x1ECCF; home 0x1FE0C and 0x1FE1B; reissue 0x1D29E–0x1D44C; dispatch clear 0x3DA8
```

`ES:180C` is a far pointer, same shape as `84E` and `17F6`. Startup allocates `0x7D0` bytes (`0x8C1`–`0x8D5`), 1000 words. The word is `180C[unit]`, index `unit * 2`. It is not fighter fuel. Fuel and ship HP stay in `163C`.

## 1. What the word holds [D]

Spawn `0x1EC52` writes the new slot and sets `180C` to `0xFFFF` (`0x1ECCF`), in the same pass that writes type `1AB2`, owner `17FA`, order 0, and `24A` 0.

The only store of a unit index is `0x1FE1B`, in `0x1FB92` (called from fighter reissue at `0x1F8E9` and `0x1F908`):

- The candidate slot must be type 6 (carrier) and `1E46:08A7` must return nonzero.
- If the fighter's word is already `>= 0`, the carrier's order byte must be 9.
- Reject the carrier when its word is greater than its remaining HP (`163C`).
- On accept: `180C[carrier]` increments (`0x1FE0C`), `180C[fighter] = carrier index`, the fighter's order byte becomes 6, and `24A[fighter]` becomes that same index.

A fresh carrier therefore stays at `-1` until the first fighter homes, and the first increment makes the word 0.

Release paths that still have a live carrier decrement that carrier's word, then write `0xFFFF` into the fighter:

| Site | When |
|---|---|
| `0x1FB42` / `0x1FB4E` | fighter path, word was `>= 0` |
| `0x1FC76` / `0x1FC87` | the home routine's give-up path |

Slot free `0x19CBE` (callers `0x18F5A`, `0x190CF`, `0x196D8`, `0x19B5E`) zeros `84E` and then sets this unit's word to `0xFFFF` (`0x19F51`). It does **not** decrement. If the word was `>= 0`, it also sets `180C` to `0xFFFF` on every type-1 unit whose word equals this unit's index (`0x19F34`). Freeing a homed fighter therefore drops the fighter's pointer and leaves the carrier's count where it was. Freeing the carrier clears the fighters that named it and writes `-1` over the count.

## 2. Where the sign is tested [D]

Negative means the `jl` branch. Zero counts as non-negative.

| Site | Negative | Non-negative |
|---|---|---|
| Carrier reissue `0x1D2FE` | run the city scan below | skip it and go to the hunt at `0x1D3C8` |
| Dispatch `0x3DD1` | see the grade-2 clear below | leave the order alone |
| Order 3, fighter only, `0x3F7B` | fuel threshold 10 | fuel threshold 14. Status 1 when fuel is at or under the threshold |
| Fighter step `0x1FE92` | explore threshold 10 | explore threshold 14. At or under the threshold, skip the explore probe |
| Ship step `0x1D60F` | a type-6 ship still takes the explore probe | a type-6 ship skips it (joins the order-8 / order-`0xB` skip at `0x1D632`) |
| Fighter task `0x1F7FA` | do not change `91B4` | after the full-tank halve, subtract 4 |

The earlier note that `91B4` loses 4 when the word is negative is backwards. The subtract is the `>= 0` path.

Dispatch clear, before the order jump table: type must be 6, `ES:62EA` must be nonzero, and the order byte must not be 5. `62EA` is mode word `62E8[1]`. Grade 1 leaves every `62E8` word at 0, so this clear does not run. Grade 2 sets them to 1, so a grade-2 carrier whose word is still negative loses any order other than 5 at the start of dispatch. An order `0xA` written on the previous reissue is cleared on the next activation while the word stays negative.

## 3. Carrier reissue `0x1D29E` [D]

Type 6 enters here from `0x449E`. Argument is the unit index.

1. Grade flag `ES:504 != 0` and `17F6 < 5`: `call 0x1D6AA` with limit 5. Already in Empirata on grade 2.
2. City scan only when `180C < 0`. Cities run from `6384 - 1` down to 0. Keep a city when owner `1098` is the current player and `E06 == 1`. Distance is `1E46:0957`. Best starts at `0x270F`. Only a strictly smaller distance replaces it. The city location comes from `19D8`.
3. If the saved location is 0, or the best distance is `<= 10`, skip the probe.
4. Otherwise `call 0x1D452` with `n = 10`, the city location, and the carrier location. Nonzero: order byte `0xA`, and `24A` gets the returned AX (`0x1D449`).
5. Else `call 0x1DE2A`. Nonzero: order byte `0xA` and return. `24A` was stored inside the hunt.
6. Else `call 0x1DC3C` (also from warship reissue at `0x1D21D`, and there only when `rand() % 2` is nonzero). The routine itself writes order `0xB` and the city location. Nonzero: the caller returns without a second order write. Full path: `agents/alg-ai-001-fighter-home-1dc3c-trace-2026-11-28.md`.
7. Else one `25E6:0F64` draw. Nonzero: order `0xD` and store AX in `24A`. Zero, and the order is not already 3: order 3, then `03BF:0C46` stores the new heading in `24A`.

`E06[city] == 1` means the city is set to produce a fighter. `63C2`, `63C4`, and `63C6` are `63C0[1..3]`: zero is a computer, and only a computer's starting city is initialized to type 1. See `alg-ai-001-setup-63c0-trace-2026-11-28.md`.

## Empirata mapping

| DOS | Empirata |
|---|---|
| `180C` word, `-1` at spawn, carrier index on a homed fighter, count on the carrier | no field |
| `n = 10` probe and order `0xA` | not run |
| Grade-2 dispatch clear of a carrier order other than 5 | not run |
| Fighter fuel 14 vs 10 from the sign | a different fuel check, not this word |

## Not in this trace

Do not treat "negative means no fighter is aboard" as exact. Slot free of the fighter does not decrement the carrier. `1E46:08A7` is the alive-and-ours test (`0x1ED07`). Homing, the city drop `0x1FA10`, and `0x1DC3C` are in `alg-ai-001-fighter-home-1dc3c-trace-2026-11-28.md`. Order `0xA` dispatch stays the earlier note in `alg-ai-001-carrier-1de2a-trace-2026-11-25.md`: at the goal the order becomes 9.
