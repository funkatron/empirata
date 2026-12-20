# Interstel DOS 2.05C — Algorithm Ruleset

**Status:** Living research document. Algorithms are tagged by evidence; unresolved items stay explicit.  
**Target:** *Empire: Wargame of the Century*, Interstel IBM PC **v2.05C**.  
**Prepared:** 2026-11-09; last extraction pass 2026-11-10 (Q-10 AI skeleton)  
**Does not claim** full runtime parity with every DOS playthrough.

> Commercial `EMPIRE.EXE`, unpacked images, maps, and the manual PDF stay **outside** this repository. Analysis used a private working copy only.

## 0. Provenance

| Artifact | Location (private) | Hash / size |
|---|---|---|
| Packed `EMPIRE.EXE` | `/home/coj/private/interstel/.../Game Files/EMPIRE.EXE` | SHA-256 `0304d332df59ea57b58d15a43780583acdab34981c037a60a1c82364b18b5ca9`, 222,673 bytes |
| Unpacked program image | `/home/coj/private/interstel/EMPIRE_UNPACKED_IMAGE.bin` | 227,408 bytes; EXEPACK decode: **407** records, **4,518** relocations |
| Manual PDF | `/home/coj/empire-wargame-of-the-century_dos_manual_en_gb4.pdf` | SHA-256 `f1173d95910ea9658b954177936753191bd15e1efd61027073f9b910e90bb1cd` (matches [manual/source-record.md](manual/source-record.md)) |
| Disk `README.DOC` | same ZIP | Author errata: cruiser first/repeat production **36 / 30** (manual text wrong) |

Prior research retained as history: [RECOVERED_INTERSTEL_RNG_2026-10-23.md](RECOVERED_INTERSTEL_RNG_2026-10-23.md), [UNPACKED_COMBAT_XREFS_2026-10-23.md](UNPACKED_COMBAT_XREFS_2026-10-23.md), [PACKED_EXECUTABLE_FINDING.md](PACKED_EXECUTABLE_FINDING.md), [DOS_CALL_SITE_AUDIT_2026-10-23.md](DOS_CALL_SITE_AUDIT_2026-10-23.md).

### Evidence tags

- **[D]** Disassembly-confirmed control flow / formula (static, unpacked image offsets)
- **[T]** Runtime / DOSBox debugger trace-confirmed
- **[M]** Manual-confirmed only
- **[?]** Unresolved — do not treat as an authoritative rule

Image offsets below are into the **unpacked program image** (not the packed file). Far addresses such as `25E6:0F64` match the reconstructed CS:IP used in earlier notes.

---

## 1. Recovered algorithms

### ALG-001 — Pseudorandom generator **[D]**

**Anchors:** seed setter `0x26DB2` (`25E6:0F52`); next-value `0x26DC4` (`25E6:0F64`); state at `DS:784C` / `DS:784E`.

```text
state' = (state * 0x343FD + 0x269EC3) mod 2^32
output = (state' >> 16) & 0x7FFF          // 15-bit Microsoft C rand()
```

**Seed setter (`0x26DB2`):** writes the 16-bit argument into `DS:784C` and clears `DS:784E`.

**Startup seed [D]:** init path `0x070D–0x0726`:

```text
t = time_mix()                 // far 10E8:0076 → image 0x10EF6
  // gettime (25E6:0A74) → local DOS time fields
  // t = ((time_lo, time_hi & 0x8F) * 200) + (field / 5)   // 32-bit helpers
seed = (t / 20) + 1            // 32-bit div at 25E6:10FA, then INC AX
srand(seed)                    // 25E6:0F52
```

**Empirata:** [`src/engine/rng.ts`](../src/engine/rng.ts) implements this recurrence. Parity: **matches** generator; clock→seed and per-fight draw schedule still diverge unless Empirata mirrors the `/20+1` init.

Seed-1 vectors: `41, 18467, 6334, 26500, 19169, 15724, 11478, 29358, 26962, 24464`.

---

### ALG-002 — Unit-vs-unit HP combat **[D]**

**Anchor:** skirmish resolver `0x19900` (calls animation `0x1A0C3` only after HP is settled).

**Per-hit damage table** `DS:2964` / image `0x30C84` (army…battleship):

`[1, 1, 1, 1, 3, 2, 1, 3]`

**Combat efficiency** word `DS:6368[player]` — default **50** at init (`0xF342`). Distinct from production efficiency `DS:6CB6` (also 50).

```text
atk_hp = (atk_type >= 2) ? ES:163C[atk] : 1     // ships use remaining HP; army/fighter = 1
def_hp = (def_type >= 2) ? ES:163C[def] : 1
atk_dmg = table_2964[atk_type]
def_dmg = table_2964[def_type]
atk_eff = DS:6368[atk_owner]
def_eff = DS:6368[def_owner]

// Manual half-factors applied to combat efficiency [D]:
if atk_type > 1 and def_type == 0:  def_eff >>= 1   // ship vs army
if atk_type in {3, 6}:              atk_eff >>= 1   // transport / carrier attacking
if def_type in {3, 4}:              def_eff >>= 1   // vs transport / submarine

loop:
  roll = rand() % 200
  threshold = atk_eff - def_eff + 100
  if threshold > roll:          // attacker lands the hit
    def_hp -= atk_dmg
    if def_hp <= 0: break as attacker win
  else:                         // defender lands the hit
    atk_hp -= def_dmg
    if atk_hp <= 0: break as defender win

// Winner (ships): write remaining HP back to ES:163C
// Loser: destroy via 0x19CBE / 0x1908B; then play animation 0x1A0C3
```

**Stop condition [D]:** first side whose HP drops to ≤0 after a damage subtract loses; loop does not continue.

**Empirata:** `resolveCombat` uses the `%200` threshold (`combatHitThreshold`), including the efficiency half-factors. Parity: **matches** the hit test. No live DOSBox fight was logged.

---

### ALG-002b — Combat animation only (`0x1A0C3`) **[D]**

Separate from HP. Round count:

```text
n = ES:6366          // default static 50; per-player copy at player+0x5C
rounds = 1 + rand() % ((n >> 1) + 1)    // with n=50 → 1..26 flashes
```

Each flash: `rand()%2` picks which unit icon to blink; `13EC:0D39` is map/UI (not HP). `rand()%75` feeds a delay helper.

**Q-02:** `ES:6366` is the **animation intensity** byte (init 50), not HP.

---

### ALG-003 — Display factor helper `0x19878` **[D]**

Used by the animation/UI path to format strength labels. Damage-per-hit for real combat is the flat `DS:2964` table in ALG-002 (not this helper’s return). Half-factors are the efficiency SARs in ALG-002.

**Empirata:** `STATS.*.hitDamage` aligns with `2964` for several types; verify each row in tests.

---

### ALG-004 — City assault roll **[D]**

**Anchor:** `0x19561–0x195A7`.

```text
roll = rand() % 100                    // 0..99
eff  = DS:6368[attacker_player]        // combat efficiency, default 50
if eff >= roll: capture path (then ALG-009 reset)
else:           repulse path
```

At default 50% combat efficiency → success when `roll ≤ 49`? **`eff >= roll`** → rolls `0..49` succeed (50/100). Matches the manual’s efficiency story **[M]+[D]**.

**Empirata:** `resolveCityAssault` draws `nextRandom15` and captures when the stored combat-efficiency word is greater than or equal to `value % 100` (v0.7.32). The `jl` at `0x19582` is that compare. The grade factor in `0xDE40` is not applied. Parity: **matches** the compare.

---

### ALG-005 — (merged into ALG-002)

The `%200` attrition loop at `0x19ACC` **is** the unit-vs-unit HP resolver (ALG-002). This ID kept so older cross-refs stay valid.

---

### ALG-006 — Production base times + efficiency scaling **[D]**

**Anchors:** calculator `0x103CD` (near-called as prod helper); static tables in DS image base `0x2E320`:

| Table | DS offset | Image | Bytes (army…battleship) |
|---|---|---|---|
| First build | `0x6CAC` | `0x34FCC` | `6,12,24,30,24,36,48,60` |
| Repeat build | `0x6CC0` | `0x34FE0` | `5,10,20,25,20,30,40,50` |

Unit index order: army, fighter, destroyer, transport, submarine, cruiser, carrier, battleship.

```text
efficiency = word[player] at DS:6CB6          // default init 0x32 (50) at 0xF363
if efficiency == 0: return 999
base = first_table[type] if first_cycle else repeat_table[type]
turns = (50 * base) / efficiency              // 16-bit idiv
if turns > 999: turns = 999
return turns
```

