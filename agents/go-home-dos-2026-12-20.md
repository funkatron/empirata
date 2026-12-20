# Go Home as in DOS (v0.13.9)

**Observe.** Empirata's Go Home sent any unit, armies included, to the nearest friendly city by straight-line distance. It ignored carriers, fuel and sea reachability (manual finding MF-07).

**Orient.** The DOS 2.05 image (SHA-256 `145cfab…`) has the player's Go Home at `0x11FBE`, which calls the order writer `0x126E0` at `0x121E4`:
- An army is refused with the error beep.
- A fighter takes the nearest own city (byte 3) or own carrier (byte 7) at a distance within the full fighter fuel (`63B9`).
- A ship takes the nearest own city that passes the port check `1E46:0CBA` and the reachability check `1A9E:006C`. There is no distance cap.
- The unit's own square is skipped. With no target, the order is refused.

**Decide.** Edward chose "Match DOS". The rule applies to a person's orders only: the computer passes `mutable` to `setOrder`, and its classic executor keeps its own go-home, so the frozen AI is unchanged.

**Act.**
- `goHomeTarget` in `src/engine/game.ts` is used by `setOrder`, by standing-order execution and by the route preview.
- A fighter may route onto a friendly carrier square, and boards it.
- The UI dims Go Home for armies and shows `notice.noHomeInReach`.
- Tests are in `tests/home-escort.test.mjs`.

**Differences that remain.** DOS stores the target once. Empirata picks it again on each step, so a nearer home found on the way wins. The port check uses Empirata's `isCoastal`, and reachability uses the player's known map.
