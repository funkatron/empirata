# Escort follows behind (v0.13.10)

**Observe.** Manual p. 39: an escort follows "within two spaces behind" the escorted ship. Empirata's person-controlled escort stopped on any square next to the target (finding MF-06).

**Orient.** In DOS, the player's `E` key writes order 8, with the target ship's index in `24A`. The order 8 handler `0x4086` is the ship repair routine:
- It returns "done" when HP `8ACE` equals the type's maximum `63B8[type]`.
- Otherwise it re-picks a repair city through `1D09:07B2` when the stored square is not an own city.

What this means for a healthy ship under a player's escort is unconfirmed. It may end the order at once. A DOSBox check would settle it.

**Decide.** Edward chose "Follow the manual".

**Act.**
- `escortSquares` in `src/engine/game.ts` accepts squares one or two away from the target that are not ahead of its course. The course comes from the target's Move To, Patrol or Direction order, as a sign vector, and a square counts as behind when its dot product with that vector is negative.
- A target with no course accepts any side.
- The computer's escort (order 0xC, `classic-escort.ts`) is unchanged.
- Tests are in `tests/home-escort.test.mjs`.
