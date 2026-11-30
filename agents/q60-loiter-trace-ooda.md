# Q60 — when unused fighter moves are charged

## Observe

`0x1869D` has one caller, the activator at `0x1866B`. The movement phase `0xF69E` is the only caller of that activator. A direction of `-1` burns the current move points in that call and returns 0. End-of-turn `0xE818` does not call the step. Empirata charges the remainder in `endTurn`.

## Orient

Documentation only. No semver bump. The computer pass count can activate a unit again when the stay leaves its own `19D4` positive, and that clear uses `14F2`, which the computer path does not write. Do not move `settleFighterLoiter` on this note.

## Decide

Record the caller, the one-stay charge, and the possible second activation. Leave the end-of-turn charge in place.

## Act

One docs pull request on `main`.
