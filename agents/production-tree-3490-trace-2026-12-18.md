# Computer city production `0x3490`: full trace (2026-12-18)

## Question

Why are classic island games so slow? Instrumenting Islands 7 Sparse, grade 2, on v0.12.26:

- Each side has only 2–3 armies by round 100.
- Cities build transports, then battleships, then carriers.
- 9 neutral cities remain at round 100.

Empirata's production chooser (`classic-production.ts`) is labelled "Empirata staging". The ruleset section ALG-AI-002 is a "priority sketch".

Evidence comes from Edward's unpacked 2.05C image (SHA-256 `145cfabac7ec…`), read as bytes only. The data segment base is `0x2E320`.

## Observe [D]

### What the counts mean (`0x30EB`, recount after a change)

- `ES:1810[p*16 + t*2]` is the number of the player's cities **producing** type `t`. Each owned city adds 1 at its `E06` (`0x3219`–`0x323E`). It is **not** the living unit count.
- `ES:15DA[p*0x12 + t*2]` is the number of **living** units of type `t`. Each live own unit adds 1 (`0x32F7` human, `0x335D` computer). So `15DC` is living fighters and `15E0` is living transports.
- `ES:1AA0[p*2]` is the number of cities owned (`0x320A`).

### Neighbour counts (`1E46:0D1F`)

- It counts the 8 neighbours of the city on the **true** map (`ES:234`, no player offset).
- A sea-class glyph (`6CD6 != 0`) adds to `8AC6` (sea). Anything else adds to `8AC4` (land). Units count by their class: a ship is sea, an army is land.

### Other inputs

- `8AC8` (`0x38F0`) is **0** when one of the 8 neighbours is glyph 3 on the **true** map (`[ES:234] + 8ACC + 6300[d]`, no player offset), else 1. Glyph 3 is empty land: no city and no unit. Empirata's `cityAdjacentTransport` reads it as "a transport is beside the city", which is wrong.
- `0x383D` counts the player's **own** armies:
  - within Chebyshev 6 of the city,
  - not standing on a transport square (true glyph class 3),
  - with a `1A9E:004C` land path (`2B1C`) from the army to the city.
  - It counts no enemies.
- The grade flags `62E8` and `62F0` are 1 on grade 2.

### The tree

Cities run high to low. Only owned cities. `prod` = `1810`, `living` = `15DA`, `cities` = `1AA0`.

```
type = E06
if type < 0                                   → DECIDE
if type ≠ army and 6D8E + armyCost < 18F4 and 1E46:08E3(city)   → army, FINISH     (0x3501, Empirata v0.7.24)
if 6D8E + repeatCost(type) ≠ 18F4             → next city   (decides only on the turn a unit was produced)
if land == 0                                  → 0x393A, FINISH
if grade2 and type > fighter and prod[army] < prod[transport]   → army, FINISH
if type == fighter:
    grade 2: if prod[army] == 0 and living[fighter] ≠ 0 → army, FINISH
             if prod[transport] > prod[army]            → army, FINISH
             → TAIL
    grade 1: if living[fighter] == 0 → TAIL
             if cities == 1          → DECIDE
             → TAIL
if type ≠ army                                → next city   (a ship city keeps its ship)
(army)
if grade2 and sea > 0 and prod[transport] == 0 and prod[army] > 1 → transport, FINISH
if 0x383D ≤ 5                                 → next city   (keep making armies)
if 8AC8 ≠ 0 (no empty land beside)             → DECIDE
if prod[army] > 1                             → DECIDE
→ next city

DECIDE (0x3736):
    E06 = army
    if land == 0                              → 0x393A, FINISH
    if grade2 and prod[transport] > prod[army] → FINISH        (army)
    if 0x3ADC (army-ring threat)              → TAIL           (army)
    if 0x3B45                                 → TAIL           (it wrote fighter or army)
    0x39A9 (ship mix)
TAIL (0x3790):
    if sea == 0                               → FINISH
    if prod[transport] == 0 and cities > 1    → transport
FINISH (0x37D5): if E06 changed, 18F4 = 6D8E + firstCost(E06), then recount (0x30EB).
```

Note: inside one city's decision, the `prod` counts are the values from before this city changes. Recounting happens only at FINISH.

### `0x393A` (land == 0)

The ruleset doc has this reversed.

- `cities ≤ 1`: a transport if `living[transport] == 0`, else an army.
- `cities > 1`: an army city goes to the ship mix (`0x39A9`); any other city keeps its type.

### `0x3B45` (fighter pressure)

