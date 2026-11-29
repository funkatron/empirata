# Fighter homing — OODA

## Observe

`0x1F7B8` reaches `0x1FB92` after the remembered lists miss. A full tank halves the outbound radius, subtracts 4 when already homed, and draws `rand() % 3` (remainder 2 writes order 3). Fuel under 20 skips that. Grade 2 calls `0x1FB92(unit, 1)` before `0x1FA10`. Grade 1 does not. The second call is `0x1FB92(unit, 0)`. Order 6 dispatch `0x3F9A` keeps the order while the carrier is ours, afloat, and inside the raw fuel. The lists `0x1F94E` are named, not stored.

## Orient

Classic policy only. Modern AI is untouched. Do not invent the list contents. Do not run `0x1DC3C` in this patch. A fighter that already holds an on-map wander heading stays on order 3, so a campaign of wandering fighters does not re-roll homing every activation.

## Decide

One patch: the home call, the city drop, the count word, order 6 and order 7 dispatch, and boarding when the step lands on the carrier. Empty lists mean the full-tank coin is the only prefix.

## Act

`classicFighterTask` in `src/engine/ai/classic-fighter.ts`, called from the fighter activation. Tests cover the count, both grades, the city-before-carrier split, the coin, the stay path, the order-8 clear, the HP refusal, a switch, order 6, boarding, and the save.
