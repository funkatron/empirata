# ALG-AI-001 army boards a transport `0x1F6AA` (trace, 2026-11-27)

Static disassembly of the DOS Interstel 2.05C image (`ndisasm -b16`). [D] = read from code.

## `0x1F6AA(u)` — army `u` looks for a transport [D]
1. `pos = unitPos[u]`; `start = rand() % unitCount` (`25E6:0F64`, count at ES:6D9E).
2. Scan unit slots `start, start+1, …` once, wrapping. A slot qualifies when:
   - order byte (table `14E6`) == `0xE`;
   - unit type (table `1AB2`) == 3 (transport);
   - position word (table `84E`) != 0 **and** owner byte (table `17FA`) == current player (`1E46:08A7`);
   - Chebyshev distance to `pos` <= 10 (`1E46:0957`, positions are `y*100+x`).
3. First hit: transport target slot (table `24A`, index `2*ship`) = army position; army order = 1 (Sentry); army target slot = ship index; return 1. No capacity check, and the transport's order stays 0xE.
4. No hit: return 0. The random draw has been consumed either way.

## Where order 0xE comes from [D]
Transport activation (`0x1D0xx`): with no cargo, `0x1D92C` looks for an own city (distance < best, free of other claims, path `1A9E:006C`); if found it sets order 0xE and target = that city (`0x1D9F5`). If none is found and cargo is 0, order 0xE is set anyway (`0x1D10D`). `0x3D76` clears other tactical orders on an empty transport, which is why the claim must live in the target table, not in a general order.

## Transport with cargo `0x1D114` [D]
A transport with cargo and no sailing order (`12C2:0DAD` cargo count != 0) flips `rand % 2`:
- odd: `0xDA38` objective, else `03BF:0D34` explore, else order 3 (wander target `03BF:0C46`);
- even: explore first, then objective, then order 3.
The helpers set the order byte (0xB objective, 0xD explore) and the target table; they persist until reached.

`0xDA38` [D]: loop over cities (count at ES:6384, high to low); skip when the player's per-city tally (`51A + p*200 + 2*city`) is 0 (city unknown). On grade 2 (flag `62F6`) skip when the tally >= cap (`120 - combat/10` for owner 0, `180 - combat/10` otherwise; grade 1 has no cap). Owner 0 (neutral) and owner != 0 are tracked separately: distance `1E46:0957 < best`, `1E46:0CBA(city)` must be nonzero, and the pathfinder `1A9E:006C` must return a nonzero length <= best. Neutral wins when `bestNeutral >> flag[62FC] < bestEnemy` (grade 1: shift 0). It then adds `12C2:0DAD` (cargo) to the city's tally. Returns 0 when nothing qualifies.

`03BF:0D34` [D]: up to 10 tries of `rand % 0x16A6 + 0x65`; accept the first cell whose chart byte (`[0x234] + 6444[p]`) is 0 (uncharted) and for which `1E46:0C7F` is 0. Returns the cell or 0.

### Helpers and tally, now traced [D]
- `1E46:0C7F(pos)` = **on the rim**: row (`pos/100`) is 0 or 59, or column (`pos%100`) is 0 or 99. The explore cell must not be on the rim (Empirata `playable`).
- `1E46:0CBA(pos)` = number of on-map neighbours (`62FE[9..1]`, so the west offset counts twice) whose **charted** glyph has `6CD6 != 0` (sea glyph). `0xDA38` skips a city with 0, i.e. it needs a charted sea square beside it. Empirata: `seaApproachesForLand(view, city)` is non-empty.
- Per-city tally `ES:51A + p*200 + 2*city`: cleared at new game (`0xF0D2`) and when a city changes hands (`0x19809`); set to 1 when the player first charts a non-own city (`0x1EA21`, in `0x1E930`, which also resets own transports on order 3 or 0xD to order 0 so they reissue); incremented by the army city task (`0x1F55C`) and by `0xDA38` (`+ cargo` via `12C2:0DAD`). Tally 0 = city not yet known. Grade 1 has no cap, so the tally only matters as "known".
- **Correction (2026-12-17):** `0x1D5A7` jumps past the `0x1DF56` call when the order is `0xE`, and `0x1D5BA` is its only caller, so the pickup below never runs for a waiting transport. See `agents/empty-transport-stall-ooda-2026-12-17.md`.
- **Order 0xE** (`0x1D5A7`, as first read): the ship step does not sail; it runs `0x1DF56`. For a transport **not on a city glyph**, scan the 8 neighbours (`6300`): an own army glyph (class 0) whose unit has order **1 (Sentry)** sets `*target = -1` and returns 1 (the army is picked up). So the claim works by sentry plus adjacency, which matches Load Ship beside the army. Otherwise the ship only legalizes a move (`03BF:1062` = `0x4C52`).

