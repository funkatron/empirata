# Q52 — empty fighter list, and the boarding class-3 test

## Observe

`0x1F7B8` misses the 10-slot list at `player*0x3C+0x78` because nothing stores a nonzero word there. A full tank then draws `rand() % 3`. Remainder 0 walks the 20-slot army ring (`0x1F94E`, distance `<= 91B4`). Remainder 1 goes to the carrier section. A miss at the end of that section sets the retry word and walks the ring once. Fuel under 20 skips the draw and walks the ring only on that retry. Empirata v0.7.25 drew the coin and treated remainder 0 like remainder 1.

`0x3E7C` returns status 1 when the army's own chart glyph is class 3. Class 3 is a transport. The land reissue then does not call `0x1F6AA`. The class-3 reissue is order `0x11`, `12C2:0845`, city task `0x1F454`, then the explore probe.

## Orient

No writer is added for the 10-slot list. The DOSBox campaign save stays closed. Modern AI is untouched. One behavior per pull request.

## Decide

v0.7.26 reads the army ring from the existing `classicArmyRing`. v0.7.27 drops a boarding sentry when a transport occupies the army's square, and the reissue follows the class-3 chain (`0845`, city task, explore probe) instead of claiming that transport again.

## Act

Fighter ring first. Class-3 boarding on the following branch.