At the default **50%** efficiency, `turns == base` exactly. 100% halves times; 25% doubles. Matches the manual’s efficiency description **[M]+[D]**.

Cruiser **first = 36** in the binary table — agrees with disk `README.DOC`, not the manual’s 42/35 typo. Empirata’s `STATS.cruiser.first` is 36.

**Turn deadline bookkeeping [D]:** per-player word `DS:6D8E` increments each player turn (`0xE853`, `0xFB76`). City progress/deadline at `+0x18F4` is set to `6D8E + turns` when production is (re)armed (`0xEB29`). City produces when `6D8E >= city.18F4`.

**Empirata:** `requiredProductionTurns` is `(50 * base) / efficiency`, capped at 999, and `STATS.cruiser.first` is 36. Parity: **matches** the turn count.

---

### ALG-007 — Global unit slot / overpopulation cap **[D]**

**Anchors:** unit allocator `1E46:077B` → image `0x1EBDB`; fail path `0x1ED00`; production loop `0xE999`; message gate `0xED0B–0xED3A` (“The world is overpopulated.|Production is temporarily halted.”).

```text
allocate_unit_slot():
  for i in 0 .. 999:                    // cmp [bp-2], 0x3E8
    if slot_state[i] == 0:
      initialize slot i; return success (writes out-index)
  return 0                              // AX=0 at 0x1ED00
```

When city production cannot place a completed unit (`1E46:077B` returns 0), the production loop sets flag `ES:6C80 = 1`. After scanning cities, if `6C80 != 0` and `ES:646C != 0`, the overpopulation dialog is shown.

So the numeric saturation limit is **1000 unit slots** (indices `0..999`), not an arbitrary undocumented constant.

**Embarked-slot accounting [D]:** free-slot test is `ES:1654[i] == 0` (`0x1EC02`). Cargo units are full unit records (own slot, type, HP/fuel); boarding does not free `1654`. Therefore armies-in-transports and fighters-on-carriers **do** consume the global 1000 slots. High-water index `ES:6D9E` tracks the densest live index for scans.

**Empirata:** `beginTurn` skips a completion when `units.length >= DOS_UNIT_SLOT_LIMIT` (1000) and logs the overpopulation line. Cargo occupies a slot. Parity: **matches** the cap.

---

### ALG-008 — Begin-turn city production loop **[D]** (timing formula partial)

**Anchor:** `0xE999–0xED3D`.

Per current player (`ES:6CB4`):

1. Iterate city indices downward from `ES:6384`.
2. Skip cities not owned by the current player (`owner` byte at `+0x1098`).
3. If production-type word at `+0xE06` is negative, run a setup path (`0xE9E0`) that can call `0xF40F` then force-select production UI helpers.
4. Else compare city progress word at `+0x18F4` against a per-player word at `ES:[player*2 + 0x6D8E]`; when the compare allows, attempt to spawn via `1E46:077B`.
5. On spawn failure → ALG-007 overpop flag; on success → update progress / notify (“just produced…” at `0x9005`).

Turn-count formula and first/repeat tables are **resolved in ALG-006**. Function `0xF40F` also copies per-player tables into working cells, including the combat round-count byte consumed at `ES:6366` (see ALG-002).

**Empirata:** `beginTurn` + `requiredProductionTurns` / `selectProduction`. Parity: **partial** (phase shape matches; the turn-count formula is ALG-006).

---

### ALG-009 — Capture production reset **[D]**

**Anchor:** post-assault helper `0x195C6` (called after successful city path from ALG-004).

Observed writes for the captured city record:

- Owner byte at `+0x1098` ← current player
- Production-type word at `+0xE06` ← `0xFFFF` (−1 / unset)
- Aux word at `+0x16A` ← `0`
- Five related bytes at `+0x1662` ← `0xFF`
- Map/overlay byte computed as `10 * player − 6` written through terrain pointer `ES:234`

So a freshly captured city does **not** keep prior production; it is cleared to “no selection” (`0xFFFF`). Matches manual discard-on-capture intent at a high level **[M]+[D]**. The production pass (`0xE9E0`) runs **before** movement (`0xF69E`), so the new owner’s pick waits until a later pass (`agents/alg-009-capture-timing-trace-2026-11-30.md`).

**Empirata:** capture adjudication clears the factory immediately; classic AI assigns on the next turn's production phase; humans assign in the lab UI. Parity: **close** on scheduling.

---

### ALG-010 — Fighter fuel burn and crash **[D]**

**Anchors:** movement fuel path `0x18C3E–0x18C7D`; crash message `0x18CA0` (“Your fighter ran out of fuel and crashed.”); docking confirm `0x18D2A`.

```text
fuel_byte[unit] -= 1          // DEC at ES:163C[unit]
if fuel_byte <= 0:
  destroy / remove fighter    // call 0x1908B then exit
else:
  continue movement bookkeeping
```

Stay burn **[D]** (`0x18BFF–0x18C2F`): when the direction argument is `-1`, and the destination chart glyph’s class (`6D44`) is not 6 (carrier), and move points at `19D4` are greater than 1, fuel loses `(move points − 1)` before the normal decrement. Class 6 skips that extra subtract. Class `−1` (byte `0xFF`) is a city and, for a fighter, returns before that burn. An owned city calls `0x192A3`, which sets fuel to `63B9` (20) and move points to 0. Any other city destroys the fighter at `0x1908B`. Empirata `settleFighterLoiter` drops every unused move for an airborne fighter that is not aboard and not on an owned city. Aboard covers the carrier skip, because a fighter on a carrier square is cargo. An owned city refuels and does not dump the tank. **v0.7.33** destroys a fighter that moves or stays on a city it does not own. **v0.7.34** does the same for a launch from a carrier. The city is not captured. An occupied launch square is still refused.

Unused-move schedule **[D]** (`agents/alg-ai-001-loiter-schedule-trace-2026-11-29.md`): the stay burn runs only inside `0x1869D`. That function has one caller, the activator at `0x1866B`, and the movement phase `0xF69E` is the only caller of the activator (`0xF804`). End-of-turn `0xE818` does not call it. One stay, direction `-1`, subtracts the current move-point count: `(points − 1)` when points are greater than 1, then the `DEC` at `0x18C3E`. The step returns 0 (`0x187B0`), so the activator does not ask again. A real step decrements `19D4` by 1 at `0x18A15` and returns 1 while points remain. A computer stay zeros `19D4` at the index in `14F2`. The human direction routine `110E:011F` stores that index (`0x1120D`); the computer path does not. When the activated unit's own points stay positive, `0xF880` stores them as a negative byte, and the computer pass count of 1 restores them for one more activation.

Max fuel constant `20` is **[M]** / **[D]** (`DS:63B9`). Full refuel to 20 on friendly city or carrier — ALG-013. Ship HP shares `163C`/`63B8` (not fighter).

**Empirata:** fighter fuel decrements per move; crash at 0; full refuel at city/carrier. Classic AI charges unused moves at the end of each activation (`applyFighterLoiterFuel`, v0.7.35). Human turns still charge once at `endTurn` or on Skip. **v0.7.40** calls the order tick `0x3BFC` again after each successful step while move points remain (`0x18681` back to `0x185CB`). A stay does not take another square. **v0.7.41** starts every movement scan, including the deferred scan, at `rand() % 6D9E`. `6D9E` is one past the highest live DOS slot. **v0.7.39** defers a computer unit whose activation ended on a stay while its own move points are still positive, then activates that set once (`0xF880`, pass count 1). A unit that spent its allowance is not deferred. The second wave runs the order tick again.

---

### ALG-011 — Transport/carrier overload destruction **[D]**

**Anchor:** scan/destroy `0x18E40–0x18FDA`; message helper `0x19C5B` (pluralization only).

```text
capacity = remaining_HP (ES:163C[ship])
if ship_type == 3 (transport):
  cargo_type = 0 (army)
  capacity <<= 1                  // 2 armies per HP
else:                             // carrier path
  cargo_type = 1 (fighter)

count = 0
index = ES:6D9E
loop:                         // body visits 6D9E−1 … 0
  index -= 1
  stop when the pre-decrement value was 0
  if unit position != DS:918C or type != cargo_type: continue
  count++
  unit position = ship position
  // Human only (ES:63C0[player] != 0). Chart class 0xFF at 918C sets an
  // army's order to 1, and count == capacity there stops the scan. Chart
  // class 0xFF at the ship position sets the cargo order to 0.
  if count > capacity:
    destroy unit via 0x19CBE
    killed++
if killed: show "... is overloaded!" + 0x19C5B(killed, cargo_type)
```

