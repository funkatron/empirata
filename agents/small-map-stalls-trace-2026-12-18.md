# Small and Medium map stalls (2026-12-18)

## Observe
- 0.12.28 measurements (36 games, classic grade B, limit 300): Small standard 12/36 decided, Small sparse 8/36, Medium standard 2/36.
- Diagnostic (`stall/diag.mjs`, 9 Small standard games): once neutral cities run out, each side holds its own landmass. 40–55 armies stand on land with no foreign city. Transports are loaded but rarely land: Blue in islands/556771287 had 74 armies and 6 loaded transports, 3 armies landed in 300 rounds.
- Blue's loaded transports in that game sail with order 3 (wander) or `0xD` (explore) near home, never `0xB` (objective), though Blue has charted 2 of Red's 4 cities by round 200.

## Orient
- `0xDA38` (objective pick) skips a city whose tally is 0, and on grade 2 one whose tally is at least `180 − combat/10` (175 for combat 50) for an enemy city.
- Blue's tally for Red's two charted cities: 48 at round 100, 150 at round 150, 175/176 at round 200, never lower. The standing scan adds each transport's cargo every turn.
- The earlier traces listed tally writers: new game clear `0xF0D3`, capture clear `0x1980A`, first chart set 1 `0x1EA22`, army accept `0x1F55D`, objective commit `0x1DC2F`, standing adds `0x33FE`/`0x3479`. None lowers the word.

## Binary check (img.bin, read only)
- Every `disp16 = 0x051A` access: the writers above plus compares. No direct decrement.
- Pointer builds to `0x51A`: `0xB7B8` pushes `2C86:051A` and `count*2` to a far call next to the same call for `0x5E2` (file I/O: save/load).
- `0x31BB`, inside `0x30EB`: `cx = p*200 + city*2 + 0x51A`; `les bx`; `cmp word es:[bx],0; je`; `mov word es:[bx],1` (`0x31D0`); `inc 1658[p]`. The loop runs from `6384` (city count) down to 0, before the per-city owner check and the `1810` producer count traced for 0.12.27, and before the standing scan at `0x3303`.
- So each turn the word becomes 1 + current commitments. [D]

## Act
- `classicResetCityTallies` runs at the start of `classicAccountStandingTallies` (once per classic turn, before production).
- Test: `0x31A4` test in `tests/alg-ai-001-city-tally.test.mjs` fails without the reset, passes with it.
- Classic goldens: same draws (14633, 10121) and moves; hashes change because stored tallies differ. Modern goldens unchanged.
- After the fix the same game's Red-city tallies stay at 1–7.

## Measure (36 games each, classic grade B, limit 300)
| Map | Before | After |
|---|---|---|
| Small standard | 12/36 | 15/36 |
| Small sparse | 8/36 | 8/36 |
| Tiny standard | 20/36 | 21/36 |

Diagnostic on the same 9 Small standard games: 4 decided (was 2); armies landed 7–33 per side (was 3–16).

## What remains
- Each side builds only 1–3 transports (0x3490 ship mix: a transport only while fewer than 2 cities produce one, traced for 0.12.27), against 30–76 armies.
- A transport lands 4–6 armies onto an island held by about 30, and the attack fails. That is the original's pace on a two-island map, not a fault found.
