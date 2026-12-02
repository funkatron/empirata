# Q68 — per-square order tick

## Observe

After a nonzero step, `0x18681` jumps to `0x185CB` while `19D4` is still positive, and the computer path calls `0x3BFC` again. v0.7.38 repeated the geometric step from the order already chosen. v0.7.39 still deferred only an activation that ended on a stay.

## Orient

One engine slice, v0.7.40. The square loop stays inside the activation `try`, so loiter and the defer decision still run once. A stay breaks the loop. Production and standing orders stay where they are.

## Decide

On each extra square, refresh the unit and run the order tick again. Drop the geometric continuation. An activation that ends on a stay with move points left is still deferred.

## Act

Lock the leftover hunt point, a fighter that boards in the same activation, and a move-to that spends the point past its destination. Measure seed-17 classic goldens.
