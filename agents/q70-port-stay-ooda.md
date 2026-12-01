# Q70 — idle port repair

## Observe

The only HP increment in the image is `0x18D01`, inside the step, when the direction is -1 or the ship has just entered an owned city. Human direction defaults to -1. `beginTurn` does not repair. Empirata already repairs on arrival and on an explicit stay. A ship that simply ends the phase in port does not.

## Orient

One engine slice, v0.7.42. Do not add a begin-turn repair loop. A ship whose allowance is already spent docked this phase and must not tick again.

## Decide

At the start of `endTurn`, dock each sea unit of the active side that is on an owned coastal city with move points left.

## Act

Update the ALG-013 round test. Measure seed-17 goldens. Classic hashes stayed; modern hashes moved and the draw counts did not.
