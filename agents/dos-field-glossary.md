# DOS field glossary (Interstel EMPIRE 2.05 image)

Fields named by trace evidence. **[D]** = writer and reader cited; **[?]** = meaning inferred. Offsets are DS-relative (data segment `2E32`, image base `0x2E320`) unless a linear address is given. Per-unit arrays are far pointers stored at the named offset (`les bx, es:0x84E`).

Add rows as traces confirm them; cite the trace note.

## Per unit

| Field | Meaning | Evidence | Status | Note |
|---|---|---|---|---|
| `84E[u]` (word) | map location; 0 = unit slot empty / dead | `0xDFB6`, `0x1ED14`, `0x421E` | [D] | resign-accept, army-predicates |
| `14E6[u]` (byte) | order byte | `0x1D7E1`, `0x1DF0A`, `0x4171` | [D] | wait-order-0xc |
| `24A[u]` (word) | heading 0…7, goal location (order 5 / 7 / 0xA / 0xB / 0xF), or unit index (order 6 carrier, order 0xC, Sentry target) | `0x1D7FB`, `0x1DE01`, `0x1DF1A`, `0x1F9F5`, `0x1FE3A`, `0x1DD10`, `0x3E86` | [D] | order 6 and order 0xB: fighter-home-1dc3c |
| `17FA[u]` (byte) | owner (player 1…3) | `0xDFC5`, `0x1D711`, `0x1ED23` | [D] | resign-accept |
| `1AB2[u]` (byte) | unit type 0 army … 7 battleship | `0xDFD9`, `0x1D72B`, `0x1DE54` | [D] | resign-accept |
| `17F6[u]` (word) | sum of the remaining HP (`163C`) of escorts assigned to this unit | `0x1D6BB`, `0x1D81A` | [D] | wait-order-0xc, human-order-display |
| `163C[u]` (byte) | ship HP / fighter fuel (1000-byte array, alloc `0x0900`) | `0x1D802`, `0x1F9B7`, `0x18C2B`, `0x19B2F` | [D] | human-order-display |
| `180C[u]` (word) | signed. Spawn `-1`. Homing stores the carrier index and increments the carrier. Order 7 to an own city decrements and writes `-1`. Negative: carrier runs the `n=10` city scan. `>= 0`: fighter fuel threshold 14 and `91B4` loses 4 | `0x1ECCF`, `0x1FE0C`, `0x1FE1B`, `0x1FB42`, `0x1D2FE`, `0x3F7B` | [D] | carrier-180c, fighter-home-1dc3c |

## Per player

| Field | Meaning | Evidence | Status | Note |
|---|---|---|---|---|
| `6CB4` (byte, global) | current player | many | [D] | — |
| `63C0[p]` | nonzero = human; 0 = computer. `63C2`/`63C4`/`63C6` are players 1…3. A computer start city gets `E06 = 1`; a human start city gets `E06 = -1` | `0xE0EF`, `0x7D4A`, `0xE541` | [D] | setup-63c0 |
| `638E[p]` | crushed | `0xE003` | [D] | resign-accept |
| `4F8[p]` | resign already offered | `0xE125`, `0xE148` | [D] | resign-accept |
| `6D8E[p]` | turn counter (inc in `0xE818` after `0xDF58`) | `0xE853` | [D] | resign-accept |
| `6444[p]` | offset of player's chart from `234` | `0x4A59`, `0x1AA9C` | [D] | contact-tables |
| `0x51A + p*0xC8 + city*2` | city known (≥1) plus attention / tasked weight | writers listed in note | [D] write / [?] meaning | army-predicates |
| `0x5A + p*0x3C + type*0xA` | 5 most-recent enemy sightings per type | `0x1EB32` | [D] | carrier-1de2a |
| `0xD02 + p*0x28` | 20-slot hostile sighting ring | ALG-AI-002 | [D] | ruleset |
| `6368[p]` | combat efficiency (default 50, ruleset ALG-002); grade-2 tasking cap `(0x78 − 6368[p]) / 10` | `0x1F538`, `0xDEA9`; init `0xF342` | [D] | army-strategic |

## Per city

| Field | Meaning | Evidence | Status |
|---|---|---|---|
| `1098[c]` (byte) | owner (0 neutral) | `0xDF8E`, `0xE1CB` | [D] |
| `E06[c]` (word) | production type (`−1` unset, `0` army … `7` battleship). Carrier scan keeps the city when this is `1` (fighter). A computer start city is initialized to `1`; a human start city to `−1` | `0x3490`, `0xE554`, `0xE634`, `0x1D335` | [D] | setup-63c0 |
| `19D8[c]` | location | army-strategic | [D] |

## Global

| Field | Meaning | Evidence | Status |
|---|---|---|---|
| `6384` | city count | `0xDF7E` | [D] |
| `6D9E` | unit high-water | `0xE1A6` | [D] |
| `6C7E` (byte) | number of players | `0xE0C3`, `0xE1EF` | [D] |
| `6C7C` | players still alive | `0xE00E` | [D] |
| `646C` | 1 = one human (resign gate); 0 = no humans | `0xE0A8`, `0xE0FE` | [?] |
| `8E24` | game over | `0xE05F`, `0xE0B6` | [D] |
| `645C` | sound on | `0xE017` | [?] |
| `62EA` | grade-B flag `62E8[1]` (0 on grade 1): set → a carrier whose `180C` word is negative and whose order is not 5 is cleared to order 0 before dispatch | `0x3DB3`; writer `0xF40F` | [D] |
| `62F2` | grade-B flag `62E8[5]` (0 on grade 1): set → order 0xC releases only when the target dies; 0 → reissue every activation and `0x1D1A6` attaches escorts | `0x4224`, `0x1D231`; writer `0xF40F` | [D] |
| `62F4` | grade-B flag `62E8[6]` (0 on grade 1): ship contact masks; 0 → `0x4B52` returns 1 at once | `0x4B5F`, `0x1D530`, `0x1D637`; writer `0xF40F` | [D] |
| `62F6` | grade-B flag `62E8[7]` (0 on grade 1): army city tasking radius 20 + cap, else 12 and no cap | `0x1F4CD`, `0x1DB90`; writer `0xF40F` | [D] |
| `91B4` | fighter outbound radius: fuel (only when full, `≥ 63B9`) / 2, minus 4 when `180C[u] >= 0` | `0x1F7D5`–`0x1F802` | [D] |

## Chart glyphs

See `alg-ai-001-contact-tables-trace-2026-11-25.md` §1 (`6D44` class, `6C82` owner, `6CD6` sea, `63CE` land, `6464` type bit).
