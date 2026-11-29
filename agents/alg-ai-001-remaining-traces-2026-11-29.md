# ALG-AI-001 remaining traces (2026-11-29)

Image SHA-256 `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b` (227408 bytes). The image is not in the repo. Linear address is `segment * 16 + offset`.

These are the routines that were still open after the city-tally slice. The order-3 tail is the engine change that follows this record. The other routines are [D] and stay out of that change.

## `0x1F0DF` is the rim test [D]

Prologue `0x1F0DF`, `retf` `0x1F119`. The argument is a map index. `idiv 0x64` splits it into row `y` and column `x`. The function returns 1 when `y` is 0 or 59, or `x` is 0 or 99. Otherwise it returns 0. That is the same border as `1E46:0C7F`.

Near callers: `0x1E6CF`, `0x1E90D` (inside the chart routine `0x1E901`), `0x1F160`, `0x1F1B1`. Charting returns immediately when the square is on the rim (`0x1E915` jumps to the epilogue). Empirata's `playable()` already rejects that border on a 100×60 map.

The following routine, `0x1F11A`, counts sea neighbors and skips a square when `0x1F0DF` says it is on the rim. That is the near twin of `1E46:0CBA`.

## Loaded-transport order 3, `0x1D16C` [D]

`0x1D094` reads the cargo count (`12C2:0DAD`). Cargo other than 0 always enters `0x1D114`. The coin is `rand()` divided by 2. A nonzero remainder tries the city objective `0x1DA38` and then the explore cell `03BF:0D34`. A zero remainder tries them in the other order.

A successful objective returns at `0x1D1A1` (the objective function already stored the order). A successful explore cell stores order `0xD` and writes the cell into `24A`.

When both miss, `0x1D178` compares the order byte with 3. If it is already 3, the function returns and leaves `24A` alone. Otherwise it stores order 3 and calls `03BF:0C46` (linear `0x4836`), then stores that heading in `24A`.

An empty transport calls `0x1D92C`. A nonzero return leaves the order that function wrote. A zero return stores order `0xE` and falls into the same `0x4836` store, so `24A` is a heading rather than a city. Empirata v0.7.21 runs that search.

## `0x1D92C` empty-transport city search [D]

One caller, `0x1D0F4`. Cities run from high index down to 0. A city is skipped unless its owner byte `1098` is the current player and its production word `E06` is 0. The city's Chebyshev distance to the ship must be strictly inside the best so far (the best starts at `0x2710`). `1E46:0CBA` must return 0, so the city has no charted sea neighbor. `1E46:08E3` (linear `0x1ED43`) must return 0. The path `1A9E:006C` must be nonzero and no longer than the best.

On a hit the order byte becomes `0xE`, `24A` becomes the city location, and the best becomes `pathLength - 1`. The scan continues. If the best is still `0x2710` the function returns 0, otherwise 1.

`1E46:08E3` walks the 20-slot ring below. It returns 1 when any nonzero slot is within Chebyshev 14 of the city (`cmp ax, 0xF; jge` skips) and `1A9E:004C` returns a path of length 1 through 15. `0x1D92C` then skips that city.

## Order 9 hold, `0x40E4` [D]

One caller, `0x3E2B`. Cities run from high index down. A city whose tally word `51A` is 0 is skipped. If any remaining city is within Chebyshev 6 of `24A` (`ds:0x8AD6`), the function returns 0 and the order stays. If none do, it returns 1 and the order is dropped. Own cities stay at tally 0, so a station beside an own fighter city does not hold unless some other tallied city is within 6 of `24A`.

`0x4152` (order `0xA`) and `0x41C0` (order `0xB`) match the notes already shipped in v0.7.13 and v0.7.15.

## Sentry path `0x45E4` and the step `0x4714` [D]

`0x45E4` has one caller, `0x44FF`. `24A` is a unit index. The function pushes `84E` of that unit and calls `0x4714`. It does not test the path itself.

`0x4714` returns `0xFFFF` when the goal is the unit's own square `8AD8`. Otherwise it builds a per-player mask (army `8AD0 == 0` uses base `0x618`, fighter uses `0x67E`, another type uses `0x6E4` when flag `62FA` is 0 and `0x74A` otherwise) and calls `1A9E:014A`. A zero return sets the order byte to 0 and calls `1E46:09C4`. The direction word comes back in the local at `[bp-2]`.

The army-sentry status-0 path is therefore "path to the claimed unit's square, and clear the order if that path fails." Empirata v0.7.20 steps along the land chart and clears the order when that path fails. The transport still sails to the army. Empirata v0.7.22 runs `1E46:09C4` on that failure.

## Picker `0x46FC` [D]

One caller, `0x4511`. When `24A` (`ds:0x8AD6`) is 7 or less, it calls `0x45A2` and returns. When `24A` is greater than 7, it pushes `24A` and calls `0x4714`. A heading uses the compass picker. A map location uses the path step.

## Who writes the two `0x1F94E` lists [D]

Both lists live in segment `0x2C86`.

The 30-word table at `player * 0x3C + 0x6E` is cleared at new game by the loop at `0xF1EE` (6 groups of 5 words). The fighter's first `0x1F94E` call (`0x1F816`) reads 10 words at `+0x78`, which sits inside that table (group 1, slot 0). No instruction stores a nonzero word there. Activation (`0x3CA3` → `0x499E`) zeros a word in those 30 slots when it equals the unit's `84E`. The first fighter probe therefore misses for a new game. A save file is the only way those words become nonzero, and this pass did not find a save block aimed at `0x78`.

The 20-word ring at `player * 0x28 + 0xD02` is cleared at new game by the loop at `0xF26C` (20 words per player). The save load at `0xB484` copies `0xA0` bytes (4 players × 20 words) into that base.

The gameplay insert is `0x1EA94`, called only from the chart routine at `0x1EA5C`. Charting reaches it when the glyph owner `6C82` is not 0 and the class byte `6D44` is 0 or `0xFF`. A city (class `0xFF`) has already taken the tally path and returned, so the insert that runs is class 0, an army. The arguments are the map location and the player index. Class 2 and above go to the 5-slot hunt list `0x1EB32` instead. Class 1, a fighter, is stored in neither list.

`0x1EA94` scans the 20 words from the high index. The same location already present is left alone. Otherwise the location is written into the highest-index zero slot. When every slot is nonzero, each slot is copied one place toward the higher index and the new location is written at slot 0.

`0x499E`, called from unit setup at `0x3CA3` with the unit's `84E`, zeros any slot in this ring (and in the 30-word table) whose word equals that location.

`0x1F5F4` (one caller, `0x1F2F7`) walks the ring from slot 0. A zero slot is skipped. The first slot within Chebyshev 12 of the army (`cmp ax, 0xC; jg`) with a nonzero `1A9E:004C` path sets the order byte to 5 and `24A` to that location, then returns 1. If none qualify it returns 0.

`0x3ADC` only reads the ring. A nonzero slot with a nonzero `1A9E:004C` path against `ds:0x8ACC` sets production word `E06` to 0 and returns 1.

The fighter's second `0x1F94E` call (`0x1F862`) reads 20 words at `+0xD02`. Empirata v0.7.18 inserts a charted enemy army and sends an army to the first slot within 12. Closed 2026-11-29: the 10-slot table has no gameplay writer, and Empirata leaves it empty. v0.7.26 walks the 20-slot ring from this same `0x1F94E` after that miss. Empirata v0.7.23 runs `0x3ADC`: the first ring slot with a land path to the city sets that city's production to army.