**Survivor policy [D]:** the visited slots run from `6D9E−1` down through 0. The first `capacity` matching cargo survive. Later ones are destroyed. No RNG in selection. A human whose chart class at `918C` is `0xFF` can leave the scan when `count == capacity`, so lower slots stay aboard.

**Empirata:** `moveUnit` and a damaged winner in `adjudicateCombat` destroy that surplus through `resolveCargoOverload`. A transport keeps `2 * remaining HP` armies. A carrier keeps `remaining HP` fighters. Cargo is ordered by DOS slot, highest first (**v0.7.37**). New units take the lowest free slot. A human classic move onto a city square stops the walk when the count reaches capacity (**v0.7.36**). CvC and computers still destroy every surplus. Parity: **close** on survivor order. The chart byte at `918C` is the ship square.

---

### ALG-012 — Detection matrix + sentry wake **[D]**

**Anchors:** sight/update `1E46:01AC` → image `0x1E60C`; matrix DS:`0x6D00` / image `0x35020`; neighbor deltas DS:`0x62FE`; order bytes at far ptr `DS:14E6`; Sentry string/jump “Sentry” = order value **1**.

**Neighborhood [D]:** loop walks 9 map offsets (center + 8), deltas signed words  
`[0, 1, −99, −100, −101, −1, 99, 100, 101]` — Moore / Chebyshev radius 1 on a width-100 pitch. Center index `0` skips the type-detection branch (`cmp [bp-0xE],0` at `0x1E68D`).

**Matrix index [D]:**

```text
idx = (observer_type << 3) + target_type   // types 0..7
if byte[DS:6D00 + idx] == 0:
  // suppress unit detection (may still remap display class via +0x63CE)
```

Static dump (observer rows → target cols; order army, fighter, destroyer, transport, submarine, cruiser, carrier, battleship; `1` = detects):

| obs \ tgt | A | F | D | T | S | C | V | B |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Army | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |
| Fighter | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |
| Destroyer | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Transport | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |
| Submarine | 0 | 0 | 1 | 1 | 1 | 1 | 1 | 1 |
| Cruiser | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| Carrier | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |
| Battleship | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 1 |

**Sub column:** only destroyer, submarine, and cruiser detect subs. Army/fighter/transport/carrier/BB do not. **Sub row:** subs do not detect armies or fighters.

**City observers [D]:** cities call sight with **observer type = `-1`** (`0xE522`, `0xEA03`). In `0x1E60C`, `cmp [bp+0xA],0` / `jl` skips the 8×8 suppress path when type < 0 — cities are **not** matrix-limited and therefore **detect submarines** (and all other types). Matches manual **[M]+[D]**.

**Sentry wake [D]:**

1. Inside the same sight walk (`0x1E8A0–0x1E8E0`): when a neighboring enemy tile passes the matrix, units on the observer’s tile matching the observer type have order byte cleared to `0`.
2. Contact helper around `0x19E2C`: units on a contact tile with order ∈ `{1, 6, 0xC}` also clear to `0`.

Order name table at `0x2FD7B`: `None=0`, `Sentry=1`, `Random=2`, `Move To=3`, `Land on=4`, `Escort=5`, `Patrol from=6`, `Move=7`, `Load=8`. **Order `0xC`** is written by `0x1D7E1` and `0x1DDF1` (menu string `Wait` is `0x3056F`; the name-slot string at index 12 is ` - `). Its direction picker is `0x4600`, not order 5's picker. Wake set = **Sentry + Patrol-from + order `0xC`**.

**Empirata:** detection matrix + **sentry/patrol/skip** wake on adjacent fresh contact (`updateAllKnowledge`). Sub→sub matrix per tests; parity **partial** on wake timing vs `0x19E2C` helper.

---

### ALG-013 — Turn phases + dock repair/refuel **[D]**

**Per-player turn spine** (`0xFCB4`–`0xFD55`, same CS as production):

1. **`0xE999` — city production** for `ES:6CB4` (ALG-008).
2. If per-player unit-count word at `+0x15EA` ≠ 0 (skip when the player has no units):
   - `0xF40F` — per-player table copy / setup.
   - **`0xF69E` — movement phase** (only far caller of unit activator `1855:000A` → `0x1855A`).
3. `0xFE1A` — production-ETA / ranking helper (not movement).
4. Optional `0xF9D2` when mode flags require it.
5. **`0xE818` — end-of-turn bookkeeping:**
   - `0xDF58` recounts cities per owner.
   - Increments per-player turn word `ES:6D8E` (production deadlines).
   - Ticks per-unit delay bytes (`ES:1654` at `0xE94C`); no HP repair here.
6. Advance `ES:6CB4` (`0xFB85`) and wrap with player-count `ES:6C7E`.

**Movement phase `0xF69E` [D]:**

1. Grant move points: for each living unit owned by the current player, `ES:19D4[unit] ← DS:168E[type]`  
   (`[1,5,3,2,2,2,2,2]` = army…battleship allowances).
2. Round-robin activate units with `19D4 > 0` via `1855:000A`.
3. Pass limit local: **100** if `ES:63C0[player] ≠ 0` (human), **1** if computer — then re-scan while moves remain.
4. Direction input defaults to **`-1`** (`0x11214`). Index `-1` shifted reads neighbor table `DS:62FE` word **0** → **stay** (delta 0). That default is the human routine. A stay charges the current move points inside the step and returns 0. A computer whose own `19D4` is still positive is deferred (`0xF880`) and the pass count of 1 restores it once (`agents/alg-ai-001-loiter-schedule-trace-2026-11-29.md`).

**Ship repair / dock tick [D]** — sole `INC` of `ES:163C` in the image, at `0x18D01` inside step helper `0x1869D`:

```text
// reached when direction == -1 (stay) OR unit actually changed tiles
// and destination tile is owned by current player; unit type >= 2 (ships)
cap = DS:63B8[type]              // [0,20,3,3,2,8,8,12]
if ES:163C[unit] < cap:
  ES:163C[unit]++                // +1 remaining HP
ES:19D4[unit] = 0                // end this unit's moves for the turn
```

So **idle docked repair is real [D]**: a ship already on a friendly city that is activated and stays (`dir = -1`) still takes the dock path (the `-1` check at `0x18CA7` bypasses the “same-tile skip”), gains **+1 HP**, and has its moves cleared — at most **one** repair tick per unit per movement phase. Moving onto a friendly city does the same. There is **no** separate begin-turn repair loop (confirmed: no `163C` mutator under `0xE818` / production).

`DS:63B8` caps: fighter fuel **20**; ship max HP **3/3/2/8/8/12**. Combat writes remaining HP into `163C` for ships (`0x19B2F`). Half-HP speed uses `163C <= cap/2` (`0x189CE`).

**Fighter refuel [D]** — full restore to `DS:63B9` (=20), not +1: land on friendly city (`0x192A3`) or carrier terrain (`0x18880–0x1889C`).

**Empirata:** there is no begin-turn repair loop. Arrival and an explicit stay call `dockShip` during the movement phase. **v0.7.42** also docks a sea unit that ends the phase on an owned coastal city with move points left, which is the human default stay. A ship that already docked has its allowance spent, so the phase does not tick it twice. Fighter full refuel on city/carrier matches the full top-off.

---

### ALG-AI-001 — Computer unit direction / order tick **[D]**

**Human vs computer gate [D]:** per-player word `ES:63C0[player]`. At unit activation `0x18600`:

- `63C0 ≠ 0` → human direction path `110E:011F`.
- `63C0 == 0` → computer AI `3BF:000C` → image **`0x3BFC`**.

Computer movement-phase pass limit is **1** (ALG-013); humans get **100**.

**Scratch locals** (DS temps loaded at `0x3BFC`):

| Temp | Source | Meaning |
|---|---|---|
| `8AD2` | arg | unit index |
| `8AD0` | `1AB2[unit]` | unit type |
| `8ACE` | `163C[unit]` | remaining HP / fuel |
| `8ADA` | `14E6[unit]` | current order byte |
| `8AD6` | `24A[unit]` | current direction 0…7 |
| `8AD8` | `84E[unit]` | map location |
| `8AD4` | `12C2:0DAD` | transport cargo count (also re-fetched) |
| `8ADC` / `8ADE` | unit-index parity | `±1` / `±3` rotation bias |

