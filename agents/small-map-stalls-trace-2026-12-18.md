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

## Transports and losses
- Transports built per side over 300 rounds: 8–12, from 1–2 producing cities at a time (0x3490 ship mix, traced for 0.12.27). Half are lost. That matches the traced tree.
- Unit losses by cause, 4 Small games (`stall/loss.mjs`): fighters out of fuel 468, armies in combat 291, fighters in combat 81, transports in combat 69. Up to 9 of 11 cities build fighters (0x3B45 fighter pressure, traced).
- The fuel losses: fighters with no order fly a fixed heading from fuel 20 to 0. 239 of 247 sampled crashes had no order; 110 were more than 10 squares from an own city.

## Fighter low fuel (`0x3F64`)
- Binary (`0x3F65`–`0x3F93`): `cmp word [8AD0],1; jne → 0x3F0C`; threshold 14 when `180C[unit] >= 0`, else 10; `cmp threshold, [8ACE]` (fuel); `jl → 0x3F0C`; else `mov ax,1; retf`. Status 1 sends the unit to its type reissue. `agents/alg-ai-001-order3-45a2-trace-2026-11-24.md` already had this [D].
- Empirata reissued a wandering fighter only when its heading left the map (`classicShipReissues`). The low-fuel gate only skipped the random turn and kept the heading.
- Fix: `classicFighterWanderLowFuel` in `classicFighterHandledThisActivation`. Tasking (`0x1F7B8`) then finds a carrier or own city within the fuel (order 6 or 7).
- Fighter fuel losses in the same 4 games: 468 → 111.
- Test in `tests/alg-ai-001-fighter-home.test.mjs` fails without the gate, passes with it.
- Classic goldens: continents 14633 → 14685 draws, islands 10121 → 12071. Modern unchanged.

## Both fixes (36 games each, classic grade B, limit 300)
| Map | 0.12.28 | + tally reset | + fighter low fuel |
|---|---|---|---|
| Tiny standard | 20/36 | 21/36 | 23/36 |
| Small standard | 12/36 | 15/36 | 17/36 |
| Small sparse | 8/36 | 8/36 | 8/36 |
| Medium standard | 2/36 | – | 1/36 |

## What remains
- Each side builds only 1–3 transports (0x3490 ship mix: a transport only while fewer than 2 cities produce one, traced for 0.12.27), against 30–76 armies.
- A transport lands 4–6 armies onto an island held by about 30, and the attack fails. That is the original's pace on a two-island map, not a fault found.

## Medium (70×42) after 0.12.29: 9 games, classic grade B, limit 300
Diagnostic `stall/diag.mjs` (3 layouts × 3 seeds), then `land.mjs`, `wander.mjs`, `gone.mjs` on continents 11.
- None of the 9 ended before round 300.
- Islands and archipelago: the same sea bottleneck as Small. 1–3 transports per side carry 4–6 armies each; 10–19 neutral cities are still untaken at round 300 on two archipelago maps; 30–150 armies per side stand on land with no foreign city.
- Continents 11: one landmass. Red holds 25 cities and 296 armies; Blue holds 6 cities on a peninsula in the south-west whose neck is about 8 squares wide.
  - Blue defends the neck with about 10 armies around its city at (4,18).
  - Red armies reach the neck one or two at a time (some on Move To a remembered square, most wandering) and die there: about 2 a round.
  - Red never charts the peninsula's interior, so its armies cannot take a city task there (`0x1F55C` needs a nonzero tally, set only by a chart).
  - 146 of Red's 194 armies wander more than 20 squares away; grade 2 tasks an army only to a city within 20 and at most about 6 per city.
- Nothing here contradicts a traced DOS rule. The computer does not mass an attack: each army picks its own target, and there is no gathering step in the traced code.
- Open: the one-step move check `12C2:099C` (prototype shelved as `proto-move-check.patch`) changes which squares an army may step onto (own-army squares, enemy units). It may change the neck fight; not yet measured on Medium.

## Move-check prototype (`12C2:099C` + `0x4B52`) on 0.12.29
Shelved patch `proto-move-check.patch` (git `stash@{0}`), applied without commit and measured against 0.12.29. 36 games per row, classic grade B, limit 300; per-game figures are both sides together.

| Map | Build | Decided | Mean round | Landed | Cities captured | Units lost |
|---|---|---|---|---|---|---|
| Tiny | 0.12.29 | 23/36 | 162 | 5.1 | 5.7 | 43 |
| Tiny | prototype | 27/36 | 154 | 6.8 | 6.4 | 46 |
| Small | 0.12.29 | 17/36 | 237 | 24.9 | 19.8 | 131 |
| Small | prototype | 15/36 | 246 | 30.3 | 22.8 | 159 |
| Medium | 0.12.29 | 1/36 | 296 | 60.2 | 35.6 | 262 |
| Medium | prototype | 3/36 | 296 | 78.4 | 38.5 | 297 |

- More armies land and more cities fall on every size; more units are lost.
- Decided counts move both ways (Tiny +4, Small −2, Medium +2): within noise at 36 games.
- Medium continents 11 still runs to round 300 in both builds. The neck fight is unchanged.
