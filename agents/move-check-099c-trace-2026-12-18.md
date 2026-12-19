# One-step move check `12C2:099C` and danger probe `0x4B52`: trace (2026-12-18)

Question: what replaces the last use of the wrong mask rows (`classic-glyph-masks.ts`)? Today they feed the computer's one-step probes: `0x4C52` legalize, `0x4542` wander and the `09C4` fallback (`dosNeighbor`).

Evidence comes from Edward's unpacked 2.05C image (SHA-256 `145cfabac7ec…`), read as bytes only. The data segment base is `0x2E320`.

## Observe

### `0x4C52` (legalize a heading)

For up to 8 rotations starting at the stored heading, accept the first direction `d` that passes both checks below:

- `12C2:099C(unit, d)` is nonzero.
- `0x4B52(unit, loc + 6300[d])` is nonzero.

If none passes, write `-1`.

### `12C2:099C` (image `0x135BC`): the game's own move test, not a mask

The check reads `ES:234` **without** the player offset `6444[player]`. That is the true map. The path searches add the offset and so read the chart. If the target is on the rim (`1E46:0C7F`: row 0 or 59, column 0 or 99), it returns 0.

Let `g` be the true glyph at the target, `t` the unit's type (`1AB2`: 0 army, 1 fighter, 2–7 ships), and `63C0[player]` the human flag. For a computer player (`63C0 == 0`):

- **Enemy unit:** an enemy unit on the target (`6D44[g] ≥ 0`, owner ≠ player) returns 0. Only a human's move goes on to reveal an unseen enemy into the chart (`0x136D6`).
- **Army (`t == 0`):**
  - Empty land (`g == 3`) returns 1. Its own city returns 1.
  - If the army stands on a transport square (true glyph at its own square has class 3), a sea-class target returns 0.
  - Its own transport returns 1 when the transport has room (`0x38FD`: count < capacity; capacity is doubled on transports via `1AB2 == 3`).
  - Anything else returns 0: neutral or enemy city, its own army or fighter square, sea. `0x3944` is a side effect only (it wakes a sentry, `14F4` / `6310`), and the result is 0.
- **Fighter or ship (`t ≥ 1`):**
  - Empty sea (`g == 2`) returns 1.
  - Its own city returns 1, except when the unit's order (`14E6`) is `0xE`; then 0.
  - A fighter (`t == 1`): empty land returns 1, and its own carrier (class 6) returns 1 when the carrier has room.
  - Anything else returns 0: land for a ship, any other own unit's square, a neutral or enemy city.

### `0x4B52` (danger probe)

- When `ES:62F4` (`62E8[6]`) is 0, it returns 1. Grade 1 always passes.
- Armies and fighters (`t < 2`) always pass.
- For a ship on grade 2: look at the 8 neighbours of the new square **on the chart**. Ignore glyphs the player owns and terrain or city glyphs (`6D44 < 0`). For an enemy unit of class `c`, return 0 when `7D2[t] & 6464[c]` is nonzero.
- `6464[c]` = 128, 64, 32, 16, 8, 4, 2, 1 for classes 0 to 7.
- `7D2[t]` (word), by ship type:

| `t` | Unit | `7D2[t]` | Refuses a square next to an enemy |
|---|---|---|---|
| 2 | destroyer | `0x87` | army, cruiser, carrier, battleship |
| 3 | transport | `0xEF` | anything but a transport |
| 4 | submarine | `0xC0` | army, fighter |
| 5 | cruiser | `0x00` | nothing |
| 6 | carrier | `0xFD` | anything but a carrier |
| 7 | battleship | `0x00` | nothing |

## Orient: Empirata today

`classicTilePassableChart` serves as the `099C` stand-in in `0x4C52`, wander and `09C4` (`dosNeighbor`). It reads the **chart**, the wrong mask rows, and its own rules. Against DOS:

- **Uncharted squares:** Empirata blocks them. DOS tests the true map, so an army can step onto unexplored land, and a ship onto unexplored sea.
- **Own transport or carrier with room:** Empirata blocks the friendly stack. DOS lets an army or fighter step aboard.
- **Own army or fighter square:** both block it.
- **Enemy unit:** Empirata's chart test ignores enemy units, so the step is allowed and becomes an attack. DOS always refuses for the computer; the computer's attacks come from other code (`0x4A2A` contact).
- **Ship with order `0xE` into its own city:** Empirata allows it. DOS refuses.
- **Grade-2 ship coastal rule:** Empirata has one. DOS has none; its grade-2 rule is the danger probe `0x4B52`, which Empirata does not model.

## Decide

Edward decides. Options:

- (a) Prototype `099C` on the true world and `0x4B52` on the chart for these probes, then measure.
- (b) `099C` only.
- (c) Record the findings, no change.

## Measure: prototype (2026-12-18)

Prototype `src/engine/ai/classic-move-check.ts`:

- `classicMoveCheck` (`099C` on the true world) now serves every computer one-step probe: `0x4C52`, the wander side probe `0x4542`, the `0x485E` explore probes (army in a city, army, ship) and the `09C4` fallback.
- `classicDangerProbe` (`0x4B52` on the chart) is added in `0x4C52`.
- The escort-station pre-check is gone. DOS takes the first `006C` hit.

Results:

- Tiny, 108 games: 32 decided (0.12.26: 33).
- Six maps, 300 rounds (0.12.26 in brackets):

| Map | Prototype | 0.12.26 |
|---|---|---|
| Islands 7 Sparse | 5·3 | 9·1 |
| Islands 7 Standard | 16·30, with 144 and 160 units | 14·29, with 66 and 101 units |
| Continents 11 Sparse | 11·1, not finished | won at round 200 |
| Continents 11 Standard | 55·1 | 51·1 |
| Archipelago 5 | 4·16 | 3·9 |
| Islands 3 | 17·4 | 16·6 |

- Unit tests: 971 pass, 4 fail. The failures:
  - A city explore test pinned the chart-only rule.
  - A hunt test pinned a path shaped by the coastal rule. A random ring step now goes onto coastal water at 42,28.
  - The two classic goldens.
  - The first two are updated to the DOS behaviour.

## Measure on 0.12.29 (2026-12-19)

36 games per row, classic grade B, limit 300 (`agents/small-map-stalls-trace-2026-12-18.md`):

| Map | 0.12.29 decided | With 099C / 4B52 | Landed per game | Cities captured per game |
|---|---|---|---|---|
| Tiny | 23/36 | 27/36 | 5.1 → 6.8 | 5.7 → 6.4 |
| Small | 17/36 | 15/36 | 24.9 → 30.3 | 19.8 → 22.8 |
| Medium | 1/36 | 3/36 | 60.2 → 78.4 | 35.6 → 38.5 |

## Act (v0.12.30)

Edward chose to ship it as a faithfulness fix. Unit tests: the city explore and hunt tests now follow DOS; the two classic goldens are re-pinned (continents 14685 → 17648 draws, islands 12071 → 11605). Modern goldens hold.

Follow-up, not in 0.12.30:

- Delete the wrong rows (`classic-glyph-masks.ts`), the coastal rule and the world `classicTilePassable`; they become unused or test-only.
- A person's route overlay still calls `classicTilePassableChart`. It keeps its terrain, own-city and friendly-stack rules, without the rows.