**Pipeline [D]** (`0x3BFC` → `0x3D10` → optional `0x4462` → `0x44EA` → `0x47E0`):

1. **Half-HP “go home” for ships** (`0x3D10`): if `type >= 2` and `HP <= DS:63B8[type]/2`, order ≠ `8` (repair/Escort), and (if transport) cargo == 0, call `1D09:07B2` (nearest friendly city search, best distance init `0x2710`). On success, reload order/direction from the unit (the helper mutates unit state).
2. **Transport / carrier order cleanup** (`0x3D76`): empty transport with order ∉ `{8, 0xE}` clears order to `0`. Type-6 path also clears order under `ES:62EA` / negative location checks.
3. **Order dispatch** jump table at image `0x3E54` (orders `0…0x11`):

| Order | Name (status line `0x1310A`, [D] for 0…9; see `agents/alg-ai-001-human-order-display-trace-2026-11-26.md`) | Handler |
|---|---|---|
| 0 | None | `0x3E00`: return status **1** → `0x4462` type reissue; `0x44EA` returns **−1** (stay) for order 0. No default bearing. Idle armies run the army reissue `0x1F238` (corrected 2026-11-26): an army **on a transport glyph** (class 3) gets `0x11` and the `0845` / city task / explore-probe chain; an army **on land** gets the parity-gated city task `0x1F454`, the 20-slot list, transport boarding, else wander `0x10` (`0x4836` heading, `0x4542` step) [D]. See `agents/alg-ai-001-army-reissue-trace-2026-11-26.md`. Picker underflows to stay **−1**. See `agents/alg-ai-001-none-order-trace-2026-11-24.md` |
| 1 | Sentry | `0x3E7C`. Picker `0x45E4` → `0x4714` |
| 2 | Random | `0x3F0C`. Picker `0x45A2` |
| 3 | Move To | `0x3F64` (Random for non-low-fuel). Picker `0x45A2`. Empirata **v0.7.17**: a loaded transport whose city objective and explore cell both miss (`0x1D16C`) writes order 3 and a `03BF:0C46` heading (`classicSailOrder` 3, `classicWander`). A later miss while the order is already 3 does not roll another heading. The chart reset still clears it within 10 of a newly charted foreign city |
| 4 / 5 / 7 | `Move <direction>` / `Load Armies\|Fighters` / `Land on <target>` (corrected 2026-11-26; was Land on / Escort / Move from string order) | shared `0x400E`. Picker `0x46FC`: heading if `8AD6<=7`, else `0x4714`. Every computer writer of order 5 (`0x1DF0A` ship hunt, `0x1F9DF` fighter, `0x1F66E` army) stores a **map location** in `24A`, never a unit index [D]. Empirata **v0.7.18** inserts a charted enemy army at `0x1EA94` (highest empty slot of the 20-word ring) and `0x1F5F4` sends the army to the first slot within Chebyshev 12 that has a land path. Unit setup `0x499E` zeros a slot equal to the unit's square (`agents/alg-ai-001-wait-order-0xc-trace-2026-11-25.md`) |
| 6 | `Patrol` on the string table. Fighter homing stores a **carrier index** in `24A` [D] | `0x3F9A`: status 1 unless that unit is on the map, owned by the current player, type 6, off the fighter's square, and within remaining fuel. Picker `0x45E4` paths to that carrier's square. Empirata **v0.7.14** runs `0x1FB92` and `0x1FA10` when a fighter is reissued. The home is `classicHomeCarrierId`; the carrier's `classicCarrierLink` is the `180C` count. A full tank still draws `rand() % 3` because the 10-slot list at `player*0x3C+0x78` has no gameplay writer. Empirata **v0.7.26** leaves that list empty. Remainder 2 wanders. Remainder 0 walks the 20-slot army ring and flies to the first square inside the halved radius. Remainder 1 reaches the carrier section, and a miss there walks the ring once. A tank under 20 skips the draw and walks the ring only after the carrier and the city both miss. Trace: `agents/alg-ai-001-fighter-home-1dc3c-trace-2026-11-28.md` |
| 8 | `Escort <target>` on the status line; also the **ship repair** order written by `1D09:07B2` (`0x1D8E8`) with `24A` = city. Human `E` key writes **8** with an own-ship target [D] (`0x11D8E` → `0x126E0`) | `0x4086`: status 1 when HP is full. Picker `0x46FC` |
| 9 / 0xA / 0xB | 9 = `Patrol from <target>`; 0xA, 0xB have no status-line label (computer only) | `0x40E4` / `0x4152` / `0x41C0`. Picker `0x46FC`. Order **9** [D] (`0x40E4`): stays while any city with a nonzero tally is within Chebyshev 6 of `24A`. Empirata **v0.7.19** drops the station hold otherwise. Order **0xA** [D]: carrier station; `0x4152` sets order **9** on arrival (`8AD6 == 8AD8`), else status 1 when the goal glyph is neither 0 (unknown) nor 2 (sea) (`agents/alg-ai-001-carrier-1de2a-trace-2026-11-25.md`). Order **0xB** [D]: `0x1DC3C` stores a city location; `0x41C0` returns status 1 when the distance is under 2, or when the goal glyph is the current player's and the distance is over 10 (`agents/alg-ai-001-fighter-home-1dc3c-trace-2026-11-28.md`). Empirata **v0.7.15** runs that call from carrier reissue after the station probe and the hunt both miss, and from warship reissue when `rand() % 2` is nonzero. The ship stores `classicCitySail` |
| 0xC | **Computer ship escort** [D], not Wait. Writers: `0x1D6AA` (`0x1D7E1`) assigns the nearest own type 2/4/5 unit in order 0/3/0xB/0xD to escort unit X, `24A = X`, until `17F6[X]` reaches the caller's limit; `0x1DD44` (`0x1DDF1`) attaches a type 2/4/5/7 ship to a random reachable own transport, `24A` = transport index. Name slot text ` - `. Empirata v0.7.9 runs `0x1DD44` for a grade-1 warship that is being reissued, and drops that escort every activation (`62F2` = 0). Grade 2 keeps the escort until the target is gone and does not call `0x1DD44`. v0.7.12 runs `0x1D6AA` on grade 2 only: loaded transport limit 2 (`0x1D0E4`), battleship limit 2 (`0x1D1F3`), carrier limit 5 (`0x1D2EA`). The best distance starts at `0x270F` and only a strictly smaller distance replaces it | dispatch `0x421E`: status 1 if `62F2 == 0`, else status 1 only when the escorted unit's `84E` is 0. **Picker `0x4600`** |
| 0xD…0xF | | `0x424A` / `0x42BC` / `0x4418`. Picker `0x46FC`. Order **0xE** [D] (`0x1D92C`): an empty transport searches own cities whose production word is 0, with no charted sea beside them, skipping a city a remembered army can reach in 1–15 land steps. Empirata **v0.7.21** sails to the shortest such path and, on a miss, writes sail order `0xE` plus a fresh heading every activation. Dispatch `0x4418` [D]: status 1 (reissue) when the glyph at `24A` is the player's own (`6C82`), or when `1A9E:000C` from the ship to `24A` is empty. A boarding claim stores the army's own square, so the transport reissues on its next activation; Empirata **v0.12.25** (`classicBoardGoalHolds`). `0x1DF56` is skipped on order `0xE` (`0x1D5A7`), so a transport never picks up an army: the army steps aboard. Trace: `agents/empty-transport-stall-ooda-2026-12-17.md` |
| 0x10 | | dispatch status 1. Picker `0x4542` |
| 0x11 | | dispatch status 1. Picker returns **−1** |

4. If step 3 returns nonzero, **`0x4462`** re-issues type-specific far helpers (army/fighter/ship families) that can rewrite order/direction.
5. **`0x44EA`** picks a legal direction from the (possibly updated) order via another jump table (`0x451C`).
6. **`0x47E0`** [D] only branches on type: army `1F23:0146` (`0x1F376`), fighter `1F23:0C26` (`0x1FE56`), ships 2…7 `1D09:047E` (`0x1D50E`). Each callee may write the direction from `12C2:115F` (adjacent class `0xFF`, not own) or `03BF:0E3A` (`0x4A2A`, masked neighbor), then `0x4C52` unless the direction is already `−1` (army still legalizes `−1` when its own chart class is `0xFF`). Ships also call `0x1DF56` and, on one `0x4A2A` success, set `dir = (dir + rand%3 + 3) & 7`. Trace: `agents/alg-ai-001-type-step-47e0-trace-2026-11-24.md`.

