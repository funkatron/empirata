# ALG-010 unused-move schedule — static trace (2026-11-29)

Image SHA-256 `145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b` (227408 bytes). The image is not in the repo. Text only.

## Who calls the step [D]

`0x1869D` has one near caller, `0x1866B`, inside the unit activator `1855:000A`. The movement phase `0xF69E` is the only caller of that activator (`0xF804`). The turn spine calls `0xF69E` at `0xFCF1`. End-of-turn `0xE818` does not call the step.

The activator asks for a direction, then pushes that word and the unit index:

- A human (`63C0 != 0`) calls `110E:011F` (`0x11200`). The routine stores the unit index at `14F2` (`0x1120D`) and writes `-1` through the direction pointer (`0x11214`). A zero return uses that direction. A nonzero return skips the step and the activator returns 1.
- A computer calls `03BF:000C` (`0x3BFC`) and always falls through to the step when the unit's position word is nonzero.

`0x1866B` then calls `0x1869D`. After the call, a zero return leaves the activator. A positive `19D4` sends the same unit back to the direction request (`0x18687` → `0x185CB`).

## What one stay charges [D]

Direction `-1` reaches `0x18BFF`. When the destination glyph class is not 6 and `19D4` is greater than 1, fuel loses `(19D4 − 1)`. Class 6 skips that subtract. The `DEC` at `0x18C3E` then runs for every unit that reached this point. A fighter whose glyph class is `-1` has already returned: an owned city refuels at `0x192A3`, and any other city is destroyed at `0x1908B`.

A fighter (type byte under 2) skips the ship dock path and arrives at `0x18D93`. A stay there does not take the real-step decrement at `0x18A15`. A human stay jumps to the epilogue. A computer stay zeros the `19D4` byte at index `14F2` (`0x18DB8`) and then takes the same epilogue. The epilogue returns 0 (`0x187B0`), so the activator does not repeat the stay.

A real step (direction not `-1`) reaches `0x189A9`, decrements `19D4` by 1 at `0x18A15`, and returns 1 while the byte is still positive. The activator then asks for another direction.

## The movement phase can activate again [D]

The computer pass count at `0xF6E8` is 1. A human's is `0x64`. After a stay that left this unit's own `19D4` positive, `0xF880` stores that byte as its negation and counts the unit deferred. A later pass restores each negative byte (`0xF989`) while the pass count is still nonzero, then scans again. The count of 1 therefore allows one extra activation of a unit the stay did not clear.

`14F2` is that clear's index. Its stores are the human direction routine (`0x1120D`, and `0x1127A` when the routine switches units) and a human dialog save/restore (`0x6C9E` writes 0, `0x6CF5` writes the saved word). The computer call at `0x18648` does not store the activated unit there. A computer stay clears `19D4[14F2]`, which is the current unit only when that word already names it.

## Empirata

`settleFighterLoiter` charges the unused remainder once, from `endTurn` and from Skip. An owned city and a fighter aboard a carrier are spared. That is one charge at the end of the owner's turn. DOS charges inside each movement-phase stay, and a computer unit whose points survive the stay can be activated again under the pass count. This trace does not move the charge.

## RUN_ID

```text
RUN_ID: loiter-schedule-static-2026-11-29
IMAGE_SHA256: 145cfabac7ecac70c92a63539fb2d6a2b626e3249c44e5f4cc58ad43a922358b
STEP_CALLER: 0x1866B only; activator caller 0xF804 only
STAY_CHARGE: (19D4-1) when 19D4>1 and glyph class is not 6, then DEC; return 0
REAL_STEP: DEC 19D4 at 0x18A15; return 1 while points remain
COMPUTER_CLEAR: 19D4[14F2]=0; 14F2 is written by the human direction path
END_TURN: 0xE818 does not call 0x1869D
```