- **Inland** (`sea == 0`):
  - an army if `3·living[fighter] ≥ living[army]` and empty land is beside the city (`8AC8 == 0`);
  - otherwise a fighter.
  - Returns 1 either way.
- **Coastal:**
  - an army (returns 1) if `0x383D ≤ 2` and empty land is beside the city;
  - otherwise a fighter, returning 1 if `cities/2 > living[fighter]`, else 0. A return of 0 means the ship mix overwrites the fighter.

### `0x39A9` (ship mix, on **producer** counts)

1. Set battleship.
2. For `T = 6` down to `2`: if `prod[T+1] ≥ prod[T]`, set `T`. The last write wins, so with no ship cities it is the destroyer.
3. If `prod[battleship] == 0` and grade 2: battleship.
4. If `prod[carrier] == 0`: carrier.
5. If `prod[transport] < 2`: transport.
6. If grade 2, `prod[transport] ≠ 0` and `prod[destroyer] == 0`: destroyer.

## Orient: Empirata today (`chooseClassicCityProduction`)

1. Every count is a **living** unit count (`classicInventoryBlock0x30EB`). DOS uses **producer** counts everywhere except `15DA` (fighters, armies, transports in `0x393A`, `0x3B45` and the fighter branch).
2. Empirata has no "current type" branches, so ship cities do not keep their ship. It runs one flat order:
   - no defender → army (no DOS basis);
   - more than 5 **enemies** within 6 → army (DOS `0x383D` counts **own** armies);
   - then transports below 2, a battleship, a carrier and a destroyer, all **before** the threat and fighter checks.
   DOS's fresh decision defaults to an army, and reaches the ship mix only when `0x3ADC` and `0x3B45` both decline.
3. An army city in DOS keeps making armies until more than 5 of its own reachable armies are within 6. Empirata has no such rule.
4. `0x393A` follows the reversed doc.
5. The fighter branch (grade 2: switch to armies once a fighter exists and no city makes armies) is missing. A computer starts on a fighter (ALG-AI-003).

## Island start, step by step on grade 2

1. The city starts on a fighter.
2. After the fighter, it switches to armies (`prod[army] == 0`, a fighter alive).
3. It makes armies until more than 5 reachable armies are within 6.
4. Then it decides afresh: an army unless `0x3B45` picks a fighter (only while `cities/2 > fighters`) or declines. On declining, the ship mix gives a transport (`prod[transport] < 2`).
5. A second city with transports below the army count makes a transport at TAIL.

Empirata builds transports, a battleship and a carrier first, and few armies, as the instrumented game showed.

## Decide

Edward chose to ship the tree (v0.12.27): `chooseClassicCityProduction` and `dosShipMixChoice` follow it. The old staging tree and its living-count helpers are gone.

## Measured

108 Tiny games (3 layouts × 6 seeds × 6 dice, grade 2, limit 150):

| Build | Decided | Mean round |
|---|---|---|
| 0.12.26 (staging tree) | 33 | 127.2 |
| `0x3490` tree, producer counts | 63 | 98.2 |
| + Tiny explore box (Empirata-only, reverted) | 64 | 97.9 |

Islands 7 Sparse, round 100: 3 neutral cities left, against 9 on 0.12.26.

## Idle armies on maps that still stall (2026-12-18)

Islands 7 Tiny, `0x3490` prototype, round 150:

- Two islands: Blue holds 5 cities and 23 armies; Red holds 1 city and 18 armies.
- Red's city (41,35) is 12 squares from Blue's island. Blue first charts it at round 92–142, depending on the dice. Red never charts a Blue city.
- Each transport carries 1–2 armies and sails at once. That matches `0x1D114` [D]: any cargo triggers the reissue, with no capacity wait. See `alg-ai-001-transport-boarding-trace-2026-11-27.md`.
- With no known city (tally 0), `0xDA38` returns nothing, so the transport sails to a random uncharted square (order 0xD). The draw covers the whole 100×60 grid, and 94% of a Tiny grid is open-sea padding.
- When ten draws find nothing, order 3 keeps a fixed heading (`0x1D16C`), so transports leave the land block.
- Units chart only adjacent squares, so a city across a strait is found by chance.

Across 8 stalled games, one side has never charted an enemy city by round 150 in 6 of them. Of the 7 sides that did see one, none captured it.

Drawing explore squares inside the Tiny block alone moved 63 → 64 of 108, so random exploring is not the main cost. The stalls follow the DOS pace: discovery at one-square sight, then one- or two-army landings against a defended city. No DOS routine was found that waits for a full transport.