**Army strategic probes [D]** (`agents/alg-ai-001-army-strategic-trace-2026-11-24.md`): `12C2:0845` returns 1 only for a type-0 unit whose own chart glyph has class **3 (transport)** — an army aboard a transport — and none of whose on-map `62FE` neighbors 9…1 is a city (class −1) or a land-flagged glyph (`63CE ≠ 0`) not owned by the player [D] (corrected 2026-11-25: class 3 is the transport glyph, not a city; see `agents/alg-ai-001-contact-tables-trace-2026-11-25.md`). `0x1F454` assigns order `0x0F` and `24A` = one city loc, random start, Chebyshev ≤ 20 when `62F6 ≠ 0` else ≤ 12 (`1A9E:000C` = pathfinder `0x1AA6C` with passability table `DS:2AD8` [D]). `0x1F5F4` assigns order 5 from the first of 20 per-player map indexes within 12. `0x1F6AA` assigns order 1 and `24A` = a type-3 unit in order `0xE` within 10 (`1E46:08A7` = unit alive and owned by current player [D]).

**Boarding sentry dispatch `0x3E7C` [D]** (`agents/alg-ai-001-transport-boarding-trace-2026-11-27.md`): order 1 loads `24A` as a unit index. Status **1** (type reissue) unless that unit's type is 3, its order is `0xE`, its owner is the current player, the army's own chart glyph is not class 3, and the target's position word is nonzero. On success it writes the army's location into the transport's `24A` and returns status **0**. Empirata keeps the Sentry and refreshes `classicBoardGoal` in that case, and reissues in the same activation otherwise. Empirata **v0.7.27** treats a transport on the army's square as that class-3 glyph. The sentry does not hold, and the reissue does not claim the transport again. Open sea with no land or city alongside stays (`12C2:0845`). Next to land, the city task runs, then the explore probe. Empirata **v0.7.30** activates an embarked army on that same class-3 chain. A land step disembarks; open sea stays aboard. Empirata **v0.7.20** runs the status-0 picker `0x45E4`: the army steps along the land chart toward the ship, stays put when it is already there, and clears the order when that path fails. The path search reaches the goal square whatever its glyph (`0x1AD18` [D]), so a path ends on the ship at sea; Empirata **v0.12.25** keeps order 1 while the army steps and lets it walk aboard. Empirata **v0.7.22** then runs `1E46:09C4` and takes that fallback step when the chart allows it. `12C2:099C` stores `637a` and aborts that search only when `63C0` for the current player is nonzero, which is a human chart copy. A computer returns before the store, so a blocked tile keeps searching. The transport does not sail to the army (`0x4418`, v0.12.25).

**First chart of a foreign city `0x1E901` [D]** (body includes `0x1E930`): when the glyph is a city the player does not own and the per-city tally is 0, own live transports within Chebyshev 10 (`0x1EDB7`, `y*100+x`) whose order is **3 or `0xD`** are set to order 0, then the tally becomes 1 (`0x1EA21`). Order `0xB` is not cleared. Empirata stores the word on `knowledge.classicCityTally`. A later sight does not reset. Capture `0x19809` stores 0 for the capturer only, so the next time that city is seen in foreign hands the reset runs again. Grade 2 army accept `0x1F55C` adds 1 while the word is strictly under `(120 − combat) / 10`. A committed transport objective adds cargo (`0x1DC2E`); grade 2 skips a neutral city at `120 − combat/10` and an enemy city at `180 − combat/10`. Each turn `0x30EB` first runs a city loop (`0x31A4`) that sets every nonzero word back to 1 (`0x31D0`) and increments `1658[p]` [D]; then the standing scan at its tail (`0x3303`) adds 1 for an army already on order `0xF` and cargo for a transport already on order `0xB`, when the word is already nonzero. So the word is 1 plus what is committed this turn, not a running total. Empirata **v0.12.29** runs that reset (`classicResetCityTallies`); before it, the word only grew, reached the grade-2 cap and shut transports out of known cities (`agents/small-map-stalls-trace-2026-12-18.md`).

**Loaded transport objective `0xDA38` [D]**: a known hostile city needs a charted sea neighbor. Chebyshev (`1E46:0957`) must be strictly under the running best, and `1A9E:006C` must return a nonzero length no greater than that best. The best becomes the path length minus 1. Neutral and enemy keep separate bests. Empirata **v0.7.29** uses that path length. A later city with an equal length replaces the earlier one.

**Ship contact `0x1D50E` [D]** (`agents/alg-ai-001-contact-tables-trace-2026-11-25.md`): masks are words `DS:4BD0[type−2]` (attack) and `DS:4BDC[type−2]` (turn away): destroyer `0x78`/`0x87`, transport `0x00`/`0xEF`, submarine `0x3F`/`0xC0`, cruiser `0xFF`/`0x00`, carrier `0x10`/`0xFD`, battleship `0xFF`/`0x00`. Grade 1 (`62F4` = 0) skips the early pair and runs the late pair after explore: an attack hit returns that direction; a turn-away hit does `dir = (threatDir + rand%3 + 3) & 7`, then `0x4C52`. Grade 2 runs the early pair and skips the attack call when the order is 8. Ships skip a fighter over land. Empirata applies this to a ship that already has a step. The probe starts at the planned direction with bit 0 set, then adds 2, and adds 1 more after four tries. The first passable neighbor whose square two steps out is still uncharted replaces the step. Order 8, a transport on order `0xB`, and a carrier whose `180C` is still `-1` skip the probe. **v0.7.28** runs that probe before the masks on grade 1. **v0.7.31** runs the early pair before the probe on grade 2: a hit returns that step, a transport on order `0xE` then keeps its heading, and the late pair does not run. `0x1DF56` is called only when the order is not `0xE`, and its body returns immediately unless the order is `0xE`, so that call does not change the step.

**Direction table [D] (2026-11-24):** 8 word location deltas at `2E32:6300` (linear `0x34620`), indexed by DOS dir `0…7`: `+1, −99, −100, −101, −1, +99, +100, +101` = **E, NE, N, NW, W, SW, S, SE** (counter-clockwise ring). All `±1` rotations below are ring steps. Empirata `directions` is row-major and needs a DOS→engine map `[4,2,1,0,3,5,6,7]`. See `agents/alg-ai-001-compass-order-trace-2026-11-24.md`.

**Random wander detail [D]:** `0x3F0C` first rejects the step if neighbor probe `1E46:0C7F` fails; else `rand()%16` gate, then `dir = (dir + 8ADC) & 7`.

**`ES:24A` / `8AD6` overload [D]:** for compass orders the word is direction `0…7`; for Escort / path-follow it is a **target unit index** (Sentry engage writes the observer location into the target’s `24A`). Direction picker `0x45E4` pushes `84E[8AD6]` as the path goal for `0x4714`.

**Path / Move-To mechanics [D]:**