## Empirata mapping (staged)
- Waiting transport = own, empty, not aboard, order None.
- Claim = `Unit.classicBoardGoal` (army square), saved and validated; army goes on Sentry.
- Executor: claimed transport routes toward the army; within 1 square it uses Load Ship, drops the goal, and then sails with what it loaded.
- `classicTransportObjectivePick` now also requires a charted sea square beside the city (`0CBA`).
- Loaded transport: `classicLoadedTransportReissue` (coin, objective pick, explore cell) writes a `move-to`; the order ends on arrival or when no step exists. Chebyshev distance replaces the `1A9E:006C` path length. v0.7.16 applies the per-city tally and the grade-2 cap (`120 − combat/10` neutral, `180 − combat/10` enemy) and adds cargo when the objective is taken.
- `classicArmyPortEmbarkStep` (adjacent in port) is no longer used by the AI.
- `0x3E7C` hold/release and the `0x1E901` order 3/`0xD` reset are in v0.7.7. `0x45E4` is not.

## Campaign (classic grade 1, round 150; blue/red/neutral cities)
| Run | main (0.7.5) | this PR |
|---|---|---|
| continents 17 | 36/15/13 | 42/1/21 |
| continents 23 | 26/28/10 | 7/31/26 |
| continents 41 | 10/1/53 | 10/2/52 |
| islands 17 | 8/5/51 | 1/1/62 |
| islands 23 | 2/1/61 | 2/5/57 |
| islands 41 | 3/4/57 | 1/2/61 |

(Table above is from the first version, before `0x1D114`.) With `0x1D114` added: continents 17 `42/1/21`, 23 `8/33/23`, 41 `10/2/52`; islands 17 `1/2/61` (first capture round 147), 23 `2/4/58`, 41 `2/3/59`. Islands are still weaker than `main`: one army per sortie, and a landed army attacks a city alone.

## `0x3E7C` boarding sentry [D] (2026-11-28)

Order 1 dispatch. `SI = 24A` (the transport index from `0x1F6AA`). Status **1** unless all of these hold:

- target type (`1AB2`) is 3
- target order (`14E6`) is `0xE`
- target owner (`17FA`) is the current player
- the army's chart glyph at its own square is not class 3 (`6D44`)
- target position (`84E`) is nonzero

On success, `24A[transport] = army location` and status is **0**. Status 1 is the type reissue (`0x4462` / `0x1F238`). Image `145cfaba…`, bytes at `0x3E7C`.

Empirata (`classicBoardingSentryHolds`): the army stores the transport id on `classicBoardClaim`. While the claim holds, the army stays on Sentry and the transport's goal is refreshed to the army square. Otherwise the claim is cleared and the army reissue runs in that activation. v0.7.27 models the class-3 test: a transport on the army's square drops the sentry, and the reissue does not claim that transport again. v0.7.30 activates an embarked army on that chain. Open sea stays aboard, and a land step disembarks. The status-0 picker `0x45E4` is modelled as of v0.7.20: the army steps along the land chart toward the ship, and the order clears when that path fails. v0.7.22 then takes the `1E46:09C4` fallback step. The transport still sails to the army.

## First foreign city `0x1E901` [D] (2026-11-28)

The chart routine (entry `0x1E901`; `0x1E930` is inside it) returns immediately when the glyph owner is the player. A city glyph (class `0xFF`) whose tally `51A` is 0 is a first chart: scan units from the high-water down, and for an own live type-3 within Chebyshev 10 (`0x1EDB7`: split `y*100+x`, abs both axes, return the larger) whose order is **3 or `0xD`**, set the order byte to 0. Then set the tally to 1. Order `0xB` is not cleared.

Empirata: `classicSailOrder` records 3 / `0xB` / `0xD` on the loaded transport's Move To. v0.7.16 stores the tally. Orders 3 and `0xD` within 10 squares become None only while that word is 0, and the word then becomes 1. Capture stores 0 for the capturer, so the next foreign sight resets again.

## Remaining [?]

Path length instead of Chebyshev distance is still open.

`0x1D92C` (empty transport, order `0xE`) is in the engine as of v0.7.21, and the status-0 sentry picker `0x45E4` is in the engine as of v0.7.20. Both are [D]. The order-3 heading is v0.7.17: a loaded transport that misses both targets stores sail order 3 and a `03BF:0C46` heading, and a later miss does not roll again. The grade-2 cap is [D] as of v0.7.16 (`0x1F516` for armies, `0x1DA8C` / `0x1DBA1` for transports).
