# Q59 — launch onto a foreign city

## Observe

`0x1869D` destroys a fighter whose destination chart class is −1 and whose owner is not the current player. `launchFighter` still threw for that square, including when the square was empty.

## Orient

Same shared step as v0.7.33. One slice, v0.7.34. An occupied launch square stays refused. Owned-city refuel stays.

## Decide

An empty foreign city removes the launched fighter and leaves the city. Do not draw.

## Act

Tests for the empty city and the occupied refusal. Then the goldens.
