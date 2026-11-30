# Q58 — fighter over a foreign city

## Observe

`0x1869D` writes the new position, then reads the destination chart glyph. Class `−1` (`0xFF`) is a city. A fighter on its own city calls `0x192A3` and returns. Any other city calls `0x1908B` and returns. The city is not captured. Empirata rejected the move.

## Orient

Shared movement rule. One slice, v0.7.33. Ships still cannot take a city. Armies still assault. Owned-city refuel stays.

## Decide

Remove the fighter on a move or a stay. Do not draw, and do not change the city owner.

## Act

Tests for a neutral city, an enemy stay, and an owned-city refill. Then the goldens.