| Piece | Behavior |
|---|---|
| Move-To order `0x3F64` / picker `0x45A2` [D] | Fighter (`8AD0==1`) low-fuel gate: if `180C >= 0` thresh **14**, else **10**; if fuel `<=` thresh return status **1** (no Random). Status 1 sends the fighter to its type reissue (`0x4462` → `0x1F7B8`), which with under 20 fuel looks for a carrier or an own city in reach. Empirata **v0.12.29** reissues a wandering fighter at that threshold (`classicFighterWanderLowFuel`); before it, only an off-map heading reissued, so wandering fighters flew on until the fuel ran out (`agents/small-map-stalls-trace-2026-12-18.md`). Everyone else falls through to **Random** `0x3F0C` (`rand()%16==0` ring step). Picker `0x44EA` then `0x45A2`: copy `8AD6`, `call 0x4C52`, store the result back to `ES:24A`. No `0x4714`. Trace: `agents/alg-ai-001-order3-45a2-trace-2026-11-24.md`. |
| Land/Escort/Move `0x400E` | If `8AD6 == 8AD8`, or a fighter's Chebyshev(`8AD6`,`8AD8`) `>` fuel, return status 1. Order **5**: if `6C82[chart[8AD6]] ==` player, return status 1 (the old "≠" wording was backwards). Else `1A9E:006C`; status 1 when it returns 0. |
| Goal step `0x4714` | If `goal == unit_loc` return **`-1`** (stay). Else call pathfinder `1A9E:014A` with the unit’s **passability mask** (below). On failure clear order to `0` and call `1E46:09C4`. Returns chosen direction in out-param. |
| Pathfinder budget `1A9E:014A` | Cap search radius at `min(0x7D, 2*chebyshev(goal,start)+0x19)`. Recurses with depth budget; tie-break uses `rand()%2`. **Goal square [D]** (2026-12-17): both searches, `0x1AC96` (`014A`) and `0x1AF98` (`000C`/`002C`/`004C`/`006C`), accept the next square when it is the goal, whatever its glyph (`0x1AD18`, `0x1B01A`): a ship path can end on land or a city, an army path on a ship at sea. Empirata **v0.12.25** does the same in the classic chart and land searches; a person's route overlay does not. |
| Passability test [D] | Both searches read the player's chart: `ES:234 + 6444[player]` (`0x1AA6C`, `0x1AB2A`); an uncharted square is glyph **0**. The test is only `table[glyph] != 0` (`0x1ACE0`, `0x1AE87`): no terrain, city-owner or friendly-stack rule. Through `1A9E:000C/002C/004C/006C` the table is fixed (`DS:2AD8/2AFA/2B1C/2B3E`); `2C86:0ED6`, which those wrappers push, is the direction out-word, not a map. Through `014A` it is the unit's mask (below). Uncharted passes in all four masks, in `2AD8` and in `2B3E`. Empirata **v0.12.26** runs the computer's `006C` and `014A` searches this way (`classic-chart-mask.ts`); `2AD8` already agreed. Trace: `agents/uncharted-squares-trace-2026-12-17.md`. |
| Legalize dir `0x4C52` | From current dir, try up to **8** rotations by `±1` (unit-index parity); accept first that passes `12C2:099C` and tile probe `0x4B52`. Else write direction **`-1`**. First probe is the current dir; sign: unit index odd → `+1`, even → `−1`. No X/Y rim test. A None unit does not stay for being on the north edge: order 0 returns status 1, `0x4462` rewrites the order, and `0x4542` runs only for order `0x10`. Trace: `agents/alg-ai-001-4c52-rim-static-2026-11-24.md`. Empirata **v0.12.30** runs `12C2:099C` on the true map for every computer one-step probe (`classicMoveCheck`) and `0x4B52` on the chart for grade 2 ships (`classicDangerProbe`); trace `agents/move-check-099c-trace-2026-12-18.md`. |
| Order `0xC` picker `0x4600` [D] | Not the string-table Escort (order 5). `0x44EA` reaches `0x4600` only for order **0xC**. If dist to the `24A` target `< 4`, switch on that target’s order; may call `0x4714` or `1D09:03C2`. Trace: `agents/alg-ai-001-order-numbering-trace-2026-11-24.md`. |
| Escort station `1D09:03C2` [D] | **`0x46C2` → `1D09:03C2` (`0x1D452`)**: radius **`n=3`**; window **`(2n+1)²`**; **`0x14`** probes; each probe **two** `25E6:0F64` → `0x26DC4` draws, **`idiv (2n+1)`**, add **`baseQuot/baseRem`** from target `loc/100` and `loc%100` minus **`n`** (Empirata **Y/X**), clamp imul leg **`[1,0x3A]`**, add leg **`[1,0x62]`**, index **`Y*100+X`**, then **`1A9E:006C`** — **first hit**. **`0x1DF56`** is only called from **`0x1D50E`** (`1D09:047E`), which **`0x47E0`** reaches at **`0x482C`** for ship types **2…7** — not from a failed 20-probe. Second `0x1D452` use: **`0x1D39F`** in carrier reissue **`1D09:020E`** (type **6** at `0x449E`) with **`n=10`** around the nearest friendly city (`1098` owner, `E06==1` fighter production) when `180C < 0` and distance **`> 10`**; success sets order **`0xA`**. Empirata **v0.7.13** runs that probe and keeps the order until arrival (sentry) or a charted non-sea goal. Grade 2 clears it on the next activation while `180C` is negative. A miss of that probe and of the hunt calls **`0x1DC3C`**, which writes order **`0xB`**. Empirata v0.7.15 runs `0x1DC3C`. Trace: `agents/alg-ai-001-fighter-home-1dc3c-trace-2026-11-28.md`. Trace: `agents/alg-ai-001-reissue-1d39f-trace-2026-11-24.md`. Empirata **v0.6.17+**: escort `n=3` window + `classicUnitReachableGoal`. Trace: `agents/alg-ai-001-03c2-rand-tile-2026-11-23.md`. |

**Passability masks (`0x22` = 34 bytes) [D]:**

| Unit class | `base` | Selected when |
|---|---|---|
| Army | `0x618` | type 0 |
| Fighter | `0x67E` | type 1 |
| Ship set A | `0x6E4` | type ≥ 2 and `ES:62FA == 0` |
| Ship set B | `0x74A` | type ≥ 2 and `ES:62FA != 0` |

`ES:62FA` is `ES:62E8[9]` — filled with the other mode words in `0xF40F` when `840 == 2` (ALG-AI-003). Ship set B is the stricter sea mask. Grade 2 sets `62FA`, so every grade-2 ship uses B, transports included. Masks start at image **`0x2E938`** (`DS:0618`, data segment `0x2E320`). Before v0.12.26 Empirata copied 136 bytes from image `0x2E410` (`DS:00F0`), which is not this table. v0.13.2 deletes those rows and the grade-2 coastal rule that went with them. The computer moves by `12C2:099C` and these masks. Since v0.13.3 a computer unit's route line is the same `014A` search (`classicRoutePath`), and a person's is the `routeStep` search on the remembered map (`knowledgeRoutePath`); trace `agents/route-lines-trace-2026-12-20.md`.

| Mask | Passable glyphs, player 1 | Meaning |
|---|---|---|
| Army | 0, 1, 3, 5, 6, 14, 15, 16, 24, 25, 26 | Uncharted, land, neutral and enemy cities, any land unit. Not its own city (except as goal), not sea. |
| Fighter | 0, 2, 3, 4, 12, 15–23, 25–33 | Its own city and own carrier, enemy units. |
| Ship A | 0, 2, 7–13, 17–23, 27–33 | Uncharted, sea, any sea unit. No coastal rule. |
| Ship B | 0, 2, 17–23, 27–33 | Ship A without its own ships. |

`DS:2B3E` (`006C`) passes 0, 2, 7, 17, 27 only.

Land/sea class for the same glyph uses `DS:6CD6[t]`: **0 = land-class**, **nonzero = sea-class** (matches coast probes). Glyph bands in the unpacked masks:

| Band | Land-class indices (`6CD6==0`) | Sea-class indices (`6CD6!=0`) |
|---|---|---|
| Unowned / base | `0,1,3` | `2` |
| Player `p` | `10p−6 … 10p−4` (city write is `10p−6`) | `10p−3 … 10p+3` |

Observed player-1 template behavior (nonzero = passable):

- **Army:** all land-class except often blocks own city code `4`; **no** sea-class.
- **Ship A:** all sea-class + index `0`; almost no other land.
- **Ship B:** sea-class minus the `7…13` band (stricter).
- **Fighter:** mixed land/sea (air); not a superset of either ground mask.

Address `0x618 + 0*0x22` statically overlaps the “Please wait…” string; real turns use `ES:6CB4 ≥ 1`, so army masks start at `0x63A+`. Masks are **booleans**, not multi-level terrain costs.

So computer movement is **order-driven pathing toward a stored goal** over these passability masks, with Random as the idle/filler stepper — not a global utility AI.

**Empirata:** modern AI is intentionally distinct (IMP-091/092). Use this only when claiming classic computer parity.

---

### ALG-AI-002 — Computer city production policy **[D]**

**When it runs [D]:** end-of-turn bookkeeping `0xE818`: if `ES:63C0[player] == 0`, far-call `2FB:04E0` → image **`0x3490`** *before* city recount / `6D8E++`. Humans skip this call.

**Production loop interaction [D]:** at `0xE9E0`, a city with unset production (`+0xE06 < 0`) prompts humans via `0xF40F` UI helpers; computers **`jmp 0xECF5`** (skip prompt). So computer cities must already have a type from `0x3490` (or remain unset and produce nothing that turn).

**Per-city pass [D]** (`0x3490`…`0x383A`): walk cities high→low (`ES:6384` count). For each city owned by `ES:6CB4`:

1. `1E46:0D1F` → neighbour counts on the **true** map (rim skipped): `8AC4` = land (anything not sea class), `8AC6` = sea class (`6CD6[glyph] ≠ 0`).
2. Load current production type `+0xE06` → `8ACA`.
3. `0x38F0` → `8AC8`: **0** if any neighbour is true glyph **3** (empty land: no city, no unit), else **1**. (Earlier notes read this as "transport adjacent"; that was wrong.)
4. The tree below writes a new type into `+0xE06`. If the type changes, the deadline becomes `18F4 = 6D8E + cost` and `0x30EB` recounts.

**Counts [D] (`0x30EB`):** `ES:1810[p*16 + t*2]` = number of the player's cities **producing** type `t` (one per owned city at its `E06`). `ES:15DA[p*0x12 + t*2]` = **living** units of type `t`. `ES:1AA0[p]` = cities owned. Earlier notes called `1810` the living inventory; that was wrong.

**Tree [D]** (full trace: `agents/production-tree-3490-trace-2026-12-18.md`):

- Unset type → DECIDE.
- `0x356A`: a non-army build switches to army when `6D8E + armyCost < 18F4` and `1E46:08E3` finds a remembered army (Empirata v0.7.24 rule kept).
- `6D8E + cost(type) ≠ 18F4` → next city. A city decides only on the turn it finishes a unit.
- No land neighbour → `0x393A`.
- Grade 2, a ship type, and `1810[army] < 1810[transport]` → army.
- Fighter: grade 2 → army when no city builds armies and a fighter lives, or when transport producers exceed army producers; else TAIL. Grade 1 → DECIDE when a fighter lives and the player has one city; else TAIL.
- Any other ship keeps its type.
- Army: grade 2, coastal, no transport producer and more than one army producer → transport. Otherwise keep the army while `0x383D ≤ 5`. If more are near, DECIDE when no empty land is beside or more than one city builds armies.
- **DECIDE (`0x3736`)**: set army. No land neighbour → `0x393A`. Grade 2 with transport producers > army producers → army. `0x3ADC` threat → army, TAIL. `0x3B45` settled → its pick, TAIL. Else `0x39A9`, TAIL.
- **TAIL (`0x3790`)**: a coastal city adds a transport when no city builds one and the player has more than one city.

**`0x393A` [D]:** one city → transport if no transport is alive (`15E0`), else army. More cities → an army city takes `0x39A9`; any other type stays.

**`0x3B45` [D]:** inland → fighter while `3 × fighters < armies` (living); else army if empty land is beside, else fighter. Coastal → army if `0x383D ≤ 2` and empty land is beside; else fighter, settled only while `cityCount / 2 > fighters` (otherwise the ship mix runs).

**`0x383D` [D]:** the player's **own** armies within Chebyshev 6, not aboard a transport, with a `1A9E:004C` land path to the city. It counts no enemies.

**`0x39A9` ship mix [D]** (producer counts; each check overwrites):

| Step | Sets `+0xE06` to |
|---|---|
| default | `7` (battleship) |
| for `T = 6…2`: `1810[T+1] ≥ 1810[T]` | `T` (the last write, lowest `T`, wins) |
| `1810[battleship] == 0` and `62F0` | `7` |
| `1810[carrier] == 0` | `6` |
| `1810[transport] < 2` | `3` |
| `62F0`, `1810[transport] ≠ 0`, `1810[destroyer] == 0` | `2` |

**`0x3ADC` invasion threat detail [D]:**

- **Reachability [D]:** Loop bound **`0x14` (20)** at `0x3AF8`; stride **2** bytes per slot (`0x3AFF`). Each nonempty slot word is a **map index**; `call 1A9E:004C` with army mask and chart `ES:234`. Direction **threat cell → city**; first success forces type **0** (army). Caller `0x377D` inside `0x3490`.
- **Slot source [D]:** Per-player ring at base **`player×0x28+0xD02`** (`0x3AE2`–`0x3AF0`), walker `0x2C86`. Filled from the sight chain (`0x1EA5C` → **`0x1EA94`**) on hostile chart events — **not** `0x383D` live-unit scan and **not** hidden `84E[]` coordinates.
- **Stale vs fresh [D]:** Ring stores **map indices only**; loop skips **`0`** sentinels. **No** in-loop test on a fresh/age byte before the pathfinder (`agents/alg-ai-002-3adc-slot-trace-2026-11-17.md`, Raiden static pass). Therefore **stale and fresh chart contacts** both count until cleared from the ring/chart. Manual p. 19 last-known semantics **[M]** align.
- **Empirata v0.7.23:** `classicCityPathInvasionThreat` walks `classicArmyRing` from slot 0 and forces army production on the first land path to the city. A charted ship or fighter is not a slot. A ring square still counts after the army leaves, until the slot is cleared.
- **Optional [T]:** DOSBox Cases A/B in the slot-trace doc for runtime corroboration.

**Empirata v0.12.27:** `chooseClassicCityProduction` follows this tree; `dosShipMixChoice` is `0x39A9`.

---

### ALG-AI-003 — Player setup grades + production mode flags **[D]**

**New-game setup** (`0x7D2F`…): first clear players `1…4` to computer (`63C0=0`, `840=0`). Each slot’s menu value then:

| Setup value | Effect |
|---|---|
| `0` | **Human**: `ES:63C0[p]=1`, bump human-count `ES:646C`, assign id byte at `6DA6+p` |
| `1` | **Computer grade A**: `ES:840[p]=1` (`63C0` stays 0) |
| `2` | **Computer grade B**: `ES:840[p]=2` (`63C0` stays 0) |

`63C2`, `63C4`, and `63C6` are `63C0[1]`, `63C0[2]`, and `63C0[3]`. At starting-city placement, a computer (`63C0[p]==0`) gets production type `E06=1` (fighter) and a human gets `E06=0xFFFF`. The carrier scan's `E06==1` test is that production word, not a permanent home-city mark (`agents/alg-ai-001-setup-63c0-trace-2026-11-28.md`).

No `Standard` / `Expert` string literals exist in the image; the two nonzero `840` grades are the binary’s computer difficulty knobs. Results-table header `Difficulty` at `0x317B0` is unrelated (Wins/Losses columns).

**`0xF40F` mode pack [D]:** if current `840 == 0`, skip. Else for `i = 0…10` (11 words, `62E8…62FC`; corrected 2026-11-26, `62FE` is the direction table) write `ES:62E8[i] = (840 == 2) ? 1 : 0`. Called from the turn loop (`0xE9F9`, `0xEABB`) and `0xFCE6`, so on **grade 1 every flag is 0** during computer turns; the static image value 1 is only seen on human turns. **`ES:62F0` is `62E8[4]`**, `62F2` is `[5]`, `62F4` is `[6]`, `62F6` is `[7]`, `62FA` is `[9]`, `62FC` is `[10]` (byte shift count). Reader map: `agents/alg-ai-003-mode-flags-trace-2026-11-26.md`.

**Other `840` effects [D]:** combat helper `0xDE40` uses factor **4** when `840==1`, else **5**, inside `(combat_eff * prod_eff / 5 * factor) / 50`. Combat path `0x199C5` sets per-player word `ES:504 = (840==2)`.

Combat/production **efficiency** words (`6368`, `6CB6`) stay independent; defaults **50**.

---

### ALG-AI-004 — Computer resign offer **[D]**

**Anchor:** city-recount / elimination spine `0xDF58` (called from end-turn `0xE818` via `0xDF58`). After counting cities per owner into locals and scanning for surviving armies:

**Order inside `0xDF58` [D]** (`agents/alg-ai-004-df58-crush-order-trace-2026-11-24.md`): for each player still at `638E==0`, a **computer** (`63C0==0`) is offered resign **before** any crush test; a human skips the offer. Crush runs only when that player's city tally is already 0 **and** the following unit scan finds no type-0 unit with `84E != 0`. Then `638E=1`, `dec ES:6C7C`, and “Player #%d has been CRUSHED!”.

**Resign offer [D]** — computer only, and only when all of:

```text
ES:646C == 1                // exactly one human in the game
ES:6C7C == 2                // exactly two sides still alive
ES:6D8E[p] > 100            // cmp 0x64; jle skips
ES:4F8[p] == 0              // has not offered yet
cities[p] + [bp-0xe] < ES:6384 >> 2
```

