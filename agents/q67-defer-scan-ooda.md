# Q67 — classic defer scan

## Observe

`0xF880` negates `19D4` when the activator returns 0 and that unit's own byte is still positive. Pass count 1 restores every negated byte once. A unit whose steps run the byte down to 0 is not deferred. Empirata ended a stay in the first pass.

## Orient

One engine slice, v0.7.39. Do not give a second wave to a unit that already stepped. Do not call `0x3BFC` on every square of the inner loop. A deferred fighter stay burns loiter fuel and leaves the move points in place.

## Decide

After the first scan, activate only the units that stayed with move points left. That wave runs the order tick again and does not defer a third time.

## Act

Cover a blocked sea lane and a ship that already stepped. Update the carrier arrival and escort tests for the second tick. Measure seed-17 classic goldens.