`[bp-0xe]` is the owner-0 (neutral) city tally; the loop at `0xDF5F–0xDF78` zeros all four tallies, owner 0 included [D] (corrected 2026-11-25). Then set `4F8[p]=1` and dialog “The computer wishes|to resign!|Do you accept?” with buttons “`A`ccept|`C`rush Him”. **Accept** (`ax==1`) zeros the player's tally and sets `[bp-0x10] = 0xD8F1` (**−9999** signed); the unit scan adds armies to that, `cmp …,0; jle` is taken, so **accept crushes the computer at once** [D]: `638E=1`, `dec 6C7C` (2 → 1), “Player #%d has been CRUSHED!” / “`G`REAT!”, and `8E24` stays 1 (game over) because `6C7C <= 1`. Units and city owners are not changed. **Crush Him** leaves the computer in play (`4F8` stays set; never offered again). Corrected 2026-11-25 (`agents/alg-ai-004-resign-accept-effects-trace-2026-11-25.md`); the 2026-11-24 note read `0xD8F1` as positive.

**Empirata:** `classic-resign.ts` + UI `respondClassicResign`. Predicate matches all gates, including the neutral-city add: `classicResignCityTally` tests `(computer + neutral cities) < cityCount >> 2` (v0.7.2). Accept ends the game in both; Empirata also transfers cities and removes units first, which is cosmetic because the game is over.

---


## 2. Empirata mapping snapshot

**Reconciled 2026-11-16 against current `main` source and named regression tests (v0.5.3).** These are implementation/test-presence findings, **not** a claim of DOSBox trace equivalence. Older prose in §1 describes pre-integration behavior and should be read as historical until individually refreshed.

| ALG | Empirata implementation evidence | Status / remaining validation |
|---|---|---|
| ALG-001 RNG recurrence | `src/engine/rng.ts` | recurrence implemented; startup seed/draw schedule need trace parity |
| ALG-002 HP combat | `src/engine/combat.ts`, `tests/alg-002-combat.test.mjs` | DOS stop after HP ≤ 0 and the per-hit HP write are [D] (Q-01, Q-03). `resolveCombat` uses the `%200` threshold (`combatHitThreshold`). No live DOSBox fight was logged |
| ALG-002b animation | — | presentation-only; not a rules blocker |
| ALG-003 damage table | `src/engine/units.ts` | table-level verification remains |
| ALG-004 city assault | `resolveCityAssault` | `%100` compare matches; grade factor is not applied |
| ALG-006 production | `src/engine/units.ts`, `tests/alg-006-production.test.mjs` | cruiser first=36 and efficiency scaling implemented/tested |
| ALG-007 unit cap | `DOS_UNIT_SLOT_LIMIT`, `tests/alg-007-unit-cap.test.mjs` | 1000-slot cap including embarked tested |
| ALG-008 production phase | `beginTurn` | phase timing still needs DOS trace comparison |
| ALG-009 capture reset | capture / production code | reset at `0x195C6` is [D]; production-before-movement matches Empirata AI scheduling |
| ALG-010 fighter fuel | movement code | per-step burn, crash, and city/carrier refuel are [D]. The stay subtract is `(moves − 1)` unless the glyph class is 6. A city (class `−1`) returns first: an owned city refuels, and another city destroys the fighter. Unused moves charge on a movement-phase stay. Classic AI charges at activation end (v0.7.35); humans still charge at `endTurn` |
| ALG-011 overload | `src/engine/cargo-overload.ts`, `tests/alg-011-overload.test.mjs` | surplus is destroyed on a move and after combat. Highest DOS slot survives (v0.7.37). A human classic move onto a city stops at capacity (v0.7.36) |
| ALG-012 detection | `src/engine/knowledge.ts`, `tests/alg-012-*.test.mjs` | matrix + sentry/patrol/skip wake (v0.6.15); sub-only gaps per tests |
| ALG-013 docking | `stayUnit`, `dockShip`, `tests/alg-013-docking.test.mjs` | stay and arrival repair are tested. v0.7.42 also repairs a ship that ends the phase in an owned coastal city with move points left. There is no separate begin-turn repair loop |
| ALG-AI-001 move/order | `classicEscortStationCandidates`, `classicResolveLegalDirection`, `classicEscortCloseRangeGoal`, `classicWarshipComputerEscort`, `classicAssignShipEscorts`, `classicShipHunt`, `classicNearestRepairCity`; `agents/alg-ai-001-4c52-empirata-parity-2026-11-18.md` | **staged partial**: chart (v0.6.9); rim/`0x4C52` (v0.6.10); escort `0x4600` (v0.6.12); station `1D09:03C2` 20× random `(2n+1)²` probe (v0.6.17); DOS ring rotation + rim heuristic removed; None = type reissue / wander / garrison (v0.6.18); grade-1 warship `0x1DD44` (v0.7.9); warship hunt `0x1DE2A` and 5-slot sighting memory (v0.7.10); ship repair order 8 pins the nearest own city and stays until HP is full (v0.7.11); grade-2 `0x1D6AA` escort assignment (v0.7.12). Carrier order `0xA` stations near a fighter city (v0.7.13). Later slices through v0.7.24 cover fighter homing, station release, remembered armies, empty-transport search, loaded-transport wander, city tallies, sentry paths, order 9 hold, a fallback step around a blocked ship, production from the army ring, and the mid-build army interrupt. v0.7.40 calls `0x3BFC` again after each successful step while move points remain. v0.7.41 starts every movement scan at `rand() % 6D9E`. v0.7.39 activates a stayed computer unit once more (`0xF880`) |
| ALG-AI-002 production | `classic-production.ts` + `chooseClassicCityProduction`; `tests/alg-ai-002-*.test.mjs` | **[D] v0.12.27**: full `0x3490` tree with producer counts `1810`, living counts `15DA`, `0x393A`, `0x3B45`, `0x383D`, `0x38F0`, `0x39A9`, `0x3ADC` |
| ALG-AI-003 setup grades | `classic-grades.ts`, `combat.ts` (`dosAiCombatFactor`); `tests/alg-ai-003-grades.test.mjs` | grade A/B selectable; **combat `840` factor [D]** when `aiPolicy.kind==='classic-dos'` |
| ALG-AI-004 resign offer | `classic-resign.ts`, `respondClassicResign`, `gameOutcome`; `agents/alg-ai-004-df58-crush-order-trace-2026-11-24.md` | crush-vs-resign order **[D]**; accept = immediate crush and game over in DOS, matching Empirata's outcome; city tally `(computer + neutral) < cityCount >> 2` **matches** (v0.7.2) |

---

## 3. Open queue (priority)

| ID | Topic | Status |
|---|---|---|
| Q-01 | Combat stop / HP writes after each hit | **resolved [D]** — ALG-002 |
| Q-02 | `ES:6366` round-count byte | **resolved [D]** — animation intensity (default 50); ALG-002b |
| Q-03 | Half-factor unit-type IDs | **resolved [D]** — ALG-002 (types 0,3,4,6) |
| Q-04 | City assault efficiency layout | **resolved [D]** — ALG-004 (`6368[player] >= rand%100`) |
| Q-05 | Production first/repeat + efficiency → `0x6D8E`/`0x18F4` | **resolved [D]** — ALG-006 |
| Q-06 | Overpopulation + embarked slots | **resolved [D]** — ALG-007 (embarked consume slots) |
| Q-07 | Detection matrix + sentry wake + city observers | **resolved [D]** — ALG-012 |
| Q-08 | Repair phase; main turn driver order | **resolved [D]** — ALG-013 |
| Q-09 | Startup seed from clock | **resolved [D]** — ALG-001 |
| Q-10 | Original AI policy | **resolved [D]** — ALG-AI-001…004 (passability masks, path budget, `840` grades, `62F0`/`62FA` in `62E8[]`, resign) |
| Q-11 | Overload survivor selection | **resolved [D]** — ALG-011 (high→low index; first `capacity` live) |

---

## 4. Method notes for the next pass

1. Prefer HP / ownership / production-counter writes → backtrace over linear dumps.
2. Instrument DOSBox-X on a saved fight: log `25E6:0F64` returns and the `% 2` / `% 100` / `% 200` sites.
3. Keep shareable fixtures as seed vectors and state deltas only — never commit binaries.
4. Engine changes require a separate approved PR after evidence lands here.

---

## 5. Related Empirata docs

- Player-facing / manual layer: [Empirata_Classic_Rules_Specification_v0.1.md](Empirata_Classic_Rules_Specification_v0.1.md)
- Manual findings: [manual/findings.md](manual/findings.md)
- Conformance audit: [MANUAL_CONFORMANCE_AUDIT.md](MANUAL_CONFORMANCE_AUDIT.md)
